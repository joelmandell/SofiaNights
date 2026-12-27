'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__railSetback:railSetback, __busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),routes=Drivers.__busRoutes();
const route94=routes.find(r=>r.id==='94:shape:pz6nti').returnPath;
const route280=routes.find(r=>r.id==='280:shape:1wvya6g');
assert.equal(route94.id,'94:shape:pz6nti:reverse:joined');
const event=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===79.12&&e.node.y===57.81);
const e94=event(route94),e280=event(route280);
assert(e94&&e280);
const pose=(r,s,kind='bus')=>Drivers.placeBus({r,s,kind,bay:0,dir:1});
const line=e=>e.s-VehicleGeometry.size('bus').l-Math.max(.045,e.setback||0,Drivers.__railSetback(e));
const held=pose(route94,line(e94));
const old94=pose(route94,4.315350189657641),old280=pose(route280,17.408856642352607);
const overlaps=(p,q,kind='bus',pad=.025)=>VehicleGeometry.vehicleFootprintsOverlap('bus',p,kind,q,pad);
// The front corner of line 11 used to overlap the turning rear of 604.
const diagonalLight=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===78.2&&e.node.y===58.25);
// The steeper approach used by 84 also crosses the returning 94.
const old84={x:77.61571725137858,y:57.80551956943676,ang:.8468591192802369};
assert(overlaps(pose(route94,5.767654092376195),old84,'bus',0));
const swept94=Array.from({length:1151},(_,i)=>pose(route94,4.8+i*.002));
const steep=new Set();
for(const r of new Set(routes.flatMap(r=>[r,r.returnPath]).filter(Boolean))){
 const ev=diagonalLight(r);
 if(!ev||ev.dx<=.65||ev.dx>.68||ev.dy<=.65)continue;
 steep.add(r.id);
 const waiting=pose(r,line(ev),r.kind);
 assert(VehicleGeometry.roadClear(r.kind,waiting.x,waiting.y,waiting.ang));
 let prior;
 for(let i=-240;i<=100;i++){
  const s=ev.s+i*.01;
  const p=s>r.len?pose(r.returnPath,s-r.len,r.kind):pose(r,s,r.kind);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' leaves road at '+i);
  if(prior){
   const dx=p.x-prior.x,dy=p.y-prior.y;
   assert(Math.hypot(dx,dy)<.025&&dx*p.ux+dy*p.uy>0,r.id+' jumps or reverses at '+i);
  }
  prior=p;
 }
 for(const p of swept94)assert(!overlaps(p,waiting,r.kind,.02),r.id+' waits inside returning 94');
}
assert(steep.has('84:shape:3bghum')&&steep.size>=6);
const west=routes.find(r=>r.id==='604:shape:13v2x6c'),turn=diagonalLight(west);
const crossing604=Array.from({length:641},(_,i)=>pose(west,turn.s+(i-320)*.005));
let checked11=false;
for(const r of routes){
 const e=diagonalLight(r);
 if(!e||e.dx<=.68||e.dy<=.65)continue;
 const waiting=pose(r,line(e),r.kind);
 assert(VehicleGeometry.roadClear(r.kind,waiting.x,waiting.y,waiting.ang));
 if(r.id==='11:shape:nd8np5'){
   const old=pose(r,e.s-VehicleGeometry.size(r.kind).l-.38,r.kind);
   assert(crossing604.some(p=>overlaps(p,old,r.kind,0)));
   checked11=true;
 }
 for(const p of crossing604)assert(!overlaps(p,waiting,r.kind,.02),r.id+' waits inside 604');
}
assert(checked11);
// Sweep both halves of the westbound trailer movement past northwest
// queues. The front corner of a stationary 604 was inside the trailer.
{
 const arm=graph.edges.find(q=>q.sourceWayId==='283133452'&&q.direction==='forward');
 const exit=arm.b.out.find(q=>q.sourceWayId==='220886123');
 const kind='semi',lane=0,off=graph.laneOffset(arm,lane,kind).off;
 const exitOff=graph.laneOffset(exit,lane,kind).off;
 const trailer=Array.from({length:401},(_,i)=>{
  const d=(i-200)*.005;
  return Drivers.place(d<0?{e:arm,next:exit,kind,lane,off,s:arm.len+d}:
   {e:exit,prev:arm,prevOff:off,lane,off:exitOff,s:d,kind});
 });
 // In seed 1 the trailer held the box against sedan 6 and line 94
 // for over three minutes. Keep both halves of the steering path
 // clear of every permitted receiving-lane queue, including returns.
 const oncoming=exit.twin;
 let queues=0;
 for(const next of oncoming.b.out)for(const kind of ['hatch','sedan','police','taxi','van','semi']){
   if(!graph.legalTurn(oncoming,next,kind))continue;
   for(let lane=0;lane<oncoming.lanes;lane++){
     const off=graph.laneOffset(oncoming,lane,kind).off;
     const s=oncoming.len-graph.entryStopLine(oncoming,next,VehicleGeometry.size(kind).l);
     const waiting=Drivers.place({kind,e:oncoming,next,lane,off,s});
     for(const p of trailer)assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,kind,waiting,.02),
       'trailer inside '+kind+' queue on '+next.id+' lane '+lane);
     queues++;
   }
 }
 assert(queues>=30);
 const seen=new Set();
 for(const r of routes){
  const ev=diagonalLight(r);
  if(!ev||ev.dx>=-.65||ev.dy>=-.65)continue;
  const waiting=pose(r,line(ev),r.kind);
  assert(VehicleGeometry.roadClear(r.kind,waiting.x,waiting.y,waiting.ang));
  for(const p of trailer)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,waiting,.02),
    'westbound trailer hit waiting '+r.id);
  seen.add(r.id.split(':')[0]);
 }
 assert(seen.has('604')&&seen.has('3')&&seen.has('200'));
}
// Reverse arrival order. The westbound queue must leave the return
// sweep open when route 94 has the green.
const diagonal=[];
for(const r of routes){
 const ev=event(r);
 if(!ev||ev.dx>=-.9||ev.dy<=.3)continue;
 const p=pose(r,line(ev),r.kind);
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(let i=-150;i<=150;i++)
  assert(!overlaps(pose(route94,e94.s+i*.01),p,r.kind),r.id+' waits inside 94 at '+i);
 diagonal.push(r.id.split(':')[0]);
}
assert.deepEqual(diagonal.sort(),['213','280','72','75','9']);
assert(overlaps(old94,old280,'bus',0),'historical contact not reproduced');
assert(line(e94)<4.0&&line(e94)>3.6,'unexpected waiting position');
assert(VehicleGeometry.roadClear('bus',held.x,held.y,held.ang),'setback outside roadway');
let checks=0;
for(let i=0;i<=200;i++){
 const s=e280.s-1.6+i*.016;
 if(s>=0&&s<=route280.len){
  assert(!overlaps(held,pose(route280,s)),'waiting bus 94 intersects route 280 at '+s);
  checks++;
 }
}
const edge=graph.edges.find(e=>e.id==='osm:451618682:segment:0:forward');
const next=graph.edges.find(e=>e.id==='osm:283133452:segment:0:forward');
for(const kind of ['hatch','sedan','van','semi','taxi','police']){
 for(let lane=0;lane<edge.lanes;lane++){
  const off=graph.laneOffset(edge,lane,kind).off,newOff=graph.laneOffset(next,lane,kind).off;
  for(let i=0;i<=120;i++){
   const d=-Math.min(.6,edge.len)+(Math.min(.6,edge.len)+Math.min(.8,next.len))*i/120;
   const p=d<=0?Drivers.place({kind,e:edge,next,s:edge.len+d,lane,off}):
    Drivers.place({kind,e:next,s:d,lane,off:newOff,prev:edge,prevOff:off});
   assert(!overlaps(held,p,kind),'waiting bus 94 intersects '+kind+' '+lane+' '+d);
   checks++;
  }
 }
}
const b=Drivers.buses.find(b=>b.r.id==='94:shape:pz6nti');
assert(b);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.__releaseJunction(b);
Object.assign(b,{r:route94,s:line(e94)-.12,bay:0,dir:1,wait:0,retired:false,
 stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const red=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(e94.sig,e94.dx,e94.dy,t).red);
const R={g:{vt:red},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<80;i++)Drivers.__tickOfflineBus(.05,R);
assert.equal(b.waitReason,'signal');
assert(Math.abs(b.s-line(e94))<1e-6,'actual stop differs from audited line');
assert(!Drivers.__junctionHeld(b,e94.node),'red wait holds crossing');
const green=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(e94.sig,e94.dx,e94.dy,t).green);
R.g.vt=green;
for(let i=0;i<100&&b.s<=e94.s;i++)Drivers.__tickOfflineBus(.05,R);
assert(b.s>e94.s,'route 94 failed to resume');
console.log('Evlogi coach stop-line swept clearance and signal resume passed',{checks,line:line(e94)});
`)(assert);

// A returning 94 starts across the noses of the three westbound lanes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const approach=graph.edges.find(e=>e.id==='osm:283133452:segment:0:forward');
const route=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti').returnPath;
assert(approach.lanes===3&&route.len>=1);
const through=[];
for(const r of Drivers.__busRoutes()){
 for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==approach.b.x||ev.node.y!==approach.b.y||
     Math.abs(ev.dx*approach.dx+ev.dy*approach.dy)>.8)continue;
  for(let i=-100;i<=100;i++)through.push({kind:r.kind,id:r.id,
   p:Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.01,bay:0,dir:1})});
 }
}
assert(through.some(q=>q.id.startsWith('604:'))&&through.some(q=>q.id.startsWith('3:')));
const sweep=Array.from({length:101},(_,i)=>Drivers.placeBus({r:route,s:i*.01,bay:0,dir:1,kind:'bus'}));
let checks=0;
for(const next of approach.b.out)for(const kind of ['hatch','taxi','sedan','police','van','semi']){
 if(!graph.legalTurn(approach,next,kind))continue;
 for(let lane=0;lane<approach.lanes;lane++){
  const off=graph.laneOffset(approach,lane,kind).off;
  const s=approach.len-graph.entryStopLine(approach,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({e:approach,next,kind,lane,off,s});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of through)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),kind+" clips "+q.id);
  for(const q of sweep){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,.015),kind+' lane '+lane+' clips returning 94');
   checks++;
  }
 }
}
assert(checks>=1818);
console.log('Route 94 westbound queue clearance passed',checks);
`)(assert);

// An Evlogi car held on red must also clear the westbound trailer.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
const a=find('283133452'),e=find('431860079'),link=find('431859930');
const exit=link.b.out.find(q=>q.sourceWayId==='769446292');
const red=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(link.b.signal,link.dx,link.dy,i).red);
const poses=[];
const kinds=['semi','sedan','police','hatch','taxi','van'];
for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++)for(const b of a.b.out){
 if(!g.legalTurn(a,b,kind))continue;
 const {off}=g.laneOffset(a,lane,kind),to=g.laneOffset(b,lane,kind);
 for(let i=-80;i<=50;i++)poses.push([kind,Drivers.place(i<0?{kind,e:a,next:b,s:a.len+i*.01,lane,off}:
  {kind,e:b,prev:a,prevOff:off,lane:to.idx,off:to.off,s:i*.01})]);
}
assert(poses.length>0);
for(let lane=0;lane<e.lanes;lane++)for(const kind of kinds){
 const {off}=g.laneOffset(e,lane,kind),body=VehicleGeometry.size(kind).l;
 const remain=body+.54-link.len;
 const c={kind,e,next:link,routeEdges:[link,exit],s:e.len-remain,lane,off,v:.6};
 assert.equal(Drivers.__shortRoom(c,remain,body,red,{networkTrams:[]},Infinity,.05),0);
 const p=Drivers.place(c);
 for(const [k,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.02),
  kind+' in lane '+lane+' waits inside '+k+' sweep');
}
`)(assert);

// A waiting van can keep its destination via the through lanes when
// the left turn stays blocked by trams for a full signal cycle.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280990334');
const next=e.b.out.find(e=>e.sourceWayId==='544150315');
const goal={x:31.54,y:77.82},kind='van',body=VehicleGeometry.size(kind).l;
const c={id:'car:83',kind,e,next,s:e.len-g.entryStopLine(e,next,body),goal,
 lane:1,off:g.laneOffset(e,1,kind).off,v:.6,speed:0,distance:0,stuck:16,chosen:true,junctions:new Set()};
const b=Drivers.buses.find(b=>b.r.id==='604:shape:13v2x6c');
Object.assign(b,{s:44.46658317517871,dir:1,bay:0,wait:0,waitReason:'queue'});
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.splice(0,Drivers.fleet.length,c);
const arm=next.b.out.find(q=>q.sourceWayId==='20210186');
const t={x:arm.b.x,y:arm.b.y,dx:-arm.dx,dy:-arm.dy,speed:.42,source:'sim',clearanceBlocked:true};
const R={g:{vt:135.6},networkTrams:[t],nearPeds:()=>[]};
Drivers.update(.05,R);
assert.equal(c.next,next);
assert.equal(b.waitReason,'queue');
const stopped=c.s;
Drivers.update(.05,R);
assert.equal(c.s,stopped);
assert.equal(c.next.sourceWayId,'280990332');
assert.equal(c.goal,goal);
assert.equal(c.routeEdges.at(-1).b.x,goal.x);
assert.equal(c.routeEdges.at(-1).b.y,goal.y);
assert(!c.junctions.size);
`)(assert);

// A tram queue can persist through several greens without a bus
// behind the first car. Keep the route until two missed cycles,
// then replan at the line without inheriting a crossing claim.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.splice(0);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280990334');
const next=e.b.out.find(e=>e.sourceWayId==='544150315');
const through=e.b.out.find(e=>e.sourceWayId==='280990332');
const arm=next.b.out.find(q=>q.sourceWayId==='20210186');
const t={x:arm.b.x,y:arm.b.y,dx:-arm.dx,dy:-arm.dy,speed:.42,source:'sim',clearanceBlocked:true};
for(const kind of ['semi','hatch','taxi','police','van','sedan'])for(let lane=0;lane<e.lanes;lane++){
 const goal={x:through.b.x,y:through.b.y},body=VehicleGeometry.size(kind).l;
 const c={id:'car:125',kind,e,next,s:e.len-g.entryStopLine(e,next,body),goal,
  lane,off:g.laneOffset(e,lane,kind).off,v:.6,speed:0,distance:0,stuck:31.92,chosen:true,junctions:new Set()};
 Drivers.fleet.splice(0,Drivers.fleet.length,c);
 const R={g:{vt:135.6},networkTrams:[t],nearPeds:()=>[]};
 const p=Drivers.place(c);
 Drivers.update(.05,R);
 assert.equal(c.waitReason,'tram',kind);
 assert(c.next===next);
 Drivers.update(.05,R);
 assert(c.next===through,kind+' did not replan on lane '+lane);
 assert.equal(c.goal,goal);
 assert(c.routeEdges[0]===through);
 assert.equal(c.routeEdges.at(-1).b.x,goal.x);
 assert.equal(c.routeEdges.at(-1).b.y,goal.y);
 assert.deepEqual(Drivers.place(c),p);
 assert(!c.junctions.size);
}
`)(assert);

// Vary arrival time on both sides of the conflict. Include an Evlogi
// driver already waiting a full cycle when a moving tram approaches.
for(const test of [
  // The through trailer needs to clear the Pencho median before TM30 arrives.
  {from:280653320,to:280653326,exit:'907861233',kind:'semi',speed:.6008,distance:1,time:235,
   tram:'tram:sim:TM30:0:0',s:97.8,tramSpeed:.378,delays:[0]},
  {from:280990334,to:280990332,kind:'hatch',speed:.515,distance:.535,time:6,
   tram:'tram:sim:TM23:1:0',s:84,tramSpeed:.426,delays:[0,17]},
  {from:603512962,to:603512959,exit:'603512964',kind:'police',speed:.673,distance:.75,time:10,
   tram:'tram:sim:TM40:0:1',s:16.25,tramSpeed:.402,delays:[0]},
  {from:603512962,to:603512959,exit:'673724111',kind:'police',speed:.7222,distance:.75,time:473,
   tram:'tram:sim:TM40:0:0',s:19.8,dir:-1,tramSpeed:.378,delays:[0]}
])new Function('assert','test',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const e=find(test.from),link=find(test.to),south=link.b.out.find(q=>!test.exit||q.sourceWayId===test.exit);
const {kind,speed}=test;
const tram=Trams.__fleet().find(t=>t.id===test.tram);
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
for(const stuck of test.delays)for(let n=0;n<40;n++){
 Drivers.__releaseJunction(c);
 Object.assign(tram,{s:test.s+n*.05,dir:test.dir??1,bodySign:1,dwell:0,speed:test.tramSpeed,parked:false});
 Object.assign(c,{kind,e,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,south],s:e.len-test.distance,
 lane:0,off:g.laneOffset(e,0,kind).off,v:speed,speed,stuck,distance:0,junctions:new Set()});
 Drivers.__indexVehicles();
 const R={g:{vt:test.time},nearPeds:()=>[],networkTrams:[]};
 let waited=false;
 for(let i=0;i<520;i++){
  Trams.update(.05);R.networkTrams=Trams.list();
  Drivers.update(.05,R);R.g.vt+=.05;
  const t=R.networkTrams[0];
  const p={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',p,.01),test.tram+' overlap '+n+' at '+i);
  if(c.e===south)break;
  if(c.e===e&&c.waitReason==='tram')waited=true;
 }
 assert.equal(c.e.id,south.id,test.tram+' must drain '+n);
 if(n===22)assert(waited,test.tram+' must have priority');
}
`)(assert,test);

new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const routes=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]);
for(const [way,exit,route,carWaits] of [
  ['111639651','1125888513','5:shape:1sbki07:network-return',true],
  ['1510873262','1510873262','6:shape:iq1b63',false]
]){
  const r=routes.find(r=>r?.id===route);
  const e=g.edges.find(e=>e.sourceWayId===way&&e.sourceSegment===0&&e.direction==='forward');
  const next=e.b.out.find(q=>q.sourceWayId===exit);
  const event=Drivers.__busJunctionEvents(r).find(t=>t.node===(carWaits?e.b:e.a));
  assert(next&&event);
  let held;
  if(!carWaits){
    const trailer={kind:'semi',distance:0};
    assert(Drivers.__claimJunction(trailer,event.node,1));
    const b=Drivers.buses.find(b=>b.r===r);
    Drivers.buses.splice(0,Drivers.buses.length,b);
    Drivers.fleet.length=0;
    Object.assign(b,{s:.04,dir:1,wait:0,bay:0,parked:false,stop:-1});
    for(let i=0;i<30;i++)Drivers.__tickOfflineBus(.05,null);
    held=b.s;
    assert(held>.04&&b.waitReason==='junction');
    Drivers.__releaseJunction(trailer);
    for(let i=0;i<500&&b.s<=event.s;i++)Drivers.__tickOfflineBus(.05,null);
    assert(b.s>event.s,'Terminal queue must drain');
  }
  for(const kind of ['semi','sedan','police','hatch','taxi','van']){
    const stop=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    const off=g.laneOffset(e,0,kind).off;
    const busStop=held;
    assert(carWaits?stop>0:busStop>0);
    for(let i=0;i<=200;i++){
      const s=carWaits?stop:e.len*i/200;
      const car=Drivers.place({e,next,kind,lane:0,off,s});
      const bus=Drivers.placeBus({r,kind:r.kind,s:carWaits?event.s-1+i*.01:busStop,dir:1,bay:0});
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,bus,.015),kind+' against '+route+' at '+i);
    }
  }
}
`)(assert);
