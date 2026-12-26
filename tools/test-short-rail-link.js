'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// TM22 on the far carriageway approaches a left turn from Dondukov.
// At the stop line the tram is still outside the immediate car footprint.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.build();
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='951270563');
const next=e.b.out.find(e=>e.sourceWayId==='15362166');
const dx=.9907867419641966,dy=-.13543128127568113;
const at=s=>({x:60.532728518282774+s*dx,y:24.168588078656885+s*dy,ang:Math.atan2(dy,dx)});
const tram={...at(0),source:'sim',speed:.378,dx,dy};
const R={networkTrams:[tram]};
Trams.departureSweep=(t,seconds)=>Array.from({length:41},(_,i)=>at((t.x-tram.x)/dx+t.speed*seconds*i/40));
for(const kind of ['hatch','van','semi']){
 const lane=g.laneOffset(e,0,kind),body=VehicleGeometry.size(kind).l;
 const line=e.len-g.entryStopLine(e,next,body);
 const car={kind,e,next,s:line,lane:0,off:lane.off,v:.5};
 const p=Drivers.place(car);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',tram,.06));
 assert(g.railCurveRoom(car,R,.025)<1e-8,kind+' entered before TM22 cleared');
 assert(Math.abs(g.railCurveRoom({...car,s:line-.012},R,.025)-.012)<1e-8);
 assert.equal(g.railCurveRoom({...car,s:line+.1},R,.025),.025,'froze a committed turn');
 assert.equal(g.railCurveRoom(car,{networkTrams:[]},.025),.025);
 const past={...tram,...at(3)};
 assert.equal(g.railCurveRoom(car,{networkTrams:[past]},.025),.025);
}
`)(assert);
// The eastbound queue must leave room for both permitted movements
// from the median. Cover the full width of a turning semi at the join.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const a=g.edges.find(e=>e.sourceWayId==='15362166'&&e.direction==='reverse');
const e=a.b.incoming.find(e=>e.sourceWayId==='455891709');
const kinds=['semi','sedan','police','hatch','taxi','van'];
const waits=[];
for(const kind of kinds)for(const next of e.b.out){
 if(!g.legalTurn(e,next,kind))continue;
 const {off}=g.laneOffset(e,0,kind),s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 assert(s>0);
 waits.push({kind,p:Drivers.place({kind,e,next,s,lane:0,off})});
}
assert(waits.length>=kinds.length);
const exits=new Set();
for(const kind of kinds)for(const b of a.b.out){
 if(b===a.twin||!g.legalTurn(a,b,kind))continue;
 exits.add(b.id);
 const {off}=g.laneOffset(a,0,kind),exit=g.laneOffset(b,0,kind);
 for(let i=-39;i<=65;i++){
  const p=Drivers.place(i<0?{kind,e:a,next:b,s:a.len+i*.01,lane:0,off}:
   {kind,e:b,prev:a,prevOff:off,lane:exit.idx,off:exit.off,s:i*.01});
  for(const w of waits)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.02),
   kind+' to '+b.id+' clipped waiting '+w.kind+' at '+i);
 }
}
assert.equal(exits.size,2);
`)(assert);

// A southbound TM25 can reverse within the shared single lane.
// A driver entering behind it must wait for the full run to clear.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({tramMergeBusy,')+`
Drivers.build();
const g=Drivers.__roundTest(),next=g.edges.find(e=>e.sourceWayId==='566032575');
const c={e:next.a.incoming[0],next,kind:'police',v:.73856};
const busy=t=>g.tramMergeBusy(c,{networkTrams:[t]},.22);
const t={x:17.25,y:35.17691,dx:Math.cos(1.97852),dy:Math.sin(1.97852),speed:.378};
assert(busy(t),'entered behind TM25 before the reversal');
assert(busy({...t,x:17.06126,y:35.94206,dx:Math.cos(-1.30454),dy:Math.sin(-1.30454)}));
assert(!busy({...t,x:t.x+2}),'blocked unrelated parallel tram');
assert(!busy({...t,x:next.b.x+2*next.dx,y:next.b.y+2*next.dy}),'failed to release after departure');
assert(!g.tramMergeBusy(c,{networkTrams:[]},.22));
`)(assert);

// A clipped westbound run can reverse before the road vehicle reaches
// the last bend. Check both simulated cab directions on the approach.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({tramMergeBusy,')+`
Drivers.build();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='24597058');
const poses=[];
for(const route of Trams.routes)for(const path of route.paths)for(const dir of [-1,1]){
 for(let s=path.serviceStart??path.startS??0;s<(path.endS??path.len);s+=.01){
  const p=Trams.__pointAt(path,s,dir);
  if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<1.6)poses.push({id:route.id,x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
 }
}
assert.deepEqual([...new Set(poses.map(p=>p.id))].sort(),['TM23','TM24','TM27','TM58']);
for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
 for(const kind of ['semi','van','sedan','police','hatch','taxi']){
  const {off}=g.laneOffset(e,lane,kind),body=VehicleGeometry.size(kind).l;
  const s=e.len-g.entryStopLine(e,next,body);
  const p=Drivers.place({kind,e,next,s,lane,off});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06),
   kind+' lane '+lane+' waits inside '+q.id);
 }
}
const c={e,next:e.b.out.find(q=>q.sourceWayId==='1180240086'),kind:'van',v:.701};
const busy=t=>g.tramMergeBusy(c,{networkTrams:[t]},.605);
assert(busy({x:.42,y:26.48,dx:-.5,dy:-.87,speed:.378}),'missed departing cab before reversal');
assert(busy({x:.42,y:26.49,dx:.5,dy:.87,speed:.378}),'missed returning cab');
assert(!busy({x:4,y:32,dx:.5,dy:.87,speed:.378}),'unrelated tram blocked entry');
`)(assert);

// A southbound tram leaving the Pirotska block can trap
// through traffic just past its green. Keep the spur free until
// the through exit clears, without blocking the independent turn.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({reserveSpur,')+`
Drivers.update(.001,null);
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(672924369),link=find(1302311014),spur=find(672924371);
const wait={x:9.00,y:16.45,dx:-.34,dy:.94,speed:.378,source:'sim'};
for(const out of [672924372,672924362]){
 const exit=find(out),kind='sedan',body=VehicleGeometry.size(kind).l,remain=body+.55;
 const c={kind,e,next:link,routeEdges:[link,spur,exit],goal:exit.b,v:.55,s:e.len-remain,lane:0,off:g.laneOffset(e,0,kind).off};
 const admit=networkTrams=>Array.from({length:160},(_,i)=>i/10).some(t=>g.reserveSpur(c,remain,body,t,{networkTrams,nearPeds:()=>[]}));
 assert.equal(admit([out===672924372?wait:{...wait,x:8.74,y:16.8}]),out!==672924372,'conflict check on exit '+out);
 Drivers.__releaseJunction(c);
 assert(admit([]),'no release on green');
 Drivers.__releaseJunction(c);
}
`)(assert);

// An opposing TM34 can reach Dragan Tsankov while a long vehicle is
// traversing the median. Keep the queue before the shared section.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({tramMergeBusy,')+`
Drivers.build();
const g=Drivers.__roundTest();
const next=g.edges.find(e=>e.sourceWayId==='544150315'&&e.direction==='reverse');
const e=next.a.incoming.find(e=>e.sourceWayId==='280990334');
const c={kind:'semi',e,next,v:.68};
const tram={x:58.11121,y:78.0124,dx:Math.cos(-2.20883),dy:Math.sin(-2.20883),speed:.426};
const busy=t=>g.tramMergeBusy(c,{networkTrams:[t]},.6);
assert(busy(tram),'entered the shared lane ahead of TM34');
assert(!busy({...tram,dx:-tram.dx,dy:-tram.dy}),'departing service blocked the approach');
assert(!busy({...tram,x:65,y:85}),'distant tram outside the clearance window');
`)(assert);

// TM30 follows the queue past Pencho Slaveykov onto the next way.
// Replay seed 1's lane position and the fitted inbound tram tangent.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const e=g.edges.find(q=>q.id==='osm:1005303927:segment:0:forward');
const car={id:'leader',kind:'sedan',e,next:e.b.out[0],s:2.592187190812588,lane:0,off:g.laneOffset(e,0).off};
const p=Drivers.place(car),tram={};
Drivers.__moveIndexedVehicle(car,car.kind,p);
const ang=-Math.PI/4;
const at=s=>({x:13.12547+s*Math.cos(ang),y:81.16254+s*Math.sin(ang),ang});
let s=-.9;
for(let i=0;i<50;i++){
 const room=Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram);
 s+=room;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',at(s),car.kind,p,.06));
 if(!room)break;
}
assert(s>-.9&&s<0);
assert.equal(tram.yieldingTo,car.id);
assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram),0);
Drivers.__moveIndexedVehicle(car,car.kind,Drivers.place({...car,s:car.s+.4}));
assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram),.02);
`)(assert);
// Solunska and Serdika cross rail between road nodes. Use actual fitted
// bogie headings and a departure while a vehicle is approaching.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({midRailRoom,railCurveRoom,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
let checked=0;
for(const [id,line,s,dir,clearance] of [
 ['1093799011','TM24',56.42,1,g.midRailRoom],
 ['20309901','TM20',39.08,1,g.midRailRoom],
 // Iskar taxi approach at 310 s in calendar replay 42, before TM22 turns.
 ['230378259','TM22',35.14,-1,g.railCurveRoom]
]){
 const e=g.edges.find(e=>e.sourceWayId===id);
 const tr=Trams.__fleet().find(q=>q.id==='tram:sim:'+line+':0:1');
 Object.assign(tr,{s,dir,dwell:0,parked:false});
 const tram=Trams.list().find(q=>q.id===tr.id);
 const R={networkTrams:[tram]};
 const sweep=[];
 for(let d=dir===1?-1.6:0;d<=(dir===1?1.6:4.2);d+=.01){
  const p=Trams.__pointAt(tr.path,s+d*dir,dir);
  sweep.push({...p,ang:Math.atan2(p.dy,p.dx)});
 }
 for(const kind of ['hatch','sedan','taxi','police','van','semi'])for(let lane=0;lane<e.lanes;lane++){
  const c={kind,e,next:e.b.out[0],s:0,v:.56,lane,off:g.laneOffset(e,lane,kind).off};
  for(;c.s<e.len;c.s+=.03){
   const room=clearance(c,R,Infinity);
   if(Number.isFinite(room)){c.s+=room;break;}
  }
  assert(c.s<e.len&&clearance(c,R,Infinity)<1e-6);
  const p=Drivers.place(c);
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
  for(const q of sweep){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01),[line,kind,lane,c.s].join(' '));
   checked++;
  }
  assert.equal(clearance(c,{networkTrams:[]},Infinity),Infinity);
  assert.equal(clearance({...c,s:c.s+.1},R,Infinity),Infinity);
 }
}
console.log('Between-junction rail clearance passed',checked);
`)(assert);

// Compare the indexed lane query to a full segment scan. Compute hits
// from signed endpoint distances rather than the production ray formula.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),rails=RailGeometry.edges();
let lanes=0,hits=0;
for(const e of g.edges){
 if(e.len<.85||e.round||StreetGeometry.underground(e.road))continue;
 for(let lane=0;lane<e.lanes;lane++){
  const off=g.laneOffset(e,lane,'sedan').off;
  const x=e.a.x-e.dy*off,y=e.a.y+e.dx*off;
  const actual=RailGeometry.crossings(x,y,e.dx,e.dy,e.len)
   .filter(q=>q.sine>=.6&&q.at>1e-7&&q.at<e.len-1e-7);
  const expected=[];
  for(const r of rails){
   const a=(r.a[0]-x)*e.dy-(r.a[1]-y)*e.dx;
   const b=(r.b[0]-x)*e.dy-(r.b[1]-y)*e.dx;
   if(a*b>0||Math.abs(a-b)<.6*r.len)continue;
   const t=a/(a-b);
   const at=(r.a[0]+t*(r.b[0]-r.a[0])-x)*e.dx+(r.a[1]+t*(r.b[1]-r.a[1])-y)*e.dy;
   if(at>1e-7&&at<e.len-1e-7)expected.push(at);
  }
  expected.sort((a,b)=>a-b);
  assert.equal(actual.length,expected.length,e.id);
  for(let i=0;i<actual.length;i++)assert(Math.abs(actual[i].at-expected[i])<1e-7,e.id);
  lanes++;hits+=actual.length;
 }
}
assert(hits>0);
console.log('Indexed rail crossing queries matched full scan',{lanes,hits});
`)(assert);

// An approaching TM34 turns toward a red-light queue after departure.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({tramMergeBusy,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),next=g.edges.find(e=>e.sourceWayId==='544150315'&&e.direction==='reverse');
const e=next.a.incoming.find(e=>e.sourceWayId==='280990334');
const c={kind:'van',e,next,v:.7,lane:0};
const a=next.b.out.find(e=>e.sourceWayId==='20210186');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM34:1:0');
const at=tram.path.stops.find(q=>{
 const p=Trams.__pointAt(tram.path,q.s,-1);
 return Math.hypot(p.x-58.31,p.y-79.98)<.01;
}).s;
Object.assign(tram,{s:at,dir:-1,dwell:1.55,speed:.426,parked:false});
const t=Trams.list().find(q=>q.id===tram.id);
const remain=g.entryStopLine(e,next,VehicleGeometry.size(c.kind).l);
const light=a.b.out.find(e=>e.sourceWayId==='603512964');
const exit=light.b.out.find(e=>e.sourceWayId==='603512959');
assert(light.b.signal&&light.b.incoming.some(q=>q.sourceWayId==='276767618'),'missing UASG signal');
const d=remain+next.len+a.len+light.len-g.entryStopLine(light,exit,VehicleGeometry.size(c.kind).l);
assert(t.stopped&&t.dx>0&&t.dy<0);
assert(Drivers.phase(e.b.signal,e.dx,e.dy,422).green);
assert(Drivers.phase(light.b.signal,light.dx,light.dy,422+d/c.v).red);
const busy=()=>g.tramMergeBusy(c,{networkTrams:Trams.list().filter(q=>q.id===tram.id)},remain,422);
assert(busy(),'van entered before TM34 rounded the bend');
tram.dwell=9;
assert(!busy(),'platform dwell covers the entire crossing');
// A trailer can miss its departure while waiting for the junction.
// TM34 must be able to clear the median during that cycle.
c.kind='semi';
const trailerLine=g.entryStopLine(e,next,VehicleGeometry.size(c.kind).l);
const trailerBusy=()=>g.tramMergeBusy(c,{networkTrams:Trams.list().filter(q=>q.id===tram.id)},trailerLine,422);
assert(trailerBusy(),'trailer missed the platform departure');
tram.dwell=30;
assert(!trailerBusy(),'long dwell covers a missed cycle');
`)(assert);
