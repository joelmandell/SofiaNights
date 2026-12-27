'use strict';
// Stage both opposing movements at the TM25 loop. Use path coordinates
// independently of the reservation limits to reproduce the collision.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__fleet:()=>fleet,','__loopRequest:loopRequest, __fleet:()=>fleet,')+`
const fleet=Trams.__fleet();
const a=fleet.find(t=>t.id==='tram:sim:TM25:reverse');
const b=fleet.find(t=>t.id==='tram:sim:TM24:0:1');
assert(a&&b);
fleet.splice(0,fleet.length,a,b);
const origin=(tr,x,y)=>tr.path.cum[tr.path.pts.findIndex(p=>p[0]===x&&p[1]===y)];
const ca=origin(a,18.25,39),cb=origin(b,19.25,38.75);
const setup=(tr,s,dir)=>Object.assign(tr,{s,dir,dwell:0,at:null,parked:false,finishing:false,
  speed:.402,travelDistance:0,clearanceBlocked:false,loopArrival:null});
function pose(tr){
 const p=Trams.__pointAt(tr.path,tr.s,tr.dir);
 return {...p,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)};
}
// Include both through alignments and TM55's shorter chord.
// Verify that every physical conflict is inside both reservations.
const paths=Trams.routes.flatMap(r=>r.paths.filter(p=>p.loopCrossing?.arm==='straight')
 .map(path=>({id:r.id,path})));
assert.deepEqual([...new Set(paths.map(q=>q.id))].sort(),['TM23','TM24','TM33','TM40','TM55','TM58']);
let contacts=0;
function sweep(path,dir){
 const {origin,sign}=path.loopCrossing,rows=[];
 for(let i=-125;i<=125;i++){
  const s=origin+sign*i*.04;
  const p=pose({path,s,dir});
  rows.push({...p,request:Trams.__loopRequest({path,s,dir})});
 }
 return rows;
}
for(const dir of [-1,1]){
 const curve=sweep(a.path,dir);
 for(const {path,id} of paths){
  const through=sweep(path,-dir*path.loopCrossing.sign);
  for(const p of curve)for(const q of through){
   if(Math.hypot(p.x-q.x,p.y-q.y)>1.65||
      !VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.06))continue;
   contacts++;
   assert(p.request?.room<0&&q.request?.room<0&&p.request.group===q.request.group,
    id+' unprotected turnout '+dir);
  }
 }
}
assert(contacts>100);
console.log('Protected opposing turnout samples',contacts);
for(const dir of [1,-1])for(const first of ['curve','through','both']){
 const forward=dir===1;
 setup(a,ca+(first==='curve'?0:forward?-.7:1.8),dir);
 setup(b,cb-(first==='through'?-.7:forward?.85:-4.5),dir);
 let waited=false,clear=false;
 for(let i=0;i<800;i++){
  Trams.update(.05);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(a),'tram',pose(b),.06),
    'TM25 contact '+[dir,first,i]);
  if(a.clearanceReason==='rail-junction'||b.clearanceReason==='rail-junction')waited=true;
  if((a.s-ca)*dir>(forward?1.7:3.2)&&(b.s-cb)*dir>(forward?2:1)){clear=true;break;}
 }
 assert(waited&&clear,'missing hold or release '+[dir,first,waited,clear]);
}
console.log('TM25 loop opposing approaches cleared');
`)(assert);

// Northbound traffic waiting at Botev still occupies the upstream
// merge. A later tram must leave space for the car to clear on green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const prev=edge(630209977),e=edge(904431778),next=edge(287247457);
const south=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:0:0');
south.dir=-1;
const southPose=s=>{
 const q=Trams.__pointAt(south.path,s,south.dir);
 return {...q,ang:Math.atan2(q.dy*south.dir,q.dx*south.dir)};
};
let at,min=Infinity;
for(let s=0;s<south.path.len;s+=.005){
 const q=southPose(s),d=Math.hypot(q.x-6.49463,q.y-39.58879);
 if(d<min){at=s;min=d;}
}
assert(min<.01&&Math.sin(southPose(at).ang)>.8,JSON.stringify([min,southPose(at)]));
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM25:reverse');
const pose=s=>{
 const q=Trams.__pointAt(tr.path,s,-1);
 return {...q,ang:Math.atan2(-q.dy,-q.dx)};
};
for(const kind of ['police','van','semi','hatch','taxi','sedan']){
 const lane=0,body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(prev,e,body);
 const car={kind,e:prev,next:e,s:prev.len-remain,off:g.laneOffset(prev,lane,kind).off,lane,distance:0};
 Drivers.fleet.push(car);Drivers.__indexVehicles();
 const R={nearPeds:()=>[],networkTrams:[]};
 assert(Drivers.__reserveVehicleCrossing(car,prev.b,remain,body,R));
 const line=g.entryStopLine(e,next,body);
 Object.assign(car,{e,prev,prevOff:car.off,off:g.laneOffset(e,lane,kind).off,next,s:e.len-line,distance:remain+e.len-line});
 Drivers.__indexVehicles();
 assert(Drivers.__junctionHeld(car,prev.b));
 const waiting=Drivers.place(car);
 let southHeld;
 for(let d=-2.5;d<1;d+=.01){
  const s=at+d*south.dir,p=southPose(s);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,'tram',p),'southbound TM23 hit '+kind);
  if(Drivers.tramCrossingRoom(p,.01,x=>southPose(s+x*south.dir),south)===0){southHeld=s;break;}
 }
 assert(Number.isFinite(southHeld),'southbound tram entered reserved exit');
 const cab=southPose(southHeld);
 R.networkTrams=[{...cab,dx:Math.cos(cab.ang),dy:Math.sin(cab.ang),speed:.378,source:'sim',clearanceBlocked:true}];
 assert(Drivers.__reserveVehicleCrossing(car,e.b,line,body,R),'TM23 trapped '+kind);
 Drivers.__releaseJunction(car,Math.round(e.b.x*10000)+','+Math.round(e.b.y*10000));
 R.networkTrams=[];
 const inside=8.2;
 assert.equal(Drivers.tramCrossingRoom(pose(inside),.01,d=>pose(inside-d),tr),.01,'trapped a cab inside the merge');
 let held;
 for(let s=10;s>6;s-=.01){
  if(Drivers.tramCrossingRoom(pose(s),.01,d=>pose(s-d),tr)===0){held=s;break;}
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,'tram',pose(s)),kind+' struck by TM25');
 }
 assert(held!==undefined,'tram ignored the occupied merge');
 const p=pose(held);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,'tram',p,.06));
 R.networkTrams=[{...p,dx:Math.cos(p.ang),dy:Math.sin(p.ang),speed:.42,source:'sim',clearanceBlocked:true}];
 assert(Drivers.__reserveVehicleCrossing(car,e.b,line,body,R),'blocked departure for '+kind);
 Drivers.__releaseJunction(car);
 assert.equal(Drivers.tramCrossingRoom(p,.01,d=>pose(held-d),tr),.01);
 Drivers.fleet.pop();Drivers.__indexVehicles();
}
`)(assert);

// Keep the reservation through the exit curve. Releasing at the front
// bumper can leave the van stopped across the opposing tram's path.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM23:0:0');
fleet.splice(0,Infinity,tram);
let at,min=Infinity;
for(let s=0;s<tram.path.len;s+=.005){
 const p=Trams.__pointAt(tram.path,s,-1),d=Math.hypot(p.x-6.49463,p.y-39.58879);
 if(d<min){min=d;at=s;}
}
assert(min<.01);
Object.assign(tram,{dir:-1,s:at+1.85,dwell:0,parked:false,speed:.378});
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const prev=edge(630209977),e=edge(904431778),next=edge(287247457);
const car=Drivers.fleet[0];Drivers.fleet.splice(1);
const kind='van',body=VehicleGeometry.size(kind).l,lane=0,remain=g.entryStopLine(prev,e,body);
Object.assign(car,{kind,e:prev,next:e,s:prev.len-remain,off:g.laneOffset(prev,lane,kind).off,lane,distance:0,
 parking:null,prev:null,chosen:true,routeEdges:[e,next],junctions:new Set(),speed:0,v:.65,stuck:0});
Drivers.__indexVehicles();
const R={g:{vt:430},networkTrams:[],nearPeds:()=>[]};
assert(Drivers.__reserveVehicleCrossing(car,prev.b,remain,body,R));
const line=g.entryStopLine(e,next,body);
Object.assign(car,{e,prev,prevOff:car.off,off:g.laneOffset(e,lane,kind).off,next,s:e.len-line,distance:remain+e.len-line,routeEdges:[next]});
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<285;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 waited||=tram.clearanceReason==='road-crossing';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0),
   'van struck on exit at '+R.g.vt);
}
assert(waited&&car.distance>3&&tram.s<at-1,'both vehicles must clear the merge');
`)(assert);
