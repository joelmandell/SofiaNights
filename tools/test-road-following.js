'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),fleet=Drivers.fleet;
const e=g.edges.find(e=>e.len>7&&!e.round&&e.lanes===1&&!e.crossingStart&&!e.parkingBay);
assert(e);
const off=g.laneOffset(e,0,'sedan').off;
const size=VehicleGeometry.size('sedan');
const gap=2*size.l+.065;
const template=fleet[0];
function run({reverse=false,leaderSpeed=0,maxspeed=null,steps=[.05],hold=false}={}){
 const edge={...e,road:{...e.road,maxspeed}};
 const car=(id,s)=>({...template,id:'car:'+id,e:edge,s,off,lane:0,kind:'sedan',
    speed:.55,v:.65,prev:null,parking:null,chosen:true,change:null,next:null,goal:null,
    distance:0,junctions:new Set(),stuck:0,retiring:null});
 const front=car(10,2+gap+.115),rear=car(11,2);
 // Only the reported progress differs. The two leaders have identical
 // throttle and the same physical position after the next update.
 front.progressSpeed=leaderSpeed;
 if(hold)front.v=.0001;
 fleet.splice(0,Infinity,...(reverse?[rear,front]:[front,rear]));
 Drivers.__indexVehicles();
 const log=[];
 for(const dt of steps){
  const before=rear.s;
  Drivers.update(dt,null);
  assert(rear.s>=before&&front.s-rear.s>=gap-1e-8,'lost the bumper reserve');
  assert(!Drivers.__vehicleFootprintsOverlap(rear.kind,Drivers.place(rear),front.kind,Drivers.place(front),0));
  log.push([rear.speed,rear.s,rear.braking,front.s]);
 }
 return log;
}
const stopped=run()[0],moving=run({leaderSpeed:.55})[0];
assert(stopped[2]&&stopped[0]<moving[0]&&stopped[1]<moving[1]);
assert.equal(stopped[3],moving[3]);
assert.equal(run({maxspeed:18})[0][0],.2);
assert(Math.abs(run({maxspeed:'10 mph'})[0][0]-16.09344/90)<1e-8);
assert.deepEqual(run({maxspeed:'signals'}),[stopped]);
const steps=Array.from({length:75},(_,i)=>[.016,.05,.034,.025,.075][i%5]);
const queue=run({steps,hold:true});
assert.deepEqual(run({steps,reverse:true,hold:true}),queue);
assert(queue.at(-1)[0]<.02);
assert.deepEqual(run({steps,reverse:true}),run({steps}));
assert.deepEqual(run({steps:[.1]})[0],run({steps:[.05,.05]})[1]);
console.log('Road following passed',e.id,{stopped,moving,updates:steps.length});
`)(require('node:assert/strict'));
