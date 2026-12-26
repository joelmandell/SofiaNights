'use strict';
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../game/js/render3d.js'),'utf8');
function extract(name){
 const start=src.indexOf('  function '+name+'(');
 assert(start>=0,name);
 return src.slice(start,src.indexOf('\n  }',start)+4);
}
const draw=new Function('angle','reverse',`
const faces=[],quad=(a,b,c,d,n)=>faces.push({a,b,c,d,n}),shade=c=>c,rgb=c=>c;
${['carFrame','carBox','tractorDeck'].map(extract).join('\n')}
const F=carFrame(0,0,Math.cos(angle),Math.sin(angle));
carBox(F,-1,1,reverse?1:-1,reverse?-1:1,0,1,[]);
tractorDeck(F,1,1,1,0,[],.31,.64);
return faces;
`);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
for(const angle of [0,.45,Math.PI/2,3.8])for(const reverse of [false,true]){
 const faces=draw(angle,reverse);
 assert(faces.length>5);
 for(const [i,{a,b,c,d,n}] of faces.entries()){
  const u=sub(b,a),v=sub(c,a);
  const cross=u.map((_,j)=>u[(j+1)%3]*v[(j+2)%3]-u[(j+2)%3]*v[(j+1)%3]);
  assert(dot(cross,n)>0);
  assert(Math.abs(dot(cross,n)-Math.hypot(...cross))<1e-10);
  if(i<5)assert(dot(n,sub(a,[0,.5,0]))>0);
  for(const p of [a,b,c,d])assert(p.every(Number.isFinite));
 }
}
