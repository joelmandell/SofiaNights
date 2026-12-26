'use strict';
// Exercise the three OSM endpoints on both sides of their restored joins.
// A route matching the source relation still needs working car movements.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert','review',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
Drivers.fleet.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(Math.abs(id))&&(e.direction===(id>0?'forward':'reverse')));
const car=(path,kind,lane,s,v=.62)=>{
  const [e,next]=path,off=g.laneOffset(e,lane,kind).off;
  return {id:'fixture:'+e.id,kind,e,next,s,lane,off,v,speed:v,prev:null,chosen:true,
    routeEdges:path.slice(1),seed:42,choice:0,stuck:0,distance:0,junctions:new Set(),goal:path.at(-1).b};
};
const reset=(...actors)=>{
 Drivers.fleet.splice(0,Infinity,...actors); Drivers.__indexVehicles();
};
const scene=t=>({g:{vt:t},nearPeds:()=>[],networkTrams:[]});
// The N3 endpoint correction must not extend 200 backwards onto an
// opposing one-way or move its origin and downstream stop distances.
const run200=Drivers.__busRoutes().find(r=>r.id==='200:shape:zhmkbj');
assert.equal(run200.sourceRelationId,17898776);
assert.deepEqual(run200.pts[1],[24.58,30.83]);
assert.equal(Drivers.__legalBusConnector([24.7,30.58142857142857],run200.pts[0]),null);
assert(Drivers.__legalBusConnector(run200.pts[0],run200.pts[1]));
assert(Math.abs(run200.cum[1]-.13801064732661)<1e-8);
assert(Math.abs(run200.stops[0].s-25.7231518533016)<1e-8);
// Keep checking the same eight source chains after the gaps disappear
// from the network audit. Reverse way membership reverses its endpoints.
for(const id of [16148335,16148336,16148340,16350673,16364046,16868617,20726379,20733709]){
 const {ways,mode}=review.relations.find(q=>q.id===id);
 const expected=id===20733709?[1119346534,11453825143]:
   id===16364046?[11453825143,1119346534]:id===16868617?[11512178739]:[125290062];
 assert.equal(ways.length,expected.length+1);
 if(id===20733709)assert.deepEqual(ways,[-670304475,-22893221,-1234144805]);
 for(let i=0;i<expected.length;i++){
   const a=ways[i],b=ways[i+1],entry=find(a),exit=find(b);
   assert.equal(review.ways[Math.abs(a)][a>0?'end':'start'],expected[i]);
   assert.equal(review.ways[Math.abs(b)][b>0?'start':'end'],expected[i]);
   assert.deepEqual([entry.b.x,entry.b.y],review.points[expected[i]]);
   assert.equal(entry.b,exit.a);
   assert(g.legalTurn(entry,exit,mode));
 }
}
for(const route of [[276767618,673724111],[671934347,1234144805,22893221,670304475],[-670304475,-22893221,-1234144805,-671934347],[1248250644,1239220395]]){
 const path=route.map(find),e=path[0];
 for(let i=1;i<path.length;i++){
   assert.equal(path[i-1].b,path[i].a);
   for(const kind of ['sedan','bus'])assert(g.legalTurn(path[i-1],path[i],kind));
 }
 const c=car(path,'sedan',0,Math.max(0,e.len-1.25)),R=scene(2);
 reset(c);
 const visited=new Set([e]);
 for(let i=0;i<800;i++){
   R.g.vt+=.05;Drivers.update(.05,R);
   assert(Drivers.fleet.includes(c)&&!c.retiring,'lost through trip '+route);
   visited.add(c.e);
   const p=Drivers.place(c);
   assert(VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang),'left road '+route);
   if(c.e===path.at(-1)&&c.s>Math.min(c.e.len*.4,.65))break;
 }
 assert.deepEqual([...visited].map(q=>q.id),path.map(q=>q.id),'did not follow '+route);
 assert(c.e===path.at(-1)&&c.s>Math.min(c.e.len*.4,.65),'blocked '+route+' '+c.waitReason);
 Drivers.__releaseJunction(c);
}
const e=find(276767618),next=find(673724111);
// The two mapping fallbacks on adjacent links are now one controller,
// directly associated with the mapped central crossing and all four heads.
assert.deepEqual(e.b.signal.observations.map(p=>Number(p.id)).sort((a,b)=>a-b),
  [2813491319,5260129421,8805302273,9654141422]);
// Peak seed 42. A through hatchback used to commit in front of TM24
// and stop while still holding the reservation across the tracks.
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM24:0:1');
Trams.__fleet().splice(0,Infinity,tram);
Object.assign(tram,{s:18.08,dir:1,dwell:0,speed:.402,parked:false,clearanceBlocked:false,uasgArrival:null});
{
 const c=car([e,next],'hatch',1,e.len-g.entryStopLine(e,next,VehicleGeometry.size('hatch').l),.503),R=scene(35.6);
 reset(c);
 let held=false;
 for(let i=0;i<600;i++){
  Trams.update(.05);R.networkTrams=Trams.list();R.g.vt+=.05;Drivers.update(.05,R);
  const t=R.networkTrams[0],p={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,c.kind,Drivers.place(c),.01),'TM24 blocked at '+i);
  held||=c.waitReason==='tram';
  if(c.e===next&&c.s>1.3&&tram.s>20)break;
 }
 assert(held&&c.e===next&&c.s>1.3&&tram.s>20,'tram crossing failed '+[held,c.e.id,c.s,tram.s,c.waitReason]);
 Drivers.__releaseJunction(c);
}
// A coach abreast must leave the junction before the inner car merges.
{
 const c=car([e,next],'sedan',0,e.len-g.entryStopLine(e,next,VehicleGeometry.size('sedan').l),.711),R=scene(73.55);
 const r=Drivers.__busRoutes().find(r=>r.id==='76:shape:g3iy6e');
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 const b={r,kind:r.kind,id:r.id,s:ev.s-VehicleGeometry.size(r.kind).l-.045,dir:1,v:.53,bay:0,distance:0,
          stop:1,wait:0,dwell:0,junctions:new Set()};
 Drivers.buses.push(b);reset(c);
 for(let i=0;i<600;i++){
  R.g.vt+=.05;Drivers.update(.05,R);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.006),'76 blocked at '+i);
  if(c.e===next&&c.s>1.3&&b.distance>2)break;
 }
 assert(c.e===next&&c.s>1.3&&b.distance>2,'coach crossing failed '+[c.e.id,c.s,b.distance,c.waitReason,b.waitReason]);
 Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
}
`)(require('node:assert/strict'),require('./transit-source-review.json'));
