#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const source=code.replace('__busRoutes:()=>busRoutes,','__busDoors:busDoors, __busRoutes:()=>busRoutes,');
new Function('assert',prefix+source+`
const stop={x:9,y:10,s:3},pose={x:10,y:10,ang:Math.PI/2};
const end={s:7},bus={id:'coach',kind:'bus',num:'12',dir:1,s:stop.s,wait:2,doorOpen:1,stopProfileSpeed:0,stop:0,
  r:{id:'out',stops:[stop,end]},passengers:Array.from({length:12},()=>({}))};
const rider=(i,plan={},state={})=>({x:9,y:10,citizenSlot:i,state:'routineWait',transitLeg:'waiting',
  transitPlan:{vehicleId:bus.id,runId:bus.r.id,dir:1,kind:'bus',routeNum:'12',boardStop:stop,destinationStop:end,
    errandTarget:{x:14,y:16},...plan},...state});
const accepted=[],R={
  peds:[rider(0,{cancelled:true}),rider(1,{boardStop:{s:3.1}}),rider(2,{dir:-1}),
    rider(3,{runId:'other'}),rider(4,{vehicleId:'other'}),rider(5,{}, {transitLeg:'approach'}),
    rider(6,{}, {gone:true}),rider(7),rider(8),rider(9),rider(10,{kind:'tram'}),
    rider(11,{routeNum:'2'}),rider(12,{destinationStop:stop}),rider(13,{destinationStop:{s:8}})],
  networkBusDoors(b){b.passengers.pop();},
  beginBoarding(q,x,y){
    if(q.citizenSlot===7)return false;
    assert(x<pose.x&&y>pose.y);
    q.boarding=true;q.boardingVehicle=bus;accepted.push(q.citizenSlot);return true;
  }
};
for(const patch of [{wait:0},{stopProfileSpeed:.2},{s:stop.s+.2},{doorOpen:0},{retired:true},{source:'live'},{source:'stale'}]){
  assert.equal(Drivers.__busDoors({...bus,...patch},pose,R),0);
  assert.equal(bus.passengers.length,12);
}
const alight=R.networkBusDoors;R.networkBusDoors=()=>{};
assert.equal(Drivers.__busDoors(bus,pose,{...R,peds:[rider(100)]}),0);
R.networkBusDoors=alight;
assert.equal(Drivers.__busDoors(bus,pose,R),1);
assert.deepEqual(accepted,[8]);
assert.equal(bus.boarders[0],R.peds[8]);
for(const i of [2,5,7,9,10,11,12,13])assert.equal(R.peds[i].transitPlan.cancelled,true);
for(const i of [1,3,4,8])assert(!R.peds[i].transitPlan.cancelled);
assert.equal(Drivers.__busDoors(bus,pose,R),0);
assert.equal(bus.passengers.length,11,'repeated door callback unloaded twice');
bus.boarders=null;bus.passengers.length=10;
const waiting=rider(10,{}, {transitWaitElapsed:10}),passers=[{x:10,y:10},{x:10,y:10},{x:10,y:10}];
R.peds=[...passers,rider(11),rider(12),waiting];
R.beginBoarding=q=>{q.boarding=true;return true;};
assert.equal(Drivers.__busDoors(bus,pose,R),3);
assert.equal(bus.boarders[0],waiting);
assert(!waiting.transitPlan.cancelled);
assert(passers.every(p=>!p.boarding&&!p.gone));
for(const kind of ['bus','trolleybus'])for(const side of [-1,1])for(let i=0;i<16;i++){
  const ang=i*Math.PI/8,dx=Math.cos(ang),dy=Math.sin(ang),body=VehicleGeometry.size(kind);
  const platform={x:10-dy*side,y:10+dx*side};
  for(let slot=0;slot<3;slot++){
    const p=Drivers.busDoorPoint({...pose,ang},platform,kind,slot);
    const x=p.x-10,y=p.y-10;
    assert(Math.abs(y*dx-x*dy-side*body.w)<1e-8);
    assert(Math.abs(x*dx+y*dy-(1-slot)*body.l*.65)<1e-8);
    const actual=Drivers.busDoorPoint({...pose,ang},platform,kind,slot,0,bus);
    assert(Math.abs((actual.y-10)*dx-(actual.x-10)*dy-body.w)<1e-8);
  }
}
`)(require('node:assert/strict'));
console.log('Bus door admission and rotated coach geometry passed');

// Exercise the same stable vehicle profile lookup used by WebGL even when
// the GLB has not been downloaded yet.
const profiles=require('node:fs').readFileSync(require.resolve('../game/js/vehicleassets.js'),'utf8');
new Function('assert',prefix+source+'\n'+profiles+`
for(const kind of ['bus','trolleybus']){
 const seen=new Set();
 for(let i=0;i<200&&seen.size<SofiaVehicles.profiles[kind].length;i++){
  const id='sim:'+kind+':'+i,profile=SofiaVehicles.transitProfile(kind,id);
  if(seen.has(profile.id))continue;
  seen.add(profile.id);
  for(let turn=0;turn<16;turn++){
   const ang=turn*Math.PI/8,dx=Math.cos(ang),dy=Math.sin(ang);
   const p={x:10,y:15,ang},stop={x:p.x-dy,y:p.y+dx,s:8};
   const end={s:12},bus={id,kind,stop:0,num:'1',dir:1,s:8,wait:1,doorOpen:1,stopProfileSpeed:0,r:{id:'out',stops:[stop,end]}};
   const R={peds:Array.from({length:4},()=>({x:stop.x,y:stop.y,transitLeg:'waiting',
     transitPlan:{vehicleId:id,kind,runId:'out',routeNum:'1',dir:1,boardStop:stop,destinationStop:end,errandTarget:p}})),
     beginBoarding(q,x,y){q.boarding=true;q.tx=x;q.ty=y;return true;}};
   assert.equal(Drivers.__busDoors(bus,p,R),profile.doors.length);
   for(const [j,q] of bus.boarders.entries()){
    const x=q.tx-p.x,y=q.ty-p.y,body=VehicleGeometry.size(kind);
    assert(Math.abs(x*dx+y*dy-profile.doors[j]*body.l)<1e-8);
    assert(Math.abs(y*dx-x*dy-body.w)<1e-8);
   }
   const exit=Drivers.busDoorPoint(p,stop,kind,1,.145,bus);
   assert(Math.abs((exit.x-p.x)*dx+(exit.y-p.y)*dy-profile.doors[1]*VehicleGeometry.size(kind).l)<1e-8);
  }
 }
 assert.equal(seen.size,SofiaVehicles.profiles[kind].length);
}
`)(require('node:assert/strict'));
