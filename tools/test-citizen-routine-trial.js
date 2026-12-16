#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game();
const time=(day,fraction)=>(day+fraction-.665)*Citizens.DAY_SECONDS;
for(let slot=0;slot<Citizens.LIMIT;slot++){
 const states=[];for(let i=0;i<24;i++){g.t=time(1,(i+.5)/24);const a=Citizens.plan(g,slot),b=Citizens.plan(g,slot);assert(a.key===b.key&&a.targetKey===b.targetKey,'routine not deterministic');states.push(a.activity);}
 assert(['home','work','errand','leisure'].every(v=>states.includes(v)),'weekday routine lacks a required phase: '+states);
 g.t=time(5,.35);assert(Citizens.plan(g,slot).weekend&&Citizens.plan(g,slot).activity==='leisure','weekend schedule not distinct');
}
const sample=Array.from({length:Citizens.LIMIT},(_,i)=>{g.t=time(1,.35);return Citizens.plan(g,i).targetKey;});g.buildings.reverse();assert(sample.every((v,i)=>Citizens.plan(g,i).targetKey===v),'building order changed assignment');
const target=Citizens.plan(g,0).target;target.state='build';assert(Citizens.plan(g,0).target!==target,'under-construction target selected');target.state='idle';
const before={res:JSON.stringify(g.res),pop:g.pop,turn:g.turn,road:Array.from(g.road).join(','),buildings:g.buildings.length};
for(let i=0;i<500;i++)Citizens.plan(g,i%Citizens.LIMIT);
assert(JSON.stringify(g.res)===before.res&&g.pop===before.pop&&g.turn===before.turn&&Array.from(g.road).join(',')===before.road&&g.buildings.length===before.buildings,'planner mutated economy or world');
g.save();const raw=JSON.parse(localStorage.getItem(SAVE_KEY));assert(!('citizens' in raw)&&!('peds' in raw),'prototype silently changed save schema');const loaded=new Game();assert(loaded.load(),'existing save did not load');assert(sample.every((v,i)=>Citizens.plan(loaded,i).targetKey===v),'save reconstruction changed deterministic assignments');
const R=Object.create(Renderer.prototype);Object.assign(R,{g:loaded,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});R.randomWalkTile=()=>({});R.walkPoint=()=>({x:1,y:1});R.walkable=()=>true;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];
const actors=Array.from({length:Citizens.LIMIT},()=>R.makePed(1,1));const R2=Object.create(Renderer.prototype);R2.randomWalkTile=R.randomWalkTile;R2.walkPoint=R.walkPoint;const reconstructed=Array.from({length:Citizens.LIMIT},()=>R2.makePed(1,1));
assert(actors.every((p,i)=>p.citizenId===reconstructed[i].citizenId&&p.seed===reconstructed[i].seed&&p.sh===reconstructed[i].sh&&p.hgt===reconstructed[i].hgt),'representative identity changed after reconstruction');
Drivers.update(0,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__pauseAdmission();Drivers.__indexVehicles();loaded.t=time(1,.35);const p=actors[0],job=Citizens.plan(loaded,0),door=R.doorOf(job.target);p.x=door.x+.5;p.y=door.y;p.tx=door.x;p.ty=door.y;R.peds=[p];let entered=false,maxStep=0;
for(let i=0;i<400;i++){const x=p.x,y=p.y;R.updatePed(p,.02);maxStep=Math.max(maxStep,Math.hypot(p.x-x,p.y-y));if(p.state==='inside'&&p.routineAtKey){entered=true;break;}}
assert(entered&&p.dest===job.target,'representative did not reach its actual routine target');assert(maxStep<.04,'routine moved actor by teleport');
const px=p.x,py=p.y,record=loaded.citizenRecords.find(r=>r[0]===p.citizenSlot);for(let i=0;i<20;i++)R.updatePed(p,.05);assert(p.state==='inside'&&p.x===px&&p.y===py,'stationary turn time advanced routine');assert(loaded.citizenRecords.find(r=>r[0]===p.citizenSlot)===record,'unchanged citizen snapshot was reallocated');
loaded.t=time(1,.78);R.syncCitizenRoutine(p);assert(p.routineActivity==='home'&&p.dest===Citizens.plan(loaded,0).target&&(p.state==='walk'||p.state==='inside'&&p.dest===job.target),'turn-time phase did not select home');
const moving=p.dest,oldKey=Citizens.key(moving);let moved=false;for(let y=0;y<GRID&&!moved;y++)for(let x=0;x<GRID;x++){if(x===moving.x&&y===moving.y)continue;if(loaded.canMoveTo(moving,x,y)===true){moved=loaded.moveBuilding(moving,x,y).ok;break;}}
assert(moved,'no legal building move fixture');const beforeMove={x:p.x,y:p.y};R.syncCitizenRoutine(p);assert(p.routineBuildingKey===Citizens.plan(loaded,0).targetKey&&p.routineBuildingKey!==oldKey&&p.x===beforeMove.x&&p.y===beforeMove.y,'moved target did not replan safely');
const removed=p.dest;loaded.buildings=loaded.buildings.filter(b=>b!==removed);R.updatePed(p,.02);assert(p.dest!==removed&&p.routineBuilding!==removed,'demolished target remained assigned');
const crossing=p.crossingJunction;p.crossingJunction={x:p.x,y:p.y};const previous=p.dest;loaded.t=time(1,.87);R.syncCitizenRoutine(p);assert(p.dest===previous,'routine replaced an active crossing');p.crossingJunction=crossing;
return {representatives:actors.length,weekday:'home/work/errand/leisure',weekend:true,saveReconstructed:true,actualJourney:entered,maxStep,demolitionReplanned:true,movedTargetReplanned:true};
`;
console.log('Citizen routine trial:',new Function(prefix+code+'\n'+check)());

// A scheduled destination replaces a simulated journey on an existing car.
// Planning the following turn must not complete the current leg early.
new Function('assert',prefix+code+`
const g=new Game(); g.vt=0; Drivers.update(0,{g});
const c=Drivers.fleet.find(c=>c.id==='car:60'),before=Drivers.roadTrips();
assert.equal(before.length,Drivers.fleet.length);
assert(before.every(r=>r.source==='sim'&&r.edgeId&&r.routeClass&&Number.isFinite(r.destination.x)));
const activity=Citizens.plan(g,0),initial=Drivers.place(c);
assert.equal(Drivers.assignRoadTrip(c.id,-1),null);
assert.equal(Drivers.assignRoadTrip(c.id,Citizens.LIMIT),null);
assert.equal(Drivers.assignRoadTrip(Drivers.fleet.find(v=>v.kind==='semi').id,0),null);
const first=Drivers.assignRoadTrip(c.id,0);
assert(first&&first.targetKey===activity.targetKey);
assert.equal(Drivers.assignRoadTrip(c.id,1),null);
assert.equal(Drivers.assignRoadTrip('car:42',0),null);
first.cancel();
assert.equal(first.status,'cancelled');
const leg=Drivers.assignRoadTrip(c.id,0);
first.cancel();
assert.equal(leg.status,'travelling');
assert.deepEqual(Drivers.place(c),initial);
const snapshot=()=>Drivers.roadTrips().find(r=>r.vehicleId===c.id);
const row=snapshot();
assert.equal(row.routeClass,activity.activity);
assert.equal(row.targetKey,activity.targetKey);
assert.equal(row.source,'citizen');
row.destination.x=-1;
assert.equal(snapshot().destination.x,leg.x);
let finalApproach=false;
for(let i=0;i<1200&&leg.status==='travelling';i++){
  g.vt+=.05;
  Drivers.update(.05,{g,networkTrams:[]});
  if(c.e.b.x===leg.x&&c.e.b.y===leg.y&&c.chosen){
    finalApproach=true;
    assert.equal(leg.status,'travelling');
    assert.equal(snapshot().trip,row.trip);
    assert.deepEqual(snapshot().destination,{x:leg.x,y:leg.y});
  }
}
assert(finalApproach);
assert.equal(leg.status,'arrived');
assert.equal(c.prev.b.x,leg.x);assert.equal(c.prev.b.y,leg.y);
assert.equal(snapshot().source,'sim');
assert.equal(Drivers.assignRoadTrip(c.id,0),null,'must preserve committed turn');
Drivers.seed(96);
const next=Drivers.fleet.map(v=>v.id).reduce((ticket,id)=>ticket||Drivers.assignRoadTrip(id,0),null);
assert(next);
g.buildings.splice(g.buildings.indexOf(activity.target),1);
Drivers.update(0,{g});
assert.equal(next.status,'cancelled');
assert(!Drivers.roadTrips().some(r=>r.source==='citizen'));
console.log('Scheduled car leg arrived at',leg.x,leg.y,'after',g.vt,'seconds');
`)(require('node:assert/strict'));
