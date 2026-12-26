'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const e=find('osm:672353546:segment:0:forward'),link=find('osm:451618682:segment:0:forward'),exit=find('osm:283133452:segment:0:forward');
assert(e&&link&&exit&&e.b===link.a&&link.b===exit.a);
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti').returnPath;
const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===79.12&&q.node.y===57.81);
const red=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red);
const bus=s=>Drivers.placeBus({r,kind:'bus',s,bay:0,dir:1});
const passing=Array.from({length:241},(_,i)=>bus(event.s-1.2+i*.01));
const historical=bus(4.647850189657637);
const data=[];let checks=0;
let width=0;
for(const arm of link.b.incoming){
 const sine=Math.abs(link.dx*arm.dy-link.dy*arm.dx);
 if(sine>.7)width=Math.max(width,StreetGeometry.width(arm.road)/2/sine);
}
for(const kind of ['hatch','sedan','van','semi','taxi','police'])for(let lane=0;lane<e.lanes;lane++){
 const body=VehicleGeometry.size(kind).l,off=g.laneOffset(e,lane,kind).off;
 const c={kind,e,next:link,routeEdges:[link,exit],goal:exit.b,off,lane,v:.65,speed:0};
 const pose=remain=>Drivers.place({...c,s:e.len-remain});
 const collide=(p,q,pad=.025)=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,pad);
 let current=null;
 for(let i=0;i<=Math.ceil(e.len/.005);i++){
  const remain=Math.max(0,e.len-i*.005);c.s=e.len-remain;
  const room=Drivers.__shortRoom(c,remain,body,red,{networkTrams:[],nearPeds:()=>[]},Infinity,.05);
  if(room<Infinity){current=remain-room;break;}
 }
 const nominal=current??Math.max(0,body+.045-link.len);
 const baseline=pose(nominal),baselineCollisions=passing.filter(q=>collide(baseline,q)).length;
 let safe=null;
 for(let i=0;i<=100;i++){
  const remain=nominal+i*.01;if(remain>e.len)break;
  const p=pose(remain);
  if(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang)&&passing.every(q=>!collide(p,q))){
    safe=remain;break;
  }
 }
 assert(current!==null,'red approach did not stage');
 assert(Math.abs(current-(body+.46-link.len))<1e-6,'incorrect feeder stop line');
 assert(VehicleGeometry.roadClear(kind,baseline.x,baseline.y,baseline.ang),'waiting vehicle outside road');
 assert.equal(baselineCollisions,0,'waiting '+kind+' intersects bus sweep');
 checks+=passing.length;
 const scene={networkTrams:[],nearPeds:()=>[]};c.s=e.len-current;
 assert.equal(Drivers.__shortRoom(c,current,body,red,scene,Infinity,.05),0);
 assert.equal(c.waitReason,'signal');
 assert(Array.from({length:64},(_,i)=>i*.25).some(t=>Drivers.__shortRoom(c,current,body,t,scene,Infinity,.05)===Infinity),'no usable green window');
 assert(Drivers.__junctionHeld(c,link.b),'green admission lacked reservation');
 Drivers.__releaseJunction(c);
 data.push({kind,lane,body,nominal,baselineCollisions,safe,requiredTotalSetback:safe===null?null:safe+link.len-body,
  trace:kind==='semi'&&lane===0?{p:pose(.2566447488784207),overlap:collide(pose(.2566447488784207),historical,0)}:undefined});
}
assert.equal(data.length,12);
assert(data.find(q=>q.trace)?.trace.overlap,'historical collision not reproduced');
console.log('Evlogi feeder swept clearance and green admission passed',{checks,vehicles:data.length});
`)(assert);
