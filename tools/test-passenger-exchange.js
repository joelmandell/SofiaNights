'use strict';
// Two actual production departures, two unrelated parties, one simulation
// clock. Keep all passenger transfers on the production admission path.
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,_citizenSerial:1000});
Drivers.update(0,R);Drivers.__updateBuses(0,R);
Drivers.fleet.length=0;
const routes=['N1:shape:ncw89d','1:shape:pun1sw'];
const vehicles=routes.map(id=>Drivers.buses.find(b=>b.r.id===id));
Drivers.buses.splice(0,Infinity,...vehicles);
function prepare(bus,i,destination){
 const stop=bus.r.stops[i],end=bus.r.stops[destination];
 const pose=Drivers.placeBus({...bus,s:stop.s,bay:1});
 const access=R.busStopAccess(stop,stop,stop,pose);
 assert(access&&end);
 const p=R.makePed(access.x,access.y);
 assert.equal(p.citizenSlot,undefined);
 const plan={vehicleId:bus.id,runId:bus.r.id,routeNum:String(bus.num),kind:bus.kind,
   dir:1,boardStop:stop,destinationStop:end,errandTarget:{x:end.x+.6,y:end.y+.6}};
 Object.assign(p,{transitLeg:'waiting',transitPlan:plan,state:'routineWait',sp:.55});
 Object.assign(bus,{s:stop.s-.001,stop:i-1,dir:1,v:.5,stopProfileSpeed:.1,
   retired:false,doorOpen:0,bay:1,wait:0,layover:0,passengers:[]});
 R.peds.push(p);
 return {bus,stop,end,p,pose,plan};
}
const a=prepare(vehicles[0],0,4),b=prepare(vehicles[1],4,5);
const late={...a.p,transitLeg:'to-stop',transitPlan:{...a.plan}};
const passer={...a.p,state:'walk',transitLeg:null,transitPlan:null};
R.peds.unshift(passer,late);
const tick=()=>{g.vt+=.05;Drivers.__tickOfflineBus(.05,R);};
tick();
for(const {bus,p,stop} of [a,b]){
 assert.equal(bus.pendingDoors,stop);
 assert.equal(bus.doorOpen,0);
 assert.equal(bus.s,stop.s);
 assert(!p.boarding&&!p.gone);
}
for(let step=0;step<12&&!a.p.boarding;step++){
 tick();
 for(const {bus,stop,p} of [a,b]){
  assert.equal(bus.s,stop.s);
  assert.equal(bus.stopProfileSpeed,0);
  assert(!p.gone&&!p.inTransit);
  if(p.boarding)assert.equal(bus.doorOpen,1);
 }
}
for(const {bus,p} of [a,b]){
 assert.deepEqual(bus.boarders,[p]);
 assert.equal(p.boardingVehicle,bus);
 assert(!R.completeBoarding(p),'remote rider was moved to the door');
}
assert(late.transitPlan.cancelled&&!late.boarding&&!late.gone);
assert(!passer.gone&&!passer.boarding&&!passer.transitPlan);
// Let the first rider walk. Delay the other rider but keep its reservation.
for(let step=0;step<75&&!a.p.inTransit;step++){
 R.updatePed(a.p,.05);
 if(Math.hypot(a.p.x-a.p.tx,a.p.y-a.p.ty)<.1)assert(R.completeBoarding(a.p));
 tick();
 assert.equal(b.bus.s,b.stop.s);assert.equal(b.bus.doorOpen,1);
}
assert(a.p.inTransit&&a.p.gone&&!R.completeBoarding(a.p));
R.retireDepartedPeds();
assert.deepEqual(a.bus.passengers,[a.p]);
assert(!R.peds.includes(a.p)&&R.peds.length===3);
assert.equal(b.bus.passengers.length,0);
assert(R.peds.includes(b.p)&&b.p.boarding&&!b.p.gone);
// A direction change between admission and transfer cancels the claim.
b.bus.dir=-1;
assert(!R.completeBoarding(b.p)&&!b.p.boarding&&!b.p.gone&&!b.p.inTransit);
assert.equal(b.p.tx,b.plan.errandTarget.x);assert.equal(b.p.ty,b.plan.errandTarget.y);
assert.equal(b.bus.passengers.length,0);
b.bus.dir=1;
for(let step=0;step<20;step++){
 const prior=a.bus.doorOpen;
 tick();
 if(prior>0)assert.equal(a.bus.s,a.stop.s);
}
assert(a.bus.s>a.stop.s&&a.bus.doorOpen===0);
assert(b.bus.s>b.stop.s&&b.bus.doorOpen===0);
// N1 has two separate, identically named occurrences at Alexander I.
// Neither may unload a passenger for ul. 6-ti septemvri.
const [first,second]=a.bus.r.stops.slice(2,4);
assert(first.n===second.n&&second.s>first.s);
Drivers.buses.splice(1);
for(const stop of [first,second,a.end]){
 const b=a.bus;
 Object.assign(b,{s:stop.s-.001,bay:1,wait:0,doorOpen:0,stopProfileSpeed:.1});
 tick();
 assert.equal(b.pendingDoors,stop);assert.deepEqual(b.passengers,[a.p]);
 for(let step=0;step<12&&b.pendingDoors;step++){
  assert(a.p.inTransit&&!R.peds.includes(a.p));
  tick();
 }
 assert.equal(b.s,stop.s);assert.equal(b.doorOpen,1);
 if(stop!==a.end)assert.deepEqual(b.passengers,[a.p]);
}
assert(!a.p.gone&&!a.p.inTransit&&a.bus.passengers.length===0);
assert.equal(R.peds.filter(p=>p===a.p).length,1);
assert.equal(R.peds.length,4);
const coach=Drivers.placeBus(a.bus),side=(x,y)=>(y-coach.y)*coach.ux-(x-coach.x)*coach.uy;
assert(side(a.end.x,a.end.y)<0,'expected a marker on the wrong side of N1');
assert(side(a.p.x,a.p.y)>VehicleGeometry.size(a.bus.kind).w+.1);
const landing=a.p.path[0];
assert(side(landing.x,landing.y)>.19&&!R.onTrack(landing.x,landing.y)&&!R.onCarriageway(landing.x,landing.y));
assert(!R.networkBusDoors(a.bus,a.end),'repeated exit duplicated a passenger');
// Repeat the visit at a clipped service terminal. Two different riders use
// the same portal. An occupied door holds the second rider off the street.
const {bus,end}=a;
const riders=Array.from({length:2},()=>Object.assign(R.makePed(0,0),{
 state:'transit',gone:true,inTransit:true,transitLeg:'riding',sp:.55,
 transitPlan:{...a.plan,errandTarget:{x:54.45,y:46.5}}
}));
for(let step=0;step<40&&a.p.crossingEmergencyId;step++)R.updatePed(a.p,.05);
assert(!a.p.crossingEmergencyId&&!a.p.clearanceVehicle);
for(let step=0;step<25;step++)R.updatePed(a.p,.05);
Object.assign(bus,{s:end.s-.001,bay:1,wait:0,doorOpen:0,stopProfileSpeed:.1,
 r:{...bus.r,stops:bus.r.stops.filter(st=>st.s<=end.s),len:end.s,returnPath:null},
 passengers:[...riders]});
for(let step=0;step<18;step++)tick();
assert(bus.pendingDoors===end&&bus.pendingAlight&&bus.doorOpen===1);
assert(!bus.layover&&!bus.retired&&bus.s===end.s);
assert.deepEqual(bus.passengers,[riders[0]]);assert(R.peds.includes(riders[1])&&!R.peds.includes(riders[0]));
const berth=Drivers.placeBus(bus);
for(let step=0;step<150&&bus.passengers.length;step++){
 R.updatePed(riders[1],.05);
 tick();
 assert.deepEqual(Drivers.placeBus(bus),berth);
}
assert.equal(bus.passengers.length,0);
assert.equal(new Set(R.peds).size,6);assert(riders.every(p=>R.peds.includes(p)&&!p.gone&&!p.inTransit));
assert(Math.hypot(riders[1].x-riders[0].x,riders[1].y-riders[0].y)>=.30);
for(let step=0;step<100&&!bus.layover;step++){
 for(const p of riders)R.updatePed(p,.05);
 tick();
}
assert(bus.layover>0&&bus.terminalHold&&!bus.retired&&bus.doorOpen===0);
console.log('Terminal layover waits for two distinct exits and closing travel');
console.log('Simultaneous N1 and trolleybus 1, delayed and absent riders, direction, repeated stop names and kerb-side exit passed');
`)(require('node:assert/strict'));
