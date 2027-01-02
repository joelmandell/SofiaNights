'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const out=new Function('assert',fixture.prefix+fixture.code+`
const all=Trams.__fleet(),source=all.find(t=>t.route.id==='TM25'&&t.route.paths.indexOf(t.path)===0);
assert(source&&source.source==='sim');const path=source.path,dir=source.path.terminal;
assert([1,-1].includes(dir));
all.splice(0);all.push(source);
Object.assign(source,{dir,s:dir>0?25.482800389678488:path.len-25.482800389678488,parked:false,finishing:false,dwell:0,at:null,boarders:null,travelDistance:0,retryAt:0,sweepFrom:null});
const start=source.s,tip=Trams.turnback(source),originalDir=source.dir;
assert((tip-start)*dir>0&&(tip-start)*dir<4);
const before=Trams.previewTramBodyWindow(source,0,Math.abs(tip-start));
const post=Trams.previewTramTurnbackWindow(source,0,.5),page=Trams.previewTramTurnbackWindow(source,.5,.5);
assert(before.complete&&post.complete&&page.complete);
assert.equal(post.sourceS,start);assert.equal(post.sourceDir,originalDir);assert.equal(post.geometryS,tip);assert.equal(post.geometryDir,-dir);
assert.equal(post.windowEnd,page.windowStart);assert.equal(source.s,start);assert.equal(source.dir,originalDir);assert.equal(source.path,path);
assert(!Trams.previewTramTurnbackWindow({...source},0,.5).complete);
for(const [offset,travel] of [[-1,0],[129,0],[0,33],[128,1],[NaN,0],[0,NaN]])assert(!Trams.previewTramTurnbackWindow(source,offset,travel).complete);
let count=0;const actual={};
for(const w of [post,page])for(const r of w.rows)for(let k=0;k<5;k++){
 const s=r.lo+(r.hi-r.lo)*k/4,p=Trams.__pointAt(path,s,-dir);
 assert(p.x>=r.center[0]&&p.x<=r.center[2]&&p.y>=r.center[1]&&p.y<=r.center[3]);
 count++;
}
for(let n=0;n<2000;n++){
 Trams.update(.05);
 assert.equal(source.path,path);
 if(source.dir===originalDir)continue;
 assert.equal(source.dir,-originalDir);assert.equal(source.s,tip);
 const q=Trams.previewTramBodyWindow(source,0,.5),q2=Trams.previewTramBodyWindow(source,.5,.5);
 assert(q.complete&&q2.complete);
 assert.deepEqual(q.rows,post.rows);assert.deepEqual(q2.rows,page.rows);
 assert.equal(q.actorGeneration,post.actorGeneration);
 actual.tick=n;actual.s=source.s;actual.dir=source.dir;actual.travel=source.travelDistance;break;
}
assert(Number.isInteger(actual.tick)&&actual.travel>=Math.abs(tip-start)-1e-8);
return {start,tip,originalDir,actual,geometryRows:post.rows.length+page.rows.length,poseChecks:count,admissionSupported:false};
`)(assert);
console.log('TRAM NATIVE TURNBACK WINDOWS '+JSON.stringify(out));
