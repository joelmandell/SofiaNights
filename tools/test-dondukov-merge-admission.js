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
