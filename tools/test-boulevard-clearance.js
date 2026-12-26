'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const types=['semi','van','sedan','police','hatch','taxi'];
function sweep(a,b,check){
 assert(a.b===b.a);
 let samples=0;
 for(const kind of types)for(let lane=0;lane<a.lanes;lane++){
  if(!g.legalTurn(a,b,kind))continue;
  let previous;
  for(let i=-Math.floor(Math.min(1,a.len)*100);i<=Math.min(100,b.len*100);i++){
   const e=i<0?a:b,l=g.laneOffset(e,lane,kind);
   const p=Drivers.place({kind,e,next:i<0?b:null,prev:i<0?null:a,prevOff:g.laneOffset(a,lane,kind).off,
    s:i<0?a.len+i/100:i/100,lane:l.idx,off:l.off});
   if(kind==='semi'&&a.sourceWayId==='671908755'){
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    if(previous){
     assert(Math.hypot(p.x-previous.x,p.y-previous.y)<.02,'Botev trailer jumped');
     assert(Math.abs(p.ang-previous.ang)<.04,'Botev trailer yaw jump');
    }
    previous=p;
   }
   check(kind,p);samples++;
  }
 }
 assert(samples>0);
}
for(const [e,next,a,out] of [
 [find(672354313),find(936872652),g.edges.find(e=>e.sourceWayId==='442347179'&&e.sourceSegment===1&&e.direction==='forward'),find(936872652)],
 // Seed 42, 345.8s. The inverse of the case above: a northbound van
 // arrives while the police car, then a van, own the turn in succession.
 // Include both turn lanes and the same merge beside Bistritsa.
 [g.edges.find(e=>e.sourceWayId==='442347179'&&e.sourceSegment===1&&e.direction==='forward'),find(936872652),find(672354313),find(936872652)],
 [find(936872668),find(442347182),find(1385144779),find(442347182)],
 [g.edges.find(e=>e.sourceWayId==='554835481'&&e.sourceSegment===1&&e.direction==='forward'),find(314726788),
    find(314726789),g.edges.find(e=>e.sourceWayId==='554835481'&&e.sourceSegment===1&&e.direction==='reverse')],
 [find(375681829,'reverse'),find(442132580,'reverse'),find(950054987),find(375681829)],
 [find(22896494),find(953080942),find(661793090),find(953080942)],
 [find(23201625,'reverse'),find(951266243),find(951266243,'reverse'),find(951266244,'reverse')],
 [find(546580468),find(1189693526),find(673196825),find(1189693526)],
 [find(672185579),find(454967846),find(1315643035),find(69975256)],
 [find(936872655),find(936872660),find(157690197),find(936872660)],
 [find(459903185),find(661793090),find(661793090,'reverse'),find(1050317889)],
 [find(668557311),find(658247782),find(671908755),find(300225753)]
]){
 const waiting=[];
 for(const kind of types)for(let lane=0;lane<e.lanes;lane++){
  const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  waiting.push([kind,Drivers.place({kind,e,next,s:e.len-line,lane,off:g.laneOffset(e,lane,kind).off})]);
 }
 sweep(a,out,(kind,p)=>{
  for(const [k,q] of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap(k,q,kind,p,.015),
    kind+' clips '+k+' waiting at '+e.id);
 });
}
const r=Drivers.__busRoutes().find(r=>r.id==='6:shape:iq1b63');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===67.49&&q.node.y===10.51);
const coach=Drivers.placeBus({r,kind:r.kind,s:ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0),dir:1,bay:0});
assert(VehicleGeometry.roadClear(r.kind,coach.x,coach.y,coach.ang));
sweep(find(672179286),find(15067574),(kind,p)=>{
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,coach,.015),kind+' against line 6');
});
`)(require('node:assert/strict'));
