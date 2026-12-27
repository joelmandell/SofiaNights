'use strict';
// QA-only identity variant for a static archive with missing official direction.
// Unique operational windows and ordered exact neighbor geometry are additional
// evidence, not an operator attestation or independent arrival measurement.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SofiaJourneyCapture=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  const DAY=86400000,EARLY=1800000,LATE=7200000;
  const time=v=>Number.isSafeInteger(v)&&v>=Date.UTC(2000,0,1)&&v<Date.UTC(2101,0,1);
  const id=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
  function day(v){
    if(typeof v!=='string'||!/^\d{8}$/.test(v))return null;
    const a=Date.UTC(+v.slice(0,4),+v.slice(4,6)-1,+v.slice(6,8));
    return time(a)&&new Date(a).toISOString().slice(0,10).replace(/-/g,'')===v?a:null;
  }
  const key=(a,b)=>JSON.stringify([a,b]);
  const normal=s=>typeof s==='string'?s.trim().toUpperCase():null;
  function location(row,project){
    if(!row||!id(row.name)||!Number.isFinite(row.lat)||!Number.isFinite(row.lon))
      throw Error('Invalid static station geometry');
    const p=project(row.lat,row.lon);
    if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))throw Error('Invalid projected station');
    return {...row,x:p.x,y:p.y};
  }
  function prepare(mapping,project){
    if(!mapping||mapping.schemaVersion!==2||!mapping.staticSource||
       !/^[a-f0-9]{64}$/i.test(mapping.staticSource.sha256??'')||day(mapping.captureDate)===null||
       !time(mapping.captureStartMs)||!time(mapping.captureEndMs)||mapping.captureEndMs-mapping.captureStartMs!==DAY||
       mapping.earlyToleranceMs!==EARLY||mapping.lateToleranceMs!==LATE||
       !id(mapping.platform?.id)||!Array.isArray(mapping.trips)||!mapping.trips.length||mapping.trips.length>50000)
      throw Error('Expected bounded operational trip map');
    const platform=location(mapping.platform,project);
    if(platform.x<0||platform.x>=96||platform.y<0||platform.y>=96)throw Error('Platform outside board');
    const anchor=day(mapping.captureDate),trips=new Map();
    let totalStops=0;
    for(const t of mapping.trips){
      if(!id(t.routeId)||!id(t.tripId)||![null,0,1].includes(t.directionId)||
         !Array.isArray(t.stops)||t.stops.length<3||t.stops.length>2000||
         !Array.isArray(t.windows)||!t.windows.length||t.windows.length>5||
         !Number.isInteger(t.targetIndex)||t.targetIndex<=0||t.targetIndex>=t.stops.length-1)
        throw Error('Invalid operational trip');
      const stops=t.stops.map(s=>location(s,project));
      totalStops+=stops.length;
      if(totalStops>2000000)throw Error('Operational stop count exceeds bound');
      for(let i=0;i<stops.length;i++){
        const s=stops[i];
        if(!id(s.platformId)||!Number.isSafeInteger(s.stopSequence)||s.stopSequence<0||s.stopSequence>100000||
           !Number.isSafeInteger(s.arrivalOffsetMs)||!Number.isSafeInteger(s.departureOffsetMs)||
           s.arrivalOffsetMs<0||s.departureOffsetMs<s.arrivalOffsetMs||s.departureOffsetMs>=2*DAY||
           i>0&&(s.stopSequence<=stops[i-1].stopSequence||s.arrivalOffsetMs<stops[i-1].departureOffsetMs))
          throw Error('Invalid ordered trip stops');
      }
      const target=stops[t.targetIndex];
      if(stops.filter(s=>s.platformId===platform.id).length!==1||
         target.platformId!==platform.id||!matches({n:target.name,x:target.x,y:target.y},platform))
        throw Error('Invalid or ambiguous target');
      const dates=new Set();
      for(const w of t.windows){
        const date=day(w.serviceDate);
        if(date===null||dates.has(date)||Math.abs(date-anchor)>2*DAY||
           !time(w.firstMs)||!time(w.lastMs)||w.lastMs<w.firstMs||w.lastMs-w.firstMs>=2*DAY||
           w.lastMs-w.firstMs!==stops.at(-1).departureOffsetMs-stops[0].arrivalOffsetMs||
           w.firstMs-stops[0].arrivalOffsetMs!==mapping.captureStartMs+date-anchor)
          throw Error('Invalid dated schedule window');
        dates.add(date);
      }
      const k=key(t.routeId,t.tripId);
      if(trips.has(k))throw Error('Duplicate operational route/trip');
      trips.set(k,{...t,stops,target});
    }
    return {mapping,platform,trips};
  }
  function matches(marker,stop){
    return marker&&normal(marker.n)===normal(stop.name)&&Number.isFinite(marker.x)&&Number.isFinite(marker.y)&&
      Math.hypot(marker.x-stop.x,marker.y-stop.y)<=.08;
  }
  function ordered(t,sample){
    if(!sample||![1,-1].includes(sample.dir)||!Array.isArray(sample.pathStops)||sample.pathStops.length<3||
       sample.pathStops.length>2000||!matches(sample.here,t.target)||
       !Number.isFinite(sample.here?.s)||sample.here.s<sample.serviceStart-1e-8||sample.here.s>sample.serviceEnd+1e-8)
      return false;
    const stops=[...sample.pathStops].sort((a,b)=>(a.s-b.s)*sample.dir);
    if(stops.some(s=>!Number.isFinite(s.s))||stops.some((s,i)=>i>0&&s.s===stops[i-1].s))return false;
    const hits=stops.map((s,i)=>matches(s,t.target)?i:-1).filter(i=>i>=0);
    if(hits.length!==1||hits[0]<=0||hits[0]>=stops.length-1)return false;
    const i=hits[0],prev=t.stops[t.targetIndex-1],next=t.stops[t.targetIndex+1];
    // Both adjacent directional platforms must be uniquely grounded.
    if(!matches(stops[i-1],prev)||!matches(stops[i+1],next))return false;
    return stops.filter(s=>matches(s,prev)).length===1&&stops.filter(s=>matches(s,next)).length===1;
  }
  function instrumentLive(source){
    const before='startTime:PB.str(trip,2),directionId:direction===0||direction===1?direction:null};';
    if(source.split(before).length!==2)throw Error('Live scheduled identity marker changed');
    return source.replace(before,()=>before.replace('directionId:', 'qaScheduleRelationship:trip?.[4]?PB.integer(trip,4):0,directionId:'));
  }
  function resolve(prep,row,approach,marker,seconds,capturedAtMs){
    const map=prep.mapping;
    if(row?.kind!=='tram'||!['live','stale'].includes(row.source)||!row.lineKnown||
       !id(row.routeId)||!id(row.tripId)||!time(row.observedAt)||!time(capturedAtMs)||
       row.observedAt>capturedAtMs||capturedAtMs<map.captureStartMs||capturedAtMs>=map.captureEndMs)
      return {omitted:'invalid-operational-observation'};
    if(row.qaScheduleRelationship!==0)return {omitted:'unverified-scheduled-trip'};
    const trip=prep.trips.get(key(row.routeId,row.tripId));
    if(!trip)return {omitted:'no-exact-static-trip'};
    const candidates=trip.windows.filter(w=>row.observedAt>=w.firstMs-EARLY&&row.observedAt<=w.lastMs+LATE&&
      (row.startDate==null||w.serviceDate===row.startDate));
    if(candidates.length!==1)return {omitted:'ambiguous-or-unavailable-service-window'};
    if(row.directionId!=null&&![0,1].includes(row.directionId)||
       trip.directionId!=null&&row.directionId!=null&&row.directionId!==trip.directionId)
      return {omitted:'inconsistent-direction'};
    if(row.stopSequence!=null){
      const current=trip.stops.find(s=>s.stopSequence===row.stopSequence);
      if(!current||current.stopSequence>trip.target.stopSequence||
         row.at!=null&&row.at!==current.platformId)return {omitted:'inconsistent-current-stop'};
    }else if(row.at!=null){
      const hits=trip.stops.filter(s=>s.platformId===row.at);
      if(hits.length!==1||hits[0].stopSequence>trip.target.stopSequence)
        return {omitted:'ambiguous-or-passed-current-stop'};
    }
    if(!matches(marker,prep.platform)||!approach||!Array.isArray(approach.qaTargets)||
       !approach.qaTargets.length||!approach.qaTargets.every(sample=>ordered(trip,sample)))
      return {omitted:'unverified-ordered-target'};
    const age=capturedAtMs-row.observedAt;
    let status='unknown',value=null;
    if(row.source==='stale'||age>90000)status='stale';
    else if(row.transitionBlocked)status='held';
    else if(row.stopped)status='stopped';
    else if(row.noProgress)status='no-progress';
    else if(approach.along>=0&&Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=3600){
      status='estimated';value=seconds;
    }
    return {prediction:{mode:'tram',routeId:row.routeId,tripId:row.tripId,serviceDate:candidates[0].serviceDate,
      directionId:trip.directionId,platformId:prep.platform.id,stopSequence:trip.target.stopSequence,
      capturedAtMs,fixAtMs:row.observedAt,status,seconds:value,
      identityMethod:'bounded-static-window-and-ordered-platform',staticSourceSha256:map.staticSource.sha256}};
  }
  function capture(mapping,project,nextAt,now=()=>Date.now(),rawRows=null){
    const prep=prepare(mapping,project),capturedAtMs=now(),predictions=new Map(),conflicts=new Set(),omitted={};
    const skip=r=>{omitted[r]=(omitted[r]??0)+1;};
    if(typeof globalThis.__sofiaArrivalQa==='function')throw Error('Capture already running');
    const duplicateTrips=new Set(),knownTrips=new Set();
    if(rawRows!==null){
      if(!Array.isArray(rawRows)||rawRows.length>10000)throw Error('Invalid bounded raw journey inventory');
      for(const row of rawRows){
        if(!id(row?.routeId)||!id(row?.tripId)||!time(row.observedAt)||capturedAtMs-row.observedAt>90000)continue;
        const k=key(row.routeId,row.tripId);
        if(knownTrips.has(k))duplicateTrips.add(k);else knownTrips.add(k);
      }
    }
    let count=0;
    try{
      globalThis.__sofiaArrivalQa=(...args)=>{
        if(++count>10000)throw Error('Capture exceeds sample limit');
        if(duplicateTrips.has(key(args[0]?.routeId,args[0]?.tripId))){skip('ambiguous-live-trip');return;}
        const result=resolve(prep,...args,capturedAtMs);
        if(!result.prediction){skip(result.omitted);return;}
        const p=result.prediction,k=JSON.stringify([p.routeId,p.tripId,p.serviceDate,p.platformId,p.stopSequence]);
        if(conflicts.has(k)){skip('conflicting-journey-capture');return;}
        if(predictions.has(k)){
          predictions.delete(k);conflicts.add(k);skip('conflicting-journey-capture');return;
        }
        predictions.set(k,p);
      };
      const card=nextAt(prep.platform.x,prep.platform.y,.08);
      if(!card||!matches(card.stop,prep.platform))return {capturedAtMs,predictions:[],omitted:{'marker-platform-mismatch':1}};
      return {capturedAtMs,predictions:[...predictions.values()],omitted};
    }finally{delete globalThis.__sofiaArrivalQa;}
  }
  return {instrumentLive,prepare,resolve,capture};
});

if(typeof require==='function'&&typeof module==='object'&&require.main===module){
  if(process.argv.length!==4||process.argv[2]!=='--instrument-live')throw Error('Usage: node tools/capture-tram-journey.js --instrument-live game/js/live.js');
  const fs=require('node:fs'),path=process.argv[3],stat=fs.statSync(path);
  if(!stat.isFile()||stat.size>1024*1024)throw Error('Expected bounded live source');
  process.stdout.write(module.exports.instrumentLive(fs.readFileSync(path,'utf8')));
}
