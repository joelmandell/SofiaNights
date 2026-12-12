'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const snapshot=new Function('assert','reverse','hour',prefix+code+`
if(reverse)SOFIA_BUS.reverse();
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],tram:{},_pg:null,nearPeds:()=>[]});
g.t=(1+hour/24-.665)*420;
Trams.fit(0,GRID);
Trams.update(.05);
R.networkTrams=Trams.list();
Drivers.update(.001,R);
const buses=Drivers.visibleBuses;
assert.equal(buses.length,153);
assert.equal(new Set(buses.map(b=>b.r.id)).size,98);
const occupied=Drivers.fleet.map(c=>({id:c.id,kind:c.kind,p:Drivers.place(c)}));
assert(occupied.length>=96);
for(let i=0;i<occupied.length;i++){
 const a=occupied[i];
 for(let j=0;j<i;j++){
  const b=occupied[j];
  assert(!Drivers.__vehicleFootprintsOverlap(a.kind,a.p,b.kind,b.p),a.id+' starts over '+b.id);
 }
}
for(const t of R.networkTrams){
 occupied.push({id:t.id||t.num,kind:'tram',p:{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)}});
}
for(const b of buses){
 const p=Drivers.placeBus(b);
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang),b.id+' left its road');
 for(const q of occupied){
  assert(!Drivers.__vehicleFootprintsOverlap(b.kind,p,q.kind,q.p),b.id+' overlaps '+q.id);
 }
 occupied.push({id:b.id,kind:b.kind,p});
}
return buses.map(b=>[b.id,b.s]).sort();
`);
for(const hour of [8,12,23]){
 const original=snapshot(assert,false,hour);
 assert.deepEqual(snapshot(assert,true,hour),original);
}
console.log('All 153 buses start clear of vehicles on 98 runs in both source orders');
