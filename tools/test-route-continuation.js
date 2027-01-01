'use strict';
const assert=require('node:assert/strict');
const fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,';
assert.equal(fixture.code.split(anchor).length,2);
const source=fixture.code.replace(anchor,anchor+
 ' __qaSetup:(g)=>{build();refreshWorld(g);clock=249;}, __qaContinuation:previewRouteContinuation, __qaPreview:previewNextEdge, __qaNext:nextEdge, __qaFinish:finishTrip, __qaStats:()=>({...routeStats}), __qaQueue:()=>queueDelay, __qaLegs:()=>itineraries,');
const checks=`
Drivers.__qaSetup(new Game());
const api=Drivers.__roundTest(),E=api.edges,Q=Drivers.__qaQueue(),legs=Drivers.__qaLegs();
const id=e=>e?.stableId??null;
const fields=c=>({edge:id(c.e),prev:id(c.prev),s:c.s,lane:c.lane,off:c.off,prevOff:c.prevOff,trip:c.trip,
goal:c.goal?{...c.goal}:null,routeEdges:c.routeEdges?c.routeEdges.map(id):null,roundExit:id(c.roundExit),
routeMisses:c.routeMisses,retryRouteAt:c.retryRouteAt,reviewAt:c.reviewAt,choice:c.choice,
chosen:!!c.chosen,next:id(c.next),turn:c.turn,reviewedExit:!!c.reviewedExit});
const delta=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,b[k]-a[k]]));
const freeze=o=>{if(o&&typeof o==='object'){assert(Object.isFrozen(o));for(const q of Object.values(o))freeze(q);}};
function actor(e,props={}){
 const lane=api.laneOffset(e,0,'sedan');
 return {id:'qa:source',e,kind:'sedan',s:.01,v:.59,seed:71,trip:0,choice:0,goal:null,
   lane:lane.idx,off:lane.off,prev:null,prevOff:0,routeEdges:null,routeMisses:0,retryRouteAt:0,
   roundExit:null,chosen:false,next:null,turn:0,reviewedExit:false,...props};
}
const legal=(e,n,k)=>n!==e.twin&&!n.closed&&!n.round&&api.legalTurn(e,n,k)&&api.canLeave(n,k);
function chain(e,remaining,seen=[]){
 if(remaining===0)return [];
 for(const n of e.b.out)if(legal(e,n,'sedan')&&!seen.includes(n)&&n.len<3){
  const tail=chain(n,remaining-1,[...seen,e]);
  if(tail)return [n,...tail];
 }
 return null;
}
const incoming=E.find(e=>!e.closed&&!e.round&&e.len>.1&&e.len<3&&chain(e,3));
assert(incoming,'no three-step fixture');
const route=chain(incoming,3);assert.equal(route.length,3);
function preplanned(extra={}){
 return actor(incoming,{goal:{x:route.at(-1).b.x,y:route.at(-1).b.y},routeEdges:route.slice(),...extra});
}
const cases=[];
function check(name,c,bounds,expected,{leg=null,compare=true}={}){
 Q.clear();
 if(leg)legs.set(c,leg);
 const before=fields(c),refs={goal:c.goal,route:c.routeEdges,e:c.e,leg:legs.get(c)};
 const qBefore=[...Q],statsBefore=Drivers.__qaStats(),legStatus=leg?.status;
 const p=Drivers.__qaContinuation(c,bounds);
 freeze(p);assert.deepEqual(Drivers.__qaContinuation(c,bounds),p);
 assert.equal(p.clearanceProven,false);assert.equal(p.admissionSupported,false);
 assert.deepEqual(fields(c),before);assert.equal(c.goal,refs.goal);assert.equal(c.routeEdges,refs.route);
 assert.equal(c.e,refs.e);assert.equal(legs.get(c),refs.leg);assert.equal(leg?.status,legStatus);
 assert.deepEqual([...Q],qBefore);assert.deepEqual(Drivers.__qaStats(),statsBefore);
 assert.deepEqual(p.source,before);expected(p);
 if(compare){
  const oracle={...c,id:'qa:oracle',routeEdges:c.routeEdges?.slice()??c.routeEdges};
  let copy=leg?{...leg}:null;if(copy)legs.set(oracle,copy);
  let length=0;
  try{
   for(const step of p.steps){
    let beforeStep=fields(oracle),e=oracle.e;
    assert.deepEqual(step.before,beforeStep);
    const oldLeg=legs.get(oracle);
    const immediate=oracle.chosen?null:Drivers.__qaPreview(oracle);
    if(!oracle.chosen){oracle.next=Drivers.__qaNext(oracle);oracle.chosen=true;}
    const next=oracle.next;
    assert(next);assert.equal(step.next,id(next));
    if(immediate)assert.equal(immediate.next,id(next));
    if(legs.get(oracle)?.node===e.b)Drivers.__qaFinish(oracle,'arrived');
    const effect=oldLeg&&oldLeg.status!=='travelling'?oldLeg.status:null;
    length+=e.len-oracle.s;
    oracle.prev=e;oracle.prevOff=oracle.off;
    if(oracle.routeEdges&&oracle.routeEdges[0]===next)oracle.routeEdges.shift();else oracle.routeEdges=null;
    oracle.e=next;if(!oracle.e.round)oracle.roundExit=null;
    oracle.s=Math.max(0,Math.min(e.len-e.len,oracle.e.len));
    const lane=api.laneOffset(oracle.e,oracle.lane,oracle.kind);oracle.off=lane.off;oracle.lane=lane.idx;
    oracle.chosen=false;oracle.next=null;oracle.turn=0;oracle.reviewedExit=false;
    assert.equal(step.projectedTransition,true);assert.equal(step.nominalDistance,length);
    assert.deepEqual(step.after,fields(oracle));assert.equal(step.itineraryEffect,effect);
   }
   if(!p.attempted)assert.deepEqual(delta(statsBefore,Drivers.__qaStats()),p.stats);
  }finally{legs.delete(oracle);}
 }
 assert.deepEqual(fields(c),before);assert.equal(legs.get(c),refs.leg);assert.equal(leg?.status,legStatus);
 legs.delete(c);Q.clear();cases.push(name);
}
const three={maxEdges:3,maxDistance:12};
check('preplanned-three',preplanned(),three,p=>{
 assert.equal(p.stopReason,'edge-limit');assert.deepEqual(p.steps.map(s=>s.next),route.map(id));
});
check('chosen-next',preplanned({chosen:true,next:route[0]}),{maxEdges:1,maxDistance:12},p=>{
 assert.equal(p.steps.length,1);assert.equal(p.steps[0].next,id(route[0]));assert.equal(p.stats.plans,0);
});
check('chosen-null',preplanned({chosen:true,next:null}),three,p=>{
 assert.equal(p.stopReason,'no-next-edge');assert.equal(p.steps.length,0);assert.equal(p.attempted.next,null);
},{compare:false});
check('route-head-mismatch',preplanned({chosen:true,next:route[0],routeEdges:[route[1]]}),{maxEdges:1,maxDistance:12},p=>{
 assert.equal(p.steps.length,1);assert.equal(p.steps[0].after.routeEdges,null);
});
const waypoint=E.find(e=>e.sourceWayId==='904431776'&&Math.abs(e.b.x-5.81)<1e-6&&Math.abs(e.b.y-41.33)<1e-6);
assert(waypoint);
const w=actor(waypoint,{kind:'taxi',goal:{x:5.81,y:41.33},seed:728,trip:0});
check('Botev-waypoint-rollover',w,{maxEdges:3,maxDistance:12},p=>{
 assert(p.steps.length>=2,'Botev continuation did not traverse two edges');
 assert.equal(p.steps[0].after.trip,1);assert.notDeepEqual(p.steps[0].after.goal,w.goal);
 assert.equal(E.find(e=>id(e)===p.steps[0].next).a,waypoint.b);
 assert.equal(p.steps[1].before.edge,p.steps[0].after.edge);
});
const arriving=preplanned();
check('citizen-arrival',arriving,{maxEdges:1,maxDistance:12},p=>{
 assert.equal(p.steps.length,1);assert.equal(p.steps[0].itineraryEffect,'arrived');
},{leg:{status:'travelling',goal:arriving.goal,node:incoming.b}});
const blocked=preplanned({routeMisses:3});
check('citizen-blocked',blocked,{maxEdges:1,maxDistance:12},p=>{
 assert.equal(p.steps.length,1);assert.equal(p.steps[0].itineraryEffect,'blocked');
},{leg:{status:'travelling',goal:blocked.goal}});
check('distance-limit',preplanned(),{maxEdges:3,maxDistance:(incoming.len-.01)/2},p=>{
 assert.equal(p.stopReason,'distance-limit');assert.equal(p.steps.length,0);
});
for(const flag of ['parking','change','retiring','mapHold'])check('unsupported-'+flag,preplanned({[flag]:true}),three,p=>{
 assert.equal(p.stopReason,'unsupported-source');assert.equal(p.steps.length,0);
});
check('unsupported-kind',actor(incoming,{kind:'bus'}),three,p=>assert.equal(p.stopReason,'unsupported-source'));
check('invalid-choice',preplanned({chosen:false,next:route[0]}),three,p=>assert.equal(p.stopReason,'invalid-choice'));
check('disconnected-choice',preplanned({chosen:true,next:incoming}),three,p=>{
 assert.equal(p.stopReason,'unsupported-transition');assert.equal(p.steps.length,0);
},{compare:false});
for(const bounds of [{maxEdges:0},{maxEdges:13},{maxDistance:NaN},{maxDistance:13}])
 assert.throws(()=>Drivers.__qaContinuation(preplanned(),bounds),RangeError);
return cases;
`;
const cases=new Function('assert',fixture.prefix+source+checks)(assert);
console.log(JSON.stringify({fixture:'Nominal route continuation',cases,clearanceProven:false,admissionSupported:false}));
