#!/usr/bin/env python3
"""Render a production citizen boarding and alighting on a real Sofia bus run."""
import asyncio
import json
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "game" / "index.html").as_uri()
OUT = ROOT / "dist" / "visual" / "phase6-bus-journey"

SETUP = r"""() => {
  const g=__sn.game,R=__sn.renderer;
  SofiaLive.fleetPolicy='offline';SofiaLive.stop();
  g.reset();g.tutorial=99;g.pop=500;__sn.UI.afterChange();
  document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;
  // The starter neighbourhood's useful transfer is N1. Advance to
  // 23:57 on the first game day and dispatch from the real timetable.
  g.t=7*TURN_SEC;TransitCalendar.sync(g);
  Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);
  if(!Drivers.visibleBuses.some(b=>b.num==='N1'&&!b.finishing))
    throw new Error('Scheduled N1 did not dispatch');
  let fixture=null;
  outer: for(const bus of Drivers.visibleBuses){
    if(bus.source==='live'||bus.source==='stale'||bus.finishing)continue;
    for(const board of bus.r.stops){
      for(const destination of bus.r.stops){
        if(destination.s-board.s<20)continue;
        for(const target of g.buildings){
          if(target.state==='build')continue;
          const d=R.doorOf(target);
          if(Math.hypot(d.x-destination.x,d.y-destination.y)>6)continue;
          const start=R.busStopAccess({x:board.x,y:board.y},board,{x:board.x,y:board.y});if(!start)continue;
          const rider=R.makePed(start.x,start.y);
          // Match the route contract. Walking speed changes the benefit of a ride.
          rider.sp=.4;
          Object.assign(rider,{x:start.x,y:start.y,gone:false,citizenSlot:0,citizenId:'representative:0',citizenLifecycle:'active',routineActivity:'work',routinePhase:Citizens.period(g.t,0).key,routineBuilding:target,routineBuildingKey:Citizens.key(target),routineTime:g.t,routineWeather:g.weather,routineCount:g.buildings.length,routineRevision:g.citizenRevision,routineRoadRevision:g.roadRevision,routineLockRevision:g.citizenLockRevision,routineTripElapsed:0,dest:target,tx:d.x,ty:d.y,state:'walk',inTransit:false});
          Object.assign(bus,{s:board.s-.3,dir:1,v:.48,wait:0,layover:0,retired:false});
          const plan=R.planCitizenBusTransit(rider);
          if(plan&&plan.vehicleId===bus.id&&plan.runId===bus.r.id){
            const plannedBoard=bus.r.stops.find(stop=>Math.abs(stop.s-plan.boardStop.s)<.01);
            const plannedDestination=bus.r.stops.find(stop=>Math.abs(stop.s-plan.destinationStop.s)<.01);
            if(plannedBoard&&plannedDestination)fixture={bus,board:plannedBoard,destination:plannedDestination,target,start:plan.boardAccess,d,rider,plan};
            if(fixture)break outer;
          }
        }
      }
    }
  }
  if(!fixture)throw new Error('No automatically selected beneficial real bus journey visual fixture');
  const {bus,board,destination,target,start,d,rider,plan}=fixture;
  Drivers.buses.splice(0,Drivers.buses.length,bus);Drivers.fleet.splice(0);
  Object.assign(bus,{s:board.s,dir:1,wait:100,layover:0,retired:false,bay:1,passengers:[],stop:bus.r.stops.indexOf(board)});
  R.networkTrams=[];
  Drivers.update(0,R);
  Object.assign(rider,{x:start.x,y:start.y,gone:false,citizenSlot:0,citizenId:'representative:0',citizenLifecycle:'active',routineActivity:'work',routinePhase:Citizens.period(g.t,0).key,routineBuilding:target,routineBuildingKey:Citizens.key(target),dest:target,tx:d.x,ty:d.y,state:'walk',inTransit:false});
  Drivers.updatePedestrianCrossing(rider,false);rider.crossingJunction=null;rider.crossingMovement=null;rider.crossingEmergencyId=null;rider.crossingEmergencyOwner=null;rider.clearanceVehicle=null;
  rider.transitPlan=plan;
  R.peds=[rider];
  const pose=Drivers.placeBus({...bus,s:board.s,bay:1});
  if(plan.vehicleId!==bus.id||plan.runId!==bus.r.id)throw new Error('Automatic plan lost its production bus/run');
  // Keep the staged street fixed while SwiftShader captures frames.
  // An unrelated RAF must not advance the rider, repopulate traffic or
  // replace the planned departure between reservation and boarding.
  rider.transitLeg='waiting';rider.state='routineWait';
  const door=Drivers.busDoorPoint(pose,board,bus.kind,0,0,bus);
  Object.assign(bus,{s:board.s-.001,wait:0,stop:bus.r.stops.indexOf(board)-1,stopProfileSpeed:.1});
  Drivers.update(.05,R);
  if(!bus.pendingDoors||rider.boarding)throw new Error('Coach admitted a rider before opening');
  for(let i=0;i<10&&bus.pendingDoors;i++){
    if(rider.boarding)throw new Error('Passenger crossed a closed door');
    Drivers.update(.05,R);
  }
  if(!rider.boarding||rider.boardingVehicle!==bus||Math.hypot(rider.tx-door.x,rider.ty-door.y)>1e-5)
    throw new Error('Safe boarding reservation failed '+JSON.stringify({bus:bus.id,start,pose}));
  if(bus.doorOpen!==1)throw new Error('Coach door did not open');
  R.update=()=>{};
  R.centerOn((start.x+pose.x)/2,(start.y+pose.y)/2);R.zoomTo(2.1,R.w/2,R.h/2,0);
  __sn.UI.open3D(true);Sofia3D.setTarget((start.x+pose.x)/2,(start.y+pose.y)/2);Object.assign(Sofia3D.cam,{ty:.12,dist:2.6,pitch:.93,yaw:Math.PI/4,persp:true});Sofia3D.rebuild();
  document.getElementById('dock').style.display='none';
  window.__citizenBusJourney={rider,bus,board,destination,target,start,door:d};
  return {bus:bus.id,run:bus.r.id,board,destination,start};
}"""

ALIGHT = r"""() => {
  const {rider,bus,destination}=window.__citizenBusJourney;
  Object.assign(bus,{s:destination.s-.001,dir:1,bay:1,wait:0,stop:bus.r.stops.indexOf(destination)-1,
    doorOpen:0,boarders:null,stopProfileSpeed:.1});
  if(!rider.inTransit||!rider.gone||bus.passengers.length!==1||bus.passengers[0]!==rider)
    throw new Error('Passenger identity changed before alighting');
  Drivers.update(0,__sn.renderer);
  const before=bus.passengers.length;
  Drivers.update(.05,__sn.renderer);
  if(!bus.pendingDoors||!rider.inTransit)throw new Error('Passenger left before opening');
  for(let i=0;i<10&&bus.pendingDoors;i++){
    if(!rider.inTransit)throw new Error('Passenger crossed a closed door');
    Drivers.update(.05,__sn.renderer);
  }
  if(bus.doorOpen!==1)throw new Error('Exit door did not open');
  const count=before-bus.passengers.length;
  const exit=Drivers.busDoorPoint(Drivers.placeBus(bus),destination,bus.kind,1,.145,bus);
  if(Math.hypot(rider.x-exit.x,rider.y-exit.y)>1e-5)throw new Error('Alighting missed door');
  // Follow the same passenger off the vehicle using the reserved
  // production path. Capture the street side of the door.
  const x=rider.x,y=rider.y,coach=Drivers.placeBus(bus);
  for(let i=0;i<60&&Math.hypot(rider.x-x,rider.y-y)<.35;i++)
    __sn.renderer.moveTo(rider,rider.tx,rider.ty,.05,.1);
  const across=(rider.y-coach.y)*coach.ux-(rider.x-coach.x)*coach.uy;
  if(across<=VehicleGeometry.size(bus.kind).w+.1||__sn.renderer.onCarriageway(rider.x,rider.y)||
     __sn.renderer.onTrack(rider.x,rider.y)||rider.clearanceVehicle)
    throw new Error('Rider failed to clear the road through the kerb-side door');
  __sn.renderer.centerOn(destination.x,destination.y);__sn.renderer.zoomTo(2.1,__sn.renderer.w/2,__sn.renderer.h/2,0);
  return {count,coach,x:rider.x,y:rider.y,visible:!rider.gone&&__sn.renderer.peds.includes(rider),state:rider.state,run:bus.r.id,stop:destination};
}"""

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch(args=["--allow-file-access-from-files","--autoplay-policy=no-user-gesture-required"])
        page=await browser.new_page(viewport={"width":900,"height":700},device_scale_factor=1)
        page.on("pageerror",lambda e: errors.append(str(e)))
        await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await page.goto(URL);await page.wait_for_timeout(1200)
        try: await page.get_by_role("button",name="Let's build").click(timeout=1500)
        except Exception: pass
        await page.wait_for_timeout(500)
        setup=await page.evaluate(SETUP)
        await page.wait_for_function("() => Sofia3D.diag.crowd.rig.near===1")
        await page.screenshot(path=str(OUT/"01-boarding.png"),clip={"x":280,"y":160,"width":420,"height":380})
        steps=await page.evaluate("""() => {const {rider,bus}=window.__citizenBusJourney;if(!rider.boarding||rider.boardingVehicle!==bus)throw new Error('Lost boarding reservation');let n=0;while(Math.hypot(rider.tx-rider.x,rider.ty-rider.y)>=.1&&n<400){__sn.renderer.moveTo(rider,rider.tx,rider.ty,.05,.1);n++;}const state={n,distance:Math.hypot(rider.tx-rider.x,rider.ty-rider.y),boarding:rider.boarding,hasVehicle:!!rider.boardingVehicle,hasPlan:!!rider.transitPlan,x:rider.x,y:rider.y,tx:rider.tx,ty:rider.ty};if(n>=400||!__sn.renderer.completeBoarding(rider))throw new Error('Reserved boarding action did not complete '+JSON.stringify(state));return n;}""")
        await page.wait_for_function("() => Sofia3D.diag.crowd.rig.near===0")
        await page.screenshot(path=str(OUT/"02-onboard.png"),clip={"x":280,"y":160,"width":420,"height":380})
        state=await page.evaluate("""() => {const j=window.__citizenBusJourney,b=j.bus,p=j.rider;return {onboard:b.passengers?.includes(p)||false,inTransit:!!p.inTransit,visibleBodies:__sn.renderer.peds.filter(q=>q.citizenSlot===0&&!q.gone).length,bus:b.id};}""")
        if not state["onboard"] or not state["inTransit"] or state["visibleBodies"]:
            raise AssertionError(f"Inconsistent onboard passenger state {state}")
        await page.evaluate('__sn.UI.openCitizenActivity()')
        await page.locator('.resident-trips summary').click()
        line=await page.evaluate("""() => T('resident_line',{line:window.__citizenBusJourney.bus.num,stops:''})""")
        assert line in await page.locator('.resident-trips li').first.inner_text()
        await page.screenshot(path=str(OUT/"02-resident-service.png"))
        await page.locator('.modal-back .m-close').last.click()
        alight=await page.evaluate(ALIGHT)

        if alight["count"]!=1 or not alight["visible"]:
            raise AssertionError(f"Passenger failed to alight {alight}")
        await page.wait_for_timeout(300)
        await page.evaluate("""() => {const p=__sn.renderer.peds.find(q=>q.citizenSlot===0),b=Drivers.placeBus(window.__citizenBusJourney.bus);Sofia3D.setTarget(p.x,p.y);Object.assign(Sofia3D.cam,{ty:.12,dist:1.9,pitch:.62,yaw:Math.atan2(p.x-b.x,p.y-b.y),persp:true});Sofia3D.rebuild();}""")
        await page.wait_for_function("() => Sofia3D.diag.crowd.rig.near===1")
        await page.screenshot(path=str(OUT/"03-alighted.png"))
        after=await page.evaluate("""() => {const p=__sn.renderer.peds.find(q=>q.citizenSlot===0);return {visible:!!p&&!p.gone,state:p?.state,passengers:Drivers.buses[0].passengers?.length||0};}""")
        await browser.close()
    if errors: raise AssertionError(f"Browser page errors: {errors[:5]}")
    if not after["visible"] or after["state"]!="walk" or after["passengers"]:
        raise AssertionError(f"Production browser alight visual state is inconsistent: {after}")
    print(json.dumps({"fixture":setup,"boardingSteps":steps,"boarding":state,"door":alight,"alighted":after,"screenshots":str(OUT),"pageErrors":errors},indent=2))

asyncio.run(main())
