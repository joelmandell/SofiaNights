'use strict';
const assert=require('node:assert/strict');
const {audit}=require('./audit-observed-arrivals');
const midnight=Date.UTC(2026,11,26,22),now=midnight+10*3600000;
const A={platformId:'A',stopSequence:2,name:'A',lat:42.6929,lon:23.3279,arrivalOffsetMs:9*3600000,departureOffsetMs:9*3600000};
const P={platformId:'P',stopSequence:7,name:'Target',lat:42.693,lon:23.328,arrivalOffsetMs:10*3600000,departureOffsetMs:10*3600000};
const B={platformId:'B',stopSequence:9,name:'B',lat:42.6931,lon:23.3281,arrivalOffsetMs:11*3600000,departureOffsetMs:11*3600000};
const hash='a'.repeat(64),trip={routeId:'TM1',tripId:'TRIP',directionId:null,stops:[A,P,B],targetIndex:1,
 windows:[{serviceDate:'20261227',firstMs:midnight+A.arrivalOffsetMs,lastMs:midnight+B.departureOffsetMs}]};
const map={schemaVersion:2,staticSource:{sha256:hash},captureDate:'20261227',
 captureStartMs:midnight,captureEndMs:midnight+86400000,earlyToleranceMs:1800000,lateToleranceMs:7200000,
 platform:{id:'P',name:P.name,lat:P.lat,lon:P.lon},trips:[trip]};
const identity={mode:'tram',routeId:'TM1',tripId:'TRIP',serviceDate:'20261227',directionId:null,platformId:'P',stopSequence:7,staticSourceSha256:hash};
const p={...identity,identityMethod:'bounded-static-window-and-ordered-platform',capturedAtMs:now,fixAtMs:now-1000,status:'estimated',seconds:130};
const o={...identity,arrivalAtMs:now+120000,recordedAtMs:now+121000};
const input={schemaVersion:2,journeyMapping:map,predictionSource:'sofia-game-live-eta',observationMethod:'manual-door-open',observationsIndependentOfVehicleFeed:true,predictions:[p],observations:[o]};
const report=audit(input);
assert.equal(report.overall.matched,1);assert.equal(report.overall.meanSignedErrorSeconds,10);
assert.ok(!JSON.stringify(report).includes('TRIP'));
assert.throws(()=>audit({...input,observations:[{...o,directionId:0}]}),/operational map/);
assert.throws(()=>audit({...input,observations:[{...o,stopSequence:8}]}),/operational map/);
assert.throws(()=>audit({...input,predictions:[{...p,staticSourceSha256:'b'.repeat(64)}]}),/operational map/);
assert.throws(()=>audit({...input,predictions:[{...p,identityMethod:'guessed'}]}),/operational map/);
assert.throws(()=>audit({...input,observationsIndependentOfVehicleFeed:false}),/independently/);
assert.throws(()=>audit({...input,schemaVersion:1}),/incomplete/);
assert.throws(()=>audit({...input,observations:[{...o,arrivalAtMs:now-8*3600000,recordedAtMs:now-8*3600000+1000}]}),/operational map/);
console.log('Operational independent-arrival auditor: exact mapped identity, +10s synthetic error, rejected guessed identity and same-source truth');
