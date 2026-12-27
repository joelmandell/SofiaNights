'use strict';
// In the seed 1 calendar replay, car 73 stopped in trolleybus 6's path.
// The trolleybus had already claimed both junctions the car needed.
const {prefix,code}=require('./traffic-fixture-harness');
const fs=require('node:fs');
const calendar=['transit-calendar-data','transit-calendar'].map(n=>
 fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const marker='seed=(i||0)*65537+serial*8191';
// Akatsia now has a legal exit, so seed 1's first candidate for
// car 73 is usable. Replay the historical second candidate explicitly.
// All validity checks on this candidate and subsequent movement remain.
const original=code.replace(marker,marker+'+1').replace(
 'if(q.round||!allowed(q,kind)', 'if(i===73&&k===0)continue; if(q.round||!allowed(q,kind)');
new Function('assert',prefix+calendar+'\n'+original+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);TransitCalendar.sync(g);
let c,b,delayed=false;
for(let step=1;step<=360;step++){
 Trams.update(.05);R.networkTrams=Trams.list();g.vt=step*.05;Drivers.update(.05,R);
 if(step===1){
  c=Drivers.fleet.find(c=>c.id==='car:73');
  b=Drivers.buses.find(b=>b.id==='sim:trolleybus:6:shape:qhsoos:0:0');
  const first=Drivers.__roundTest().edges.find(q=>q.sourceWayId==='673657554'&&q.direction==='forward');
  assert(Drivers.__roundTest().canLeave(first,'hatch'));
  assert.equal(c.kind,'hatch');assert(Math.abs(c.s-.022991113393164835)<1e-8);
  assert.equal(c.e.sourceWayId,'956532189');assert.equal(c.lane,2);
  assert.equal(c.next.sourceWayId,'672412395');assert(b);
 }
 delayed||=b.waitReason==='junction'||c.waitReason==='junction';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.01),'merge contact at '+step);
 assert(!c.retiring&&!b.retired&&Drivers.fleet.includes(c)&&Drivers.buses.includes(b));
}
assert(delayed&&c.distance>2&&b.s>14,'stalled merge '+[c.distance,b.s,b.waitReason,c.waitReason]);
console.log('Skobelev through queue',{car:c.distance,trolley:b.s});
`)(require('node:assert/strict'));

// Force a queued trolleybus to own the far junction before a vehicle
// approaches the short link. Check the same vehicle resumes on release.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=find(405939394),link=find(956532189),exit=find(672412395);
assert(e.b===link.a&&link.b===exit.a);
const r=Drivers.__busRoutes().find(r=>r.id==='6:shape:qhsoos');
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
let samples=0;
for(const kind of ['hatch','sedan','police','taxi','van','semi']){
 const lane=2,body=VehicleGeometry.size(kind).l;
 const c={id:'merge:'+kind,kind,lane,e,next:link,routeEdges:[link,exit],off:g.laneOffset(e,lane,kind).off,
  s:e.len-body-.42,speed:.46,v:.46,seed:42,choice:0,trip:0,distance:0,stuck:0,chosen:true};
 const owner={id:'priority',kind:'trolleybus',distance:0};
 assert(Drivers.__claimJunction(owner,link.b,2));
 Drivers.fleet.push(c);Drivers.__indexVehicles();
 let held=false,entered=false;
 for(let i=0;i<160;i++){
  if(i===45)Drivers.__releaseJunction(owner);
  R.g.vt+=.05;Drivers.update(.05,R);
  if(i<45){
   assert(c.e===e&&c.s<=e.len-body-.08+1e-6,kind+' entered without room at '+[i,c.s,e.len,body,c.lane]);
   held||=c.waitReason==='junction';
   const p=Drivers.place(c);
   for(let j=0;j<=160;j++){
    const q=Drivers.placeBus({r,kind:'trolleybus',s:11.2+j*.01,dir:1,bay:0});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'trolleybus',q,.025),kind+' blocked trolley '+j);
    samples++;
   }
  }
  if(c.e===link){entered=true;assert(Drivers.__junctionHeld(c,link.b),kind+' lost reservation');}
  if(c.e===exit)break;
 }
 assert(held&&entered&&c.e===exit&&!c.retiring,kind+' did not leave '+[c.e.id,c.s,c.waitReason]);
 Drivers.__releaseJunction(c);Drivers.fleet.length=0;Drivers.__indexVehicles();
}
console.log('Skobelev upstream storage',{samples});
`)(require('node:assert/strict'));
