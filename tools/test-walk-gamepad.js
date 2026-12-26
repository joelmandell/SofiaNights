'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['util','walk'].map(n=>fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const {WalkCamera,WorldScale}=new Function(code+';return {WalkCamera,WorldScale};')();
function setup(world={}){
  const c=WalkCamera.create(),gamepad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:[]};
  const state={enabled:true,pads:[null,gamepad]};
  const input=WalkCamera.createGamepad(()=>state.pads,()=>state.enabled);
  assert(c.start({walkable:()=>true,...world},4,4,0));
  c.setController(input);
  const tick=(frames=1,hz=60)=>{for(let i=0;i<frames;i++)c.update(1/hz);};
  const position=()=>[c.pose.x,c.pose.y];
  const distance=()=>Math.hypot(c.pose.x-4,c.pose.y-4);
  return {c,gamepad,state,input,tick,position,distance};
}
for(const hz of [30,60,120]){
  for(const [x,y] of [[1,0],[0,-1],[1,-1],[-1,1]]){
    const t=setup();
    t.tick();t.gamepad.axes=[x,y,0,0];t.tick(hz,hz);
    const expected=WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond)*(1-(1-Math.exp(-16))/16);
    assert(Math.abs(t.distance()-expected)<1e-8,'stick magnitude changed maximum speed');
    assert.equal(Math.sign(t.position()[0]-4),Math.sign(x));
    assert.equal(Math.sign(t.position()[1]-4),Math.sign(y));
    t.gamepad.axes=[.04,-.05,-.03,.12];
    const end=t.position();t.tick(hz,hz);assert.deepEqual(t.position(),end);
  }
}
{
  const {c,gamepad,state,input,tick,position}=setup();
  gamepad.axes=[1,0,0,0];tick(20);assert.deepEqual(position(),[4,4]);
  gamepad.axes=[0,0,0,0];tick();gamepad.axes=[1,0,.7,-.5];tick(30);
  assert(c.pose.x>4&&c.pose.heading>0&&c.pose.pitch<0);
  const end=position();
  for(const block of ['pause','disconnect','blur','unsupported','invalid']){
    if(block==='pause')c.suspend();
    if(block==='disconnect')gamepad.connected=false;
    if(block==='blur')state.enabled=false;
    if(block==='unsupported')gamepad.mapping='';
    if(block==='invalid')gamepad.axes[2]=NaN;
    tick(10);
    gamepad.connected=state.enabled=true;gamepad.mapping='standard';gamepad.axes[2]=.7;
    tick(10);assert.deepEqual(position(),end,'held controls resumed after '+block);
    gamepad.axes=[0,0,0,0];tick();gamepad.axes=[1,0,.7,-.5];
  }
  c.stop();assert(!input.connected);
  assert(c.start({walkable:()=>true},4,4));tick(10);assert.deepEqual(position(),[4,4]);
}
{
  const {gamepad,c,tick,position}=setup({walkableDisc:x=>x<=4.2});
  tick();gamepad.axes=[1,0,0,0];tick(60);
  assert(c.pose.blocked&&c.pose.x<=4.2&&c.pose.x>4.15);
  const end=position();gamepad.axes=[0,0,0,0];tick(20);assert.deepEqual(position(),end);
}
{
  const {gamepad,c,tick}=setup();
  tick();gamepad.buttons[12]={pressed:true};tick(10);assert(c.pose.y<4);
  c.manual(-1);c.steps(4);tick(60);
  assert(c.pose.pending===0&&c.pose.y>4,'manual did not take priority');
  c.manual(0);tick(60);assert(c.pose.y<4);
}
{
  const {gamepad,c,tick,position}=setup({walkCrossingIntersects:()=>true,walkCrossingPlan:()=>null});
  tick();gamepad.axes=[1,0,0,0];tick(30);
  assert.deepEqual(position(),[4,4]);assert.equal(c.pose.blockedReason,'crossing-route');
}
const denied=WalkCamera.createGamepad(()=>{throw Error('disabled')},()=>true);
assert.equal(denied.sample(),null);
