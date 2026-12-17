'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const [id,time,speed,wait,reason,position] of [
 ['1:shape:pun1sw',370.25,.50054,11.3,'rail-crossing',79.62],
 ['2:shape:c9niww',415.9,.5818,55.65,'signal-window',79.61813599895366]
])new Function('assert','id','time','speed','wait','reason','position',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='1510873265'&&e.sourceSegment===0);
const before=a.a.incoming[0],link=a.b.out[0],opp=link.b.incoming.find(e=>e!==link);
const start=g.edges.find(e=>e.sourceWayId==='43699756'),first=start.b.out[0];
const stop=start.len-g.entryStopLine(start,first,VehicleGeometry.size('semi').l);
const c=Drivers.fleet.find(c=>c.kind==='semi')||Drivers.fleet[0];
Object.assign(c,{kind:'semi',e:start,next:first,routeEdges:[first,before,a,link,opp.twin],goal:opp.twin.b,
 lane:0,off:g.laneOffset(start,0,'semi').off,chosen:true,prev:null,v:speed,speed:0,stuck:wait,s:stop,distance:0,parking:null});
const r=Drivers.__busRoutes().find(r=>r.id===id);
const b=Drivers.buses.find(b=>b.r===r)||Drivers.buses[0];
const events=Drivers.__busJunctionEvents(r),ev=events.find(q=>q.node===link.b&&q.s>79);
Object.assign(b,{r,kind:'trolleybus',dir:1,v:.62,s:position,bay:0,distance:0,stop:4,dwell:0,
 windowEntry:ev,windowSince:-17,waitReason:reason,junctions:new Set()});
Drivers.fleet.splice(0,Infinity,c);Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
assert(ev);
let yielded=false,cleared=false,peakHold=0;
for(let i=0;i<500;i++){
 Drivers.update(.05,{g:{vt:time+i*.05},nearPeds:()=>[],networkTrams:[]});
 if(b.blockedSeconds>peakHold){
  peakHold=b.blockedSeconds;
  const snapshot=Drivers.trafficDiagnostics([]);
  assert.deepEqual(snapshot.busHolds,[{id:b.id,num:b.num,kind:b.kind,seconds:peakHold,reason:b.waitReason}]);
  assert.equal(b.blockedSeconds,peakHold);
 }
 const hit=VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(c),'trolleybus',Drivers.placeBus(b),.01);
 assert(!hit,'Levski trolleybus '+id+' contact at '+i);
 if(c.e===start&&c.waitReason==='junction'&&b.s>position)yielded=true;
 if(c.e===opp.twin)cleared=true;
}
if(reason==='signal-window')assert(peakHold>.1,'expected stationary hold '+id);
assert.equal(b.blockedSeconds,0);
assert.deepEqual(Drivers.trafficDiagnostics([]).busHolds,[]);
assert(yielded&&cleared&&b.s>ev.s+2,'service and trailer must both clear');
`)(assert,id,time,speed,wait,reason,position);
