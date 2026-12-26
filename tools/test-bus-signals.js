#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const {Game,Drivers,VehicleGeometry}=new Function(prefix+code+'\nreturn {Game,Drivers,VehicleGeometry};')();

const route=(points)=>{const cum=[0];for(let i=1;i<points.length;i++)cum.push(cum.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));return {pts:points,cum,len:cum.at(-1)};};
const right=route([[0,0],[1,0],[1,1]]),left=route([[0,0],[1,0],[1,-1]]),straight=route([[0,0],[1,0],[2,0]]),denseRight=route([[0,0],[.2,0],[.4,0],[.6,0],[.8,0],[1,0],[1,.2],[1,.4]]);
assert.equal(Drivers.__busTurnIntent({r:right,s:.5,dir:1}),1,'right turn intent missing');
assert.equal(Drivers.__busTurnIntent({r:left,s:.5,dir:1}),-1,'left turn intent missing');
assert.equal(Drivers.__busTurnIntent({r:straight,s:.5,dir:1}),0,'straight path signaled a turn');
assert.equal(Drivers.__busTurnIntent({r:denseRight,s:.4,dir:1}),1,'dense straight route samples hid an approaching turn');
assert.equal(Drivers.__busTurnIntent({r:right,s:.05,dir:1}),0,'far-ahead turn signaled too early');
assert.equal(Drivers.__busTurnIntent({r:right,s:1.5,dir:-1}),-1,'reverse route turn sign is wrong');

const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false};
Drivers.update(.05,R);
// Cars cross these approaches while a coach waits at red. Include
// projected stops and a shape that passes exactly through the node.
for(const [id,x,y,ways] of [
  ['1:shape:5rnulw',70.91,36.68,[34604576,682251439,524238719,670649270]],
  ['3:shape:1740t4b',78.2,58.25,[451618682,283133452,769446292,258879761]],
  ['5:shape:8dojjn',78.2,58.25,[451618682,283133452,769446292,258879761]]
]){
  const r=Drivers.__busRoutes().find(r=>r.id===id);
  const event=Drivers.__busJunctionEvents(r).find(e=>e.node.x===x&&e.node.y===y);
  assert(event.sig);
  const s=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
  const held=Drivers.placeBus({r,kind:r.kind,s,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,held.x,held.y,held.ang));
  const graph=Drivers.__roundTest();
  const edges=ways.map(way=>graph.edges.find(e=>e.id==='osm:'+way+':segment:0:forward'));
  for(const k of [1,2]){
    const prev=edges[k-1],e=edges[k],next=edges[k+1];
    const offset=edge=>graph.laneOffset(edge,0,'semi').off;
    for(let i=0;i<=100;i++){
      const s=k===1?Math.max(0,e.len-1+i/100):Math.min(e.len,i/100);
      const cross=Drivers.place({kind:'semi',e,s,prev,next,lane:0,off:offset(e),prevOff:offset(prev)});
      assert(!Drivers.__vehicleFootprintsOverlap(r.kind,held,'semi',cross,.01),id+' obstructs a crossing trailer at red');
    }
  }
}
// A signal at a shared vertex must see the arriving tangent even when
// the outgoing projection is closer by a few floating-point ulps.
const seven=Drivers.__busRoutes().find(r=>r.id==='7:shape:k57ogu');
const approach=Drivers.__busJunctionEvents(seven).find(e=>e.node.x===2.1&&e.node.y===63.72);
assert(approach?.sig&&approach.dx<-.98,'missed westbound signal on line 7');
assert(Math.abs(approach.s-48.26191562712803)<1e-8);
const bus=Drivers.buses.find(b=>b.r?.len>4);assert(bus,'real simulated bus fixture missing');
Drivers.buses.splice(0,Drivers.buses.length,bus);
Object.assign(bus,{s:1,v:.42,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,fadeInRemaining:0,bay:0,braking:false,turn:0,blink:0,junctions:new Set()});
const pose=Drivers.placeBus(bus),ux=Math.cos(pose.ang),uy=Math.sin(pose.ang);
const pedestrian={x:pose.x+ux*.15,y:pose.y+uy*.15,state:'walk',gone:false,boarding:false};
R.nearPeds=()=>[pedestrian];Drivers.__tickOfflineBus(.05,R);
assert.equal(bus.s,1,'bus moved through a pedestrian in its swept corridor');
assert.equal(bus.waitReason,'crossing');
assert.equal(Drivers.diagnostics().busWaits.crossing,1);
assert.equal(bus.braking,true,'bus did not publish braking state for its blocked movement');
R.nearPeds=()=>[];Drivers.__tickOfflineBus(.05,R);
assert(bus.s>1,'bus did not resume after the corridor cleared');
assert.equal(bus.waitReason,null);
assert.deepEqual(Drivers.diagnostics().busWaits,{});
assert.equal(bus.braking,false,'bus retained brake lamps after resuming');

const root=path.resolve(__dirname,'../game/js');
const gl=fs.readFileSync(path.join(root,'render3d.js'),'utf8');
const canvas=fs.readFileSync(path.join(root,'render.js'),'utf8');
const busBody=gl.slice(gl.indexOf('function busBody('),gl.indexOf('/* the graph fleet',gl.indexOf('function busBody(')));
assert.match(busBody,/busSignals\(F,L,W,[^,]+,b,lit\)/,'3D bus lamps absent from a body path');
assert.match(busBody,/busSignals\(F,L,W,\.075,b,lit\)/,'3D lamp belt is not on the lower body panel');
assert.match(busBody,/function busSignals\(F,L,W,belt,b,lit\)/,'3D bus signal geometry missing');
assert.match(busBody,/b\.braking\?rgb\('#ff2820'\)/,'3D brake lamps do not use shared brake state');
assert.match(busBody,/b\.blink>\.5&&b\.turn/,'3D turn lamps do not use shared turn state');
assert.match(busBody,/v-W\*\.09,v\+W\*\.09/,'3D rear light boxes exceed the measured body width');
const draw=canvas.slice(canvas.indexOf('drawRealTraffic()'),canvas.indexOf('drawParkingBays('));
assert.equal((draw.match(/drawBusLamps\(bus,sx,sy,a,p\.ang,opacity\)/g)||[]).length,2,'Canvas signal lamps are not drawn on both actor representations');
assert.match(draw,/VehicleGeometry\.size\(bus\.kind==='trolleybus'\?'trolleybus':'bus'\)/,'Canvas lamp placement ignores the shared actor dimensions');
assert.match(draw,/Math\.max\(\.8,\.19\*z\)/,'Canvas lamp radius is not bounded to the display scale');
assert.match(draw,/bus\.braking\?'#ff2820'/,'Canvas brake lamps do not use shared brake state');
assert.match(draw,/bus\.blink>\.5&&bus\.turn/,'Canvas turn lamps do not use shared turn state');
assert.match(draw,/side\*dim\.w\*\.72/,'Canvas indicators are offset beyond the actual bus width');
assert.match(draw,/u<0&&v<0/,'Canvas rear-left indicator does not clear the sprite trim seam');

console.log('Bus lighting contracts passed:',{turns:['right','left','straight','reverse'],blockedBrake:true,resumeClearsBrake:true,canvasAndWebgl:true});

// Both turning routes project onto an outgoing segment at the same
// vertex. They must obey their own incoming heads and wait outside the
// other coach's swept footprint, including the rear of the turn.
const pair=['76:shape:13v2x6c','280:shape:1wvya6g'].map(id=>{
  const r=Drivers.__busRoutes().find(r=>r.id===id);
  const event=Drivers.__busJunctionEvents(r).find(e=>e.node.x===78.2&&e.node.y===58.25);
  return {r,event,kind:'bus',id,dir:1,v:.5,bay:0,wait:0};
});
Drivers.fleet.length=0;
for(const [i,b] of pair.entries()){
  const e=b.event,other=pair[1-i];
  assert(i===0?e.dx<-.7&&e.dy<-.69:e.dx<-.92&&e.dy>.37);
  const green=t=>Drivers.phase(e.sig,e.dx,e.dy,t).green;
  R.g.vt=i===0?8:0;
  assert(!green(R.g.vt));
  assert(Drivers.phase(other.event.sig,other.event.dx,other.event.dy,R.g.vt).green);
  Drivers.buses.splice(0,Drivers.buses.length,b);
  b.s=e.s-1;
  for(let j=0;j<40;j++)Drivers.__tickOfflineBus(.05,R);
  assert.equal(b.waitReason,'signal');
  const held=Drivers.placeBus(b);
  for(let j=-100;j<=100;j++){
    const passing=Drivers.placeBus({...other,s:other.event.s+j*.01});
    assert(!Drivers.__vehicleFootprintsOverlap('bus',held,'bus',passing,.01),'clipped stopped '+b.id);
  }
  R.g.vt=i===0?0:8;
  for(let j=0;j<65;j++)Drivers.__tickOfflineBus(.05,R);
  assert(b.s>e.s+.56,'failed to clear on green');
  Drivers.__releaseJunction(b);
}

// The San Stefano tram turns across the southbound signal. A one-tile
// lookahead skips the extended stop line before the signal is considered.
{
  const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:pun1sw');
  const e=Drivers.__busJunctionEvents(r).find(e=>e.node.x===80.36&&e.node.y===31.73);
  const b={r,kind:r.kind,id:'south',dir:1,v:.42,bay:0,wait:0,s:e.s-2};
  Drivers.buses.splice(0,Drivers.buses.length,b);
  R.g.vt=Array.from({length:16},(_,i)=>i).find(t=>Drivers.phase(e.sig,e.dx,e.dy,t).red);
  assert(Number.isFinite(R.g.vt));
  for(let i=0;i<60;i++)Drivers.__tickOfflineBus(.05,R);
  assert.equal(b.waitReason,'signal');
  assert(Math.abs(e.s-b.s-VehicleGeometry.size(b.kind).l-e.setback)<1e-6);
  assert(e.s-b.s>1.4);
}
