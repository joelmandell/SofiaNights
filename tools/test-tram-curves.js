'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tr=fleet[0];
fleet.splice(1);
let steps=0,maxTurn=0;
for(const route of Trams.routes)for(const path of route.paths){
 let before=Trams.__pointAt(path,0);
 for(let s=.02;s<=path.len;s+=.02){
  const p=Trams.__pointAt(path,s);
  const dot=p.dx*before.dx+p.dy*before.dy;
  assert(Math.abs(Math.hypot(p.dx,p.dy)-1)<1e-8);
  const turn=Math.acos(Math.min(1,Math.abs(dot)));
  assert(turn<.06,route.num+' coach snapped at '+s);
  maxTurn=Math.max(turn,maxTurn);
  before=p;steps++;
 }
}
for(const num of ['3','4']){
 const route=Trams.routes.find(r=>r.num===num),path=route.paths.find(p=>p.pts[0][0]===8.75);
 Object.assign(tr,{route,path,s:path.cum[1]-.01,dir:1,bodySign:1,speed:.4,dwell:0,at:null,wheelDistance:2,travelDistance:2});
 let a=Trams.list()[0],reverse=false;
 for(let i=0;i<220;i++){
  Trams.update(.05);
  const b=Trams.list()[0];
  assert((a.dx*b.dx+a.dy*b.dy)*a.bodySign*b.bodySign>.99,'body flipped at turnback');
  assert(Math.cos(b.sweepFrom.ang-Math.atan2(b.dy,b.dx))>.99,"false rotation in traffic sweep");
  assert(Math.abs(b.wheelDistance-a.wheelDistance-(b.distance-a.distance)*a.bodySign)<1e-8);
  if(b.bodySign<0&&b.wheelDistance<a.wheelDistance)reverse=true;
  a=b;
 }
 assert(reverse,'tram did not roll back');
}
console.log({steps,maxTurnDegrees:maxTurn*180/Math.PI});
`)(assert);
