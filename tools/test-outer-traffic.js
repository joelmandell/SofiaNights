'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const extra=['outer-streets','outer-traffic','outer-transit'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
new Function('assert',prefix+code+extra+`
const circuit=[[-2000,0,1,0],[-1900,0,1,0],[-1900,100,1,0],[-2000,100,1,16]];
const network=OuterStreets.create({roads:[],routes:[]});
const traffic=OuterTraffic.create([circuit],network);
assert.equal(traffic.signals.length,1);
const [signal]=traffic.signals,[a]=traffic.cars;
assert.equal(signal.id,'osm:16');
assert(traffic.poleAt(signal.heads[0].x,signal.heads[0].y,.075));
assert.equal(a.kind,'sedan');
assert(Drivers.phase(signal,-1,0,10).red);
const step=(time,block=()=>false,others=[])=>traffic.update(.05,time,others,block);
for(let i=0;i<300;i++)step(10);
assert.equal(a.waitReason,'signal');
assert(Math.abs(a.x-signal.x-.32)<.12);
const before=a.distance;
for(let i=0;i<100;i++)step(1);
assert(a.distance>before+1);
const stop=a.distance;
for(let i=0;i<20;i++)step(1,()=>true);
assert.equal(a.waitReason,'crossing');
assert.equal(a.distance,stop);
const bus={x:a.x+Math.cos(a.ang)*.5,y:a.y+Math.sin(a.ang)*.5,ang:a.ang,kind:'bus',route:13};
step(1,()=>false,[bus]);
assert.equal(a.waitReason,'queue');
assert.equal(a.distance,stop);
for(let i=0;i<2000;i++){
 const x=a.x,y=a.y;
 step(i*.05);
 assert(Math.hypot(a.x-x,a.y-y)<.04);
 assert(!OuterStreets.central(a.x,a.y));
}
assert(a.distance>32);
console.log('Exterior traffic signal, crossing, queue and continuous route passed');
`)(assert);
const data=['outer-traffic-data','outer-data','outer-water-data','city-data'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
new Function('assert',prefix+code+extra+data+`
const network=OuterStreets.create({...SofiaCityData,buildings:SofiaOuterBuildings,water:SofiaOuterWater});
const traffic=OuterTraffic.create(SofiaOuterRoutes,network);
assert(traffic.signals.length>500);
assert.equal(new Set(traffic.signals.map(s=>s.id)).size,traffic.signals.length);
assert.equal(new Set(traffic.cars.map(a=>a.id)).size,traffic.cars.length);
for(const name of ['Obelya 1','Studentski grad','Bankya','Boyana','Mladost 1']){
  const [x,y]=SofiaCityData.places.find(p=>p[3]===name);
  assert(traffic.cars.some(a=>Math.hypot(a.x-48-x/25,a.y-48-y/25)<35),name);
}
for(let i=0;i<=200;i++){
  traffic.update(.05,i*.05,[],()=>false);
  if(i%100===0)for(const a of traffic.cars){
    assert(!OuterStreets.central(a.x,a.y));
    assert(network.onRoad(a.x,a.y),a.id+' outside road');
    assert(network.clearDisc(a.x,a.y,.075),a.id+' obstructed');
    assert(!traffic.overlaps(a,a),a.id+' contact');
  }
}
assert(traffic.cars.filter(a=>a.distance>1).length>traffic.cars.length*.9);
console.log(traffic.cars.length,'cars and',traffic.signals.length,'mapped signal nodes');
`)(assert);
