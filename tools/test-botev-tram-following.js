'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(672925847),next=find(671908754),prev=find(672999662);
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM51:reverse');
Trams.__fleet().splice(0,Infinity,tram);
let at,min=Infinity;
for(let d=0;d<tram.path.len;d+=.005){
 const p=Trams.__pointAt(tram.path,d,1),dist=Math.hypot(p.x-7.67508,p.y-20.90839);
 if(dist<min){min=dist;at=d;}
}
assert(min<.01);
const c=Drivers.fleet[0];
Drivers.buses.length=0;Drivers.fleet.splice(1);
for(const kind of ['semi','sedan','van','police','taxi','hatch']){
 Object.assign(tram,{s:at-.9,dir:1,dwell:0,speed:.42,parked:false});
 Object.assign(c,{kind,e,next,s:.2028299780604432,chosen:true,prev,prevOff:g.laneOffset(prev,0,kind).off,
  v:.52,speed:0,lane:0,off:g.laneOffset(e,0,kind).off,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],parking:null});
 Drivers.__indexVehicles();
 let waited=false;
 for(let i=0;i<120;i++){
  Trams.update(.05);
  const t=Trams.list()[0];
  if(t.yieldingTo===c.id)waited=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.06),kind+' contact '+i);
 }
 assert(waited,kind+' not protected');
 for(let i=0;i<600;i++){
  Trams.update(.05);
  const t=Trams.list()[0];
  Drivers.update(.05,{g:{vt:114+i*.05},nearPeds:()=>[],networkTrams:[t]});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)}),kind+' departure contact '+i);
  if(tram.s>at+1)break;
 }
 assert(c.distance>.5,kind+' did not depart');
 assert(tram.s>at+1,kind+' tram did not resume');
}
`)(assert);
