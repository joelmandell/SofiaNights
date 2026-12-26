#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{t:.5,dir:1},legacyTram:false,_pg:null,_citizenSerial:0});
R.randomWalkTile=()=>({});R.walkPoint=()=>({x:1,y:1});R.walkable=()=>true;R.nearPeds=()=>[];R.pedRoute=()=>[{x:2,y:2}];
const residents=Array.from({length:Citizens.LIMIT},(_,i)=>R.makePed(10+i*.1,10));R.peds=[...residents];
const queues=g.buildings.map(b=>[b,b.queue?.length||0]);const identity=residents.map(p=>[p.citizenId,p.seed,p.citizenSlot]);assert(identity.length===residents.length&&identity.every(Boolean),'representative fixture did not receive IDs');
for(const p of residents){assert(R.beginBoarding(p,10,10)===false,'direct beginBoarding accepted a citizen');assert(!p.boarding&&!p.boardingVehicle&&!p.gone,'rejected citizen boarding changed lifecycle state');}
const stop={s:1,x:10,y:10},end={s:2,x:11,y:10},bus={id:'local',num:'1',kind:'bus',dir:1,s:1,
  stop:0,stopProfileSpeed:0,wait:2,doorOpen:1,r:{id:'out',stops:[stop,end]}};
assert(Drivers.__busDoors(bus,{x:10,y:10},R)===0,'bus doors selected a representative');assert(bus.boarders===null,'empty bus left stale boarder list');
R.legacyTram=true;R.tramX=()=>49.5;R.tramSpan=()=>[40,56];
for(const p of residents){p.x=49.5;p.y=TRAM_V+.6;p.gone=false;p.boarding=false;}
assert(!R.tramDoors,'legacy tram retained a second passenger exchange');
assert(residents.every((p,i)=>!p.boarding&&!p.gone&&p.citizenId===identity[i][0]&&p.citizenSlot===identity[i][2]),'tram stop removed or reassigned representative identity');
assert(residents.every(p=>R.peds.includes(p)),'resident list leaked or dropped a representative');assert(queues.every(([b,n])=>(b.queue?.length||0)===n),'boarding attempt leaked a resident into a building queue');
const nonresident=R.makePed(10,10.4);assert(nonresident.citizenSlot===undefined,'representative limit not bounded');
R.peds=[nonresident];
assert(!Drivers.__busDoors(bus,{x:10,y:10},R)&&!nonresident.boarding,'bus selected a passing pedestrian');
nonresident.transitLeg='waiting';
nonresident.transitPlan={vehicleId:bus.id,runId:bus.r.id,dir:1,kind:'bus',routeNum:'1',
  boardStop:stop,destinationStop:end,errandTarget:{x:nonresident.tx,y:nonresident.ty}};
assert(Drivers.__busDoors(bus,{x:10,y:10},R)===1,'ordinary pedestrian bus boarding was disabled');
assert(nonresident.boarding===true,'ordinary pedestrian lifecycle changed');
assert(residents.every((p,i)=>p.citizenId===identity[i][0]&&p.seed===identity[i][1]&&p.citizenSlot===identity[i][2]),'ordinary boarding altered resident stable IDs');
return {representatives:residents.length,directBusBoardingBlocked:true,legacyBusDoorSelectionBlocked:true,legacyTramDoorSelectionBlocked:true,stableIDsRetained:true,representativesRetainedInPedList:true,ordinaryPedestrianBoardingRetained:true,queueLengthsUnchanged:true};
`;
console.log('Citizen transit identity trial:',new Function(prefix+code+'\n'+check)());
