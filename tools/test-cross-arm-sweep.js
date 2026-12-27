'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({rakovskiMergeLine,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
// Waiting approach, exit, competing approach and optional separate exit.
const movements=[
  [953072136,953073758,953073758,22893214],
  [460104609,111639651,111639651,460109464],
  [255060358,454580589,287251039],
  [157740286,934550597,255966285],
  [404864480,672141057,951273879],
  [953080942,661793090,1093799009],
  [1093799009,661793090,953080942],
  [22896494,661793090,1093799009],
  [1093799009,953080942,953080942,661793090],
  [661793090,953080942,1093799009],
  [444904616,322427020,670306239],
  [444904616,322427020,322427020,670306239],
  [670306239,322427020,444904616],
  [670306239,322427020,444904616,670306239],
  [444904616,670306239,670306239,444904616],
  [670306239,444904616,444904616,670306239]
];
for(const [a,b,d,target=b] of movements){
 const e=g.edges.find(e=>e.sourceWayId===String(a)&&e.b.out.some(f=>f.sourceWayId===String(b)));
 const out=e.b.out.find(f=>f.sourceWayId===String(b)),cross=e.b.incoming.find(f=>f.sourceWayId===String(d));
 const exit=e.b.out.find(f=>f.sourceWayId===String(target));
 const turns=[];
 for(const kind of ['hatch','van','police','semi','taxi','sedan'])for(let lane=0;lane<cross.lanes;lane++){
   const prevOff=g.laneOffset(cross,lane,kind).off,off=g.laneOffset(exit,lane,kind).off;
   for(let i=-60;i<=60;i++)turns.push([kind,Drivers.place(i<0
      ?{kind,e:cross,next:exit,lane,off:prevOff,s:cross.len+i*.01}
      :{kind,e:exit,next:exit.b.out[0],prev:cross,prevOff,lane,off,s:i*.01})]);
 }
 if(a===1093799009&&b===953080942){
   const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic');
   const event=Drivers.__busJunctionEvents(r).find(ev=>ev.node===e.b);
   assert(event);
   for(let i=-100;i<=100;i++)turns.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:event.s+i*.01,dir:1,bay:0})]);
 }
 for(const kind of ['hatch','van','semi','taxi'])for(let lane=0;lane<e.lanes;lane++){
   const body=VehicleGeometry.size(kind).l;
   let line=g.entryStopLine(e,out,body);
   if(a===661793090){
     const traffic=new Map([[cross,[{next:out,s:cross.len-.8}]]]);
     assert.equal(g.rakovskiMergeLine(e,out,e.len,body,new Map()),0);
     assert.equal(g.rakovskiMergeLine(e,out,body+.1,body,traffic),0);
     line=g.rakovskiMergeLine(e,out,e.len,body,traffic);
   }
   assert(line>0&&line<e.len);
   const p=Drivers.place({kind,e,next:out,lane,off:g.laneOffset(e,lane,kind).off,s:e.len-line});
   for(const [k,q] of turns){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),
       k+' on '+cross.id+' clips '+kind+' waiting on '+e.id);
   }
 }
}
`)(require('node:assert/strict'));
