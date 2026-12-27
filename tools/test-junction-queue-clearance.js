'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
Drivers.__pauseAdmission();Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let trials=0,ticks=0;
// Calendar seeds 0 and 42. A queue can form before the crossing
// approach reaches the signal. Keep the existing owner until clear.
const kinds=['hatch','sedan','police','taxi','van','semi'];
function play(e,next,other,leave,kind,k,lane,clock,delay,swap){
 const label=[e.sourceWayId,kind,k,lane,clock,delay,swap].join('/');
 const car=(id,kind,e,next,v,gap,lane)=>({id,e,kind,next,v,speed:v,lane,s:e.len-gap,off:g.laneOffset(e,lane,kind).off,
   chosen:true,seed:42,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],goal:next.b});
 const a=car('first',kind,e,next,.6887886,Math.min(e.len-.015,.73),0);
 const b=car('second',k,other,leave,.7232167,Math.min(other.len-.015,.73+delay),lane);
 const order=swap?[b,a]:[a,b];
 Drivers.fleet.push(...order);Drivers.__indexVehicles();
 const R={g:{vt:clock},nearPeds:()=>[],networkTrams:[]};
 const done=new Set();
 for(let i=0;i<650;i++){
   Drivers.update(.05,R);R.g.vt+=.05;ticks++;
   const p=Drivers.place(a),q=Drivers.place(b);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),label+' contact '+[i,a.s,b.s,a.e.id,b.e.id]);
   for(const c of order){
    assert(!c.retiring);
    if(c.e===(c===a?next:leave))done.add(c);
   }
   if(done.size===2)break;
 }
 assert.equal(done.size,2,label+' jam '+[a.e.id,a.s,a.waitReason,b.e.id,b.s,b.waitReason]);
 for(const c of order)Drivers.__releaseJunction(c);
 Drivers.fleet.length=0;Drivers.__indexVehicles();trials++;
}
for(const kind of kinds)for(const k of kinds)for(const delay of [-.08,0,.12])for(const swap of [true,false]){
 const arms=[
 [edge(346640091),edge(1209298975),edge(69975255),edge(953078700),0,71.8],
 [edge(454967846,'reverse'),edge(69975256),edge(672185579),edge(454967846),0,141.5],
 [edge(1190019663),edge(28107681,'reverse'),edge(524238719,'reverse'),edge(28107681,'reverse'),0,192.65]];
 for(const [a,b,c,d,l,t] of arms)if(g.legalTurn(a,b,kind)&&g.legalTurn(c,d,k))play(a,b,c,d,kind,k,l,t,delay,swap);
}
assert.equal(trials,576);
console.log('Opposing clearance at three junctions',{trials,ticks});
`)(assert)
