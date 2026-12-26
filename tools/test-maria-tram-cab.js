'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),fleet=Trams.__fleet(),cars=Drivers.fleet;
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const R={g:{vt:389},nearPeds:()=>[],networkTrams:[]};
const c=cars[0],tr=fleet.find(t=>t.id==='tram:sim:TM33:1:0');
cars.splice(1);fleet.splice(0,Infinity,tr);
Object.assign(tr,{dir:-1,s:96.58,dwell:0,speed:.426,parked:false});
const [e,next,prev]=[672182803,1001137134,1189405695].map(edge);
const kind='semi',v=.52108892;
Object.assign(c,{kind,e,next,prev,lane:0,s:.2731,v,speed:v,
 off:g.laneOffset(e,0,kind).off,prevOff:g.laneOffset(prev,0,kind).off,parking:null,chosen:true,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],goal:null});
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<165;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 waited||=c.waitReason==='tram';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0),
   'TM33 hit trailer at '+R.g.vt);
}
assert(waited&&c.distance>1&&tr.s<94,'both vehicles must clear the bend');
`)(require('node:assert/strict'));
