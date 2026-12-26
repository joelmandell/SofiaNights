'use strict';
// Reproduce the exact route-94/280 and semi contact from seed 42.
// This audit is read-only: it samples production poses, not a second model.
const {prefix,code}=require('./traffic-fixture-harness');
const assert=require('node:assert/strict');
new Function('assert',prefix+code.replace('__busRoutes:', '__railSetback:railSetback, __busRoutes:')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),routes=Drivers.__busRoutes();
const route94=routes.find(r=>r.id==='94:shape:pz6nti').returnPath;
const route280=routes.find(r=>r.id==='280:shape:1wvya6g');
assert.equal(route94.id,'94:shape:pz6nti:reverse:joined');
const pose=(r,s,kind='bus')=>Drivers.placeBus({r,s,kind,bay:0,dir:1});
const line=e=>e.s-VehicleGeometry.size('bus').l-Math.max(.045,e.setback||0,Drivers.__railSetback(e));
const events=r=>Drivers.__busJunctionEvents(r).filter(e=>Math.hypot(e.node.x-79.12,e.node.y-57.81)<2);
const e94=events(route94).sort((a,b)=>Math.abs(line(a)-4.315350189657641)-Math.abs(line(b)-4.315350189657641))[0];
const e280=events(route280).sort((a,b)=>Math.abs(line(a)-17.408856642352607)-Math.abs(line(b)-17.408856642352607))[0];
const details=(r,e)=>({route:r.id,x:e.node.x,y:e.node.y,s:e.s,dx:e.dx,dy:e.dy,
 setback:e.setback||0,rail:Drivers.__railSetback(e),line:line(e),pose:pose(r,line(e)),signal:!!e.sig});
console.log('APPROACHES '+JSON.stringify([details(route94,e94),details(route280,e280)]));
for(const r of [route94,route280]){
 console.log('EVENTS '+JSON.stringify(events(r).map(e=>details(r,e))));
 console.log('SHAPE '+JSON.stringify({id:r.id,points:r.pts.map((p,i)=>({p,s:r.cum[i]})).filter(q=>Math.hypot(q.p[0]-79.12,q.p[1]-57.81)<3)}));
}
const edge=graph.edges.find(e=>e.id==='osm:451618682:segment:0:forward');
const next=graph.edges.find(e=>e.id==='osm:283133452:segment:0:forward');
const oldTruck=Drivers.place({kind:'semi',e:edge,next,s:.09202553874427762,lane:0,off:graph.laneOffset(edge,0,'semi').off});
const old94=pose(route94,4.315350189657641),old280=pose(route280,17.408856642352607);
const overlaps=(p,q,kind='bus',pad=.025)=>VehicleGeometry.vehicleFootprintsOverlap('bus',p,kind,q,pad);
console.log('TRACE '+JSON.stringify({old94,old280,oldTruck,busContact:overlaps(old94,old280,'bus',0),truckContact:overlaps(old94,oldTruck,'semi',0)}));
const passing=[];
for(let i=0;i<=200;i++){
 const s=e280.s-1.6+i*.016;
 if(s>=0&&s<=route280.len)passing.push({kind:'bus',p:pose(route280,s)});
}
for(const kind of ['hatch','sedan','van','semi','taxi','police']){
 for(let lane=0;lane<edge.lanes;lane++){
  const off=graph.laneOffset(edge,lane,kind).off,newOff=graph.laneOffset(next,lane,kind).off;
  for(let i=0;i<=120;i++){
   const d=-Math.min(.6,edge.len)+(Math.min(.6,edge.len)+Math.min(.8,next.len))*i/120;
   const p=d<=0?Drivers.place({kind,e:edge,next,s:edge.len+d,lane,off}):
    Drivers.place({kind,e:next,s:d,lane,off:newOff,prev:edge,prevOff:off});
   passing.push({kind,p});
  }
 }
}
const counts=(s)=>{const p=pose(route94,s);return {s,x:p.x,y:p.y,road:VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),
 bus:passing.filter(q=>q.kind==='bus'&&overlaps(p,q.p,q.kind)).length,
 car:passing.filter(q=>q.kind!=='bus'&&overlaps(p,q.p,q.kind)).length};};
const candidates=[];
for(let i=0;i<=30;i++)candidates.push(counts(line(e94)-i*.04));
console.log('CANDIDATES '+JSON.stringify(candidates));
console.log('CURRENT '+JSON.stringify(counts(line(e94))));
`)(assert);
