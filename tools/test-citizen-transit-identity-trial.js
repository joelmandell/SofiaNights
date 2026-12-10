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
const bus={x:10,y:10};assert(Drivers.__busDoors(bus,{x:10,y:10},R)===0,'bus doors selected a representative');assert(bus.boarders===null,'empty bus left stale boarder list');
R.legacyTram=true;R.tramX=()=>49.5;R.tramSpan=()=>[40,56];
for(const p of residents){p.x=49.5;p.y=TRAM_V+.6;p.gone=false;p.boarding=false;}
R.tramDoors();
assert(residents.every((p,i)=>!p.boarding&&!p.gone&&p.citizenId===identity[i][0]&&p.citizenSlot===identity[i][2]),'tram stop removed or reassigned representative identity');
assert(residents.every(p=>R.peds.includes(p)),'resident list leaked or dropped a representative');assert(queues.every(([b,n])=>(b.queue?.length||0)===n),'boarding attempt leaked a resident into a building queue');
const nonresident=R.makePed(10,10);assert(nonresident.citizenSlot===undefined,'representative limit not bounded');
assert(Drivers.__busDoors({x:10,y:10},{x:10,y:10},Object.assign(R,{peds:[nonresident]}))===1,'ordinary pedestrian bus boarding was disabled');
assert(nonresident.boarding===true,'ordinary pedestrian lifecycle changed');
assert(residents.every((p,i)=>p.citizenId===identity[i][0]&&p.seed===identity[i][1]&&p.citizenSlot===identity[i][2]),'ordinary boarding altered resident stable IDs');
return {representatives:residents.length,directBusBoardingBlocked:true,legacyBusDoorSelectionBlocked:true,legacyTramDoorSelectionBlocked:true,stableIDsRetained:true,representativesRetainedInPedList:true,ordinaryPedestrianBoardingRetained:true,queueLengthsUnchanged:true};
`;
console.log('Citizen transit identity trial:',new Function(prefix+code+'\n'+check)());
