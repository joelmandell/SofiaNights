const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const marker='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(marker).length,2);
// The original car:114 entered at 13.85 s. Fleet replacements elsewhere
// can move that admission beyond the circulating trolleybus. Replay its
// seed and admission through the normal entry and clearance checks.
// Reserve the fixture's entry slot during the final half second. With
// Pirotska restored an unrelated semi otherwise takes this same slot
// and turns away before reaching the ring. Resume normal admissions
// immediately after the seeded truck passes the production spawn checks.
const fixture=code.replace(marker,marker+'+1')
 .replace('clock>=nextAdmission','clock>=nextAdmission&&(clock<13.35||clock>13.86)')
 .replace('__spawn:spawn,',`
 __spawn:spawn,
 __entryFixture(i,serial,R){
   const saved=spawnSerial;
   try{spawnSerial=serial;return spawn(i,true,R);}
   finally{spawnSerial=saved;}
 },
`);
new Function('assert',prefix+fixture+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
let car,coach,entered=false,semi,trolley,yielded=false,joined=false;
for(let step=1;step<=1260;step++){
 Trams.update(.05);R.networkTrams=Trams.list();g.vt=step*.05;Drivers.update(.05,R);
 if(step===277){
   semi=Drivers.__entryFixture(95,114,R);
   assert(semi&&semi.kind==='semi'&&semi.e.id==='osm:769475704:segment:0:forward');
   semi.id='fixture:roundabout-semi';
   Drivers.fleet.push(semi);
   trolley=Drivers.buses.find(b=>b.id==='sim:trolleybus:3:shape:1swk27t:0:0');
   assert(trolley);
 }
 if(step===140){
   car=Drivers.fleet.find(c=>c.id==='car:13');
   coach=Drivers.buses.find(b=>b.id==='sim:bus:N3:shape:73tuqz:1:0');
   assert.equal(car.e.id,'osm:673170247:segment:2:forward');
   assert(car.next.round);
 }
 if(step===1080){
  assert.equal(semi.e.id,'osm:1083608011:segment:1:forward');
  assert(semi.next.round&&trolley);
 }
 if(semi){
  assert(!Drivers.__vehicleFootprintsOverlap(semi.kind,Drivers.place(semi),trolley.kind,Drivers.placeBus(trolley)),'semi clipped circulating trolleybus at '+g.vt);
  if(semi.waitReason==='roundabout')yielded=true;
  if(semi.e.round)joined=true;
 }
 if(step<140||step>260)continue;
 if(car.e.round)entered=true;
 assert(!Drivers.__vehicleFootprintsOverlap(car.kind,Drivers.place(car),coach.kind,Drivers.placeBus(coach)),'car clipped N3 at '+g.vt);
 if(step===260){
  assert(entered&&Drivers.fleet.includes(car)&&!car.retiring,'car never entered the ring');
  assert(!car.junctions?.has('710600,310100'),'car held the entry');
  assert(coach.s>36,'bus did not move past the entry');
 }
}
assert(yielded&&joined&&Drivers.fleet.includes(semi),'semi did not yield and join');
assert(trolley.s>50,'trolleybus blocked at entry');
`)(assert);
console.log('Roundabout entry and circulating trolleybus clearance passed');

// A 3.25 m lane is narrower than a rendered semi. A truck in the
// adjacent lane must queue unless there is physical room to pass.
new Function('assert',prefix+code+`
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[]};
Drivers.update(0,R);
Drivers.__pauseAdmission();
Drivers.buses.splice(0);
const graph=Drivers.__roundTest();
const e=graph.edges.find(e=>e.one&&e.lanes>=3&&!e.round&&e.len>5&&
 Math.abs(graph.laneOffset(e,2,'semi').off-graph.laneOffset(e,0,'semi').off)>.19);
assert(e);
const trucks=Drivers.fleet.filter(c=>c.kind==='semi').slice(0,3);
assert.equal(trucks.length,3);
Drivers.fleet.splice(0,Drivers.fleet.length,...trucks);
for(const [i,c] of trucks.entries()){
 const lane=graph.laneOffset(e,i,'semi');
 Object.assign(c,{e,lane:i,off:lane.off,s:i===0?2:i===1?1.2:1.95,v:i===0?.05:.6,speed:i===0?.05:.6,chosen:true,next:null});
}
const [slow,near,far]=trucks;
for(let i=0;i<60;i++){
 Drivers.update(.05,R);
 assert(!Drivers.__vehicleFootprintsOverlap('semi',Drivers.place(slow),'semi',Drivers.place(near)));
 assert(!Drivers.__vehicleFootprintsOverlap('semi',Drivers.place(near),'semi',Drivers.place(far)));
 assert(!Drivers.__vehicleFootprintsOverlap('semi',Drivers.place(slow),'semi',Drivers.place(far)));
}
assert(near.s>1.2&&near.s<slow.s&&far.s>slow.s,'truck spacing blocked a physically separate lane');
`)(assert);

// Trolleybus 2 can reach the oblique entry before a trailer clears it.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),e=graph.edges.find(q=>q.id==='osm:1083608011:segment:1:forward');
const next=e.b.out.find(q=>q.round);
const b=Drivers.buses.find(b=>b.r.id==='2:shape:wvxt91');
const c={kind:'semi',e,next,lane:0,off:graph.laneOffset(e,0,'semi').off,s:e.len-graph.entryStopLine(e,next,VehicleGeometry.size('semi').l)};
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const p=Drivers.place(c);
for(let i=0;i<=150;i++){
 const q=Drivers.placeBus({...b,s:44.65+i*.02,dir:1,bay:0});
 Drivers.__moveIndexedVehicle(b,'bus',q);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,b.kind,q,.02),"trailer inside swept lane "+i);
 if(i<=90)assert(!Drivers.__roundClear(c),"premature admission "+i);
 if(i>=110)assert(Drivers.__roundClear(c),"departing bus blocked entry "+i);
}
const last=e.b.incoming.find(q=>q.round);
const prior=last.a.incoming.find(q=>q.round);
const circulating={e:prior,s:prior.len-.4,kind:'semi',next:last};
Drivers.fleet.push(circulating);
assert(!Drivers.__roundClear(c),'ignored circulating truck one segment back');
circulating.e=prior.a.incoming.find(q=>q.round);
circulating.s=circulating.e.len-.3;
assert(!Drivers.__roundClear(c),'ignored circulating truck two segments back');
circulating.s=0;
assert(Drivers.__roundClear(c),'distant truck blocked merge');
circulating.e=next;
circulating.s=0;
assert(!Drivers.__roundClear(c),'occupied exit');
Drivers.fleet.length=0;
assert(Drivers.__roundClear(c),'entry stayed blocked after ring cleared');
`)(assert);

// Enumerate each legal approach and exit on every mapped ring. Build
// the directed path independently so a missing exit cannot pass silently.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({truckRoute,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),rings=g.edges.filter(e=>e.round);
let intervals=0,pairs=0,heavy=0,full=0,blocked=0,poses=0;
const covered=new Set();
for(const kind of ['sedan','police','taxi','hatch','van','semi']){
 for(const entry of rings)for(const incoming of entry.a.incoming){
  if(incoming.round||incoming.closed||!g.legalTurn(incoming,entry,kind))continue;
  const path=[];
  let arc=entry;
  while(arc&&!path.includes(arc)){
   path.push(arc);
   arc=arc.b.out.find(q=>q.round&&g.legalTurn(arc,q,kind));
  }
  // The shared pavement mask can cover an entire small island.
  // Check each sampled chord against the directed ring centre too.
  const centre=arc===entry?{
   x:path.reduce((sum,q)=>sum+q.a.x,0)/path.length,
   y:path.reduce((sum,q)=>sum+q.a.y,0)/path.length
  }:null;
  const car={e:incoming,kind};
  const exits=g.roundExits(entry,car);
  if(exits.length)assert(centre,"missing closed ring at "+entry.id);
  const expected=path.flatMap(q=>q.b.out.filter(x=>!x.round&&x!==incoming&&x!==incoming.twin&&
    g.legalTurn(q,x,kind)&&(kind!=='semi'||g.truckRoute(x))&&(!g.reachesExit(entry,kind)||g.reachesExit(x,kind))));
  assert.deepEqual(exits.map(q=>q.id),expected.map(q=>q.id));
  for(const exit of expected){
   const route=path.slice(0,path.findIndex(q=>q.b===exit.a)+1);
   const c={kind,e:incoming,goal:{x:exit.b.x,y:exit.b.y},routeEdges:[...route,exit],seed:11};
   for(const to of [...route,exit]){
    const next=g.nextEdge(c);
    assert.equal(next?.id,to.id,kind+' from '+incoming.id+' to '+exit.id);
    assert.equal(c.roundExit?.id,exit.id,'lost planned exit');
    assert.equal(next.a,c.e.b);
    if(c.e.round){
     covered.add(c.e);
     let prevPose;
     for(let i=0;i<=12;i++){
      const p=Drivers.place({...c,next,s:c.e.len*i/12});
      assert(Number.isFinite(p.x+p.y+p.ang));
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off ring '+c.e.id+' to '+next.id+' '+i);
      if(centre&&prevPose){
       const cross=(prevPose.x-centre.x)*(p.y-centre.y)-(prevPose.y-centre.y)*(p.x-centre.x);
       assert(cross<0,kind+' reversed or crossed centre on '+c.e.id+' sample '+i+' '+cross);
      }
      prevPose=p;
      poses++;
     }
    }
    const lane=g.laneOffset(next,c.lane||0,kind);
    Object.assign(c,{prev:c.e,prevOff:c.off??g.laneOffset(c.e,0,kind).off,e:next,off:lane.off,lane:lane.idx});
    c.routeEdges.shift();
   }
   // Follow each approach and departure through the same join, checking
   // forward progress in the vehicle frame on either side of the seam.
   for(const [a,b] of [[incoming,entry],[route.at(-1),exit]]){
    for(let lane=0;lane<a.lanes;lane++){
     const from=g.laneOffset(a,lane,kind),to=g.laneOffset(b,lane,kind);
     let prior;
     for(let i=-40;i<=40;i++){
      const s=i*Math.min(.01,a.len/80,b.len/80);
      const p=Drivers.place(i<0?{kind,e:a,next:b,lane,off:from.off,s:a.len+s}:
       {kind,e:b,prev:a,prevOff:from.off,lane:to.idx,off:to.off,s});
      if(prior)assert((p.x-prior.x)*Math.cos(prior.ang)+(p.y-prior.y)*Math.sin(prior.ang)>0,
       kind+' moved backwards from '+a.id+' to '+b.id+' at '+i);
      if(prior)intervals++;
      prior=p;
     }
    }
   }
   pairs++;
   if(kind==='semi')heavy++;

   if(exits.length>1){
    const last=route.at(-1),held={e:last,kind,goal:c.goal,roundExit:exit,seed:11,retryRouteAt:Infinity};
    const old=exit.closed;
    try{
     exit.closed=true;
     const next=g.nextEdge(held);
     assert(next&&next!==exit&&next.a===last.b&&g.legalTurn(last,next,kind));
     assert(held.roundExit&&held.roundExit!==exit);
     const replacement=held.roundExit;
     held.e=next;
     for(let step=0;held.e.round&&step<path.length;step++){
      const n=g.nextEdge(held);
      assert(n&&n.a===held.e.b&&n!==exit);
      assert.equal(held.roundExit?.id,replacement.id);
      held.e=n;
     }
     assert.equal(held.e.id,replacement.id,'never reached alternate exit');
     blocked++;
    }finally{exit.closed=old;}
   }
  }
 }
}
// The newly connected Tsar Samuil run traverses the two arcs between
// its mapped entry and exit. Georg Washington has no motor approach.
assert.deepEqual([...covered].filter(q=>q.sourceWayId.startsWith('584')).map(q=>q.id).sort(),[
 'osm:584384490:segment:0:forward','osm:584384490:segment:3:forward'
]);
assert.equal(covered.size,12,'mapped ring coverage changed');
assert.equal(rings.length,22);
assert.equal(poses,3406);
assert(!rings.some(e=>e.sourceWayId==='584384498'&&e.a.incoming.some(q=>!q.round)));
assert.equal(pairs,59);
assert.equal(heavy,9);
assert.equal(blocked,54);
// Four equally spaced approaches with separate inbound and outbound
// lanes. A return to the same arm requires the entire directed ring.
const point=(x,y)=>({x,y,out:[],incoming:[]});
const nodes4=[point(24,22),point(22,20),point(20,22),point(22,24)];
const connect=(a,b,id,round=false)=>{
 const len=Math.hypot(b.x-a.x,b.y-a.y);
 const edge={id,a,b,len,one:true,round,dx:(b.x-a.x)/len,dy:(b.y-a.y)/len};
 a.out.push(edge);b.incoming.push(edge);
 return edge;
};
const ring=nodes4.map((a,i)=>connect(a,nodes4[(i+1)%4],'ring-'+i,true));
const arms=nodes4.map(a=>point(22+2*(a.x-22),22+2*(a.y-22)));
const arrivals=nodes4.map((a,i)=>connect(arms[i],a,'in-'+i));
const departures=nodes4.map((a,i)=>connect(a,arms[i],'out-'+i));
for(const [i,incoming] of arrivals.entries())for(const [j,exit] of departures.entries()){
 const route=[];
 do{route.push(ring[(i+route.length)%4]);}while(route.at(-1).b!==exit.a);
 const c={kind:'sedan',e:incoming,goal:exit.b,routeEdges:[...route,exit],seed:11};
 for(const target of [...route,exit]){
  const n=g.nextEdge(c);
  assert.equal(n?.id,target.id);
  assert.equal(c.roundExit?.id,exit.id);
  c.e=n;c.routeEdges.shift();
 }
 if(route.length===4)full++;
}
assert.equal(full,4);
console.log({intervals,pairs,heavy,full,blocked,poses,covered:covered.size,rings:rings.length});
`)(assert);

// Drive through the two newly connected Tsar Samuil arcs at 20 Hz.
new Function('assert',prefix+code+`
const R={g:new Game(),peds:[],networkTrams:[],nearPeds:()=>[]};
Drivers.update(0,R);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='157740235');
const b=a.b.out.find(e=>e.round),c=b.b.out.find(e=>e.round),d=c.b.out.find(e=>e.sourceWayId==='584384491');
const car=Drivers.fleet.find(q=>q.kind==='sedan');
Drivers.fleet.splice(0,Drivers.fleet.length,car);
Object.assign(car,{e:a,next:b,prev:null,parking:null,chosen:true,routeEdges:[b,c,d],roundExit:d,goal:{x:d.b.x,y:d.b.y},
 lane:0,off:g.laneOffset(a,0,'sedan').off,s:a.len-1.25,speed:.7,v:.7});
Drivers.__indexVehicles();
let yaw=0,steps=0,prior=Drivers.place(car),gap=0;
for(;steps<200&&!(car.e===d&&car.s>.25);steps++){
 Drivers.update(.05,R);
 const p=Drivers.place(car),delta=p.ang-prior.ang;
 yaw=Math.max(yaw,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))));
 gap=Math.max(gap,Math.hypot(p.x-prior.x,p.y-prior.y));
 assert(VehicleGeometry.roadClear(car.kind,p.x,p.y,p.ang));
 prior=p;
}
console.log({steps,yaw,gap,edge:car.e.id});
assert(steps<200);
assert(yaw<.11&&gap<.04,'abrupt mini-roundabout movement');
`)(assert);

// Side street and boulevard arrivals within half a tile of the seed 8099 encounter.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='reverse');
const a=edge(322427020),b=edge(670306239),exit=edge(444904616);
const [van,car]=Drivers.fleet;
Drivers.fleet.splice(2);
let contacts=0,stalls=0,n=0;
for(const major of ['van','semi','hatch'])for(const minor of ['hatch','semi','van'])for(let offset=-10;offset<=10;offset++){
 for(const [c,kind,e,s,v] of [[van,major,a,.57158+offset*.05,.65107],[car,minor,b,.43429,.66099]]){
  Drivers.__releaseJunction(c);
  Object.assign(c,{e,kind,next:exit,prev:null,v,speed:v,s,off:g.laneOffset(e,0,kind).off,
   lane:0,chosen:true,routeEdges:[exit],goal:exit.b,stuck:0,junctions:new Set(),distance:0,waitNode:null});
 }
 Drivers.__indexVehicles();
 let touch=false;
 for(let i=0;i<200&&(van.e===a||car.e===b);i++){
  Drivers.update(.05,{g:{vt:337+i*.05},nearPeds:()=>[],networkTrams:[]});
  touch||=VehicleGeometry.vehicleFootprintsOverlap(van.kind,Drivers.place(van),car.kind,Drivers.place(car),.01);
 }
 if(touch)contacts++;
 if(van.e!==exit||car.e!==exit)stalls++;
 n++;
}
assert.equal(contacts,0,'15 November merge contact');
assert.equal(stalls,0,'15 November merge stalled');
console.log('Tsar Osvoboditel arrival combinations',n);
`)(assert);

// Levski's short ring segments hide the approaching truck beyond the
// last arc. Both trailers use the inner lane and leave at the same exit.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=(id,i)=>g.edges.find(e=>e.id==='osm:'+id+':segment:'+i+':forward');
const a=edge(503016664,1),b=edge(676214284,1),first=edge(679010800,0),last=edge(679010800,1);
const ring=edge(1151004370,0),exit=edge(672352076,0);
const [entry,inside]=Drivers.fleet;
Drivers.fleet.splice(2);
for(const [c,e,s,v,route] of [[entry,a,.07547,.620714,[ring,exit]],[inside,b,.56079,.645,[first,last,ring,exit]]]){
 Object.assign(c,{kind:'semi',e,s,v,speed:v,prev:null,lane:0,off:g.laneOffset(e,0,'semi').off,
  chosen:true,next:route[0],routeEdges:route,roundExit:exit,goal:exit.b,stuck:0,junctions:new Set()});
}
Drivers.__indexVehicles();
assert(!Drivers.__roundClear(entry),'two short arcs hid circulating semi');
let yielded=false;
for(let i=0;i<240&&entry.e!==exit;i++){
 Drivers.update(.05,{g:{vt:396.3+i*.05},nearPeds:()=>[],networkTrams:[]});
 yielded||=entry.waitReason==='roundabout';
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(entry),'semi',Drivers.place(inside),.01),'ring merge contact '+i);
}
assert(yielded&&entry.e===exit,'roundabout did not yield and release');
`)(assert);

// Trolleybus 1 catches the waiting trailer on the curved Levski
// approach. Hold the truck at the yield line, then release both.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.id==='osm:503016664:segment:1:forward');
const ring=a.b.out.find(q=>q.round),exit=ring.b.out.find(q=>!q.round);
const c=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='1:shape:5rnulw');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Infinity,bus);
Object.assign(c,{kind:'semi',e:a,s:a.len-g.entryStopLine(a,ring,VehicleGeometry.size('semi').l),v:.62,speed:0,prev:null,lane:0,off:g.laneOffset(a,0,'semi').off,
 chosen:true,next:ring,routeEdges:[ring,exit],roundExit:exit,goal:exit.b,stuck:0,junctions:new Set()});
Object.assign(bus,{s:102.9,dir:1,v:.558,stop:5,wait:0,bay:0,layover:0,retired:false});
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<240;i++){
 const R={g:{vt:398+i*.05},nearPeds:()=>[],networkTrams:[]};
 if(i<65)Drivers.__updateBuses(.05,R);else Drivers.update(.05,R);
 waited||=bus.waitReason==='queue';
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(c),bus.kind,Drivers.placeBus(bus)), 'trolley contact '+i+' '+bus.s+' '+c.s);
}
assert(waited&&bus.s>107&&c.e.sourceWayId===exit.sourceWayId,'coach or trailer failed to clear');
`)(assert);
