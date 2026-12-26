#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const root=path.join(__dirname,'../game');
const ctx=vm.createContext({crypto:webcrypto,console,TextDecoder,Uint8Array,Float32Array,DataView,Math,Promise,Date});
for(const file of ['js/gltf.js','js/wheel-ranges.js','js/verified-wheel-ranges.js','js/imported-assets.js','js/actorassets.js'])
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
const get=s=>vm.runInContext(s,ctx);
const manifest=get('SofiaActorManifest'),metadata=get('SofiaWheelRangeMetadata'),A=get('SofiaActorAssets'),G=get('SofiaGltf'),Verifier=get('SofiaVerifiedWheelRanges');
const toRealmBuffer=bytes=>{const b=vm.runInContext(`new ArrayBuffer(${bytes.length})`,ctx);new Uint8Array(b).set(bytes);return b;};
const parse=bytes=>{ctx._wheelBytes=toRealmBuffer(bytes);return get('SofiaGltf.parse(_wheelBytes)');};
const V=new Function(fs.readFileSync(path.join(root,'js/vehicleassets.js'),'utf8')+'\nreturn SofiaVehicles')();
const src=fs.readFileSync(path.join(root,'js/render3d.js'),'utf8');
const read=new Function(src.slice(src.indexOf('  const coachLeafCache'),src.indexOf('  function importedActor'))+'return coachLeaves')();
const catalogue=JSON.parse(fs.readFileSync(path.join(root,'../tools/cars/catalogue.json')));
let checked=0;
for(const entry of manifest.vehicles.filter(e=>e.file.startsWith('bus-'))){
 const m=A.vehicle(parse(fs.readFileSync(path.join(root,'assets/actors',entry.file))));
 const leaves=read(m);
 assert(leaves,entry.file);
 const spec=Object.values(catalogue).flat().find(e=>e?.id===entry.file.slice(0,-4));
 const doors=spec.params.doors;
 const layout=V.profiles[spec.kind].find(p=>p.id===spec.profile).doors;
 const portals=new Set(),a=m.vertices;
 for(let i=0;i<a.length;i+=30){
   if(a[i]>-.8||Math.abs(a[i+3])<.999)continue;
   const lo=Math.min(a[i+2],a[i+12],a[i+22]),hi=Math.max(a[i+2],a[i+12],a[i+22]);
   if(Math.round((hi-lo)*m.authoredSize[2]*500)===1200&&
      Math.max(a[i+1],a[i+11],a[i+21])-Math.min(a[i+1],a[i+11],a[i+21])>.4)
     portals.add(Number(((hi+lo)/2).toFixed(5)));
 }
 assert.deepEqual(layout,[...portals].sort((a,b)=>b-a),entry.file);
 // vehicle.py generates two pairs for all profiles with doors < 3.
 for(const side of [-1,1])assert.equal(leaves.filter(n=>n===side).length,Math.max(2,doors)*24);
 assert.equal(read(m),leaves);
 checked++;
}
assert.equal(checked,8);
