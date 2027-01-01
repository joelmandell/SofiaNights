'use strict';
const assert=require('node:assert/strict');
const fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,';
assert.equal(fixture.code.split(anchor).length,2);
const source=fixture.code.replace(anchor,anchor+
 ' __qaSetup:(g)=>{build();refreshWorld(g);clock=249;}, __qaMovement:previewCarMovement, __qaProgress:snapshotOwnedJunctionProgress, __qaPose:carStepPose, __qaOwners:()=>junctionOwners, __qaStats:()=>({...routeStats}),');
const checks=`
Drivers.__qaSetup(new Game());
const api=Drivers.__roundTest(),E=api.edges,O=Drivers.__qaOwners();
const id=e=>e?.stableId??null;
const e=E.find(e=>!e.closed&&!e.round&&e.len>.1&&e.b.out.some(n=>!n.closed&&!n.round&&n.len>.1&&api.legalTurn(e,n,'taxi')&&api.canLeave(n,'taxi')));
assert(e);
const next=e.b.out.find(n=>!n.closed&&!n.round&&n.len>.1&&api.legalTurn(e,n,'taxi')&&api.canLeave(n,'taxi'));
const lane=api.laneOffset(e,0,'taxi');
const car={id:'qa:movement',kind:'taxi',e,s:e.len-.05,lane:lane.idx,off:lane.off,prev:null,prevOff:lane.off,
 next,chosen:true,routeEdges:[next],distance:10,junctions:new Set(),parking:null,change:null};
const freeze=o=>{if(o&&typeof o==='object'){assert(Object.isFrozen(o));for(const q of Object.values(o))freeze(q);}};
const cases=[];
function motion(name,actor,travel,options,expected){
 const before={...actor},route=actor.routeEdges?.slice(),claims=[...actor.junctions??[]],owners=[...O],stats=Drivers.__qaStats();
 const p=Drivers.__qaMovement(actor,travel,options);
 freeze(p);assert.deepEqual(Drivers.__qaMovement(actor,travel,options),p);
 assert.equal(p.clearanceProven,false);assert.equal(p.admissionSupported,false);assert.equal(p.sampledOnly,true);
 assert.deepEqual(actor,before);assert.equal(actor.routeEdges,before.routeEdges);assert.deepEqual(actor.routeEdges,route);
 assert.deepEqual([...actor.junctions??[]],claims);assert.deepEqual([...O],owners);assert.deepEqual(Drivers.__qaStats(),stats);
 expected(p);
 if(p.stopReason==='sampled'){
  assert.equal(p.rows[0].travel,0);assert.equal(p.rows.at(-1).travel,travel);
  for(let i=0;i<p.rows.length;i++){
   const r=p.rows[i],q=Drivers.__qaPose({...actor,routeEdges:actor.routeEdges?.slice()},r.travel);
   assert.equal(r.x,q.x);assert.equal(r.y,q.y);assert.equal(r.ang,q.ang);assert.equal(r.underground,!!q.underground);
   if(i)assert(r.travel-p.rows[i-1].travel<=.005+1e-10);
  }
  assert(p.rows.length<= (options?.maxSamples??256));
 }else assert.equal(p.rows.length,0);
 cases.push(name);
}
motion('zero',car,0,undefined,p=>assert.equal(p.rows.length,1));
motion('approach-only',car,.02,undefined,p=>{
 assert.equal(p.stopReason,'sampled');assert(p.rows.every(r=>r.edge===id(e)));
});
motion('exact-seam',car,.08,undefined,p=>{
 assert.equal(p.stopReason,'sampled');assert(p.rows.some(r=>r.edge===id(e)));assert(p.rows.some(r=>r.edge===id(next)));
 const threshold=e.len-car.s-1e-7;
 assert(p.rows.some(r=>Math.abs(r.travel-(threshold-1e-8))<1e-12));
 assert(p.rows.some(r=>Math.abs(r.travel-(threshold+1e-8))<1e-12));
});
motion('no-next', {...car,next:null,chosen:false},.08,undefined,p=>assert.equal(p.stopReason,'no-selected-successor'));
motion('unselected', {...car,chosen:false},.02,undefined,p=>assert.equal(p.stopReason,'unsupported-successor'));
motion('second-transition',car,.05+next.len+.01,undefined,p=>assert.equal(p.stopReason,'second-transition'));
motion('sample-limit',car,.04,{maxSamples:3},p=>assert.equal(p.stopReason,'sample-limit'));
motion('invalid-travel',car,-1,undefined,p=>assert.equal(p.stopReason,'invalid-travel'));
motion('invalid-lane',{...car,lane:-1},.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));
motion('unknown-previous',{...car,prev:{...e},prevOff:0},.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));
for(const flag of ['parking','change','retiring','mapHold'])motion('unsupported-'+flag,{...car,[flag]:true},.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));
assert.throws(()=>Drivers.__qaMovement(car,.01,{maxSamples:257}),RangeError);
const foreign={id:'qa:foreign'};
const records=[['qa-measured',{actor:car,clearAt:11,node:{x:1,y:2},movement:null,until:250}],
 ['qa-timed',{actor:car,clearAt:null,node:{x:2,y:3},movement:null,until:0}],
 ['qa-foreign',{actor:foreign,clearAt:0,node:{x:3,y:4},movement:null,until:0}]];
for(const [k,v] of records){O.set(k,v);car.junctions.add(k);}
car.junctions.add('qa-missing');
try{
 const before=[...O],keys=[...car.junctions],stats=Drivers.__qaStats();
 const a=Drivers.__qaProgress(car);freeze(a);assert.deepEqual(Drivers.__qaProgress(car),a);
 assert.equal(a.complete,true);assert.equal(a.rearClearProven,false);
 const row=(snap,k)=>snap.rows.find(x=>x.junctionId===k);
 assert.deepEqual(row(a,'qa-measured'),{junctionId:'qa-measured',status:'measured',distance:10,clearAt:11,remaining:1,reachedMeasuredThreshold:false});
 assert.equal(row(a,'qa-timed').reachedMeasuredThreshold,false);
 assert.equal(row(a,'qa-foreign').status,'missing-or-foreign');assert.equal(row(a,'qa-missing').status,'missing-or-foreign');
 car.distance=11.2;
 const b=Drivers.__qaProgress(car);assert.equal(row(b,'qa-measured').remaining,0);
 assert.equal(row(b,'qa-measured').reachedMeasuredThreshold,true);assert.equal(b.rearClearProven,false);
 assert.deepEqual([...O],before);assert.deepEqual([...car.junctions],keys);assert.deepEqual(Drivers.__qaStats(),stats);
 const capped=Drivers.__qaProgress({...car,junctions:new Set(Array.from({length:33},(_,i)=>'qa-'+i))});
 assert.equal(capped.complete,false);assert.equal(capped.rows.length,0);
 cases.push('measured-threshold-not-release','timed-foreign-missing','bounded-progress');
}finally{for(const [k] of records)O.delete(k);}
return cases;
`;
const cases=new Function('assert',fixture.prefix+source+checks)(assert);
console.log(JSON.stringify({fixture:'Sampled car movement and measured ownership progress',cases,clearanceProven:false,admissionSupported:false}));
