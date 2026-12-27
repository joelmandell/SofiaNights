'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
// Use the approach poses from the calendar replay. TM55 passes a van
// on the opposing curve and TM28 pulls away from a queued trailer.
for(const trailer of [false,true])new Function('assert','trailer',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),fleet=Trams.__fleet(),cars=Drivers.fleet;
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const R={g:{vt:trailer?358.55:199.55},nearPeds:()=>[],networkTrams:[]};
const c=cars[0],tr=fleet.find(t=>t.id===(trailer?'tram:sim:TM28:0:0':'tram:sim:TM55:1:0'));
cars.splice(1);fleet.splice(0,Infinity,tr);
// This replay starts *during* a dwell. Rounding s down leaves an
// unserved platform ahead of the cab and triggers a second arrival.
const stop=trailer&&tr.path.stops.find(q=>q.n==='УЛ. ПИРОТСКА'&&Math.abs(q.s-15.69846)<1e-6);
if(trailer)assert(stop,'TM28 Pirotska platform missing');
Object.assign(tr,trailer?{dir:1,s:stop.s,at:stop,dwell:1.05,speed:.378,parked:false}:{dir:-1,s:69.38334,dwell:0,speed:.426,parked:false});
let repeated=false;
Trams.onStop((actor,st)=>{if(trailer&&actor===tr&&st===stop)repeated=true;});
const [e,next,prev]=(trailer?[658247782,672925846,668557311]:[856362907,415759689,1338889272]).map(edge);
const kind=trailer?'semi':'van',v=trailer?.58308:.54596;
Object.assign(c,{kind,e,next,prev,lane:0,s:trailer?4.158626:.35613,v,speed:v,
 off:g.laneOffset(e,0,kind).off,prevOff:g.laneOffset(prev,0,kind).off,parking:null,chosen:true,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],goal:null});
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<165;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 waited||=c.waitReason==='tram';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0),
   'tram hit '+kind+' at '+R.g.vt);
}
assert(!repeated,'TM28 repeated the same platform');
assert(waited&&c.distance>1&&(trailer?tr.s>17:tr.s<67),'both vehicles must clear the bend');
`)(require('node:assert/strict'),trailer);
