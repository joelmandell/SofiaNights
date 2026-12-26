'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const context=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date});
vm.runInContext(source+'\nglobalThis.liveTrial=SofiaLive;',context);
const L=context.liveTrial;
// Existing continuity assertions target motion/occupancy semantics. The
// dedicated handoff suite exercises the staged 650 ms presentation timeline.
L.HANDOFF_MS=0;
const path={pts:[[0,0],[40,0]],cum:[0,40],len:40};
L.routePaths=()=>[path];
const base=1_000_000;
const bus=(id,x,stamp,routeId='A123',kind='bus',num='84')=>({id,kind,num,routeId,lineKnown:true,x,y:0,bearing:90,observedAt:stamp,speed:5,stopped:false,source:'live'});
const snap=(rows,coverage=['bus'],stamp=rows.length?Math.max(...rows.map(x=>x.observedAt)):base)=>({rows,coverage:new Set(coverage),feedAt:stamp});

// A discontinuous report is held at the last trusted location. Refreshing the
// same bad fix does not reset its bounded hold or produce an endpoint snap.
const id='bus:long';
L.apply(snap([bus(id,1,base)]),base);
assert.equal(L.matchDiagnostics(base).initial,1);
const jumpAt=base+60_000;
L.apply(snap([bus(id,35,jumpAt)]),jumpAt);
assert.equal(L.matchDiagnostics(jumpAt).unmatched,1);
let p=L.list('bus',jumpAt+89_000).find(x=>x.id===id);
assert(p&&Math.abs(p.x-1)<.01&&p.transitionBlocked,'unmatched jump moved while held');
assert.equal(p.num,'84','same-route held actor lost its presentation line');
for(const seconds of [20,40,60,80]){
  const t=jumpAt+seconds*1000;
  L.apply(snap([bus(id,35,t)]),t);
  const still=L.list('bus',t).find(x=>x.id===id);
  assert.equal(still.observedAt,base);
  assert.equal(still.reportedAt,t);
  assert.equal(L.status(t).held,1);
  assert.equal(L.status(t).buses,0);
  assert.equal(L.status(t).source,'held');
  assert(still&&Math.abs(still.x-1)<.01,'repeated jump snapped or reset its hold');
}
assert(!L.list('bus',jumpAt+90_001).some(x=>x.id===id),'held actor remained rendered after bounded transition timeout');
assert(L.covered('bus',jumpAt+80_000),'fresh partial hold lost mode freshness');

// The same no-jump behavior applies to trams; the persistent GTFS ID remains
// available to callers while the reported fix is rejected as a discontinuity.
L.tracks.clear();L.coverage.clear();L.displayCache=null;
const tramId='tram:stable-17',tramAt=base+120_000;
L.apply(snap([bus(tramId,4,tramAt,'TM27','tram','1')],['tram']),tramAt);
L.apply(snap([bus(tramId,38,tramAt+15_000,'TM27','tram','1')],['tram']),tramAt+15_000);
const heldTram=L.list('tram',tramAt+104_999).find(x=>x.id===tramId);
assert(heldTram&&heldTram.transitionBlocked&&Math.abs(heldTram.x-4)<.01,'90-second live tram discontinuity was not held');
assert(L.covered('tram',tramAt+104_999),'fresh held tram lost coverage before timeout');
assert(!L.list('tram',tramAt+105_001).some(x=>x.id===tramId),'held tram snapped or remained after bounded timeout');

// Initial live appearance is gated by external occupancy. Same-service
// simulated actors may be excluded only because existing consumers hide that
// entire represented service; a pedestrian still blocks the handoff.
L.tracks.clear();L.coverage.clear();L.displayCache=null;
const arrivals=base+160_000,arrId='bus:first-live';
const occupied=[
  {id:'sim-route-84',kind:'bus',num:'84',source:'sim',x:8,y:0},
  {id:'pedestrian-7',kind:'pedestrian',x:8,y:.05},
];
let clearanceCalls=0;
L.setClearance((pose)=>{
  clearanceCalls++;
  return !occupied.some(actor=>{
    const replaced=actor.source==='sim'&&actor.kind===pose.kind&&String(actor.num)===String(pose.num);
    return !replaced&&Math.hypot(actor.x-pose.x,actor.y-pose.y)<.3;
  });
});
L.apply(snap([bus(arrId,8,arrivals)],['bus']),arrivals);
assert(!L.list('bus',arrivals).some(x=>x.id===arrId)&&!L.covered('bus',arrivals),'occupied first live fix was exposed');
occupied.splice(1,1);
L.apply(snap([bus(arrId,8.1,arrivals+1_000)],['bus']),arrivals+1_000);
const firstSafe=L.list('bus',arrivals+1_000).find(x=>x.id===arrId);
assert(firstSafe&&firstSafe.id===arrId&&Math.abs(firstSafe.x-8.1)<.01,'clear live arrival did not appear at the safe observed point');
assert(clearanceCalls>0,'occupancy adapter was not consulted');
L.setClearance(null);

// A plausible same-route reappearance near the held position re-establishes
// continuity and resumes from that point, retaining the stable entity ID.
L.tracks.clear();L.coverage.clear();L.displayCache=null;
const reid='bus:reappear',t0=base+200_000;
L.apply(snap([bus(reid,1,t0)]),t0);
L.apply(snap([bus(reid,35,t0+10_000)]),t0+10_000);
assert(L.tracks.get(reid).hold,'large jump was not held');
L.apply(snap([bus(reid,1.12,t0+20_000)]),t0+20_000);
const recovered=L.list('bus',t0+20_000).find(x=>x.id===reid);
assert(recovered&&!recovered.transitionBlocked&&Math.abs(recovered.x-1)<.01,'nearby reappearance did not resume from held pose');
const recoveredAtEnd=L.list('bus',t0+30_001).find(x=>x.id===reid);
assert(recoveredAtEnd&&Math.abs(recoveredAtEnd.x-1.12)<.02,'recovered interpolation failed to converge');

// Route reassignment is not permission to teleport an existing identity. Keep
// its old presentation route at the old pose until a safe recovery is known.
L.tracks.clear();L.coverage.clear();L.displayCache=null;
const rid='bus:route-change',r0=base+400_000;
L.apply(snap([bus(rid,2,r0,'A123','bus','84')]),r0);
L.apply(snap([bus(rid,30,r0+10_000,'A124','bus','86')]),r0+10_000);
const changed=L.list('bus',r0+10_000).find(x=>x.id===rid);
assert(changed&&changed.transitionBlocked&&Math.abs(changed.x-2)<.01,'route change snapped the stable actor');
assert.equal(changed.routeId,'A123','held route change relabeled actor at stale location');

// Preserve missing identities only for currently covered modes; uncovered
// modes immediately return to simulation. Never renew a retained row's age.
L.tracks.clear();L.coverage.clear();L.displayCache=null;
const p0=base+600_000;
L.apply(snap([bus('bus:a',1,p0),bus('bus:b',2,p0),bus('tram:t',3,p0,'TM27','tram','1')],['bus','tram']),p0);
L.apply(snap([bus('bus:a',1.1,p0+10_000)],['bus'],p0+10_000),p0+10_000);
const remaining=L.list(undefined,p0+10_000);
assert(remaining.some(x=>x.id==='bus:b'),'partial covered bus feed discarded a fresh stable ID');
assert(!remaining.some(x=>x.id==='tram:t')&&!L.covered('tram',p0+10_000),'uncovered tram was not released to simulation');
assert(!L.list('bus',p0+100_001).some(x=>x.id==='bus:b'),'omitted row freshness was incorrectly renewed');

// Nearest mapped street can run opposite the bus. Its display tangent
// provides no evidence about the first fix's direction of travel.
context.StreetGeometry={nearby:()=>[{dx:-1,dy:0}],motorRoad:()=>true,distance:()=>0};
for(const kind of ['bus','trolleybus']){
  L.tracks.clear();L.coverage.clear();L.displayCache=null;
  const key=kind+':no-heading';
  const fix=(x,t)=>({...bus(key,x,t,'A123',kind),bearing:null,tripId:'out'});
  L.apply(snap([fix(1,base)],[kind]),base);
  assert.equal(L.tracks.get(key).row.etaBearing,null);
  L.apply(snap([fix(3,base+10000)],[kind]),base+10000);
  const track=L.tracks.get(key);
  assert(track.motion&&!track.hold,kind+' rejected direction from successive fixes');
  const mid=L.sample(track,base+15000);
  assert(Math.abs(mid.x-2)<.01&&mid.etaBearing===90);
  L.apply(snap([{...fix(5,base+20000),tripId:'return'}],[kind]),base+20000);
  assert(L.tracks.get(key).hold,'different journeys should not be joined');
}
// The real feed often omits headings. Negative chainage on a tram
// path is valid in a reverse cab, but road shapes are directional.
const west=(x,bearing=null,kind='tram')=>({...bus('west',x,base,'TM1',kind),bearing});
for(const [a,b] of [[null,null],[null,270],[270,null],[270,270]]){
  const motion=L.match(west(3,a),west(1,b));
  assert(motion&&motion.dir===-1&&motion.distance===2,'reverse tram with missing heading held');
}
assert(!L.match(west(3,90),west(1,null)),'conflicting measured heading ignored');
assert(!L.match(west(3,null,'bus'),west(1,null,'bus')),'reverse road service invented');
console.log('Isolated live continuity tests passed:',{heldUntilExpiry:true,reappearance:true,routeChange:true,partialCoverage:true,staleExpiry:true,initialOccupancyGate:true});

// A first GPS fix can be off the centreline with only a display heading.
// A later fix establishes route progress. Neither camera should see a snap.
for(const kind of ['tram','bus','trolleybus']){
 const t=base+900000,key='correction-'+kind;
 const service={...bus(key,6,t,'test-'+kind,kind),tripId:'trip',y:.4,bearing:null};
 L.routePaths=()=>[path];
 const begin={...service,bearing:270,etaBearing:null};
 L.tracks.clear();
 L.tracks.set(key,{row:begin,from:begin,start:t,duration:1,motion:null,hold:false});
 const next={...service,x:8,y:0,observedAt:t+10000};
 L.apply(snap([next],[kind]),t+10000);
 const track=L.tracks.get(key);
 assert(track.motion&&track.correction);
 let prior=L.sample(track,track.start);
 assert(Math.abs(prior.y-.4)<1e-8&&prior.bearing===270);
 assert.equal(prior.etaBearing,90);
 for(let ms=50;ms<=track.duration;ms+=50){
  const cur=L.sample(track,track.start+ms);
  assert(Math.hypot(cur.x-prior.x,cur.y-prior.y)<.015);
  assert(Math.cos((cur.bearing-prior.bearing)*Math.PI/180)>.995);
  assert(cur.y>=0&&cur.y<=prior.y&&cur.x>=prior.x);
  assert(Math.abs(cur.wheelDistance-(cur.x-6))<1e-8);
  prior=cur;
 }
 assert.equal(prior.x,8);
 assert.equal(prior.y,0);
 assert.equal(prior.bearing,90);
}
console.log('Live centreline and heading correction passed');
