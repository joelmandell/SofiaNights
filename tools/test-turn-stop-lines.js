'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),kinds=['hatch','taxi','police','van','sedan','semi'];
// Dondukov at Budapest, Moskovska at Benkovski and Pencho at Vitosha.
// Sample incoming and outgoing poses because the rear clears later than the centre.
for(const [id,turn,from,to] of [
 ['1189693525','546580469','546580469','951274607'],
 ['1232453510','908498535','908498535','20310768'],
 ['280653320','1050186715','23129354','1050186715']
]){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.direction===(id==='1232453510'?'reverse':'forward'));
 const next=e.b.out.find(q=>q.sourceWayId===turn),a=e.b.incoming.find(q=>q.sourceWayId===from),b=e.b.out.find(q=>q.sourceWayId===to);
 const path=[];
 for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++){
  if(!g.legalTurn(a,b,kind))continue;
  const off=g.laneOffset(a,lane,kind).off,l=g.laneOffset(b,lane,kind);
  for(let i=-Math.floor(Math.min(.85,a.len)*100);i<=80;i++){
   const car=i<0?{kind,e:a,next:b,lane,off,s:a.len+i/100}:
     {kind,e:b,prev:a,lane:l.idx,off:l.off,prevOff:off,s:i/100};
   path.push([kind,Drivers.place(car)]);
  }
 }
 assert(path.length>0);
 for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
  const off=g.laneOffset(e,lane,kind).off,body=VehicleGeometry.size(kind).l;
  const s=e.len-g.entryStopLine(e,next,body);
  const p=Drivers.place({kind,e,next,lane,off,s});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),id+' waiting off road '+kind+' '+lane);
  for(const [k,q] of path)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),id+' lane '+lane+' '+kind+' vs '+k);
 }
}
`)(assert);
