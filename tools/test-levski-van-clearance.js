'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
for(const kind of ['van','hatch','taxi','sedan','police','semi'])
new Function('assert','kind',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='1510873262'&&e.sourceSegment===0);
const e=link.a.incoming.find(e=>e.sourceWayId==='524238720'),exit=link.b.out[0];
const r=Drivers.__busRoutes().find(r=>r.id==='5:shape:1sbki07');
const b=Drivers.buses.find(b=>b.r===r)||Drivers.buses[0],ev=Drivers.__busJunctionEvents(r)[0];
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.splice(0,Infinity,b);
Object.assign(c,{kind,e,next:link,prev:null,parking:null,s:e.len-.505,lane:0,off:g.laneOffset(e,0,kind).off,
 chosen:true,routeEdges:[link,exit],v:.70,speed:0,distance:0,stuck:0,junctions:new Set()});
Object.assign(b,{r,kind:r.kind,s:.10,dir:1,v:.62,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()});
Drivers.__indexVehicles();
const scene={g:{vt:182},nearPeds:()=>[],networkTrams:[]};
assert(Drivers.__claimJunction(c,link.a,1.8));
for(let i=0;i<26;i++){
 Drivers.__tickOfflineBus(.05,scene);scene.g.vt+=.05;
}
const p=Drivers.placeBus(b);
for(let i=0;i<100;i++){
 const car={kind,e:link,next:exit,prev:e,prevOff:c.off,lane:0,off:g.laneOffset(link,0,kind).off,s:link.len*i/100};
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),r.kind,p,.01),'trolleybus overlaps '+kind+' at '+i);
}
Drivers.__releaseJunction(c);Drivers.fleet.length=0;
for(let i=0;i<180;i++){
 Drivers.__tickOfflineBus(.05,scene);scene.g.vt+=.05;
}
assert(b.s>ev.s+.4,'coach must leave the approach');
`)(require('node:assert/strict'),kind);
