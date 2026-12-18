'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const origin=Drivers.buses.find(b=>b.r.id==='6:shape:iq1b63');
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[],g:{vt:0}};
const fresh=Drivers.__dispatchBus(origin,scene);
assert(fresh);
const p=Drivers.placeBus(fresh);
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:0');
const stop=tram.path.stops.find(s=>s.n==='БУЛ. ВАСИЛ ЛЕВСКИ'&&Math.hypot(s.x-p.x,s.y-p.y)<2);
assert(stop);
function dispatch(dwell,dir){
 Object.assign(tram,{s:stop.s,at:stop,dwell,dir,parked:false});
 const a=Trams.list().find(q=>q.id===tram.id);
 assert(a.stopped);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(origin.kind,p,'tram',{...a,ang:Math.atan2(a.dy,a.dx)}));
 scene.networkTrams=[a];
 return Drivers.__dispatchBus(origin,scene);
}
assert(dispatch(5,-1),'platform dwell covers dispatch');
assert(dispatch(2,-1),'rear clears before the platform departure');
assert(!dispatch(.1,-1),'TM23 leaves the platform across the origin of trolleybus 6');
assert(dispatch(.1,1),'outbound tram moves away from the origin');
`)(require('node:assert/strict'));
