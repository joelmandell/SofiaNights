'use strict';
const assert=require('node:assert/strict');
const interlockOrder=(a,b)=>a<b?-1:a>b?1:0;
  // Pure bounded coordinator review. Nothing returned here actuates native movement.
  // Synthetic proof rows are accepted only by the private deterministic tests; native captures explicitly lack admission support.
  function reviewInterlockEpoch(frame,previous,requests,proofs){
    const reason=(why,lease=previous?.lease??null)=>Object.freeze({epoch:frame?.epoch??null,decision:why,lease,actuation:false});
    if(!frame||!Number.isSafeInteger(frame.epoch)||frame.epoch<1||previous&&frame.epoch<=previous.epoch)return reason('stale-epoch');
    if(!Array.isArray(requests)||requests.length>32||!Array.isArray(proofs)||proofs.length>64||requests.some(q=>!q||typeof q.key!=='string')||new Set(requests.map(q=>q.key)).size!==requests.length)return reason('request-bound');
    const lease=previous?.lease??null;
    const all=[...(frame.road?.rows??[]),...(frame.rail?.rows??[])],byKey=new Map(all.map(q=>[q.key,q]));
    if(all.length>2560||byKey.size!==all.length||all.some(q=>!q?.key||!Number.isSafeInteger(q.generation)))return reason('participant-identity-unknown');
    const observed=frame.road?.observationComplete&&frame.rail?.observationComplete&&frame.road.epoch===frame.epoch&&frame.rail.epoch===frame.epoch;
    const same=(ref,row)=>!!ref&&!!row&&ref.key===row.key&&ref.generation===row.generation&&(ref.dir==null||ref.dir===row.dir);
    const validRef=ref=>!!ref&&same(ref,byKey.get(ref.key));
    const validEpoch=proof=>proof&&proof.epoch===frame.epoch&&proof.worldGeneration===frame.road?.worldGeneration&&proof.roadRevision===frame.road?.worldRoadRevision&&proof.junctionRevision===frame.road?.junctionRevision;
    const exactProof=(r)=>proofs.find(p=>p?.requestKey===r.key&&validEpoch(p)&&same(r,p.actor));
    const fully=(p)=>p&&Array.isArray(p.participants)&&p.participants.length===all.length&&new Set(p.participants.map(q=>q?.key)).size===all.length&&
      p.participants.every(q=>q&&validRef(q)&&['clear','conflict'].includes(q.status));
    const validCapacity=(p)=>p?.receiver&&typeof p.receiver.edge==='string'&&Number.isInteger(p.receiver.lane)&&p.receiver.lane>=0&&
      [p.receiver.start,p.receiver.end,p.receiver.bodyRequired,p.receiver.freeLength].every(Number.isFinite)&&
      p.receiver.start<=p.receiver.end&&p.receiver.bodyRequired>0&&p.receiver.freeLength>=p.receiver.bodyRequired&&
      p.receiver.freeLength<=p.receiver.end-p.receiver.start&&p.receiver.unknown===false;
    // A native frame by itself cannot issue any permit. Controlled synthetic proof rows test transitions only.
    if(!observed||!frame.proofMode||frame.proofMode!=='synthetic-contract')return reason('observation-only');
    if(lease){
      if(!validRef(lease.actor))return reason('lease-identity-unknown',lease);
      const r=requests.find(q=>q.key===lease.actor.key&&q.generation===lease.actor.generation),p=r&&exactProof(r);
      if(!p||!fully(p))return reason('lease-proof-unknown',lease);
      if(lease.state==='occupied'){
        if(p.ownedClaimsClear!==true||p.measuredRearClear!==true||p.actualBodyClear!==true)return reason('retain-occupied',lease);
        return reason('clear-ack-pending',Object.freeze({...lease,state:'clearing'}));
      }
      if(lease.state==='clearing'||lease.state==='withdrawing'){
        if(p.capRemovalAcknowledged!==true)return reason('retain-caps',lease);
        return reason('released',null);
      }
      if(p.entryObserved===true&&(!p.oldOwnersDrained||!p.capAppliedAcknowledged))return reason('retain-unexpected-occupancy',Object.freeze({...lease,state:'occupied'}));
      if(p.ownerDependency||!validCapacity(p)||p.currentSignalLegal!==true||p.stageClear!==true)return reason('withdraw-ack-pending',Object.freeze({...lease,state:'withdrawing'}));
      if(p.oldOwnersDrained!==true||p.capAppliedAcknowledged!==true)return reason('draining',lease);
      if(p.entryObserved===true)return reason('occupied',Object.freeze({...lease,state:'occupied'}));
      return reason('review-ready',lease);
    }
    const candidates=requests.filter(r=>Number.isSafeInteger(r.firstEligibleEpoch)&&r.firstEligibleEpoch>=1&&r.firstEligibleEpoch<=frame.epoch&&validRef(r)&&['road','rail'].includes(r.mode))
      .slice().sort((a,b)=>a.firstEligibleEpoch-b.firstEligibleEpoch||interlockOrder(a.key,b.key));
    for(const r of candidates){
      const p=exactProof(r);
      if(!fully(p)||!validCapacity(p)||p.stageClear!==true||p.currentSignalLegal!==true||p.ownerDependency||
        p.participants.some(q=>q.key!==r.key&&q.status==='conflict'&&q.canYieldBeforeEntry!==true))continue;
      return reason('review-selected',Object.freeze({actor:Object.freeze({key:r.key,generation:r.generation,dir:r.dir??null}),mode:r.mode,state:'draining',firstEligibleEpoch:r.firstEligibleEpoch}));
    }
    return reason('no-eligible-request');
  }


const A={key:'road:a',generation:1,dir:null,mode:'road',firstEligibleEpoch:1},B={key:'rail:b',generation:2,dir:1,mode:'rail',firstEligibleEpoch:2},C={key:'bus:c',generation:3,dir:null};
const F=(epoch,reverse=false)=>({epoch,proofMode:'synthetic-contract',road:{epoch,worldGeneration:1,worldRoadRevision:1,junctionRevision:1,observationComplete:true,rows:reverse?[C,A]:[A,C]},rail:{epoch,observationComplete:true,rows:[B]}});
const P=(f,r,x={})=>({requestKey:r.key,actor:r,epoch:f.epoch,worldGeneration:1,roadRevision:1,junctionRevision:1,
 participants:[A,B,C].map(q=>({...q,status:'clear'})),stageClear:true,currentSignalLegal:true,ownerDependency:false,
 receiver:{edge:'receiver',lane:0,start:0,end:3,bodyRequired:1,freeLength:2,unknown:false},
 oldOwnersDrained:false,capAppliedAcknowledged:false,capRemovalAcknowledged:false,entryObserved:false,
 ownedClaimsClear:false,measuredRearClear:false,actualBodyClear:false,...x});
const decide=(f,l=null,p=[P(f,A),P(f,B)],r=[A,B])=>reviewInterlockEpoch(f,l,r,p);
const cases=[],check=(name,fn)=>{fn();cases.push(name);};
check('order invariant',()=>{const f=F(3);assert.deepEqual(decide(f),decide(F(3,true),null,[P(f,B),P(f,A)],[B,A]));assert.equal(decide(f).lease.actor.key,A.key);});
check('native observation cannot authorize',()=>{const f=F(3);delete f.proofMode;assert.equal(decide(f).decision,'observation-only');assert.equal(decide(f).lease,null);});
check('unknown roster',()=>{const f=F(3);f.road.observationComplete=false;assert.equal(decide(f).decision,'observation-only');});
check('missing participant',()=>{const f=F(3),p=P(f,A);p.participants.pop();assert.equal(decide(f,null,[p],[A]).lease,null);});
check('non-yieldable conflicting bus',()=>{const f=F(3),p=P(f,A);p.participants[2].status='conflict';assert.equal(decide(f,null,[p],[A]).lease,null);});
check('stale proof',()=>{const f=F(3),p=P(f,A,{epoch:2});assert.equal(decide(f,null,[p],[A]).lease,null);});
check('receiver blocked oldest waits, other ready',()=>{const f=F(3),p=P(f,A);p.receiver.freeLength=.9;assert.equal(decide(f,null,[p,P(f,B)]).lease.actor.key,B.key);});
check('signal red',()=>{const f=F(3);assert.equal(decide(f,null,[P(f,A,{currentSignalLegal:false})],[A]).lease,null);});
check('old owner dependency',()=>{const f=F(3);assert.equal(decide(f,null,[P(f,A,{ownerDependency:true})],[A]).lease,null);});
let f=F(3),l=decide(f);
check('no grant before cap ack and native owner drain',()=>{const g=F(4);assert.equal(decide(g,l,[P(g,A,{oldOwnersDrained:true})]).decision,'draining');});
check('ready is observation only',()=>{const g=F(4),p=P(g,A,{oldOwnersDrained:true,capAppliedAcknowledged:true});assert.equal(decide(g,l,[p]).decision,'review-ready');assert.equal(decide(g,l,[p]).actuation,false);});
check('pre-entry withdrawal waits ack',()=>{const g=F(4),p=P(g,A,{stageClear:false});const w=decide(g,l,[p]);assert.equal(w.lease.state,'withdrawing');const h=F(5);assert.equal(decide(h,w,[P(h,A)]).decision,'retain-caps');assert.equal(decide(h,w,[P(h,A,{capRemovalAcknowledged:true})]).lease,null);});
check('occupied cannot timeout release',()=>{const g=F(4),p=P(g,A,{oldOwnersDrained:true,capAppliedAcknowledged:true,entryObserved:true});const o=decide(g,l,[p]);assert.equal(o.lease.state,'occupied');const h=F(10000);assert.equal(decide(h,o,[P(h,A,{ownedClaimsClear:true})]).decision,'retain-occupied');const u=F(10001),q=P(u,A,{ownedClaimsClear:true,measuredRearClear:true,actualBodyClear:true});const clear=decide(u,o,[q]);assert.equal(clear.lease.state,'clearing');const v=F(10002);assert.equal(decide(v,clear,[P(v,A,{capRemovalAcknowledged:true})]).lease,null);});
check('unexpected occupancy retained',()=>{const g=F(4),r=decide(g,l,[P(g,A,{entryObserved:true})]);assert.equal(r.lease.state,'occupied');});
check('stale actor generation retains lease',()=>{const g=F(4);g.road.rows=[{...A,generation:9},C];assert.equal(decide(g,l).lease,l.lease);});
check('stale epoch retains lease',()=>assert.equal(decide(F(3),l).decision,'stale-epoch'));
check('fair next request after completion',()=>{const g=F(8),a={...A,firstEligibleEpoch:8};assert.equal(decide(g,null,[P(g,a),P(g,B)],[a,B]).lease.actor.key,B.key);});
console.log('INTERLOCK PURE CONTRACT '+JSON.stringify({cases,productionActuation:false}));
