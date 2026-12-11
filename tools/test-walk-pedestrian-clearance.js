'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const WorldScale={walkingRadius:.075,pedestrianMeshScale:.245,eyeHeight:.208,
  strideMetres:.75,manualWalkMetresPerSecond:4.2,stepWalkMetresPerSecond:3.6,
  toTiles:metres=>metres/25};
const source=fs.readFileSync('game/js/walk.js','utf8');
const context=vm.createContext({WorldScale,Math,performance:{now:()=>0}});
vm.runInContext(source+'\nglobalThis.WalkCamera=WalkCamera;',context);
const create=vm.runInContext('WalkCamera.create',context);
const actorRadius=.4228793029416457*WorldScale.pedestrianMeshScale*.96*1.07;
const combined=WorldScale.walkingRadius+actorRadius+.01;

const spawnCamera=create();
const spawnWorld={walkable:()=>true,walkableDisc:()=>true,walkPropDisc:()=>true,
  vehicleAt:()=>false,onCarriageway:()=>false,onTrack:()=>false,frontage:()=>null,
  pedestrianAt:(x,y,r)=>Math.hypot(x-10,y-10)<r+actorRadius+.01};
assert(spawnCamera.start(spawnWorld,10,10,0),'safe pedestrian-aware spawn was not found');
const spawned=spawnCamera.pose;
assert(Math.hypot(spawned.x-10,spawned.y-10)>=combined-1e-8,'spawn overlapped a pedestrian');

const moveCamera=create(),walker={x:4,y:3.5};
const moveWorld={walkable:()=>true,walkableDisc:()=>true,walkPropDisc:()=>true,
  vehicleAt:()=>false,onCarriageway:()=>false,onTrack:()=>false,frontage:()=>null,
  pedestrianAt:(x,y,r)=>Math.hypot(x-walker.x,y-walker.y)<r+actorRadius+.01};
assert(moveCamera.start(moveWorld,4,4,0),'walk start failed');
moveCamera.manual(1);
for(let i=0;i<40;i++)moveCamera.update(.1,i*100);
const stopped=moveCamera.pose;
assert(stopped.blocked,'manual movement did not stop at the walker');
assert(Math.hypot(stopped.x-walker.x,stopped.y-walker.y)>=combined-1e-8,'camera penetrated pedestrian body');
assert.equal(stopped.x,4,'blocked movement shifted the camera sideways');
console.log('First-person pedestrian collision contracts passed:',{
  spawnGap:+Math.hypot(spawned.x-10,spawned.y-10).toFixed(3),
  requiredGap:+combined.toFixed(3),blocked:stopped.blocked,
  movementDistance:+Math.hypot(stopped.x-4,stopped.y-4).toFixed(3)
});
