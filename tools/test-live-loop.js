'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const context=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date});
vm.runInContext(source+'\nglobalThis.liveTrial=SofiaLive;',context);
const L=context.liveTrial;
const loop={pts:[[10,10],[14,10],[14,14],[10,14],[10,10]],cum:[0,4,8,12,16],len:16};
const lookup=L.routePaths;
L.routePaths=()=>[loop];
const start=Date.parse('2026-12-17T23:59:55+02:00');
for(const [kind,reverse] of [['bus',false],['trolleybus',false],['tram',false],['tram',true]]){
 const id=kind+':'+reverse;
 const fix=(x,y,bearing)=>({kind,id,num:'12',routeId:'loop',tripId:'overnight',lineKnown:true,
   source:'live',x,y,bearing,speed:5,stopped:false});
 const a=reverse?fix(11,10,270):fix(10,11,0),b=reverse?fix(10,11,180):fix(11,10,90);
 for(const [row,time] of [[a,start],[b,start+10000]]){
   L.apply({rows:[{...row,observedAt:time}],feedAt:time,coverage:new Set([kind])},time);
 }
 const track=L.tracks.get(id);
 assert.equal(track.matchState,'matched',id);
 assert.equal(track.motion.distance,2);
 const delayed={...a,observedAt:start+5000};
 L.apply({rows:[delayed],feedAt:start+11000,coverage:new Set([kind])},start+11000);
 assert.equal(L.tracks.get(id).row.observedAt,start+10000,'late frame rewound the trip');
 for(let i=0;i<=100;i++){
   const p=L.sample(track,track.start+track.duration*i/100);
   const d=(reverse?-1:1)*(i/50-1);
   assert(Math.abs(p.x-10-Math.max(0,d))<1e-6&&Math.abs(p.y-10-Math.max(0,-d))<1e-6,id+' cut corner');
   assert(Math.abs(p.wheelDistance-i/50)<1e-6);
   if(i===50)assert(Math.abs(p.bearing-(reverse?225:45))<1e-6);
 }
 assert.equal(L.sample(track,track.start+2*track.duration).wheelDistance,2);
}
const before={kind:'bus',x:10,y:11,bearing:0},after={kind:'bus',x:11,y:10,bearing:90};
assert.equal(L.match({...after,bearing:null},{...before,bearing:null}),null);
L.routePaths=()=>[{...loop,pts:[...loop.pts.slice(0,-1),[10,10.01]],len:15.99,cum:[0,4,8,12,15.99]}];
assert.equal(L.match(before,after),null,'nearby open endpoints are not a loop');
console.log('Closed-route playback through midnight passed');

// Exercise the actual bundled circular bus shape, including its route lookup.
const harness=require('./traffic-fixture-harness');
context.SOFIA_BUS=new Function(harness.prefix+harness.code+';return SOFIA_BUS;')();
const service={kind:'bus',num:'200',lineKnown:true,routeId:'fixture:200'};
L.routePaths=lookup;
const route=L.routePaths(service).find(p=>L.closedPath(p));
assert(route);
const fixAt=s=>({...service,...L.point(route,s,1)});
const motion=L.match(fixAt(route.len-.7),fixAt(.7));
assert(motion&&Math.abs(motion.distance-1.4)<1e-6);
assert.equal(motion.dir,1);
const mid=L.point(motion.path,(motion.a+motion.b)/2,1);
assert(Math.hypot(mid.x-route.pts[0][0],mid.y-route.pts[0][1])<1e-6);
