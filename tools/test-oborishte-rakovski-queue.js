#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const side=find(451756756),arm=find(439815630,'reverse'),node=arm.b;
const from=find(953077645),out=from.twin,prev=find(1429173844,'reverse');
assert.equal(node,from.b);
assert.equal(side.a,node);
assert.equal(arm.a,prev.b);

// At this skewed T the longer trailer arc extends beyond the ordinary
// centreline stop distance. Check each arm against every other arm,
// including the return paths of both trolleybus shapes.
const movers=[],waiting=[],kinds=['hatch','sedan','police','taxi','van','semi'];
for(const e of node.incoming)for(const next of node.out){
  if(e.twin===next)continue;
  for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
    if(!graph.legalTurn(e,next,kind))continue;
    const a=graph.laneOffset(e,lane,kind),b=graph.laneOffset(next,a.idx,kind);
    const actor={kind,e,next,lane:a.idx,off:a.off};
    const s=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    const p=Drivers.place({...actor,s});
    assert(s>0&&Drivers.__roadClear(kind,p.x,p.y,p.ang),'invalid approach line '+e.id);
    waiting.push({e,kind,p});
    for(let d=-Math.min(1.7,e.len);d<Math.min(1.7,next.len);d+=.005){
      const q=Drivers.place(d<0?{...actor,s:e.len+d}:
        {kind,e:next,s:d,prev:e,prevOff:a.off,lane:b.idx,off:b.off});
      movers.push({e,kind,p:q});
    }
  }
}
let services=0,pairs=0;
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const event=Drivers.__busJunctionEvents(r).find(q=>q.node===node);
  if(!event)continue;
  services++;
  const e=node.incoming.find(a=>a.dx*event.dx+a.dy*event.dy>.95);
  assert(e,'missing trolleybus approach');
  const pose=s=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
  const p=pose(event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0));
  assert(Drivers.__roadClear(r.kind,p.x,p.y,p.ang));
  waiting.push({e,kind:r.kind,p});
  for(let d=-1.7;d<=1.7;d+=.005)movers.push({e,kind:r.kind,p:pose(event.s+d)});
}
assert.equal(services,4);
for(const stopped of waiting)for(const moving of movers){
  if(stopped.e===moving.e)continue;
  assert(!Drivers.__vehicleFootprintsOverlap(moving.kind,moving.p,stopped.kind,stopped.p,.025),
    moving.kind+' on '+moving.e.id+' conflicts with '+stopped.kind+' on '+stopped.e.id);
  pairs++;
}

// Reproduce the 32.4s dense seed 1 conflict from upstream, then delay
// the van to give the hatch the first reservation. Neither needs to
// back up, drop its original turn or expire its reservation.
const driver=(id,e,next,kind,s,v)=>({id,kind,e,next,s,off:graph.laneOffset(e,0,kind).off,lane:0,
  v,speed:v,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const frames=[];
for(const vanFirst of [true,false]){
  const hv=.6549668276635929,vv=.6057530371611938;
  const hatch=driver('car:16',prev,arm,'hatch',prev.len+.54837821869-hv*2.1875,hv);
  const van=driver('car:38',from,side,'van',from.len+.052314381666-vv*(vanFirst?2.15:4.30),vv);
  van.routeEdges=[side,find(908498535)];hatch.routeEdges=[arm,out];
  Drivers.fleet.splice(0,Drivers.fleet.length,hatch,van);Drivers.buses.splice(0);Drivers.__indexVehicles();
  let passed=false,held=false,i=0;
  for(;i<240;i++){
    g.vt=(vanFirst?30.20:46.20)+.05*i;
    Drivers.update(.05,R);
    for(const c of [hatch,van])assert(Drivers.fleet.includes(c)&&!c.retiring);
    assert(!Drivers.__vehicleFootprintsOverlap(hatch.kind,Drivers.place(hatch),van.kind,Drivers.place(van),.025));
    held||=Drivers.__junctionHeld(vanFirst?van:hatch,node)&&(vanFirst?hatch:van).waitReason==='junction';
    if(hatch.e===out&&hatch.s>.65&&van.e===side&&van.s>.65){passed=true;break;}
  }
  assert(held&&passed,'failed to yield or clear at Oborishte, van first = '+vanFirst);
  frames.push(i+1);
}
return {services,pairs,frames};
`;
console.log('Oborishte and Rakovski queue cleared:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
