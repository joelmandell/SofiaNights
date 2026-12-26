'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prefix,code}=require('./traffic-fixture-harness');
const live=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const fixture=code.replace('__fleet:()=>fleet,','__approach:observedApproach,__project:project,__fleet:()=>fleet,');
new Function('assert',prefix.replace('let SofiaLive={covered:()=>false,list:()=>[]};','')+fixture+'\n'+live+`
const route=Trams.routes.find(r=>r.num==='8');
const path=route.paths.find(p=>p.stops.some(s=>s.n==='БУЛ. ВАСИЛ ЛЕВСКИ'&&s.s>29&&s.s<30));
const platform=path.stops.find(s=>s.n==='БУЛ. ВАСИЛ ЛЕВСКИ');
const marker=Trams.__project(path,platform.x,platform.y).s;
assert(marker-platform.s>.4,'fixture needs a shifted berth');
const mid=(marker+platform.s)/2;
for(const dir of [1,-1]){
 const point=SofiaLive.point(path,mid,dir);
 const tr={...point,etaBearing:point.bearing,source:'live',observedAt:100000,speed:5,kind:'tram'};
 const target=path.stops.find(s=>(s.s-marker)*dir>1);
 assert(target);
 const approach=Trams.__approach({...route,paths:[path]},tr,target);
 assert(approach&&approach.along>0);
 const count=path.stops.filter(s=>{
  const at=Trams.__project(path,s.x,s.y).s;
  return (at-mid)*dir>0&&(mid+dir*approach.along-at)*dir>0&&s!==target;
 }).length;
 assert.equal(approach.stops,count,'simulation berth changed the live dwell budget');
 assert.equal(SofiaLive.conservativeEta(approach.along,tr,approach.stops,100000),
   Math.ceil(approach.along*5+20+count*20));
}
// Shared public markers can be offset from a route-specific platform.
const v=TRAM_STOPS.find(st=>st.n==='БУЛ. ВИТОША'&&st.nums.includes('13'));
let checks=0;
for(const r of Trams.routes.filter(r=>['13','27'].includes(r.num)))for(const path of r.paths){
 const st=path.stops.find(s=>s.n===v.n&&Math.hypot(s.x-v.x,s.y-v.y)<.36);
 if(!st)continue;
 const exact=Trams.__project(path,st.x,st.y).s;
 const shared=Trams.__project(path,v.x,v.y).s;
 if(Math.abs(exact-shared)<.1)continue;
 for(const dir of [1,-1]){
  const mid=(exact+shared)/2,p=SofiaLive.point(path,mid,dir);
  const a=Trams.__approach({...r,paths:[path]},{...p,etaBearing:p.bearing},v);
  assert(a&&Math.abs(a.along-(exact-mid)*dir)<1e-6,'shared marker reversed arrival direction');
  assert.equal(a.stops,0);
  checks++;
 }
}
assert.equal(checks,8);
`)(assert);
console.log('Live tram dwell budget follows mapped Levski platform in both directions');
