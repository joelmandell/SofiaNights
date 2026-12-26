'use strict';
// Exercise the two directions of the skewed bus corridor independently
// of a particular fleet seed. The 63-second ring test covers dispatch.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),lanes=[];
const e=graph.edges.find(e=>e.sourceWayId==='28107587'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='53562668');
assert(next);
let profiles=0,poses=0,pairs=0,noses=0;
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===68.66&&q.node.y===47.38);
  if(!ev)continue;
  const dim=VehicleGeometry.size(r.kind);
  const at=d=>Drivers.placeBus({r,kind:r.kind,s:ev.s+d,bay:0});
  const path=[];
  let last;
  for(let i=-300;i<=300;i++){
    const p=at(i/100);
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' pavement '+i);
    if(last){
      const yaw=p.ang-last.ang;
      assert(Math.hypot(p.x-last.x,p.y-last.y)<.032,r.id+' lateral jump '+i);
      assert(Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))<.08,r.id+' cab rotation '+i);
    }
    path.push(p);last=p;poses++;
  }
  profiles++;
  lanes.push({r,ev,path,waiting:at(-dim.l-Math.max(ev.setback||0,.045))});
}
const east=lanes.find(q=>q.r.id==='N1:shape:ncw89d');
for(const id of ['N1:shape:v4mvn6','200:shape:1bq17nq','Х50:shape:vyhba2']){
  const west=lanes.find(q=>q.r.id===id);
  for(let i=0;i<east.path.length;i+=2)for(let j=0;j<west.path.length;j+=2){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(east.r.kind,east.path[i],west.r.kind,west.path[j],.015),id+' through coach '+i+' '+j);
    pairs++;
  }
}
for(const kind of ['sedan','police','taxi','hatch','van','semi'])for(let j=0;j<e.lanes;j++){
  const prevOff=graph.laneOffset(e,j,kind).off;
  const {idx:lane,off}=graph.laneOffset(next,j,kind);
  for(let i=-110;i<=110;i++){
    const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane:j,off:prevOff}:
     {kind,prev:e,prevOff,e:next,s:i*.01,lane,off});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,east.r.kind,east.waiting,.025),'waiting N1 '+[kind,j,i]);noses++;
  }
}
assert(profiles>=10&&pairs>250000&&noses>3000);
console.log('Tsar Osvoboditel two-way clearance',{profiles,poses,pairs,noses});
`)(require('node:assert/strict'));
