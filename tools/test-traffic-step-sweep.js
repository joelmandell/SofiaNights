'use strict';
// Enter and leave the painted spur on 6-ti Septemvri, turn around on
// the stub, cross the Rakovski median, then meet head-on on Smirnenski.
// Validate the actual oriented footprint between controller updates.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
assert(g.paint('road',56,42,true).ok);
Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const graph=Drivers.__roundTest(),kinds=['hatch','sedan','police','taxi','van','semi'];
const spur=graph.edges.find(e=>e.connector&&!e.closed&&e.a.x===56.5&&e.a.y===42.5);
const [west,east]=spur.b.out.filter(e=>!e.custom);
assert.equal(spur.a.out.length,1,'expected painted dead end');
const road=(id,dir='reverse')=>graph.edges.find(e=>e.id==='osm:'+id+':segment:0:'+dir);
const median=road(22893222),short=road(1128202025),long=road(96399109,'forward');
assert(median.b===short.a&&short.len<.3&&long.len>10);
const joins=[[spur,west],[west.twin,spur.twin],[spur,east],[east.twin,spur.twin],
  [spur.twin,spur],[median,short]];
const makeCar=(kind,e,next,s,lane=0)=>({
  id:kind+':'+e.id,e,next,kind,lane,off:graph.laneOffset(e,lane,kind).off,s,
  chosen:true,seed:42,choice:0,stuck:0,distance:0,v:.56,speed:.48,
  junctions:new Set(),routeEdges:next?[next]:null,goal:null
});
let poses=0,steps=0,passes=0,turns=0,blocked=0,maxTravel=0,maxYaw=0;
const ahead=(p,q)=>(q.x-p.x)*Math.cos(p.ang)+(q.y-p.y)*Math.sin(p.ang);
const yaw=(p,q)=>Math.abs(Math.atan2(Math.sin(q.ang-p.ang),Math.cos(q.ang-p.ang)));
function checkRoad(kind,p,label){
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang),label+' left pavement');
}
function sweep(c){
  const {kind,e,next,off,lane,id}=c,body=VehicleGeometry.size(kind);
  const target=graph.laneOffset(next,lane,kind),m=Drivers.__vehicleMovement(c,e.b);
  const exit={kind,e:next,prev:e,prevOff:off,lane:target.idx,off:target.off};
  let prev;
  for(let i=-256;i<=256;i++){
    const arm=i<0?e:next,d=i*Math.min(.48,arm.len/2)/256;
    const p=Drivers.place(i<0?{...c,s:e.len+d}:{...exit,s:d});
    checkRoad(kind,p,id);
    if(prev){
      assert(ahead(prev,p)>0,id+' reversed '+d);
      assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.007,id+' jumped '+d);
      assert(yaw(prev,p)<.04,id+' snapped '+d);
    }
    const strip=m.strips[+(i>=0)],cos=Math.cos(p.ang),sin=Math.sin(p.ang);
    for(const l of [-body.l,body.l])for(const w of [-body.w,body.w]){
      const x=p.x+l*cos-w*sin,y=p.y+l*sin+w*cos;
      if(strip){
        const dx=x-strip.x,dy=y-strip.y,a=Math.cos(strip.ang),b=Math.sin(strip.ang);
        assert(Math.abs(dx*a+dy*b)<=strip.halfLength+strip.pad,id+' escaped along sweep');
        assert(Math.abs(dy*a-dx*b)<=strip.halfWidth+strip.pad,id+' escaped across sweep');
      }else{
        assert(Math.hypot(x-e.b.x-d*arm.dx,y-e.b.y-d*arm.dy)<=m.radius,id+' outside turn disc');
      }
    }
    prev=p;poses++;
  }
}
function replay(seed){
  const trace=[],dtChoices=[1/120,1/60,.035,.05,.077,.1];
  function step(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const dt=dtChoices[seed%dtChoices.length];
    const before=Drivers.fleet.map(c=>[c,Drivers.place(c),c.distance]);
    Drivers.update(dt,R);g.vt+=dt;
    for(const [c,p,distance] of before){
      const q=Drivers.place(c),travel=Math.hypot(q.x-p.x,q.y-p.y),rotation=yaw(p,q);
      assert(Drivers.fleet.includes(c)&&!c.retiring&&c.distance>=distance,c.id+' lost progress');
      assert(travel<.07*Math.ceil(dt/.05)&&rotation<.28*Math.ceil(dt/.05),c.id+' excessive step '+travel+' '+rotation);
      if(travel>1e-8)assert(ahead(p,q)>0,c.id+' reversed in controller');
      checkRoad(c.kind,q,c.id);
      trace.push(c.e.id,c.s,c.speed,q.x,q.y,q.ang);
      maxTravel=Math.max(maxTravel,travel);maxYaw=Math.max(maxYaw,rotation);
      steps++;
    }
  }
  for(const kind of kinds){
    for(const [e,next] of joins){
      if(kind==='semi'&&(e.custom||next.custom)){
        assert(!graph.allowed(spur,kind)&&!graph.allowed(spur.twin,kind));
        assert(!graph.legalTurn(e,next,kind),'trailer entered narrow spur');
        continue;
      }
      assert(graph.allowed(e,kind)&&graph.legalTurn(e,next,kind),kind+' missing legal turn');
      for(let lane=0;lane<e.lanes;lane++){
        const car=makeCar(kind,e,next,e.len-Math.min(.48,e.len/2),lane);
        sweep(car);
        Drivers.fleet.splice(0,Infinity,car);Drivers.__indexVehicles();
        g.vt=0;
        if(e.b.signal)while(!Drivers.phase(e.b.signal,e.dx,e.dy,g.vt).green&&g.vt<16)g.vt+=.05;
        const passed=()=>car.e===next&&car.s>=Math.min(next.len*.45,.45);
        for(let i=0;i<500&&!passed();i++)step();
        assert(passed(),car.id+' failed to clear '+next.id+' '+car.waitReason);
        Drivers.__releaseJunction(car);turns++;
      }
    }
    const pair=[long,long.twin].map(e=>makeCar(kind,e,null,e.len/2-.65));
    assert(pair.every(c=>graph.allowed(c.e,kind)&&c.off>0));
    Drivers.fleet.splice(0,Infinity,...pair);Drivers.__indexVehicles();
    for(let i=0;i<150&&pair.some(c=>c.s<=long.len/2+.5);i++){
      step();
      const [a,b]=pair.map(c=>Drivers.place(c));
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,a,kind,b,.01),kind+' opposing overlap');
      for(const c of pair){
        const p=Drivers.place(c),e=c.e;
        assert((p.y-e.a.y)*e.dx-(p.x-e.a.x)*e.dy>0,'left the right lane');
      }
    }
    assert(pair.every(c=>c.s>long.len/2+.5),kind+' opposing cars stalled');
    passes++;
  }
  return trace;
}
assert.deepEqual(replay(0x5f3759df),replay(0x5f3759df));
// A damaged legacy save can leave occupied cells on a mapped road.
// Close the same road beneath all six bodies. They must remain visible
// at the published pose during their individually recorded retirements.
const next=road(673693843,'forward');
assert(long.b===next.a);
const cars=kinds.map((kind,i)=>makeCar(kind,long,next,2.1+1.4*i));
Drivers.fleet.splice(0,Infinity,...cars);Drivers.__indexVehicles();
const at=cars.map(Drivers.place);
for(const p of at){
  const index=g.idx(Math.floor(p.x),Math.floor(p.y));
  assert.equal(g.occ[index],0);
  g.occ[index]=1;
}
g.roadRevision++;
Drivers.update(0,R);
assert(long.closed&&long.twin.closed);
for(const c of cars)assert(!graph.allowed(long,c.kind));
Drivers.update(.1,R);
const recent=Drivers.diagnostics().recentRecovery;
for(const [i,c] of cars.entries()){
  assert(Drivers.fleet.includes(c)&&c.retiring?.reason==='mapClosed',c.kind+' missing closure');
  assert(recent.some(e=>e.vehicleId===c.id&&e.blockedEdgeId===long.id&&e.outcome==='retired'));
  assert.equal(Drivers.place(c),at[i]);
  assert(Drivers.carOpacity(c)>0&&Drivers.carOpacity(c)<1);
  blocked++;
}
console.log('Mixed step connector sweeps',{poses,steps,passes,turns,blocked,maxTravel,maxYaw});
`)(require('node:assert/strict'));
