'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
// Hold the truck at its recorded exit pose after the claim expires.
// Release it after 1.5 s and require both vehicles to clear the crossing.
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(672182803),next=edge(1001137134),kind='semi',c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:.34934300685897274,
 lane:0,off:g.laneOffset(e,0,kind).off,v:.5664,speed:.5664,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM22:0:2');
fleet.splice(0,fleet.length,tram);
let best=Infinity;
for(const dir of [-1,1])for(let s=0;s<tram.path.len;s+=.01){
 const p=Trams.__pointAt(tram.path,s,dir),d=Math.hypot(p.x-28.757,p.y-15.975);
 if(p.dx*dir>.9&&d<best){best=d;tram.dir=dir;tram.s=s}
}
Object.assign(tram,{s:tram.s-tram.dir*.45,dwell:0,speed:.426,parked:false});
assert(best<.01);
const R={g:{vt:430},nearPeds:()=>[],networkTrams:[]};
let held=false;
for(let i=0;i<180;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 if(i>=30)Drivers.update(.05,R);
 R.g.vt+=.05;
 const t=R.networkTrams[0],p=Drivers.place(c);
 if(tram.yieldingTo===c.id)held=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),
   'TM22 hit trailer at step '+i);
}
assert(held);
assert(Trams.list()[0].x>30);
assert(Drivers.place(c).y>17);
`)(require('node:assert/strict'));
