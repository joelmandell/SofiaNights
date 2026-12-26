'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1180238388'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='414615526');
const routes=Drivers.__busRoutes().flatMap(line=>[line,line.returnPath].filter(Boolean))
 .filter(r=>Drivers.__busJunctionEvents(r).some(q=>q.node===e.b));
assert(routes.length>=11&&routes.some(r=>r.id==='8:shape:u4q8bw:network-return'));
const car0=Drivers.fleet[0],bus0=Drivers.buses[0];
for(const r of routes){
 const events=Drivers.__busJunctionEvents(r).filter(q=>q.node===e.b);
 assert.equal(events.length,1);
 assert.equal(e.crossingBox.node,e.b);
 assert.equal(e.b.out.length,1);
 const at=events[0].s;
 let carWait=false,busWait=false;
 for(const kind of ['hatch','taxi','police','van','sedan','semi'])for(let lane=0;lane<e.lanes;lane++){
  if(kind==='semi'&&!g.legalTurn(e,next,kind))continue;
  for(const delay of (r.num==='8'?[-.6,-.3,0,.3,.6]:[-.6,0,.6])){
   const c={...car0,kind,e,next,chosen:true,routeEdges:[next],goal:null,prev:null,parking:null,lane,
     off:g.laneOffset(e,lane,kind).off,s:e.len-1.6-delay,v:.49,speed:.49,stuck:0,distance:0,junctions:new Set()};
   const b={...bus0,r,num:r.num,kind:r.kind,s:at-1.8,bay:0,v:.58,dir:1,wait:0,dwell:0,
     retired:false,stop:-1,junctions:new Set(),distance:0};
   Drivers.fleet.splice(0,Infinity,c);Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
   const scene={g:{vt:207},networkTrams:[],nearPeds:()=>[]};
   for(let i=0;i<180;i++){
    Drivers.update(.05,scene);scene.g.vt+=.05;
    carWait||=c.waitReason==='junction';
    busWait||=b.waitReason==='junction';
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.005),
     [r.id,kind,lane,delay,i,c.s,b.s,c.waitReason,b.waitReason].join(' '));
   }
   assert(c.e===next&&b.s>at+.7,'Both approaches must clear');
   Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
  }
 }
 assert(carWait&&busWait,r.id+' needs both arrival orders');
}
`)(require('node:assert/strict'));
