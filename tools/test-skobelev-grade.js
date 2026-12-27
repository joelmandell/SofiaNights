'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const relations=new Set([13973778,13974505,14156822,14597380,15066858,16364046]);
for(const path of Drivers.__busRoutes()){
  if(!relations.has(path.sourceRelationId)||!path.relationPoints)continue;
  const pts=path.relationPoints,cum=[0];
  assert.equal(pts.length,path.pts.length);
  for(let i=1;i<pts.length;i++)cum.push(cum.at(-1)+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const raw=StreetGeometry.busTunnels({pts,cum}),actual=StreetGeometry.busTunnels(path);
  assert.equal(raw.length,1);
  assert.equal(actual.length,1);
  for(const key of ['start','end']){
    const i=cum.indexOf(raw[0][key]);
    assert(i>0);
    assert.equal(actual[0][key],path.cum[i]);
    const enter=key==='start';
    for(const delta of [-.01,.01]){
      const p=Drivers.placeBus({r:path,kind:path.kind,s:actual[0][key]+delta,dir:1,bay:0});
      assert.equal(!!p.underground,enter===(delta>0));
      assert(Math.abs(p.portalDepth-(enter?delta:-delta))<1e-6);
    }
  }
  relations.delete(path.sourceRelationId);
}
assert.equal(relations.size,0);
`)(assert);

// A surface semi catches a trolleybus entering the covered lane.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),e=graph.edges.find(e=>e.sourceWayId==='58789674');
const b=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw'),c=Drivers.fleet[0];
Drivers.buses.splice(0,Infinity,b);
Drivers.fleet.splice(1);
const lane=graph.laneOffset(e,0,'semi');
Object.assign(c,{e,next:e.b.out[0],prev:null,chosen:true,kind:'semi',lane:lane.idx,off:lane.off,
  s:e.len-1.1,speed:.7,v:.7,parking:null,routeEdges:null,stuck:0,junctions:new Set()});
Object.assign(b,{s:16.48,wait:4,dir:1,bay:0,retired:false});
Drivers.__indexVehicles();
const R={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
assert(Drivers.placeBus(b).underground&&!Drivers.place(c).underground);
for(let i=0;i<180;i++){
  R.g.vt+=.05;
  Drivers.update(.05,R);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b)),'portal contact at '+i);
}
assert(c.e!==e&&b.s>17,'traffic failed to resume');
`)(assert);

// A leader crossing the tunnel boundary stays in the same lane.
// Check physical separation even when only one centre is underground.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const buses=['5:shape:1b4r1dw','7:shape:1xxims1'].map(id=>Drivers.buses.find(b=>b.r.id===id));
const [lead,tail]=buses;
const tailPath=tail.r;
Drivers.fleet.length=0;
for(const end of ['start','end'])for(const reverse of [false,true]){
 tail.r=end==="start"?tailPath:lead.r;
 Drivers.buses.splice(0,Infinity,...(reverse?buses.slice().reverse():buses));
 for(const b of buses){
  const at=StreetGeometry.busTunnels(b.r)[0][end];
  Object.assign(b,{s:at+(b===lead ? .38:-.46),dir:1,bay:0,retired:false,
   wait:b===lead?1.5:0,v:.5,stopProfileSpeed:.5,passengers:[]});
 }
 Drivers.__indexVehicles();
 const R={g:{vt:13},networkTrams:[],nearPeds:()=>[]};
 let waited=false;
 for(let i=0;i<120;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  const a=Drivers.placeBus(lead),b=Drivers.placeBus(tail);
  waited||=tail.waitReason==='queue'&&!!a.underground!==!!b.underground;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(lead.kind,{...a,underground:false},tail.kind,{...b,underground:false},.01),'portal contact '+end+' '+i);
 }
 assert(waited&&tail.s>StreetGeometry.busTunnels(tail.r)[0][end],'queue must wait and resume at '+end);
}
`)(assert);

// A van in the inner lane merges right as both lanes enter the portal.
// Its leading bumper starts alongside the trolley before the lanes taper.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='58789674');
const next=e.b.out.find(e=>e.sourceWayId==='1327924318');
const b=Drivers.buses.find(b=>b.r.id==='5:shape:1b4r1dw'),c=Drivers.fleet[0];
Drivers.buses.splice(0,Infinity,b);
Drivers.fleet.splice(1);
Object.assign(c,{kind:'van',e,next,lane:0,off:g.laneOffset(e,0,'van').off,
  s:e.len-.67,chosen:true,prev:null,parking:null,routeEdges:[next],speed:.66957,v:.66957});
Object.assign(b,{s:15.20197,dir:1,v:.5,bay:0,stop:0,wait:0,retired:false});
Drivers.__indexVehicles();
const R={g:{vt:393.1},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<80;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 const p=Drivers.place(c),q=Drivers.placeBus(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,{...p,underground:false},b.kind,{...q,underground:false},0),
  'line 5 portal contact at '+i);
}
assert(c.e===next&&b.s>16,'portal traffic must resume');
`)(assert);
// The right-hand trolleybus lane crosses the inside car lane near
// the far bend. A faster vehicle must follow through the whole taper.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=(id,n=0)=>g.edges.find(e=>e.id==='osm:'+id+':segment:'+n+':forward');
const lead=edge(544840019),tunnel=edge(544840016),exit=edge(946378367),after=edge(946378367,1);
const [car]=Drivers.fleet,coach=Drivers.buses.find(b=>b.r.id==='9:shape:e9pyb8');
const carTemplate={...car},coachTemplate={...coach};
const backing=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
Drivers.fleet.splice(1);Drivers.buses.splice(0,Infinity,coach);
let runs=0;
const paths=Drivers.__busRoutes().filter(r=>['1:shape:5rnulw','2:shape:1b6pae2','5:shape:1b4r1dw','7:shape:1xxims1','8:shape:u4q8bw','9:shape:e9pyb8'].includes(r.id));
for(const r of [backing,...paths])for(const kind of ['semi','van','hatch']){
  for(const entry of [false,true])for(let lane=0;lane<(entry?1:2);lane++)for(const front of [false,true]){
    const label=[r.id,kind,lane,entry,front].join(' ');
    Drivers.__releaseJunction(car);Drivers.__releaseJunction(coach);
    const e=entry?lead:tunnel;
    const route=entry?[tunnel,exit,after]:[exit,after];
    const l=g.laneOffset(e,lane,kind),v=front ? .47 : .7283985427673906;
    Object.assign(car,carTemplate,{kind,e,next:route[0],prev:null,s:entry ? e.len-.79 : 2.5,lane:l.idx,off:l.off,
      routeEdges:route,chosen:true,v,speed:v,parking:null,distance:0,stuck:0,junctions:new Set(),retiring:null});
    const s=StreetGeometry.busTunnels(r)[0].start+(entry ? -.79 : 2.5)+(front ? -1 : 1);
    const speed=front ? .66 : .55;
    Object.assign(coach,coachTemplate,{r,s,dir:1,bay:0,v:speed,speed,stop:0,wait:0,
      junctions:new Set(),retired:false,turning:null,terminalHold:false,layover:0});
    Drivers.__indexVehicles();
    let followed=false,clear=false;
    for(let i=0;i<500;i++){
      Drivers.update(.05,{g:{vt:261.65+i*.05},nearPeds:()=>[],networkTrams:[]});
      // The coach straddles the portal before its centre changes level.
      const p=Drivers.place(car),q=Drivers.placeBus(coach);
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,{...p,underground:false},coach.kind,{...q,underground:false},.012),
        label+' contact '+i);
      assert(!car.retiring&&!coach.retired&&Drivers.fleet.includes(car)&&Drivers.buses.includes(coach));
      followed||=front?coach.queueBlockerId===car.id:car.waitReason==='queue';
      if(car.e===after&&coach.s>24.8){clear=true;break;}
    }
    assert(clear&&followed,label+' stalled '+[car.e.id,car.s,coach.s,car.waitReason,coach.waitReason]);
    runs++;
  }
}
assert.equal(runs,126);
console.log('Skobelev tunnel following cases',runs);
`)(assert);
