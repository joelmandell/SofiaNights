'use strict';
// Two one-way approaches feed the same exit. An earlier turn must
// have room to finish even if a through queue arrives on its inside.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const a=find(816785624),b=find(672391111),o=find(816785625);
const classes=['sedan','police','taxi','van','hatch','semi'];
const car=(id,kind,e,s,lane,v)=>({id:'car:'+id,kind,e,next:o,chosen:true,routeEdges:[o],s:e.len-s,
 lane,off:g.laneOffset(e,lane,kind).off,v,speed:v,distance:0,stuck:0,junctions:new Set()});
const R={g:{vt:196.3},networkTrams:[],nearPeds:()=>[]};
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let runs=0,checks=0;
function run(through,side,reverse){
 Drivers.fleet.push(...(reverse?[side,through]:[through,side]));Drivers.__indexVehicles();
 let first=null,maxWait=0;
 for(let i=0;i<230;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  for(const c of [through,side]){
   if(Drivers.__junctionHeld(c,a.b))first||=c;
   assert(!c.retiring&&!c.mapHold);
   maxWait=Math.max(maxWait,c.stuck);
  }
  assert(!(Drivers.__junctionHeld(through,a.b)&&Drivers.__junctionHeld(side,a.b)));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(through.kind,Drivers.place(through),side.kind,Drivers.place(side),.015));
  if(through.e===o&&side.e===o&&through.s>.72&&side.s>.72)break;
 }
 assert(first&&through.e===o&&side.e===o&&through.s>.72&&side.s>.72,'both queues must drain, run '+runs);
 assert(maxWait<6,'unbounded wait in run '+runs);
 Drivers.__releaseJunction(through);Drivers.__releaseJunction(side);
 Drivers.fleet.length=0;Drivers.__indexVehicles();runs++;
 return first.id;
}
// Calendar seed 42, 196.3s. The side approach held the junction
// while an unreserved sedan crept into the police car's exit.
for(const reverse of [false,true]){
 assert.equal(run(car(18,'sedan',a,1.77,0,.6888),car(58,'police',b,1.05,0,.5173),reverse),'car:58');
}
for(let i=0;i<a.lanes;i++)for(let j=0;j<b.lanes;j++)for(const kind of classes){
 if(!g.legalTurn(a,o,kind)||!g.legalTurn(b,o,kind))continue;
 for(const d of [-.25,0,.25]){
  const body=VehicleGeometry.size(kind).l;
  const pair=reverse=>run(car(18,kind,a,g.entryStopLine(a,o,body)+.35,i,.6),
      car(58,kind,b,g.entryStopLine(b,o,body)+.35+d,j,.6),reverse);
  const first=pair(false);
  assert.equal(pair(true),first,'arrival tie depended on array order');
  if(d)assert.equal(first,d<0?'car:58':'car:18');
 }
}
assert(runs>=180);
// Check each mapped three-lane exit with two incoming side lanes.
for(const id of [816785624,668557312,1259179086]){
 const road=find(id),side=road.b.incoming.find(e=>e!==road),out=road.b.out[0];
 for(const waiting of [road,side]){
  const other=waiting===road?side:road,poses=[];
  for(const kind of classes)for(let lane=0;lane<other.lanes;lane++){
   if(!g.legalTurn(other,out,kind))continue;
   const off=g.laneOffset(other,lane,kind).off,end=g.laneOffset(out,lane,kind);
   for(let i=-80;i<=90;i++){
    const pose=i<0?{kind,e:other,next:out,lane,off,s:other.len+i*.01}:
     {kind,e:out,prev:other,prevOff:off,lane:end.idx,off:end.off,s:i*.01};
    poses.push({kind,p:Drivers.place(pose)});
   }
  }
  for(const kind of classes)for(let lane=0;lane<waiting.lanes;lane++){
   if(!g.legalTurn(waiting,out,kind))continue;
   const body=VehicleGeometry.size(kind).l,s=waiting.len-g.entryStopLine(waiting,out,body);
   assert(s>body);
   const p=Drivers.place({kind,e:waiting,next:out,lane,off:g.laneOffset(waiting,lane,kind).off,s});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const q of poses){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.04),waiting.id+' '+kind+' vs '+q.kind);
    checks++;
   }
  }
 }
}
assert(checks>100000);
// Seed 42 at 302.8s. The side approach on Tsar Osvoboditel cannot
// hold a stopped car between the elbow and the outer through lane.
// A hatch and a semi arrive in adjacent lanes while the police turn.
{
 const side=find(752051545),feeder=side.a.incoming[0],node=side.b;
 const main=node.incoming.find(e=>e.sourceWayId==='444904616'),exit=node.out.find(e=>e!==main.twin);
 assert(feeder.sourceWayId==='672975072'&&exit.sourceWayId==='322427019');
 const make=(id,kind,e,next,goal,d,lane,v)=>({
  ...car(id,kind,e,d,lane,v),next,seed:id,goal:goal.b,routeEdges:next===side?[side,goal]:[goal]
 });
 function clear(cars){
  Drivers.fleet.push(...cars);Drivers.__indexVehicles();
  const passed=new Set(),owners=new Set();
  for(let i=0;i<230&&passed.size<cars.length;i++){
   Drivers.update(.05,R);R.g.vt+=.05;
   for(const [j,c] of cars.entries()){
    if(Drivers.__junctionHeld(c,node))owners.add(c);
    assert(!c.retiring&&!c.mapHold&&!c.e.closed);
    if(c.e.a===node&&c.s>.62)passed.add(c);
    const p=Drivers.place(c);
    assert(VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang));
    for(let k=0;k<j;k++){
     const other=cars[k];
     assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,other.kind,Drivers.place(other),.015),
       'Tsar Osvoboditel conflict '+c.id+' '+other.id+' at '+i);
    }
   }
  }
  assert.equal(owners.size,cars.length,'unreserved crossing');
  assert.equal(passed.size,cars.length,'Tsar Osvoboditel merge blocked');
  for(const c of cars)Drivers.__releaseJunction(c);
  Drivers.fleet.length=0;Drivers.__indexVehicles();runs++;
 }
 for(const gap of [-.20,-.10,0,.10,.20])for(const offset of [-.10,0,.10]){
  for(const order of [[0,1,2],[2,1,0],[1,2,0]]){
   const queue=[make(19,'hatch',main,exit,exit,.60+offset,1,.502905908),
    make(58,'police',feeder,side,exit,.98-side.len,0,.51732216),
    make(108,'semi',main,exit,exit,1.665+gap,0,.72436319)];
   clear(order.map(i=>queue[i]));
  }
 }
 // Exercise both directions and both side-road turns with a range
 // of legal body lengths. The new stop line must precede the bend.
 for(const road of node.incoming.filter(e=>e!==side))for(const turn of node.out){
  const straight=node.out.find(e=>e!==road.twin);
  for(const kind of classes){
   const len=VehicleGeometry.size(kind).l;
   assert(g.entryStopLine(road,straight,len)>len+.42);
   if(!g.allowed(side,kind))continue;
   assert(g.entryStopLine(side,turn,len)>side.len);
   for(const lane of [0,1])for(const gap of [-.20,0,.20]){
    clear([make(58,kind,feeder,side,turn,.88-side.len,0,.51732216),
     make(108,'semi',road,straight,straight,1.11+gap,lane,.72436319)]);
   }
  }
 }
}
console.log('Multilane merge arrival order and clearance passed',{runs,checks});
`)(require('node:assert/strict'));
