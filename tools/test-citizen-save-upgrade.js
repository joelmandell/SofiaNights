#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const dense=require('node:fs').readFileSync(require.resolve('./phase1-fixtures.js'),'utf8');
const check=`
const clone=x=>JSON.parse(JSON.stringify(x));
const read=()=>JSON.parse(localStorage.getItem(SAVE_KEY));
function reload(d){
  if(d)localStorage.setItem(SAVE_KEY,JSON.stringify(d));
  const game=new Game();
  assert(game.load());
  return game;
}
function checkIds(g){
  const ids=g.buildings.map(b=>b.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const b of g.buildings){
    assert(Number.isInteger(b.id)&&b.id>0&&b.id<g.nextId);
    for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)assert.equal(g.buildingAt(x,y),b);
  }
  return ids;
}
const starter=new Game();
starter.view3d=false;
starter.geoOn=true;
starter.soundOn=false;
starter.followSofiaWeather=false;
starter.steps={on:true,total:7401,today:455,day:'2026-12-26',carry:8};
starter.t=(1+.09-.665)*Citizens.DAY_SECONDS;
starter.save();
const legacy=read();
delete legacy.nextId;
delete legacy.buildingIdsVersion;
for(const b of legacy.buildings)delete b.id;
legacy.rival.buildings[0].id=1;
legacy.rival.buildings[1].id=1;
const input=JSON.stringify(legacy,null,1);
localStorage.setItem(SAVE_KEY,input);
const migrated=reload(),ids=checkIds(migrated);
assert.deepEqual(ids,ids.map((_,i)=>i+1));
assert.equal(localStorage.getItem(CITIZEN_BACKUP_KEY),input);
assert.equal(localStorage.getItem(SAVE_KEY),input);
assert(migrated.save());
const first=read();
for(const k of ['steps','geoOn','view3d','followSofiaWeather','soundOn','questIndex','road','rival','stats','res','pop','turn'])
  assert.deepEqual(first[k],legacy[k]);
assert.deepEqual(checkIds(reload()),ids);
assert.deepEqual(checkIds(reload(legacy)),ids);
const damage=clone(first);
damage.nextId=-8;
const mixed=[null,77,77,-1,1,1.3,0x80000000,'43'];
mixed.forEach((v,i)=>damage.buildings[i].id=v);
const repaired=reload(damage),repairedIds=checkIds(repaired);
assert.equal(repairedIds[1],77);
assert.equal(repairedIds[4],1);
assert.deepEqual(checkIds(reload(damage)),repairedIds);
assert(repaired.save());
assert.deepEqual(checkIds(reload()),repairedIds);
assert.equal(localStorage.getItem(CITIZEN_BACKUP_KEY),input);
const g=reload(first);
const home=Citizens.relationships(g,0).home,old=Citizens.key(home);
const actor={citizenSlot:0,state:'inside',routineActivity:'home',routinePhase:Citizens.period(g.t,0).key,
  routineBuilding:home,routineAtKey:'inside',x:home.x-.5,y:home.y-.5,citizenLifecycle:'active'};
Citizens.capture(g,actor,true);
Citizens.recordEntry(g,actor);
Citizens.recordEntry(g,actor);
Citizens.recordEntry(g,{citizenSlot:1,routineBuilding:g.buildings.find(b=>b.type==='bakery')});
const entries=(city,b)=>b?Citizens.buildingActivity(city,b,[]).entries:Citizens.attendance(city,[]).entries;
assert.equal(entries(g),3);
assert.equal(entries(g,home),2);
assert(g.save());
const occupied=read();
assert(occupied.citizenRefs.r.some(([k,id])=>k===old&&id===home.id));
const replacement=clone(occupied);
replacement.buildings.find(b=>b.id===home.id).id=replacement.nextId++;
const without=reload(replacement);
assert.equal(entries(without),3);
assert.equal(entries(without,without.buildingAt(home.x,home.y)),0);
assert.deepEqual(without.citizenRecords[0].slice(3,5),[null,2]);
assert.equal(Citizens.saveTies(without).r[0][1],null);
// Same type on a different lot and shuffled input. The original IDs win.
const shuffled=clone(occupied),homes=shuffled.buildings.filter(b=>b.type===home.type);
const a=homes.find(b=>b.id===home.id),b=homes.find(b=>b!==a);
assert(b);
[a.x,b.x]=[b.x,a.x];[a.y,b.y]=[b.y,a.y];
shuffled.buildings.reverse();
const swapped=reload(shuffled);
checkIds(swapped);
assert.equal(Citizens.relationships(swapped,0).home.id,home.id);
assert.equal(entries(swapped,Citizens.relationships(swapped,0).home),2);
assert.equal(entries(swapped),3);
assert.deepEqual(swapped.citizenRecords[0].slice(3,5),[Citizens.key(swapped.buildings.find(q=>q.id===home.id)),0]);
let plot;
for(let y=0;y<GRID&&!plot;y++)for(let x=0;x<GRID;x++){
  if(g.spotFree(x,y,home.w,home.h,false)&&g.canMoveTo(home,x,y)===true){plot={x,y};break;}
}
assert(plot);
assert(g.moveBuilding(home,plot.x,plot.y).ok);
assert.deepEqual(g.citizenRecords[0].slice(3,5),[Citizens.key(home),0]);
assert(g.save());
assert.equal(Citizens.relationships(reload(),0).home.id,home.id);
const rig={...actor,state:'routineWait',transitLeg:'waiting',transitPlan:{vehicleId:'temporary-run'}};
Citizens.capture(g,rig,true);
const wait=g.citizenRecords[0].slice();
assert.deepEqual(wait.slice(3,5),[Citizens.key(home),0]);
for(const patch of [{inTransit:true},{boarding:true},{stationTrip:{phase:'in'}}]){
  Citizens.capture(g,{...rig,...patch,x:8,y:9},true);
  assert.deepEqual(g.citizenRecords[0],wait);
}
g.demolish(home);
const rebuilt=g.place(home.type,plot.x,plot.y,true);
assert(rebuilt.ok&&rebuilt.b.id!==home.id);
g.citizenRecords[0][5]=NaN;
assert(g.save());
const removed=reload();
assert.equal(entries(removed),3);
assert.equal(read().citizenEntries.r.length,1);
assert.deepEqual(removed.citizenRecords[0].slice(3,5),[null,2]);
assert.equal(Citizens.saveTies(removed).r[0][1],null);
const highest=removed.nextId-1;
removed.demolish(removed.buildings.find(b=>b.id===highest));
assert(removed.save());
assert.equal(reload().nextId,highest+1);
// If no surface anchor had been captured, recover in the ordinary connected
// pose search after initializing the actual vehicle index.
const noAnchor=clone(occupied);
noAnchor.citizens.r[0].splice(4,3,0,null,null);
const game=reload(noAnchor),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.build();Drivers.seed(0);Drivers.update(0,R);
Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.refreshVehicleIndex();
const p=R.makePed(1,1);
R.peds=[p];
assert(p.citizenRestorePending);
R.resolveCitizenRestores();
assert(!p.citizenRestorePending&&R.citizenPoseSafe(p));
assert.equal(p.citizenId,'representative:0');
assert.equal(p.routineBuilding.id,home.id);
assert(!p.inTransit&&!p.transitPlan&&!p.boarding);
assert.equal(entries(game),3);
assert.equal(entries(game,p.routineBuilding),2);
game.t+=Citizens.DAY_SECONDS;
assert.equal(entries(game),0);
assert.equal(entries(game,p.routineBuilding),0);
assert(game.save());
assert(!('citizenEntries' in read()));
Citizens.recordEntry(game,p);
assert.equal(entries(game),1);
const malformedCounts=[
  {v:1,day:1,count:1,r:[[home.id,2]]},
  {v:1,day:1,count:3,r:[[home.id,1],[home.id,1]]},
  {v:1,day:1,count:1,r:[[home.id,1]],extra:'future'},
  {v:2,day:1,count:1,r:[[home.id,1]]},null
];
for(const citizenEntries of malformedCounts){
  localStorage.setItem(SAVE_KEY,JSON.stringify({...occupied,citizenEntries}));
  assert(game.load());
  assert.equal(entries(game),0);
  Citizens.recordEntry(game,{citizenSlot:0,routineBuilding:game.buildings[0]});
  assert(game.save());
  assert.deepEqual(read().citizenEntries,citizenEntries);
}
localStorage.setItem(SAVE_KEY,JSON.stringify(occupied));
assert(game.load()&&game.save());
assert.deepEqual(read().citizenEntries,occupied.citizenEntries);
// Unknown extensions, including explicit null, must survive normal use.
for(const ext of [null,{v:9,r:['future'],more:{preserve:true}},{v:1,r:[[old,0]]}]){
  const f=reload({...occupied,citizenRefs:ext,citizens:ext,citizenTies:ext});
  Citizens.plan(f,0);
  assert(f.save());
  for(const key of ['citizens','citizenTies','citizenRefs'])assert.deepEqual(read()[key],ext);
}
// Same-instance reload clears the opaque extension and old runtime references.
const active=reload(occupied),prior=active.buildings;
for(const bad of [{...first,v:9},{...first,buildingIdsVersion:3},{...first,buildings:[null]}]){
  localStorage.setItem(SAVE_KEY,JSON.stringify(bad));
  assert.equal(active.load(),false);
  assert.equal(active.buildings,prior);
  assert.equal(active.save(),false);
  assert.deepEqual(read(),bad);
}
localStorage.setItem(SAVE_KEY,JSON.stringify(first));
assert(active.load()&&active.save());
assert(!('citizenRefs' in read()));
// A backup failure must never allow autosave to replace its only input.
storage.delete(CITIZEN_BACKUP_KEY);
localStorage.setItem(SAVE_KEY,input);
const put=localStorage.setItem,log=console.warn;
let warnings=0;
try{
  console.warn=()=>warnings++;
  localStorage.setItem=(k,v)=>{if(k===CITIZEN_BACKUP_KEY)throw Error('quota');put(k,v);};
  assert(active.load());
  assert.equal(active.save(),false);
  assert.equal(localStorage.getItem(SAVE_KEY),input);
  localStorage.setItem=(k,v)=>{if(k===SAVE_KEY)throw Error('interrupted');put(k,v);};
  assert.equal(active.save(),false);
  assert.equal(localStorage.getItem(SAVE_KEY),input);
}finally{localStorage.setItem=put;console.warn=log;}
assert(warnings>=2&&active.save());
assert.equal(localStorage.getItem(CITIZEN_BACKUP_KEY),input);
assert.deepEqual(checkIds(reload()),ids);
const city=new Game();
densePhase1City(city);
for(let i=0;i<Citizens.LIMIT;i++){
  const plan=Citizens.plan(city,i);
  if(plan.target){
    Citizens.capture(city,{citizenSlot:i,state:'walk',routineActivity:plan.activity,
      routinePhase:plan.key,routineBuilding:plan.target,x:22.5,y:14.5},true);
    Citizens.recordEntry(city,{citizenSlot:i,routineBuilding:plan.target});
  }
}
assert(city.save());
const complete=read(),priorSchema=clone(complete);
for(const k of ['buildingIdsVersion','citizens','citizenTies','citizenRefs','citizenEntries','nextId'])delete priorSchema[k];
for(const b of priorSchema.buildings)delete b.id;
const extraBytes=Buffer.byteLength(JSON.stringify(complete))-Buffer.byteLength(JSON.stringify(priorSchema));
assert(extraBytes<512000);
assert.equal(phase1WorldSnapshot(reload()),phase1WorldSnapshot(city));
return {legacyIds:ids.length,repairedIds:repairedIds.length,extraBytes,denseBuildings:city.buildings.length};
`;
console.log('Citizen save migration passed',new Function('assert','Buffer',prefix+code+'\n'+dense+'\n'+check)(require('node:assert/strict'),Buffer));
