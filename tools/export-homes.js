#!/usr/bin/env node
'use strict';
// Export exactly the residential geometry used by the game as portable GLB.
// No external dependencies or network. Outputs are tooling artifacts, not
// automatically shipped in the APK (the runtime already has this geometry).
const fs=require('node:fs'),path=require('node:path');
const H=new Function(fs.readFileSync(path.join(__dirname,'../game/js/homeassets.js'),'utf8')+'\nreturn SofiaHomes;')();
function encode(m){
 const v=m.vertices,n=v.length/10;
 const pos=Buffer.alloc(n*12),norm=Buffer.alloc(n*12),color=Buffer.alloc(n*4),em=Buffer.alloc(n*4);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<n;i++){
  const j=i*10;
  for(let k=0;k<3;k++){
   pos.writeFloatLE(v[j+k],i*12+k*4);norm.writeFloatLE(v[j+k+3],i*12+k*4);
   color[i*4+k]=Math.round(v[j+k+6]*255);min[k]=Math.min(min[k],v[j+k]);max[k]=Math.max(max[k],v[j+k]);
  }
  color[i*4+3]=255;em.writeFloatLE(v[j+9],i*4);
 }
 // Existing SofiaGltf supports tightly packed RGB (not RGBA). Use FLOAT RGB.
 const rgb=Buffer.alloc(n*12);
 for(let i=0;i<n;i++)for(let k=0;k<3;k++)rgb.writeFloatLE(v[i*10+6+k],i*12+k*4);
 const views=[];let offset=0;
 for(const b of [pos,norm,rgb,em]){views.push({buffer:0,byteOffset:offset,byteLength:b.length});offset+=b.length;}
 const bin=Buffer.concat([pos,norm,rgb,em]);
 const doc={asset:{version:'2.0',generator:'SofiaNights homeassets',extras:{source:m.source,axis:m.axis,anchor:m.anchor}},
  scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{name:m.id,primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2,_EMISSIVE:3},mode:4}]}],
  buffers:[{byteLength:bin.length}],bufferViews:views,
  accessors:[{bufferView:0,componentType:5126,count:n,type:'VEC3',min,max},
   {bufferView:1,componentType:5126,count:n,type:'VEC3'},{bufferView:2,componentType:5126,count:n,type:'VEC3'},
   {bufferView:3,componentType:5126,count:n,type:'SCALAR'}]};
 let js=Buffer.from(JSON.stringify(doc));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);
 const header=Buffer.alloc(12);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+js.length+8+bin.length,8);
 const chunk=(type,b)=>{const h=Buffer.alloc(8);h.writeUInt32LE(b.length,0);h.writeUInt32LE(type,4);return Buffer.concat([h,b]);};
 return Buffer.concat([header,chunk(0x4e4f534a,js),chunk(0x004e4942,bin)]);
}
function run(out){
 fs.mkdirSync(out,{recursive:true});const manifest=[];
 for(const type of Object.keys(H.families))for(let v=0;v<6;v++)for(const detail of [true,false]){
  const m=H.mesh(type,v,2,detail),name=m.id+(detail?'-near':'-far')+'.glb',bytes=encode(m);
  fs.writeFileSync(path.join(out,name),bytes);manifest.push({name,type,variant:v,level:2,lod:detail?'near':'far',triangles:m.triangles,footprint:m.footprint,source:m.source,axis:m.axis,anchor:m.anchor});
 }
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log('Exported '+manifest.length+' residential GLBs to '+out);
}
if(require.main===module)run(process.argv[2]||path.join(__dirname,'../dist/home-models'));
module.exports={encode,H};
