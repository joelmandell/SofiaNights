'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=(id,seg=0)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward'&&e.sourceSegment===seg);

Drivers.fleet.length=0;Drivers.buses.length=0;
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
function stage(c,e,at,gap,kind,lane=0){
 Drivers.__releaseJunction(c);
 let next=e.b.out.find(q=>q!==e.twin);
 if(at<gap){
  next=e;e=e.a.incoming.find(q=>q!==next.twin);at+=e.len;
  assert.equal(e.crossingBox.link,next);
 }
 assert(at>=gap);
 Object.assign(c,{e,kind,next,routeEdges:[next],chosen:true,goal:null,parking:null,prev:null,lane,
  s:at-gap,off:g.laneOffset(e,lane,kind).off,v:.55,speed:.55,distance:0,stuck:0,junctions:new Set()});
}
for(const [arm,road,lane] of [[edge(157694459),edge(157694430,1)],
 [edge(1412674584),edge(424435386)],[edge(1412674584),edge(424435386).twin],[edge(19851266),edge(503016684)],
 [edge(20210179),edge(20270542),0],[edge(20210179),edge(20270542),1]]){
 const node=arm.b;
 assert.equal(road.crossingBox.node,node);
 assert([arm.crossingBox,...(arm.extraCrossings||[])].some(q=>q.node===node));
 assert(!arm.b.out.includes(road));
 for(const lead of [-.12,.12]){
  const a={id:"car:1",seed:1},b={id:"car:2",seed:2};
  Drivers.fleet.splice(0,Infinity,a,b);
  stage(a,arm,arm.len,.78,'sedan');stage(b,road,road.crossingStart,.78+lead,'hatch',lane);
  Drivers.__indexVehicles();
  let waited=false;
  for(let i=0;i<130;i++){
   R.g.vt+=.05;Drivers.update(.05,R);
   if(a.waitReason==='junction'||b.waitReason==='junction')waited=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),0),arm.id+' at '+i);
  }
  assert(waited,arm.id+' did not yield');
  Drivers.__releaseJunction(a);Drivers.__releaseJunction(b);
  assert(a.distance>1&&b.distance>.95,arm.id+' blocked');
 }
}
// Opposing cars leave the same short street toward different junctions.
{
 const arm=edge(20210179),a={id:'car:1',seed:1},b={id:'car:2',seed:2};
 Drivers.fleet.splice(0,Infinity,a,b);
 stage(a,arm,arm.len,.78,'hatch');
 stage(b,arm.twin,arm.len,.78,'sedan');
 Drivers.__indexVehicles();
 for(let i=0;i<32;i++){
  R.g.vt+=.05;Drivers.update(.05,R);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),0),'opposing cars '+i);
  assert.notEqual(b.waitReason,'junction','outbound car held by opposite lane');
 }
 assert(a.distance>.78&&b.distance>.78);
 Drivers.__releaseJunction(a);Drivers.__releaseJunction(b);
}
// OSM 3423797817 joins Akatsia to the one-way Rozova Dolina exit.
// A van from either road sweeps across the other lane before the
// shared vertex. Verify both orders through actual boundary retirement.
{
 const start=edge(20270542),bend=edge(20270542,1),main=edge(253348562),exit=edge(253348562,1);
 assert.equal(exit.road.exitNode,3423797817);
 assert(bend.b===exit.a&&main.b===exit.a&&exit.a.out.length===1&&g.boardEdge(exit.b));
 assert(!exit.b.out.includes(exit.twin));
 const lead=(id,e,next,d,lane,kind)=>({
  id:'car:'+id,e,kind,s:e.len-d,lane,off:g.laneOffset(e,lane,kind).off,
  speed:.42,v:.49,seed:id,chosen:true,next,goal:exit.b,
  routeEdges:next===exit?[exit]:[bend,exit],stuck:0,junctions:new Set()
 });
 for(const kind of ['sedan','police','hatch','taxi','van']){
  assert(g.canLeave(start,kind)&&g.reachesExit(start,kind)&&g.legalTurn(bend,exit,kind));
  for(const [side,straight] of [[kind,'van'],['van',kind]]){
   for(const l of [0,1])for(const k of [0,1])for(const gap of [-.24,0,.11]){
    const a=lead(1,start,bend,.86-Math.min(0,gap)-bend.len,l,side);
    const b=lead(2,main,exit,.86+Math.max(0,gap),k,straight);
    Drivers.fleet.splice(0,Infinity,a,b);Drivers.__indexVehicles();
    for(let i=0;i<180&&Drivers.fleet.length;i++){
     R.g.vt+=.05;Drivers.update(.05,R);
     for(const c of Drivers.fleet){
      const p=Drivers.place(c);
      assert(VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang),'left Rozova Dolina');
     }
     if(Drivers.fleet.length===2)
      assert(!VehicleGeometry.vehicleFootprintsOverlap(side,Drivers.place(a),straight,Drivers.place(b),.02),'exit conflict at '+i);
    }
    assert.equal(Drivers.fleet.length,0,'Akatsia merge blocked');
    for(const c of [a,b]){
     assert.equal(c.retiring?.reason,'boundaryExit');
     assert.equal(c.e,exit);
     assert.equal(c.junctions.size,0);
    }
   }
  }
 }
}
`)(require('node:assert/strict'));
