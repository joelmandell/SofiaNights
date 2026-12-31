'use strict';
// A fresh, validated static schedule can orient a reported trip on the
// identical bundled directed shape. It provides no position or ETA.
const SofiaTripDirections=(()=>{
  const SOURCE='https://gtfs.sofiatraffic.bg/api/v1/static',MAX_TRIPS=100000,MAX_DAYS=400;
  const MAX_AGE=14*86400000,DAY=86400000;
  const modes={'0':'tram','3':'bus','11':'trolleybus'};
  const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
  function dateNumber(s){
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
    const value=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(value)&&new Date(value).toISOString().slice(0,10)===s?value:null;
  }
  const format=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'});
  function localDay(ms){
    const p=Object.fromEntries(format.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
    return dateNumber(p.year+'-'+p.month+'-'+p.day);
  }
  function text(s,max){return typeof s==='string'&&s.length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);}
  const key=(route,trip)=>JSON.stringify([route,trip]);
  const normalizedLine=s=>String(s).replace(/^Х/,'X');
  async function create(index,routes,now=Date.now(),subtle=globalThis.crypto?.subtle){
    if(!index||index.schema!==1||index.source!==SOURCE||!hash(index.sourceSha256)||!hash(index.geometrySha256)||
       !Array.isArray(routes)||routes.length!==index.routeCount||!subtle||
       !Array.isArray(index.trips)||index.trips.length>MAX_TRIPS||
       !Array.isArray(index.services)||index.services.length>MAX_TRIPS)throw Error('Invalid trip direction index');
    const start=dateNumber(index.start),end=dateNumber(index.end),generated=Date.parse(index.generatedAt);
    if(start===null||end===null||end<start||end-start>=MAX_DAYS*DAY||
       !Number.isFinite(generated)||generated>now+30000||now-generated>MAX_AGE)throw Error('Expired or invalid trip direction archive');
    const digest=new Uint8Array(await subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(routes))));
    if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!==index.geometrySha256)
      throw Error('Trip directions do not match bundled route geometry');
    for(const ranges of index.services){
      if(!Array.isArray(ranges)||!ranges.length||ranges.length>MAX_DAYS)throw Error('Invalid trip service calendar');
      let last=-2;
      for(const range of ranges){
        if(!Array.isArray(range)||range.length!==2||!range.every(Number.isSafeInteger)||
           range[0]<=last+1||range[1]<range[0]||range[1]>(end-start)/DAY)throw Error('Invalid trip service range');
        last=range[1];
      }
    }
    const trips=new Map();
    for(const row of index.trips){
      if(!Array.isArray(row)||row.length!==4||!text(row[0],80)||!text(row[1],1024)||
         !Number.isSafeInteger(row[2])||row[2]<0||row[2]>=routes.length||
         !Number.isSafeInteger(row[3])||row[3]<0||row[3]>=index.services.length||
         !modes[routes[row[2]]?.[0]])throw Error('Invalid trip direction row');
      const id=key(row[0],row[1]);
      if(trips.has(id))throw Error('Ambiguous trip direction identity');
      trips.set(id,[row[2],row[3]]);
    }
    let cachedAt=null,cachedDay=null;
    function routeFor(row,clock=Date.now()){
      if(!row?.lineKnown||!text(row.routeId,80)||!text(row.tripId,1024)||
         !Number.isFinite(row.observedAt)||!Number.isFinite(clock)||
         clock<generated-30000||clock-generated>MAX_AGE||
         row.observedAt>clock+30000||clock-row.observedAt>90000)return null;
      const found=trips.get(key(row.routeId,row.tripId));
      if(!found)return null;
      const [route,service]=found,[type,num]=routes[route];
      if(modes[type]!==row.kind||normalizedLine(num)!==normalizedLine(row.num))return null;
      // CGM currently omits start_date. Accept only the observed local
      // service date if today's actual calendar includes this exact trip.
      // Declared dates may refer to a service that continued after midnight.
      let today;
      if(cachedAt!==row.observedAt){cachedAt=row.observedAt;cachedDay=localDay(row.observedAt);}
      today=cachedDay;
      let active=today;
      if(row.startDate!=null){
        if(!/^\d{8}$/.test(row.startDate))return null;
        active=dateNumber(row.startDate.slice(0,4)+'-'+row.startDate.slice(4,6)+'-'+row.startDate.slice(6));
        if(active===null||active>today||today-active>DAY)return null;
      }
      if(active===null||active<start||active>end)return null;
      const n=(active-start)/DAY;
      return index.services[service].some(([lo,hi])=>lo<=n&&n<=hi)?route:null;
    }
    return Object.freeze({routeFor,valid:clock=>Number.isFinite(clock)&&clock>=generated-30000&&clock-generated<=MAX_AGE,sourceSha256:index.sourceSha256,generatedAt:generated,tripCount:trips.size});
  }
  async function unpack(packed,routes,now=Date.now()){
    if(typeof packed!=='string'||packed.length>1000000||typeof DecompressionStream!=='function')throw Error('Packed direction index unavailable');
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const chunks=[];let total=0;
    try{
      for(;;){const {value,done}=await reader.read();if(done)break;
        total+=value.length;if(total>4*1024*1024){await reader.cancel();throw Error('Trip direction index exceeds decoded size');}
        chunks.push(value);
      }
    }finally{reader.releaseLock();}
    const decoded=new Uint8Array(total);let offset=0;
    for(const chunk of chunks){decoded.set(chunk,offset);offset+=chunk.length;}
    return create(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decoded)),routes,now);
  }
  // Estimate only a forward tangent on the verified directed shape. Multiple
  // near-equivalent projections with conflicting tangents are unresolved.
  function tangentEvidence(path,row,tolerance=.28){
    if(!path?.pts||!Number.isFinite(row?.x)||!Number.isFinite(row?.y))return {bearing:null,reason:'invalid-directed-shape'};
    let best=Infinity,nearest=Infinity,candidates=[];
    for(let i=1;i<path.pts.length;i++){
      const a=path.pts[i-1],b=path.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;
      if(length2<1e-10)continue;
      const t=Math.max(0,Math.min(1,((row.x-a[0])*dx+(row.y-a[1])*dy)/length2));
      const distance=Math.hypot(row.x-a[0]-dx*t,row.y-a[1]-dy*t);
      nearest=Math.min(nearest,distance);
      if(distance>tolerance)continue;
      const angle=Math.atan2(dy,dx);
      if(distance<best)best=distance;
      candidates.push({distance,angle});
    }
    if(!candidates.length)return {bearing:null,reason:!Number.isFinite(nearest)?'invalid-directed-shape':nearest<=.42?'outside-static-within-observed-match-tolerance':'distant-directed-shape'};
    candidates=candidates.filter(c=>c.distance<=best+.035).sort((a,b)=>a.distance-b.distance);
    const angle=candidates[0].angle;
    if(candidates.some(c=>Math.abs(Math.atan2(Math.sin(c.angle-angle),Math.cos(c.angle-angle)))>.35))return {bearing:null,reason:'ambiguous-directed-tangent'};
    return {bearing:(angle*180/Math.PI+450)%360,reason:null};
  }
  function tangent(path,row,tolerance=.28){return tangentEvidence(path,row,tolerance).bearing;}
  return {create,unpack,tangent,tangentEvidence};
})();
