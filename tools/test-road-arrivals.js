'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const live=require('node:fs').readFileSync(__dirname+'/../game/js/live.js','utf8');
new Function('assert',prefix.replace('let SofiaLive={covered:()=>false,list:()=>[]};','')+code+'\n'+live+`
Drivers.update(.001,null);
const loop={pts:[[0,0],[1,0],[0,0],[1,0]],cum:[0,1,2,3]};
assert(SofiaLive.project(loop,.4,0,90,true,true).ambiguous);
assert.equal(SofiaLive.project(loop,.4,0,0,true,true),null);
const nearby=()=>Drivers.roadArrivals(48,48,'bus');
const before=Drivers.buses.map(b=>[b.id,b.s,b.wait,b.stop,b.distance]);
const result=nearby();
assert.equal(result.stop.x,55.55);
assert.equal(Drivers.roadArrivals(48,48,'trolleybus').stop.n,'Сатиричен театър');
assert.deepEqual(before,Drivers.buses.map(b=>[b.id,b.s,b.wait,b.stop,b.distance]));
const originalFleet=Drivers.buses.slice();
const expressStops=new Set();
for(const coach of originalFleet.filter(b=>b.num==='X50')){
  Drivers.buses.splice(0,Drivers.buses.length,coach);
  for(const [index,st] of coach.r.stops.entries()){
    Object.assign(coach,{s:st.s,stop:index,wait:4,waitReason:'dwell',dir:1});
    const result=Drivers.roadArrivals(st.x,st.y,'bus');
    assert(result.stop.nums.includes('Х50'));
    assert.equal(result.eta.find(e=>e.num==='X50')?.seconds,0,'Cyrillic express stop');
    expressStops.add(st.x+','+st.y);
  }
}
assert.equal(expressStops.size,3);
Drivers.buses.splice(0,Drivers.buses.length,...originalFleet);
const b=Drivers.buses.find(b=>b.r.id==='N3:shape:xf4imf');
Drivers.buses.splice(0,Drivers.buses.length,b);
const first=b.r.stops[0],eta=()=>nearby().eta[0];
Object.assign(b,{s:1,wait:0,waitReason:null});
const free=eta();
assert(free.seconds>=(first.s-b.s)/b.v&&!free.live&&!free.stale);
b.waitReason='queue';assert.equal(eta().seconds,null);
Object.assign(b,{s:first.s,stop:0,wait:3,waitReason:'dwell'});
assert.equal(eta().seconds,0);
const later=b.r.stops[1],next=()=>Drivers.roadArrivals(later.x,later.y,'bus').eta[0];
const withWait=next().seconds;
b.wait=0;b.waitReason=null;
assert.equal(next().seconds,withWait-3);
assert.equal(eta(),undefined);
b.s=first.s+.1;assert.equal(eta(),undefined);
b.retired=true;assert.equal(eta(),undefined);
b.retired=false;b.s=1;
const p=SofiaLive.point(b.r,1,1);
const row={id:'fixture',kind:'bus',num:b.num,lineKnown:true,source:'live',speed:4,
 x:p.x,y:p.y,bearing:p.bearing,etaBearing:p.bearing,observedAt:Date.now()};
row.replacementId=Drivers.busReplacement(row);
assert.equal(row.replacementId,b.id,'arrival fixture did not match the simulated departure');
SofiaLive.list=kind=>kind==='bus'?[row]:[];
assert(eta().live&&Number.isFinite(eta().seconds)&&eta().seconds>=SofiaLive.conservativeEta(first.s-1,row));
for(const stamp of [undefined,null,NaN]){
 row.observedAt=stamp;
 assert.equal(eta().seconds,null,'untimed live bus exposed an arrival');
}
row.observedAt=Date.now();
for(const kind of ['tram','bus','trolleybus']){
  const fix={kind,source:'live',observedAt:1000,speed:1};
  assert.equal(SofiaLive.conservativeEta(4,fix,0,1000),120);
  for(const speed of [0,null,undefined,-1,Infinity,NaN])
    assert.equal(SofiaLive.conservativeEta(4,{...fix,speed},0,1000),null);
  assert.equal(SofiaLive.conservativeEta(4,{...fix,stopped:true},0,1000),null);
}
const fresh=SofiaLive.conservativeEta(4,{...row,observedAt:1000},0,1000);
assert.equal(SofiaLive.conservativeEta(4,{...row,observedAt:1000},0,61000),fresh+40);
row.observedAt=Date.now()-91000;
assert.equal(eta().seconds,null);
row.observedAt=Date.now();
row.stopped=true;assert.equal(eta().seconds,null);assert.equal(eta().stopped,true);
row.stopped=false;row.source='stale';
assert(eta().stale&&eta().seconds===null);
row.source='live';row.etaBearing=null;assert.equal(eta().seconds,null);
row.etaBearing=180;row.transitionBlocked=true;assert.equal(eta(),undefined);
SofiaLive.list=()=>[];assert.deepEqual(eta(),free);
console.log('Road arrivals passed',result);
`)(assert);
