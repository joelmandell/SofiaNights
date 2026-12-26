'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti');
assert(r.throughReturn);
const back=r.returnPath,b=Drivers.buses.find(b=>b.r===r);
const events=Drivers.__busJunctionEvents(r);
assert.equal(events.at(-1).s,r.len);
assert.equal(Drivers.__busJunctionEvents(back).filter(e=>e.sig).length,4);
let prev;
for(let i=-300;i<5800;i++){
 const p=Drivers.placeBus({...b,r:i<0?r:back,s:i<0?r.len+i*.001:i*.001});
 assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang));
 if(prev){
   assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.002);
   assert(Math.cos(p.ang-prev.ang)>.9999);
 }
 prev=p;
}
const run=Drivers.__busRoutes().find(r=>r.id==='7:shape:1xxims1');
const trolley=Drivers.buses.find(q=>q.r===run);
assert(run.throughReturn&&run.returnPath.networkReturn);
const signal=Drivers.__busJunctionEvents(run).at(-1);
assert(signal.sig&&signal.s===run.len);
let last;
for(let i=-450;i<=450;i++){
 const p=Drivers.placeBus({...trolley,r:i<0?run:run.returnPath,s:i<0?run.len+i*.001:i*.001,bay:0});
 assert(VehicleGeometry.roadClear(trolley.kind,p.x,p.y,p.ang));
 if(last){
   const dx=p.x-last.x,dy=p.y-last.y;
   assert(Math.hypot(dx,dy)<.002&&dx*p.ux+dy*p.uy>=0);
   assert(Math.cos(p.ang-last.ang)>.9999);
 }
 last=p;
}
// Independently sweep the two coaches after the terminal circuit.
const routes=Drivers.__busRoutes();
const opposite=routes.find(q=>q.id==='84:shape:3bghum');
const waiting=routes.find(q=>q.id==='72:shape:10mx8qj');
function sweep(path,centre,kind='bus'){
 return Array.from({length:201},(_,i)=>{
  const s=centre+(i-100)*.01;
  const p=Drivers.placeBus({r:s>path.len?path.returnPath:path,s:s>path.len?s-path.len:s,kind});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  return p;
 });
}
const east=sweep(opposite,7.32);
for(const p of sweep(back,10.45))for(const q of east)
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'bus',q,.01),'84/94 shared road');
const light=Drivers.__busJunctionEvents(waiting).find(e=>e.node.x===23.8&&e.node.y===94.12);
assert(light.sig&&light.setback>0&&light.setback<light.lookahead);
const waitingLine=light.s-VehicleGeometry.size('bus').l-light.setback;
const queue=sweep(waiting,waitingLine-1);
for(const p of sweep(run,run.len,'trolleybus'))for(const q of queue)
 assert(!VehicleGeometry.vehicleFootprintsOverlap('trolleybus',p,'bus',q,.015),'7/72 terminal turn');
Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.fleet.length=0;
b.s=r.len-1;
const id=b.id;
for(let i=0;i<1200&&b.r===r;i++)Drivers.__tickOfflineBus(.05,null);
assert.equal(b.r,back);
assert.equal(b.id,id);
assert(!b.retired&&!b.layover&&!b.terminalHold);
const signals=Drivers.__busJunctionEvents(back).filter(e=>e.sig);
const passed=new Set(),R={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<1600&&b.s<signals.at(-1).s+.6;i++){
 const before=b.s;
 R.g.vt=i*.05;
 Drivers.__tickOfflineBus(.05,R);
 assert.equal(b.id,id);
 assert.equal(b.r,back);
 assert(b.s>=before&&b.s-before<=b.v*.05+1e-6);
 for(const e of signals){
  const line=e.s-VehicleGeometry.size(b.kind).l-.045;
  if(before<=line+1e-6&&b.s>line+1e-6){
   assert(!Drivers.phase(e.sig,e.dx,e.dy,R.g.vt).red,'red entry on the return circuit');
   assert(Drivers.__junctionHeld(b,e.node),'missing junction claim');
   passed.add(e);
  }
 }
}
assert.equal(passed.size,4);
assert(b.s>signals.at(-1).s+.5,'coach did not leave the circuit');
Drivers.buses.splice(0,Drivers.buses.length,trolley);
const body=VehicleGeometry.size(trolley.kind).l,line=run.len-body-.045;
Object.assign(trolley,{s:line,wait:0,bay:0});
const original=trolley.id;
assert.equal(Drivers.__busTurnIntent(trolley),-1,"signal left before entering the junction");
const state=t=>Drivers.phase(signal.sig,signal.dx,signal.dy,t);
R.g.vt=Array.from({length:16},(_,i)=>i).find(i=>state(i).red);
Drivers.__tickOfflineBus(.05,R);
assert(Math.abs(trolley.s-line)<1e-12);
assert(!Drivers.__junctionHeld(trolley,signal.node));
R.g.vt=Array.from({length:16},(_,i)=>i).find(i=>state(i).green&&state(i+3).green);
for(let i=0;i<80;i++){
 const prior=trolley.r===run?trolley.s-run.len:trolley.s;
 Drivers.__tickOfflineBus(.05,R);
 const pos=trolley.r===run?trolley.s-run.len:trolley.s;
 assert.equal(trolley.id,original);
 assert(!trolley.retired&&!trolley.layover&&!trolley.terminalHold);
 assert(Math.abs(pos-prior-trolley.v*.05)<1e-6,'lost progress on turn');
 assert.equal(Drivers.__junctionHeld(trolley,signal.node),pos<body+.22);
 if(pos>body+.22)break;
 R.g.vt+=.05;
}
assert(trolley.r===run.returnPath&&trolley.s>body+.22);
`)(assert);
console.log('Lines 7 and 94 continuous terminal circuit passed');

// A short reversed tail inside the junction used to put a layover
// across the next approach. Exercise both signals on all four services.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const vehicles=Drivers.buses.slice();
Drivers.fleet.length=0;
for(const r of Drivers.__busRoutes().filter(r=>r.returnPath?.directDeparture)){
 const b=vehicles.find(q=>q.r===r),id=b.id;
 const events=Drivers.__busJunctionEvents(r).slice(-3);
 const [entry,corner,exit]=events;
 assert(entry.sig&&!corner.sig&&exit.sig&&exit.s===r.len);
 assert(r.throughReturn&&r.returnPath.pts[0][0]===exit.node.x);
 Drivers.buses.splice(0,Drivers.buses.length,b);
 Object.assign(b,{s:entry.s-.9,bay:0,wait:0,stopProfileSpeed:b.v});
 const start=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(entry.sig,entry.dx,entry.dy,i).red);
 let red=false,passed=false;
 for(let i=0;i<800;i++){
  const t=start+.05*i,p=Drivers.placeBus(b),s=b.r===r?b.s:r.len+b.s;
  Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
  const q=Drivers.placeBus(b),next=b.r===r?b.s:r.len+b.s;
  assert.equal(b.id,id);
  assert(!b.retired&&!b.layover&&!b.terminalHold);
  assert(next>=s&&next-s<=.05*b.v+1e-7);
  assert(Math.cos(q.ang-p.ang)>Math.cos(.18),'turn snapped '+id);
  assert(VehicleGeometry.roadClear(b.kind,q.x,q.y,q.ang));
  if(b.waitReason==='signal')red=true;
  for(const e of [entry,exit]){
   const line=e.s-VehicleGeometry.size(b.kind).l-.045;
   if(s<=line+1e-7&&next>line+1e-7){
    assert(!Drivers.phase(e.sig,e.dx,e.dy,t).red);
    assert(Drivers.__junctionHeld(b,e.node));
   }
  }
  if(next>entry.s&&next<corner.s){
    assert(Drivers.__junctionHeld(b,corner.node)&&Drivers.__junctionHeld(b,exit.node));
  }
  if(next>r.len+1){passed=true;break;}
 }
 assert(red&&passed,'failed to clear '+id);
 Drivers.__releaseJunction(b);
}
`)(assert);
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const [a,b]=['5:shape:1j3j6ze','6:shape:qhsoos'].map(id=>Drivers.buses.find(b=>b.r.id===id));
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,a,b);
Object.assign(a,{s:59.20520704206377,wait:0,bay:0});
Object.assign(b,{s:33.4170719446,wait:0,bay:0});
Drivers.__indexVehicles();
for(let i=0;i<600;i++){
 Drivers.__tickOfflineBus(.05,{g:{vt:.05*i},nearPeds:()=>[],networkTrams:[]});
 const p=Drivers.placeBus(a),q=Drivers.placeBus(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,.06),'collision '+i);
}
assert(a.s>62&&b.r===b.servicePath.returnPath&&b.s>2);
`)(assert);

// A stopped tram at the far exit costs line 2 its first green. Keep
// the following tram outside the turn until the trolleybus clears.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='2:shape:1b6pae2'),r=b.r;
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
const entry=Drivers.__busJunctionEvents(r).at(-3);
Object.assign(b,{s:entry.s-.9,bay:0,wait:0,stopProfileSpeed:b.v});
const pose=s=>({x:50.27367556+.656*s,y:69.1615337+.754*s,ang:Math.atan2(.754,.656)});
const tram={...pose(0),dx:.656,dy:.754,source:'sim',stopped:true};
let held=null;
for(let i=0;i<580;i++){
 const t=76+.05*i;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:t<86?[tram]:[]});
 if(t===82)assert(b.waitReason==='rail-crossing'&&b.s<entry.s);
 if(t===94){
  for(let s=-1.5;s<0;s+=.02){
   if(!Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+d),tram)){held=s;break;}
  }
  assert(held!==null,'approaching tram missed the gap request');
  assert.equal(Drivers.tramCrossingRoom(pose(0),.02,d=>pose(d),tram),.02);
 }
}
assert(b.r===r.returnPath&&b.s>2);
assert.equal(Drivers.tramCrossingRoom(pose(held),.02,d=>pose(held+d),tram),.02);
`)(assert);

// Route 200 must not appear ahead of a car that already reserved
// the terminal exit. The current poses alone have room at dispatch.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const origin=Drivers.buses.find(b=>b.r.id==='200:shape:1bq17nq');
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(43699756),next=edge(1510873261),c=Drivers.fleet[0];
Drivers.buses.length=0;Drivers.fleet.splice(1);
Object.assign(c,{kind:'sedan',e,next,s:e.len-.34,lane:0,off:laneOffset(e,0,'sedan').off,
 chosen:true,prev:null,distance:0});
Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[]};
assert(Drivers.__dispatchBus(origin,scene),'empty terminal blocked');
assert(Drivers.__reserveVehicleCrossing(c,e.b,.34,.175,scene));
assert(!Drivers.__dispatchBus(origin,scene),'departure cut into reserved exit');
assert(Drivers.__junctionHeld(c,e.b));
Drivers.__releaseJunction(c);
assert(Drivers.__dispatchBus(origin,scene),'terminal stayed blocked after release');
`)(assert);

// Route 200 starts on the Sveta Nedelya rail approach. The first
// light must stay green long enough to clear the coach's rear.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const origin=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj');
Drivers.fleet.length=0;Drivers.buses.length=0;Drivers.__indexVehicles();
const first=Drivers.__busJunctionEvents(origin.r)[0];
const scene={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const green=t=>Drivers.phase(first.sig,first.dx,first.dy,t).green;
const times=Array.from({length:320},(_,i)=>i*.05);
for(const t of times.filter(t=>!green(t)||!green(t+1))){
 scene.g.vt=t;
 assert(!Drivers.__dispatchBus(origin,scene),'route 200 entered on red or late green');
}
scene.g.vt=times.find(t=>green(t)&&green(t+3));
const p=Drivers.placeBus({...origin,s:0,bay:0});
scene.networkTrams=[{...p,dx:p.ux,dy:p.uy}];
assert(!Drivers.__dispatchBus(origin,scene),'occupied rail departure');
scene.networkTrams=[];
const b=Drivers.__dispatchBus(origin,scene);
assert(b&&Drivers.__junctionHeld(b,first.node),'no clear departure reservation');
Drivers.buses.push(b);
for(let i=0;i<38;i++){
 scene.g.vt+=.05;
 Drivers.__tickOfflineBus(.05,scene);
 assert(!b.waitReason,'coach stranded on rail approach');
}
assert(b.s>first.s+VehicleGeometry.size(b.kind).l+.22);
`)(assert);

// A clipped route can start inside a bend, before the rear axle has
// entered the mapped shape. Preserve forward travel and continuous yaw.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj');
assert(b.r.cum[1]<VehicleGeometry.size(b.kind).l*.62);
let last;
for(let i=0;i<=500;i++){
 const p=Drivers.placeBus({...b,s:i*.001,bay:0});
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 if(last){
  assert(Math.hypot(p.x-last.x,p.y-last.y)<.002,'clipped departure jumped');
  assert(p.ux*last.ux+p.uy*last.uy>Math.cos(.01),'clipped departure snapped');
  assert((p.x-last.x)*p.ux+(p.y-last.y)*p.uy>=0,'clipped departure reversed');
 }
 last=p;
}
`)(assert);

// Trolleybus 6 can dispatch into the path of TM24 even when the
// current footprints are well apart. Check the actual rail sweep.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const origin=Drivers.buses.find(b=>b.r.id==='6:shape:iq1b63');
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[],g:{vt:0}};
const fresh=Drivers.__dispatchBus(origin,scene);
assert(fresh);
const p=Drivers.placeBus(fresh);
const id='tram:sim:TM24:1:0';
let held=false,cleared=false;
for(let i=0;i<600;i++){
 Trams.update(.05);
 const t=Trams.list().find(t=>t.id===id);
 if(!t||Math.hypot(t.x-p.x,t.y-p.y)<.95)continue;
 const hits=Trams.departureSweep(t,4).some(q=>VehicleGeometry.vehicleFootprintsOverlap(origin.kind,p,'tram',q));
 if(!hits&&!held)continue;
 scene.networkTrams=[t];
 if(hits){
  assert(!Drivers.__dispatchBus(origin,scene),'departure cut across approaching TM24');
  held=true;
 }else if(!t.stopped&&(t.x-p.x)*t.dx+(t.y-p.y)*t.dy>0){
  assert(Drivers.__dispatchBus(origin,scene),'departure blocked after TM24 cleared');
  cleared=true;break;
 }
}
assert(held&&cleared,'expected an approaching and departing tram');
`)(assert);

// Trolleybus 6 must leave route 200 room to clear its reserved exit.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const origin=Drivers.buses.find(b=>b.r.id==='6:shape:iq1b63');
const leader=Drivers.buses.find(b=>b.r.id==='200:shape:1g180tn');
const event=Drivers.__busJunctionEvents(leader.r).find(e=>e.node.x===50.97&&e.node.y===70.1);
leader.s=event.s-.5;
Drivers.buses.splice(0,Drivers.buses.length,leader);
Drivers.fleet.length=0;
Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[],g:{vt:0}};
assert(Drivers.__dispatchBus(origin,scene));
assert(Drivers.__reserveVehicleCrossing(leader,event.node,.5,VehicleGeometry.size(leader.kind).l,scene,event));
assert(!Drivers.__dispatchBus(origin,scene),'departure cut into route 200 exit');
Drivers.__releaseJunction(leader);
assert(Drivers.__dispatchBus(origin,scene));
`)(assert);

// Do not dispatch a new trolleybus across the exit of a delayed N2.
// Courtesy is limited to the green approach and expires after three cycles.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const waiting=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
const origin=Drivers.buses.find(b=>b.r.id==='6:shape:iq1b63');
const event=Drivers.__busJunctionEvents(waiting.r).find(e=>e.node.x===50.97&&e.node.y===70.1);
waiting.s=event.s-.48;
Drivers.buses.splice(0,Drivers.buses.length,waiting);
Drivers.fleet.length=0;Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[],g:{vt:112}};
const dispatch=t=>{scene.g.vt=t;return Drivers.__dispatchBus(origin,scene);};
assert(dispatch(112));
waiting.terminalSince=-16;
assert(dispatch(105),'red phase unnecessarily blocked dispatch');
assert(!dispatch(110),'departure cut across upcoming green');
assert(!dispatch(112),'departure cut across delayed N2');
waiting.terminalSince=-48;
assert(dispatch(112),'courtesy outlived three cycles');
`)(assert);

// An unmatched run ends on a signalized crossing. Its last visible
// coach still needs the controller and must release after departure.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const r=routes.find(r=>r.id==='9:shape:19v0s8h');
const b=Drivers.buses.find(b=>b.r===r);
const last=Drivers.__busJunctionEvents(r).find(e=>e.s===r.len);
assert(last?.sig&&last.node.x===58.87&&last.node.y===60.99);
const light=t=>Drivers.phase(last.sig,last.dx,last.dy,t);
const red=Array.from({length:16},(_,i)=>i).find(t=>light(t).red);
const green=Array.from({length:16},(_,i)=>i).find(t=>light(t).green);
const line=r.len-VehicleGeometry.size(b.kind).l-Math.max(.045,last.setback||0);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{s:line-.1,wait:0,bay:0,dir:1,retired:false,layover:0,stopProfileSpeed:b.v});
const tick=t=>Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
for(let i=0;i<60;i++)tick(red);
assert(Math.abs(b.s-line)<1e-6,'endpoint red ignored '+(b.s-line));
assert.equal(b.waitReason,'signal');
assert(!Drivers.__junctionHeld(b,last.node));
for(let i=0;i<180&&!b.retired;i++)tick(green);
assert(b.retired&&b.fadeRemaining>0);
assert(Drivers.__junctionHeld(b,last.node),'released while coach still visible');
for(let i=0;i<25;i++)tick(green);
assert(!Drivers.__junctionHeld(b,last.node),'stale endpoint claim');
`)(assert);

// Route 280 starts on the crossing used by trolleybus 2. At the west
// boundary, 2 and 9 share an endpoint through a return transition.
new Function('assert',prefix+code.replace('__busRoutes:', 'terminalQueueRoom,__busRoutes:')+`
Drivers.update(.001,null);
const find=id=>Drivers.buses.find(b=>b.r.id===id);
const two=find('2:shape:wvxt91'),depart=find('280:shape:1l7p3w8');
const returning=find('2:shape:1b6pae2'),nine=find('9:shape:1ar9uic');
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const R={networkTrams:[],nearPeds:()=>[]};
const probe=Drivers.__dispatchBus(depart,R);
assert(probe);
// This probe is never placed in the fleet. Release its departure claim
// so the next attempt tests trolleybus 2 as the only blocker.
assert(!Drivers.__dispatchBus(depart,R),'280 dispatched twice into one junction');
Drivers.__releaseJunction(probe);
Object.assign(two,{s:33.81,bay:0});
Drivers.__moveIndexedVehicle(two,'bus',Drivers.placeBus(two));
assert(!Drivers.__dispatchBus(depart,R),'280 dispatched across trolleybus 2');
two.s=36;
Drivers.__moveIndexedVehicle(two,'bus',Drivers.placeBus(two));
assert(Drivers.__dispatchBus(depart,R),'280 failed to restart');
returning.r=returning.r.returnPath;
returning.s=returning.r.len-1.56;
Drivers.__indexVehicles();
Object.assign(nine,{s:nine.r.len,layover:1,bay:0});
Drivers.__moveIndexedVehicle(nine,'bus',Drivers.placeBus(nine));
assert(Drivers.terminalQueueRoom(returning,.025)<.011,'entered shared taper during layover');
nine.r=nine.r.returnPath;nine.s=.1;
Drivers.__moveIndexedVehicle(nine,'bus',Drivers.placeBus(nine));
assert(Drivers.terminalQueueRoom(returning,.025)<.011,'entered during return departure');
nine.s=1.6;
Drivers.__moveIndexedVehicle(nine,'bus',Drivers.placeBus(nine));
assert.equal(Drivers.terminalQueueRoom(returning,.025),.025);
`)(assert);

// Keep eastbound queues clear through the final tile of route 6.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const six=Drivers.buses.find(b=>b.r.id==='6:shape:1qtayt6');
const poses=Array.from({length:201},(_,i)=>Drivers.placeBus({...six,s:six.r.len-i*.005,bay:0}));
let checked=0;
for(const r of Drivers.__busRoutes()){
 const ev=Drivers.__busJunctionEvents(r).find(e=>e.node.x===23.8&&e.node.y===94.12&&e.dx>.9);
 if(!ev)continue;
 const line=ev.s-VehicleGeometry.size(r.kind).l-ev.setback;
 const p=Drivers.placeBus({r,kind:r.kind,s:line,dir:1,bay:0});
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,'trolleybus',q,.02),r.id);
 checked++;
}
assert(checked>=7);
`)(assert);
