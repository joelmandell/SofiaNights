'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=['util','outer-streets','walk'].map(file=>
  fs.readFileSync(path.join(__dirname,'..','game','js',file+'.js'),'utf8')).join('\n');
const {OuterStreets,WalkCamera}=new Function(source+';return {OuterStreets,WalkCamera};')();

// A narrow crossing between walkable lattice points. The end points alone
// cannot tell whether the segment would cross the road.
const start={x:4,y:4},end={x:6,y:4,id:'shop'},clear=(x,y)=>x>=3&&x<=7&&y>=2&&y<=6;
let closed=false,revision=1;
function allowed(a,b){
  if((a.x<5.25)===(b.x<5.25))return true;
  const t=(5.25-a.x)/(b.x-a.x);
  return !closed&&a.y+(b.y-a.y)*t<=3;
}
function drain(search){
  for(let i=0;i<2048;i++){
    const step=search.next();
    if(step.done)return step.value;
  }
  assert.fail('small constrained search failed to terminate');
}
const plan=(a,b)=>OuterStreets.walkingPath(a,b,clear,()=>false,allowed);
const pathAround=drain(plan(start,end));
assert(pathAround.length>1);
let prev=start,length=0;
for(const q of pathAround){
  assert(allowed(prev,q));
  length+=Math.hypot(q.x-prev.x,q.y-prev.y);
  prev=q;
}
assert(length>2);
assert.deepEqual(pathAround,drain(plan(start,end)));
closed=true;
assert.equal(drain(plan(start,end)),null);
closed=false;

const camera=WalkCamera.create(),calls=[];
assert(camera.start({
  walkable:clear,walkRouteRevision:()=>revision,
  walkRoute(from,target){
    calls.push(target.avoidCrossings);
    return target.avoidCrossings?{search:plan(from,target),anchor:target}:{path:[target]};
  }
},start.x,start.y));
function settle(){
  for(let i=0;i<128&&camera.pose.navigation?.planning;i++)camera.update(.016);
  assert(!camera.pose.navigation?.planning);
}
assert(camera.navigateTo(end));
assert.equal(camera.pose.navigation.remaining,2);
camera.setAvoidCrossings(true);
assert(camera.pose.navigation.planning);
assert.deepEqual(camera.mapPath(5),[]);
settle();
assert(Math.abs(camera.pose.navigation.remaining-length)<1e-8);
assert(camera.pose.navigation.maneuver);
const local=camera.mapPath(5);
assert.deepEqual(local.map(({x,y})=>({x,y})),pathAround.map(({x,y})=>({x,y})));
assert(local.at(-1).end);
assert.equal(camera.mapPath(.1).length,1);
local[0].x+=20;
assert.notEqual(local[0].x,camera.mapPath(5)[0].x);
closed=true;revision++;camera.update(.016);settle();
assert.equal(camera.pose.navigation.reachable,false);
assert.deepEqual(camera.mapPath(5),[]);
camera.setAvoidCrossings(false);
assert.equal(camera.pose.navigation.remaining,2);
assert.deepEqual(calls,[false,true,true,false]);
camera.setAvoidCrossings(true);
camera.clearNavigation();
camera.update(.016);
assert.equal(camera.pose.navigation,null);
assert.deepEqual([camera.pose.x,camera.pose.y],[start.x,start.y]);
camera.navigateTo(end);
camera.stop();
assert.equal(camera.pose.navigation,null);
