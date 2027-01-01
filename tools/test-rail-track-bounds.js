'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const reverse=[["  let paired,tracks;","  let paired,tracks;\n  let variantOrigins=new WeakMap(),registeredRuns=new WeakSet();"],["    paired=new Map();tracks=[];","    paired=new Map();tracks=[];\n    variantOrigins=new WeakMap();registeredRuns=new WeakSet();"],["        variant={e,main,a:a/len,b:b/len,sign:Math.sign(dot)};","        variant={e,main,a:a/len,b:b/len,sign:Math.sign(dot)};\n        variantOrigins.set(variant,{edge:e,target:main,projection:Object.freeze({\n          start:Object.freeze(start.slice()),end:Object.freeze(end.slice()),\n          sourceA:Object.freeze(e.a.slice()),sourceB:Object.freeze(e.b.slice()),\n          sourceKey:Object.freeze([e.ka,e.kb]),targetKey:Object.freeze([f.ka,f.kb]),\n          a,b,len,dot,lateral:error,normalizedA:variant.a,normalizedB:variant.b,sign:variant.sign\n        })});"],["    tracks=build(raw,true);\n    return tracks;","    tracks=build(raw,true);\n    for(const run of paired.values())registeredRuns.add(run);\n    return tracks;"],["  function runningSegment(a,b){","  // The fitted target may later change shape. Keep the original route\n  // projection evidence separate from mutable current track geometry.\n  function variantProjection(run){\n    const record=variantOrigins.get(run);\n    if(!record||run.e!==record.edge||run.main!==record.target)return null;\n    const p=record.projection;\n    if(run.a!==p.normalizedA||run.b!==p.normalizedB||run.sign!==p.sign||\n       run.e.ka!==p.sourceKey[0]||run.e.kb!==p.sourceKey[1]||\n       run.main.e.ka!==p.targetKey[0]||run.main.e.kb!==p.targetKey[1])return null;\n    return p;\n  }\n  function runningSegment(a,b){"],["return {build,edges:runningTracks,runningSegment,trackPoint,straightMargin,nearest,crossings,HALF_BED,GAUGE,RAIL};","return {build,edges:runningTracks,runningSegment,trackPoint,straightMargin,variantProjection,trackBounds,nearest,crossings,HALF_BED,GAUGE,RAIL};"]];
let original=fixture.code;
const start='  // Enclose the actual trackPoint centre over a bounded normalized interval.',end='  // Only the interior of a paired straight has a constant tangent.';
assert.equal(original.split(start).length,2);assert.equal(original.split(end).length,2);
const lo=original.indexOf(start),hi=original.indexOf(end,lo);assert(hi>lo);original=original.slice(0,lo)+original.slice(hi);
for(const [before,after] of reverse){assert.equal(original.split(after).length,2,"exact original rail restoration");original=original.replace(after,before);}
const setup='Drivers.build();Trams.fit(0,GRID);';
const poseChecks=`
const frames=[];
for(const tr of Trams.__fleet()){
 const seen=new Set();
 for(const slot of tr.path.tracks??[]){
   const run=slot?.run;if(!run||seen.has(run))continue;seen.add(run);
   for(const side of [-1,1])for(const t of [0,.025,.1,.25,.49,.5,.75,.9,.975,1]){
     const p=RailGeometry.trackPoint(run,t,side);frames.push([tr.id,run.e.ka,run.e.kb,t,side,...p]);
   }
 }
}
return frames;`;
const baseline=new Function(fixture.prefix+original+setup+poseChecks)(),current=new Function(fixture.prefix+fixture.code+setup+poseChecks)();
assert(baseline.length>=1000);assert.deepEqual(current,baseline,"all original mapped rail position samples identical");
const checks=`
const seen=new Set(),unknown={},branches=new Set(),altered=[],extensions=new Map();
let intervals=0,poses=0;
const near=(a,b)=>Math.abs(a-b)<=64*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
for(const tr of Trams.__fleet())for(const slot of tr.path.tracks??[]){
 const run=slot?.run;if(!run||seen.has(run))continue;seen.add(run);
 const p=RailGeometry.variantProjection(run),botev=p&&p.targetKey.includes('19250,38750')&&p.targetKey.includes('8750,40000');
 if(p){
  assert(Object.isFrozen(p));for(const q of [p.start,p.end,p.sourceA,p.sourceB,p.sourceKey,p.targetKey])assert(Object.isFrozen(q));
  const dx=p.end[0]-p.start[0],dy=p.end[1]-p.start[1],len=Math.hypot(dx,dy);
  const proj=q=>((q[0]-p.start[0])*dx+(q[1]-p.start[1])*dy)/len;
  const lat=q=>Math.abs((q[0]-p.start[0])*dy-(q[1]-p.start[1])*dx)/len;
  assert(near(len,p.len));assert(near(proj(p.sourceA),p.a));assert(near(proj(p.sourceB),p.b));
  assert(near(p.a/p.len,run.a));assert(near(p.b/p.len,run.b));assert(Math.min(p.a,p.b)>=-.55&&Math.max(p.a,p.b)<=p.len+.55);
  assert(near(Math.max(lat(p.sourceA),lat(p.sourceB)),p.lateral));assert(p.lateral<.41);assert(Math.abs(p.dot)>=.999);assert.equal(run.sign,Math.sign(p.dot));
  assert.equal(RailGeometry.variantProjection({...run}),null);assert.equal(RailGeometry.variantProjection(run),p);
  const a=RailGeometry.trackPoint(run.main,0,0,true),b=RailGeometry.trackPoint(run.main,1,0,true);
  if(!near(a[0],p.start[0])||!near(a[1],p.start[1])||!near(b[0],p.end[0])||!near(b[1],p.end[1]))
    altered.push([tr.id,p.sourceKey,p.targetKey,p.normalizedA,p.normalizedB]);
 }
 assert.equal(RailGeometry.trackBounds({...run},0,.1,1).complete,false);
 for(const side of [-1,1])for(let i=0;i<20;i++){
  const lo=i/20,hi=(i+1)/20,b=RailGeometry.trackBounds(run,lo,hi,side);
  assert(Object.isFrozen(b));assert(Object.isFrozen(b.branches));
  intervals++;
  if(!b.complete){unknown[b.reason]=(unknown[b.reason]||0)+1;assert.equal(b.center,null);assert(!botev,'Botev variant interval unknown: '+b.reason);continue;}
  if(botev&&b.branches.includes('paired-main-extension'))extensions.set(run,(extensions.get(run)||0)+1);
  assert(Object.isFrozen(b.center));for(const k of b.branches)branches.add(k);
  for(let j=0;j<=8;j++){
    const t=j===8?hi:lo+(hi-lo)*j/8,[x,y]=RailGeometry.trackPoint(run,t,side);
    assert(x>=b.center[0]&&x<=b.center[2]&&y>=b.center[1]&&y<=b.center[3],JSON.stringify({run:run.e.ka,side,t,x,y,b}));poses++;
  }
 }
}
assert.equal(RailGeometry.trackBounds(null,0,.1,1).complete,false);
const sample=[...seen][0];for(const args of [[-1,.5,1],[.5,.4,1],[0,1,0],[0,NaN,1],[0,.26,1]]){const b=RailGeometry.trackBounds(sample,...args);assert.equal(b.complete,false);assert.equal(b.reason,"invalid-input");assert.equal(b.center,null);}
assert(poses>1000&&branches.has("paired-main-extension"));
const relevant=new Set(),lines=new Set();for(const tr of Trams.__fleet())if(tr.id.includes(":TM25:")||tr.id.includes(":TM55:"))for(const slot of tr.path.tracks??[]){const r=slot?.run,p=r&&RailGeometry.variantProjection(r);if(p?.targetKey.includes("19250,38750")&&p.targetKey.includes("8750,40000")&&Math.max(p.normalizedA,p.normalizedB)>1){relevant.add(r);lines.add(tr.id.includes(":TM25:")?"TM25":"TM55");}}
assert(relevant.size>=2);assert.deepEqual([...lines].sort(),["TM25","TM55"]);for(const r of relevant)assert(extensions.get(r)>0,"actual mutated variant extension not covered");
return {runs:seen.size,intervals,poses,unknown,relevantExtensions:relevant.size,branches:[...branches],altered:altered.filter(q=>q[2].includes("19250,38750")&&q[2].includes("8750,40000"))};`;
const result=new Function('assert',fixture.prefix+fixture.code+setup+checks)(assert);
console.log(JSON.stringify({beforeAfterExactPoseSamples:baseline.length,...result}));
