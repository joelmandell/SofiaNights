'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(456124574),out=edge(907861233),straight=edge(23129609),next=edge(280653325);
const [turn,leader]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function van(c,e,next,s){
 Object.assign(c,{kind:'van',e,next,s,lane:0,off:g.laneOffset(e,0,'van').off,
  parking:null,prev:null,v:.546,speed:0,stuck:0,distance:0,chosen:true,routeEdges:[next],junctions:new Set()});
}
van(turn,e,out,e.len-.08);
van(leader,straight,next,.38);
assert(Drivers.__claimJunction(turn,e.b,1,Drivers.__vehicleMovement(turn,e.b)));
Drivers.__indexVehicles();
const R={g:{vt:261.5},nearPeds:()=>[],networkTrams:[]};
// The leader is clear of the current pose but still obstructs the bend.
const start=turn.s;
assert(!VehicleGeometry.vehicleFootprintsOverlap('van',Drivers.place(turn),'van',Drivers.place(leader),.01));
assert(VehicleGeometry.vehicleFootprintsOverlap('van',Drivers.place({...turn,s:e.len}),'van',Drivers.place(leader),.01));
Drivers.update(.05,R);
assert.equal(turn.s,start);
// Once the leader reaches its line the bend is clear. Projecting
// both vans onto the incoming tangent still gives a zero gap.
turn.s=e.len-.038212158290757525;
leader.s=straight.len-.635;
Drivers.__indexVehicles();
for(let i=0;i<400;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('van',Drivers.place(turn),'van',Drivers.place(leader),.01));
 if(turn.e===out&&leader.e===next)break;
}
assert.equal(turn.e.id,out.id);
assert.equal(leader.e.id,next.id);
`)(require('node:assert/strict'));
