'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.id==='osm:1104923027:segment:0:reverse');
const west=link.a.incoming.find(e=>e!==link.twin);
const east=link.b.incoming.find(e=>e.sourceWayId==='322426235');
const side=link.b.out.find(e=>e.sourceWayId==='258407819');
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,route,kind,gap,speed,lane){
 Object.assign(c,{e,kind,next:route[0],routeEdges:route.slice(),chosen:true,goal:null,parking:null,prev:null,lane,
  s:e.len-gap,off:g.laneOffset(e,lane,kind).off,v:speed,speed,distance:0,stuck:0,junctions:new Set()});
}
let checks=0;
for(const kind of ['taxi','van'])for(const gap of [1,1.3,1.5,1.7,1.9,2.1])for(const lane of [0,1]){
 start(a,east,[side,side.b.out.find(q=>q!==side.twin)],kind,gap,.63,0);
 start(b,west,[link,east.twin],'semi',1.25,.515,lane);
 Drivers.__indexVehicles();
 const R={g:{vt:303},nearPeds:()=>[],networkTrams:[]};
 let turns=false,through=false;
 for(let i=0;i<180;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  turns ||= a.e===side;
  through ||= b.e===east.twin;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),.01),
    kind+' gap '+gap+' lane '+lane+' step '+i);
  checks++;
 }
 assert(turns&&through,'both vehicles must clear the short link');
}
console.log('Tsar Osvoboditel short approach passed',checks);
`)(assert);
