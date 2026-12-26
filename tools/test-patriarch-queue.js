'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const path=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
const light=Drivers.__busJunctionEvents(path).find(a=>a.node.x===32.06&&a.node.y===67.51);
const line=light.s-VehicleGeometry.size(path.kind).l-Math.max(.045,light.setback||0);
const e=graph.edges.find(e=>e.sourceWayId==='672412404');
assert(light.sig&&light.dy<-.95&&e.b.x===light.node.x);
// Drive up under a red signal and verify the actual waiting pose
// before sweeping through it. Then let the trolleybus take its green.
const b=Drivers.buses.find(b=>b.r.id==='9:shape:1ar9uic');
Drivers.buses.splice(0,Infinity,b);Drivers.fleet.length=0;
Object.assign(b,{r:path,dir:1,bay:0,s:line-.3,wait:0,retired:false,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const red=Array.from({length:16},(_,i)=>i).find(i=>[0,3].every(d=>Drivers.phase(light.sig,light.dx,light.dy,i+d).red));
assert(Number.isFinite(red));
const R={g:{vt:red},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<60;i++){
 R.g.vt=red+i*.05;
 Drivers.__tickOfflineBus(.05,R);
}
assert.equal(b.waitReason,'signal');
assert(Math.abs(b.s-line)<1e-6);
let checks=0;
for(const bay of [0,.5,1]){
 const p=Drivers.placeBus({r:path,kind:path.kind,dir:1,bay,s:line});
 assert(VehicleGeometry.roadClear(path.kind,p.x,p.y,p.ang));
 for(const next of e.b.out)for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<e.lanes;lane++){
  if(!graph.legalTurn(e,next,kind))continue;
  const {off}=graph.laneOffset(e,lane,kind),out=graph.laneOffset(next,lane,kind);
  for(let i=-100;i<=100;i++){
   const d=i/100;
   if(d>next.len)break;
   const c=d<0?{kind,e,next,s:e.len+d,lane,off}:
     {kind,e:next,s:d,lane:out.idx,off:out.off,prev:e,prevOff:off};
   assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(c),path.kind,p,.025),
     kind+' lane '+lane+' into '+next.id+' touches line 9 at '+d);
   checks++;
  }
 }
}
assert(checks>10000);
for(let i=60;i<380;i++){
 R.g.vt=red+i*.05;
 Drivers.__tickOfflineBus(.05,R);
}
assert(b.s>light.s+.5,'line 9 failed to depart');
console.log('Patriarch Evtimiy westbound sweep',checks);
`)(assert);

// The hatchback still crosses the westbound trolleybus lane after
// its centre leaves the junction. Both vehicles must then depart.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();const g=Drivers.__roundTest();
const e=g.edges.find(q=>q.sourceWayId==='672412404'),next=e.b.out.find(q=>q.sourceWayId==='459903185');
const c=Drivers.fleet[0],kind='hatch',lane=1;
Drivers.fleet.splice(1);
const bus=Drivers.buses.find(b=>b.id==='sim:trolleybus:1:shape:pun1sw:1:0');
Drivers.buses.splice(0,Infinity,bus);
Object.assign(c,{kind,e,next,lane,off:g.laneOffset(e,lane,kind).off,v:.616452357,s:2.41520905162,speed:0,
 prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
Object.assign(bus,{s:98.806397854,v:.62,stopProfileSpeed:.62,retired:false,dir:1,bay:0,wait:0});
Drivers.__indexVehicles();
const R={g:{vt:14},networkTrams:[],nearPeds:()=>[]};
let held=false;
for(let i=0;i<100;i++){
 R.g.vt+=.05;Drivers.update(.05,R);
 held||=bus.waitReason==='junction';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),bus.kind,Drivers.placeBus(bus),.005),'trolleybus contact '+i);
}
assert(held&&c.e===next&&bus.s>100);
`)(assert);

// A northbound trailer has crossed the centre of the junction before
// its front corner passes the opposing red queue.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(a=>a.sourceWayId==='459903185'&&a.direction==='reverse');
const prev=e.b.incoming.find(a=>a.sourceWayId==='672412404');
const next=e.b.out.find(a=>a.sourceWayId==='255067192');
const trailer={kind:'semi',prev,prevOff:g.laneOffset(prev,0,'semi').off,
 e:e.twin,lane:0,off:g.laneOffset(e.twin,0,'semi').off,
 next:e.twin.b.out.find(a=>a.sourceWayId==='661793090')};
for(const kind of ['hatch','taxi','police','sedan','van','semi']){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s,lane:0,off:g.laneOffset(e,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(let i=0;i<=200;i++){
  const q=Drivers.place({...trailer,s:i*.005});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.005),kind+' at '+i);
 }
}
`)(assert);
