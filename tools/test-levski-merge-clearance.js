'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const kinds=['hatch','sedan','van','semi','taxi','police'];
const byKind=(e,lane,kind)=>g.laneOffset(e,lane,kind);
const edges=(ids)=>ids.map(id=>{const e=find('osm:'+id+':forward');assert(e,id);return e;});
const [lev,turn,outA,outB]=edges(['19790306:segment:2','1289683093:segment:0','541620980:segment:0','258888366:segment:0']);
assert(turn.b===lev.b&&lev.b===outA.a&&turn.b===outB.a);
function samples(e,exits){
 const rows=[];
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  const lane=byKind(e,l,kind);
  for(const next of exits){
   if(!g.legalTurn(e,next,kind))continue;
   const after=byKind(next,lane.idx,kind);
   const prevs=[null,...e.a.incoming.filter(p=>g.legalTurn(p,e,kind))];
   for(const prev of prevs){
    const prevOff=prev&&byKind(prev,lane.idx,kind).off;
    for(let i=0;i<=Math.ceil(Math.min(e.len,1.3)/.025);i++){
     const s=Math.max(0,e.len-i*.025);
     rows.push({kind,p:Drivers.place({kind,e,next,s,off:lane.off,lane:lane.idx,prev,prevOff})});
    }
   }
   for(let i=0;i<=Math.ceil(Math.min(next.len,.85)/.025);i++){
    const s=Math.min(next.len,i*.025);
    rows.push({kind,p:Drivers.place({kind,e:next,s,off:after.off,lane:after.idx,prev:e,prevOff:lane.off})});
   }
  }
 }
 return rows;
}
const moving=samples(turn,[outA,outB]);
const oldVan=Drivers.place({kind:'van',e:lev,next:outA,s:5.845388888746227,off:byKind(lev,0,'van').off,lane:0});
assert(moving.some(q=>q.kind==='semi'&&VehicleGeometry.vehicleFootprintsOverlap('van',oldVan,'semi',q.p)),'historical collision not reproduced');
let checks=0,waiting=0;
for(const kind of kinds)for(let l=0;l<lev.lanes;l++){
 const body=VehicleGeometry.size(kind).l,lane=byKind(lev,l,kind);
 for(const next of lev.b.out){
  if(!g.legalTurn(lev,next,kind))continue;
  const line=g.entryStopLine(lev,next,body);
  assert.equal(line,body+.66,'incorrect Levski setback');
  const pose=Drivers.place({kind,e:lev,next,s:lev.len-line,off:lane.off,lane:lane.idx});
  assert(VehicleGeometry.roadClear(kind,pose.x,pose.y,pose.ang),'waiting vehicle outside road');
  for(const q of moving){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,pose,q.kind,q.p,.025),'Levski swept overlap '+kind+' '+l+' '+next.id);
   checks++;
  }
  waiting++;
 }
}
assert(waiting>=18&&checks>14000);
console.log('Levski swept stop-line clearance passed',{checks,waiting,moving:moving.length});
`)(assert);

// A taxi at the next line fits beyond the terminal but inside the coach following gap.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:2yp6hu').returnPath;
const events=Drivers.__busJunctionEvents(r),i=events.findIndex(a=>a.node.x===50.97&&a.node.y===70.1&&a.s>60),ev=events[i];
const b={r,kind:'bus',s:ev.s-.85,distance:0,dir:1,v:.4,bay:0};
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:1510873265:segment:1:forward');
const c={kind:'taxi',e,next:e.b.out.find(e=>e.sourceWayId==='524238720'),prev:g.edges.find(e=>e.id==='osm:1510873265:segment:0:forward'),lane:0,s:.25698180143463745,off:-.13,prevOff:-.13,waitReason:null};
Drivers.fleet.splice(0,Infinity,c);
Drivers.buses.splice(0,Infinity,b);
Drivers.__indexVehicles();
const enter=()=>Drivers.__reserveBusApproach(b,events,i,VehicleGeometry.size(b.kind).l,null,0);
assert(!enter(),'bus 94 must wait for the taxi before claiming the terminal approach');
assert.equal(b.approachBlock,'downstream');
assert(!Drivers.__junctionHeld(b,ev.node));
assert(Drivers.__claimJunction(c,e.b,1,Drivers.__vehicleMovement(c,e.b)),'taxi must be free to leave');
Drivers.__releaseJunction(c);
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert(enter(),'service must resume when the leader clears');
assert(Drivers.__junctionHeld(b,ev.node));
const ang=-2.2858880057566493;
const at=s=>({x:51.73537123697176+s*Math.cos(ang),y:70.3261580973401+s*Math.sin(ang),ang});
const room=()=>Drivers.tramCrossingRoom(at(-1.5),1.5,d=>at(d-1.5));
assert(room()<1.5,'TM58 must stop before the terminal while the coach holds the crossing');
Drivers.__releaseJunction(b);
Drivers.buses.length=0;Drivers.__indexVehicles();
assert.equal(room(),1.5,'TM58 must be able to resume');
`)(assert);
// Route 94 changes paths on the TM58 crossing. A tram arriving after
// the layover must wait until the bus's rear clears the track.
new Function('assert',prefix+code.replace('__busRoutes:', 'startPendingReturn,returnPoseAvailable,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:2yp6hu');
const b=Drivers.buses.find(b=>b.r===r);
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const back=r.returnPath;
const event=Drivers.__busJunctionEvents(back).find(e=>e.node.x===50.97&&e.node.y===70.1&&e.s>60);
Object.assign(b,{r:back,s:event.s-.85,distance:0,dir:1,v:.4,bay:0});
const m=Drivers.__vehicleMovement(b,event.node,event);
assert(m.railTurn);
assert(Drivers.__claimJunction(b,event.node,.85+VehicleGeometry.size(b.kind).l+.22,m));
b.distance=back.len-b.s;
b.s=back.len;
b.pendingReturn=r;
assert(Drivers.returnPoseAvailable(b,null));
Drivers.startPendingReturn(b);
assert.equal(b.r,r);
const ang=-2.2858880057566493;
const at=s=>({x:51.73537123697176+s*Math.cos(ang),y:70.3261580973401+s*Math.sin(ang),ang});
const room=()=>Drivers.tramCrossingRoom(at(-1.5),1.5,d=>at(d-1.5));
const start=b.distance;
b.s=.361253433568466;b.distance=start+b.s;
assert(Drivers.__junctionHeld(b,event.node));
assert(room()<1.5);
// Sweep both tracks at the clearance boundary. A release at
// .56 tiles on departure still leaves the rear within the .06 margin.
const path=Trams.routes.find(r=>r.id==='TM58').paths[1];
const poses=[];
for(const dir of [-1,1])for(let i=0;i<path.len*100;i++){
 const q=Trams.__pointAt(path,i*.01,dir);
 if(Math.hypot(q.x-51.61,q.y-70.18)<2)poses.push({...q,ang:Math.atan2(q.dy,q.dx)});
}
function touches(s){
 const p=Drivers.placeBus({...b,s});
 return poses.some(q=>VehicleGeometry.vehicleFootprintsOverlap('bus',p,'tram',q,.06));
}
assert(touches(.56));
for(let i=56;i<=80;i++){
 b.s=i/100;b.distance=start+b.s;
 if(touches(b.s))assert(Drivers.__junctionHeld(b,event.node));
 else if(!Drivers.__junctionHeld(b,event.node))assert.equal(room(),1.5);
}
assert(!Drivers.__junctionHeld(b,event.node));
assert.equal(room(),1.5);
`)(assert);

// Wait at the Levski signal before the four-link terminal approach.
for(const [kind,age] of [['semi',44],['semi',27],['van',27],['van',0]])new Function('assert','kind','age',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='1510873265'&&e.sourceSegment===0);
const before=a.a.incoming[0],link=a.b.out[0],opp=link.b.incoming.find(e=>e!==link);
const out=opp.b.out.find(e=>e.sourceWayId==='1510873262'),exit=out.b.out[0];
const [truck,other]=Drivers.fleet;
Drivers.fleet.splice(2);
function stage(c,e,route,s,speed,stuck){
 const type=c===truck?'semi':kind;
 Object.assign(c,{kind:type,e,next:route[0],routeEdges:route.slice(),goal:route.at(-1).b,
 lane:0,off:g.laneOffset(e,0,type).off,chosen:true,prev:null,v:.65,speed,stuck,s,distance:0,parking:null});
}
stage(truck,opp,[out,exit],opp.len-g.entryStopLine(opp,out,VehicleGeometry.size('semi').l),0,age);
const start=g.edges.find(e=>e.sourceWayId==='43699756'),first=start.b.out[0];
const stop=start.len-g.entryStopLine(start,first,VehicleGeometry.size(kind).l);
stage(other,start,[first,before,a,link,opp.twin],stop,0,0);
Drivers.__indexVehicles();
let waited=false,passed=false,departed=false;
for(let i=0;i<200;i++){
 Drivers.update(.05,{g:{vt:415.0+i*.05},nearPeds:()=>[],networkTrams:[]});
 const p=Drivers.place(truck),q=Drivers.place(other);
 if(other.waitReason==='junction'&&other.e===start){
  assert.equal(other.s,stop);
  assert(!Drivers.__junctionHeld(other,start.b));
  waited=true;
 }
 if(!departed&&other.s>stop){
  assert(!Drivers.phase(start.b.signal,start.dx,start.dy,415+i*.05).red);
  departed=true;
 }
 if(truck.e===out)passed=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,kind,q,.015),'contact at '+i);
}
assert(waited&&passed&&departed);
assert.equal(other.e.id,opp.twin.id);
`)(assert,kind,age);
// Sweep the two services past a queued taxi on the curved feeder.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:1510873265:segment:1:forward');
const prev=e.a.incoming[0],kind='taxi',lane=0;
for(const next of e.b.out){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 assert(s>0&&s<e.len);
 const p=Drivers.place({kind,e,next,prev,lane,s,off:g.laneOffset(e,lane,kind).off,
   prevOff:g.laneOffset(prev,lane,kind).off});
 for(const [id,center,vehicle] of [['8:shape:u4q8bw',61.977,'trolleybus'],['94:shape:2yp6hu',25.4,'bus']]){
  const route=Drivers.__busRoutes().find(r=>r.id===id);
  const r=vehicle==='bus'?route.returnPath:route;
  for(let i=-60;i<=60;i++){
   const q=Drivers.placeBus({r,kind:vehicle,dir:1,s:center+i*.01,bay:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,vehicle,q),id+' swept the waiting taxi at '+i);
  }
 }
}
`)(assert);

// Route 94 has missed a cycle and can clear the second light. A
// trailer entering the final bend now would block the coach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='1510873265'&&e.sourceSegment===0);
const before=a.a.incoming[0],link=a.b.out[0],opp=link.b.incoming.find(e=>e!==link);
const start=g.edges.find(e=>e.sourceWayId==='43699756'),first=start.b.out[0];
const stop=start.len-g.entryStopLine(start,first,VehicleGeometry.size('semi').l);
const c=Drivers.fleet.find(c=>c.kind==='semi')||Drivers.fleet[0];
Object.assign(c,{kind:'semi',e:start,next:first,routeEdges:[first,before,a,link,opp.twin],goal:opp.twin.b,
 lane:0,off:g.laneOffset(start,0,'semi').off,chosen:true,prev:null,v:.5253,speed:0,stuck:23.95,s:stop,distance:0,parking:null});
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:2yp6hu').returnPath;
const b=Drivers.buses.find(b=>b.r.returnPath===r)||Drivers.buses[0];
const events=Drivers.__busJunctionEvents(r),ev=events.find(q=>q.node===link.b&&q.s<30);
Object.assign(b,{r,kind:'bus',dir:1,v:.375,s:24.71249450546932,bay:0,distance:0,stop:1,dwell:0,
 windowEntry:ev,windowSince:-17,waitReason:'signal-window',junctions:new Set()});
Drivers.fleet.splice(0,Infinity,c);Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
assert(ev);
let yielded=false,cleared=false;
for(let i=0;i<500;i++){
 Drivers.update(.05,{g:{vt:142.7+i*.05},nearPeds:()=>[],networkTrams:[]});
 const hit=VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(c),'bus',Drivers.placeBus(b),.01);
 assert(!hit,'Levski route 94 contact at '+i);
 if(c.e===start&&c.waitReason==='junction'&&b.s>ev.s)yielded=true;
 if(c.e===opp.twin)cleared=true;
}
assert(yielded&&cleared&&b.s>ev.s+2,'service and trailer must both clear');
`)(assert);
// A van and an opposing trailer cannot share the last curved link.
// Check both orders of arrival, including release after the turn.
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__yield:yieldAtTerminal,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const e=find('osm:524238720:segment:0:reverse'),link=e.b.out.find(q=>q.sourceWayId==='1510873262');
const exit=link.b.out[0];
for(const kind of ['police','van','semi','sedan','taxi','hatch']){
const body=VehicleGeometry.size(kind).l,d=g.entryStopLine(e,link,body);
const turning={kind,e,next:link,routeEdges:[link,exit],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-d,v:.6,speed:0,distance:0,stuck:0,junctions:new Set()};
const start=find('osm:43699756:segment:0:forward'),truck={kind:'semi',e:start,next:start.b.out[0],s:0,v:.65,stuck:0};
const green=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green;
const t=Array.from({length:64},(_,i)=>i*.25).find(t=>green(t)&&green(t+(d+link.len)/turning.v+.35));
const scene={networkTrams:[],nearPeds:()=>[],g:{vt:t}};
const enter=()=>Drivers.__shortRoom(turning,d,body,t,scene,Infinity,.05);
const arm=find('osm:1510873265:segment:1:forward');
for(const waiting of kind==='police'?['van']:kind!=='semi'?['semi']:['semi','police','taxi','van','sedan','hatch']){
const approaching={kind:waiting,e:arm,next:e.twin,s:.03,prev:arm.a.incoming[0],lane:0,
 off:g.laneOffset(arm,0,waiting).off,prevOff:g.laneOffset(arm.a.incoming[0],0,waiting).off};
Drivers.__moveIndexedVehicle(approaching,waiting,Drivers.place(approaching));
assert(enter()<1e-6&&turning.waitReason==='junction',kind+' failed to yield to '+waiting);
assert(!Drivers.__junctionHeld(turning,link.b));
Drivers.__indexVehicles();
}
assert.equal(enter(),Infinity);
assert(Drivers.__yield(truck,t),'trailer entered across a reserved '+kind+' turn');
Drivers.__releaseJunction(turning);
assert(!Drivers.__yield(truck,t));
}
`)(assert);

// A second trailer cannot inherit the first trailer's priority.
new Function('assert',prefix+code.replace('__busRoutes:', '__yield:yieldAtTerminal,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),start=g.edges.find(e=>e.sourceWayId==='43699756');
const route=[start.b.out[0]];
while(route.length<4)route.push(route.at(-1).b.out[0]);
const e=route.at(-1).b.incoming.find(a=>a!==route.at(-1));
const next=e.b.out.find(a=>a.sourceWayId==='1510873262');
route.push(e.twin);
const d=g.entryStopLine(e,next,VehicleGeometry.size('semi').l);
const truck={kind:'semi',e,next,lane:0,off:g.laneOffset(e,0,'semi').off,s:e.len-d,v:.55,stuck:0};
const van={kind:'van',e:start,next:route[0],routeEdges:route,lane:0,
 s:start.len-g.entryStopLine(start,route[0],VehicleGeometry.size('van').l),v:.6,stuck:8};
Drivers.__moveIndexedVehicle(truck,'semi',Drivers.place(truck));
const green=t=>Drivers.phase(next.b.signal,next.dx,next.dy,t).green;
const t=Array.from({length:64},(_,i)=>i*.25).find(t=>green(t)&&green(t+(d+next.len)/truck.v+.35));
assert(!Drivers.__yield(van,t));
truck.stuck=8;
assert(Drivers.__yield(van,t));
van.stuck=16;
assert(!Drivers.__yield(van,t));
`)(assert);

// A van stopped between the terminal and the next junction no longer
// holds the terminal reservation. Its tail still crosses the TM24 path.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:1510873265:segment:1:forward');
const van={kind:'van',id:'van',e,prev:e.a.incoming[0],next:e.b.out.find(q=>q.sourceWayId==='1510873262'),
 lane:0,s:.03,off:g.laneOffset(e,0,'van').off,prevOff:g.laneOffset(e.a.incoming[0],0,'van').off};
Drivers.fleet.splice(0,Infinity,van);
Drivers.__indexVehicles();
const ang=-2.285888046496929,tram={};
const at=d=>({x:51.677634586113044+(d-.4)*Math.cos(ang),y:70.25967187439213+(d-.4)*Math.sin(ang),ang});
const room=Drivers.tramCrossingRoom(at(0),.5,at,tram);
assert(room>0&&room<.4,'expected a safe approach before van tail, got '+room);
assert.equal(tram.yieldingTo,van.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',at(room),'van',Drivers.place(van),.005));
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(at(room),.5,d=>at(room+d),tram),.5);
`)(assert);
