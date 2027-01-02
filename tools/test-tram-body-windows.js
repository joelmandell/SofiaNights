'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const t=new Function('assert',fixture.prefix+fixture.code+`
const all=Trams.__fleet(),rows=[];let poses=0,sections=0;
for(const a of all){
 if(a.parked||a.gone||a.source!=='sim')continue;
 const old=Trams.previewTramBodyBounds(a,0),z=Trams.previewTramBodyWindow(a,0,0);
 assert.deepEqual(z.rows,old.rows);assert.equal(z.complete,old.complete);
 const remaining=(Trams.turnback(a)-a.s)*a.dir;
 if(remaining<.2)continue;
 const offset=Math.min(.1,remaining/2),travel=Math.min(.1,remaining-offset),q=Trams.previewTramBodyWindow(a,offset,travel),p=Trams.previewTramBodyWindow(a,0,offset);
 assert(q.complete&&p.complete,JSON.stringify([q.stopReason,p.stopReason]));
 assert.equal(p.windowEnd,q.windowStart);assert.equal(q.sourceS,a.s);assert.equal(q.sourceDir,a.dir);
 assert.equal(q.windowEndOffset,offset+travel);assert.equal(p.actorGeneration,q.actorGeneration);
 assert.equal(q.sourceClock,Trams.clock);assert.equal(q.windowRevision,'tram-direction-window-1');
 for(const r of q.rows){
  sections++;
  for(let i=0;i<5;i++){
   const s=r.lo+(r.hi-r.lo)*i/4,pos=Trams.__pointAt(a.path,s,a.dir);
   assert(pos.x>=r.center[0]&&pos.x<=r.center[2]&&pos.y>=r.center[1]&&pos.y<=r.center[3]);
   poses++;
  }
 }
 rows.push(a.dir);
}
assert(rows.length>60&&rows.includes(1)&&rows.includes(-1));
const a=all.find(x=>!x.parked&&x.source==='sim');
for(const [offset,travel] of [[-1,0],[129,0],[0,33],[128,1],[NaN,0],[0,NaN]])assert(!Trams.previewTramBodyWindow(a,offset,travel).complete);
assert(!Trams.previewTramBodyWindow({...a},0,0).complete);
return {actors:rows.length,sections,poses,directions:[...new Set(rows)],admissionSupported:false};
`)(assert);
console.log('TRAM BODY WINDOWS '+JSON.stringify(t));
