'use strict';
// node tools/audit-archived-transit.js 2026-11-02.jsonl
// Stanislav Suslov, https://zenodo.org/records/25096648, sofia-rt zip.
// CGM Sofia vehicle positions via urbandata.sofia.bg, CC BY 4.0.
// Re-encode just the retained fields, then use the game's parser and matcher.
// Snapshot time is the collector's clock. Original feed headers are unavailable.
// No location, vehicle ID, trip ID or individual trace in the output.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),readline=require('node:readline');
const {audit}=require('./audit-live-transit');
const expected='025c7a0ed02e1d5902f421ab6274ebf6caae22ccead1ee5eca6bb45458a4f98f';
const from=Date.parse('2026-11-02T07:00:00+02:00')/1000;
const until=from+12*3600;
const vi=n=>{
  if(!Number.isSafeInteger(n)||n<0)throw Error('invalid unsigned value');
  const bytes=[];
  while(n>=128){bytes.push(n%128+128);n=Math.floor(n/128);}
  return [...bytes,n];
};
const field=(f,bytes)=>[f*8+2,...vi(bytes.length),...bytes];
const str=(f,s)=>s==null?[]:field(f,Buffer.from(s));
const uint=(f,n)=>n==null?[]:[f*8,...vi(n)];
function float(f,x){
  if(x==null)return [];
  if(!Number.isFinite(x))throw Error('bad position');
  const buf=Buffer.alloc(4);
  buf.writeFloatLE(x);
  return [f*8+5,...buf];
}
function entity(row){
  // This day has no platform confirmations, direction or stop sequence.
  if(row.current_status!=='IN_TRANSIT_TO'||row.schedule_relationship!=='SCHEDULED')
    throw Error('unhandled status');
  const trip=[...str(1,row.trip_id),...str(5,row.route_id)];
  const pos=[...float(1,row.lat),...float(2,row.lon),...float(3,row.bearing),...float(5,row.speed_ms)];
  const vehicle=[...field(1,trip),...field(2,pos),...uint(4,2),...uint(5,row.vehicle_ts),...str(7,row.stop_id),...field(8,str(1,row.vehicle_id))];
  return field(2,field(4,vehicle));
}
function median(values){
  values.sort((a,b)=>a-b);
  const mid=Math.floor(values.length/2);
  if(!values.length)throw Error('no speed observations');
  return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
}
async function replay(file){
  const checksum=crypto.createHash('sha256');
  const stream=fs.createReadStream(file);
  stream.on('data',data=>checksum.update(data));
  const records=readline.createInterface({input:stream,crlfDelay:Infinity});
  const previous=new Map(),samples=new Map(),rawErrors=[],convertedErrors=[];
  let daytime=0;
  for await(const line of records){
    const row=JSON.parse(line),t=row.snapshot_ts;
    if(t<from||t>=until)continue;
    daytime++;
    // Use the first hour for the heavier full-fleet playback.
    if(t<from+3600){
      if(!samples.has(t))samples.set(t,[]);
      samples.get(t).push(row);
    }
    const key=JSON.stringify([row.vehicle_id,row.trip_id]),prior=previous.get(key);
    previous.set(key,row);
    if(!prior||!row.vehicle_ts||!prior.vehicle_ts||!(row.speed_ms>0&&prior.speed_ms>0))continue;
    const dt=row.vehicle_ts-prior.vehicle_ts;
    if(dt<30||dt>60)continue;
    // Local chord is a lower bound on road travel. Instant speeds at
    // either endpoint need not equal mean speed along the interval.
    const chord=Math.hypot((row.lon-prior.lon)*81950,(row.lat-prior.lat)*111100)/dt;
    if(chord<=1)continue;
    const raw=(row.speed_ms+prior.speed_ms)/2;
    rawErrors.push(Math.abs(raw-chord));
    convertedErrors.push(Math.abs(raw/3.6-chord));
  }
  if(checksum.digest('hex')!==expected)throw Error('Use the unmodified November 2 JSONL from the cited archive');
  const source=['util','data','geo','tramroutes','transit-calendar-data','transit-routes-data','roads','streets','trams','live']
    .map(name=>fs.readFileSync(require.resolve('../game/js/'+name+'.js'),'utf8')).join('\n');
  const {live,size,metres}=vm.runInNewContext(source+'\n;({live:SofiaLive,size:GRID,metres:WorldScale.toMetres(1)})',
    {window:{},document:{},Uint8Array,TextDecoder});
  function* frames(){
    for(const [stamp,rows] of samples){
      const bytes=field(1,str(1,'2.0'));
      for(const row of rows)bytes.push(...entity(row));
      const time=stamp*1000;
      yield {time,frame:live.parse(Uint8Array.from(bytes),time)};
    }
  }
  const {boardFrames,lines,...summary}=audit(live,size,metres,frames(),true);
  if(!summary.inBoard||!summary.matched)throw Error('no matched daytime observations');
  return {
    source:'CGM Sofia, urbandata.sofia.bg, CC BY 4.0. Archived by Stanislav Suslov, https://zenodo.org/records/25096648. Aggregated and replayed.',
    sha256:expected,day:'2026-11-02',zone:'Europe/Sofia',
    displacement:{startHour:7,endHourExclusive:19,daytime,movingPairs:rawErrors.length,
      rawMedianAbsoluteErrorMps:median(rawErrors),convertedMedianAbsoluteErrorMps:median(convertedErrors)},
    playback:{startHour:7,endHourExclusive:8,lines:lines.length,...summary},
    independentArrivalTimes:null
  };
}
if(require.main===module){
  if(process.argv.length!==3)throw Error('Expected path to 2026-11-02.jsonl');
  replay(process.argv[2]).then(report=>console.log(JSON.stringify(report,null,2)));
}
