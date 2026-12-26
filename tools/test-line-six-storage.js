'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__shortRoom:shortLinkRoom,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest();
for(const [way,segment,out,route,at] of [
  [882277033,0,157691258,'6:shape:1qtayt6',125.47],
  [672354312,1,81104257,'7:shape:1xxims1:network-return',61.45]
]){
  const link=g.edges.find(e=>e.id==='osm:'+way+':segment:'+segment+':forward');
  const prev=link.a.incoming[0],exit=link.b.out.find(e=>e.sourceWayId===String(out));
  const r=Drivers.__busRoutes().flatMap(q=>[q,q.returnPath]).find(r=>r?.id===route);
  const poses=[];
  for(let i=-100;i<=130;i++)for(const bay of [0,.5,1]){
    poses.push(Drivers.placeBus({r,kind:r.kind,s:at+i*.01,dir:1,bay}));
  }
  const green=t=>Drivers.phase(link.b.signal,link.dx,link.dy,t).green;
  const times=Array.from({length:160},(_,i)=>i/10);
  for(const kind of ['semi','van','sedan','police','hatch','taxi']){
    const body=VehicleGeometry.size(kind).l;
    const upstream=way===672354312||kind==='semi',e=upstream?prev:link;
    for(let lane=0;lane<e.lanes;lane++){
      const off=g.laneOffset(e,lane,kind).off;
      const c={kind,e,lane,off,next:upstream?link:exit,routeEdges:[link,exit],
        v:.62,speed:0,distance:0,stuck:0,junctions:new Set(),s:0};
      if(upstream){
        const admit=t=>Drivers.__shortRoom(c,e.len-c.s,body,t,null,Infinity,.05);
        const red=times.find(t=>!green(t));
        for(;c.s<e.len;c.s+=.01){
          const room=admit(red);
          if(Number.isFinite(room)){c.s+=room;break;}
        }
        assert(c.s<e.len&&c.waitReason==='signal');
        const arrival=(e.len-c.s+link.len)/c.v+.35;
        assert.equal(admit(times.find(t=>green(t)&&green(t+arrival))),Infinity);
        assert(Drivers.__junctionHeld(c,link.b));
        if(way===672354312){
          const toExit=e.len-c.s+link.len;
          c.distance=toExit+.95;
          assert(Drivers.__junctionHeld(c,link.b),'released inside the opposing trolleybus sweep');
          c.distance=toExit+1.11;
          assert(!Drivers.__junctionHeld(c,link.b),'kept the crossing after clearing the bend');
        }
        Drivers.__releaseJunction(c);
      }else{
        c.s=e.len-g.entryStopLine(e,exit,body);
        c.prev=prev;
        c.prevOff=g.laneOffset(prev,lane,kind).off;
      }
      const p=Drivers.place(c);
      assert(c.s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
      assert(!poses.some(b=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,b,.015)),
        kind+' in '+route+' path in lane '+lane);
    }
  }
}
`)(require('node:assert/strict'));
