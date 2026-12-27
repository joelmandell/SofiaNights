'use strict';
// The diagonal feeder reaches the path of line 9 before its mapped
// junction. Test the actual moving turn against a red coach and vice versa.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='15067688'&&e.sourceSegment===1&&e.direction==='forward');
const sig=e.b.signal,vehicle=Drivers.fleet[0],source=Drivers.buses.find(b=>b.r.id==='9:shape:e9pyb8');
Drivers.fleet.length=Drivers.buses.length=0;
const routes=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(r=>r?.num==='9');
const approaches=[];
for(const r of routes){
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 if(!ev)continue;
 const stop=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0);
 const waiting=[],moving=[];
 for(const bay of [0,.5,1]){
  const pose=s=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay});
  const p=pose(stop);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' off road at stop');
  waiting.push(p);
  for(let i=-125;i<=125;i++)moving.push(pose(ev.s+i*.01));
 }
 approaches.push({r,ev,waiting,moving});
}
assert.equal(approaches.length,4,'both directions and each return path');
let checks=0,turns=0;
for(const next of e.b.out)for(const kind of ['van','semi','hatch','taxi','police','sedan']){
 if(!g.legalTurn(e,next,kind))continue;
 turns++;
 const off=g.laneOffset(e,0,kind).off,after=g.laneOffset(next,0,kind);
 const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const waiting=Drivers.place({kind,e,next,s:e.len-line,lane:0,off});
 assert(VehicleGeometry.roadClear(kind,waiting.x,waiting.y,waiting.ang));
 for(const {r,moving} of approaches)for(const q of moving){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,r.kind,q,.02),kind+' waits in the path of '+r.id);
  checks++;
 }
 for(let i=-150;i<=150;i++){
  const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.005,lane:0,off}:
    {kind,e:next,prev:e,prevOff:off,s:i*.005,lane:after.idx,off:after.off});
  for(const {r,waiting} of approaches)for(const q of waiting){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.02),kind+' hits waiting '+r.id+' at '+i);
   checks++;
  }
 }
}
assert.equal(turns,11,'both exits for each class except the prohibited trailer turn');
// Exercise both signal orders with isolated traffic. The hatch and taxi
// use the observed cruise speeds of the seed 42 and seed 0 queues.
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
let frames=0;
for(const [kind,id,dir,speed,carFirst] of [
 ['hatch','672093824',-1,.61645,true],['taxi','672093824',-1,.6818,false],
 ['van','404864481',1,.6,true],['semi','672093824',-1,.5,false]
]){
 const {r,ev}=approaches.find(q=>q.r.id===(dir<0?'9:shape:e9pyb8':'9:shape:1ar9uic'));
 const b={...source,r,servicePath:r,s:ev.s-1.42,wait:0,bay:0,distance:0,stop:-1,junctions:new Set()};
 const next=e.b.out.find(q=>q.sourceWayId===id);
 const c={...vehicle,kind,e,next,s:e.len-1.18,lane:0,off:g.laneOffset(e,0,kind).off,
   v:speed,speed,routeEdges:[next],chosen:true,prev:null,parking:null,distance:0,stuck:0,junctions:new Set()};
 Drivers.buses.push(b);Drivers.fleet.push(c);Drivers.__indexVehicles();
 const arm=carFirst?e:ev;
 R.g.vt=32-sig.offset-(Math.abs(arm.dx*sig.dx+arm.dy*sig.dy)>.707?0:8);
 let carClaim=false,busClaim=false,first=null,waited=false,carClear=false,busClear=false;
 for(let j=0;j<320;j++){
  R.g.vt+=.05;Drivers.update(.05,R);frames++;
  assert(!b.retired&&!c.retiring&&Drivers.fleet.includes(c)&&Drivers.buses.includes(b),'lost '+kind+' or trolleybus');
  if(Drivers.__junctionHeld(c,e.b)){carClaim=true;first||=c;}
  if(Drivers.__junctionHeld(b,e.b)){busClaim=true;first||=b;}
  if((carFirst?b:c).waitReason==='signal')waited=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.02),kind+' hit '+r.id+' on step '+j);
  carClear ||= c.e===next&&c.s>.48&&!Drivers.__junctionHeld(c,e.b);
  busClear ||= b.s>ev.s+.48&&!Drivers.__junctionHeld(b,e.b);
  if(carClear&&busClear)break;
 }
 assert(first===(carFirst?c:b)&&waited&&carClaim&&busClaim,kind+' missed claim or red light');
 assert(carClear&&busClear,kind+' or '+r.id+' failed to leave within one cycle');
 Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
 Drivers.buses.length=Drivers.fleet.length=0;
}
console.log('Line 9 diagonal queue cleared',{turns,checks,frames});
`)(require('node:assert/strict'));
