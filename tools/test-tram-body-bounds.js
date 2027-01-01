'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const tests=`
Drivers.build();Trams.fit(0,GRID);
const fleet=Trams.__fleet(),live=fleet.filter(t=>!t.parked),cases=[],unknown={},stageUnknown=[];
let sections=0,poses=0;
const state=()=>fleet.map(t=>[t.id,t.path,t.s,t.dir,t.dwell,t.parked,t.travelDistance,t.boarders,t.junctionOwner]);
const check=(t,travel)=>{
 const before=state(),b=Trams.previewTramBodyBounds(t,travel);
 assert(Object.isFrozen(b));assert(Object.isFrozen(b.rows));assert(Object.isFrozen(b.unknown));
 assert.equal(b.admissionSupported,false);assert.equal(b.clearanceProven,false);
 assert.equal(b.turnbackFutureCovered,false);assert.equal(b.sourceDir,t.dir);assert.equal(b.sourceS,t.s);
 assert.deepEqual(Trams.previewTramBodyBounds(t,travel),b);assert.deepEqual(state(),before);
 if(!b.complete){unknown[b.stopReason]=(unknown[b.stopReason]||0)+1;stageUnknown.push([t.id,b.stopReason,b.unknown]);return;}
 assert.equal(b.unknown.length,0);assert(b.rows.length);assert(b.actorGeneration>0);
 const start=Math.min(t.s,t.s+t.dir*travel),end=Math.max(t.s,t.s+t.dir*travel);
 assert(Math.abs(b.rows[0].lo-start)<1e-8);assert(Math.abs(b.rows.at(-1).hi-end)<1e-8);
 for(const [i,r] of b.rows.entries()){
  assert(Object.isFrozen(r));assert(Object.isFrozen(r.center));assert(Object.isFrozen(r.box));
  if(i)assert(Math.abs(b.rows[i-1].hi-r.lo)<1e-8);
  sections++;
  for(const z of [.1,.25,.5,.75,.9]){
   const at=r.lo+(r.hi-r.lo)*z,p=Trams.__pointAt(t.path,at,t.dir),ang=Math.atan2(p.dy*t.dir,p.dx*t.dir);
   assert(p.x>=r.center[0]&&p.x<=r.center[2]&&p.y>=r.center[1]&&p.y<=r.center[3]);
   const d=VehicleGeometry.size('tram'),u=Math.cos(ang),v=Math.sin(ang);
   for(const a of [-d.l-.03,d.l+.03])for(const c of [-d.w-.03,d.w+.03]){
     const x=p.x+a*u-c*v,y=p.y+a*v+c*u;assert(x>=r.box[0]&&x<=r.box[2]&&y>=r.box[1]&&y<=r.box[3]);
   }
   poses++;
  }
 }
 cases.push(t.id);
};
for(const t of live)check(t,Math.min(12,(Trams.turnback(t)-t.s)*t.dir));
assert.equal(cases.length,live.length,JSON.stringify(stageUnknown));assert(sections>1000&&poses>5000);
const lines=[...new Set(live.filter(t=>t.id.includes(':TM25:')||t.id.includes(':TM55:')).map(t=>t.id.includes(':TM25:')?'TM25':'TM55'))];for(const line of lines)assert(cases.some(id=>id.includes(':'+line+':')));
const tm=fleet.find(t=>t.id==='tram:sim:TM25:0:0');assert(tm);
if(!tm.parked){
 const b=Trams.previewTramBodyBounds(tm,0);assert(b.complete);assert(b.rows.length);
 assert.equal(Trams.previewTramBodyBounds({...tm},0).stopReason,'unsupported-source');
 assert.equal(Trams.previewTramBodyBounds(tm,33).stopReason,'invalid-travel');
 assert.equal(Trams.previewTramBodyBounds(tm,-1).stopReason,'invalid-travel');
 assert.throws(()=>Trams.previewTramBodyBounds(tm,1,{maxSections:769}),RangeError);
 assert.throws(()=>Trams.previewTramBodyBounds(tm,1,{maxSectionLength:.1}),RangeError);
 const old=b.actorGeneration;Trams.fit(1,GRID-1);
 assert.equal(Trams.previewTramBodyBounds(tm,0).stopReason,'unsupported-source');
 const next=Trams.__fleet().find(t=>t.id===tm.id&&!t.parked);
 if(next){const n=Trams.previewTramBodyBounds(next,0);assert(n.complete&&n.actorGeneration!==old);}
}
return {active:live.length,complete:cases.length,sections,poses,unknown,stageUnknown,selectedLines:lines};`;
console.log(JSON.stringify(new Function('assert',fixture.prefix+fixture.code+tests)(assert)));
