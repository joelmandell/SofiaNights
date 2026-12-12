'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__pointAt:pointAt','__project:project,__pointAt:pointAt')+`
const tram=VehicleGeometry.size('tram');
let count=0,shifted=0,levski=0;
for(const r of Trams.routes)for(const path of r.paths){
 let last=-1;
 for(const st of path.stops){
  count++;
  const marker=Trams.__project(path,st.x,st.y);
  assert(marker.s>=last,'platform order changed');last=marker.s;
  const delta=Math.abs(st.s-marker.s);
  assert(delta<=tram.l-.05,'platform beyond body');
  if(st.n==='БУЛ. ВАСИЛ ЛЕВСКИ'&&Math.hypot(st.x-51.62,st.y-70.3)<.03){
   assert(delta>.5,'tram still centred over crossing');levski++;
  }
  if(delta<1e-8)continue;
  shifted++;
  for(const dir of [0,1,-1]){
   const q=Trams.__pointAt(path,st.s,dir),p=Trams.__pointAt(path,marker.s);
   const a={x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)};
   for(const e of StreetGeometry.nearby(p.x-2,p.y-2,p.x+2,p.y+2)){
    if(!StreetGeometry.motorRoad(e.r)||Math.abs(e.dx*p.dx+e.dy*p.dy)>=.5)continue;
    const b={x:(e.a[0]+e.b[0])/2,y:(e.a[1]+e.b[1])/2,ang:Math.atan2(e.dy,e.dx)};
    assert(!VehicleGeometry.boxesOverlap(tram,a,{l:e.len/2,w:e.w/2},b),'coach blocks transverse road');
   }
  }
 }
}
assert.equal(count,160);assert.equal(levski,10);
console.log({count,shifted,levski});
`)(assert);
