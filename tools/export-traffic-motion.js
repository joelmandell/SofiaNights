#!/usr/bin/env node
'use strict';
// Export production WebGL triangle streams for review-traffic-motion.py.
// No browser context, LOD decision, shaders, decal atlas or traffic replay.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {prefix,code}=require('./traffic-fixture-harness');
const game=path.join(__dirname,'../game');
const read=name=>fs.readFileSync(path.join(game,'js',name+'.js'),'utf8');
const dest=process.argv[2];
assert(dest,'provide a temporary output directory');
const renderer=read('render3d');
function block(from,to){
  const a=renderer.indexOf('  '+from),b=renderer.indexOf('  '+to,a+1);
  assert(a>=0&&b>a,from+' section changed in render3d.js');
  return renderer.slice(a,b);
}
const draw=[
  block('const rgb =','const PALETTE ='),
  block('function tri(','/* a rectangular block'),
  block('const TRAM =','for (const edge of TRAM_RAILS)')+'\n}', // overhead wires only, omit poles
  block('function carFrame(','function car(c)'),
  block('function elevateVehicle(','const DECAL ='),
  block('function tramCar(','function stopDecals('),
  block('function busWheelDistance(','/* the graph fleet')
].join('\n');
const scene=code.replace('__busRoutes:', '__rollCar:rollCar,__busRoutes:');
const models=['gltf','wheel-ranges','verified-wheel-ranges','imported-assets','actorassets','vehicleassets'].map(read).join('\n');
// Use one JS realm for typed GLB attributes, per-file metadata and poses.
const extract=new Function('fs','path','game','dest','assert',prefix+scene+'\n'+models+`
return (async()=>{
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const vehicleModels=new Map(),assets=[];
const catalog=SofiaActorManifest.vehicles;
async function load(kind,profile){
  const key=kind+'/'+profile;
  const entry=catalog.find(e=>e.kind===kind&&e.profile===profile);
  assert(entry,key);
  const bytes=fs.readFileSync(path.join(game,'assets/actors',entry.file));
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const mesh=await SofiaVerifiedWheelRanges.attach(buffer,SofiaGltf.parse(buffer),'assets/actors/'+entry.file);
  const model=SofiaActorAssets.vehicle(mesh);
  assert.equal(model.wheelRangeStatus,'verified',entry.file);
  assert(model.wheelGroups.length>0&&model.wheelRuns.length>0);
  vehicleModels.set(key,model);
  assets.push({key,file:entry.file,sha256:model.wheelMetadataSha256,wheels:model.wheelGroups.length,triangles:model.triangles});
  return model;
}
// Only the registry lookup is local. The pose, steering, wheel metadata,
// collector and leaf code is the same code used to fill the game's buffer.
{
const api=SofiaActorAssets;
const render=(function(SofiaActorAssets){
  const out=[],sun={night:0},decalV=[],lastTraffic={imported:0,importedTriangles:0,importedByKind:{}};
  const firstPerson=()=>false,decalCell=()=>-1,contactShade=()=>{},cam={tx:0,tz:0};
  let decalAlpha=1;
  ${renderer.match(/  const CHUNK = \d+;/)[0]}
  ${draw}
  return {cam,out,carBody,busBody,tramCar,trolleyLines,trolleyContact,trolleyWires,tramTracks,tramFurniture,
    coachLeaves,CHUNK,CONTACT_HEIGHT,lastTraffic};
})({...api,registry:{vehicle:(kind,id)=>vehicleModels.get(kind+'/'+id)}});
const {cam,out,carBody,busBody,tramCar,trolleyLines,trolleyContact,trolleyWires,tramTracks,tramFurniture,
  coachLeaves,CHUNK,CONTACT_HEIGHT,lastTraffic}=render;
const frames=[],fps=12,steps=24;
function save(name){
  assert(out.length&&out.length%30===0&&out.every(Number.isFinite),name);
  fs.writeFileSync(path.join(dest,name+'.bin'),Buffer.from(Float32Array.from(out).buffer));
  out.length=0;
}
function frame(kind,i,p,data){
  assert.equal(lastTraffic.imported,1,'unreviewed fallback body');
  lastTraffic.imported=lastTraffic.importedTriangles=0;
  const name=kind+'-'+String(i).padStart(2,'0');
  frames.push({name,kind,i,x:p.x,z:p.y,angle:p.ang??Math.atan2(p.dy,p.dx),triangles:out.length/30,...data});
  save(name);
}

// Exercise a real UASG right turn at controlled approach speeds.
// Vehicle signal inputs are diagnostic pulses so off and on are visible.
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const road=find(280990333),turn=find(676835085,'reverse');
assert.equal(road.b,turn.a);
const sedan={id:'review-sedan',kind:'sedan',variant:1,turn:1,wheelDistance:0};
await load('sedan',SofiaVehicles.variant('sedan',sedan.variant).id);
let prev=null;
for(let i=0;i<steps;i++){
  const t=i/(steps-1),d=-.28+t*.59;
  const l=graph.laneOffset(road,0,sedan.kind),n=graph.laneOffset(turn,l.idx,sedan.kind);
  const p=Drivers.place(d<0?{kind:sedan.kind,e:road,next:turn,s:road.len+d,lane:l.idx,off:l.off}:
    {kind:sedan.kind,e:turn,prev:road,prevOff:l.off,s:d,lane:n.idx,off:n.off});
  if(prev)Drivers.__rollCar(sedan,prev,p);
  prev=p;
  sedan.blink=(2*i/fps)%1;sedan.braking=i>=3&&i<=10;
  carBody(p.x,p.y,Math.cos(p.ang),Math.sin(p.ang),sedan.kind,'#275e9b',sedan,true);
  frame('car',i,p,{distance:sedan.wheelDistance,steer:sedan.steer||0,braking:sedan.braking,indicator:sedan.blink>.5});
}

// The stop and bay use their real route poses. Hold the coach motionless
// over both leaf strokes, in accordance with passenger dwell in Drivers.
const bus=Drivers.buses.find(b=>b.id==='sim:bus:72:shape:10mx8qj:0:0');
const trolley=Drivers.buses.find(b=>b.id==='sim:trolleybus:1:shape:pun1sw:0:0');
for(const actor of [bus,trolley]){
  const {kind,id,r}=actor,profile=SofiaVehicles.transitProfile(kind,id);
  const model=await load(kind,profile.id);
  const stop=kind==='bus'?r.stops[0]:r.stops.find(s=>s.nodeId===1509496700);
  const leaves=coachLeaves(model);
  assert.equal(leaves.filter(n=>n!==0).length,profile.doors.length*48);
  for(let i=0;i<steps;i++){
    const t=i/fps;
    const d=kind==='bus'?-.12*Math.max(0,1-t/.42)**2:-.9*(1-i/(steps-1));
    const b={...actor,s:stop.s+d,bay:kind==='bus'?1:Math.max(0,1+d/.65),distance:1+d,
      turn:0,blink:0,braking:kind==='bus',doorOpen:kind==='bus'?Math.max(0,Math.min(1,(t-.45)/.35,(1.8-t)/.35)):0};
    const p=Drivers.placeBus(b);
    cam.tx=p.x;cam.tz=p.y;
    const shift=kind==='trolleybus'?trolleyContact(b,p.x,p.y,p.ux,p.uy,8.2*VehicleGeometry.size(kind).l/model.authoredSize[2]):null;
    busBody(p.x,p.y,p.ux,p.uy,b,true);
    frame(kind,i,p,{id,stop:stop.nodeId,bay:b.bay,distance:b.distance,opening:b.doorOpen,shift});
  }
}
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:1:1');
await load('tram',SofiaVehicles.transitProfile('tram',tram.id).id);
for(let i=0;i<steps;i++){
  const distance=i/fps*.45,s=7.85+distance,p=Trams.__pointAt(tram.path,s,1);
  tramCar({...p,id:tram.id,source:'sim',bodySign:1,distance,wheelDistance:distance,braking:false},false,true);
  frame('tram',i,p,{id:tram.id,s,distance});
}
// Check every source and return run, including those without a departure.
// Draw all local route ribbons, including turns and parallel services.
const c=frames.find(f=>f.kind==='trolleybus'&&f.i===steps/2);
const network=trolleyLines();
const routes=new Set(Drivers.__busRoutes().filter(r=>r.kind==='trolleybus').flatMap(r=>[r,r.returnPath]).filter(Boolean));
assert.equal(network.paths.size,routes.size);
for(const r of routes)assert(network.paths.get(r)?.length>=2,r.id);
const pairCount=[...network.chunks.values()].reduce((sum,pairs)=>sum+pairs.length,0);
for(const key of network.chunks.keys()){
  const [x,z]=key.split(',').map(Number);
  trolleyWires(x*CHUNK,z*CHUNK);
}
assert.equal(out.length,pairCount*8*30,'two crossed ribbons per wire pair');
for(let i=1;i<out.length;i+=10)assert(Math.abs(out[i]-CONTACT_HEIGHT)<.003,'trolley wire height');
let write=0;
for(let i=0;i<out.length;i+=30){
  if(Math.hypot(out[i]-c.x,out[i+2]-c.z)>3)continue;
  for(let j=0;j<30;j++)out[write++]=out[i+j];
}
out.length=write;
save('wires');
const rail=frames.find(f=>f.kind==='tram'&&f.i===steps/2);
const box=[rail.x-4,rail.z-4,rail.x+4,rail.z+4];
tramTracks(...box);tramFurniture(...box);
save('tracks');
const info={fps,steps,contactHeight:CONTACT_HEIGHT,trolleyRuns:routes.size,pairCount,assets,frames};
fs.writeFileSync(path.join(dest,'review.json'),JSON.stringify(info,null,2)+'\\n');
console.log(JSON.stringify(assets),frames.length,'verified poses');
}
})();
`);
extract(fs,path,game,dest,assert).catch(e=>{console.error(e);process.exitCode=1;});
