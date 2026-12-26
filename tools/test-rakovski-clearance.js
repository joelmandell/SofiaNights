'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const result=new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),node=g.edges.find(e=>e.sourceWayId==='451756746'&&e.direction==='forward').b;
assert.equal(node.x,52.36);assert.equal(node.y,38.34);
const kinds=['sedan','hatch','taxi','police','van','semi'];
const pose=(kind,e,next,s,prev=null,prevOff=null,lane=0)=>{
 const q=g.laneOffset(e,lane,kind);return Drivers.place({kind,e,next,s,prev,prevOff,off:q.off,lane:q.idx});
};
const moves=[];
for(const a of node.incoming)for(const b of node.out)for(const k of kinds)for(let l=0;l<a.lanes;l++){
 if(a.twin===b||!g.legalTurn(a,b,k))continue;
 const old=g.laneOffset(a,l,k),next=g.laneOffset(b,old.idx,k),points=[];
 for(let d=-Math.min(.6,a.len);d<Math.min(.65,b.len)+1e-8;d+=.015){
  const p=d<0?pose(k,a,b,a.len+d,null,null,l):pose(k,b,null,d,a,old.off,next.idx);
  points.push(p);
 }
 moves.push({a,b,k,l,points});
}
const approaches=node.incoming.filter(e=>e.len>1);
assert.deepEqual(approaches.map(e=>e.sourceWayId).sort(),['22893222','451756746']);
let checked=0,waiting=0;
for(const e of approaches)for(const next of node.out)for(const k of kinds)for(let l=0;l<e.lanes;l++){
 if(e.twin===next||!g.legalTurn(e,next,k))continue;
 const line=g.entryStopLine(e,next,VehicleGeometry.size(k).l),p=pose(k,e,next,e.len-line,null,null,l);
 assert(line>=VehicleGeometry.size(k).l+.65-1e-8,'long arm stop line too close '+e.id);
 assert(VehicleGeometry.roadClear(k,p.x,p.y,p.ang),'waiting vehicle off road '+e.id);
 waiting++;
 for(const m of moves){
  if(e===m.a)continue;
  for(const q of m.points){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(k,p,m.k,q,.012),
    e.id+' waiting '+k+' / '+m.a.id+' '+m.k+' to '+m.b.id);
   checked++;
  }
 }
}
let coaches=0;
for(const r of Drivers.__busRoutes().flatMap(r=>[r,r.returnPath])){
 if(r?.num!=='9')continue;
 for(const event of Drivers.__busJunctionEvents(r)){
  if(event.node.x!==node.x||event.node.y!==node.y||Math.abs(event.dy)<=.85)continue;
  const s=event.s-VehicleGeometry.size(r.kind).l-event.setback;
  assert(event.lookahead>=event.setback);
  for(const bay of [0,.5,1]){
   const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay});
   assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
   for(const m of moves){
    if(m.a.dx*event.dx+m.a.dy*event.dy>.95)continue;
    for(const q of m.points){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(m.k,q,r.kind,p,.012),
       m.a.id+' to '+m.b.id+' overlaps '+r.id+' lane '+m.l+' '+m.k);
     coaches++;
    }
   }
  }
 }
}
assert(coaches>0);
return {waiting,sweptComparisons:checked,approaches:approaches.length,coaches};
`)(assert);
console.log('Rakovski long-arm clearance passed:',result);
