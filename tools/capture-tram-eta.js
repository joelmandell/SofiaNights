'use strict';
// Local QA helper only: never included in the shipped game. Raw audit rows
// contain service identities, but no vehicle IDs or individual positions.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SofiaArrivalCapture=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  const time=v=>Number.isSafeInteger(v)&&v>=Date.UTC(2000,0,1)&&v<Date.UTC(2101,0,1);
  const id=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
  const seq=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000;
  function day(v){
    if(typeof v!=='string'||!/^\d{8}$/.test(v))return false;
    const y=+v.slice(0,4),m=+v.slice(4,6),d=+v.slice(6,8),t=new Date(Date.UTC(y,m-1,d));
    return y>=2000&&y<=2100&&t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d;
  }
  const normalized=s=>typeof s==='string'?s.trim().toUpperCase():null;
  const key=(route,trip,serviceDate,direction)=>JSON.stringify([route,trip,serviceDate,direction]);
  function instrumentTrams(source){
    // Guard exact production markers: if ETA logic changes, fail rather
    // than silently collecting incomplete or separately calculated rows.
    function replaceOnce(before,after){
      if(source.split(before).length!==2)throw Error('Tram ETA capture source marker changed');
      source=source.replace(before,()=>after);
    }
    const match='matches.push({along,stops,d:car.d,dot:car.dot,nextStop,path,dir});';
    replaceOnce(match,'matches.push({along,stops,d:car.d,dot:car.dot,nextStop,path,dir,qaHere:here});');
    const end='if(matches.some(m=>m.nextStop!==first.nextStop))first.nextStop=null;\n    return first;';
    replaceOnce(end,'if(matches.some(m=>m.nextStop!==first.nextStop))first.nextStop=null;\n    first.qaTargets=matches.map(m=>({here:m.qaHere,dir:m.dir,serviceStart:m.path.serviceStart??m.path.startS??0,serviceEnd:m.path.endS??m.path.len,pathStops:m.path.stops.map(q=>({n:q.n,x:q.x,y:q.y,s:q.s}))}));\n    return first;');
    const push="eta.push({num:tr.num,upperSeconds,nextStop:tr.source==='live'&&Number.isFinite(seconds)?approach.nextStop:null,seconds,live:tr.source==='live',";
    replaceOnce(push,"if(typeof globalThis.__sofiaArrivalQa==='function')globalThis.__sofiaArrivalQa(tr,approach,best.stop,seconds);\n        "+push);
    return source;
  }
  function prepare(mapping,project){
    if(!mapping||mapping.schemaVersion!==1||!mapping.staticSource||
       !/^[a-f0-9]{64}$/i.test(mapping.staticSource.sha256??'')||!day(mapping.serviceDate)||
       !mapping.platform||!id(mapping.platform.id)||!id(mapping.platform.name)||
       !Number.isFinite(mapping.platform.lat)||!Number.isFinite(mapping.platform.lon)||
       !Array.isArray(mapping.trips)||mapping.trips.length>50000)
      throw Error('Expected dated platform and bounded authoritative trip mapping');
    const xy=project(mapping.platform.lat,mapping.platform.lon);
    if(!Number.isFinite(xy?.x)||!Number.isFinite(xy?.y)||xy.x<0||xy.x>=96||xy.y<0||xy.y>=96)
      throw Error('Selected platform is outside the in-board QA region');
    const trips=new Map(),platform={...mapping.platform,x:xy.x,y:xy.y};
    let totalStops=0;
    for(const trip of mapping.trips){
      if(!id(trip?.routeId)||!id(trip?.tripId)||![0,1].includes(trip.directionId)||
         !Array.isArray(trip.stops)||!trip.stops.length||trip.stops.length>2000)
        throw Error('Invalid static trip or stop order');
      totalStops+=trip.stops.length;
      if(totalStops>2000000)throw Error('Static stop order exceeds limit');
      let last=-1,hasTarget=false;
      for(const stop of trip.stops){
        if(!seq(stop?.stopSequence)||stop.stopSequence<=last||!id(stop.platformId))
          throw Error('Invalid or ambiguous static stop sequence');
        last=stop.stopSequence;
        if(stop.platformId===platform.id)hasTarget=true;
      }
      if(!hasTarget)throw Error('Static trip does not serve the selected platform');
      const k=key(trip.routeId,trip.tripId,mapping.serviceDate,trip.directionId);
      if(trips.has(k))throw Error('Duplicate static journey');
      trips.set(k,trip);
    }
    return {platform,serviceDate:mapping.serviceDate,trips,staticSha256:mapping.staticSource.sha256};
  }
  function matchesPlatform(marker,p){
    return marker&&normalized(marker.n)===normalized(p.name)&&
      Number.isFinite(marker.x)&&Number.isFinite(marker.y)&&Math.hypot(marker.x-p.x,marker.y-p.y)<=.08;
  }
  function resolve(prepared,row,approach,marker,seconds,capturedAtMs){
    if(row?.kind!=='tram'||!['live','stale'].includes(row.source))return {omitted:'not-live-tram'};
    if(!row.lineKnown||!id(row.routeId)||!id(row.tripId)||!day(row.startDate)||
       ![0,1].includes(row.directionId)||!seq(row.stopSequence)||!time(capturedAtMs))return {omitted:'missing-exact-journey'};
    if(row.startDate!==prepared.serviceDate)return {omitted:'outside-service-date'};
    const trip=prepared.trips.get(key(row.routeId,row.tripId,row.startDate,row.directionId));
    if(!trip)return {omitted:'no-exact-static-trip'};
    if(!matchesPlatform(marker,prepared.platform))return {omitted:'marker-platform-mismatch'};
    const current=trip.stops.find(s=>s.stopSequence===row.stopSequence);
    if(!current||row.at!=null&&row.at!==current.platformId)return {omitted:'inconsistent-current-stop'};
    // The reported sequence is a lower bound of remaining stop events,
    // never the ETA target. Repeated platform visits still ahead cannot
    // be chosen by name, distance, current vehicle ID or wire order.
    const targets=trip.stops.filter(s=>s.platformId===prepared.platform.id&&s.stopSequence>=row.stopSequence);
    if(targets.length!==1)return {omitted:targets.length?'ambiguous-repeated-platform':'platform-already-passed'};
    if(approach&&(!Array.isArray(approach.qaTargets)||!approach.qaTargets.length||
       approach.qaTargets.some(t=>!matchesPlatform(t.here,prepared.platform)||
        !Number.isFinite(t.here?.s)||t.here.s<t.serviceStart-1e-8||t.here.s>t.serviceEnd+1e-8)))
      return {omitted:'ambiguous-game-target'};
    const fix=time(row.observedAt)&&row.observedAt<=capturedAtMs?row.observedAt:null;
    const valid=fix!==null&&capturedAtMs-fix<=90000;
    let status='unknown',value=null;
    if(row.source==='stale'||fix!==null&&!valid)status='stale';
    else if(row.transitionBlocked)status='held';
    else if(row.stopped)status='stopped';
    else if(row.noProgress)status='no-progress';
    else if(valid&&approach&&approach.along>=0&&Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=3600){
      status='estimated';value=seconds;
    }
    return {prediction:{mode:'tram',routeId:row.routeId,tripId:row.tripId,serviceDate:row.startDate,
      directionId:row.directionId,platformId:prepared.platform.id,stopSequence:targets[0].stopSequence,
      capturedAtMs,fixAtMs:fix,status,seconds:value}};
  }
  function collect(prepared,samples,capturedAtMs){
    if(!Array.isArray(samples)||samples.length>10000||!time(capturedAtMs))throw Error('Invalid bounded capture');
    const rows=new Map(),omitted={},conflicts=new Set();
    function skip(reason){omitted[reason]=(omitted[reason]??0)+1;}
    for(const sample of samples){
      const result=resolve(prepared,...sample,capturedAtMs);
      if(!result.prediction){skip(result.omitted);continue;}
      const p=result.prediction,k=JSON.stringify([p.routeId,p.tripId,p.serviceDate,p.directionId,p.platformId,p.stopSequence]);
      if(conflicts.has(k)){skip('conflicting-journey-capture');continue;}
      const prior=rows.get(k);
      if(prior&&JSON.stringify(prior)!==JSON.stringify(p)){
        rows.delete(k);conflicts.add(k);skip('conflicting-journey-capture');continue;
      }
      rows.set(k,p);
    }
    return {predictions:[...rows.values()],omitted};
  }
  function capture(mapping,project,nextAt,now=()=>Date.now()){
    const prep=prepare(mapping,project),samples=[],capturedAtMs=now();
    if(typeof globalThis.__sofiaArrivalQa==='function')throw Error('Capture already running');
    try{
      globalThis.__sofiaArrivalQa=(...args)=>{
        if(samples.length>=10000)throw Error('Capture exceeds sample limit');
        samples.push(args);
      };
      // Only select the exact in-board platform; never a nearby station.
      // All predicted seconds originate in the game ETA function.
      const card=nextAt(prep.platform.x,prep.platform.y,.08);
      if(!card||!matchesPlatform(card.stop,prep.platform))
        return {capturedAtMs,predictions:[],omitted:{'marker-platform-mismatch':1}};
      const result=collect(prep,samples,capturedAtMs);
      return {capturedAtMs,...result};
    }finally{delete globalThis.__sofiaArrivalQa;}
  }
  return {instrumentTrams,prepare,resolve,collect,capture};
});
if(typeof require==='function'&&typeof module==='object'&&require.main===module){
  if(process.argv.length!==4||process.argv[2]!=='--instrument')throw Error('Usage: node tools/capture-tram-eta.js --instrument game/js/trams.js');
  const fs=require('node:fs'),path=process.argv[3],stat=fs.statSync(path);
  if(!stat.isFile()||stat.size>1024*1024)throw Error('Expected bounded tram source');
  process.stdout.write(module.exports.instrumentTrams(fs.readFileSync(path,'utf8')));
}
