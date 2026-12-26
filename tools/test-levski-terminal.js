'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),kinds=['hatch','van','semi','taxi','police','sedan'];
const id='950163404';
{
 const a=g.edges.find(e=>e.sourceWayId===id&&e.b.junction);
 assert(a.terminalLane);
 // Sweep crossing and opposing coaches. Same-direction traffic queues behind the car.
 const sweep=[];
 for(const r0 of Drivers.__busRoutes())for(const r of [r0,r0.returnPath].filter(Boolean)){
  for(const t of Drivers.__busJunctionEvents(r)){
   if(t.node!==a.b||t.dx*a.dx+t.dy*a.dy>.8)continue;
   for(let i=-100;i<=100;i++)sweep.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:t.s+i*.01,dir:1,bay:0}),r.id]);
  }
 }
 const coaches=sweep.length;
 for(const e of a.b.incoming)if(e!==a)for(const next of e.b.out)for(const kind of kinds){
  if(!g.legalTurn(e,next,kind))continue;
  for(let lane=0;lane<e.lanes;lane++){
   const off=g.laneOffset(e,lane,kind).off,to=g.laneOffset(next,lane,kind);
   for(let i=-100;i<=100;i++){
    const s=i*.01;
    if(s>next.len||s< -e.len)continue;
    sweep.push([kind,Drivers.place(i<0?{kind,e,next,s:e.len+s,off,lane}:
      {kind,e:next,prev:e,prevOff:off,lane:to.idx,off:to.off,s}),e.id]);
   }
  }
 }
 let count=0,hits=0,roads=0;const bad=new Set();
 for(let lane=0;lane<a.lanes;lane++)for(const kind of kinds)for(const next of a.b.out){
  if(!g.legalTurn(a,next,kind))continue;
  const s=a.len-g.entryStopLine(a,next,VehicleGeometry.size(kind).l);
  assert(s>0);
  const p=Drivers.place({kind,e:a,next,s,off:g.laneOffset(a,lane,kind).off,lane});
  if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang))roads++;
  for(const [k,q,source] of sweep){
   count++;
   if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015)){hits++;bad.add(source);}
  }
 }
 assert(coaches>0&&count>0);
 assert.equal(hits,0,id+' waiting lane clipped by '+[...bad]);
 assert.equal(roads,0);
 // Route 2 stopped opposite the bend in the calendar replay.
 const route=Drivers.__busRoutes().find(r=>r.id==='2:shape:wvxt91');
 const bus=Drivers.placeBus({r:route,kind:'trolleybus',s:24.433636222293543,dir:1,bay:0});
 const next=a.b.out.find(e=>e.sourceWayId==='280998224');
 for(const kind of kinds){
  const off=g.laneOffset(a,0,kind).off,to=g.laneOffset(next,0,kind);
  for(let i=-100;i<=100;i++){
   const p=Drivers.place(i<0?{kind,e:a,next,lane:0,off,s:a.len+i*.01}:
     {kind,e:next,prev:a,prevOff:off,lane:to.idx,off:to.off,s:i*.01});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road at '+i);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'trolleybus',bus,.015),kind+' clips route 2 at '+i);
  }
 }
}
`)(assert);
