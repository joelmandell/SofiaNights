'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const kind of ['sedan','police','taxi','hatch','van','semi'])new Function('assert','kind',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const e=g.edges.find(q=>q.sourceWayId==='157690186'&&q.sourceSegment===1);
const tram=fleet.find(t=>t.id==='tram:sim:TM25:0:0');
fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:18.5130807072829,dir:1,bodySign:1,dwell:0,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e,next:null,prev:null,parking:null,chosen:true,routeEdges:[],s:.30080365942530907,
 lane:0,off:g.laneOffset(e,0,kind).off,v:.5742894786642865,speed:.298643421799643,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:.1},nearPeds:()=>[],networkTrams:[]};
let waited=false;
for(let i=0;i<120;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 Drivers.update(.05,R);
 R.g.vt+=.05;
 const t=R.networkTrams[0];
 waited ||= c.waitReason==="tram";
 assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),kind+" intersects TM25 at step "+i);
}
assert.ok(waited,kind+" never yielded");
assert.equal(c.retiring?.reason,'disconnected');
assert.ok(Math.abs(c.s-(e.len-VehicleGeometry.size(kind).l-.025))<1e-6);
assert.ok(tram.s>20.5);
`)(assert,kind);
