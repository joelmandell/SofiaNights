'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const types=['semi','van','sedan','police','hatch','taxi'];

let checks=0;
for(const [id,seg,out] of [[23960271,1,22896494],[23694744,0,80062578],[672353545,0,53562669]]){
 const a=g.edges.find(e=>e.sourceWayId===String(id)&&e.sourceSegment===seg&&e.direction==='forward');
 const n=a.b,next=n.out.find(e=>e.sourceWayId===String(out));
 assert(next&&next.b!==a.a);
 const waiting=[];
 for(const kind of types)for(let lane=0;lane<a.lanes;lane++){

  const s=a.len-g.entryStopLine(a,next,VehicleGeometry.size(kind).l);
  assert(s>0);
  waiting.push({kind,p:Drivers.place({kind,e:a,next,lane,s,off:g.laneOffset(a,lane,kind).off})});
 }
 for(const e of n.incoming.filter(q=>q!==a))for(let l=0;l<e.lanes;l++){
  for(const kind of types){
   if(!g.legalTurn(e,next,kind))continue;
   const off=g.laneOffset(e,l,kind).off;
   for(let i=-60;i<=60;i++){
    if(-i*.01>e.len||i*.01>next.len)continue;
    const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane:l,off}:
     {kind,e:next,prev:e,prevOff:off,s:i*.01,lane:g.laneOffset(next,l,kind).idx,off:g.laneOffset(next,l,kind).off});
    for(const w of waiting){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.01),[a.sourceWayId,e.sourceWayId,next.sourceWayId,kind,w.kind,i].join(' '));
     checks++;
    }
   }
  }
 }
}
assert(checks>10000);
console.log('Shared exit queue clearance',checks);
`)(assert);
