'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const modules=['util','streets','outer-streets','outer-transit','outer-transit-data','city-data'];
const {OuterTransit,OuterStreets,data,table}=Function(modules.map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n')+
  ';return {OuterTransit,OuterStreets,data:SofiaCityData,table:SofiaOuterTimetable}')();
const roads=OuterStreets.create(data);
const sim=OuterTransit.create(data,table,roads);
const fleet=minute=>sim.update(minute,0);
const night=a=>/^N[1-4]$/.test(a.num);
assert(!fleet(720).some(night));
assert(fleet(720).some(a=>a.kind==='tram'&&a.num==='21'));
assert(!fleet(6*1440+720).some(a=>a.kind==='tram'&&a.num==='21'));
const previous=fleet(70).filter(night);
assert.deepEqual(new Set(previous.map(a=>a.num)),new Set(['N1','N2','N3','N4']));
assert(previous.every(a=>a.id.startsWith('sim:outer:-1:')));
const initial=fleet(957);
assert(initial.length>300&&new Set(initial.map(a=>a.id)).size===initial.length);
assert(initial.every(a=>roads.onRoad(a.x,a.y)&&!OuterStreets.central(a.x,a.y)));
assert(initial.some(a=>a.num==='150'&&Math.hypot(a.x+142.76,a.y+156.6)<25));
assert.deepEqual(new Set(initial.map(a=>a.kind)),new Set(['tram','bus','trolleybus']));
let before=new Map(),moving=0;
for(let step=0;step<120;step++){
  const current=new Map();
  for(const a of sim.update(957,step*.1)){
    assert(Number.isFinite(a.x+a.y+a.ang+a.distance));
    const b=before.get(a.id);
    if(b){
      const d=Math.hypot(a.x-b.x,a.y-b.y);
      assert(d<=.085001);
      assert(Math.abs(Math.atan2(Math.sin(a.ang-b.ang),Math.cos(a.ang-b.ang)))<=.250001);
      if(d>.001)moving++;
    }
    current.set(a.id,{x:a.x,y:a.y,ang:a.ang});
  }
  before=current;
}
assert(moving>10000);
OuterTransit.tick(957,0);
for(let i=0;i<119;i++)OuterTransit.tick(957,.1);
OuterTransit.attach(data,table,roads);
assert(OuterTransit.fleet.length>300);
const a=OuterTransit.fleet[0];
assert(OuterTransit.vehicleAt(a.x,a.y,.075));
console.log('Exterior GTFS calendar, road placement, motion and collision checks passed');
const ids=rows=>rows.map(a=>a.id).sort();
assert.deepEqual(ids(sim.update(957,3600)),ids(OuterTransit.create(data,table,roads).update(1017,0)));
assert.deepEqual(ids(sim.update(1439,4260)),ids(OuterTransit.create(data,table,roads).update(1510,0)));

// A final arrival on a minute boundary must remain available for alighting.
// Match only the mode on the route and suppress ambiguous platform labels.
for(const type of ['0','3','11']){
  const sample={roads:[],routes:[[type,'8',-2500,-2000,-1900,-2000]],
    stops:[[-2500,-2000,'First',[type]],[-2200,-2000,'Middle',[type]],
      [-2200,-2000,'Metro',['1']],[-1900,-2000,'Last',[type]]]};
  const timetable={days:[[],[1]],trips:[[0,60,1,0]],patterns:[[0,0,0,0,30,30,300,60,60,600]]};
  const run=OuterTransit.create(sample,timetable);
  const first=run.update(0,0)[0];
  assert.equal(first.at,'First');
  assert.equal(first.nextPlatform.n,'Middle');
  assert.equal(run.update(0,28)[0].approach.n,'Middle');
  assert.equal(run.update(0,30)[0].at,'Middle');
  assert.equal(first.nextPlatform.n,'Last');
  assert.equal(run.update(0,59.95)[0].approach,null);
  assert.equal(run.update(1,0)[0],first);
  assert(first.terminal&&first.stopped&&first.at==='Last'&&!first.nextPlatform);
  for(let i=1;i<50;i++)assert.equal(run.update(1,i/10)[0],first);
  assert.equal(run.update(1,5).length,0);
  assert.equal(OuterTransit.create(sample,timetable).update(1,0).length,0);
  sample.stops.push([-2202,-2000,'Other',[type]]);
  assert.equal(OuterTransit.create(sample,timetable).update(0,0)[0].nextPlatform.n,null);
  timetable.platforms=[[0,1,2]];timetable.labels=['First','Middle','Last'];
  const named=OuterTransit.create(sample,timetable).update(0,0)[0];
  assert(named.nextPlatform.exact&&named.nextPlatform.n==='Middle');
}
