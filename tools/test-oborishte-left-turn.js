'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='reverse');
const e=find(524238719),next=find(28107681),exit=find(1190019663),after=find(503016678);
const opposite=e.b.incoming.find(a=>a.sourceWayId==='28107681');
assert.equal(exit.a,e.b);assert.equal(exit.b,after.a);
const [truck,turn]=Drivers.fleet;
Drivers.fleet.splice(2);
let green=0;
while(!Drivers.phase(e.b.signal,e.dx,e.dy,green).green)green+=.05;
for(const kind of ['sedan','taxi','van','police','hatch','semi']){
 if(kind==='semi'){
  assert(!g.legalTurn(opposite,exit,kind),'trailer must not enter the narrow side road');
  continue;
 }
 assert(g.legalTurn(opposite,exit,kind)&&g.legalTurn(exit,after,kind));
 for(const clearing of [false,true]){
  const arm=clearing?exit:opposite,out=clearing?after:exit;
  for(const [c,a,b,k,s] of [[truck,e,next,'semi',.01],[turn,arm,out,kind,clearing ? .01 : arm.len-.25]]){
   Object.assign(c,{kind:k,e:a,next:b,prev:null,s,lane:0,off:g.laneOffset(a,0,k).off,
    v:.65,speed:.55,chosen:true,routeEdges:b===exit?[exit,after]:[b],goal:b===exit?after.b:b.b,stuck:0,junctions:new Set(),queueEdge:null});
  }
  if(clearing)Object.assign(turn,{prev:opposite,prevOff:g.laneOffset(opposite,0,kind).off});
  Drivers.__indexVehicles();
  assert(Drivers.__claimJunction(turn,e.b,1.3));
  let held=false;
  for(let i=0;i<400&&truck.e===e;i++){
   Drivers.update(.05,{g:{vt:green+i*.05},nearPeds:()=>[],networkTrams:[]});
   if(truck.waitReason==='junction')held=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(truck),kind,Drivers.place(turn),.005),
    kind+' hit southbound trailer at '+i+' clearing='+clearing);
  }
  assert(held&&truck.e===next,'trailer must wait and clear '+kind);
  for(const c of [truck,turn])Drivers.__releaseJunction(c);
 }
}
`)(assert);

// A taxi clearing the same approach turns across the trailer's nose
// after its centre has already left the incoming edge.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='reverse');
const e=find(524238719),next=find(28107681),exit=find(1190019663),after=find(503016678);
assert(g.legalTurn(e,exit,'taxi'));
const [truck,taxi]=Drivers.fleet;
Drivers.fleet.splice(2);
for(const [c,a,b,k,s,v] of [[truck,e,next,'semi',e.len-.60878,.73838],[taxi,exit,after,'taxi',.09,.5002]]){
 Object.assign(c,{kind:k,e:a,next:b,prev:null,s,lane:0,off:g.laneOffset(a,0,k).off,
  v,speed:c===truck ? .25 : .48,chosen:true,routeEdges:[b],goal:b.b,stuck:0,junctions:new Set()});
}
Object.assign(taxi,{prev:e,prevOff:g.laneOffset(e,0,'taxi').off});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(taxi,e.b,.55));
for(let i=0;i<400&&truck.e===e;i++){
 Drivers.update(.05,{g:{vt:310.3+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(truck),'taxi',Drivers.place(taxi),.005),
  'trailer contacted turning taxi at '+i);
}
assert(truck.e===next,'trailer did not resume');
`)(assert);
