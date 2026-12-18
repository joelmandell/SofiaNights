'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=Drivers.__busRoutes();
const back=paths.find(r=>r.id==='7:shape:1w6o8rd').returnPath;
const approach=paths.find(r=>r.id==='8:shape:u4q8bw');
const e=Drivers.__busJunctionEvents(approach).find(q=>q.node.x===50.16&&q.node.y===70.78);
const line=e.s-VehicleGeometry.size(approach.kind).l-Math.max(.045,e.setback);
const pose=(r,s)=>Drivers.placeBus({r,kind:r.kind,s,bay:0});
const hit=(p,q,pad)=>VehicleGeometry.vehicleFootprintsOverlap(back.kind,p,approach.kind,q,pad);
assert(hit(pose(back,0),pose(approach,e.s-VehicleGeometry.size(approach.kind).l-.045),0));
for(let i=0;i<=120;i++){
 const p=pose(back,i*.01);
 for(let j=0;j<=60;j++)assert(!hit(p,pose(approach,line-j*.01),.015),'return overlap '+i+'/'+j);
}
`)(assert);
console.log('Line 7 departure clears line 8 queue');
