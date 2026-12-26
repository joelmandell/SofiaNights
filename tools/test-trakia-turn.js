'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='23201620'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='96644683');
const routes=Drivers.__busRoutes().flatMap(line=>[line,line.returnPath].filter(Boolean))
 .filter(r=>Drivers.__busJunctionEvents(r).some(q=>q.node===e.b&&q.dx<-.95));
assert(routes.length>=7&&routes.some(r=>r.id==='3:shape:1740t4b'));
const bus=Drivers.buses[0],car=Drivers.fleet[0];
Drivers.fleet.length=0;
for(const r of routes){
 const events=Drivers.__busJunctionEvents(r);
 const idx=events.findIndex(q=>q.node===e.b&&q.dx<-.95);
 const at=events[idx].s,entry=events[idx-1];
 for(const start of [entry.s-.8,at-1]){
  const b={...bus,r,num:r.num,kind:r.kind,s:start,bay:0,v:.58,dir:1,wait:0,dwell:0,
   retired:false,stop:-1,junctions:new Set(),distance:0};
  Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
  const owner={e,next,distance:0,junctions:new Set()};
  assert(Drivers.__claimJunction(owner,e.b,2));
  const scene={g:{vt:142},networkTrams:[],nearPeds:()=>[]};
  for(let i=0;i<60;i++)Drivers.__updateBuses(.05,scene);
  const p=Drivers.placeBus(b);
  assert.equal(b.waitReason,'junction',r.id);
  if(start<entry.s)assert(b.s+VehicleGeometry.size(b.kind).l<entry.s,r.id+' blocks upstream junction');
  assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
  for(const kind of ['semi','van','police','hatch','taxi','sedan']){
   if(!g.legalTurn(e,next,kind))continue;
   const a=g.laneOffset(e,0,kind),out=g.laneOffset(next,0,kind);
   for(let i=-100;i<=100;i++){
    const q=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane:0,off:a.off}:
      {kind,e:next,prev:e,prevOff:a.off,lane:out.idx,s:i*.01,off:out.off});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,p,.01),[r.id,start,kind,i,b.s].join(' '));
   }
  }
  Drivers.__releaseJunction(owner);
  for(let i=0;i<140&&b.s<at+.6;i++)Drivers.__updateBuses(.05,scene);
  assert(b.s>=at+.6,r.id+' failed to leave');
  Drivers.__releaseJunction(b);
 }
 // A coach can keep or acquire priority over a van that has
 // yet to claim the junction.
 for(const committed of [false,true]){
  const b={...bus,r,num:r.num,kind:r.kind,s:at-1,bay:0,v:.58,dir:1,wait:0,dwell:0,
   retired:false,stop:-1,junctions:new Set(),distance:0};
  const c={...car,e,next,prev:null,parking:null,s:e.len-.7,lane:0,kind:'van',
    off:g.laneOffset(e,0,'van').off,junctions:new Set()};
  Drivers.buses.splice(0,Infinity,b);Drivers.fleet.push(c);Drivers.__indexVehicles();
  if(committed)assert(Drivers.__claimJunction(b,e.b,2));
  const scene={g:{vt:142},networkTrams:[],nearPeds:()=>[]};
  for(let i=0;i<60;i++)Drivers.__updateBuses(.05,scene);
  assert(b.s>at+.5,r.id+' stalled before an uncommitted van');
  Drivers.__releaseJunction(b);Drivers.fleet.length=0;
 }
}
`)(require('node:assert/strict'));
