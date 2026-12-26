'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['util','ride','walk'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const bus={id:'b',kind:'bus',num:'42',r:{id:'r',stops:[{x:5,y:5,s:2},{x:5,y:4,s:3}]},x:5,y:5,ux:0,uy:-1,dir:1,s:1,stop:-1};
const tram={id:'t',num:'7',x:5,y:5,dx:1,dy:0};
const {api,w}=new Function('window','Drivers','Trams',code+';return {api:SofiaRide,w:WalkCamera.create()}')({},{visibleBuses:[bus],placeBus:a=>a},{list:()=>[tram]});
let blocked=false;
const world={walkable:()=>true,vehicleAt:()=>blocked,boardable:api.near,rideVehicle:api.vehicle,exitPoint:api.exitPoint};
assert(w.start(world,5.4,5));
assert(w.board('b')&&w.waiting);
assert(w.board('b')&&!w.waiting);
assert(w.board('b'));
Object.assign(bus,{s:2,stop:0,wait:.3});
const before=JSON.stringify(bus);
w.update(.05);
assert.equal(w.ride.id,'b');
w.manual(1);w.steps(3);assert(w.requestStop());w.update(.05);
assert.equal(w.pose.pending,0);assert(w.ride);
assert.equal(JSON.stringify(bus),before);
Object.assign(bus,{s:2.5,y:4.5,wait:0});
w.update(.05);assert.equal(w.pose.y,4.5);
blocked=true;
Object.assign(bus,{s:3,y:4,wait:3,stop:1});
w.update(.05);assert.equal(w.takeRideMessage(),'unsafe');
w.update(.05);assert.equal(w.takeRideMessage(),'');
blocked=false;w.update(.05);assert(!w.ride);assert.equal(w.takeRideMessage(),'arrived');
bus.retired=true;tram.stopped=true;
assert(!w.boardable);
tram.at='platform';assert(w.board('t'));
tram.source='stale';w.update(.05);assert(!w.ride);
assert.equal(w.takeRideMessage(),'ended');
tram.source='live';assert(!api.sample(tram,'tram').stop);
tram.atPlatform=true;assert(api.sample(tram,'tram').stop);
w.stop();assert(!w.boardable);
assert.equal(api.near(5.4,5,null,()=>false),null);
const platform=api.sample(tram,'tram');
assert.equal(api.exitPoint(platform,()=>true,()=>false),null);
assert(!api.sample({...tram,transitionBlocked:true},'tram'));
assert(!api.sample({...tram,platformIndex:2,waitReason:'crossing'},'tram',true).stop);
assert(api.sample({...tram,platformIndex:2},'tram',true).stop);

// A route can reverse. Select the nearest stop ahead in that direction,
// never a similarly named stop behind the passenger.
const route={id:'fixture',stops:[{s:1,n:'НДК'},{s:3,n:'ПЛ. ГАРИБАЛДИ'},{s:5,n:'УЛ. ПИРОТСКА'}]};
const service={id:'fixture',x:1,y:2,ux:0,uy:1,r:route,dir:-1,s:5,wait:2,stop:2};
const info=api.sample(service,'bus');
assert.equal(info.currentStop,'УЛ. ПИРОТСКА');
assert.equal(info.nextStop,'ПЛ. ГАРИБАЛДИ');
assert.equal(info.currentStopEn,'Pirotska Street');
assert.equal(info.nextStopEn,'Garibaldi Square');
assert.equal(api.sample({...service,s:.5,wait:0},'bus').nextStop,null);
assert.equal(api.sample({...service,source:'live'},'bus').announcement,null);
const played=[];
const pa=new Function('Audio',code+';return RideAnnouncements;')(class{
 constructor(url){this.url=url;}
 play(){played.push(this);return Promise.resolve();}
 pause(){this.paused=true;}
});
const trip={...info,stop:null,visits:0};
pa.update(info,'en');assert.equal(played.length,0);
pa.update(trip,'en');pa.update(trip,'en');
assert.equal(played.length,1);assert.match(played[0].url,/bg-/);
pa.setVolume(0);assert.equal(played[0].volume,0);
played[0].onended();assert.match(played[1].url,/en-/);
assert.equal(played[1].volume,0);
pa.update(trip,'en',50);assert.equal(played[1].volume,.325);assert.equal(played.length,2);
pa.update(null,'en');assert(played[1].paused);
pa.update(trip,'bg');played[2].onended();assert.equal(played.length,3);
pa.update({...trip,visits:1},'en');
const late=played[3].onended;
pa.stop();late();assert.equal(played.length,4);

const outside={id:'outer-trip',x:-8,y:4,dx:1,dy:0,kind:'bus',num:'42',stopped:true,
  platformIndex:1,at:'НДК',nextPlatform:{n:'ПЛ. ГАРИБАЛДИ'}};
const outerInfo=api.sample(outside,'bus',true);
assert.equal(outerInfo.nextStopEn,'Garibaldi Square');
assert.equal(outerInfo.announcement,info.announcement);
assert.equal(outerInfo.currentStop,'НДК');
assert.equal(api.sample({...outside,waitReason:'crossing'},'bus',true).stop,null);
const terminalWalk=new Function('window',code+';return WalkCamera.create()')({});
const initialOuter=api.sample(outside,'bus',true);
const lastOuter=api.sample({...outside,terminal:true,platformIndex:4,at:'Last',nextPlatform:null},'bus',true);
assert(terminalWalk.start({...world,boardable:()=>initialOuter,rideVehicle:()=>lastOuter},5.4,5));
assert(terminalWalk.board(outside.id));
terminalWalk.update(.05);
assert(!terminalWalk.ride&&terminalWalk.takeRideMessage()==='arrived');

const guarded=new Function('window',code+';return WalkCamera.create()')({});
let open=false;
assert(guarded.start({...world,boardable:()=>initialOuter,rideVehicle:()=>({...initialOuter,x:initialOuter.x+.05}),
  ridePathClear:()=>open},initialOuter.x,initialOuter.y+.4));
assert(!guarded.board(outside.id)&&!guarded.ride);
assert.equal(guarded.takeRideMessage(),'blocked');
open=true;
assert(guarded.board(outside.id));
open=false;
guarded.update(.05);
assert(!guarded.ride&&guarded.takeRideMessage()==='blocked');
assert.equal(guarded.pose.x,initialOuter.x);
