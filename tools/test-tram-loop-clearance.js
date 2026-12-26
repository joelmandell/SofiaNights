'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672354313'),next=e.b.out[0];
const poses=[];
for(const tr of Trams.__fleet().filter(t=>t.id.includes('TM55')))for(let s=0;s<tr.path.len;s+=.01){
 const p=Trams.__pointAt(tr.path,s,tr.dir);
 if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<1.9)poses.push({...p,ang:Math.atan2(p.dy,p.dx)});
}
assert(poses.length>100);
for(const kind of ['semi','van','police','hatch','sedan','taxi'])for(let lane=0;lane<2;lane++){
 const body=VehicleGeometry.size(kind).l,off=g.laneOffset(e,lane,kind).off;
 const line=g.entryStopLine(e,next,body);
 assert(line>0&&line<e.len);
 const p=Drivers.place({kind,lane,e,next,off,s:e.len-line});
 assert(!poses.some(t=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.06)),kind+' waits in TM55 path');
}
const kind='police',lane=0,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:0:1');
let at,min=Infinity;
for(let d=0;d<tram.path.len;d+=.005){
 const p=Trams.__pointAt(tram.path,d,1),dist=Math.hypot(p.x-2.92655,p.y-60.73726);
 if(dist<min){min=dist;at=d;}
}
assert(min<.01);
const c=Drivers.fleet[0];
Drivers.__pauseAdmission();Drivers.buses.length=0;Drivers.fleet.splice(1);
Trams.__fleet().splice(0,Infinity,tram);
Object.assign(tram,{s:at-.5,dir:1,dwell:0,speed:.402,parked:false});
Object.assign(c,{kind,e,next,s,chosen:true,prev:null,v:.724,speed:0,lane,off:g.laneOffset(e,lane,kind).off,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],parking:null});
Drivers.__indexVehicles();
let waited=false,cleared=false;
for(let i=0;i<180;i++){
 Trams.update(.05);
 const t=Trams.list()[0];
 Drivers.update(.05,{g:{vt:125+i*.05},nearPeds:()=>[],networkTrams:[t]});
 if(c.s===s&&c.waitReason==='tram')waited=true;
 if(c.e===next)cleared=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)}),'TM55 contact '+i);
}
assert(waited&&cleared);
`)(assert);
// Reproduce the TM55 taxi braking with a faster hatchback following.

new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='672354313'),next=e.b.out[0];
const [c,b]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
for(const [car,kind,s,v] of [[c,'taxi',.52,.532],[b,'hatch',.01,.725]]){
 Object.assign(car,{kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,v,s,speed:.532,
 prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
}
Drivers.__indexVehicles();
const R={g:{vt:264.3},networkTrams:[],nearPeds:()=>[]};

for(let i=0;i<100;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.place(b),.005),'rear contact '+i);
}
assert(c.e===next&&b.e===next&&c.s>b.s);
`)(assert);

// TM27 must wait behind the Praga queue without blocking its turn on green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672354312'&&e.sourceSegment===1),next=e.b.out.find(q=>q.sourceWayId==='81104257');
const kind='van',lane=0,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM27:0:0');
let at,min=Infinity;
for(let d=0;d<tram.path.len;d+=.005){
 const p=Trams.__pointAt(tram.path,d,-1),dist=Math.hypot(p.x-2.09312,p.y-62.36757);
 if(dist<min){min=dist;at=d;}
}
assert(min<.01);
const c=Drivers.fleet[0];
Drivers.__pauseAdmission();Drivers.buses.length=0;Drivers.fleet.splice(1);
Trams.__fleet().splice(0,Infinity,tram);
Object.assign(tram,{s:at+1.4,dir:-1,dwell:0,speed:.378,parked:false});
Object.assign(c,{kind,e,next,s,chosen:true,prev:null,v:.66957,speed:0,lane,off:g.laneOffset(e,lane,kind).off,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],parking:null});
Drivers.__indexVehicles();
let waited=false,cleared=false;
for(let i=0;i<300;i++){
 Trams.update(.05);
 const t=Trams.list()[0];
 Drivers.update(.05,{g:{vt:392.3+i*.05},nearPeds:()=>[],networkTrams:[t]});
 if(t.yieldingTo===c.id)waited=true;
 if(c.e===next)cleared=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)}),'TM27 contact '+i);
}
assert(waited&&cleared&&tram.s<at-1);
`)(assert);
