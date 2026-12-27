'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const prev=find(589505827),first=find(511717872),link=find(505244612,'reverse'),exit=find(1198097542),turn=find(296467040),through=find(1198097543);
const start=(id,kind,lane,v,s,route)=>({id:'car:'+id,e:first,kind,next:link,prev,routeEdges:route.slice(),goal:route.at(-1).b,lane,off:g.laneOffset(first,lane,kind).off,
 prevOff:g.laneOffset(prev,lane,kind).off,s,speed:0,v,chosen:true,seed:1,choice:0,stuck:0,distance:0,junctions:new Set()});

// Seed 1. The van turned from Maria Luiza across the tracks, then
// waited at Lomska for its own follower's claim. The trailer kept
// that claim because it had no space to clear the .37-tile link.
const trains=Trams.__fleet(),tram=trains.find(t=>t.id==='tram:sim:TM34:0:0');
trains.splice(0,Infinity,tram);
let nearest=Infinity,at,dir;
for(const sign of [-1,1])for(let s=0;s<tram.path.len;s+=.01){
 const p=Trams.__pointAt(tram.path,s,sign),d=Math.hypot(p.x-24.612567258790037,p.y-30.149388390539382);
 if(p.dy*sign>.7&&d<nearest){nearest=d;at=s;dir=sign;}
}
assert(nearest<.01);
let steps=0,cases=0;
const kinds=['van','sedan','police','taxi','hatch','semi'];
function run(left,right,la,lb,reverse,delay){
 const va=.631897,vb=.6209958477271721,lead=VehicleGeometry.size(left).l,tail=VehicleGeometry.size(right).l;
 const line=first.len-g.entryStopLine(first,link,lead);
 const a=start(80,left,la,va,line,[link,exit,turn]);
 const b=start(112,right,lb,vb,line-lead-tail-.065,[link,exit,through]);
 assert(b.s>=0);
 const active=reverse?[b,a]:[a,b];
 Drivers.fleet.splice(0,Infinity,...active);Drivers.__indexVehicles();
 const R={g:{vt:259.85},nearPeds:()=>[],networkTrams:[]};
 Object.assign(tram,{s:at-dir*delay,dir,bodySign:dir,dwell:0,speed:.378,parked:false,terminalArrival:null,at:null});
 const done=new Set(),label=[left,right,la,lb,reverse,delay].join('/');
 for(let i=0;i<530;i++){
  Trams.update(.05);R.networkTrams=Trams.list();R.g.vt+=.05;Drivers.update(.05,R);steps++;
  const p=Drivers.place(a),q=Drivers.place(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0),label+' car contact');
  const train=R.networkTrams[0];
  for(const c of active){
   assert(!c.retiring&&Drivers.fleet.includes(c));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{...train,ang:Math.atan2(train.dy,train.dx)},0),label+' tram contact');
   if(c.e===(c===a?turn:through)&&c.s>.05)done.add(c);
  }
  if(done.size===2&&(tram.s-at)*dir>1){cases++;break;}
 }
 assert.equal(done.size,2,label+' jam');
 assert((tram.s-at)*dir>1,label+' delayed TM34');
 for(const c of active)Drivers.__releaseJunction(c);
}
for(const kind of kinds){
 if(!g.legalTurn(exit,turn,kind))continue;
 run(kind,'semi',1,0,false,5);
 run(kind,'semi',1,0,true,5);
 run(kind,'van',1,0,false,5);
 run('van',kind,0,1,false,5);
 run(kind,'semi',0,0,false,5);
 run(kind,'semi',1,1,false,5);
}
 assert(cases>=30);
console.log('Stamboliyski at Maria Luiza',{cases,steps});
`)(require('node:assert/strict'));
