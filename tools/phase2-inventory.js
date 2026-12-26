#!/usr/bin/env node
'use strict';
// An audit of actual shipped assets, not a count of procedural recipes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const game=path.join(__dirname,'../game'),folder=path.join(game,'assets/actors');
const js=n=>fs.readFileSync(path.join(game,'js',n+'.js'),'utf8');
// actorassets initializes its registry from SofiaActorManifest at evaluation
// time, so the generated manifest must be evaluated before the registry.
const {G,V,A,M,C}=new Function([js('gltf'),js('imported-assets'),js('close-people'),js('actorassets'),js('vehicleassets')].join('\n')+'\nreturn {G:SofiaGltf,V:SofiaVehicles,A:SofiaActorAssets,M:SofiaActorManifest,C:SofiaClosePeople};')();
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=JSON.parse(fs.readFileSync(path.join(folder,'reviewed-manifest.json'),'utf8'));
const records=[],ids=new Set(),files=new Set(),hashes=new Set(),profiles=new Set(),shapes=new Map();
const counts={summer:0,winter:0,sedan:0,hatch:0,taxi:0,police:0,van:0,semi:0,bus:0,trolleybus:0,tram:0};
assert.deepEqual(C.pedestrians.map(p=>[p.id,p.season]),M.pedestrians.map(p=>[p.id,p.season]));
const close=C.pedestrians.map((p,i)=>({...M.pedestrians[i],file:p.file,id:p.id+'-close',baseId:p.id}));
for(const group of ['pedestrians','vehicles','close'])for(const item of group==='close'?close:M[group]){
 assert(!ids.has(item.id)&&!files.has(item.file),'duplicate asset identity');ids.add(item.id);files.add(item.file);
 assert(item.license&&item.source,'missing provenance');
 const original=source[group==='close'?'pedestrians':group].find(p=>p.id===(item.baseId||item.id));
 assert(original&&original.license===item.license&&original.source===item.source,'source/runtime manifest mismatch');
 const b=fs.readFileSync(path.join(folder,item.file)),digest=sha(b);
 assert(!hashes.has(digest),'identical GLB files');hashes.add(digest);
 const m=G.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 if(group==='close')assert(m.idx&&m.tris>13000&&m.tris<=16500,item.id);
 else assert(m.tris<=3000&&m.tris>0,'triangle cap '+item.id);
 const shape=[];
 for(let i=0;i<m.pos.data.length;i+=3)shape.push([0,1,2].map(j=>Math.round(m.pos.data[i+j]*1e5)).join(','));
 // Order independent and ignores colours, normals and metadata.
 const geometrySha256=sha([...new Set(shape)].sort().join(';'));
 const duplicateOf=shapes.get(geometrySha256)||null;shapes.set(geometrySha256,item.id);
 const type=group==='vehicles'?item.kind:item.season;
 assert(Object.hasOwn(counts,type),'invalid kind/season');if(group!=='close')counts[type]++;
 if(group==='vehicles'){
  const key=item.kind+'|'+item.profile;
  assert(!profiles.has(key)&&V.profiles[item.kind]?.some(p=>p.id===item.profile),'unknown/duplicate vehicle profile');profiles.add(key);
  A.vehicle(m);
 }else{
  assert(m.skin&&m.animations.some(a=>a.name==='walk')&&m.animations.some(a=>a.name==='idle'),'unskinned production pedestrian');
  A.pedestrian(m);
 }
 records.push({id:item.id,file:item.file,group,type,profile:item.profile??null,bytes:b.length,sha256:digest,geometrySha256,duplicateOf,
  vertices:m.count,triangles:m.tris,dimensions:m.size,joints:m.skin?.joints.length??0,clips:(m.animations||[]).map(a=>a.name),
  source:item.source,license:item.license,lod:group==='close'?'close-up':'near; procedural fallback at distance'});
}
assert.equal(M.pedestrians.length,36);assert.equal(M.vehicles.length,40);
assert.deepEqual(counts,{summer:24,winter:12,sedan:6,hatch:6,taxi:2,police:2,van:6,semi:4,bus:5,trolleybus:3,tram:6});
assert.deepEqual(fs.readdirSync(folder).filter(n=>n.endsWith('.glb')).sort(),[...files].sort(),'orphan/missing runtime GLB');
const report={counts,closePeople:close.length,total:records.length,bytes:records.reduce((n,r)=>n+r.bytes,0),triangleRange:[Math.min(...records.map(r=>r.triangles)),Math.max(...records.map(r=>r.triangles))],
 uniqueGeometry:shapes.size,exactGeometryDuplicates:records.filter(r=>r.duplicateOf).map(r=>[r.id,r.duplicateOf]),records,
 caveat:'Position hashes detect exact rounded-coordinate duplicates, not visual similarity. Visual and physical Android approval are separate.'};
const out=process.argv[2]||path.join(__dirname,'../dist/phase2-inventory.json');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log('Phase 2 inventory:',JSON.stringify({counts:report.counts,total:report.total,bytes:report.bytes,triangleRange:report.triangleRange,uniqueGeometry:report.uniqueGeometry,duplicates:report.exactGeometryDuplicates}));
assert.equal(report.exactGeometryDuplicates.length,0,'colour/metadata-only geometry duplicates; review and replace');
