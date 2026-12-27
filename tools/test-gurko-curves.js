'use strict';
// The signal at Gurko and Rakovski has two opposing diagonal queues.
// Verify both line 9 directions independently of dispatch order and
// replay the van turn that stalled the junction in calendar seed 1.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='672185579'&&e.direction==='forward');
const a=arm.b.incoming.find(e=>e.sourceWayId==='69975256');
const b=arm.b.out.find(e=>e.sourceWayId==='454967846');
const queue=[];
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const ev=Drivers.__busJunctionEvents(r).find(e=>e.node.x===arm.b.x&&e.node.y===arm.b.y);
  if(!ev)continue;
  assert.equal(r.num,'9');
  assert(ev.sig);
  for(const gap of [0,.03,.15,.3]){
    const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(ev.setback||0,.045)-gap;
    const p=Drivers.placeBus({r,kind:r.kind,s});
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
    queue.push({kind:r.kind,p});
  }
}
assert.equal(queue.length,16);
// Test the receiving arm too. Its opposing inner queue was the one
// reached by the old left-turn curve, even with no bus in the scene.
const opposing=[];
for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<b.twin.lanes;lane++){
  const e=b.twin,next=arm.twin,off=g.laneOffset(e,lane,kind).off;
  const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  opposing.push({kind,p:Drivers.place({kind,e,next,s,lane,off})});
}
let checks=0,opposingChecks=0;
for(const from of arm.b.incoming.filter(e=>e.lanes===1))for(const to of arm.b.out){
  if(to===from.twin)continue;
  for(const kind of ['van','sedan','police','hatch','taxi']){
    if(!g.allowed(from,kind)||!g.legalTurn(from,to,kind))continue;
    const off=g.laneOffset(from,0,kind).off,after=g.laneOffset(to,0,kind).off;
    let last;
    for(let i=-650;i<=650;i++){
      const d=i*.001,p=Drivers.place(d<0?{kind,e:from,next:to,s:from.len+d,lane:0,off}:
        {kind,e:to,prev:from,prevOff:off,s:d,lane:0,off:after});
      if(from===a&&to===b){
        assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
        if(last){
          const dx=p.x-last.x,dy=p.y-last.y;
          assert(dx*Math.cos(last.ang)+dy*Math.sin(last.ang)>0);
          assert(Math.hypot(dx,dy)<.002&&Math.cos(p.ang-last.ang)>Math.cos(.02));
        }
        last=p;
        for(const q of opposing){
          assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),
            kind+' vs '+q.kind+' on the receiving arm at '+d);
          opposingChecks++;
        }
      }
      for(const q of queue){
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),
          from.id+' to '+to.id+' vs line 9 at '+d);
        checks++;
      }
    }
  }
}
assert(checks>600000&&opposingChecks>78000);
const [turn,waiting]=Drivers.fleet;
Drivers.fleet.splice(2);
const van=(c,e,next,v)=>Object.assign(c,{kind:'van',e,next,prev:null,parking:null,chosen:true,
  routeEdges:[next],s:e.len-g.entryStopLine(e,next,VehicleGeometry.size('van').l),
  lane:0,off:g.laneOffset(e,0,'van').off,v,speed:0,stuck:0,distance:0,junctions:new Set()});
van(turn,a,b,.6401780712977052);
van(waiting,b.twin,arm.twin,.5518371204799041);
Drivers.__indexVehicles();
const R={g:{vt:83},nearPeds:()=>[],networkTrams:[]};
let prior=Drivers.place(turn),held=false,crossed=false;
for(let i=0;i<220&&waiting.e===b.twin;i++){
  R.g.vt+=.05;
  Drivers.update(.05,R);
  const p=Drivers.place(turn),q=Drivers.place(waiting);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(turn.kind,p,waiting.kind,q,.02),'contact '+i);
  assert(VehicleGeometry.roadClear(turn.kind,p.x,p.y,p.ang));
  const dx=p.x-prior.x,dy=p.y-prior.y;
  assert(dx*Math.cos(prior.ang)+dy*Math.sin(prior.ang)>=-1e-8);
  assert(Math.hypot(dx,dy)<.07&&Math.cos(p.ang-prior.ang)>Math.cos(.28));
  if(turn.e===b){
    assert.equal(waiting.waitReason,'signal');
    held ||= Drivers.__junctionHeld(turn,a.b);
    crossed=true;
  }
  prior=p;
}
assert(held&&crossed&&!Drivers.__junctionHeld(turn,a.b));
assert(waiting.e===arm.twin&&!waiting.retiring&&!turn.retiring);
console.log('Gurko red queues and van release',{checks,opposingChecks});
`)(require('node:assert/strict'));

// Seed 1. A waiting left-turn van is already at red when the hatch
// arrives on the side street. Sweep both waiting lanes and replay
// the late arrival without overriding the signal or reservation.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const e=find(454967846,'reverse'),next=find(69975256),a=next.twin,b=e.b.out.find(e=>e.sourceWayId==='1315643035');
const kinds=['semi','van','sedan','police','hatch','taxi'];
const queues=[];
for(const kind of kinds)for(const lane of [0,1]){
  if(!g.legalTurn(e,next,kind))continue;
  const off=g.laneOffset(e,lane,kind).off,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  assert(s>0);
  queues.push({kind,p:Drivers.place({kind,e,next,s,lane,off})});
}
let checks=0;
for(const from of e.b.incoming.filter(q=>q.lanes===1))for(const to of from.b.out){
  if(to===from.twin)continue;
  for(const kind of kinds){
    if(!g.legalTurn(from,to,kind))continue;
    const off=g.laneOffset(from,0,kind).off,out=g.laneOffset(to,0,kind);
    for(let i=-325;i<=325;i++){
      const d=i*.002,p=Drivers.place(d<0?{kind,e:from,next:to,s:from.len+d,lane:0,off}:
        {kind,e:to,prev:from,prevOff:off,s:d,lane:out.idx,off:out.off});
      for(const q of queues){
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.025),
          'Gurko left queue '+[kind,from.id,to.id,q.kind,d]);
        checks++;
      }
    }
  }
}
assert(checks>150000);
const [waiting,crossing]=Drivers.fleet;
Drivers.fleet.splice(1);
const car=(c,kind,e,next,v,s)=>Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,
  routeEdges:[next],s,lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
car(waiting,'van',e,next,.4841949813300743,.02);
Drivers.__indexVehicles();
let waited=false,claimed=false,cleared=false;
for(let i=0;i<380;i++){
  const R={g:{vt:290+i*.05},nearPeds:()=>[],networkTrams:[]};
  if(i===50){
    assert(waited&&waiting.e===e);
    car(crossing,'hatch',a,b,.6466397668374702,a.len-1.95);
    Drivers.fleet.push(crossing);
    Drivers.__indexVehicles();
  }
  Drivers.update(.05,R);
  waited||=waiting.waitReason==='signal';
  if(i<50)continue;
  assert(!waiting.retiring&&!crossing.retiring&&Drivers.fleet.includes(crossing)&&Drivers.fleet.includes(waiting));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(waiting.kind,Drivers.place(waiting),crossing.kind,Drivers.place(crossing),.015),
    'Gurko van blocked hatch at '+R.g.vt);
  claimed||=waiting.e===e&&Drivers.__junctionHeld(crossing,a.b);
  if(crossing.e!==a&&waiting.e===next){cleared=true;break;}
}
assert(claimed&&cleared,'Gurko release '+[claimed,cleared,waiting.e.id,waiting.waitReason,crossing.e.id,crossing.waitReason]);
// Existing traffic inside the wider line still has to wait on red,
// stay at its current position and reserve before advancing.
Drivers.__releaseJunction(crossing);Drivers.__releaseJunction(waiting);
Drivers.fleet.splice(0,Infinity,waiting);
const inside=e.len-.25;
car(waiting,'van',e,next,.48,inside);
Drivers.__indexVehicles();
let held=false;
for(let i=0;i<320&&waiting.e===e;i++){
  const R={g:{vt:290+i*.05},nearPeds:()=>[],networkTrams:[]};
  Drivers.update(.05,R);
  if(i<110)assert(waiting.waitReason==='signal'&&Math.abs(waiting.s-inside)<1e-8);
  held||=Drivers.__junctionHeld(waiting,e.b);
}
assert(held&&waiting.e===next&&!waiting.retiring);
console.log('Gurko waiting left-turn queues',checks);
`)(require('node:assert/strict'));
