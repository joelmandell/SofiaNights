'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Reproduce a northbound queue as TM58 departs to turn across the
// front of the car. Approach from the previous segment to include
// braking, the merge claim, the signal and the eventual release.
const run=new Function('assert','kind',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const edge=id=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction==='forward');
const e=edge(904431778),prev=edge(460832882),next=edge(287247457),exit=edge(630209981);
const tram=fleet.find(t=>t.id==='tram:sim:TM58:0:0');
fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:88.72977814965465,dir:1,bodySign:1,dwell:1.75,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e:prev,next:e,prev:null,parking:null,chosen:true,routeEdges:[e,next,exit],s:.43910113608990375,
 lane:0,off:g.laneOffset(prev,0,kind).off,v:.645665816674009,speed:.6362273844222636,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:138.6},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<240;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 Drivers.update(.05,R);
 R.g.vt+=.05;
 const t=R.networkTrams[0],p=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),
   'TM58 hit the queue at step '+i);
}
assert.equal(c.e.sourceWayId,'1054414078','car must leave the crossing on green');
assert(tram.s>92,'tram must complete its turn');
`);
for(const kind of ['police','hatch','taxi','sedan','van','semi'])run(assert,kind);
console.log('TM58 and six northbound vehicle types cleared Botev');
// Northbound TM32 swings across the median from behind the queue.
// The car must wait before the merge and resume after the cab clears.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const edge=id=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction==='forward');
const e=edge(442347182),prev=edge(936872668),route=[630209977,904431778,287247457,630209981].map(edge);
// The scheduled turns use two path origins. TM32:1:0 runs
// backwards along the second shape through this same junction.
const vehicles=[fleet.find(t=>t.id==='tram:sim:TM32:0:0'),fleet.find(t=>t.id==='tram:sim:TM32:1:0')];
const c=Drivers.fleet[0],template={...c};
Drivers.fleet.splice(1);Drivers.buses.length=0;
let count=0;
for(const [tram,start,dir,speed] of [[vehicles[0],64.81,1,.378],[vehicles[1],42.04,-1,.426]]){
 fleet.splice(0,fleet.length,tram);
 for(const kind of ['sedan','police','hatch','van','taxi','semi'])for(const offset of [-1.25,-.6,-.3,0,.2,.4]){
  const label=tram.id+' '+kind+' '+offset;
  Object.assign(tram,{s:start+offset*dir,dir,bodySign:dir,dwell:0,at:null,speed,parked:false,
    travelDistance:0,clearanceBlocked:false,finishing:false});
  Drivers.__releaseJunction(c);
  Object.assign(c,template,{kind,e,next:route[0],prev,prevOff:g.laneOffset(prev,0,kind).off,parking:null,
    chosen:true,routeEdges:route.slice(),s:e.len-.58,lane:0,off:g.laneOffset(e,0,kind).off,
    v:.6504157979879528,speed:.6504157979879528,stuck:0,distance:0,junctions:new Set(),retiring:null});
  Drivers.__indexVehicles();
  const R={g:{vt:101.8},nearPeds:()=>[],networkTrams:[]};
  let hold=false,clear=false,claimed=false;
  for(let i=0;i<600;i++){
    Trams.update(.05);
    R.networkTrams=Trams.list();
    Drivers.update(.05,R);
    R.g.vt+=.05;
    const t=R.networkTrams[0],p=Drivers.place(c);
    hold||=c.e===e&&c.waitReason==='tram'&&!c.junctions.size;
    claimed||=c.e===route[0]&&Drivers.__junctionHeld(c,route[0].b);
    assert(!c.retiring&&Drivers.fleet.includes(c),label+' removed');
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),label+' off road');
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.006),
      label+' tram contact at '+i);
    if(c.e===route[3]&&(tram.s-start)*dir>1.7){clear=true;break;}
  }
  assert(hold&&clear&&claimed,label+' missed hold or release '+[hold,clear,claimed,c.e.id,c.s,c.waitReason,tram.s,tram.clearanceReason]);
  count++;
 }
}
assert.equal(count,72);
console.log('Botev northbound TM32 releases',count);
`)(assert);
