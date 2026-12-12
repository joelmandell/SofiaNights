const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const marker='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(marker).length,2);
// The original car:114 entered at 13.85 s. Fleet replacements elsewhere
// can move that admission beyond the circulating trolleybus. Replay its
// seed and admission through the normal entry and clearance checks.
const fixture=code.replace(marker,marker+'+1').replace('__spawn:spawn,',`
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
