'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const north of [true,false])new Function('assert','north',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const find=id=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction==='forward');
const e=find(north?936872676:1234014197),prev=find(north?672924368:1378906855);
const next=north?find(936872678):find(946378364);
if(north){
  const lane=g.laneOffset(next,0,'semi'),dim=VehicleGeometry.size('semi');
  assert.equal(next.lanes,1);
  assert.equal(g.laneOffset(next,1,'semi').idx,0);
  assert(lane.off+dim.w+.014<=StreetGeometry.width(next.road)/2);
  for(let i=0;i<=100;i++){
    const p=Drivers.place({e:next,kind:'semi',lane:0,off:lane.off,s:next.len*i/100});
    assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
    assert(RailGeometry.nearest(p.x,p.y).d>=.29);
  }
}
const tram=fleet.find(t=>t.id===(north?'tram:sim:TM32:0:0':'tram:sim:TM27:0:0'));
fleet.splice(0,fleet.length,tram);
const dir=north?1:-1;
Object.assign(tram,{s:north?105.5019289707331:23.322587100291926,dir,bodySign:dir,dwell:0,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
const kind=north?'semi':'van';
Object.assign(c,{kind,e,next,prev,prevOff:g.laneOffset(prev,0,kind).off,parking:null,chosen:true,
 routeEdges:north?[next]:[next,find(946378368)],s:north ? 1.5994544352830085:.09730169871145303,
 lane:0,off:g.laneOffset(e,0,kind).off,v:north ? .6246229599136859:.5057012687064707,
 speed:north ? .6246229599136855:.5057012687064704,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:north?228.6:460.1},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<(north?400:160);i++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  R.g.vt+=.05;

  const t=R.networkTrams[0];
  const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
  const car=Drivers.place(c);
  assert(VehicleGeometry.roadClear(kind,car.x,car.y,car.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,'tram',pose,0),
    kind+' hit tram on step '+i);
  if(!north&&i===75){
    assert.equal(c.e,e);
    assert.equal(c.waitReason,'tram');
  }
}
if(north){
  assert.equal(c.retiring?.reason,'boundaryExit');
  assert.equal(tram.dir,-1,'TM32 must reverse at the boundary');
}else{
  assert.equal(c.e.sourceWayId,'946378368');
  assert(tram.s<21,'TM27 must clear the connector');
}
`)(assert,north);
console.log('TM32 turnback and TM27 connector clear');
