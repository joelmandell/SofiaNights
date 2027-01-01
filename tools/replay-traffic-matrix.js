'use strict';
// Reproduce the same calendar workload over the historical five-seed set.
// A subprocess per seed isolates module globals and seeded demand. The
// runner reports diagnostic counts; passing it does not certify zero collisions.
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path');
function parseMatrixArgs(argv){
 const seconds=Number(argv[0]??480);
 if(!Number.isInteger(seconds)||seconds<1||seconds>3600)throw Error('Use 1..3600 seconds');
 const seedTokens=(argv[1]??'42,0,1,5170,8099').split(',');
 // Empty or malformed entries must not silently become seed 0.
 if(seedTokens.length>12||seedTokens.some(x=>!/^\d+$/.test(x)))
  throw Error('Use 1..12 distinct unsigned 32-bit seeds');
 const seeds=seedTokens.map(Number);
 if(new Set(seeds).size!==seeds.length||seeds.some(x=>!Number.isSafeInteger(x)||x>0xffffffff))
  throw Error('Use 1..12 distinct unsigned 32-bit seeds');
 const flags=argv.slice(2);
 const denseCity=flags.includes('--dense-city');
 const requireClear=flags.includes('--require-clear');
 const sampleFlag=flags.find(v=>v.startsWith('--sample-steps='));
 const sampleSteps=sampleFlag?Number(sampleFlag.slice('--sample-steps='.length)):20;
 if(!Number.isInteger(sampleSteps)||sampleSteps<1||sampleSteps>20||
  new Set(flags).size!==flags.length||flags.some(v=>v!=='--require-clear'&&v!=='--dense-city'&&v!==sampleFlag))
  throw Error('Use --dense-city, --require-clear and/or --sample-steps=1..20');
 return {seconds,seeds,denseCity,requireClear,sampleSteps};
}
if(require.main!==module){module.exports={parseMatrixArgs};return;}
const {seconds,seeds,denseCity,requireClear,sampleSteps}=parseMatrixArgs(process.argv.slice(2));
const watched=['14,36','8,17','79,57','52,38','29,15','70,23','55,24'];
const totals=[],railSectionSeconds={},railQueueCauseSeconds={};
for(const seed of seeds){
 const args=[path.join(__dirname,'replay-traffic.js'),String(seconds),String(seed),'--calendar','--summary',
  '--sample-steps='+sampleSteps,...watched.map(c=>'--watch-cell='+c)];
 if(denseCity)args.push('--dense-city');
 if(seed===42)args.push('--contacts=all','--trace-cell=8,17','--trace-cell=79,57','--trace-cell=52,38','--trace-cell=70,23','--trace-cell=55,24');
 const result=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:1_200_000});
 if(result.error||result.status!==0){
  console.error(result.stderr||result.stdout||result.error);
  throw Error('Replay failed for seed '+seed);
 }
 const lines=result.stdout.trim().split('\n'),get=prefix=>JSON.parse(lines.find(l=>l.startsWith(prefix)).slice(prefix.length));
 const metrics=get('METRICS '),bus=get('BUS '),rail=get('RAIL ');
 // Only direct junction holds count here. Followers have their own
 // rail-queue timer, even when waiting behind a reserved junction.
 const accounted=Object.values(rail.sectionSeconds).reduce((a,b)=>a+b,0);
 assert(Math.abs(accounted-(rail.waitSeconds['rail-junction']||0))<1e-5,'Unattributed rail junction hold');
 for(const [section,value] of Object.entries(rail.sectionSeconds))
  railSectionSeconds[section]=(railSectionSeconds[section]||0)+value;
 const queued=Object.values(rail.queueCauseSeconds).reduce((a,b)=>a+b,0);
 assert(Math.abs(queued-(rail.waitSeconds['rail-queue']||0))<1e-5,'Unattributed tram queue time');
 for(const [cause,value] of Object.entries(rail.queueCauseSeconds))
  railQueueCauseSeconds[cause]=(railQueueCauseSeconds[cause]||0)+value;
 assert.equal(metrics.seed,seed);assert.equal(metrics.seconds,seconds);
 assert.equal(metrics.sampleSteps,sampleSteps);
 assert.equal(metrics.snapshots,Math.ceil(seconds*20/sampleSteps)+(sampleSteps===1?0:1));
 assert.equal(metrics.city.fixture,denseCity?'dense':'starter');
 if(denseCity)assert(metrics.city.buildings>=80,'Incomplete dense fixture');
 const watch=lines.filter(l=>l.startsWith('WATCH ')).map(l=>JSON.parse(l.slice(6)));
 assert.equal(watch.length,watched.length);
 const contacts=Object.values(metrics.contactStats);
 const cars=metrics.cars;
 assert(cars.unique>=cars.peak&&cars.peak>=cars.peakStoppedInLane);
 assert(cars.stoppedSeconds+cars.parkedSeconds<=seconds*cars.peak+1e-6);
 assert(Number.isFinite(cars.travelTiles)&&cars.travelTiles>=0);
 const row={seed,city:metrics.city,cars,busTiles:bus.travelTiles,p50Ms:metrics.timingMs.p50,physical:Object.values(metrics.physicalTotals).reduce((a,b)=>a+b,0),
  physicalEpisodes:contacts.reduce((n,c)=>n+c.physicalEpisodes,0),
  longestPhysicalSeconds:Math.max(0,...contacts.map(c=>c.longestPhysicalSeconds)),
  physicalByPair:metrics.physicalTotals,margin:Object.values(metrics.totals).reduce((a,b)=>a+b,0),
  offRoad:metrics.offRoad,junctions:metrics.throughput.junctionsCleared,carHold:metrics.maxStuck,
  railHolds60:rail.holds60s,railWaitSeconds:rail.waitSeconds,railSectionSeconds:rail.sectionSeconds,railQueueCauseSeconds:rail.queueCauseSeconds,
  busHolds30:bus.heldOnRoad30s,busHolds60:bus.heldOnRoad60s,railContacts:rail.contacts,railTiles:rail.travelTiles,
  p95Ms:metrics.timingMs.p95,p99Ms:metrics.timingMs.p99,
  watched:watch.map(({x,y,physical})=>({x,y,physical}))};
 assert(Number.isInteger(row.busHolds30)&&row.busHolds30>=row.busHolds60&&row.busHolds30<=bus.held30s);
 assert(row.physicalEpisodes<=row.physical&&(row.physicalEpisodes===0)===(row.physical===0));
 totals.push(row);console.log('SEED '+JSON.stringify(row));
 for(const line of lines.filter(l=>l.startsWith('HOTSPOT ')).slice(0,6))console.log('SEED '+seed+' '+line);
 if(seed===42){
  for(const line of result.stderr.trim().split('\n').filter(Boolean))console.log('TRACE '+line);
 }
 // Queue causes must be available for every seed, not only seed 42.
 const busEpisodes=lines.filter(l=>l.startsWith('BUS EPISODE ')).map(l=>JSON.parse(l.slice(12)));
 const railEpisodes=lines.filter(l=>l.startsWith('RAIL EPISODE ')).map(l=>JSON.parse(l.slice(13)));
 assert.equal(railEpisodes.length,rail.holds60s);
 for(const hold of railEpisodes.sort((a,b)=>b.seconds-a.seconds))
  console.log('SEED '+seed+' RAIL EPISODE '+JSON.stringify(hold));
 const carEpisodes=lines.filter(l=>l.startsWith('CAR HOLD ')).map(l=>JSON.parse(l.slice(9)));
 for(const row of busEpisodes.sort((a,b)=>b.seconds-a.seconds).slice(0,20))
  console.log('SEED '+seed+' BUS EPISODE '+JSON.stringify(row));
 for(const row of carEpisodes.sort((a,b)=>b.seconds-a.seconds).slice(0,5))
  console.log('SEED '+seed+' CAR HOLD '+JSON.stringify(row));
}
const matrix={seconds,seeds,sampleSteps,railSectionSeconds,railQueueCauseSeconds,
 fixture:totals[0].city.fixture,buildingCounts:totals.map(r=>r.city.buildings),
 carTiles:totals.reduce((n,r)=>n+r.cars.travelTiles,0),
 carStoppedSeconds:totals.reduce((n,r)=>n+r.cars.stoppedSeconds,0),
 peakStoppedInLane:Math.max(...totals.map(r=>r.cars.peakStoppedInLane)),
 busTiles:totals.reduce((n,r)=>n+r.busTiles,0),railTiles:totals.reduce((n,r)=>n+r.railTiles,0),
 physical:totals.reduce((n,r)=>n+r.physical,0),
 physicalEpisodes:totals.reduce((n,r)=>n+r.physicalEpisodes,0),
 longestPhysicalSeconds:Math.max(...totals.map(r=>r.longestPhysicalSeconds)),
 margin:totals.reduce((n,r)=>n+r.margin,0),
 offRoad:totals.reduce((n,r)=>n+r.offRoad.car+r.offRoad.bus,0),
 railHolds60:totals.reduce((n,r)=>n+r.railHolds60,0),
 tramContacts:totals.reduce((n,r)=>n+Object.values(r.railContacts).reduce((a,b)=>a+b,0),0),
 junctions:totals.reduce((n,r)=>n+r.junctions,0),
 busHolds30:totals.reduce((n,r)=>n+r.busHolds30,0),
 longestCarHold:Math.max(...totals.map(r=>r.carHold)),busHolds60:totals.reduce((n,r)=>n+r.busHolds60,0),
 worstP95Ms:Math.max(...totals.map(r=>r.p95Ms))};
console.log('MATRIX '+JSON.stringify(matrix));
if(requireClear)assert(matrix.physical===0&&matrix.offRoad===0&&matrix.tramContacts===0,
 'Sampled clearance acceptance failed: '+JSON.stringify(matrix));
