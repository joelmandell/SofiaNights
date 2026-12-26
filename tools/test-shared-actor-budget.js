'use strict';
// Exercise both production registries with real street and close-up GLBs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game=path.join(__dirname,'../game');
const read=n=>fs.readFileSync(path.join(game,'js',n+'.js'),'utf8');
const parse=new Function(read('gltf')+';return SofiaGltf.parse')();
const pending=[];
const load=url=>new Promise(resolve=>pending.push(()=>{
 const b=fs.readFileSync(path.join(game,url));
 resolve(parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
}));
const {A,M}=new Function('SofiaGltf',['imported-assets','close-people','actorassets'].map(read).join('\n')+
 ';return {A:SofiaActorAssets,M:SofiaActorManifest}')({load});
const street=A.registry,close=A.closeRegistry;
const frame=()=>{street.begin();close.begin();};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
let peakBytes=0,peakLoads=0;
function check(){
 const a=street.stats(),b=close.stats();
 assert.equal(a.sharedBytes,a.bytes+b.bytes);
 assert.equal(b.sharedPending,a.pending+b.pending);
 assert(a.sharedBytes<=24*1024*1024&&b.bytes<=18*1024*1024);
 assert(a.sharedPending<=2&&b.pending<=1);
 assert.equal(a.failures+b.failures,0);
 peakBytes=Math.max(peakBytes,a.sharedBytes);peakLoads=Math.max(peakLoads,b.sharedPending);
}
async function settle(){
 await flush();
 check();
 assert.equal(pending.length,street.stats().sharedPending);
 while(pending.length)pending.shift()();
 await flush();check();
}
(async()=>{
 assert.equal(M.vehicles.length,40);
 for(let i=0;i<48;i++){
  frame();
  const season=i%2?'winter':'summer';
  close.pedestrian(i,season);
  if(i<24)street.pedestrian(i,season);
  const v=M.vehicles[i%M.vehicles.length];
  street.vehicle(v.kind,v.profile);
  await settle();
 }
 assert.equal(peakLoads,2);assert(peakBytes>18*1024*1024);
 assert(street.stats().evictions+close.stats().evictions>0);
 assert(street.stats().ready>0&&close.stats().ready>0);
 close.clear();check();
 assert(street.stats().bytes>0);
 street.clear();check();
 assert.equal(street.stats().sharedBytes,0);
 // Cancellation retains a slot until the loader really settles. A late
 // completion may neither consume cache bytes nor steal a third slot.
 frame();street.pedestrian(10,'winter');close.pedestrian(20,'summer');
 street.clear();close.clear();street.pedestrian(30,'winter');
 assert.equal(street.stats().sharedPending,2);
 await settle();
 assert.equal(street.stats().sharedBytes,0);
 assert.equal(street.stats().sharedPending,0);
 console.log('Shared street and close-up actor budgets passed',{peakBytes,peakLoads});
})().catch(err=>{console.error(err);process.exitCode=1;});
