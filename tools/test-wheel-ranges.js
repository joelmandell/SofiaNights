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
(async()=>{
 assert.equal(manifest.vehicles.length,40,'vehicle profile inventory changed');
 assert.equal(Object.keys(metadata.entries).length,38,'reviewed wheel metadata count changed');
 const names=new Set(),results=[];let totalRanges=0;
 for(const entry of manifest.vehicles){
  assert(!names.has(entry.file),'duplicate asset path '+entry.file);names.add(entry.file);
  const bytes=fs.readFileSync(path.join(root,'assets/actors',entry.file));
  const parsed=parse(bytes),before=A.vehicle(parsed),attached=await Verifier.attach(ctx._wheelBytes,parsed,'assets/actors/'+entry.file,metadata);
  const model=A.vehicle(attached);
  assert.equal(model.triangles,parsed.tris,entry.file+' triangle count changed');
  assert.deepEqual([...model.vertices],[...before.vertices],entry.file+' metadata altered geometry');
  if(metadata.entries[entry.file]){
   const record=metadata.entries[entry.file];assert.equal(attached.wheelRangeStatus,'verified',entry.file+' did not verify');
   assert.equal(attached.wheelGroups.metadataSha256,record.sha256);assert.equal(model.wheelGroups.length,record.groups.length);
   assert.equal(model.wheelMetadataSha256,record.sha256);
   const marked=new Set();
   for(const g of model.wheelGroups){
    assert(g.center[1]>0&&g.center[1]<.5,entry.file+" axle outside lower body");
    assert(Math.abs(g.center[1]-g.radiusNormY)<.025,entry.file+" tyre detached from ground");
   }
   for(const group of model.wheelGroups)for(const range of group.ranges){
    totalRanges++;assert(range.startVertex>=0&&range.startVertex%3===0&&range.vertexCount>0&&range.vertexCount%3===0);
    assert(range.startVertex+range.vertexCount<=model.vertices.length/10);
    for(let i=range.startVertex;i<range.startVertex+range.vertexCount;i++){
     assert(!marked.has(i),entry.file+' overlapping wheel spans');marked.add(i);
    }
   }
   const first=model.wheelRuns[0],source=model.vertices,center=first&&model.wheelGroups[first.group].center;
   assert(first&&center,entry.file+' missing wheel run');
   const poses=A.wheelPose(model,0,.176,.175),identity=poses.slice(),initial=poses.map(p=>[p.co,p.si,p.zComp]);
   const moved=A.wheelPose(model,.04,.176,.175,poses);
   assert.equal(moved,poses,'pose buffer was replaced');assert(moved.every((p,i)=>p===identity[i]),'pose records were reallocated');
   assert(moved.some((p,i)=>Math.abs(p.co-initial[i][0])+Math.abs(p.si-initial[i][1])>1e-5),entry.file+' wheel phase did not change');
   // A selected source vertex in a wheel range rotates around the authored
   // center; an untagged body sample remains byte-identical in the source.
   const wheelVertex=first.startVertex+1,offset=wheelVertex*10;
   const y=source[offset+1],z=source[offset+2],dy=y-center[1],dz=(z-center[2])*moved[0].zComp;
   const rotatedY=center[1]+(dy*moved[0].co-dz*moved[0].si),rotatedZ=center[2]+(dy*moved[0].si+dz*moved[0].co)/moved[0].zComp;
   assert(Number.isFinite(rotatedY)&&Number.isFinite(rotatedZ));
   const bodyIndex=[...Array(source.length/10).keys()].find(i=>!marked.has(i));assert(Number.isInteger(bodyIndex));
   assert.deepEqual([...source.slice(bodyIndex*10,bodyIndex*10+10)],[...before.vertices.slice(bodyIndex*10,bodyIndex*10+10)]);
   results.push({file:entry.file,status:'verified',ranges:model.wheelRuns.length});
  }else{
   assert.equal(attached.wheelRangeStatus,'static-profile',entry.file+' must use static fallback');
   assert.equal(attached.wheelGroups,undefined);assert.equal(model.wheelRuns,null);assert.equal(A.wheelPose(model,.04,.176,.175),null);
   results.push({file:entry.file,status:'static-profile',ranges:0});
  }
 }
 assert.equal(names.size,40);assert.equal(results.filter(r=>r.status==='verified').length,38);assert.equal(results.filter(r=>r.status==='static-profile').length,2);
 assert.deepEqual(results.filter(r=>r.status==='static-profile').map(r=>r.file).sort(),[
  'car-patrol-estate.glb','car-patrol-saloon.glb'
 ]);
 assert.equal(totalRanges,480);
 // The loader attaches metadata after parsing the original byte stream.
 assert(fs.readFileSync(path.join(root,'js/gltf.js'),'utf8').includes('SofiaVerifiedWheelRanges.attach(body,model,url)'));
 assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('js/verified-wheel-ranges.js'));
 const wheelFile=Object.keys(metadata.entries)[0],staticFile=manifest.vehicles.find(v=>!metadata.entries[v.file]).file;
 ctx.XMLHttpRequest=class{
  open(_method,url){this.url=url;}
  send(){const file=String(this.url).split('/').pop();this.status=200;this.response=toRealmBuffer(fs.readFileSync(path.join(root,'assets/actors',file)));this.onload();}
 };
 const loaded=await G.load('assets/actors/'+wheelFile,false),unmatched=await G.load('assets/actors/'+staticFile,false);
 assert.equal(loaded.wheelRangeStatus,'verified','GLTF loader did not attach SHA-bound metadata');
 assert.equal(unmatched.wheelRangeStatus,'static-profile','GLTF loader did not retain unmatched static fallback');
 // Missing WebCrypto and altered GLB bytes fail closed and retain the static mesh.
 const verifiedName=Object.keys(metadata.entries)[0],valid=fs.readFileSync(path.join(root,'assets/actors',verifiedName));
 const noCryptoModel=parse(valid),savedCrypto=ctx.crypto;ctx.crypto={};
 await Verifier.attach(ctx._wheelBytes,noCryptoModel,'assets/actors/'+verifiedName,metadata);
 assert.equal(noCryptoModel.wheelRangeStatus,'sha256-unavailable');assert.equal(noCryptoModel.wheelGroups,undefined);
 assert.equal(A.vehicle(noCryptoModel).wheelRuns,null);ctx.crypto=savedCrypto;
 const changed=Buffer.from(valid),view=new DataView(toRealmBuffer(changed)),jsonLen=view.getUint32(12,true),jsonStart=20;
 let pad=jsonStart+jsonLen-1;while(pad>=jsonStart&&changed[pad]===0x20)pad--;
 assert(pad<jsonStart+jsonLen-1,'expected padded GLB JSON for a byte-preserving mismatch fixture');
 changed[pad+1]=0x09;const mismatch=parse(changed);await Verifier.attach(ctx._wheelBytes,mismatch,'assets/actors/'+verifiedName,metadata);
 assert.equal(mismatch.wheelRangeStatus,'sha256-mismatch');assert.equal(mismatch.wheelGroups,undefined);
 const source=fs.readFileSync(path.join(root,'js/render3d.js'),'utf8');
 for(const token of ['function wheelPoseFor','WHEEL_POSE_CACHE_MAX=16','SofiaActorAssets.wheelPose','t.source===\'sim\'','simulatedBus&&Number.isFinite(b.distance)'])assert(source.includes(token),'renderer missing wheel runtime contract: '+token);
 assert(source.includes('wheelPoseScratch.clear()'),'wheel pose cache is not cleared at renderer stop');
 const {prefix,code}=require('./traffic-fixture-harness');
 const traffic=new Function(prefix+code+'\nreturn {Game,Renderer,Drivers,Trams};')();
 const world=new traffic.Game(),renderer=Object.create(traffic.Renderer.prototype);
 Object.assign(renderer,{g:world,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false});
 traffic.Drivers.build();traffic.Drivers.seed(96);traffic.Trams.setLive(null);
 const tram=traffic.Trams.__fleet()[0];assert(tram,'real tram simulation did not spawn');
 tram.dwell=1;const dwellDistance=tram.travelDistance||0;traffic.Trams.update(.05);
 assert.equal(tram.travelDistance||0,dwellDistance,'wheel distance advanced while a simulated tram was dwelling');
 tram.dwell=0;tram.s=Math.min(tram.path.len-.5,tram.s);tram.dir=1;
 const beforeTravel=tram.travelDistance||0;traffic.Trams.update(.05);
 assert((tram.travelDistance||0)>beforeTravel,'moving simulated tram did not accumulate wheel distance');
 const rendered=traffic.Trams.list().some(t=>t.source==='sim'&&t.num===tram.route.num&&t.distance===tram.travelDistance);
 assert(rendered,'simulated tram renderer pose omitted cumulative distance');
 // Compare actual motion on both sides of edge transitions. An intent
 // change at rest must never spin the wheels, even if the pose is refit.
 const D=traffic.Drivers;
 let curved=0,crossed=0,stopped=0;
 for(let step=0;step<80;step++){
  const before=new Map(D.fleet.map(c=>[c,{p:D.place(c),e:c.e,next:c.next,dist:c.distance,w:c.wheelDistance}]));
  D.update(.05,renderer);
  for(const c of D.fleet){
   const old=before.get(c);
   if(!old)continue;
   const roll=c.wheelDistance-old.w,progress=c.distance-old.dist;
   if(!progress){assert.equal(roll,0,'stopped car spun wheels');stopped++;continue;}
   if(!old.next||old.next!==(old.e===c.e?c.next:c.e))continue;
   const p=D.place(c),travel=Math.hypot(p.x-old.p.x,p.y-old.p.y);
   assert(Math.abs(roll-travel)<1e-8,'wheel travel diverged from body '+c.id);
   if(Math.abs(travel-progress)>.0001)curved++;
   if(old.e!==c.e)crossed++;
   const phase=c.wheelDistance;
   D.place(c);D.place(c);
   assert.equal(c.wheelDistance,phase,'pose reads advanced wheels');
  }
 }
 assert(curved&&crossed&&stopped,'fixture missed curved, crossing or stationary cars');
 console.log('Car wheel travel verified',{curved,crossed,stopped});
 console.log(JSON.stringify({profiles:results.length,verified:38,staticFallback:2,ranges:totalRanges,failClosed:['missing WebCrypto','whole-file SHA mismatch'],geometry:'vertices and triangle counts unchanged',tramDistance:{dwellingStable:true,movementAdvanced:true}}));
})().catch(e=>{console.error(e);process.exitCode=1;});
