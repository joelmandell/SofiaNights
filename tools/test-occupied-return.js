#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');

// Exercise a real terminal and a car using a legal lane, with their own
// clock and fleet. Staging a terminal arrival inside the 60-second city
// replay can put it *inside* a queue that was never approaching this bus.
const pairedReturnChecks=`
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.__updateBuses(0,R);
const pairedRoute=Drivers.__busRoutes().find(r=>r.returnPath&&!r.throughReturn);assert(pairedRoute,'no matched in-board return route');
const pairedBus=Drivers.buses.find(b=>b.kind===pairedRoute.kind&&String(b.num)===String(pairedRoute.num));assert(pairedBus,'no vehicle for paired line');
const graph=Drivers.__roundTest();
const outbound=pairedRoute,stop=Drivers.placeBus({...pairedBus,r:outbound,s:outbound.len,bay:0});
const start=Drivers.placeBus({...pairedBus,r:outbound.returnPath,s:0,bay:0});
const overlaps=(car,bus)=>Drivers.__vehicleFootprintsOverlap(pairedBus.kind,bus,car.kind,Drivers.place(car));
Object.assign(pairedBus,{r:pairedRoute,wait:0,stop:-1,bay:0,retired:false,s:outbound.len,layover:0,pendingReturn:null,fadeRemaining:0,fadeInRemaining:0});

const terminalGap=Math.hypot(outbound.pts.at(-1)[0]-outbound.returnPath.pts[0][0],outbound.pts.at(-1)[1]-outbound.returnPath.pts[0][1]);
assert(terminalGap<.18,'matched bus return has a visible terminal gap: '+terminalGap);
Drivers.buses.splice(0,Drivers.buses.length,pairedBus);
Drivers.seed(0);Drivers.__pauseAdmission();

// On OSM way 53562667 a departing sedan passes clear of the terminal
// but initially blocks the trolleybus's change of direction. It must
// physically drive out of the bay before the return can take ownership.
const e=graph.edges.find(q=>q.sourceWayId==='53562667'&&q.direction==='forward'&&
  !q.closed&&q.len>2.7&&Math.hypot(q.a.x-stop.x,q.a.y-stop.y)<.8);
assert(e,'missing mapped terminal exit lane');
const next=e.b.out.find(q=>q!==e.twin&&!q.closed&&!q.round&&graph.legalTurn(e,q,'sedan'));
assert(next,'terminal car needs a legal continuation');
const lane=graph.laneOffset(e,0,'sedan'),car={id:'terminal-sedan',kind:'sedan',e,next,s:.39,off:lane.off,lane:lane.idx,
  v:.08,speed:.08,seed:4,distance:0,stuck:0,junctions:new Set()};
Drivers.fleet.push(car);Drivers.__indexVehicles();
const occupied=()=>Drivers.nearbyVehicles(start.x,start.y,1,false).some(q=>q.actor!==pairedBus&&Drivers.__vehicleFootprintsOverlap(pairedBus.kind,start,q.kind,q.p));
const advance=()=>{
  const prior=car.s;
  g.vt=(g.vt||0)+.05;Drivers.update(.05,R);
  const pose=Drivers.place(car);
  assert(Drivers.fleet.includes(car)&&car.s>prior&&car.s-prior<=.004001,'sedan did not move continuously along the mapped lane');
  assert(Drivers.__roadClear(car.kind,pose.x,pose.y,pose.ang),'terminal sedan left the road');
  assert(!overlaps(car,Drivers.placeBus(pairedBus)),'sedan collided with visible trolleybus');
};
assert(occupied()&&!overlaps(car,stop),'fixture must obstruct only the return');
advance();
assert(pairedBus.layover>0&&pairedBus.terminalHold&&pairedBus.r===outbound,'bus did not remain present through its terminal dwell');
pairedBus.layover=.01;advance();
assert(pairedBus.retired&&pairedBus.r===outbound&&Drivers.visibleBuses.includes(pairedBus),'matched bus skipped its visible transition fade');
for(let i=0;i<20;i++)advance();
assert(pairedBus.transitionBlocked&&occupied(),'occupied return did not hold for the departing sedan');
let held=0;
for(let i=0;i<40&&pairedBus.transitionBlocked;i++){
  assert(pairedBus.retired&&pairedBus.pendingReturn===outbound.returnPath&&Drivers.visibleBuses.includes(pairedBus)&&Drivers.busOpacity(pairedBus)===1,'blocked trolleybus disappeared or lost its trip');
  const wasOccupied=occupied();
  advance();held++;
  if(pairedBus.transitionBlocked)assert(wasOccupied,'return did not resume when departure cleared');
  else assert(!occupied(),'bus left before the car had cleared its return');
}
assert(held>0&&car.distance>.1,'missing real departure clearance');
assert(pairedBus.r===outbound.returnPath&&pairedBus.s<.1&&!pairedBus.retired&&pairedBus.fadeInRemaining>0,
  'matched bus did not resume on connected return: '+JSON.stringify({id:pairedBus.id,r:pairedBus.r.id,expected:outbound.returnPath?.id,s:pairedBus.s,retired:pairedBus.retired,fade:pairedBus.fadeRemaining,fadeIn:pairedBus.fadeInRemaining,pending:pairedBus.pendingReturn?.id,service:pairedBus.servicePath?.id}));
return {way:e.sourceWayId,service:pairedBus.num,held,travel:car.distance,returned:pairedBus.r.id};
`;
console.log('Occupied return passed:',new Function('assert',prefix+code+'\n'+pairedReturnChecks)(require('node:assert/strict')));

// Only buses advance during these offline handoff probes. Use a fresh
// world so an unrelated car from the preceding rush-hour run cannot
// remain frozen on top of the selected return pose.
const handoffChecks=`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.seed(0);
const boundaryRun=Drivers.__busRoutes().find(r=>!r.returnPath&&Math.min(r.pts.at(-1)[0],r.pts.at(-1)[1],GRID-r.pts.at(-1)[0],GRID-r.pts.at(-1)[1])<.02);
assert(boundaryRun,'no unmatched bus run ending at the board edge');
const boundaryBus=Drivers.buses.find(b=>b.r===boundaryRun)||Drivers.buses[0];
assert(boundaryBus,'missing simulated bus for boundary run');
const heldNode={x:2,y:3};
Object.assign(boundaryBus,{r:boundaryRun,servicePath:boundaryRun,s:boundaryRun.len-.01,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,bay:1,junctions:new Set()});
assert(Drivers.__claimJunction(boundaryBus,heldNode,100),'could not add held-crossing fade fixture');
R.peds=[];
Drivers.__tickOfflineBus(.05,R);
const boundaryPose=Drivers.placeBus(boundaryBus);
assert(boundaryBus.retired&&boundaryBus.fadeRemaining>0,'unmatched boundary bus did not enter fade-out');
assert(Math.abs(boundaryBus.bay-.87)<1e-6,'boundary fade reset the smoothed curb offset and shifted the bus laterally');
assert(Drivers.__junctionHeld(boundaryBus,heldNode),'visible fading bus released its junction claim before clearing');
assert(Drivers.visibleBuses.includes(boundaryBus),'fading boundary bus left the visible fleet');
assert(Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'visible fading bus lost collision occupancy');
assert(Drivers.busOpacity(boundaryBus)===1,'boundary bus was not fully visible at retirement');
Drivers.__tickOfflineBus(.3,R);
assert(Drivers.busOpacity(boundaryBus)===1,'boundary bus became translucent during route retirement');
assert(Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'fading bus stopped occupying its collision bucket before disappearing');
Drivers.__tickOfflineBus(1,R);
assert(!Drivers.__junctionHeld(boundaryBus,heldNode),'fully faded bus retained its junction claim');
assert(Drivers.busOpacity(boundaryBus)===1&&!Drivers.visibleBuses.includes(boundaryBus),'fully faded boundary bus remained visible');
assert(!Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'fully faded bus retained collision occupancy');
const reciprocal=Drivers.__busRoutes().find(r=>r.returnPath&&!r.throughReturn);
assert(reciprocal,'no reciprocal route fixture');
const reciprocalBus=Drivers.buses.find(b=>b.r===reciprocal)||Drivers.buses[1];
Object.assign(reciprocalBus,{r:reciprocal,servicePath:reciprocal,s:reciprocal.len,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,fadeInRemaining:0,bay:.5,junctions:new Set()});
const oldEnd=reciprocal.pts.at(-1),returnPath=reciprocal.returnPath;
assert(Math.hypot(oldEnd[0]-returnPath.pts[0][0],oldEnd[1]-returnPath.pts[0][1])<1e-4,'return geometry does not start at the old terminal');
Drivers.__tickOfflineBus(.05,R);
assert(reciprocalBus.layover>0&&reciprocalBus.terminalHold&&!reciprocalBus.retired&&Drivers.busOpacity(reciprocalBus)===1,'reciprocal terminal did not remain visible during dwell');
let rp=Drivers.placeBus(reciprocalBus);
assert(Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'reciprocal terminal lost collision occupancy');
reciprocalBus.layover=.01;
Drivers.__tickOfflineBus(.05,R);
assert(reciprocalBus.retired&&Drivers.visibleBuses.includes(reciprocalBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'matched bus did not retain occupancy during transition fade');
const returnCandidate=Drivers.placeBus({...reciprocalBus,r:returnPath,s:0,bay:0}),returnSize=VehicleGeometry.size(reciprocalBus.kind),returnUx=Math.cos(returnCandidate.ang),returnUy=Math.sin(returnCandidate.ang),cornerPed={x:returnCandidate.x+returnUx*(returnSize.l-.01)-returnUy*(returnSize.w-.005),y:returnCandidate.y+returnUy*(returnSize.l-.01)+returnUx*(returnSize.w-.005),state:'crossing'},cornerDistance=Math.hypot(cornerPed.x-returnCandidate.x,cornerPed.y-returnCandidate.y);
assert(cornerDistance>Math.hypot(returnSize.l,returnSize.w)/2+.12&&cornerDistance<=Math.hypot(returnSize.l,returnSize.w)+.12,'front-corner fixture does not distinguish the under-sized pedestrian query');
R.nearPeds=(x,y,r)=>Math.hypot(cornerPed.x-x,cornerPed.y-y)<=r?[cornerPed]:[];
const returnBlocker={id:'return-footprint-blocker'},blockerPose={x:returnCandidate.x,y:returnCandidate.y,ang:returnCandidate.ang};
const terminalClaim={x:-20,y:-20};
assert(Drivers.__claimJunction(reciprocalBus,terminalClaim,100),'could not add retained terminal claim');
Drivers.__tickOfflineBus(1,R);
assert(reciprocalBus.retired&&reciprocalBus.transitionBlocked&&Drivers.visibleBuses.includes(reciprocalBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'blocked return pose did not remain faintly visible and indexed');
assert(Drivers.__junctionHeld(reciprocalBus,terminalClaim),'blocked return released its occupied terminal crossing');
R.nearPeds=()=>[];
R.networkTrams=[{x:returnCandidate.x,y:returnCandidate.y,dx:returnUx,dy:returnUy,source:'sim'}];
Drivers.__tickOfflineBus(.05,R);
assert(reciprocalBus.transitionBlocked,'overlapping tram snapshot did not block return entry');
R.networkTrams=[];
Drivers.__tickOfflineBus(.05,R,{actor:returnBlocker,kind:'sedan',p:blockerPose});
assert(reciprocalBus.transitionBlocked,'overlapping vehicle footprint did not block return entry');
Drivers.__tickOfflineBus(.05,R);
assert(reciprocalBus.r===returnPath&&reciprocalBus.s===0&&!reciprocalBus.retired,'matched bus failed to switch onto its connected return');
assert(!Drivers.__junctionHeld(reciprocalBus,terminalClaim),'successful return retained stale terminal junction claim');
assert(Drivers.busOpacity(reciprocalBus)===1&&Drivers.visibleBuses.includes(reciprocalBus),'returning bus became translucent during its route switch');
for(let i=0;i<8;i++){Drivers.__tickOfflineBus(.05,R);
rp=Drivers.placeBus(reciprocalBus);
assert(VehicleGeometry.roadClear('bus',rp.x,rp.y,rp.ang),'return transition left its validated road geometry');
}assert(Drivers.busOpacity(reciprocalBus)===1&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'returning bus became translucent or lost collision occupancy');
const interiorPath=Drivers.__busRoutes().find(r=>!r.returnPath&&Math.min(r.pts.at(-1)[0],r.pts.at(-1)[1],GRID-r.pts.at(-1)[0],GRID-r.pts.at(-1)[1])>=.02);
assert(interiorPath,'no unmatched interior endpoint fixture');
const interiorHasTerminalStop=interiorPath.stops.some(st=>interiorPath.len-st.s<=.32);
const interiorBus=Drivers.buses.find(b=>b.r===interiorPath)||Drivers.buses[1];
Drivers.buses.splice(0,Drivers.buses.length,interiorBus);
Object.assign(interiorBus,{r:interiorPath,servicePath:interiorPath,s:interiorPath.len,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,fadeInRemaining:0,bay:0,terminalHold:false,junctions:new Set()});
Drivers.__tickOfflineBus(.05,R);
if(interiorHasTerminalStop)assert(interiorBus.layover>0&&interiorBus.terminalHold&&Drivers.visibleBuses.includes(interiorBus),'mapped-stop interior layover vanished during dwell');
else assert(interiorBus.retired&&interiorBus.layover===0&&!interiorBus.terminalHold&&Drivers.visibleBuses.includes(interiorBus),'unmatched interior endpoint claimed an unsupported terminal dwell');
rp=Drivers.placeBus(interiorBus);
assert(Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus),'unmatched interior terminal lost collision occupancy');
if(interiorHasTerminalStop){interiorBus.layover=.01;
Drivers.__tickOfflineBus(.05,R);
}assert(interiorBus.retired&&Drivers.visibleBuses.includes(interiorBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus),'interior bus did not fade while remaining collision-visible');
Drivers.__tickOfflineBus(1,R);
assert(!Drivers.visibleBuses.includes(interiorBus)&&!Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus)&&interiorBus.dispatchWait>0,'interior bus vanished without clearing collision or dispatch hold');

`;
new Function('assert',prefix+code+'\n'+handoffChecks)(require('node:assert/strict'));
