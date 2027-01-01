'use strict';
// Exact bounded rigid-translation format oracle. Not a game playback pass.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const files=['gltf','actorassets'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const code=files.map(name=>fs.readFileSync(path.join(root,'game/js',name+'.js'),'utf8')).join('\n');
const {G,A}=new Function(code+'\nreturn {G:SofiaGltf,A:SofiaActorAssets};')();
// Independent deterministic non-indexed cuboid fixture, no local asset dependency.
function generated(){
 const corners=[[-.5,-1.5,-1],[.5,-1.5,-1],[.5,1.5,-1],[-.5,1.5,-1],[-.5,-1.5,1],[.5,-1.5,1],[.5,1.5,1],[-.5,1.5,1]];
 const faces=[[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[0,1,5,4],[0,-1,0]],[[3,7,6,2],[0,1,0]]];
 const pos=[],nrm=[],col=[];
 for(const [ids,normal] of faces)for(const k of [0,1,2,0,2,3]){pos.push(...corners[ids[k]]);nrm.push(...normal);col.push(.2,.4,.8);}
 const values=[pos,nrm,col,[0,.5,1],[1,3,-2,3,4,2,4,2,-1]],views=[],accessors=[],parts=[];
 let off=0;
 values.forEach((v,i)=>{
  const b=Buffer.alloc(v.length*4);v.forEach((x,k)=>b.writeFloatLE(x,k*4));parts.push(b);
  views.push({buffer:0,byteOffset:off,byteLength:b.length});off+=b.length;
  const a={bufferView:i,componentType:5126,count:i<3?36:3,type:i===3?'SCALAR':'VEC3'};
  if(i===0){a.min=[-.5,-1.5,-1];a.max=[.5,1.5,1];}
  if(i===3){a.min=[0];a.max=[1];}accessors.push(a);
 });
 const d={asset:{version:'2.0',generator:'Smålänning fixed translation exporter'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,translation:[1,3,-2]}],
 meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},mode:4}]}],buffers:[{byteLength:off}],bufferViews:views,accessors,
 animations:[{samplers:[{input:3,output:4,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}]};
 let j=Buffer.from(JSON.stringify(d));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
 const h=Buffer.alloc(28);h.writeUInt32LE(0x46546c67);h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+off,8);
 h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4e4f534a,16);h.writeUInt32LE(off,20);h.writeUInt32LE(0x004e4942,24);
 return Buffer.concat([h.subarray(0,20),j,h.subarray(20),...parts]);
}
const bytes=generated();
assert(bytes.length>=28&&bytes.length<=65536);
assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);
assert.equal(bytes.readUInt32LE(8),bytes.length);
const jsonLength=bytes.readUInt32LE(12);assert.equal(jsonLength%4,0);assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
const doc=JSON.parse(bytes.subarray(20,20+jsonLength).toString('utf8'));
const binLength=bytes.readUInt32LE(20+jsonLength);assert.equal(bytes.readUInt32LE(24+jsonLength),0x004e4942);
const bin=bytes.subarray(28+jsonLength);assert.equal(binLength,bin.length);
assert.equal(doc.asset.version,'2.0');assert.equal(doc.asset.generator,'Smålänning fixed translation exporter');
assert.equal(doc.scene,0);assert.deepEqual(doc.scenes,[{nodes:[0]}]);
assert.deepEqual(doc.nodes,[{mesh:0,translation:[1,3,-2]}]);
assert.equal(doc.meshes.length,1);assert.equal(doc.meshes[0].primitives.length,1);
const p=doc.meshes[0].primitives[0];
assert.deepEqual(p,{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},mode:4});
assert.equal(doc.skins,undefined);assert.equal(p.targets,undefined);
assert.equal(doc.buffers.length,1);assert.equal(doc.buffers[0].byteLength,bin.length);
assert.equal(doc.bufferViews.length,5);assert.equal(doc.accessors.length,5);
const n=36,part=n*12,count=[n,n,n,3,3],offset=[0,part,2*part,3*part,3*part+12],length=[part,part,part,12,36];
for(let i=0;i<5;i++){
 const a=doc.accessors[i],v=doc.bufferViews[i];
 assert.equal(a.bufferView,i);assert.equal(a.componentType,5126);assert.equal(a.count,count[i]);assert.equal(a.type,i===3?'SCALAR':'VEC3');
 assert.deepEqual(v,{buffer:0,byteOffset:offset[i],byteLength:length[i]});
}
const read=i=>Array.from({length:length[i]/4},(_,j)=>bin.readFloatLE(offset[i]+j*4));
const positions=read(0),normals=read(1),colors=read(2),times=read(3),values=read(4);
assert(positions.every(Number.isFinite)&&normals.every(Number.isFinite)&&colors.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
assert.deepEqual(doc.accessors[3].min,[0]);assert.deepEqual(doc.accessors[3].max,[1]);
assert.deepEqual(times,[0,.5,1]);assert.deepEqual(values,[1,3,-2,3,4,2,4,2,-1]);
assert.deepEqual(doc.animations,[{samplers:[{input:3,output:4,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}]);
const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
for(let i=0;i<positions.length;i++) {let k=i%3;low[k]=Math.min(low[k],positions[i]);high[k]=Math.max(high[k],positions[i]);}
assert.deepEqual(doc.accessors[0].min,low);assert.deepEqual(doc.accessors[0].max,high);
assert.deepEqual(high.map((x,i)=>x-low[i]),[1,3,2]);
// Independent reference: sample time in seconds, clamp, interpolate by key interval.
function sample(t){
 t=Math.max(times[0],Math.min(times.at(-1),t));
 let i=times.findIndex(q=>q>=t);if(i<=0)return values.slice(0,3);
 const w=(t-times[i-1])/(times[i]-times[i-1]);
 return values.slice((i-1)*3,i*3).map((a,k)=>a+(values[i*3+k]-a)*w);
}
const expected=[[-.1,[1,3,-2]],[0,[1,3,-2]],[.25,[2,3.5,0]],[.5,[3,4,2]],[.75,[3.5,3,.5]],[1,[4,2,-1]],[1.1,[4,2,-1]]];
for(const [t,pos] of expected)assert.deepEqual(sample(t),pos);
const ab=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),m=G.parse(ab);
assert.equal(m.tris,12);assert.equal(m.count,36);assert.deepEqual([...m.pos.data],positions);assert.deepEqual([...m.nrm.data],normals);assert.deepEqual([...m.col.data],colors);
assert.equal(m.animations,undefined);assert.equal(m.skin,undefined);
assert(m.rigidTranslation);assert.deepEqual(m.rigidTranslation.times,times);assert.deepEqual(m.rigidTranslation.translations,values);
assert.throws(()=>A.vehicle(m),/static/);assert.throws(()=>A.pedestrian(m),/rigid/);
const rigid=A.rigidActor(m),untouched=rigid.vertices.slice();
assert.equal(rigid.triangles,12);assert.equal(rigid.vertices.length,360);assert.deepEqual(rigid.authoredSize,[1,3,2]);
for(let i=0;i<rigid.vertices.length;i+=10)assert.deepEqual([...rigid.vertices.slice(i,i+3)],positions.slice(i/10*3,i/10*3+3));
for(const [t,pos] of expected){
 assert.deepEqual(A.rigidTranslationAt(rigid,t),pos);
 assert.deepEqual(untouched,rigid.vertices,'evaluation does not modify shared vertex data');
}
assert.throws(()=>A.rigidTranslationAt(rigid,NaN),/time/);
function rebuild(change,patch){
 const d=structuredClone(doc),b=Buffer.from(bin);change(d);if(patch)patch(b);
 let j=Buffer.from(JSON.stringify(d));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
 const h=Buffer.alloc(28);h.writeUInt32LE(0x46546c67);h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+b.length,8);
 h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4e4f534a,16);h.writeUInt32LE(b.length,20);h.writeUInt32LE(0x004e4942,24);
 const result=Buffer.concat([h.subarray(0,20),j,h.subarray(20),b]);return result.buffer.slice(result.byteOffset,result.byteOffset+result.byteLength);
}
const negatives=[
 [d=>d.nodes.push({mesh:0})],
 [d=>d.scenes.push({nodes:[0]})],
 [d=>d.nodes[0].children=[]],
 [d=>d.meshes[0].primitives[0].targets=[]],
 [d=>d.nodes[0].matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]],
 [d=>d.animations[0].channels[0].target.path='rotation'],
 [d=>d.animations[0].channels.push(d.animations[0].channels[0])],
 [d=>d.animations[0].samplers[0].interpolation='STEP'],
 [d=>d.nodes[0].translation[0]++],
 [d=>d.bufferViews[4].byteOffset-=4],
 [d=>d.accessors[3].count=9],
 [d=>{},b=>b.writeFloatLE(0,offset[3]+4)],
 [d=>{},b=>b.writeFloatLE(NaN,offset[4]+12)],
 [d=>d.accessors[0].min[0]++],
 [d=>delete d.animations],
 [d=>delete d.asset.generator],
 [d=>d.asset.generator='other'],
 [d=>d.nodes[0].scale=[1,1,1]],
 [d=>d.accessors[4].normalized=true]
];
for(const [change,patch] of negatives)assert.throws(()=>G.parse(rebuild(change,patch)),/rigid translation|unskinned animation/);
// Float32 JSON bounds and initial translation may legitimately be decimal.
const fractional=G.parse(rebuild(d=>{
 d.nodes[0].translation[0]=.1;d.accessors[3].max=[.9];
 d.accessors[0].min[0]=-.1;
},b=>{
 b.writeFloatLE(.1,offset[4]);b.writeFloatLE(.9,offset[3]+8);
 for(let i=0;i<positions.length;i+=3)if(positions[i]===low[0])b.writeFloatLE(-.1,i*4);
}));
assert.equal(A.rigidTranslationAt(A.rigidActor(fractional),0)[0],Math.fround(.1));
assert.equal(fractional.rigidTranslation.times[2],Math.fround(.9));
assert.equal(fractional.min[0],Math.fround(-.1));
const extra=Buffer.concat([bytes,Buffer.from([0,0,0,0,1,2,3,4])]);extra.writeUInt32LE(extra.length,8);
assert.throws(()=>G.parse(extra.buffer.slice(extra.byteOffset,extra.byteOffset+extra.byteLength)),/rigid translation/);
console.log(JSON.stringify({fixture:'self-contained rigid translation GLB regression',sha256:hash(bytes),triangles:rigid.triangles,
 authorSpaceMetres:true,samples:expected,negativeCases:negatives.length,staticVehicleRejected:true,staticPedestrianRejected:true,
 runtimeParserAndEvaluatorVerified:true,gameRenderPlaybackVerified:false}));
