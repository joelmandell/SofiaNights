'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// TM22 alone reaches the near track during the initial turn.
// With TM56 coming the other way, even a distant TM22 can reach
// the trailer while the junction remains blocked.
for(const paired of [false,true])new Function('assert','paired',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const fleet=Trams.__fleet();
const e=g.edges.find(e=>e.sourceWayId==='671934347'&&e.direction==='forward'),next=e.b.out.find(e=>e.sourceWayId==='672127631');
const tram=fleet.find(t=>t.id==='tram:sim:TM22:1:1');
if(paired){
  const opposite=fleet.find(t=>t.id==='tram:sim:TM56:1:0');
  fleet.splice(0,fleet.length,tram,opposite);
  let best=Infinity;
  for(let s=0;s<opposite.path.len;s+=.01){
   const p=Trams.__pointAt(opposite.path,s,1);
   const d=Math.hypot(p.x-56.11,p.y-24.39);
   if(d<best){
    best=d;
    const dir=p.dx<0?1:-1;
    Object.assign(opposite,{s,dir,bodySign:dir,dwell:0,speed:.426,parked:false});
   }
  }
  assert(best<.04);
}else fleet.splice(0,fleet.length,tram);
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
let start;
for(let s=0;s<tram.path.len;s+=.01){
 const p=Trams.__pointAt(tram.path,s,-1);
 if(Math.hypot(p.x-54.3,p.y-25)<.04){start=s;break}
}
if(!start)throw Error('Missing eastbound pose');
Object.assign(tram,{s:start+(paired?4.15:1.65),dir:-1,bodySign:-1,dwell:0,speed:.45,parked:false});
Object.assign(c,{kind:'semi',e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:e.len-.75,
 lane:0,off:g.laneOffset(e,0,'semi').off,v:.526,speed:.49,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:271.6},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<(paired?320:200);i++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  R.g.vt+=.05;
  for(const t of R.networkTrams){
    const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
    assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',pose,0),
      'trailer overlaps '+t.id+' at step '+i);
  }
  if(i===(paired?165:65)){
    assert.equal(c.e,e);
    assert.equal(c.waitReason,'tram');
    assert(e.len-c.s>=VehicleGeometry.size(c.kind).l+.25-1e-6);
  }
}
assert.equal(c.e,next,'truck should complete the turn once the tram passes');
assert(tram.s<start-1,'TM22 must clear the intersection');
console.log('Dondukov trailer waited clear of TM22 and completed its turn');
`)(assert,paired);
