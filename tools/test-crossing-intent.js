#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.buses.splice(0);Drivers.seed(0);Drivers.__pauseAdmission();Drivers.__indexVehicles();
const signal=Drivers.signals.find(s=>s.x===24.29&&s.y===30.91);
const a={x:23.8538417253088,y:31.42771223611037},b={x:24.114158274691196,y:30.256287763889627};
const span=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/span,dy=(b.y-a.y)/span;
const walker=(a,b)=>({...a,tx:b.x,ty:b.y,state:'walk',sp:1,ph:0,fx:1,fy:0});
const p=walker(a,b);
// The OSM 505244612 approach and its adjacent rail bed. The far kerb
// is outside the .64-node lookup, but the swept path crosses this light.
assert(signal?.heads.some(h=>h.approachId==='osm:505244612:segment:0:forward'));
assert(Math.hypot(signal.x-b.x,signal.y-b.y)>.64);
const movement=R.crossingMovement({...a,path:[b]},b.x,b.y);
assert(movement&&R.walkable(a.x,a.y)&&R.walkable(b.x,b.y));
for(const [start,end] of [[a,b],[b,a]]){
  const actor=walker(start,end),route=R.crossingMovement({...start,path:[end]},end.x,end.y);
  for(let t=0;t<16;t+=.25){
    g.vt=t;
    const valid=Drivers.phase(signal,dx,dy,t).green;
    assert.equal(Drivers.reservePedestrianCrossing(actor,start.x,start.y,route,R),valid,'wrong admission at '+t);
    assert.equal(Drivers.__activePedestrianClaims(),Number(valid));
    if(valid)Drivers.updatePedestrianCrossing(actor,false);
  }
}
const leg=(x,y)=>[[{x:signal.x-x,y:signal.y-y},{x:signal.x+x,y:signal.y+y}]];
// Direction, not the length of the step or which side of the junction
// contains the start, decides the active group.
for(const length of [.04,.88]){
  const along={radius:.14,segments:leg(signal.dx*length,signal.dy*length)};
  const across={radius:.14,segments:leg(-signal.dy*length,signal.dx*length)};
  for(let t=0;t<16;t+=.25){
    g.vt=t;
    for(const [route,vx,vy] of [[along,signal.dx,signal.dy],[across,-signal.dy,signal.dx]]){
      const actor={walkCamera:true,state:'walk'};
      assert.equal(Drivers.reservePedestrianCrossing(actor,signal.x,signal.y,route,R),Drivers.phase(signal,vx,vy,t).green);
      Drivers.updatePedestrianCrossing(actor,false);
    }
  }
}

R.peds=[p];R.buildPedGrid();p.off=4; // old nudging grace period cannot authorize a crossing
g.vt=0;
assert(Drivers.phase(signal,dx,dy,g.vt).red);
for(let i=0;i<60;i++){
  R.moveTo(p,b.x,b.y,.05,.01);
  assert(!p.crossingJunction&&!R.onTrack(p.x,p.y)&&!R.onCarriageway(p.x,p.y));
}
assert.equal(p.waitFor,'traffic');
g.vt=4;
assert(Drivers.phase(signal,dx,dy,g.vt).green);
for(let i=0;i<30&&!p.crossingJunction;i++)R.moveTo(p,b.x,b.y,.05,.01);
assert(p.crossingJunction&&p.crossingMovement&&R.onCarriageway(p.x,p.y));
g.vt=12;
assert(Drivers.phase(signal,dx,dy,g.vt).red);
Drivers.update(2,R);
const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
assert(Drivers.pedestrianClaimBlocksTram(center,.05),'occupied crossing expired during a delayed walker update');
assert(Drivers.pedestrianClaimBlocksVehicle({r:true},'bus',center,.05));
Drivers.seed(0);Drivers.__pauseAdmission();
Drivers.updatePedestrianCrossing(p,true);
assert(Drivers.pedestrianClaimBlocksTram(center,.05),'vehicle index rebuild lost the occupied crossing');
for(let i=0;i<80&&p.crossingJunction;i++)R.moveTo(p,b.x,b.y,.05,.01);
assert(!p.crossingJunction&&!R.onCarriageway(p.x,p.y)&&!R.onTrack(p.x,p.y));
assert(!Drivers.pedestrianClaimBlocksTram(center,.05),'traffic remained blocked after the owner left');

// A waiter at the opposite kerb must yield without being pushed into the
// street. Use actual route planning, rail probes, sidewalk and crowd grid.
const u=walker(a,b),v=walker(b,a);v.fx=-1;v.ph=1;
R.peds=[u,v];g.vt=4;
let minGap=Infinity,completed=false;
for(let i=0;i<440;i++){
  g.vt+=.05;R.buildPedGrid();
  for(const w of R.peds){
    R.moveTo(w,w.tx,w.ty,.05,.01);
    minGap=Math.min(minGap,Math.hypot(v.x-u.x,v.y-u.y));
  }
  R.separatePeds(.05);
  minGap=Math.min(minGap,Math.hypot(v.x-u.x,v.y-u.y));
  assert(Drivers.__activePedestrianClaims()<=1,'opposing pedestrian swept paths crossed');
  for(const w of R.peds)if(R.onCarriageway(w.x,w.y)||R.onTrack(w.x,w.y))
    assert(w.crossingJunction,'crowd nudge left walker on an unreserved hazard');
  if(R.peds.every(w=>!w.crossingJunction&&Math.hypot(w.x-w.tx,w.y-w.ty)<.03)){completed=true;break;}
}
assert(minGap>=.20-1e-8,'opposing walkers interpenetrated');
assert(completed,'opposing walkers deadlocked at the kerb');
assert.equal(Drivers.__activePedestrianClaims(),0);

// An ordinary crossing can meet a newly indexed vehicle between two clear
// endpoints. Neither a large step nor an earlier wait allows tunnelling.
const route={radius:.14,points:[a,b],segments:[[a,b]]};
const w=walker(a,b);Object.assign(w,{x:a.x+dx*.27,y:a.y+dy*.27,sp:9,vx:dx*9,vy:dy*9});
R.peds=[w];R.buildPedGrid();g.vt=4;
assert(Drivers.reservePedestrianCrossing(w,a.x,a.y,route,R));
const pose={...center,ang:Math.atan2(dx,-dy)};
Drivers.__moveIndexedVehicle({kind:'sedan'},'sedan',pose);
assert(!R.vehicleAt(w.x,w.y,.10)&&!R.vehicleAt(b.x,b.y,.10));
const before={x:w.x,y:w.y};
R.moveTo(w,b.x,b.y,.1,.01);
assert(w.x===before.x&&w.y===before.y&&w.waitFor==='traffic'&&w.crossingJunction,'swept vehicle was ignored');
Drivers.__indexVehicles();Drivers.updatePedestrianCrossing(w,false);

// The coach nose extends .34, and pedestrian contact extends another .10.
for(const sign of [-1,1]){
  const allowed=(along,across)=>Drivers.pedestrianClearanceDistance(0,0,0,sign,.08,[{x:across,y:along*sign,state:'walk'}]);
  assert.equal(allowed(.43,0),0);
  assert(Math.abs(allowed(.48,0)-.039)<1e-8);
  assert(allowed(.41,.186)<.08);
  assert.equal(allowed(.41,.196),.08);
  assert.equal(allowed(-.41,0),.08);
}
return {signal:signal.id,intervals:384,minGap,completed,occupiedReset:true,blockedSweep:true};
`;
console.log('Pedestrian crossing coordination passed:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
