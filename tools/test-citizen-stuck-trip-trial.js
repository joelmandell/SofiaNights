#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,m)=>{if(!x)throw Error(m)};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,flashes:[]});
Drivers.build();Drivers.seed(0);Drivers.update(0,R);Trams.fit(0,GRID);
for(let i=0;i<Citizens.LIMIT;i++){const tile=R.randomWalkTile(),start=R.walkPoint(tile),p=R.makePed(start.x,start.y);R.peds.push(p);}
const p=R.peds.find(x=>x.citizenSlot===0);R.syncCitizenRoutine(p);assert(p.state==='walk'&&p.routineBuilding&&p.dest===p.routineBuilding,'fixture must start a real assigned trip');
const failedTarget=p.routineBuildingKey,oldRevision=g.roadRevision;p.routineTripElapsed=Citizens.MAX_TRIP_SECONDS;R.onCarriageway=()=>false;R.onTrack=()=>false;
assert(R.syncCitizenRoutine(p),'timeout should handle the failed journey');assert(p.state==='routineWait'&&!p.routineBuilding&&!p.dest,'expired path should release its target');assert(p.routineSkipTargetKey===failedTarget,'failed destination should be remembered for this schedule');
Citizens.snapshotLocks(g,R.peds);assert(!g.citizenLocks.has(p.citizenSlot),'expired unreachable journey must release its capacity slot');
assert(R.syncCitizenRoutine(p)&&p.state==='routineWait','same unreachable target must not be retried every frame');
g.roadRevision=oldRevision+1;assert(R.syncCitizenRoutine(p)&&p.state==='walk'&&p.routineBuildingKey===failedTarget,'road revision should permit retry after topology change');
const q=R.peds.find(x=>x.citizenSlot===1);R.syncCitizenRoutine(q);q.routineTripElapsed=Citizens.MAX_TRIP_SECONDS; q.crossingJunction=true;
R.syncCitizenRoutine(q);assert(q.state==='walk'&&q.routineBuilding&&q.dest===q.routineBuilding,'active junction occupant must retain its trip rather than expire');
return {failedTarget,limitSeconds:Citizens.MAX_TRIP_SECONDS, releasedSlot:p.citizenSlot,retryAfterRoadRevision:true,crossingTripPreserved:true};
`;
console.log(JSON.stringify(new Function(prefix+code+'\n'+check)(),null,2));
