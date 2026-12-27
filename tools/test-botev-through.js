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
// Seed 42, 154.5 s. Car 43 needlessly waited six full cycles
// while northbound TM27 ran alongside the outer lane.
const service=Trams.__fleet().find(q=>q.id==='tram:sim:TM27:0:0');
const alongside={...Trams.__pointAt(service.path,63.70,1),source:'sim',speed:.378};
for(const kind of ['sedan','taxi','police','hatch','van','semi']){
 const lane=g.laneOffset(e,0,kind),d=VehicleGeometry.size(kind);
 const car={e,next,kind,lane:0,off:lane.off,s:e.len-g.entryStopLine(e,next,d.l)};
 car.stuck=0;car.distance=0;
 const admit=networkTrams=>Drivers.__reserveVehicleCrossing(car,e.b,e.len-car.s,d.l,{nearPeds:()=>[],networkTrams});
 const tram={source:'sim',x:e.b.x-e.dy*car.off,y:e.b.y+e.dx*car.off,dx:e.dx,dy:e.dy,speed:.42};
 assert(!admit([tram]),'occupied lane must stay closed immediately');
 assert(!admit([{...alongside,source:'live'}]),'uncertain live position needs the wider buffer');
 assert(admit([alongside]),kind+' failed first clear request next to TM27');
 // Verify the reciprocal reservation. A tram attempting to cross
 // into the protected strip must wait until the car releases it.
 const pose=t=>({x:tram.x-e.dy*t,y:tram.y+e.dx*t,ang:Math.atan2(e.dx,-e.dy)});
 const room=()=>Drivers.tramCrossingRoom(pose(-1),1,d=>pose(d-1));
 assert.equal(room(),0);
 Drivers.__releaseJunction(car);
 assert.equal(room(),1);
 car.stuck=96;
 assert(!admit([tram]),'occupied lane must stay closed');
 assert(admit([]));
 const b=Drivers.__owner(e.b).movement.railSweep;
 assert(b,'expected fitted Botev corridor');
 const ux=Math.cos(b.ang),uy=Math.sin(b.ang);
 let max=-1,mx=-1;
 for(let j=-550;j<=550;j++){
  const p=Drivers.place(j<0?{...car,s:e.len+j*.001}:{...car,e:next,prev:e,prevOff:car.off,off:g.laneOffset(next,0,kind).off,next:next.b.out[0],s:j*.001});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...alongside,ang:Math.atan2(alongside.dy,alongside.dx)},.06));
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

// A tram held at the switch can block the left turn for several cycles.
// Keep the original route for at least one cycle.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1054414078');
const next=e.b.out.find(q=>q.sourceWayId==='22878513'),through=e.b.out.find(q=>q.sourceWayId==='936872670');
const kind='sedan',body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
const car=Drivers.fleet.find(c=>c.kind===kind);
Object.assign(car,{e,next,kind,s:e.len-line,prev:null,parking:null,chosen:true,routeEdges:[next],lane:0,
 off:g.laneOffset(e,0,kind).off,v:.6,speed:0,distance:0,stuck:0,junctions:new Set()});
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const tram={x:6.1520575,y:35.678146,dx:-.014,dy:.9999,speed:.42,source:'sim',clearanceBlocked:true};
const scene={g:{vt:0},nearPeds:()=>[],networkTrams:[tram]};
for(let i=0;i<1000&&car.e===e;i++){
 scene.g.vt=i*.05;
 Drivers.update(.05,scene);
 if(i<320)assert.equal(car.next?.id,next.id);
 assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(car),'tram',{...tram,ang:Math.atan2(tram.dy,tram.dx)}));
}
assert.equal(car.e.id,through.id,'Vladayska turn did not reroute after two cycles');
`)(assert);
