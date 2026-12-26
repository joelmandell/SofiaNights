'use strict';
// Both central N4 joins use one continuous simulated block circuit.
// The GTFS/OSM source runs and stops retain their existing distances.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const runs=Drivers.__busRoutes();
const incoming=runs.find(r=>r.id==='N4:shape:q2hjsg');
const outgoing=runs.find(r=>r.id==='N4:shape:1kz5mom');
assert.equal(String(incoming.sourceRelationId),'16868618');
assert.equal(String(outgoing.sourceRelationId),'16868619');
assert.deepEqual(incoming.pts.at(-1),[66.22,35.96]);
assert.deepEqual(outgoing.pts[0],[66.22,35.96]);
const circuit=incoming.inferredCircuit;
assert(circuit&&circuit.span>15.6&&circuit.span<15.65);
const loop=incoming.returnPath;
const g=Drivers.__roundTest();
let last;
for(const [i,way] of circuit.ways.entries()){
 const [x,y]=loop.pts[i],[u,v]=loop.pts[i+1];
 const edge=g.edges.find(e=>e.a.x===x&&e.a.y===y&&e.b.x===u&&e.b.y===v&&e.sourceWayId===String(way));
 assert(edge&&g.allowed(edge,'bus'));
 if(last)assert(last.twin!==edge&&g.legalTurn(last,edge,'bus'));
 last=edge;
}
assert.deepEqual(loop.pts[circuit.ways.length],loop.pts[0]);
const pose=(r,s)=>Drivers.placeBus({r,kind:'bus',dir:1,s,bay:0});
function sample(a,b,s){return s<0?pose(a,a.len+s):pose(b,s);}
for(const [a,b,start] of [[incoming,loop,0],[outgoing.returnPath,outgoing,circuit.span]]){
 assert(a.throughReturn&&a.returnPath===b);
 assert(Drivers.__busJunctionEvents(a).some(e=>e.s===a.len&&e.node.x===66.22&&e.node.y===35.96));
 const linked=start?a:b,base=start?incoming:outgoing;
 assert.equal(linked.linkedRoute,base);
 const shift=start?linked.len-circuit.span-base.len:circuit.span;
 assert.equal(linked.stops.length,base.stops.length);
 for(const [i,stop] of base.stops.entries()){
  const copy=linked.stops[i];
  assert(Math.abs(copy.s-stop.s-shift)<1e-6);
  assert.deepEqual({...copy,s:stop.s},stop);
 }
 let prev;
 for(let i=-1990;i<1000*circuit.span+1990;i++){
  const p=sample(a,b,i*.001-start);
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),'N4 off road '+i);
  if(prev){
   const dx=p.x-prev.x,dy=p.y-prev.y;
   assert(Math.hypot(dx,dy)<.002&&dx*p.ux+dy*p.uy>0,'N4 jump or reversal '+i);
   assert(Math.cos(p.ang-prev.ang)>.9999,'N4 heading snap '+i);
  }
  prev=p;
 }
}
// Opposed coaches can pass all along the common two-way lead until
// the controlled junction at Dunav, where the turning sweep is reserved.
const lead=[];
for(let i=-195;i<=240;i++)lead.push(sample(incoming,loop,i*.01));
for(let i=-195;i<=240;i++){
 const p=pose(loop,circuit.span-i*.01);
 for(const q of lead)assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'bus',q,.006),'N4 opposing sweep '+i);
}
// Drive the actual coach through the circuit without a cab switch,
// respawn, missed junction or invented platform visit.
const b=Drivers.buses.find(b=>b.r===incoming);
Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.fleet.length=0;
Object.assign(b,{s:incoming.len-1.6,dir:1,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let prev=Drivers.placeBus(b);
for(let i=0;i<1150&&!(b.r===loop&&b.s>circuit.span+1);i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
 const p=Drivers.placeBus(b);
 assert(!b.retired&&!b.layover&&!b.wait&&!b.turning);
 assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.045&&Math.cos(p.ang-prev.ang)>.98);
 prev=p;
}
assert(b.r===loop&&b.s>circuit.span+1,'N4 failed to clear the circuit '+b.s+' '+b.waitReason);
`)(require('node:assert/strict'));
