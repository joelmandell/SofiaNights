'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const seed='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(seed).length,2);
new Function('assert',prefix+code.replace(seed,seed+'+5170').replace('__busRoutes:', '__tramConflict:tramConflictsMovement, __busRoutes:')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
let van,origin,coach,completed=false;
for(let step=1;step<=1420;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===140){
  van=Drivers.fleet.find(c=>c.id==='car:20');
  assert.equal(van.e.id,'osm:43699756:segment:0:forward');
  assert.equal(van.waitReason,'signal');
  origin=van.distance;
 }
 // The exit can now clear on the preceding green. Inspect every
 // approach frame, including the original step 800 checkpoint.
 const approaching=!coach&&Drivers.buses.find(b=>b.id==='sim:bus:200:shape:1g180tn:1:0'&&b.s>=44);
 if(approaching){
  coach=approaching;
  assert(coach&&coach.s<47,'expected route 200 at crossing');
  const event=Drivers.__busJunctionEvents(coach.r).find(e=>e.s>47);
  const movement=Drivers.__vehicleMovement(coach,event.node,event);
  const platform={x:51.82,y:70.86,dx:Math.cos(.85),dy:Math.sin(.85),stopped:true,dwellRemaining:4};
  const conflicts=changes=>Drivers.__tramConflict(event.node,movement,{networkTrams:[{...platform,...changes}]},2.5);
  assert(!conflicts({}),'clear platform beside crossing');
  assert(conflicts({dwellRemaining:1}),'tram about to depart');
  assert(conflicts({dwellRemaining:undefined}),'unknown dwell');
  assert(conflicts({stopped:false}),'moving tram');
  assert(conflicts({x:51.24,y:70.2}),'tram blocking the lane');
 }
 if(step===800)assert(coach,'route 200 missed the approach deadline');
 if(coach&&!completed){
  assert(Drivers.buses.includes(coach));
  if(coach.retired){
   // A clear crossing lets this clipped run finish before step 800.
   assert.equal(coach.s,coach.r.len);
   assert(coach.s>47.62&&!coach.recoveryReason&&coach.fadeRemaining>0);
   completed=true;
  }
  const p=Drivers.placeBus(coach);
  for(const t of R.networkTrams){
   if(Math.hypot(t.x-p.x,t.y-p.y)>1.2)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)}),
     'route 200 intersects tram '+t.id+' at '+g.vt);
  }
 }
 if(step===640)assert(van.distance-origin>3,'van trapped at Vasil Levski');
 if(!van||step>640)continue;
 assert(Drivers.fleet.includes(van)&&!van.retired,'crossing van disappeared');
 const p=Drivers.place(van);
 if(Math.hypot(p.x-50.97,p.y-70.1)<1.1){
  for(const t of R.networkTrams){
   if(Math.hypot(t.x-p.x,t.y-p.y)>1.2)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(van.kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)}),
     'van intersects tram '+t.id+' at '+g.vt);
  }
 }
}
assert(completed||coach.s>47.62,'route 200 trapped at Vasil Levski');
console.log('Van and route 200 cleared the tram crossing');
`)(assert);

// A terminal steering adjustment on trolleybus 2 must not turn a
// straight crossing farther up the route into a broad turning circle.
new Function('assert',prefix+code+`
Drivers.update(.05,null);
const bus=Drivers.buses.find(b=>b.r.id==='2:shape:1b6pae2');
const event=Drivers.__busJunctionEvents(bus.r).find(e=>e.node.x===50.97&&e.node.y===70.1);
assert(Number.isFinite(bus.r.exitAngle));
const sweep=Drivers.__vehicleMovement(bus,event.node,event).coach;
assert(sweep);
const {l,w}=VehicleGeometry.size(bus.kind),dx=Math.cos(sweep.ang),dy=Math.sin(sweep.ang);
for(let i=0;i<=120;i++)for(const bay of [0,.5,1]){
 const p=Drivers.placeBus({...bus,s:event.s-.55+1.11*i/120,bay});
 for(const x of [-l,l])for(const y of [-w,w]){
  const u=p.x-sweep.x+x*p.ux-y*p.uy,v=p.y-sweep.y+x*p.uy+y*p.ux;
  assert(Math.abs(u*dx+v*dy)<=sweep.halfLength+sweep.pad);
  assert(Math.abs(v*dx-u*dy)<=sweep.halfWidth+sweep.pad);
 }
}
const terminal={...event,s:bus.r.len-.08};
assert(!Drivers.__vehicleMovement(bus,terminal.node,terminal).coach);
const entering={...bus,r:{...bus.r,entryAngle:1.2}};
assert(!Drivers.__vehicleMovement(entering,event.node,{...event,s:.05}).coach);
`)(assert);

// A coach still clearing an owned crossing must have room to leave
// even if a platform dwell ends before it gets through.
new Function('assert',prefix+code+`
const origin={x:-10,y:-10,ang:0},at=d=>({...origin,x:origin.x+d});
const coach={r:{pts:[]}},cross={x:-9.18,y:-10,ang:Math.PI/2};
Drivers.__moveIndexedVehicle(coach,'bus',cross);
const movement={coach:cross,segments:[[cross,cross]],radius:.4};
assert(Drivers.__claimJunction(coach,cross,1,movement));
const room=Drivers.tramCrossingRoom(origin,.1,at);
assert(room>0&&room<.1);
assert(!Drivers.__vehicleFootprintsOverlap('tram',at(room),'bus',cross,.06));
assert.equal(Drivers.tramCrossingRoom(at(room),.02,d=>at(room+d)),0);
Drivers.__moveIndexedVehicle(coach,'bus',{...cross,y:-9});
assert.equal(Drivers.tramCrossingRoom(origin,.1,at),.1);
Drivers.__releaseJunction(coach);
`)(assert);

// A simulated tram leaving the crossing on a known straight must clear
// the entire coach envelope, not just the centre of its lane.
new Function('assert',prefix+code.replace('__busRoutes:', '__conflict:tramConflictsMovement,__busRoutes:')+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===50.97&&e.node.y===70.1);
const movement=Drivers.__vehicleMovement(b,e.node,e),m=movement.coach;
const dx=-Math.sin(m.ang),dy=Math.cos(m.ang);
const tram={source:'sim',speed:.45,x:m.x+dx,y:m.y+dy,dx,dy,straightAhead:4};
const clash=changes=>Drivers.__conflict(e.node,movement,{networkTrams:[{...tram,...changes}]},3);
assert(!clash({}));
assert(clash({dx:-dx,dy:-dy}));
assert(clash({straightAhead:1}));
assert(clash({source:'live'}));
assert(clash({x:m.x+.85*dx,y:m.y+.85*dy}));
let checked=0;
for(const tr of Trams.__fleet()){
 const row=Trams.list().find(q=>q.id===tr.id);
 if(!(row.straightAhead>1))continue;
 for(let i=1;i<=20;i++){
  const p=Trams.__pointAt(tr.path,tr.s+tr.dir*row.straightAhead*i/20,tr.dir);
  assert((p.dx*row.dx+p.dy*row.dy)*tr.dir>1-1e-8);
  assert((p.x-row.x)*row.dx+(p.y-row.y)*row.dy>0);
 }
 checked++;
}
assert(checked>0);
`)(assert);

// Exercise the actual paired rail and N2 stop line together.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:0:0');
Trams.__fleet().splice(0,Trams.__fleet().length,tr);
Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(tr,{s:31.34,dwell:0,dir:1,bodySign:1});
const line=43.00510830622824;
Object.assign(b,{s:line,bay:0,wait:0,stopProfileSpeed:b.v});
const R={g:{vt:0},networkTrams:Trams.list(),nearPeds:()=>[]};
const initial=R.networkTrams[0];
assert(initial.straightAhead>2);
R.networkTrams=[{...initial,straightAhead:0}];
Drivers.__tickOfflineBus(.05,R);
assert.equal(b.s,line);
assert.equal(b.waitReason,'rail-crossing');
for(let i=0;i<54;i++){
 R.g.vt=i*.05;
 R.networkTrams=Trams.list();
 Drivers.__tickOfflineBus(.05,R);
 assert(b.s>line,'N2 failed to enter after the tram cleared');
 const t=R.networkTrams[0];
 assert(!Drivers.__vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.06));
 Trams.update(.05);
}
assert(b.s>44.05);
`)(assert);

// Two simultaneous freight queues must fit beside the tracks.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
// Maria Luiza carries TM55 in the traffic lane. Test the actual
// oncoming cab through the bend instead of the co-directional rail.
const path=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:1:1').path;
const opposing=Array.from({length:601},(_,i)=>{
 const p=Trams.__pointAt(path,5.8+i*.01,1);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
});
let covered=false,sharedCount=0;
for(const e of g.edges){
 if(!e.one||e.round||e.lanes!==2||g.laneOffset(e,0,'semi').off===-.065)continue;
 if(e.sourceWayId==='856362907')covered=true;
 const shared=e.sourceWayId==='457343666'||e.sourceWayId==='1198210004';
 if(shared)sharedCount++;
 const offsets=[0,1].map(idx=>{
   const lane=g.laneOffset(e,idx,'semi');
   assert.equal(lane.idx,idx);
   assert.deepEqual(g.laneOffset(e,idx,'sedan'),lane);
   assert(Math.abs(lane.off)+VehicleGeometry.size('semi').w<=StreetGeometry.width(e.road)/2);
   return lane.off;
 });
 for(let i=0;i<=100;i++){
   const [a,b]=offsets.map((off,lane)=>Drivers.place({e,kind:'semi',s:e.len*i/100,lane,off}));
   for(const p of [a,b]){
     assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
     if(shared)assert(!opposing.some(t=>Drivers.__vehicleFootprintsOverlap('semi',p,'tram',t,.06)));
     else assert(RailGeometry.nearest(p.x,p.y).d>=.29);
   }
   assert(!Drivers.__vehicleFootprintsOverlap('semi',a,'semi',b,.005));
 }
}
assert(covered);
assert.equal(sharedCount,2);
`)(assert);

// Vitosha crosses the Pencho Slaveykov underpass at a different level.
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
let truck,below=0;
for(let step=1;step<=300;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===220)truck=Drivers.fleet.find(c=>c.id==='car:96');
 if(step<220)continue;
 const p=Drivers.place(truck);
 if(step===220||step===300)assert(!p.underground);
 if(step===240){
   const other=Drivers.fleet.find(c=>c.id==='car:95');
   const q=Drivers.place(other);
   assert.equal(truck.e.sourceWayId,'157694438');
   assert.equal(truck.e.road.layer,-1);
   assert.equal(other.e.sourceWayId,'23129609');
   assert(p.underground&&!q.underground);
   assert(Drivers.__vehicleFootprintsOverlap('semi',p,'semi',{...q,underground:true}));
   assert(!Drivers.__vehicleFootprintsOverlap('semi',p,'semi',q));
   assert(Drivers.nearbyVehicles(p.x,p.y,.5,true).some(v=>v.actor===truck));
   assert(!Drivers.nearbyVehicles(p.x,p.y,.5).some(v=>v.actor===truck));
 }
 if(p.underground){
   below++;
   assert.notEqual(truck.waitReason,'tram');
   assert(truck.speed>0);
 }
}
assert(below>45);
assert.equal(truck.e.sourceWayId,'157694439');
assert(Drivers.fleet.includes(truck));
`)(assert);

new Function('assert',prefix+code+`
Drivers.update(.001,null);
const lines=new Set();
for(const b of Drivers.buses){
 if(!['1','2','5','7','8','9'].includes(String(b.num)))continue;
 const stop=b.r.stops.find(q=>q.x>19&&q.x<20&&q.y>79&&q.y<80);
 if(!stop)continue;
 lines.add(String(b.num));
 for(let d=-7;d<=4;d+=.05){
   const pose=Drivers.placeBus({...b,s:stop.s+d});
   assert(pose.underground,'gap in covered route '+b.num+' at '+d);
 }
 assert(!Drivers.placeBus({...b,s:stop.s-14}).underground);
}
assert.equal(lines.size,6);
`)(assert);

// Route 94 turns across TM34 at two adjacent junctions. The tram rear
// clears the curved route before it clears the outer rectangular bound.
new Function('assert',prefix+code.replace('__busRoutes:', '__front:coachFront,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='94:shape:2yp6hu');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM34:0:2');
Trams.__fleet().splice(0,Trams.__fleet().length,tr);
Drivers.buses.splice(0,Drivers.buses.length,b);
const line=25.017494505469322;
Object.assign(b,{r:b.r.returnPath,s:line,bay:0,wait:0,stopProfileSpeed:b.v});
Object.assign(tr,{s:29.78,dir:-1,dwell:0,bodySign:1});
const tram=Trams.list()[0];
const events=Drivers.__busJunctionEvents(b.r).filter(e=>e.s>25.4&&e.s<26);
assert.equal(events.length,2);
for(const event of events){
 const m=Drivers.__vehicleMovement(b,event.node,event);
 const {l,w}=VehicleGeometry.size(b.kind);
 for(let i=0;i<=111;i++)for(const bay of [0,.5,1]){
  const p=Drivers.placeBus({...b,s:event.s-.55+i*.01,bay});
  for(let j=0;j<24;j++){
   const dx=Math.cos(j*Math.PI/12),dy=Math.sin(j*Math.PI/12);
   const furthest=p.x*dx+p.y*dy+l*Math.abs(p.ux*dx+p.uy*dy)+w*Math.abs(p.ux*dy-p.uy*dx);
   assert(furthest<=Drivers.__front(m,dx,dy),'route 94 corner outside clearance');
  }
 }
}
const R={g:{vt:3},networkTrams:[{...tram,source:'live'}],nearPeds:()=>[]};
Drivers.__tickOfflineBus(.05,R);
assert.equal(b.s,line);
assert.equal(b.waitReason,'rail-crossing');
for(let i=0;i<55;i++){
 R.g.vt=3.05+i*.05;
 R.networkTrams=Trams.list();
 const before=b.s;
 Drivers.__tickOfflineBus(.05,R);
 assert(b.s>before,'route 94 held behind a cleared tram');
 const t=R.networkTrams[0];
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.06));
 Trams.update(.05);
}
assert(b.s>events[1].s+.56);
`)(assert);

// N4 must be able to depart on green with a simulated tram queued behind.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
const t=Trams.__fleet().find(t=>t.id==='tram:sim:TM32:1:0');
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
Object.assign(b,{s:109.60906306553662,bay:0,retired:false,layover:0,wait:0});
Drivers.__indexVehicles();
const start=t.path.stops.find(s=>s.n==='БУЛ. ПРАГА').s-3.5;
Object.assign(t,{s:start,speed:.42,dir:1,bodySign:1,dwell:0});
const e=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===2.1&&q.node.y===63.72);
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.sig,e.dx,e.dy,i).red&&Drivers.phase(e.sig,e.dx,e.dy,i+3).red);
let held=0;
assert(Number.isFinite(vt));
for(let i=0;i<320;i++){
 Trams.update(.05);
 const R={g:{vt:vt+.05*i},networkTrams:Trams.list(),nearPeds:()=>[]};
 Drivers.update(.05,R);
 const q=R.networkTrams[0],p=Drivers.placeBus(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06));
 if(q.yieldingTo){
  assert.equal(q.yieldingTo,b.id);
  assert(q.clearanceBlocked);
  held++;
 }
 if(i<60){
  assert.equal(b.s,109.60906306553662);
  assert(!Drivers.__junctionHeld(b,e.node));
 }
 if(i===160)assert(Drivers.__junctionHeld(b,e.node));
 if(i===50)assert.equal(b.waitReason,'signal');
}
assert(held>20&&b.s>e.s+1&&t.s>start+2);
assert(!t.yieldingTo);
`)(assert);

// Trolleybus 7 has finished steering off the terminal before its first signal.
new Function('assert',prefix+code.replace('__busRoutes:', '__conflict:tramConflictsMovement,__busRoutes:')+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='7:shape:1w6o8rd');
b.r=b.r.returnPath;
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===50.97&&e.node.y===70.1);
const movement=Drivers.__vehicleMovement(b,e.node,e),m=movement.coach;
assert(m,'turning clearance persisted beyond terminal steering');
const {l,w}=VehicleGeometry.size(b.kind);
for(let i=0;i<=200;i++)for(const bay of [0,.5,1]){
 const p=Drivers.placeBus({...b,s:e.s-.55+(l+.77)*i/200,bay});
 for(const x of [-l,l])for(const y of [-w,w]){
  const u=p.x-m.x+x*p.ux-y*p.uy,v=p.y-m.y+x*p.uy+y*p.ux;
  assert(Math.abs(u*Math.cos(m.ang)+v*Math.sin(m.ang))<=m.halfLength+m.pad);
  assert(Math.abs(v*Math.cos(m.ang)-u*Math.sin(m.ang))<=m.halfWidth+m.pad);
 }
}
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:0');
const stop=tr.path.stops.find(q=>Math.abs(q.s-79.18)<.01);
Object.assign(tr,{s:stop.s,dir:-1,dwell:5,at:stop});
const tram=Trams.list().find(t=>t.id===tr.id);
const conflict=changes=>Drivers.__conflict(e.node,movement,{networkTrams:[{...tram,...changes}]},2.5);
assert(!conflict({}),'clear platform blocked trolleybus');
assert(conflict({dwellRemaining:1}),'departing tram lost protection');
assert(conflict({x:51.2,y:70.1}),'occupied crossing lost protection');
Trams.__fleet().splice(0,Trams.__fleet().length,tr);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{s:.47883381887320187,bay:0,wait:0,stopProfileSpeed:b.v});
const R={g:{vt:0},nearPeds:()=>[]};
for(let i=0;i<500;i++){
 R.g.vt=i*.05;Trams.update(.05);R.networkTrams=Trams.list();Drivers.__tickOfflineBus(.05,R);
 if(b.s>e.s&&b.s<2.18){
  const [entry,corner,exit]=Drivers.__busJunctionEvents(b.r);
  assert.equal(entry,e);
  assert(Drivers.__junctionHeld(b,corner.node)&&Drivers.__junctionHeld(b,exit.node),
    'return coach entered the tracks without securing its exit');
 }
 const p=R.networkTrams[0];
 assert(!Drivers.__vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...p,ang:Math.atan2(p.dy,p.dx)}),'contact '+i)
}
assert(tr.s<stop.s-5&&b.s>4&&!b.retired,'both vehicles must clear the hairpin');
`)(assert);

// A blocked green should protect the next opportunity. In the longer
// queue a second tram is already in the crossing and retains priority.
// A pedestrian entering during either request must also retain priority.
for(const extraTram of [false,true])for(const blocked of [false,true])
new Function('assert','blocked','extraTram',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:0');
const other={...tr,id:'follower',s:extraTram?66.83:73.55,dir:1,dwell:0,speed:.42};
Object.assign(tr,{s:78,dir:1,dwell:0,speed:.55});
const mid={...other,id:'middle',s:74.2,speed:.28};
Trams.__fleet().splice(0,Trams.__fleet().length,tr,...(extraTram?[mid]:[]),other);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{s:43.00510830622824,bay:0,wait:0,stopProfileSpeed:b.v});
const R={g:{vt:0},nearPeds:()=>blocked&&R.g.vt>=(extraTram?30:14)?[{x:light.node.x,y:light.node.y,state:"crossing"}]:[]};
const light=Drivers.__busJunctionEvents(b.r).find(e=>e.s>43);
const exit=Drivers.__busJunctionEvents(b.r).find(e=>e.s>light.s);
let held=0;
for(let i=0;i<(blocked?620:870);i++){
 const before=b.s;
 R.g.vt=4.9+i*.05;Trams.update(.05);R.networkTrams=Trams.list();Drivers.__tickOfflineBus(.05,R);
 if(other.yieldingTo===b.id){
  assert(i>(extraTram?400:150)&&other.clearanceBlocked,'premature rail hold');
  held++;
 }
 if(before===43.00510830622824&&b.s>before){
  assert(Drivers.phase(light.sig,light.dx,light.dy,R.g.vt).green);
  assert(Drivers.__junctionHeld(b,light.node));
  assert(Drivers.__junctionHeld(b,exit.node),"rear needs the second box");
 }
 if(!blocked&&i===(extraTram?560:240))assert(b.s>light.s+.56,'N2 missed its protected green');
 for(const p of R.networkTrams){
  assert(!Drivers.__vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...p,ang:Math.atan2(p.dy,p.dx)},.06),'contact '+i);
 }
}
assert(held>0&&held<=101&&!b.retired);
if(blocked)assert(b.s===43.00510830622824&&other.s>77.5,'gap must expire behind pedestrians');
else assert(b.s>47&&other.s>79.2,'both services must leave the crossing');
`)(assert,blocked,extraTram);

// Two westbound turns across southbound trams at Praga. The second
// approaches at an angle that puts a padded corner outside the raw bounds.
for(const [route,tram,s,railS,speed,vt,dir=1,returning=false] of [
 ['7:shape:k57ogu','tram:sim:TM55:1:2',47.209,60.82,.42,63.05],
 ['9:shape:1ar9uic','tram:sim:TM30:0:0',105.651,34.645,.378,100.5],
 // A returning N4 merges onto the parallel track beside opposing TM32.
 ['N4:shape:1kz5mom','tram:sim:TM32:0:2',1.8474,44.0196,.426,236.45,-1,true],
 // A returning 7 must clear the oncoming rail beyond the ordinary box.
 ['7:shape:k57ogu','tram:sim:TM30:0:1',1.85487,39.6,.402,272.45,-1,true]
]){
 new Function('assert','route','tram','s','railS','speed','vt','dir','returning',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id===route);
const t=Trams.__fleet().find(t=>t.id===tram);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
let held=0;
railS+=t.path.northStart;
Object.assign(t,{s:railS,speed,dir,bodySign:dir,dwell:0});
if(returning)b.r=b.r.returnPath;
Object.assign(b,{s,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const extended=returning&&b.r.networkReturn;
const turn=(!returning||route==='7:shape:k57ogu')&&Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===2.1&&e.node.y===63.72);
let onSecond=0,released=false;
for(let i=0;i<(extended?220:180);i++){
 Trams.update(.05);
 const R={g:{vt:vt+i*.05},networkTrams:Trams.list(),nearPeds:()=>[]};
 Drivers.__tickOfflineBus(.05,R);
 const q=R.networkTrams[0],p=Drivers.placeBus(b);
 if(q.clearanceBlocked)held++;
 // The two lines leave the rail at different distances. Use the
 // actual rear footprint, independent of the reservation length.
 if(turn&&b.s>turn.s+.6&&b.s<turn.s+(returning?1.6:1.4)){
   const dim=VehicleGeometry.size(b.kind);
   const rail=RailGeometry.nearest(p.x-p.ux*dim.l,p.y-p.uy*dim.l);
   if(rail.d<dim.w+VehicleGeometry.size('tram').w+.06){
     assert(Drivers.__junctionHeld(b,turn.node),'rear lost protection on second rail');
     onSecond++;
   }
 }
 if(turn&&b.s>turn.s+1.8&&!Drivers.__junctionHeld(b,turn.node))released=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.01));
}
if(turn)assert(onSecond&&released,'missing protected turn or release');
assert(held>0&&held<(extended?100:60)&&b.s>s+2.5&&(t.s-railS)*dir>2,'both vehicles must clear Praga');
`)(assert,route,tram,s,railS,speed,vt,dir,returning);
}

// TM51 queues behind N4 while another tram occupies the exit at Positano.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
const t=Trams.__fleet().find(t=>t.id==='tram:sim:TM51:0:0');
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===6.05&&e.node.y===31.43);
Object.assign(t,{s:16.25,speed:.378,dir:1,bodySign:1,dwell:0});
Object.assign(b,{s:e.s-.385,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let held=0;
for(let i=0;i<140;i++){
 Trams.update(.05);
 const R={g:{vt:23+i*.05},networkTrams:Trams.list(),nearPeds:()=>[]};
 if(i<45)R.networkTrams.push({x:6.05,y:32.25,dx:0,dy:1,stopped:true});
 Drivers.__tickOfflineBus(.05,R);
 const q=R.networkTrams[0],p=Drivers.placeBus(b);
 if(i<45){
  assert.equal(b.waitReason,'rail-crossing');
  assert.equal(b.s,e.s-.385);
 }
 if(i===60)assert(Drivers.__junctionHeld(b,e.node));
 if(q.yieldingTo===b.id)held++;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06));
}
assert(held>20&&held<50&&b.s>e.s+1&&t.s>17.5);
assert(!Drivers.__junctionHeld(b,e.node));
`)(assert);

// N4 must reserve both Botev junctions before entering the rail fan.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM51:0:0');
Object.assign(tram,{s:24.9,speed:.378,dir:1,bodySign:1,dwell:0});
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex(e=>e.node.x===5.94&&e.node.y===40.21);
const first=events[i],next=events[i+1],start=first.s-.385,line=next.s-.385;
const green=t=>Drivers.phase(next.sig,next.dx,next.dy,t).green;
const red=Array.from({length:16},(_,i)=>i).find(i=>[0,1,2,3,4,5].every(d=>!green(i+d)));
assert(Number.isFinite(red));
Object.assign(b,{s:start,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let crossed=false,held=0;
for(let step=0;step<360;step++){
 const t=red+step*.05,before=b.s;
 Trams.update(.05);
 const networkTrams=Trams.list(),q=networkTrams[0];
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams});
 if(q.yieldingTo===b.id)held++;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06));
 if(step<40)assert.equal(b.s,start);
 if(before===start&&b.s>start)assert(Drivers.__junctionHeld(b,first.node)&&Drivers.__junctionHeld(b,next.node));
 if(before<=line&&b.s>line){assert(green(t));crossed=true;}
}
assert(crossed&&b.s>next.s+.56);
assert(held>0&&held<160&&tram.s>27);
`)(assert);

// Northbound N4 waits clear of the transverse TM40 track at Botev.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:q2hjsg');
const t=Trams.__fleet().find(t=>t.id==='tram:sim:TM40:0:0');
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===6.36&&e.node.y===40.72);
Object.assign(t,{s:91.507,speed:.378,dir:-1,bodySign:-1,dwell:0});
Object.assign(b,{s:e.s-1,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const signal=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===6.43&&q.node.y===40.14);
const line=signal.s-.385;
let crossed=false;
for(let i=-350;i<180;i++){
 const pose=s=>Drivers.placeBus({...b,s,bay:0});
 const p=pose(e.s+i/100),last=pose(e.s+(i-1)/100);
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 assert(Math.hypot(p.x-last.x,p.y-last.y)<.015);
}
for(let i=0;i<440;i++){
 const before=b.s;
 Trams.update(.05);
 const R={g:{vt:90+i*.05},networkTrams:Trams.list(),nearPeds:()=>[]};
 Drivers.__tickOfflineBus(.05,R);
 const q=R.networkTrams[0],p=Drivers.placeBus(b);
 if(i===40){
  assert.equal(b.waitReason,'signal-window');
  assert(Math.abs(e.s-b.s-.99)<1e-6);
  assert(RailGeometry.nearest(p.x,p.y).d>.30);
 }
 if(before<=line&&b.s>line){
  assert(Drivers.phase(signal.sig,signal.dx,signal.dy,R.g.vt).green);
  assert(Drivers.__junctionHeld(b,signal.node));
  crossed=true;
 }
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06));
}
assert(crossed&&b.s>e.s+1&&t.s<90);
`)(assert);

// A turning TM23 must wait for southbound N4 while the through rail
// empties. Check all six approaching trams at each simulation step.
new Function('assert',prefix+code+`
Trams.fit(0,GRID);Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.id==='sim:bus:N4:shape:1kz5mom:1:0');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:2');
const ids=new Set(['TM23:1:2','TM30:0:0','TM32:0:1','TM24:1:1','TM27:0:2','TM51:0:0'].map(id=>'tram:sim:'+id));
const keep=Trams.__fleet().filter(t=>ids.has(t.id));
assert.strictEqual(keep.length,6);
Trams.__fleet().splice(0,Trams.__fleet().length,...keep);
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.length=0;
Object.assign(b,{s:74.86526177301653,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let waited=0;
for(let i=0;i<440;i++){
 Trams.update(.05);
 const R={g:{vt:(i+1)*.05},networkTrams:Trams.list(),nearPeds:()=>[]};
 Drivers.__tickOfflineBus(.05,R);
 const p=Drivers.placeBus(b);
 for(const q of R.networkTrams){
   if(VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)}))throw Error('contact '+q.id+' at '+i);
 }
 if(tr.clearanceBlocked)waited++;
 // The extended through service clears the bus earlier. Verify both
 // the contested interval and N4's passage while TM23 still yields.
 if(i>=41&&i<=49)assert(tr.clearanceBlocked&&b.waitReason==='tram');
 if(i===120)assert(tr.clearanceBlocked&&b.s>76.8&&!b.waitReason);
}
assert(waited>0&&tr.s>9&&b.s>79&&!b.retired,'Botev merge failed to clear');
`)(assert);

// A car queued between the Praga rail setback and the signal must
// be able to claim the junction ahead of a following N4.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.id==='sim:bus:N4:shape:1kz5mom:1:0');
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex(e=>e.node.x===2.1&&e.node.y===63.72);
const event=events[i],body=VehicleGeometry.size(b.kind).l;
b.s=event.s-body-event.setback;
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.length=0;
Drivers.__indexVehicles();
const leader={id:'car:31',kind:'sedan'};
const pose={x:2.15022185,y:63.49616353,ang:1.50422816};
Drivers.__moveIndexedVehicle(leader,leader.kind,pose);
const t=159;
assert(Drivers.phase(event.sig,event.dx,event.dy,t).green);
const reserve=()=>Drivers.__reserveBusApproach(b,events,i,body,{networkTrams:[]},t);
assert(!reserve());
assert.equal(b.approachBlock,'queue');
assert(!Drivers.__junctionHeld(b,event.node));
assert(Drivers.__claimJunction(leader,event.node,.5));
Drivers.__releaseJunction(leader);
Drivers.__moveIndexedVehicle(leader,leader.kind,{...pose,y:66});
assert(reserve());
assert(Drivers.__junctionHeld(b,event.node));
`)(assert);

// A tram arriving after the coach commits must wait for its rear.
// Reproduce the two late entries from the seed 1 traffic replay.
for(const [id,back,s,vt,tid,railS,dir,speed] of [
 ['sim:trolleybus:9:shape:1ar9uic:1:0',true,1.77375,93.6,'TM30:0:0',35.76-2.45*.378,1,.378],
 ['sim:bus:N4:shape:1kz5mom:1:0',false,109.60906306553662,158.55,'TM27:0:2',42.59+3.5*.426,-1,.426]
]){
 new Function('assert','id','back','s','vt','tid','railS','dir','speed',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.id===id);
const t=Trams.__fleet().find(t=>t.id==='tram:sim:'+tid);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
if(back)b.r=b.r.returnPath;
Object.assign(b,{s,bay:0,wait:0,stopProfileSpeed:b.v});
railS+=t.path.northStart;
Object.assign(t,{s:railS,speed,dir,bodySign:dir,dwell:0});
Drivers.__indexVehicles();
let held=0;
for(let i=0;i<220;i++){
 Trams.update(.05);
 const R={g:{vt:vt+.05*i},networkTrams:Trams.list(),nearPeds:()=>[]};
 Drivers.__tickOfflineBus(.05,R);
 const q=R.networkTrams[0],p=Drivers.placeBus(b);
 if(q.clearanceBlocked)held++;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06),id+' overlap '+i);
}
assert(held>0&&b.s>s+2.5&&(t.s-railS)*dir>2);
`)(assert,id,back,s,vt,tid,railS,dir,speed);
}

// A diagonal line 1 coach must hold clear of both Praga tracks on red.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:5rnulw');
const b=Drivers.buses.find(b=>b.kind===r.kind);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{r,s:1.55,dir:1,v:.62,bay:0,wait:0,stopProfileSpeed:.62,retired:false,layover:0});
Drivers.__indexVehicles();
const e=Drivers.__busJunctionEvents(r).find(q=>q.node.x===2.1&&q.node.y===63.72);
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.sig,e.dx,e.dy,i).red&&Drivers.phase(e.sig,e.dx,e.dy,i+3).red);
for(let i=0;i<50;i++)Drivers.__tickOfflineBus(.05,{g:{vt:vt+.05*i},networkTrams:[],nearPeds:()=>[]});
assert.equal(b.waitReason,'signal');
assert(b.s>1.55&&b.s<e.s-.9);
const p=Drivers.placeBus(b);
for(const id of ['TM32:0:2','TM27:0:1']){
 const t=Trams.__fleet().find(t=>t.id==='tram:sim:'+id);
 let near=0;
 for(let s=0;s<t.path.len;s+=.01){
  const q=Trams.__pointAt(t.path,s,-1);
  if(Math.hypot(q.x-p.x,q.y-p.y)>2)continue;
  near++;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06),id);
 }
 assert(near>0);
}
`)(assert);
// The rear remains on the second track after switching to the return path.
for(const [id,dir,start] of [['TM58:1:0',1,74.95],['TM33:0:2',-1,33.73]])
new Function('assert','id','dir','start',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='2:shape:1b6pae2'),r=b.r;
const t=Trams.__fleet().find(t=>t.id==='tram:sim:'+id);
Trams.__fleet().splice(0,Trams.__fleet().length,t);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(t,{s:start,dir,dwell:0,at:null});
Object.assign(b,{s:Drivers.__busJunctionEvents(r).at(-3).s-.48,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const exit=Drivers.__busJunctionEvents(r).at(-1);
let held=0;
for(let i=0;i<480;i++){
 Trams.update(.05);
 const networkTrams=Trams.list(),q=networkTrams[0];
 Drivers.__tickOfflineBus(.05,{g:{vt:.05*i},networkTrams,nearPeds:()=>[]});
 const p=Drivers.placeBus(b);
 if(b.r===r.returnPath&&b.s>.6&&b.s<1.1)assert(Drivers.__junctionHeld(b,exit.node));
 if(t.clearanceBlocked)held++;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06),'contact '+i);
}
assert(held>0&&b.r===r.returnPath&&b.s>3&&(t.s-start)*dir>3);
assert(!Drivers.__junctionHeld(b,exit.node));
`)(assert,id,dir,start);

// N2 has missed three cycles. Keep the occupied track open for TM23
// to leave while its follower waits outside the crossing.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
Drivers.buses.splice(0,Drivers.buses.length,b);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.s>43);
const line=43.00510830622824;
Object.assign(b,{s:line,bay:0,wait:0,stopProfileSpeed:b.v});
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:0');
Object.assign(tr,{s:78.05,dir:1,dwell:0,speed:.55,at:null});
const other={...tr,id:'follower',s:76.45,speed:.42};
Trams.__fleet().splice(0,Trams.__fleet().length,tr,other);
const R={g:{vt:0},nearPeds:()=>[],networkTrams:Trams.list()};
// Repeated occupancy until just before the next request window.
for(let i=0;i<1225;i++){
 R.g.vt=i*.05;
 Drivers.__tickOfflineBus(.05,R);
 assert.equal(b.s,line);
}
let held=false;
for(let i=0;i<600;i++){
 R.g.vt=61.25+i*.05;
 Trams.update(.05);
 R.networkTrams=Trams.list();
 const before=b.s;
 Drivers.__tickOfflineBus(.05,R);
 if(other.yieldingTo===b.id)held=true;
 if(before===line&&b.s>line){
  assert(Drivers.phase(e.sig,e.dx,e.dy,R.g.vt).green);
  assert(Drivers.__junctionHeld(b,e.node));
 }
 for(const p of R.networkTrams)
  assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...p,ang:Math.atan2(p.dy,p.dx)}));
 if(i===60)assert(held&&tr.s>79&&b.s>line,'N2 missed the protected green');
}
assert(b.s>50&&tr.s>85&&other.s>80,'both trams and N2 must resume');
`)(assert);

// N2 can clear both boxes during TM23's platform dwell. At the second
// box the bounding rectangle includes space outside the curved lane.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N2:shape:9rgxig');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM23:1:1');
const stop=tr.path.stops.find(q=>Math.abs(q.s-79.18)<.01);
Object.assign(tr,{s:stop.s,dir:-1,dwell:6.5,at:stop});
Trams.__fleet().splice(0,Trams.__fleet().length,tr);
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
const line=43.00510830622824;
Object.assign(b,{s:line,wait:0,bay:0,stopProfileSpeed:b.v});
const events=Drivers.__busJunctionEvents(b.r),first=events.findIndex(e=>e.s>line);
const boxes=events.slice(first,first+2);
assert.deepEqual(boxes.map(e=>[e.node.x,e.node.y]),[[50.97,70.1],[51.57,69.13]]);
const R={g:{vt:148.05},nearPeds:()=>[],networkTrams:Trams.list()};
for(let i=0;i<110;i++){
 R.g.vt=148.05+i*.05;
 R.networkTrams=Trams.list();
 Drivers.__tickOfflineBus(.05,R);
 if(!i)assert(boxes.every(e=>Drivers.__junctionHeld(b,e.node)),'clear platform blocked paired exit');
 const p=R.networkTrams[0];
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...p,ang:Math.atan2(p.dy,p.dx)},.06));
 Trams.update(.05);
}
assert(b.s>boxes[1].s+.56&&tr.dwell>0);
`)(assert);

// The Dondukov tracks cross both carriageways of the split signal.
// Hold X43 on red, sweep complete trams past its nose, then release.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const routes=Drivers.__busRoutes().filter(r=>r.id.startsWith('X43:'));
const bus=Drivers.buses.find(b=>b.r.id.startsWith('X43:'));
Drivers.buses.splice(0,Drivers.buses.length,bus);
let checked=0;
for(const r of routes){
 const events=Drivers.__busJunctionEvents(r);
 const i=events.findIndex(e=>e.sig&&Math.abs(e.node.x-70)<.3&&Math.abs(e.node.y-22.7)<.3);
 if(i<1)continue;
 const light=events[i],entry=events[i-1];
 const vt=Array.from({length:16},(_,t)=>t).find(t=>Drivers.phase(light.sig,light.dx,light.dy,t).red);
 Object.assign(bus,{r,s:entry.s-1.1,bay:0,dir:1,wait:0,stopProfileSpeed:bus.v});
 Drivers.__indexVehicles();
 const R={g:{vt},nearPeds:()=>[],networkTrams:[]};
 for(let j=0;j<70;j++)Drivers.__tickOfflineBus(.05,R);
 const p=Drivers.placeBus(bus);
 assert(bus.s>entry.s-1.1&&bus.s<entry.s);
 assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang));
 let samples=0;
 for(const path of Trams.routes.find(r=>r.id==='TM22').paths)for(const d of [-1,1]){
  for(let s=0;s<path.len;s+=.02){
   const q=Trams.__pointAt(path,s,d);
   if(Math.abs(q.x-p.x)>1.3)continue;
   samples++;
   assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06),'X43 rail contact '+r.id);
  }
 }
 assert(samples>200);
 const line=bus.s;
 for(let j=0;j<400;j++){
  R.g.vt+=.05;
  const before=bus.s;
  Drivers.__tickOfflineBus(.05,R);
  if(before===line&&bus.s>before)
   assert(Drivers.phase(light.sig,light.dx,light.dy,R.g.vt).green);
  if(bus.s>light.s+.7)break;
 }
 assert(bus.s>light.s+.7,'X43 failed to leave crossing');
 Drivers.__releaseJunction(bus);
 checked++;
}
assert.equal(checked,2);
`)(assert);
// Cars must not wait on the near track for the far signal.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const graph=Drivers.__roundTest(),c=Drivers.fleet.find(c=>c.kind==='semi');
Drivers.fleet.splice(0,Drivers.fleet.length,c);
for(const [way,connector] of [['19790306','258888366'],['672349357','546579788']]){
 const e=graph.edges.find(e=>e.sourceWayId===way&&e.b.out.some(q=>q.sourceWayId===connector));
 const link=e.b.out.find(q=>q.sourceWayId===connector);
 const exit=link.b.out.find(q=>q.dx*link.dx+q.dy*link.dy>.95);
 assert(exit);
 const vt=Array.from({length:16},(_,t)=>t).find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red);
 for(const lane of [0,1,2]){
  Drivers.__releaseJunction(c);
  Object.assign(c,{e,prev:null,next:link,chosen:true,routeEdges:[link,exit],s:e.len-1.1,
   off:graph.laneOffset(e,lane,'semi').off,lane,speed:.45,v:.54,stuck:0});
  Drivers.__indexVehicles();
  const R={g:{vt},nearPeds:()=>[],networkTrams:[]};
  for(let i=0;i<60;i++)Drivers.update(.05,R);
  const p=Drivers.place(c);
  assert(c.e===e&&c.s>e.len-1.1&&c.waitReason==='signal');
  assert(RailGeometry.nearest(p.x,p.y).d>VehicleGeometry.size('semi').l+.145);
  let held=false;
  for(let i=0;i<400&&c.e!==exit;i++){
   R.g.vt+=.05;
   Drivers.update(.05,R);
   if(Drivers.__junctionHeld(c,e.b)&&Drivers.__junctionHeld(c,link.b))held=true;
  }
  assert(held&&c.e===exit);
 }
}
`)(assert);

// Both turns have variants with identical source points but different
// projected tangents. Verify continuous forward travel in either case.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const checked=[];
for(const r of Drivers.__busRoutes()){
 const e=Drivers.__busJunctionEvents(r).find(e=>e.node.x===70.04&&e.node.y===22.48&&(e.d>.3||e.dx<-.98));
 if(!e)continue;
 checked.push(r.num);
 let prior;
 for(let j=-400;j<=400;j++){
  const p=Drivers.placeBus({r,kind:r.kind,s:e.s+j*.005,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road '+r.id);
  assert(RailGeometry.nearest(p.x,p.y).d>.30,'cab on rail '+r.id);
  if(prior){
   const dx=p.x-prior.x,dy=p.y-prior.y;
   assert(Math.hypot(dx,dy)<.0055&&dx*p.ux+dy*p.uy>0,'turn jumped or reversed '+r.id);
  }
  prior=p;
 }
}
assert.deepEqual(checked.map(String).sort(),['1','2','3','4','78','79','N3']);
`)(assert);

// TM55 and the northbound coach have separate lanes south of the
// Botev fan. Keep the actual lane protected while the tram passes.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:q2hjsg');
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
const e=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===6.12&&q.node.y===42.5);
const half=VehicleGeometry.size(b.kind).l,line=e.s-half-.045;
Object.assign(b,{s:line,wait:0,bay:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const obstacle=Drivers.placeBus({...b,s:e.s+.2});
Drivers.__tickOfflineBus(.05,{nearPeds:()=>[],networkTrams:[{x:obstacle.x,y:obstacle.y,dx:1,dy:0}]});
assert.equal(b.waitReason,'rail-crossing');
assert(Math.abs(b.s-line)<1e-8);
let parallel=false;
for(let i=0;i<240;i++){
 Trams.update(.05);
 if(i<187)continue;
 const R={g:{vt:i*.05},nearPeds:()=>[],networkTrams:Trams.list()};
 Drivers.__tickOfflineBus(.05,R);
 const p=Drivers.placeBus(b);
 for(const q of R.networkTrams){
  if(Math.hypot(q.x-p.x,q.y-p.y)>1.6)continue;
  if(q.id==='tram:sim:TM55:1:2')parallel=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06));
 }
 if(b.s>e.s+half+.22)break;
}
assert(parallel&&b.s>e.s+half+.22,'N4 blocked by parallel rail traffic');
`)(assert);

// Rakovski. Sweep all intersecting service directions past both waiting
// queues, including the curved rail beyond the source segment boundary.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const approaches=graph.edges.filter(e=>e.b.x===38.14&&e.b.y===55.04);
assert.equal(approaches.length,2);
const waiting=[];
for(const e of approaches)for(const kind of ['semi','van','police','hatch']){
 const next=e.b.out.find(q=>q.b!==e.a);
 const off=graph.laneOffset(e,0,kind).off;
 const s=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const pose=Drivers.place({e,next,kind,s,off,lane:0});
 assert(VehicleGeometry.roadClear(kind,pose.x,pose.y,pose.ang));
 waiting.push({kind,pose});
}
let samples=0;
for(const r of Trams.routes)for(const path of r.paths){
 for(let s=0;s<path.len;s+=.02){
  const center=Trams.__pointAt(path,s);
  if(Math.hypot(center.x-38.14,center.y-55.04)>2.5)continue;
  for(const d of [-1,1]){
   const p=Trams.__pointAt(path,s,d);
   p.ang=Math.atan2(p.dy,p.dx);
   for(const q of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap(q.kind,q.pose,'tram',p,.025),'Rakovski queue obstructs '+r.id);
   samples++;
  }
 }
}
assert(samples>4000);
`)(assert);

// Seed 0 at 143 seconds. The van gets green just before TM40 leaves
// the platform and would otherwise brake halfway across the track.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const e=graph.edges.find(e=>e.sourceWayId==='690979046'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='953080099');
const kind='van',body=VehicleGeometry.size(kind).l;
const remain=graph.entryStopLine(e,next,body);
const van={e,next,kind,lane:0,off:graph.laneOffset(e,0,kind).off,s:e.len-remain};
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const tram={source:'sim',x:38.99364,y:55.66243,dx:-.66091,dy:-.75046,speed:.426,stopped:true};
const canEnter=dwellRemaining=>Drivers.__reserveVehicleCrossing(van,e.b,remain,body,
 {networkTrams:[{...tram,dwellRemaining}],nearPeds:()=>[]});
assert(!canEnter(.2),'van entered ahead of a departing tram');
assert(canEnter(8),'stationary tram blocked the entire signal window');
`)(assert);

// Maria Luiza. Include the upstream join and every tram passing the
// waiting queue, in both directions and across the transverse tracks.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(q=>q.sourceWayId===String(id));
const e=edge(671108374),prev=edge(311177017),next=edge(362916614);
const rails=[];
for(const r of Trams.routes)for(const path of r.paths)for(let s=0;s<path.len;s+=.04){
 const p=Trams.__pointAt(path,s);
 if(Math.hypot(p.x-30,p.y-17.5)>3)continue;
 for(const d of [1,-1]){
  const q=Trams.__pointAt(path,s,d);
  rails.push({...q,ang:Math.atan2(q.dy,q.dx),id:r.id});
 }
}
assert(rails.length>1000);
for(const kind of ['semi','hatch','van']){
 const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
 const stop=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 for(let i=0;i<=Math.ceil(stop/.025);i++){
  const s=Math.min(stop,i*.025);
  const p=Drivers.place({e,prev,prevOff,next,kind,lane:0,off,s});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of rails)if(Math.abs(p.y-q.y)<1.1)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01),'Maria Luiza contact '+[q.id,s,kind]);
 }
}
`)(assert);

// A northbound TM24 must brake behind a stopped hatch on Smirnenski.
// Use the measured rail tangent and the production lane placement.
new Function('assert',prefix+code+`
Drivers.build();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:96399109:segment:0:forward');
const car={id:'leader',kind:'hatch',e,s:(86.2144-e.a.y-laneOffset(e,0).off*e.dx)/e.dy,lane:0,...laneOffset(e,0)};
const p=Drivers.place(car);
Drivers.__moveIndexedVehicle(car,car.kind,p);
const ang=-1.7480217117446182,tram={};
const at=s=>({x:57.244279+s*Math.cos(ang),y:86.280401+s*Math.sin(ang),ang});
let s=-1;
for(let i=0;i<60;i++){
 const room=Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram);
 s+=room;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',at(s),car.kind,p,.06));
 if(!room)break;
}
assert(s>-.99&&s<0);
assert.equal(tram.yieldingTo,car.id);
assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram),0);
Drivers.__moveIndexedVehicle(car,car.kind,Drivers.place({...car,s:car.s+.4}));
assert.equal(Drivers.tramCrossingRoom(at(s),.02,d=>at(s+d),tram),.02);
`)(assert);

// The quality workflow runs this suite explicitly; retain the standalone
// northern rail geometry and arrival-order regression in that gate.
require('./test-tram-northern-crossing');

require('./test-short-rail-link');
require('./test-pirotska-departure');
require('./test-dondukov-tram-turn');
require('./test-veslets-bend');
require('./test-tram-connector-clearance');
// Cars waiting between the Botev signals can still span the northbound
// rail. Replay the TM33 tangent at the observed hatchback and taxi queue.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const prev=find(668557311),e=find(672999662),next=find(672925847);
const ang=-1.3535586776534867;
const at=d=>({x:7.7772291790680255+d*Math.cos(ang),y:22.34847188258976+d*Math.sin(ang),ang});
for(const kind of ['hatch','taxi','police','sedan','van','semi']){
 const lane=0,body=VehicleGeometry.size(kind).l;
 const c={id:'median-'+kind,kind,e,next,prev,lane,s:e.len-g.entryStopLine(e,next,body),
   off:g.laneOffset(e,lane,kind).off,prevOff:g.laneOffset(prev,lane,kind).off,distance:0};
 assert(c.s>=0&&c.s<body+.22);
 Drivers.fleet.splice(0,Infinity,c);
 Drivers.__indexVehicles();
 const tram={},remaining=body+.22-c.s;
 assert(Drivers.__claimJunction(c,e.a,remaining));
 const p=Drivers.place(c);
 assert(VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',at(.6)),kind+' fixture misses track');
 let d=-1;
 for(let i=0;i<100;i++){
   const step=Drivers.tramCrossingRoom(at(d),.02,u=>at(d+u),tram);
   d+=step;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',at(d),.06),kind+' blocked by tram');
   if(step<.02)break;
 }
 assert.equal(tram.yieldingTo,c.id);
 assert.equal(Drivers.tramCrossingRoom(at(d),.02,u=>at(d+u)),0);
 assert(Drivers.__junctionHeld(c,e.a));
 c.distance+=1;
 Object.assign(c,{prev:e,e:next,next:next.b.out[0],s:next.len-.01,prevOff:c.off,off:g.laneOffset(next,lane,kind).off});
 Drivers.__indexVehicles();
 assert.equal(Drivers.tramCrossingRoom(at(d),.02,u=>at(d+u)),.02);
 assert(!Drivers.__junctionHeld(c,e.a));
}
`)(assert);
// Eastbound Todor Aleksandrov. The rear remains on the northbound
// track after the front has entered the boulevard (calendar seed 42).
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const prev=find(671910669),e=find(300225753),next=find(672974537);
const heads=Drivers.signals.filter(s=>s.x===7.37&&s.y===21.93||s.x===7.92&&s.y===21.69).flatMap(s=>s.heads);
assert.equal(heads.length,4);
for(const h of heads)assert(!StreetGeometry.carriageway(h.x,h.y,.045),'Botev pole on crossing road');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM51:reverse');
Trams.__fleet().splice(0,Infinity,tram);
Drivers.buses.length=0;
const R={g:{vt:69.05},nearPeds:()=>[],networkTrams:[]};
for(const kind of ['sedan','semi','hatch','taxi','police','van']){
 const c=Drivers.fleet[0],body=VehicleGeometry.size(kind).l;
 Drivers.fleet.splice(0,Infinity,c);
 Object.assign(c,{kind,e,next,prev,lane:0,s:body-.055,off:g.laneOffset(e,0,kind).off,
   prevOff:g.laneOffset(prev,0,kind).off,distance:0,v:.51,speed:.51,chosen:true});
 Object.assign(tram,{s:9.197,dir:-1,speed:.42,dwell:0,parked:false});
 Drivers.__indexVehicles();
 assert(Drivers.__claimJunction(c,e.a,body+.22-c.s));
 let yielded=false;
 for(let i=0;i<100;i++){
   Trams.update(.05);
   R.networkTrams=Trams.list();
   const t=R.networkTrams[0];
   yielded||=t.yieldingTo===c.id;
   const check=()=>assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',
     {...t,ang:Math.atan2(t.dy,t.dx)},.006),kind+' struck by TM51 at step '+i);
   check();
   R.g.vt+=.05;
   Drivers.update(.05,R);
   check();
 }
 assert(yielded,kind+' did not exercise the rail crossing');
 assert(!Drivers.__junctionHeld(c,e.a)&&c.s>2&&tram.s<7.5,kind+' failed to clear');
}
`)(assert);

// Calendar seed 42. A van queues ahead of TM55 on a bend. A trailer
// occupies the short Pencho Slaveykov median across TM30's path.
for(const median of [false,true])new Function('assert','median',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const prev=edge(median?280653323:589505827),e=edge(median?280653325:511717872),next=edge(median?677152153:505244612);
const fleet=Trams.__fleet(),tr=fleet.find(t=>t.id===(median?'tram:sim:TM30:0:0':'tram:sim:TM55:0:0'));
fleet.splice(0,Infinity,tr);
let best=Infinity;
for(const d of [-1,1])for(let s=0;s<tr.path.len;s+=.005){
 const p=Trams.__pointAt(tr.path,s,d);
 const dist=Math.hypot(p.x-(median?4.97784:24.55601),p.y-(median?92.2723:30.21697));
 if(p.dy*d*(median?-1:1)>.6&&dist<best){best=dist;tr.s=s;tr.dir=d;}
}
assert(best<.01,tr.id+' missing track');
Object.assign(tr,{s:tr.s-tr.dir*.8,dwell:0,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1); Drivers.buses.length=0;
const kind=median?'semi':'van',body=VehicleGeometry.size(kind).l;
const line=g.entryStopLine(e,next,body);
Object.assign(c,{kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,v:median ? .714 : .597,s:e.len-line,speed:0,
 prev,prevOff:g.laneOffset(prev,0,kind).off,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
Drivers.__indexVehicles();
if(median)assert(Drivers.__claimJunction(c,e.a,body+.22-c.s));
const R={g:{vt:median?264.9:160.9},networkTrams:[],nearPeds:()=>[]};

const start=tr.s;
let yielded=false,entered=false;
for(let i=0;i<250;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams.find(q=>q.id===tr.id);
 const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',pose,.01),
   [tr.id,kind,'overlap',i]);
 if(t.yieldingTo===c.id&&t.clearanceBlocked)yielded=true;
 if(c.e===next)entered=true;
}
assert(yielded&&entered&&tr.dir*(tr.s-start)>2,[tr.id,kind,'failed to yield and clear']);
`)(assert,median);

// An opposing TM55 rounds the bend after the route has been chosen.
// The driver must wait before entering the shared lane and resume.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const e=g.edges.find(e=>e.sourceWayId==='415759689'&&e.sourceSegment===2),prev=null,next=e.b.out.find(q=>q.sourceWayId==='1166075032');
const tr=fleet.find(t=>t.id==='tram:sim:TM55:1:0');
fleet.splice(0,Infinity,tr);
let best=Infinity;
for(const d of [-1,1])for(let s=0;s<tr.path.len;s+=.02){
 const p=Trams.__pointAt(tr.path,s,d);
 const dist=Math.hypot(p.x-12.27098,p.y-74.64386);
 if(p.dx*d<-.65&&dist<best){best=dist;tr.s=s;tr.dir=d;}
}
if(best>.02)throw Error('TM55 path');
Object.assign(tr,{s:tr.s-tr.dir*1.04,dwell:0,speed:.426,parked:false});
const c=Drivers.fleet[0]; Drivers.fleet.splice(1); Drivers.buses.length=0;
const kind='police';
Object.assign(c,{kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,v:.57,s:e.len-.85,speed:.57,prev,parking:null,chosen:true,routeEdges:[next],junctions:new Set(),distance:0});
Drivers.__indexVehicles();
const R={g:{vt:92.8},networkTrams:[],nearPeds:()=>[]};
let waited=false;
for(let i=0;i<320;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams.find(q=>q.id===tr.id);
 assert(t);
 const pose={x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)};
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',pose,.01),'TM55 contact '+i);
 if(c.e===e&&c.waitReason==='tram')waited=true;
 if(c.e!==e&&c.e.sourceWayId!=='1166075032')break;
}
assert(waited&&c.e!==e&&c.e.sourceWayId!=='1166075032','Police car failed to yield to TM55 and clear both links');
`)(assert);
// A driver turning left in either direction can reach the far signal after green expires.
// Verify the holding point on all bodies, including the shortest car.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));

const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM22:1:0');
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
Object.assign(tram,{s:tram.path.stops.find(q=>Math.abs(q.s-34.16)<.01).s,dir:1,bodySign:1,dwell:1.6,speed:.426,parked:false});
Trams.update(0);
const R={g:{vt:0},nearPeds:()=>[],networkTrams:Trams.list()};
for(const [approach,link,turn,out,straight,early,late] of [
 [96644678,258888784,546579788,673170247,546579783,5,10],
 [673181475,1289683093,258888366,651603537,541620980,13,18]
]){
 const e=find(approach),arm=find(link),median=find(turn),exit=find(out),through=find(straight);
 assert(e.b===arm.a&&arm.b===median.a&&median.b===exit.a&&arm.b===through.a);
 for(const kind of ['hatch','taxi','van','police','semi','sedan']){
  const dim=VehicleGeometry.size(kind);
  for(let lane=0;lane<median.lanes;lane++){
   const s=median.len-g.entryStopLine(median,exit,dim.l);
   const p=Drivers.place({e:median,prev:arm,prevOff:g.laneOffset(arm,0,kind).off,
    off:g.laneOffset(median,lane,kind).off,next:exit,lane,s,kind});
   assert(RailGeometry.nearest(p.x,p.y).d<dim.l+VehicleGeometry.size('tram').w);
  }
  const remain=g.entryStopLine(e,arm,dim.l);
  const c={kind,e,next:arm,routeEdges:[arm,median,exit],s:e.len-remain,off:g.laneOffset(e,0,kind).off,lane:0,v:.56};
  const reserve=t=>{R.g.vt=t;assert(Drivers.phase(e.b.signal,e.dx,e.dy,t).green);
   return Drivers.__reserveVehicleCrossing(c,e.b,remain,dim.l,R);};
  assert(!reserve(late),'late turn would leave '+kind+' on the tracks');
  assert(!Drivers.__junctionHeld(c,e.b));
  c.routeEdges=[arm,through];
  assert(reserve(late),'unaffected through movement');
  Drivers.__releaseJunction(c);
  c.routeEdges=[arm,median,exit];
  assert(reserve(early),'left turn available early in green');
  Drivers.__releaseJunction(c);
 }
}
`)(assert);
