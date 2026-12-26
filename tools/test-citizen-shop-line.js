#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const extra=['assets','homeassets','walk','shop-visits','venues','auditorium','civic-interiors']
  .map(name=>require('node:fs').readFileSync(__dirname+'/../game/js/'+name+'.js','utf8')).join('\n');
const check=`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],networkTrams:[],tram:{},cars:[],_pg:null});
g.t=(1+.53-.665)*Citizens.DAY_SECONDS;
Drivers.build();Drivers.seed(0);Drivers.update(0,R);
Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.refreshVehicleIndex();
const bakery=g.buildings.find(b=>b.type==='bakery');
const slot=Array.from({length:Citizens.LIMIT},(_,i)=>i).find(i=>Citizens.plan(g,i).target===bakery);
assert(Number.isInteger(slot));
const spots=Array.from({length:MAX_QUEUE},(_,i)=>R.queuePoint(bakery,i)).filter(Boolean);
assert(spots.length>=3&&spots.length<=MAX_QUEUE);
for(let i=0;i<spots.length;i++){
  const q=spots[i];
  assert(R.citizenPoseStaticSafe(q.x,q.y));
  if(i)assert(R.pedLineClear(q.x,q.y,spots[i-1].x,spots[i-1].y));
  for(let j=0;j<i;j++)assert(Math.hypot(q.x-spots[j].x,q.y-spots[j].y)>.4);
}
assert.equal(R.queuePoint(bakery,MAX_QUEUE),null);
const customer=(index)=>({...spots[index],dest:bakery,state:'walk',fx:0,fy:1,ph:0,sp:.5,hgt:1,off:0,
  tx:spots[index].x,ty:spots[index].y,vx:0,vy:0,wait:0,waitFor:'',qStuck:0,prog:Infinity});
const first=customer(0),third=customer(2);
R.pedArrive(first);
R._citizenSerial=slot;
const p=R.makePed(spots[1].x,spots[1].y);
const snapshot=()=>JSON.stringify([g.turn,g.t,g.res,g.pop,g.xp]);
const before=snapshot();
R.peds=[first,p,third];
R.buildPedGrid();
R.updatePed(p,.05);
assert.equal(p.routineActivity,'errand');
assert.equal(p.state,'queue');
assert.equal(p.qSlot,1);
R.pedArrive(third);
assert.deepEqual(bakery.queue,[first,p,third]);
assert.equal(Citizens.buildingActivity(g,bakery,[p]).queue,1);
assert.equal(Citizens.journey(g,p).state,'queue');
Citizens.snapshotLocks(g,R.peds);
assert.equal(g.citizenLocks.get(slot),bakery);
g.save();
const reloaded=new Game();assert(reloaded.load());
const record=reloaded.citizenRecords.find(row=>row[0]===slot);
assert.deepEqual(record.slice(3,5),[Citizens.key(bakery),0]);
assert(!reloaded.buildings.find(b=>b.id===bakery.id).queue);
assert.equal(Citizens.attendance(reloaded,[]).entries,0);
const oldTimer=p.timer;
first.timer=1;
const served=[],serve=R.pedServed;
R.pedServed=function(q){served.push(q);serve.call(this,q);};
let maxStep=0;
for(let i=0;i<330&&served.length<3;i++){
  R.buildPedGrid();
  for(const q of R.peds){
    if(q.state==='inside')continue;
    const x=q.x,y=q.y;
    R.updatePed(q,.05);
    maxStep=Math.max(maxStep,Math.hypot(q.x-x,q.y-y));
    if(q.state==='queue')assert(!R.onCarriageway(q.x,q.y)&&!R.onTrack(q.x,q.y));
  }
  R.separatePeds(.05);
  if(i===6)assert.equal(p.timer,oldTimer);
}
assert.deepEqual(served.map(q=>R.peds.indexOf(q)),[0,1,2]);
assert(maxStep<.04);
assert.equal(bakery.queue.length,0);
assert.equal(p.state,'inside');
assert.equal(p.routineAtKey,p.routinePhase);
assert.equal(p.doorTrip.e.b,bakery);
assert.equal(Citizens.attendance(g,[p]).entries,1);
assert.equal(Citizens.buildingActivity(g,bakery,[p]).inside,1);
assert.equal(snapshot(),before);
assert.equal(p.citizenId,'representative:'+slot);
for(const q of R.peds)assert.equal(q.queueBuilding,null);
// A queued resident retains a real destination across normal turn changes.
// Demolition cancels the outstanding claim before the next possible service.
p.state='walk';p.routineAtKey=null;
assert(R.joinShopLine(p));
g.t+=90;
R.updatePed(p,.05);
assert.equal(p.state,'queue');
g.demolish(bakery);
R.updatePed(p,.05);
Citizens.snapshotLocks(g,R.peds);
assert.equal(p.state,'routineWait');assert.equal(p.dest,null);
assert.equal(bakery.queue.length,0);
assert(!g.citizenLocks.has(slot));
assert.equal(p.routineSkipReason,'shop-closed');
assert.equal(Citizens.attendance(g,[p]).entries,1);
assert.equal(p.citizenId,'representative:'+slot);
return {slots:spots.length,maxStep,served:served.length};
`;
console.log('Resident shop line passed',new Function('assert',prefix+code+'\n'+extra+'\n'+check)(require('node:assert/strict')));
