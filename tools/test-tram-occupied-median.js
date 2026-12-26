'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const west of [true,false])new Function('assert','west',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const edge=(id,d='forward')=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction===d);
const e=west?edge(630209977):edge(609935114,'reverse');
const routeEdges=west?[904431778,287247457,630209981]:[17364799,609935113,566099550,609935114,477273085];
const route=routeEdges.map(id=>edge(id));
const tram=fleet.find(t=>t.id===(west?'tram:sim:TM58:1:0':'tram:sim:TM34:1:0'));
fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:west?19.835715760587757:2.4292,dir:west?-1:1,bodySign:1,dwell:west?1.5:0,speed:.426,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind:west?'sedan':'taxi',e,next:route[0],prev:null,parking:null,chosen:true,routeEdges:route,s:west?.5353806987208503:.1728049189171514,
 lane:0,off:west?.281:.084,v:west?.6050917019369081:.669183808742091,speed:0,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:west?510.6:647.35},nearPeds:()=>[],networkTrams:[]};
let yielded=false,cleared=false;
for(let i=0;i<600;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0];
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),'tram struck waiting car at step '+i);
 yielded||=tram.clearanceReason==='road-crossing';
 cleared||=c.e.sourceWayId===(west?'1054414078':'477273085');
}
assert(yielded&&cleared,'tram must yield and car must leave the junction');
assert(west?tram.s<17:tram.s>9,'tram must resume after the car clears');
`)(assert,west);
