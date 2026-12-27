#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game');
const read=n=>fs.readFileSync(path.join(root,'js',n+'.js'),'utf8');
const {SofiaAssets,SofiaHomes,SofiaGltf,BUILDINGS,Venues}=new Function(
  ['data','assets','homeassets','gltf','venues'].map(read).join('\n')+
  '\nreturn {SofiaAssets,SofiaHomes,SofiaGltf,BUILDINGS,Venues};')();
const three=read('render3d'),two=read('render');
const facing=three.slice(three.indexOf('function shopFacing('),three.indexOf('function shopLayout('));
const modelEmitter=three.slice(three.indexOf('function emitModel('),three.indexOf('/* One building into',three.indexOf('function emitModel(')));
const entrance=two.slice(two.indexOf('  entranceOf(b) {'),two.indexOf('  visitNearbyBakery(',two.indexOf('  entranceOf(b) {')));
const getModel=kind=>{
  const bytes=fs.readFileSync(path.join(root,'assets','models',SofiaAssets.modelFile(kind)));
  return SofiaGltf.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
};
const near=(a,b)=>Math.abs(a-b)<2e-5;
let vertices=0,cases=0;
for(const kind of ['theatre','ndk','nevsky']){
  const model=getModel(kind),[w,h]=BUILDINGS[kind].size,b={type:kind,x:30,y:40,w,h,state:'idle'};
  const cx=b.x+w/2,cz=b.y+h/2;
  for(const [ux,uy] of [[0,1],[1,0],[0,-1],[-1,0]]){
    // Isolate each real frontage orientation from unrelated city placement.
    const StreetGeometry={frontage:()=>({segment:{a:[cx+ux*2,cz+uy*2],dx:-uy,dy:ux,len:1}})};
    const {buildingFacing,emitModel,R}=new Function('SofiaAssets','SofiaHomes','StreetGeometry','BUILDINGS','Venues',
      facing+'\n'+modelEmitter+'\nclass R{'+entrance+'}\nreturn {buildingFacing,emitModel,R};')(
        SofiaAssets,SofiaHomes,StreetGeometry,BUILDINGS,Venues);
    const angle=buildingFacing(b),door=new R().entranceOf(b),venue=kind!=='nevsky';
    if(venue){
      assert(door&&door.style===kind);
      assert.equal(door.ux,ux);assert.equal(door.uy,uy);
      assert.equal(Math.round(Math.sin(angle)),door.ux);
      assert.equal(Math.round(Math.cos(angle)),door.uy);
    }else{
      assert.equal(angle,0,'unrelated landmark orientation changed');
      assert.equal(door,null);
    }
    const co=Math.cos(angle),si=Math.sin(angle),swap=Math.abs(si)>.5;
    const scale=Math.min((w-.12)/model.size[swap?2:0],(h-.12)/model.size[swap?0:2]);
    const v=emitModel(b,model),P=model.pos.data,I=model.idx&&model.idx.data;
    const N=model.nrm&&model.nrm.data;
    const nrmScale=model.nrm&&model.nrm.normalized?(model.nrm.bytes===2?1/32767:1/255):1;
    for(let i=0,o=0;o<v.length;i++,o+=10){
      const j=I?I[i]:i;
      assert(v[o]>=b.x-.00001&&v[o]<=b.x+w+.00001&&v[o+2]>=b.y-.00001&&v[o+2]<=b.y+h+.00001,
        'rotated mesh left its footprint '+kind);
      const dx=P[j*3]-model.centre[0],dz=P[j*3+2]-model.centre[1];
      assert(near((v[o]-cx)*co-(v[o+2]-cz)*si,dx*scale),'side geometry rotated incorrectly');
      assert(near((v[o]-cx)*si+(v[o+2]-cz)*co,dz*scale),'authored front not facing interaction side');
      const nx=N?N[j*3]*nrmScale:0,ny=N?N[j*3+1]*nrmScale:1,nz=N?N[j*3+2]*nrmScale:0;
      const len=Math.hypot(nx,ny,nz)||1;
      assert(near(v[o+3],(nx*co+nz*si)/len)&&near(v[o+4],ny/len)&&near(v[o+5],(-nx*si+nz*co)/len),'normal rotation changed lighting direction');
      vertices++;
    }
    cases++;
  }
}
assert.equal(cases,12);
console.log('Real authored landmark entrance orientation passed:',{cases,vertices});
