'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Seed 5170, TM22 follows a stopped trailer eastbound and a turning
// hatchback westbound on the short signal approach.
for(const west of [false,true])
new Function('assert','west',prefix+code+`
Drivers.update(.001,null);
const [way,approach,exit,kind,s,run,x,y,tx,ty]=west?
 ['951273141','1429173845','670304475','hatch',.24918549924213249,0,54.207168,24.635286,55.05,24.534]:
 ['672127631','671934347','455891709','semi',1.443003426508669,1,55.593518,24.768457,54.9,24.94];
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId===way&&e.direction==='forward');
const c=Drivers.fleet[0],tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM22:'+run+':0');
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e,s,prev:e.a.incoming.find(a=>a.sourceWayId===approach),next:e.b.out.find(e=>e.sourceWayId===exit),
 lane:0,off:g.laneOffset(e,0,kind).off,parking:null,speed:0});
c.prevOff=g.laneOffset(c.prev,0,kind).off;
Drivers.__indexVehicles();
const p=Drivers.place(c);
// The fitted westbound turn is nearly perpendicular to TM22 by this
// distance. Its rear still occupies the track behind the northbound nose.
if(west)assert(Math.sin(p.ang)<-.99);
assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
assert(Math.hypot(p.x-x,p.y-y)<.00001);
let start;
for(let s=0;s<tram.path.len;s+=.005){
 const q=Trams.__pointAt(tram.path,s,-1);
 if(Math.hypot(q.x-tx,q.y-ty)<.01){start=s;break;}
}
assert(start);
const pose=d=>{
 const q=Trams.__pointAt(tram.path,start-d,-1);
 return {x:q.x,y:q.y,ang:Math.atan2(-q.dy,-q.dx)};
};
let d=-.9;
for(;d<1;d+=.01){
 if(!Drivers.tramCrossingRoom(pose(d),.01,t=>pose(d+t),tram))break;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(d+.01),kind,p,0));
}
assert(d<0);
if(west)assert(d<-.20,'cab did not leave the turning hatchback room');
assert.equal(tram.yieldingTo,c.id);
if(west){
 // The turning hatchback can enter the safety margin after the
 // previous step. Its body is still clear of the approaching cab.
 d+=.15;
 assert(VehicleGeometry.vehicleFootprintsOverlap('tram',pose(d),'hatch',p,.35));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(d),'hatch',p,0));
 assert.equal(Drivers.tramCrossingRoom(pose(d),.01,t=>pose(d+t),tram),0);
}
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(d),.01,t=>pose(d+t),tram),.01);
`)(assert,west);
