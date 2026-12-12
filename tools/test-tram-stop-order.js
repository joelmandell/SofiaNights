'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tram=fleet[0];
fleet.splice(1);
const stops=[0,.01,.02,3.98,3.99,4].map(s=>({s,x:40+s,y:40,n:'stop '+s}));
const path={pts:[[40,40],[44,40]],cum:[0,4],len:4,stops};
const events=[];
Trams.onStop((actor,stop)=>events.push([actor.dir,stop.s]));
for(const dir of [-1,1]){
 const start=dir===1?3.97:.03;
 Object.assign(tram,{path,s:start,dir,travelDistance:0,dwell:0,at:null,speed:.5});
 events.length=0;
 const order=dir===1?[3.98,3.99,4]:[.02,.01,0];
 for(const s of order){
  Trams.update(.1);
  assert.equal(tram.s,s,'nearest stop in travel direction');
  assert(tram.dwell>0);
  assert.equal(tram.at.s,s);
  assert(Math.abs(tram.travelDistance-Math.abs(start-s))<1e-8);
  while(tram.dwell>0)Trams.update(.1);
 }
 assert.deepEqual(events,order.map(s=>[dir,s]));
 const before=tram.travelDistance;
 tram.clearanceBlocked=true;
 for(let i=0;i<3;i++){
  Trams.update(0);
  assert.equal(tram.dir,dir,'feed refresh reversed stationary tram');
  assert.equal(tram.clearanceBlocked,true,'feed refresh released the brake');
  assert.equal(tram.travelDistance,before);
 }
 Trams.update(.1);
 assert.equal(tram.dir,-dir);
 assert.equal(events.filter(e=>e[1]===order[2]).length,1,'terminal event repeated');
}
`)(assert);
console.log('Forward and reverse tram stop order, dwell and endpoint events passed');
