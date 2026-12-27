'use strict';
// Compare archived game estimates with independently recorded stop arrivals.
// Input is a bounded local JSON file; never emit trip, platform or vehicle IDs.
// Provenance declarations are supplied by the observer, not attested by this tool.
const fs=require('node:fs');
const MAX_ROWS=100000,MAX_BYTES=16*1024*1024;
const modes=new Set(['bus','trolleybus','tram']);
const independent=new Set(['manual-door-open','operator-door-event']);
const minTime=Date.UTC(2000,0,1),maxTime=Date.UTC(2101,0,1);
const time=v=>Number.isSafeInteger(v)&&v>=minTime&&v<maxTime;
const identifier=v=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
function serviceDate(v){
  if(typeof v!=='string'||!/^[0-9]{8}$/.test(v))return false;
  const y=+v.slice(0,4),m=+v.slice(4,6),d=+v.slice(6,8),t=new Date(Date.UTC(y,m-1,d));
  return y>=2000&&y<=2100&&t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d;
}
function identity(row,operational=null,prediction=false){
  if(!row||!modes.has(row.mode)||!identifier(row.routeId)||!identifier(row.tripId)||
    !serviceDate(row.serviceDate)||!identifier(row.platformId)||!(operational?[null,0,1]:[0,1]).includes(row.directionId)||
    !Number.isSafeInteger(row.stopSequence)||row.stopSequence<0||row.stopSequence>100000)
    throw Error('Invalid or incomplete exact stop-event identity');
  if(operational){
    const t=operational.trips.get(JSON.stringify([row.routeId,row.tripId]));
    const w=t?.windows.find(w=>w.serviceDate===row.serviceDate);
    const stamp=prediction?row.fixAtMs:row.arrivalAtMs;
    if(row.mode!=='tram'||!t||!w||row.directionId!==t.directionId||row.platformId!==operational.platform.id||
       row.stopSequence!==t.target.stopSequence||row.staticSourceSha256!==operational.mapping.staticSource.sha256||
       !time(stamp)||stamp<w.firstMs-1800000||stamp>w.lastMs+7200000||
       prediction&&row.identityMethod!=='bounded-static-window-and-ordered-platform')
      throw Error('Stop event does not match the supplied bounded operational map');
    if(prediction&&(row.capturedAtMs<operational.mapping.captureStartMs||row.capturedAtMs>=operational.mapping.captureEndMs))
      throw Error('Capture outside operational map date');
  }
  return JSON.stringify([row.mode,row.routeId,row.tripId,row.serviceDate,row.directionId,row.platformId,row.stopSequence]);
}
function percentile(sorted,p){
  if(!sorted.length)return null;
  const i=(sorted.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);
}
function tally(rows){
  const errors=rows.filter(r=>r.error!==null).map(r=>r.error).sort((a,b)=>a-b);
  const abs=errors.map(Math.abs).sort((a,b)=>a-b);
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const leads=rows.filter(r=>r.error!==null).map(r=>r.lead).sort((a,b)=>a-b);
  return {observed:rows.length,matched:errors.length,coverage:rows.length?errors.length/rows.length:null,
    noExactPrediction:rows.filter(r=>r.reason==='no-exact-prediction').length,
    noCaptureInWindow:rows.filter(r=>r.reason==='no-capture-in-window').length,
    unavailable:rows.filter(r=>r.reason==='unavailable').length,
    early:errors.filter(e=>e<0).length,onTime:errors.filter(e=>e===0).length,late:errors.filter(e=>e>0).length,
    meanSignedErrorSeconds:errors.length?sum(errors)/errors.length:null,
    meanAbsoluteErrorSeconds:abs.length?sum(abs)/abs.length:null,
    medianAbsoluteErrorSeconds:percentile(abs,.5),p90AbsoluteErrorSeconds:percentile(abs,.9),
    medianCaptureLeadSeconds:percentile(leads,.5)};
}
function audit(input,{minLeadSeconds=60,maxLeadSeconds=300}={}){
  if(!input||![1,2].includes(input.schemaVersion)||input.predictionSource!=='sofia-game-live-eta'||
     !independent.has(input.observationMethod)||input.observationsIndependentOfVehicleFeed!==true||
     !Array.isArray(input.predictions)||!Array.isArray(input.observations)||
     input.predictions.length>MAX_ROWS||input.observations.length>MAX_ROWS)
    throw Error('Expected bounded prediction and independently recorded arrival input');
  if(!Number.isSafeInteger(minLeadSeconds)||!Number.isSafeInteger(maxLeadSeconds)||
     minLeadSeconds<1||maxLeadSeconds<minLeadSeconds||maxLeadSeconds>1800)
    throw Error('Invalid pre-arrival capture window');
  // V2 retains null official direction rather than inventing a value. Its
  // exact route/trip/date/platform/sequence must be grounded in the same
  // supplied archive mapping for *both* observer and predictor.
  const operational=input.schemaVersion===2?require('./capture-tram-journey').prepare(
    input.journeyMapping,(lat,lon)=>({x:48+(lon-23.3280)*111320*Math.cos(42.6930*Math.PI/180)/25,
                                   y:48-(lat-42.6930)*111320/25})):null;
  const predictions=new Map(),observations=new Map();
  let duplicatePredictions=0,duplicateObservations=0;
  for(const row of input.predictions){
    const key=identity(row,operational,true);
    if(!time(row.capturedAtMs)||!['estimated','unknown','stale','held','stopped','no-progress'].includes(row.status))
      throw Error('Invalid prediction timing or status');
    if(row.status==='estimated'){
      if(!time(row.fixAtMs)||row.fixAtMs>row.capturedAtMs||
         row.capturedAtMs-row.fixAtMs>90000||
         !Number.isSafeInteger(row.seconds)||row.seconds<0||row.seconds>3600)
        throw Error('Invalid estimated prediction freshness or seconds');
    }else if(row.seconds!=null)throw Error('Unavailable prediction cannot contain forecast seconds');
    const capture={capturedAtMs:row.capturedAtMs,fixAtMs:row.fixAtMs??null,status:row.status,seconds:row.seconds??null};
    const byTime=predictions.get(key)??new Map();
    if(byTime.has(row.capturedAtMs)){
      if(JSON.stringify(byTime.get(row.capturedAtMs))!==JSON.stringify(capture))throw Error('Conflicting duplicate prediction capture');
      duplicatePredictions++;continue;
    }
    byTime.set(row.capturedAtMs,capture);predictions.set(key,byTime);
  }
  for(const row of input.observations){
    const key=identity(row,operational,false);
    if(!time(row.arrivalAtMs)||!time(row.recordedAtMs)||row.recordedAtMs<row.arrivalAtMs||
       row.recordedAtMs-row.arrivalAtMs>120000)
      throw Error('Invalid independent arrival timing');
    const value={mode:row.mode,arrivalAtMs:row.arrivalAtMs,recordedAtMs:row.recordedAtMs};
    if(observations.has(key)){
      if(JSON.stringify(observations.get(key))!==JSON.stringify(value))throw Error('Conflicting duplicate independent arrival');
      duplicateObservations++;continue;
    }
    observations.set(key,value);
  }
  const rows=[];
  for(const [key,event] of observations){
    const byTime=predictions.get(key);
    let selected=null;
    for(const prediction of byTime?.values()??[]){
      const lead=event.arrivalAtMs-prediction.capturedAtMs;
      if(lead<minLeadSeconds*1000||lead>maxLeadSeconds*1000)continue;
      if(!selected||prediction.capturedAtMs>selected.capturedAtMs)selected=prediction;
    }
    // Choose the latest capture in a fixed lead-time window, irrespective
    // of error/status. Never cherry-pick an older forecast when latest is unknown.
    const unavailable=!selected||selected.status!=='estimated';
    const reason=!byTime?'no-exact-prediction':!selected?'no-capture-in-window':unavailable?'unavailable':null;
    const error=unavailable?null:(selected.capturedAtMs-event.arrivalAtMs)/1000+selected.seconds;
    rows.push({mode:event.mode,reason,error,lead:selected?(event.arrivalAtMs-selected.capturedAtMs)/1000:null});
  }
  return {schemaVersion:input.schemaVersion,observationMethod:input.observationMethod,
    provenance:'declared by input; independent collection not authenticated by this tool',
    forecastWindowSeconds:[minLeadSeconds,maxLeadSeconds],errorSign:'predicted minus observed; negative is early',
    predictionRows:input.predictions.length,duplicatePredictions,duplicateObservations,
    overall:tally(rows),byMode:Object.fromEntries([...modes].map(mode=>[mode,tally(rows.filter(r=>r.mode===mode))]))};
}
module.exports={audit};
if(require.main===module){
  if(process.argv.length!==3)throw Error('Usage: node tools/audit-observed-arrivals.js observations.json');
  const file=process.argv[2],stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('Expected regular arrival input file up to 16 MiB');
  const data=fs.readFileSync(file,'utf8');
  if(Buffer.byteLength(data)>MAX_BYTES)throw Error('Arrival input exceeds 16 MiB');
  let input;
  try{input=JSON.parse(data);}catch{throw Error('Invalid arrival input JSON');}
  console.log(JSON.stringify(audit(input),null,2));
}
