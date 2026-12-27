'use strict';
// Exercise the two directions of the skewed bus corridor independently
// of a particular fleet seed. The 63-second ring test covers dispatch.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),lanes=[];
const e=graph.edges.find(e=>e.sourceWayId==='28107587'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='53562668');
assert(next);
let profiles=0,poses=0,pairs=0,noses=0;
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===68.66&&q.node.y===47.38);
  if(!ev)continue;
  const dim=VehicleGeometry.size(r.kind);
  const at=d=>Drivers.placeBus({r,kind:r.kind,s:ev.s+d,bay:0});
  const path=[];
  let last;
  for(let i=-300;i<=300;i++){
    const p=at(i/100);
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' pavement '+i);
    if(last){
      const yaw=p.ang-last.ang;
      assert(Math.hypot(p.x-last.x,p.y-last.y)<.032,r.id+' lateral jump '+i);
      assert(Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))<.08,r.id+' cab rotation '+i);
    }
    path.push(p);last=p;poses++;
  }
  profiles++;
  lanes.push({r,ev,path,waiting:at(-dim.l-Math.max(ev.setback||0,.045))});
}
const east=lanes.find(q=>q.r.id==='N1:shape:ncw89d');
for(const id of ['N1:shape:v4mvn6','200:shape:1bq17nq','Х50:shape:vyhba2']){
  const west=lanes.find(q=>q.r.id===id);
  for(let i=0;i<east.path.length;i+=2)for(let j=0;j<west.path.length;j+=2){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(east.r.kind,east.path[i],west.r.kind,west.path[j],.015),id+' through coach '+i+' '+j);
    pairs++;
  }
}
for(const kind of ['sedan','police','taxi','hatch','van','semi'])for(let j=0;j<e.lanes;j++){
  const prevOff=graph.laneOffset(e,j,kind).off;
  const {idx:lane,off}=graph.laneOffset(next,j,kind);
  for(let i=-110;i<=110;i++){
    const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane:j,off:prevOff}:
     {kind,prev:e,prevOff,e:next,s:i*.01,lane,off});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,east.r.kind,east.waiting,.025),'waiting N1 '+[kind,j,i]);noses++;
  }
}
assert(profiles>=10&&pairs>250000&&noses>3000);
console.log('Tsar Osvoboditel two-way clearance',{profiles,poses,pairs,noses});
// Seed 0, 218.55 s. A trailer owns the junction before the northbound
// trolleybus reaches its queue. The original stop line trapped both.
// Sweep every legal lane turning or crossing onto the same diagonal.
const north=lanes.filter(q=>q.ev.dy<-.95);
assert.deepEqual(north.map(q=>q.r.num).sort(),['1','2','6','8','9','N2']);
for(const q of north){
  const p=q.waiting;
  assert(VehicleGeometry.roadClear(q.r.kind,p.x,p.y,p.ang),q.r.id+' waiting off road');
}
let turns=0;
for(const a of next.a.incoming){
  if(a.dy<-.95)continue;
  for(const kind of ['semi','van','police','taxi','sedan','hatch']){
    if(!graph.legalTurn(a,next,kind))continue;
    for(let i=0;i<a.lanes;i++){
      const prevOff=graph.laneOffset(a,i,kind).off,to=graph.laneOffset(next,i,kind);
      for(let j=-150;j<=300;j++){
        const d=j*.005;
        const p=Drivers.place(d<0?{kind,e:a,next,lane:i,off:prevOff,s:a.len+d}:
          {kind,e:next,prev:a,prevOff,lane:to.idx,off:to.off,s:d});
        assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),a.id+' '+kind+' left road at '+d);
        for(const q of north){
          assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.r.kind,q.waiting,.025),
            a.id+' '+kind+' lane '+i+' at '+d+' clipped waiting '+q.r.id);
          turns++;
        }
      }
    }
  }
}
Drivers.__pauseAdmission();
const templates=Drivers.buses.slice(),exit=next.b.out.find(q=>q.sourceWayId==='1207733482');
assert(exit);
let resumes=0,steps=0;
for(const {r,ev} of north)for(const gap of [1.32,1.56,1.8]){
  const body=VehicleGeometry.size('semi').l;
  const c={kind:'semi',id:'car:130',e,next,lane:0,s:e.len-graph.entryStopLine(e,next,body),
    off:graph.laneOffset(e,0,'semi').off,v:.52076,speed:0,distance:0,seed:0,choice:0,stuck:0,
    routeEdges:[next,exit],chosen:true,goal:exit.b,junctions:new Set()};
  const template=templates.find(b=>b.r===r);
  assert(template);
  const b={...template,s:ev.s-VehicleGeometry.size(r.kind).l-gap,
    distance:0,bay:0,dir:1,wait:0,layover:0,retired:false,junctions:new Set()};
  Drivers.fleet.splice(0,Infinity,c);
  Drivers.buses.splice(0,Infinity,b);
  Drivers.__indexVehicles();
  const scene={g:{vt:216.25},nearPeds:()=>[],networkTrams:[]};
  let held=false,admitted=false,released=false;
  for(let i=0;i<320;i++){
    Drivers.update(.05,scene);steps++;
    assert(!c.retiring&&!b.retired&&Drivers.fleet.includes(c)&&Drivers.buses.includes(b));
    const p=Drivers.place(c),q=Drivers.placeBus(b);
    assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,b.kind,q,.01),r.id+' contact at '+scene.g.vt);
    held ||= Drivers.__junctionHeld(c,e.b)&&b.waitReason==='junction';
    if(!admitted&&Drivers.__junctionHeld(b,e.b)){
      assert(held&&Drivers.phase(ev.sig,ev.dx,ev.dy,scene.g.vt).green,'invalid admission '+r.id);
      admitted=true;
    }
    if(b.s>ev.s+1&&c.distance>2&&!Drivers.__junctionHeld(c,e.b)&&!Drivers.__junctionHeld(b,e.b)){
      released=true;break;
    }
    scene.g.vt+=.05;
  }
  assert(held&&admitted&&released,'stalled '+r.id+' at '+gap);
  Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);resumes++;
}
assert(turns>=121770&&resumes===18);
console.log('Tsar Osvoboditel diagonal queue and release',{turns,resumes,steps});
`)(require('node:assert/strict'));
