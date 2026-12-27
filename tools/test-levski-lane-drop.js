'use strict';
// Regression for an occupied coach lane after the 4→3 Levski drop.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=id=>graph.edges.find(e=>e.id===id);
const prev=find('osm:280990331:segment:0:forward'),e=find('osm:280990331:segment:1:forward'),next=find('osm:43699756:segment:0:forward');
const r7=Drivers.__busRoutes().find(r=>r.id==='7:shape:1w6o8rd'),r2=Drivers.__busRoutes().find(r=>r.id==='2:shape:1b6pae2');
const base=Drivers.fleet[0],service=Drivers.buses.find(b=>b.r===r7)||Drivers.buses[0];
assert(base&&service&&r7&&r2);
const road=(kind='semi',lane=0)=>{const body=VehicleGeometry.size(kind).l,remain=graph.entryStopLine(e,next,body);
 return {...base,id:'road',kind,e,next,prev,lane,off:graph.laneOffset(e,lane,kind).off,prevOff:graph.laneOffset(prev,lane,kind).off,
  s:e.len-remain,chosen:true,routeEdges:[next],goal:next.b,v:.85,speed:0,stuck:0,distance:0,trip:8,parking:null,retiring:false,retired:false,junctions:new Set()};};
const coach=(id,r,s,waiting=true)=>({...service,id,r,kind:'trolleybus',s,dir:1,bay:0,v:.64,wait:0,stop:-1,distance:0,
 retired:false,transitionBlocked:false,layover:0,terminalHold:false,passengers:[],pendingReturn:null,fadeRemaining:0,dispatchWait:0,
 waitReason:waiting?'queue':null,blockedSeconds:waiting?1:0,braking:waiting,junctions:new Set()});
const reset=(c,bs)=>{for(const a of [...Drivers.fleet,...Drivers.buses])Drivers.__releaseJunction(a);Drivers.fleet.splice(0,Infinity,...c?[c]:[]);Drivers.buses.splice(0,Infinity,...bs);Drivers.__indexVehicles();};
const exact=33.045046014950536,station=60.00754709005665;
let c=road();assert(Math.abs(c.s-1.0655486887014358)<1e-8);
const stopped=coach('queue7',r7,exact),p=Drivers.placeBus(stopped);
assert(Math.hypot(p.x-50.090776313308346,p.y-70.95280058326976)<1e-8);
reset(c,[stopped]);g.vt=681.05;
assert(!Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'waiting coach must keep trailer unclaimed');
assert(!Drivers.__junctionHeld(c,e.b));
// A moving coach or a waiting coach outside the actual swept lane
// must not inherit the special restriction; normal reservations govern.
for(const bus of [coach('moving',r7,exact,false),coach('behind',r7,exact-2),coach('clear-other-route',r2,station+10)]){
 c=road();reset(c,[bus]);assert(Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'unrelated/moving coach unexpectedly rejected');
}
c=road('taxi');reset(c,[stopped]);assert(Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'short car must retain ordinary admission');
c=road();reset(c,[]);const intruder={id:'intruder',distance:0};assert(Drivers.__claimJunction(intruder,e.b,1));
assert(!Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'existing owner overridden');Drivers.__releaseJunction(intruder);
c=road();reset(c,[]);const exitOwner={id:'exit-owner',distance:0};assert(Drivers.__claimJunction(exitOwner,next.b,1));
assert(!Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'downstream owner overridden');Drivers.__releaseJunction(exitOwner);
let frames=0;
for(const first of ['coach','car']){
 c=road();const b=coach('queue7',r7,first==='coach'?exact:exact-.55,first==='coach');
 const lead=coach('lead2',r2,station,false);lead.waitReason='signal';lead.braking=true;
 reset(c,first==='coach'?[lead,b]:[]);g.vt=681.05;
 if(first==='car'){
  // Acquire on an actual legal green before a coach arrives; do not
  // inject a premature claim while the road signal is red.
  for(let i=0;i<400&&!Drivers.__junctionHeld(c,e.b);i++){
   g.vt+=.05;Drivers.update(.05,R);frames++;
   assert(Drivers.fleet.includes(c)&&!c.retiring);
  }
  assert(Drivers.__junctionHeld(c,e.b),'road did not legally acquire first');
  assert(c.e===e&&c.distance>0,'road owner had not started crossing');
  Drivers.buses.push(lead,b);Drivers.__indexVehicles();
  assert(Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R),'existing legitimate owner dislodged');
 }
 const remainingCoach=r7.len-b.s;let held=first==='car',cleared=false,steps=0,terminal=false;
 for(let j=0;j<1600;j++){
  g.vt+=.05;Drivers.update(.05,R);steps++;frames++;
  terminal ||= b.retired&&b.waitReason==='layover'&&b.distance>=remainingCoach-1e-6&&!b.recoveryReason;
  const actors=terminal?[c,lead]:[c,b,lead];for(const a of actors)assert(a.e?Drivers.fleet.includes(a)&&!a.retiring:Drivers.buses.includes(a)&&!a.retired,'actor removed '+JSON.stringify({first,steps,id:a.id,s:a.s,distance:a.distance,reason:a.waitReason,recovery:a.recoveryReason,retiring:a.retiring,retired:a.retired}));
  for(let i=0;i<actors.length;i++)for(let k=i+1;k<actors.length;k++){
   const a=actors[i],z=actors[k],pa=a.e?Drivers.place(a):Drivers.placeBus(a),pz=z.e?Drivers.place(z):Drivers.placeBus(z);
   assert(!Drivers.__vehicleFootprintsOverlap(a.kind,pa,z.kind,pz,.025),'actual padded body contact '+first+' step '+steps);
  }
  held ||= Drivers.__junctionHeld(c,e.b);cleared ||= held&&!Drivers.__junctionHeld(c,e.b);
  if(cleared&&c.distance>1.1&&terminal&&b.distance>=remainingCoach-1e-6&&lead.distance>.6)break;
 }
 assert(held&&cleared&&c.distance>1.1&&terminal&&b.distance>=remainingCoach-1e-6&&lead.distance>.6,first+' failed '+JSON.stringify({steps,c:c.distance,b:b.distance,lead:lead.distance,cr:c.waitReason,br:b.waitReason,lr:lead.waitReason,claims:[...c.junctions]}));
 console.log('Levski lane-drop actual motion',first,{steps,car:c.distance,coach:b.distance,lead:lead.distance});
}
console.log('Levski lane-drop controls and physical sweep passed',{frames});
`)(require('node:assert/strict'));
