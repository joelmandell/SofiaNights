'use strict';
// Seed42 Pirotska, actual 287s: feeder car9 sedan waits to turn east;
// opposing car94 police is at its ordinary westbound stop line and
// intends 288281161 (rather than the older 672924362 crossover case).
const {prefix,code}=require('./traffic-fixture-harness');
const exposed=code.replace('    build, update, seed, phase,','    build, update, seed, phase, __crossoverRoom:crossoverRoom, __carStepPose:carStepPose,');
const run=new Function('assert','mode','motion','alternate',prefix+exposed+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=(way,dir)=>g.edges.find(e=>e.sourceWayId===way&&(!dir||e.direction===dir));
const a=find('672925846','forward'),b=find('288281160','forward'),rev=b.twin,exit=rev.b.out.find(e=>e.sourceWayId===alternate);
assert(a.b===rev.b&&a.b===b.a&&exit);
const priorA=find('658247782','forward'),priorB=find('672971956','forward');
const aGoal=b.b.out.find(e=>e.sourceWayId==='267646678')?.b||b.b,bGoal=exit.b.out[0]?.b||exit.b;
const c={id:'car:9',kind:'sedan',e:a,prev:priorA,prevOff:g.laneOffset(priorA,0,'sedan').off,next:b,
    s:.7316338946785568,lane:0,off:-.065,v:.5918733507487923,speed:0,seed:9,chosen:true,routeEdges:[b,b.b.out.find(e=>e.sourceWayId==='267646678')],goal:aGoal,distance:0,stuck:0,junctions:new Set()};
const q={id:'car:94',kind:'police',e:rev,prev:priorB,prevOff:g.laneOffset(priorB,0,'police').off,next:exit,
    s:3.5929384993728926,lane:0,off:.084,v:.499413230214268,speed:0,seed:94,chosen:true,routeEdges:[exit,exit.b.out[0]],goal:bGoal,distance:0,stuck:0,junctions:new Set()};
const R={g:{vt:287},nearPeds:()=>[],networkTrams:[]},dim=VehicleGeometry.size(c.kind),qDim=VehicleGeometry.size(q.kind);
const index=()=>Drivers.__indexVehicles();
const reserve=()=>Drivers.__reserveVehicleCrossing(c,a.b,a.len-c.s,dim.l,R);
const room=()=>Drivers.__crossoverRoom(q,rev.len-q.s,qDim.l,new Map());
const safeLine=rev.len-qDim.l-.50;
Drivers.buses.length=0;Trams.__fleet().length=0;
if(mode==='waiting'){
 Drivers.fleet.splice(0,Infinity,c,q);index();
 assert.equal(room(),Infinity,'ordinary line without owner');
 assert.equal(reserve(),false,'actual opposing waiting body occupies feeder sweep');
 assert.equal(Drivers.__junctionHeld(c,a.b),false);
 if(!motion){
   q.s=safeLine;index();assert.equal(reserve(),true,'safe upstream pose must permit feeder claim');
   Drivers.__releaseJunction(c);return;
 }
}else if(mode==='first'){
 q.s=safeLine-.2;Drivers.fleet.splice(0,Infinity,c,q);index();
 assert.equal(reserve(),true);
 assert(Math.abs(room()-.2)<1e-8,'opposing arrival stages only while owner conflicts');
 q.s=safeLine;index();assert(room()<=1e-8);
 assert(Drivers.__junctionHeld(c,a.b));
 if(!motion){Drivers.__releaseJunction(c);assert.equal(room(),Infinity);return;}
}else{
 Drivers.fleet.splice(0,Infinity,c);index();assert.equal(reserve(),true,'no opposing actor');
 Drivers.__releaseJunction(c);return;
}
let samples=0;let departed=[false,false],owners=new Set();
for(let i=0;i<1200;i++){
 R.g.vt+=.05;Drivers.update(.05,R);
 for(const [j,x] of [c,q].entries()){
   assert(Drivers.fleet.includes(x)&&!x.retiring&&!x.mapHold,'actor retained');
   if(Drivers.__junctionHeld(x,a.b))owners.add(x);
   if(x.distance>.80)departed[j]=true;
   const p=Drivers.place(x);assert(VehicleGeometry.roadClear(x.kind,p.x,p.y,p.ang),'left road');
 }
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),q.kind,Drivers.place(q),0),'physical overlap');
 samples++;
 if(departed.every(Boolean))break;
}
assert(departed.every(Boolean),JSON.stringify({mode,alternate,c:{distance:c.distance,reason:c.waitReason,edge:c.e.id},q:{distance:q.distance,reason:q.waitReason,edge:q.e.id}}));
assert.equal(owners.size,2,'both legally acquired box');
console.log(mode,alternate,'both clear',samples,'frames');
`);
for(const route of ['288281161','672924362']){
 run(require('node:assert/strict'),'waiting',false,route);
 run(require('node:assert/strict'),'first',false,route);
 run(require('node:assert/strict'),'waiting',true,route);
 run(require('node:assert/strict'),'first',true,route);
}
run(require('node:assert/strict'),'none',false,'288281161');
