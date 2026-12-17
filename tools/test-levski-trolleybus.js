'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='1510873265'&&e.sourceSegment===0);
const before=a.a.incoming[0],link=a.b.out[0],opp=link.b.incoming.find(e=>e!==link);
const start=g.edges.find(e=>e.sourceWayId==='43699756'),first=start.b.out[0];
const stop=start.len-g.entryStopLine(start,first,VehicleGeometry.size('semi').l);
const c=Drivers.fleet.find(c=>c.kind==='semi')||Drivers.fleet[0];
Object.assign(c,{kind:'semi',e:start,next:first,routeEdges:[first,before,a,link,opp.twin],goal:opp.twin.b,
 lane:0,off:g.laneOffset(start,0,'semi').off,chosen:true,prev:null,v:.50054,speed:0,stuck:11.3,s:stop,distance:0,parking:null});
const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:pun1sw');
const b=Drivers.buses.find(b=>b.r===r)||Drivers.buses[0];
const events=Drivers.__busJunctionEvents(r),ev=events.find(q=>q.node===link.b&&q.s>79);
Object.assign(b,{r,kind:'trolleybus',dir:1,v:.62,s:79.62,bay:0,distance:0,stop:4,dwell:0,
 windowEntry:ev,windowSince:-17,waitReason:'rail-crossing',junctions:new Set()});
Drivers.fleet.splice(0,Infinity,c);Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
assert(ev);
let yielded=false,cleared=false;
for(let i=0;i<500;i++){
 Drivers.update(.05,{g:{vt:370.25+i*.05},nearPeds:()=>[],networkTrams:[]});
 const hit=VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(c),'trolleybus',Drivers.placeBus(b),.01);
 assert(!hit,'Levski trolleybus 1 contact at '+i);
 if(c.e===start&&c.waitReason==='junction'&&b.s>79.62)yielded=true;
 if(c.e===opp.twin)cleared=true;
}
assert(yielded&&cleared&&b.s>ev.s+2,'service and trailer must both clear');
`)(assert);
