'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,';
assert.equal(fixture.code.split(anchor).length,2);
const source=fixture.code.replace(anchor,anchor+
 ' __intentSetup:g=>{build();refreshWorld(g);clock=249;}, __intentClock:()=>{clock+=.05;}, __intentRev:()=>{junctionRevision++;}, __intentPreview:previewRouteContinuation,__intentNext:nextEdge,__intentStats:()=>({...routeStats}),__intentQueue:()=>queueDelay,__intentLegs:()=>itineraries,');
const checks=`
Drivers.__intentSetup(new Game());
const E=Drivers.__roundTest().edges,api=Drivers.__roundTest(),Q=Drivers.__intentQueue(),legs=Drivers.__intentLegs();
const cases=[],id=e=>e?.stableId??null;
const legal=(e,n)=>n!==e.twin&&!n.closed&&!n.round&&api.legalTurn(e,n,'taxi')&&api.canLeave(n,'taxi');
function chain(e,n,seen=[]){if(!n)return [];for(const x of e.b.out)if(legal(e,x)&&!seen.includes(x)&&x.len<3){const q=chain(x,n-1,[...seen,e]);if(q)return [x,...q];}return null;}
const e=E.find(e=>!e.closed&&!e.round&&e.len>.1&&e.len<3&&chain(e,3));assert(e);const route=chain(e,3);
function actor(props={}){const l=api.laneOffset(e,0,'taxi');return {id:'qa:route-intent',kind:'taxi',e,s:.01,v:.59,seed:71,trip:0,choice:0,goal:{x:route.at(-1).b.x,y:route.at(-1).b.y},lane:l.idx,off:l.off,prev:null,prevOff:0,routeEdges:route.slice(),routeMisses:0,retryRouteAt:0,reviewAt:0,roundExit:null,chosen:true,next:route[0],turn:0,reviewedExit:false,...props};}
const add=props=>{const c=actor(props);Drivers.fleet.push(c);return c;};
const freeze=o=>{if(o&&typeof o==='object'){assert(Object.isFrozen(o));for(const q of Object.values(o))freeze(q);}};
const take=(c,b={maxEdges:3,maxDistance:12})=>Drivers.snapshotRouteIntent(c,b);
const valid=(c,p)=>Drivers.isCurrentSelectedRouteIntent(c,p);
function check(name,run){const before=[...Drivers.fleet];try{run();cases.push(name);}finally{Drivers.fleet.splice(0,Infinity,...before);Q.clear();}}
check('actual-selected-and-nominal-suffix',()=>{const c=add(),before={...c,routeEdges:c.routeEdges.slice()},stats=Drivers.__intentStats(),queue=[...Q],oracle={...c,routeEdges:c.routeEdges.slice()};const p=take(c),nominal=Drivers.__intentPreview(c,{maxEdges:3,maxDistance:12});freeze(p);assert.equal(p.actorId,c.id);assert.equal(p.status,'selected');assert.equal(p.authoritativeNext,id(c.next));assert.deepEqual(p.nominal.steps,nominal.steps);assert.equal(p.nominal.clearanceProven,false);assert.equal(p.admissionSupported,false);assert.equal(p.nominalSuffixCurrent,false);assert(valid(c,p));assert.deepEqual(c,before);assert.deepEqual(Drivers.__intentStats(),stats);assert.deepEqual([...Q],queue);assert.equal(Drivers.__intentNext(oracle),c.next);assert.deepEqual(c,before);});
check('missing-route-array-still-selected',()=>{const c=add({routeEdges:null}),p=take(c);assert.equal(p.status,'selected');assert.equal(p.authoritativeNext,id(c.next));assert(valid(c,p));assert.equal(c.routeEdges,null);});
check('unchosen-only-nominal',()=>{const c=add({chosen:false,next:null}),p=take(c);assert.equal(p.status,'unchosen');assert.equal(p.authoritativeNext,null);assert(p.nominal.steps.length>0&&!valid(c,p));assert.equal(c.chosen,false);assert.equal(c.next,null);});
check('chosen-no-next',()=>{const c=add({next:null}),p=take(c);assert.equal(p.status,'no-next');assert.equal(p.authoritativeNext,null);assert(!valid(c,p));});
check('foreign-and-forged',()=>{const c=add(),p=take(c),foreign={...c};assert.equal(take(foreign).status,'unsupported-source');assert(!valid(foreign,p));assert(!valid(c,{...p}));});
check('same-id-new-object',()=>{const c=add(),p=take(c),clone={...c};Drivers.fleet.splice(Drivers.fleet.indexOf(c),1,clone);assert(!valid(c,p)&&!valid(clone,p));assert(valid(clone,take(clone)));});
for(const [field,value] of [['lane',1],['off',.5],['s',.02],['next',route[1]],['chosen',false],['goal',{x:0,y:0}],['trip',1],['choice',1],['retryRouteAt',1],['reviewAt',1],['routeMisses',1],['prev',route[0]],['prevOff',.1],['parking',true],['change',true],['retiring',true],['mapHold',true],['distance',1],['speed',.2],['progressSpeed',.2],['v',.7],['admittedAt',1],['driverProfile','patient']])check('invalidate-'+field,()=>{const c=add(),p=take(c);c[field]=value;assert(!valid(c,p));});
check('route-list-mutation-frozen',()=>{const c=add(),p=take(c);const ids=p.nominal.source.routeEdges.slice();c.routeEdges.shift();assert(!valid(c,p));assert.deepEqual(p.nominal.source.routeEdges,ids);});
check('goal-in-place-mutation',()=>{const c=add(),p=take(c);c.goal.x+=1;assert(!valid(c,p));});
check('clock-and-revision',()=>{const c=add(),p=take(c);Drivers.__intentClock();assert(!valid(c,p));const q=take(c);Drivers.__intentRev();assert(!valid(c,q));});
check('invalid-native-selected-edge',()=>{const c=add({next:e}),p=take(c);assert.equal(p.status,'unresolved');assert.equal(p.authoritativeNext,null);assert(!valid(c,p));});
check('nominal-is-never-current',()=>{const c=add(),p=take(c);assert.equal(p.nominalSuffixCurrent,false);Q.set(c.e,3);assert(valid(c,p));assert.equal(p.nominalSuffixCurrent,false);});
check('malformed-source',()=>{assert.equal(take(null).status,'unsupported-source');assert(!valid(null,null));const c=add({next:{stableId:id(route[0])}});assert.equal(take(c).status,'unsupported-source');assert(!valid(c,take(c)));});
check('owned-progress-observation-only',()=>{const c=add(),p=take(c);assert.equal(p.ownedJunctions.rearClearProven,false);assert(valid(c,p));});
for(const b of [{maxEdges:0},{maxEdges:13},{maxDistance:NaN},{maxDistance:13}])check('limit-'+JSON.stringify(b),()=>assert.throws(()=>take(add(),b),RangeError));
Drivers.seed(12);const seeded=Drivers.fleet.find(c=>['taxi','sedan'].includes(c.kind)&&!c.e.round&&!c.e.closed);assert(seeded,'no actual seeded supported actor');const old=take(seeded);Drivers.seed(12);assert(!Drivers.fleet.includes(seeded));assert(!valid(seeded,old));const reused=Drivers.fleet.find(c=>c.id===seeded.id);assert(reused&&reused!==seeded&&!valid(reused,old));cases.push('literal-reseed-invalidates-actor');
return cases;
`;
const cases=new Function('assert',fixture.prefix+source+checks)(assert);
console.log(JSON.stringify({fixture:'Route intent snapshot',cases,admissionSupported:false,clearanceProven:false}));
