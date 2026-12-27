'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const west of [true,false])new Function('assert','west',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const find=(id,reverse=false)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===(reverse?'reverse':'forward'));
const e=west?find(1189693526):find(1210604386,true),link=e.b.out.find(q=>q.sourceWayId===(west?'1189693526':'1228681005'));
const exit=link.b.out.find(q=>q.sourceWayId===(west?'1228681005':'951274609'));
const tram=fleet.find(t=>t.id==='tram:sim:TM22:0:0');
fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:40.58376921636533,dir:1,bodySign:1,dwell:0,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
const v=west ? .5402180986758321 : .5920150380861013,kind=west?'hatch':'police';
Object.assign(c,{kind,e,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,exit],s:west?1.7426453002300917:1.4001143600122719,
 lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:9.1},nearPeds:()=>[],networkTrams:[]};

for(let i=0;i<195;i++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  R.g.vt+=.05;
  const t=R.networkTrams[0];
  const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  const car=Drivers.place(c);
  assert(VehicleGeometry.roadClear(kind,car.x,car.y,car.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,'tram',pose,0),
    kind+' hit TM22 on step '+i);
  if(i===80)assert(c.e===(west?e:link),kind+" unexpectedly on "+c.e.id);
}
assert.equal(c.e.sourceWayId,west?'1210604386':'951274609');
assert(tram.s>44,'tram did not clear the bend');
`)(assert,west);
console.log('Veslets traffic cleared TM22 in both directions');

// Calendar seed 42. A police car waiting on the .23-tile link
// stopped TM22 as its front cab swung north, blocking both actors.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const e=g.edges.find(e=>e.sourceWayId==='1210604386'&&e.direction==='reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1228681005'),exit=link.b.out.find(q=>q.sourceWayId==='951274609');
const tram=fleet.find(t=>t.id==='tram:sim:TM22:0:1');
fleet.splice(0,Infinity,tram);
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
const at=41.735,point=Trams.__pointAt(tram.path,at,-1);
assert(Math.hypot(point.x-41.31664,point.y-26.28332)<.01);
let cases=0,steps=0;
for(const kind of ['police','hatch','taxi','van','semi','sedan'])for(const delay of [8,2,5,10]){
 Drivers.__releaseJunction(c);
 const v=.5087095609260723;
 Object.assign(tram,{s:at+.402*delay,dir:-1,bodySign:-1,dwell:0,speed:.402,parked:false,terminalArrival:null,at:null});
 Object.assign(c,{kind,e,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,exit],goal:exit.b,s:1.4001143600122719,
  lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
 Drivers.__indexVehicles();
 const R={g:{vt:285.65},nearPeds:()=>[],networkTrams:[]};
 let crossed=false;
 for(let i=0;i<350;i++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  R.g.vt+=.05;steps++;
  const t=R.networkTrams[0],car=Drivers.place(c);
  assert(!c.retiring&&Drivers.fleet.includes(c));
  assert(VehicleGeometry.roadClear(kind,car.x,car.y,car.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0));
  if(c.e===exit)crossed=true;
  if(crossed&&tram.s<at-1)break;
 }
 assert(crossed&&tram.s<at-1,kind+' held at Veslets at offset '+delay);
 cases++;
}
console.log('Veslets opposing TM22',{cases,steps});
`)(assert);
