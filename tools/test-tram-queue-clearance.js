'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
// Sweep both cab orientations along the fitted paths. The corner of
// the tram can reach a queue before its centre crosses the road.
for(const [id,target,route,segment=0] of [
  [630209977,904431778,'TM25'],
  [630209977,904431778,'TM40'],
  [672925846,288281161,'TM22'],
  [672354312,81104257,'TM32',1]
]){
  const e=g.edges.find(e=>e.sourceWayId===String(id)&&e.sourceSegment===segment&&e.direction==='forward');
  const next=e.b.out.find(f=>f.sourceWayId===String(target));
  assert(next);
  const waiting=[];
  for(let lane=0;lane<e.lanes;lane++)for(const kind of ['sedan','hatch','semi','taxi','police','van']){
    const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    assert(line>0&&line<e.len);
    const prev=segment?e.a.incoming[0]:null;
    const prevOff=prev?g.laneOffset(prev,lane,kind).off:0;
    const p=Drivers.place({e,next,kind,lane,prev,prevOff,off:g.laneOffset(e,lane,kind).off,s:e.len-line});
    waiting.push({kind,lane,p});
  }
  const paths=new Set(Trams.__fleet().filter(t=>t.id.includes(':'+route+':')).map(t=>t.path));
  let samples=0;
  for(const path of paths)for(let s=0;s<path.len;s+=.005)for(const d of [1,-1]){
    const p=Trams.__pointAt(path,s,d);
    // On Praga, southbound trams follow the road queue. Only the
    // opposing cab crosses this stop line without yielding.
    if(route==='TM32'&&p.dy*d>=0)continue;
    if(Math.hypot(p.x-e.b.x,p.y-e.b.y)>2)continue;
    const tram={...p,ang:Math.atan2(p.dy*d,p.dx*d)};
    samples++;
    for(const q of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap(q.kind,q.p,'tram',tram,.01),
      route+' clips '+q.kind+' in lane '+q.lane+' at '+s);
  }
  assert(samples>100,route+' did not pass the queue');
}
`)(require('node:assert/strict'));
