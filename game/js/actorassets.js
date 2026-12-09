'use strict';
/* Offline imported actors. No guessed paths or blocking asset requests. */
const SofiaActorAssets=(()=>{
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
 function create(manifest,load,now=()=>Date.now()){
  const byPed=[],byVehicle=new Map(),entries=new Map();
  for(const p of (manifest.pedestrians||[]).slice(0,6)){
   if(safeFile(p.file)&&['summer','winter'].includes(p.season)&&typeof p.id==='string'&&!byPed.some(q=>q.id===p.id||q.file===p.file))byPed.push(p);
  }
  for(const p of (manifest.vehicles||[]).slice(0,32)){
   if(safeFile(p.file)&&['sedan','hatch','taxi','police','van','semi','bus','trolleybus','tram'].includes(p.kind)&&typeof p.profile==='string')byVehicle.set(p.kind+'|'+p.profile,p);
  }
  function get(entry,convert){
   if(!entry)return null;const k=entry.file;let q=entries.get(k);
   if(q?.value)return q.value;
   if(q?.pending||q?.retry>now())return null;
   q={pending:true,retry:0,value:null};entries.set(k,q);
   Promise.resolve().then(()=>load('assets/actors/'+k)).then(m=>{
    if(!m)throw Error('actor unavailable');q.value=convert(m);
   }).catch(()=>{q.retry=now()+60000;}).finally(()=>{q.pending=false;});
   return null;
  }
  return {
   pedestrian(seed,season){const a=byPed.filter(q=>q.season===season);if(!a.length)return null;
    const i=Math.abs(Math.floor((Number.isFinite(seed)?seed:0)*997))%a.length;return get(a[i],pedestrian);},
   vehicle(kind,profile){return get(byVehicle.get(kind+'|'+profile),vehicle);},
   stats(){return {configuredPedestrians:byPed.length,configuredVehicles:byVehicle.size,ready:[...entries.values()].filter(q=>q.value).length,pending:[...entries.values()].filter(q=>q.pending).length};}
  };
 }
 const registry=create(typeof SofiaActorManifest==='undefined'?{}:SofiaActorManifest,url=>SofiaGltf.load(url,false));
 return Object.freeze({create,pedestrian,vehicle,registry});
})();
