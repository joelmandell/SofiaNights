#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {prefix,code}=require('./citizen-fixture-harness');
const extra=['assets','homeassets','walk','shop-visits','venues','auditorium','civic-interiors'].map(n=>fs.readFileSync(path.join(__dirname,'../game/js',n+'.js'),'utf8')).join('\n');
const check=`
const g=new Game(),r=Object.create(Renderer.prototype);
Object.assign(r,{g,peds:[],networkTrams:[],tram:{},cars:[],_pg:null});
const b=g.buildings.find(b=>b.type==='bakery');
assert(b,'starter bakery missing');
const e=r.entranceOf(b),d=r.doorOf(b);
assert(r.walkableDisc(d.x,d.y,.1));
assert.equal(e.style,'bakery');
assert.equal(d.x,e.ax);assert.equal(d.y,e.ay);
const start={x:d.x+e.ux*.24,y:d.y+e.uy*.24};
const p={...start,state:'walk',fx:0,fy:1,ph:0,sp:.5,hgt:1,off:0,vx:0,vy:0,wait:0,waitFor:'',qStuck:0};
r.peds.push(p);
assert(r.visitNearbyBakery(p));
assert.equal(p.dest,b);
let queued=false;
for(let i=0;i<200&&p.state!=='inside';i++){
  g.vt+=.05;r.updatePed(p,.05);
  queued||=p.state==='queue';
}
assert(queued);assert.equal(p.state,'inside');assert.equal(b.queue.length,0);
assert.equal(p.doorTrip.e.b,b);
for(const type of ['bakery','cafe','grocery','kiosk']){
  const visit=r.entranceOf({...b,type});
  assert.equal(visit.style,type);
  const camera=WalkCamera.create();
  let valid=true;
  const mock={walkable:()=>true,entranceAt:()=>visit,entranceValid:()=>valid};
  assert(camera.start(mock,d.x,d.y));assert(camera.enterRoom());
  const outside=camera.pose;
  assert.equal(ShopVisits.stage(camera.room),'approach');
  for(let i=0;i<6;i++)camera.update(.1,100*i);
  camera.manual(1);
  for(let i=0;i<60;i++)camera.update(.05,700+i*50);
  assert(camera.room.y<0&&camera.room.y>=-.31+WorldScale.walkingRadius);
  assert(camera.pose.blocked);
  assert.equal(camera.pose.x,outside.x);assert.equal(camera.pose.y,outside.y);
  assert.equal(ShopVisits.stage(camera.room),'choose');
  camera.room.order={item:0,start:camera.room.age};
  assert.equal(ShopVisits.stage(camera.room),'wait');
  for(let i=0;i<20;i++)camera.update(.1,4000+100*i);
  assert.equal(ShopVisits.stage(camera.room),'take');
  camera.room.order.taken=true;
  assert.equal(ShopVisits.stage(camera.room),'enjoy');
  valid=false;camera.update(.1,6100);assert.equal(camera.room,null);
  assert.equal(camera.pose.speed,0);camera.stop();
}
for(const type of ['theatre','theater','ndk','library','hospital']){
  const visit=r.entranceOf({...b,type});
  const style=type==='library'?'nationallibrary':type;
  assert.equal(visit.style,style);
  assert(!r.entranceOf({...b,type,state:'build'}));
  const camera=WalkCamera.create();
  const mock={walkable:()=>true,entranceAt:()=>visit,entranceValid:()=>true};
  assert(camera.start(mock,d.x,d.y));assert(camera.enterRoom());
  for(let i=0;i<6;i++)camera.update(.1,100*i);
  assert.equal(camera.pose.height,.29);
  assert(Venues.clear(style,0,.75,WorldScale.walkingRadius));
  for(const p of Venues.roster(style)){
    assert(!Venues.clear(style,p.x,p.z,WorldScale.walkingRadius));
    assert(Number.isFinite(p.seed));
  }
  camera.manual(1);
  for(let i=0;i<96;i++)camera.update(.05,700+i*50);
  assert(camera.pose.blocked,style);
  assert(camera.room.y<0&&camera.room.y>-.9);
  assert(Venues.close(camera.room));
  assert(camera.leaveRoom());assert.equal(camera.room,null);
  camera.stop();
}
`;
new Function('assert',prefix+code+'\n'+extra+'\n'+check)(require('node:assert/strict'));
