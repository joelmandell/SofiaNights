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
rider.transitPlan={vehicleId:bus.id,runId:bus.r.id,routeNum:String(bus.num),boardStop:board,destinationStop:destination,boardAccess:{x:start.x,y:start.y},errandTarget:{x:door.x,y:door.y,destId:target.id},waitBudget:240,automatic:true};
R.peds=[rider];
const pose=Drivers.placeBus({...bus,s:board.s,bay:1});
SofiaLive.simOpacity=()=>.5;
assert(Drivers.visibleBuses.some(v=>v.id===bus.id&&v!==bus),'handoff interpolation did not exercise a cloned render pose');
assert(R.beginBoarding(rider,pose.x,pose.y,bus),'citizen could not reserve the real route from sidewalk to bus');
let boardSteps=0;while(Math.hypot(rider.tx-rider.x,rider.ty-rider.y)>=.1&&boardSteps<400){R.moveTo(rider,rider.tx,rider.ty,.05,.1);boardSteps++;}
assert(boardSteps<400,'citizen did not reach the bus door');
assert(R.completeBoarding(rider)&&rider.inTransit&&rider.gone&&bus.passengers.includes(rider),'boarding did not transfer one citizen identity into the vehicle');
SofiaLive.simOpacity=()=>1;
g.save();
const saved=JSON.parse(localStorage.getItem(SAVE_KEY)),savedTransitRecord=saved?.citizens?.r?.find(row=>row[0]===rider.citizenSlot);
assert(JSON.stringify(savedTransitRecord)===JSON.stringify(lastSafeRecord),'onboard save replaced or dropped the last safe citizen snapshot');
const restoredGame=new Game();
assert(restoredGame.load()&&JSON.stringify(restoredGame.citizenRecords.find(row=>row[0]===rider.citizenSlot))===JSON.stringify(lastSafeRecord),'reload did not preserve the citizen routine and last safe pose');
Citizens.snapshotLocks(g,[],[bus]);assert(g.citizenLocks.get(rider.citizenSlot)===target,'onboard citizen lost the destination capacity reservation');
SofiaLive.list=kind=>kind==='trolleybus'?[{id:'live:same-line',kind:'trolleybus',num:bus.num,lineKnown:true,source:'live'}]:[];
assert(Drivers.visibleBuses.some(v=>v.id===bus.id)&&!Drivers.visibleBuses.some(v=>v.source==='live'),'live handoff hid an occupied simulated bus or duplicated its service');
bus.wait=0;bus.s=board.s;bus.bay=0;let rideSteps=0;
while(rider.inTransit&&rideSteps<8000){Drivers.__tickOfflineBus(.05,R);rideSteps++;}
assert(!rider.inTransit&&rider.state==='walk'&&!rider.gone&&R.peds.filter(p=>p===rider).length===1,'citizen did not safely alight at the planned or next reachable stop '+JSON.stringify({inTransit:rider.inTransit,state:rider.state,gone:rider.gone,passengers:bus.passengers.length,s:bus.s,stop:bus.stop,plan:rider.transitPlan?.destinationStop}));
assert(!bus.passengers.includes(rider)&&rider.transitPlan===null,'alighted citizen remained duplicated in the vehicle');
assert(Drivers.visibleBuses.some(v=>v.source==='live'),'live service did not resume after the passenger transfer ended');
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
console.log('Citizen bus journey checks passed:',new Function(prefix+code+'\n'+check)());
