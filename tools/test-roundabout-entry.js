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
