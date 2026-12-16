#!/usr/bin/env node
'use strict';

const {prefix,code}=require('./traffic-fixture-harness');
const fixture=String.raw`
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const game=new Game(),turnTime=game.t;
assert(WorldScale.metresPerTile===25,'geographic scale must remain 25 metres per tile');
assert(WorldScale.toMetres(4)===100&&WorldScale.toTiles(100)===4,'tile/metre conversion is not inverse');
const bus=VehicleGeometry.size('bus'),tram=VehicleGeometry.size('tram');
assert(bus.l===.34&&bus.w===.095&&tram.l===.64&&tram.w===.145,
  'vehicle collision dimensions changed; review all shared SAT/road-clearance users');
assert((game.vt===undefined||game.vt===0)&&Number.isFinite(game.t),'new game clocks are not initialized');
game.tick(.1);
assert(Math.abs(game.vt-.1)<1e-9&&game.t===turnTime,
  'visual seconds advanced the turn-owned economic/game calendar');
game.endTurn();
assert(Math.abs(game.t-turnTime-TURN_SEC)<1e-9&&game.vt===.1,
  'endTurn did not advance only the game calendar by TURN_SEC');
Drivers.build();
const identities=Drivers.identityDiagnostics();
assert(identities.nodes>0&&identities.nodesWithStableId===identities.nodes,
  'production junctions must have stable coordinate identities');
assert(identities.edges>0&&identities.edgesWithStableId===identities.edges&&identities.uniqueEdgeIds===identities.edges,
  'directed production road segments must have unique stable identities');
assert(identities.badAdjacency===0&&identities.invalidPose===0,
  'directed road edges must agree with endpoint adjacency and have finite positive geometry');
assert(identities.oneWayEdges>0&&identities.roundaboutEdges>0&&identities.weakComponents>0,
  'network audit must retain directed one-way and roundabout edge evidence');
const renderFixture={g:game,peds:[],nearPeds:()=>[],networkTrams:[]};
Drivers.__updateBuses(.05,renderFixture);
const sources=new Map(SOFIA_BUS.map(r=>[r.relationId,r]));
assert(sources.size===SOFIA_BUS.length&&SOFIA_BUS.every(r=>Number.isSafeInteger(r.relationId)&&
  ['bus','trolleybus'].includes(r.mode)&&r.s.every(st=>Number.isSafeInteger(st.nodeId))),
  'every source relation and ordered stop needs an OSM identity');
assert(SOFIA_ROADS.every(r=>['tag','default','clamped'].includes(r.laneSource)),'missing lane provenance');
const runs=Drivers.__busRoutes();
for(const num of ['9','11']){
  const rows=runs.filter(r=>r.num===num);
  assert(new Set(rows.map(r=>r.kind)).size===2&&rows.every(r=>sources.get(r.sourceRelationId)?.mode===r.kind&&
    r.stops.every(st=>sources.get(r.sourceRelationId).s.some(s=>s.nodeId===st.nodeId))),
    'shared line number lost bus/trolleybus or stop identity '+num);
}
const busRows=Drivers.buses;
assert(busRows.length>0&&busRows.every(row=>Number.isFinite(row.v)&&row.v>0&&row.v<2),
  'simulated transit speed must be represented in tiles per simulation second');
const busMetresPerSecond=WorldScale.toMetres(busRows[0].v);
assert(busMetresPerSecond>0&&busMetresPerSecond<50,
  'bus tile/s to m/s conversion escaped the supported plausibility bounds');
const state=()=>JSON.stringify([game.vt,game.t,Drivers.fleet.map(c=>[c.id,c.s,c.distance]),busRows.map(b=>[b.id,b.s,b.distance,b.wait])]);
const before=state(),offline=Drivers.trafficDiagnostics([],100000);
assert(offline.transit.live===0&&offline.transit.stale===0&&offline.transit.sim===Drivers.visibleBuses.length,
  'offline source counts');
assert(offline.transit.maxPlaybackMetres===null&&offline.transit.oldestSeconds===null,'missing observations shown as zero');
assert(offline.road.checked===offline.cars.active+offline.transit.sim&&!offline.road.invalid&&!offline.road.offRoad,
  'simulated vehicle footprint sample');
const mixed=Drivers.trafficDiagnostics([
 {source:'live',num:'9',observedAt:98000,x:1,y:2,reportedX:4,reportedY:6},
 {source:'stale',num:'9',observedAt:4000,transitionBlocked:true,x:0,y:0},
 {source:'sim',num:'9'}],100000);
assert(mixed.transit.live===1&&mixed.transit.stale===1&&mixed.transit.sim===offline.transit.sim+1,
  'mixed source counts');
assert(mixed.transit.held===1&&mixed.transit.oldestSeconds===96&&mixed.transit.maxPlaybackMetres===125,
  'held count, observation age and tile to metre conversion');
const nine=mixed.routes.find(r=>r.kind==='tram'&&r.num==='9');
assert(nine.live===1&&nine.stale===1&&nine.sim===1,'tram source counts by line');
for(const source of ['live','stale','sim'])assert(mixed.routes.reduce((sum,r)=>sum+r[source],0)===mixed.transit[source],'line counts disagree with fleet');
const claimant={distance:0},node={x:1,y:1};
assert(Drivers.__claimJunction(claimant,node,1),'fixture junction');
const saved=busRows[0].boarders;
busRows[0].boarders=[{boarding:true},{boarding:true,gone:true},{boarding:true,state:'inside'}];
const occupied=Drivers.trafficDiagnostics([],100000);
assert(occupied.reservations.vehicles===offline.reservations.vehicles+1&&occupied.boarders===1,'active claims or boarders missing');
busRows[0].boarders=saved;
Drivers.__releaseJunction(claimant);
assert(state()===before,'diagnostics advanced traffic or time');
assert(Drivers.diagnostics().signalCycleSeconds===16,'simulated signal period');
const originalFleet=Drivers.fleet.splice(0);
Drivers.fleet.push({speed:0,stuck:.05,waitReason:'signal'},
 {speed:0,stuck:31.95,waitReason:'junction'},{speed:0,stuck:32,waitReason:'queue'},
 {speed:0,stuck:65,parking:{phase:'parked'}},{speed:0,stuck:80,retiring:true},
 {speed:.5,stuck:0});
const waits=Drivers.diagnostics().carWaits;
assert(waits.stopped===3&&waits.long===1&&waits.threshold===32&&waits.longest===32,'stops, parking and long waits');
const heldCar={speed:.62,progressSpeed:0,stuck:40,waitReason:'tram'};
Drivers.fleet.push(heldCar);
const heldWaits=Drivers.diagnostics().carWaits;
assert(heldWaits.stopped===4&&heldWaits.long===2&&heldWaits.longest===40,'motion clamp missing from stopped traffic');
assert(Drivers.measuredSpeed(heldCar)===0&&heldCar.speed===.62,'measuring motion changed speed control');
heldCar.progressSpeed=.2;
assert(Drivers.diagnostics().carWaits.long===1,'released car counted as stopped');
Drivers.fleet.splice(0,Infinity,...originalFleet);
const offRoad={kind:'sedan',s:0,off:0,e:{a:{x:1,y:1},dx:1,dy:0,len:1,road:{}}};
Drivers.fleet.push(offRoad,{...offRoad,s:NaN});
const invalid=Drivers.trafficDiagnostics([],100000);
Drivers.fleet.splice(-2);
assert(invalid.road.invalid===1&&invalid.road.offRoad===1,'invalid and off-road poses must be reported separately');
const signalGame=new Game();signalGame.vt=7.65;
Drivers.update(.05,{...renderFixture,g:signalGame});
const counts=Drivers.diagnostics().signals;
const green=Drivers.signals.filter(s=>Drivers.phase(s,s.dx,s.dy,signalGame.vt).green).length;
assert(counts.green===green&&counts.green+counts.amber+counts.red===Drivers.signals.length,'diagnostics disagree with signal controllers');
const pressure=Drivers.trafficPressure();
assert(pressure.segments.length>0&&pressure.seconds>0,'movement did not record exposure');
for(const group of pressure.districts){
  const rows=pressure.segments.filter(r=>r.districtIndex===group.districtIndex);
  assert(rows.length===group.segments&&DISTRICTS[group.districtIndex],'missing district or road');
  for(const field of ['travelTiles','vehicleSeconds','stopSeconds','queueSeconds','freeFlowSeconds','blockedTrips','passages','queued'])
    assert(Math.abs(rows.reduce((n,r)=>n+r[field],0)-group[field])<1e-8,'district total for '+field);
}
const untouched=JSON.stringify(pressure);
pressure.segments[0].vehicleSeconds=-1;
assert(JSON.stringify(Drivers.trafficPressure())===untouched,'mutable session counters exposed');
Drivers.seed(0);
assert(!Drivers.trafficPressure().segments.length,'reseed retained old samples');
const edge=(id,x)=>({id,a:{x:x-1,y:48},b:{x:x+1,y:48},len:2});
const e1=edge('east',58),e2=edge('west',38),e3=edge('parallel',59);
const car={e:e1,s:0,v:1,waitReason:'queue',stuck:1};
Drivers.fleet.push(car);
Drivers.__pressureFixture(car,1,0);
Drivers.__pressureFixture({...car,e:e2,waitReason:'signal'},1,0);
Drivers.__pressureFixture({...car,e:e3,s:2,waitReason:null},2,2);
Drivers.__pressureFixture({...car,parking:{}},4,0);
const blockedCar={e:e1};
Drivers.__retireFixture(blockedCar,'disconnected');
Drivers.__retireFixture(blockedCar,'disconnected');
Drivers.__retireFixture({e:e2},'boundaryExit');
const report=Drivers.trafficPressure();
const [east,west]=report.segments,band=report.districts.find(r=>r.districtIndex===1);
assert(east.districtIndex===1&&west.districtIndex===0,'district edges must be half open');
assert(east.queued===1&&east.queueSeconds===1&&east.stopSeconds===1,'queue measurement or parking exclusion');
assert(!west.queueSeconds&&west.stopSeconds===1&&west.estimatedSeconds===null,'red counted as queue or finite ETA');
assert(east.blockedTrips===1&&!west.blockedTrips,'wrong blocked trip classification');
assert(band.segments===2&&band.vehicleSeconds===3&&band.passages===1&&band.travelTiles===2&&
  band.estimatedSeconds===3&&Math.abs(band.congestion-1/3)<1e-8,'exposure weighted rates');
assert(band.meanQueue===.25&&band.passagesPerMinute===15,'wrong time base for queue or passage rate');
Drivers.fleet.pop();
for(const step of [.05,.025,.01,.005]){
  Drivers.seed(0);
  for(let i=0;i<Math.round(1/step);i++){
    Drivers.__pressureFixture(car,step,.02*step);
    Drivers.__pressureFixture(car,step,.005*step);
  }
  const row=Drivers.trafficPressure().segments[0];
  assert(Math.abs(row.queueSeconds-1)<1e-8&&Math.abs(row.stopSeconds-1)<1e-8,
    'queue duration changed with simulation substep '+step);
}
Drivers.update(0,{...renderFixture,g:new Game()});
assert(!Drivers.trafficPressure().districts.length,'new city inherited old congestion');
Drivers.update(.05,{...renderFixture,g:signalGame});
const progress=new Map(Drivers.fleet.map(c=>[c,c.distance]));
Drivers.update(.05,{...renderFixture,g:signalGame});
let observed=0;
for(const c of Drivers.fleet){
  if(!progress.has(c)||c.retiring||c.parking)continue;
  const delta=c.distance-progress.get(c);
  assert(Math.abs(Drivers.measuredSpeed(c)*.05-delta)<1e-8,'reported speed differs from substep progress');
  if(delta>0)observed++;
}
assert(observed>0,'no moving cars for speed measurement');
return {metresPerTile:WorldScale.metresPerTile,tileMetreRoundTrip:true,networkIdentityCounts:identities,
  vehicleHalfExtents:{bus:{length:bus.l,width:bus.w},tram:{length:tram.l,width:tram.w}},
  visualSeconds:game.vt,gameCalendarSeconds:game.t-turnTime,turnSeconds:TURN_SEC,
  busSpeedTilesPerSecond:busRows[0].v,busSpeedMetresPerSecond:busMetresPerSecond};
`;
const instrumented=code.replace('    build, update, seed, phase,',
  '    build, update, seed, phase, __pressureFixture:(c,step,d)=>{if(!c.parking)clock+=step;sampleSegment(c,step,d)}, __retireFixture:retireCar,');
const result=new Function(prefix+instrumented+fixture)();
console.log('Traffic coordinate/time unit contract passed:',JSON.stringify(result));
