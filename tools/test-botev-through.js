'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
// A held TM40 at the bend used to contact TM51 after 48 steps.
const fleet=Trams.__fleet(),trains=['tram:sim:TM40:1:0','tram:sim:TM51:0:0'].map(id=>fleet.find(t=>t.id===id));
fleet.splice(0,fleet.length,...trains);
for(const [i,t] of trains.entries()){
 const d=[6.30,8.3][i];
 Object.assign(t,{s:t.path.terminal>0?d:t.path.len-d,dir:-t.path.terminal,terminalArrival:null,dwell:i?0:8,at:null});
}
for(let step=0;step<500;step++){
 Trams.update(.05);
 const [p,q]=Trams.list();
 for(const a of [p,q])a.ang=Math.atan2(a.dy,a.dx);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),'contact at '+step);
}
assert(trains.every(t=>t.dwell===0&&t.s!==0));
`)(assert);
new Function('assert',prefix+code.replace('__busRoutes:', '__owner:node=>activeJunction(junctionId(node)),__busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='936872668'),next=e.b.out[0];
for(const kind of ['sedan','taxi','police','hatch','van','semi']){
 const lane=g.laneOffset(e,0,kind),d=VehicleGeometry.size(kind);
 const car={e,next,kind,lane:0,off:lane.off,s:e.len-g.entryStopLine(e,next,d.l)};
 car.stuck=96;car.distance=0;
 const admit=networkTrams=>Drivers.__reserveVehicleCrossing(car,e.b,e.len-car.s,d.l,{nearPeds:()=>[],networkTrams});
 const tram={source:'sim',x:e.b.x-e.dy*car.off,y:e.b.y+e.dx*car.off,dx:e.dx,dy:e.dy,speed:.42};
 assert(!admit([tram]),'occupied lane must stay closed');
 assert(admit([]));
 const b=Drivers.__owner(e.b).movement.railSweep;
 assert(b,'expected fitted Botev corridor');
 const ux=Math.cos(b.ang),uy=Math.sin(b.ang);
 let max=-1,mx=-1;
 for(let j=-550;j<=550;j++){
  const p=Drivers.place(j<0?{...car,s:e.len+j*.001}:{...car,e:next,prev:e,prevOff:car.off,off:g.laneOffset(next,0,kind).off,next:next.b.out[0],s:j*.001});
  for(const a of [-d.l,d.l])for(const w of [-d.w,d.w]){
   const x=p.x-b.x+a*Math.cos(p.ang)-w*Math.sin(p.ang),y=p.y-b.y+a*Math.sin(p.ang)+w*Math.cos(p.ang);
   max=Math.max(max,Math.abs(y*ux-x*uy)-b.halfWidth);
   mx=Math.max(mx,Math.abs(x*ux+y*uy)-b.halfLength);
  }
 }
 assert(max<=0&&mx<=0,kind+' leaves fitted sweep');
 Drivers.__releaseJunction(car);
}
`)(assert);
