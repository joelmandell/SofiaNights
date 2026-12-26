#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const arm=find(451756746,'reverse'),south=find(953078700,'reverse'),north=south.twin;
const node=arm.b;
assert.equal(node,north.b);
assert.equal(arm.lanes,2);assert.equal(south.lanes,1);

// Both through lanes converge before the bend. The southbound trailer
// must stay on the correct side while the opposing queue draws level.
const types=['semi','van','sedan','police','hatch','taxi'];
function sweep(e,next){
  const poses=[];
  for(const kind of types)for(let lane=0;lane<e.lanes;lane++){
    assert(graph.legalTurn(e,next,kind));
    const a=graph.laneOffset(e,lane,kind),b=graph.laneOffset(next,a.idx,kind);
    let prev;
    for(let i=-100;i<=100;i++){
      const d=i*.01;
      const p=Drivers.place(i<0?{kind,e,next,s:e.len+d,lane:a.idx,off:a.off}:
        {kind,e:next,s:d,prev:e,prevOff:a.off,lane:b.idx,off:b.off});
      assert(Drivers.__roadClear(kind,p.x,p.y,p.ang),'off road at '+e.id);
      if(prev){
        const x=p.x-prev.x,y=p.y-prev.y;
        assert(x*Math.cos(p.ang)+y*Math.sin(p.ang)>0,'backward step');
        assert(Math.hypot(x,y)<.014,'discontinuous position');
        assert(Math.cos(p.ang-prev.ang)>Math.cos(.03),'discontinuous heading');
      }
      prev=p;poses.push({kind,p});
    }
  }
  return poses;
}
const inbound=sweep(north,arm.twin),outbound=sweep(arm,south);
let services=0,pairs=0;
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===node.x&&q.node.y===node.y&&q.dy<0);
  if(!event)continue;
  services++;
  for(let i=-115;i<=115;i++){
    const p=Drivers.placeBus({r,kind:r.kind,s:event.s+.01*i,dir:1,bay:0});
    inbound.push({kind:r.kind,p});
  }
}
assert.equal(services,2);
for(const a of outbound)for(const b of inbound){
  assert(!Drivers.__vehicleFootprintsOverlap(a.kind,a.p,b.kind,b.p,.025),a.kind+' vs '+b.kind);
  pairs++;
}

// Dense rush hour, seed 1 at 74.45s. The van in the left-turn
// regression is absent. Both drivers intend to stay on Rakovski.
const driver=(id,e,next,kind,s,lane,v)=>({id,kind,e,next,s,off:graph.laneOffset(e,lane,kind).off,lane,
  v,speed:v,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const hatch=driver('car:10',north,arm.twin,'hatch',north.len-1.02294544819,0,.6371279497537762);
const truck=driver('car:95',arm,south,'semi',arm.len-.65395549811,1,.6019150097947568);
Drivers.fleet.splice(0,Drivers.fleet.length,hatch,truck);Drivers.buses.splice(0);Drivers.__indexVehicles();
let passed=false,held=false,frames=0;
for(;frames<220;frames++){
  g.vt=74.50+.05*frames;Drivers.update(.05,R);
  for(const c of [truck,hatch])assert(Drivers.fleet.includes(c)&&!c.retiring);
  assert(!Drivers.__vehicleFootprintsOverlap(hatch.kind,Drivers.place(hatch),truck.kind,Drivers.place(truck),.025));
  held||=Drivers.__junctionHeld(truck,node)&&hatch.waitReason==='junction';
  if(hatch.e===arm.twin&&hatch.s>.65&&truck.e===south&&truck.s>.65){passed=true;break;}
}
assert(passed&&held,'driver failed to clear after opposing trailer merged');
return {services,pairs,frames:frames+1};
`;
console.log('Aksakov through traffic cleared:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
