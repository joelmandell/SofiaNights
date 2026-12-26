'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
const queue=new Map(),junction='355000,291800';
let coach,van,vanStart,semi,coach72,throughDistance,exitDistance;
for(let step=1;step<=1500;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===140){
  semi=Drivers.fleet.find(c=>c.id==='car:95');
  coach72=Drivers.buses.find(b=>b.id==='sim:bus:72:shape:1m2g6f7:0:0');
  assert(semi&&coach72&&semi.e.id==='osm:23129609:segment:0:forward');
 }
 if(step>=140&&step<=580){
  assert(!coach72.retired);
  // The straight route now reaches the southern boundary before the
  // bus finishes crossing. Require the complete trip and normal fade.
  if(semi.e.sourceWayId==='1050186713')throughDistance=semi.distance;
  if(semi.retiring){
   assert.equal(semi.retiring.reason,'boundaryExit');
   assert.equal(semi.e.b.y,GRID);
   assert(semi.distance>throughDistance+4);
   exitDistance=semi.distance;
  }else assert(Drivers.fleet.includes(semi));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(semi.kind,Drivers.place(semi),coach72.kind,Drivers.placeBus(coach72)),
    'semi obstructed route 72 at '+g.vt);
  if(step===240)assert(!semi.junctions?.has('56400,905900'),'trailer still holds upstream signal');
  if(step===580)assert(coach72.s>9,'route 72 failed to clear the second light');
 }
 if(step===800){
  assert(Number.isFinite(exitDistance)&&!Drivers.fleet.includes(semi),'trailer did not complete its southbound trip');
  assert.equal(semi.distance,exitDistance);
  assert(!semi.junctions?.size);
 }
 if(step===900){
  coach=Drivers.buses.find(b=>b.id==='sim:bus:11:shape:54v30m:0:0');
  van=Drivers.fleet.find(c=>c.id==='car:47');
  assert(coach&&van&&coach.s<25.78,'missing route 11 approach');
  vanStart=van.distance;
 }
 if(coach&&!coach.retired&&Drivers.fleet.includes(van)){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,Drivers.placeBus(coach),van.kind,Drivers.place(van)),
    'route 11 clipped van at '+g.vt);
 }
 if(step===800){
  for(const id of ['car:41','car:10']){
   const car=Drivers.fleet.find(c=>c.id===id);
   assert(car,'missing queued vehicle '+id);
   queue.set(car,car.distance);
  }
  const leader=Drivers.buses.find(b=>b.id==='sim:bus:N2:shape:9rgxig:1:0');
  assert(leader&&leader.s>112,'N2 trapped by following truck');
 }
}
assert(Drivers.fleet.includes(van)&&van.distance>vanStart+1,'van failed to resume after route 11');
assert(coach.s>=coach.r.len-1e-6&&!coach.recoveryReason,'route 11 failed to clear the adjacent signal and reach the edge');
for(const [car,distance] of queue){
 assert(Drivers.fleet.includes(car),car.id+' removed from traffic');
 assert(!car.junctions?.has(junction),car.id+' held upstream crossing');
 assert(car.distance-distance>5,car.id+' remained in junction queue');
}
console.log('N2 and following vehicles cleared the paired junctions');
`)(assert);

// Route 200 and a westbound van use perpendicular one-way streets.
// Both must be able to pass the other's actual waiting position.
new Function('assert',prefix+code.replace('__busRoutes:', '__line:entryStopLine, __busRoutes:')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(q=>q.id==='osm:'+id+':segment:0:forward');
const e=edge(20309506),next=edge(362916614),kind='van';
const b=Drivers.buses.find(b=>b.id==='sim:bus:200:shape:8ehxjl:1:0');
const event=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===30.03&&q.node.y===16.14);
const line=e.len-Drivers.__line(e,next,VehicleGeometry.size(kind).l);
const busLine=event.s-VehicleGeometry.size(b.kind).l-Math.max(.045,event.setback||0);
const {off,idx:lane}=graph.laneOffset(e,0,kind);
const van=s=>Drivers.place({kind,e,next,s,off,lane});
const coach=s=>Drivers.placeBus({...b,s,bay:0});
const clear=(p,q)=>!VehicleGeometry.vehicleFootprintsOverlap(kind,p,b.kind,q);
for(let i=-80;i<=80;i++){
 assert(clear(van(line),coach(event.s+i*.01)),'route 200 hit waiting van at '+i);
 if(i<=0)assert(clear(van(e.len+i*.01),coach(busLine)),'van hit waiting route 200 at '+i);
}
`)(assert);

// Route 79 waits for rail clearance on an offset lane. A following
// semi must not hold the previous signal while queued behind it.
new Function('assert',prefix+code.replace('__busRoutes:', '__line:entryStopLine, __busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(q=>q.id==='osm:'+id+':segment:0:forward');
const e=edge(951268078),next=edge(951268898),kind='semi',lane=0;
const b=Drivers.buses.find(b=>b.r.id==='79:shape:1yckbqu');
const event=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===81.13&&q.node.y===21.18);
const line=e.len-Drivers.__line(e,next,VehicleGeometry.size(kind).l);
const {off}=graph.laneOffset(e,lane,kind);
for(const actor of [...Drivers.fleet,...Drivers.buses])Drivers.__releaseJunction(actor);
const truck={...Drivers.fleet.find(c=>c.kind===kind),e,next,chosen:true,prev:null,off,lane,s:line,
 speed:.4,v:.6,junctions:new Set(),parking:null};
Drivers.fleet.splice(0,Drivers.fleet.length,truck);
Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{s:event.s-VehicleGeometry.size(b.kind).l-.045,wait:0,bay:0});
Drivers.__indexVehicles();
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.b.signal,e.dx,e.dy,i).green);
const scene={g:{vt},networkTrams:[],nearPeds:()=>[]};
Drivers.update(.05,scene);
assert(!Drivers.__junctionHeld(truck,e.b),'truck reserved an exit blocked by route 79');
assert.equal(truck.s,line);
assert(Drivers.__junctionHeld(b,event.node),'coach blocked by its own follower');
for(let i=0;i<120;i++){
 Drivers.update(.05,scene);
 assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(truck),b.kind,Drivers.placeBus(b)));
}
assert(b.s>event.s+1&&truck.e!==e,'queue failed to discharge');
`)(assert);

// Exercise both arrival orders at a turn across route 200. A pedestrian
// holds the car at its line in the car-first case.
for(const carFirst of [true,false])
new Function('assert','carFirst',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const b=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj'),c=Drivers.fleet.find(c=>c.kind===(carFirst?'police':'hatch'));
const {edges}=Drivers.__roundTest(),e=edges.find(e=>e.id==='osm:671908755:segment:0:forward');
const next=e.b.out.find(e=>e.id==='osm:300225753:segment:0:forward');
Drivers.fleet.splice(0,Drivers.fleet.length,c);Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(c,{e,next,chosen:true,prev:null,off:-.065,lane:0,s:carFirst?e.len-.22:1.16,v:.54,speed:.48});
Object.assign(b,{s:carFirst?22.45:23.3019426831387,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let waited=false,turned=false;
for(let i=0;i<250;i++){
 Drivers.update(.05,{g:{vt:(carFirst?37.1:55.1)+i*.05},
  nearPeds:()=>carFirst&&i<45?[{x:e.b.x,y:e.b.y,state:'crossing'}]:[],networkTrams:[]});
 const p=Drivers.place(c),q=Drivers.placeBus(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,b.kind,q));
 if(carFirst&&i<45){
  assert(c.e===e&&c.s<=e.len-.22+1e-6);
  if(b.waitReason==='queue'){assert(b.s<23);waited=true;}
 }
 if(!carFirst&&b.s<23.31&&c.waitReason==='queue'){assert(c.s<1.5);waited=true;}
 if(c.e===next)turned=true;
}
assert(waited&&turned&&b.s>24.5);
`)(assert,carFirst);

// A short link at a split signal cannot fit the nose of a waiting semi.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const edge=id=>Drivers.__roundTest().edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const a=edge(609935109),b=edge(609935112),d=edge(56806552),f=edge(609935113),out=edge(566099550);
const [truck,hatch]=Drivers.fleet;
Drivers.fleet.splice(0,Drivers.fleet.length,truck,hatch);Drivers.buses.length=0;
for(const [c,kind,e,next,s,v] of [[truck,'semi',a,b,.221,.678],[hatch,'hatch',d,f,1.074,.497]]){
 Object.assign(c,{kind,e,next,s,v,speed:v,lane:0,off:-.13,chosen:true,prev:null,routeEdges:[next,out],goal:out.b});
}
Drivers.__indexVehicles();
let staged=false,entered=false;
for(let i=0;i<420;i++){
 Drivers.update(.05,{g:{vt:163.1+i*.05},nearPeds:()=>[],networkTrams:[]});
 const p=Drivers.place(truck),q=Drivers.place(hatch);
 if(truck.e===a&&truck.waitReason==='signal'){
  assert(a.len-truck.s>.3);
  staged=true;
 }
 if(truck.e===b){
  assert(Drivers.__junctionHeld(truck,b.b));
  entered=true;
 }
 assert(!VehicleGeometry.vehicleFootprintsOverlap(truck.kind,p,hatch.kind,q),'overlap '+i);
}
assert(staged&&entered&&truck.distance>3&&hatch.distance>3);
`)(assert);

// Two trucks taking different exits still share the approach during a red.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const edge=id=>Drivers.__roundTest().edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(56806552),link=edge(609935113),out=edge(157755990),turn=edge(609935111);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(0,Drivers.fleet.length,a,b);Drivers.buses.length=0;
for(const [c,next,s] of [[a,link,e.len-.35],[b,turn,e.len-1.025]]){
 Object.assign(c,{kind:'semi',e,next,s,v:.55,speed:0,lane:0,off:-.13,chosen:true,prev:null,routeEdges:c===a?[link,out]:[turn],goal:c===a?out.b:turn.b});
}
Drivers.__indexVehicles();
let held=false;
for(let i=0;i<320;i++){
 Drivers.update(.05,{g:{vt:194.5+i*.05},nearPeds:()=>[],networkTrams:[]});
 const p=Drivers.place(a),q=Drivers.place(b);
 if(a.e===link&&a.waitReason==='signal'&&b.e===e)held=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q),'overlap '+i);
}
assert(held&&a.e!==link&&b.e!==e);
`)(assert);

// A taxi on the eastbound approach must not queue on either tram rail
// while another movement holds the far side of the split signal.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const edge=id=>Drivers.__roundTest().edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const a=edge(609935109),b=edge(609935112),link=edge(566099550),exit=edge(609935114);
const c=Drivers.fleet[0],blocker={distance:0};
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'taxi',e:a,next:b,s:a.len-.25,v:.642,speed:0,lane:0,off:-.13,
 chosen:true,prev:null,routeEdges:[b,link,exit],goal:exit.b});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(blocker,link.b,1));
let crossed=false;
for(let i=0;i<460;i++){
 const t=63.55+i*.05;
 if(i===90)Drivers.__releaseJunction(blocker);
 Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 if(i<90){
  assert(c.e===a,'taxi entered without a reserved rail exit at '+t);
  assert(!Drivers.__junctionHeld(c,b.b),'failed claim retained the first box');
 }
 if(c.e===b||c.e===link){
  assert(Drivers.__junctionHeld(c,link.b),'lost far-side reservation');
  assert(c.speed>.1,'stopped on the tram crossing');
 }
 if(c.e===exit)crossed=true;
}
assert(crossed,'taxi did not clear the tracks');
assert(!Drivers.__junctionHeld(c,link.b));
`)(assert);

// The two mapped carriageways run closer than their combined widths.
// Check opposing inner lanes with the widest road bodies.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const west=edge(609935111),east=edge(609935109);
for(const [e,other] of [[east,west],[west,east]]){
 const coach=road=>({kind:'semi',e:road,lane:0,off:laneOffset(road,0,'semi').off});
 const a=coach(e),b=coach(other);
 for(let i=0;i<=100;i++){
  a.s=e.len*i/100;
  const p=Drivers.place(a);
  b.s=Math.max(0,Math.min(other.len,(p.x-other.a.x)*other.dx+(p.y-other.a.y)*other.dy));
  const q=Drivers.place(b);
  assert(VehicleGeometry.roadClear(a.kind,p.x,p.y,p.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,.01),'opposing inner lanes overlap '+i);
 }
}
`)(assert);

// The westbound signal lies between two separate GTFS shapes. Sweep
// actual bogie headings through the bend past every waiting lane.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:609935114:segment:0:reverse');
const prev=e.a.incoming.find(q=>q!==e.twin),next=e.b.out.find(q=>q.one);
const poses=[],lines=new Set();
for(const r of Trams.routes)for(const path of r.paths){
 for(let i=1;i<path.pts.length;i++){
  const a=path.pts[i-1],b=path.pts[i];
  if(Math.min(a[1],b[1])>28||Math.max(a[1],b[1])<26)continue;
  for(let s=path.cum[i-1];s<path.cum[i];s+=.01)for(const d of [-1,1]){
   const p=Trams.__pointAt(path,s,d);
   if(Math.hypot(p.x-e.b.x,p.y-e.b.y)>1.2)continue;
   poses.push({...p,ang:Math.atan2(p.dy,p.dx)});
   lines.add(r.id);
  }
 }
}
assert.deepEqual([...lines].sort(),['TM33','TM34','TM55']);
Drivers.buses.length=0;
const car=Drivers.fleet[0];
Drivers.fleet.splice(1);
for(const kind of ['semi','taxi','hatch'])for(let lane=0;lane<e.lanes;lane++){
 Object.assign(car,{kind,e,lane,off:laneOffset(e,lane,kind).off,prev,prevOff:laneOffset(prev,lane,kind).off,
  next,chosen:true,s:0,speed:.6,v:.6,routeEdges:[next],goal:next.b});
 Drivers.__indexVehicles();
 const tick=t=>Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 for(let j=0;j<60;j++)tick(10+j*.05);
 assert(car.e===e&&car.s>0&&car.waitReason==='signal');
 const p=Drivers.place(car);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 assert(!poses.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.02)),
  'waiting vehicle fouled rail '+[kind,lane]);
 for(let j=0;j<70&&car.e===e;j++)tick(17+j*.05);
 assert(car.e===next,'vehicle failed to depart on green');
 Drivers.__releaseJunction(car);
}
`)(assert);

// A red at the terminal exit must not strand the car across the
// trolleybus turn. A blocked exit on green must also leave entry free.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262');
const next=link.b.out.find(q=>q.sourceWayId==='1510873262');
const c=Drivers.fleet[0],blocker={distance:0};
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'sedan',e,next:link,s:.25,v:.6,speed:.6,lane:1,off:laneOffset(e,1,'sedan').off,
 chosen:true,prev:null,routeEdges:[link,next],goal:next.b});
Drivers.__indexVehicles();
const trolley=Drivers.__busRoutes().find(r=>r.id==='2:shape:1b6pae2');
let entered=false;
for(let i=0;i<510;i++){
 const t=74+i*.05;
 if(i===90)assert(Drivers.__claimJunction(blocker,link.b,1));
 if(i===230)Drivers.__releaseJunction(blocker);
 Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 if(i<230){
  assert(c.e===e&&!Drivers.__junctionHeld(c,e.b),'terminal turn blocked at '+t);
  if(i===60){
   const p=Drivers.place(c);
   for(let s=60;s<trolley.len;s+=.005){
    const q=Drivers.placeBus({r:trolley,s,dir:1,kind:trolley.kind,bay:0});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,trolley.kind,q,.025),'trolley clipped waiting car at '+s);
   }
  }
 }
 if(c.e===link){
  assert(Drivers.__junctionHeld(c,link.b)&&c.speed>.1,'car stopped in trolleybus turn');
  entered=true;
 }
}
assert(entered&&c.e!==link&&!Drivers.__junctionHeld(c,link.b));
`)(assert);

// A left merge from the tunnel crosses a parallel trolleybus lane.
// The following coach must have room to finish passing before entry.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=(id,i=0)=>edges.find(e=>e.id==='osm:'+id+':segment:'+i+':forward');
const e=edge(946378367,2),link=edge(749617826),exit=edge(22729886);
const c=Drivers.fleet[0],b=Drivers.buses.find(b=>b.r.id==='7:shape:k57ogu');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(c,{kind:'semi',e,next:link,s:4.46,v:.553,speed:.553,lane:0,off:laneOffset(e,0,'semi').off,
 chosen:true,prev:null,routeEdges:[link,exit],goal:exit.b});
Object.assign(b,{r:b.r.returnPath,s:29.594,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
for(let j=0;j<240;j++){
 Drivers.update(.05,{g:{vt:122+j*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b)),'tunnel contact '+j);
}
assert(c.e!==e&&c.e!==link&&b.s>33,'stalled tunnel merge');
`)(assert);

// A leader on the second short link can still obstruct the first
// junction even though the immediate exit lane is empty.
new Function('assert',prefix+code.replace('__busRoutes:', 'downstreamSpace,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(280653317),link=edge(19790670),out=edge(882277033),exit=edge(33851629);
const [car,truck]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
Object.assign(car,{kind:'sedan',e:out,next:exit,s:.25,v:.55,speed:0,lane:0,off:laneOffset(out,0,'sedan').off,
 chosen:true,prev:link,prevOff:laneOffset(link,0,'sedan').off,routeEdges:[exit],goal:exit.b});
Object.assign(truck,{kind:'semi',e,next:link,s:e.len-.78,v:.6,speed:.6,lane:0,off:laneOffset(e,0,'semi').off,
 chosen:true,prev:null,routeEdges:[link,out,exit],goal:exit.b});
Drivers.__indexVehicles();
assert(!Drivers.downstreamSpace(e.b,link.dx,link.dy,.525,truck),'truck reserved blocked exit');
Object.assign(car,{e:link,next:out,s:.497,prev:e,off:laneOffset(link,0,'sedan').off});
Drivers.__indexVehicles();
assert(!Drivers.downstreamSpace(e.b,link.dx,link.dy,.525,truck),'truck entered behind moving leader');
Drivers.fleet.splice(0,1);Drivers.__indexVehicles();
assert(Drivers.downstreamSpace(e.b,link.dx,link.dy,.525,truck));
`)(assert);

// The Pirotska spur crosses both southbound lanes. Stage upstream
// of the merge until the truck can reach the far signal on green.
for(const [kind,out,side,inbound] of [['semi',672924372,false],['sedan',672924362,false],['police',672924372,true],['sedan',672924372,false,true],['police',672924372,true,true]])
new Function('assert','kind','out','side','inbound',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(side?1302311015:672924369),branch=edge(1041804302),link=edge(1302311014),spur=edge(672924371),exit=edge(out);
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{e,kind,prev:null,next:side?branch:link,chosen:true,routeEdges:side?[branch,link,spur,exit]:[link,spur,exit],goal:exit.b,
 s:e.len-1.1,speed:.55,v:.55,lane:0,off:laneOffset(e,0,kind).off});
Drivers.__indexVehicles();
const tram=Trams.__fleet().find(q=>q.id===(inbound?'tram:sim:TM28:0:0':'tram:sim:TM51:reverse'));
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
Object.assign(tram,{s:inbound?tram.path.endS-3.25:tram.path.serviceStart,dir:inbound?1:-1,dwell:20});
const R={g:{vt:0},nearPeds:()=>[],networkTrams:Trams.list()};
if(inbound)assert(Math.abs(R.networkTrams[0].turnbackDistance-3.25)<1e-8);
for(let i=0;i<400;i++){
 R.g.vt=i*.05;
 Drivers.update(.05,R);
 assert(c.e===e&&c.s<=e.len-.55-VehicleGeometry.size(kind).l+1e-6,'vehicle queued on the terminal tracks');
}
R.networkTrams=[];
for(let i=400;i<1000&&c.e!==exit;i++){
 R.g.vt=i*.05;
 Drivers.update(.05,R);
 if(c.e===link||c.e===spur){
  assert(Drivers.__junctionHeld(c,spur.b));
  // The short turning exit has no strip. An occupying tram can leave.
  const pose=d=>({x:8.6+d,y:15.9,ang:0});
  assert.equal(Drivers.tramCrossingRoom(pose(0),.02,pose),.02);
 }
 if(c.e===exit)assert(Drivers.phase(spur.b.signal,spur.dx,spur.dy,R.g.vt).green);
}
assert(c.e===exit,'vehicle failed to clear the shared track');
`)(assert,kind,out,side,inbound);

// A semi turns north into the short link ahead of a waiting route 200.
// Sample both bodies while the trailer rotates and waits for green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(671910669),next=edge(671910671),exit=edge(658247782);
const c=Drivers.fleet[0],b=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj');
Drivers.fleet.splice(0,Drivers.fleet.length,c);Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(c,{kind:'semi',e,next,s:.265,v:.668,speed:0,lane:0,off:laneOffset(e,0,'semi').off,
 chosen:true,prev:null,routeEdges:[next,exit],goal:exit.b});
Object.assign(b,{s:22.95,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let held=0;
for(let i=0;i<530;i++){
 Drivers.update(.05,{g:{vt:51.6+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.065),'trailer clipped route 200');
 if(c.e===next&&c.waitReason==='signal'&&b.waitReason)held++;
 if(b.s>25)break;
}
assert(held>20,'missing simultaneous signal hold');
assert(b.s>25&&!b.retired,'route 200 failed to clear after truck');
`)(assert);

// Dondukov bends into a stationary coach queue. The incoming tangent
// misses the bus until the front of a long vehicle is already inside it.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=i=>edges.find(e=>e.id==='osm:554835481:segment:'+i+':reverse');
const e=edge(1),next=edge(0),c=Drivers.fleet[0];
const b=Drivers.buses.find(b=>b.r.id==='200:shape:8ehxjl');
Drivers.fleet.splice(0,Drivers.fleet.length,c);Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(c,{kind:'semi',e,next,s:.25,v:.61,speed:.61,lane:0,off:laneOffset(e,0,'semi').off,
 chosen:true,prev:null,routeEdges:[next],goal:next.b});
Object.assign(b,{s:54.822,wait:8,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let queued=false;
for(let i=0;i<200;i++){
 Drivers.update(.05,{g:{vt:206.5+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b)), 'semi clipped the coach on the bend');
 if(i===80){assert(c.e===e&&c.s>.5&&c.waitReason==='queue');queued=true;b.wait=0;}
}
assert(queued&&c.e!==e&&b.s>55,'queue failed to move after coach departure');
`)(assert);

// Route 79 must stay in the bay while a taxi is alongside, even if the
// front of the queue is blocked. Release the brake when the taxi leaves.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const b=Drivers.buses.find(b=>b.r.id==='79:shape:1yckbqu');
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.length=0;
const stop=b.r.stops.find(q=>Math.abs(q.s-9.99)<.01);
Object.assign(b,{s:stop.s,wait:0,bay:1,stopProfileSpeed:0});
const taxi={actor:{kind:'taxi'},kind:'taxi',p:{x:86.09315777095514,y:20.443924911920988,ang:3.0091606527293187}};
const R={g:{vt:226},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<60;i++){
 R.g.vt+=.05;
 Drivers.__tickOfflineBus(.05,R,taxi);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),taxi.kind,taxi.p),'bus merged into taxi');
 assert.equal(b.s,stop.s);
}
// The rear still occupies the merge lane after the taxi centre passes.
for(let i=0;i<30;i++){
 R.g.vt+=.05;
 taxi.p.x+=.025*Math.cos(taxi.p.ang);taxi.p.y+=.025*Math.sin(taxi.p.ang);
 Drivers.__tickOfflineBus(.05,R,taxi);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),taxi.kind,taxi.p),'clipped departing taxi');
}
for(let i=0;i<40;i++){R.g.vt+=.05;Drivers.__tickOfflineBus(.05,R);}
assert(b.s>stop.s+.4&&b.bay<.1,'coach did not resume after taxi left');
`)(assert);

// A passing tram delayed N2 until the eastbound truck's green.
// Both movements need the same two boxes despite distinct node objects.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const edge=id=>Drivers.__roundTest().edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const a=edge(609935109),b=edge(609935112),link=edge(566099550),exit=edge(609935114);
const c=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='N2:shape:kspxwl');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Drivers.buses.length,bus);
Object.assign(c,{kind:'semi',e:a,next:b,s:a.len-.38,v:.678,speed:0,lane:0,off:-.13,
 chosen:true,prev:null,routeEdges:[b,link,exit],goal:exit.b});
Object.assign(bus,{s:26.77649520155855,bay:0,wait:0,stopProfileSpeed:bus.v,waitReason:'rail-crossing'});
Drivers.__indexVehicles();
let cleared=false;
for(let i=0;i<420;i++){
 Drivers.update(.05,{g:{vt:191.5+i*.05},nearPeds:()=>[],networkTrams:[]});
 if(!i)assert(Drivers.__junctionHeld(bus,link.b),'N2 missed the opening after the tram');
 if(bus.s<28.8)assert(c.e===a,'truck entered the coach sweep');
 if(c.e===exit)cleared=true;
 if(cleared)break;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),bus.kind,Drivers.placeBus(bus)),'truck and N2 overlap');
}
assert(cleared&&bus.s>28.8,'both approaches must clear');
`)(assert);

// Both short Parensov feeders end inside the boulevard's through lanes.
for(const [approach,last,lane] of [[503016700,1340857572,0],[280465080,1340857571,0],[280465080,1340857571,1]]){
new Function('assert','approach','last','lane',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(approach),link=edge(last),out=link.b.out.find(e=>e.direction==='reverse');
for(const arm of link.b.incoming.filter(a=>!a.one)){
 const van=VehicleGeometry.size("van");
 assert(Drivers.__roundTest().entryStopLine(arm,null,van.l)>=van.l+.37);
}
const c=Drivers.fleet[0],blocker={distance:0};
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'van',e,next:link,s:e.len-.65,v:.6,speed:.6,lane,off:laneOffset(e,lane,'van').off,
 chosen:true,prev:null,routeEdges:[link,out],goal:out.b});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(blocker,link.b,1));
const semi={x:53.977252059750484,y:66.19336052201848,ang:2.305103073102025};
for(let i=0;i<130;i++){
 if(i===50)Drivers.__releaseJunction(blocker);
 Drivers.update(.05,{g:{vt:269+i*.05},nearPeds:()=>[],networkTrams:[]});
 if(i<50){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'semi',semi,.03),'van fouled the through lane');
  assert(c.e===e);
 }
 if(c.e===link)assert(Drivers.__junctionHeld(c,link.b));
}
assert(c.e===out);
`)(assert,approach,last,lane);
}

// The oldest queue at the rail terminal may have a van at its head.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const c=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Drivers.buses.length,bus);
Object.assign(c,{kind:'van',e,next:link,s:e.len-.505,v:.65,speed:0,lane:0,off:laneOffset(e,0,'van').off,
 chosen:true,prev:null,routeEdges:[link,exit],goal:exit.b,stuck:36});
const events=Drivers.__busJunctionEvents(bus.r),i=events.findIndex(q=>q.node.x===50.97&&q.node.y===70.1);
Object.assign(bus,{s:events[i].s-.385,wait:0,bay:0,stopProfileSpeed:bus.v});
Drivers.__indexVehicles();
const R={g:{vt:175.6},networkTrams:[],nearPeds:()=>[]};
assert(!Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6));
assert.equal(bus.approachBlock,'yield');
assert(!Drivers.__junctionHeld(bus,e.b));
for(let j=0;j<440;j++){
 R.g.vt=175.6+j*.05;
 Drivers.update(.05,R);
 if(j===45)assert.equal(c.e,e);
 if(j===110)assert(c.e!==e&&c.e!==link,'van failed to clear on green');
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),bus.kind,Drivers.placeBus(bus)));
}
assert(bus.terminalSince==null&&bus.r.networkReturn&&bus.s>1,'line 8 failed to resume');
`)(assert);

// The northeast approach ends on a short link. Check each lane
// against route 213 while stopped and require release on green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.sourceWayId==='769446293');
const next=e.b.out.find(q=>q.sourceWayId==='256185603');
const bus=Drivers.buses.find(b=>b.r.id==='213:shape:jje8yb');
const signal=Drivers.__busJunctionEvents(bus.r).find(q=>q.node.x===79.55&&q.node.y===59.56);
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
for(const kind of ['semi','hatch'])for(let lane=0;lane<3;lane++){
 Drivers.__releaseJunction(c);
 Object.assign(c,{e,next,kind,lane,s:0,off:laneOffset(e,lane,kind).off,
  prev:e.a.incoming[0],prevOff:laneOffset(e.a.incoming[0],lane,kind).off,chosen:true,routeEdges:[next],goal:next.b,v:.55,speed:0,stuck:0});
 Drivers.__indexVehicles();
 R.g.vt=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(e.b.signal,e.dx,e.dy,t).red);
 for(let i=0;i<60;i++)Drivers.update(.05,R);
 const p=Drivers.place(c);
 assert(c.waitReason==='signal'&&c.s>0);
 for(let j=-120;j<=120;j++){
  const q=Drivers.placeBus({...bus,s:signal.s+j*.01,bay:0});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,bus.kind,q,.025),kind+' overlap lane '+lane);
 }
 R.g.vt=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(e.b.signal,e.dx,e.dy,t).green);
 for(let i=0;i<80&&c.e===e;i++)Drivers.update(.05,R);
 assert.equal(c.e.id,next.id,'vehicle did not leave on green');
}
`)(assert);

// Projected and vertex-aligned approaches share the same clearance.
// Sweep each crossing service past each stopped bus before release.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const crossing=b=>Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===79.55&&q.node.y===59.56);
const vehicles=Drivers.buses.filter(b=>!b.slot&&crossing(b));
assert.equal(vehicles.length,35);
assert.equal(vehicles.filter(b=>b.num==='75').length,1);
Drivers.fleet.length=0;
for(const b of vehicles){
 const e=crossing(b);
 Drivers.buses.splice(0,Drivers.buses.length,b);
 Object.assign(b,{s:e.s-1.3,wait:0,bay:0,stopProfileSpeed:b.v});
 Drivers.__indexVehicles();
 const R={g:{vt:Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(e.sig,e.dx,e.dy,t).red)},nearPeds:()=>[],networkTrams:[]};
 for(let j=0;j<60;j++)Drivers.__tickOfflineBus(.05,R);
 const p=Drivers.placeBus(b);
 assert.equal(b.waitReason,'signal');
 assert(b.s>e.s-1.3&&b.s<e.s);
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 for(const other of vehicles){
  const q=crossing(other);
  if(Math.abs(e.dx*q.dx+e.dy*q.dy)>.5)continue;
  for(let j=-100;j<=100;j++){
   const pose=Drivers.placeBus({...other,s:q.s+j*.01,bay:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,other.kind,pose,.025),b.r.id+' obstructed '+other.r.id);
  }
 }
 R.g.vt=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(e.sig,e.dx,e.dy,t).green);
 for(let j=0;j<90&&b.s<e.s+.2;j++)Drivers.__tickOfflineBus(.05,R);
 assert(b.s>e.s,b.r.id+' did not clear the signal');
 Drivers.__releaseJunction(b);
}
`)(assert);

// A short intermediate road cannot store a semi. The follower must
// see the vehicle at the far red line before reaching that link.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.sourceWayId===String(id));
const approach=edge(673724110),link=edge(1131623868),last=edge(769446293),exit=edge(256185603);
const [leader,follower]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function stage(c,e,s,route){
 Object.assign(c,{kind:'semi',e,s,routeEdges:route,next:route[0],goal:exit.b,chosen:true,prev:null,
  lane:0,off:laneOffset(e,0,'semi').off,v:.55,speed:0,stuck:0});
}
stage(leader,last,0,[exit]);
stage(follower,approach,.05,[link,last,exit]);
Drivers.__indexVehicles();
const time=aspect=>Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(last.b.signal,last.dx,last.dy,t)[aspect]);
const R={g:{vt:time('red')},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<100;i++){
 Drivers.update(.05,R);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(leader),'semi',Drivers.place(follower),.025),'semi queue overlap');
}
assert(leader.waitReason==='signal'&&follower.waitReason==='queue');
assert(follower.e===approach&&follower.s>.6,'unexpected upstream queue position');
R.g.vt=time('green');
for(let i=0;i<150&&follower.e!==exit;i++)Drivers.update(.05,R);
assert(follower.e===exit,'short-link queue did not clear');
`)(assert);

// A turning 213 holding the feeder must not lock route 280 in the
// through lane. The original circular envelopes overlapped here.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const turn=Drivers.buses.find(b=>b.r.id==='213:shape:jje8yb');
const straight=Drivers.buses.find(b=>b.r.id==='280:shape:1wvya6g');
const at=(b,x)=>Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===x);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,turn,straight);
const feeder=at(turn,79.12),exit=at(straight,79.55);
Object.assign(turn,{s:feeder.s-.385,wait:0,bay:0});
Object.assign(straight,{s:exit.s-.34-exit.setback,wait:0,bay:0});
Drivers.__indexVehicles();
const R={g:{vt:40},nearPeds:()=>[],networkTrams:[]};
assert(Drivers.__reserveVehicleCrossing(turn,feeder.node,.385,.34,R,feeder));
assert(Drivers.__reserveVehicleCrossing(straight,exit.node,.34+exit.setback,.34,R,exit));
for(let i=0;i<=60;i++)for(let j=0;j<=60;j++){
 const p=Drivers.placeBus({...turn,s:turn.s+(feeder.s+.56-turn.s)*i/60});
 const q=Drivers.placeBus({...straight,s:straight.s+(exit.s+.56-straight.s)*j/60});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(turn.kind,p,straight.kind,q,.06));
}
`)(assert);

// Serdika staggered signals. Test each waiting lane against both
// eastbound strips, with long northbound vehicles staged upstream.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(q=>q.sourceWayId===String(id));
const approach=edge(1198210004),north=edge(457343665),east=edge(566099550),exit=edge(609935114);
const red=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(north.b.signal,north.dx,north.dy,t).red);
function waiting(e,lane,kind){
 const body=VehicleGeometry.size(kind).l;
 const prev=e===north?approach:null;
 const c={kind,e,lane,next:exit,prev,off:graph.laneOffset(e,lane,kind).off,
  prevOff:prev&&graph.laneOffset(prev,lane,kind).off,s:e.len-graph.entryStopLine(e,exit,body)};
 if(e===north&&['semi','van'].includes(kind)){
  Object.assign(c,{e:approach,prev:null,off:c.prevOff,next:north,routeEdges:[north,exit],v:.5});
  const remain=graph.entryStopLine(approach,north,body);
  c.s=approach.len-remain;
  assert.equal(Drivers.__shortRoom(c,remain,body,red,null,1,.05),0);
  assert.equal(c.waitReason,'signal');
 }
 return Drivers.place(c);
}
for(const a of ['semi','sedan','police','hatch','van'])for(const b of ['semi','sedan','police','hatch','van']){
 for(let i=0;i<north.lanes;i++)for(let j=0;j<east.lanes;j++){
  const p=waiting(north,i,a),q=waiting(east,j,b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a,p,b,q,.005),'Serdika waiting contact '+[a,b,i,j]);
 }
}
`)(assert);

// Both Tsar Osvoboditel feeder links end inside the line 9 sweep.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const routes=[...new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(r=>r?.num==='9'))];
const coaches=routes.map(r=>({r,event:Drivers.__busJunctionEvents(r).find(q=>q.node.x===52.36&&q.node.y===38.34)})).filter(b=>b.event);
assert.equal(coaches.length,4);
const arms=graph.edges.filter(e=>e.b.x===52.36&&e.b.y===38.34&&e.len<.4);
assert.equal(arms.length,2);
for(const link of arms){
 const e=link.a.incoming.find(a=>a.b===link.a&&a.a!==link.b);
 const exit=link.b.out.find(a=>a.dx*link.dx+a.dy*link.dy>.99);
 const red=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red);
 for(const kind of ['sedan','semi','van']){
  const body=VehicleGeometry.size(kind).l;
  const lane=graph.laneOffset(e,0,kind);
  const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:lane.off,v:.5};
  let held;
  for(let i=100;i>=0;i--){
   const remain=i*.005;
   c.s=e.len-remain;
   const room=Drivers.__shortRoom(c,remain,body,red,null,1,.05);
   if(room<1){c.s+=room;held=Drivers.place(c);break;}
  }
  assert(held&&c.waitReason==='signal','short feeder entered on red');
  for(const {r,event} of coaches){
   const coach=s=>Drivers.placeBus({r,kind:'trolleybus',s,bay:0});
   const stopped=coach(event.s-VehicleGeometry.size('trolleybus').l-event.setback);
   for(let j=-60;j<=60;j++){
    const moving=coach(event.s+j*.02);
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,held,'trolleybus',moving,.01),'coach crossed waiting car');
    const d=j*.02,road=d< -link.len?e:d<0?link:exit;
    const at=d< -link.len?e.len+link.len+d:d<0?link.len+d:d;
    const car=Drivers.place({kind,e:road,s:at,off:graph.laneOffset(road,0,kind).off,lane:0});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,'trolleybus',stopped,.01),'car crossed waiting coach');
   }
  }
 }
}
`)(assert);

// A semi must allow for a tram still rounding the bend as the two
// lights open. It must leave the approach on the next usable window.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset,entryStopLine}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const a=edge(609935109),b=edge(609935112),link=edge(566099550),exit=edge(609935114),end=edge(477273085);
const c=Drivers.fleet[0],tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:0:0');
Trams.__fleet().splice(0,Trams.__fleet().length,tr);
Object.assign(tr,{s:95.6367863138,speed:.378,dir:1,dwell:0,parked:false,at:null});
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'semi',e:a,next:b,s:a.len-.38,v:.587676,speed:0,lane:0,
 off:laneOffset(a,0,'semi').off,chosen:true,prev:null,routeEdges:[b,link,exit,end],goal:end.b});
Drivers.__indexVehicles();
const west=exit.twin,kind='police';
const waiting=Drivers.place({kind,e:west,lane:0,off:laneOffset(west,0,kind).off,
 s:west.len-entryStopLine(west,west.b.out.find(e=>e.one),VehicleGeometry.size(kind).l)});
let held=false,cleared=false;
for(let i=0;i<500;i++){
 const networkTrams=Trams.list(),t=networkTrams[0];
 Drivers.update(.05,{g:{vt:63.55+i*.05},nearPeds:()=>[],networkTrams});
 const p=Drivers.place(c);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'tram',{...t,ang:Math.atan2(t.dy,t.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,kind,waiting));
 if(c.e===a&&c.waitReason==='tram')held=true;
 if(c.e===end){cleared=true;break;}
 Trams.update(.05);
}
assert(held&&cleared&&!c.retiring,'tram approach did not resolve');
`)(assert);

// At Botev, sweep the turning trailer up to the downstream stop line.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset,entryStopLine}=Drivers.__roundTest();
const edge=(id,i=0)=>edges.find(e=>e.id==='osm:'+id+':segment:'+i+':forward');
const e=edge(1167966916),turn=edge(672999662),out=edge(672925847);
const off=laneOffset(turn,0,'semi').off,poses=[];
for(let s=0;s<turn.len;s+=.005)poses.push(Drivers.place({kind:'semi',e:turn,next:out,lane:0,s,off}));
for(let s=0;s<out.len;s+=.005)poses.push(Drivers.place({kind:'semi',e:out,prev:turn,prevOff:off,lane:0,s,off:laneOffset(out,0,'semi').off}));
for(const kind of ['police','semi','hatch','van'])for(const lane of [0,1]){
 const s=e.len-entryStopLine(e,out,VehicleGeometry.size(kind).l);
 assert(s>0);
 const p=Drivers.place({kind,e,next:out,lane,s,off:laneOffset(e,lane,kind).off});
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.01),'Botev trailer contact');
}
`)(assert);

// A red signal on either short Vasil Levski link can leave the rear
// of a truck inside the upstream box. Check every incoming lane.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
for(const [id,seg,stub] of [['672349357',0,'546579788'],['19790306',2,'258888366']]){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.sourceSegment===seg);
 const link=e.b.out.find(e=>e.sourceWayId===stub);
 assert(link.b.signal);
 const stop=link.len-g.entryStopLine(link,null,VehicleGeometry.size('semi').l);
 // A blocked turn can stop at the very start of the connector.
 // Include the exact signal line as well as the complete turn blend.
 for(const s of [stop,...Array.from({length:51},(_,i)=>link.len*i/50)]){
  for(const prev of e.b.incoming)for(let lane=0;lane<prev.lanes;lane++){
   const off=g.laneOffset(link,lane,'semi').off;
   const truck=Drivers.place({e:link,prev,prevOff:g.laneOffset(prev,lane,'semi').off,s,lane,off,kind:'semi'});
   for(const kind of ['semi','van','sedan','police','hatch'])for(let i=0;i<e.lanes;i++)for(const next of e.b.out){
    const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    const p=Drivers.place({kind,e,s:e.len-line,lane:i,off:g.laneOffset(e,i,kind).off,next});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',truck,.025),'trailer overhang '+id);
   }
  }
 }
}
`)(assert);
// Sweep every westbound public transport path past both lanes of
// the southbound red at Rakovski and Patriarch Evtimiy.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='459903185'&&e.direction==='reverse');
const crossing=[];
for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
 if(ev.node.x!==e.b.x||ev.node.y!==e.b.y||ev.dx>-.85)continue;
 for(let i=-60;i<=60;i++){
  crossing.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.02,bay:0})]);
 }
}
assert(crossing.length);
for(const kind of ['semi','sedan','taxi','police','hatch'])for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [bus,q] of crossing)
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,bus,q,.015),'Rakovski red '+kind+' / '+bus);
}
const north=e.b.incoming.find(a=>a.sourceWayId==='459903184');
const west=e.b.out.find(a=>a.sourceWayId==='255067192');
for(const kind of ['semi','van','sedan'])for(let lane=0;lane<north.lanes;lane++){
 const s=north.len-g.entryStopLine(north,west,VehicleGeometry.size(kind).l);
 const waiting=Drivers.place({kind,e:north,next:west,s,lane,off:g.laneOffset(north,lane,kind).off});
 for(const turn of ['van','police','semi'])for(let j=0;j<e.lanes;j++)for(let i=-50;i<=50;i++){
  const prevOff=g.laneOffset(e,j,turn).off,off=g.laneOffset(west,j,turn).off;
  const q=Drivers.place(i<0?{kind:turn,e,next:west,s:e.len+i*.01,lane:j,off:prevOff}:
    {kind:turn,prev:e,prevOff,e:west,s:i*.01,lane:j,off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,turn,q,.015),'Rakovski turn '+kind+' / '+turn);
 }
}
`)(assert);
// Sweep both through movements at the skewed Tsar Osvoboditel
// crossing against the red queues on the other boulevard.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),node=g.edges.find(e=>e.b.x===68.66&&e.b.y===47.38).b;
assert.equal(node.incoming.length,4);
for(const e of node.incoming){
 const next=node.out.find(a=>e.dx*a.dx+e.dy*a.dy>.9);
 assert(next);
 for(const arm of node.incoming){
  if(Math.abs(e.dx*arm.dx+e.dy*arm.dy)>.8)continue;
  for(let lane=0;lane<arm.lanes;lane++){
   const off=g.laneOffset(arm,lane,'semi').off;
   const s=arm.len-g.entryStopLine(arm,null,VehicleGeometry.size('semi').l);
   const p=Drivers.place({kind:'semi',e:arm,s,lane,off});
   assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
   for(let j=0;j<e.lanes;j++)for(let i=-50;i<=50;i++){
    const prevOff=g.laneOffset(e,j,'semi').off;
    const q=Drivers.place(i<0?{kind:'semi',e,next,s:e.len+i*.02,lane:j,off:prevOff}:
     {kind:'semi',prev:e,prevOff,e:next,s:i*.02,lane:j,off:g.laneOffset(next,j,'semi').off});
    assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'semi',q,.01),'crossing trailer at '+arm.sourceWayId);
   }
  }
 }
}
`)(assert);
// Northbound line 8 must leave the entire line 4 turn clear.
// A turning coach still occupies the crossing after its centre passes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const route=id=>Drivers.__busRoutes().find(r=>r.id===id);
const signal=r=>Drivers.__busJunctionEvents(r).find(q=>q.node.x===68.66&&q.node.y===47.38);
const a=route('4:shape:1740t4b'),b=route('8:shape:6hea8u');
const turn=signal(a),red=signal(b);
const at=(r,s)=>Drivers.placeBus({r,kind:r.kind,s,bay:0});
const waiting=at(b,red.s-red.setback-VehicleGeometry.size(b.kind).l);
const bus={r:a,kind:a.kind,s:turn.s-.89,bay:0,dir:1,distance:0,v:.6};
const R={networkTrams:[],nearPeds:()=>[]};
assert(Drivers.__reserveVehicleCrossing(bus,turn.node,.89,.34,R,turn));
for(let i=-89;i<=150;i++){
 bus.s=turn.s+i*.01;bus.distance=.89+i*.01;
 const p=at(a,bus.s);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,waiting,.015),'line 4 turn at '+i);
 const released=at(b,red.s-red.setback-.34+.12);
 if(VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,released,.015))
  assert(Drivers.__junctionHeld(bus,turn.node),'early release at '+i);
}
assert(!Drivers.__junctionHeld(bus,turn.node));
`)(assert);

// Sweep through services past the Zletovo and Byalo More stop lines.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
for(const id of ['993490740','1183712813']){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
 assert(e&&e.b.signal);
 const crossing=[];
 for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==e.b.x||ev.node.y!==e.b.y||Math.abs(ev.dx*e.dx+ev.dy*e.dy)>.4)continue;
  for(let i=-60;i<=60;i++){
   crossing.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.02,bay:0})]);
  }
 }
 assert(crossing.length);
 for(const kind of ['semi','van','sedan','taxi','police','hatch'])for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
  const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const [bus,q] of crossing)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,bus,q,.015),e.name+' red '+kind+' / '+bus);
 }
}
`)(assert);
// Sweep the fitted cab headings past both Evlogi Georgiev lanes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280990334');
const poses=[],lines=new Set();
for(const r of Trams.routes)for(const path of r.paths){
 for(let i=1;i<path.pts.length;i++){
  const a=path.pts[i-1],b=path.pts[i];
  if(Math.min(a[1],b[1])>e.b.y+2||Math.max(a[1],b[1])<e.b.y-2)continue;
  for(let s=path.cum[i-1];s<path.cum[i];s+=.01)for(const d of [-1,1]){
   const p=Trams.__pointAt(path,s,d);
   if(Math.hypot(p.x-e.b.x,p.y-e.b.y)>1.2)continue;
   poses.push({...p,ang:Math.atan2(p.dy,p.dx)});
   lines.add(r.id);
  }
 }
}
assert(lines.has('TM33'));
for(const kind of ['semi','sedan','taxi','van','police','hatch'])for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.015),kind+' waits on tracks');
}
`)(assert);
// The through queue can clear past a tram held at the switch after
// one missed cycle. An occupied crossing must still block admission.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280990334');
const next=e.b.out.find(e=>e.sourceWayId==='280990332');
const body=VehicleGeometry.size('sedan').l,line=g.entryStopLine(e,next,body);
const car={kind:'sedan',e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0).off,v:.6,distance:0,stuck:0};
const t={x:55.92,y:75.67,dx:.65,dy:.76,speed:.42,source:'sim',clearanceBlocked:true};
const admit=()=>Drivers.__reserveVehicleCrossing(car,e.b,line,body,{nearPeds:()=>[],networkTrams:[t]});
assert(!admit(),'admission before a missed cycle');
car.stuck=18;
t.clearanceBlocked=false;
assert(!admit(),'moving tram must keep priority');
t.clearanceBlocked=true;
assert(admit(),'held tram blocked the entire signal cycle');
const pose=d=>({x:t.x+d*t.dx,y:t.y+d*t.dy,ang:Math.atan2(t.dy,t.dx)});
assert(Drivers.tramCrossingRoom(pose(0),.9,pose,t)<.9);
Drivers.__releaseJunction(car);
Object.assign(t,{x:e.b.x,y:e.b.y});
assert(!admit(),'tram still in the box');
`)(assert);

// Vasil Levski narrows from four lanes to three. A trolleybus waiting
// on the outside may straddle the centreline without blocking lane zero.
new Function('assert',prefix+code.replace('__busRoutes:', 'moveIndexedVehicle,downstreamSpace,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:280990331:segment:1:forward'),out=e.b.out[0];
assert.equal(out.sourceWayId,'43699756');
const c=Drivers.fleet[0],coach={};
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:'van',e,next:out,s:e.len-.25,lane:0,off:laneOffset(e,0,'van').off,
 parking:null,prev:null,stuck:0});
Drivers.__indexVehicles();
function space(offset,angle=0){
 const {dx,dy}=out;
 const p={x:e.b.x+dx*.585-dy*offset,y:e.b.y+dy*.585+dx*offset,ang:Math.atan2(dy,dx)+angle};
 Drivers.moveIndexedVehicle(coach,'bus',p);
 return Drivers.downstreamSpace(e.b,dx,dy,VehicleGeometry.size(c.kind).l+.22,c);
}
assert(!space(.121),'ordinary approach keeps merge buffer');
c.stuck=65;
assert(space(.121),'outside queue blocked clear lane');
assert(!space(-.13),'entered a stationary queue');
assert(!space(.121,.55),'entered across an angled coach');
assert(!space(.01),'ignored the side of a coach');
`)(assert);

// Vitosha northbound at the split signal. The queued car must leave
// both the parallel tram and the crossing turn from the east unobstructed.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset,entryStopLine}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.sourceWayId===String(id));
const e=edge(23129354),next=edge(1050186715),arm=edge(280653320);
assert.equal(e.lanes,1);
const truck={kind:'semi',e,next,lane:0,off:laneOffset(e,0,'semi').off};
const queued=Drivers.__vehicleMovement({...truck,s:e.len-entryStopLine(e,next,.305)},e.b);
const entering=Drivers.__vehicleMovement({...truck,s:e.len-.35},e.b);
assert.notEqual(queued,entering);
assert(Math.hypot(queued.segments[0][0].x-e.b.x,queued.segments[0][0].y-e.b.y)>=.705);
assert.equal(Drivers.__vehicleMovement({...truck,s:e.len-.2},e.b),entering);
const trams=[],turns=[];
for(const r of Trams.routes)for(const path of r.paths){
 for(let i=1;i<path.pts.length;i++){
  const a=path.pts[i-1],b=path.pts[i];
  if(Math.min(a[1],b[1])>93||Math.max(a[1],b[1])<89)continue;
  for(let s=path.cum[i-1];s<path.cum[i];s+=.01)for(const d of [-1,1]){
   const p=Trams.__pointAt(path,s,d);
   if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<1.6)trams.push({...p,ang:Math.atan2(p.dy,p.dx)});
  }
 }
}
assert(trams.length>100);
for(const moving of ['van','semi'])for(let lane=0;lane<arm.lanes;lane++){
 const off=laneOffset(arm,lane,moving).off;
 for(let s=-.8;s<.52;s+=.01){
  turns.push([moving,Drivers.place(s<0?{kind:moving,lane,e:arm,next,off,s:arm.len+s}:
   {kind:moving,lane:0,e:next,prev:arm,prevOff:off,off:laneOffset(next,0,moving).off,s})]);
 }
}
for(const kind of ['hatch','taxi','sedan','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 const off=laneOffset(e,lane,kind).off;
 const s=e.len-entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,lane,e,next,off,s});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of trams)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01),'tram '+kind+' '+lane);
 for(const [moving,q] of turns)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.01),'turn '+kind+' '+lane);
}
`)(assert);

// A northbound Botev driver has a green light while TM40 approaches
// from the east. A late tram waits beyond the driver's .06 brake margin.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const e=edge(904431778),next=edge(287247457),exit=edge(630209981);
const path=Trams.routes.find(r=>r.id==='TM40').paths[0];
function pose(s){
 const p=Trams.__pointAt(path,s,1);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
}
for(const kind of ['sedan','semi']){
 const body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,next,body);
 const car={kind,e,next,s:e.len-remain,off:g.laneOffset(e,0,kind).off,lane:0,distance:0};
 const reserve=networkTrams=>Drivers.__reserveVehicleCrossing(car,e.b,remain,body,{nearPeds:()=>[],networkTrams});
 assert(!reserve([pose(90.16)]),'tram already in the crossing must clear first');
 assert(reserve([]));
 let held;
 for(let s=88;s<90.2;s+=.01){
  if(Drivers.tramCrossingRoom(pose(s),.01,d=>pose(s+d))===0){held=s;break;}
 }
 assert(held!==undefined,'tram ignored northbound claim');
 for(let s=-remain;s<=body+.22;s+=.005){
  const q=Drivers.place(s<0?{...car,s:e.len+s}:s<next.len?
   {...car,e:next,prev:e,prevOff:car.off,next:exit,s}:
   {...car,e:exit,prev:next,prevOff:car.off,next:exit.b.out[0],s:s-next.len});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,'tram',pose(held),.06),'blocked driver '+kind+' at '+s);
 }
 car.distance=remain+body+.221;
 assert.equal(Drivers.tramCrossingRoom(pose(held),.01,d=>pose(held+d)),.01,'tram remained held after rear clearance');
}
`)(assert);

// A northbound line 2 trolleybus must clear every westbound lane on
// Tsar Osvoboditel while the nearest waiting vehicle is on red.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='53562668'&&e.direction==='forward');
const r=Drivers.__busRoutes().find(r=>r.id==='2:shape:wvxt91');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===68.66&&q.node.y===47.38);
const next=e.b.out.find(q=>q.sourceWayId==='503016672');
assert(ev.sig&&next&&e.lanes===3);
const pass=Array.from({length:201},(_,i)=>Drivers.placeBus({r,kind:r.kind,s:ev.s-1+i*.01,bay:0}));
for(const kind of ['hatch','taxi','sedan','police','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 const off=g.laneOffset(e,lane,kind).off;
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,lane,off,s});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of pass)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.025),kind+' lane '+lane);
}
`)(assert);

// Route 9 cuts across the previous segment's tangent on Vasil Levski.
// Sweep the actual blended trailer through both segments to its red line.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='157725692'&&e.sourceSegment===1);
const prev=e.a.incoming[0],next=e.b.out.find(q=>q.sourceWayId==='690320355');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===30.86&&q.node.y===78.26);
const pass=Array.from({length:201},(_,i)=>Drivers.placeBus({r,kind:r.kind,s:ev.s-1+i*.01,bay:0}));
const off=g.laneOffset(e,0,'semi').off,prevOff=g.laneOffset(prev,0,'semi').off;
const end=e.len-g.entryStopLine(e,next,VehicleGeometry.size('semi').l);
let last;
for(let i=0;i<=120;i++){
 const s=end-(120-i)*.01;
 const p=Drivers.place(s<0?{kind:'semi',e:prev,next:e,s:prev.len+s,off:prevOff,lane:0}:
  {kind:'semi',e,prev,prevOff,next,off,s,lane:0});
 assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
 if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.02,'trailer jumped at bend');
 for(const q of pass)assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,r.kind,q,.01),'route 9 clipped trailer at '+s);
 last=p;
}
`)(assert);

// A semi can wait upstream of the Pirotska merge on a two-lane road.
// TM32 shares its lane until the turnback.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const e=Drivers.__roundTest().edges.find(q=>q.sourceWayId==='672924369');
const truck={id:'semi',kind:'semi',e,next:e.b.out.find(q=>q.sourceWayId==='1302311014')};
const p={x:9.778473,y:11.869323,ang:1.788911};
Drivers.__moveIndexedVehicle(truck,truck.kind,p);
const pose=d=>({x:9.82739+Math.cos(1.788034)*d,y:11.15713+Math.sin(1.788034)*d,ang:1.788034});
const tram={};
const room=Drivers.tramCrossingRoom(pose(-.6),.7,d=>pose(d-.6),tram);
assert(room>0&&room<.6);
assert.equal(tram.yieldingTo,truck.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(room-.6),truck.kind,p,.06));
Drivers.__moveIndexedVehicle(truck,truck.kind,pose(1.5));
assert.equal(Drivers.tramCrossingRoom(pose(-.6),.7,d=>pose(d-.6),tram),.7);
`)(assert);

// A Botev trailer cannot wait on the 0.485-tile connector. Keep it
// behind the first line until it owns the merge as well.
for(const prolonged of [false,true])new Function('assert','prolonged',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(q=>q.sourceWayId===String(id));
const e=edge(668557311),next=edge(672999662),exit=edge(672925847),kind='semi',lane=0;
const line=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
const {off}=g.laneOffset(e,lane,kind);
for(const actor of [...Drivers.fleet,...Drivers.buses])Drivers.__releaseJunction(actor);
const truck={...Drivers.fleet.find(c=>c.kind===kind),kind,e,next,chosen:true,prev:null,off,lane,s:line,
 speed:.4,v:.74,junctions:new Set(),parking:null,routeEdges:null,goal:{x:exit.b.x,y:exit.b.y},retryRouteAt:0,routeMisses:0};
Drivers.fleet.splice(0,Drivers.fleet.length,truck);Drivers.buses.length=0;
Drivers.__indexVehicles();
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.b.signal,e.dx,e.dy,i).green);
const scene={g:{vt},networkTrams:[],nearPeds:()=>[]};
const blocker={};
assert(Drivers.__claimJunction(blocker,e.b));
Drivers.update(.05,scene);
assert.equal(truck.s,line);
assert(!Drivers.__junctionHeld(truck,next.b),'leaked merge after denied entry');
if(prolonged){
 for(let i=0;i<1000&&truck.next===next;i++){
  Drivers.__claimJunction(blocker,e.b);
  scene.g.vt+=.05;
  Drivers.update(.05,scene);
  assert.equal(truck.s,line);
  assert(!Drivers.__junctionHeld(truck,next.b));
 }
 assert(truck.next!==next&&g.legalTurn(e,truck.next,kind),'no legal alternative after two missed cycles');
 Drivers.__releaseJunction(blocker);
 for(let i=0;i<500&&truck.e===e;i++){
  scene.g.vt+=.05;
  Drivers.update(.05,scene);
 }
 assert(truck.e!==e&&!truck.retiring);
 return;
}
Drivers.__releaseJunction(blocker);
Drivers.update(.05,scene);
assert(Drivers.__junctionHeld(truck,e.b),'truck never entered');
assert(Drivers.__junctionHeld(truck,next.b),'entered without securing merge');
let stopped=false;
const path=Trams.__fleet().find(t=>t.id==='tram:sim:TM32:1:0').path;
const {origin,sign}=path.botev;
for(let i=0;i<150;i++){
 const pose=d=>{
  const p=Trams.__pointAt(path,origin+sign*(2+i*.04+d),sign);
  return {...p,ang:Math.atan2(p.dy*sign,p.dx*sign)};
 };
 if(Drivers.tramCrossingRoom(pose(0),.04,pose)===0){stopped=true;break;}
}
assert(stopped,'tram ignored the truck reservation');
for(let i=0;i<500&&truck.e!==exit;i++){
 scene.g.vt+=.05;
 Drivers.update(.05,scene);
}
assert.equal(truck.e.id,exit.id);
`)(assert,prolonged);

// A westbound cab held at the Pirotska turnback sits behind the
// waiting police car. The short continuation has multiple exit blends.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='288281160'&&q.dx>0);
const next=e.b.out.find(q=>q.sourceWayId==='267646678'),kind='police',lane=0;
const body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,next,body);
const {off}=g.laneOffset(e,lane,kind);
for(const actor of [...Drivers.fleet,...Drivers.buses])Drivers.__releaseJunction(actor);
const car={id:'police',e,next,kind,lane,off,s:e.len-remain,stuck:40,speed:0,v:.5,junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.length=0;
Drivers.__indexVehicles();
const tram={source:'sim',clearanceBlocked:true,x:11.92,y:16.24,dx:-1,dy:-.03,speed:.42};
const scene={networkTrams:[tram],nearPeds:()=>[]};
const admit=()=>Drivers.__reserveVehicleCrossing(car,e.b,remain,body,scene);
const stored=Drivers.__vehicleMovement(car,e.b);
scene.networkTrams=[{...tram,x:13.33,y:17}];
assert(!admit(),'must hold for a cab on the exit');
assert.equal(car.turnbackUntil,undefined);
scene.networkTrams=[tram];
assert(admit(),'tram behind the line blocked a clear exit');
assert(Drivers.__junctionHeld(car,e.b));
assert(car.turnbackUntil>0);
assert(!stored.railPoses,'approach truncation leaked into cached turn');
const pose=d=>({x:14.5-d,y:17,ang:Math.PI});
assert.equal(Drivers.tramCrossingRoom(pose(0),1.4,pose),0,'incoming tram ignored police turn');
Drivers.__releaseJunction(car);
assert.equal(Drivers.tramCrossingRoom(pose(0),1.4,pose),1.4);
assert.equal(Drivers.__vehicleMovement(car,e.b),stored);
`)(assert);

// The short westbound link at Botev cannot store a queue clear of
// the trailer nose unless the southbound stop line leaves room.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='300226733');
const arm=e.b.incoming.find(a=>a.sourceWayId==='1198097540');
const exit=e.b.out.find(a=>a.sourceWayId==='317182842');
const next=e.b.out.find(a=>a.sourceWayId==='1198097539');
assert(arm&&exit&&next&&e.b.signal);
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 const off=g.laneOffset(e,0,kind).off;
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s,off,lane:0});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const moving of ['hatch','police','sedan','van']){
  const end=arm.len-g.entryStopLine(arm,exit,VehicleGeometry.size(moving).l);
  for(let i=0;i<=30;i++){
   const q=Drivers.place({kind:moving,e:arm,next:exit,s:end*i/30,lane:0,off:g.laneOffset(arm,0,moving).off});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),kind+' against '+moving);
  }
 }
 // Follow the westbound vehicle past its own line and through
 // the southbound turn. The outside rear corner swings north.
 for(const moving of ['hatch','police','sedan','van','taxi'])for(let lane=0;lane<arm.lanes;lane++){
  const prevOff=g.laneOffset(arm,lane,moving).off;
  const out=g.laneOffset(exit,lane,moving);
  for(let i=0;i<=160;i++){
   const d=i*.005;
   const q=Drivers.place(d<arm.len?
    {kind:moving,e:arm,next:exit,s:d,lane,off:prevOff}:
    {kind:moving,e:exit,prev:arm,prevOff,s:d-arm.len,lane:out.idx,off:out.off});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),
    kind+' waiting beside turning '+moving+' in lane '+lane+' at '+d);
  }
 }
}
`)(assert);

// A van reached the TM55 bend from the north as the tram turned
// south. Waiting on the connector instead obstructed TM27.
{
 const calendar=['transit-calendar-data','transit-calendar'].map(n=>
  require('node:fs').readFileSync(require('node:path').join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
 const marker='seed=(i||0)*65537+serial*8191';
 new Function('assert',prefix+calendar+'\n'+code.replace(marker,marker+'+8099')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
TransitCalendar.sync(g);
Trams.fit(0,GRID);
let held=0,passed=false;
for(let step=0;step<1200;step++){
 TransitCalendar.sync(g,.05);
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=(step+1)*.05;
 Drivers.update(.05,R);
 const c=Drivers.fleet.find(c=>c.id==='car:89');
 assert(c&&c.kind==='van');
 if(c.e.sourceWayId==='255117119'&&c.waitReason==='tram')held++;
 if(c.e.sourceWayId==='946378368'&&c.e.sourceSegment===1)passed=true;
 const p=Drivers.place(c);
 for(const t of R.networkTrams){
  if(Math.hypot(p.x-t.x,p.y-t.y)>1.5)continue;
  const q={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,'tram',q,0),t.id+' at step '+step);
 }
}
assert(held>0&&passed,'van must wait upstream and resume its intended turn');
`)(assert);
}

// TM27 turns across the three diagonal approach lanes. TM30 passes
// the Botev merge at a skew. Check both directions of the fitted paths.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
for(const [id,dest] of [['538086282','442347179'],['424435386','672924369']]){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.b.signal),next=e.b.out.find(q=>q.sourceWayId===dest);
 const trams=[];
 for(const r of Trams.routes)for(const path of r.paths)for(let i=1;i<path.pts.length;i++){
  const a=path.pts[i-1],b=path.pts[i];
  if(Math.min(a[1],b[1])>e.b.y+3||Math.max(a[1],b[1])<e.b.y-3||Math.min(a[0],b[0])>e.b.x+3||Math.max(a[0],b[0])<e.b.x-3)continue;
  for(let s=path.cum[i-1];s<path.cum[i];s+=.01)for(const d of [-1,1]){
   const p=Trams.__pointAt(path,s,d);
   if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<3)trams.push({...p,ang:Math.atan2(p.dy,p.dx)});
  }
 }
 assert(trams.length>100);
 for(let lane=0;lane<e.lanes;lane++){
  for(const kind of ['semi','van','sedan','police','hatch','taxi']){
   const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
   const p=Drivers.place({kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const q of trams)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.035),
    'tram swept waiting '+kind+' on '+id+' lane '+lane);
  }
 }
}
`)(assert);

// Northbound Levski queue must clear both short connector exits.
require('./test-levski-merge-clearance');
require('./test-skewed-turn-queue');
require('./test-dondukov-merge-admission');
// Cars waiting on the skewed approaches must leave room for traffic
// crossing on green, including the full width of the through lanes.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),node=g.edges.find(e=>e.b.x===68.66&&e.b.y===47.38).b;
const kinds=['hatch','sedan','police','taxi','van','semi'];
for(const e of node.incoming){
 const next=node.out.find(a=>e.dx*a.dx+e.dy*a.dy>.9);
 const poses=[];
 for(const kind of kinds)for(let j=0;j<e.lanes;j++){
  const prevOff=g.laneOffset(e,j,kind).off;
  const {idx:lane,off}=g.laneOffset(next,j,kind);
  for(let i=-55;i<=55;i++){
   const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.02,lane:j,off:prevOff}:
     {kind,prev:e,prevOff,e:next,s:i*.02,lane,off});
   poses.push([kind,p]);
  }
 }
 for(const arm of node.incoming){
  if(Math.abs(e.dx*arm.dx+e.dy*arm.dy)>.8)continue;
  const exit=node.out.find(a=>arm.dx*a.dx+arm.dy*a.dy>.9);
  for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++){
   const off=g.laneOffset(arm,lane,kind).off;
   const s=arm.len-g.entryStopLine(arm,exit,VehicleGeometry.size(kind).l);
   const p=Drivers.place({kind,e:arm,next:exit,s,lane,off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const [moving,q] of poses)if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.01))
    assert.fail(kind+' waiting on '+arm.id+' lane '+lane+' hit by '+moving+' on '+e.id);
  }
 }
}
`)(assert);

// A straight-running bus at the eastern signal can be alongside a
// departing left turn. The car must clear its reservation without
// touching the bus or losing its route.
{
 const calendar=['transit-calendar-data','transit-calendar'].map(n=>
  require('node:fs').readFileSync(require('node:path').join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
 const marker='seed=(i||0)*65537+serial*8191';
 new Function('assert',prefix+calendar+'\n'+code.replace(marker,marker+'+8099')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
TransitCalendar.sync(g);
Trams.fit(0,GRID);
let node,held=false,entered=false,cleared=false;
for(let step=0;step<900;step++){
 TransitCalendar.sync(g,.05);Trams.update(.05);
 R.networkTrams=Trams.list();g.vt=(step+1)*.05;
 Drivers.update(.05,R);
 const c=Drivers.fleet.find(c=>c.id==='car:19');
 if(!c||step<400)continue;
 const p=Drivers.place(c);
 if(c.e.sourceWayId==='769446293'&&c.next?.sourceWayId==='20275109'&&Drivers.__junctionHeld(c,c.e.b)){held=true;node=c.e.b;}
 if(c.e.sourceWayId==='20275109')entered=true;
 if(node&&entered&&c.e.sourceWayId==='431860079'&&!Drivers.__junctionHeld(c,node))cleared=true;
 if(Math.hypot(p.x-79.55,p.y-59.56)>1)continue;
 for(const q of Drivers.nearbyVehicles(p.x,p.y,1.3,false)){
  if(q.actor===c)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,q.kind,q.p,0),q.actor.id+' at step '+step);
 }
}
assert(held&&entered&&cleared,'left turn must clear the eastern junction');
`)(assert);
}

// A follower must let the occupant of the Evlogi stub claim green.
for(const kind of ['semi','police','hatch','sedan'])new Function('assert','kind',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='431860079'&&e.direction==='reverse');
const link=e.b.out.find(q=>q.sourceWayId==='20275109'),node=link.b;
const exit=node.out.find(q=>q.sourceWayId==='1203490293');
const body=VehicleGeometry.size(kind).l;
const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 v:.65,speed:0,distance:0,stuck:0,junctions:new Set()};
const leader={kind:'hatch',e:link,next:exit,s:.144,lane:1,off:g.laneOffset(link,1,'hatch').off};
Drivers.fleet.splice(0,Drivers.fleet.length,c,leader);Drivers.buses.length=0;
const times=Array.from({length:64},(_,i)=>i*.25);
const red=times.find(t=>Drivers.phase(node.signal,link.dx,link.dy,t).red);
const scene={networkTrams:[],nearPeds:()=>[]};
const admit=t=>Drivers.__shortRoom(c,e.len-c.s,body,t,scene,Infinity,.05);
for(c.s=0;c.s<e.len;c.s+=.01){
 const room=admit(red);
 if(Number.isFinite(room)){c.s+=room;break;}
}
assert(c.s<e.len,kind+' entered the short Evlogi approach on red');
const green=times.find(t=>Drivers.phase(node.signal,link.dx,link.dy,t).green&&
 Drivers.phase(node.signal,link.dx,link.dy,t+(e.len-c.s+link.len)/c.v+.35).green);
assert(Number.isFinite(green));
Drivers.__indexVehicles();
assert(admit(green)<1e-6,'follower took occupied signal');
assert(!Drivers.__junctionHeld(c,node));
Drivers.fleet.pop();Drivers.__indexVehicles();
assert.equal(admit(green),Infinity);
assert(Drivers.__junctionHeld(c,node));
`)(assert,kind);
// The second rail crossing lies beyond the signal's normal exit box.
// A tram approaching that crossing must delay entry at the first line.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const kind='semi',body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,link,body);
const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-remain,v:.65,speed:0,distance:0,stuck:0,junctions:new Set()};
const t=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green&&
 Drivers.phase(link.b.signal,link.dx,link.dy,t+(remain+link.len)/c.v+.35).green);
const scene={networkTrams:[{source:'sim',speed:.378,x:49.3,y:68,dx:.65,dy:.76}],nearPeds:()=>[]};
const admit=()=>Drivers.__shortRoom(c,remain,body,t,scene,Infinity,.05);
// Seed 1, 307.55 s. TM24 still had 0.2 s of dwell as the semi
// committed to both boxes. At 312 s their bodies overlapped.
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM24:0:1');
const stop=tram.path.stops.find(q=>q.n==='БУЛ. ВАСИЛ ЛЕВСКИ');
assert(stop);
Object.assign(tram,{s:stop.s,at:stop,dir:1,dwell:.2,parked:false,speed:.402});
const original=scene.networkTrams;
scene.networkTrams=Trams.list().filter(q=>q.id===tram.id);
assert.equal(scene.networkTrams.length,1);
assert(admit()<1e-6&&c.waitReason==='tram','entered before TM24 departed');
assert(!Drivers.__junctionHeld(c,link.b)&&!Drivers.__junctionHeld(c,e.b));
scene.networkTrams=original;
Trams.departureSweep=()=>[{x:50.33,y:69.23,ang:.856}];
assert(admit()<1e-6,'entered ahead of approaching TM34');
assert(!Drivers.__junctionHeld(c,link.b)&&!Drivers.__junctionHeld(c,e.b));
scene.networkTrams=[];
assert.equal(admit(),Infinity);
assert(Drivers.__junctionHeld(c,link.b)&&Drivers.__junctionHeld(c,e.b));
`)(assert);

// A turning trailer can claim the first signal while queued behind
// a van that still needs to reserve the far end of the short link.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const e=edge(672412400),first=edge(1067288083),last=edge(1282586721);
const through=edge(255069198),turn=edge(15384917);
function staged(kind,s,routeEdges,v){
 const car=Drivers.fleet.find(c=>c.kind===kind);
 return {...car,kind,e,s,next:routeEdges[0],routeEdges,chosen:true,prev:null,parking:null,
  lane:0,off:g.laneOffset(e,0,kind).off,speed:0,v,junctions:new Set(),distance:0,stuck:0};
}
const van=staged('van',e.len-.25,[first,last,through],.48);
const truck=staged('semi',1.31,[turn],.55);
Drivers.fleet.splice(0,Drivers.fleet.length,van,truck);Drivers.__indexVehicles();
const scene={g:{vt:356},networkTrams:[],nearPeds:()=>[]};
let crossed=false;
for(let i=0;i<200;i++){
 scene.g.vt+=.05;Drivers.update(.05,scene);
 if(van.e===last)crossed=true;
 assert(!Drivers.__vehicleFootprintsOverlap('van',Drivers.place(van),'semi',Drivers.place(truck)));
}
assert(crossed&&van.e===through&&truck.e===turn,'Nansen turn blocked the Patriarch Evtimiy exit');
`)(assert);

// The inside turn puts the trailer tail across the following lane.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672412400');
const turn=e.b.out.find(q=>q.sourceWayId==='15384917');
const trucks=Drivers.fleet.filter(c=>c.kind==='semi').slice(0,2);
assert.equal(trucks.length,2);
for(const [i,c] of trucks.entries())Object.assign(c,{e,next:turn,routeEdges:[turn],chosen:true,prev:null,parking:null,
 lane:0,off:g.laneOffset(e,0,'semi').off,s:e.len-.64-i*.85,v:.59,speed:0,junctions:new Set(),distance:0,stuck:0});
Drivers.fleet.splice(0,Drivers.fleet.length,...trucks);Drivers.buses.length=0;Drivers.__indexVehicles();
const scene={g:{vt:356},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<200;i++){
 scene.g.vt+=.05;Drivers.update(.05,scene);
 assert(!Drivers.__vehicleFootprintsOverlap('semi',Drivers.place(trucks[0]),'semi',Drivers.place(trucks[1])),'trailer overlap at '+scene.g.vt);
}
assert(trucks.every(c=>c.e===turn),'Nansen turn queue failed to clear');
`)(assert);

// Trolleybus 9 approaches the Patriarch Evtimiy queue while line 11
// passes the Oborishte right turn. Check the actual stopped bodies.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),routes=Drivers.__busRoutes();
for(const [way,id,back,s] of [['672412404','7:shape:1xxims1',true,31.1],['672412404','9:shape:1ar9uic',true,48.8906],['682251439','11:shape:fvepa6',false,42.9032]]){
 const e=g.edges.find(e=>e.sourceWayId===way);
 const route=routes.find(r=>r.id===id),r=back?route.returnPath:route;
 const poses=Array.from({length:101},(_,i)=>Drivers.placeBus({r,kind:'trolleybus',dir:1,bay:0,s:s-.5+i*.01}));
 for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
  if(!g.legalTurn(e,next,kind))continue;
  const off=g.laneOffset(e,lane,kind).off;
  const p=Drivers.place({kind,e,next,off,lane,s:e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l)});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of poses)assert(!Drivers.__vehicleFootprintsOverlap(kind,p,'trolleybus',q,.015),way+' '+kind+' '+lane+' clips '+id);
 }
}
`)(assert);

// Seed 0. A sedan turns west instead of following the van south.
// It needs to wait before the connector while TM30 occupies its exit.
new Function('assert',prefix+code.replace('__busRoutes:', '__merge:tramMergeBusy, __busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='255117114'&&
 e.b.out.some(q=>q.sourceWayId==='157725694'));
const e=link.a.incoming.find(q=>q.sourceWayId==='255117119');
const west=link.b.out.find(q=>q.sourceWayId==='157725694');
const car={kind:'sedan',e,next:link,routeEdges:[link,west],v:.645};
const tram={x:14.385,y:77.247,dx:.665,dy:.746,speed:.378,source:'sim'};
const scene={networkTrams:[tram]};
assert(Drivers.__merge(car,scene,.4),'committed before TM30 crossed');
assert(!Drivers.__merge(car,{networkTrams:[]},.4));
assert.equal(car.routeEdges[1],west);
`)(assert);

// A westbound car committed while TM22 was dwelling on the shared
// lane (seed 42) or TM20 was about to approach from the west (5170).
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='672971956');
const next=e.b.out.find(q=>q.sourceWayId==='288281160');
for(const [kind,x,y,dx,dy,speed,dwellRemaining] of [
 ['police',10.07,16.09,.97,.24,.426,7.5],
 ['hatch',7.69,15.53,.973,.23,.414,8]
]){
 const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
 const car={id:'return',kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off,
  chosen:true,routeEdges:[next],distance:0,stuck:0,v:.5,speed:0,junctions:new Set()};
 const tram={source:'sim',x,y,dx,dy,speed,stopped:true,dwellRemaining};
 const scene={networkTrams:[tram],nearPeds:()=>[]};
 Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.__indexVehicles();
 for(let i=0;i<20;i++)Drivers.update(.05,scene);
 assert.equal(car.waitReason,'tram',kind+' committed during dwell');
 assert.equal(car.distance,0);
 assert.equal(car.junctions.size,0);
 assert.equal(car.next,next);
 const p=Drivers.place(car);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 scene.networkTrams=[];
 for(let i=0;i<5;i++)Drivers.update(.05,scene);
 assert(car.distance>0&&Drivers.__junctionHeld(car,e.b),'westbound traffic did not restart');
 Drivers.__releaseJunction(car);
}
`)(assert);

// Seed 1. TM30 approached two queued cars on the short segment at
// Pencho Slaveykov. Follow both the stop and the restart at 20 Hz.
{
 const calendar=['transit-calendar-data','transit-calendar'].map(n=>
  require('node:fs').readFileSync(require('node:path').join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
 const marker='seed=(i||0)*65537+serial*8191';
 new Function('assert',prefix+calendar+'\n'+code.replace(marker,marker+'+1')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
TransitCalendar.sync(g);Trams.fit(0,GRID);
let held=0,stoppedAt=0,progress=0;
for(let step=1;step<=800;step++){
 TransitCalendar.sync(g,.05);
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 const tram=R.networkTrams.find(t=>t.id==='tram:sim:TM30:1:0');
 if(!tram)continue;
 const q={x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)};
 if(['car:60','car:65'].includes(tram.yieldingTo)){held++;stoppedAt=tram.distance;}
 progress=tram.distance;
 for(const car of Drivers.fleet){
  if(car.id!=='car:60'&&car.id!=='car:65')continue;
  const p=Drivers.place(car);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,p,'tram',q,0),car.id+' at '+g.vt);
 }
}

assert(held>0&&progress>stoppedAt+1,'TM30 must yield and clear the queue');
`)(assert);
}

// A westbound semi can stop before the Dondukov merge while TM20
// approaches from behind. Leave enough room to release the turn.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const e=Drivers.__roundTest().edges.find(q=>q.sourceWayId==='672180402');
const truck={id:'semi',kind:'semi',e,next:e.b.out.find(q=>q.sourceWayId==='546580466')};
const p={x:55.999077,y:24.437056,ang:3.010371};
Drivers.__moveIndexedVehicle(truck,truck.kind,p);
const pose=d=>({x:56.881114+Math.cos(3.005744)*d,y:24.284196+Math.sin(3.005744)*d,ang:3.005744});
const tram={};
const room=Drivers.tramCrossingRoom(pose(-.8),1,d=>pose(d-.8),tram);
assert(room>0&&room<.8);
assert.equal(tram.yieldingTo,truck.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(room-.8),truck.kind,p,.35));
Drivers.__moveIndexedVehicle(truck,truck.kind,pose(2));
assert.equal(Drivers.tramCrossingRoom(pose(-.8),1,d=>pose(d-.8)),1);
`)(assert);

// A northbound tram approaches the Botev turn after the trailer
// would have crossed its stop line. Keep the rear out of both tracks.
new Function('assert',prefix+code.replace('    build, update, seed, phase,','    railCurveRoom, build, update, seed, phase,')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),e=graph.edges.find(q=>q.sourceWayId==='668557311');
const next=e.b.out.find(q=>q.sourceWayId==='658247782');
const c={kind:'semi',e,next,lane:0,v:.594,s:e.len-graph.entryStopLine(e,next,VehicleGeometry.size('semi').l)};
const R={networkTrams:[{source:'sim',speed:.378,x:7.4,y:24,dx:.215,dy:-.976}]};
Trams.departureSweep=()=>[{x:7.759,y:22.433,ang:-1.354}];
assert(Drivers.railCurveRoom(c,R,.025)<1e-6);
Trams.departureSweep=()=>[];
assert.equal(Drivers.railCurveRoom(c,R,.025),.025);
`)(assert);

// Route 94 crosses the eastbound stop line at an angle. Sweep its
// front and rear past all seven coach queues, including the 76.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='94:shape:1by35eu');
const poses=Array.from({length:301},(_,i)=>Drivers.placeBus({...b,s:1.6+i*.005,bay:0,dir:1}));
let checked=0;
for(const r of Drivers.__busRoutes()){
 const ev=Drivers.__busJunctionEvents(r).find(e=>e.node.x===24.85&&e.node.y===93.67&&e.dx>.9);
 if(!ev)continue;
 const line=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback);
 const p=Drivers.placeBus({r,kind:r.kind,s:line,dir:1,bay:0});
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,b.kind,q,.02),r.id+' clipped route 94');
 checked++;
}
assert(checked>=7);
`)(assert);

// Opposing TM20 and TM22 occupy the long westbound run. A short wait
// preserves the turn. A longer hold permits a route to the original goal.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='20309506');
const next=e.b.out.find(q=>q.sourceWayId==='362916615');
for(const [kind,x,y,dx,dy,speed,dwellRemaining] of [
 ['police',24.668,14.974,.97,.24,.426,7.5],
 ['hatch',16.65,13.01,.973,.23,.414,8]
]){
 const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
 const car={id:'return',kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off,
  chosen:true,routeEdges:[next],distance:0,stuck:0,v:.5,speed:0,junctions:new Set()};
 const tram={source:'sim',x,y,dx,dy,speed,stopped:true,dwellRemaining};
 const scene={networkTrams:[tram],nearPeds:()=>[]};
 Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.__indexVehicles();
 for(let i=0;i<20;i++)Drivers.update(.05,scene);
 assert.equal(car.waitReason,'tram',kind+' committed during dwell');
 assert.equal(car.distance,0);
 assert.equal(car.junctions.size,0);
 assert.equal(car.next,next);
 const p=Drivers.place(car);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 if(kind==='hatch'){
  const alternate=e.b.out.find(q=>q.sourceWayId==='362916614');
  car.goal={x:alternate.b.x,y:alternate.b.y};
  for(let i=0;i<100&&car.next===next;i++)Drivers.update(.05,scene);
  assert.equal(car.next?.id,alternate.id);
  assert.equal(car.routeEdges?.at(-1)?.id,alternate.id);
  assert.equal(car.junctions.size,0);
  assert.equal(car.distance,0);
 }else scene.networkTrams=[{...tram,dx:-dx,dy:-dy}];
 for(let i=0;i<5;i++)Drivers.update(.05,scene);
 if(kind==='police')assert(car.distance>0,'same-direction tram held entry');
 Drivers.__releaseJunction(car);
}
`)(assert);

// A van turning from Cherni Vrah onto Bulgaria must leave the junction
// free for the hatchback queued one short segment beyond the turn.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const e=find(882277037),link=find(577845202),exit=find(257782893),end=find(882277035);
const van={kind:'van',e,next:link,routeEdges:[link,exit,end],s:e.len-.42,lane:0,
 off:g.laneOffset(e,0,'van').off,v:.65,distance:0};
const leader={kind:'hatch',e:end,prev:exit,next:find(1216180699),s:.107,lane:0,
 off:g.laneOffset(end,0,'hatch').off,prevOff:g.laneOffset(exit,0,'hatch').off};
Drivers.fleet.splice(0,Infinity,van,leader);
Drivers.buses.length=0;Drivers.__indexVehicles();
const body=VehicleGeometry.size(van.kind).l;
const t=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(link.b.signal,link.dx,link.dy,i).green&&Drivers.phase(link.b.signal,link.dx,link.dy,i+3).green);
const room=()=>Drivers.__shortRoom(van,e.len-van.s,body,t,{networkTrams:[]},Infinity,.05);
assert(Number.isFinite(t));
const available=room();
assert(available>=0&&available<van.v*.05,'stop before reserving an occupied continuation');
assert.equal(van.waitReason,'junction');
assert(!Drivers.__junctionHeld(van,link.b));
assert(Drivers.__claimJunction(leader,end.b,1,Drivers.__vehicleMovement(leader,end.b)),
 'queue must be able to discharge');
Drivers.__releaseJunction(leader);
Drivers.fleet.splice(1);
Drivers.__indexVehicles();
assert.equal(room(),Infinity);
assert(Drivers.__junctionHeld(van,link.b),'van did not take cleared junction');
`)(assert);

// Calendar seed 5170, 109 s. The westbound semi stopped with its
// trailer across the terminal while TM24 reversed. Check both orders.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:1198097538:segment:0:forward');
const next=e.b.out.find(a=>a.sourceWayId==='1198097536');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM24:0:0');
Trams.__fleet().splice(0,Infinity,tram);
const fleet=Drivers.fleet.slice();
Drivers.buses.length=0;
let count=0,yields=0,waits=0;
const exit=next.b.out.find(a=>a.sourceWayId==='658247783');
for(const kind of ['semi','sedan','police','hatch','taxi','van'])for(let lane=0;lane<e.lanes;lane++){
 const dim=VehicleGeometry.size(kind),off=g.laneOffset(e,lane,kind).off;
 const sweep=Drivers.__vehicleMovement({e,next,kind,lane,off},e.b).railSweep;
 const linkOff=g.laneOffset(next,0,kind).off;
 assert.deepEqual(Drivers.__vehicleMovement({e:next,next:exit,kind,lane:0,off:linkOff,prev:e,prevOff:off},next.b).railSweep,sweep);
 let prev,prevOff;
 for(const [road,out] of [[e,next],[next,exit],[exit,null]]){
   const l=g.laneOffset(road,lane,kind);
   for(let i=0;i<=200;i++){
     const s=road===e?e.len-g.entryStopLine(e,next,dim.l)*i/200:road.len*i/200;
     const p=Drivers.place({kind,e:road,next:out,s,prev,prevOff,lane:l.idx,off:l.off});
     const dx=p.x-sweep.x,dy=p.y-sweep.y,h=Math.abs(Math.sin(p.ang-sweep.ang)),w=Math.abs(Math.cos(p.ang-sweep.ang));
     assert(Math.abs(dx*e.dy-dy*e.dx)+dim.l*h+dim.w*w<=sweep.halfWidth,kind+' outside rail sweep');
     assert(Math.abs(dx*e.dx+dy*e.dy)+dim.l*w+dim.w*h<=sweep.halfLength,kind+' beyond rail sweep');
   }
   prev=road;prevOff=l.off;
 }
 for(let k=-15;k<=12;k++){
   const c={...fleet.find(q=>q.kind===kind),kind,junctions:new Set(),id:'west-'+count};
   Drivers.fleet.splice(0,Infinity,c);
   const body=VehicleGeometry.size(kind).l;
   const R={g:{vt:108.1},nearPeds:()=>[],networkTrams:[]};
   Object.assign(c,{e,next,prev:null,lane,s:e.len-g.entryStopLine(e,next,body),off,
     distance:0,v:.736,speed:.736,chosen:true});
   Object.assign(tram,{s:107.507+k*.05,dir:1,speed:.378,dwell:0,parked:false,at:null});
   Drivers.__indexVehicles();
   let held=false,waited=false;
   for(let i=0;i<300;i++){
     Trams.update(.05);
     R.networkTrams=Trams.list();
     const t=R.networkTrams[0];
     if(tram.clearanceReason==='road-crossing')held=true;
     const check=()=>assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',
       {...t,ang:Math.atan2(t.dy,t.dx)}),'TM24 struck '+kind+' at '+i+' offset '+k);
     if(Drivers.fleet.includes(c))check();
     R.g.vt+=.05;
     Drivers.update(.05,R);
     if(c.e===e&&c.waitReason==='junction')waited=true;
     if(Drivers.fleet.includes(c))check();
     else if(tram.dir===-1&&tram.s<107)break;
   }
   assert.equal(c.retiring?.reason,'boundaryExit',kind+' stuck at '+k);
   assert(!Drivers.fleet.includes(c)&&tram.dir===-1&&tram.s<107);
   yields+=+held;waits+=+waited;count++;
  }
}
console.log('Stamboliyski TM24 turnback',{count,yields,waits});
assert.equal(count,336);
assert(yields&&waits);
`)(assert);
// Northbound traffic at Vasil Levski must wait clear of the diagonal
// services and the queue on the adjacent curved approach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='953082076');
const side=e.b.incoming.find(a=>a.sourceWayId==='157725692'),next=e.b.out.find(q=>q.sourceWayId==='690320355');
const pass=[],services=new Set();
for(const r of Drivers.__busRoutes()){
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b||q.node.x===e.b.x&&q.node.y===e.b.y);
 if(!ev||ev.dx<.7||ev.dy>-.2)continue;
 services.add(r.num);
 for(let i=-150;i<=150;i++)pass.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.01,bay:0})]);
}
for(const num of ['94','6','7'])assert(services.has(num),'missing service '+num);
for(const kind of ['semi','sedan','police','van']){
 const prev=side.a.incoming[0],s=side.len-g.entryStopLine(side,next,VehicleGeometry.size(kind).l);
 pass.push([kind,Drivers.place({e:side,prev,prevOff:g.laneOffset(prev,0,kind).off,next,s,lane:0,off:g.laneOffset(side,0,kind).off,kind})]);
}
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 if(!g.legalTurn(e,next,kind))continue;
 const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [k,q] of pass)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.03),kind+' waits in '+k+' sweep');
}
`)(assert);
// The taxi and 94 previously blocked one another through the next green.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='953082076');
const next=e.b.out.find(q=>q.sourceWayId==='690320355');
const c=Drivers.fleet[0],lane=g.laneOffset(e,0,'taxi');
Drivers.fleet.splice(1);
Object.assign(c,{kind:'taxi',e,next,v:.6,speed:0,lane:0,off:lane.off,prev:null,chosen:true,parking:null,routeEdges:[next],
 s:e.len-g.entryStopLine(e,next,VehicleGeometry.size('taxi').l),junctions:new Set(),stuck:0});
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:1by35eu');
const b=Drivers.buses[0],start=21.007638097946685;
Drivers.buses.splice(1);
Object.assign(b,{r,s:start,kind:r.kind,dir:1,bay:0,v:.56,speed:0,wait:0,retired:false,signalQueue:null});
Drivers.__indexVehicles();
const R={g:{vt:395.25},networkTrams:[],nearPeds:()=>[]};
for(let i=1;i<=220;i++){
 R.g.vt+=.05;Drivers.update(.05,R);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.005));
 if(i===15){assert.equal(c.waitReason,'signal');assert(b.s>start+.4);}
}
assert(c.e!==e&&b.s>start+4,'both approaches must clear');
`)(assert);

// Sweep both approaches across a simulated red queue. Then advance
// both drivers through the paired signals for up to two cycles.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),types=['sedan','police','taxi','van','hatch','semi'];
const e=g.edges.find(e=>e.sourceWayId==='672349357');
const link=e.b.incoming.find(a=>a!==e);
const poses=[];
for(const kind of types)for(const prev of link.a.incoming)for(const next of link.b.out){
 if(!g.legalTurn(prev,link,kind)||!g.legalTurn(link,next,kind))continue;
 for(let l=0;l<prev.lanes;l++){
  const a=g.laneOffset(prev,l,kind),b=g.laneOffset(link,l,kind),c=g.laneOffset(next,b.idx,kind);
  for(let i=-100;i<=130;i++){
   const d=i*.01;
   if(-d>prev.len||d>link.len+next.len)continue;
   const actor=d<0?{e:prev,next:link,s:prev.len+d,lane:l,off:a.off}:
    d<link.len?{e:link,prev,prevOff:a.off,next,s:d,lane:b.idx,off:b.off}:
    {e:next,prev:link,prevOff:b.off,s:d-link.len,lane:c.idx,off:c.off};
   poses.push([kind,Drivers.place({...actor,kind}),d]);
  }
 }
}
assert(poses.length>7300);
const next=e.b.out.find(q=>q.sourceWayId==='546579788');
const exit=next.b.out.find(q=>q.sourceWayId==='673170247');
const [car,truck]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
let checks=0;
// A trailer outside the initial search radius can still arrive during red.
for(const approach of [3.1,4.9])for(const kind of types)for(let lane=0;lane<(approach===3.1?e.lanes:1);lane++){
 Drivers.__releaseJunction(car);Drivers.__releaseJunction(truck);
 const prev=link.a.incoming.find(q=>q.sourceWayId==='96644678');
 const through=link.b.out.find(q=>q.sourceWayId==='546579783');
 Object.assign(truck,{kind:'semi',e:prev,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,through],s:prev.len-approach,
  lane:0,off:g.laneOffset(prev,0,'semi').off,v:.57,speed:.55,stuck:0,distance:0});
 Object.assign(car,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next,exit],s:e.len-1.25,
  lane,off:g.laneOffset(e,lane,kind).off,v:.56,speed:.45,stuck:0,distance:0});
 Drivers.__indexVehicles();
 const R={g:{vt:1},nearPeds:()=>[],networkTrams:[]};
 assert(Drivers.phase(next.b.signal,next.dx,next.dy,R.g.vt).red);
 for(let i=0;i<60;i++)Drivers.update(.05,R);
 assert(car.e===e&&car.waitReason==='signal'&&car.s>e.len-1.25);
 const p=Drivers.place(car);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const [k,q,d] of poses){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.025),
   kind+' in southbound lane '+lane+' hit by '+k+' at '+d);
  checks++;
 }
 for(let i=0;i<600&&car.e!==exit;i++){
  R.g.vt+=.05;Drivers.update(.05,R);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),'semi',Drivers.place(truck),.01),'queue release '+kind+' '+lane+' '+i);
 }
 assert(car.e===exit,kind+' failed to leave on green');
}
assert(checks>175000);
console.log('Vasil Levski southbound queue and green release',checks);
`)(assert);
require('./test-levski-turn-sweep');
