'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const kinds=new Set(),sides=new Set();
let approaches=0;
const {edges,allowed,legalTurn,boardEdge,entryStopLine}=Drivers.__roundTest();
// Independent forward search from each boundary candidate. In particular
// a legal twin cannot be used to dodge a compulsory forward movement.
function escape(start,kind){
 const seen=new Set([start]);
 for(const e of seen){
   if(boardEdge(e.b))return true;
   const options=e.b.out.filter(q=>q!==e.twin&&legalTurn(e,q,kind));
   if(!options.length&&e.b.out.includes(e.twin)&&legalTurn(e,e.twin,kind))options.push(e.twin);
   for(const q of options)seen.add(q);
 }
 return false;
}
const stranded=new Map();
for(const kind of ['sedan','hatch','van','taxi','police','semi']){
 const entries=edges.filter(e=>boardEdge(e.a)&&!boardEdge(e.b)&&!e.round&&allowed(e,kind));
 const blocked=new Set(entries.filter(e=>!escape(e,kind)));
 assert(blocked.size>0&&blocked.size<entries.length,'need connected and disconnected approaches');
 stranded.set(kind,blocked);
}
for(const [entering,fresh] of [[true,false],[false,false],[false,true]]){
 if(fresh)Drivers.seed(0,{networkTrams:[]});
 for(let i=0;i<2048;i++){
  const c=Drivers.__spawn(i,entering,{networkTrams:[]});
  assert(c,'no spawn candidate '+i);
  const p=Drivers.place(c);
  assert(p.x>=0&&p.x<=GRID&&p.y>=0&&p.y<=GRID,c.id+' started off board '+JSON.stringify(p));
  assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang),'off road '+c.id);
  if(!entering){
   const ring=c.e.b.out.find(out=>out.round);
   if(ring){
    approaches++;
    assert(c.s<=c.e.len-entryStopLine(c.e,ring,VehicleGeometry.size(c.kind).l),
      'initial placement inside roundabout yield zone '+c.e.id);
   }
   assert(boardEdge(c.e.b)||c.e.b.out.some(out=>legalTurn(c.e,out,c.kind)),
     "initial placement stranded "+c.kind+" on "+c.e.id);
   continue;
  }
  assert(!stranded.get(c.kind).has(c.e),'trapped admission '+c.e.id);
  if(i===1){
   assert.equal(c.e.id,"osm:695094195:segment:0:forward","lost the original north approach");
   assert(Math.abs(p.x-(c.e.a.x+c.e.dx*c.s-c.e.dy*c.off))<1e-8);
   assert(Math.abs(p.y-(c.e.a.y+c.e.dy*c.s+c.e.dx*c.off))<1e-8);
  }
  const a=c.e.a;
  sides.add(a.x<.015?'west':a.y<.015?'north':a.x>GRID-.015?'east':'south');
  kinds.add(c.kind);
  assert(c.s>=VehicleGeometry.size(c.kind).l+.025);
 }
}
assert(approaches>0,'missing initial roundabout approaches');
assert.equal(sides.size,4);
assert(kinds.size>=6);
// A destination on a stranded branch must not drag an inbound vehicle
// onto that branch, even after an unsuccessful planning attempt.
const {nextEdge,reachesExit}=Drivers.__roundTest();
for(const kind of ['sedan','hatch','van','taxi','police','semi']){
 let tested=0;
 for(const e of edges){
   if(e.round||!reachesExit(e,kind)||boardEdge(e.b))continue;
   const bad=e.b.out.find(q=>q!==e.twin&&legalTurn(e,q,kind)&&!reachesExit(q,kind));
   if(!bad)continue;
   const car={e,kind,goal:bad.b,seed:1,admittedAt:0};
   const next=nextEdge(car);
   assert(next&&reachesExit(next,kind),'selected stranded branch '+e.id);
   assert(car.routeEdges.every(q=>reachesExit(q,kind)));
   tested++;
 }
 assert(tested>0,'missing fork for '+kind);
}
// Close downstream exit cells, then restore them. The upstream edge
// itself stays open while the set of possible exits changes.
const g=new Game();
Drivers.update(0,{g,networkTrams:[]});
const candidates=edges.filter(e=>!e.closed&&boardEdge(e.a)&&!boardEdge(e.b)&&reachesExit(e,'sedan'));
const barrier=[];
for(const e of edges)if(boardEdge(e.b)){
 for(let i=0;i<10;i++){
   const x=Math.floor(e.b.x-e.dx*i*.05),y=Math.floor(e.b.y-e.dy*i*.05);
   if(x<0||y<0||x>=GRID||y>=GRID||g.occ[g.idx(x,y)])continue;
   barrier.push(g.idx(x,y));g.occ[g.idx(x,y)]=1;
 }
}
g.roadRevision=(g.roadRevision||0)+1;
Drivers.update(0,{g,networkTrams:[]});
const cut=candidates.filter(e=>!e.closed&&!reachesExit(e,'sedan'));
assert(cut.length,'exit cut did not propagate upstream');
for(const i of barrier)g.occ[i]=0;
g.roadRevision++;
Drivers.update(0,{g,networkTrams:[]});
assert(cut.every(e=>reachesExit(e,'sedan')),'restored exits remained unavailable');
`)(assert);
console.log('Initial and incoming placement, directed exits and roundabout setbacks passed');

// A through trip can avoid the parallel tram queue. A local trip to
// the shared link must still reach it, including with a warm cost cache.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const edge=(way,direction='forward')=>g.edges.find(e=>e.id==='osm:'+way+':segment:0:'+direction);
const start=edge(546580467,'reverse'),shared=edge(672127623),goal=edge(20310768).b;
assert(start.b===shared.a);
const plan=goal=>Drivers.__planCarRoute({kind:'sedan',e:start,goal});
const local=plan(shared.b),through=plan(goal);
assert.deepEqual(local,[shared]);
assert(through.length&&through.at(-1).b===goal&&!through.includes(shared));
assert.deepEqual(plan(goal),through);
assert.deepEqual(plan(shared.b),local);
for(let i=0;i<through.length;i++){
 const previous=i?through[i-1]:start;
 assert(previous.b===through[i].a&&previous.twin!==through[i]);
}
`)(assert);

// A sustained one-way street queue can affect a new trip, without changing
// an already committed turn or making the queued street unreachable.
new Function('assert',prefix+code.replace('__busRoutes:', '__snapshotQueues:snapshotQueues,__busRoutes:')+`
Drivers.build();
const g=Drivers.__roundTest();
const edge=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const start=edge(672179288),queued=edge(15067169),goal=edge(951273141).b;
const car={kind:'sedan',e:start,goal,v:.7,chosen:true};
const plan=()=>Drivers.__planCarRoute(car);
const direct=plan();
assert(direct.includes(queued));
const leader={stuck:12,waitReason:'junction'},follower={stuck:4,waitReason:'queue'};
const snapshot=rows=>Drivers.__snapshotQueues(new Map([[queued,rows]]));
snapshot([leader,follower]);
assert.deepEqual(plan(),direct);
leader.stuck=30;
assert.deepEqual(plan(),direct,'route costs changed within the simulation step');
for(const ignore of [{parking:{phase:'parked'}},{retiring:true},{waitReason:null}]){
 snapshot([leader,{...follower,...ignore}]);
 assert.deepEqual(plan(),direct);
}
car.routeEdges=direct;
snapshot([follower,leader]);
const alternate=plan();
assert(alternate.length&&!alternate.includes(queued)&&alternate.at(-1).b===goal);
assert.equal(g.nextEdge(car),direct[0]);
const approaching={...car,chosen:false};
assert.equal(g.nextEdge({...approaching,junctions:new Set(['reserved'])}),direct[0]);
assert.equal(g.nextEdge(approaching),alternate[0]);
assert.equal(approaching.routeEdges.at(-1).b,goal);
assert.equal(g.nextEdge({...approaching,routeEdges:direct}),direct[0],'replanned twice in one cycle');
for(const [i,e] of alternate.entries()){
 const prev=alternate[i-1]||start;
 assert(e.a===prev.b&&g.legalTurn(prev,e,car.kind)&&e!==prev.twin);
}
snapshot([leader,follower]);
assert.deepEqual(plan(),alternate);
assert(Drivers.__planCarRoute({...car,goal:queued.b}).at(-1).b===queued.b);
snapshot([]);
assert.deepEqual(plan(),direct);
`)(assert);

// A multi-cycle queue on the Levski approach justifies a longer
// diversion than a one-cycle wait. The destination remains fixed.
new Function('assert',prefix+code.replace('__busRoutes:', '__snapshotQueues:snapshotQueues,__busRoutes:')+`
Drivers.build();
const g=Drivers.__roundTest();
const edge=(way,index=0)=>g.edges.find(e=>e.id==='osm:'+way+':segment:'+index+':forward');
const queued=edge(280990331,1),start=edge(672939966),goal=edge(503016691).b;
function plan(stuck){
 const rows=[{stuck,waitReason:'junction'},{stuck:5,waitReason:'queue'}];
 Drivers.__snapshotQueues(new Map([[queued,rows]]));
 return Drivers.__planCarRoute({kind:'sedan',e:start,goal});
}
const ordinary=plan(20),diverted=plan(50);
assert(ordinary.includes(queued)&&ordinary.at(-1).b===goal);
assert(!diverted.includes(queued)&&diverted.at(-1).b===goal);
assert.notEqual(diverted[0],ordinary[0]);
assert.deepEqual(plan(20),ordinary);
`)(assert);
new Function('assert',prefix+code+`
const g=new Game(),at=(day,hour)=>(day+hour/24-.665)*420;
const R={g,networkTrams:[]};
g.t=at(1,2);
Drivers.update(0,R);
assert.equal(Drivers.fleet.length,96);
assert.equal(Drivers.diagnostics().targetCars,78);
// Model a settled quiet period before jumping to the next peak.
Drivers.seed(78,R);
assert.equal(Drivers.demandFor({t:at(6,2)}),78);
const graph=Drivers.__roundTest();
const start=graph.edges.find(q=>q.id==='osm:22893222:segment:0:forward');
const far=graph.edges.find(q=>q.id==='osm:15362903:segment:0:forward');
for(const [day,hour,purpose,categories] of [
 [1,8,'work',['prod','service']],[1,17,'home',['home']],[1,12,'errand',['service']],
 [6,12,'leisure',['park','landmark']],[6,2,'home',['home']]]){
 g.t=at(day,hour);
 const destinations=[];
 for(let i=0;i<500;i++){
   if(purpose==='leisure')assert(!graph.chooseDestination(far.a.x,far.a.y,i,far,'sedan')?.purpose);
   const choose=()=>graph.chooseDestination(start.a.x,start.a.y,i,start,'sedan');
   const dest=choose();
   if(!dest?.purpose)continue;
   assert.deepEqual(choose(),dest);
   assert.equal(dest.purpose,purpose);
   assert(g.buildings.some(b=>categories.includes(BUILDINGS[b.type].cat)&&
     Math.hypot(Math.max(0,b.x-dest.x,dest.x-b.x-b.w),Math.max(0,b.y-dest.y,dest.y-b.y-b.h))<=3));
   const route=Drivers.__planCarRoute({kind:'sedan',e:start,goal:dest});
   assert.equal(route.at(-1)?.b.x,dest.x);
   assert.equal(route.at(-1)?.b.y,dest.y);
   destinations.push(dest);
 }
 console.log(day,hour,purpose,destinations.length);
 assert(destinations.length>0&&destinations.length<250);
}
g.t=at(1,8);
const ids=Drivers.fleet.map(c=>c.id);
Drivers.update(0,R);
assert.deepEqual(Drivers.fleet.map(c=>c.id),ids);
for(let i=1;i<=40;i++){
 g.vt=i*.05;
 Drivers.update(.05,R);
 assert(Drivers.fleet.filter(c=>!ids.includes(c.id)).length<=Math.floor(i/10));
}
assert(Drivers.fleet.some(c=>!ids.includes(c.id)));
g.t=at(1,2);
const peak=Drivers.fleet.map(c=>c.id);
Drivers.update(0,R);
assert.deepEqual(Drivers.fleet.map(c=>c.id),peak);
assert.equal(Drivers.diagnostics().targetCars,78);
const blocked=new Game();
blocked.occ.fill(1);
Drivers.seed(0);
Drivers.update(.1,{g:blocked,networkTrams:[]});
assert.equal(Drivers.demandFor(blocked),0);
assert.equal(Drivers.fleet.length,0);
Drivers.update(.1,R);
assert.equal(Drivers.demandFor(g),78);
console.log('Seeded destinations, road capacity and turn jumps passed');
`)(assert);
