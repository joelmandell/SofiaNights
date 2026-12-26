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

// A narrow approach can end inside the outer lane of a much wider road.
// Compare the queue with actual cross traffic, including long trucks.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),c=Drivers.fleet[0];
Drivers.fleet.splice(1);
let checks=0,staged=0;
for(const id of ['69975256','1190019663','1264454169','1315643035']){
 const a=g.edges.find(e=>e.sourceWayId===id&&e.b.signal);
 const prev=a.a.incoming.find(e=>e!==a.twin);
 const next=a.b.out.find(e=>e.dx*a.dx+e.dy*a.dy>.8)||a.b.out.find(e=>e.dx*a.dx+e.dy*a.dy>0);
 assert(prev&&next);
 const sweep=[];
 for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==a.b.x||ev.node.y!==a.b.y||Math.abs(ev.dx*a.dx+ev.dy*a.dy)>.8)continue;
  for(let i=-100;i<=100;i++)sweep.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.01,bay:0,dir:1})]);
 }
 assert(sweep.length>0);
 for(const e of a.b.incoming)for(const b of a.b.out){
  if(Math.abs(e.dx*a.dx+e.dy*a.dy)>.8||e.dx*b.dx+e.dy*b.dy<.85)continue;
  for(const kind of ['semi','van'])for(let lane=0;lane<e.lanes;lane++){
   const from=g.laneOffset(e,lane,kind),to=g.laneOffset(b,lane,kind);
   for(let i=-90;i<=90;i++)sweep.push([kind,Drivers.place(i<0?
    {kind,e,next:b,s:e.len+i*.01,lane,off:from.off}:
    {kind,e:b,prev:e,prevOff:from.off,lane:to.idx,off:to.off,s:i*.01})]);
  }
 }
 for(const kind of ['hatch','sedan','taxi','police','van']){
  const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(a,next,body);
  const upstream=line>a.len;
  if(upstream)staged++;
  const e=upstream?prev:a;
  const target=e.len-(upstream?line-a.len:line);
  assert(target>0);
  Object.assign(c,{e,kind,next:upstream?a:next,s:Math.max(0,target-.4),v:.64,speed:.45,prev:null,
   lane:0,off:g.laneOffset(e,0,kind).off,chosen:true,routeEdges:upstream?[a,next]:[next],goal:next.b});
  Drivers.__indexVehicles();
  let red=0;
  while(!Drivers.phase(a.b.signal,a.dx,a.dy,red).red)red+=.1;
  const tick=vt=>Drivers.update(.05,{g:{vt},nearPeds:()=>[],networkTrams:[]});
  for(let i=0;i<45;i++)tick(red);
  assert(c.e===e&&Math.abs(c.s-target)<1e-5&&c.waitReason==='signal',id+' '+kind+' missed line '+c.s+' vs '+target);
  const p=Drivers.place(c);
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of sweep){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),id+' '+kind+' clips '+k);
   checks++;
  }
  for(let i=0;i<480&&c.e!==next;i++)tick(red+i*.05);
  assert(c.e===next&&!c.retiring,id+' failed to leave on green');
  Drivers.__releaseJunction(c);
 }
}
assert(staged>0);
console.log('Gurko and Oborishte cross traffic cleared',{checks,staged});
`)(assert);

// Gurko at Evlogi. The western signal link ends inside route 9's
// through lane. Wait on the preceding segment until there is exit room.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=(id,dir='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const e=edge(20275107,'reverse'),link=edge(1341771839,'reverse'),exit=edge(280990338);
const arm=edge(672353545),through=edge(53562669);
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:19v0s8h');
const ev=Drivers.__busJunctionEvents(r).find(t=>t.node.x===link.b.x&&t.node.y===link.b.y);
assert(e.b===link.a&&arm.b===link.b&&ev);
const poses=[];
for(let i=-100;i<=100;i++){
 const s=i*.01;
 poses.push(['bus',Drivers.placeBus({r,dir:1,bay:0,s:ev.s+s})]);
 for(let lane=0;lane<arm.lanes;lane++){
  const off=g.laneOffset(arm,lane,'semi').off,l=g.laneOffset(through,lane,'semi');
  poses.push(['semi',Drivers.place(s<0?{kind:'semi',e:arm,next:through,s:arm.len+s,lane,off}:
   {kind:'semi',e:through,prev:arm,s,lane:l.idx,prevOff:off,off:l.off})]);
 }
}
const fleet=Drivers.fleet.slice();
Drivers.buses.length=0;
const signal=link.b.signal;
let red=0,checks=0;
while(!Drivers.phase(signal,link.dx,link.dy,red).red)red+=.1;
const tick=t=>Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
for(const kind of ['hatch','taxi','police','van','sedan','semi'])for(let lane=0;lane<e.lanes;lane++){
 const c={...fleet.find(q=>q.kind===kind),kind,e,next:link,routeEdges:[link,exit],goal:exit.b,
  lane,off:g.laneOffset(e,lane,kind).off,s:0,v:.65,speed:.6,distance:0,chosen:true,prev:null,junctions:new Set()};
 Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
 for(let i=0;i<100;i++)tick(red);
 assert(c.e===e&&c.s>0&&c.waitReason==='signal',kind+' entered link on red');
 const p=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [k,q] of poses){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.025),kind+' obstructs '+k+' lane '+lane);
  checks++;
 }
 for(let i=0;i<480&&c.e!==exit;i++)tick(red+i*.05);
 assert(c.e===exit&&!c.retiring,kind+' failed to clear on green');
 Drivers.__releaseJunction(c);
}
console.log('Gurko holds clear of line 9 and through trailers',checks);
`)(assert);

// Seed 42. A car waiting on the short Dunav link straddled TM56.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),next=g.edges.find(e=>e.id==='osm:951270565:segment:0:forward');
const t=Trams.__fleet().find(q=>q.id==='tram:sim:TM56:0:0');
Trams.__fleet().splice(0,Infinity,t);
const fleet=Drivers.fleet.slice();Drivers.buses.length=0;
let count=0,yields=0;
const link=next.a.incoming.find(q=>q.sourceWayId==='951270561');
const e=link.a.incoming.find(q=>q.sourceWayId==='1315708431');
for(const kind of ['hatch','sedan','police','taxi','van','semi']){
 if(!g.legalTurn(link,next,kind))continue;
 for(let k=0;k<24;k++){
  const c={...fleet.find(q=>q.kind===kind),kind,e,next:link,goal:next.b,routeEdges:[link,next],prev:null,chosen:true,junctions:new Set(),id:'dunav-'+count,
    s:e.len-g.entryStopLine(e,link,VehicleGeometry.size(kind).l),off:g.laneOffset(e,0,kind).off,lane:0,distance:0,v:.61,speed:.61};
  Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
  Object.assign(t,{s:74.48+k*.05,dir:-1,speed:.378,dwell:0,parked:false,at:null});
  const R={g:{vt:151},nearPeds:()=>[],networkTrams:[]};
  let held=false,cleared=false;
  for(let i=0;i<360;i++){
    Trams.update(.05);
    R.networkTrams=Trams.list();
    const p=R.networkTrams[0];
    if(t.clearanceReason==='road-crossing')held=true;
    const check=()=>assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',
      {...p,ang:Math.atan2(p.dy,p.dx)}),'TM56 struck '+kind+' '+e.sourceWayId+' at '+i+' offset '+k);
    check();R.g.vt+=.05;Drivers.update(.05,R);check();
    if(c.e===next&&c.s>.7)cleared=true;
    if(cleared&&t.s<72.8)break;
  }
  assert(cleared&&t.s<72.8,'stuck '+kind+' '+e.sourceWayId+' '+k+' '+c.s+' '+t.s+' '+c.waitReason+' '+t.clearanceReason);
  Drivers.__releaseJunction(c);
  yields+=+held;count++;
 }
}
assert.equal(count,120);
assert(yields>0&&yields<count);
console.log('Dunav protected TM56 crossings',{count,yields});
`)(assert);

// Oborishte traffic turns across both sides of Vasil Levski. Check the
// complete turn on either side of the node, including the trailer tail.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='682251439');
const route=Drivers.__busRoutes().find(r=>r.id==='1:shape:pun1sw');
const event=Drivers.__busJunctionEvents(route).find(t=>t.node===e.b||t.node.x===e.b.x&&t.node.y===e.b.y);
assert(event);
const sweep=[];
for(let i=-100;i<=100;i++)sweep.push(['trolleybus',Drivers.placeBus({r:route,kind:'trolleybus',s:event.s+i*.01,dir:1,bay:0})]);
const approaches=e.b.incoming.filter(a=>['28107681','524238719'].includes(a.sourceWayId));
assert.equal(approaches.length,2);
for(const b of e.b.out.filter(b=>approaches.some(a=>a.sourceWayId===b.sourceWayId))){
 for(const kind of ['semi','van'])for(let lane=0;lane<e.lanes;lane++){
  const from=g.laneOffset(e,lane,kind),to=g.laneOffset(b,lane,kind);
  for(let i=-100;i<=100;i++)sweep.push([kind,Drivers.place(i<0?
   {kind,e,next:b,s:e.len+i*.01,lane,off:from.off}:
   {kind,e:b,prev:e,prevOff:from.off,lane:to.idx,off:to.off,s:i*.01})]);
 }
}
assert.equal(sweep.length,1809);
// Use the actual red signal pose. Green traffic can approach the
// inner reservation line, so a static lane sample alone is insufficient.
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const [car,cross]=Drivers.fleet;
Drivers.fleet.splice(1);
let checks=0;
for(const a of approaches){
 let red=0;
 while(!Drivers.phase(a.b.signal,a.dx,a.dy,red).red)red+=.1;
 const tick=vt=>Drivers.update(.05,{g:{vt},nearPeds:()=>[],networkTrams:[]});
 for(const kind of ['semi','van','sedan','police','hatch','taxi']){
  for(let lane=0;lane<a.lanes;lane++)for(const next of a.b.out){
   if(!g.legalTurn(a,next,kind))continue;
   Object.assign(car,{kind,e:a,next,prev:null,s:Math.max(0,a.len-1.3),lane,off:g.laneOffset(a,lane,kind).off,
    speed:.55,v:.6,chosen:true,routeEdges:[next],goal:next.b,stuck:0,junctions:new Set()});
   // An actual Oborishte trailer approaches as the boulevard turns red.
   const exit=a.b.out.find(q=>q.sourceWayId==='524238719');
   Object.assign(cross,{kind:'semi',e,next:exit,prev:null,s:0,lane:0,off:g.laneOffset(e,0,'semi').off,
    speed:.55,v:.6,chosen:true,routeEdges:[exit],goal:exit.b,stuck:0,junctions:new Set()});
   Drivers.fleet.push(cross);
   Drivers.__indexVehicles();
   for(let i=0;i<60;i++)tick(red);
   assert(car.e===a&&car.s>0&&car.waitReason==='signal'&&car.speed<.001,a.id+' '+kind+' missed line');
   assert(!Drivers.__junctionHeld(car,a.b));
   const p=Drivers.place(car);
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const [k,q] of sweep){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),a.id+' '+kind+' lane '+lane+' clips '+k);
    checks++;
   }
   Drivers.fleet.splice(Drivers.fleet.indexOf(cross),1);
   Drivers.__releaseJunction(cross);
   Drivers.__indexVehicles();
   const stoppedAt=car.s;
   for(let i=0;i<30;i++)tick(red);
   assert.equal(car.s,stoppedAt,'red queue crept forward after cross traffic cleared');
   for(let i=0;i<480&&car.e!==next;i++)tick(red+i*.05);
   assert(car.e===next&&!car.retiring,a.id+' failed to leave on green');
   Drivers.__releaseJunction(car);
  }
 }
}
console.log('Levski signal clearance',checks);
`)(assert);

// Seed 42. The trolleybus still holds the junction at the end of
// green. Also check the free junction, where the trailer can go first.
for(const occupied of [true,false])new Function('assert','occupied',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='524238719'&&e.b.signal);
const e=a.b.incoming.find(q=>q.sourceWayId==='682251439');
const exit=a.b.out.find(q=>q.sourceWayId==='28107681');
const [car,cross]=Drivers.fleet;
Drivers.fleet.splice(2);
for(const [c,arm,s,v] of [[car,a,.00491,.58249],[cross,e,e.len-.605,.5165]]){
 Object.assign(c,{e:arm,kind:'semi',s,v,speed:c===car?v:0,lane:0,off:g.laneOffset(arm,0,'semi').off,
  next:exit,prev:null,chosen:true,routeEdges:[exit],goal:exit.b,stuck:0,junctions:new Set()});
}
Drivers.__indexVehicles();
const coach={id:'clearing',distance:0,junctions:new Set()};
assert(Drivers.phase(a.b.signal,a.dx,a.dy,474.95).green);
for(let i=0;i<400&&(car.e===a||cross.e===e);i++){
 if(occupied&&i===2)assert(Drivers.__claimJunction(coach,a.b,1));
 if(occupied&&i===55)Drivers.__releaseJunction(coach);
 Drivers.update(.05,{g:{vt:474.95+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(car),'semi',Drivers.place(cross),.015));
 if(occupied&&i===60)assert(car.waitReason==='signal'&&car.s<a.len-.8,'trailer stopped inside the Oborishte sweep');
}
assert(car.e===exit&&cross.e===exit,'trailers failed to merge after green');
`)(assert,occupied);
