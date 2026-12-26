'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const R={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
for(const id of ['94:shape:1by35eu','200:shape:1g180tn']){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 assert(r&&!r.returnPath);
 const events=Drivers.__busJunctionEvents(r);
 const i=events.findIndex(q=>q.node.x===50.97&&q.node.y===70.1);
 const first=events[i],corner=events[i+1];
 assert(corner&&corner.node.x===51.57&&corner.node.y===69.13,'missing clipped turn '+id);
 assert(r.len-corner.s<.5);
 const body=VehicleGeometry.size(r.kind).l;
 const bus={id,kind:r.kind,r,s:first.s-body-.045,dir:1,v:.45,bay:0,distance:0,servicePath:r,wait:0};
 Drivers.buses.push(bus);Drivers.__indexVehicles();
 const enter=()=>Drivers.__reserveBusApproach(bus,events,i,body,R,0);
 const owner={distance:0};
 assert(Drivers.__claimJunction(owner,corner.node,1));
 assert(!enter(),'entered with occupied terminal corner');
 assert(!Drivers.__junctionHeld(bus,first.node),'partial reservation leaked');
 Drivers.__releaseJunction(owner);
 const onTrack=Drivers.placeBus({...bus,s:first.s+.37});
 R.networkTrams=[{source:'sim',x:onTrack.x,y:onTrack.y,dx:-onTrack.uy,dy:onTrack.ux}];
 assert(!enter(),'entered across occupied track');
 R.networkTrams=[];
 assert(enter(),'coach failed to reserve clear terminal');
 assert(Drivers.__junctionHeld(bus,first.node)&&Drivers.__junctionHeld(bus,corner.node));
 bus.distance=r.len-bus.s;bus.s=r.len;
 assert(Drivers.__junctionHeld(bus,corner.node),'terminal released before rear clearance');
 Drivers.__releaseJunction(bus);Drivers.buses.length=0;Drivers.__indexVehicles();
}
`)(assert);
// The oldest queue at the rail terminal may have a van at its head.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const {edges,laneOffset}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const c=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw');
Drivers.fleet.splice(1);Drivers.buses.splice(0,Drivers.buses.length,bus);
Object.assign(c,{kind:'van',e,next:link,s:e.len-.505,v:.65,speed:0,lane:0,off:laneOffset(e,0,'van').off,
 chosen:true,prev:null,routeEdges:[link,exit],goal:exit.b,stuck:19});
const events=Drivers.__busJunctionEvents(bus.r),i=events.findIndex(q=>q.node.x===50.97&&q.node.y===70.1);
Object.assign(bus,{s:events[i].s-.385,wait:0,bay:0,stopProfileSpeed:bus.v});
const lead=Drivers.place(c);
const behind={id:'follower',kind:'bus',source:'live',waitReason:'queue'};
const position={x:lead.x-e.dx*.68,y:lead.y-e.dy*.68,ang:Math.atan2(e.dy,e.dx)};
Drivers.__indexVehicles();
Drivers.__moveIndexedVehicle(behind,'bus',position);
const R={g:{vt:175.6},networkTrams:[],nearPeds:()=>[]};
assert(!Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6));
assert.equal(bus.approachBlock,'yield');
assert(!Drivers.__junctionHeld(bus,e.b));
// The rear coach can be two car lengths away. An adjacent
// queue at the same distance must not change this approach.
const far={...position,x:lead.x-e.dx*2,y:lead.y-e.dy*2};
Drivers.__moveIndexedVehicle(behind,'bus',far);
assert(!Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6));
assert.equal(bus.approachBlock,'yield');
Drivers.__moveIndexedVehicle(behind,'bus',{...far,x:far.x-e.dy*.7,y:far.y+e.dx*.7});
assert(Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6),'adjacent queue claimed priority');
Drivers.__releaseJunction(bus);
Drivers.__moveIndexedVehicle(behind,'bus',position);
behind.waitReason=null;
assert(Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6),'empty lane retained priority');
Drivers.__releaseJunction(bus);
behind.waitReason='queue';bus.terminalSince-=16;
assert(Drivers.__reserveBusApproach(bus,events,i,.34,R,175.6),'courtesy hold exceeded a cycle');
`)(assert);
// TM24 departs while the truck would still be crossing.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='43699756');
const next=e.b.out.find(q=>q.sourceWayId==='1510873261');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM24:1:0');
Trams.__fleet().splice(0,Infinity,tram);
let min=Infinity,at;
for(let s=0;s<tram.path.len;s+=.005){
 const p=Trams.__pointAt(tram.path,s,-1),d=Math.hypot(p.x-52.03,p.y-70.67);
 if(d<min){min=d;at=s;}
}
assert(min<.01);
Object.assign(tram,{s:at,dir:-1,dwell:1,speed:.426,parked:false});
const kind='semi',s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e,next,s,chosen:true,prev:null,v:.622,speed:0,lane:0,off:g.laneOffset(e,0,kind).off,
 distance:0,stuck:0,junctions:new Set(),routeEdges:[next],parking:null});
Drivers.__indexVehicles();
const R={g:{vt:175},networkTrams:Trams.list(),nearPeds:()=>[]};
assert(Drivers.phase(e.b.signal,e.dx,e.dy,R.g.vt).green);
assert(R.networkTrams[0].stopped);
Drivers.update(.05,R);
assert.equal(c.s,s,'truck entered ahead of a departing tram');
assert.equal(c.waitReason,'tram');
assert(!Drivers.__junctionHeld(c,e.b));
tram.dwell=15;R.networkTrams=Trams.list();
Drivers.update(.05,R);
assert(c.s>s,'truck failed to use a clear departure window');
`)(assert);
// The terminal signal has no room for a second trailer. A missed
// cycle with a queued service requests a gap for the next green.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const kind='semi',body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,link,body);
const c={kind,id:'lead',e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-remain,v:.65,speed:0,distance:0,stuck:16,junctions:new Set()};
Drivers.__indexVehicles();
const p=Drivers.place(c),bus={id:'follower',waitReason:'queue'};
const t=Array.from({length:64},(_,i)=>i*.25).find(t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).red&&
 Drivers.phase(link.b.signal,link.dx,link.dy,t+4).green&&!Drivers.phase(link.b.signal,link.dx,link.dy,t+3).green);
const pose=s=>({x:50.27367556+.656*s,y:69.1615337+.754*s,ang:Math.atan2(.754,.656)});
const tram={...pose(-1.5),dx:.656,dy:.754,source:'sim',speed:.402};
const scene={networkTrams:[tram],nearPeds:()=>[],g:{vt:t}};
const request=()=>assert(Drivers.__shortRoom(c,remain,body,t,scene,Infinity,.05)<1e-6);
const approach=()=>{
 for(let s=-1.5;s<0;s+=.02)
  if(!Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+d),tram))return s;
 return null;
};
request();assert.equal(approach(),null);
Drivers.__moveIndexedVehicle(bus,'bus',{x:p.x-e.dx*1.35,y:p.y-e.dy*1.35,ang:Math.atan2(e.dy,e.dx)});
c.stuck=15;request();assert.equal(approach(),null);
c.stuck=16;request();assert.equal(approach(),null,'a lone trailer claimed a gap');
const second={kind:'semi',next:e,waitReason:'queue'};
Drivers.__moveIndexedVehicle(second,'semi',{x:p.x-e.dx*.68,y:p.y-e.dy*.68,ang:Math.atan2(e.dy,e.dx)});
request();assert(approach()!==null);
assert.equal(tram.yieldingTo,c.id);
assert.equal(Drivers.tramCrossingRoom(pose(0),.02,d=>pose(d),tram),.02);
assert(!Drivers.__junctionHeld(c,e.b)&&!Drivers.__junctionHeld(c,link.b));
Drivers.__tickOfflineBus(.05,scene);
assert.equal(approach(),null,"removed actor retained a rail gap");
`)(assert);
// Route 94 starts clear of the trailer sweep but crosses it as it
// departs. Neither signal-link endpoint owns the terminal reservation.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const link=e.b.out.find(q=>q.sourceWayId==='1510873262'),exit=link.b.out[0];
const kind='semi',body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,link,body);
const c={kind,id:'lead',e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-remain,v:.65,speed:0,distance:0,stuck:13,junctions:new Set()};
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:2yp6hu');
const b={r,kind:r.kind,s:0,dir:1,bay:0,distance:0};
const m=Drivers.__vehicleMovement({...c,e:link,next:exit,prev:e,prevOff:c.off,
 off:g.laneOffset(link,0,kind).off,s:0},link.b);
const hits=s=>m.terminalSweep.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,Drivers.placeBus({...b,s}),.02));
assert(!hits(0)&&hits(.3),'coach departure no longer crosses the turn');
const terminal=g.edges.find(a=>a.b.x===50.97&&a.b.y===70.1).b;
const room=()=>Drivers.__shortRoom(c,remain,body,274.1,{networkTrams:[],nearPeds:()=>[]},Infinity,.05);
assert(Drivers.phase(link.b.signal,link.dx,link.dy,274.1).green);
assert(Drivers.__claimJunction(b,terminal,1));
assert(room()<1e-6,'entered across coach departure');
assert(!Drivers.__junctionHeld(c,e.b)&&!Drivers.__junctionHeld(c,link.b));
Drivers.__releaseJunction(b);
assert(room()>0.01,'clear green still blocked');
assert(Drivers.__junctionHeld(c,e.b)&&Drivers.__junctionHeld(c,link.b));
`)(assert);
