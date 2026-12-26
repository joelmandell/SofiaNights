'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='672971956');
const next=e.b.out.find(q=>q.sourceWayId==='288281160');
const kind='police',body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
const car={id:'return',kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off,
 chosen:true,routeEdges:[next],distance:0,stuck:0,v:.666,speed:0,junctions:new Set()};
Drivers.fleet.splice(0,Infinity,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const p=Drivers.place(car);
for(const id of ['tram:sim:TM22:0:1','tram:sim:TM56:1:0']){
 const tram=Trams.__fleet().find(q=>q.id===id);
 let at,min=Infinity,dir;
 for(const d of [-1,1])for(let s=0;s<tram.path.len;s+=.01){
  const q=Trams.__pointAt(tram.path,s,d);
  if(d*(q.dx*e.dx+q.dy*e.dy)<.8)continue;
  const gap=Math.hypot(q.x-p.x,q.y-p.y);
  if(gap<min){min=gap;at=s;dir=d;}
 }
 assert(min<.35);
 function pose(s){
  const q=Trams.__pointAt(tram.path,s,dir);
  return {x:q.x,y:q.y,ang:Math.atan2(q.dy*dir,q.dx*dir)};
 }
 let s=at-dir*1.6;
 const advance=()=>Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+dir*d),tram);
 for(let i=0;i<100;i++){
   const room=advance();
   s+=room*dir;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',pose(s),.06),id+' entered occupied feeder');
   if(room<.02)break;
 }
 assert.equal(tram.yieldingTo,car.id);
 assert.equal(advance(),0);
 Drivers.fleet.length=0;Drivers.__indexVehicles();
 assert.equal(advance(),.02);
 Drivers.fleet.push(car);Drivers.__indexVehicles();
}
`)(assert);
