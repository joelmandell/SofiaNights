'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const first=find(1189693525),link=find(546580469,'reverse'),exit=find(546580468),main=find(672141057);
const start=(id,kind,e,route,d,v)=>{
 const lane=g.laneOffset(e,0,kind),line=g.entryStopLine(e,route[0],VehicleGeometry.size(kind).l);
 return {id:'car:'+id,e,kind,next:route[0],routeEdges:route.slice(),goal:route.at(-1).b,lane:0,off:lane.off,s:e.len-line-d,
  speed:d?v:0,v,chosen:true,seed:0,choice:0,stuck:0,distance:0,junctions:new Set()};
};

// Seed 0, Dondukov and Budapest Street. Car 42 stopped on the
// front corner of trailer 137 at t=282.20 with both crossings held.
// TM56 arrived at t=312.8, leaving no room to move in either direction.
const trains=Trams.__fleet(),tram=trains.find(t=>t.id==='tram:sim:TM56:1:0');
trains.splice(0,Infinity,tram);
let nearest=Infinity,at;
for(let s=0;s<tram.path.len;s+=.01){
 const p=Trams.__pointAt(tram.path,s,1),d=Math.hypot(p.x-48.66877437743044,p.y-25.406746057900303);
 if(d<nearest){nearest=d;at=s;}
}
assert(nearest<.01);
const kinds=['sedan','hatch','taxi','police','van','semi'];
let checks=0,steps=0,cases=0;
const waiting=[];
for(const kind of kinds)for(const next of main.b.out){
 if(!g.legalTurn(main,next,kind))continue;
 const c=start(137,kind,main,[next],0,.57),q=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 waiting.push([kind,q]);
}
for(const kind of kinds)for(const prev of link.a.incoming){
 if(!g.legalTurn(prev,link,kind)||!g.legalTurn(link,exit,kind))continue;
 const off=g.laneOffset(link,0,kind).off,before=g.laneOffset(prev,0,kind).off,after=g.laneOffset(exit,0,kind).off;
 for(let i=0;i<=600;i++){
  const t=i*.002,body=t<link.len?{kind,e:link,next:exit,prev,s:t,lane:0,off,prevOff:before}:
   {kind,e:exit,prev:link,next:exit.b.out[0],s:t-link.len,lane:0,off:after,prevOff:off};
  const p=Drivers.place(body);
  for(const [k,q] of waiting){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.04),kind+' hit queued '+k+' at '+t);
   checks++;
  }
 }
}
function run(kind,peer,reverse=false,delay=5,approaching=false){
 const a=start(42,kind,first,[link,exit],0,.7262615653080866);
 // The follow-up replay had moving trailer 5 in place of
 // trailer 137, reaching the same merge 1.7 seconds later.
 const cruise=.5939957394031807;
 const remaining=.4856060419707471+cruise*1.7;
 const line=g.entryStopLine(main,exit,VehicleGeometry.size(peer).l);
 const b=approaching?start(5,peer,main,[exit],remaining-line,cruise):start(137,peer,main,[exit],0,.57);
 const active=reverse?[b,a]:[a,b];
 Drivers.fleet.splice(0,Infinity,...active);Drivers.__indexVehicles();
 const R={g:{vt:280.65},nearPeds:()=>[],networkTrams:[]};
 Object.assign(tram,{s:at-delay,dir:1,bodySign:1,dwell:0,speed:.426,parked:false,terminalArrival:null,at:null});
 const done=new Set(),label=[kind,peer,reverse,delay,approaching].join('/');
 for(let i=0;i<500;i++){
  Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;steps++;
  const p=Drivers.place(a),q=Drivers.place(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0));
  const train=R.networkTrams[0];
  for(const c of active){
   assert(!c.retiring&&Drivers.fleet.includes(c));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{...train,ang:Math.atan2(train.dy,train.dx)},0));
   if(c.e===exit&&c.s>.5)done.add(c);
  }
  if(done.size===2&&tram.s>at+1){cases++;break;}
 }
 assert.equal(done.size,2,label+' jam');
 assert(tram.s>at+1,label+' left TM56 waiting');
 for(const c of active)Drivers.__releaseJunction(c);
}
for(const kind of kinds){
 if(!g.legalTurn(first,link,kind)||!g.legalTurn(link,exit,kind))continue;
 run(kind,'semi');run(kind,'semi',true);
 run(kind,'semi',false,5,true);
 // TM56 reaches the crossing before the car can turn, or
 // while it clears the outer lane. Both must keep moving.
 run(kind,'semi',false,.5);
 run(kind,'semi',false,1.8);
 run(kind,'van');run('sedan',kind);
}
assert(cases>=35&&checks>=99000);
console.log('Budapest Street and Dondukov',{cases,checks,steps});
`)(require('node:assert/strict'));
