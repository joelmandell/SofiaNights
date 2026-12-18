'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const approach=g.edges.find(e=>e.id==='osm:258890155:segment:0:reverse');
const turn=approach.b.incoming.find(e=>e!==approach);
const exit=approach.b.out.find(e=>e!==approach.twin);
const kinds=['hatch','sedan','taxi','police','van','semi'];
const moving=[];
for(const kind of kinds)for(let l=0;l<turn.lanes;l++){
 const lane=g.laneOffset(turn,l,kind),after=g.laneOffset(approach.twin,lane.idx,kind);
 for(let i=-100;i<=100;i++){
  const c=i<0?{e:turn,next:approach.twin,s:turn.len+i/100,...lane,lane:lane.idx}:
   {e:approach.twin,prev:turn,prevOff:lane.off,s:i/100,...after,lane:after.idx};
  moving.push({kind,p:Drivers.place({...c,kind})});
 }
}
for(const kind of kinds){
 const body=VehicleGeometry.size(kind).l,lane=g.laneOffset(approach,0,kind);
 const hit=line=>{
  const p=Drivers.place({kind,e:approach,next:exit,s:approach.len-line,off:lane.off,lane:0});
  return moving.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p));
 };
 assert(hit(body+.045),'old signal queue must reproduce the turn conflict');
 const line=g.entryStopLine(approach,exit,body);
 assert(line<approach.len&&!hit(line),kind+' obstructs the turning lane');
}
console.log('Skewed signal queue clears all six vehicle classes');
`)(assert);
