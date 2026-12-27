'use strict';
// A passenger bay on Rakovski is narrower than a passing trolleybus.
// The coach must queue behind the parked driver, then let that driver
// pull out before following. Exercise both directions and return runs.
const {prefix,code}=require('./traffic-fixture-harness');
const hooks=code.replace('__busRoutes:', '__createBus:createBus,__gapClear:parkingGapClear,__busRoutes:');
new Function('assert',prefix+hooks+`
const g=new Game(),scene={g,peds:[],networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,scene);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean));
const graph=Drivers.__roundTest();
let count=0,samples=0;
for(const bay of Drivers.parkingBays.filter(q=>q.e.name==='Георги С. Раковски')){
  const e=bay.e;
  for(const r of paths){
    if(r.num!=='9')continue;
    let centre,nearest=.5;
    for(const s of r.cum){
      const p=Drivers.placeBus({r,kind:r.kind,s});
      const d=Math.hypot(p.x-bay.x,p.y-bay.y);
      if(d<nearest&&p.ux*e.dx+p.uy*e.dy>.99){centre=s;nearest=d;}
    }
    if(!centre)continue;
    for(const kind of ['hatch','taxi','sedan']){
      const lane=graph.laneOffset(e,0,kind);
      const car={id:'parking',kind,e,s:bay.entry,off:lane.off,lane:lane.idx,v:.60,speed:.28,seed:27};
      Drivers.fleet.splice(0,Infinity,car);
      Drivers.buses.length=0;
      Drivers.__indexVehicles();
      assert(Drivers.__startParking(car,bay,scene));
      for(let j=0;j<90&&car.parking.phase==='entering';j++)Drivers.update(.05,scene);
      assert.equal(car.parking.phase,'parked');
      const bus=Drivers.__createBus(r,1,0,centre-1.6);
      Drivers.buses.push(bus);
      Drivers.__indexVehicles();
      let queued=0,departure=0;
      for(let i=0;i<240;i++){
        g.vt+=.05;
        Drivers.update(.05,scene);
        const p=Drivers.placeBus(bus),q=Drivers.place(car);
        samples++;
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,bus.kind,p,.02),kind+' clipped coach '+i);
        assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang)&&VehicleGeometry.roadClear(bus.kind,p.x,p.y,p.ang));
        if(car.parking?.phase==='parked'&&bus.queueBlockerId===car.id&&bus.blockedSeconds>0){
          if(!queued){
            assert.equal(bus.waitReason,'queue');
            assert(!Drivers.__gapClear(car,bay,{nearPeds:()=>[{state:'walking'}]}),'occupied footpath');
            const reason=bus.queueBlockerId;
            bus.queueBlockerId='other';
            assert(!Drivers.__gapClear(car,bay,scene),'unrelated queue');
            bus.queueBlockerId=reason;
            const s=bus.s;
            bus.s+=.06;
            Drivers.__indexVehicles();
            assert(!Drivers.__gapClear(car,bay,scene),'insufficient rear clearance');
            bus.s=s;
            Drivers.__indexVehicles();
          }
          queued++;
        }
        if(!departure&&car.parking?.phase==='leaving')departure=i;
        if(!car.parking&&bus.s>centre+.4)break;
      }
      assert(queued>0&&departure>=80&&departure<=181,r.id+' skipped queue or exceeded parking dwell');
      assert(!car.parking&&!bay.driver&&!car.retiring&&car.s>=bay.exit);
      assert(bus.s>centre+.4&&!bus.retired&&!bus.recoveryReason,r.id+' did not follow');
      Drivers.__releaseJunction(bus);
      Drivers.__releaseJunction(car);
      count++;
    }
  }
}
assert.equal(count,24);
console.log('Rakovski parking and trolleybus release',{count,samples});
`)(require('node:assert/strict'));
