'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const routes=Drivers.__busRoutes();
const south=routes.find(r=>r.id==='9:shape:1ar9uic'),north=routes.find(r=>r.id==='9:shape:e9pyb8');
// The trailer turns from the short diagonal while the southbound
// trolleybus waits at the preceding signal (seed 42, 38.35 seconds).
const departure=edge(451756746,'reverse');
const approach=departure.a.incoming.find(a=>a.sourceWayId==='1128202025');
const stop=Drivers.__busJunctionEvents(south).find(q=>q.node.x===departure.a.x&&q.node.y===departure.a.y&&q.dy>.85);
const coach=Drivers.placeBus({r:south,kind:'trolleybus',s:stop.s-stop.setback-VehicleGeometry.size('trolleybus').l,dir:1,bay:0});
for(let lane=0;lane<departure.lanes;lane++){
 const off=g.laneOffset(departure,lane,'semi').off,prevOff=g.laneOffset(approach,lane,'semi').off;
 for(let i=0;i<=60;i++){
  const p=Drivers.place({kind:'semi',e:departure,prev:approach,prevOff,off,lane,s:i*.01});
  assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'trolleybus',coach,.01),'Rakovski trailer clipped coach at '+i);
 }
}
// Test both trips and both return paths against the opposing queue.
for(const [back,paths,centre] of [[false,[south,north.returnPath],43.5],[true,[north,south.returnPath],82.25]]){
  const e=back?edge(451756746,'reverse'):edge(953078700);
  const next=back?edge(953078700,'reverse'):edge(451756746);
  assert.equal(e.b,next.a);
  for(const r of paths){
    const bus=s=>Drivers.placeBus({r,kind:'trolleybus',s,dir:1,bay:0});
    const held=bus(centre-.363);
    assert(Math.hypot(held.x-e.b.x,held.y-e.b.y)<.6,r.id+' moved away from fixture');
    const sweep=Array.from({length:201},(_,i)=>bus(centre+(i-100)*.01));
    for(const kind of ['hatch','sedan','police','taxi','van','semi']){
      const off=g.laneOffset(e,0,kind).off,exit=g.laneOffset(next,0,kind).off;
      const car=d=>Drivers.place(d<0?{kind,e,next,s:e.len+d,lane:0,off}:
        {kind,e:next,prev:e,prevOff:off,s:d,lane:0,off:exit});
      const waiting=car(-g.entryStopLine(e,next,VehicleGeometry.size(kind).l));
      const clear=(a,b)=>!VehicleGeometry.vehicleFootprintsOverlap(kind,a,'trolleybus',b,.01);
      let previous;
      for(const [i,q] of sweep.entries()){
        const a=car((i-100)*.01),where=kind+' vs '+r.id+' sample '+i;
        if(previous){
          const dx=a.x-previous.x,dy=a.y-previous.y;
          assert(dx*Math.cos(a.ang)+dy*Math.sin(a.ang)>0,'backward step '+where);
          assert(Math.hypot(dx,dy)<.015,'discontinuous step '+where);
        }
        previous=a;
        assert(clear(waiting,q),'queued car '+where);
        assert(clear(a,held),'queued trolleybus '+where);
        assert(VehicleGeometry.roadClear(kind,a.x,a.y,a.ang),'off road '+where);
      }
    }
  }
}
`)(assert);
console.log('Rakovski queues clear both trolleybus 9 directions');
