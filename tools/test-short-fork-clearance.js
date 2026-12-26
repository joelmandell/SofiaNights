'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const types=['semi','van','police','taxi','sedan','hatch'];
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8');
const sweep=[];
for(let i=5750;i<=6000;i++)sweep.push(['trolleybus',Drivers.placeBus({r,kind:'trolleybus',s:i*.01,bay:0,dir:1})]);
{
 const e=find(953080550,'reverse'),next=find(260618020,'reverse');
 for(const kind of types){
  const d=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s:e.len-d,lane:0,off:g.laneOffset(e,0,kind).off});
  assert(!sweep.some(([k,q])=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015)),kind+' blocks turn on '+e.id);
 }
}
// Opposite queues must leave room for the admitted turn at the fork.
{
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic');
const ev=Drivers.__busJunctionEvents(r).find(e=>e.node.x===33.21&&e.node.y===58.48);

const a=find(953080942),b=find(260618020),c=find(953080550);
const sweep=(e,next,prev)=>{
 const list=[];
 for(const kind of types)for(let lane=0;lane<e.lanes;lane++){
  const off=g.laneOffset(e,lane,kind).off;
  for(let i=-Math.floor(Math.min(1,e.len)*100);i<=110;i++){
   const car=i<0?{e,next,s:e.len+i*.01,off,prev,prevOff:prev?g.laneOffset(prev,lane,kind).off:0}:{e:next,prev:e,s:i*.01,prevOff:off,off:g.laneOffset(next,lane,kind).off};
   list.push([kind,Drivers.place({...car,lane,kind})]);
  }
 }
 return list;
};
const busSweep=[...sweep(b,c,a),...sweep(b,find(19848691),a)];
const coach=Drivers.placeBus({r,kind:'trolleybus',s:ev.s-Math.max(.045,ev.setback||0)-VehicleGeometry.size('trolleybus').l,bay:0,dir:1});
assert(!busSweep.some(([k,q])=>VehicleGeometry.vehicleFootprintsOverlap('trolleybus',coach,k,q,.015)));
}
// A crossing claim must hold the northbound queue on the long edge,
// then allow the same vehicle to acquire the fork before it moves.
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
for(const [up,stub,exit] of [
 [find(953080942),find(260618020),find(953080550)],
 [find(542482296),find(951266244),find(951266243)]
]){
assert(up.b===stub.a&&stub.b===exit.a);
const R={nearPeds:()=>[],networkTrams:[]};
for(const kind of types){
 const body=VehicleGeometry.size(kind).l;
 const c={id:'queue',kind,e:up,next:stub,routeEdges:[stub,exit],goal:exit.b,lane:0,
  off:g.laneOffset(up,0,kind).off,v:.65,distance:0,junctions:new Set()};
 const owner={id:'crossing',kind:'van',e:exit.twin,next:stub.twin,lane:0,
  off:g.laneOffset(exit.twin,0,'van').off,s:exit.len-.2,distance:0,v:.65,junctions:new Set()};
 assert(Drivers.__claimJunction(owner,stub.b,1));
 let held=false;
 for(let i=100;i>0;i--){
  const remain=i*.01;
  c.s=up.len-remain;
  const room=Drivers.__shortRoom(c,remain,body,0,R,Infinity,.05);
  if(!Number.isFinite(room))continue;
  assert(remain-room>body,'queue overhang on '+kind);
  Drivers.__releaseJunction(owner);
  assert.equal(Drivers.__shortRoom(c,remain,body,0,R,Infinity,.05),Infinity);
  assert(Drivers.__junctionHeld(c,stub.b));
  Drivers.__releaseJunction(c);
  held=true;break;
 }
 assert(held,kind+' entered occupied stub');
}
}
// Both queues must remain clear of both turning lanes at Parensov.
for(const route of ['1:shape:pun1sw','2:shape:wvxt91','94:shape:2yp6hu']){
 const e=find(1340857571),next=find(280465082,'reverse'),prev=find(280465080);
 const r=Drivers.__busRoutes().find(r=>r.id===route);
 const event=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b);
 const s=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
 const coach=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
 for(const kind of types)for(let lane=0;lane<2;lane++)for(let i=-41;i<=100;i++){
  const edge=i<0?e:next,before=i<0?prev:e;
  const p=Drivers.place({kind,e:edge,next:i<0?next:null,prev:before,
    prevOff:g.laneOffset(before,lane,kind).off,s:i<0?e.len+i/100:i/100,
    lane,off:g.laneOffset(edge,lane,kind).off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,coach,.01),kind+' against '+route+' in lane '+lane);
 }
}
// A trailer crossing from the north must clear the line 2 queue at red.
{
 const e=find(993490740),next=find(542482296);
 const r=Drivers.__busRoutes().find(r=>r.id==='2:shape:wvxt91');
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===next.a.x&&q.node.y===next.a.y);
 const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0);
 const coach=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
 assert(e.b===next.a&&ev.sig);
 for(const kind of types)for(let i=-Math.floor(Math.min(1,e.len)*100);i<=100;i++){
  const edge=i<0?e:next;
  const p=Drivers.place({kind,e:edge,next:i<0?next:null,prev:i<0?null:e,
    prevOff:g.laneOffset(e,0,kind).off,s:i<0?e.len+i/100:i/100,
    lane:0,off:g.laneOffset(edge,0,kind).off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,coach,.01),kind+' against line 2 at '+i);
 }
}
`)(require('node:assert/strict'));
