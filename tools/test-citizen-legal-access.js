#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,m)=>{if(!x)throw Error(m)};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
const at=(day,f)=>(day+f-.665)*Citizens.DAY_SECONDS;
const records=[];
for(const fraction of [.1,.35,.55,.65,.78,.87,.94]){
 g.t=at(1,fraction);
 for(let slot=0;slot<Citizens.LIMIT;slot++){
  const plan=Citizens.plan(g,slot);if(!plan?.target)continue;
  const door=R.doorOf(plan.target),walkable=R.walkable(door.x,door.y),carriage=R.onCarriageway(door.x,door.y),track=R.onTrack(door.x,door.y);
  assert(walkable,'selected destination door is occupied/blocked');
  let start=null,path=[];
  for(let radius=.4;radius<=3&&!start;radius+=.2)for(let a=0;a<32;a++){
   const x=door.x+Math.cos(a*Math.PI/16)*radius,y=door.y+Math.sin(a*Math.PI/16)*radius;
   if(!R.walkableDisc(x,y,.10)||R.onCarriageway(x,y)||R.onTrack(x,y))continue;
   const candidate={x,y};const route=R.pedRoute(candidate,door.x,door.y);
   if(route.length){start=candidate;path=route;break;}
  }
  assert(start,'no source-safe route to selected destination '+plan.target.type+' at '+door.x+','+door.y);
  records.push({slot,activity:plan.activity,target:plan.target.type,door:{walkable,carriage,track},routeWaypoints:path.length});
 }
}
assert(records.length>0,'no routine destinations checked');
g.t=at(1,.35);const spawned=[];
for(let i=0;i<Citizens.LIMIT;i++){const tile=R.randomWalkTile(),start=R.walkPoint(tile),p=R.makePed(start.x,start.y);R.peds.push(p);assert(R.syncCitizenRoutine(p),'routine adapter did not assign a legal initial target');const route=R.pedRoute(p,p.tx,p.ty);assert(route.length,'actual spawned resident has no occupancy-grid path to assigned entrance');spawned.push({id:p.citizenId,target:p.dest.type,waypoints:route.length,start:{x:p.x,y:p.y}});}
assert(new Set(spawned.map(p=>p.id)).size===Citizens.LIMIT,'spawned resident IDs duplicated');
return {checks:records.length,allDoorTilesWalkable:true,allRoutesFound:true,spawnedResidents:spawned,examples:records.slice(0,8)};
`;
console.log('Citizen real geometry access trial:',new Function(prefix+code+'\n'+check)());
