'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),fleet=Trams.__fleet(),cars=Drivers.fleet;
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const R={g:{vt:393.8},nearPeds:()=>[],networkTrams:[]};
const c=cars[0],tr=fleet.find(t=>t.id==='tram:sim:TM33:0:0');
cars.splice(1);fleet.splice(0,Infinity,tr);
const e=edge(1198097541),next=edge(671908756);
for(const kind of ['semi','van','sedan','police','taxi','hatch'])for(let lane=0;lane<e.lanes;lane++){
 const {off}=g.laneOffset(e,lane,kind),out=g.laneOffset(next,lane,kind);
 let prior;
 for(let i=-100;i<=100;i++){
   const d=i*.006;
   const p=Drivers.place(d<0?{kind,e,next,s:e.len+d,lane,off}:
     {kind,e:next,prev:e,prevOff:off,s:d,lane:out.idx,off:out.off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   if(prior){
     const x=p.x-prior.x,y=p.y-prior.y;
     assert(x*Math.cos(p.ang)+y*Math.sin(p.ang)>0,kind+' reversed on turn');
     assert(Math.hypot(x,y)<.012&&Math.cos(p.ang-prior.ang)>.999);
   }
   prior=p;
 }
}
// Recreate the northbound approach from the long calendar replay.
// A trailer must stay outside the cab sweep, then clear the signal.
let s=0,best=Infinity,dir=1;
for(let d=0;d<tr.path.len;d+=.01){
 const p=Trams.__pointAt(tr.path,d,1),dist=Math.hypot(p.x-6.54109,p.y-27.68807);
 if(dist<best){best=dist;s=d;dir=p.dy>0?-1:1;}
}
assert(best<.02);
Object.assign(tr,{dir,s:s-dir*.378*1.6,dwell:0,speed:.378,parked:false});
const kind='semi',v=.5076;
Object.assign(c,{kind,e,next,prev:null,lane:0,s:e.len-.81,v,speed:v,
 off:g.laneOffset(e,0,kind).off,parking:null,chosen:true,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],goal:null});
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<500&&!(c.e===next&&c.s>.6);i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 waited||=c.waitReason==='tram'||c.waitReason==='junction';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0),
   'tram hit trailer at '+R.g.vt);
}
assert(waited&&c.e===next&&c.s>.6&&!c.retiring,'must yield and resume '+c.waitReason);
`)(require('node:assert/strict'));
