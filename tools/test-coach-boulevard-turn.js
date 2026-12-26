'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game();
Drivers.update(.001,{g,nearPeds:()=>[],networkTrams:[]});
Drivers.fleet.length=Drivers.buses.length=0;
const routes=Drivers.__busRoutes();
// The western edge of this road crosses the water reservation. Ensure
// the fixture exercises the actual terrain as well as an occupied exit.
const tile=g.idx(67,50);
assert(g.realRoad[tile]&&g.blocked[tile]&&!g.occ[tile]);
for(const [id,reverse] of [['5:shape:1sbki07'],['94:shape:2yp6hu'],['94:shape:pz6nti',true],
   ...['84','183'].flatMap(n=>[[n+':shape:1wmedec'],[n+':shape:1wmedec',true]])]){
 const source=routes.find(r=>r.id===id),r=reverse?source.returnPath:source;
 g.vt=46;
 const scene={g,nearPeds:()=>[],networkTrams:[]};
 const b={id:'offline',kind:r.kind,num:r.num,r,servicePath:source,dir:1,v:.56,
   s:r.len-1.10,bay:0,distance:0,stop:-1,wait:0};
 Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
 const exit=Drivers.placeBus({...b,r:r.returnPath,s:.55});
 let prev=Drivers.placeBus(b),blink=false;
 for(let step=0;step<160&&b.r===r;step++){
   scene.g.vt+=.05;
   if(step===35)scene.nearPeds=()=>[{...exit,state:'walk'}];
   if(step===45){
     scene.nearPeds=()=>[];
     if(!reverse&&id.startsWith('84:'))g.occ[tile]={type:'house'};
   }
   if(step===55)g.occ[tile]=null;
   const obstruction=step<35?{actor:{id:'opposing'},kind:'hatch',p:exit}:null;
   Drivers.__tickOfflineBus(.05,scene,obstruction);
   const p=Drivers.placeBus(b);
   if(step>=30&&(step<45||g.occ[tile])){
     assert(!b.turning&&b.braking&&b.waitReason==='return','must yield before swinging across');
     assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'hatch',exit));
   }
   assert.equal(Drivers.busOpacity(b),1);
   assert(Drivers.visibleBuses.includes(b)&&Drivers.nearbyVehicles(p.x,p.y,.1).some(q=>q.actor===b));
   assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
   assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.04);
   assert(Math.cos(p.ang-prev.ang)>Math.cos(.08));
   assert((p.x-prev.x)*prev.ux+(p.y-prev.y)*prev.uy>=-1e-7);
   if(b.turning&&b.turn===-1&&b.blink>.5)blink=true;
   prev=p;
 }
 assert.equal(b.r,r.returnPath);
 assert(blink&&b.s>0&&b.stop===-1&&!b.junctions.size);
}
console.log('Seven inferred boulevard turns respect yielding, stable identity, clearance and steering.');
`)(assert);
