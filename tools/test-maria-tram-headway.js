#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=id=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const side=find(56806552),link=find(609935113),south=find(157755990);
const east=find(609935109),short=find(609935112),exit=find(566099550),out=find(609935114);
assert(side.b===link.a&&short.b===link.b&&link.b===south.a);

// Seed 0 calendar at 65.8 seconds. TM55 is on both sides of the
// truck. The approaching tram has priority through the box. Its
// counterpart follows the same inner lane as the semi, which needs
// the normal .06 tile rail clearance before it can move on green.
const driver=(id,e,kind,s,v,routeEdges)=>({id,kind,e,next:routeEdges[0],s,off:graph.laneOffset(e,0,kind).off,
  lane:0,v,speed:0,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges,chosen:true,goal:routeEdges.at(-1).b});
const hatch=driver('car:79',east,'hatch',1.7183670368,.7213036668,[short,exit,out,find(477273085)]);
const truck=driver('car:111',side,'semi',2.1044405047141663,.68773234235,[link,south,south.b.out[0]]);
const follower=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:1:1');
const opposing=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:0:0');
Object.assign(follower,{s:3.298,speed:.45,dir:1,dwell:0,parked:false,at:null});
Object.assign(opposing,{s:96.4872863138,speed:.378,dir:1,dwell:0,parked:false,at:null});
Trams.__fleet().splice(0,Trams.__fleet().length,follower,opposing);
Drivers.fleet.splice(0,Drivers.fleet.length,hatch,truck);Drivers.buses.splice(0);Drivers.__indexVehicles();

let waited=false,held=false,departed=false,passed=false,frames=0;
for(;frames<420;frames++){
  g.vt=65.8+.05*frames;
  Trams.update(.05);
  R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  const a=Drivers.place(hatch),b=Drivers.place(truck);
  assert(!Drivers.__vehicleFootprintsOverlap(hatch.kind,a,truck.kind,b,.025));
  for(const t of R.networkTrams){
    const p={...t,ang:Math.atan2(t.dy,t.dx)};
    assert(!Drivers.__vehicleFootprintsOverlap(hatch.kind,a,'tram',p,.025),'hatch hit '+t.id);
    assert(!Drivers.__vehicleFootprintsOverlap(truck.kind,b,'tram',p,.025),'semi hit '+t.id);
    if(t.id===follower.id&&t.clearanceBlocked&&t.yieldingTo===truck.id){
      assert(!Drivers.__vehicleFootprintsOverlap(truck.kind,b,'tram',p,.06),'blocked trailer restart');
      held=true;
    }
  }
  waited||=truck.e===side&&truck.waitReason==='junction'&&hatch.waitReason==='tram';
  if(truck.e===south&&!departed){
    assert(Drivers.phase(link.b.signal,link.dx,link.dy,g.vt).green,'entered against the signal');
    departed=true;
  }
  if(hatch.e===out&&hatch.s>.4&&follower.s>9&&opposing.s>101){passed=true;break;}
}
assert(waited&&held&&departed&&passed,'failure to yield and clear the shared rail approach');
assert(!truck.retiring&&!hatch.retiring);
return {frames:frames+1};
`;
console.log('TM55 following headway at Maria Luiza',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
