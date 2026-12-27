'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Pirotska, westbound. The entry goes green while the exit remains
// red. TM51 departs one second later, before the next exit phase.
// Also replay the sedan entering on two greens as TM51 leaves the platform.
// The arriving cab points into the end of the repeated A-B-A spur
// during dwell. Both approaches must anticipate its return journey.
const run=new Function('assert','opening','returning','north',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const e=g.edges.find(e=>north?e.sourceWayId==='672925846'&&e.direction==='forward':
  e.sourceWayId==='288281160'&&e.direction==='reverse');
const link=e.b.out.find(q=>q.sourceWayId==='672924362');
const exit=link.b.out.find(q=>q.sourceWayId==='672924372');
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM51:0:0');
fleet.splice(0,fleet.length,tram);
const st=tram.path.stops.find(q=>Math.hypot(q.x-9.25,q.y-14.75)<.45);
Object.assign(tram,{s:st.s,dir:1,bodySign:1,dwell:opening?0:1,at:opening?null:st,speed:.378,parked:false});
if(returning){
  assert.equal(st.s,tram.path.serviceStart);
  Object.assign(tram,{dir:-1,bodySign:-1,dwell:.2,at:st});
}
const kind=opening?'sedan':'hatch';
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,exit],s:e.len-(north?g.entryStopLine(e,link,VehicleGeometry.size(kind).l):opening ? .22:.2),
  lane:0,off:g.laneOffset(e,0,kind).off,v:returning ? .5730542524205521:opening ? .600595224793069:.5376629477739334,speed:0,stuck:1.45,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:north?280.7:opening?279:272.7},nearPeds:()=>[],networkTrams:[]};

assert.ok(Drivers.phase(e.b.signal,e.dx,e.dy,R.g.vt).green);
assert.equal(Drivers.phase(link.b.signal,link.dx,link.dy,R.g.vt).green,opening);
if(!opening)assert.ok(Drivers.phase(link.b.signal,link.dx,link.dy,R.g.vt).red);
for(let i=0;i<680;i++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  if(returning&&i===0){
    const t=R.networkTrams[0];
    assert.deepEqual(Trams.departureSweep(t,2),[]);
    assert.deepEqual(Trams.departureSweep(t,.1,true),[]);
    assert(Trams.departureSweep(t,2,true).length>0,'missing outbound cab after dwell');
    assert.equal(tram.dir,-1);
    assert.equal(tram.s,st.s);
    assert.equal(tram.dwell,.2-.05);
  }
  Drivers.update(.05,R);
  R.g.vt+=.05;
  const t=R.networkTrams[0];
  const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',pose,0),
    'TM51 struck the car on the median at '+R.g.vt);
}
assert.ok(tram.s>st.s+5,'TM51 must leave the platform');
assert.ok(c.distance>e.len+link.len,'car must clear both signals');
`);
run(assert,false);
run(assert,true);
run(assert,true,true,false);
run(assert,true,true,true);
console.log('Pirotska westbound and northbound crossover clear through two signal cycles');
