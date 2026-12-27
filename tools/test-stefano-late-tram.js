'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const play=new Function('kind','start','clock','withTram',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='671108369'&&e.direction==='forward'),next=e.b.out.find(q=>q.sourceWayId==='1209298976');
const after=next.b.out.find(q=>q.sourceWayId==='1209298975')||next.b.out[0];
const legal={entry:g.legalTurn(e,next,kind),exit:g.legalTurn(next,after,kind),canLeave:g.canLeave(next,kind)};
if(!legal.entry||!legal.exit||!legal.canLeave)return {legal};

Drivers.fleet.length=Drivers.buses.length=0;
const car={id:'road',kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next,...(after?[after]:[])],goal:(after||next).b,
 lane:0,off:g.laneOffset(e,0,kind).off,s:e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l),
 v:.7,speed:0,stuck:0,distance:0,junctions:new Set(),seed:42};
Drivers.fleet.push(car);Drivers.__indexVehicles();
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM22:0:0');fleet.splice(0,fleet.length,...(withTram?[tram]:[]));
Object.assign(tram,{s:start,dir:-1,bodySign:-1,dwell:0,at:null,speed:.378,parked:false});
const R={g:{vt:clock},nearPeds:()=>[],networkTrams:[]};
let physical=0,padded=0,roadMax=0,tramMax=0,tramHold=0,enter=null,exit=null;
const samples=[];
for(let i=0;i<800;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 if(Drivers.fleet.includes(car))for(const t of R.networkTrams){
   const p=Drivers.place(car),q={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
   if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,0))physical++;
   if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06))padded++;
   tramHold=t.clearanceBlocked?tramHold+.05:0;tramMax=Math.max(tramMax,tramHold);
 }
 roadMax=Math.max(roadMax,car.stuck||0);
 if(car.e!==e&&enter===null)enter=i*.05;
 if(car.e!==e&&car.e!==next&&exit===null)exit=i*.05;
 if(i%40===0)samples.push({i,e:car.e.sourceWayId,s:car.s,claim:[...car.junctions],wait:car.waitReason,tram:tram.s,tReason:tram.clearanceReason});
 if(exit!==null&&(!withTram||tram.s<90.5))break;
}
return {legal,physical,padded,roadMax,tramMax,enter,exit,tramS:tram.s,carDistance:car.distance,samples};
`);
// Cover all road body classes, late trams arriving at either side of
// the original stop threshold, and an unconstrained no-tram approach.
let count=0;
for(const kind of ['hatch','sedan','police','taxi','van']){
 for(const start of [92.7,93,93.2,93.4]){
  let seed=1; const old=Math.random;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  let row;try{row=play(kind,start,269.25,true)}finally{Math.random=old}
  console.log(kind,start,JSON.stringify({...row,samples:undefined}));
  assert.deepEqual(row.legal,{entry:true,exit:true,canLeave:true},'fixture must be a legal route');
  assert.equal(row.physical,0,'physical contact '+kind+' '+start);
  assert.equal(row.padded,0,'rail clearance overlap '+kind+' '+start);
  assert.ok(row.exit!==null&&row.tramS<90.5,'both actors clear '+kind+' '+start);
  assert.ok(row.roadMax<15&&row.tramMax<15,'bounded stop '+kind+' '+start);
  count++;
 }
}
// The only receiving turn is not legal for a semi: production route
// planning excludes this dead end. Never force it onto a forbidden path.
assert.deepEqual(play('semi',92.7,269.25,true).legal,{entry:true,exit:false,canLeave:false});
count++;
for(const kind of ['hatch','van']){
 const row=play(kind,93.4,269.25,false);
 assert.ok(row.exit!==null&&row.exit<7,'ordinary road movement delayed '+kind);
 count++;
}
console.log('San Stefano late tram crossing',count);
