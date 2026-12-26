'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../game/js/'+name+'.js','utf8');
const source=read('render3d');
const frame=source.match(/const FRAG = `([\s\S]*?)`;/)[1];
const setup=source.slice(source.indexOf('  const nightLampUniforms ='),source.indexOf('  let shaderLogs ='));
const count=Number(source.match(/const LOCAL_NIGHT_LAMP_COUNT = (\d+)/)[1]);
assert.equal(count,4);
const make=new Function('game','renderer','SofiaWalk','cam','LOCAL_NIGHT_LAMP_COUNT',`
  const firstPerson=()=>SofiaWalk.active,indoor=()=>!!SofiaWalk.room,GRID=96,BUILDINGS={};
  const SofiaHomes={has:t=>t==='panel'},SofiaAssets={shop:t=>t==='bakery'};
  ${setup}
  return {
    strip:fragmentWithoutNightLamps,
    frame(night=1,supported=true){
      localNightLightingSupported=supported;
      prepareNightLampUniforms(night,.1);
      return [...nightLampUniforms];
    }
  };
`);
const building=(type,x,y)=>({type,x,y,w:1,h:1,state:'idle'});
const game={citizenRevision:1,roadRevision:3,buildings:[building('panel',4,4),
  {...building('lamp',4,3),state:'build'},{...building('lamp',5,4),rival:true}]};
const controls={active:true,pose:{x:4,y:4}};
let ux=-1,uy=0;
const renderer={entranceOf:b=>({x:b.x,y:b.y,ux,uy})};
const camera={tx:4,tz:4,dist:19};
const {strip,frame:sample}=make(game,renderer,controls,camera,count);
const low=strip(frame);
assert(!/localLamp\(|uNightLamps/.test(low));
assert(low.includes('c+=bounce*')&&low.includes('gl_FragColor'),'low-uniform shader lost ambient fill');
const initial=sample();
assert(initial[3]>0&&initial[3]<.4);
assert(initial[0]<4&&initial[1]>4&&initial[2]===-1,'sconce missed the rotated front door');
assert(initial.slice(4).every(v=>v===0),'unfinished or rival fixture lit');
assert(sample()[3]>initial[3],'light did not ramp up');
assert(sample(0).every(v=>v===0));
assert(sample(1,false).every(v=>v===0));
controls.room={};
assert(sample().every(v=>v===0),'outdoor light leaked indoors');
controls.room=null;
ux=0;uy=1;game.roadRevision++;
assert.equal(sample()[2],2,'road edit left a light at the old entrance');
const settle=()=>{for(let i=0;i<6;i++)sample();return sample();};
game.buildings.push(...[8,9,10,11,12].map(x=>building('lamp',x,4)));
controls.active=false;
const posts=settle();
assert.deepEqual([0,4,8,12].map(i=>posts[i]),[8.5,9.5,10.5,11.5],'overview did not prioritize the four nearest posts');
controls.active=true;
assert(settle().some((v,i)=>i%4===2&&v===2),'walking past a doorway failed to restore porch spill');
controls.pose={x:212,y:151};
assert(settle().every(v=>v===0),'stale street light survived after leaving the neighborhood');
const E=new Function(read('environmentassets')+';return SofiaEnvironment;')();
for(let i=0;i<E.furniture.lamp.length;i++)for(const detail of [true,false]){
  const asset=E.street('lamp',i,detail);
  const geometry=E.mesh(asset).vertices;
  assert(geometry.some((v,j)=>j%10===9&&v>.5),asset.id+' has no lit bulb');
}
console.log('Night light limits, door frames, selection, fallbacks and lantern emission passed.');
