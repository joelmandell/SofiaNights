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
// Exercise the production imported vertex transform with verified GLBs.
// In a frame facing +X, a positive steering angle points toward +Z.
const renderer=fs.readFileSync(path.join(root,'js/render3d.js'),'utf8');
const functions=['carFrame','carWheelFit','carWheelDistance','carBody'].map(name=>{
 const start=renderer.indexOf('  function '+name+'(');
 assert(start>=0);
 return renderer.slice(start,renderer.indexOf('\n  }',start)+4);
}).join('\n');
const draw=new Function('A','imported','steer','lit','braking',`
 const carFitCache=new WeakMap();
 const out=[],sun={night:lit?1:0},rgb=()=>[.4,.5,.6],lerp=(a,b,t)=>a+(b-a)*t;
 const VehicleGeometry={size:()=>({l:.2,w:.08})},SofiaVehicles={variant:()=>({id:1})};
 const SofiaActorAssets={registry:{vehicle:()=>imported}},firstPerson=()=>false;
 const canImport=()=>true,noteImported=()=>{},vehicleSignals=()=>{};
 const wheelPoseFor=(k,p,id,m,d,h,L)=>A.wheelPose(m,d,h,L);
 ${functions}
 carBody(0,0,1,0,'sedan',null,{steer,braking,wheelDistance:.052},true);
 return out;
`);
function verifySteering(model,file){
 const base=draw(A,model,0,false),right=draw(A,model,.32,false),night=draw(A,model,0,true);
 const front=Math.max(...model.wheelGroups.map(g=>g.center[2]));
 let rotated=0,stationary=0;
 for(const run of model.wheelRuns){
  const steer=model.wheelGroups[run.group].center[2]>=front-.001;
  for(let i=run.startVertex*10;i<run.endVertex*10;i+=10){
   if(!steer){
    assert.equal(right[i],base[i]);assert.equal(right[i+2],base[i+2]);stationary++;
   }else{
    const expected=base[i+3]*Math.sin(.32)+base[i+5]*Math.cos(.32);
    assert(Math.abs(right[i+5]-expected)<1e-6,file+' front normal steered backwards');
    assert.equal(right[i+1],base[i+1]);
    if(Math.abs(right[i]-base[i])>1e-5)rotated++;
   }
  }
 }
 assert(rotated&&stationary,file+' missing axle separation');
 const brake=draw(A,model,0,false,true);
 assert(brake.some((v,i)=>i%10===9&&v>1&&brake[i-9]<0),file+' missing rear brake light');
 assert(!brake.some((v,i)=>i%10===9&&v>base[i]&&brake[i-9]>0),file+' forward brake light');
 assert(night.some((v,i)=>i%10===9&&v>base[i]&&night[i-9]>0),file+' missing forward night light');
}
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
   if(entry.file.startsWith('car-'))verifySteering(model,entry.file);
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
 let curved=0,crossed=0,stopped=0,left=0,right=0;
 for(let step=0;step<80;step++){
  const before=new Map(D.fleet.map(c=>[c,{p:D.place(c),e:c.e,next:c.next,dist:c.distance,w:c.wheelDistance,steer:c.steer}]));
  D.update(.05,renderer);
  for(const c of D.fleet){
   const old=before.get(c);
   if(!old)continue;
   const roll=c.wheelDistance-old.w,progress=c.distance-old.dist;
   if(!progress){assert.equal(c.steer,old.steer,'steering moved at rest');assert.equal(roll,0,'stopped car spun wheels');stopped++;continue;}
   if(!old.next||old.next!==(old.e===c.e?c.next:c.e))continue;
   const p=D.place(c),travel=Math.hypot(p.x-old.p.x,p.y-old.p.y);
   assert(Math.abs(roll-travel)<1e-8,'wheel travel diverged from body '+c.id);
   if(Math.abs(travel-progress)>.0001)curved++;
   if(old.e!==c.e)crossed++;
   const phase=c.wheelDistance,steer=c.steer||0;
   assert(Number.isFinite(steer)&&Math.abs(steer)<=.461);
   if(steer<-.02)left++;
   if(steer>.02)right++;
   D.place(c);D.place(c);
   assert.equal(c.steer||0,steer,'pose reads changed steering');
   assert.equal(c.wheelDistance,phase,'pose reads advanced wheels');
  }
 }
 assert(curved&&crossed&&stopped&&left&&right,'fixture missed curved, crossing or stationary cars');
 console.log('Car wheel travel verified',{curved,crossed,stopped,left,right});
 console.log(JSON.stringify({profiles:results.length,verified:38,staticFallback:2,ranges:totalRanges,failClosed:['missing WebCrypto','whole-file SHA mismatch'],geometry:'vertices and triangle counts unchanged',tramDistance:{dwellingStable:true,movementAdvanced:true}}));
})().catch(e=>{console.error(e);process.exitCode=1;});
