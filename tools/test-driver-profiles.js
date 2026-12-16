'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__railCost:railRouteDelay, __delays:queueDelay, __busRoutes:')+`
Drivers.build();
Drivers.seed(160);
const census=Drivers.diagnostics().driverProfiles;
assert.equal(Object.values(census).reduce((a,b)=>a+b),Drivers.fleet.length);
for(const n of Object.values(census))assert(n>0);
const before=Drivers.fleet.map(c=>[c.id,c.driverProfile]);
for(const c of Drivers.fleet){
 if(['van','semi'].includes(c.kind))assert.equal(c.driverProfile,'delivery');
 else if(['taxi','police'].includes(c.kind))assert.equal(c.driverProfile,'service');
 else assert(['patient','normal'].includes(c.driverProfile));
}
Drivers.seed(160);
assert.deepEqual(Drivers.fleet.map(c=>[c.id,c.driverProfile]),before);
// Keep dimensions constant to isolate trip preference on a real road fork.
// Bracket the point at which each driver accepts a longer clear route.
const {edges,legalTurn}=Drivers.__roundTest();
const e=edges.find(q=>q.id==='osm:15362903:segment:0:forward');
const direct=e.b.out.find(q=>q.id==='osm:26641378:segment:0:forward');
const c={kind:'sedan',e,goal:direct.b};
const plan=()=>Drivers.__planCarRoute(c);
assert.equal(plan()[0],direct);
const bypass=Drivers.__planCarRoute(c,direct);
assert(bypass.length&&!bypass.includes(direct));
const extra=bypass.reduce((n,q)=>n+q.len+Drivers.__railCost(q),0)-direct.len-Drivers.__railCost(direct);
assert(extra>18&&extra<23);
const decisions=[];
for(const ratio of [.82,.93,1.15]){
 Drivers.__delays.set(direct,extra*ratio);
 decisions.push(['patient','normal','delivery','service'].map(profile=>{
  c.driverProfile=profile;
  const route=plan();
  assert.equal(route.at(-1)?.b,direct.b);
  route.forEach((q,i)=>assert(legalTurn(i?route[i-1]:e,q,c.kind)));
  return route[0]===direct;
 }));
 Drivers.__delays.clear();
}
assert.deepEqual(decisions,[[true,true,true,false],[true,true,false,false],[true,false,false,false]]);
console.log('Driver profiles and legal queue diversions passed',census);
`)(assert);

new Function('assert',prefix+code+`
const g=new Game();
Drivers.update(0,{g});
Drivers.__pauseAdmission();
const graph=Drivers.__roundTest();
const bays=Drivers.parkingBays;
assert.equal(bays.filter(b=>!b.loading).length,6);
for(const bay of bays){
 const e=bay.e,lane=graph.laneOffset(e,0,'van');
 const van={id:'delivery',kind:'van',driverProfile:'delivery',e,s:bay.entry,off:lane.off,lane:0,v:.56,speed:.28,seed:27};
 Drivers.fleet.splice(0,Drivers.fleet.length,van);
 Drivers.__indexVehicles();
 if(!bay.loading){assert(!Drivers.__startParking(van,bay,{}));continue;}
 assert(!bay.busNearby);
 const passenger=bays.find(b=>b.e===e&&!b.loading);
 assert(passenger&&(passenger.exit<bay.entry||bay.exit<passenger.entry));
 assert(!Drivers.__startParking({...van,kind:'sedan'},bay,{}));
 assert(Drivers.__startParking(van,bay,{}));
 let dwell=0;
 for(let i=0;i<500&&van.parking;i++){
  Drivers.update(.05,{g});
  const p=Drivers.place(van);
  assert(Drivers.__roadClear('van',p.x,p.y,p.ang));
  if(van.parking?.phase==='parked')dwell++;
 }
 assert(dwell>=200&&dwell<=301);
 assert(!van.parking&&!bay.driver);
}
assert(Drivers.diagnostics().parking.departures>=2);
console.log('Delivery van dwell, exit and coach corridor exclusions passed');
`)(assert);
