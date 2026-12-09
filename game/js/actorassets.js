'use strict';
/* Offline imported actors. No guessed paths or blocking asset requests. */
const SofiaActorAssets=(()=>{
 const limits=Object.freeze({pedestrians:50,vehicles:64,decodedBytes:24*1024*1024,concurrent:2});
 const safeFile=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]*\.glb$/.test(s);
 function component(a,i,defaultValue){
  if(!a)return defaultValue;const v=a.data[i];
  return a.normalized?v/(a.data instanceof Int16Array?32767:255):v;
 }
 const sourceIndex=(m,i)=>m.idx?m.idx.data[i]:i;
 function frame(m,target=null){
  if(!m.nrm||!m.col||m.tris<1||m.tris>3000||!m.size.every(x=>Number.isFinite(x)&&x>0))throw Error('invalid imported actor geometry');
  const n=m.idx?m.idx.data.length:m.count,v=new Float32Array(n*10);
  for(let i=0;i<n;i++){
   const j=sourceIndex(m,i)*3,o=i*10;
   for(let k=0;k<3;k++){
    v[o+k]=m.pos.data[j+k]+(target?target.pos[j+k]:0);
    v[o+3+k]=component(m.nrm,j+k,0)+(target?target.nrm[j+k]:0);
    v[o+6+k]=Math.max(0,Math.min(1,component(m.col,j+k,.8)));
   }
   const len=Math.hypot(v[o+3],v[o+4],v[o+5]);
   if(!Number.isFinite(len)||len<1e-8||!v.subarray(o,o+9).every(Number.isFinite))throw Error('invalid actor vertex');
   for(let k=3;k<6;k++)v[o+k]/=len;
   v[o+9]=component(m.em,sourceIndex(m,i),0);
   if(!Number.isFinite(v[o+9]))throw Error('invalid actor emission');
  }
  return v;
 }
 function pedestrian(m){
  if(m.targets?.length!==12)throw Error('expected twelve walking poses');
  if(m.size[1]<.5||m.size[1]>3||m.size[0]>2||m.size[2]>2)throw Error('pedestrian must use metre dimensions');
  const norm=a=>{
   for(let i=0;i<a.length;i+=10){
    a[i]=(a[i]-m.centre[0])/m.size[1];a[i+1]=(a[i+1]-m.min[1])/m.size[1];a[i+2]=(a[i+2]-m.centre[1])/m.size[1];
    if(Math.abs(a[i])>1.5||a[i+1]<-.15||a[i+1]>1.35||Math.abs(a[i+2])>1.5)throw Error('pose outside actor bounds');
   }
   return a;
  };
  return {idle:norm(frame(m)),frames:m.targets.map(t=>norm(frame(m,t))),triangles:m.tris};
 }
 function vehicle(m){
  if(m.targets?.length)throw Error('vehicle must be static');
  const v=frame(m),s=[m.size[0]/2,m.size[1],m.size[2]/2];
  for(let i=0;i<v.length;i+=10){
   v[i]=(v[i]-m.centre[0])/s[0];v[i+1]=(v[i+1]-m.min[1])/s[1];v[i+2]=(v[i+2]-m.centre[1])/s[2];
   const n=Math.hypot(v[i+3]*s[0],v[i+4]*s[1],v[i+5]*s[2]);
   for(let k=0;k<3;k++)v[i+3+k]=v[i+3+k]*s[k]/n;
  }
  return {vertices:v,triangles:m.tris};
 }
 function create(manifest,load,now=()=>Date.now(),options={}){
  const maxBytes=options.decodedBytes??limits.decodedBytes,maxLoads=options.concurrent??limits.concurrent;
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||!Number.isSafeInteger(maxLoads)||maxLoads<1)throw Error('invalid actor cache limits');
  const byPed={summer:[],winter:[]},byVehicle=new Map(),entries=new Map(),seen=new Set(),ids=new Set();
  for(const p of (manifest.pedestrians||[]).slice(0,limits.pedestrians)){
   if(safeFile(p.file)&&['summer','winter'].includes(p.season)&&typeof p.id==='string'&&!ids.has(p.id)&&!seen.has(p.file)){
    byPed[p.season].push(p);seen.add(p.file);ids.add(p.id);
   }
  }
  for(const p of (manifest.vehicles||[]).slice(0,limits.vehicles)){
   if(safeFile(p.file)&&['sedan','hatch','taxi','police','van','semi','bus','trolleybus','tram'].includes(p.kind)&&typeof p.profile==='string'&&!seen.has(p.file)){
    const key=p.kind+'|'+p.profile;if(!byVehicle.has(key)){byVehicle.set(key,p);seen.add(p.file);}
   }
  }
  let bytes=0,active=0,epoch=0,generation=0,evictions=0,failures=0;
  function size(value){return value.vertices?value.vertices.byteLength:value.idle.byteLength+value.frames.reduce((n,a)=>n+a.byteLength,0);}
  function touch(k,q){q.epoch=epoch;entries.delete(k);entries.set(k,q);}
  function admit(k,q,value){
   const need=size(value);
   if(need>maxBytes){q.retry=now()+60000;return;}
   for(const [key,e] of entries){
    if(bytes+need<=maxBytes)break;
    if(e.value&&e.epoch!==epoch){bytes-=e.bytes;entries.delete(key);evictions++;}
   }
   if(bytes+need>maxBytes){q.retry=now()+1000;return;}
   q.value=value;q.bytes=need;bytes+=need;
   q.epoch=epoch-1;
   entries.delete(k);entries.set(k,q);
  }
  function get(entry,convert){
   if(!entry)return null;const k=entry.file;let q=entries.get(k);
   if(q?.value){touch(k,q);return q.value;}
   if(q?.pending||q?.retry>now()||active>=maxLoads)return null;
   q={pending:true,retry:0,value:null,bytes:0,epoch:-1};entries.set(k,q);active++;
   const version=generation;
   Promise.resolve().then(()=>load('assets/actors/'+k)).then(m=>{
    if(version!==generation)return;
    if(!m)throw Error('actor unavailable');
    admit(k,q,convert(m));
   }).catch(()=>{if(version===generation){q.retry=now()+60000;failures++;}}).finally(()=>{q.pending=false;active--;});
   return null;
  }
  return {
   begin(){epoch++;},
   clear(){generation++;entries.clear();bytes=0;},
   pedestrian(seed,season){const a=byPed[season];if(!Array.isArray(a)||!a.length)return null;
    const i=Math.abs(Math.floor((Number.isFinite(seed)?seed:0)*997))%a.length;return get(a[i],pedestrian);},
   vehicle(kind,profile){return get(byVehicle.get(kind+'|'+profile),vehicle);},
   stats(){return {configuredPedestrians:byPed.summer.length+byPed.winter.length,configuredVehicles:byVehicle.size,
    ready:[...entries.values()].filter(q=>q.value).length,pending:active,bytes,budget:maxBytes,evictions,failures};}
  };
 }
 const registry=create(typeof SofiaActorManifest==='undefined'?{}:SofiaActorManifest,url=>SofiaGltf.load(url,false));
 return Object.freeze({create,pedestrian,vehicle,registry,limits});
})();
