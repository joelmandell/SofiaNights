'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(q=>q.id==='osm:'+id+':segment:0:forward');
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);
for(const ids of [[672180402,546580466,1429173845,951273141,404864480],[546580466,1429173845,951273141,404864480],[20275107,1341771838,256185602]]){
 const [a,...route]=ids.map(edge),stub=route.at(-2),exit=route.at(-1);
 const signal=stub.b.signal,body=VehicleGeometry.size('semi').l;
 assert(signal&&stub.len<body);
 Object.assign(c,{kind:'semi',e:a,s:0,next:route[0],routeEdges:route.slice(),goal:exit.b,
  lane:0,off:laneOffset(a,0,'semi').off,chosen:true,prev:null,v:.64,speed:.6,stuck:0});
 Drivers.__indexVehicles();
 let red=0;
 while(!Drivers.phase(signal,stub.dx,stub.dy,red).red)red+=.1;
 const tick=t=>Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 for(let i=0;i<100;i++)tick(red);
 assert(c.e===a&&c.s>0&&a.len-c.s>body&&c.waitReason==='signal','queue intruded on '+stub.id);
 assert(!Drivers.__junctionHeld(c,a.b)&&!Drivers.__junctionHeld(c,stub.b));
 for(let i=0;i<480&&c.e!==exit;i++)tick(red+i*.05);
 assert(c.e===exit&&!c.retiring,'failed to clear '+stub.id);
 Drivers.__releaseJunction(c);
}
console.log('Short signal approaches hold before the junction and clear on green');
`)(assert);

// A queue on the diagonal feeder must clear bus 72 and the merging trailer.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(431859926),link=edge(431859927),exit=edge(283133452),arm=edge(451618682);
const r=Drivers.__busRoutes().find(r=>r.id==='72:shape:1y9urgc');
const ev=Drivers.__busJunctionEvents(r).find(t=>t.node.x===link.b.x&&t.node.y===link.b.y);
assert(e.b===link.a&&arm.b===link.b&&ev);
const poses=[];
for(let i=-100;i<=100;i++){
 const s=i*.01;
 poses.push(['bus',Drivers.placeBus({r,dir:1,bay:0,s:ev.s+s})]);
 for(let lane=0;lane<arm.lanes;lane++){
  const off=g.laneOffset(arm,lane,'semi').off;
  if(s< -arm.len)continue;
  poses.push(['semi',Drivers.place(s<0?{kind:'semi',e:arm,next:exit,s:arm.len+s,lane,off}:
   {kind:'semi',e:exit,prev:arm,s,lane,prevOff:off,off:g.laneOffset(exit,lane,'semi').off})]);
 }
}
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const times=Array.from({length:64},(_,i)=>i*.25);
const green=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green;
const red=times.find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red);
for(const kind of ['hatch','taxi','police','van','sedan','semi']){
 const body=VehicleGeometry.size(kind).l;
 const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,s:0,v:.65,speed:0,distance:0,stuck:0,junctions:new Set()};
 const admit=t=>Drivers.__shortRoom(c,e.len-c.s,body,t,null,Infinity,.05);
 for(;c.s<e.len;c.s+=.01){
  const room=admit(red);
  if(Number.isFinite(room)){c.s+=room;break;}
 }
 const p=Drivers.place(c);
 assert(c.s<e.len&&c.s>0,kind+' entered short link at red');
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [k,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),kind+' obstructs '+k);
 const start=times.find(t=>green(t)&&green(t+(e.len-c.s+link.len)/c.v+.35));
 assert(Number.isFinite(start));
 assert.equal(admit(start),Infinity);
 assert(Drivers.__junctionHeld(c,link.b));
 Drivers.__releaseJunction(c);
}
`)(assert);
