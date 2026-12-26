'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const extra=['walk','outer-streets'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
new Function('assert',prefix+code+extra+`
const r=Object.create(Renderer.prototype),g=r.g=new Game();
const outer=OuterStreets.create({roads:[],routes:[]});
const world={walkableDisc:(x,y,radius)=>r.walkableDisc(x,y,radius,outer)};
for(const [x,y,dx,dy] of [[0,48.5,-1,0],[96,48.5,1,0],[48.5,0,0,-1],[48.5,96,0,1]]){
  const k=g.idx(Math.floor(x-dx*.5),Math.floor(y-dy*.5));
  g.occ[k]=g.blocked[k]=0;
  assert(!r.walkableDisc(x,y,.075));
  assert(world.walkableDisc(x,y,.075));
  for(const mask of [g.occ,g.blocked]){
    mask[k]=1;
    assert(!world.walkableDisc(x+dx*.04,y+dy*.04,.075));
    mask[k]=0;
  }
  const camera=WalkCamera.create();
  assert(camera.start(world,x-dx*.3,y-dy*.3,Math.atan2(dx,-dy)));
  for(const direction of [1,-1]){
    camera.manual(direction);
    for(let i=0;i<60;i++)camera.update(1/60);
    assert(((camera.pose.x-x)*dx+(camera.pose.y-y)*dy)*direction>.15);
  }
}
// A crossing ahead must not freeze the last metre of clear pavement.
const approach=WalkCamera.create();
const street={
  walkableDisc:()=>true,
  walkCrossingIntersects:(x,y,nx,ny,r)=>nx+r>=.5,
  walkCrossingPlan:()=>null
};
assert(approach.start(street,-.45,12,Math.PI/2));
approach.manual(1);
for(let i=0;i<120;i++)approach.update(1/60);
assert(approach.pose.x>.4&&approach.pose.x<.425001);
assert.equal(approach.pose.blockedReason,'crossing-route');
assert(!world.walkableDisc(OuterStreets.min+.03,20,.075));
assert(!world.walkableDisc(20,OuterStreets.max-.03,.075));
`)(assert);
console.log('First-person boundary traversal and clearance passed');
