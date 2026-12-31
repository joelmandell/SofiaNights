'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto');
const runtime=new Function(fs.readFileSync(path.join(__dirname,'../game/js/trip-direction-index.js'),'utf8')+'\nreturn SofiaTripDirections;')();
const now=Date.parse('2026-12-27T10:00:00Z');
const routes=[['0','6',0,0,50,0],['0','6',50,0,0,0],['3','42',0,0,50,0]];
const fixture={schema:1,source:'https://gtfs.sofiatraffic.bg/api/v1/static',sourceSha256:'a'.repeat(64),
  geometrySha256:crypto.createHash('sha256').update(JSON.stringify(routes)).digest('hex'),
  start:'2026-12-27',end:'2026-12-31',generatedAt:'2026-12-27T09:00:00Z',routeCount:3,
  services:[[[0,0],[2,3]]],trips:[['TM6','one',0,0],['TM6','two',1,0],['A42','one',2,0]]};
(async()=>{
  const make=(data=fixture,geometry=routes,when=now)=>runtime.create(data,geometry,when,crypto.webcrypto.subtle);
  const index=await make();
  const row={lineKnown:true,kind:'tram',num:'6',routeId:'TM6',tripId:'one',startDate:null,observedAt:now-1000,x:49,y:48};
  assert.equal(index.routeFor(row,now),0);
  assert.equal(index.routeFor({...row,tripId:'two'},now),1);
  assert.equal(index.routeFor({...row,routeId:'A42',kind:'bus',num:'42'},now),2);
  assert.equal(index.routeFor({...row,startDate:'20261227'},now),0);
  for(const change of [{tripId:'missing'},{kind:'bus'},{num:'7'},{routeId:'TM7'},{lineKnown:false},{startDate:'20261226'},{startDate:'20261228'},
      {observedAt:now-91000},{observedAt:now+31000}])
    assert.equal(index.routeFor({...row,...change},now),null);
  const tomorrow=now+86400000;
  assert.equal(index.routeFor({...row,observedAt:tomorrow-1000},tomorrow),null,'No active service on next day');
  assert.equal(index.routeFor({...row,observedAt:tomorrow-1000,startDate:'20261227'},tomorrow),0,'Declared rollover from yesterday');
  const newYear=Date.parse('2026-12-31T22:15:00Z'); // 1 January 00:15 in Sofia
  const yearIndex=await make({...fixture,end:'2027-01-02',services:[[[4,4]]]});
  assert.equal(yearIndex.routeFor({...row,observedAt:newYear-1000},newYear),null,'No inferred prior-year service date');
  assert.equal(yearIndex.routeFor({...row,observedAt:newYear-1000,startDate:'20261231'},newYear),0,'Explicit previous-year service rollover');
  assert.equal(yearIndex.routeFor({...row,observedAt:newYear-1000,startDate:'20270101'},newYear),null,'Inactive New Year service');
  await assert.rejects(make({...fixture,trips:[...fixture.trips,fixture.trips[0]]}),/Ambiguous/);
  await assert.rejects(make({...fixture,services:[[[0,2],[2,3]]]}),/Invalid trip service range/);
  await assert.rejects(make(fixture,[...routes].reverse()),/geometry/);
  await assert.rejects(make(fixture,routes,now+15*86400000),/Expired/);
  const forward={pts:[[48,48],[50,48]]},reverse={pts:[[50,48],[48,48]]};
  assert.equal(runtime.tangent(forward,row),90);
  assert.equal(runtime.tangent(reverse,row),270);
  assert.equal(runtime.tangent(forward,{...row,y:49}),null);
  assert.equal(runtime.tangent({pts:[[48,48],[50,48],[48,48]]},row),null,'Ambiguous same-position opposite tangents');
  assert.equal(row.x,49);assert.equal(row.y,48);
  // Validate the actual generated game asset against its exact packaged geometry.
  // Use its documented generation time to keep this deterministic after expiry.
  const packed=new Function(fs.readFileSync(path.join(__dirname,'../game/js/trip-direction-data.js'),'utf8')+'\nreturn SofiaPackedTripDirections;')();
  const actualCity=new Function(fs.readFileSync(path.join(__dirname,'../game/js/city-data.js'),'utf8')+'\nreturn SofiaCityData;')();
  const published=JSON.parse(require('node:zlib').gunzipSync(Buffer.from(packed,'base64')));
  const packedIndex=await runtime.unpack(packed,actualCity.routes,Date.parse(published.generatedAt)+60000);
  assert.equal(packedIndex.tripCount,published.trips.length);
  assert(packedIndex.tripCount>0);
  console.log('Validated exact trip direction, calendar/expiry, geometry digest, unique forward tangent without moving raw position passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
