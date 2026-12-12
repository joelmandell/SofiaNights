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
console.log('Line 7 partial edge return passed',samples,'poses');
`)(assert);
