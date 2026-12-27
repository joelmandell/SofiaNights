#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game');
const read=name=>fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
const src=read('render3d');
const code=['util','streets','gltf','wheel-ranges','verified-wheel-ranges','imported-assets','actorassets','vehicleassets'].map(read).join('\n');
const draw=src.slice(src.indexOf('  const wheelPoseScratch='),src.indexOf('  const DECAL ='));
const check=new Function('input','assert',code+`
return (async()=>{
const api=SofiaActorAssets;
const {passengerDraw,fitFor}=(function(SofiaActorAssets){
  const sun={night:0},out=[],boxes=[],canImport=Boolean,noteImported=()=>{},firstPerson=()=>false;
  const rgb=()=>[.4,.5,.6],carBox=(F,...box)=>boxes.push(box);
  ${src.slice(src.indexOf('  function carFrame('),src.indexOf('  function carBox('))}
  ${draw}
  return {fitFor:carWheelFit,passengerDraw(model,kind,travel){
    out.length=boxes.length=0;
    SofiaActorAssets.registry.vehicle=()=>model;
    carBody(0,0,1,0,kind,null,travel,true);
    return {out,boxes};
  }};
})({...api,registry:{}});
// The imported passenger-car GLBs have solid dark caps over the axles.
// Sweep both full locks through a tyre rotation and compare the OUTER
// rim face with the cap, not simply the wheel centres.
function verifyWheelFit(model,kind,file){
 const [width,height,length]=model.authoredSize;
 const dim=VehicleGeometry.size(kind);
 const scale=Math.min(dim.l*2/(length*1.026),dim.w*2/(width*1.022));
 const W=width*scale*.5,L=length*scale*.5,h=height*scale;
 const a=model.vertices,fit=fitFor(model);
 assert.equal(passengerDraw(model,kind,{turn:1,blink:0}).boxes.length,0,file+' lamp blink did not turn off');
 assert.equal(fit,fitFor(model),'repeated fit allocated a new result');
 const axles=model.wheelGroups.map(g=>{
  const [x,y,z]=g.center,sign=Math.sign(x),rim=[],wells=[];
  for(const r of g.ranges)for(let v=r.startVertex;v<r.startVertex+r.vertexCount;v++){
   assert(!fit.well[v],file+' fixed mask includes a rolling triangle');
   const i=v*10;
   if(Math.abs(a[i+6]-.6)<.001&&sign*a[i]>Math.abs(x))rim.push(i);
  }
  for(let i=0;i<a.length;i+=10){
   if(Math.abs(a[i+6]-.055)>.001||Math.abs((a[i]-x)*W/scale*sign-.084)>.002)continue;
   const d=Math.hypot((a[i+1]-y)*height,(a[i+2]-z)*length*.5);
   if(d>.30&&d<.353)wells.push(i);
  }
  assert(rim.length>50&&wells.length>50,file+' missing alloy or cap');
  return {g,sign,rim,wells};
 });
 let minGap=Infinity,maxGap=-Infinity,minRim=Infinity;
 for(const steer of [-.46,0,.46])for(let f=0;f<24;f++){
  const distance=f*Math.PI/12*model.wheelGroups[0].radiusNormY*h;
  const {out,boxes}=passengerDraw(model,kind,{wheelDistance:distance,steer,turn:Math.sign(steer),blink:1,braking:true});
  assert.equal(out.length,a.length);
  for(const {g,sign,rim,wells} of axles){
   let bottom=Infinity;
   for(const r of g.ranges)for(let i=r.startVertex;i<r.startVertex+r.vertexCount;i++)bottom=Math.min(bottom,out[i*10+1]);
   minGap=Math.min(minGap,bottom-.030);maxGap=Math.max(maxGap,bottom-.030);
   const inner=Math.min(...rim.map(i=>-sign*out[i+2]));
   const cap=Math.max(...wells.map(i=>-sign*out[i+2]));
   minRim=Math.min(minRim,inner-cap);
   if(steer&&g.center[2]>0){
    // Project the untagged flank triangles onto (forward,height). A ray
    // normal to the body through any outer rim vertex must clear paint
    // and fixed trim, including the recessed wheel-well cap.
    for(let i=0;i<out.length;i+=30){
     if(Math.max(out[i],out[i+10],out[i+20])<g.center[2]*L-.26*scale||Math.min(out[i],out[i+10],out[i+20])>g.center[2]*L+.26*scale)continue;
     if(Math.min(out[i+1],out[i+11],out[i+21])>.030+.55*scale)continue;
     if(Math.max(-sign*out[i+2],-sign*out[i+12],-sign*out[i+22])<inner||model.wheelRuns.some(r=>r.startVertex<=i/10&&i/10<r.endVertex))continue;
     const ab=out[i+10]-out[i],ac=out[i+20]-out[i],bb=out[i+11]-out[i+1],bc=out[i+21]-out[i+1];
     const det=ab*bc-ac*bb;
     if(Math.abs(det)<1e-12)continue;
     for(const k of rim){
      const u=((out[k]-out[i])*bc-(out[k+1]-out[i+1])*ac)/det;
      const v=((out[k+1]-out[i+1])*ab-(out[k]-out[i])*bb)/det;
      if(u<0||v<0||u+v>1)continue;
      const plane=out[i+2]+u*(out[i+12]-out[i+2])+v*(out[i+22]-out[i+2]);
      const gap=sign*(plane-out[k+2]);
      assert(gap>=0,file+' outer face blocked by triangle at vertex '+i/10);
     }
    }
   }
  }
  assert.equal(boxes.length,steer?3:0,file+' surplus brake or turn lamp');
  for(const [u0,u1,v0,v1,y0,y1] of boxes){
   assert(v0*steer>0&&v1*steer>0,file+' wrong turn direction');
   assert(Math.max(Math.abs(v0),Math.abs(v1))<dim.w&&Math.max(Math.abs(u0),Math.abs(u1))<dim.l,file+' lamp extends outside footprint');
   assert(y1>y0&&y1-y0<.055*scale&&Math.abs(v1-v0)<.115*scale&&u1-u0<.12*scale,file+' oversized indicator');
  }
 }
 console.log(file,{minGap,maxGap,minRim});
 assert(minGap>-1e-6&&maxGap<.00075,file+' tread clearance '+minGap+'..'+maxGap);
 assert(minRim>.0005,file+' rim clips a cap at full lock: '+minRim);
}
let count=0;
for(const entry of SofiaActorManifest.vehicles){
 const {file,kind}=entry;
 if(kind!=='hatch'&&kind!=='sedan')continue;
 const buf=input(file);
 const model=api.vehicle(await SofiaVerifiedWheelRanges.attach(buf,SofiaGltf.parse(buf),'assets/actors/'+file));
 assert.equal(model.wheelRangeStatus,'verified');
 verifyWheelFit(model,kind,file);count++;
}
assert.equal(count,12);
console.log(count+' passenger models passed 24 tread phases, both locks, straight, signals and brake lights');
})()
`);
check(file=>{
 const b=fs.readFileSync(path.join(root,'assets/actors',file));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
},assert).catch(e=>{console.error(e);process.exitCode=1;});
