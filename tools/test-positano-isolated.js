'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {prefix,code}=require('./traffic-fixture-harness');
const calendar=['transit-calendar-data','transit-calendar'].map(n=>
 fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const marker='__spawn:spawn,';
assert(code.includes(marker),'fixture hook missing');
const seeded=code.replace(marker,marker+' __enclosedStreetTree:enclosedStreetTree,')
 .replace('seed=(i||0)*65537+serial*8191','seed=(i||0)*65537+serial*8191+42');
const result=new Function('assert',prefix+calendar+'\n'+seeded+`
const game=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
TransitCalendar.sync(game);Trams.fit(0,GRID);Trams.update(.05);
R.networkTrams=Trams.list();game.vt=.05;Drivers.update(.05,R);
const graph=Drivers.__roundTest();
const node=graph.edges.find(e=>e.sourceWayId==='693625369'&&e.direction==='forward').b;
const tree=Drivers.__enclosedStreetTree(node);
assert.equal(tree.size,5);
const inside=n=>[...tree].some(q=>q.x===n?.x&&q.y===n?.y);
const kinds=['sedan','hatch','taxi','police','van','semi'];
const pose=(kind,e,next,s,prev=null,prevOff=null)=>{
 const lane=graph.laneOffset(e,0,kind);
 return Drivers.place({kind,e,next,s,prev,prevOff,off:lane.off,lane:lane.idx});
};
let checked=0;
for(const e of node.incoming)for(const kind of kinds)for(const next of node.out){
 if(!graph.legalTurn(e,next,kind)||next===e.twin)continue;
 const line=graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const waiting=pose(kind,e,next,e.len-line);
 assert(VehicleGeometry.roadClear(kind,waiting.x,waiting.y,waiting.ang),'waiting body outside road');
 for(const a of node.incoming)for(const b of node.out)for(const moving of kinds){
  if(a===e||!graph.legalTurn(a,b,moving)||b===a.twin)continue;
  const lane=graph.laneOffset(a,0,moving);
  for(let j=0;j<=60;j++){
   const d=-.45+j*.015,p=d<0?pose(moving,a,b,a.len+d):pose(moving,b,null,d,a,lane.off);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,moving,p,.012),
    e.id+' waiting '+kind+' / '+a.id+' '+moving+' to '+b.id+' at '+d);
   checked++;
  }
 }
}
const local=Drivers.fleet.filter(c=>tree.has(c.e.a)||tree.has(c.e.b));
assert.equal(local.length,1,'seed 42 admitted multiple actors to the closed street tree');
assert(inside(local[0].goal),'isolated local actor got an unreachable city destination');
const connected=Drivers.fleet.filter(c=>graph.reachesExit(c.e,c.kind));
assert(connected.length>0);
for(const c of connected)assert(!inside(c.goal),'connected actor got a sealed-tree destination');
const origin=connected.find(c=>c.id==='car:24')||connected[0];
assert.deepEqual(Drivers.__planCarRoute({...origin,goal:{x:node.x,y:node.y},admittedAt:null}),[],
 'local road planner admitted a boundary-connected car into the sealed tree');
let checkedGoals=0;
for(let seed=0;seed<1000;seed++){
 const c=connected[seed%connected.length];
 const goal=graph.chooseDestination(c.e.b.x,c.e.b.y,seed,c.e,c.kind);
 assert(goal&&!inside(goal),'new connected goal belongs to isolated tree');
 const resident=local[0],localGoal=graph.chooseDestination(resident.e.b.x,resident.e.b.y,seed,resident.e,resident.kind);
 assert(inside(localGoal),'resident goal cannot be reached inside tree');
 checkedGoals+=2;
}
let checkedIngress=0;
for(const n of tree)for(const ingress of n.incoming){
 if(tree.has(ingress.a))continue;
 for(const incoming of ingress.a.incoming){
  if(!graph.reachesExit(incoming,'sedan')||!graph.legalTurn(incoming,ingress,'sedan'))continue;
  const car={id:'fixture',kind:'sedan',e:incoming,goal:{x:n.x,y:n.y},routeEdges:[ingress],
   seed:42,choice:0,trip:0,routeMisses:0,retryRouteAt:Infinity,admittedAt:null};
  const turn=graph.nextEdge(car);
  assert(turn!==ingress,'cached route bypassed closed-tree admission policy');
  checkedIngress++;
 }
}
assert(checkedIngress>0,'no connected incoming approach exercised');
return {nodes:tree.size,localActors:local.length,connectedActors:connected.length,
 sweptPairs:checked,checkedGoals,checkedIngress};
`)(assert);
console.log('Positano closed street tree and swept clearance passed:',result);
