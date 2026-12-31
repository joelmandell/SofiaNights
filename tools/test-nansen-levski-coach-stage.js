'use strict';
const assert=require('node:assert/strict');
const {prefix,code:source}=require('./traffic-fixture-harness');
// Regression for seed42 at the split Nansen/Levski junction: the
// valid west semi claim and northbound coach waiting nose previously
// trapped each other until the end of replay, without physical overlap.
// Exercise both arrival orders, ordinary no-conflict movement, and
// an unresolved sweep decision without reverse or forced claim release.
const code=source.replace('    build, update, seed, phase,','    build, update, seed, phase, __firstSafeNansenStage:firstSafeNansenStage, __nansenCoachStage:nansenCoachStage, __nansenIncomingCoachBlocked:nansenIncomingCoachBlocked,');
const body=`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),incoming=g.edges.find(e=>e.sourceWayId==='255069197'&&e.direction==='forward'),middle=g.edges.find(e=>e.sourceWayId==='65699525'&&e.direction==='reverse'),next=g.edges.find(e=>e.sourceWayId==='1301038792'&&e.direction==='forward');
const west=incoming.b,east=middle.b;const after=next.b.out.find(e=>e.sourceWayId==='157725692');assert.ok(after,'exact receiving connector');
assert.equal(west, middle.a);assert.equal(east,next.a);
const rr=Drivers.__busRoutes().find(r=>r.id==='6:shape:qhsoos');
const r=[rr,rr.returnPath].find(p=>p&&Drivers.__busJunctionEvents(p).some(e=>e.node.x===25.9&&e.node.y===79.85&&e.dy<-.2&&e.dy>-.4));
const event=Drivers.__busJunctionEvents(r).find(e=>e.node.x===25.9&&e.node.y===79.85&&e.dy<-.2&&e.dy>-.4);
const car=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
const b={r,kind:r.kind,id:'synthetic:nansen-coach',s:event.s-.34-(order==='bus-first'?.045:.42),dir:1,v:.64,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
Drivers.buses.push(b);
const start=incoming.len-g.entryStopLine(incoming,middle,.305);
Object.assign(car,{kind:'semi',e:incoming,next:middle,prev:null,parking:null,chosen:true,routeEdges:[middle,next,after],s:start,lane:0,off:g.laneOffset(incoming,0,'semi').off,v:.5188984777685252,speed:0,stuck:5,distance:0,junctions:new Set()});
if(order==='car-first'){
 const movement=Drivers.__vehicleMovement(car,west);
 Object.assign(car,{e:middle,next,prev:incoming,prevOff:car.off,off:g.laneOffset(middle,0,'semi').off,s:.10808221311065369,routeEdges:[next,after]});
 assert.ok(Drivers.__claimJunction(car,west,.416917786889,movement),'existing claim');
}
if(order==='control'){Drivers.fleet.length=0;}
Drivers.__indexVehicles();
const R={g:{vt:447.65},nearPeds:()=>[],networkTrams:[]};assert.equal(Drivers.__firstSafeNansenStage(()=>true),Infinity);assert.equal(Drivers.__firstSafeNansenStage(()=>false),0);assert.ok(Math.abs(Drivers.__firstSafeNansenStage(g=>g<.22)-.22)<1e-8);
let physical=0,safeGap=0,blocked=false,previousDistance=0;
for(let i=0;i<240;i++){
 const remain=event.s-b.s;
 
 if(order==='car-first')safeGap=Math.max(safeGap,Drivers.__nansenCoachStage(b,event,remain,.032,.34));
 if(order==='bus-first'&&i===0)blocked=Drivers.__nansenIncomingCoachBlocked(car,west);
 if(order==='control'&&i===0) assert.equal(Drivers.__nansenCoachStage(b,event,remain,.032,.34),0);
 Drivers.update(.05,R);R.g.vt+=.05;
 assert.ok(b.distance>=previousDistance-1e-8,'coach must never reverse');previousDistance=b.distance;
 if(order==='car-first'&&car.distance<.416917786889-1e-6)assert.equal(Drivers.__storedOwnerId(west),car.id,'valid claim must survive');
 if(unresolved&&i===0){assert.equal(b.distance,0,'unresolved staging cannot advance');assert.equal(b.waitReason,'junction');assert.equal(Drivers.__storedOwnerId(west),car.id);}
 if(Drivers.fleet.includes(car)&&VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),b.kind,Drivers.placeBus(b),0))physical++;

}
console.log(order,unresolved?'unresolved':'normal',{physical,safeGap,blocked,car:car.distance,coach:b.distance});
assert.equal(physical,0);
assert.ok(b.distance>2,'coach blocked');
if(order!=='control')assert.ok(car.distance>2,'semi blocked');
if(order==='car-first')assert.ok(unresolved?safeGap===Infinity:Math.abs(safeGap-.220)<1e-8,'coaching gap not measured');
if(order==='bus-first')assert.ok(blocked,'bus-first preclaim should block');
`;
const run=new Function('assert','order','unresolved',prefix+code+body);
for(const order of ['car-first','bus-first','control'])run(assert,order,false);
// Inject a deliberately unresolved decision into actual staged motion.
// The production selector itself is tested above against all-hit/no-hit.
const unresolvedCode=code.replace('return firstSafeNansenStage(hits);','return firstSafeNansenStage(()=>true);');
assert.notEqual(unresolvedCode,code,'unresolved decision seam');
new Function('assert','order','unresolved',prefix+unresolvedCode+body)(assert,'car-first',true);
