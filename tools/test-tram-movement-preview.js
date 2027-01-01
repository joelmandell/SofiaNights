'use strict';
const assert=require('node:assert/strict');
const fixture=require('./traffic-fixture-harness');
const anchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
assert.equal(fixture.code.split(anchor).length,2);
const source=fixture.code.replace(anchor,anchor+
 ' __qaPreview:previewTramMovement, __qaSnapshot:snapshotTurnoutRequests, __qaRail:railTraffic, __qaSquare:squareRequest, __qaLimits:crossingLimits, __qaClock:t=>{clock=t;},');
const checks=`
Drivers.build();Trams.fit(0,GRID);Trams.__qaClock(250);
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM25:0:0');
assert(tram,'expected actual TM25 simulated actor');
const freeze=o=>{if(o&&typeof o==='object'){assert(Object.isFrozen(o));for(const q of Object.values(o))freeze(q);}};
const cases=[];
function state(){return fleet.map(t=>({id:t.id,s:t.s,dir:t.dir,dwell:t.dwell,parked:t.parked,arrival:t.turnoutArrival,
 distance:t.travelDistance,path:t.path,boarders:t.boarders,blocked:t.clearanceBlocked}));}
function sample(name,tr,d,options,expected){
 const before=state(),p=Trams.__qaPreview(tr,d,options);freeze(p);
 assert.deepEqual(Trams.__qaPreview(tr,d,options),p);assert.deepEqual(state(),before);
 assert.equal(p.clearanceProven,false);assert.equal(p.admissionSupported,false);
 expected(p);
 if(p.stopReason==='sampled'){
  assert.equal(p.rows[0].travel,0);assert.equal(p.rows.at(-1).travel,d);
  for(let i=0;i<p.rows.length;i++){
   const r=p.rows[i],q=Trams.__pointAt(tr.path,tr.s+tr.dir*r.travel,tr.dir);
   assert.equal(r.s,tr.s+tr.dir*r.travel);assert.equal(r.x,q.x);assert.equal(r.y,q.y);
   assert.equal(r.ang,Math.atan2(q.dy*tr.dir,q.dx*tr.dir));
   if(i)assert(r.travel-p.rows[i-1].travel<=.005+1e-10);
  }
  assert(p.rows.length<=(options?.maxSamples??256));
 }else assert.equal(p.rows.length,0);
 cases.push(name);
}
const lo=tram.path.serviceStart??tram.path.startS??0,hi=tram.path.endS??tram.path.len;
const start=tram.path.terminal>0?4.37:tram.path.len-4.37,dir=tram.path.terminal;
assert([1,-1].includes(dir)&&start>=lo&&start<=hi);
Object.assign(tram,{s:start,dir,dwell:0,parked:false,boarders:null,speed:.378,travelDistance:10});
const q=Trams.__qaSquare(tram);assert(q&&q.room<0&&q.arm==='out');
sample('zero',tram,0,undefined,p=>assert.equal(p.rows.length,1));
const nextStop=tram.path.stops.map(st=>(st.s-tram.s)*tram.dir).filter(d=>d>0).sort((a,b)=>a-b)[0]??Infinity;
const reach=Math.min(.1,nextStop,(Trams.turnback(tram)-tram.s)*tram.dir);
assert(reach>0);
sample('actual-TM25-direction',tram,reach,undefined,p=>assert.equal(p.stopReason,'sampled'));
assert(reach>.005,'fixture requires enough exact path for the cap');
sample('sample-bound',tram,reach,{maxSamples:2},p=>assert.equal(p.stopReason,'sample-limit'));
sample('foreign-actor',{...tram},.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));
sample('invalid-travel',tram,-1,undefined,p=>assert.equal(p.stopReason,'invalid-travel'));
sample('turnback-limit',tram,(Trams.turnback(tram)-tram.s)*tram.dir+.01,undefined,p=>assert.equal(p.stopReason,'turnback-limit'));
tram.dwell=1;sample('boarding-dwell',tram,.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));tram.dwell=0;
tram.boarders={};sample('active-boarders',tram,.01,undefined,p=>assert.equal(p.stopReason,'unsupported-source'));tram.boarders=null;
if(Number.isFinite(nextStop)&&nextStop<(Trams.turnback(tram)-tram.s)*tram.dir){
 sample('platform-limit',tram,nextStop+.001,undefined,p=>assert.equal(p.stopReason,'platform-limit'));
}
const wait=fleet.find(t=>t!==tram&&t.path.terminal&&t.path!==tram.path);
assert(wait);
const old=wait.path.terminal;
Object.assign(wait,{s:old>0?wait.path.len-(wait.path.northTurn?10.4:9.8)-.05:0,dir:-old,dwell:0,parked:false});
// The snapshot contract tests the actual crossingLimits on bounded synthetic
// request rows for these two real shape identities, not actual traffic claims.
const a={tr:tram,arm:'out',room:-.02,arrival:211.65};
const b={tr:wait,arm:'in',room:.1,arrival:226.25};
const rows=[a,b],limits=Trams.__qaLimits(rows,'turnout'),before=state();
assert(limits.has(wait)&&!limits.has(tram));
const s=Trams.__qaSnapshot(rows,rows,limits,limits);freeze(s);
assert.deepEqual(Trams.__qaSnapshot(rows.slice().reverse(),rows,limits,limits),s);
assert.equal(s.requests[0].actorId,tram.id);assert.equal(s.requests[0].positionClass,'inside');
assert.equal(s.requests[1].positionClass,'pending');assert.equal(s.requests[1].turnoutLimited,true);
assert.equal(s.requests[1].turnoutOwner,tram.id);assert.equal(s.rearClearProven,false);
assert.equal(s.admissionSupported,false);assert.deepEqual(state(),before);
const veto=Trams.__qaSnapshot(rows,[a],new Map(),new Map([[wait,{room:0,owner:tram.id,section:'northBend'}]]));
assert.equal(veto.requests[1].eligible,false);assert.equal(veto.requests[1].combinedSection,'northBend');
assert.equal(Trams.__qaSnapshot(Array(33).fill(a),[],new Map(),new Map()).complete,false);
cases.push('same-order-independent-snapshot','bend-veto','bounded-snapshot');
let observed=null;
Trams.__qaRail(x=>{assert.equal(observed,null);observed=x;});
assert(observed);freeze(observed);assert.equal(observed.admissionSupported,false);
cases.push('actual-railTraffic-observation');
return cases;
`;
const cases=new Function('assert',fixture.prefix+source+checks)(assert);
console.log(JSON.stringify({fixture:'Nominal rail movement and turnout observations',cases,clearanceProven:false,admissionSupported:false}));
