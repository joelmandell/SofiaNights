'use strict';
// Permanent queue lines must clear a later arrival even if the driver
// reached red while the crossing approach was still empty.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),kinds=['hatch','taxi','police','van','sedan','semi'];
const [driver,waiting]=Drivers.fleet,templates=[{...driver},{...waiting}];
Drivers.fleet.splice(2);
let checks=0,steps=0,releases=0,coachChecks=0;
for(const [arm,out,approach,route,turner,queued] of [
  [554835482,951274852,1210604386,554835482,'police','semi'],
  [554835481,157756008,672974536,554835481,'police','van'],
  [554835481,157756008,672974536,157756008,'van','semi'],
  [15362903,26641378,26641378,1429173844,'police','hatch'],
  [951268898,1183712813,951268078,951268898,'hatch','hatch'],
  [615374341,280993924,280993921,280993924,'van','semi'],
  [615374340,280993921,280998224,280993921,'van','semi'],
  [280465081,280990338,608148980,280990338,'van','semi'],
  [688554626,406712454,1279571133,406712454,'van','hatch']
]){
  const a=g.edges.find(e=>e.sourceWayId===String(arm)&&e.b.out.some(q=>q.sourceWayId===String(out)));
  const b=a.b.out.find(e=>e.sourceWayId===String(out));
  const e=a.b.incoming.find(q=>q.sourceWayId===String(approach)),next=a.b.out.find(q=>q.sourceWayId===String(route));
  assert(e&&next&&g.legalTurn(a,b,turner)&&g.legalTurn(e,next,queued));
  const queue=[];
  for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++)for(const target of e.b.out){
    // Both Dondukov queues use the same returning turn. Sweep each
    // receiving lane once and simulate each route below.
    if(arm===554835481&&target!==next)continue;
    if(target===e.twin||!g.allowed(e,kind)||!g.legalTurn(e,target,kind))continue;
    const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,target,body);
    assert(line+body<e.len);
    const off=g.laneOffset(e,lane,kind).off;
    for(const delta of [0,.03,.15]){
      const p=Drivers.place({kind,e,next:target,lane,off,s:e.len-line-delta});
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
      queue.push({kind,p,lane,target});
    }
  }
  for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++){
    if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind))continue;
    const off=g.laneOffset(a,lane,kind).off,after=g.laneOffset(b,lane,kind);
    for(let i=-170;i<=170;i++){
      const d=i*.005;
      if(d>b.len)continue;
      const p=Drivers.place(d<0?{kind,e:a,next:b,s:a.len+d,lane,off}:
        {kind,e:b,prev:a,prevOff:off,s:d,lane:after.idx,off:after.off});
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
      for(const q of queue){
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),
          [arm,kind,lane,d,approach,q.kind,q.lane,q.target.sourceWayId].join(' '));
        checks++;
      }
    }
  }
  if(arm===15362903){
    // Rakovski has a line 9 queue on either side of the junction.
    // Swap priority as well. A car waiting for any exit must leave
    // both directions clear, including the stop-bay transition.
    const coaches=[],held=[];
    for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
      const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===a.b);
      if(!ev)continue;
      assert.equal(r.num,'9');
      for(const bay of [0,.5,1]){
        const at=s=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay});
        const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0);
        const p=at(s);
        assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
        held.push({p,kind:r.kind});
        for(let i=-100;i<=100;i++)coaches.push({p:at(ev.s+i*.01),kind:r.kind});
      }
    }
    assert.equal(held.length,12);
    for(const target of a.b.out)for(const kind of kinds)for(let lane=0;lane<a.lanes;lane++){
      if(!g.allowed(a,kind)||!g.legalTurn(a,target,kind))continue;
      const off=g.laneOffset(a,lane,kind).off,after=g.laneOffset(target,lane,kind);
      const at=d=>Drivers.place(d<0?{kind,e:a,next:target,s:a.len+d,lane,off}:
        {kind,e:target,prev:a,prevOff:off,s:d,lane:after.idx,off:after.off});
      const p=at(-g.entryStopLine(a,target,VehicleGeometry.size(kind).l));
      for(const q of coaches){
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),'coach clipped '+kind);
        coachChecks++;
      }
      for(let i=-150;i<=150;i++){
        const turn=at(i*.005);
        for(const q of held){
          assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,turn,q.kind,q.p,.02),kind+' clipped coach '+i);
          coachChecks++;
        }
      }
    }
  }
  // Opposing traffic either reaches the queue just after the turn
  // is claimed, or waits alone before a side vehicle arrives.
  const sig=a.b.signal;
  for(const delay of [0,.1,.25]){
    const setup=(template,kind,e,next,extra)=>{
      const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
      return {...template,kind,e,next,s:e.len-line-extra,lane:0,off:g.laneOffset(e,0,kind).off,
        speed:.55,v:.55,routeEdges:[next],chosen:true,prev:null,parking:null,distance:0,stuck:0,junctions:new Set()};
    };
    const c=setup(templates[0],turner,a,b,0);
    if(arm===554835481&&turner==='police'){c.lane=1;c.off=g.laneOffset(a,1,turner).off;}
    const oppositePhase=sig&&Math.abs(a.dx*e.dx+a.dy*e.dy)<.5;
    const q=setup(templates[1],queued,e,next,oppositePhase ? .1+delay : .12+delay);
    const start=sig?32-sig.offset-(Math.abs(a.dx*sig.dx+a.dy*sig.dy)>.707?0:8):0;
    const R={g:{vt:start+.1},networkTrams:[],nearPeds:()=>[]};
    Drivers.fleet.splice(0,Drivers.fleet.length,q);
    Drivers.__indexVehicles();
    if(oppositePhase){
      for(let j=0;j<20;j++)Drivers.update(.05,R);
      assert.equal(q.waitReason,'signal','signal '+arm);
    }
    Drivers.fleet.push(c);
    Drivers.__indexVehicles();
    let turnHeld=false,yielded=false,crossed=false;
    for(let j=0;j<400;j++){
      R.g.vt+=.05;
      Drivers.update(.05,R);
      steps++;
      assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),q.kind,Drivers.place(q),.01),'contact '+arm+' step '+j);
      assert(!q.retiring&&!c.retiring);
      turnHeld ||= Drivers.__junctionHeld(c,a.b);
      crossed ||= c.e===b;
      yielded ||= q.waitReason==='signal'||q.waitReason==='junction';
      if(crossed&&q.e===next&&!Drivers.__junctionHeld(c,a.b))break;
    }
    assert(turnHeld&&yielded&&crossed&&q.e===next&&!Drivers.__junctionHeld(c,a.b),'stuck '+arm+' '+delay+' '+c.waitReason+' '+q.waitReason);
    Drivers.__releaseJunction(c);Drivers.__releaseJunction(q);releases++;
  }
}
assert(checks>2200000&&coachChecks>180000&&releases===27);
console.log('Turning queue clearance',{checks,steps,releases,coachChecks});
`)(require('node:assert/strict'));
