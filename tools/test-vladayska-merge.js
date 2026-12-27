'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const first=find(1054414078),link=find(22878513),exit=find(936872675),main=find(936872673);
const start=(id,kind,e,route,d,v)=>{
 const lane=g.laneOffset(e,0,kind),line=g.entryStopLine(e,route[0],VehicleGeometry.size(kind).l);
 return {id:'car:'+id,e,kind,next:route[0],routeEdges:route.slice(),goal:route.at(-1).b,lane:0,off:lane.off,s:e.len-line-d,
  speed:d?v:0,v,chosen:true,seed:42,choice:0,stuck:0,distance:0,junctions:new Set()};
};

// Calendar seed 42. A taxi on Vladayska caught the front corner
// of the Botev taxi at t=239.7, blocking TM58 from 260.3 to 360 s.
const trains=Trams.__fleet(),tram=trains.find(t=>t.id==='tram:sim:TM58:0:0');
trains.splice(0,Infinity,tram);
let nearest=Infinity,at;
for(let s=0;s<tram.path.len;s+=.01){
 const p=Trams.__pointAt(tram.path,s,-1),d=Math.hypot(p.x-6.14811567897821,p.y-35.277899711633715);
 if(d<nearest){nearest=d;at=s;}
}
assert(nearest<.01);
const kinds=['sedan','hatch','taxi','police','van','semi'];
let checks=0,steps=0,cases=0;
const waiting=[];
for(const kind of kinds)for(const next of main.b.out){
 if(!g.legalTurn(main,next,kind))continue;
 const c=start(93,kind,main,[next],0,.5909012655774131),q=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 waiting.push([kind,q]);
}
for(const kind of kinds)for(const out of link.b.out){
 if(!g.legalTurn(first,link,kind)||!g.legalTurn(link,out,kind))continue;
 const off=g.laneOffset(link,0,kind).off,before=g.laneOffset(first,0,kind).off,after=g.laneOffset(out,0,kind).off;
 for(let i=0;i<=700;i++){
  const t=i*.002,body=t<link.len?{kind,e:link,next:out,prev:first,s:t,lane:0,off,prevOff:before}:
   {kind,e:out,prev:link,next:out.b.out[0],s:t-link.len,lane:0,off:after,prevOff:off};
  const p=Drivers.place(body);
  for(const [k,q] of waiting){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.04),kind+' hit queued '+k+' at '+t);
   checks++;
  }
 }
}
function run(kind,peer,reverse=false,delay=5){
 const a=start(66,kind,first,[link,exit],0,.5425625697011128);
 const b=start(93,peer,main,[exit],0,.5909012655774131);
 const active=reverse?[b,a]:[a,b];
 Drivers.fleet.splice(0,Infinity,...active);Drivers.__indexVehicles();
 const R={g:{vt:236.65},nearPeds:()=>[],networkTrams:[]};
 Object.assign(tram,{s:at+delay,dir:-1,bodySign:-1,dwell:0,speed:.378,parked:false,terminalArrival:null,at:null});
 const done=new Set(),label=[kind,peer,reverse,delay].join('/');
 for(let i=0;i<650;i++){
  Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;steps++;
  const p=Drivers.place(a),q=Drivers.place(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0));
  const train=R.networkTrams[0];
  for(const c of active){
   assert(!c.retiring&&Drivers.fleet.includes(c));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{...train,ang:Math.atan2(train.dy,train.dx)},0));
   if(c.e===exit&&c.s>.5)done.add(c);
  }
  if(done.size===2&&tram.s<at-1){cases++;break;}
 }
 assert.equal(done.size,2,label+' jam');
 assert(tram.s<at-1,label+' held TM58');
 for(const c of active)Drivers.__releaseJunction(c);
}
for(const kind of kinds){
 if(!g.legalTurn(first,link,kind)||!g.legalTurn(link,exit,kind))continue;
 run(kind,'semi');run(kind,'taxi',true);
 run(kind,'taxi',false,2.4);
 run(kind,'taxi',false,1.8);
 run(kind,'van');run('taxi',kind);
}
assert(cases>=30&&checks>=77000);
console.log('Vladayska and Botev',{cases,checks,steps});
`)(require('node:assert/strict'));
