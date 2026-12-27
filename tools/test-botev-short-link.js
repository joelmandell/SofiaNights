'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Recreate the Botev/Vladayska short connector and the TM25 reverse turnout.
// Check that a new claim does not strand a road vehicle on the rail sweep.
const run=new Function('kind','blocker','withTram',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
const e=find('904431776'),link=e.b.out.find(q=>q.sourceWayId==='460832882'),exit=link.b.out.find(q=>q.sourceWayId==='904431778'),after=exit.b.out.find(q=>q.sourceWayId==='287247457');
const side=find('630209977'),[car,other]=Drivers.fleet;
Drivers.fleet.splice(blocker?2:1);Drivers.buses.length=0;
const b=VehicleGeometry.size(kind).l;
function stage(c,e,next,route,s,kind){Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:route,s,lane:0,off:g.laneOffset(e,0,kind).off,v:.56,speed:0,stuck:5,distance:0,junctions:new Set()});}
stage(car,e,link,[link,exit,after],e.len-b-.64,kind);
if(blocker)stage(other,side,exit,[exit,after],side.len-g.entryStopLine(side,exit,VehicleGeometry.size('sedan').l),'sedan');
Drivers.__indexVehicles();
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM25:reverse');fleet.splice(0,fleet.length,...(withTram?[tram]:[]));
Object.assign(tram,{s:9.8,dir:-1,bodySign:-1,dwell:0,at:null,speed:.42,parked:false});
const R={g:{vt:275.2},nearPeds:()=>[],networkTrams:[]};
let physical=0,roadOverlap=0,stops=0,trace=[],maxHold=0,firstEnter=null;
for(let i=0;i<600;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 for(const a of [car,other])if(Drivers.fleet.includes(a))for(const t of R.networkTrams){
   if(VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0))physical++;
 }
 if(Drivers.fleet.includes(car)&&Drivers.fleet.includes(other)&&VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),other.kind,Drivers.place(other),0))roadOverlap++;
 if(car.e===link&&car.speed<.01)stops++;
 if(car.e===link&&firstEnter===null)firstEnter=R.g.vt;
 maxHold=Math.max(maxHold,car.stuck||0);
 if(i%40===0)trace.push({i,car:car.e.sourceWayId,s:car.s,dist:car.distance,reason:car.waitReason,claims:[...car.junctions],tram:tram.s,tReason:tram.clearanceReason,other:other.e?.sourceWayId});
}
return {physical,roadOverlap,stops,maxHold,firstEnter,travel:car.distance,tramS:tram.s,trace};
`);
for(const [kind,blocker,withTram] of [['sedan',true,true],['sedan',false,true],['van',true,true],['van',false,true],['sedan',false,false],['van',false,false]]){
 const old=Math.random;let seed=1;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 let result;try{result=run(kind,blocker,withTram)}finally{Math.random=old;}
 console.log(kind,blocker,withTram,JSON.stringify({...result,trace:undefined}));
 assert.equal(result.physical,0,'road/rail contact');
 assert.equal(result.roadOverlap,0,'road/road contact');
 assert.ok(result.travel>4,'road vehicle did not clear the connector');
 assert.ok(result.firstEnter!==null,'road vehicle never entered connector');
 if(withTram){
   assert.equal(result.stops,0,'car stopped within protected short connector');
   assert.ok(result.tramS<3,'tram did not clear the turnout');
 }else{
   assert.ok(result.firstEnter<288,'ordinary no-tram entry delayed excessively');
 }
}
