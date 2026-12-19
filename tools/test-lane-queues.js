'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const [a,b]=Drivers.__roundTest().edges.filter(e=>e.lanes>=2&&e.len>3);
const car=(id,e,lane,s,stuck,waitReason,extra={})=>Object.freeze({
  id:'car:'+id,kind:'sedan',e,lane,s,stuck,waitReason,off:0,speed:0,...extra
});
Drivers.fleet.splice(0,Infinity,
 car(1,a,1,1,14,'queue'),car(2,b,1,2,18,'tram'),car(3,a,0,1,5,'junction'),
 car(4,a,1,2,4,'signal'),car(5,a,1,3,.5,'signal'),car(6,a,1,3,7,null),
 car(7,a,1,3,30,'queue',{parking:{phase:'parked'}}),car(8,a,1,3,32,'queue',{retiring:true}));
const read=()=>Drivers.trafficDiagnostics([]).laneQueues;
const queues=read();
assert.deepEqual(queues.map(q=>[q.edge,q.lane,q.count,q.oldestSeconds]),
 [[a.id,1,2,14],[b.id,1,1,18],[a.id,0,1,5]]);
assert.deepEqual(queues[0].head,{id:'car:4',s:2,seconds:4,reason:'signal'});
Drivers.fleet.reverse();
assert.deepEqual(read(),queues);
queues[0].head.reason='changed';
assert.equal(read()[0].head.reason,'signal');
Drivers.fleet.length=0;
assert.deepEqual(read(),[]);
`)(require('node:assert/strict'));
