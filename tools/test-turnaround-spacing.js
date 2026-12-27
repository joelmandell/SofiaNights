'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.id==='osm:255061237:segment:0:forward');
const [a,b]=Drivers.fleet;
Drivers.buses.length=0;Drivers.fleet.splice(2);
for(const kind of ['hatch','police','van','taxi','sedan']){
 for(const c of [a,b]){
  Drivers.__releaseJunction(c);
  const k=c===a?kind:'police';
  Object.assign(c,{kind:k,e,s:e.len-(c===a?.6:1.12),lane:0,off:g.laneOffset(e,0,k).off,next:e.twin,chosen:true,
   prev:null,parking:null,routeEdges:[e.twin],v:c===a?.48:.73,speed:.48,distance:0,stuck:0,junctions:new Set()});
 }
 for(let i=0;i<130;i++){
  Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(a),b.kind,Drivers.place(b)),kind+' contact '+i);
 }
 assert(a.distance>1.5&&b.distance>1.5,kind+' stalled');
}
`)(assert);
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.id==='osm:255061237:segment:0:forward');
const incoming=e.a.incoming.find(q=>q!==e.twin);
const [a,b]=Drivers.fleet;
Drivers.buses.length=0;Drivers.fleet.splice(2);
for(const c of [a,b]){
 const kind=c===a?'hatch':'police',arm=c===a?incoming:e.twin;
 Object.assign(c,{kind,e:arm,s:arm.len-(c===a?.24:.68),lane:0,off:g.laneOffset(arm,0,kind).off,next:e,chosen:true,
   prev:null,parking:null,routeEdges:[e],v:c===a?.645:.552,speed:.42,distance:0,stuck:0,junctions:new Set()});
}
for(let i=0;i<120;i++){
 Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b)),'merge contact '+i);
}
assert(a.distance>1.5&&b.distance>1.5,'merge stalled');
`)(assert);
// A return and a right turn share the only usable exit. On the second
// road the final bend cannot hold even a hatchback clear of that return.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),[a,b]=Drivers.fleet,templates=[{...a},{...b}];
Drivers.buses.length=0;Drivers.fleet.splice(2);
let runs=0;
for(const [id,way] of [['414615526:segment:0',255061237],['685945436:segment:2',255070977]]){
  const turn=g.edges.find(e=>e.id==='osm:'+id+':forward');
  const exit=turn.b.out.find(q=>q.sourceWayId===String(way)),back=exit.twin;
  const prev=turn.len<.75?turn.a.incoming[0]:null;
  const kinds=['hatch','taxi','police','van','sedan'];
  for(const entry of kinds)for(const returning of kinds)for(let lane=0;lane<turn.lanes;lane++){
    assert(g.legalTurn(turn,exit,entry)&&g.legalTurn(back,exit,returning));
    for(const lead of [false,true]){
      const label=[id,entry,returning,lane,lead].join(' ');
      for(const [car,kind,arm,index,d,v] of [
        [a,entry,prev||turn,lane,.75-(prev?turn.len:0),lead ? .44 : .55],
        [b,returning,back,0,lead ? .668 : 1.19,.55]
      ]){
        Drivers.__releaseJunction(car);
        const next=car===a&&prev?turn:exit;
        Object.assign(car,templates[car===a?0:1],{kind,e:arm,s:arm.len-d,lane:index,off:g.laneOffset(arm,index,kind).off,
          next,chosen:true,prev:null,parking:null,routeEdges:next===exit?[exit]:[turn,exit],v,speed:v,
          distance:0,stuck:0,junctions:new Set(),waitReason:null,retiring:null});
      }
      const cleared=new Set();
      for(let i=0;i<120;i++){
        Drivers.update(.05,{g:{vt:(runs*120+i)*.05},nearPeds:()=>[],networkTrams:[]});
        for(const c of [a,b]){
          if(c.e===exit&&c.s>.25)cleared.add(c);
          assert(!c.retiring&&Drivers.fleet.includes(c),label+' removed');
        }
        assert(!VehicleGeometry.vehicleFootprintsOverlap(entry,Drivers.place(a),returning,Drivers.place(b),.02),label+' contact '+i);
        if(cleared.size===2)break;
      }
      assert(cleared.size===2,label+' stalled');
      assert([...cleared][0]===(lead?b:a),label+' wrong priority');
      runs++;
    }
  }
}
assert.equal(runs,200);
console.log('Shared turnaround exit approaches',{runs});
`)(assert);
// The stopped feeder's tail reaches back past the previous short curve.
// Queue the sedan behind it, even while the hatch is two links ahead.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),[a,b,c]=Drivers.fleet;
Drivers.buses.length=0;Drivers.fleet.splice(3);
const edge=(way,n=0)=>g.edges.find(e=>e.id==='osm:'+way+':segment:'+n+':forward');
const stem=edge(1378906850),bend=edge(685945436),prev=edge(685945436,1),turn=edge(685945436,2);
const back=edge(255070977,1),exit=back.twin;
for(const [car,kind,arm,d,v,route] of [
  [a,'hatch',prev,.33,.633,[turn,exit]],
  [b,'sedan',back,.65,.38,[exit]],
  [c,'sedan',stem,.30,.638,[bend,prev,turn,exit]]
]){
  Object.assign(car,{kind,e:arm,s:arm.len-d,lane:0,off:g.laneOffset(arm,0,kind).off,
    next:route[0],chosen:true,prev:null,parking:null,routeEdges:route,v,speed:v,
    distance:0,stuck:0,junctions:new Set(),waitReason:null,retiring:null});
}
let waiting=false;
const cleared=new Set();
for(let i=0;i<240;i++){
  Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
  if(c.waitReason==='queue'&&c.e===stem&&a.e===prev)waiting=true;
  for(const car of [a,b,c]){
    if(car.e===exit&&car.s>.25)cleared.add(car);
    assert(!car.retiring&&Drivers.fleet.includes(car));
  }
  for(const [x,y] of [[a,b],[a,c],[b,c]]){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(x.kind,Drivers.place(x),y.kind,Drivers.place(y)),[x.id,y.id,i].join(' '));
  }
  if(cleared.size===3)break;
}
assert(waiting&&cleared.size===3,'short curve queue failed to clear');
`)(assert);
