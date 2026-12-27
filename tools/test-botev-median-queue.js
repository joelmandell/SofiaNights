#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const arm=find(658247780),link=find(1198097540,'reverse'),exit=find(671908756),road=find(1198097539,'reverse');
const newCar=(id,e,next,kind,s,speed,lane=0)=>({id,kind,e,next,s,off:graph.laneOffset(e,lane,kind).off,lane,v:.59,speed,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const c=newCar('t14',arm,exit,'semi',arm.len-graph.entryStopLine(arm,exit,.305),0);

const north=Drivers.buses.find(b=>b.r.id==='N4:shape:q2hjsg');
const west=Drivers.buses.find(b=>b.r.id==='200:shape:zhmkbj');
assert(west&&north&&arm.b===link.b&&link.b===exit.a&&road.b===link.a);

// In the 60-second run, a northbound trailer was halfway across the
// short rail median when the westbound bus stopped in its turning sweep.
const event=Drivers.__busJunctionEvents(west.r).find(q=>q.node.x===6.69&&q.node.y===27.21);
assert(event?.sig);
const line=event.s-VehicleGeometry.size(west.kind).l-event.setback;
const waiting=Drivers.placeBus({...west,s:line,bay:0});
assert(Drivers.__roadClear(west.kind,waiting.x,waiting.y,waiting.ang));
let checked=0;
for(const e of [link,arm])for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<e.lanes;lane++){
  if(!graph.legalTurn(e,exit,kind))continue;
  const n=graph.laneOffset(exit,lane,kind),off=graph.laneOffset(e,lane,kind).off;
  let prior=null;
  for(let d=-Math.min(.8,e.len);d<1;d+=.004){
    const p=Drivers.place(d<0?{kind,e,next:exit,s:e.len+d,lane,off}:
      {kind,e:exit,s:d,prev:e,prevOff:off,off:n.off,lane:n.idx,next:null});
    assert(!Drivers.__vehicleFootprintsOverlap(kind,p,west.kind,waiting,.025),'bus nose blocks '+kind+' on '+e.id);
    if(e===link&&kind==='semi'){
      // The trailer's rear corner used to leave the kerb, jumping
      // sideways across the lane during per-pose fallback. The turn
      // must also fit beside the queue at the northbound red light.
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
      assert(!Drivers.__vehicleFootprintsOverlap(kind,p,c.kind,Drivers.place(c),.04),'opposed trailer queue');
      if(prior){
        const dx=p.x-prior.x,dy=p.y-prior.y,angle=p.ang-prior.ang;
        assert(dx*Math.cos(prior.ang)+dy*Math.sin(prior.ang)>0,'trailer reversed');
        assert(Math.hypot(dx,dy)<.01,'trailer jumped '+[lane,d,dx,dy,p.x,p.y]);
        assert(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.04,'trailer yaw');
      }
      prior=p;
    }
    checked++;
  }
}
assert(checked>7000);

// Allow both trailers to reserve and drive their own paths. No forced
// green, owner assignment, collision override or removal on timeout.
const median=newCar('t77',road,link,'semi',road.len-graph.entryStopLine(road,link,.305),0);
median.routeEdges=[link,exit];median.v=.5877;
const active=[c,median,north,west];
Object.assign(north,{s:38.1,wait:0,bay:0,layover:0,dir:1,retired:false});
Object.assign(west,{s:17.2,wait:0,bay:0,layover:0,dir:1,retired:false});
Drivers.fleet.splice(0,Drivers.fleet.length,c,median);Drivers.buses.splice(0,Drivers.buses.length,north,west);Drivers.__indexVehicles();
const pose=q=>q.e?Drivers.place(q):Drivers.placeBus(q);

let frames=0,passed=false,held=false,queued=false,turned=false,through=false;
for(;frames<2*16/.05;frames++){
  g.vt=43+.05*frames;Drivers.update(.05,R);
  for(let a=0;a<4;a++)for(let b=a+1;b<4;b++)
    assert(!Drivers.__vehicleFootprintsOverlap(active[a].kind,pose(active[a]),active[b].kind,pose(active[b]),0),
      'Botev overlap '+active[a].id+' / '+active[b].id+' at '+g.vt);
  assert(active.every(q=>!q.retiring&&!q.retired),'traffic removed instead of clearing');
  held||=Math.abs(west.s-line)<1e-6&&median.e===link;
  queued||=north.waitReason==='queue'&&north.queueBlockerId===c.id;
  turned||=median.e===exit&&median.prev===link;
  through||=c.e===exit&&c.prev===arm;
  if(north.s>40.5&&west.s>19.5&&median.distance>2&&c.distance>1.5){passed=true;break;}
}
assert(held&&queued&&turned&&through&&passed,JSON.stringify({held,queued,turned,through,passed}));
return {checked,frames,held,queued,turned,through,passed};
`;
console.log('Botev median and bus queues passed:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
