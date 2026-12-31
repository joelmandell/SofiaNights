'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Reproduce both Pirotska feeder/crossover arrival orders and the real
// TM28 exit path. Preserve the ordinary stop line when no owner exists.
const expose=code.replace('__roadClear:roadClear,','__roadClear:roadClear,__crossoverRoom:crossoverRoom,__carStepPose:carStepPose,');
const run=new Function('assert','mode','motion',prefix+expose+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=(way,dir)=>g.edges.find(e=>e.sourceWayId===way&&e.direction===dir);
const a=find('672925846','forward'),b=find('288281160','forward'),rev=b.twin,exit=rev.b.out.find(e=>e.sourceWayId==='672924362');
assert.ok(a.b===rev.b&&a.b===b.a&&exit);
const [car,opp]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
function setup(c,e,next,kind,s){Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s,lane:0,off:g.laneOffset(e,0,kind).off,v:.59,speed:0,stuck:1.45,distance:0,junctions:new Set()});}
const body=VehicleGeometry.size('police').l;
const oldLine=rev.len-g.entryStopLine(rev,exit,body);
const safeLine=rev.len-body-.50;
const start=a.len-g.entryStopLine(a,b,VehicleGeometry.size('sedan').l);
const R={g:{vt:280.7},nearPeds:()=>[],networkTrams:[]};
setup(car,a,b,'sedan',start);setup(opp,rev,exit,'police',mode==='firstOpposing'?oldLine:safeLine-.2);
Drivers.__indexVehicles();
const room=()=>Drivers.__crossoverRoom(opp,rev.len-opp.s,body,new Map([[rev,[opp]],[a,[car]]]));
const reserve=()=>Drivers.__reserveVehicleCrossing(car,a.b,a.len-car.s,VehicleGeometry.size(car.kind).l,R);
assert.equal(room(),Infinity,'ordinary approach unchanged before claim');
if(mode==='firstOpposing'){
 assert.equal(reserve(),false,'waiting nose already occupies feeder sweep');
 assert.equal(Drivers.__junctionHeld(car,a.b),false);
 opp.s=safeLine;
 Drivers.__indexVehicles();
 assert.ok(reserve(),'safe upstream line permits claim');
}else{
 assert.ok(reserve(),'independent arrival claims clear junction');
 assert.ok(Math.abs(room()-.2)<1e-8,'opposing arrival stages ahead of ordinary stop');
}
assert.ok(Drivers.__junctionHeld(car,a.b));
opp.s=safeLine;Drivers.__indexVehicles();
assert.ok(room()<=1e-8,'opposing nose held at safe line');
const span=a.len-car.s+Math.min(b.len,1.15);
for(let i=0;i<=Math.ceil(span/.025);i++){
 const pose=Drivers.__carStepPose(car,span*i/Math.ceil(span/.025));
 assert.ok(!VehicleGeometry.vehicleFootprintsOverlap('sedan',pose,'police',Drivers.place(opp),.025),'unsafe receiving sweep '+i);
}

const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM28:0:0');
assert.ok(tram);
car.s=1.1338630423929588;Drivers.__indexVehicles();
const startS=15.459249063878605,poseAt=d=>{
 const p=Trams.__pointAt(tram.path,startS+d);
 return {x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)};
};
const safe=Drivers.tramCrossingRoom(poseAt(0),.2,poseAt,tram);
assert.ok(safe>0&&safe<.2,'following tram must leave road owner its ordinary buffer');
const stopped=poseAt(safe);
assert.ok(!VehicleGeometry.vehicleFootprintsOverlap('tram',stopped,'sedan',Drivers.place(car),.06),'tram must leave full vehicle margin');
assert.ok(!VehicleGeometry.vehicleFootprintsOverlap('tram',stopped,'sedan',Drivers.__carStepPose(car,.025),.06),'committed car can clear without relaxing margin');
if(motion){
const fleet=Trams.__fleet();fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:startS+safe,dir:1,bodySign:1,dwell:0,at:null,speed:.378,parked:false});
R.g.vt=288.2;
for(let i=0;i<1200;i++){
 Trams.update(.05);R.networkTrams=Trams.list();
 Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 if(t){
  const tp={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  for(const a of [car,opp])if(Drivers.fleet.includes(a))assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),'tram',tp,0),'physical tram contact');
 }
 if(Drivers.fleet.includes(car)&&Drivers.fleet.includes(opp))
  assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),opp.kind,Drivers.place(opp),0),'physical road contact');
 if(!Drivers.__junctionHeld(car,a.b)&&car.distance>1&&opp.distance>.4)break;
}
console.log('actual',mode,car.distance,opp.distance,tram.s,R.g.vt,car.e.sourceWayId,opp.e.sourceWayId);
assert.ok(car.distance>1,'owner must depart');
assert.ok(opp.distance>.4,'opposite must depart after owner');

}else{
// An owner on the receiving edge still occupies the original claim.
const lane=g.laneOffset(b,car.lane,car.kind);
Object.assign(car,{e:b,prev:a,prevOff:car.off,next:null,off:lane.off,lane:lane.idx,s:.05});
assert.ok(room()<=1e-8,'opposing nose remains staged until the rear clears');
Drivers.__releaseJunction(car);
assert.equal(room(),Infinity,'queue advances after claim release');


}
console.log(mode,{safe,line:safeLine,span});
`);
run(assert,'firstOpposing');
run(assert,'firstFeeder');
run(assert,'firstOpposing',true);
run(assert,'firstFeeder',true);
