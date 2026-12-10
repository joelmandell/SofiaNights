#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,m)=>{if(!x)throw Error(m)};
function run(kind,framesPerTurn,totalFrames){
 const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,flashes:[]});
 Drivers.build();Drivers.seed(0);Drivers.update(0,R);Trams.fit(0,GRID);
 for(let i=0;i<Citizens.LIMIT;i++){const tile=R.randomWalkTile(),start=R.walkPoint(tile),p=R.makePed(start.x,start.y);R.peds.push(p);}
 for(const p of R.peds)R.syncCitizenRoutine(p);
 const start=R.peds.map(p=>({x:p.x,y:p.y})),history=[];let completed=0,redirects=0,deferrals=0,switchesWhileWalking=0,maxStep=0,overbookFrames=0;const arrivalSlots=new Set();let last=new Map(R.peds.map(p=>[p.citizenId,p.routineBuildingKey]));
 const dt=.05;
 for(let frame=0;frame<totalFrames;frame++){
  if(frame>0&&frame%framesPerTurn===0){g.endTurn();}
  R.networkTrams=Trams.list();Citizens.snapshotLocks(g,R.peds);R.buildPedGrid();Drivers.update(dt,R);
  for(const p of R.peds){const before=p.state,oldKey=p.routineBuildingKey,oldDeferred=!!p.routineDeferred,x=p.x,y=p.y;R.updatePed(p,dt);maxStep=Math.max(maxStep,Math.hypot(p.x-x,p.y-y));if(before!=='inside'&&p.state==='inside'&&p.routineAtKey){completed++;arrivalSlots.add(p.citizenSlot);}if(p.routineDeferred&&!oldDeferred)deferrals++;if(before==='walk'&&p.state==='walk'&&oldKey&&p.routineBuildingKey!==oldKey)switchesWhileWalking++;const key=p.routineBuildingKey;if(key&&last.get(p.citizenId)!==key){redirects++;last.set(p.citizenId,key);}}
  const activeCounts=new Map();for(const p of R.peds)if(p.routineBuilding&&(p.state==='walk'||p.state==='inside')&&p.dest===p.routineBuilding)activeCounts.set(p.routineBuilding,(activeCounts.get(p.routineBuilding)||0)+1);if([...activeCounts].some(([b,n])=>n>Citizens.capacity(b)))overbookFrames++;
  R.separatePeds(dt);
  if(frame%100===0)history.push({frame,turn:g.turn,t:g.t,residents:R.peds.map(p=>({id:p.citizenId,state:p.state,activity:p.routineActivity,phase:p.routinePhase,target:p.routineBuildingKey,x:p.x,y:p.y,elapsed:p.routineTripElapsed||0}))});
 }
 return {kind,turn:g.turn,t:g.t,completed,arrivalSlots:[...arrivalSlots].sort(),redirects,deferrals,switchesWhileWalking,maxStep,overbookFrames,start,final:R.peds.map(p=>({id:p.citizenId,state:p.state,activity:p.routineActivity,target:p.routineBuildingKey,x:p.x,y:p.y})),history};
}
const normal=run('normal',160,1600),rapid=run('rapid',10,1600);
for(const result of [normal,rapid]){assert(result.arrivalSlots.length===Citizens.LIMIT,result.kind+' cadence failed to deliver every representative to an actual entrance');assert(result.switchesWhileWalking===0,result.kind+' cadence retargeted a valid active trip');assert(result.overbookFrames===0,result.kind+' cadence exceeded representative destination capacity');assert(result.maxStep<.04,result.kind+' cadence produced an unbounded movement step');}
assert(rapid.deferrals>0&&rapid.completed>Citizens.LIMIT,'rapid turns did not exercise delayed schedule activities');
return {normal,rapid};
`;
const out=new Function(prefix+code+'\n'+check)();console.log(JSON.stringify({normal:{turn:out.normal.turn,t:out.normal.t,completed:out.normal.completed,arrivalSlots:out.normal.arrivalSlots,redirects:out.normal.redirects,deferrals:out.normal.deferrals,switchesWhileWalking:out.normal.switchesWhileWalking,maxStep:out.normal.maxStep,overbookFrames:out.normal.overbookFrames,final:out.normal.final},rapid:{turn:out.rapid.turn,t:out.rapid.t,completed:out.rapid.completed,arrivalSlots:out.rapid.arrivalSlots,redirects:out.rapid.redirects,deferrals:out.rapid.deferrals,switchesWhileWalking:out.rapid.switchesWhileWalking,maxStep:out.rapid.maxStep,overbookFrames:out.rapid.overbookFrames,final:out.rapid.final}},null,2));
