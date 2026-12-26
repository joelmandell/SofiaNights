'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const setup=`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const up=find(672180402),link=find(546580466),long=find(22893228),merge=find(1429173845),stub=find(951273141),exit=find(404864480);
assert(up.b===link.a&&long.b===link.b&&link.b===merge.a&&merge.b===stub.a&&stub.b===exit.a);
const node=link.b,scene={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const red=Array.from({length:160},(_,i)=>i*.1).find(t=>Drivers.phase(stub.b.signal,stub.dx,stub.dy,t).red);
const kinds=['hatch','sedan','van','semi','taxi','police'];
function stage(c,kind,e,route,lane,extra=0){
 Drivers.__releaseJunction(c);
 const body=VehicleGeometry.size(kind).l,l=g.laneOffset(e,lane,kind),line=g.entryStopLine(e,route[0],body);
 Object.assign(c,{kind,e,next:route[0],routeEdges:route.slice(),goal:exit.b,lane:l.idx,off:l.off,
  s:e.len-line-extra,chosen:true,prev:null,v:.64,speed:0,stuck:0,distance:0,parking:null,retiring:null});
 return c.s;
}
`;
const hooks=code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:');
new Function('assert',prefix+hooks+setup+`
Drivers.fleet.length=0;Drivers.__indexVehicles();
function sweep(e,next,reach){
 const rows=[];
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  if(!g.legalTurn(e,next,kind))continue;
  const a=g.laneOffset(e,l,kind),b=g.laneOffset(next,a.idx,kind);
  for(const prev of [null,...e.a.incoming.filter(p=>g.legalTurn(p,e,kind))]){
   const prevOff=prev&&g.laneOffset(prev,a.idx,kind).off;
   for(let i=0;i<=Math.ceil(Math.min(e.len,reach)/.02);i++){
    const s=Math.max(0,e.len-i*.02);
    rows.push({kind,p:Drivers.place({kind,e,next,s,off:a.off,lane:a.idx,prev,prevOff})});
   }
  }
  for(let i=0;i<=Math.ceil(Math.min(next.len,.9)/.02);i++){
   const s=Math.min(next.len,i*.02);
   rows.push({kind,p:Drivers.place({kind,e:next,s,off:b.off,lane:b.idx,prev:e,prevOff:a.off})});
  }
 }
 return rows;
}
let checks=0,waiting=0;
// Westbound trailers and vans cross the two southbound approaches.
// Check the receiving lane as well as the last tile before the merge.
const rakovski=g.edges.find(e=>e.id==='osm:670304475:segment:0:reverse');
const west=find(672141057),south=find(673180522),out=find(546580469);
for(const [e,next,arm] of [[rakovski,exit,stub],[south,out,west]]){
 assert(e.b===arm.b&&arm.b===next.a);
 const moving=sweep(arm,next,1);
 assert(moving.some(q=>q.kind===(arm===stub?'semi':'van')));
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  const a=g.laneOffset(e,l,kind);
  const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s,off:a.off,lane:a.idx});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of moving)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.015),
    e.id+' queue '+kind+' '+l+' hit by '+q.kind);
 }
}
for(const [e,next,setback,moving] of [[long,merge,.81,sweep(link,merge,1.3)],[up,link,.21,sweep(long,merge,1.8)]]){
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  const body=VehicleGeometry.size(kind).l,a=g.laneOffset(e,l,kind),line=g.entryStopLine(e,next,body);
  assert(Math.abs(line-body-setback)<1e-8);
  const p=Drivers.place({kind,e,next,s:e.len-line,off:a.off,lane:a.idx});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'waiting position outside roadway');
  for(const q of moving){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.025),'unsafe waiting pose '+kind+' '+l+' '+e.id);
   checks++;
  }
  waiting++;
 }
}
assert.equal(waiting,18);assert(checks>10000);
console.log('Dondukov upstream and long-arm geometry passed',{checks,waiting});
`)(assert);
new Function('assert',prefix+hooks+setup+`
const [short,other]=Drivers.fleet;Drivers.fleet.splice(2);
stage(short,'hatch',link,[merge,stub,exit],0);
stage(other,'sedan',long,[merge,stub,exit],0);
Drivers.__indexVehicles();
assert(!Drivers.__junctionHeld(short,node),'fixture starts unclaimed');
const body=VehicleGeometry.size(other.kind).l;
assert(!Drivers.__reserveVehicleCrossing(other,node,long.len-other.s,body,scene),'long entered while unclaimed short connector occupied');
assert(!Drivers.__junctionHeld(other,node));
Drivers.fleet.splice(0,1);Drivers.__indexVehicles();
assert(Drivers.__reserveVehicleCrossing(other,node,long.len-other.s,body,scene),'long did not resume after short cleared');
console.log('Dondukov existing short-link occupant protected');
`)(assert);
new Function('assert',prefix+hooks+setup+`
Drivers.fleet.splice(1);
const car=Drivers.fleet[0];
stage(car,'semi',up,[link,merge,stub,exit],1);
Drivers.__indexVehicles();
const body=VehicleGeometry.size(car.kind).l,remain=up.len-car.s;
assert(Math.abs(remain-body-.21)<1e-8);
assert(Math.abs(Drivers.__shortRoom(car,remain,body,red,scene,Infinity,.05))<1e-8);
assert(!Drivers.__junctionHeld(car,node),'red signal leaked merge claim');
const blocker={};assert(Drivers.__claimJunction(blocker,node));
for(let t=0;t<16;t+=.1){
 assert(Math.abs(Drivers.__shortRoom(car,remain,body,t,scene,Infinity,.05))<1e-8);
 assert(!Drivers.__junctionHeld(car,node),'occupied merge leaked claim');
}
Drivers.__releaseJunction(blocker);
assert(Array.from({length:160},(_,i)=>i*.1).some(t=>Drivers.__shortRoom(car,remain,body,t,scene,Infinity,.05)===Infinity));
assert(Drivers.__junctionHeld(car,node),'green entry must own merge before entering short link');
console.log('Dondukov reservation denied on red/occupied and acquired on green');
`)(assert);
for(const [first,shortKind,longKind,lane] of [['short','semi','sedan',0],['long','semi','van',1],['both','hatch','semi',1],['both','van','taxi',0]]){
 new Function('assert','first','shortKind','longKind','lane',prefix+hooks+setup+`
 const [a,b]=Drivers.fleet;Drivers.fleet.splice(2);
 stage(a,shortKind,up,[link,merge,stub,exit],lane,first==='long'?.5:0);
 stage(b,longKind,long,[merge,stub,exit],0,first==='short'?.5:0);
 Drivers.__indexVehicles();
 let aEntered=false,bEntered=false,aPassed=false,bPassed=false;
 for(let i=0;i<800;i++){
  scene.g.vt=red+i*.05;
  Drivers.update(.05,scene);
  const p=Drivers.place(a),q=Drivers.place(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0),'overlap '+first+' '+i+' '+a.e.id+' '+b.e.id);
  if(a.e===link){aEntered=true;assert(Drivers.__junctionHeld(a,node),'short entry without reservation');}
  if(b.e===merge)bEntered=true;
  if(a.e===exit)aPassed=true;
  if(b.e===exit)bPassed=true;
  if(aPassed&&bPassed)break;
 }
 assert(aEntered&&bEntered&&aPassed&&bPassed,'merge did not discharge '+first+' '+shortKind+' '+longKind);
 console.log('Dondukov merge passed',first,shortKind,longKind,lane);
 `)(assert,first,shortKind,longKind,lane);
}

// A red queue on the westbound Dondukov stub must clear the returning 9.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1429173845');
const link=e.b.out[0],exit=link.b.out.find(q=>q.sourceWayId==='404864480');
const route=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8').returnPath;
assert.equal(link.sourceWayId,'951273141');
assert.equal(route.id,'9:shape:e9pyb8:return:9:shape:1ar9uic');
const kind='sedan',lane=0;
const car={...Drivers.fleet.find(c=>c.kind===kind),kind,e,next:link,prev:null,chosen:true,
 lane,off:g.laneOffset(e,lane,kind).off,s:0,speed:.4,v:.6,routeEdges:[link,exit],junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const scene={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
const phase=()=>Drivers.phase(link.b.signal,link.dx,link.dy,scene.g.vt);
while(!phase().red)scene.g.vt+=.1;
for(let i=0;i<60;i++)Drivers.update(.05,scene);
assert(car.s>0&&car.waitReason==='signal');
for(let i=0;i<=200;i++){
 const p=Drivers.placeBus({r:route,kind:'trolleybus',s:24+i*.01,dir:1,bay:0});
 assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(car),'trolleybus',p,.015),'queued sedan clips trolleybus 9');
}
const ang=3.0057439123280023;
const pose=d=>({x:55.268080606031496+(d-.7)*Math.cos(ang),y:24.50468261658073+(d-.7)*Math.sin(ang),ang});
const tram={};
const held=Drivers.tramCrossingRoom(pose(0),.9,pose,tram);
assert(held>0&&held<.7&&tram.yieldingTo===car.id,'TM56 failed to hold at the new queue');
const p=pose(held);
scene.networkTrams=[{...p,dx:Math.cos(ang),dy:Math.sin(ang),source:'sim',speed:.426,clearanceBlocked:true,yieldingTo:car.id}];
while(!phase().green)scene.g.vt+=.1;
for(let i=0;i<55&&car.e!==exit;i++)Drivers.update(.05,scene);
assert.equal(car.e.id,exit.id);
`)(assert);

// A sedan entering from the long diagonal arm can be the leader of
// westbound TM56 before it reaches the common outgoing segment.
new Function('assert',prefix+hooks+setup+`
const car=Drivers.fleet[0];
Drivers.fleet.splice(1);
stage(car,'sedan',long,[merge,stub,exit],0);
car.s=long.len-.5653674498379493;
Drivers.__indexVehicles();
const ang=3.0057439123280023,tram={};
const pose=d=>({x:56.049021961441646+(d-.85)*Math.cos(ang),y:24.39793523706424+(d-.85)*Math.sin(ang),ang});
assert(VehicleGeometry.vehicleFootprintsOverlap('tram',pose(.85),car.kind,Drivers.place(car),.005));
let distance=0;
for(let i=0;i<50;i++){
 const room=Drivers.tramCrossingRoom(pose(distance),.02,d=>pose(distance+d),tram);
 distance+=room;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(distance),car.kind,Drivers.place(car),.005));
 if(room===0)break;
}
assert(distance>0&&distance<.85);
assert.equal(tram.yieldingTo,car.id);
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(distance),.02,d=>pose(distance+d),tram),.02);
`)(assert);
