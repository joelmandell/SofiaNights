'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const routes=Drivers.__busRoutes();
const south=routes.find(r=>r.id==='9:shape:1ar9uic'),north=routes.find(r=>r.id==='9:shape:e9pyb8');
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
