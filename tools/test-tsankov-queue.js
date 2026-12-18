'use strict';
// TM58 approaches a red-light queue from behind after the Evlogi turn.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='603512959'&&e.direction==='forward');
const next=e.b.out.find(e=>e.sourceWayId==='603512962');
const path=Trams.__fleet().find(t=>t.id==='tram:sim:TM58:1:0').path;
let at,dir,min=Infinity;
for(const d of [-1,1])for(let s=0;s<path.len;s+=.005){
 const p=Trams.__pointAt(path,s,d);
 if(p.dx*d<0)continue;
 const r=Math.hypot(p.x-58.2337,p.y-78.2016);
 if(r<min){at=s;dir=d;min=r;}
}
assert(min<.01);
const pose=d=>{
 const p=Trams.__pointAt(path,at+d*dir,dir);
 return {...p,ang:Math.atan2(p.dy*dir,p.dx*dir)};
};
const c={id:'leader',kind:'sedan',e,next,lane:0,off:g.laneOffset(e,0,'sedan').off,
 s:e.len-g.entryStopLine(e,next,VehicleGeometry.size('sedan').l)};
const waiting=Drivers.place(c),tram={};
Drivers.__moveIndexedVehicle(c,c.kind,waiting);
let s=-1;
for(let i=0;i<100;i++){
 const room=Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+d),tram);
 s+=room;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(s),c.kind,waiting,.06),'TM58 hit queue');
 if(!room)break;
}
assert.equal(tram.yieldingTo,c.id);
assert(s>-.9&&s<0);
const p=pose(s),t={x:p.x,y:p.y,dx:Math.cos(p.ang),dy:Math.sin(p.ang),
 source:'sim',speed:.426,clearanceBlocked:true,yieldingTo:c.id};
Object.assign(c,{distance:0,v:.574,stuck:5});
const admit=()=>Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,{networkTrams:[t],nearPeds:()=>[]});
t.yieldingTo='another-car';
assert(!admit(),'unrelated tram must still block the approach');
t.yieldingTo=c.id;
assert(admit(),'waiting tram blocked its own leader');
Drivers.__releaseJunction(c);
Drivers.__moveIndexedVehicle(c,c.kind,Drivers.place({...c,e:next,s:.4,prev:e,prevOff:c.off,next:null}));
assert.equal(Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+d),tram),.02);
`)(assert);
// Re-run the red-to-green transition with the actual scheduled tram.
// Neither actor may be left waiting on the other after the light changes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='603512959'&&e.direction==='forward');
const next=e.b.out.find(e=>e.sourceWayId==='603512962');
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'sedan',e,next,v:.574,speed:0,lane:0,off:g.laneOffset(e,0,'sedan').off,
 prev:null,chosen:true,parking:null,routeEdges:null,s:e.len-g.entryStopLine(e,next,VehicleGeometry.size('sedan').l),
 junctions:new Set(),stuck:0});
Drivers.__indexVehicles();
const fleet=Trams.__fleet(),tram=fleet.find(q=>q.id==='tram:sim:TM58:1:0');
fleet.splice(0,Infinity,tram);
Object.assign(tram,{s:88.16,dir:1,dwell:0,speed:.426,parked:false});
const R={g:{vt:193.7},networkTrams:[],nearPeds:()=>[]};
let held=false,cleared=false;
for(let i=0;i<500;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 if(i>=95){R.g.vt+=.05;Drivers.update(.05,R);}
 const t=R.networkTrams[0];
 assert(t&&Drivers.fleet.includes(c));
 const p={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,c.kind,Drivers.place(c),.04),'overlap at step '+i);
 held||=tram.yieldingTo===c.id;
 if(held&&tram.s>91&&c.e!==e){cleared=true;break;}
}
assert(held&&cleared,'TM58 and its leader must both resume');
`)(assert);

// The same mutual wait on the northbound Pirotska approach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672925846');
const next=e.b.out.find(e=>e.sourceWayId==='288281161');
const c={id:'leader',kind:'sedan',e,next,lane:0,off:g.laneOffset(e,0,'sedan').off,
 s:e.len-g.entryStopLine(e,next,.175),v:.6,stuck:5,distance:0};
const {path,dir}=Trams.__fleet().find(t=>t.id==='tram:sim:TM32:0:0');
let at,best=Infinity;
for(let s=0;s<path.len;s+=.001){
 const q=Trams.__pointAt(path,s,dir),d=Math.hypot(q.x-8.94151,q.y-17.07356);
 if(d<best){best=d;at=s;}
}
const q=Trams.__pointAt(path,at,dir),t={x:q.x,y:q.y,dx:q.dx*dir,dy:q.dy*dir,
 source:'sim',speed:.4,clearanceBlocked:true,yieldingTo:c.id};
assert(best<.002);
const admit=()=>Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,.175,{networkTrams:[t],nearPeds:()=>[]});
t.source='live';
assert(!admit(),'live observation is not a yielding tram');
t.source='sim';
t.clearanceBlocked=false;
assert(!admit(),'moving tram must retain priority');
t.clearanceBlocked=true;
const bumper=Drivers.place(c);
const touch=VehicleGeometry.size(c.kind).l+VehicleGeometry.size('tram').l;
const close={...t,x:bumper.x-t.dx*touch,y:bumper.y-t.dy*touch};
assert(!Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,.175,{networkTrams:[close],nearPeds:()=>[]}),
 'a held tram touching the rear bumper must still block admission');
assert(admit(),'TM32 trapped the car it was yielding to');
Drivers.__releaseJunction(c);
Object.assign(t,{x:e.b.x,y:e.b.y});
assert(!admit(),'tram still inside the crossing');
`)(assert);
