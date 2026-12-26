'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const service=Drivers.__busRoutes().find(r=>r.id==='7:shape:1w6o8rd');
const back=service.returnPath;
assert(back?.networkReturn&&back.returnPath===service);
assert.deepEqual(back.pts[0],service.pts.at(-1));
assert.deepEqual(back.pts.at(-1),service.pts[0]);
const edge=Drivers.__roundTest().edges.find(e=>e.id==='osm:43699756:segment:0:forward');
assert(edge.one&&!edge.closed);
assert.deepEqual(back.pts[1],[edge.b.x,edge.b.y]);
const bus=Drivers.buses.find(b=>b.r===service);
let samples=0;
for(let i=1;i<back.pts.length;i++){
 const start=back.cum[i-1],len=back.cum[i]-start,n=Math.ceil(len/.025);
 for(let j=0;j<=n;j++){
  const p=Drivers.placeBus({...bus,r:back,s:start+len*j/n});
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),'off road at segment '+i+' sample '+j);
  samples++;
 }
}
for(const r of [service,back]){
 const a=Drivers.placeBus({...bus,r,s:r.len}),b=Drivers.placeBus({...bus,r:r.returnPath,s:0});
 assert(Math.hypot(a.x-b.x,a.y-b.y)<.01,'terminal position jump');
 assert(Math.cos(a.ang-b.ang)>.9999,'terminal reversal');
}
const departures=Drivers.__busRoutes().filter(r=>r.returnPath?.directDeparture);
assert.deepEqual(departures.map(r=>String(r.num)).sort(),['2','5','6','8']);
for(const run of departures){
 const next=run.returnPath,vehicle=Drivers.buses.find(b=>b.r===run);
 assert.deepEqual(run.pts.at(-1),next.pts[0]);
 assert(Drivers.__legalBusConnector(next.pts[0],next.pts[1]));
 let last;
 for(let i=-125;i<=325;i++){
  const p=Drivers.placeBus({...vehicle,r:i<0?run:next,s:i<0?run.len+i*.001:i*.001});
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),run.id+' departure left road');
  if(last){
   const dx=p.x-last.x,dy=p.y-last.y;
   assert(Math.hypot(dx,dy)<.002,run.id+' lateral jump');
   assert(Math.cos(p.ang-last.ang)>.9999,run.id+' reversed heading');
   assert(dx*p.ux+dy*p.uy>=0,run.id+' moved backward');
  }
  last=p;
 }
}
console.log('Continuous direct departures passed',departures.length,'runs');
console.log('Line 7 partial edge return passed',samples,'poses');
`)(assert);

// A clipped arrival and a queued departure share the western gate.
// The inbound coach must be able to finish and enter the return run.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const [origin,arriving,leader]=['1:shape:5rnulw:1:0','7:shape:1xxims1:0:0','7:shape:1xxims1:1:0']
  .map(id=>Drivers.buses.find(b=>b.id==='sim:trolleybus:'+id));
const outbound=arriving.r,R={g:{vt:246},networkTrams:[],nearPeds:()=>[]};
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,arriving,leader);
Object.assign(leader,{s:1.1139260893,wait:30,bay:0});
Object.assign(arriving,{r:outbound.returnPath,s:outbound.returnPath.len-2.8,bay:0,wait:0});
Drivers.__indexVehicles();
assert(!Drivers.__dispatchBus(origin,R),'admitted into queue across return lane');
for(let i=0;i<200;i++){
 R.g.vt+=.05;
 Drivers.__tickOfflineBus(.05,R);
 const a=Drivers.placeBus(arriving),b=Drivers.placeBus(leader);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(arriving.kind,a,leader.kind,b,.01),'arrival hit queued coach at '+i);
}
assert.equal(arriving.r,outbound);
assert(!arriving.retired&&arriving.s>0);
assert(!Drivers.__dispatchBus(origin,R));
leader.wait=0;
for(let i=0;i<700;i++){
 R.g.vt+=.05;
 Drivers.__tickOfflineBus(.05,R);
 const next=Drivers.__dispatchBus(origin,R);
 if(next){
  assert.equal(next.trip,origin.trip+1);
  assert.equal(next.r,origin.r);
  return;
 }
}
assert.fail('departure never resumed');
`)(assert);

// A clipped diagonal road meets the service origin via a short boundary
// segment. The coach must not rotate abruptly to face along the boundary.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
for(const id of ['2:shape:1b6pae2','5:shape:1b4r1dw','7:shape:1xxims1','8:shape:u4q8bw']){
 const run=Drivers.__busRoutes().find(r=>r.id===id),r=run.returnPath;
 assert.deepEqual(r.pts.at(-1),run.pts[0]);
 let last;
 for(let i=40;i>=0;i--){
  const p=Drivers.placeBus({r,kind:run.kind,s:r.len-i*.02});
  assert(VehicleGeometry.roadClear(run.kind,p.x,p.y,p.ang));
  if(last){
   assert(Math.cos(p.ang-last.ang)>Math.cos(.06),'boundary heading snap '+id);
   assert(Math.hypot(p.x-last.x,p.y-last.y)<.03,'boundary position jump '+id);
  }
  last=p;
 }
}
`)(assert);

// An outbound line 7 coach can be trapped behind the line 1 queue
// inside the taper. Let it clear before a second line 7 turns around.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const [a,b]=Drivers.buses.filter(b=>b.r.id==='7:shape:1xxims1');
const outbound=b.r,back=outbound.returnPath;
Drivers.buses.splice(0,Drivers.buses.length,a,b);
Object.assign(a,{r:back,s:back.len-2.6,wait:0,bay:0});
Object.assign(b,{s:.37,wait:6,bay:0});
let held=false;
for(let i=0;i<320;i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:216+i*.05},networkTrams:[],nearPeds:()=>[]});
 const p=Drivers.placeBus(a),q=Drivers.placeBus(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,.01),'opposing line 7 contact '+i);
 if(a.waitReason==='queue'&&b.wait>0)held=true;
}
assert(held&&a.r===outbound&&a.s>0&&!a.retired,'inbound trolleybus failed to resume');
`)(assert);

// Sample the actual pose used by both views, including the final
// fractional step and the first step after a clipped route origin.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean));
let samples=0,worst=0;
for(const r of paths){
 const bus={r,kind:r.kind,s:0,bay:0};
 let prev=Drivers.placeBus(bus);
 for(let i=1;i<=Math.ceil(r.len/.024);i++){
  bus.s=Math.min(r.len,i*.024);
  const p=Drivers.placeBus(bus);
  const turn=Math.acos(Math.max(-1,Math.min(1,p.ux*prev.ux+p.uy*prev.uy)));
  assert(turn<Math.PI/12,'heading snap '+r.id+' at '+bus.s);
  assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.09,'pose jump '+r.id+' at '+bus.s);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road '+r.id+' at '+bus.s);
  prev=p;worst=Math.max(worst,turn);samples++;
 }
}
assert(paths.size>=114&&samples>280000);
console.log({paths:paths.size,samples,maxTurnDegrees:worst*180/Math.PI});
`)(assert);

new Function('assert',prefix+code+`
Drivers.update(.001,null);
const route=Drivers.__busRoutes().find(r=>r.num==='260'&&r.stops.some(s=>s.nodeId===319270420));
assert(route&&!route.returnPath,'Five Corners must have an edge departure');
const coach=Drivers.buses.find(b=>b.r===route);
assert(coach&&!coach.retired);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,coach);
let served=false,returned=false;
for(let i=0;i<1800;i++){
 Drivers.__tickOfflineBus(.05,null);
 if(coach.r===route&&coach.wait>0&&Math.abs(coach.s-route.stops[0].s)<.05)served=true;
 if(served&&Drivers.buses.some(b=>b!==coach&&b.r===route&&b.s>.5)){returned=true;break;}
}
assert(served&&returned,'line 260 failed to dwell and depart');
`)(assert);

// The Eagles' Bridge relation is stored against both one-way carriageways.
new Function('assert',prefix+code+`
const source=SOFIA_BUS.find(r=>r.n==='75');
const original=JSON.stringify(source);
Drivers.update(.001,null);
assert.equal(JSON.stringify(source),original);
const routes=Drivers.__busRoutes().filter(r=>r.num==='75');
assert.equal(routes.length,1);
const [route]=routes;
assert.deepEqual(route.stops.map(st=>st.nodeId),[387817223,2641911806]);
assert.equal(route.pts[0][0],GRID);
assert.equal(route.pts.at(-1)[0],GRID);
const coaches=Drivers.buses.filter(b=>b.r===route);
assert.equal(coaches.length,2);
const coach=coaches[0];
Drivers.buses.splice(0,Drivers.buses.length,coach);
Drivers.fleet.length=0;
const calls=[];
for(let i=0;i<4000&&!coach.retired;i++){
 const waiting=coach.wait>0;
 Drivers.__tickOfflineBus(.05,null);
 if(!waiting&&coach.wait>0)calls.push(coach.s);
}
assert.deepEqual(calls,route.stops.map(st=>st.s));
assert(coach.retired&&coach.s===route.len);
`)(assert);
