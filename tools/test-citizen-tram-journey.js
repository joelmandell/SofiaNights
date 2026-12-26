'use strict';
// Exercise a real GTFS-shaped tram 6 departure in isolation. Keep production
// platforms, rail geometry, seat accounting and the crossing controller.
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.refreshVehicleIndex();
Trams.fit(0,GRID);
const tr=Trams.passengerServices().find(t=>t.id==='tram:sim:TM32:1:1');
assert(tr&&tr.dir===1&&String(tr.num)==='6');
const board=tr.r.stops.find(s=>s.n==='УЛ. ПИРОТСКА');
const end=tr.r.stops.find(s=>s.n==='ПЛ. МАКЕДОНИЯ');
assert(board&&end&&board.s<end.s);
const origin=R.tramStopAccess(tr,board,board);
const target=g.placeNear('kiosk',end.x,end.y,true,true).b;
target.state='idle';
for(const q of Trams.__fleet())if(q!==tr)q.parked=true;
R.networkTrams=Trams.list();R.tramServices=Trams.passengerServices();
tr.s=board.s-.59;
const door=R.doorOf(target),p=R.makePed(origin.x,origin.y);
Object.assign(p,{citizenSlot:0,citizenLifecycle:'active',routineActivity:'work',routinePhase:Citizens.period(g.t,0).key,
  routineBuilding:target,routineBuildingKey:Citizens.key(target),dest:target,tx:door.x,ty:door.y,state:'walk',sp:.4});
R.peds=[p];
const path=R.pedRoute(p,p.tx,p.ty);
const plan=R.planCitizenTransit(p,path);
assert.equal(plan.kind,'tram');assert.equal(plan.vehicleId,tr.id);assert.equal(plan.runId,tr.runId);
assert.equal(plan.dir,tr.dir);assert.equal(plan.boardStop.s,board.s);assert.equal(plan.destinationStop.s,end.s);
assert.equal(R.boardingOpen(tr),false);
tr.finishing=true;assert.equal(R.planCitizenTransit(p,path),null);tr.finishing=false;
const originalDir=tr.dir;tr.dir=-1;assert.equal(R.planCitizenTransit(p,path),null);tr.dir=originalDir;
tr.passengers=Array.from({length:12},(_,i)=>({citizenSlot:i+1,inTransit:true,transitPlan:{...plan}}));
assert.equal(R.planCitizenTransit(p,path),null);
tr.passengers=[];
R.startCitizenRoute(p);
const wrapped=R.tramStopAccess.bind(R);
let blocked=0,boarded=false,alighted=false,approached=false,waited=false,maxStep=0;
R.tramStopAccess=(vehicle,stop,origin,exiting)=>{
  if(exiting&&stop===end&&blocked<2){
    assert(tr.doorOpen>=.95&&tr.passengers.includes(p)&&!R.peds.includes(p));
    blocked++;
    return null;
  }
  return wrapped(vehicle,stop,origin,exiting);
};
for(let step=0;step<2800;step++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  R.updateTramPassengers();
  R.buildPedGrid();
  if(p.boarding){
    approached=true;
    assert.equal(p.boardingVehicle,tr);
    assert.equal(tr.at,board);
    assert.equal(tr.passengers.length,0);
    if(Math.hypot(p.tx-p.x,p.ty-p.y)<.1){
      assert(R.completeBoarding(p));R.retireDepartedPeds();
      boarded=true;
      assert.deepEqual(tr.passengers,[p]);assert(!R.peds.length&&!p.crossingJunction);
      assert(!Trams.fit(1,GRID-1),'occupied fleet was replaced');
      Citizens.snapshotLocks(g,R.peds,R.tramServices);
      assert.equal(g.citizenLocks.get(p.citizenSlot),target);
      const trip=Citizens.journey(g,p,new Map([[tr.id,tr]]));
      assert.equal(trip.state,'riding');assert.equal(trip.line,'6');
      assert.deepEqual(Citizens.representatives(R.peds,R.tramServices),[p]);
      const old=SofiaLive;
      SofiaLive={...old,covered:kind=>kind==='tram',list:()=>[
        {id:'live:same',replacementId:tr.id,num:tr.num,source:'live'},
        {id:'live:other',replacementId:null,num:tr.num,source:'live'}]};
      const shown=Trams.list();
      assert(shown.some(x=>x.id===tr.id)&&shown.some(x=>x.id==='live:other')&&!shown.some(x=>x.id==='live:same'));
      SofiaLive=old;
    }
  }
  if(!p.inTransit){
    if(boarded&&!alighted){
      assert.equal(tr.at,end);assert.equal(blocked,2);
      assert.equal(tr.passengers.length,0);assert.deepEqual(R.peds,[p]);
      assert.equal(p.clearanceVehicle,tr);
      const portal=Drivers.busDoorPoint(Trams.passengerPose(tr),end,'tram',1,.145,tr);
      assert(Math.hypot(p.x-portal.x,p.y-portal.y)<1e-8);
      alighted=true;
    }
    const x=p.x,y=p.y;
    R.updatePed(p,.05);
    if(p.transitLeg==='waiting')waited=true;
    maxStep=Math.max(maxStep,Math.hypot(p.x-x,p.y-y));
  }else assert(!R.peds.includes(p)&&tr.passengers[0]===p);
  if(p.state==='inside')break;
}
assert(waited&&approached&&boarded&&alighted);
assert.equal(p.state,'inside');
assert.equal(p.dest,target);assert.equal(p.transitPlan,null);
assert(maxStep<.04&&!p.crossingJunction&&!p.clearanceVehicle);
console.log('Tram',tr.num,board.n,end.n,{blocked,maxStep});
`)(require('node:assert/strict'));
