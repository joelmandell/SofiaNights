'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(907861156),link=edge(769446289),exit=edge(19790358);
const arm=edge(1224369993),cross=edge(769446288),out=edge(34606902);
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti').returnPath;
assert(e.b===link.a&&arm.b===link.b&&cross.b===out.a&&r);
const mid=Drivers.placeBus({r,dir:1,bay:0,s:3.06});
assert(Math.hypot(mid.x-link.b.x,mid.y-link.b.y)<.2,'route 94 moved');
const poses=[],inner=[];
for(let i=-100;i<=100;i++){
 const s=i*.01;
 poses.push(['bus',Drivers.placeBus({r,dir:1,bay:0,s:3.06+s})]);
 for(let lane=0;lane<arm.lanes;lane++){
  if(s< -arm.len)continue;
  const off=q=>g.laneOffset(q,lane,'semi').off;
  const car=s<0?{e:arm,next:cross,s:arm.len+s}:s<cross.len?
    {e:cross,prev:arm,prevOff:off(arm),next:out,s}:
    {e:out,prev:cross,prevOff:off(cross),s:s-cross.len};
  const truck=Drivers.place({...car,kind:'semi',lane,off:off(car.e)});
  poses.push(['semi',truck]);
  if(lane===0)inner.push(truck);
 }
}
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const times=Array.from({length:64},(_,i)=>i*.25);
const green=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green;
const red=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red;
assert(!g.legalTurn(e,link,'semi'),'trailers must not use the residential approach');
for(const kind of ['hatch','taxi','police','van','sedan']){
 assert(g.legalTurn(e,link,kind)&&g.legalTurn(link,exit,kind));
 const body=VehicleGeometry.size(kind).l;
 const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,s:0,v:.65,speed:0,distance:0,stuck:0,junctions:new Set()};
 // After passing the upstream line a missed green must still leave
 // the adjacent boulevard's inner through lane usable.
 const s=link.len-g.entryStopLine(link,exit,body);
 assert(s>0&&s<link.len);
 const held=Drivers.place({...c,e:link,next:exit,prev:e,prevOff:c.off,off:g.laneOffset(link,0,kind).off,s});
 assert(VehicleGeometry.roadClear(kind,held.x,held.y,held.ang));
 for(const truck of inner)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,held,'semi',truck,.01),
   kind+' at the second line obstructs the inner lane');
 const eta=(body+.54)/c.v+.35;
 const closing=times.find(t=>green(t)&&red(t+eta));
 assert(Number.isFinite(closing));
 const admit=t=>Drivers.__shortRoom(c,e.len-c.s,body,t,null,Infinity,.05);
 for(;c.s<e.len;c.s+=.01){
  const room=admit(closing);
  if(Number.isFinite(room)){c.s+=room;break;}
 }
 const p=Drivers.place(c);
 assert(c.s<e.len&&c.s>0,kind+' entered short link before red');
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [k,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),kind+' obstructs '+k);
 const start=times.find(t=>green(t)&&green(t+(e.len-c.s+link.len)/c.v+.35));
 assert(Number.isFinite(start));
 assert.equal(admit(start),Infinity);
 assert(!Drivers.__junctionHeld(c,link.b),'a green approach must still reserve at the junction');
 Drivers.__releaseJunction(c);
}
// Opposing turns in the 360 s calendar run. Exercise both lane
// choices, four different light phases and both fleet orderings.
const before=edge(256185603),after=exit.b.out.find(q=>q!==exit.twin);
assert.equal(after.sourceWayId,'431859926');
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let trials=0,ticks=0;
function make(id,kind,q,route,lane,s,v){
 return {id,e:q,kind,routeEdges:route.slice(),next:route[0],lane,off:g.laneOffset(q,lane,kind).off,
  s,chosen:true,v,speed:v,distance:0,seed:42,stuck:0,junctions:new Set(),goal:route.at(-1).b};
}
function run(kind,lane,side,turn,clock,reverse){
 const a=make('north',kind,before,turn?[arm,link.twin,e.twin]:[arm,cross,out],lane,.045,.5103);
 const b=make('west',side,e,[link,exit,after],0,.04,.539);
 const R={g:{vt:clock},networkTrams:[],nearPeds:()=>[]};
 const label=[kind,lane,side,turn,clock,reverse].join('/');
 const arr=reverse?[b,a]:[a,b];
 Drivers.fleet.push(...arr);Drivers.__indexVehicles();
 const done=new Set();
 for(let i=0;i<720&&done.size<2;i++){
  R.g.vt+=.05;Drivers.update(.05,R);ticks++;
  assert(!a.retiring&&!b.retiring,label);
  const p=Drivers.place(a),q=Drivers.place(b);
  for(const c of Drivers.fleet){
   const pose=Drivers.place(c);
   assert(VehicleGeometry.roadClear(c.kind,pose.x,pose.y,pose.ang),label+' off road');
  }
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,side,q,.015),label+' contact '+[i,a.s,b.s,a.e.id,b.e.id]);
  if(a.e===(turn?e.twin:out))done.add(a);
  if(b.e===after)done.add(b);
  for(const c of done)if(c.s>.55&&Drivers.fleet.includes(c)){
   Drivers.__releaseJunction(c);Drivers.fleet.splice(Drivers.fleet.indexOf(c),1);Drivers.__indexVehicles();
  }
 }
 assert.equal(done.size,2,label+' jam '+[a.e.id,a.s,a.waitReason,b.e.id,b.s,b.waitReason]);
 for(const c of arr)Drivers.__releaseJunction(c);
 Drivers.fleet.length=0;Drivers.__indexVehicles();trials++;
}
for(const kind of ['sedan','van','hatch','taxi','police','semi'])for(const lane of [0,1])
 for(const turn of [true,false])if(!turn||g.legalTurn(arm,link.twin,kind))
 for(const clock of [266.5,270.5,274.5,278.5])
  for(const reverse of [false,true])run(kind,lane,'van',turn,clock,reverse);
assert.equal(trials,176);
console.log('Ivan Asen opposing queues',{trials,ticks});
`)(assert);

console.log('Ivan Asen queues clear route 94 and both boulevard lanes');
