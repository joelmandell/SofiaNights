#!/usr/bin/env node
'use strict';
// Calendar seed 0. A southbound trailer changed edges before its rear
// had cleared the shared lane. The following TM55 cab then closed the
// gap, leaving the trailer unable to start on green. After it departed,
// the opposite waiting queue still occupied the outside of the bend.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=id=>graph.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const side=find(56806552),link=find(609935113),south=find(157755990);
const east=find(609935109),short=find(609935112),exit=find(566099550),out=find(609935114);
const prev=find(457343666),approach=find(1198210004),cross=find(457343665);
const follower=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:1:1');
const opposing=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:0:0');
const kinds=['semi','van','sedan','police','taxi','hatch'];
const sweep=Array.from({length:601},(_,i)=>{
 const p=Trams.__pointAt(follower.path,5.8+i*.01,1);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
});
const off=(e,lane,k)=>graph.laneOffset(e,lane,k).off;
const line=(e,next,k)=>e.len-graph.entryStopLine(e,next,VehicleGeometry.size(k).l);
assert.equal(prev.lanes,2);assert.equal(approach.lanes,2);
let samples=0;
for(const kind of kinds)for(let lane=0;lane<2;lane++){
 let last=null;
 for(const [e,before,next,end] of [[prev,prev.a.incoming[0],approach,prev.len],[approach,prev,cross,line(approach,cross,kind)]]){
  const n=Math.ceil(end/.01);
  for(let i=0;i<=n;i++){
   const p=Drivers.place({kind,e,lane,prev:before,next,s:i*end/n,off:off(e,lane,kind),prevOff:off(before,lane,kind)});
   if(last){
    assert(Math.hypot(p.x-last.x,p.y-last.y)<.025,'discontinuous northbound path');
    assert((p.x-last.x)*Math.cos(last.ang)+(p.y-last.y)*Math.sin(last.ang)>-1e-8,'reversed at seam');
   }
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off pavement');
   assert(!sweep.some(t=>Drivers.__vehicleFootprintsOverlap(kind,p,'tram',t,.06)),kind+' lane '+lane+' blocks southbound cab at '+i);
   last=p;samples++;
  }
 }
}
// Resume at the last full stop before the trailer claims the first box.
// Synthetic identities ensure admission is based on the lane, not the ID.
const driver=(id,e,kind,v,route)=>({id,kind,e,next:route[0],s:line(e,route[0],kind),off:off(e,0,kind),
 lane:0,v,speed:0,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:route,chosen:true,goal:route.at(-1).b});
const hatch=driver('east',east,'hatch',.7213036668,[short,exit,out,find(477273085)]);
const van=driver('north',approach,'van',.5459581259,[cross,out,find(477273085)]);
const truck=driver('south',side,'semi',.6877323424,[link,south,south.b.out[0]]);
Object.assign(follower,{s:5.4625,speed:.45,dir:1,dwell:0,parked:false,at:null});
Object.assign(opposing,{s:99.0387863138,speed:.378,dir:1,dwell:0,parked:false,at:null});
Trams.__fleet().splice(0,Infinity,follower,opposing);
const cars=[van,hatch,truck];
Drivers.fleet.splice(0,Infinity,...cars);Drivers.buses.splice(0);Drivers.__indexVehicles();
let held=false,entered=false,cleared=false,north=false;
for(let i=0;i<580;i++){
 g.vt=72.6+.05*i;Trams.update(.05);
 R.networkTrams=Trams.list();Drivers.update(.05,R);
 for(let j=0;j<cars.length;j++){
  const c=cars[j],p=Drivers.place(c);
  assert(!c.retiring);
  if(c===hatch&&(c.e===short||c.e===exit)){
   assert(Drivers.__junctionHeld(c,exit.b),'entered the tracks without a reserved exit');
   assert(c.speed>.1,'stopped across a track');
  }
  for(const q of cars.slice(j+1))
   assert(!Drivers.__vehicleFootprintsOverlap(c.kind,p,q.kind,Drivers.place(q),.025),c.id+' hit '+q.id);
  for(const t of R.networkTrams){
   const q={...t,ang:Math.atan2(t.dy,t.dx)};
   assert(!Drivers.__vehicleFootprintsOverlap(c.kind,p,'tram',q,.025),c.id+' hit '+t.id);
   if(c===truck&&truck.e===link&&t.id===follower.id&&t.yieldingTo===truck.id&&t.clearanceBlocked){
    assert(!Drivers.__vehicleFootprintsOverlap(c.kind,p,'tram',q,.06),'trailer cannot restart');
    held=true;
   }
  }
 }
 if(!entered&&truck.e===south){
  assert(Drivers.phase(link.b.signal,link.dx,link.dy,g.vt).green);
  entered=true;
 }
 if(hatch.e===out)cleared=true;
 if(van.e===cross)north=true;
 if(entered&&cleared&&north&&follower.s>9&&opposing.s>101)break;
}
assert(held&&entered&&cleared&&north&&follower.s>9&&opposing.s>101,JSON.stringify({held,entered,cleared,north,s:follower.s}));
console.log('Serdika shared approach', {samples,clearedAt:g.vt});
`)(require('node:assert/strict'));
