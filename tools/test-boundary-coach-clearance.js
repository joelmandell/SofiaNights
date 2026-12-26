'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Seed 5170, south edge. The trailer and line 72 terminate at different
// points, but the right rear of the trailer still occupies the coach path.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280653321'&&e.direction==='forward');
const r=Drivers.__busRoutes().find(r=>r.id==='72:shape:1m2g6f7');
const c=Drivers.fleet[0],b=Drivers.buses[0];
Drivers.fleet.splice(1);Drivers.buses.splice(1);
// Recreate the original obstruction at the clipped centreline. The
// production lane now passes clear and is swept in test-south-exit-clearance.
Object.assign(c,{kind:'semi',e,s:e.len,off:0,lane:0,next:null,prev:null,parking:null});
Object.assign(b,{kind:'bus',r,s:r.len-.19,v:.54,stop:0,dir:1,wait:0,bay:0,layover:0,retired:false});
const stopped=Drivers.place(c);
assert(Math.hypot(stopped.x-9.9552,stopped.y-96)<.001);
const start=b.s;
for(let i=0;i<20;i++){
 Drivers.__tickOfflineBus(.05,null);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'semi',stopped,0));
}
assert(b.s>start&&b.s<r.len);
assert.equal(b.waitReason,'queue');
Drivers.fleet.length=0;
for(let i=0;i<20&&!b.retired;i++)Drivers.__tickOfflineBus(.05,null);
assert.equal(b.s,r.len);
assert(b.retired);
`)(assert);
