'use strict';
// Each clipped service and inferred return runs in isolation. Keep the
// signals, turn reservations, timetable-independent driving profile and
// door logic active. Mixed traffic is covered by the replay fixtures.
const {prefix,code}=require('./traffic-fixture-harness');
const hooks=code.replace('__busRoutes:', '__createBus:createBus,__busRoutes:');
new Function('assert',prefix+hooks+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const routes=Drivers.__busRoutes(),paths=new Set(routes.flatMap(r=>[r,r.returnPath]).filter(Boolean));
const scene={g:{vt:0},peds:[],networkTrams:[],nearPeds:()=>[]};
const dt=.05,ends={boundary:0,clipped:0,through:0,turn:0,layover:0};
let steps=0,stops=0,signals=0,maxDelta=0,maxYaw=0;
// Curves where a rotating lane normal or a clipped end previously
// sent the body backwards despite increasing route distance. Include
// intermediate kerb shifts as well as a fully extended bay.
const curves=[
  ['200:shape:8ehxjl',13.79],['X43:shape:13jlvzo',48.4],['213:shape:15j4bk8',15.75],
  ['6:shape:qhsoos:network-return',47.16],['7:shape:1w6o8rd:network-return',49.8],
  ['N3:shape:73tuqz',26.2],['N4:shape:q2hjsg',45.04],
  ['N4:shape:1kz5mom:return:N4:shape:q2hjsg',45.15],
  ['2:shape:1b6pae2:network-return',52.49],['8:shape:u4q8bw:network-return',52.49],
  ['N4:shape:q2hjsg:return:N4:shape:1kz5mom',129],['9:shape:1ar9uic:return:9:shape:e9pyb8',.008],
  ['94:shape:1by35eu',44.883],['200:shape:1g180tn',48.457]
];
let samples=0;
for(const [id,centre] of curves){
  const r=[...paths].find(q=>q.id===id);
  assert(r&&centre<=r.len,id+' missing curve');
  for(const bay of [0,.5,1]){
    const from=Math.max(0,centre-.5),to=Math.min(centre+.5,r.len);
    const n=Math.ceil((to-from)*1000);
    let prev=Drivers.placeBus({r,kind:r.kind,s:from,bay});
    for(let i=1;i<=n;i++){
      const s=from+(to-from)*i/n,p=Drivers.placeBus({r,kind:r.kind,s,bay});
      const dx=p.x-prev.x,dy=p.y-prev.y;
      assert(Math.min(dx*p.ux+dy*p.uy,dx*prev.ux+dy*prev.uy)>0,id+' reversed at '+s);
      assert(Math.hypot(dx,dy)<.003&&Math.cos(p.ang-prev.ang)>Math.cos(.01),id+' snap at '+s);
      assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),id+' off road at '+s);
      prev=p;samples++;
    }
  }
}
for(const r of paths){
  const b=Drivers.__createBus(r,0,1),id=b.id;
  Drivers.buses.splice(0,Infinity,b);
  Drivers.__indexVehicles();
  const count=Drivers.__busJunctionEvents(r).filter(e=>e.sig).length;
  // Allow one full cycle at every light plus door and turnaround time.
  const budget=Math.ceil((r.len/b.v+count*16+r.stops.length*2+20)/dt);
  let visits=0,opened=0,layover=0,turn=0;
  for(let i=0;i<budget&&b.r===r&&(!b.retired||b.pendingReturn);i++){
    const prev=Drivers.placeBus(b),s=b.s,dist=b.distance||0,stop=b.stop;
    const wait=b.wait,doors=b.doorOpen||0,remaining=b.layover;
    scene.g.vt=steps++*dt;
    Drivers.__tickOfflineBus(dt,scene);
    assert.equal(b.id,id);
    assert.equal(Drivers.buses[0],b);
    assert.equal(b.dir,1);
    assert((b.distance||0)>=dist&&!b.recoveryReason);
    const p=Drivers.placeBus(b);
    const dx=p.x-prev.x,dy=p.y-prev.y;
    const delta=Math.hypot(dx,dy),yaw=Math.acos(Math.max(-1,Math.min(1,p.ux*prev.ux+p.uy*prev.uy)));
    assert(delta<.09&&yaw<Math.PI/12,r.id+' discontinuity at '+s);
    maxDelta=Math.max(maxDelta,delta);maxYaw=Math.max(maxYaw,yaw);
    if(b.turning||b.doorOpen>0||b.layover||b.r!==r)
      assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang),r.id+' outside roadway at '+s);
    if(b.r!==r)break;
    assert(b.s>=s&&b.s<=r.len&&b.s-s<=b.v*dt+1e-8,r.id+' invalid trip progress at '+s);
    // A stopped bus can change its bay offset, but it may never
    // slide backwards relative to either end of a simulation step.
    assert(Math.min(dx*p.ux+dy*p.uy,dx*prev.ux+dy*prev.uy)>=-1e-8,r.id+' reversed at '+s);
    if(b.waitReason==='signal')signals++;
    if(wait>0)assert.equal(b.s,s);
    if(b.stop!==stop){
      assert.equal(b.stop,visits++,r.id+' skipped or repeated a platform');
      assert.equal(b.s,r.stops[b.stop].s);
      assert(b.wait>0);
    }
    if(b.doorOpen>0){
      assert.equal(b.s,r.stops[b.stop].s);
      assert.equal(b.s,s);
      if(!doors)assert.equal(b.stop,opened++);
    }
    if(b.turning)turn++;
    if(!remaining&&b.layover)assert.equal(b.layover,2.5);
    if(remaining>0){
      assert.equal(b.waitReason,'layover');
      assert.equal(b.layover,Math.max(0,remaining-dt));
      assert.equal(b.s,r.len);
      assert.equal(delta,0);
      assert.equal(b.doorOpen,0);
      layover++;
    }
    if(b.terminalHold){
      assert(Drivers.visibleBuses.includes(b)&&Drivers.busOpacity(b)===1);
      assert(Drivers.nearbyVehicles(p.x,p.y,.1,!!p.underground).some(q=>q.actor===b),
        r.id+' lost terminal occupancy');
    }
  }
  assert.equal(visits,r.stops.length,r.id+' stop visits');
  assert.equal(opened,visits,r.id+' door events');
  stops+=visits;
  if(r.returnPath){
    assert(b.r===r.returnPath&&b.r.returnPath===r,r.id+' failed return');
    assert.equal(b.r.kind,r.kind);
    assert.equal(b.r.num,r.num);
    assert(!b.retired&&!b.terminalHold&&!b.layover&&!b.turning);
    assert.deepEqual(r.pts.at(-1),b.r.pts[0]);
    if(r.throughReturn){
      assert(!turn&&!layover&&b.s<=b.v*dt);
      ends.through++;
    }else if(Drivers.canTurnCoach(r)){
      assert(turn*dt>=3.4&&!layover&&b.s<=.55);
      ends.turn++;
    }else{
      assert(!turn&&layover*dt>=2.5&&layover*dt<=2.5+dt+1e-9);
      assert.equal(b.s,0);
      ends.layover++;
    }
  }else{
    const [x,y]=r.pts.at(-1);
    assert(b.retired&&b.fadeRemaining>0&&!b.pendingReturn&&b.s===r.len,r.id+' failed exit');
    assert(!layover&&!turn&&Drivers.visibleBuses.includes(b));
    if(Math.min(x,y,GRID-x,GRID-y)<.02)ends.boundary++;
    else{
      assert(!r.stops.some(q=>r.len-q.s<=.32),r.id+' skipped terminal hold');
      ends.clipped++;
    }
  }
  Drivers.__releaseJunction(b);
}
assert(routes.length>=100&&paths.size>=116&&stops>=294&&signals>0);
assert.deepEqual(ends,{boundary:52,clipped:32,through:8,turn:18,layover:6});
console.log('Complete bus trips',{paths:paths.size,samples,steps,stops,signals,ends,maxDelta,maxYaw});
`)(require('node:assert/strict'));
