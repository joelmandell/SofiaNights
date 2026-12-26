'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const data=Function(fs.readFileSync('game/js/city-data.js','utf8')+';return SofiaCityData')();
const modes=new Set(['0','1','3','11']);
assert.deepEqual(new Set(data.routes.map(p=>p[0])),modes);
for(const [offset,paths] of [[1,data.roads],[2,data.routes]]){
  for(const p of paths){
    assert(p.length>=offset+4&&(p.length-offset)%2===0);
    for(let i=offset;i<p.length;i++)assert(Number.isFinite(p[i]));
  }
}
for(const [x,y,,types] of data.stops){
  assert(Number.isFinite(x)&&Number.isFinite(y)&&types.length&&types.every(t=>modes.has(t)));
}
for(const name of ['Obelya','Obelya 1','Obelya 2']){
  const [x,y]=data.places.find(p=>p[3]===name);
  assert(x<-1200&&y<-1200);
  assert(data.roads.some(p=>Math.hypot(p[1]-x,p[2]-y)<300));
  assert(data.stops.some(p=>Math.hypot(p[0]-x,p[1]-y)<700));
}
console.log('Verified Sofia network geometry and Obelya coverage');
for(const [x,y] of data.stops)assert(Math.max(Math.abs(x),Math.abs(y))<=26000);
for(const route of data.routes)for(let i=2;i<route.length;i++)assert(Math.abs(route[i])<=26000);
for(const name of ['Mladost 1','Studentski grad','Lozenets','Nadezhda 1','Bankya','Boyana','Dragalevtsi']){
  const [x,y]=data.places.find(p=>p[3]===name);
  assert(data.roads.some(p=>Math.hypot(p[1]-x,p[2]-y)<500),name);
}
const ring=data.roads.filter(p=>p[0]===2);
assert(ring.length>=428);
for(const axis of [1,2])for(const direction of [-1,1]){
  assert(ring.some(p=>direction*p[axis]>5000),'Ring Road missing a side');
}
const outer=Function(['util','streets','outer-streets'].map(name=>fs.readFileSync('game/js/'+name+'.js','utf8')).join('\n')+';return OuterStreets')();
const buildings=Function(fs.readFileSync('game/js/outer-data.js','utf8')+';return SofiaOuterBuildings')();
const network=outer.create({...data,buildings});
for(const name of ['Obelya 1','Studentski grad','Bankya','Boyana']){
  const [a,b]=data.places.find(p=>p[3]===name);
  let roads=0,walls=0;
  network.nearby(48+a/25,48+b/25,24,(k,x,y,list)=>{
    assert(!outer.central(x,y));
    for(let i=0;i<list.length;i+=5){
      for(const j of [1,3]){
        assert(list[i+j]>=x-1e-6&&list[i+j]<=x+24.000001);
        assert(list[i+j+1]>=y-1e-6&&list[i+j+1]<=y+24.000001);
      }
      roads++;
    }
    const p=buildings[k]?.[0];
    if(p){assert(network.wallAt(48+p[1]/25,48+p[2]/25,.075));walls++;}
  });
  assert(roads&&walls,name);
}
const fixture=outer.create({roads:[[2,-5400,-2400,2400,-2400]],routes:[],
  buildings:{'-1,-1':[[2,-1300,-1300,-1250,-1300,-1250,-1250,-1300,-1250]]}});
assert(fixture.onRoad(-29,-48));
assert(!fixture.onRoad(-29,-47));
assert(fixture.wallAt(-3,-3,.075));
assert(fixture.wallAt(-1.95,-3,.075));
assert(!fixture.wallAt(-1.8,-3,.075));

// Cross the central boundary, detour around a real polygon fixture and
// avoid giving a turn instruction in a traffic strip.
function routeAcross(start,end,blocked){
  const search=outer.walkingPath(start,end,(x,y)=>fixture.clearDisc(x,y,.075),blocked);
  let result,steps=0;
  do{result=search.next();steps++;}while(!result.done&&steps<=144001);
  assert(result.done&&steps>1);
  return result.value;
}
const origin={x:-8,y:-8},goal={x:2,y:2};
const strip=(x,y)=>Math.abs(x+6)<.36;
const walked=routeAcross(origin,goal,strip);
assert.deepEqual(walked.at(-1),goal);
let previous=origin;
for(const q of walked){
  assert(!strip(q.x,q.y));
  for(let i=0;i<=100;i++){
    const t=i/100;
    assert(fixture.clearDisc(previous.x+t*(q.x-previous.x),previous.y+t*(q.y-previous.y),.075));
  }
  previous=q;
}
assert.equal(routeAcross(origin,goal,(x,y)=>x> -7&&x< -2),null);
