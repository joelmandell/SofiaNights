'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='20210186'&&e.direction==='reverse');
const next=e.b.out.find(e=>e.sourceWayId==='603512964');
const second=next.b.out.find(e=>e.sourceWayId==='603512959');
const exit=second.b.out.find(e=>e.sourceWayId==='603512962');
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM40:0:1');
fleet.splice(0,Infinity,tram);
for(const kind of ['van','semi','sedan'])for(const start of [450,452,454,456,458,460,462,464])for(const pos of [16,17,18,19,20,21,22]){
 const c={id:'car:47',kind,e,next,v:.7,speed:0,lane:0,off:g.laneOffset(e,0,kind).off,
  prev:null,chosen:true,parking:null,routeEdges:[next,second,exit],s:e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l),
  junctions:new Set(),stuck:0,distance:0,seed:47};
 Drivers.fleet.splice(0,Infinity,c);Drivers.buses.length=0;Drivers.__indexVehicles();
 Object.assign(tram,{s:pos,dir:1,dwell:0,speed:.402,parked:false,clearanceBlocked:false,uasgArrival:null});
 const R={g:{vt:start},networkTrams:[],nearPeds:()=>[]};
 const label=kind+" phase "+start+" tram "+pos;
 for(let i=0;i<800;i++){
  Trams.update(.05);R.networkTrams=Trams.list();R.g.vt+=.05;Drivers.update(.05,R);
  const t=R.networkTrams[0],p={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,kind,Drivers.place(c),.01),label+' step '+i);

  if(c.distance>4&&tram.s>23)break;
 }
 assert(c.distance>4&&tram.s>23,'blocked '+label);
 Drivers.__releaseJunction(c);
}
`)(require('node:assert/strict'));

// A leader can be outside the junction box but too close for the
// follower to clear the diagonal tram track.
new Function('assert',prefix+code.replace('__busRoutes:', '__storage:downstreamSpace,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='544150315'&&e.direction==='reverse');
const e=link.a.incoming.find(e=>e.sourceWayId==='280990334');
const approach=link.b.out.find(e=>e.sourceWayId==='20210186');
for(const kind of ['sedan','van','semi']){
 const c={kind,e,next:link,s:e.len-.6,lane:0,off:g.laneOffset(e,0,kind).off};
 const clear=()=>Drivers.__storage(link.a,link.dx,link.dy,VehicleGeometry.size(kind).l+.22,c);
 assert(clear(),'empty exit unavailable');
 for(const edge of [link,approach]){
  const lead={kind:'sedan',e:edge,s:edge===link ? .3 : .4,lane:0,off:g.laneOffset(edge,0,'sedan').off};
  Drivers.__moveIndexedVehicle(lead,lead.kind,Drivers.place(lead));
  assert(!clear(),'insufficient rear clearance on '+edge.id);
  Drivers.__indexVehicles();
  assert(clear(),'stale leader');
 }
}
`)(require('node:assert/strict'));
