'use strict';
/* Bounded GPU pose buffer residency. Current-frame buffers are pinned;
   allocation pressure falls back to CPU blending, never evicts queued draws. */
const SofiaPoseCache=(()=>{
 function create(upload,release,budget=12*1024*1024,maxAge=60){
  const entries=new Map();let frame=0,bytes=0,uploads=0;
  function remove(key){const e=entries.get(key);if(!e)return;entries.delete(key);bytes-=e.bytes;release(e.buffer);}
  function begin(){
   frame++;uploads=0;
   for(const [key,e] of entries)if(frame-e.frame>maxAge)remove(key);
  }
  function acquire(arrays){
   const unique=[...new Set(arrays)],missing=unique.filter(a=>!entries.has(a));
   const need=missing.reduce((n,a)=>n+a.byteLength,0);
   if(need>budget)return null;
   // Do not evict requested buffers or buffers referenced by a draw already queued this frame.
   const keep=new Set(unique);
   for(const [key,e] of entries){
    if(bytes+need<=budget)break;
    if(e.frame!==frame&&!keep.has(key))remove(key);
   }
   if(bytes+need>budget)return null;
   const added=[];
   try{
    for(const a of missing){
     const buffer=upload(a);if(!buffer)throw Error('pose buffer unavailable');
     entries.set(a,{buffer,bytes:a.byteLength,frame});bytes+=a.byteLength;uploads++;added.push(a);
    }
   }catch(e){for(const a of added)remove(a);return null;}
   for(const a of unique){const e=entries.get(a);e.frame=frame;entries.delete(a);entries.set(a,e);}
   return arrays.map(a=>entries.get(a).buffer);
  }
  function clear(){for(const key of [...entries.keys()])remove(key);}
  function stats(){return {bytes,entries:entries.size,uploads};}
  return {begin,acquire,clear,stats};
 }
 return Object.freeze({create});
})();
