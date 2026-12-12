'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__railOffsets:busRailOffsets, __busRoutes:')+`
Drivers.update(.001,null);
const bus=Drivers.buses.find(b=>b.r.id==='N4:shape:q2hjsg');
assert(bus,'N4 parallel track fixture');
let previous;
for(let i=0;i<=100;i++){
  const s=23.1+i*.01,p=Drivers.placeBus({...bus,s,bay:0});
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),'whole footprint stays on the road');
  const rail=RailGeometry.nearest(p.x,p.y);
  assert(rail.d>VehicleGeometry.size('bus').w+VehicleGeometry.size('tram').w+.06,'parallel track clearance');
  assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'tram',{...rail,ang:Math.atan2(rail.uy,rail.ux)}));
  if(previous)assert(Math.hypot(p.x-previous.x,p.y-previous.y)<.011,'no sudden side step');
  previous=p;
}
let checked=0;
for(const {r} of Drivers.buses){
  const offsets=Drivers.__railOffsets(r);
  if(!offsets)continue;
  assert.equal(offsets[0],0);
  assert.equal(offsets.at(-1),0);
  for(let i=1;i<offsets.length;i++){
    assert(Math.abs(offsets[i]-offsets[i-1])<=.2*(r.cum[i]-r.cum[i-1])+1e-7);
    if(r.stops?.some(stop=>stop.s>=r.cum[i-1]&&stop.s<=r.cum[i])){
      assert(Math.max(offsets[i-1],offsets[i])<=3/25,'preserve normal door position at stops');
      checked++;
    }
  }
}
assert(checked>0);
console.log('N4 parallel rail clearance and continuity passed');
`)(require('node:assert/strict'));
