'use strict';
const assert=require('node:assert/strict');
const fixture=require('./traffic-fixture-harness');
function patch(s,a,b){assert.equal(s.split(a).length,2,a.slice(0,100));return s.replace(a,b);}
const exposure='    build, update, seed, phase,';
function instrument(code,preview){
return patch(code,exposure,exposure+' __qaRouteSetup:(g)=>{build();refreshWorld(g);}, __qaClock:t=>{clock=t;}, __qaStats:()=>({...routeStats}), __qaQueue:()=>queueDelay, __qaItineraries:()=>itineraries, __qaNext:nextEdge,'+(preview?' __qaPreview:previewNextEdge,':''));
}
const checks=`
const g=new Game();
Drivers.__qaRouteSetup(g);
Drivers.__qaClock(249);
const api=Drivers.__roundTest(),E=api.edges,Q=Drivers.__qaQueue(),legs=Drivers.__qaItineraries();
const id=e=>e?.stableId??null;
const fields=c=>({trip:c.trip,goal:c.goal?{...c.goal}:null,routeEdges:c.routeEdges?c.routeEdges.map(id):null,
roundExit:id(c.roundExit),routeMisses:c.routeMisses,retryRouteAt:c.retryRouteAt,reviewAt:c.reviewAt,choice:c.choice});
const delta=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,b[k]-a[k]]));
function actor(e,props={}){
return {id:'qa:actor',e,kind:'sedan',s:.01,v:.59,seed:71,trip:0,choice:0,goal:null,routeEdges:null,routeMisses:0,retryRouteAt:0,roundExit:null,...props};
}
const results=[];
function test(name,c,{leg=false,goalSame=true,queued=[],assertion=null}={}){
Q.clear();for(const e of queued)Q.set(e,32);
const realLeg=leg?{status:'travelling',goal:goalSame?c.goal:{...c.goal}}:null;
if(realLeg)legs.set(c,realLeg);
const before=fields(c),refs={goal:c.goal,route:c.routeEdges,leg:legs.get(c)};
const queueBefore=[...Q].map(([e,v])=>[id(e),v]),statsBefore=Drivers.__qaStats();
let preview=null;
if(candidateMode){
preview=Drivers.__qaPreview(c);
assert.deepEqual(Drivers.__qaPreview(c),preview);
assert.deepEqual(fields(c),before,name+' mutated');
assert.equal(c.goal,refs.goal);assert.equal(c.routeEdges,refs.route);assert.equal(legs.get(c),refs.leg);
assert.equal(realLeg?.status,leg?'travelling':undefined);
assert.deepEqual(Drivers.__qaStats(),statsBefore);
assert.deepEqual([...Q].map(([e,v])=>[id(e),v]),queueBefore);
assert(Object.isFrozen(preview)&&Object.isFrozen(preview.fields)&&Object.isFrozen(preview.stats));
if(preview.fields.goal)assert(Object.isFrozen(preview.fields.goal));
if(preview.fields.routeEdges)assert(Object.isFrozen(preview.fields.routeEdges));
}
const next=Drivers.__qaNext(c),after=fields(c),stats=delta(statsBefore,Drivers.__qaStats());
const effect=realLeg?.status==='blocked'?'blocked':null;
const actual={next:id(next),fields:after,stats,itineraryEffect:effect};
if(preview)assert.deepEqual({next:preview.next,fields:preview.fields,stats:preview.stats,itineraryEffect:preview.itineraryEffect},actual,name+' preview differs');
assert.deepEqual([...Q].map(([e,v])=>[id(e),v]),queueBefore);
if(assertion)assertion(next,c,stats,effect);
results.push({name,before,actual,legRemains:legs.has(c),queue:queueBefore});
legs.delete(c);Q.clear();
}
const choices=E.filter(e=>!e.closed&&!e.round&&e.b.out.some(q=>q!==e.twin&&!q.closed&&!q.round&&api.legalTurn(e,q,'sedan')&&api.canLeave(q,'sedan')));
assert(choices.length);
const incoming=choices.find(e=>e.b.out.some(q=>q!==e.twin&&!q.closed&&!q.round&&api.legalTurn(e,q,'sedan')&&api.canLeave(q,'sedan')&&q.len>.6));
assert(incoming);
const desired=incoming.b.out.find(q=>q!==incoming.twin&&!q.closed&&!q.round&&api.legalTurn(incoming,q,'sedan')&&api.canLeave(q,'sedan')&&q.len>.6);
const goal={x:desired.b.x,y:desired.b.y};
test('direct-plan',actor(incoming,{goal}),{assertion:(n,c,stats)=>assert(stats.plans===1&&n)});
test('preplanned',actor(incoming,{goal,routeEdges:[desired]}),{assertion:(n,c,stats)=>assert(n===desired&&stats.plans===0)});
test('failed-plan',actor(incoming,{goal:{x:-999,y:-999}}),{assertion:(n,c,stats)=>assert(stats.plans===1&&stats.failed===0&&c.routeMisses===1)});
test('citizen-same-goal',actor(incoming,{goal,routeMisses:3,routeEdges:[desired]}),{leg:true,assertion:(n,c,stats,effect)=>assert(effect==='blocked'&&c.trip===1&&!legs.has(c))});
test('citizen-other-goal-ref',actor(incoming,{goal,routeMisses:3,routeEdges:[desired]}),{leg:true,goalSame:false,assertion:(n,c,stats,effect)=>assert(effect==='blocked'&&c.trip===1&&!legs.has(c))});
test('projected-clone',actor(incoming,{goal,routeMisses:3,routeEdges:[desired]}),{assertion:(n,c,stats,effect)=>assert(effect===null&&c.trip===1)});
const waypoint=E.find(e=>e.sourceWayId==='904431776'&&Math.abs(e.b.x-5.81)<1e-6&&Math.abs(e.b.y-41.33)<1e-6);
assert(waypoint);
test('Botev-waypoint-synthetic',actor(waypoint,{kind:'taxi',goal:{x:5.81,y:41.33},seed:728,trip:0}),{assertion:(n,c)=>assert(n&&c.trip===1&&n.a===waypoint.b)});
const alternatives=choices.find(e=>e.b.out.filter(q=>q!==e.twin&&!q.closed&&!q.round&&api.legalTurn(e,q,'sedan')&&api.canLeave(q,'sedan')).length>=2);
assert(alternatives);
const planned=alternatives.b.out.find(q=>q!==alternatives.twin&&!q.closed&&!q.round&&api.legalTurn(alternatives,q,'sedan')&&api.canLeave(q,'sedan'));
test('queue-reconsider',actor(alternatives,{goal:{x:planned.b.x,y:planned.b.y},routeEdges:[planned]}),{queued:[planned],assertion:(n,c,stats)=>assert(stats.plans===1&&c.reviewAt>249)});
test('queue-claimed-not-reconsidered',actor(alternatives,{goal:{x:planned.b.x,y:planned.b.y},routeEdges:[planned],junctions:new Set(['qa-claim'])}),{queued:[planned],assertion:(n,c,stats)=>assert(n===planned&&stats.plans===0)});
const ring=E.find(e=>e.round&&!e.closed&&api.roundExits(e,actor(e)).length);
assert(ring);
const exit=api.roundExits(ring,actor(ring)).at(-1);
test('roundabout-existing-exit',actor(ring,{goal:{x:exit.b.x,y:exit.b.y},roundExit:exit,routeEdges:[exit]}),{assertion:(n,c)=>assert(n&&c.roundExit===exit)});
const boundary=E.find(e=>!e.closed&&api.boardEdge(e.b)&&!e.b.out.some(q=>q!==e.twin&&!q.closed&&api.legalTurn(e,q,'sedan')&&api.canLeave(q,'sedan')));
assert(boundary);
test('boundary-no-return',actor(boundary,{goal:{x:-999,y:-999},retryRouteAt:1000}),{assertion:n=>assert.equal(n,null)});
test('fallback-deterministic',actor(incoming,{goal:{x:-999,y:-999},retryRouteAt:1000}),{assertion:(n,c)=>assert(n&&c.choice===1)});
return results;
`;
function run(code,candidateMode){return new Function('assert','candidateMode',fixture.prefix+instrument(code,candidateMode)+checks)(assert,candidateMode);}
const actual=run(fixture.code,true);
assert.equal(actual.length,12);
console.log(JSON.stringify({fixture:'Route planner preview',cases:actual.map(q=>q.name),previewReadOnly:actual.length,productionIntegrated:true}));
