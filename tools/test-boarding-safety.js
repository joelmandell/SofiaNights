#!/usr/bin/env node
'use strict';
const {prefix,code:base}=require('./traffic-fixture-harness');
const code=base.replace('__busRoutes:()=>busRoutes,','__busDoors:busDoors, __busRoutes:()=>busRoutes,');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};const SofiaActorAssets={appearance:()=>({})};const g=new Game(),R=Object.create(Renderer.prototype);g.nightFactor=()=>0;g.weather='clear';Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,pitch:0,pitchT:0,_ft:0,_fn:0,flashes:[],floats:[],birds:[],weatherParts:[]});
Trams.list=()=>[];R.randomWalkTile=()=>({});R.walkPoint=()=>({x:1,y:1});R.makePed=()=>({x:1,y:1,state:'inside',timer:999});
R.walkable=()=>true;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest();let found=null;
for(const bus of Drivers.buses){for(const e of graph.edges){if(e.closed||e.round||e.len<4)continue;const n=e.b.out.find(q=>q!==e.twin&&!q.closed&&!q.round&&graph.legalTurn(e,q,'sedan'));if(!n)continue;const pp=Drivers.placeBus(bus),dx=pp.x-e.a.x,dy=pp.y-e.a.y,along=dx*e.dx+dy*e.dy,cross=Math.abs(-dx*e.dy+dy*e.dx);if(along>2.3&&along<e.len-.5&&cross<.15){found={bus,e,n,along,pp};break;}}if(found)break;}
assert(found,'no real bus and lane fixture');const {bus,e,n,along,pp}=found;const lane=graph.laneOffset(e,0,'sedan');const car={id:'approach-car',kind:'sedan',e,next:n,s:along-.8,off:lane.off,lane:lane.idx,v:.8,speed:.8,seed:4,distance:0,stuck:0,junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.splice(0,Drivers.buses.length,bus);bus.wait=9;bus.bay=1;Drivers.__indexVehicles();const pose=Drivers.placeBus(bus);
// Keep the real lane and footprint. Isolate a visit precisely at this pose.
const stop={s:bus.s,x:pose.x,y:pose.y},destination={s:bus.s+1};
Object.assign(bus,{r:{...bus.r,stops:[stop,destination]},stop:0,doorOpen:1,stopProfileSpeed:0});
function waitForService(q){
 q.transitLeg='waiting';
 q.transitPlan={vehicleId:bus.id,runId:bus.r.id,routeNum:String(bus.num),kind:bus.kind,dir:bus.dir,
  boardStop:stop,destinationStop:destination,errandTarget:{x:q.tx,y:q.ty}};
 return q;
}
const original={x:pose.x+.6,y:pose.y+.6};const p={...original,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[waitForService(p)];
assert(Drivers.__busDoors(bus,pose,R)===0&&!p.boarding&&!p.crossingJunction,'nearby moving car did not prevent boarding admission');assert(p.transitPlan.cancelled,'unsafe passenger kept the reservation');waitForService(p);car.s=along-1.6;Drivers.__indexVehicles();
const nboard=Drivers.__busDoors(bus,pose,R);assert(nboard===1&&p.boarding&&p.boardingVehicle===bus&&p.crossingJunction,'bus did not admit protected boarder');
const group=Array.from({length:2},()=>({...original,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0}));R.peds=group.map(waitForService);bus.boarders=null;
assert(Drivers.__busDoors(bus,pose,R)===2&&group.every(q=>q.boardingVehicle===bus&&q.crossingJunction),'same-bus boarding group did not retain its paths');
for(const q of group){R.cancelBoarding(q);Drivers.__releaseJunction(q);}R.peds=[p];bus.boarders=[p];
const blocker={id:'unexpected-car'};Drivers.__moveIndexedVehicle(blocker,'sedan',{x:p.x,y:p.y,ang:0});const blockedPosition={x:p.x,y:p.y};R.updatePed(p,.02);assert(p.x===blockedPosition.x&&p.y===blockedPosition.y&&p.waitFor==='traffic','new vehicle did not stop boarding movement');Drivers.__indexVehicles();
let arrival=false,carHeld=0,overlaps=0;const start=Drivers.placeBus(bus);
for(let i=0;i<200;i++){
 g.vt=i*.02;R.update(.02);const cp=Drivers.place(car),bp=Drivers.placeBus(bus);
 if(car.waitReason==='crossing')carHeld++;if(VehicleGeometry.intersectsDisc('sedan',p.x,p.y,.1,cp.x,cp.y,cp.ang))overlaps++;
 assert(Math.hypot(bp.x-start.x,bp.y-start.y)<.01,'boarding bus moved while doors open');
 if(p.gone){arrival=true;break;}
}
assert(arrival&&carHeld>0&&overlaps===0,'unsafe or incomplete boarding: '+JSON.stringify({arrival,carHeld,overlaps,p}));
assert(!p.junctions?.size,'passenger claim did not clear on boarding completion');
car.s=along-2.2;car.speed=.8;bus.wait=9;Drivers.__indexVehicles();const actualGroup=Array.from({length:3},(_,i)=>({x:original.x+i*.15,y:original.y,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0}));R.peds=actualGroup.map(waitForService);
assert(Drivers.__busDoors(bus,Drivers.placeBus(bus),R)===3,'bus did not admit its full boarding group');
for(let i=0;i<200&&!actualGroup.every(q=>q.gone);i++){g.vt+=.02;R.update(.02);const cp=Drivers.place(car);for(const q of actualGroup)if(!q.gone)assert(!VehicleGeometry.intersectsDisc('sedan',q.x,q.y,.1,cp.x,cp.y,cp.ang),'car overlapped a group boarder');}
assert(actualGroup.every(q=>q.gone&&q.inTransit&&bus.passengers.includes(q)),'full boarding group did not complete');
assert(bus.passengers.length===4&&bus.passengers.includes(p)&&!R.peds.length,'boarders were replaced or lost');
car.s=along-2;car.speed=.8;bus.wait=9;bus.doorOpen=1;bus.stopProfileSpeed=0;Drivers.__indexVehicles();const q={...original,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[waitForService(q)];
assert(Drivers.__busDoors(bus,Drivers.placeBus(bus),R)===1,'second boarder was not admitted');
for(let i=0;i<100&&!R.onCarriageway(q.x,q.y);i++)R.updatePed(q,.02);
assert(R.onCarriageway(q.x,q.y),'cancellation fixture did not reach road');const saved={tx:q.boardingTarget.tx,ty:q.boardingTarget.ty};R.cancelBoarding(q);
assert(!q.boarding&&q.tx===saved.tx&&q.ty===saved.ty&&q.crossingEmergencyId,'cancel did not retain errand and occupancy');
let exit=false;for(let i=0;i<400;i++){R.updatePed(q,.02);g.vt+=.05;Drivers.update(.05,R);const cp=Drivers.place(car);assert(!VehicleGeometry.intersectsDisc('sedan',q.x,q.y,.1,cp.x,cp.y,cp.ang),'cancelled passenger collided with car');if(!q.crossingEmergencyId&&!R.onCarriageway(q.x,q.y)){exit=true;break;}}
assert(exit,'cancelled passenger failed to reach curb');
car.s=along-2;car.speed=.8;bus.wait=9;bus.doorOpen=1;bus.stopProfileSpeed=0;Drivers.__indexVehicles();const z={...original,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[waitForService(z)];assert(Drivers.__busDoors(bus,Drivers.placeBus(bus),R)===1,'inside cancellation fixture not admitted');
let inside=false;for(let i=0;i<200;i++){R.updatePed(z,.02);const bp=Drivers.placeBus(bus);if(VehicleGeometry.intersectsDisc(bus.kind,z.x,z.y,.1,bp.x,bp.y,bp.ang)&&Math.hypot(z.tx-z.x,z.ty-z.y)>.1){inside=true;break;}}
assert(inside,'fixture did not enter bus body before arrival');R.walkable=()=>false;R.cancelBoarding(z);assert(z.clearanceVehicle===bus&&z.crossingEmergencyId&&z.emergencyStationary,'cancel inside bus lost protection');
const lockedPose=Drivers.placeBus(bus);for(let i=0;i<220;i++){R.updatePed(z,.02);g.vt+=.05;Drivers.update(.05,R);const bp=Drivers.placeBus(bus);assert(Math.hypot(bp.x-lockedPose.x,bp.y-lockedPose.y)<1e-8&&z.crossingEmergencyId,'blocked passenger did not retain stationary bus occupancy');}
R.walkable=()=>true;let clearBody=false;for(let i=0;i<500;i++){const old={x:z.x,y:z.y};R.updatePed(z,.02);if(z.clearanceVehicle&&Math.hypot(z.x-old.x,z.y-old.y)>1e-8)assert(Drivers.passengerMovingOutward(old,z.x,z.y,bus),'cancelled passenger moved deeper into bus');g.vt+=.05;Drivers.update(.05,R);if(!z.clearanceVehicle&&!z.crossingEmergencyId){clearBody=true;break;}}
assert(clearBody,'cancelled passenger failed to clear bus footprint');
// Start a fresh visit after the previous blocked rider cleared.
Object.assign(bus,{s:stop.s,bay:1,stop:0});
car.s=along-2;car.speed=.8;bus.wait=9;bus.doorOpen=1;bus.stopProfileSpeed=0;Drivers.__indexVehicles();const lost={...original,tx:pose.x+2,ty:pose.y+2,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[waitForService(lost)];assert(Drivers.__busDoors(bus,Drivers.placeBus(bus),R)===1,'visibility fixture not admitted');
bus.retired=true;bus.fadeRemaining=0;bus.fadeInRemaining=0;bus.transitionBlocked=false;R.updatePed(lost,.02);assert(!lost.boarding&&lost.tx===pose.x+2&&lost.ty===pose.y+2,'missing bus did not cancel boarding and restore errand');
return {arrival,carHeld,overlaps,cancelExit:exit,sameBusGroup:3,groupCompleted:true,missingBusCancelled:true,insideCancelCleared:clearBody,blockedOccupancyPreserved:true};
`;
console.log('Real bus boarding safety checks passed:',new Function(prefix+code+'\n'+check)());

// A cancelled passenger can be outside the rounded corner while still
// inside the expanded rectangle. A sweep grazing the corner must stop.
new Function('assert',prefix+code+`
const pose={x:48,y:48,ang:.72},dim=VehicleGeometry.size('bus');
const corner=(u,v)=>({
 x:pose.x+(dim.l+u)*Math.cos(pose.ang)-(dim.w+v)*Math.sin(pose.ang),
 y:pose.y+(dim.l+u)*Math.sin(pose.ang)+(dim.w+v)*Math.cos(pose.ang)
});
Drivers.__moveIndexedVehicle({id:'stopped-bus'},'bus',pose);
const clear=(p,q)=>Drivers.pedestrianRecoveryStepClear(p,q.x,q.y,null);
assert(clear(corner(.08,.08),corner(.09,.09)),'passenger stuck outside rounded corner');
assert(!clear(corner(.12,0),corner(0,.12)),'swept disc crossed bus corner');
assert(!clear(corner(.05,.05),corner(.15,.15)),'unprotected exit through occupied space');
`)(require('node:assert/strict'));
