'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=(id,i)=>g.edges.find(e=>e.id==='osm:'+id+':segment:'+i+':forward');
const a=edge(673170247,2),b=edge(480520074,0),last=edge(480520074,1);
const ring=edge(676214284,0),second=edge(676214284,1),exit=second.b.out.find(e=>!e.round);
assert(exit);
const [entry,inside]=Drivers.fleet;
Drivers.fleet.splice(2);
for(const [c,kind,e,s,v,route] of [[entry,'van',a,a.len-g.entryStopLine(a,ring,VehicleGeometry.size('van').l),.64,[ring,second,exit]],
 [inside,'semi',b,b.len-.12,.481,[last,ring,second,exit]]]){
 Object.assign(c,{kind,e,s,v,speed:v,prev:null,lane:0,off:g.laneOffset(e,0,kind).off,
  chosen:true,next:route[0],routeEdges:route,roundExit:exit,goal:exit.b,stuck:0,junctions:new Set()});
}
Drivers.__indexVehicles();
assert(!Drivers.__roundClear(entry),'circulating trailer missed');
let yielded=false;
for(let i=0;i<240&&entry.e!==exit;i++){
 Drivers.update(.05,{g:{vt:454+i*.05},nearPeds:()=>[],networkTrams:[]});
 yielded||=entry.waitReason==='roundabout';
 assert(!VehicleGeometry.vehicleFootprintsOverlap('van',Drivers.place(entry),'semi',Drivers.place(inside),.005),'entry collision '+i);
}
assert(yielded&&entry.e===exit,'entry did not release');
`)(assert);
