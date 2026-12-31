'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const api=require('./capture-tram-journey');
const strict=require('./capture-tram-eta');
const start=Date.UTC(2026,11,26,22),now=start+11*3600000;
const A={platformId:'A',stopSequence:2,name:'A',lat:1,lon:2,arrivalOffsetMs:10*3600000,departureOffsetMs:10*3600000};
const P={platformId:'P',stopSequence:7,name:'Target',lat:2,lon:2,arrivalOffsetMs:11*3600000,departureOffsetMs:11*3600000};
const B={platformId:'B',stopSequence:9,name:'B',lat:3,lon:2,arrivalOffsetMs:12*3600000,departureOffsetMs:12*3600000};
const trip={routeId:'TM1',tripId:'TRIP',directionId:null,stops:[A,P,B],targetIndex:1,
 windows:[{serviceDate:'20261227',firstMs:start+A.arrivalOffsetMs,lastMs:start+B.departureOffsetMs},
 {serviceDate:'20261226',firstMs:start-86400000+A.arrivalOffsetMs,lastMs:start-86400000+B.departureOffsetMs}]};
const map={schemaVersion:2,staticSource:{sha256:'a'.repeat(64)},captureDate:'20261227',
 captureStartMs:start,captureEndMs:start+86400000,earlyToleranceMs:1800000,lateToleranceMs:7200000,
 platform:{id:'P',name:P.name,lat:P.lat,lon:P.lon},trips:[trip]};
const project=(lat,lon)=>({x:lat,y:lon}),prep=api.prepare(map,project);
const marker={n:'Target',x:2,y:2,s:2},a={n:'A',x:1,y:2,s:1},b={n:'B',x:3,y:2,s:3};
const approach={along:2,qaTargets:[{here:marker,dir:1,serviceStart:0,serviceEnd:4,pathStops:[a,marker,b]}]};
const row={kind:'tram',source:'live',lineKnown:true,routeId:'TM1',tripId:'TRIP',observedAt:now-1000,qaScheduleRelationship:0,id:'PRIVATE-ID'};
const result=api.resolve(prep,row,approach,marker,73,now).prediction;
assert.equal(result.seconds,73);assert.equal(result.directionId,null);assert.equal(result.stopSequence,7);
assert.equal(result.serviceDate,'20261227');assert.ok(!JSON.stringify(result).includes('PRIVATE-ID'));
assert.equal(api.resolve(prep,{...row,qaScheduleRelationship:1},approach,marker,73,now).omitted,'unverified-scheduled-trip');
assert.equal(api.resolve(prep,{...row,qaScheduleRelationship:undefined},approach,marker,73,now).omitted,'unverified-scheduled-trip');
assert.equal(api.resolve(prep,{...row,tripId:'other'},approach,marker,73,now).omitted,'no-exact-static-trip');
assert.equal(api.resolve(prep,{...row,startDate:'20261226'},approach,marker,73,now).omitted,'ambiguous-or-unavailable-service-window');
assert.equal(api.resolve(prep,{...row,stopSequence:9},approach,marker,73,now).omitted,'inconsistent-current-stop');
assert.equal(api.resolve(prep,{...row,at:'B'},approach,marker,73,now).omitted,'ambiguous-or-passed-current-stop');
const duplicate=api.capture(map,project,()=>{globalThis.__sofiaArrivalQa(row,approach,marker,73);
 globalThis.__sofiaArrivalQa({...row,id:'DIFFERENT'},approach,marker,73);return {stop:marker};},()=>now);
assert.equal(duplicate.predictions.length,0);
assert.equal(duplicate.omitted['conflicting-journey-capture'],1);
const duplicateRaw=api.capture(map,project,()=>{globalThis.__sofiaArrivalQa(row,approach,marker,73);return {stop:marker};},()=>now,[row,{...row,id:'OTHER'}]);
assert.equal(duplicateRaw.predictions.length,0);
assert.equal(duplicateRaw.omitted['ambiguous-live-trip'],1);
const reverse={...approach,qaTargets:[{...approach.qaTargets[0],dir:-1}]};
assert.equal(api.resolve(prep,row,reverse,marker,73,now).omitted,'unverified-ordered-target');
const geometry={...approach,qaTargets:[{...approach.qaTargets[0],pathStops:[{...a,x:1.2},marker,b]}]};
assert.equal(api.resolve(prep,row,geometry,marker,73,now).omitted,'unverified-ordered-target');
assert.equal(api.resolve(prep,{...row,source:'stale'},approach,marker,73,now).prediction.status,'stale');
assert.equal(api.resolve(prep,{...row,stopped:true},approach,marker,73,now).prediction.status,'stopped');
assert.throws(()=>api.prepare({...map,trips:[trip,trip]},project),/Duplicate/);
assert.throws(()=>api.prepare({...map,trips:[{...trip,stops:[A,P,{...B,platformId:'P'}]}]},project),/ambiguous/);
// Real game ETA through the existing guarded measurement hook. The live row
// intentionally lacks date/direction/sequence, while the independent static
// identity is a synthetic ordered platform on an actual fitted game route.
const root=path.join(__dirname,'../game/js');
const names=['util','data','geo','tramroutes','transit-calendar-data','transit-routes-data','roads','streets','trams','live'];
const source=names.map(n=>{const s=fs.readFileSync(path.join(root,n+'.js'),'utf8');
 return n==='trams'?strict.instrumentTrams(s).replace('    routes,','    __pointAt:pointAt, routes,'):n==='live'?api.instrumentLive(s):s;}).join('\n');
const helper=fs.readFileSync(path.join(__dirname,'capture-tram-journey.js'),'utf8');
const observed=vm.runInNewContext(helper+'\n'+source+'\n'+`
 Date.now=()=>stamp;Trams.fit(0,GRID);let verified=null;
 for(const station of TRAM_STOPS){
  if(verified)break;
  for(const route of Trams.routes.filter(r=>station.nums.includes(r.num))){
   if(verified)break;
   for(const p of route.paths){
    if(verified)break;
    const target=p.stops.find(s=>s.n===station.n&&Math.hypot(s.x-station.x,s.y-station.y)<.06);
    if(!target)continue;
    for(const dir of [1,-1]){
     const ordered=[...p.stops].sort((a,b)=>(a.s-b.s)*dir);const i=ordered.indexOf(target);
     if(i<=0||i>=ordered.length-1)continue;
     const s=(target.markerS??target.s)-dir*2;if(s<0||s>p.len)continue;
     const pose=Trams.__pointAt(p,s,dir);
     const bearing=(Math.atan2(pose.dx*dir,-pose.dy*dir)*180/Math.PI+360)%360;
     SofiaLive.frameRows=[{kind:'tram',source:'live',lineKnown:true,id:'synthetic-fixture-vehicle',num:route.num,routeId:route.id,
       tripId:'SYNT',qaScheduleRelationship:0,x:pose.x,y:pose.y,dx:pose.dx*dir,dy:pose.dy*dir,etaBearing:bearing,bearing,speed:5,etaSpeed:5,
       observedAt:stamp-1000,validUntil:stamp+89000,stopped:false,matchUncertainty:0}];
     const geo=tileToGeo(station.x,station.y),midnight=stamp-11*3600000;
     const stops=[ordered[i-1],target,ordered[i+1]].map((q,j)=>({platformId:['PRE','P','NEXT'][j],stopSequence:[2,7,9][j],name:q.n,...tileToGeo(q.x,q.y),
         arrivalOffsetMs:(10+j)*3600000,departureOffsetMs:(10+j)*3600000}));
     const map={schemaVersion:2,staticSource:{sha256:'a'.repeat(64)},captureDate:'20261227',captureStartMs:midnight,captureEndMs:midnight+86400000,
       earlyToleranceMs:1800000,lateToleranceMs:7200000,platform:{id:'P',name:station.n,...geo},
       trips:[{routeId:route.id,tripId:'SYNT',directionId:null,stops,targetIndex:1,
         windows:[{serviceDate:'20261227',firstMs:midnight+10*3600000,lastMs:midnight+12*3600000}]}]};
     const result=SofiaJourneyCapture.capture(map,geoToTile,Trams.nextAt,()=>stamp);
     const captured=result.predictions.find(x=>x.status==='estimated');
     if(!captured)continue;
     const ui=Trams.nextAt(station.x,station.y,.08).eta.find(x=>x.live&&Number.isFinite(x.seconds));
     if(!ui)continue;
     verified={result,captured,displaySeconds:ui.seconds};break;
    }
   }
  }
 }
 if(!verified)throw Error('No exact ordered synthetic game ETA could be captured');
 verified;
`,{window:{},document:{},Uint8Array,TextDecoder,stamp:now});
assert.equal(observed.captured.seconds,observed.displaySeconds);
assert.equal(observed.captured.stopSequence,7);
assert.equal(observed.captured.directionId,null);
assert.ok(!JSON.stringify(observed.result).includes('synthetic-fixture-vehicle'));
console.log('Real pre-group game ETA matches operational identity fixture:',observed.displaySeconds,'seconds');
