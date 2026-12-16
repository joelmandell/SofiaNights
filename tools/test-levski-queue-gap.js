'use strict';
// A coach waiting at the four-to-three lane merge needs the next
// opening, but must not keep the approach closed indefinitely.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:280990331:segment:1:forward');
const next=e.b.out.find(q=>q.sourceWayId==='43699756');
const body=VehicleGeometry.size('sedan').l,line=g.entryStopLine(e,next,body);
const car={id:'car',kind:'sedan',e,next,lane:0,off:g.laneOffset(e,0).off,s:e.len-line,
 distance:0,v:.6,stuck:40,junctions:new Set()};
const admit=()=>Drivers.__reserveVehicleCrossing(car,e.b,line,body,{nearPeds:()=>[],networkTrams:[]});
for(const id of ['5:shape:1b4r1dw','6:shape:qhsoos']){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const events=Drivers.__busJunctionEvents(r),index=events.findIndex(q=>q.node.x===50.16&&q.node.y===70.78);
 const event=events[index],s=event.s-VehicleGeometry.size(r.kind).l-.045;
 const b={id,r,s,kind:r.kind,dir:1,bay:0,signalQueue:{events,index,path:r,s,since:-10}};
 Drivers.__moveIndexedVehicle(b,b.kind,Drivers.placeBus(b));
 assert(admit(),'premature priority');
 b.signalQueue.since=-20;
 assert(admit(),'preempted a committed car');
 Drivers.__releaseJunction(car);
 assert(admit(),'ordinary red preempted the older queue');
 b.signalQueue.blockedExit=true;
 assert(admit(),'priority revoked an existing claim');
 Drivers.__releaseJunction(car);
 assert(!admit(),'car took the reserved gap '+id);
 b.signalQueue.since=-34;
 assert(admit(),'courtesy wait exceeded a cycle');
 Drivers.__releaseJunction(car);
 b.signalQueue.since=-20;b.s+=.1;
 assert(admit(),'stale stop position blocked traffic');
 Drivers.__releaseJunction(car);
 Drivers.__indexVehicles();
}
`)(assert);
