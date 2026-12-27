'use strict';
// This residential bend has one through lane each way. A return across
// the two unequal offsets fits a hatch, while a longer body used to
// hit the per-pose kerb fallback and reverse toward its follower.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({edges,','__roundTest:()=>({edges,laneJoin,turnBlend,')+`
Drivers.build();
const g=Drivers.__roundTest(),roads=g.edges.filter(e=>e.sourceWayId==='1223449813');
assert.equal(roads.length,8);
let rejected=0,returns=0,through=0;
function continuous(e,next,kind){
  const lane=g.laneOffset(e,0,kind),target=g.laneOffset(next,0,kind);
  let p;
  for(let i=-128;i<=128;i++){
    const d=(i/128)*Math.min(.44,(i<0?e:next).len/2);
    const q=Drivers.place(i<0?{kind,e,next,s:e.len+d,lane:0,off:lane.off}:
      {kind,e:next,s:d,prev:e,prevOff:lane.off,lane:target.idx,off:target.off});
    if(!Drivers.__roadClear(kind,q.x,q.y,q.ang))return false;
    if(p){
      const dx=q.x-p.x,dy=q.y-p.y,da=q.ang-p.ang;
      if(dx*Math.cos(p.ang)+dy*Math.sin(p.ang)<=0||Math.hypot(dx,dy)>.012||
         Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))>.08)return false;
    }
    p=q;
  }
  return true;
}
// Check the unfitted lane path independently of the visible fallback.
// Never require a bad visible pose for this regression to pass.
function rawOverhang(e,kind){
  const b=e.twin,ao=g.laneOffset(e,0,kind).off,bo=g.laneOffset(b,0,kind).off;
  const j=g.laneJoin(e,ao,b,bo),from=Math.atan2(e.dy,e.dx);
  for(let i=-128;i<=128;i++){
    const arm=i<0?e:b,off=i<0?ao:bo,t=Math.abs(i/128),f=t*t*(3-2*t);
    const d=i*g.turnBlend(arm,kind)/128;
    const ang=from-Math.PI*(.5+Math.sign(i)*.5*f);
    const x=e.b.x+arm.dx*d-arm.dy*off*f+j.x*(1-f);
    const y=e.b.y+arm.dy*d+arm.dx*off*f+j.y*(1-f);
    if(!Drivers.__roadClear(kind,x,y,ang))return true;
  }
  return false;
}
for(const e of roads){
  assert(e.b.out.length>1&&e.b.out.includes(e.twin));
  assert(!g.allowed(e,'semi')&&!g.legalTurn(e,e.twin,'semi'));
  for(const kind of ['sedan','police','taxi','van','hatch']){
    assert(g.allowed(e,kind)&&g.canLeave(e,kind)&&g.reachesExit(e,kind),kind+' lost its exit at '+e.id);
    assert(e.b.out.some(out=>out!==e.twin&&g.legalTurn(e,out,kind)&&g.reachesExit(out,kind)&&continuous(e,out,kind)),
      kind+' lacks a clear through route at '+e.id);
    through++;
    if(kind==='hatch'){
      assert(g.legalTurn(e,e.twin,kind)&&continuous(e,e.twin,kind),'lost safe hatch return '+e.id);
      returns++;
    }else{
      assert(rawOverhang(e,kind),kind+' can safely return now, recheck clearance');
      assert(!g.legalTurn(e,e.twin,kind),kind+' accepted a reversing turn '+e.id);
      rejected++;
    }
  }
}
// End-of-road returns still connect their incoming streets.
const terminal=g.edges.find(e=>e.id==='osm:255061237:segment:0:forward');
assert(terminal&&terminal.b.out.length===1);
for(const kind of ['hatch','taxi','police','sedan','van']){
  assert(g.legalTurn(terminal,terminal.twin,kind)&&continuous(terminal,terminal.twin,kind));
}
console.log('Asymmetric return sweeps',{rejected,returns,through});
`)(require('node:assert/strict'));
