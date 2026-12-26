'use strict';
// In the service-day replay a van turned back into trolleybus 7 on
// the two short links joining Cherni Vrah to Bulgaria Boulevard.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const arms=[882277037,577845202,257782893,882277035,1216180699].map(find);
const [from,left,right,out]=arms;
assert(arms.every((e,i)=>e&&(!i||e.a===arms[i-1].b)));
// Pose of sim:trolleybus:7:shape:1xxims1:0:0 at s=46.0938596,
// calendar seed 0. Check the full box while it is waiting alongside.
const trolley={x:23.662616961859534,y:93.75130029871005,ang:1.421906379185414};
let samples=0,steps=0,maxTravel=0,maxYaw=0;
const angle=(p,q)=>Math.abs(Math.atan2(Math.sin(q.ang-p.ang),Math.cos(q.ang-p.ang)));
const ahead=(p,q)=>(q.x-p.x)*Math.cos(p.ang)+(q.y-p.y)*Math.sin(p.ang);
for(const kind of ['hatch','sedan','police','taxi','van']){
  assert(g.legalTurn(left,right,kind));
  const arm=i=>({kind,e:arms[i],prev:arms[i-1],next:arms[i+1],lane:0,
    off:g.laneOffset(arms[i],0,kind).off,prevOff:i?g.laneOffset(arms[i-1],0,kind).off:undefined});
  const m=Drivers.__vehicleMovement(arm(1),left.b);
  const dim=VehicleGeometry.size(kind);
  let p;
  for(let i=0;i<4;i++){
    const c=arm(i),start=i===0?from.len-.45:0,end=i===3?.24:c.e.len;
    for(let j=0;j<512;j++){
      c.s=start+(end-start)*j/512;
      const q=Drivers.place(c);
      assert(Drivers.__roadClear(kind,q.x,q.y,q.ang),kind+' off pavement');
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,'trolleybus',trolley,.01),kind+' hit the trolleybus');
      if(p){
        assert(ahead(p,q)>0,kind+' reversed on '+i+' at '+j);
        assert(Math.hypot(p.x-q.x,p.y-q.y)<.007&&angle(p,q)<.04,kind+' snapped');
      }
      if(i===1||i===2){
        const strip=m.strips[i-1];
        assert(strip,'missing reservation strip');
        const dx=q.x-strip.x,dy=q.y-strip.y,s=Math.sin(strip.ang),t=Math.cos(strip.ang);
        const u=Math.abs(Math.sin(q.ang-strip.ang)),v=Math.abs(Math.cos(q.ang-strip.ang));
        assert(Math.abs(dx*t+dy*s)+dim.l*v+dim.w*u<=strip.halfLength+strip.pad);
        assert(Math.abs(dy*t-dx*s)+dim.l*u+dim.w*v<=strip.halfWidth+strip.pad);
      }
      p=q;samples++;
    }
  }
  const car={...arm(0),id:kind+':turn',s:from.len-.64,v:.74,speed:.74,chosen:true,
    seed:42,distance:0,stuck:0,junctions:new Set(),routeEdges:arms.slice(1)};
  const R={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
  Drivers.fleet.splice(0,Infinity,car);Drivers.__indexVehicles();
  p=Drivers.place(car);
  for(let i=0;i<600&&!(car.e===out&&car.s>.25);i++){
    Drivers.update(.05,R);R.g.vt+=.05;
    const q=Drivers.place(car),travel=Math.hypot(q.x-p.x,q.y-p.y),yaw=angle(p,q);
    assert(travel<.07&&yaw<.28,kind+' excessive controller step '+travel+' '+yaw);
    if(travel>1e-8)assert(ahead(p,q)>0,kind+' reversed in controller');
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,'trolleybus',trolley,.01),kind+' overlapped in controller');
    maxTravel=Math.max(maxTravel,travel);maxYaw=Math.max(maxYaw,yaw);p=q;steps++;
  }
  assert(car.e===out&&car.s>.25,kind+' failed to clear the left turn');
  Drivers.__releaseJunction(car);
}
console.log('Cherni Vrah left turn',{samples,steps,maxTravel,maxYaw});
`)(require('node:assert/strict'));
