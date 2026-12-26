'use strict';
// Skobelev trolleybus relations use the covered road, while a parallel
// surface street crosses their projection. Check the moving coach's four
// corners on the correct level, including the front before the centre.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>
  e.sourceWayId===String(id)&&e.direction==='forward'&&e.sourceSegment===0);
const approach=edge(544840020),lead=edge(544840019),tunnel=edge(544840016),exit=edge(946378367);
const through=edge(58789674),freight=g.laneOffset(through,0,'semi');
for(const [a,b] of [[approach,lead],[lead,tunnel],[tunnel,exit]]){
  assert.equal(a.b,b.a);
  assert(g.legalTurn(a,b,'trolleybus'));
}
assert(!lead.road.tunnel&&!through.road.tunnel&&tunnel.road.tunnel);
assert.notEqual(edge(157725694).b,tunnel.a);
function within(e,x,y){
  const d=(x-e.a.x)*e.dx+(y-e.a.y)*e.dy;
  const s=Math.max(0,Math.min(e.len,d));
  return Math.hypot(x-e.a.x-e.dx*s,y-e.a.y-e.dy*s)<=StreetGeometry.width(e.road)/2;
}
// TM30 uses both travel directions alongside the tunnel entry.
const track=Trams.__fleet().find(t=>t.id==='tram:sim:TM30:1:1').path,trams=[];
for(const dir of [-1,1])for(let s=0;s<track.len;s+=.02){
  const p=Trams.__pointAt(track,s,dir);
  if(p.x>6&&p.x<14&&p.y>66&&p.y<77)trams.push({...p,ang:Math.atan2(p.dy,p.dx)});
}
assert(trams.length>300);
const relations=new Set([13973778,13974505,14156822,14597380,15066858,16364046]);
let count=0,covered=0;
for(const r of Drivers.__busRoutes()){
  if(!relations.has(r.sourceRelationId)||!r.relationPoints)continue;
  const span=StreetGeometry.busTunnels(r);
  assert.equal(span.length,1);
  const start=span[0].start,dim=VehicleGeometry.size(r.kind);
  let prev=null;
  for(let i=-720;i<=840;i++){
    const s=start+i*.005,p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
    assert.equal(!!p.underground,i>=0);
    if(prev){
      assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.006,r.id+' lateral jump');
      assert(Math.abs(p.ang-prev.ang)<.01,r.id+' snapped heading');
    }
    prev=p;
    const dx=Math.cos(p.ang),dy=Math.sin(p.ang);
    for(const a of [-1,1])for(const b of [-1,1]){
      const x=p.x+dx*a*dim.l-dy*b*dim.w,y=p.y+dy*a*dim.l+dx*b*dim.w;
      if(s+a*dim.l>=start){
        assert(within(tunnel,x,y),r.id+' outside portal '+i);
        covered++;
      }else assert(within(lead,x,y)||within(through,x,y),r.id+' off approach '+i);
    }
    if(i<0){
      const along=(p.x-through.a.x)*through.dx+(p.y-through.a.y)*through.dy;
      const truck=Drivers.place({e:through,kind:'semi',s:along,lane:0,off:freight.off});
      assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,'semi',truck,0),r.id+' freight contact '+i);
      for(const q of trams)if(Math.abs(q.x-p.x)<1.1)
        assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,'tram',q,.06),r.id+' tram contact '+i);
    }
    count++;
  }
  relations.delete(r.sourceRelationId);
}
assert.equal(relations.size,0);
assert(covered>0);
console.log('Skobelev trolleybus portal sweep',{count,covered});
`)(assert);
