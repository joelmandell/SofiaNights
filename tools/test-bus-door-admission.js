#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const source=code.replace('__busRoutes:()=>busRoutes,','__busDoors:busDoors, __busRoutes:()=>busRoutes,');
new Function('assert',prefix+source+`
const stop={x:11,y:10,s:3},pose={x:10,y:10,ang:Math.PI/2};
const bus={id:'coach',kind:'bus',dir:1,stop:0,r:{id:'out',stops:[stop]},passengers:Array(12).fill({})};
const rider=(i,plan={},state={})=>({x:11,y:10,citizenSlot:i,state:'routineWait',transitLeg:'waiting',
  transitPlan:{vehicleId:bus.id,runId:bus.r.id,dir:1,boardStop:stop,...plan},...state});
const accepted=[],R={
  peds:[rider(0,{cancelled:true}),rider(1,{boardStop:{s:3.1}}),rider(2,{dir:-1}),
    rider(3,{runId:'other'}),rider(4,{vehicleId:'other'}),rider(5,{}, {transitLeg:'approach'}),
    rider(6,{}, {gone:true}),rider(7),rider(8),rider(9)],
  networkBusDoors(b){b.passengers.pop();},
  beginBoarding(q,x,y){
    if(q.citizenSlot===7)return false;
    assert(x>pose.x&&y>pose.y);
    q.boarding=true;accepted.push(q.citizenSlot);return true;
  }
};
assert.equal(Drivers.__busDoors(bus,pose,R),1);
assert.deepEqual(accepted,[8]);
assert.equal(bus.boarders[0],R.peds[8]);
for(const i of [2,5,7,9])assert.equal(R.peds[i].transitPlan.cancelled,true);
for(const i of [1,3,4,8])assert(!R.peds[i].transitPlan.cancelled);
const waiting=rider(10);
R.peds=[{x:10,y:10},{x:10,y:10},{x:10,y:10},waiting];
R.beginBoarding=q=>{q.boarding=true;return true;};
assert.equal(Drivers.__busDoors(bus,pose,R),3);
assert.equal(bus.boarders[0],waiting);
assert(!waiting.transitPlan.cancelled);
for(const kind of ['bus','trolleybus'])for(const side of [-1,1])for(let i=0;i<16;i++){
  const ang=i*Math.PI/8,dx=Math.cos(ang),dy=Math.sin(ang),body=VehicleGeometry.size(kind);
  const platform={x:10-dy*side,y:10+dx*side};
  for(let slot=0;slot<3;slot++){
    const p=Drivers.busDoorPoint({...pose,ang},platform,kind,slot);
    const x=p.x-10,y=p.y-10;
    assert(Math.abs(y*dx-x*dy-side*body.w)<1e-8);
    assert(Math.abs(x*dx+y*dy-(1-slot)*body.l*.65)<1e-8);
  }
}
`)(require('node:assert/strict'));
console.log('Bus door admission and rotated coach geometry passed');
