'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.sourceSegment===0&&e.direction==='forward');
const approach=edge(56806552),cross=edge(17364799),west=edge(609935111),south=edge(609935113);
assert.equal(approach.b,cross.b);
const queue=[];
for(const kind of ['hatch','van','semi'])for(let lane=0;lane<approach.lanes;lane++){
  const stop=approach.len-g.entryStopLine(approach,south,VehicleGeometry.size(kind).l);
  assert(stop>0&&stop<approach.len);
  queue.push({kind,p:Drivers.place({kind,e:approach,next:south,lane,
    off:g.laneOffset(approach,lane,kind).off,s:stop})});
}
let checks=0;
for(const kind of ['semi','taxi'])for(let lane=0;lane<cross.lanes;lane++)for(const out of [west,south]){
  assert.equal(out.a,cross.b);
  const prevOff=g.laneOffset(cross,lane,kind).off;
  const off=g.laneOffset(out,lane,kind).off;
  for(let i=-40;i<60;i++){
    const p=Drivers.place(i<0
      ?{kind,e:cross,next:out,lane,off:prevOff,s:cross.len+i*.01}
      :{kind,e:out,next:out.b.out[0],prev:cross,prevOff,lane,off,s:Math.min(.6,out.len)*i/60});
    for(const q of queue){
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.01),
        kind+' turning onto '+out.id+' overlaps queued '+q.kind+' at sample '+i);
      checks++;
    }
  }
}
assert.equal(checks,10800);
`)(require('node:assert/strict'));
