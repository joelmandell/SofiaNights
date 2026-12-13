'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const modules=['util','streets','outer-streets','outer-transit'];
const {OuterTransit,OuterStreets,VehicleGeometry}=Function(modules.map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n')+
  ';return {OuterTransit,OuterStreets,VehicleGeometry}')();
const owner={},other={};
function crossing(x){
  const points=[{x,y:-33},{x,y:-31}];
  return {radius:.14,points,segments:[points]};
}
for(const [type,kind] of [['0','tram'],['11','trolleybus'],['3','bus']]){
  const data={roads:[[1,-2500,-2000,-1900,-2000]],routes:[[type,'8',-2500,-2000,-1900,-2000]]};
  const roads=OuterStreets.create(data);
  const sim=OuterTransit.create(data,{days:[[],[1]],trips:[[0,100,1,0]],patterns:[[0,0,0,0,100,100,600]]},roads);
  const [a]=sim.update(0,0);
  assert.equal(a.kind,kind);
  assert(!sim.reserve(owner,crossing(a.x)));
  const x=a.x+3,move=crossing(x);
  assert(sim.reserve(owner,move));
  assert(!sim.reserve(other,move));
  assert(roads.onRoad(x,-32.26,.075)&&!roads.onRoad(x,-32.26,0));
  for(let i=1;i<=220;i++){
    sim.update(0,i*.1);
    assert.equal(sim.fleet[0],a);
    assert(a.x+VehicleGeometry.size(kind).l<x-move.radius);
  }
  assert.equal(a.waitReason,'crossing');
  const stop={x:a.x,d:a.distance};
  sim.release(other);
  for(let i=221;i<=650;i++)sim.update(0,i*.1);
  assert.equal(a.x,stop.x);
  assert.equal(a.distance,stop.d);
  sim.release(owner);
  sim.update(0,65.1);
  assert(a.x>stop.x&&a.x-stop.x<.04);
  assert.equal(a.waitReason,null);
  for(let i=652;i<=750;i++)sim.update(0,i*.1);
  assert(a.x>x);
}
console.log('Exterior transit waits through a service minute, respects claim ownership and resumes smoothly');
