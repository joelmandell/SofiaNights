'use strict';
// Levski terminal, calendar seed 1 at 198.2 s. A through hatchback
// had released the first signal. A van took both exit claims, then
// stopped on the hatchback and held trolleybus 2 and TM24 behind it.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const e=find('osm:524238720:segment:0:reverse'),link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const signal=find('osm:43699756:segment:0:forward'),a=signal.b.out[0],b=a.b.out[0],d=b.b.out[0],arm=d.b.out[0];
const kinds=['hatch','van','police','semi','sedan','taxi'];
const [through,turner]=Drivers.fleet,scene={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const service=Drivers.buses.find(q=>q.r.id==='2:shape:1b6pae2');
const events=Drivers.__busJunctionEvents(service.r),gate=events.find(q=>q.node.x===50.16&&q.node.y===70.78);
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let clearances=0,cases=0,frames=0;
const car=(base,kind,way,lane,route,v,s)=>({...base,kind,e:way,next:route[0],routeEdges:route.slice(),goal:route.at(-1).b,
 lane,off:g.laneOffset(way,lane,kind).off,chosen:true,prev:null,v,speed:0,stuck:0,s,distance:0,parking:null,junctions:new Set()});
// Both possible exits must clear the oncoming stop line in every lane.
const queue=[];
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 const s=e.len-g.entryStopLine(e,link,VehicleGeometry.size(kind).l);
 assert(s>0&&g.legalTurn(e,link,kind));
 const p=Drivers.place(car(turner,kind,e,lane,[link,exit],.7,s));
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 queue.push({kind,p});
}
for(const next of arm.b.out)for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++){
 if(!g.legalTurn(arm,next,kind))continue;
 const lead=car(through,kind,arm,lane,[next],.6,0),after=g.laneOffset(next,lane,kind);
 lead.prev=d;lead.prevOff=g.laneOffset(d,lane,kind).off;
 for(let i=0;i<=200;i++){
  const t=(arm.len+Math.min(1,next.len))*i/200;
  const p=Drivers.place(t<arm.len?{...lead,s:t}:
    {kind,e:next,prev:arm,prevOff:lead.off,s:t-arm.len,lane:after.idx,off:after.off,next:next.b.out[0]});
  for(const q of queue){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),kind+' against '+q.kind+' at '+i);
   clearances++;
  }
 }
}
assert.equal(clearances,119394);
for(const waiting of kinds)for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++){
 const lead=car(through,waiting,d,lane,[arm,e.twin],.587651,.029);
 lead.prev=b;lead.prevOff=g.laneOffset(b,lane,waiting).off;lead.speed=.578;
 const stop=e.len-g.entryStopLine(e,link,VehicleGeometry.size(kind).l);
 const turn=car(turner,kind,e,0,[link,exit],.7022,stop);
 Drivers.fleet.push(lead,turn);
 const replay=waiting==='hatch'&&kind==='van'&&lane===0;
 const bus={...service,s:gate.s-.385,dir:1,bay:0,distance:0,wait:0,junctions:new Set()};
 if(replay)Drivers.buses.push(bus);
 Drivers.__indexVehicles();
 let entered=false,moved=false,claimed=false,crossed=false,served=false;
 for(let j=0;j<390;j++){
  scene.g.vt=198.25+.05*j;
  Drivers.update(.05,scene);frames++;
  const p=Drivers.place(lead),q=Drivers.place(turn);
  assert(!lead.retiring&&!turn.retiring&&Drivers.fleet.includes(lead)&&Drivers.fleet.includes(turn));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,waiting,p,.015),kind+' hit '+waiting+' on step '+j);
  entered ||= Drivers.__junctionHeld(lead,e.b);
  if(Drivers.__junctionHeld(turn,e.b)){
   assert(entered&&Drivers.__junctionHeld(turn,link.b),'opposing driver claimed the terminal first');
   claimed=true;
  }
  moved ||= turn.e===exit;
  crossed ||= lead.e===e.twin;
  if(replay){
   const pose=Drivers.placeBus(bus);
   assert(!bus.retired&&Drivers.buses.includes(bus));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(bus.kind,pose,waiting,p,.015));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(bus.kind,pose,kind,q,.015));
   served ||= bus.s>gate.s+.35;
  }
  if(moved&&crossed&&(!replay||served))break;
 }
 assert(moved&&crossed&&claimed&&entered&&(!replay||served),kind+' failed to clear '+waiting+' lane '+lane);
 cases++;
 Drivers.__releaseJunction(turn);Drivers.__releaseJunction(lead);
 if(replay)Drivers.__releaseJunction(bus);
 Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
}
assert.equal(cases,108);
console.log('Levski terminal queues passed',{cases,clearances,frames});
`)(require('node:assert/strict'));
