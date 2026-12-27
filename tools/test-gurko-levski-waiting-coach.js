'use strict';
// Regression: a stationary southwest coach at Gurko/Levski blocks the
// actual Gurko-to-Levski trailer rear sweep, despite an apparently free
// box. A new claim must wait; an earlier lawful claim retains its box,
// and an arriving coach stages only outside the measured swept body.
const {prefix,code}=require('./traffic-fixture-harness');
const marker='    build, update, seed, phase,';
if(code.split(marker).length!==2)throw Error('driver fixture marker changed');
const exercise=new Function('assert','routeId','full',prefix+'let TransitCalendar;\n'+code.replace(marker,marker+' __carStepPose:carStepPose,')+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=id=>graph.edges.find(e=>e.id===id);
const e=find('osm:608148980:segment:0:forward'),out=find('osm:53562670:segment:0:forward'),after=find('osm:280993924:segment:0:forward');
const template=Drivers.fleet[0],busTemplate=Drivers.buses.find(b=>b.r.id==='2:shape:c9niww');
const route=Drivers.__busRoutes().find(r=>r.id===routeId),events=Drivers.__busJunctionEvents(route),idx=events.findIndex(ev=>ev.node.x===e.b.x&&ev.node.y===e.b.y),event=events[idx];assert(event);
const car=(id,kind,lane)=>{const body=VehicleGeometry.size(kind).l,line=graph.entryStopLine(e,out,body,body+.045),offset=graph.laneOffset(e,lane,kind);return {...template,id,kind,e,next:out,prev:null,prevOff:offset.off,lane:offset.idx,off:offset.off,s:e.len-line,chosen:true,routeEdges:[out,after],goal:after.b,v:.48828850117046385,speed:0,stuck:1,waitReason:'junction',distance:0,trip:8,parking:null,retiring:false,retired:false,junctions:new Set()};};
const bus=(kind='trolleybus',gap=0,waiting=true)=>{const s=event.s-VehicleGeometry.size(kind).l-.34-gap;return {...busTemplate,id:'coach',kind,r:route,dir:1,s,v:.59,bay:0,wait:0,layover:0,retired:false,retiring:false,distance:0,stopProfileSpeed:waiting?0:.59,blockedSeconds:waiting?1:0,waitReason:waiting?'signal':null,signalQueue:waiting?{since:0,events,index:idx,path:route,s}:null,junctions:new Set()};};
const reset=(cars,buses)=>{for(const q of [...Drivers.fleet,...Drivers.buses])Drivers.__releaseJunction(q);Drivers.fleet.splice(0,Infinity,...cars);Drivers.buses.splice(0,Infinity,...buses);Drivers.__indexVehicles();};
const span=c=>e.len-c.s+VehicleGeometry.size(c.kind).l+Math.max(e.b.throughMargin||0,.22);
const sweep=(c,b)=>{const len=span(c),n=Math.ceil(len/.005),p=Drivers.placeBus(b);for(let i=0;i<=n;i++)if(Drivers.__vehicleFootprintsOverlap(c.kind,Drivers.__carStepPose(c,len*i/n),b.kind,p,.025))return true;return false;};
const reserve=c=>Drivers.__reserveVehicleCrossing(c,e.b,e.len-c.s,VehicleGeometry.size(c.kind).l,R);
if(full){
let blocked=0,clear=0,controls=0;
for(const kind of ['hatch','van','police','semi','sedan','taxi'])for(let lane=0;lane<e.lanes;lane++)for(const type of ['bus','trolleybus'])for(const gap of [0,.25]){
 const C=car('car',kind,lane),B=bus(type,gap),contact=sweep(C,B);
 reset([C],[]);const open=reserve(C);assert(open,'ordinary no-coach fixture denied');
 reset([C],[B]);const held=reserve(C);
 assert.equal(held,!contact,'measured direct '+[kind,lane,type,gap,contact]);assert.equal(Drivers.__junctionHeld(C,e.b),!contact);
 if(contact)blocked++;else clear++;
}
const C=car('car','semi',0),B=bus();assert(sweep(C,B));assert(Math.hypot(Drivers.placeBus(B).x-59.22956642089551,Drivers.placeBus(B).y-60.39921711428067)<1e-8);
let moving=bus('trolleybus',0,false);reset([C],[moving]);assert(reserve(C),'ordinary moving actor control changed');controls++;
reset([C],[]);assert(reserve(C));Drivers.buses.push(B);Drivers.__indexVehicles();assert(reserve(C)&&Drivers.__junctionHeld(C,e.b),'existing valid claim revoked');controls++;
reset([C],[B]);const other={id:'owner',distance:0};assert(Drivers.__claimJunction(other,e.b,1));assert(!reserve(C));Drivers.__releaseJunction(other);controls++;

for(const variant of ['route-changed','stale-s','other-event','no-wait']){
 const B=bus(),C=car('car','semi',0);
 if(variant==='route-changed')B.signalQueue.path={...route};
 if(variant==='stale-s')B.signalQueue.s-=.01;
 if(variant==='other-event')B.signalQueue.index=idx-1;
 if(variant==='no-wait')B.waitReason=null;
 reset([C],[B]);assert(reserve(C),'ordinary invalid queue control '+variant);controls++;
}
console.log('direct', {blocked,clear,controls});
}
let frames=0,worst=0,motion=0;
for(const first of ['coach','car'])for(let lane of full?[0,1,2]:[0])for(const kind of full?['semi','sedan','van','hatch','taxi','police']:['semi'])for(const approachGap of full&&first==='car'&&kind==='semi'&&lane===0?[.21,.45,.75]:[.45]){
 const C=car('car',kind,lane),B=bus('trolleybus',first==='car'?approachGap:0,first==='coach');
 const mustYield=first==='coach'&&sweep(C,B);reset([C],first==='coach'?[B]:[]);g.vt=548;
 let firstOwn=false;
 if(first==='car'){
  for(let i=0;i<60&&!Drivers.__junctionHeld(C,e.b);i++){g.vt+=.05;Drivers.update(.05,R);frames++;}
  assert(Drivers.__junctionHeld(C,e.b),'car-first claim missing');
  Drivers.buses.push(B);Drivers.__indexVehicles();firstOwn=true;
 }
 let heldC=firstOwn,heldB=false,clearedC=false,clearedB=false,steps=0;
 for(let i=0;i<1800;i++){
  const priorB=B.s,priorD=C.distance;g.vt+=.05;Drivers.update(.05,R);frames++;steps++;assert(B.s>=priorB-1e-8&&C.distance>=priorD-1e-8,'backward movement');
  assert(Drivers.fleet.includes(C)&&Drivers.buses.includes(B)&&!C.retiring&&!B.retired,'actor removed');
  const hp=Drivers.__vehicleFootprintsOverlap(C.kind,Drivers.place(C),B.kind,Drivers.placeBus(B),.025);
  assert(!hp,'physical contact '+[first,kind,lane,i,C.e.id,C.s,B.s]);
  const hc=Drivers.__junctionHeld(C,e.b),hb=Drivers.__junctionHeld(B,e.b);assert(!(hc&&hb),'duplicate claim');
  if(mustYield&&!heldB)assert(!hc,'car claimed before waiting coach moved');
  if(first==='car'&&!clearedC)assert(!hb,'coach stole existing turn claim');
  heldC ||= hc;heldB ||= hb;clearedC ||= heldC&&!hc;clearedB ||= heldB&&!hb;
  if(clearedC&&clearedB&&C.e!==e&&B.s>event.s+.4)break;
 }
 console.log('motion',first,kind,lane,steps,'C',C.e.id,C.s,heldC,clearedC,'B',B.s,heldB,clearedB, 'wait',C.waitReason,B.waitReason);
 assert(heldC&&heldB&&clearedC&&clearedB&&C.e!==e&&B.s>event.s+.4,'did not clear '+[first,kind,lane,steps]);
 motion++;worst=Math.max(worst,steps);
}
console.log(routeId,{frames,motion,worst});
`);
const assert=require('node:assert/strict');
exercise(assert,'2:shape:c9niww',true);
for(const route of ['1:shape:pun1sw','5:shape:1j3j6ze','6:shape:1qtayt6','8:shape:3m5mjx','N2:shape:kspxwl'])exercise(assert,route,false);
