'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672971956');
const next=e.b.out.find(q=>q.sourceWayId==='288281160');
const alt=e.b.out.find(q=>q.sourceWayId==='267646678');
const [c,police]=Drivers.fleet;
for(const queued of [false,true]){
  Drivers.fleet.splice(0,Infinity,c);Drivers.buses.length=0;
  const line=e.len-g.entryStopLine(e,next,VehicleGeometry.size('sedan').l);
  Object.assign(c,{kind:'sedan',e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:line,goal:null,railRetryEdge:null,
   lane:0,off:g.laneOffset(e,0,'sedan').off,v:.6,speed:0,stuck:0,distance:0,junctions:new Set()});
  if(queued){
    Object.assign(police,{kind:'police',e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:line-.415,
      goal:null,lane:0,off:g.laneOffset(e,0,'police').off,v:.6,speed:0,stuck:0,distance:0,junctions:new Set()});
    Drivers.fleet.push(police);
  }
  Drivers.__indexVehicles();
  const tram={id:'opposing',source:'sim',x:next.a.x+next.dx*2.7,y:next.a.y+next.dy*2.7,dx:-next.dx,dy:-next.dy,speed:0,stopped:true};
  const R={g:{vt:375.35},nearPeds:()=>[],networkTrams:[tram]};
  // The occupied track alone must not trigger a diversion.
  for(let i=0;i<100;i++){Drivers.update(.05,R);R.g.vt+=.05;}
  assert(c.e===e&&c.next===next&&Math.abs(c.s-line)<.001);
  // A following tram needs the feeder cleared. A live observation
  // cannot establish the yielding relationship.
  const last=queued?police:c,p=Drivers.place(last);
  const follower={id:'following',source:'live',x:p.x-1.25*e.dx,y:p.y-1.25*e.dy,
   dx:e.dx,dy:e.dy,speed:0,clearanceBlocked:true,yieldingTo:last.id};
  R.networkTrams.push(follower);
  Drivers.update(.05,R);R.g.vt+=.05;
  assert(c.next===next);
  follower.source='sim';
  follower.yieldingTo='unrelated';
  Drivers.update(.05,R);R.g.vt+=.05;
  assert(c.next===next);
  follower.yieldingTo=last.id;
  let changed=false;
  for(let i=0;i<400;i++){
   Drivers.update(.05,R);R.g.vt+=.05;
   if(c.next===alt&&c.e===e)changed=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',{...tram,ang:Math.atan2(tram.dy,tram.dx)},.06));
   if(c.e!==e)break;
  }
  assert(changed,'no diversion from the occupied westbound track');
  assert(c.e===alt&&g.legalTurn(e,alt,c.kind));
}
`)(assert);
