'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1279571133'&&e.direction==='forward');
const poses=[];
for(const next of e.b.out)for(const kind of ['police','semi','hatch','sedan','taxi','van']){
 if(next.sourceWayId!=='688554626'||!g.legalTurn(e,next,kind))continue;
 const lane=0;
 const off=g.laneOffset(e,lane,kind).off,after=g.laneOffset(next,lane,kind);
 for(let i=-100;i<=Math.min(80,100*next.len);i++){
  const p=Drivers.place(i<0?{kind,e,next,s:e.len+i/100,lane,off}:{kind,e:next,s:i/100,lane:after.idx,off:after.off,prev:e,prevOff:off});
  poses.push([kind,p]);
 }
}
assert(poses.some(([kind])=>kind==='semi'));
let checked=0;
for(const line of Drivers.__busRoutes())for(const r of [line,line.returnPath].filter(Boolean)){
 const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y&&q.dx<-.95);
 if(!event)continue;
 checked++;
 for(const bay of [0,.5,1]){
  let last;
  for(let i=-170;i<=170;i++){
   const p=Drivers.placeBus({r,kind:r.kind,s:event.s+i/100,dir:1,bay});
   assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road '+r.id+' '+i);
   if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.014,'jump '+r.id+' '+i+' '+bay);
   last=p;
   for(const [kind,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.01),
    kind+' against '+r.id+' at '+i+' bay '+bay);
  }
 }
}
assert.equal(checked,11);
`)(require('node:assert/strict'));
