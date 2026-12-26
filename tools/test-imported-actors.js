#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game/js');
const actorDir=process.env.SOFIA_ACTOR_ASSET_DIR||path.join(__dirname,'../game/assets/actors');
const vehicleDir=process.env.SOFIA_VEHICLE_ASSET_DIR||path.join(__dirname,'../game/assets/actors');
const code=['gltf','actorassets'].map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const {G,A}=new Function(code+'\nreturn {G:SofiaGltf,A:SofiaActorAssets};')();
function fixture(morph=true){
 const p=[-.2,0,-.1,.2,0,.1,0,1.7,0],n=[0,0,1,0,0,1,0,0,1],c=[.3,.4,.5,.3,.4,.5,.7,.5,.4];
 const buffers=[],accessors=[],views=[];
 function add(a){const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeFloatLE(v,i*4));views.push({buffer:0,byteOffset:buffers.reduce((s,b)=>s+b.length,0),byteLength:b.length});buffers.push(b);accessors.push({bufferView:views.length-1,componentType:5126,count:3,type:'VEC3'});return accessors.length-1;}
 const prim={attributes:{POSITION:add(p),NORMAL:add(n),COLOR_0:add(c)},mode:4};
 if(morph)prim.targets=Array.from({length:12},(_,i)=>({POSITION:add([0,0,i*.003,0,0,-i*.003,0,0,0]),NORMAL:add(n.map(()=>0))}));
 const bin=Buffer.concat(buffers),doc={asset:{version:'2.0'},meshes:[{primitives:[prim]}],buffers:[{byteLength:bin.length}],bufferViews:views,accessors};
 let js=Buffer.from(JSON.stringify(doc));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);
 const header=Buffer.alloc(12);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+js.length+8+bin.length,8);
 const chunk=(type,b)=>{const h=Buffer.alloc(8);h.writeUInt32LE(b.length);h.writeUInt32LE(type,4);return Buffer.concat([h,b]);};
 const bytes=Buffer.concat([header,chunk(0x4e4f534a,js),chunk(0x004e4942,bin)]);return G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
}
// Regression for passengers clipping through the cabin seat and footrest.
let verifiedCabinModels=0;
function verifyCabin(model,id){
 const seat=A.cabinSeatGeometry,original=model.palettes.idle.slice(),fit=A.cabinSeatFit(model);
 assert(fit,'no calibrated seat fit '+id);
 assert.equal(A.cabinSeatFit(model),fit,'seat calibration must be cached');
 for(const time of [0,1.3,4.7]){
  const q=A.cabinPassenger(model,time,{a:0,b:1,t:0},0,0,.2);
  assert(q&&q.palette.every(Number.isFinite));
  const mesh=A.skinWithPalette(model,q.palette);
  let sole=Infinity,contact=Infinity;
  for(let i=0;i<mesh.length;i+=10){
   const x=mesh[i]*q.scale,y=mesh[i+1]*q.scale+q.y,z=mesh[i+2]*q.scale+q.forward;
   sole=Math.min(sole,y);
   if(Math.abs(x)<seat.halfWidth-.001&&z>seat.rear+.001&&z<seat.front-.001){
    assert(!(y>seat.bottom+.001&&y<seat.top-.001),'seat pan penetration '+id+' '+[x,y,z]);
    if(y>=seat.top-.001)contact=Math.min(contact,y);
   }
   assert(!(Math.abs(x)<seat.halfWidth-.001&&z<seat.backFront-.001&&z>-.043&&
    y>seat.top+.001&&y<seat.backTop-.001),'backrest penetration '+id+' '+[x,y,z]);
  }
  assert(Math.abs(sole-.001)<.004,'seated shoes not planted '+id+' '+sole);
  assert(contact<seat.top+.012,'passenger suspended above cushion '+id+' '+contact);
 }
 const standing=A.cabinPassenger(model,1,{a:0,b:1,t:0},0,1,.2);
 assert(standing&&standing.palette.every(Number.isFinite)&&standing.forward>seat.front);
 assert.equal(standing.y,0);
 assert.deepEqual(model.palettes.idle,original,'cabin pose mutated shared palette');
 verifiedCabinModels++;
}
async function run(){
 assert.throws(()=>G.validateNodes([{children:[1]},{children:[0]}]),/cyclic/);
 assert.throws(()=>G.validateNodes([{children:[2]},{children:[2]},{}]),/parent/);
 assert.throws(()=>G.validateNodes([{rotation:[0,0,0,0]}]),/rotation/);
 assert.throws(()=>G.validateNodes([{scale:[1,2,1]}]),/scale/);
 assert.deepEqual([...G.validateNodes([{children:[1]},{}])],[-1,0]);
 const m=fixture(),p=A.pedestrian(m);assert.equal(p.frames.length,12);assert.equal(p.idle.length,30);
 assert.equal(p.idle[21],1);assert.notEqual(p.frames[11][2],p.idle[2]);
 const v=A.vehicle(fixture(false));assert.equal(v.vertices[0],-1);assert.equal(v.vertices[21],1);
 assert.throws(()=>A.vehicle(m),/static/);assert.throws(()=>A.pedestrian(fixture(false)),/twelve/);
 let loads=0;const r=A.create({pedestrians:[{id:'one',file:'one.glb',season:'summer'},{id:'bad',file:'../bad.glb',season:'winter'}]},async()=>{loads++;return m;});
 assert.equal(r.pedestrian(.1,'winter'),null);assert.equal(r.pedestrian(.1,'summer'),null);r.pedestrian(.1,'summer');
 await new Promise(resolve=>setImmediate(resolve));assert.equal(loads,1);assert.equal(r.stats().ready,1);assert.equal(r.pedestrian(.1,'summer'),r.pedestrian(.1,'summer'));
 let tick=0,attempt=0;const fail=A.create({pedestrians:[{id:'one',file:'one.glb',season:'summer'}]},async()=>{attempt++;throw Error('unavailable');},()=>tick);
 fail.pedestrian(.1,'summer');await new Promise(resolve=>setImmediate(resolve));fail.pedestrian(.1,'summer');assert.equal(attempt,1);
 tick=60001;fail.pedestrian(.1,'summer');await new Promise(resolve=>setImmediate(resolve));assert.equal(attempt,2);
 // Cache pressure, current-frame pinning, asynchronous clear and concurrency.
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const oneSize=p.idle.byteLength+p.frames.reduce((n,a)=>n+a.byteLength,0);
 const catalogue={pedestrians:[{id:'one',file:'one.glb',season:'summer'},{id:'two',file:'two.glb',season:'winter'}]};
 let clock=0;const limited=A.create(catalogue,async()=>m,()=>clock,{decodedBytes:oneSize,concurrent:1});
 limited.begin();limited.pedestrian(0,'summer');limited.pedestrian(0,'winter');
 assert.equal(limited.stats().pending,1);await settle();
 assert(limited.pedestrian(0,'summer'));limited.pedestrian(0,'winter');await settle();
 assert.equal(limited.stats().bytes,oneSize);assert.equal(limited.stats().evictions,0);
 clock=1001;limited.begin();limited.pedestrian(0,'winter');await settle();
 assert(limited.pedestrian(0,'winter'));assert.equal(limited.stats().bytes,oneSize);assert.equal(limited.stats().evictions,1);
 limited.clear();assert.equal(limited.stats().bytes,0);assert.equal(limited.stats().ready,0);
 let finish;const cancelled=A.create(catalogue,()=>new Promise(resolve=>{finish=resolve;}));
 cancelled.pedestrian(0,'summer');await Promise.resolve();cancelled.clear();finish(m);await settle();
 assert.equal(cancelled.stats().ready,0);assert.equal(cancelled.stats().pending,0);
 const expanded=A.create({pedestrians:Array.from({length:50},(_,i)=>({id:'person'+i,file:'person'+i+'.glb',season:i%2?'summer':'winter'}))},async()=>m);
 assert.equal(expanded.stats().configuredPedestrians,50);
 const idsSeen=new Set(Array.from({length:997},(_,i)=>expanded.pedestrianEntry(i/997,'summer').id));assert.equal(idsSeen.size,25);
 const walker={seed:.27,ph:.1};const d1=A.appearance(walker,{snow:0});walker.ph=5;assert.deepEqual(A.appearance(walker,{snow:0}),d1);assert.equal(A.appearance(walker,{snow:1}).season,'winter');
 // Exercise Python export -> actual JS import, independently of Blender.
 const os=require('node:os'),cp=require('node:child_process');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sofia-actor-'));
 try{
  cp.execFileSync('python3',[path.join(__dirname,'test-actor-export.py'),tmp],{stdio:'pipe'});
  const parse=file=>{const b=fs.readFileSync(path.join(tmp,file));return G.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};
  assert.equal(A.pedestrian(parse('ped.glb')).frames.length,12);
  assert.equal(A.vehicle(parse('car.glb')).triangles,1);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 // Every shipped asset must parse and convert, with unique provenance.
 const manifest=new Function(fs.readFileSync(path.join(root,'imported-assets.js'),'utf8')+'\nreturn SofiaActorManifest;')();
 assert.equal(manifest.pedestrians.length,36);
 assert.equal(manifest.vehicles.length,40);
 assert(manifest.pedestrians.length<=A.limits.pedestrians&&manifest.vehicles.length<=A.limits.vehicles);
 assert.equal(manifest.pedestrians.filter(p=>p.season==='summer').length,24);
 assert.equal(manifest.pedestrians.filter(p=>p.season==='winter').length,12);
 const ids=new Set();
 for(const group of ['pedestrians','vehicles'])for(const item of manifest[group]){
  assert(/^[a-z0-9][a-z0-9_-]*\.glb$/.test(item.file));assert(item.source&&item.license&&!ids.has(item.id));ids.add(item.id);
  const bytes=fs.readFileSync(path.join(group==='pedestrians'?actorDir:vehicleDir,item.file));
  const parsed=G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  if(group==='pedestrians'){
   const model=A.pedestrian(parsed);
   assert(model.skinned,'production pedestrian must use weighted skin');
   if(model.skinned){
    const rest=model.rest,walk=A.skinFrame(model,'walk',4);
    assert(walk.length===rest.length&&walk.every(Number.isFinite));
    let changed=0;for(let i=0;i<walk.length;i+=10)if(Math.abs(walk[i]-rest[i])+Math.abs(walk[i+1]-rest[i+1])+Math.abs(walk[i+2]-rest[i+2])>.001)changed++;
    assert(changed>100,'skinned walk pose did not deform the mesh');
    const palette=A.skinPalette(model,{a:4,b:5,t:0},1),pose=A.skinWithPalette(model,palette);
    assert.equal(pose.length,walk.length);let error=0,min=Infinity;
    for(let i=1;i<walk.length;i+=10)min=Math.min(min,walk[i]);
    for(let i=0;i<pose.length;i++)error=Math.max(error,Math.abs(pose[i]-walk[i]+(i%10===1?min:0)));
    assert(error<1e-4,'grounded palette CPU path differs from reference '+error);
    const original=model.palettes.idle.slice();
    const breathing=A.lifePose(model,model.palettes.idle,1.3,0);
    assert(breathing.every(Number.isFinite)&&breathing.some((x,i)=>Math.abs(x-original[i])>.001));
    const face=A.faceFrame(model,breathing,1);
    assert(face.length===68*30&&face.every(Number.isFinite),'missing face fit '+item.id);
    assert(A.faceFrame(model,breathing,2.08).length<face.length,'blink missing');
    assert.deepEqual(model.palettes.idle,original,'life pose mutated the cached palette');
    verifyCabin(model,item.id);
    for(const action of ['photo','umbrella','desk','door']){
     const idle=A.lifePose(model,model.palettes.idle,1.3,0,action==='desk'),p=A.actionPose(model,idle,action,1);
     assert(p.grip&&p.grip.every(Number.isFinite)&&p.palette.every(Number.isFinite),'missing weighted action grip '+item.id);
     const v=A.skinWithPalette(model,p.palette);assert(v.every(Number.isFinite));
     let changed=0;for(let i=0;i<idle.length;i++)changed+=Math.abs(idle[i]-p.palette[i]);assert(changed>.01);
     assert(Math.abs(p.grip[0])<.7&&p.grip[1]>.35&&p.grip[1]<1.4&&Math.abs(p.grip[2])<.7,'action grip outside body '+item.id);
    }
    for(let phase=0;phase<12;phase++)for(const g of [0,.5,1])for(const t of [0,.25,.5,.75]){
     const mid=A.skinWithPalette(model,A.skinPalette(model,{a:phase,b:(phase+1)%12,t},g));assert(mid.every(Number.isFinite));
     let low=Infinity;for(let i=1;i<mid.length;i+=10)low=Math.min(low,mid[i]);
     assert(Math.abs(low)<.04,'sole grounding error '+item.id+' phase '+phase+' t '+t+' gait '+g+' '+low);
    }
   }
  }else A.vehicle(parsed);
 }
 // Close-detail versions must obey the same physical cabin geometry.
 const closeManifest=new Function(fs.readFileSync(path.join(root,'close-people.js'),'utf8')+'\nreturn SofiaClosePeople;')();
 for(const item of closeManifest.pedestrians){
  const bytes=fs.readFileSync(path.join(actorDir,item.file));
  const parsed=G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  verifyCabin(A.pedestrian(parsed),item.id+' close');
 }
 console.log('Cabin passenger geometry verified for '+verifiedCabinModels+' standard and close-detail models');
 console.log('Imported actor contracts passed: GLB pose deltas, shared frames, bounds, retries and Python writer round trip');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
