#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const files=['util','data','geo','tramroutes','transit-routes-data','roads','signals-data','streets','live','rival','world','trams','drivers','render','occupancy'];
const code=files.map(n=>fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const prefix="let randomSeed=0x5f3759df;Math.random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};const window={},document={};const storage=new Map();const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};\n";
const check=`return (()=>{
const assert=(x,m)=>{if(!x)throw Error(m);};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.build();Drivers.seed(0);Drivers.update(0,R);Trams.fit(1,1);R.walkable=()=>true;R.onTrack=()=>false;R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];
SofiaLive.HANDOFF_MS=0;const occupancy=SofiaLiveOccupancy.create({SofiaLive,Drivers,Renderer:R,Trams,VehicleGeometry});SofiaLive.setClearance((pose,prev)=>occupancy(pose,prev));
const path={id:'boarding-handoff-fixture',num:'84',kind:'bus',pts:[[15,15],[16,15]],cum:[0,1],len:1,stops:[{s:.11,x:15.11,y:15},{s:.85,x:15.85,y:15}],lights:[],returnPath:null};
const bus={id:'sim:bus:84:boarding-handoff-fixture',source:'sim',r:path,servicePath:path,s:.11,dir:1,v:1,wait:2,num:'84',kind:'bus',col:'#2f7a4f',bay:0,stop:0,stopProfileSpeed:0,doorOpen:1,boarders:null,retired:false};
Drivers.buses.push(bus);Drivers.refreshVehicleIndex();const pose=Drivers.placeBus(bus);
const ped=R.makePed(pose.x+.02,pose.y+.02);Object.assign(ped,{tx:17,ty:17,state:'walk',boarding:false,gone:false});R.peds.push(ped);R.buildPedGrid();
ped.transitLeg='waiting';
ped.transitPlan={vehicleId:bus.id,runId:path.id,routeNum:'84',kind:'bus',dir:1,
  boardStop:path.stops[0],destinationStop:path.stops[1],errandTarget:{x:17,y:17}};
assert(R.beginBoarding(ped,pose.x+.03,pose.y+.03,bus),'real Renderer did not establish the bus boarding claim');bus.boarders=[ped];
const at=Date.now(),row={id:'bus:boarding-live',kind:'bus',num:'84',routeId:'A84',lineKnown:true,x:pose.x+.02,y:pose.y+.02,bearing:90,observedAt:at,speed:5,stopped:false,source:'live'};
SofiaLive.stage({rows:[row],coverage:new Set(['bus']),feedAt:at},at);
assert(SofiaLive.pendingSnapshot&&!SofiaLive.list('bus',at).some(v=>v.id===row.id),'live bus was admitted over an active boarding pedestrian');Trams.update(0);
assert(SofiaLive.tracks.get(row.id)?.pending&&!SofiaLive.list('bus',at).some(v=>v.id===row.id),'transport boundary did not preserve blocked live bus as pending');
assert(ped.boarding&&ped.boardingVehicle===bus,'blocked live observation changed passenger ownership');
ped.gone=true;R.peds=[];R.buildPedGrid();Drivers.refreshVehicleIndex();
const retryAt=at+1,retry={...row,observedAt:retryAt};SofiaLive.stage({rows:[retry],coverage:new Set(['bus']),feedAt:retryAt},retryAt);Trams.update(0);
const accepted=SofiaLive.list('bus',retryAt).find(v=>v.id===row.id);
assert(accepted&&Math.hypot(accepted.x-row.x,accepted.y-row.y)<1e-8,'cleared boarding corridor did not admit the next fresh bus observation');
assert(ped.boardingVehicle===bus,'live admission rewrote the departed rider’s prior bus identity');
return {activeBoardingBlocksAdmission:true,blockedRowRemainsPending:true,passengerOwnershipPreserved:true,clearedCorridorRetries:true,reportedPoseUnchanged:true};
})()`;
console.log('Real-module live bus boarding check:',new Function(prefix+code+'\n'+check)());
