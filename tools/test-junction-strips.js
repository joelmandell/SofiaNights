'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const net=Drivers.__roundTest(),edge=id=>net.edges.find(e=>e.id.startsWith('osm:'+id+':'));
function car(kind,a,b,s){
 const e=edge(a),next=edge(b),{off,idx:lane}=net.laneOffset(e,kind==='semi'?1:0,kind);
 return {kind,e,next,s,off,lane,distance:s};
}
// Four adjoining signals. A van waiting for the second light still
// owns the first junction while a truck needs to exit the third.
const v=car('van',23129609,280653325,0),m=Drivers.__vehicleMovement(v,v.e.b);
const t=car('semi',23129354,1050186715,.7542191811411284),n=Drivers.__vehicleMovement(t,t.e.b);
const node=v.e.b;
assert(Drivers.__claimJunction(v,node,.425,m));
assert(!Drivers.__claimJunction(t,t.e.b,1,n),'conflicting approach must wait');
Object.assign(v,car('van',280653325,23129354,.422681202353685));
assert(Drivers.__claimJunction(t,t.e.b,1,n),'truck should clear a disjoint exit');
assert(Drivers.__junctionHeld(v,node),'van lost its own crossing');
assert(!Drivers.__claimJunction({},node,1,n),'same junction must stay exclusive');
let checked=0;
for(const kind of ['sedan','semi','van']){
 let count=0;
 for(const e of net.edges){
  if(e.closed||!e.b.junction||e.len<1.1)continue;
  const next=e.b.out.find(q=>q.len>1.1&&q!==e.twin&&net.legalTurn(e,q,kind));
  if(!next)continue;
  const lane=net.laneOffset(e,0,kind),out=net.laneOffset(next,lane.idx,kind);
  const c={kind,e,next,lane:lane.idx,off:lane.off};
  const move=Drivers.__vehicleMovement(c,e.b),dim=VehicleGeometry.size(kind);
  for(const side of [0,1]){
   const box=move.strips[side];
   assert(box);
   for(let i=0;i<=55;i++){
    const p=Drivers.place(side?{kind,e:next,prev:e,prevOff:c.off,lane:out.idx,off:out.off,s:i*.01}:{...c,s:e.len-i*.01});
    for(const l of [-dim.l,dim.l])for(const w of [-dim.w,dim.w]){
     const x=p.x-box.x+l*Math.cos(p.ang)-w*Math.sin(p.ang),y=p.y-box.y+l*Math.sin(p.ang)+w*Math.cos(p.ang);
     assert(Math.abs(x*Math.cos(box.ang)+y*Math.sin(box.ang))<=box.halfLength+box.pad);
     assert(Math.abs(y*Math.cos(box.ang)-x*Math.sin(box.ang))<=box.halfWidth+box.pad);
     checked++;
    }
   }
  }
  if(++count===40)break;
 }
 assert.equal(count,40);
}
// The Vasil Levski exit crosses multiple short links. Check the
// adjoining blends both before and after the shared node.
const route=[43699756,1510873261,1510873264,1510873265].map(edge);
for(let i=1;i<=2;i++){
 const e=route[i],prev=route[i-1],next=route[i+1],kind='van';
 const prior=net.laneOffset(prev,2,kind),lane=net.laneOffset(e,prior.idx,kind);
 const car={kind,e,prev,next,prevOff:prior.off,lane:lane.idx,off:lane.off};
 const before={kind,e:prev,next:e,off:prior.off,lane:prior.idx};
 const boxes=[Drivers.__vehicleMovement(car,e.b).strips[0],Drivers.__vehicleMovement(before,e.a).strips[1]];
 const dim=VehicleGeometry.size(kind);
 for(const box of boxes){
  assert(box,'missing short-link bound');
  for(let j=0;j<=100;j++){
   const p=Drivers.place({...car,s:e.len*j/100});
   const c=Math.cos(box.ang),s=Math.sin(box.ang),dx=p.x-box.x,dy=p.y-box.y;
   const a=Math.abs(Math.cos(p.ang-box.ang)),b=Math.abs(Math.sin(p.ang-box.ang));
   assert(Math.abs(dx*c+dy*s)+a*dim.l+b*dim.w<=box.halfLength+box.pad);
   assert(Math.abs(dy*c-dx*s)+a*dim.w+b*dim.l<=box.halfWidth+box.pad);
  }
 }
}
console.log('Paired signals and junction body corners passed',checked);
`)(assert);

// A red queue across three lanes must leave room for the line 9 return.
new Function('assert',prefix+code+`
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[]};
Drivers.update(.05,R);
const graph=Drivers.__roundTest(),e=graph.edges.find(e=>e.id==='osm:1338892529:segment:0:forward');
const b=Drivers.buses.find(b=>b.r.id==='9:shape:1ar9uic'),r=b.r.returnPath;
const light=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b.signal);
const car=Drivers.fleet[0];
Drivers.__pauseAdmission();
Drivers.buses.length=0;
Drivers.fleet.splice(0,Drivers.fleet.length,car);
const red=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.b.signal,e.dx,e.dy,i).red);
g.vt=red;
for(const kind of ['sedan','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 const {off}=graph.laneOffset(e,lane,kind),prev=e.a.incoming.find(a=>a!==e.twin);
 const prevOff=graph.laneOffset(prev,lane,kind).off;
 Object.assign(car,{kind,e,lane,off,prev,prevOff,s:0,speed:.3,chosen:true,next:e.b.out.find(q=>graph.legalTurn(e,q,kind))});
 for(let i=0;i<35;i++)Drivers.update(.05,R);
 const p=Drivers.place(car);
 assert(car.s>.05&&car.waitReason==='signal'&&!car.retiring);
 for(let i=-100;i<=100;i++){
  const q=Drivers.placeBus({...b,r,s:light.s+i*.01,bay:0});
  assert(!Drivers.__vehicleFootprintsOverlap(kind,p,b.kind,q),kind+' blocked line 9');
 }
}
`)(assert);

// Trolleybus 7 can wait at a signal while its terminal stays reserved.
// Route 94 clears the straight exit, but cannot enter the terminal itself.
new Function('assert',prefix+code.replace('__busRoutes:', 'returnPoseAvailable,remainingReturn,activeJunction,junctionId,__busRoutes:')+`
Drivers.update(.001,null);
const t=Drivers.buses.find(b=>b.r.id==='7:shape:1w6o8rd');
const bus=Drivers.buses.find(b=>b.r.id==='94:shape:2yp6hu');
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
Object.assign(t,{pendingReturn:t.r.returnPath,distance:0,junctions:new Set()});
assert(Drivers.returnPoseAvailable(t,null));
Object.assign(t,{r:t.pendingReturn,s:0,bay:0});
bus.r=bus.r.returnPath;
const node={x:50.16,y:70.78},held=Drivers.activeJunction(Drivers.junctionId(node));
assert.equal(held.actor,t);
const event=Drivers.__busJunctionEvents(bus.r).find(e=>e.node.x===51.15&&e.node.y===69.28);
const sweep=Drivers.__vehicleMovement(bus,event.node,event);
assert(!Drivers.__claimJunction(bus,event.node,1,sweep));
t.s=t.distance=.47883381887320187;
const strip=Drivers.remainingReturn(held).strips[0],{l,w}=VehicleGeometry.size(t.kind);
for(let i=0;i<=30;i++)for(const bay of [0,.5,1]){
 const p=Drivers.placeBus({...t,bay,s:t.s+(held.clearAt-t.s)*i/30});
 const dx=p.x-strip.x,dy=p.y-strip.y;
 assert(Math.abs(p.ang-strip.ang)<1e-8);
 assert(Math.abs(dx*p.ux+dy*p.uy)+l<=strip.halfLength+strip.pad);
 assert(Math.abs(dy*p.ux-dx*p.uy)+w<=strip.halfWidth+strip.pad);
}
assert(!Drivers.__claimJunction(bus,node,1,sweep));
assert(!Drivers.__claimJunction({},event.node,null,sweep),"pedestrian protection narrowed");
assert(!Drivers.__claimJunction(bus,event.node,1,{segments:[[strip,strip]],radius:.15}));
assert(Drivers.__claimJunction(bus,event.node,1,sweep));
assert(Drivers.__junctionHeld(t,node));
`)(assert);

// Two straight approaches at the unsignalled intersection (64.50, 19.62).
new Function('assert',prefix+code.replace('__busRoutes:', '__blocked:blockedTrailerMerge,__room:crossoverRoom,__entryStopLine:entryStopLine, __busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const net=Drivers.__roundTest(),sample=Drivers.fleet.find(c=>c.kind==='sedan');
function approach(id,way){
 const e=net.edges.find(q=>q.id==='osm:'+way+':segment:0:forward');
 const next=e.b.out.find(o=>o.dx*e.dx+o.dy*e.dy>.95);
 const {off,idx:lane}=net.laneOffset(e,0,'sedan');
 return {...sample,id,kind:'sedan',e,next,chosen:true,prev:null,off,lane,junctions:new Set(),
   speed:.25,v:.5,s:e.len-Drivers.__entryStopLine(e,next,VehicleGeometry.size('sedan').l)};
}
// Seed 5170, second 250. A turning semi has reached the far signal
// while another semi is waiting on the straight approach.
{
 const rear=approach('car:129',1167966916),front=approach('car:123',672925847);
 const prev=net.edges.find(e=>e.sourceWayId==='672999662');
 assert(rear.next===front.e&&prev.b===front.e.a);
 front.prev=prev;
 front.prevOff=net.laneOffset(prev,0,'semi').off;
 for(const c of [front,rear]){
   c.kind='semi';
   c.off=net.laneOffset(c.e,0,c.kind).off;
   c.s=c.e.len-Drivers.__entryStopLine(c.e,c.next,VehicleGeometry.size(c.kind).l);
 }
 const turning={...front,e:net.edges.find(e=>e.sourceWayId==='668557311'),next:prev};
 assert(Drivers.__blocked(turning,new Map([[rear.e,[rear]]])),'straight queue must clear first');
 assert(Drivers.__blocked(turning,new Map([[front.e,[front]]])),'short exit still occupied');
 assert(!Drivers.__blocked(turning,new Map()),'clear approach permits the merge');
 const west=turning.e,east=net.edges.find(e=>e.sourceWayId==='300225753');
 const pose=(e,s)=>Drivers.place({e,s,kind:'semi',lane:0,off:net.laneOffset(e,0,'semi').off});
 for(let i=0;i<=100;i++){
   const a=pose(west,west.len*i/100);
   const along=(a.x-east.a.x)*east.dx+(a.y-east.a.y)*east.dy;
   const b=pose(east,Math.max(0,along));
   for(const p of [a,b])assert(Drivers.__roadClear('semi',p.x,p.y,p.ang));
   assert(!Drivers.__vehicleFootprintsOverlap('semi',a,'semi',b),'opposing trailers overlap');
 }
}
// Seed 8099, second 67. Both approaches request the same outbound lane.
{
 const north=approach('car:6',672925846),east=approach('car:16',672924362);
 const next=north.e.b.out.find(e=>e.sourceWayId==='288281161');
 assert(next&&north.e.b===east.e.b);
 for(const c of [north,east]){
   c.next=next;
   if(c===east)c.kind='hatch';
   c.off=net.laneOffset(c.e,0,c.kind).off;
   c.s=c.e.len-Drivers.__entryStopLine(c.e,next,VehicleGeometry.size(c.kind).l);
 }
 const body=VehicleGeometry.size(north.kind).l;
 north.s=0;
 const room=map=>Drivers.__room(north,north.e.len,body,map);
 assert.equal(room(new Map()),Infinity);
 north.s=room(new Map([[east.e,[east]]]));
 assert(Number.isFinite(north.s));
 assert(!Drivers.__vehicleFootprintsOverlap(north.kind,Drivers.place(north),east.kind,Drivers.place(east)),
   'northbound nose obstructs the Pirotska crossover');
}
for(const reverse of [false,true])for(const waited of [false,true]){
 const right=approach('car:2',15067169),left=approach('car:1',951270565),node=left.e.b;
 assert.equal(node,right.e.b);
 Drivers.fleet.length=0;
 if(waited){
   const blocker={};
   assert(Drivers.__claimJunction(blocker,node));
   Drivers.fleet.push(left);
   Drivers.update(.05,null);
   assert.equal(left.waitReason,'junction');
   Drivers.__releaseJunction(blocker);
 }
 Drivers.fleet.splice(0,Drivers.fleet.length,...(reverse?[right,left]:[left,right]));
 Drivers.update(.05,null);
 assert(Drivers.__junctionHeld(waited?left:right,node),'incorrect priority '+JSON.stringify({reverse,waited}));
 for(let step=0;step<120;step++){
   Drivers.update(.05,null);
   assert(!Drivers.__vehicleFootprintsOverlap(left.kind,Drivers.place(left),right.kind,Drivers.place(right)), "crossing contact at "+step);
 }
 assert(left.e.b!==node&&right.e.b!==node,"both cars must clear");
 for(const c of [left,right])Drivers.__releaseJunction(c);
}
`)(assert);

// Veslets is too narrow to pass an opposing tram. Preserve the
// direct route when clear and the destination when diverting.
new Function('assert',prefix+code.replace('__busRoutes:', '__avoid:avoidVesletsConflict,__busRoutes:')+`
Drivers.build();
const {edges,allowed,legalTurn}=Drivers.__roundTest();
const link=edges.find(e=>e.sourceWayId==='20310067');
assert(link&&!link.closed&&link.a.incoming.length===2);
assert(allowed(link,'bus')&&allowed(link,'trolleybus'));
const tram={x:46.36,y:25.73,dx:-.986,dy:.169,speed:.378};
for(const kind of ['hatch','sedan','police','taxi','van']){
 for(const e of link.a.incoming){
   const c={e,s:e.len-1.5,v:.739,kind,goal:link.b,next:link,routeEdges:[link]};
   for(const networkTrams of [[],[{...tram,dx:.986,dy:-.169}],[{...tram,x:65}],
       [{...tram,x:41,y:24,dx:link.dx,dy:link.dy}]]){
     Drivers.__avoid(c,{networkTrams});
     assert.equal(c.next,link);
   }
   Drivers.__avoid(c,{networkTrams:[tram]});
   const route=c.routeEdges;
   assert(route.length>1&&!route.includes(link)&&route[0]===c.next);
   let prev=e;
   for(const next of route){
     assert(prev.b===next.a&&legalTurn(prev,next,kind));
     prev=next;
   }
   assert(prev.b===link.b&&c.goal===link.b);
 }
}
`)(assert);

// Both turns onto the short Pirotska connector must cover the far
// steering blend for every continuation, including a return turn.
new Function('assert',prefix+code+`
Drivers.build();
const {edges,laneOffset}=Drivers.__roundTest();
for(const e of edges.filter(q=>['672924371','672925846'].includes(q.sourceWayId))){
 const link=e.b.out.find(q=>q.sourceWayId==='672924362');
 assert(link);
 for(const kind of ['police','van','sedan'])for(const lane of [0,1]){
  const off=laneOffset(e,lane,kind).off,dim=VehicleGeometry.size(kind);
  const move=Drivers.__vehicleMovement({e,next:link,kind,lane,off},e.b);
  const strip=move.railExit; assert.strictEqual(move.strips[1],null);
  assert(strip,'missing Pirotska exit bound');
  const ux=Math.cos(strip.ang),uy=Math.sin(strip.ang),out=laneOffset(link,lane,kind);
  for(const next of link.b.out)for(let i=0;i<=100;i++){
   const p=Drivers.place({e:link,prev:e,prevOff:off,next,kind,lane:out.idx,off:out.off,s:link.len*i/100});
   for(const a of [-dim.l,dim.l])for(const b of [-dim.w,dim.w]){
    const x=p.x-strip.x+a*Math.cos(p.ang)-b*Math.sin(p.ang);
    const y=p.y-strip.y+a*Math.sin(p.ang)+b*Math.cos(p.ang);
    assert(Math.abs(x*ux+y*uy)<=strip.halfLength+strip.pad);
    assert(Math.abs(y*ux-x*uy)<=strip.halfWidth+strip.pad);
   }
  }
 }
}
`)(assert);

// Dondukov fork. A queued N1 must leave the return turn open. An
// opposing N3 must clear the eastbound queue throughout its bend.
new Function('assert',prefix+code.replace('__busRoutes:', '__forkSetback:forkSetback,__busRoutes:')+`
Drivers.update(.001,null);
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id);
const next=edge('157756008:segment:0:forward');
for(const [id,e,kind] of [
 ['N1:shape:ncw89d',edge('554835481:segment:0:reverse'),'hatch'],
 ['N3:shape:xf4imf',edge('672974536:segment:0:forward'),'sedan']]){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b);
 const off=laneOffset(e,0,kind).off;
 const east=ev.dx>0;
 Drivers.fleet.length=Drivers.buses.length=0;
 Drivers.__indexVehicles();
 assert.equal(Drivers.__forkSetback(ev),0);
 Drivers.fleet.push({e,kind,next,lane:0,off,s:e.len-.04});
 Drivers.__indexVehicles();
 const stop=VehicleGeometry.size('bus').l+Math.max(.045,Drivers.__forkSetback(ev));
 for(let i=0;i<=100;i++){
   const car=Drivers.place({e,kind,next,lane:0,off,s:e.len-(east?.20*(1-i/100):.22)});
   const bus=Drivers.placeBus({r,dir:1,kind:'bus',bay:0,s:ev.s+(east?-stop:i*.012-.6)});
   assert(Drivers.__roadClear('bus',bus.x,bus.y,bus.ang));
   assert(!Drivers.__vehicleFootprintsOverlap(kind,car,'bus',bus),id+' clearance sample '+i);
 }
}
`)(assert);

// A stationary queue can straddle the bend before Vasil Levski.
// Sweep all shared strips, with each body taking either position.
new Function('assert',prefix+code.replace('__spawn:spawn,','__spawn:spawn,__bendGap:bendGap,')+`
Drivers.build();
const {edges,laneOffset}=Drivers.__roundTest();
const a=edges.find(e=>e.id==='osm:280990331:segment:0:forward'),b=a.b.out[0];
assert.equal(b.id,'osm:280990331:segment:1:forward');
let checks=0;
for(const kind of ['hatch','van','semi'])for(const other of ['hatch','van','semi']){
 for(let lane=0;lane<2;lane++)for(let j=0;j<=1;j++){
  const off=laneOffset(a,lane,kind).off,leaderOff=laneOffset(b,j,other).off;
  const c={kind,e:a,next:b,lane,off},q={kind:other,e:b,prev:a,lane:j,off:leaderOff,prevOff:leaderOff};
  const gap=Drivers.__bendGap(c,q);
  for(let i=0;i<=100;i++){
   c.s=a.len-gap*(1-i/100);q.s=gap*i/100;
   const p=Drivers.place(c),r=Drivers.place(q);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,r),
     'inside bend contact '+[kind,other,lane,j,i]);
   checks++;
  }
 }
}
assert.equal(checks,3636);
`)(assert);
// The Skobelev service lane and through lane run in parallel on
// distinct OSM ways. A faster van must not pass through the taxi.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),cars=Drivers.fleet;
cars.splice(2);Drivers.buses.length=0;
function stage(c,id,kind,s,v){
 const e=g.edges.find(e=>e.id===id);
 Object.assign(c,{kind,e,s,v,speed:v,off:g.laneOffset(e,0,kind).off,lane:0,next:e.b.out[0],
   chosen:true,prev:null,parking:null,distance:0,stuck:0,routeEdges:[e.b.out[0]]});
}
const [taxi,van]=cars;
stage(taxi,'osm:415759689:segment:2:forward','taxi',.785,.575);
stage(van,'osm:58789674:segment:0:forward','van',2.568,.701);
Drivers.__indexVehicles();
let low=1;
for(let step=0;step<150;step++){
 Drivers.update(.05,{nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('taxi',Drivers.place(taxi),'van',Drivers.place(van),.015),
   'overlap on Skobelev at '+step);
 low=Math.min(low,van.speed);
}
assert(low<.6&&taxi.distance>4&&van.distance>4);
`)(assert);
// Sweep both Iskar approaches and the Vasil Levski through movement
// past cars waiting for green. Sample the turn blend on both edges.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
for(const id of ['157756030','672179288','651603536']){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
 const poses=[];
 for(const a of e.b.incoming)if(a!==e)for(const b of e.b.out){
  if(b===a.twin||b===e.twin||!g.legalTurn(a,b,'van'))continue;
  for(let lane=0;lane<a.lanes;lane++){
   const off=g.laneOffset(a,lane,'van').off,exit=g.laneOffset(b,lane,'van');
   for(let j=-60;j<=60;j++){
    const s=j*.01;
    if(s< -a.len||s>b.len)continue;
    const c=s<0?{e:a,s:a.len+s,lane,off,next:b}:
      {e:b,s,lane:exit.idx,off:exit.off,prev:a,prevOff:off};
    poses.push(Drivers.place({...c,kind:'van'}));
   }
  }
 }
 assert(poses.length);
 for(const kind of ['hatch','sedan','van','semi'])for(let lane=0;lane<e.lanes;lane++){
  if(!g.allowed(e,kind))continue;
  const next=e.b.out[0],off=g.laneOffset(e,lane,kind).off;
  const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,s,next,lane,off});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'van',q,.01),id+' lane '+lane+' '+kind);
 }
}
`)(assert);

// Two adjacent boxes at Evlogi. The semi turns northwest while the
// van turns southeast. The broad fallback circles intersect.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
function approach(kind,id,to,s,prev){
 const e=g.edges.find(e=>e.sourceWayId===id);
 const next=e.b.out.find(q=>q.sourceWayId===to);
 const off=g.laneOffset(e,0,kind).off;
 return {kind,e,next,s,off,lane:0,distance:s,prev,prevOff:prev?g.laneOffset(prev,0,kind).off:0};
}
const truck=approach('semi','769446293','20275109',.730821);
const van=approach('van','1224369993','769446289',.176086,g.edges.find(e=>e.sourceWayId==='256185603'));
const reserve=c=>Drivers.__reserveVehicleCrossing(c,c.e.b,c.e.len-c.s,VehicleGeometry.size(c.kind).l,null);
assert(reserve(truck));
assert(!reserve(van));
van.stuck=18;
assert(reserve(van),'disjoint turns blocked through a full cycle');
assert(!reserve({...van,junctions:new Set()}),'second vehicle entered an occupied junction');
// Sweep both links, including the second blend for every continuation.
function poses(c){
 const ps=[],e=c.next,lane=g.laneOffset(e,c.lane,c.kind);
 for(let i=0;i<=24;i++)ps.push(Drivers.place({...c,s:c.s+(c.e.len-c.s)*i/24}));
 for(const next of e.b.out)for(let i=0;i<=48;i++)
  ps.push(Drivers.place({...c,prev:c.e,prevOff:c.off,e,off:lane.off,lane:lane.idx,next,s:e.len*i/48}));
 return ps;
}
const trucks=poses(truck),vans=poses(van);
for(const p of trucks)for(const q of vans)
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'van',q,.01));
`)(assert);

// Both incoming lanes merge beside TM32 on the last bend of Vitosha.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const before=edge(157694431),bend=edge(1292783807),end=edge(379952744);
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM32:1:0');
const poses=[];
for(const dir of [-1,1])for(let s=0;s<tr.path.cum.at(-1);s+=.01){
 const p=Trams.__pointAt(tr.path,s,dir);
 if(Math.hypot(p.x-2.6,p.y-95.07)<2.6)poses.push({x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
}
assert(poses.length>100);
for(const [prev,e,next] of [[before,bend,end],[bend,end,null]]){
 assert.equal(e.lanes,1);
 for(const kind of ['semi','van','taxi','police','hatch','sedan'])for(let lane=0;lane<prev.lanes;lane++){
  const off=g.laneOffset(e,0,kind).off,prevOff=g.laneOffset(prev,lane,kind).off;
  for(let s=0;s<=e.len;s+=.01){
   const p=Drivers.place({kind,e,prev,next,prevOff,s,off,lane:0});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),e.id+' off road at '+s);
   assert(!poses.some(t=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.006)),kind+' overlaps TM32 at '+s);
  }
 }
}
`)(assert);

// Levski and Tsar Osvoboditel receive a divided approach alongside a waiting semi.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
for(const [from,to] of [[1510873265,524238720],[157756008,375682041]]){
 const prev=g.edges.find(e=>e.sourceWayId===String(from)&&e.b.out.some(q=>q.sourceWayId===String(to)));
 const e=prev.b.out.find(e=>e.sourceWayId===String(to)),opp=e.twin;
 for(const kind of ['semi','van','sedan','hatch','taxi','police']){
  const lane=0,off=g.laneOffset(e,lane,kind).off,prevOff=g.laneOffset(prev,lane,kind).off;
  const other=Drivers.place({kind:'semi',e:opp,s:opp.len-.605,lane,off:g.laneOffset(opp,lane,'semi').off});
  let last;
  for(let i=-40;i<=65;i++){
   const p=Drivers.place(i<0?{kind,e:prev,next:e,s:prev.len+i/100,lane,off:prevOff}:
     {kind,e,prev,s:i/100,lane,off,prevOff});
   if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.021,'discontinuous merge on '+to);
   last=p;
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',other,.006),kind+' crossed into opposing queue on '+to);
  }
 }
}
`)(assert);

// A returning leader on P. Parchevich still sweeps the inbound lane.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({bendGap,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='255061237'&&e.direction==='forward');
const b=e.twin;
for(const kind of ['hatch','van','sedan','police','taxi']){
 const leader={kind,e:b,prev:e,lane:0,off:g.laneOffset(b,0,kind).off,prevOff:g.laneOffset(e,0,kind).off};
 for(const follower of ['hatch','van','sedan','police','taxi']){
  const c={kind:follower,e,next:b,lane:0,off:g.laneOffset(e,0,follower).off};
  for(let i=0;i<60;i++){
   leader.s=i*.005;
   c.s=e.len-Math.max(g.bendGap(c,leader)-leader.s,g.entryStopLine(e,b,VehicleGeometry.size(follower).l));
   const a=Drivers.place(c),p=Drivers.place(leader);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,follower,a,.006),kind+' turning into '+follower);
   if(i===59)assert(c.s>e.len-.4,'queue failed to advance after the turn');
  }
 }
}
`)(assert);

// Trolleybus 8 and the northbound turn pass a three-lane southbound queue.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const {edges,laneOffset,entryStopLine}=Drivers.__roundTest();
const edge=(id,dir='forward')=>edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const e=edge(676214282),next=edge(670649270,'reverse'),arm=edge(670649270),out=edge(503016664);
const b=Drivers.buses.find(b=>b.r.id==='8:shape:6hea8u');
assert(e.b===out.a&&e.b===arm.b&&e.b===next.a);
const turns=[];
for(const kind of ['hatch','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 const off=laneOffset(e,lane,kind).off;
 for(let s=-1;s<1;s+=.01){
  const p=Drivers.place(s<0?{kind,lane,e,next,off,s:e.len+s}:
   {kind,lane,e:next,prev:e,prevOff:off,off:laneOffset(next,lane,kind).off,s});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'southbound '+kind+' '+s);
 }
}
for(const moving of ['van','semi'])for(let lane=0;lane<arm.lanes;lane++){
 const off=laneOffset(arm,lane,moving).off;
 for(let s=-.8;s<1.1;s+=.01){
  turns.push([moving,Drivers.place(s<0?{kind:moving,lane,e:arm,next:out,off,s:arm.len+s}:
   {kind:moving,lane,e:out,prev:arm,prevOff:off,off:laneOffset(out,lane,moving).off,s})]);
 }
}
for(let s=40.8;s<43;s+=.01)turns.push(['bus',Drivers.placeBus({...b,s,bay:0,dir:1})]);
for(const [k,q] of turns)assert(VehicleGeometry.roadClear(k,q.x,q.y,q.ang),'northbound '+k);
for(const kind of ['hatch','taxi','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 const s=e.len-entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,lane,e,next,off:laneOffset(e,lane,kind).off,s});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'queue off road');
 for(const [k,q] of turns){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),'queue blocks '+k);
 }
}
`)(assert);

// Check both Botev queues against the cross street and both rail directions.
new Function('assert',prefix+code+`
Drivers.build();Trams.fit(0,GRID);
const g=Drivers.__roundTest();
for(const [id,direction,from,to] of [
 ['1198097541','forward','658247780','671908756'],
 ['1198097539','reverse','300226733','1198097539']
]){
 const e=g.edges.find(e=>e.sourceWayId===id&&e.direction===direction);
 const arm=e.b.incoming.find(a=>a.sourceWayId===from);
 const exit=e.b.out.find(a=>a.sourceWayId===to);
 const poses=[];
 for(const kind of ['semi','sedan','police'])for(let lane=0;lane<arm.lanes;lane++){
  assert(g.legalTurn(arm,exit,kind));
  const off=g.laneOffset(arm,lane,kind).off;
  for(let s=-1;s<1;s+=.002){
   poses.push([kind,Drivers.place(s<0?{kind,e:arm,next:exit,off,lane,s:arm.len+s}:
    {kind,e:exit,prev:arm,prevOff:off,lane,off:g.laneOffset(exit,lane,kind).off,s})]);
  }
 }
 const paths=new Set(Trams.__fleet().map(t=>t.path));
 for(const path of paths){
  for(let i=1;i<path.pts.length;i++){
   const a=path.pts[i-1],b=path.pts[i];
   if(Math.min(a[1],b[1])>29||Math.max(a[1],b[1])<25||Math.min(a[0],b[0])>9||Math.max(a[0],b[0])<4)continue;
   for(let s=path.cum[i-1];s<path.cum[i];s+=.02)for(const d of [-1,1]){
    const p=Trams.__pointAt(path,s,d);
    if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<1.5)poses.push(['tram',{...p,ang:Math.atan2(p.dy,p.dx)}]);
   }
  }
 }
 assert(poses.length>1000,'expected Botev tram and road sweeps');
 for(const next of e.b.out)for(const kind of ['semi','van','sedan','police','hatch'])for(let lane=0;lane<e.lanes;lane++){
  if(!g.legalTurn(e,next,kind))continue;
  const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s,off:g.laneOffset(e,lane,kind).off,lane});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.025),
    kind+' lane '+lane+' blocks '+k+' near '+e.id);
 }
}
`)(assert);
// Both Botev signals can be green while there is too little time left
// for a van to leave the median. Reserve the far exit before entry.
for(const dir of ['forward','reverse']){
 new Function('assert','dir',prefix+code.replace('__busRoutes:', '__splitEntry:splitRailEntry, __shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.build();
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='1198097540'&&e.direction===dir);
const e=link.a.incoming.find(a=>a.dx*link.dx+a.dy*link.dy>.99);
const turn=link.a.incoming.find(a=>Math.abs(a.dx*link.dx+a.dy*link.dy)<.5);
assert(turn&&!Drivers.__splitEntry(turn,link),'opposing phases cannot share a green window');
const exit=link.b.out.find(a=>a.dx*link.dx+a.dy*link.dy>.99);
const kind='van',body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,link,body);
const c={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-remain,v:.65,speed:0,distance:0,stuck:0,junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,c);Drivers.buses.length=0;Drivers.__indexVehicles();
const green=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green;
const arrival=t=>t+(remain+link.len)/c.v+.35;
const times=Array.from({length:64},(_,i)=>i*.25).filter(green);
const early=times.find(t=>green(arrival(t))),late=times.find(t=>!green(arrival(t)));
assert(Number.isFinite(early)&&Number.isFinite(late));
const admit=t=>Drivers.__shortRoom(c,remain,body,t,{networkTrams:[],nearPeds:()=>[]},Infinity,.05);
assert.equal(admit(late),0);
assert(!Drivers.__junctionHeld(c,link.b));
assert.equal(admit(early),Infinity);
assert(Drivers.__junctionHeld(c,link.a)&&Drivers.__junctionHeld(c,link.b));
`)(assert,dir);
}

// A southbound left turn can reach the median before the tram but
// cannot leave it until the opposite phase. Wait clear of both tracks.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='300226733');
assert.equal(e.lanes,1);
const next=e.b.out.find(q=>q.sourceWayId==='1198097540');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM51:0:0');
let min=Infinity,at;
for(let s=0;s<tram.path.len;s+=.005)for(const d of [1,-1]){
 const p=Trams.__pointAt(tram.path,s,d),r=Math.hypot(p.x-6.223414,p.y-27.398101);
 if(r<min){min=r;at=s;tram.dir=d;}
}
assert(min<.005&&tram.dir===1);
for(const kind of ['hatch','sedan','police','van'])for(let lane=0;lane<e.lanes;lane++){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e,next,s,off:g.laneOffset(e,lane,kind).off,lane});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 let hits=0;
 for(let i=-350;i<=350;i++){
  const q=Trams.__pointAt(tram.path,at+i*.01,tram.dir);
  if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.015))hits++;
 }
 assert.equal(hits,0,kind+' waiting on the TM51 bend');
}
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__pauseAdmission();
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
Object.assign(tram,{s:at-2,dir:1,dwell:0,parked:false});
const kind='van',body=VehicleGeometry.size(kind).l;
const c={id:'test',kind,e,next,s:e.len-g.entryStopLine(e,next,body),v:.65,speed:0,lane:0,off:g.laneOffset(e,0,kind).off,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next,next.b.out.find(q=>q.sourceWayId==='1198097541')]};
Drivers.fleet.push(c);Drivers.__indexVehicles();
const R={nearPeds:()=>[],networkTrams:Trams.list(),g:{vt:3}};
assert(Drivers.phase(e.b.signal,e.dx,e.dy,3).green);
Drivers.update(.05,R);
assert.equal(c.waitReason,'tram');
assert.equal(c.distance,0);
assert(!c.junctions.size);
R.networkTrams=[];
Drivers.update(.05,R);
assert(c.distance>0&&Drivers.__junctionHeld(c,e.b),'left turn did not resume');
`)(assert);

// A free road crossing can still be unsafe when TM30 is approaching
// the far rail of the paired Pencho Slaveykov signals.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const b=Drivers.buses.find(b=>b.id==='sim:bus:72:shape:1m2g6f7:0:0');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM30:1:0');
const events=Drivers.__busJunctionEvents(b.r),i=events.findIndex(t=>t.sig?.x===4.98&&t.sig.y===91.46);
const body=VehicleGeometry.size(b.kind).l;
Object.assign(b,{s:events[i].s-body-events[i].setback,dir:1,wait:0,bay:0});
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.__indexVehicles();
let best=Infinity;
for(let s=0;s<tram.path.len;s+=.005)for(const d of [1,-1]){
 const p=Trams.__pointAt(tram.path,s,d),r=Math.hypot(p.x-4.992898,p.y-92.252218);
 if(r<best){best=r;Object.assign(tram,{s:s-d*1.065,dir:d,dwell:0,parked:false});}
}
assert(best<.005);
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
const scene={g:{vt:8},nearPeds:()=>[],networkTrams:Trams.list()};
const admit=()=>Drivers.__reserveBusApproach(b,events,i,body,scene,8);
assert(admit());
assert(Drivers.__junctionHeld(b,events[i].node)&&Drivers.__junctionHeld(b,events[i+1].node));
const pose=d=>{
 const q=Trams.__pointAt(tram.path,tram.s+d*tram.dir,tram.dir);
 return {x:q.x,y:q.y,ang:Math.atan2(q.dy*tram.dir,q.dx*tram.dir)};
};
let held=0;
for(let step=0;step<150;step++){
 scene.g.vt=8+step*.05;
 const advance=Drivers.tramCrossingRoom(pose(0),.02,pose,tram);
 if(!advance)held++;
 tram.s+=advance*tram.dir;
 scene.networkTrams=Trams.list();
 Drivers.__tickOfflineBus(.05,scene);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'tram',pose(0),.015),
   'TM30 struck bus 72 at step '+step);
}
assert(held>0&&held<120&&b.s>events[i+1].s+body,'both services must clear the crossing');
assert(!Drivers.__junctionHeld(b,events[i+1].node));
`)(assert);

// A van turning north and a westbound TM20 both clip a queued left
// turner at the default stop line. Keep through traffic at its own line.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672925846');
const left=e.b.out.find(e=>e.sourceWayId==='672924362'),north=e.b.out.find(e=>e.sourceWayId==='288281161');
const west=e.b.incoming.find(e=>e.sourceWayId==='288281160');
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM20:1:0');
const poses=[];
for(let s=0;s<tram.path.len;s+=.005){
 const q=Trams.__pointAt(tram.path,s,1);
 if(Math.hypot(q.x-e.b.x,q.y-e.b.y)<1.4)poses.push({x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)});
}
assert(poses.length>100);
for(const kind of ['police','van','sedan','hatch','taxi']){
 const body=VehicleGeometry.size(kind).l;
 const p=Drivers.place({kind,e,next:left,s:e.len-g.entryStopLine(e,left,body),lane:0,off:g.laneOffset(e,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01),kind+' against TM20');
 for(let i=0;i<=100;i++){
  const q=Drivers.place({kind:'van',e:west,next:north,s:west.len-i*.005,lane:0,off:g.laneOffset(west,0,'van').off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'van',q,.01),kind+' against van');
 }
}
`)(assert);

new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672925846');
const next=e.b.out.find(e=>e.sourceWayId==='672924362'),kind='police';
const car={id:'leader',kind,e,next,s:e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l),lane:0,off:g.laneOffset(e,0,kind).off};
const p=Drivers.place(car);
Drivers.__moveIndexedVehicle(car,kind,p);
// The northbound rail shares the inner lane on the approach.
for(const run of ['TM28:0:0','TM51:reverse','TM32:0:0','TM30:1:0','TM33:0:0']){
 const {path,dir,id}=Trams.__fleet().find(t=>t.id==='tram:sim:'+run);
 let best=Infinity,s0=0;
 const at=s=>{const q=Trams.__pointAt(path,s,dir);return {x:q.x,y:q.y,ang:Math.atan2(q.dy*dir,q.dx*dir)}};
 for(let s=0;s<path.len;s+=.02){
  const q=at(s),d=Math.hypot(p.x-q.x,p.y-q.y);
  if(d<best){best=d;s0=s;}
 }
 assert(best<.3&&Math.cos(at(s0).ang-p.ang)>.9,id);
 const t={};let s=s0-dir*1.25;
 for(let i=0;i<65;i++){
  const room=Drivers.tramCrossingRoom(at(s),.02,d=>at(s+dir*d),t);
  s+=room*dir;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',at(s),.06),id);
  if(!room)break;
 }
 assert.equal(t.yieldingTo,car.id,id);
 assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+dir*d),t),0);
 Drivers.__moveIndexedVehicle(car,kind,Drivers.place({...car,s:car.s+.3}));
 assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+dir*d),t),.02);
 Drivers.__moveIndexedVehicle(car,kind,p);
}
`)(assert)

// A semi following a van around Rakovski onto Dondukov reaches the
// van's rotated rear before exhausting the arc-length following gap.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({rearBlocksTurn,')+`
Drivers.build();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.id==='osm:670304475:segment:0:reverse');
const b=a.b.out.find(e=>e.sourceWayId==='404864480');
const c={kind:'semi',e:a,next:b,lane:0,off:g.laneOffset(a,0,'semi').off};
const q={kind:'van',e:b,prev:a,lane:0,off:g.laneOffset(b,0,'van').off,
 prevOff:g.laneOffset(a,0,'van').off,s:.082};
let blocked=false;
for(c.s=a.len-1;c.s<a.len-.61;c.s+=.02){
 const p=Drivers.place(c);
 if(g.rearBlocksTurn(c,p,.02,[q])){
  blocked=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,q.kind,Drivers.place(q)));
  assert(!g.rearBlocksTurn(c,p,.02,[{...q,s:1.2}]));
  break;
 }
}
assert(blocked,'following semi must yield to the turning van');
`)(assert);

// A wide rail offset on Dondukov used to reverse the cab on the
// Levski and Dunav approaches. Sweep across the edge transition and check that
// the same movement reservation covers each rotated body corner.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
for(const [from,to] of [['672349357','546579783'],['1315708431','951270562']]){
const a=g.edges.find(e=>e.sourceWayId===from);
const b=a.b.out.find(e=>e.sourceWayId===to);
for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<a.lanes;lane++){
 const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
 const approach={kind,e:a,next:b,lane,off},exit={kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off};
 const strips=Drivers.__vehicleMovement(approach,a.b).strips;
 const dim=VehicleGeometry.size(kind);
 let last;
 for(let i=-60;i<=60;i++){
  const p=Drivers.place(i<0?{...approach,s:a.len+i/100}:{...exit,s:i/100});
  const ux=Math.cos(p.ang),uy=Math.sin(p.ang);
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  if(last){
   const dx=p.x-last.x,dy=p.y-last.y;
   assert(dx*ux+dy*uy>0,from+' turn reversed '+kind+' '+lane+' '+i);
   assert(Math.hypot(dx,dy)<=.01001&&Math.abs(p.ang-last.ang)<.04,'turn jumped');
  }
  if(Math.abs(i)<=55)for(const l of [-dim.l,dim.l])for(const w of [-dim.w,dim.w]){
   const x=p.x+ux*l-uy*w,y=p.y+uy*l+ux*w;
   assert(strips.some(q=>{
    const dx=x-q.x,dy=y-q.y,c=Math.cos(q.ang),s=Math.sin(q.ang);
    return Math.abs(dx*c+dy*s)<=q.halfLength+q.pad&&Math.abs(dy*c-dx*s)<=q.halfWidth+q.pad;
   }),'corner outside turn reservation '+kind+' '+lane+' '+i);
  }
  last=p;
 }
}
}
`)(assert);

// Both Veslets exits share track with opposing TM22 services. Check
// the whole encounter, including the cab turning past the waiting car.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet(),services=fleet.slice();
const e=g.edges.find(e=>e.sourceWayId==='20310063');
const cars=Drivers.fleet.slice();
Drivers.buses.length=0;
for(const [way,id,x,y] of [['20310203','tram:sim:TM22:1:0',42.4868,19.0302],
                            ['20310067','tram:sim:TM22:0:0',40.7834,22.7335]]){
 const next=e.b.out.find(q=>q.sourceWayId===way);
 const service=services.find(t=>t.id===id);
 let best=Infinity,start,dir;
 for(const d of [-1,1])for(let s=0;s<service.path.len;s+=.02){
   const p=Trams.__pointAt(service.path,s,d),dist=Math.hypot(p.x-x,p.y-y);
   if((p.dx*next.dx+p.dy*next.dy)*d<-.8&&dist<best){best=dist;start=s;dir=d;}
 }
 assert(best<.02,id+' missing opposing run');
 for(const kind of ['sedan','taxi','hatch','police','van'])for(let lane=0;lane<e.lanes;lane++){
   assert(g.legalTurn(e,next,kind));
   const tr={...service,s:start-dir*1.35,dir,dwell:0,speed:.426,parked:false};
   fleet.splice(0,Infinity,tr);
   const c={...cars.find(q=>q.kind===kind),kind,e,next,lane,off:g.laneOffset(e,lane,kind).off,
     v:.57,s:e.len-.95,speed:.57,prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0};
   Drivers.fleet.splice(0,Infinity,c);
   Drivers.__indexVehicles();
   const R={g:{vt:92.8},networkTrams:[],nearPeds:()=>[]};
   let waited=false;
   for(let i=0;i<600;i++){
     Trams.update(.05);
     R.networkTrams=Trams.list();
     Drivers.update(.05,R);R.g.vt+=.05;
     const t=R.networkTrams.find(q=>q.id===id);
     assert(t);
     const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',pose,.01),
       ['Veslets contact',way,kind,lane,i]);
     if(c.e===e&&c.waitReason==='tram')waited=true;
     if(c.e===next&&c.s>1.5)break;
   }
   assert(waited&&c.e===next&&c.s>1.5,['Veslets wait and release',way,kind,lane,c.waitReason,c.s]);
   Drivers.__releaseJunction(c);
 }
}
`)(assert);

// A vehicle queuing on the side street must leave every through lane
// open, including the tail of a trailer crossing the merge (seed 42).
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
for(const id of ['287251036','673203907']){
 const e=g.edges.find(q=>q.sourceWayId===id);
 const through=e.b.incoming.find(q=>q!==e),out=e.b.out[0];
 for(const kind of ['sedan','police','taxi','van','hatch']){
  const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,out,body);
  assert(line<e.len);
  const p=Drivers.place({e,next:out,lane:0,off:g.laneOffset(e,0,kind).off,s:e.len-line,kind});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(let lane=0;lane<through.lanes;lane++)for(const other of ['van','semi','sedan']){
   if(!g.legalTurn(through,out,other))continue;
   const prevOff=g.laneOffset(through,lane,other).off,exit=g.laneOffset(out,lane,other);
   for(let i=-75;i<=75;i++){
    const s=i/100;
    if(-s>through.len||s>out.len)continue;
    const q=Drivers.place(s<0?{e:through,kind:other,lane,off:prevOff,next:out,s:through.len+s}:
      {e:out,kind:other,lane:exit.idx,off:exit.off,prev:through,prevOff,s});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,q,.04),[id,kind,other,lane,s]);
   }
  }
 }
}
`)(assert);

// Sweep through lanes and turning vehicles past both red queues at the T.
new Function('assert',prefix+code.replace('__busRoutes:', '__turnGap:boulevardTurnGap,__busRoutes:')+`
Drivers.build();
const g=Drivers.__roundTest();
for(const id of ['688554626','1279571133']){
 const e=g.edges.find(a=>a.sourceWayId===id&&a.b.signal);
 const moves=[];
 for(const a of e.b.incoming){
  if(a===e||Math.abs(a.dx*e.dx+a.dy*e.dy)>.4)continue;
  for(const b of e.b.out)for(const kind of ['semi','sedan','police','van','hatch','taxi']){
   if(!g.legalTurn(a,b,kind))continue;
   for(let lane=0;lane<a.lanes;lane++){
    const off=g.laneOffset(a,lane,kind).off,l=g.laneOffset(b,lane,kind);
    for(let i=-85;i<=85;i++){
     if(-i/100>a.len||i/100>b.len)continue;
     const c=i<0?{kind,e:a,next:b,lane,off,s:a.len+i/100}:
       {kind,e:b,prev:a,lane:l.idx,off:l.off,prevOff:off,s:i/100};
     moves.push([kind,Drivers.place(c),a.sourceWayId,b.sourceWayId,lane,i]);
    }
   }
  }
 }
 assert(moves.length>3000,id);
 for(const kind of ['van','taxi','police','hatch','sedan','semi'])for(let lane=0;lane<e.lanes;lane++){
  for(const next of e.b.out){
   if(!g.legalTurn(e,next,kind))continue;
   const dim=VehicleGeometry.size(kind);
   const traffic=new Map(e.b.incoming.map(a=>[a,[{}]]));
   const line=e.one?dim.l+Drivers.__turnGap(e,dim.l,traffic):g.entryStopLine(e,next,dim.l);
   if(e.one)assert.equal(Drivers.__turnGap(e,dim.l,new Map()),0);
   const p=Drivers.place({kind,e,next,s:e.len-line,lane,off:g.laneOffset(e,lane,kind).off});
   assert(line<e.len&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   const hit=moves.find(([k,q])=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.02));
   assert(!hit,[id,kind,lane,hit?.[0],hit?.slice(2)]);
  }
 }
}
`)(assert);

// A van leaves the side street on green while the boulevard queue
// waits. Verify the queue resumes after the van clears the approach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),side=g.edges.find(e=>e.sourceWayId==='688554626'&&e.b.signal);
const main=side.b.incoming.find(e=>e!==side),exit=side.b.out.find(e=>e!==side.twin);
const [van,car]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
for(const [actor,e,kind,next] of [[van,side,'van',exit],[car,main,'hatch',side.twin]]){
 Object.assign(actor,{kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,v:.6,s:e.len-1,speed:.6,
   prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
}
Drivers.__indexVehicles();
const sig=side.b.signal,start=32-sig.offset-(Math.abs(side.dx*sig.dx+side.dy*sig.dy)>.707?0:8);
let waited=false,turned=false;
for(let i=0;i<240;i++){
 Drivers.update(.05,{g:{vt:start+.3+i*.05},networkTrams:[],nearPeds:()=>[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('van',Drivers.place(van),'hatch',Drivers.place(car),.01),'turn '+i);
 if(car.waitReason==='signal'&&car.e===main&&main.len-car.s>.55)waited=true;
 if(van.e===exit)turned=true;
 if(car.e===side.twin)break;
}
assert(waited&&turned&&car.e===side.twin,'boulevard failed to wait and release');
`)(assert);

// Sweep both sides of each fitted turn, including the edge handoff.
new Function('assert',prefix+code.replace('__busRoutes:', '__span:offsetTurnSpan,__distance:segmentDistance,__busRoutes:')+`
Drivers.build();
const g=Drivers.__roundTest();
let turns=0;
for(const a of g.edges)for(const b of a.b.out){
 if(a.len<.88||b.len<.88)continue;
 const from=a.sourceWayId;
 for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<a.lanes;lane++){
  const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
  const approach={kind,e:a,next:b,lane,off},exit={kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off};
  if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind)||!Drivers.__span(a,b,off,target.off,kind))continue;
  const movement=Drivers.__vehicleMovement(approach,a.b),strips=movement.strips;
  const dim=VehicleGeometry.size(kind);
  turns++;
  let last;
  for(let i=-60;i<=60;i++){
   const p=Drivers.place(i<0?{...approach,s:a.len+i/100}:{...exit,s:i/100});
   const ux=Math.cos(p.ang),uy=Math.sin(p.ang);
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   if(last){
    const dx=p.x-last.x,dy=p.y-last.y;
    assert(dx*ux+dy*uy>0,from+' turn reversed '+kind+' '+lane+' '+i);
    assert(Math.hypot(dx,dy)<=.03&&Math.abs(Math.atan2(Math.sin(p.ang-last.ang),Math.cos(p.ang-last.ang)))<.15,'turn jumped');
   }
   if(Math.abs(i)<=55)for(const l of [-dim.l,dim.l])for(const w of [-dim.w,dim.w]){
    const x=p.x+ux*l-uy*w,y=p.y+uy*l+ux*w;
    assert(strips.some((q,index)=>{
     if(!q)return Drivers.__distance([{x,y},{x,y}],movement.segments[index])<=movement.radius;
     const dx=x-q.x,dy=y-q.y,c=Math.cos(q.ang),s=Math.sin(q.ang);
     return Math.abs(dx*c+dy*s)<=q.halfLength+q.pad&&Math.abs(dy*c-dx*s)<=q.halfWidth+q.pad;
    }),'corner outside turn reservation '+kind+' '+lane+' '+i);
   }
   last=p;
  }
 }
}
console.log('Fitted curves checked',turns);
assert(turns>=200,"lost coverage of fitted lane and vehicle combinations");
`)(assert);

// Sweep all legal movements past the oblique feeder queues, then replay
// the taxi and van arriving together at 35 seconds in seed 42.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='497764376'&&e.b.x===38.62);
const kinds=['semi','van','sedan','police','hatch','taxi'];
const arms=a.b.incoming;
for(const arm of arms){
 for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++)for(const next of a.b.out){
  if(!g.allowed(arm,kind)||!g.legalTurn(arm,next,kind))continue;
  const off=g.laneOffset(arm,lane,kind).off,target=g.laneOffset(next,lane,kind);
  for(const queue of arms){
   if(queue===arm||arm!==a&&queue!==a)continue;
   for(const k of kinds)for(let l=0;l<queue.lanes;l++){
    if(!g.allowed(queue,k))continue;
    const dest=a.b.out.find(e=>g.legalTurn(queue,e,k));
    if(!dest)continue;
    const dim=VehicleGeometry.size(k);
    const line=g.entryStopLine(queue,dest,dim.l);
    const q=Drivers.place({kind:k,e:queue,next:dest,lane:l,off:g.laneOffset(queue,l,k).off,s:queue.len-line});
    assert(VehicleGeometry.roadClear(k,q.x,q.y,q.ang));
    for(let i=-110;i<=110;i++){
     const p=Drivers.place(i<0?{kind,e:arm,next,lane,off,s:arm.len+i/100}:
      {kind,e:next,prev:arm,prevOff:off,lane:target.idx,off:target.off,s:i/100});
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.025),arm.id+' hits '+queue.id);
    }
   }
  }
 }
}
`)(assert);

new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const e=g.edges.find(q=>q.sourceWayId==='497764376'&&q.b.x===38.62);
const main=e.b.incoming.find(q=>q.sourceWayId==='375682041');
const next=e.b.out.find(q=>q.sourceWayId==='951531197');
const [c,b]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
for(const [car,kind,arm,gap,v] of [[c,'taxi',e,.24444,.53874],[b,'van',main,.42255,.60175]]){
 Object.assign(car,{kind,e:arm,next,lane:0,off:g.laneOffset(arm,0,kind).off,v,s:arm.len-gap-2*v,speed:v,
 prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
}
Drivers.__indexVehicles();
const R={g:{vt:33},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<121;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.place(b),.005),'merge contact '+i);
}
assert(c.e===next&&b.e===next&&c.s>b.s);
`)(assert);

// Sweep both directions through the four-segment bend and the one-way exit.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='1223449813'&&e.direction==='forward'&&e.sourceSegment===3);
const b=a.b.out.find(e=>e!==a.twin),back=a.a.incoming.find(e=>e!==a.twin);
const kinds=['van','police','sedan','taxi','hatch'];
const poses=(edges,kind)=>{
 const result=[];
 let last;
 for(const [i,e] of edges.entries()){
  const prev=edges[i-1],next=edges[i+1];
  const off=g.laneOffset(e,0,kind).off,prevOff=prev&&g.laneOffset(prev,0,kind).off;
  for(let n=0;n<Math.ceil(e.len*100);n++){
   const p=Drivers.place({kind,e,next,prev,off,prevOff,lane:0,s:n/100});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   if(last){
    const dx=p.x-last.x,dy=p.y-last.y;
    assert(Math.hypot(dx,dy)<=.03&&dx*Math.cos(p.ang)+dy*Math.sin(p.ang)>=0,[kind,e.id,n]);
   }
   last=p; result.push(p);
  }
 }
 return result;
};
const c=back.a.incoming.find(q=>q!==back.twin),d=c.a.incoming.find(q=>q!==c.twin);
const entry=a.b.incoming.find(e=>e!==a),middle=entry.a.incoming[0],start=middle.a.incoming[0];
assert(start.sourceSegment===0&&middle.sourceSegment===1&&entry.sourceSegment===2);
const returns=kinds.map(k=>[k,poses([start,middle,entry,a.twin,back.twin,c.twin,d.twin],k)]);
for(const kind of kinds){
 const inbound=poses([d,c,back,a,b,b.b.out[0]],kind);
 for(const [other,outbound] of returns){
  for(const p of inbound)for(const q of outbound){
   if(Math.abs(p.x-q.x)<.5&&Math.abs(p.y-q.y)<.5)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,q,.006),[kind,other,p.x,p.y]);
  }
 }
}
`)(assert);

// A right turn from either lane of the one-way approach must clear
// the opposing queue, even when the patrol car takes the inside lane.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),kinds=['van','police','hatch','sedan','taxi','semi'];
for(const id of ['23217129','157740288','229988059','385228989','672141056']){
 const a=g.edges.find(e=>e.sourceWayId===id&&e.b.out.some(b=>b.twin&&e.dx*b.dy-e.dy*b.dx>.9));
 const b=a.b.out.find(q=>q.twin&&a.dx*q.dy-a.dy*q.dx>.9),e=b.twin;
 const queue=[];
 for(const kind of kinds)for(const next of e.b.out){
  if(!g.allowed(e,kind)||!g.legalTurn(e,next,kind))continue;
  const off=g.laneOffset(e,0,kind).off,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s,lane:0,off});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  queue.push([kind,p]);
 }
 let checked=0;
 for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++){
  if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind))continue;
  const off=g.laneOffset(a,lane,kind).off,l=g.laneOffset(b,lane,kind);
  for(let i=-55;i<=55;i++){
   const car=i<0?{kind,e:a,next:b,lane,off,s:a.len+i/100}:
    {kind,e:b,prev:a,lane:l.idx,off:l.off,prevOff:off,s:i/100};
   const p=Drivers.place(car);
   for(const [k,q] of queue){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),[id,kind,k,lane,i]);
    checked++;
   }
  }
 }
 assert(checked>1000,id);
}
`)(assert);

// Seed 42, opposing truck and police car at 2.55 seconds.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const e=g.edges.find(q=>q.sourceWayId==='404864481'&&q.direction==='forward');
const side=e.b.incoming.find(q=>q.sourceWayId==='672141056');
const [c,b]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
for(const [car,kind,arm,gap,v] of [[c,'semi',e,.40458,.6008],[b,'police',side,.00173,.67325]]){
 const next=arm===e?e.b.out.find(q=>q.sourceWayId==='953074961'):e.twin;
 Object.assign(car,{kind,e:arm,next,lane:0,off:g.laneOffset(arm,0,kind).off,v,s:arm.len-gap-1.5*v,speed:v,
 prev:null,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
}
Drivers.__indexVehicles();
const R={g:{vt:1.05},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<120;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.place(b),.005),'opposing turn '+i);
}
assert(c.e!==e&&b.e===e.twin);
`)(assert);

// Sweep the feeder turn across every waiting lane at unsignalized
// one-way merges with a straight multi-lane continuation.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),kinds=['semi','sedan','police','van','hatch','taxi'];
let checked=0;
for(const e of g.edges){
 if(e.b.signal||!e.one||e.lanes<2||e.len<1.5||e.b.incoming.length!==2||e.b.out.length!==1)continue;
 const a=e.b.incoming.find(arm=>arm!==e),b=e.b.out[0];
 if(!a.one||a.lanes!==1||!b.one||b.lanes!==e.lanes||e.dx*b.dx+e.dy*b.dy<=.95||
    Math.abs(a.dx*e.dy-a.dy*e.dx)<=.9)continue;

 const moves=[];
 for(const kind of kinds){
  if(!g.legalTurn(a,b,kind))continue;
  const off=g.laneOffset(a,0,kind).off,l=g.laneOffset(b,0,kind);
  for(let i=-110;i<=110;i++){
   if(-i/100>a.len||i/100>b.len)continue;
   const c=i<0?{kind,e:a,next:b,lane:0,off,s:a.len+i/100}:
     {kind,e:b,prev:a,lane:l.idx,off:l.off,prevOff:off,s:i/100};
   moves.push([kind,Drivers.place(c)]);
  }
 }
 assert(moves.length>=221,e.id);
 for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
  if(!g.legalTurn(e,b,kind))continue;
  const line=g.entryStopLine(e,b,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next:b,s:e.len-line,lane,off:g.laneOffset(e,lane,kind).off});
  assert(line<e.len&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  assert(!moves.some(([k,q])=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.02)),kind+' branch turn '+lane);
  checked++;
 }
}
assert(checked>=52,'missing merge or lane cases');
`)(assert);
