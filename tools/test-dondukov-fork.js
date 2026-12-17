'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const {edges,laneOffset,legalTurn,entryStopLine}=Drivers.__roundTest();
// Check both ends of Tsar Osvoboditel. At the eastern end the
// returning traffic also sweeps the lane it just left.
const approach=edges.find(e=>e.sourceWayId==='157756008');
for(const [e,b,start] of [
 [edges.find(e=>e.id==='osm:554835481:segment:0:reverse'),approach,-55],
 [approach,approach.b.out.find(q=>q.sourceWayId==='314726789'),0]
]){
const kinds=['sedan','hatch','taxi','police','van','semi'];
const poses=[];
 for(const kind of kinds)for(const a of b.a.incoming){
 if((a===e&&start<0)||!legalTurn(a,b,kind))continue;
 for(let lane=0;lane<a.lanes;lane++){
   const from=laneOffset(a,lane,kind),to=laneOffset(b,lane,kind);
   for(let i=start;i<=120;i++){const p=Drivers.place(i<0?{kind,e:a,next:b,s:a.len+i*.01,lane,off:from.off}:
   {kind,e:b,prev:a,prevOff:from.off,lane:to.idx,off:to.off,s:i*.01});
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang),kind+" off road at "+i);
 poses.push([kind,p]);
  }
 }
}
assert(poses.length>(start<0?3000:2600));
let checks=0;
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 const {off}=laneOffset(e,lane,kind);
 for(const next of e.b.out)if(legalTurn(e,next,kind)){
  const s=e.len-entryStopLine(e,next,VehicleGeometry.size(kind).l);
  assert(s>0);
  const p=Drivers.place({kind,e,next,s,lane,off});
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of poses){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),kind+' waits in '+k+' sweep on lane '+lane);
   checks++;
  }
 }
}
assert(checks>50000);
console.log('Dondukov fork clearance',e.id,checks);
}
`)(assert);

// Check the actual red queue, both lanes, and departure on green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const {edges,laneOffset,legalTurn}=Drivers.__roundTest();
const find=id=>edges.find(e=>e.id==='osm:'+id+':forward');
const e=find('314726789:segment:0'),a=find('554835481:segment:1'),b=find('314726788:segment:0');
const kinds=['sedan','hatch','taxi','police','van','semi'];
const poses=[];
for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++){
 const from=laneOffset(a,lane,kind),to=laneOffset(b,lane,kind);
 for(let i=-90;i<=90;i++){
  const p=Drivers.place(i<0?{kind,e:a,next:b,s:a.len+i*.01,lane,off:from.off}:
    {kind,e:b,prev:a,prevOff:from.off,lane:to.idx,off:to.off,s:i*.01});
  poses.push([kind,p]);
 }
}
let checks=0;
const fleet=Drivers.fleet.slice(),R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
Drivers.buses.length=0;
const start=-e.b.signal.offset-(Math.abs(e.dx*e.b.signal.dx+e.dy*e.b.signal.dy)>.707?0:8)+32;
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 const {off}=laneOffset(e,lane,kind);
 for(const next of e.b.out)if(legalTurn(e,next,kind)){
  const c={...fleet.find(q=>q.kind===kind),kind,e,next,s:.1,prev:null,off,lane,chosen:true,
    speed:.55,v:.55,distance:0,junctions:new Set(),id:'fork-'+checks};
  Drivers.fleet.splice(0,Infinity,c);
  Drivers.__indexVehicles();
  for(let i=0;i<80;i++){
   R.g.vt=start+9+i*.05;
   assert(Drivers.phase(e.b.signal,e.dx,e.dy,R.g.vt).red);
   Drivers.update(.05,R);
  }
  assert(c.e===e&&c.waitReason==='signal'&&c.speed<.001);
  const p=Drivers.place(c);
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of poses){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.025),kind+' waits in '+k+' sweep on lane '+lane);
   checks++;
  }
  for(let i=0;i<115&&c.e===e;i++){
   R.g.vt=start+16+i*.05;
   Drivers.update(.05,R);
  }
  assert(c.e===next,'queue failed to resume');
  c.distance+=3;
  assert(!Drivers.__junctionHeld(c,e.b));
 }
}
assert(checks>70000);
console.log('Tsar Osvoboditel red queue clears eastbound Dondukov traffic',checks);
`)(assert);

// Cars arriving near amber must stop outside the through lane or
// finish a crossing reserved before the change. Check each outcome.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='314726789'),next=e.b.out.find(q=>q.sourceWayId==='554835481');
const fleet=Drivers.fleet.slice();Drivers.buses.length=0;
const start=-e.b.signal.offset-(Math.abs(e.dx*e.b.signal.dx+e.dy*e.b.signal.dy)>.707?0:8)+32;
let total=0,stopped=0;
for(const kind of ['sedan','semi'])for(const v of [.42,.55,.72])for(let n=0;n<40;n++){
 const c={...fleet.find(q=>q.kind===kind),kind,e,next,s:.1,prev:null,off:g.laneOffset(e,0,kind).off,lane:0,chosen:true,
   speed:v,v,distance:0,junctions:new Set(),id:'fork-'+total};
 Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 let waited=false;
 for(let i=0;i<420&&c.e===e;i++){
  const t=R.g.vt=start+3+n*.1+i*.05;
  const red=Drivers.phase(e.b.signal,e.dx,e.dy,t).red;
  const owned=Drivers.__junctionHeld(c,e.b);
  Drivers.update(.05,R);
  if(!red||owned)continue;
  assert(c.e===e&&!Drivers.__junctionHeld(c,e.b),'entered on red');
  assert(e.len-c.s>=VehicleGeometry.size(kind).l+.51-1e-6,'rear conflict at red '+kind+' '+v+' '+n);
  waited=true;
 }
 assert.equal(c.e,next,'failed to resume on green');
 if(waited)stopped++;
 total++;c.distance+=3;Drivers.__junctionHeld(c,e.b);
}
assert(stopped>0&&stopped<total);
console.log('Dondukov late arrivals',{total,stopped});
`)(assert);

// Dondukov westbound. Keep the red queue clear of the turn from
// Tsar Osvoboditel and release it after the turning vehicle leaves.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:314726788:segment:0:reverse');
const next=e.b.out.find(q=>q.sourceWayId==='554835481');
const other=e.b.incoming.find(q=>q.sourceWayId==='314726789');
const kinds=['sedan','hatch','taxi','police','van','semi'];
const start=-e.b.signal.offset-(Math.abs(e.dx*e.b.signal.dx+e.dy*e.b.signal.dy)>.707?0:8)+32;
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const fleet=Drivers.fleet.slice();Drivers.buses.length=0;
function stage(edge,kind,lane,s,id){
 return {...fleet.find(q=>q.kind===kind),kind,e:edge,next,s,prev:null,off:g.laneOffset(edge,lane,kind).off,lane,chosen:true,
   speed:.55,v:.55,distance:0,junctions:new Set(),parking:null,routeEdges:[next],id};
}
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++)for(const turn of kinds){
 const c=stage(e,kind,lane,.46,'queue'),b=stage(other,turn,0,.03,'turn');
 Drivers.fleet.splice(0,Infinity,c,b);Drivers.__indexVehicles();
 let passed=false;
 for(let i=0;i<240;i++){
  R.g.vt=start+9+i*.05;Drivers.update(.05,R);
  if(i<95){
   const p=Drivers.place(c),q=Drivers.place(b);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,turn,q,.01),[kind,lane,turn,i]);
   if(b.e===next)passed=true;
   assert(c.e===e);
  }
  if(c.e===next)break;
 }
 assert(passed&&c.e===next,[kind,lane,turn,'queue did not resume']);
 for(const a of [c,b])Drivers.__releaseJunction(a);
}
`)(assert);
