'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__railSetback:railSetback, __busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),routes=Drivers.__busRoutes();
const route94=routes.find(r=>r.id==='94:shape:pz6nti').returnPath;
const route280=routes.find(r=>r.id==='280:shape:1wvya6g');
assert.equal(route94.id,'94:shape:pz6nti:reverse:joined');
const event=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===79.12&&e.node.y===57.81);
const e94=event(route94),e280=event(route280);
assert(e94&&e280);
const pose=(r,s,kind='bus')=>Drivers.placeBus({r,s,kind,bay:0,dir:1});
const line=e=>e.s-VehicleGeometry.size('bus').l-Math.max(.045,e.setback||0,Drivers.__railSetback(e));
const held=pose(route94,line(e94));
const old94=pose(route94,4.315350189657641),old280=pose(route280,17.408856642352607);
const overlaps=(p,q,kind='bus',pad=.025)=>VehicleGeometry.vehicleFootprintsOverlap('bus',p,kind,q,pad);
assert(overlaps(old94,old280,'bus',0),'historical contact not reproduced');
assert(line(e94)<4.0&&line(e94)>3.6,'unexpected waiting position');
assert(VehicleGeometry.roadClear('bus',held.x,held.y,held.ang),'setback outside roadway');
let checks=0;
for(let i=0;i<=200;i++){
 const s=e280.s-1.6+i*.016;
 if(s>=0&&s<=route280.len){
  assert(!overlaps(held,pose(route280,s)),'waiting bus 94 intersects route 280 at '+s);
  checks++;
 }
}
const edge=graph.edges.find(e=>e.id==='osm:451618682:segment:0:forward');
const next=graph.edges.find(e=>e.id==='osm:283133452:segment:0:forward');
for(const kind of ['hatch','sedan','van','semi','taxi','police']){
 for(let lane=0;lane<edge.lanes;lane++){
  const off=graph.laneOffset(edge,lane,kind).off,newOff=graph.laneOffset(next,lane,kind).off;
  for(let i=0;i<=120;i++){
   const d=-Math.min(.6,edge.len)+(Math.min(.6,edge.len)+Math.min(.8,next.len))*i/120;
   const p=d<=0?Drivers.place({kind,e:edge,next,s:edge.len+d,lane,off}):
    Drivers.place({kind,e:next,s:d,lane,off:newOff,prev:edge,prevOff:off});
   assert(!overlaps(held,p,kind),'waiting bus 94 intersects '+kind+' '+lane+' '+d);
   checks++;
  }
 }
}
const b=Drivers.buses.find(b=>b.r.id==='94:shape:pz6nti');
assert(b);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.__releaseJunction(b);
Object.assign(b,{r:route94,s:line(e94)-.12,bay:0,dir:1,wait:0,retired:false,
 stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const red=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(e94.sig,e94.dx,e94.dy,t).red);
const R={g:{vt:red},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<80;i++)Drivers.__tickOfflineBus(.05,R);
assert.equal(b.waitReason,'signal');
assert(Math.abs(b.s-line(e94))<1e-6,'actual stop differs from audited line');
assert(!Drivers.__junctionHeld(b,e94.node),'red wait holds crossing');
const green=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(e94.sig,e94.dx,e94.dy,t).green);
R.g.vt=green;
for(let i=0;i<100&&b.s<=e94.s;i++)Drivers.__tickOfflineBus(.05,R);
assert(b.s>e94.s,'route 94 failed to resume');
console.log('Evlogi coach stop-line swept clearance and signal resume passed',{checks,line:line(e94)});
`)(assert);

// A returning 94 starts across the noses of the three westbound lanes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const approach=graph.edges.find(e=>e.id==='osm:283133452:segment:0:forward');
const route=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti').returnPath;
assert(approach.lanes===3&&route.len>=1);
const sweep=Array.from({length:101},(_,i)=>Drivers.placeBus({r:route,s:i*.01,bay:0,dir:1,kind:'bus'}));
let checks=0;
for(const next of approach.b.out)for(const kind of ['hatch','taxi','sedan','police','van','semi']){
 if(!graph.legalTurn(approach,next,kind))continue;
 for(let lane=0;lane<approach.lanes;lane++){
  const off=graph.laneOffset(approach,lane,kind).off;
  const s=approach.len-graph.entryStopLine(approach,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({e:approach,next,kind,lane,off,s});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of sweep){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,.015),kind+' lane '+lane+' clips returning 94');
   checks++;
  }
 }
}
assert(checks>=1818);
console.log('Route 94 westbound queue clearance passed',checks);
`)(assert);
