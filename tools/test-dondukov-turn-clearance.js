'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const a=find(671934347),b=find(672127631),w=find(672141058),opp=find(1429173845),exit=find(951273141);
const north=g.edges.find(e=>e.sourceWayId==='1234144805'&&e.direction==='reverse');
const types=['semi','sedan','police','taxi','van','hatch'];
const poses=(arm,next,kind,lane,start=-65)=>{
 const out=[],off=g.laneOffset(arm,lane,kind).off;
 for(let i=start;i<=200;i++){
  const c=i<0?{e:arm,next,off,s:arm.len+i*.01}:{e:next,prev:arm,prevOff:off,off:g.laneOffset(next,lane,kind).off,s:i*.01};
  const p=Drivers.place({...c,kind,lane});
  if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang))throw Error('offroad');
  out.push(p);
 }
 return out;
};
// The inner westbound queue can extend across the short signal stub.
const wait=(arm,next,kind,lane,d=g.entryStopLine(arm,next,VehicleGeometry.size(kind).l))=>
 Drivers.place({e:arm,next,kind,lane,s:arm.len-d,off:g.laneOffset(arm,lane,kind).off});
const southbound=new Map(types.map(kind=>[kind,poses(north,a.twin,kind,0,0)]));
const merging=new Map(types.map(kind=>[kind,poses(w,b,kind,0)]));
const left=new Map(types.map(kind=>[kind,poses(w,a.twin,kind,0)]));
assert.equal(a.lanes,2);
assert.equal(north.b,a.b);
const hit=(kind,ps,other,q)=>ps.some(p=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,q,.01));
for(let lane=0;lane<a.lanes;lane++)for(const kind of types){
 const ps=poses(a,b,kind,lane),p=wait(a,b,kind,lane);
 let hits=[0,0,0],turn=0;
 for(const other of types){
  assert(!hit(other,southbound.get(other),kind,p),kind+' clipped opposing '+other);
  assert(!hit(other,left.get(other),kind,p),kind+' clipped left turn by '+other+' lane '+lane);
  if(hit(other,merging.get(other),kind,p))hits[0]++;
  if(hit(kind,ps,other,wait(w,a.twin,other,0)))hits[1]++;
  for(let i=0;i<=50;i++){
   const q=wait(opp,exit,other,0,i*.01);
   if(hit(kind,ps,other,q))hits[2]++;
  }
 }
 for(let i=1;i<ps.length;i++){
  const prev=ps[i-1],cur=ps[i],dx=cur.x-prev.x,dy=cur.y-prev.y;
  turn=Math.max(turn,Math.abs(cur.ang-prev.ang));
  assert(Math.hypot(dx,dy)<.02,kind+' jumped across the bend');
  assert(dx*Math.cos(prev.ang)+dy*Math.sin(prev.ang)>0,kind+' reversed on the bend');
 }
 assert.deepEqual(hits,[0,0,0],kind+' lane '+lane+' hit the crossing or queue');
 assert(turn<.03,kind+' yaw changed abruptly');
}
`)(require('node:assert/strict'));
