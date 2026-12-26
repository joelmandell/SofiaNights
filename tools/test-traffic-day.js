'use strict';
// Advance one day using actual game turns. Only physical motion uses 50 ms
// substeps. A day of demand changes must never act like a day of catch-up.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const scenario=`
const game=new Game(),scene={g:game,peds:[],networkTrams:[],nearPeds:()=>[]};
game.vt=0;
const calendar=(day,hour)=>(day+hour/24-.665)*420;
const setHour=(day,hour)=>{game.t=calendar(day,hour);Drivers.update(0,scene);};
const step=()=>{game.vt+=.05;Drivers.update(.05,scene);};
setHour(day,0);
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const initialTurn=game.turn;
Drivers.seed(0,scene);
// Vary the production trip seed via spawn's numeric slot, without
// changing the hash function, route costs or underlying network.
for(let n=0;n<78;n++){
  const c=Drivers.__spawn(seed+n,false,scene);
  assert(c,'initial fleet could not be placed');
  Drivers.fleet.push(c);
  Drivers.__moveIndexedVehicle(c,c.kind,Drivers.place(c));
}
const signature=Drivers.roadTrips().slice(0,3).map(c=>c.edgeId);
const seen=new Set(Drivers.fleet.map(c=>c.id)),targets=[];
let admissions=0;
const turns=420/TURN_SEC;
assert(Number.isInteger(turns));
for(let turn=0;turn<=turns;turn++){
  const ids=Drivers.fleet.map(c=>c.id);
  if(turn)game.endTurn();
  Drivers.update(0,scene);
  const hour=turn*24/turns;
  assert.deepEqual(Drivers.fleet.map(c=>c.id),ids,'turn jump changed physical actors');
  const rush=hour>=7&&hour<10||hour>=16&&hour<19;
  const target=hour<5||hour>=23?78:day>=5?(rush?96:84):(rush?114:96);
  targets.push(target);
  assert.equal(Drivers.diagnostics().targetCars,target,'demand at hour '+hour);
  for(let i=0;i<5;i++){
    const before=Drivers.fleet.length;
    step();
    assert(Drivers.fleet.length<=Math.max(before,target));
    assert.equal(new Set(Drivers.fleet.map(c=>c.id)).size,Drivers.fleet.length);
    let joined=0;
    for(const c of Drivers.fleet){
      if(seen.has(c.id))continue;
      joined++;admissions++;seen.add(c.id);
      const p=Drivers.place(c);
      assert(graph.boardEdge(c.e.a)&&!graph.boardEdge(c.e.b),'not an entry edge');
      assert(!c.e.closed&&graph.reachesExit(c.e,c.kind));
      assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang),'entry footprint is off the road');
      assert(c.s>=VehicleGeometry.size(c.kind).l);
    }
    assert(joined<=1,'admission burst');
  }
  assert(Math.abs(game.t-calendar(day,hour))<1e-6);
  assert.equal(game.turn,initialTurn+turn);
}
assert(admissions>0);
assert(Drivers.trafficPressure().segments.some(s=>s.travelTiles>0));
const peak=Math.max(...targets);
setHour(day,8);
Drivers.seed(peak,scene);
assert.equal(Drivers.fleet.length,peak,'peak capacity');
const isolated=edge(693625369).b;
const origin=Drivers.fleet.find(c=>c.kind==='sedan'&&graph.reachesExit(c.e,'sedan'));
assert(origin);
const request={...origin,goal:{x:isolated.x,y:isolated.y},routeEdges:null};
assert.deepEqual(Drivers.__planCarRoute(request),[],'through trip entered sealed Positano tree');
const fallback=graph.nextEdge(request);
assert(request.routeMisses===1&&fallback&&graph.legalTurn(request.e,fallback,'sedan'));
assert(graph.reachesExit(fallback,'sedan'),'failed plan stranded the next trip');

// Isolate the exit lane and curb tests from the running coach timetable.
// Move only through production driver updates after each fixture placement.
Drivers.seed(0,scene);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const car=(id,e,s)=>{
  const lane=graph.laneOffset(e,0,'sedan');
  return {id,e,s,kind:'sedan',seed:seed+id.length,off:lane.off,lane:lane.idx,
    speed:.28,v:.6,driverProfile:'normal',distance:0,stuck:0};
};
const place=cars=>{
  for(const c of Drivers.fleet)Drivers.__releaseJunction(c);
  Drivers.fleet.splice(0,Drivers.fleet.length,...cars);
  Drivers.__indexVehicles();
};
const exit=edge(19790390);
assert(graph.boardEdge(exit.b)&&!graph.boardEdge(exit.a));
const leaving=car('exit',exit,exit.len-.5);
place([leaving]);
let fade=false;
for(let n=0;n<100&&Drivers.fleet.length;n++){
  step();
  if(!leaving.retiring)continue;
  assert.equal(leaving.retiring.reason,'boundaryExit');
  assert.equal(leaving.e,exit);
  assert(Math.abs(leaving.s-exit.len)<1e-6);
  if(Drivers.carOpacity(leaving)>0&&Drivers.carOpacity(leaving)<1)fade=true;
}
assert(fade&&!Drivers.fleet.includes(leaving));
assert.equal(Drivers.diagnostics().recovery.boundaryExit,1);

// Two distinct waves queue at 6-ти септември. Observe both the
// red-light stop and recovery in the measured segment's pressure.
const approach=edge(157756030),out=edge(1120596351);
assert(graph.legalTurn(approach,out,'sedan'));
const red=t=>Drivers.phase(approach.b.signal,approach.dx,approach.dy,t).red;
const line=approach.len-graph.entryStopLine(approach,out,VehicleGeometry.size('sedan').l);
const report=()=>Drivers.trafficPressure().segments.find(s=>s.id===approach.id);
let passed=0;
for(let wave=0;wave<2;wave++){
  const cars=Array.from({length:3},(_,i)=>({...car('wave'+wave+'-'+i,approach,line-.55*i),
    speed:0,next:out,chosen:true,routeEdges:[out],goal:out.b}));
  place(cars);
  for(let n=0;n<170&&(!red(game.vt)||!red(game.vt+6));n++)game.vt+=.1;
  assert(red(game.vt)&&red(game.vt+6));
  for(let n=0;n<100;n++){
    step();
    for(const c of cars)assert(c.e===approach&&c.s<=line+1e-6&&!c.retiring);
    for(let i=1;i<cars.length;i++)
      assert(!Drivers.__vehicleFootprintsOverlap('sedan',Drivers.place(cars[i-1]),'sedan',Drivers.place(cars[i])));
  }
  const stopped=report();
  assert(cars[0].waitReason==='signal'&&cars.every(c=>c.stuck>2));
  assert(stopped.congestion>.5&&stopped.congestion<=1);
  // During red the controller labels the whole lane as signal wait.
  // Follower delay becomes queue time as the lead bumper moves on green.
  for(let n=0;n<100&&red(game.vt);n++)step();
  const queued=report();
  assert(queued.queued>=1&&queued.queueSeconds>0&&queued.stopSeconds>0&&queued.meanQueue>0);
  assert(queued.congestion>.5&&queued.congestion<=1);
  for(let n=0;n<360&&cars.some(c=>c.e===approach);n++)step();
  const cleared=report();
  assert(cars.every(c=>c.e!==approach&&!c.retiring),'lane did not clear');
  assert.equal(cleared.passages,passed+cars.length);
  assert(cleared.passagesPerMinute>0&&Number.isFinite(cleared.estimatedSeconds));
  passed=cleared.passages;
}

const bay=Drivers.parkingBays.find(b=>!b.loading&&b.e.name==='Георги С. Раковски');
assert(bay);
for(let visit=0;visit<3;visit++){
  const c=car('park'+visit,bay.e,bay.entry);
  c.seed+=visit;
  place([c]);
  assert(Drivers.__startParking(c,bay,scene));
  assert(!Drivers.__startParking(car('other',bay.e,bay.entry),bay,scene));
  let dwell=0;
  for(let i=0;i<400&&c.parking;i++){
    step();
    const p=Drivers.place(c);
    assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang));
    if(c.parking)assert.equal(bay.driver,c);
    if(c.parking?.phase==='parked'){
      dwell++;
      assert(Math.abs(c.s-bay.center)<1e-6);
    }
  }
  assert(dwell>=80&&dwell<=181,'parking dwell out of bounds');
  assert(!bay.driver&&!c.parking&&c.s>=bay.exit);
  const counters=Drivers.diagnostics().parking;
  assert.equal(counters.arrivals,visit+1);
  assert.equal(counters.departures,visit+1);
}
const visits=Drivers.diagnostics().parking.departures;
// In a separate synthetic blocked city even peak demand cannot create
// a trip. Returning to the original city restores its measured capacity.
const blocked=new Game();
blocked.t=calendar(day,8);
blocked.occ.fill(1);
Drivers.seed(0,scene);
Drivers.update(.1,{...scene,g:blocked});
assert.equal(Drivers.demandFor(blocked),0);
assert.equal(Drivers.fleet.length,0);
Drivers.update(0,scene);
assert.equal(Drivers.demandFor(game),peak);
return {seed,day,turns,signature,peak,admissions,passed,visits};
`;
const run=new Function('assert','seed','day',prefix+code+'\n'+scenario);
const results=[[42,1],[5170,6]].map(([seed,day])=>run(assert,seed,day));
assert.notDeepEqual(results[0].signature,results[1].signature);
console.log('Sampled day demand, boundary, no path, signal queue and parking passed',results);
