#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,m)=>{if(!x)throw Error(m);};
const g=new Game();g.pop=1;g.t=(.88-.665)*Citizens.DAY_SECONDS;g.citizenLocks=new Map();
const home={type:'oldhouse',x:10,y:10,w:1,h:1,level:1,state:'idle'};
const park={type:'park',x:20,y:20,w:2,h:2,level:1,state:'idle'};
g.buildings=[home,park];g.weather='clear';
assert(Citizens.period(g.t,0).activity==='leisure','fixture is not in leisure schedule');
const clear=Citizens.plan(g,0);assert(clear.target===park,'clear weather should preserve outdoor leisure preference');
const R=Object.create(Renderer.prototype);R.g=g;
const door=R.doorOf(park),traveler={citizenSlot:0,state:'walk',routineTime:g.t,routineRevision:g.citizenRevision,routineRoadRevision:g.roadRevision,
  routineLockRevision:g.citizenLockRevision,routineCount:g.buildings.length,routineWeather:'clear',routineActivity:clear.activity,routinePhase:clear.key,
  routineBuilding:park,routineBuildingKey:Citizens.key(park),dest:park,tx:door.x,ty:door.y};
g.weather='rain';assert(R.syncCitizenRoutine(traveler)&&traveler.dest===park,'weather change redirected a resident already walking to a destination');
const waiting={citizenSlot:0,state:'routineWait',routineTime:g.t,routineWeather:'clear',routineRevision:g.citizenRevision,routineRoadRevision:g.roadRevision,
  routineLockRevision:g.citizenLockRevision,routineCount:g.buildings.length,routineActivity:clear.activity,routinePhase:clear.key,
  routineBuilding:null,routineBuildingKey:null,dest:null};
assert(R.syncCitizenRoutine(waiting)&&waiting.dest===home,'same-turn weather change did not update a waiting resident intent');
const inside={citizenSlot:0,state:'inside',routineTime:g.t,routineWeather:'clear',routineRevision:g.citizenRevision,routineRoadRevision:g.roadRevision,
  routineLockRevision:g.citizenLockRevision,routineCount:g.buildings.length,routineActivity:clear.activity,routinePhase:clear.key,routineAtKey:clear.key,
  routineBuilding:park,routineBuildingKey:Citizens.key(park),dest:park};
assert(R.syncCitizenRoutine(inside)&&inside.state==='inside'&&inside.dest===park,'same-turn weather change ended an inside stay');
const rain=Citizens.plan(g,0);assert(rain.target===home,'same-turn rain change was hidden by planner cache');
g.weather='snow';const snow=Citizens.plan(g,0);assert(snow.target===home,'snow should prefer an available indoor home');
g.weather='storm';const storm=Citizens.plan(g,0);assert(storm.target===home,'storm should prefer an available indoor home');
g.weather='clear';assert(Citizens.plan(g,0).target===park,'clearing weather did not restore outdoor leisure');
g.buildings=[park];g.citizenRevision=(g.citizenRevision||0)+1;g.weather='rain';
const fallback=Citizens.plan(g,0);assert(fallback.target===park,'weather fallback stranded resident when no home exists');
const pair=[0,1].map(i=>({x:i*.5,y:0,idle:true,citizenSlot:i,state:'routineWait',transitWaitElapsed:3}));
const interact=(t,legal)=>Citizens.conversations(pair,t,.05,()=>pair,()=>legal);
for(let i=0;i<220;i++)interact(i*.05,false);
assert(pair.every(p=>!p.chatBlend),'chat through obstruction');
const speakers=new Set();
for(let i=0;i<220;i++){
  interact(i*.05,true);
  for(const p of pair)if(p.chatTarget)speakers.add(p.citizenSlot);
  assert(!pair.every(p=>p.chatTarget),'simultaneous gestures');
}
assert(speakers.size===2&&pair[0].fx>.99&&pair[1].fx<-.99,'waiting pair did not exchange gestures');
pair[1].boarding=true;
for(let i=0;i<40;i++)interact(i*.05,true);
assert(pair.every((p,i)=>!p.chatBlend&&p.x===i*.5&&p.transitWaitElapsed===3),'boarding or wait disturbed');
return {waitingConversation:true,sameTurnWeatherInvalidatesCache:true,waitingResidentUpdated:true,activeJourneyNotRedirected:true,insideStayPreserved:true,clearTarget:clear.target.type,rainTarget:rain.target.type,snowTarget:snow.target.type,stormTarget:storm.target.type,noHomeFallback:fallback.target.type};
`;
console.log('Citizen weather routine contract:',new Function(prefix+code+'\n'+check)());
