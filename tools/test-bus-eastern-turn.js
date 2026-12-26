'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),routes=Drivers.__busRoutes();
const r=routes.find(q=>q.id==='79:shape:z1hggt');
const branch=g.edges.find(q=>q.sourceWayId==='691268843');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===branch.b.signal);
const cars=[];
for(const e of branch.b.incoming)for(const kind of ['semi','sedan','police','van','hatch','taxi'])for(const next of e.b.out){
 if(!g.legalTurn(e,next,kind)||next===e.twin)continue;
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 cars.push({kind,p:Drivers.place({kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,s})});
}
assert.equal(cars.length,17);
const pose=(r,s)=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
let prev;
for(let i=-1500;i<=1500;i++){
 const p=pose(r,ev.s+i*.001);
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road at '+i);
 for(const q of cars)assert(!VehicleGeometry.vehicleFootprintsOverlap(q.kind,q.p,r.kind,p,.02),q.kind+' at '+i);
 if(prev){
  const d=Math.hypot(p.x-prev.x,p.y-prev.y);
  assert(d>.0008&&d<.00101&&Math.abs(p.ang-prev.ang)<.00065,'turn discontinuity at '+i);
 }
 prev=p;
}
// A waiting coach must also allow the inner lane to turn out.
const through=routes.find(q=>q.id==='305:shape:54v30m');
for(const service of [r,through]){
 const stop=Drivers.__busJunctionEvents(service).find(q=>q.node===branch.b.signal);
 const held=pose(service,stop.s-VehicleGeometry.size(service.kind).l-stop.setback);
 assert(VehicleGeometry.roadClear(service.kind,held.x,held.y,held.ang));
 for(const e of branch.b.incoming)for(const next of e.b.out)for(const kind of ['semi','van','sedan','police','hatch','taxi']){
  if(!g.allowed(e,kind)||!g.legalTurn(e,next,kind)||next===e.twin)continue;
  const off=g.laneOffset(e,0,kind).off,l=g.laneOffset(next,0,kind);
  for(let i=-110;i<=110;i++){
   const c=i<0?{kind,e,next,lane:0,off,s:e.len+i/100}:
     {kind,e:next,prev:e,lane:l.idx,off:l.off,prevOff:off,s:i/100};
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),service.kind,held,.025),kind+' against '+service.id+' held bus at '+i);
  }
 }
}
// The return service can reach its red light while 79 is still at
// the clipped endpoint. Include the whole approach to the stop line.
const back=routes.find(q=>q.id==='4:shape:1740t4b');
const light=Drivers.__busJunctionEvents(back).find(q=>q.sig);
const line=light.s-VehicleGeometry.size(back.kind).l-Math.max(.045,light.setback||0);
assert(line>0&&line<.2,'opposing signal stop position');
for(let j=0;j<=20;j++){
 const q=pose(back,line*j/20);
 for(let i=0;i<=150;i++){
  const p=pose(r,r.len-i*.01);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,back.kind,q,.015),'eastern terminal '+i+' '+j);
 }
}
`)(assert);

// A merging trailer owns the exit before its heading matches the bus.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='19790611'&&e.sourceSegment===1),next=e.b.out[0];
const semi=Drivers.fleet[0],b=Drivers.buses.find(b=>b.r.id==='305:shape:54v30m');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Infinity,b);
Object.assign(semi,{kind:'semi',e,next,lane:0,off:g.laneOffset(e,0,'semi').off,s:.321879,routeEdges:[next],chosen:true,prev:null,parking:null,speed:0,v:.69066,stuck:0,junctions:new Set()});
Object.assign(b,{s:26.34,wait:0,bay:0,dir:1,v:.51,retired:false,stop:0});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(semi,e.b,.85));
for(let i=0;i<18;i++){
 Drivers.__tickOfflineBus(.05,null);
 assert.equal(b.s,26.34);
 assert.equal(b.waitReason,'queue');
}
Drivers.__releaseJunction(semi);Drivers.fleet.length=0;
for(let i=0;i<20;i++)Drivers.__tickOfflineBus(.05,null);
assert(b.s>26.6,'bus must move once the merge clears');
`)(assert);

// Leave space for the oncoming police car to turn across the queue.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=(id,dir='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const e=find(951268078),a=find(951268898,'reverse'),turn=find(1183712813,'reverse'),out=find(951268898);
const [semi,police]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
for(const [car,kind,arm,next,d,v] of [[semi,'semi',e,out,.95,.51275],[police,'police',a,turn,.22,.66871]]){
 Object.assign(car,{kind,e:arm,next,lane:0,off:g.laneOffset(arm,0,kind).off,s:arm.len-d,routeEdges:[next],chosen:true,prev:null,parking:null,speed:0,v,stuck:0,junctions:new Set()});
}
Drivers.__indexVehicles();
let hits=0;
const R={g:{vt:419},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<500;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 if(VehicleGeometry.vehicleFootprintsOverlap(semi.kind,Drivers.place(semi),police.kind,Drivers.place(police),.01))hits++;
 if(i===100){
  assert(e.len-semi.s>=.62,'trailer stopped in turning path');
  for(let n=0;n<50;n++){
   const off=g.laneOffset(turn,0,police.kind).off;
   const p=Drivers.place({...police,e:turn,prev:a,prevOff:police.off,off,next:null,s:n*.01});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(semi.kind,Drivers.place(semi),police.kind,p,.01),'police turn '+n);
  }
 }
 if(semi.e===out&&police.e===turn)break;
}
assert.equal(hits,0);
assert(semi.e===out&&police.e===turn,'both approaches must clear');
`)(assert);
