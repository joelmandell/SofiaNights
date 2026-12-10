#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};const time=(day,f)=>(day+f-.665)*Citizens.DAY_SECONDS;
const g=new Game(),one=g.buildings.find(b=>b.type==='kiosk');assert(one,'no kiosk fixture');for(const b of [...g.buildings])if(b!==one)g.demolish(b);
g.t=time(1,.35);const assignments=()=>Array.from({length:Citizens.LIMIT},(_,i)=>Citizens.plan(g,i));
let plans=assignments();assert(Citizens.capacity(one)===1&&plans.filter(p=>p.target===one).length===1&&plans.filter(p=>!p.target).length===3,'one-slot destination overfilled');
const winners=[];for(let day=1;day<=4;day++){g.t=time(day,.35);const a=assignments();assert(a.filter(p=>p.target).length===1,'daily capacity exceeded');winners.push(a.findIndex(p=>p.target));}
assert(new Set(winners).size===4,'scarce destination priority did not rotate across days');g.t=time(1,.35);
const R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});R.randomWalkTile=()=>({});R.walkPoint=()=>({x:1,y:1});R.walkable=()=>true;R.onCarriageway=()=>false;R.onTrack=()=>false;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];
const actors=Array.from({length:Citizens.LIMIT},()=>R.makePed(2,2));R.peds=actors;Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);
assert(actors.filter(p=>p.dest===one).length===1&&actors.filter(p=>p.state==='routineWait').length===3,'representatives did not wait when destination full');
const holder=actors.find(p=>p.dest===one);holder.crossingJunction={x:2,y:2};g.t=time(2,.35);Citizens.snapshotLocks(g,actors);Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);
plans=assignments();assert(plans.filter(q=>q.target===one).length===1&&Citizens.plan(g,holder.citizenSlot).target===one&&holder.dest===one,'in-flight representative lost its reserved capacity');
holder.crossingJunction=null;Citizens.snapshotLocks(g,actors);Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);assert(Citizens.plan(g,holder.citizenSlot).target===one,'released crossing abandoned its active safe journey');
g.t=time(1,.35);Citizens.snapshotLocks(g,actors);Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);

let placed=null;for(let y=0;y<GRID&&!placed;y++)for(let x=0;x<GRID;x++){if(g.canPlace('kiosk',x,y,true)===true){const q=g.place('kiosk',x,y,true,true);if(q.ok){placed=q.b;break;}}}
assert(placed&&placed.state==='build','no construction fixture');Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);assert(actors.filter(p=>p.dest).length===1,'unfinished destination accepted');
g.endTurn();Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);assert(placed.state!=='build'&&actors.filter(p=>p.dest).length===2,'capacity increase failed to reassign waiters');
const revisionBeforeMove=g.citizenRevision;let moved=false;for(let y=0;y<GRID&&!moved;y++)for(let x=0;x<GRID;x++){if(x===placed.x&&y===placed.y)continue;if(g.canMoveTo(placed,x,y)===true){moved=g.moveBuilding(placed,x,y).ok;break;}}
assert(moved&&g.citizenRevision>revisionBeforeMove,'real building movement failed to invalidate capacity');Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);assert(actors.every(p=>p.routineRevision===g.citizenRevision)&&actors.filter(p=>p.dest).length===2,'building move left a stale allocation');

const removed=one;g.demolish(removed);Citizens.snapshotLocks(g,actors);for(const p of actors)R.syncCitizenRoutine(p);const counts=new Map();for(const p of actors)if(p.dest){assert(g.buildings.includes(p.dest)&&p.dest.state!=='build','journey retained a removed or unfinished destination');counts.set(p.dest,(counts.get(p.dest)||0)+1);}assert(actors.every(p=>p.dest!==removed)&&[...counts].every(([b,n])=>n<=Citizens.capacity(b))&&actors.some(p=>p.state==='routineWait'),'demolished destination was not safely replanned without overbooking');
const waiter=actors.find(p=>p.state==='routineWait');R.updatePed(waiter,.02);const record=g.citizenRecords.find(q=>q[0]===waiter.citizenSlot);assert(record&&record[3]===null&&record[4]===2,'waiting state not captured');

const RR=Object.create(Renderer.prototype);Object.assign(RR,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});RR.walkable=()=>true;RR.nearPeds=()=>[];RR.pedRoute=R.pedRoute;Drivers.update(0,RR);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__pauseAdmission();Drivers.__indexVehicles();
let hazard=null;for(const seg of StreetGeometry.nearby(40,40,60,60)){if(!StreetGeometry.motorRoad(seg.r))continue;const x=(seg.a[0]+seg.b[0])/2,y=(seg.a[1]+seg.b[1])/2;if(x>=0&&y>=0&&x<GRID&&y<GRID&&RR.onCarriageway(x,y)&&!RR.onTrack(x,y)){hazard={x,y};break;}}
assert(hazard,'no real road for waiting recovery');const stranded={...waiter,...hazard,path:null,crossingJunction:null,crossingEmergencyId:null,routineTime:null,ph:0,fx:1,fy:0};RR.peds=[stranded];let occupied=false,safe=false;
for(let i=0;i<1000;i++){RR.updatePed(stranded,.02);if(stranded.crossingEmergencyId)occupied=true;if(occupied&&!stranded.crossingEmergencyId&&!RR.onCarriageway(stranded.x,stranded.y)&&!RR.onTrack(stranded.x,stranded.y)){safe=true;break;}}
assert(occupied&&safe&&stranded.state==='routineWait','full-destination waiter failed protected road clearance');
const before=JSON.stringify({res:g.res,pop:g.pop,turn:g.turn,road:Array.from(g.road),buildings:g.buildings.map(b=>[b.type,b.x,b.y,b.state,b.taxAcc])});for(let i=0;i<100;i++)assignments();g.save();const save=JSON.parse(localStorage.getItem(SAVE_KEY));assert(save.citizens.v===3&&save.citizens.r.some(row=>row[4]===2),'waiting/dormant record version missing');
const legacy=JSON.parse(JSON.stringify(save)),legacyDoor=R.doorOf(placed);legacy.citizens={v:1,r:Array.from({length:Citizens.LIMIT},(_,i)=>[i,'work',Citizens.period(g.t,i).key,Citizens.key(placed),1,legacyDoor.x,legacyDoor.y])};localStorage.setItem(SAVE_KEY,JSON.stringify(legacy));
const legacyGame=new Game();assert(legacyGame.load(),'overbooked v1 fixture failed to load');const RL=Object.create(Renderer.prototype);Object.assign(RL,{g:legacyGame,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});RL.randomWalkTile=R.randomWalkTile;RL.walkPoint=R.walkPoint;RL.walkable=()=>true;RL.onCarriageway=()=>false;RL.onTrack=()=>false;
const legacyActors=Array.from({length:Citizens.LIMIT},()=>RL.makePed(2,2));assert(legacyActors.filter(p=>p.state==='inside').length<=1,'overbooked v1 save restored excess occupants');for(const p of legacyActors)RL.syncCitizenRoutine(p);assert(legacyActors.filter(p=>p.dest).length===1&&legacyActors.filter(p=>p.state==='routineWait').length===3,'overbooked v1 save did not reallocate safely');
localStorage.setItem(SAVE_KEY,JSON.stringify(save));
const loaded=new Game();assert(loaded.load(),'waiting save failed');const R2=Object.create(Renderer.prototype);Object.assign(R2,{g:loaded,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});R2.randomWalkTile=R.randomWalkTile;R2.walkPoint=R.walkPoint;R2.walkable=()=>true;R2.onCarriageway=()=>false;R2.onTrack=()=>false;const restored=Array.from({length:Citizens.LIMIT},()=>R2.makePed(2,2))[waiter.citizenSlot];R2.syncCitizenRoutine(restored);assert(restored.citizenId===waiter.citizenId&&restored.state==='routineWait','waiting identity or state did not roundtrip');
const after=JSON.stringify({res:g.res,pop:g.pop,turn:g.turn,road:Array.from(g.road),buildings:g.buildings.map(b=>[b.type,b.x,b.y,b.state,b.taxAcc])});assert(before===after,'capacity planning changed economy or world');
const chosen=assignments().findIndex(q=>q.target),oldTarget=Citizens.plan(g,chosen).target;g.save();assert(g.load(),'same-instance reload failed');const current=Citizens.plan(g,chosen).target;assert(current===null||(current!==oldTarget&&g.buildings.includes(current)),'allocation cache retained a building from before reload');
return {initialAssigned:1,initialWaiting:3,priorityRotation:winners,opened:2,afterRemoval:1,waitingRoundtrip:true,roadWaitRecovered:true,inFlightCapacityRetained:true,reloadCacheFresh:true,overbookedLegacyReallocated:true,otherBuildingMoveInvalidated:true,economyUnchanged:true};
`;
console.log('Citizen capacity trial:',new Function(prefix+code+'\n'+check)());
