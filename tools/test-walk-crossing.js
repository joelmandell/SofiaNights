#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const environment=fs.readFileSync(path.join(__dirname,'../game/js/environmentassets.js'),'utf8');
const {Game,Renderer,StreetGeometry,Drivers,WorldScale}=new Function(prefix+environment+code+'\nreturn {Game,Renderer,StreetGeometry,Drivers,WorldScale};')();
const g=new Game(),renderer=Object.create(Renderer.prototype);
Object.assign(renderer,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,renderer);Drivers.seed(0);Drivers.update(0,renderer);

function findCrossing(){
  for(const s of StreetGeometry.nearby(0,0,96,96)){
    if(!StreetGeometry.motorRoad(s.r))continue;
    const x=(s.a[0]+s.b[0])/2,y=(s.a[1]+s.b[1])/2;
    for(const side of [1,-1]){
      const nx=-s.dy*side,ny=s.dx*side;
      const sx=x+nx*(s.w/2+WorldScale.walkingRadius+.02),sy=y+ny*(s.w/2+WorldScale.walkingRadius+.02),dx=-nx,dy=-ny;
      if(!renderer.walkableDisc(sx,sy,WorldScale.walkingRadius)||renderer.onCarriageway(sx,sy)||renderer.onTrack(sx,sy))continue;
      const plan=renderer.walkCrossingPlan(sx,sy,dx,dy,WorldScale.walkingRadius);
      if(!plan)continue;
      return {street:s,x:sx,y:sy,dx,dy,plan};
    }
  }
  return null;
}
const fixture=findCrossing();assert(fixture,'no bounded source-backed motor-road crossing with safe sidewalks');
const {x,y,dx,dy,plan}=fixture,radius=WorldScale.walkingRadius;
assert(renderer.walkCrossingIntersects(x,y,x+dx*.03,y+dy*.03,radius),'camera capsule reaches asphalt without triggering admission');
assert(!renderer.onCarriageway(x,y)&&!renderer.onTrack(x,y),'crossing must begin on a safe sidewalk');
assert(!renderer.onCarriageway(plan.target.x,plan.target.y)&&!renderer.onTrack(plan.target.x,plan.target.y),'crossing plan did not end on safe pavement');
assert(plan.distance<=3.2&&plan.distance>0,'crossing distance is not bounded');
assert.equal(plan.movement.segments.length,1,'camera crossing must lock to a single straight path');
assert(plan.movement.radius>=radius,'reservation envelope is smaller than the player capsule');

const actor={junctions:new Set(),walkCamera:true,state:'walk'};
assert(Drivers.reservePedestrianCrossing(actor,x,y,plan.movement,renderer),'clear crossing was not admitted');
assert.equal(Drivers.__activePedestrianClaims(),1,'crossing claim was not published to traffic');
const contender={junctions:new Set(),walkCamera:true,state:'walk'};
assert.equal(Drivers.reservePedestrianCrossing(contender,x,y,plan.movement,renderer),false,'second actor entered an already reserved crossing');
Drivers.updatePedestrianCrossing(actor,true);
assert.equal(Drivers.__activePedestrianClaims(),1,'crossing update lost the active reservation');
Drivers.updatePedestrianCrossing(actor,false);
assert.equal(Drivers.__activePedestrianClaims(),0,'safe exit leaked the pedestrian claim');

// The actual shared road graph and vehicle index must refuse a car already
// occupying the admitted camera path.
const graph=Drivers.__roundTest(),mid={x:(x+plan.target.x)/2,y:(y+plan.target.y)/2};let blocker=null,best=Infinity;
for(const e of graph.edges){
  if(e.closed||e.round||e.road.i!==fixture.street.r.i)continue;
  const s=Math.max(0,Math.min(e.len,(mid.x-e.a.x)*e.dx+(mid.y-e.a.y)*e.dy));
  const q=Drivers.place({kind:'sedan',e,s,lane:0,off:0});const d=Math.hypot(q.x-mid.x,q.y-mid.y);
  if(d<best){best=d;const lane=graph.laneOffset(e,0,'sedan');blocker={kind:'sedan',e,s,lane:lane.idx,off:lane.off,v:.4,junctions:new Set()};}
}
assert(blocker&&best<.12,'could not place a real indexed car on the crossing fixture');
Drivers.fleet.push(blocker);Drivers.__indexVehicles();
assert.equal(Drivers.reservePedestrianCrossing(actor,x,y,plan.movement,renderer),false,'crossing admitted a car occupying its full sweep');
Drivers.fleet.splice(Drivers.fleet.indexOf(blocker),1);Drivers.__indexVehicles();

// A tram inside the same swept envelope also denies admission.
renderer.networkTrams=[{x:mid.x,y:mid.y,dx:dx,dy:dy}];
assert.equal(Drivers.reservePedestrianCrossing(actor,x,y,plan.movement,renderer),false,'crossing admitted an on-track tram');
renderer.networkTrams=[];

// Missing sidewalk clearance and an obstruction anywhere along the route fail
// closed rather than returning a partial road path.
const oldRoad=renderer.onCarriageway,oldTrack=renderer.onTrack;
try{
  renderer.onCarriageway=(px)=>Math.abs(px-x)<2.5;
  renderer.onTrack=()=>false;
  assert.equal(renderer.walkCrossingPlan(x,y,dx,dy,radius),null,'overlong corridor produced an unbounded crossing');
  renderer.onCarriageway=oldRoad;renderer.onTrack=oldTrack;
  assert.equal(renderer.walkCrossingPlan(x,y,dx,dy,radius,3.2,()=>false),null,'blocked curb/path was accepted');
}finally{renderer.onCarriageway=oldRoad;renderer.onTrack=oldTrack;}
assert.equal(Drivers.__activePedestrianClaims(),0,'denied admission retained a claim');
console.log('First-person crossing geometry and shared traffic admission passed:',{
  street:fixture.street.r.n||fixture.street.r.c,start:[x,y],exit:[plan.target.x,plan.target.y],distance:plan.distance,
  vehicleDenied:true,tramDenied:true,occupiedClaimReleased:true,overlongOrBlockedPathRejected:true
});
