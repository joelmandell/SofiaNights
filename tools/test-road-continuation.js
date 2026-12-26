'use strict';
// Regression from Sofia service day seed 42. A single legal hop onto
// a one-way spur does not imply that another legal continuation exists.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const byId=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const first=byId(219788682),middle=byId(219788683);
assert(first&&middle&&first.b===middle.a);
const last=middle.b.out[0];
assert(last&&last.sourceWayId==='247674196');
const local=g.edges.find(e=>e.id==='osm:521172707:segment:1:forward');
for(const kind of ['sedan','police','taxi','hatch','van']){
  assert(g.legalTurn(first,middle,kind)&&g.legalTurn(middle,last,kind));
  assert(!g.canLeave(first,kind)&&!g.canLeave(middle,kind),kind+' failed to propagate dead end');
  assert(g.canLeave(local,kind),kind+' lost its legal return');
  const approach={e:first,kind,goal:last.b,seed:42};
  assert(!Drivers.__planCarRoute(approach).length);
}
// Before this change, the fallback turn put the same car back in
// front of TM40 on Smirnenski, then retired it in the middle of town.
const exit=byId(96399109).twin;
assert(g.boardEdge(exit.b)&&exit.b.out.length===1&&exit.b.out[0]===exit.twin);
const simulated=()=>({e:exit,kind:'sedan',s:exit.len-.6,off:g.laneOffset(exit,0,'sedan').off,
  lane:0,seed:21,goal:exit.a,id:'south-exit',v:.54,speed:.42,distance:0,stuck:0,junctions:new Set()});
assert.equal(g.nextEdge(simulated()),null);
Drivers.update(0,null);Drivers.__pauseAdmission();
const c=simulated();
Drivers.fleet.splice(0,Infinity,c);Drivers.buses.length=0;Drivers.__indexVehicles();
let seen=false;
for(let i=0;i<100&&Drivers.fleet.length;i++){
  Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
  assert(c.e===exit,'turned back towards the tram lane');
  if(c.retiring){
    assert.equal(c.retiring.reason,'boundaryExit');
    seen=true;
  }
}
assert(seen&&!Drivers.fleet.length);
const history=Drivers.diagnostics().recentRecovery;
assert.equal(history.at(-1).outcome,'retired');
assert.equal(history.at(-1).edgeId,exit.id);
console.log('Interior dead-end chains pruned, legal returns retained, Smirnenski exited at the boundary');
`)(require('node:assert/strict'));
