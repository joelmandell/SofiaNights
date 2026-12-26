'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const types=['semi','van','sedan','police','hatch','taxi'];
function check(e,next,sweep){
 assert(e.b===next.a&&sweep.length);
 for(const kind of types)for(let lane=0;lane<e.lanes;lane++){
  const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  assert(line<e.len);
  const p=Drivers.place({kind,e,next,s:e.len-line,lane,off:g.laneOffset(e,lane,kind).off});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),
    e.id+' lane '+lane+' '+kind+' obstructs '+k);
 }
}
const e=g.edges.find(e=>e.id==='osm:280990331:segment:1:forward');
const r=Drivers.__busRoutes().find(r=>r.id==='7:shape:1w6o8rd').returnPath;
check(e,find(43699756),Array.from({length:101},(_,i)=>
 [r.kind,Drivers.placeBus({r,kind:r.kind,s:i*.01,dir:1,bay:0})]));
`)(require('node:assert/strict'));

// The southbound line 9 coach must stop before a car turning north
// reaches the shared lane. Sample the full steering blend on either side.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='953080942'&&e.direction==='forward');
const path=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic');
const event=Drivers.__busJunctionEvents(path).find(q=>q.node.x===e.a.x&&q.node.y===e.a.y);
const s=event.s-VehicleGeometry.size(path.kind).l-Math.max(.045,event.setback||0);
const p=Drivers.placeBus({r:path,kind:path.kind,s,dir:1,bay:0});
assert(VehicleGeometry.roadClear(path.kind,p.x,p.y,p.ang));
for(const prev of e.a.incoming)for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 if(!g.legalTurn(prev,e,kind))continue;
 for(let i=-Math.floor(Math.min(.55,prev.len)*100);i<=100;i++){
  const a=i<0?prev:e;
  const q=Drivers.place({kind,e:a,next:i<0?e:null,prev:i<0?null:prev,
   prevOff:g.laneOffset(prev,0,kind).off,s:i<0?a.len+i/100:i/100,lane:0,off:g.laneOffset(a,0,kind).off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,path.kind,p,.005),kind+' against line 9 at '+i);
 }
}
`)(require('node:assert/strict'));
