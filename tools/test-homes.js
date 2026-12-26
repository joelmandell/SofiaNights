#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game/js');
const H=new Function(fs.readFileSync(path.join(root,'homeassets.js'),'utf8')+'\nreturn SofiaHomes;')();
const ids=new Set();
for(const [type,f] of Object.entries(H.families)){
 for(let n=0;n<6;n++){
  const p=H.profile(type,n);assert(!ids.has(p.id));ids.add(p.id);
  assert.deepEqual(p,H.profile(type,n+6));
  for(let lv=1;lv<=3;lv++){
   const m=H.mesh(type,n,lv,true),far=H.mesh(type,n,lv,false),v=m.vertices;
   assert(m.triangles<=2500&&m.triangles>10,type+' triangle budget '+m.triangles);
   assert(far.triangles<m.triangles,type+' far LOD');
   assert.equal(H.mesh(type,n,lv,true),m,'cache');
   for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    const facing=H.orientation(...f.size,a),co=Math.cos(facing),si=Math.sin(facing);
    for(const vertices of [m.vertices,far.vertices])for(let i=0;i<vertices.length;i+=10){
     assert(Math.abs(vertices[i]*co+vertices[i+2]*si)<=f.size[0]/2+1e-6,'rotated x footprint');
     assert(Math.abs(-vertices[i]*si+vertices[i+2]*co)<=f.size[1]/2+1e-6,'rotated z footprint');
    }
   }
   for(let i=0;i<v.length;i+=10){
    assert(v.subarray(i,i+10).every(Number.isFinite));
    assert(Math.abs(v[i])<=f.size[0]/2+1e-6&&Math.abs(v[i+2])<=f.size[1]/2+1e-6,'plot overflow '+type);
    assert(v[i+1]>=0,'below ground');
    assert(Math.abs(Math.hypot(v[i+3],v[i+4],v[i+5])-1)<1e-5,'normal');
   }
  }
 }
}
assert.equal(ids.size,36);
assert.equal(H.mesh('constructor',0),null);
console.log('Residential asset contracts passed: 36 profiles, three levels, two LODs, bounds and triangle budgets');

assert.equal(H.orientation(1,1,Math.PI/2),Math.PI/2);
assert.equal(H.orientation(2,1,Math.PI/2),0);
assert.equal(H.orientation(2,1,Math.PI),Math.PI);
assert(H.entrance.height>.245&&H.entrance.groundFloor>H.entrance.height);

for(const type of Object.keys(H.families))for(let v=0;v<6;v++){
 const m=H.mesh(type,v,2,true);
 for(const angle of [0,Math.PI])for(const night of [true,false]){
  const p=H.projected(m,{angle,night});assert(p.faces.length>0&&p.bounds.every(Number.isFinite));
  assert(p.bounds[2]>p.bounds[0]&&p.bounds[3]>p.bounds[1]);
  assert(p.faces.every((f,i)=>f.col.every(c=>c>=0&&c<=255)&&(i===0||f.depth>=p.faces[i-1].depth)));
 }
}

// Compare the cached placement buffer against the original double-precision
// transform followed by a single Float32 conversion at upload. Rivals still
// need the full precision for a subsequent non-uniform lot resize.
const renderer=fs.readFileSync(path.join(root,'render3d.js'),'utf8');
const transform=renderer.match(/function placeHomeVertices\([\s\S]*?\n  \}/)[0];
const place=new Function('return '+transform)();
for(const type of Object.keys(H.families))for(const detail of [false,true]){
 const a=H.mesh(type,2,2,detail).vertices,original=a.slice();
 for(const angle of [0,Math.PI/2,Math.PI,1.5*Math.PI]){
  const co=Math.cos(angle),si=Math.sin(angle),cx=23.5,cz=72.5;
  const prefix=[1,.1,3,0,1,0,.7,.5,.3,0],expected=prefix.slice();
  for(let i=0;i<a.length;i+=10)expected.push(cx+a[i]*co+a[i+2]*si,a[i+1],cz-a[i]*si+a[i+2]*co,
   a[i+3]*co+a[i+5]*si,a[i+4],-a[i+3]*si+a[i+5]*co,a[i+6],a[i+7],a[i+8],a[i+9]);
  for(const rival of [false,true]){
   const BufferType=rival?Float64Array:Float32Array;
   assert.deepEqual(place(prefix,a,co,si,cx,cz,rival),new BufferType(expected));
  }
 }
 assert.deepEqual(a,original);
}

// Both triangles of every window must decode to one light level and
// shared corner coordinates, including when projected for the menu.
for(const type of Object.keys(H.families)){
 const mesh=H.mesh(type,0,1,true),v=mesh.vertices;
 let windows=0;
 for(let i=9;i<v.length;i+=30){
  if(v[i]>-32)continue;
  const level=-v[i]-32;
  assert(level>=0&&level<=1);
  [0,1,3,0,3,2].forEach((corner,j)=>assert(Math.abs(-v[i+j*10]-32-2*corner-level)<1e-5));
  windows++;i+=30;
 }
 assert(windows>=4);
}
