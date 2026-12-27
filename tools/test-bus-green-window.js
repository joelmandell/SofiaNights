'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__waitingGaps:requestWaitingBusGaps, __busRoutes:')+`
Drivers.update(.001,null);
const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean));
const vehicles=Drivers.buses.slice();
Drivers.fleet.length=0;
let close=0,passed=0;
for(const r of paths){
 const events=Drivers.__busJunctionEvents(r);
 const original=vehicles.find(b=>b.servicePath===r||b.servicePath.returnPath===r);
 const body=VehicleGeometry.size(r.kind).l;
 for(let i=0;i<events.length-1;i++){
  const e=events[i],next=events[i+1];
  if(next.s-e.s>2*body+.22||!next.sig)continue;
  const b={...original,r,s:e.s-body-.045,wait:0,bay:0,junctions:new Set()};
  close++;
  let start=null;
  for(let j=0;j<320;j++){
   const t=j*.05;
   if(e.sig&&!Drivers.phase(e.sig,e.dx,e.dy,t).green)continue;
   if(Drivers.__closeSignalWindowClear(events,i,b,t)){start=t;break;}
  }
  assert.notEqual(start,null,r.id+' lacks a common green near '+e.s);
  if(!['72:shape:1m2g6f7','200:shape:kdahgn','N3:shape:1lj7qm','N3:shape:xf4imf'].includes(r.id)||!e.sig)continue;
  Drivers.buses.splice(0,Drivers.buses.length,b);
  const stopLine=b.s;
  let red=start;
  for(let j=0;j<320&&!Drivers.phase(e.sig,e.dx,e.dy,red).red;j++)red-=.05;
  assert(Drivers.phase(e.sig,e.dx,e.dy,red).red);
  Drivers.__tickOfflineBus(.05,{g:{vt:red},networkTrams:[],nearPeds:()=>[]});
  assert.equal(b.s,stopLine,r.id+' moved on red');
  assert.equal(b.waitReason,"signal");
  if(!passed){
   const queue=b.signalQueue;
   assert(queue&&queue.events[queue.index]===e);
   const clear={nearPeds:()=>[],networkTrams:[]};
   Drivers.__indexVehicles();
   Drivers.__waitingGaps(clear,start);
   assert(!Drivers.__junctionHeld(b,e.node),'fresh arrival preempted the queue');
   queue.since-=16;
   Drivers.__waitingGaps(clear,red);
   assert(!Drivers.__junctionHeld(b,e.node),'aged queue preempted red');
   Drivers.__waitingGaps({...clear,nearPeds:()=>[{state:'crossing',x:e.node.x,y:e.node.y}]},start);
   assert(!Drivers.__junctionHeld(b,e.node),'aged queue preempted a crossing');
   Drivers.__waitingGaps(clear,start);
   assert(Drivers.__junctionHeld(b,e.node),'missed the next free green');
  }
  const target=next.s+body;
  for(let j=0;j<640&&b.s<target;j++){
   Drivers.__tickOfflineBus(.05,{g:{vt:start+j*.05},networkTrams:[],nearPeds:()=>[]});
   assert(!b.retired&&b.r===r,'unexpected recovery during crossing');
  }
  assert(b.s>=target,r.id+' stopped before clearing '+next.s);
  Drivers.__releaseJunction(b);
  passed++;
 }
}
assert(close>=46&&passed>=4);
// N2 turns through an uncontrolled approach and two staggered lights.
// At t=0 the far light is red but turns green before the bus reaches it.
const n2=vehicles.find(b=>b.r.id==='N2:shape:kspxwl');
const chain=Drivers.__busJunctionEvents(n2.r);
const entry=chain.findIndex(e=>Math.abs(e.s-27.476495)<1e-5);
assert(entry>=0&&!chain[entry].sig);
const line=e=>e.s-VehicleGeometry.size(n2.kind).l-.045;
const approach=line(chain[entry]),lights=chain.slice(entry+1,entry+3);
const green=(e,t)=>Drivers.phase(e.sig,e.dx,e.dy,t).green;
Drivers.buses.splice(0,Drivers.buses.length,n2);
Object.assign(n2,{s:approach,wait:0,bay:0,stopProfileSpeed:n2.v});
assert(!green(lights[1],0));
assert(Drivers.__closeSignalWindowClear(chain,entry,n2,0));
assert(!Drivers.__closeSignalWindowClear(chain,entry,n2,-1));
assert(!Drivers.__closeSignalWindowClear(chain,entry,n2,4));
assert(!Drivers.__closeSignalWindowClear(chain,entry,{...n2,stopProfileSpeed:0},0));
let crossed=0;
for(let step=0;step<80;step++){
 const t=step*.05,before=n2.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},networkTrams:[],nearPeds:()=>[]});
 assert(n2.s>before,'N2 blocked inside the staggered crossing');
 for(const e of lights)if(before<=line(e)&&n2.s>line(e)){
  assert(green(e,t),'N2 crossed before green');
  assert(Drivers.__junctionHeld(n2,e.node));
  crossed++;
 }
}
assert.equal(crossed,2);
assert(n2.s>lights[1].s+VehicleGeometry.size(n2.kind).l+.22);
// X43 crosses an uncontrolled box before the signal. It can reach
// the green from cruise, but cannot leave early or stop between boxes.
Drivers.__releaseJunction(n2);
const x43=vehicles.find(b=>b.r.id==='X43:shape:dnsjkb');
const events=Drivers.__busJunctionEvents(x43.r);
const i=events.findIndex(e=>e.node.x===70.12&&e.node.y===22.86);
assert(i>=0&&!events[i].sig);
const next=events[i+1],half=VehicleGeometry.size(x43.kind).l;
const start=events[i].s-half-.045,stopLine=next.s-half-.045;
Drivers.buses.splice(0,Drivers.buses.length,x43);
Object.assign(x43,{s:start,wait:0,bay:0,stopProfileSpeed:x43.v});
assert(!green(next,12));
assert(!Drivers.__closeSignalWindowClear(events,i,x43,12));
// A stopped tram blocks a full cycle. The coach must still own
// neither box and remain at the upstream line when the tram leaves.
const obstruction={x:next.node.x,y:next.node.y,dx:1,dy:0};
for(let step=0;step<322;step++){
 Drivers.__tickOfflineBus(.05,{g:{vt:11.9+.05*step},networkTrams:[obstruction],nearPeds:()=>[]});
 assert.equal(x43.s,start);
 assert(!Drivers.__junctionHeld(x43,next.node));
}
assert(Drivers.__closeSignalWindowClear(events,i,x43,12));
assert(!Drivers.__closeSignalWindowClear(events,i,x43,11));
assert(!Drivers.__closeSignalWindowClear(events,i,{...x43,stopProfileSpeed:0},12));
assert(!Drivers.__closeSignalWindowClear(events,i,{...x43,r:{...x43.r,stops:[{s:start+.1}]}},12));
for(let step=0;step<64;step++){
 const t=28+.05*step,before=x43.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},networkTrams:[],nearPeds:()=>[]});
 assert(x43.s>before);
 if(before<=stopLine&&x43.s>stopLine){
  assert(green(next,t));
  assert(Drivers.__junctionHeld(x43,next.node));
 }
}
assert(x43.s>next.s+half+.22);
// Route 94 turns through an unsignalled box before the light.
// A blocked cycle must not force another wait when the exit will
// be green for the entire time that the coach spans its stop line.
Drivers.__releaseJunction(x43);
const bus=vehicles.find(b=>b.r.id==='94:shape:2yp6hu');
const path=bus.r.returnPath,turns=Drivers.__busJunctionEvents(path);
const k=turns.findIndex(e=>e.node.x===51.57&&e.node.y===69.13);
const first=turns[k],light=turns[k+1],entryLine=line(first);
Object.assign(bus,{r:path,s:entryLine,bay:0,wait:0,stopProfileSpeed:bus.v});
Drivers.buses.splice(0,Drivers.buses.length,bus);
assert(!green(light,1.4)&&green(light,2.2));
assert(!Drivers.__closeSignalWindowClear(turns,k,bus,1.4));
for(let j=0;j<322;j++){
 const t=1.3+j*.05;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[{x:51.15,y:69.28,dx:1,dy:0}]});
 assert.equal(bus.s,entryLine);
 assert(!Drivers.__junctionHeld(bus,first.node));
}
assert(!Drivers.__closeSignalWindowClear(turns,k,bus,17.2));
assert(!Drivers.__closeSignalWindowClear(turns,k,{...bus,stopProfileSpeed:0},17.4));
const terminal=vehicles.find(b=>b.r.id==='2:shape:1b6pae2');
Object.assign(terminal,{s:terminal.r.len-.2,bay:0,wait:0});
Drivers.buses.push(terminal);
Drivers.__indexVehicles();
assert(!Drivers.__closeSignalWindowClear(turns,k,bus,17.4),'terminal approach would block both boxes');
Drivers.buses.pop();
Drivers.__indexVehicles();
assert(Drivers.__closeSignalWindowClear(turns,k,bus,17.4));
for(let j=0;j<56;j++){
 const t=17.4+j*.05,before=bus.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 assert(bus.s>before,'route 94 stopped between boxes');
 if(!j)assert(Drivers.__junctionHeld(bus,first.node)&&Drivers.__junctionHeld(bus,light.node));
 if(before<=line(light)&&bus.s>line(light))assert(green(light,t));
}
assert(bus.s>light.s+half+.22);
{
// Line 5 waits at the extended setback. Predict from that line so
// the earlier departure still reaches the downstream light on green.
Drivers.__releaseJunction(bus);
const five=vehicles.find(b=>b.r.id==='5:shape:1sbki07');
const back=five.r.returnPath,boxes=Drivers.__busJunctionEvents(back);
const j5=boxes.findIndex(e=>e.node.x===51.57&&e.node.y===69.13);
const approach=boxes[j5],farLight=boxes[j5+1];
const hold=approach.s-VehicleGeometry.size(five.kind).l-approach.setback;
Object.assign(five,{r:back,s:hold,bay:0,wait:0,stopProfileSpeed:five.v});
Drivers.buses.splice(0,Drivers.buses.length,five);
// The entire approach from the extended line must be protected,
// including the rear of the trolleybus as it turns across the rails.
const outbound=vehicles.find(b=>b.r.id==='5:shape:1j3j6ze');
const entry=Drivers.__busJunctionEvents(outbound.r).find(e=>e.node===approach.node);
const forward=Drivers.__vehicleMovement(outbound,entry.node,entry);
assert(forward.railTurn&&forward.railPoses?.length>1);
const startPose=Drivers.placeBus({...outbound,s:entry.s-half-entry.setback,bay:0});
assert(Math.hypot(startPose.x-forward.railPoses[0].x,startPose.y-forward.railPoses[0].y)<1e-6);
const sweep=Drivers.__vehicleMovement(five,approach.node,approach);
assert(sweep.railTurn&&sweep.railPoses?.length>1);
for(const [i,p] of sweep.railPoses.entries()){
 const s=hold+(approach.s+half+.22-hold)*i/(sweep.railPoses.length-1);
 const pose=Drivers.placeBus({...five,s});
 assert(Math.hypot(pose.x-p.x,pose.y-p.y)<1e-6);
 assert(Math.abs(pose.ang-p.ang)<1e-6);
}
for(let j=0;j<322;j++){
 Drivers.__tickOfflineBus(.05,{g:{vt:.85+j*.05},nearPeds:()=>[],networkTrams:[{x:51.15,y:69.28,dx:1,dy:0}]});
 assert.equal(five.s,hold);
}
assert(!Drivers.__closeSignalWindowClear(boxes,j5,five,16.55));
assert(Drivers.__closeSignalWindowClear(boxes,j5,five,16.95),'extended setback departure');
for(let j=0;j<75;j++){
 const t=16.95+j*.05,before=five.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 assert(five.s>before,'line 5 stalled at '+t);
 if(!j)assert(Drivers.__junctionHeld(five,approach.node)&&Drivers.__junctionHeld(five,farLight.node));
 if(before<=line(farLight)&&five.s>line(farLight))assert(green(farLight,t));
}
assert(five.s>farLight.s+half+.22);
Drivers.__releaseJunction(five);
}
// N3 crosses a short unsignalled link between staggered signals.
// The first green ends just before the second starts.
const n3=vehicles.find(b=>b.r.id==='N3:shape:xf4imf');
const split=Drivers.__busJunctionEvents(n3.r);
const startIndex=split.findIndex(e=>e.node.x===27.81&&e.node.y===27.07);
const boxes=split.slice(startIndex,startIndex+3);
assert(startIndex>=0&&boxes[0].sig&&!boxes[1].sig&&boxes[2].sig);
Object.assign(n3,{s:line(boxes[0]),bay:0,wait:0,stopProfileSpeed:n3.v});
Drivers.buses.splice(0,Drivers.buses.length,n3);
assert(green(boxes[0],6.5)&&!green(boxes[2],6.5));
const canEnter=(t,b=n3)=>Drivers.__closeSignalWindowClear(split,startIndex,b,t);
assert(!canEnter(6.5),'predicted a departure before missing a cycle');
Drivers.__tickOfflineBus(.05,{g:{vt:6.5},nearPeds:()=>[],networkTrams:[]});
assert.equal(n3.windowEntry,boxes[0]);
assert(!canEnter(6.5),'premature retry');
n3.windowSince-=16;
assert(!canEnter(5.5),'early departure would reach red');
assert(!canEnter(6.5,{...n3,stopProfileSpeed:0}));
assert(!canEnter(6.5,{...n3,r:{...n3.r,stops:[{s:n3.s+.5}]}}));
assert(canEnter(6.5),'missed green departure across split junction');
let lightsPassed=0;
for(let j=0;j<75;j++){
 const t=6.5+j*.05,before=n3.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 assert(n3.s>before,'N3 stopped in split crossing');
 if(!j)assert(boxes.every(e=>Drivers.__junctionHeld(n3,e.node)));
 for(const e of boxes)if(e.sig&&before<=line(e)+1e-8&&n3.s>line(e)+1e-8){
  assert(green(e,t),'N3 entered outside green');
  lightsPassed++;
 }
}
assert.equal(lightsPassed,2);
assert(n3.s>boxes[2].s+.56);
Drivers.__releaseJunction(n3);
// Preserve the original stop-line test above for coaches already
// committed. A fresh approach must wait outside the rotating N3 body.
const hold=chain[entry].s-VehicleGeometry.size(n2.kind).l-chain[entry].setback;
Object.assign(n2,{s:hold-.08,wait:0,bay:0,stopProfileSpeed:n2.v});
Drivers.buses.splice(0,Drivers.buses.length,n2);
for(let j=0;j<10;j++)
 Drivers.__tickOfflineBus(.05,{g:{vt:6+j*.05},nearPeds:()=>[],networkTrams:[]});
assert(Math.abs(n2.s-hold)<1e-8&&n2.waitReason==='signal-window');
const waiting=Drivers.placeBus(n2);
for(let s=line(boxes[0]);s<=boxes[2].s+.56;s+=.005){
 const turning=Drivers.placeBus({...n3,s});
 assert(!Drivers.__vehicleFootprintsOverlap(n2.kind,waiting,n3.kind,turning,.065),'N2 obstructed N3 turn');
}
for(let j=0;j<110;j++){
 const t=16+j*.05,before=n2.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 for(const e of lights)if(before<=line(e)&&n2.s>line(e))assert(green(e,t));
}
assert(n2.s>lights[1].s+.56,'N2 failed to clear from upstream line');
console.log({close,passed});
`)(assert);

new Function('assert',prefix+code.replace('__busRoutes:', '__botevTurnSetback:botevTurnSetback,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
const other=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj');
Drivers.buses.splice(0,Drivers.buses.length,b,other);
Object.assign(other,{s:23.3019426831387,wait:0,bay:0,stopProfileSpeed:other.v});
const events=Drivers.__busJunctionEvents(b.r);
const entry=events.find(e=>e.node.x===7.92&&e.node.y===21.69);
Drivers.buses.pop();
Drivers.__indexVehicles();
assert.equal(Drivers.__botevTurnSetback(b,entry),0);
Drivers.buses.push(other);
Drivers.__indexVehicles();
const line=entry.s-VehicleGeometry.size(b.kind).l-Math.max(.045,entry.setback||0,Drivers.__botevTurnSetback(b,entry));
Object.assign(b,{s:line,wait:0,bay:0,stopProfileSpeed:b.v});
// Route 200 must be able to complete a left turn while the
// westbound N4 is stopped at its line on the transverse approach.
const waiting=Drivers.placeBus(b);
for(let i=0;i<=200;i++){
 const p=Drivers.placeBus({...other,s:other.s+i*.01});
 assert(!Drivers.__vehicleFootprintsOverlap(b.kind,waiting,other.kind,p,.065),'N4 obstructed route 200 turn');
}
// Both vehicles approach under simulation before the green.
b.s-=.20;
other.s-=.18;
for(let i=-10;i<115;i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:153+i*.05},nearPeds:()=>[],networkTrams:[]});
 if(i===0)assert(Math.abs(b.s-line)<1e-6,'N4 failed to stop at the extended line');
 assert(!Drivers.__vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),other.kind,Drivers.placeBus(other),.065));
}
assert(other.s>25,'route 200 missed the green');
for(let i=0;i<420;i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:158.75+i*.05},nearPeds:()=>[],networkTrams:[]});
 if(b.s>entry.s+1)break;
}
assert(b.s>entry.s+1&&!b.retired,'N4 failed to depart after route 200 cleared');
`)(assert);

// A tiny residual to the stop line can round away in route coordinates.
// The odometer must not reset a stationary vehicle's queue timer.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
Drivers.buses.splice(0,Drivers.buses.length,b);
const entry=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===7.92&&e.node.y===21.69);
const line=entry.s-VehicleGeometry.size(b.kind).l-.045;
Object.assign(b,{s:line,distance:36,wait:0,bay:0,stopProfileSpeed:b.v});
for(let i=0;i<80;i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:153+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert.equal(b.s,line);
 assert.equal(b.distance,36,'stationary coach accumulated phantom travel');
}
`)(assert);

new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
Drivers.buses.splice(0,Drivers.buses.length,b);
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex(e=>e.node.x===7.92&&e.node.y===21.69);
const first=events[i],far=events[i+2],body=VehicleGeometry.size(b.kind).l;
assert(first.sig&&far.sig&&far.node.x===7.37&&far.node.y===21.93);
const line=first.s-body-.045;
Object.assign(b,{s:line,wait:0,bay:0,stopProfileSpeed:b.v});
let starts=0;
for(let step=0;step<320;step++){
 const t=step*.05;
 if(!Drivers.phase(first.sig,first.dx,first.dy,t).green||
    !Drivers.__closeSignalWindowClear(events,i,b,t))continue;
 starts++;
 const clear=(far.s+body+.22-line)/b.v;
 assert(Drivers.phase(far.sig,far.dx,far.dy,t+clear).green,'far green ended before rear clearance');
}
assert(starts>=40,'N4 needs at least two seconds of usable green per cycle');
for(let step=0;step<200;step++){
 const t=step*.05,prior=b.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 if(prior>line||b.s>line){
  assert(b.s>prior,'N4 stopped across the paired junction');
  if(prior===line)assert(Drivers.phase(first.sig,first.dx,first.dy,t).green);
 }
 if(b.s>far.s+body+.22)break;
}
assert(b.s>far.s+body+.22,'N4 missed the first clear cycle');
`)(assert);

// A tram delayed route 94 through a full cycle at the terminal.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const a=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw');
const b=Drivers.buses.find(b=>b.r.id==='94:shape:2yp6hu');
b.r=b.r.returnPath;
const approach=Drivers.__busJunctionEvents(a.r),opposite=Drivers.__busJunctionEvents(b.r);
const i=approach.findIndex(e=>e.node.x===50.97&&e.node.y===70.1);
const entry=opposite.find(e=>e.node.x===51.57&&e.node.y===69.13);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,a,b);
Object.assign(a,{s:approach[i].s-.34-.045,bay:0,wait:0,stopProfileSpeed:a.v});
Object.assign(b,{s:entry.s-.34-entry.setback,bay:0,wait:0,stopProfileSpeed:b.v,windowEntry:entry,windowSince:-20});
Drivers.__indexVehicles();
const R={g:{vt:175.6},networkTrams:[],nearPeds:()=>[]};
const start=a.s,original=a.r;
assert(!Drivers.__reserveBusApproach(a,approach,i,.34,R,175.6));
assert.equal(a.approachBlock,'yield');
assert(!Drivers.__junctionHeld(a,entry.node));

// A blocked older queue must not retain priority into a third cycle.
// Expiry leaves the ordinary pedestrian and vehicle guards in force.
const since=a.terminalSince;
b.windowSince=since-60;
a.terminalSince=since-31.95;
assert(!Drivers.__reserveBusApproach(a,approach,i,.34,R,175.6));
assert.equal(a.approachBlock,'yield');
a.terminalSince=since-32;
const crossing={...R,nearPeds:()=>[{state:'crossing',x:entry.node.x,y:entry.node.y}]};
assert(!Drivers.__reserveBusApproach(a,approach,i,.34,crossing,175.6));
assert.notEqual(a.approachBlock,'yield');
assert(!Drivers.__junctionHeld(a,entry.node));
assert(Drivers.__reserveBusApproach(a,approach,i,.34,R,175.6));
Drivers.__releaseJunction(a);
a.terminalSince=since;b.windowSince=-20;
for(let j=0;j<460;j++){
 R.g.vt=175.6+j*.05;
 Drivers.__tickOfflineBus(.05,R);
 if(j===80){
  assert(b.s>entry.s+.55,'older route 94 missed its opening');
  assert(Math.abs(a.s-start)<1e-6,'opposing trolleybus entered the turn');
 }
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.placeBus(a),b.kind,Drivers.placeBus(b)));
}
assert(a.r!==original&&a.s>1,'line 8 failed to resume');
assert.equal(a.terminalSince,null);
`)(assert);
// A terminal queue should not consume every green ahead of a
// stationary inside lane. The coach must still get its next chance.
new Function('assert',prefix+code.replace('__busRoutes:', '__waitingGaps:requestWaitingBusGaps, __busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.id==='osm:280990331:segment:1:forward');
const exit=e.b.out[0],b=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw');
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex(q=>q.node.x===50.16&&q.node.y===70.78);
const event=events[i],kind='van',body=VehicleGeometry.size(kind).l;
const car={id:'inside',kind,e,next:exit,chosen:true,goal:exit.b,off:g.laneOffset(e,0,kind).off,lane:0,v:.56,speed:0,s:e.len-g.entryStopLine(e,exit,body),distance:0,seed:1,stuck:33};
Object.assign(b,{s:event.s-.385,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.__indexVehicles();
const R={g:{vt:5},networkTrams:[],nearPeds:()=>[]};
assert(Drivers.phase(event.sig,event.dx,event.dy,5).green);
b.signalQueue={since:-17,events,index:i,path:b.r,s:b.s};
Drivers.__waitingGaps(R,5);
assert(!Drivers.__junctionHeld(b,event.node),'coach preempted the older van');
b.signalQueue.since=-33;
car.stuck=44;
Drivers.__waitingGaps(R,5);
assert(Drivers.__junctionHeld(b,event.node),'coach starved after two cycles');
Drivers.__releaseJunction(b);
b.signalQueue.since=-17;
car.stuck=33;
for(let step=0;step<420;step++){
 R.g.vt=5+step*.05;
 Drivers.update(.05,R);
 const p=Drivers.place(car),q=Drivers.placeBus(b);
 if(step===0)assert(Drivers.__junctionHeld(car,event.node),'older van missed the free green');
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,b.kind,q));
}
assert(car.e!==e&&b.s>event.s);
`)(assert);

// Route 94 and trolleybus 3 share opposing chords before the split.
// Compare all overlapping longitudinal positions, including the rear.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes(),route=id=>routes.find(r=>r.id===id);
const bus=route('94:shape:pz6nti'),out=route('3:shape:1740t4b'),back=route('3:shape:1swk27t');
const pose=(r,s,kind)=>Drivers.placeBus({r,s,kind,bay:0});
function passing(r,kind){
 const i=r.pts.findIndex(([x,y])=>Math.hypot(x-70.3,y-49.3)<.2);
 assert(i>0);
 return Array.from({length:121},(_,j)=>pose(r,r.cum[i]+(j-60)*.01,kind));
}
const coaches=passing(bus.returnPath,'bus'),trolleys=passing(out,'trolleybus');
for(const p of coaches)for(const q of trolleys)
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'trolleybus',q,.005),'opposing diagonal');
const r=bus.returnPath,events=Drivers.__busJunctionEvents(r);
const i=events.findIndex(e=>e.node.x===78.2&&e.node.y===58.25);
const light=events[i],half=VehicleGeometry.size('bus').l;
const held=pose(r,light.s-half-Math.max(.045,light.setback),'bus');
const cross=Drivers.__busJunctionEvents(back).find(e=>e.node.x===78.2&&e.node.y===58.25);
const heads=Drivers.signals.filter(s=>s.x===78.2&&s.y===58.25||s.x===79.12&&s.y===57.81).flatMap(s=>s.heads);
assert.equal(heads.length,5);
for(const h of heads){
 assert(!StreetGeometry.carriageway(h.x,h.y,.04));
 assert(!VehicleGeometry.intersectsDisc('bus',h.x,h.y,.04,held.x,held.y,held.ang));
}
for(let s=cross.s-1.2;s<=cross.s+1.2;s+=.005)
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',held,'trolleybus',pose(back,s,'trolleybus'),.01),'coach overhang');
`)(assert);

// The last short segment is inside the returning coach's swept turn.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom, __busRoutes:')+`
Drivers.update(.001,null);
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='431859930'&&e.dx<0);
const e=link.a.incoming.find(q=>q!==link.twin),exit=link.b.out.find(q=>q.sourceWayId==='769446292');
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti').returnPath;
const light=Drivers.__busJunctionEvents(r).find(t=>t.node.x===78.2&&t.node.y===58.25);
const coaches=Array.from({length:301},(_,i)=>Drivers.placeBus({r,kind:'bus',s:light.s-.75+i*.005,bay:0}));
for(const kind of ['hatch','van','semi','police','sedan']){
 const body=VehicleGeometry.size(kind).l,remain=body+.34-link.len;
 const c={kind,e,next:link,routeEdges:[link,exit],s:e.len-remain,v:.6,lane:0,off:g.laneOffset(e,0,kind).off};
 const admit=t=>Drivers.__shortRoom(c,remain,body,t,{networkTrams:[],nearPeds:()=>[]},Infinity,.05);
 const t=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(link.b.signal,link.dx,link.dy,i).red);
 assert.equal(admit(t),0);
 assert.equal(c.waitReason,'signal');
 const p=Drivers.place(c);
 for(const q of coaches)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,.01));
 assert(Array.from({length:16},(_,i)=>i).some(i=>admit(i)===Infinity));
 assert(Drivers.__junctionHeld(c,link.b));
 Drivers.__releaseJunction(c);
}
`)(assert);

// Skewed Evlogi stop-line collision regression.
require('./test-evlogi-collision');
require('./test-evlogi-feeder');

// The diagonal Praga queue and returning trolleybus 5 share green.
// A younger coach may try normally, then regains early priority after
// two cycles even if the older truck is still blocked.
new Function('assert',prefix+code.replace('__busRoutes:', '__waitingGaps:requestWaitingBusGaps, __busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:1338892529:segment:0:forward');
const exit=e.b.out.find(q=>q.sourceWayId==='81104257');
const b=Drivers.buses.find(b=>b.r.id==='5:shape:1b4r1dw');
b.r=b.r.returnPath;
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex(q=>q.node.x===2.1&&q.node.y===63.72);
const event=events[i],kind='semi',body=VehicleGeometry.size(kind).l,lane=2;
const car={id:'truck',kind,e,next:exit,chosen:true,goal:exit.b,off:g.laneOffset(e,lane,kind).off,lane,
 v:.57,speed:0,s:e.len-g.entryStopLine(e,exit,body),distance:0,seed:1,stuck:40};
Object.assign(b,{s:event.s-VehicleGeometry.size(b.kind).l-event.setback,bay:0,wait:0,dir:1,stopProfileSpeed:b.v});
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.__indexVehicles();
const t=238.7,R={g:{vt:t},networkTrams:[],nearPeds:()=>[]};
assert(Drivers.phase(event.sig,event.dx,event.dy,t).green&&Drivers.phase(e.b.signal,e.dx,e.dy,t).green);
b.signalQueue={since:-20,events,index:i,path:b.r,s:b.s};
Drivers.__waitingGaps(R,t);
assert(!Drivers.__junctionHeld(b,event.node),'coach preempted the older Praga truck');
b.signalQueue.since=-33;
Drivers.__waitingGaps(R,t);
assert(Drivers.__junctionHeld(b,event.node),'coach lost priority after two cycles');
Drivers.__releaseJunction(b);
b.signalQueue.since=-20;
Drivers.update(.05,R);
assert(Drivers.__junctionHeld(car,event.node),'truck missed clear green');
const start=b.s;
for(let step=1;step<=110;step++){
 R.g.vt=t+step*.05;
 Drivers.update(.05,R);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),b.kind,Drivers.placeBus(b),.01));
}
assert(car.prev===exit&&car.e.sourceWayId==='1338889272'&&b.s>start+.5,'both queues must advance');
`)(assert);
new Function('assert',prefix+code.replace('__busRoutes:', '__rail:railSetback,__busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),exit=g.edges.find(e=>e.sourceWayId==='81104257');
const poses=[];
for(const e of exit.a.incoming)for(const kind of ['semi','van','sedan','police','taxi','hatch'])for(let lane=0;lane<e.lanes;lane++){
 if(!g.legalTurn(e,exit,kind))continue;
 const off=g.laneOffset(e,lane,kind).off,n=g.laneOffset(exit,lane,kind);
 // The inner Praga lanes are already turning .9 tiles from the node.
 const start=e.sourceWayId==='608968959' ? -90 : -50;
 for(let i=start;i<=110;i++)poses.push([kind,Drivers.place(i<0?{kind,e,lane,off,next:exit,s:e.len+i*.01}:{kind,e:exit,lane:n.idx,off:n.off,prev:e,prevOff:off,s:i*.01})]);
}
let checked=0;
for(const r of Drivers.__busRoutes().flatMap(b=>[b,b.returnPath].filter(Boolean))){
 const ev=Drivers.__busJunctionEvents(r).find(e=>e.node.x===2.1&&e.node.y===63.72&&e.dx<-.9);if(!ev)continue;
 const line=Math.max(ev.setback,Drivers.__rail(ev));
 const p=Drivers.placeBus({r,kind:r.kind,s:ev.s-VehicleGeometry.size(r.kind).l-line,bay:0,dir:1});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const [kind,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.025),r.id+' against '+kind);
 checked++;
}
assert(checked>=11);
`)(assert);
