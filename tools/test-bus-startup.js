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
const before=Trams.fleet;
const t=R.networkTrams.find(t=>t.source==='sim'&&!t.stopped);
assert.deepEqual(Trams.departureSweep({...t,source:'live'},4),[]);
assert.deepEqual(Trams.departureSweep({...t,stopped:true},4),[]);
assert(Trams.departureSweep(t,4).length>0);
Drivers.update(.001,R);
assert.deepEqual(Trams.fleet,before,'bus placement advanced tram state');
const buses=Drivers.visibleBuses;
assert.equal(buses.length,156);
assert.equal(new Set(buses.map(b=>b.r.id)).size,100);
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
 for(const e of Drivers.__busJunctionEvents(b.r)){
  const remain=e.s-b.s;
  // Allow the first millisecond of normal movement.
  if(remain>0&&e.setback>0)assert(remain+.001>=VehicleGeometry.size(b.kind).l+e.setback,
    b.id+' starts past the stop line at '+e.node.x+','+e.node.y);
 }
 // Compare against independently advanced positions on the source
 // path, including bogie headings and the first platform boundary.
 for(const tr of Trams.__fleet()){
  if(p.underground||tr.dwell>0)continue;
  const start=Trams.__pointAt(tr.path,tr.s,tr.dir);
  if(Math.hypot(start.x-p.x,start.y-p.y)>4)continue;
  for(let i=1;i<=80;i++){
   const d=tr.speed*i*.05,s=tr.s+tr.dir*d;
   if(s<0||s>tr.path.len||tr.path.stops.some(q=>(q.s-tr.s)*tr.dir>1e-6&&(q.s-tr.s)*tr.dir<d))break;
   const q=Trams.__pointAt(tr.path,s,tr.dir);
   assert(!Drivers.__vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),
     b.id+' starts in front of '+tr.id);
  }
 }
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
console.log('All 156 buses start clear of vehicles on 100 runs in both source orders');
