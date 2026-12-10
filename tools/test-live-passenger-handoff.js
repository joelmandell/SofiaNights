#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../game/js');
const files=['util','data','geo','tramroutes','transit-routes-data','roads','signals-data','streets','live','rival','world','trams','drivers','occupancy'];
const code=files.map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n')+'\n'+fs.readFileSync(path.join(root,'render.js'),'utf8');
const prefix="let randomSeed=0x5f3759df;Math.random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};const window={},document={},SofiaActorAssets={appearance:()=>({})};const storage=new Map();const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};\n";
const check=`return (()=>{
const assert=(x,m)=>{if(!x)throw Error(m)};
const g=new Game(),R=Object.create(Renderer.prototype);g.nightFactor=()=>0;g.weather='clear';
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,pitch:0,pitchT:0,_ft:0,_fn:0,flashes:[],floats:[],birds:[],weatherParts:[],snow:0,wet:0,quality:1});
Trams.list=()=>[];R.walkable=()=>true;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];R.randomWalkTile=()=>({x:20,y:20});R.walkPoint=()=>({x:20,y:20});R.makePed=(x,y)=>({x,y,state:'walk',tx:x,ty:y,gone:false});
Drivers.build();Drivers.seed(0);Drivers.update(0,R);Drivers.updateBuses?.(0,R);
const path={id:'passenger-handoff',num:'84',kind:'bus',pts:[[15,15],[16,15]],cum:[0,1],len:1,stops:[{s:.12,x:15.12,y:15}],lights:[],returnPath:null};
const bus={id:'sim:bus:84:passenger-handoff',source:'sim',r:path,servicePath:path,s:.11,dir:1,v:1,wait:2,num:'84',kind:'bus',col:'#2f7a4f',bay:0,stop:-1,boarders:[],retired:false};
Drivers.buses.push(bus);Drivers.refreshVehicleIndex();const pose=Drivers.placeBus(bus);
const ped=R.makePed(pose.x+.02,pose.y+.02);Object.assign(ped,{tx:pose.x+.02,ty:pose.y+.02,state:'walk',gone:false,boarding:true,boardingVehicle:bus,boardingTarget:{tx:18,ty:18},boardT:1});R.peds=[ped];R.buildPedGrid();
const now=Date.now(),row={id:'bus:other-live-vehicle',kind:'bus',num:'84',routeId:'A84',lineKnown:true,x:pose.x+8,y:pose.y+8,bearing:90,observedAt:now,speed:5,stopped:false,source:'live'};
SofiaLive.HANDOFF_MS=0;SofiaLive.setClearance(()=>true);SofiaLive.apply({rows:[row],coverage:new Set(['bus']),feedAt:now},now);
assert(SofiaLive.list('bus',now).some(v=>v.id===row.id),'test live bus did not enter');
assert(!Drivers.visibleBuses.includes(bus),'same-service live bus failed to suppress simulated fallback');
R.update(.001);
assert(R.peds.includes(ped)&&!ped.gone,'handoff incorrectly removed passenger at the fallback door');assert(!ped.boarding&&!ped.boardingVehicle,'handoff did not cancel boarding from the suppressed vehicle');assert(ped.tx===18&&ped.ty===18,'handoff did not restore the passenger errand');assert(ped.clearanceVehicle===bus,'handoff lost bus-footprint clearance while cancelling');assert(!ped.gone&&R.peds.includes(ped),'cancelled passenger was removed');return {passengerRetained:R.peds.includes(ped),gone:ped.gone,boarding:ped.boarding,boardingVehicle:ped.boardingVehicle?.id||null,clearanceVehicle:ped.clearanceVehicle?.id||null,restoredTarget:[ped.tx,ped.ty],liveId:row.id,fallbackSuppressed:!Drivers.visibleBuses.includes(bus)};
})();`;
const result=new Function(prefix+code+'\n'+check)();
console.log('Live same-service passenger transition:',result);
if(result.gone||!result.passengerRetained)process.exitCode=2;
