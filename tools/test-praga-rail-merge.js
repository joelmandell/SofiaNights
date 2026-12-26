'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Trams.fit(0,GRID);
const g=Drivers.__roundTest();
const a=g.edges.find(e=>e.sourceWayId==='856362907');
const b=a.b.out.find(e=>e.sourceWayId==='415759689');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM32:1:0');
const rail=[];
for(let s=0;s<tr.path.len;s+=.01){
  const p=Trams.__pointAt(tr.path,s,-1);
  if(Math.hypot(p.x-b.a.x,p.y-b.a.y)<2)
    rail.push({...p,ang:Math.atan2(-p.dy,-p.dx)});
}
assert(rail.length>100);
for(const kind of ['semi','van','police','taxi','sedan','hatch']){
  for(let lane=0;lane<a.lanes;lane++){
    const first=g.laneOffset(a,lane,kind),second=g.laneOffset(b,lane,kind);
    for(let i=-45;i<=60;i++){
      const s=i*.01;
      const p=Drivers.place(i<0?
        {kind,e:a,next:b,lane,off:first.off,s:a.len+s}:
        {kind,e:b,prev:a,next:b.b.out[0],prevOff:first.off,lane:second.idx,off:second.off,s});
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
      assert(!rail.some(t=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.01)),
        kind+' overlaps TM32 at '+s+' in lane '+lane);
    }
  }
}
`)(require('node:assert/strict'));
