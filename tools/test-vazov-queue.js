'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const queue=edge(503016691),entry=edge(1315643034),link=edge(953079241),out=edge(69975255);
assert(entry.b===queue.b&&link.a===entry.b&&link.b===out.a);
const sweep=[];
let prev=null;
for(const e of [entry,link,out]){
 const next=e===entry?link:e===link?out:edge(953078700);
 const car={kind:'semi',e,next,prev,lane:0,off:g.laneOffset(e,0,'semi').off,
  prevOff:prev&&g.laneOffset(prev,0,'semi').off};
 for(let s=0;s<e.len;s+=.01)sweep.push(Drivers.place({...car,s}));
 prev=e;
}
for(const kind of ['van','semi','hatch','sedan','police','taxi']){
 const s=queue.len-g.entryStopLine(queue,link,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e:queue,next:link,s,lane:0,off:g.laneOffset(queue,0,kind).off});
 assert(!sweep.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.01)),kind);
}
`)(require('node:assert/strict'));
