#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const run=source=>new Function(prefix+code+'\n'+source)();
const recovery=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
R.walkable=()=>true;R.onTrack=()=>false;R.pedRoute=(p,x,y)=>[{x,y}];Drivers.update(0,R);Drivers.buses.splice(0);Drivers.__pauseAdmission();const graph=Drivers.__roundTest();let f=null;
for(const e of graph.edges){if(e.closed||e.round||e.len<4)continue;const n=e.b.out.find(q=>q!==e.twin&&!q.closed&&!q.round&&graph.legalTurn(e,q,'sedan'));if(!n)continue;const lane=graph.laneOffset(e,0,'sedan'),s=e.len*.5,mid=Drivers.place({kind:'sedan',e,next:n,lane:lane.idx,off:lane.off,s});if(R.onCarriageway(mid.x,mid.y)){f={e,n,lane,s,mid};break;}}
assert(f,'no real in-road fixture');const {e,n,lane,s,mid}=f;const car={id:'recovery-car',kind:'sedan',e,next:n,s:s-1,off:lane.off,lane:lane.idx,v:.4,speed:.4,seed:4,distance:0,stuck:0,junctions:new Set()};Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.__indexVehicles();
const p={x:mid.x,y:mid.y,tx:mid.x-e.dy*1.5,ty:mid.y+e.dx*1.5,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[p];
const existingNode={x:mid.x+.02,y:mid.y+.02},carMovement={radius:.3,segments:[[{x:mid.x-e.dx,y:mid.y-e.dy},{x:mid.x+e.dx,y:mid.y+e.dy}]]};assert(Drivers.__claimJunction(car,existingNode,null,carMovement),'existing vehicle claim missing');
let acquired=false,released=false,held=0,overlaps=0;
for(let i=0;i<1000;i++){
 R.buildPedGrid();R.moveTo(p,p.tx,p.ty,.02,.01);if(p.crossingEmergencyId){acquired=true;assert(Drivers.__activePedestrianClaims()===1,'emergency count incorrect');if(i===0)assert(Drivers.__junctionHeld(car,existingNode),'emergency displaced existing vehicle claim');}
 else if(acquired){released=true;break;}
 g.vt=i*.05;Drivers.update(.05,R);if(car.waitReason==='crossing')held++;
 const pose=Drivers.place(car);if(VehicleGeometry.intersectsDisc('sedan',p.x,p.y,.1,pose.x,pose.y,pose.ang))overlaps++;
}
assert(acquired&&released&&held>0&&overlaps===0,'unsafe or stuck emergency crossing: '+JSON.stringify({acquired,released,held,overlaps}));assert(Drivers.__activePedestrianClaims()===0,'emergency claim leaked after exit');

const p2={x:mid.x,y:mid.y,tx:mid.x-e.dy*1.5,ty:mid.y+e.dx*1.5,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[p2];R.walkable=()=>false;R.moveTo(p2,p2.tx,p2.ty,.02,.01);
assert(p2.emergencyStationary&&Drivers.__activePedestrianClaims()===1,'blocked exit lost emergency occupancy');
Drivers.update(2,R);assert(Drivers.__activePedestrianClaims()===1,'emergency occupancy expired during stalled updates');
Drivers.seed(0);assert(Drivers.__activePedestrianClaims()===0,'seed retained stale emergency count');R.moveTo(p2,p2.tx,p2.ty,.02,.01);assert(Drivers.__activePedestrianClaims()===1,'reset failed to restore stationary occupancy');
R.walkable=()=>true;let replanned=false,done=false;
for(let i=0;i<1000;i++){R.buildPedGrid();R.moveTo(p2,p2.tx,p2.ty,.02,.01);if(!p2.emergencyStationary)replanned=true;if(!p2.crossingEmergencyId){done=true;break;}}
assert(replanned&&done&&Drivers.__activePedestrianClaims()===0,'blocked emergency failed to replan or leaked claim '+JSON.stringify({replanned,done,count:Drivers.__activePedestrianClaims(),x:p2.x,y:p2.y,exit:p2.emergencyExit,wait:p2.waitFor,stationary:p2.emergencyStationary,onroad:R.onCarriageway(p2.x,p2.y),seg:p2.crossingMovement?.segments}));

const q={x:mid.x,y:mid.y,state:'queue',sp:1,ph:0,fx:1,fy:0,qSlot:0,qStuck:0,prog:Infinity,timer:1};const shop={queue:[q]};q.dest=shop;R.peds=[q];R.queuePoint=()=>({x:mid.x-e.dy*1.5,y:mid.y+e.dx*1.5});R.walkable=()=>false;
for(let i=0;i<16;i++){R.buildPedGrid();R.updatePed(q,.5);}assert(shop.queue.includes(q)&&q.state==='queue'&&q.waitFor==='traffic','traffic wait discarded queue errand');Drivers.updatePedestrianCrossing(q,false);
const photo={x:mid.x,y:mid.y,state:'photo',sp:1,ph:0,fx:1,fy:0,timer:3,photo:3};R.peds=[photo];R.buildPedGrid();R.updatePed(photo,.1);assert(photo.crossingEmergencyId&&photo.timer===3,'photo recovery moved without occupancy or consumed activity');Drivers.updatePedestrianCrossing(photo,false);
assert(Drivers.__activePedestrianClaims()===0,'queue/photo emergency leaked');
return {acquired,released,held,overlaps,remaining:Drivers.__activePedestrianClaims(),blockedRetained:true,resetRestored:true,replanned,queueRetained:true,photoProtected:true};
`;
console.log('recovery crossing checks passed:',run(recovery));
const swept=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
R.walkable=()=>true;R.nearPeds=()=>[];R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.pedRoute=(p,x,y)=>[{x,y}];Drivers.update(0,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__indexVehicles();
const old={nearby:StreetGeometry.nearby,carriageway:StreetGeometry.carriageway,painted:StreetGeometry.paintedCarriageway,connections:StreetGeometry.paintedConnections,custom:StreetGeometry.custom,nearest:RailGeometry.nearest,edges:RailGeometry.edges,reserve:Drivers.reservePedestrianCrossing};
let calls=0;Drivers.reservePedestrianCrossing=(...a)=>{calls++;return old.reserve(...a)};
const edge={a:[50,50],b:[51,50],w:.4,r:{c:'residential'},len:1,dx:1,dy:0};
const distance=(x,y)=>Math.hypot(x-Math.max(50,Math.min(51,x)),y-50);
StreetGeometry.paintedCarriageway=()=>false;StreetGeometry.paintedConnections=()=>({tiles:new Map()});StreetGeometry.custom=()=>false;
function run(kind){
 StreetGeometry.nearby=()=>kind==='road'?[edge]:[];StreetGeometry.carriageway=(x,y)=>kind==='road'&&distance(x,y)<.2;
 RailGeometry.nearest=(x,y)=>kind==='rail'?{d:distance(x,y)}:null;RailGeometry.edges=()=>kind==='rail'?[edge]:[];
 const radius=kind==='road'?.2:RailGeometry.HALF_BED,x=51+radius-.00001,y=50-.005;
 const p={x,y,tx:x,ty:50+.005,state:'walk',sp:1,vx:0,vy:1,ph:0,fx:0,fy:1};
 assert(!R.onCarriageway(p.x,p.y)&&!R.onTrack(p.x,p.y)&&!R.onCarriageway(p.tx,p.ty)&&!R.onTrack(p.tx,p.ty),'fixture endpoints must be outside');
 assert(R.crossingStepIntersects(p,p.tx,p.ty),'swept query missed '+kind+' tangent');
 const before=calls;R.moveTo(p,p.tx,p.ty,.01,.001);
 assert(calls>before,'no reservation before crossing '+kind+' tangent');assert(p.y>y,'walker did not traverse '+kind+' tangent');assert(!p.crossingJunction,'completed tangent claim not released');
 const blocked={x,y,tx:x,ty:50+.005,state:'walk',sp:1,vx:0,vy:1,ph:0,fx:0,fy:1};const saved=Drivers.reservePedestrianCrossing;Drivers.reservePedestrianCrossing=()=>false;try{R.moveTo(blocked,blocked.tx,blocked.ty,.01,.001);assert(blocked.y===y,'denied '+kind+' claim did not stop tangent crossing');}finally{Drivers.reservePedestrianCrossing=saved;}
}
try{run('road');run('rail');
 StreetGeometry.nearby=()=>[];StreetGeometry.carriageway=()=>false;RailGeometry.nearest=()=>null;RailGeometry.edges=()=>[];
 StreetGeometry.custom=(g,x,y)=>x===51&&y===50?1:0;StreetGeometry.paintedCarriageway=(g,x,y)=>x>=51&&x<52&&y>=50&&y<51;
 const p={x:50.995,y:50.006,tx:51.005,ty:49.996,state:'walk',sp:1,vx:Math.SQRT1_2,vy:-Math.SQRT1_2,ph:0,fx:1,fy:-1};
 assert(!R.onCarriageway(p.x,p.y)&&!R.onCarriageway(p.tx,p.ty),'painted fixture endpoints not clear');assert(R.crossingStepIntersects(p,p.tx,p.ty),'swept query missed painted corner');
 const before=calls;R.moveTo(p,p.tx,p.ty,.02,.001);assert(calls>before&&p.x>50.995,'painted corner crossed without reservation');
 }finally{StreetGeometry.nearby=old.nearby;StreetGeometry.carriageway=old.carriageway;StreetGeometry.paintedCarriageway=old.painted;StreetGeometry.paintedConnections=old.connections;StreetGeometry.custom=old.custom;RailGeometry.nearest=old.nearest;RailGeometry.edges=old.edges;Drivers.reservePedestrianCrossing=old.reserve;}
return {road:true,rail:true,painted:true,reservations:calls};
`;
console.log('swept crossing checks passed:',run(swept));
const rail=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
R.walkable=()=>true;R.nearPeds=()=>[];R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.pedRoute=(p,x,y)=>[{x,y}];
Drivers.update(0,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__indexVehicles();let f=null;
for(const t of Trams.__fleet())for(let s=3;s<t.path.len-.5;s+=.2){const q=Trams.__pointAt(t.path,s);if(!R.onTrack(q.x,q.y)||R.onCarriageway(q.x,q.y))continue;
 for(const d of [.3,.45,.6,.8]){const a={x:q.x-q.dy*d,y:q.y+q.dx*d},b={x:q.x+q.dy*d,y:q.y-q.dx*d};if(R.onTrack(a.x,a.y)||R.onTrack(b.x,b.y)||R.onCarriageway(a.x,a.y)||R.onCarriageway(b.x,b.y))continue;
 const movement=R.crossingMovement({...a,path:[b]},b.x,b.y);if(movement){f={a,b,q,t,s};break;}}if(f)break;}
assert(f,'no railway-only crossing fixture');const p={...f.a,tx:f.b.x,ty:f.b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};let claimed=false,entered=false,released=false;
for(let i=0;i<2000;i++){R.moveTo(p,f.b.x,f.b.y,.02,.01);if(p.crossingMovement)claimed=true;if(R.onTrack(p.x,p.y))entered=true;if(claimed&&!p.crossingMovement){released=true;break;}}
assert(claimed&&entered&&released,'rail-only route did not claim, traverse and release');
const tr=f.t,all=Trams.__fleet();all.splice(0,all.length,tr);tr.path={...tr.path,stops:[]};tr.dir=1;tr.s=f.s-2;tr.dwell=0;tr.speed=.42;
const walker={...f.a,tx:f.b.x,ty:f.b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};let tramHeld=0,overlaps=0,active=false,clear=false;
for(let i=0;i<1200;i++){
 const old=tr.s;Trams.update(.05);R.networkTrams=Trams.list();R.moveTo(walker,f.b.x,f.b.y,.01,.01);
 if(walker.crossingMovement){active=true;if(tr.s===old)tramHeld++;}else if(active){clear=true;break;}
 const t=R.networkTrams[0];if(VehicleGeometry.intersectsDisc('tram',walker.x,walker.y,.10,t.x,t.y,Math.atan2(t.dy,t.dx)))overlaps++;
}
assert(active&&clear&&tramHeld>0&&overlaps===0,'real rail crossing did not safely hold tram and clear: '+JSON.stringify({active,clear,tramHeld,overlaps}));
const old=tr.s;Trams.update(.05);assert(tr.s>old,'tram did not resume after real rail crossing');

tr.s=f.s-1.2;tr.dwell=0;const stranded={x:f.q.x,y:f.q.y,tx:f.b.x,ty:f.b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};let emergency=false,railExit=false,emergencyHeld=0,railOverlap=0;
for(let i=0;i<1200;i++){const old=tr.s;Trams.update(.05);R.networkTrams=Trams.list();R.moveTo(stranded,stranded.tx,stranded.ty,.01,.01);if(stranded.crossingEmergencyId){emergency=true;if(tr.s===old)emergencyHeld++;}else if(emergency){railExit=true;break;}const t=R.networkTrams[0];if(VehicleGeometry.intersectsDisc('tram',stranded.x,stranded.y,.10,t.x,t.y,Math.atan2(t.dy,t.dx)))railOverlap++;}
assert(emergency&&railExit&&emergencyHeld>0&&railOverlap===0,'stranded rail walker recovery failed: '+JSON.stringify({emergency,railExit,emergencyHeld,railOverlap}));
return {claimed,entered,released,tramHeld,overlaps,resumed:true,emergency,railExit,emergencyHeld,railOverlap,point:f.q};
`;
console.log('rail crossing checks passed:',run(rail));
const tram=`
const assert=(x,s)=>{if(!x)throw Error(s)};
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[]};Drivers.update(0,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__indexVehicles();
const all=Trams.__fleet(),tr=all.find(t=>t.path.len>7);assert(tr,'no real tram route');
all.splice(0,all.length,tr);tr.path={...tr.path,stops:[]};tr.s=1;tr.dir=1;tr.dwell=0;tr.speed=.42;
const target=Trams.__pointAt(tr.path,3),perp={x:-target.dy*.3,y:target.dx*.3};
const movement={radius:.14,segments:[[{x:target.x-perp.x,y:target.y-perp.y},{x:target.x+perp.x,y:target.y+perp.y}]]};
const ped={};R.networkTrams=[{x:target.x,y:target.y,dx:target.dx,dy:target.dy}];assert(!Drivers.reservePedestrianCrossing(ped,target.x,target.y,movement,R),'occupied tram crossing was admitted');R.networkTrams=[];assert(Drivers.reservePedestrianCrossing(ped,target.x,target.y,movement,R),'pedestrian failed to reserve crossing ahead of tram');
let moved=false,held=false;
for(let i=0;i<80;i++){const before=tr.s;Trams.update(.05);if(tr.s>before)moved=true;else held=true;
 const p=Trams.__pointAt(tr.path,tr.s);assert(!movement.segments.some(seg=>{const a=seg[0],b=seg[1],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<.14+.145;}),'tram entered reserved corridor');}
assert(moved&&held,'tram did not approach and stop for claim');const blockedAt=tr.s;Drivers.__releaseJunction(ped);Trams.update(.05);assert(tr.s>blockedAt,'tram did not resume after crossing');
// A real stop on the same path is still detected on crossing and emits once.
tr.path.stops=[{s:tr.s+.12,n:'test platform'}];let stops=0;const off=Trams.onStop(()=>stops++);
for(let i=0;i<30&&!tr.dwell;i++)Trams.update(.05);off();assert(tr.dwell>0&&tr.at?.n==='test platform'&&stops===1,'tram stop/dwell event changed');
Trams.setLive([{num:'live-test',x:target.x,y:target.y,dx:1,dy:0}]);const before=Trams.list().find(q=>q.num==='live-test');Trams.update(.05);const after=Trams.list().find(q=>q.num==='live-test');assert(before&&after&&before.x===after.x&&before.y===after.y&&after.source==='live','claim handling altered live observation');Trams.setLive(null);
return {moved,held,resumed:true,stops,dwell:tr.dwell,liveUnchanged:true};
`;
console.log('tram crossing checks passed:',run(tram));
function midblock(gap,step,speed,expectVehicle,expectPed){
const source=`
const assert=(x,s)=>{if(!x)throw Error(s)};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
R.walkable=()=>true;R.onTrack=()=>false;R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.pedRoute=(p,x,y)=>[{x,y}];
Drivers.update(0,R);Drivers.buses.splice(0,Drivers.buses.length);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest();let fixture=null;
for(const e of graph.edges){
 if(e.closed||e.round||e.len<4)continue;
 const next=e.b.out.find(q=>q!==e.twin&&!q.closed&&!q.round&&graph.legalTurn(e,q,'sedan'));if(!next)continue;
 const lane=graph.laneOffset(e,0,'sedan'),s=e.len*.5,mid=Drivers.place({kind:'sedan',e,next,lane:lane.idx,off:lane.off,s});
 for(const d of [.65,.8,1,1.3]){
  const a={x:mid.x-e.dy*d,y:mid.y+e.dx*d},b={x:mid.x+e.dy*d,y:mid.y-e.dx*d};
  if(R.onCarriageway(a.x,a.y)||R.onCarriageway(b.x,b.y)||!R.onCarriageway(mid.x,mid.y))continue;
  const mv=R.crossingMovement({...a,path:[b]},b.x,b.y);if(!mv)continue;
  fixture={e,next,lane,s,mid,a,b};break;
 }
 if(fixture)break;
}
assert(fixture,'no midblock fixture');const {e,next,lane,s,mid,a,b}=fixture;
const car={id:'midblock-car',kind:'sedan',e,next,s:s-${gap},off:lane.off,lane:lane.idx,v:${speed},speed:${speed},seed:4,distance:0,stuck:0,junctions:new Set()};
const p={x:a.x,y:a.y,tx:b.x,ty:b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};R.peds=[p];Drivers.fleet.splice(0,Drivers.fleet.length,car);
let reserved=false,collisions=0,moved=0,vehicleHeld=0,pedHeld=0;
for(let i=0;i<400;i++){
 g.vt=i*.05;R.buildPedGrid();R.moveTo(p,b.x,b.y,${step},.01);reserved||=!!p.crossingJunction;
 if(p.waitFor==='traffic'&&!p.crossingJunction)pedHeld++;
 Drivers.update(.05,R);if(car.waitReason==='crossing'&&p.crossingJunction&&Drivers.__pedestrianClaimBlocksVehicle(car,car.kind,Drivers.place(car),.05))vehicleHeld++;const pose=Drivers.place(car);moved=car.distance;
 if(VehicleGeometry.intersectsDisc('sedan',p.x,p.y,.1,pose.x,pose.y,pose.ang))collisions++;
 if(Math.hypot(p.x-b.x,p.y-b.y)<.14)break;
}
assert(collisions===0,'midblock collision');assert(reserved,'crossing not reserved');
if(${expectVehicle})assert(vehicleHeld>0,'active claim did not hold approaching car');
if(${expectPed})assert(pedHeld>0,'indexed vehicle did not hold pedestrian admission');
return {reserved,collisions,vehicleHeld,pedHeld,moved,walked:Math.hypot(p.x-a.x,p.y-a.y),endDistance:Math.hypot(p.x-b.x,p.y-b.y),edge:e.uid};
`;
return run(source);
}
console.log("Midblock acquisition checks passed:",midblock(.4,.01,.4,0,1),midblock(1.7,.06,1,1,0));
run(`
const R=Object.create(Renderer.prototype),p={x:.005,y:0};
R.g={roadRevision:1};R.onTrack=()=>false;R.onCarriageway=x=>x<0;
if(R.crossingMovement(p,.1,0))throw Error('clear kerb needs no claim');
p.x=-.005;
const recovery=R.crossingMovement(p,.1,0);
if(!recovery||recovery.points[0].x!==p.x||recovery.points.at(-1).x<0)
  throw Error('cached clear path hid short kerb recovery');
`);
