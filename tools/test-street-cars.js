'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['util','streets','car-dimensions','street-cars'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const {S,G}=new Function(code+';return {S:StreetCars,G:VehicleGeometry}')();
assert.equal(S.cars.length,277);
assert.equal(new Set(S.cars.map(c=>c.make)).size,40);
const manifest=fs.readFileSync(__dirname+'/cars/street-models.txt','utf8').trim().split(/\r?\n/).flatMap(line=>{
 const [make,list]=line.split('|');
 return list.split(',').map(model=>make+'|'+model);
});
assert.deepEqual(S.cars.map(c=>c.make+'|'+c.name+':'+c.style),manifest);
assert.equal(new Set(manifest).size,277);
const reached=new Set(),shapes=new Set();
const {createHash}=require('node:crypto');
for(const kind of ['sedan','hatch']){
 for(let i=0;i<10000;i++){
  const c=S.choose(kind,'car:'+i);
  if(reached.has(c))continue;
  reached.add(c);
  const m=S.geometry(c,kind),d=G.size(kind);
  assert(m.axles[0]<0&&m.axles[1]>0);
  assert(Math.max(-m.axles[0],m.axles[1])+m.r<=d.l,c.name);
  const lamps=new Set();
  const positions=new Float32Array(m.body.length/10*3);
  for(let j=0,k=0;j<m.body.length;j+=10){
   lamps.add(m.body[j+9]);
   for(let p=0;p<3;p++)positions[k++]=m.body[j+p];
  }
  assert.deepEqual([...lamps].sort(),[0,1,2,3,4],c.name+' missing an active lamp group');
  const hash=createHash('sha256').update(positions).digest('hex');
  assert(!shapes.has(hash),c.name+' duplicates an existing mesh');
  shapes.add(hash);
  for(const a of [m.body,m.tyres]){
   assert(a.length>0&&a.length%30===0&&a.every(Number.isFinite));
   for(let j=0;j<a.length;j+=10){
    assert(Math.abs(a[j])<d.l&&Math.abs(a[j+2])<d.w,c.name);
    assert(Math.hypot(a[j+3],a[j+4],a[j+5])>.98,c.name);
   }
  }
  assert.equal(S.choose(kind,'car:'+i),c);
 }
}
assert.equal(reached.size,277);
console.log('All 277 vehicle dimension profiles reachable and bounded');

// Both details retain the same livery, body, roof equipment and rolling
// radius. Exercise the actual repeating spawn cadence, not arbitrary IDs.
for(const kind of ['taxi','police']){
 const seen=new Set(),styles=new Set(),d=G.size(kind);
 for(let i=kind==='taxi'?3:4;i<195;i+=9){
  const c=S.choose(kind,'car:'+i);
  if(seen.has(c))continue;
  seen.add(c);styles.add(c.style);
  const donor=S.cars.find(x=>x.name===c.name);
  const near=S.geometry(c,kind),far=S.geometry(c,kind,true);
  assert.notEqual(c,donor);
  assert.notEqual(near,S.geometry(donor,'sedan'));
  assert.equal(near.r,far.r);
  assert.deepEqual(near.axles,far.axles);
  assert((far.body.length+4*far.tyres.length)/30<800);
  const heights=[];
  for(const {body} of [near,far]){
   const tags=new Set();
   let top=0,painted=0;
   for(let j=0;j<body.length;j+=10){
    tags.add(body[j+9]);
    assert(Math.abs(body[j])<=d.l&&Math.abs(body[j+2])<=d.w,c.name);
    top=Math.max(top,body[j+1]);
    if(body[j+6]<0)painted++;
   }
   assert(painted>0);
   assert.deepEqual([...tags].sort(),kind==='taxi'?[0,1,2,3,4,5]:[0,1,2,3,4]);
   assert(top>.09&&top<.117,c.name+' service silhouette regressed');
   heights.push(top);
  }
  assert.equal(heights[0],heights[1]);
 }
 assert.equal(seen.size,4);
 assert(styles.has('w')&&styles.has('d'));
}
console.log('Eight stable liveries match across both levels of detail');
// The procedural model uses +X forward and +Z right, unlike imported GLBs.
const renderer=fs.readFileSync(__dirname+'/../game/js/render3d.js','utf8');
const draw=new Function('StreetCars','car','kind','distant','actor',`
 const out=[],lastTraffic={};
 ${renderer.slice(renderer.indexOf('  function carWheelDistance('),renderer.indexOf('  function carBody('))}
 streetCar(car,kind,0,0,1,0,0,[1,1,1],actor,false,distant);
 return out;
`);
for(const kind of ['hatch','sedan','police','taxi'])for(const distant of [true,false]){
 const car=S.choose(kind,'car:1'),model=S.geometry(car,kind,distant);
 const actor=Object.freeze({wheelDistance:.041,turn:1,blink:.8,braking:true});
 const base=draw(S,car,kind,distant,actor);
 const right=draw(S,car,kind,distant,{...actor,steer:.3});
 const front=model.body.length+2*model.tyres.length;
 assert.deepEqual(right.slice(0,front),base.slice(0,front));
 assert(right.slice(front).every(Number.isFinite));
 for(let i=front;i<right.length;i+=10){
  const hub=(i<front+model.tyres.length?-1:1)*model.hubOffset;
  const expected=hub+(base[i]-model.axles[1])*Math.sin(.3)+(base[i+2]-hub)*Math.cos(.3);
  assert(Math.abs(right[i+2]-expected)<1e-7);
 }
 for(let i=0;i<model.body.length;i+=10){
  const tag=model.body[i+9];
  if(tag===2)assert.equal(right[i+9],1.8);
  if(tag===3)assert.equal(right[i+9],1.5);
  if(tag===4)assert(right[i+9]<=0);
 }
}
