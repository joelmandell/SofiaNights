'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prefix,code}=require('./traffic-fixture-harness');
const profiles=fs.readFileSync(require.resolve('../game/js/vehicleassets.js'),'utf8');
new Function('assert',prefix+code+profiles+`
Drivers.update(.001,null);
Drivers.seed(120);
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const initial=new Map(),progress=new Map(),crossed=new Set();
let connectors=0,admitted=0;
for(let step=0;step<320;step++){
  Drivers.update(.05,R);R.g.vt+=.05;
  const rows=Drivers.roadTrips(),byId=new Map(rows.map(r=>[r.vehicleId,r]));
  assert.equal(byId.size,rows.length);
  for(const car of Drivers.fleet){
    if(car.retiring)continue;
    const r=byId.get(car.id);
    assert(r&&r.routeId===car.id+':trip:'+car.trip);
    assert.equal(r.laneId,car.e.stableId+':lane:'+car.lane);
    if(car.next){
      assert.equal(r.nextLaneId,car.next.stableId+':lane:'+Math.min(car.lane,car.next.lanes-1));
      assert.equal(r.connectorId,r.laneId+'>'+r.nextLaneId);connectors++;
    }else assert.equal(r.connectorId,null);
    const signature=[r.kind,SofiaVehicles.variant(r.kind,r.variant).id,r.paint].join('/');
    if(!initial.has(car.id)){
      initial.set(car.id,signature);
      if(step>0)admitted++;
    }
    assert.equal(signature,initial.get(car.id));
    const prior=progress.get(car.id);
    if(prior){
      assert(r.travelTiles>=prior.travelTiles&&r.alongTiles>=0);
      if(r.edgeId!==prior.edgeId){
        if(prior.nextLaneId)assert.equal(r.laneId,prior.nextLaneId);
        crossed.add(car.id);
      }
    }
    progress.set(car.id,r);
  }
  if(step%40===0){
    // Exercise both iteration orders without altering the published trips.
    Drivers.fleet.reverse();
    const again=Drivers.roadTrips().reverse();
    Drivers.fleet.reverse();
    assert.deepEqual(again,rows);
    rows[0].paint='test';rows[0].laneId='test';
    assert.deepEqual(Drivers.roadTrips(),again);
  }
}
assert(connectors>100&&crossed.size>10&&admitted>0);
console.log({actors:initial.size,crossed:crossed.size,admitted,connectors});
`)(assert);
