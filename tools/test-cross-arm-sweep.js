'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({rakovskiMergeLine,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
// Waiting approach, exit, competing approach and optional separate exit.
const movements=[
  [953072136,953073758,953073758,22893214],
  [460104609,111639651,111639651,460109464],
  [255060358,454580589,287251039],
  [157740286,934550597,255966285],
  [404864480,672141057,951273879],
  [953080942,661793090,1093799009],
  [1093799009,661793090,953080942],
  [22896494,661793090,1093799009],
  [1093799009,953080942,953080942,661793090],
  [661793090,953080942,1093799009],
  [444904616,322427020,670306239],
  [444904616,322427020,322427020,670306239],
  [670306239,322427020,444904616],
  [670306239,322427020,444904616,670306239],
  [444904616,670306239,670306239,444904616],
  [670306239,444904616,444904616,670306239]
];
for(const [a,b,d,target=b] of movements){
 const e=g.edges.find(e=>e.sourceWayId===String(a)&&e.b.out.some(f=>f.sourceWayId===String(b)));
 const out=e.b.out.find(f=>f.sourceWayId===String(b)),cross=e.b.incoming.find(f=>f.sourceWayId===String(d));
 const exit=e.b.out.find(f=>f.sourceWayId===String(target));
 const turns=[];
 for(const kind of ['hatch','van','police','semi','taxi','sedan'])for(let lane=0;lane<cross.lanes;lane++){
   const prevOff=g.laneOffset(cross,lane,kind).off,off=g.laneOffset(exit,lane,kind).off;
   for(let i=-60;i<=60;i++)turns.push([kind,Drivers.place(i<0
      ?{kind,e:cross,next:exit,lane,off:prevOff,s:cross.len+i*.01}
      :{kind,e:exit,next:exit.b.out[0],prev:cross,prevOff,lane,off,s:i*.01})]);
 }
 if(a===1093799009&&b===953080942){
   const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic');
   const event=Drivers.__busJunctionEvents(r).find(ev=>ev.node===e.b);
   assert(event);
   for(let i=-100;i<=100;i++)turns.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:event.s+i*.01,dir:1,bay:0})]);
 }
 for(const kind of ['hatch','van','semi','taxi'])for(let lane=0;lane<e.lanes;lane++){
   const body=VehicleGeometry.size(kind).l;
   let line=g.entryStopLine(e,out,body);
   if(a===661793090){
     const traffic=new Map([[cross,[{next:out,s:cross.len-.8}]]]);
     assert.equal(g.rakovskiMergeLine(e,out,e.len,body,new Map()),0);
     assert.equal(g.rakovskiMergeLine(e,out,body+.1,body,traffic),0);
     line=g.rakovskiMergeLine(e,out,e.len,body,traffic);
   }
   assert(line>0&&line<e.len);
   const p=Drivers.place({kind,e,next:out,lane,off:g.laneOffset(e,lane,kind).off,s:e.len-line});
   for(const [k,q] of turns){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),
       k+' on '+cross.id+' clips '+kind+' waiting on '+e.id);
   }
 }
}
// On 15 November the opposite van reaches the mouth while the first
// van still owns the junction. The through trailer queues on the left.
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const edge=(id,reverse=false)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===(reverse?'reverse':'forward'));
const left=edge(322427020,true),right=edge(444904616),side=edge(670306239,true);
const car=(id,kind,e,route,d,lane,v)=>({
  id:'car:'+id,kind,e,s:e.len-d,lane,off:g.laneOffset(e,lane,kind).off,
  next:route[0],routeEdges:route,goal:route.at(-1).b,chosen:true,
  v,speed:v,distance:0,stuck:0,junctions:new Set()
});
for(const shift of [0,.12,.24])for(const reverse of [false,true]){
  const queue=[
    car(32,'semi',left,[right.twin],1.24026628,1,.65749),
    car(38,'van',edge(1223476496,true),[side,left.twin],.15188554+shift,0,.72068),
    car(71,'van',right,[side.twin,edge(1223476496)],.68865545,1,.54343)
  ];
  Drivers.fleet.push(...(reverse?queue.slice().reverse():queue));Drivers.__indexVehicles();
  const passed=new Set(),owners=new Set(),R={g:{vt:12.45},networkTrams:[],nearPeds:()=>[]};
  for(let i=0;i<240&&passed.size<3;i++){
    Drivers.update(.05,R);R.g.vt+=.05;
    for(const [j,c] of queue.entries()){
      if(Drivers.__junctionHeld(c,left.b))owners.add(c);
      if(c.e.a===left.b&&c.s>.68)passed.add(c);
      assert(!c.retiring&&!c.mapHold&&Drivers.fleet.includes(c));
      const p=Drivers.place(c);
      assert(VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang));
      for(const q of queue.slice(0,j))
        assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,q.kind,Drivers.place(q),.01),
          '15 November overlap '+c.id+' and '+q.id+' at '+i);
    }
  }
  assert.equal(owners.size,3,'15 November junction skipped');
  assert.equal(passed.size,3,'15 November queue failed to clear');
  for(const c of queue)Drivers.__releaseJunction(c);
  Drivers.fleet.length=0;Drivers.__indexVehicles();
}
`)(require('node:assert/strict'));
