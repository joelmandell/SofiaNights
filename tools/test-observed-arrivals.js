'use strict';
const assert=require('node:assert/strict');
const {audit}=require('./audit-observed-arrivals');
const t=Date.UTC(2026,11,27,6,0),identity={mode:'tram',routeId:'SYN_private_route',tripId:'SYN_private_trip',
  platformId:'SYN_private_platform',serviceDate:'20261227',directionId:0,stopSequence:12};
const p=(lead,seconds,extra={})=>({...identity,capturedAtMs:t-lead*1000,fixAtMs:t-lead*1000-1000,status:'estimated',seconds,...extra});
const o=(extra={})=>({...identity,arrivalAtMs:t,recordedAtMs:t+1000,...extra});
const input=(predictions,observations)=>({schemaVersion:1,predictionSource:'sofia-game-live-eta',
  observationMethod:'manual-door-open',observationsIndependentOfVehicleFeed:true,predictions,observations});
const a=audit(input([p(200,190),p(90,110),p(30,30),p(-1,0),p(90,110)], [o(),o()]));
assert.equal(a.overall.observed,1);assert.equal(a.overall.matched,1);
assert.equal(a.overall.meanSignedErrorSeconds,20);assert.equal(a.overall.medianCaptureLeadSeconds,90);assert.equal(a.overall.late,1);
assert.equal(a.duplicatePredictions,1);assert.equal(a.duplicateObservations,1);
assert(!JSON.stringify(a).includes('SYN_private'));
const multi=audit(input([p(90,70),p(90,100,{stopSequence:13}),p(90,90,{stopSequence:14})],
  [o(),o({stopSequence:13}),o({stopSequence:14}),o({stopSequence:15})]));
assert.equal(multi.overall.observed,4);assert.equal(multi.overall.matched,3);
assert.equal(multi.overall.coverage,.75);assert.equal(multi.overall.noExactPrediction,1);
assert.equal(multi.overall.early,1);assert.equal(multi.overall.late,1);assert.equal(multi.overall.onTime,1);
assert.equal(multi.overall.meanAbsoluteErrorSeconds,10);assert.equal(multi.overall.medianAbsoluteErrorSeconds,10);
assert.equal(multi.overall.p90AbsoluteErrorSeconds,18);
assert.equal(multi.byMode.bus.coverage,null);
for(const key of [{directionId:1},{platformId:'other'},{routeId:'other'},{tripId:'other'},{serviceDate:'20261226'},{stopSequence:13}]){
  const r=audit(input([p(90,90,key)],[o()]));
  assert.equal(r.overall.noExactPrediction,1);assert.equal(r.overall.meanAbsoluteErrorSeconds,null);
}
let unknown=audit(input([p(180,180),p(60,null,{status:'unknown',fixAtMs:null})],[o()]));
assert.equal(unknown.overall.unavailable,1);assert.equal(unknown.overall.matched,0);
assert.equal(audit(input([p(59,59),p(301,301),p(-10,0)],[o()])).overall.noCaptureInWindow,1);
assert.equal(audit(input([p(300,300)],[o()])).overall.matched,1);
assert.equal(audit(input([p(60,60)],[o()])).overall.matched,1);
assert.throws(()=>audit(input([p(90,90),p(90,91)],[o()])),/Conflicting duplicate prediction/);
assert.throws(()=>audit(input([p(90,90)],[o(),o({arrivalAtMs:t+1000})])),/Conflicting duplicate independent arrival/);
assert.throws(()=>audit(input([p(90,90,{fixAtMs:t-90000-90001})],[o()])),/freshness/);
assert.throws(()=>audit(input([p(90,90,{serviceDate:'20260230'})],[o()])),/identity/);
assert.throws(()=>audit(input([p(90,90,{status:'stale'})],[o()])),/Unavailable/);
assert.throws(()=>audit(input([], [o({recordedAtMs:t-1})])),/timing/);
assert.throws(()=>audit({...input([],[]),observationMethod:'gtfs-trip-update'}),/independently recorded/);
assert.throws(()=>audit({...input([],[]),observationsIndependentOfVehicleFeed:false}),/independently recorded/);
assert.equal(audit(input([],[])).overall.coverage,null);
console.log('Observed arrival audit: exact identity, fixed pre-arrival window, errors, coverage, duplicate rejection and privacy passed');
