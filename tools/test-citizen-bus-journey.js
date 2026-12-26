#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.__updateBuses(0,R);
let planned=null;
outerPlan:for(const candidateBus of Drivers.visibleBuses){
  if(candidateBus.source==='live'||candidateBus.source==='stale')continue;
  for(const board of candidateBus.r.stops){
    for(const destination of candidateBus.r.stops){
      if(destination.s-board.s<20)continue;
      for(const target of g.buildings){
        if(target.state==='build')continue;
        const door=R.doorOf(target);if(Math.hypot(door.x-destination.x,door.y-destination.y)>6)continue;
        const access=R.busStopAccess({x:board.x,y:board.y},board,{x:board.x,y:board.y});if(!access)continue;
        const commuter=R.makePed(access.x,access.y);
        Object.assign(commuter,{citizenSlot:0,citizenLifecycle:'active',state:'walk',dest:target,tx:door.x,ty:door.y,sp:.4,routineActivity:'work'});
        if(!R.pedRoute(commuter,door.x,door.y).length)continue;
        Object.assign(candidateBus,{s:board.s-.3,dir:1,v:.48,wait:0,layover:0,retired:false});Drivers.__indexVehicles();
        const plan=R.planCitizenBusTransit(commuter);
        if(plan){planned={commuter,plan,bus:candidateBus,target};break outerPlan;}
      }
    }
  }
}
assert(planned,'automatic planner did not choose a valid transit opportunity on an upcoming visible bus');
assert(planned.plan.vehicleId===planned.bus.id&&planned.plan.runId===planned.bus.r.id,'automatic plan did not bind to a stable bus/run identity');
assert(Number.isFinite(planned.plan.estimatedSeconds)&&planned.plan.estimatedSeconds<planned.plan.walkingSeconds*1.2,'automatic planner selected a bus trip outside the allowed walking-time bound after stop dwell');
assert(Math.hypot(planned.plan.boardAccess.x-planned.plan.boardStop.x,planned.plan.boardAccess.y-planned.plan.boardStop.y)<1,'automatic plan chose an unsafe or distant boarding access point');
let fixture=null;
outer:for(const bus of Drivers.buses){
  for(const board of bus.r.stops){
    const start=R.busStopAccess({x:board.x,y:board.y},board,{x:board.x,y:board.y});if(!start)continue;
    for(const destination of bus.r.stops){
      if((destination.s-board.s)<1)continue;
      const end=R.busStopAccess({x:destination.x,y:destination.y},destination,{x:destination.x,y:destination.y});if(!end)continue;
      for(const target of g.buildings){
        if(target.state==='build')continue;
        const door=R.doorOf(target),path=R.pedRoute({...g.buildings[0],x:end.x,y:end.y,path:null},door.x,door.y),initialPath=R.pedRoute({...g.buildings[0],x:start.x,y:start.y,path:null},door.x,door.y);
        if(path.length&&initialPath.length){fixture={bus,board,destination,target,start,door};break outer;}
      }
    }
  }
}
assert(fixture,'no real bus run has two safe stops and a connected building destination');
const {bus,board,destination,target,start,door}=fixture;
Drivers.buses.splice(0,Drivers.buses.length,bus);Drivers.fleet.splice(0);
Object.assign(bus,{s:board.s,dir:1,wait:9,layover:0,retired:false,bay:0,passengers:[],stop:bus.r.stops.findIndex(s=>Math.abs(s.s-board.s)<.01)});
Drivers.__indexVehicles();
const rider=R.makePed(start.x,start.y),targetKey=Citizens.key(target);
Object.assign(rider,{citizenLifecycle:'active',routineActivity:'work',routinePhase:Citizens.period(g.t,0).key,routineBuilding:target,routineBuildingKey:targetKey,dest:target,tx:door.x,ty:door.y,state:'walk'});
Citizens.capture(g,rider,true);
const lastSafeRecord=g.citizenRecords.find(row=>row[0]===rider.citizenSlot)?.slice();
assert(lastSafeRecord&&lastSafeRecord[4]===0&&Math.hypot(lastSafeRecord[5]-rider.x,lastSafeRecord[6]-rider.y)<.0001,'resident had no safe pre-boarding save snapshot '+JSON.stringify({slot:rider.citizenSlot,records:g.citizenRecords}));
rider.transitLeg='waiting';
rider.transitPlan={kind:bus.kind,dir:bus.dir,vehicleId:bus.id,runId:bus.r.id,routeNum:String(bus.num),boardStop:board,destinationStop:destination,boardAccess:{x:start.x,y:start.y},errandTarget:{x:door.x,y:door.y,destId:target.id},waitBudget:240,automatic:true};
R.peds=[rider];
const pose=Drivers.placeBus(bus);
SofiaLive.simOpacity=()=>.5;
assert(Drivers.visibleBuses.some(v=>v.id===bus.id&&v!==bus),'handoff interpolation did not exercise a cloned render pose');
Object.assign(bus,{stopProfileSpeed:0,doorOpen:1});
assert(Drivers.busDoors(bus,pose,R)===1&&rider.boardingVehicle===bus,'citizen could not reserve the real route from sidewalk to bus');
let boardSteps=0;while(Math.hypot(rider.tx-rider.x,rider.ty-rider.y)>=.1&&boardSteps<400){R.moveTo(rider,rider.tx,rider.ty,.05,.1);boardSteps++;}
assert(boardSteps<400,'citizen did not reach the bus door');
assert(R.completeBoarding(rider)&&rider.inTransit&&rider.gone&&bus.passengers.includes(rider),'boarding did not transfer one citizen identity into the vehicle');
R.retireDepartedPeds();
assert(R.peds.length===0&&bus.passengers.length===1,'onboard resident spawned a replacement walker');
SofiaLive.simOpacity=()=>1;
g.save();
const saved=JSON.parse(localStorage.getItem(SAVE_KEY)),savedTransitRecord=saved?.citizens?.r?.find(row=>row[0]===rider.citizenSlot);
assert(JSON.stringify(savedTransitRecord)===JSON.stringify(lastSafeRecord),'onboard save replaced or dropped the last safe citizen snapshot');
const restoredGame=new Game();
assert(restoredGame.load()&&JSON.stringify(restoredGame.citizenRecords.find(row=>row[0]===rider.citizenSlot))===JSON.stringify(lastSafeRecord),'reload did not preserve the citizen routine and last safe pose');
Citizens.snapshotLocks(g,[],[bus]);assert(g.citizenLocks.get(rider.citizenSlot)===target,'onboard citizen lost the destination capacity reservation');
SofiaLive.list=kind=>kind==='trolleybus'?[{id:'live:other-trip',replacementId:null,kind:'trolleybus',num:bus.num,lineKnown:true,source:'live'}]:[];
assert(Drivers.visibleBuses.includes(bus)&&Drivers.visibleBuses.some(v=>v.id==='live:other-trip'),'onboard citizen hid unrelated departure');
SofiaLive.list=kind=>kind==='trolleybus'?[{id:'live:same-line',replacementId:bus.id,kind:'trolleybus',num:bus.num,lineKnown:true,source:'live'}]:[];
assert(Drivers.visibleBuses.some(v=>v.id===bus.id)&&!Drivers.visibleBuses.some(v=>v.source==='live'),'live handoff hid an occupied simulated bus or duplicated its service');
// Repeat with a clipped terminal and temporarily occupied landing.
let attempts=0,firstAttempt=0;
if(blockedExit){
  bus.finishing=true;
  bus.r={...bus.r,len:destination.s,stops:bus.r.stops.filter(st=>st.s<=destination.s)};
  const openDoors=R.networkBusDoors.bind(R);
  R.networkBusDoors=(vehicle,stop)=>{
    if(stop===destination){
      assert(!vehicle.retired&&vehicle.passengers.includes(rider),'lost rider at clipped terminal');
      assert(vehicle.doorOpen===1,'terminal alighting attempted through closed doors');
      if(++attempts===1){firstAttempt=rideSteps;return 0;}
      assert(rideSteps>firstAttempt&&vehicle.s===destination.s,'bus moved before exit retry');
    }
    return openDoors(vehicle,stop);
  };
}
bus.wait=0;bus.s=board.s;bus.bay=0;let rideSteps=0;
while(rider.inTransit&&rideSteps<8000){Drivers.__tickOfflineBus(.05,R);rideSteps++;}
assert(!rider.inTransit&&rider.state==='walk'&&!rider.gone&&R.peds.filter(p=>p===rider).length===1,'citizen did not safely alight at the planned or next reachable stop '+JSON.stringify({inTransit:rider.inTransit,state:rider.state,gone:rider.gone,passengers:bus.passengers.length,s:bus.s,stop:bus.stop,plan:rider.transitPlan?.destinationStop}));
assert(!bus.passengers.includes(rider)&&rider.transitPlan===null,'alighted citizen remained duplicated in the vehicle');
assert(Drivers.visibleBuses.some(v=>v.source==='live'),'live service did not resume after the passenger transfer ended');
if(blockedExit)assert(attempts>=2,'blocked exit was never retried');
let walkSteps=0;while(rider.state!=='inside'&&walkSteps<1200){R.updatePed(rider,.05);walkSteps++;}
assert(rider.state==='inside'&&rider.routineAtKey===rider.routinePhase,'citizen failed to walk from the stop to the real building destination');
const recovery=Object.create(Renderer.prototype);
Object.assign(recovery,{g:restoredGame,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,_citizenSerial:rider.citizenSlot});
const recoveredRider=recovery.makePed(lastSafeRecord[5],lastSafeRecord[6]);recovery.peds=[recoveredRider];
assert(recoveredRider.citizenRestorePending,'onboard save did not reconstruct as a pending safe-pose restore');
Drivers.buses.splice(0);Drivers.fleet.splice(0);Drivers.update(0,recovery);recovery.resolveCitizenRestores();
assert(!recoveredRider.citizenRestorePending&&recoveredRider.citizenId===rider.citizenId&&recoveredRider.citizenLifecycle!=='dormant'&&recovery.citizenPoseSafe(recoveredRider),'onboard reload did not restore one citizen identity at a safe walking pose '+JSON.stringify({pending:!!recoveredRider.citizenRestorePending,id:recoveredRider.citizenId,expected:rider.citizenId,lifecycle:recoveredRider.citizenLifecycle,state:recoveredRider.state,pose:[recoveredRider.x,recoveredRider.y],safe:recovery.citizenPoseSafe(recoveredRider),record:restoredGame.citizenRecords.find(row=>row[0]===rider.citizenSlot)}));
return {run:bus.r.id,route:String(bus.num),autoPlannedRun:planned.plan.runId,autoPlannedRoute:planned.plan.routeNum,estimatedTransitSeconds:+planned.plan.estimatedSeconds.toFixed(1),walkingSeconds:+planned.plan.walkingSeconds.toFixed(1),boardDistance:+board.s.toFixed(2),alightDistance:+destination.s.toFixed(2),boardSteps,rideSeconds:+(rideSteps*.05).toFixed(2),walkSteps,oneIdentity:true,capacityLock:true,safePoseSaveRoundtrip:true,identityRestoredAtSafePose:true,liveHandoffDeferred:true,arrivedAtBuilding:true};
`;
const journey=new Function('blockedExit',prefix+code+'\n'+check);
console.log('Citizen bus journey checks passed:',journey(false));
console.log('Final platform exit retry passed:',journey(true).run);

const palace=`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.__updateBuses(0,R);
const bus=Drivers.buses.find(b=>String(b.num)==='5'&&b.r.stops.some(s=>StreetGeometry.platformPaths(s)));
const stop=bus.r.stops.find(s=>StreetGeometry.platformPaths(s)),paths=StreetGeometry.platformPaths(stop);
Drivers.fleet.splice(0);Drivers.buses.splice(0,Drivers.buses.length,bus);
Object.assign(bus,{s:stop.s,bay:1,wait:8,passengers:[],stop:bus.r.stops.indexOf(stop),doorOpen:1,stopProfileSpeed:0});
Drivers.__indexVehicles();
const pose=Drivers.placeBus(bus);
assert(pose.underground&&paths.length===2,'NDK platform missing');
const surface=R.makePed(stop.x,stop.y);
surface.citizenSlot=undefined;R.peds=[surface];
assert(!Drivers.__busDoors(bus,pose,R)&&!surface.boarding,'bus collected a surface walker through the roof');
const target=g.buildings.find(b=>b.state!=='build'),door=R.doorOf(target);
const start=paths[1][0],p=R.makePed(start.x,start.y);
R.peds=[p];
const next=bus.r.stops[bus.stop+1];
bus.s=stop.s-5;bus.wait=0;
const probe={...p,citizenSlot:0,citizenLifecycle:'active',state:'walk',dest:target,tx:next.x+.3,ty:next.y+.8,sp:.32,routineActivity:'work'};
const automatic=R.planCitizenBusTransit(probe);
assert(automatic?.boardStop.s===stop.s&&automatic.boardAccess.x===start.x,'planner missed the east stairs');
bus.s=stop.s-.1;
assert(!R.planCitizenBusTransit(probe),'planner selected an unreachable departure');
bus.s=stop.s;bus.wait=8;
const plan={kind:bus.kind,dir:bus.dir,routeNum:String(bus.num),boardStop:stop,destinationStop:next,boardAccess:start,errandTarget:door,vehicleId:bus.id,runId:bus.r.id,waitBudget:20};
Object.assign(p,{citizenSlot:0,citizenLifecycle:'active',routineActivity:'work',routinePhase:Citizens.period(g.t,0).key,routineBuilding:target,routineBuildingKey:Citizens.key(target),dest:target,tx:start.x,ty:start.y,state:'walk',transitLeg:'to-stop',transitPlan:plan,sp:.4});
assert(paths.every(path=>R.stationEntranceClear(path[0])),'blocked stair entrance');
for(const [a,b] of paths){
 for(const q of [a,b]){
  const x=Math.floor(q.x),y=Math.floor(q.y);
  assert(!g.spotFree(x,y,1,1,true),'construction could close the stairs');
  assert(!g.rival.canClaim(g,x,y),'rival could claim the station');
 }
}
assert(g.blocked.some(Boolean),'remaining water was removed');
Citizens.capture(g,p,true);
const record=JSON.stringify(g.citizenRecords);
R.updatePed(p,.05);
assert(p.stationTrip?.phase==='in','missed station entrance');
function tick(){
 const x=p.x,y=p.y;R.updatePed(p,.05);
 assert(Math.hypot(p.x-x,p.y-y)<=.02001,'passenger jumped');
}
for(let i=0;i<200&&p.stationTrip.phase!=='platform';i++)tick();
assert(p.stationTrip.phase==='platform'&&p.state==='inside','did not reach platform');
R.buildPedGrid();
assert(!R.nearPeds(p.x,p.y,1).includes(p)&&JSON.stringify(g.citizenRecords)===record,'subsurface passenger leaked into street or save');
assert(Drivers.__busDoors(bus,pose,R)===1&&p.boarding,'did not board from platform');
for(let i=0;i<40&&Math.hypot(p.x-p.tx,p.y-p.ty)>=.1;i++){
 Drivers.__tickOfflineBus(.05,R);
 assert(bus.wait>0&&p.boarding,'bus departed before its underground passenger reached the door');
 tick();
}
assert(Math.hypot(p.x-p.tx,p.y-p.ty)<.1&&R.completeBoarding(p),'missed door');
R.peds.splice(0);
assert(R.networkBusDoors(bus,stop)===0&&p.inTransit,'alighted before the intended stop');
p.transitPlan.cancelled=true;
assert(R.networkBusDoors(bus,stop)===1&&p.stationTrip?.phase==='out','no platform exit');
const blocked=p.stationTrip.passage[0],k=g.idx(Math.floor(blocked.x),Math.floor(blocked.y));
const prev=g.occ[k];g.occ[k]=1;
for(let i=0;i<750&&p.stationTrip;i++)tick();
g.occ[k]=prev;
assert(!p.stationTrip&&p.state==='walk'&&Math.hypot(p.x-blocked.x,p.y-blocked.y)>2,'did not reroute around blocked exit');
assert(!p.transitPlan&&!bus.passengers.includes(p)&&R.peds.filter(q=>q===p).length===1,'duplicate passenger');
p.transitPlan={...plan,cancelled:false,waitBudget:.1};
const access=R.stationAccess(stop,p);
R.startPassage(p,access.passage,false);
for(let i=0;i<500&&p.stationTrip;i++)tick();
assert(!p.stationTrip&&!p.transitPlan&&p.state==='walk'&&p.tx===door.x,'missed service did not resume errand');
p.transitPlan={...plan,cancelled:false,waitBudget:200};
R.startPassage(p,access.passage,false);
for(let i=0;i<6;i++)tick();
assert(p.stationTrip.phase==='in','missed-service fixture did not reach the stairs');
assert(!Drivers.__busDoors(bus,pose,R)&&p.transitPlan.cancelled,'missed departure left a pending journey');
for(let i=0;i<16&&p.stationTrip;i++)tick();
assert(!p.stationTrip&&!p.transitPlan&&p.tx===door.x&&p.ty===door.y,'resident did not retrace the stairs to resume the errand');
return {stairs:paths.length,blockedExit:true,missedService:true,turnedBack:true};
`;
console.log('NDK underground journey:',new Function(prefix+code+'\n'+palace)());

const capacity=`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
for(const dir of [1,-1]){
  const stop=s=>({s:dir===1?s:12-s});
  const bus={id:'fixture',r:{id:7},dir,s:stop(0).s,passengers:[]};
  const rider=(slot,from,to)=>({citizenSlot:slot,citizenLifecycle:'active',
    transitPlan:{vehicleId:bus.id,runId:7,dir,boardStop:stop(from),destinationStop:stop(to)}});
  bus.passengers=Array.from({length:11},(_,i)=>({...rider(i,0,10),gone:true,inTransit:true}));
  const waiting=[rider(11,2,4),rider(12,4,8)];
  const available=(a,b,q)=>Drivers.citizenSeatAvailable(bus,stop(a),stop(b),waiting,q);
  assert(!available(1,9),'missed full intermediate leg');
  assert(available(8,10),'failed to reuse seat after alighting');
  assert(available(1,4,waiting[0]),'double counted replan');
  waiting[0].transitPlan.cancelled=true;
  assert(available(1,4),'cancelled reservation held a seat');
  const agents=Citizens.representatives([...waiting,...bus.passengers],[bus]);
  assert(agents.length===13&&agents[0]===bus.passengers[0],'lost or duplicated rider');
  assert(Citizens.journey({buildings:[]},agents[0]).state==='riding','incorrect trip state');
  bus.num='N2';bus.r.stops=[0,2,4,4,8,10,12].map(stop);
  const inspect=p=>Citizens.journey({buildings:[]},p,new Map([[bus.id,bus]]));
  bus.s=stop(4).s;
  assert(inspect(agents[0]).line==='N2'&&inspect(agents[0]).stops===2,'remaining ride stops');
  waiting[1].transitLeg='waiting';
  assert(inspect(waiting[1]).stops===1,'counted boarding stop');
  bus.s=stop(5).s;
  assert(!inspect(waiting[1]).line,'missed service still listed');
  bus.r.id=8;
  assert(!inspect(agents[0]).line,'stale trip displayed after reversal');
}
`;
new Function(prefix+code+'\n'+capacity)();

const disruption=`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const R=Object.create(Renderer.prototype);
const b={type:'oldhouse',x:8,y:5,w:1,h:1,state:'idle'};
R.g={buildings:[b]};
const walker=()=>({citizenSlot:1,routineBuilding:b,dest:b,routineBuildingKey:Citizens.key(b),
  x:3,y:4,state:'routineWait',transitLeg:'waiting',transitPlan:{vehicleId:3,errandTarget:{x:8,y:6}}});
const waiting=walker(),stairs=walker(),boarding=walker();
stairs.stationTrip={phase:'platform'};
boarding.boarding=true;
R.checkCitizenDestination(waiting);
assert(waiting.transitPlan,'valid trip was dropped');
b.x++;
R.checkCitizenDestination(waiting);
assert(!waiting.transitPlan&&!waiting.dest&&!waiting.transitLeg&&waiting.tx===3,'moved building retained seat');
R.g.buildings=[];
R.checkCitizenDestination(stairs);
assert(stairs.transitPlan.cancelled&&stairs.stationTrip,'lost return stairs');
R.checkCitizenDestination(boarding);
assert(boarding.transitPlan&&!boarding.transitPlan.cancelled,'interrupted a doorway crossing');
`;
new Function(prefix+code+'\n'+disruption)();
