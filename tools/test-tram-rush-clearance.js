'use strict';
// Recreate the rush-hour pairs independently of car timing. Keep measuring
// until both services leave, so a permanent hold cannot pass this test.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),all=[...fleet];
const tram=id=>all.find(t=>t.id==='tram:sim:'+id);
function place(t,s,dir,stop=null){
  Object.assign(t,{s,dir,at:stop,dwell:stop?9:0,parked:false,finishing:false,
    platformVisit:0,travelDistance:0,clearanceBlocked:false,bodySign:1,
    eastEndArrival:null,northCrossingArrival:null,loopArrival:null});
  return t;
}
let samples=0;
function run(name,first,second,section,complete,reverse){
  fleet.splice(0,fleet.length,...(reverse?[second,first]:[first,second]));
  let waited=false;
  for(let i=0;i<1500;i++){
    Trams.update(.05);
    const poses=Trams.list();
    assert.equal(poses.length,2,name+' lost service');
    assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',poses[0],'tram',poses[1],.02),
      name+' contact '+[i,first.s,second.s,first.dir,second.dir]);
    samples++;
    if(section&&second.railSection===section){
      assert.equal(second.junctionOwner,first.id,name+' wrong owner');
      waited=true;
    }else if(!section&&second.queueLeader===first.id)waited=true;
    if(complete(first,second)){
      assert(waited,name+' did not exercise clearance');
      assert(first.travelDistance>3&&second.travelDistance>3,name+' service did not progress');
      return;
    }
  }
  assert.fail(name+' failed to release '+[first.s,second.s,first.dir,second.dir]);
}
for(const reverse of [false,true]){
  const a=tram('TM56:0:0'),b=tram('TM20:0:1');
  // Both directional shapes share the same east tip but store s in
  // opposite directions. Each must change cabs and serve San Stefano.
  for(const otherShape of [false,true]){
    const t=otherShape?tram('TM56:1:0'):a;
    run('east tip',place(t,otherShape?2.88:112.15,otherShape?-1:1),place(b,108.13,1),'eastEnd',
      (x,y)=>x.platformVisit&&y.platformVisit&&x.dir===(otherShape?1:-1)&&y.dir===-1,reverse);
  }
  const n=tram('TM55:0:0'),m=tram('TM34:0:1'),platform=n.path.stops.at(-1);
  run('north tip',place(n,platform.s,-1,platform),place(m,m.path.len-5,1),'northCrossing',
    (x,y)=>y.dir<0&&y.s<y.path.len-5&&y.platformVisit===2,reverse);
  run('San Stefano',place(a,100.454,-1),place(b,101.86,-1),null,(x,y)=>y.s<96,reverse);
  const theatre=a.path.stops.find(s=>s.n==='Младежки театър');
  run('Youth Theatre',place(a,theatre.s,-1,theatre),place(b,50.8,-1),null,
    (x,y)=>y.s<46&&y.platformVisit===1,reverse);
  const curve=tram('TM25:reverse'),through=tram('TM33:0:0');
  run('westbound TM25 merge',place(through,77.595,1),place(curve,22.10,-1),null,
    (x,y)=>x.s>81&&y.s<16,reverse);
}
console.log('Rush-hour tram pairs cleared with both fleet orders:',samples,'padded samples');
`)(assert);
