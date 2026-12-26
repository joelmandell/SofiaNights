'use strict';
// Ride the real N4 terminal circuit, a road-validated turn and a tram cab
// change. These are player-camera fixtures, independent of live feeds.
const {prefix,code}=require('./traffic-fixture-harness');
const fs=require('node:fs');
const view=['ride','walk'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
new Function('assert',prefix+code+'\n'+view+`
Drivers.update(.001,null);
const buses=Drivers.buses.slice(),trams=Trams.__fleet().slice();
Drivers.fleet.length=Drivers.buses.length=Trams.__fleet().length=0;
Drivers.__indexVehicles();
let blocked=false;
const world={walkable:()=>true,vehicleAt:()=>blocked,boardable:SofiaRide.near,
 rideVehicle:SofiaRide.vehicle,exitPoint:SofiaRide.exitPoint};
const rider=WalkCamera.create();
function board(b,tram=false){
 const car=SofiaRide.vehicle({kind:tram?'tram':b.kind,id:b.id});
 assert(car.stop);
 assert(rider.start(world,car.x+.4,car.y));
 assert(rider.board(b.id),'could not board '+b.id);
 assert.equal(rider.ride.id,b.id);
 assert.equal(rider.ride.currentStop,car.currentStop);
}
function service(id){
 const b=buses.find(b=>b.r.id===id);
 assert(b);
 const r=b.r;
 Object.assign(b,{s:r.stops.at(-1).s,stop:r.stops.length-1,wait:2,bay:0,dir:1,layover:0,retired:false,finishing:false});
 Drivers.buses.splice(0,Drivers.buses.length,b);
 return b;
}
for(const id of ['N4:shape:q2hjsg','9:shape:e9pyb8']){
 const b=service(id),run=b.r,back=run.returnPath;
 assert(run.throughReturn||Drivers.canTurnCoach(run));
 board(b);
 const next=back.stops[0];
 assert.equal(rider.ride.nextStop,next.n);
 assert(rider.ride.nextStopEn&&rider.ride.announcement!=null);
 assert(rider.requestStop());
 b.wait=0;Drivers.__indexVehicles();
 let turn=false,joined=false;
 for(let i=0;i<3800&&rider.ride;i++){
  Drivers.__tickOfflineBus(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
  rider.update(.05);
  turn||=!!b.turning;joined||=b.r===back;
  if(rider.ride){
   assert(rider.ride.requested);
   assert.equal(rider.ride.nextStop,next.n,'lost upcoming stop at '+b.s);
   assert.equal(rider.ride.visits,0);
  }
 }
 assert(joined&&(turn||run.throughReturn),'missed return '+id+' '+b.s+' '+b.waitReason);
 assert.equal(rider.takeRideMessage(),'arrived');
 assert.equal(b.r,back);assert.equal(b.s,next.s);
 rider.stop();
}
// A verified stationary continuation may have to wait for the new
// road reservation. The coach remains occupied, never open for boarding.
const b=service('5:shape:1sbki07');
b.r=b.r.returnPath;
const run=b.r,back=run.returnPath;
Object.assign(b,{s:run.stops.at(-1).s,stop:run.stops.length-1});
board(b);
const target=back.stops[0].n;
assert.equal(rider.ride.nextStop,target);
b.wait=0;
for(;b.s<run.len;){b.s=Math.min(run.len,b.s+.08);rider.update(.05);}
Object.assign(b,{terminalHold:true,layover:1});
rider.update(.05);assert.equal(rider.ride.nextStop,target);
Object.assign(b,{layover:0,pendingReturn:back,retired:true,transitionBlocked:true});
rider.update(.05);assert.equal(rider.ride.nextStop,target);
assert(!SofiaRide.near(rider.pose.x,rider.pose.y));
b.pendingReturn=null;
rider.update(.05);assert(!rider.ride&&rider.takeRideMessage()==='ended');
rider.stop();
// Empty returns cannot provide passenger stops. Suppress both the
// approaching offer and the door at the final stop, then auto-alight.
const end=service('5:shape:1b4r1dw'),last=end.r.stops.at(-1);
assert(!end.r.returnPath.stops.length);
const p=Drivers.placeBus(end);
assert(!SofiaRide.near(p.x,p.y));
end.wait=0;end.s-=.8;
assert(!SofiaRide.near(last.x,last.y));
end.stop=0;end.s=end.r.stops[end.stop].s;end.wait=2;board(end);
assert.equal(rider.ride.nextStop,end.r.stops[1].n,'underground stops must still be announced');
end.wait=0;
while(end.s<last.s){end.s=Math.min(last.s,end.s+.15);rider.update(.05);}
end.wait=1;end.stop=end.r.stops.length-1;blocked=true;
rider.update(.05);assert(rider.ride&&rider.takeRideMessage()==='unsafe');
blocked=false;end.wait=0;end.s+=.02;rider.update(.05);
assert(!rider.ride&&rider.takeRideMessage()==='arrived');
rider.stop();
const subwayOnly=service('7:shape:1xxims1');
Object.assign(subwayOnly,{stop:0,s:subwayOnly.r.stops[0].s});
const underground=SofiaRide.sample(subwayOnly,subwayOnly.kind);
assert(underground.terminal&&underground.nextStop,'no surface landing on remaining trip');
assert(!SofiaRide.near(underground.x,underground.y));
Drivers.buses.length=0;Drivers.__indexVehicles();
// A short working calls at the same named platform on its way back.
// Preserve the actual seat orientation and distinguish the second visit.
const tram=trams.find(t=>t.id==='tram:sim:TM28:0:0');
Trams.__fleet().push(tram);
const at=tram.path.stops.at(-1);
Object.assign(tram,{s:at.s,dir:1,dwell:.1,at,parked:false,finishing:false,bodySign:1});
board(tram,true);
assert.equal(rider.ride.nextStop,at.n);
assert(rider.requestStop());
let reversed=false;
for(let i=0;i<800&&rider.ride;i++){
 const before=rider.pose.heading,dir=tram.dir;
 Trams.update(.05);rider.update(.05);
 if(dir!==tram.dir){
   reversed=true;
   assert(Math.cos(before-rider.pose.heading)>.995,'seat rotated during cab switch');
 }
}
assert(reversed&&tram.at===at);
assert(!rider.ride&&rider.takeRideMessage()==='arrived');
tram.finishing=true;
assert(!SofiaRide.near(rider.pose.x,rider.pose.y));
`)(require('node:assert/strict'));
