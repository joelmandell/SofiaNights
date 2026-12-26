'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),out=g.edges.find(e=>e.sourceWayId==='53562668'&&e.direction==='reverse');
const node=out.a,entry=node.incoming.find(e=>e.sourceWayId==='53562667');
const scene={networkTrams:[],nearPeds:()=>[]};
for(const [kind,lane,id] of [['semi',0,'6:shape:iq1b63'],['hatch',0,'8:shape:6hea8u'],['van',1,'1:shape:5rnulw']]){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===node.x&&q.node.y===node.y&&q.dy<-.95);
 const events=Drivers.__busJunctionEvents(r),index=events.indexOf(ev);
 const body=VehicleGeometry.size(r.kind).l;
 const bus={id:'coach',r,kind:r.kind,s:ev.s-ev.setback-body,bay:0,dir:1,v:.6,distance:0,junctions:new Set()};
 const car={id:'turning',kind,lane,e:out,prev:entry,prevOff:g.laneOffset(entry,lane,kind).off,
   next:out.b.out.find(e=>e.sourceWayId==='1207733482'),off:g.laneOffset(out,lane,kind).off,
   s:kind==='semi'?.56:.45,distance:0,v:.56,junctions:new Set()};
 Drivers.fleet.splice(0,Infinity,car);Drivers.__indexVehicles();
 assert(!Drivers.__reserveBusApproach(bus,events,index,body,scene,0),kind+' admitted early');
 assert.equal(bus.approachBlockerId,car.id);
 car.s=1.4;Drivers.__indexVehicles();
 assert(Drivers.__reserveBusApproach(bus,events,index,body,scene,0),kind+' failed to release '+bus.approachBlock);
 Drivers.__releaseJunction(bus);
}
`)(require('node:assert/strict'));
