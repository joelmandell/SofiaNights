'use strict';
// Exercise the installed guard at both levels of detail. Contact checks
// measure actual skinned fingertips against the keyboard in hallway space.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game=path.join(__dirname,'../game');
const code=['gltf','imported-assets','close-people','actorassets'].map(n=>fs.readFileSync(path.join(game,'js',n+'.js'),'utf8')).join('\n');
const {G,A}=new Function(code+';return {G:SofiaGltf,A:SofiaActorAssets}')();
for(const registry of [A.registry,A.closeRegistry]){
 const file=registry.pedestrianEntry(0,'summer').file;
 const b=fs.readFileSync(path.join(game,'assets/actors',file));
 const model=A.pedestrian(G.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
 const idle=model.palettes.idle.slice(),hits=[0,0],pressed=new Set();
 const wrists=[model.arms.L.wrist,model.arms.R.wrist];
 const vertices=wrists.map(id=>{
  const list=[];
  for(let i=0;i<model.count;i++)if(model.joints.data[i*4]===id)list.push(i*10);
  return list;
 });
 let last=null;
 for(let tick=0;tick<72;tick++){
  const {mesh,keys,palette}=A.deskPose(model,tick/12);
  assert.equal(keys.length,2);
  assert(palette.every(Number.isFinite));
  for(let i=0;i<2;i++){
   const key=keys[i];
   let low=Infinity,x,z;
   for(const k of vertices[i]){
    const a=mesh[k]*.35,y=mesh[k+1]*.35-.061,c=mesh[k+2]*.34-.429;
    assert(i?a<0:a>0,'hands crossed');
    assert(y>.168,'hand penetrated desk');
    if(c>-.35&&y<low){low=y;x=a;z=c;}
   }
   assert(low>.1759,'finger through keyboard body');
   if(key.stroke<.999)continue;
   assert(tick<48,'typing through the monitor glance');
   assert.notEqual(i,last,'repeated stroke on same hand');
   last=i;hits[i]++;
   assert(Math.abs(low-.177)<.001,'missed key contact');
   assert(Math.abs(x-(key.col-5)*.012)<=.0061);
   assert(Math.abs(z-(-.34+key.row*.012))<=.0061);
   assert(key.col>=0&&key.col<11&&key.row>=0&&key.row<4);
   pressed.add(key.col+','+key.row);
  }
 }
 assert.deepEqual(hits,[6,6]);assert(pressed.size>=6);
 const head=model.arms.head.id*12;
 const yawAt=t=>A.deskPose(model,t).palette[head+2];
 assert(Math.abs(yawAt(5)-yawAt(11))>.6,'missing glance between monitors');
 assert.deepEqual(model.palettes.idle,idle);
 console.log(file,'verified',hits,'typing strokes across',pressed.size,'keys');
}
