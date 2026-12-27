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
