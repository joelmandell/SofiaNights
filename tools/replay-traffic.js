'use strict';
// Run the production modules against the same seeded city before and after
// a routing change. Pair samples count persistent overlaps once per second.
const {prefix,code}=require('./traffic-fixture-harness');
const seconds=Number(process.argv[2]||300);
if(!Number.isInteger(seconds)||seconds<1||seconds>3600)throw Error('Use 1–3600 seconds');
// Driver choices use a deterministic integer hash independent of the
// city RNG. Vary only the spawn seed in this isolated fixture.
const seed=Number(process.argv[3]||0);
if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('Use an unsigned 32-bit seed');
const marker='seed=(i||0)*65537+serial*8191';
if(code.split(marker).length!==2)throw Error('Driver seed binding changed');
const seeded=code.replace(marker,marker+'+'+seed);
// Optional JSON lines on stderr keep each pose attached to its own ID.
// Example: node tools/replay-traffic.js 30 1 --contacts=car-bus
// Include each car's longest hold when comparing a known queue across runs.
const options=process.argv.slice(4);
const allWaits=options.includes('--all-waits');
// Preserve the full-fleet stress baseline alongside production dispatch.
const timed=options.includes('--calendar');
const contacts=options.filter(arg=>arg!=='--all-waits'&&arg!=='--calendar');
const calendar=timed?['transit-calendar-data','transit-calendar'].map(n=>
 require('node:fs').readFileSync(require('node:path').join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n'):'';
const trace=contacts[0]?.match(/^--contacts=(car-car|car-bus|car-tram|bus-bus|bus-tram|tram-tram|all)$/)?.[1];
if(contacts.length>1||contacts.length&&!trace)throw Error('Use --contacts=all or a pair such as --contacts=car-bus');
const run=new Function('seconds','trace','allWaits',prefix+calendar+'\n'+seeded+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
if(typeof TransitCalendar!=='undefined')TransitCalendar.sync(g);
Trams.fit(0,GRID);
const totals={},pairs={},offRoad={car:0,bus:0},samples={car:0,bus:0};
let maxStuck=0;
const railContacts={following:0,opposing:0,crossing:0};
const railProgress=new Map(),busProgress=new Map();
const waitingSeconds={},longest=new Map(),episodes=new Map();
function queueContext(car,p=Drivers.place(car)){
 return Drivers.nearbyVehicles(p.x,p.y,1.5,!!p.underground).filter(q=>q.actor!==car).map(q=>({
  id:q.actor.id,underground:!!q.p.underground,reason:q.actor.waitReason||null,along:+((q.p.x-p.x)*Math.cos(p.ang)+(q.p.y-p.y)*Math.sin(p.ang)).toFixed(3),
  lateral:+((q.p.y-p.y)*Math.cos(p.ang)-(q.p.x-p.x)*Math.sin(p.ang)).toFixed(3),
  claims:[...q.actor.junctions||[]],braking:!!q.actor.braking
 }));
}
// Retain the first stationary frame, before followers obscure the
// original approach. Do not query or renew junction reservations here.
const busEpisodes=new Map(),longBusHolds=[],busWaitSeconds={};
function busContext(b){
 const p=Drivers.placeBus(b);
 return {time:g.vt,x:p.x,y:p.y,underground:!!p.underground,route:b.r.id,s:b.s,dir:b.dir,
  reason:b.waitReason||null,dwell:b.wait||0,layover:b.layover||0,transition:!!b.transitionBlocked,
  claims:[...b.junctions||[]],nearby:queueContext(b,p)};
}
function sample(){
 const rows=[];
 function add(group,kind,id,p,car){
  if(group!=='tram'){
   samples[group]++;
   if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang))offRoad[group]++;
  }
  // Conservative axis bounds for the padded oriented rectangles. Keep
  // counting every pair category, but skip SAT for clearly distant poses.
  const size=VehicleGeometry.size(kind),reach=size.l+size.w+.006;
  for(const other of rows){
   const key=other.group+'-'+group;
   if(!pairs[key]){pairs[key]=new Set();totals[key]=0;}
   if(Math.abs(p.x-other.p.x)>reach+other.reach||Math.abs(p.y-other.p.y)>reach+other.reach)continue;
   if(!Drivers.__vehicleFootprintsOverlap(kind,p,other.kind,other.p))continue;
   totals[key]++;
   if(trace===key||trace==='all'){
    const actor=(id,kind,p,c)=>({id,kind,x:p.x,y:p.y,ang:p.ang,underground:!!p.underground,
      road:c?{edge:c.e.id,next:c.next?.id,lane:c.lane,s:c.s,remaining:c.e.len-c.s,
       signal:!!c.e.b.signal,speed:c.speed,cruise:c.v,wait:c.waitReason||null,stuck:c.stuck}:undefined});
    console.error(JSON.stringify({time:g.vt,pair:key,actors:[actor(other.id,other.kind,other.p,other.car),actor(id,kind,p,car)]}));
   }
   if(key==='tram-tram'){
    const dot=Math.cos(p.ang-other.p.ang);
    railContacts[dot>.85?'following':dot<-.85?'opposing':'crossing']++;
   }
   const ids=[other.id,id];
   if(group===other.group)ids.sort();
   pairs[key].add(JSON.stringify(ids));
  }
  rows.push({group,kind,id,p,reach,car});
 }
 for(const c of Drivers.fleet)add('car',c.kind,c.id,Drivers.place(c),c);
 for(const b of Drivers.visibleBuses)add('bus',b.kind,b.id,Drivers.placeBus(b));
 R.networkTrams.forEach((t,i)=>add('tram','tram',t.id||'tram:'+i,
   {x:t.x,y:t.y,ang:Number.isFinite(t.ang)?t.ang:Math.atan2(t.dy,t.dx)}));
}
for(let step=0;step<seconds*20;step++){
 if(typeof TransitCalendar!=='undefined')TransitCalendar.sync(g,.05);
 Trams.update(.05);
 R.networkTrams=Trams.list();
 for(const t of R.networkTrams){
  if(t.source!=='sim')continue;
  const row=railProgress.get(t.id)||{id:t.id,distance:0,held:0,longest:0};
  row.held=t.clearanceBlocked&&t.distance===row.distance?row.held+.05:0;
  row.longest=Math.max(row.longest,row.held);
  row.distance=t.distance;
  railProgress.set(t.id,row);
 }
 g.vt=(step+1)*.05;
 Drivers.update(.05,R);
 // Track each scheduled departure across route joins. A hold includes
 // lawful stop dwell and signals, so it is not a diagnosis of deadlock.
 for(const b of Drivers.buses){
  if(b.finishing&&b.retired&&!b.fadeRemaining&&!b.transitionBlocked)continue;
  const row=busProgress.get(b.id)||{id:b.id,distance:0,held:0,longest:0};
  const distance=b.distance||0;
  row.held=distance===row.distance?row.held+.05:0;
  // Preserve the total service hold metric. Split out inactive slots
  // so an unfilled departure is distinguishable from a traffic queue.
  const inactive=b.retired&&!b.transitionBlocked&&!(b.fadeRemaining>0);
  row.inactive=(row.inactive||0)+(inactive ? .05 : 0);
  row.onRoadHold=!inactive&&distance===row.distance?(row.onRoadHold||0)+.05:0;
  if(!row.onRoadHold)busEpisodes.delete(b.id);
  else {
   if(!busEpisodes.has(b.id))busEpisodes.set(b.id,{id:b.id,start:busContext(b),waitSeconds:{}});
   const episode=busEpisodes.get(b.id);
   const reason=b.waitReason||'unclassified';
   for(const table of [episode.waitSeconds,busWaitSeconds])table[reason]=(table[reason]||0)+.05;
   // Capture cause transitions so a queue forming behind a blocked
   // crossing can be traced back to the leader at each change.
   const last=episode.changes?.at(-1)||episode.start;
   if(last.reason!==(b.waitReason||null)){
    (episode.changes??=[]).push(busContext(b));
   }
   episode.seconds=row.onRoadHold;
   if(!episode.atMinute&&row.onRoadHold>=60-1e-8){
    episode.atMinute=busContext(b);
    longBusHolds.push(episode);
   }
  }
  row.longestOnRoad=Math.max(row.longestOnRoad||0,row.onRoadHold);
  row.recovery=b.recoveryReason||b.lastRecoveryReason||null;
  row.longest=Math.max(row.longest,row.held);
  row.distance=distance;
  busProgress.set(b.id,row);
 }
 for(const c of Drivers.fleet){
  if(!(c.stuck>0)){episodes.delete(c.id);continue;}
  // Keep the first stationary neighborhood, before the queue accumulates.
  if(!episodes.has(c.id))episodes.set(c.id,{
   since:g.vt,underground:!!Drivers.place(c).underground,initialReason:c.waitReason,claims:[...c.junctions||[]],nearby:queueContext(c)
  });
  const reason=c.waitReason||'unknown';
  waitingSeconds[reason]=(waitingSeconds[reason]||0)+.05;
  maxStuck=Math.max(maxStuck,c.stuck);
  if((longest.get(c.id)?.seconds||0)<c.stuck){
   longest.set(c.id,{id:c.id,seconds:c.stuck,reason,edge:c.e.id,at:g.vt,start:episodes.get(c.id)});
  }
 }
 if(step===0||(step+1)%20===0)sample();
}
const rail=[...railProgress.values()],diagnostics=Drivers.diagnostics();
if(Object.values(railContacts).reduce((a,b)=>a+b,0)!==(totals['tram-tram']||0))throw Error('Rail contact accounting mismatch');
const trips=[...busProgress.values()];
const heldIds=new Set(longBusHolds.map(e=>e.id));
if(heldIds.size!==trips.filter(b=>b.longestOnRoad>=60-1e-8).length)throw Error('Bus hold accounting mismatch');
for(const e of longBusHolds){
 const total=Object.values(e.waitSeconds).reduce((a,b)=>a+b,0);
 if(Math.abs(total-e.seconds)>1e-6)throw Error('Missing bus hold time for '+e.id);
}
return {seconds,buses:{waitSeconds:busWaitSeconds,departures:trips.length,
 travelTiles:trips.reduce((n,b)=>n+b.distance,0),
 inactiveSeconds:trips.reduce((n,b)=>n+b.inactive,0),
 heldOnRoad60s:trips.filter(b=>b.longestOnRoad>=60-1e-8).length,
 held30s:trips.filter(b=>b.longest>=30-1e-8).length,
 held60s:trips.filter(b=>b.longest>=60-1e-8).length,
 longOnRoadEpisodes:longBusHolds,
 longestHolds:trips.sort((a,b)=>b.longest-a.longest).slice(0,5)},rail:{contacts:railContacts,actors:rail.length,
 travelTiles:rail.reduce((n,t)=>n+t.distance,0),
 longestHolds:rail.sort((a,b)=>b.longest-a.longest).slice(0,5)},snapshots:seconds+1,totals,
 unique:Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v.size])),
 samples,offRoad,maxStuck,waitingSeconds,
 longestWaits:[...longest.values()].sort((a,b)=>b.seconds-a.seconds).slice(0,allWaits?undefined:10),
 recovery:diagnostics.recovery,throughput:diagnostics.throughput};
`);
console.log(JSON.stringify({seed,calendar:timed,...run(seconds,trace,allWaits)},null,2));
