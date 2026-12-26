'use strict';
/* First-person input and camera locomotion, independent of WebGL and economy.
   Compass headings are clockwise from north: x=east, y=south.
   Geography is 25 m/tile; the eye follows the deliberately enlarged street
   actor scale used by the existing city art, not a second set of meshes. */
const WalkCamera = (() => {
  // Presentation preference is deliberately isolated from the gameplay save.
  const MOTION_PREFERENCE_KEY='sofianights.preference.reducedMotion.v1';
  const RAD=Math.PI/180, EYE=WorldScale.eyeHeight, STRIDE=WorldScale.toTiles(WorldScale.strideMetres), MANUAL_TAP=WorldScale.toTiles(WorldScale.manualTapMetres), MAX_PENDING=MANUAL_TAP*4, SENSOR_STALE_MS=3000;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const delta=(a,b)=>wrap(b-a);
  function discHitsRect(x,y,r,rect){
    if(!rect||![x,y,r,rect.x,rect.y].every(Number.isFinite)||r<0)return true;
    const w=Number.isFinite(rect.w)&&rect.w>0?rect.w:1;
    const h=Number.isFinite(rect.h)&&rect.h>0?rect.h:1;
    const dx=Math.max(rect.x-x,0,x-(rect.x+w));
    const dy=Math.max(rect.y-y,0,y-(rect.y+h));
    return dx*dx+dy*dy<=r*r;
  }
  function browserHeading(e){
    if(Number.isFinite(e.webkitCompassHeading)&&e.webkitCompassHeading>=0)return e.webkitCompassHeading;
    if(!e.absolute||!Number.isFinite(e.alpha)||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return null;
    const a=e.alpha*RAD,b=e.beta*RAD,g=e.gamma*RAD;
    // Projection of the rear camera axis (-Z) into the horizontal plane.
    const east=-(Math.cos(a)*Math.sin(g)+Math.sin(a)*Math.sin(b)*Math.cos(g));
    const north=-(Math.sin(a)*Math.sin(g)-Math.cos(a)*Math.sin(b)*Math.cos(g));
    if(Math.hypot(east,north)>.25)return (Math.atan2(east,north)/RAD+360)%360;
    const rotation=typeof screen!=='undefined'&&screen.orientation?screen.orientation.angle||0:0;
    return (360-e.alpha-rotation+720)%360;
  }
  function create(){
    let world=null,steer=0,move=0,raw=null,offset=0,pending=0,pendingSpeed=WorldScale.stepWalkMetresPerSecond,phase=0,blocked=false,blockedReason='',crossing=null,crossingActor=null;
    let x=0,y=0,heading=0,target=0,pitch=.05,bob=0,speed=0,active=false,follow=true,source='manual',lastSensor=-Infinity,sensorCutoff=-Infinity,reducedMotion=false,sensitivity=1;
    let worldRevision=null,recoveryFailed=false,controller=null,sideSpeed=0;
    function resetController(){
      sideSpeed=0;
      controller?.reset();
    }
    let footfalls=0,strideProgress=0;
    function travelFoot(distance,manual){
      // Held controls cover exaggerated city distances. Preserve a human
      // cadence at that speed while sensor steps keep the geographic stride.
      const stride=manual?WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond*.42):STRIDE;
      strideProgress+=distance/stride;
      if(strideProgress>=1-1e-8){footfalls++;strideProgress=Math.max(0,strideProgress-1);}
      phase=strideProgress*Math.PI*2;
    }
    let routeTail=null,upcomingTurn=null,avoidCrossings=false;
    let search=null,destination=null,walkRoute=[],walkRouteAt=0,walkRouteRevision=-1,walkRouteReachable=false,walkRouteOrigin=null,walkRouteAttempt=null;
    // Interior coordinates stay local. Traffic, map navigation and recovery
    // retain the actual pavement position outside the selected entrance.
    let room=null;
    // Keep a stable vehicle key across refreshed position snapshots. The player
    // never owns a fleet actor and cannot extend dwell or change the timetable.
    let ride=null,rideEnd='',waiting=null;
    function boardable(){
      if(!active||room||ride||crossing||!terrainPass(x,y))return null;
      const car=world.boardable?.(x,y);
      return car&&!car.terminal?car:null;
    }
    function board(id){
      if(waiting&&id===waiting.id){waiting=null;return true;}
      const car=boardable();
      if(!car||car.id!==id)return false;
      if(!car.stop){waiting={id:car.id,num:car.num,kind:car.kind,age:0};return true;}
      return startRide(car);
    }
    function startRide(car){
      waiting=null;
      if(!car.stop||car.terminal)return false;
      if(car.outer&&world.ridePathClear&&!world.ridePathClear({x,y},car)){
        rideEnd='blocked';return false;
      }
      ride={...car,base:car.bearing,age:0,stationAge:0,requested:false,skip:car.stop,
        visits:0,opening:1,warned:false,previousStop:car.stop};
      resetController();
      strideProgress=phase=0;rideEnd='';move=pending=speed=bob=0;blocked=false;blockedReason='';
      heading=target=wrap(car.bearing-.37);pitch=.055;
      if(raw!==null)offset=wrap(target-raw);
      return true;
    }
    function alight(){
      const q=world.exitPoint(ride,(a,b)=>terrainPass(a,b)&&pass(a,b));
      if(!q){
        if(!ride.warned)rideEnd='unsafe';
        ride.warned=true;
        return false;
      }
      x=q.x;y=q.y;ride=null;rideEnd='arrived';worldRevision=world.walkRouteRevision?.()??null;
      resetController();move=pending=speed=bob=0;pitch=.05;
      updateWalkRoute();
      return true;
    }
    function rideStep(dt){
      const car=world.rideVehicle(ride);
      // The service may leave while its last landing is obstructed.
      // Try the same door again as the vehicle clears. Never follow it
      // to a depot, a retirement pose or an unrelated departure.
      if(ride.terminal&&ride.stop&&car?.stop!==ride.stop){
        if(!alight()){ride=null;rideEnd='blocked';recoveryFailed=true;resetController();}
        return;
      }
      if(!car||Math.hypot(car.x-ride.x,car.y-ride.y)>2||
         (ride.outer&&world.ridePathClear&&!world.ridePathClear(ride,car))){
        // A retired trip or obstructed track cannot supply a safe next
        // pose. Recover from the last accepted position only.
        x=ride.x;y=ride.y;ride=null;rideEnd=car?'blocked':'ended';resetController();
        const q=recoveryPoint();
        if(!q)recoveryFailed=true;
        else{x=q.x;y=q.y;updateWalkRoute();}
        return;
      }
      const turn=delta(ride.base,car.bearing)*(1-Math.exp(-dt*9));
      heading=wrap(heading+turn);target=wrap(target+turn);offset=wrap(offset+turn);
      ride.base=wrap(ride.base+turn);
      ride.age+=dt;
      if(car.stop!==ride.previousStop){
        ride.stationAge=0;
        if(car.stop){
          ride.visits++;
          ride.warned=false;
        }
        ride.previousStop=car.stop;
      }
      ride.stationAge+=dt;
      ride.opening=clamp(ride.opening+(car.stop?1:-1)*dt*4,0,1);
      Object.assign(ride,car);
      if(!car.stop)ride.skip=null;
      if(!car.stop||(!car.terminal&&(!ride.requested||ride.skip===car.stop)))return;
      alight();
    }

    function leaveRoom(){
      if(!room)return false;
      const saved=room;
      resetController();
      room=null;heading=target=saved.heading;pitch=saved.pitch;offset=saved.offset;
      move=pending=speed=bob=0;blocked=false;blockedReason='';
      const safe=recoveryPoint();
      if(!safe){recoveryFailed=true;return false;}
      x=safe.x;y=safe.y;
      return true;
    }
    function enterRoom(){
      if(!active||ride||room||crossing||!terrainPass(x,y)||!pass(x,y))return false;
      const e=world.entranceAt?.(x,y);
      if(!e)return false;
      resetController();
      room={entry:e,venue:typeof Venues!=='undefined'&&Venues.has(e.style),heading,pitch,offset,x:0,y:.75,age:0};
      move=pending=speed=bob=0;blocked=false;blockedReason='';
      return true;
    }
    function roomStep(dx,dy){
      const a=room.x+dx,b=room.y+dy,r=WorldScale.walkingRadius;
      if(room.area){
        if(!world.roomClear?.(room,a,b,r))return false;
        room.x=a;room.y=b;room.levelHeight=world.roomHeight(room);return true;
      }
      const style=room.entry.style;
      if(room.venue){
        if(!Venues.clear(style,a,b,r))return false;
        room.x=a;room.y=b;return true;
      }
      if(Math.abs(a)>.68-r||Math.abs(b)>.94-r)return false;
      if(style==='security'&&a<-.10+r&&b<-.10+r)return false;
      if(['bakery','kiosk','cafe','grocery'].includes(style)&&b<-.31+r)return false;
      if(style==='notice'&&a>.50-r&&Math.abs(b)<.51+r)return false;
      room.x=a;room.y=b;return true;
    }
    function reason(a,b,vehicle=true){
      if(!world||!Number.isFinite(a)||!Number.isFinite(b))return 'boundary';
      const r=WorldScale.walkingRadius;
      if(world.walkableDisc){if(!world.walkableDisc(a,b,r))return 'terrain';}
      else {
        if(!world.walkable(a,b))return 'terrain';
        for(let i=0;i<8;i++){const t=i*Math.PI/4;if(!world.walkable(a+r*Math.cos(t),b+r*Math.sin(t)))return 'terrain';}
      }
      if(world.blockedDisc&&world.blockedDisc(a,b,r))return 'building';
      if(world.walkPropDisc&&!world.walkPropDisc(a,b,r))return 'prop';
      if(world.pedestrianAt&&world.pedestrianAt(a,b,r))return 'pedestrian';
      if(vehicle&&world.vehicleAt&&world.vehicleAt(a,b,r))return 'vehicle';
      return '';
    }
    function pass(a,b,vehicle=true){return !reason(a,b,vehicle);}
    function terrainPass(a,b){
      const r=WorldScale.walkingRadius;
      if(world.walkableDisc?!world.walkableDisc(a,b,r):!world.walkable(a,b))return false;
      if(world.blockedDisc&&world.blockedDisc(a,b,r))return false;
      if(world.walkPropDisc&&!world.walkPropDisc(a,b,r))return false;
      if(world.onCarriageway&&world.onCarriageway(a,b))return false;
      if(world.onTrack&&world.onTrack(a,b))return false;
      return true;
    }
    function recoveryPoint(){
      if(terrainPass(x,y)&&pass(x,y))return {x,y};
      for(let radius=.1;radius<=.75+1e-8;radius+=.1){
        const count=Math.max(8,Math.ceil(2*Math.PI*radius/.1));
        for(let i=0;i<count;i++){
          const angle=2*Math.PI*i/count,px=x+Math.sin(angle)*radius,py=y+Math.cos(angle)*radius;
          if(terrainPass(px,py)&&pass(px,py))return {x:px,y:py};
        }
      }
      return null;
    }
    function recoverAfterWorldChange(){
      const revision=world?.walkRouteRevision?.()??null;
      if(revision===worldRevision)return;
      worldRevision=revision;
      if(terrainPass(x,y))return;
      resetController();move=pending=speed=0;blocked=true;
      const safe=recoveryPoint();
      if(!safe){clearCrossing();recoveryFailed=true;return;}
      if(safe.x!==x||safe.y!==y)clearCrossing();
      x=safe.x;y=safe.y;phase=0;bob=0;blocked=false;
    }
    function clearCrossing(){
      if(crossingActor&&world?.releaseWalkCrossing)world.releaseWalkCrossing(crossingActor);
      crossing=null;crossingActor=null;
    }
    function crossingStep(dx,dy,distance,forward,side){
      if(!world?.walkCrossingIntersects)return null;
      if(crossing){
        // Looking can change independently, but translation stays on the
        // admitted corridor. Stop while facing away so camera and body never
        // diverge into an unreserved route.
        const dot=dx*crossing.dx+dy*crossing.dy;
        // Backing up retraces the same protected line. Keep the claim
        // until either curb is reached, even if the player changes direction.
        if(dot<=-.95&&forward*crossing.forward+side*crossing.side<-.95)return {...crossing,x:crossing.target.x,y:crossing.target.y,
          dx:-crossing.dx,dy:-crossing.dy,returning:true};
        if(dot<.95)return {blocked:true};
        return crossing;
      }
      if(!world.walkCrossingIntersects(x,y,x+dx*distance,y+dy*distance,WorldScale.walkingRadius))return null;
      const plan=world.walkCrossingPlan?.(x,y,dx,dy,WorldScale.walkingRadius);
      if(!plan||!crossingActor)crossingActor=world.createWalkCrossingActor?.()||{};
      if(!plan)return {blocked:true,reason:'crossing-route'};
      if(!world.reserveWalkCrossing?.(crossingActor,x,y,plan.movement))return {blocked:true,reason:'crossing-traffic'};
      crossing={...plan,forward,side};
      return crossing;
    }
    function planWalkRoute(){
      search=null;
      walkRoute=[];routeTail=upcomingTurn=null;walkRouteAt=0;walkRouteReachable=false;walkRouteOrigin={x,y};
      walkRouteRevision=world?.walkRouteRevision?.()??-1;
      walkRouteAttempt={x,y};
      if(!world?.walkRoute||!destination)return false;
      const plan=world.walkRoute({x,y},{x:destination.x,y:destination.y,id:destination.id,avoidCrossings});
      if(plan?.search){search=plan;return true;}
      return acceptRoute(plan);
    }
    function acceptRoute(plan){
      if(!plan||!Array.isArray(plan.path)||!plan.path.length)return false;
      destination.anchor=plan.anchor||{x:destination.x,y:destination.y};
      walkRoute=plan.path.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y));
      // Precompute remaining path lengths and the next meaningful bend.
      // Reading the camera pose must stay constant-time on outskirts trips.
      const count=walkRoute.length;
      routeTail=new Float64Array(count);
      upcomingTurn=new Int32Array(count).fill(-1);
      for(let i=count-2;i>=0;i--){
        const a=i?walkRoute[i-1]:walkRouteOrigin,b=walkRoute[i],c=walkRoute[i+1];
        const dx=c.x-b.x,dy=c.y-b.y,ax=b.x-a.x,ay=b.y-a.y;
        routeTail[i]=routeTail[i+1]+Math.hypot(dx,dy);
        const angle=Math.atan2(ax*dy-ay*dx,ax*dx+ay*dy);
        upcomingTurn[i]=Math.abs(angle)>.52?i:upcomingTurn[i+1];
      }
      walkRouteReachable=count>0;
      walkRouteRevision=plan.revision??walkRouteRevision;
      return walkRouteReachable;
    }
    function distanceToSegment(px,py,a,b){
      const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
      const t=l?clamp(((px-a.x)*dx+(py-a.y)*dy)/l,0,1):0;
      return Math.hypot(px-a.x-dx*t,py-a.y-dy*t);
    }
    function updateWalkRoute(){
      if(!destination)return;
      const revision=world?.walkRouteRevision?.()??-1;
      if(revision!==walkRouteRevision){planWalkRoute();return;}
      if(search){
        const deadline=performance.now()+3;
        for(let i=0;i<32;i++){
          const step=search.search.next();
          if(step.done){
            const anchor=search.anchor;search=null;
            acceptRoute({path:step.value,anchor});
            break;
          }
          if(performance.now()>=deadline)break;
        }
        return;
      }
      if(!walkRouteReachable){
        if(walkRouteAttempt&&Math.hypot(x-walkRouteAttempt.x,y-walkRouteAttempt.y)>.75)planWalkRoute();
        return;
      }
      while(walkRouteAt<walkRoute.length&&Math.hypot(walkRoute[walkRouteAt].x-x,walkRoute[walkRouteAt].y-y)<.20)walkRouteAt++;
      if(walkRouteAt>=walkRoute.length){
        // Hysteresis prevents bob and small positioning corrections from
        // restarting guidance at a doorway. Resume if the player leaves.
        const end=walkRoute[walkRoute.length-1];
        if(end&&Math.hypot(end.x-x,end.y-y)>.45)planWalkRoute();
        return;
      }
      const from=walkRouteAt?walkRoute[walkRouteAt-1]:walkRouteOrigin,to=walkRoute[walkRouteAt];
      let deviation=distanceToSegment(x,y,from,to);
      for(let i=walkRouteAt;deviation>.85&&i<walkRoute.length-1;i++)deviation=Math.min(deviation,distanceToSegment(x,y,walkRoute[i],walkRoute[i+1]));
      if(deviation>.85||world?.walkRouteClear&&!world.walkRouteClear({x,y},to,avoidCrossings))planWalkRoute();
    }
    function navigationPose(){
      if(!destination)return null;
      const arrived=walkRouteReachable&&walkRouteAt>=walkRoute.length;
      const waypoint=arrived?destination.anchor||destination:walkRoute[walkRouteAt];
      if(!walkRouteReachable||!waypoint)return {id:destination.id,name:destination.name,reachable:false,planning:!!search,arrived:false,distance:Infinity,bearing:null,remaining:Infinity};
      const bearing=wrap(Math.atan2(waypoint.x-x,-(waypoint.y-y)));
      const distance=Math.hypot(waypoint.x-x,waypoint.y-y);
      const remaining=arrived?0:distance+routeTail[walkRouteAt];
      let maneuver=null;
      const i=arrived?-1:upcomingTurn[walkRouteAt];
      if(i>=0){
        const a=i?walkRoute[i-1]:walkRouteOrigin,b=walkRoute[i],c=walkRoute[i+1];
        const angle=wrap(Math.atan2(c.x-b.x,b.y-c.y)-Math.atan2(b.x-a.x,a.y-b.y));
        maneuver={angle,distance:remaining-routeTail[i]};
      }
      return {id:destination.id,name:destination.name,reachable:true,arrived,distance,bearing,remaining,maneuver,waypoint:{x:waypoint.x,y:waypoint.y}};
    }
    function spawn(a,b){
      let best=null,score=Infinity;
      for(let radius=0;radius<=8;radius+=.25){
        const n=Math.max(1,Math.ceil(radius*16));
        for(let i=0;i<n;i++){
          const px=a+Math.sin(i*2*Math.PI/n)*radius,py=b+Math.cos(i*2*Math.PI/n)*radius;
          if(!pass(px,py)||world.onCarriageway&&world.onCarriageway(px,py)||world.onTrack&&world.onTrack(px,py))continue;
          // Keep an explicitly selected doorway in reach instead of scoring
          // its safe approach as too close to the facade.
          if(radius===0&&(world.entranceAt?.(px,py)||world.boardable?.(px,py)))return {x:px,y:py};
          const f=world.frontage?world.frontage(px,py):null;
          const buildingGap=world.spawnClearance?world.spawnClearance(px,py):Infinity;
          const facadePenalty=Number.isFinite(buildingGap)?Math.max(0,.6-buildingGap)*2:0;
          const s=radius+(f?Math.abs(f.gap-.14)*1.5:2)+facadePenalty;
          if(s<score){best={x:px,y:py};score=s;}
        }
        if(best&&radius>score+.25)break;
      }
      return best;
    }
    return {
      start(w,a,b,initial=0){
        if(!w||!Number.isFinite(a)||!Number.isFinite(b))return false;
        resetController();
        room=ride=waiting=null;rideEnd='';
        world=w;const q=spawn(a,b);if(!q){world=null;return false;}
        x=q.x;y=q.y;
        const door=world.entranceAt?.(x,y);
        const safeHeading=door?Math.atan2(door.x-x,y-door.y):world.openHeading?.(x,y,wrap(initial));
        heading=target=Number.isFinite(safeHeading)?wrap(safeHeading):wrap(initial);pitch=.05;raw=null;offset=0;
        footfalls=0;strideProgress=.5;steer=pending=move=phase=bob=speed=0;pendingSpeed=WorldScale.stepWalkMetresPerSecond;blocked=false;blockedReason='';recoveryFailed=false;worldRevision=world.walkRouteRevision?.()??null;crossing=null;crossingActor=world.createWalkCrossingActor?.()||{};active=follow=true;source='manual';lastSensor=sensorCutoff=-Infinity;
        search=null;destination=null;walkRoute=[];routeTail=upcomingTurn=null;walkRouteAt=0;walkRouteRevision=-1;walkRouteReachable=false;walkRouteOrigin=walkRouteAttempt=null;
        return true;
      },
      board,
      get ride(){return ride;},
      get waiting(){return waiting;},
      get boardable(){return boardable();},
      takeRideMessage(){const key=rideEnd;rideEnd='';return key;},
      requestStop(){
        if(!ride||ride.requested)return false;
        ride.requested=true;ride.skip=ride.stop;return true;
      },
      enterRoom,leaveRoom,
      changeRoom(area){
        if(!room||!room.home||room.age<.42)return false;
        const to=world.roomTransition(room,area);
        if(!to)return false;
        resetController();
        Object.assign(room,to,{area,record:null,screen:false});
        room.levelHeight=world.roomHeight(room);
        heading=target=to.direction;pitch=area==='stairs'&&heading===0?-.2:.05;
        if(raw!==null)offset=wrap(heading-raw);
        move=pending=speed=bob=0;blocked=false;blockedReason='';
        return true;
      },
      get room(){return room;},
      get entrance(){return active&&!ride&&!room&&!crossing&&terrainPass(x,y)?world.entranceAt?.(x,y):null;},
      stop(){resetController();controller=null;room=ride=waiting=null;rideEnd='';clearCrossing();active=false;world=null;steer=pending=move=bob=speed=0;raw=null;source='manual';search=null;destination=null;walkRoute=[];routeTail=upcomingTurn=null;walkRouteReachable=false;worldRevision=null;recoveryFailed=false;},
      navigateTo(target){
        if(!active||!target||!Number.isFinite(target.x)||!Number.isFinite(target.y))return false;
        destination={id:String(target.id||''),name:String(target.name||''),x:target.x,y:target.y,anchor:null};
        return planWalkRoute();
      },
      // Never bridge an unknown or unreachable segment to the destination.
      // Keep the real first segment leaving the map to clip at its edge.
      mapPath(radius){
        if(!active||room||ride||!destination||!walkRouteReachable||search||!(radius>0))return [];
        const points=[];
        for(let i=walkRouteAt;i<walkRoute.length&&points.length<96;i++){
          const q=walkRoute[i];
          points.push({x:q.x,y:q.y,end:i===walkRoute.length-1});
          if(Math.hypot(q.x-x,q.y-y)>radius)break;
        }
        return points;
      },
      get avoidCrossings(){return avoidCrossings;},
      setAvoidCrossings(value){
        if(avoidCrossings===(value===true))return;
        avoidCrossings=value===true;
        if(active&&destination)planWalkRoute();
      },
      clearNavigation(){search=null;destination=null;walkRoute=[];routeTail=upcomingTurn=null;walkRouteAt=0;walkRouteReachable=false;walkRouteOrigin=walkRouteAttempt=null;return true;},
      setController(adapter){resetController();controller=adapter;resetController();},
      suspend(){resetController();steer=pending=move=speed=bob=0;if(crossing&&crossingActor)world?.updateWalkCrossing?.(crossingActor,true);},
      heading(deg,kind='compass',time=0){
        if(!active||!Number.isFinite(deg)||deg<0||deg>360||!Number.isFinite(time)||time<lastSensor||time<sensorCutoff)return false;
        if(kind==='browser'&&source==='native'&&time-lastSensor<2000)return false;
        raw=wrap(deg*RAD);source=kind;lastSensor=time;
        if(follow)target=wrap(raw+offset);
        return true;
      },
      setSensitivity(value){sensitivity=[.65,1,1.5].includes(value)?value:1;},
      look(dx,dy){
        if(!active)return;
        const turn=dx*.004*sensitivity;
        if(follow&&raw!==null){offset=wrap(offset+turn);target=wrap(raw+offset);}
        else target=wrap(target+turn);
        pitch=clamp(pitch+dy*.004*sensitivity,-.55,.65);
      },
      recenter(){offset=0;follow=true;if(raw!==null)target=raw;pitch=.05;},
      toggleCompass(){
        follow=!follow;offset=0;if(follow&&raw!==null)target=raw;return follow;
      },
      setReducedMotion(on){reducedMotion=!!on;return reducedMotion;},
      steer(dir){steer=active?Math.sign(Number(dir)||0):0;},
      manual(dir){move=active&&!ride?clamp(Number(dir)||0,-1,1):0;if(move)pending=0;},
      manualStep(dir){
        if(!active||ride)return false;
        const sign=Math.sign(Number(dir)||0);if(!sign)return false;
        pending=clamp(pending+sign*MANUAL_TAP,-MAX_PENDING,MAX_PENDING);
        pendingSpeed=WorldScale.manualTapWalkMetresPerSecond;return true;
      },
      steps(n){
        // Native counters can deliver batches after a pause. Never replay a
        // backlog as a camera teleport; the reward ledger is independent.
        if(active&&!ride&&!move&&Number.isInteger(n)&&n>0&&n<=4){pending=Math.min(MAX_PENDING,pending+n*STRIDE);pendingSpeed=WorldScale.stepWalkMetresPerSecond;}
      },
      update(dt,now=performance.now()){
        if(!active||!Number.isFinite(dt)||dt<=0)return;
        // Walking can use a little more elapsed time than the economy/traffic
        // tick after a slow render frame. The displacement below is split into
        // small collision checked samples, and long background stalls remain
        // discarded rather than replayed.
        dt=Math.min(.25,dt);
        if(room&&!world.entranceValid?.(room.entry))leaveRoom();
        if(room){
          const before=room.age;room.age+=dt;
          if(room.age<.42||room.screen){resetController();move=pending=speed=bob=0;return;}
          if(before<.42){heading=target=0;pitch=room.venue&&!Venues.performance(room.entry.style) ? .23 : .07;if(raw!==null)offset=-raw;}
        }else if(!ride)recoverAfterWorldChange();
        if(recoveryFailed)return;
        // A stopped sensor must not remain reported as the active heading
        // source. Keep the last camera direction, then let touch look take
        // over without applying future manual deltas as compass offsets.
        if(source!=='manual'&&Number.isFinite(now)&&now-lastSensor>=SENSOR_STALE_MS){
          sensorCutoff=now;raw=null;source='manual';follow=false;offset=0;
        }
        // Integrate held keys on the walking clock, independent of OS key repeat.
        // Filter a continuously moving target. Treating the end-of-frame
        // target as constant for the entire interval oversteers at low Hz.
        const pad=controller?.sample(),turn=steer||pad?.turn||0,tilt=pad?.tilt||0;
        const initialError=delta(heading,target),response=-Math.expm1(-dt*12);
        const turnRate=turn*1.8*sensitivity;
        if(turn||tilt)this.look(turn*450*dt,tilt*300*dt);
        heading=wrap(heading+initialError*response+turnRate*(dt-response/12));
        if(waiting){
          waiting.age+=dt;
          if(room||crossing||waiting.age>60||!terrainPass(x,y))waiting=null;
          else{
            const car=world.boardable(x,y,waiting.id);
            if(car?.stop){waiting=null;startRide(car);}
            else if(!car)waiting=null;
          }
        }
        if(ride){rideStep(dt);return;}
        // A held keyboard/touch direction owns translation while active.
        // The right stick may still look independently. Both axes of the
        // left stick share one speed limit and one swept collision path.
        const forward=move||pad?.forward||0,side=move?0:pad?.side||0;
        const manual=!!(forward||side),limit=WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond);
        const desired=manual?forward*limit:(Math.abs(pending)>1e-5?Math.sign(pending)*WorldScale.toTiles(pendingSpeed):0);
        // Integrate the exponential velocity over this interval, including
        // reversals. End speed times dt biases travel toward slower frames.
        const responseRate=manual?16:14;
        const responseFraction=-Math.expm1(-dt*responseRate);
        const gain=(desired-speed)*responseFraction;
        speed+=gain;
        if(Math.abs(speed)<.001&&desired===0)speed=0;
        let s=desired*dt-gain/responseRate;
        if(!manual){if(!pending||Math.sign(s)!==Math.sign(pending))s=0;else s=Math.sign(pending)*Math.min(Math.abs(s),Math.abs(pending));}
        if(!manual)pending-=s;
        else pending=0;
        const lateralGain=(side*limit-sideSpeed)*responseFraction;
        sideSpeed+=lateralGain;
        if(!side)sideSpeed=0;
        const strafe=side?side*limit*dt-lateralGain/responseRate:0;
        const travel=Math.hypot(s,strafe);
        blocked=false;blockedReason='';
        if(travel>1e-6){
          const sampleLimit=limit*.025;
          const samples=Math.max(1,Math.ceil(travel/sampleLimit));
          const step=travel/samples,along=s/travel,across=strafe/travel;
          const ux=Math.sin(heading)*along+Math.cos(heading)*across,uy=-Math.cos(heading)*along+Math.sin(heading)*across;
          let crossingCompleted=false;
          for(let i=0;i<samples;i++){
            if(crossingCompleted)break;
            let dx=ux*step,dy=uy*step;
            if(room){
              if(!roomStep(dx,dy)){blocked=true;blockedReason='obstacle';sideSpeed=speed=pending=0;break;}
              travelFoot(step,manual||pendingSpeed===WorldScale.manualTapWalkMetresPerSecond);
              continue;
            }
            const route=crossingStep(ux,uy,step,along,across);
            if(route?.blocked){blocked=true;blockedReason=route.reason||'crossing';sideSpeed=speed=pending=0;break;}
            if(route){
              const along=(x-route.x)*route.dx+(y-route.y)*route.dy;
              const remaining=route.distance-along;
              const amount=Math.min(Math.abs(step),Math.max(0,remaining));
              dx=route.dx*amount;dy=route.dy*amount;
            }
            const nx=x+dx,ny=y+dy;
            if(pass(nx,ny)){
              x=nx;y=ny;travelFoot(Math.hypot(dx,dy),manual||pendingSpeed===WorldScale.manualTapWalkMetresPerSecond);
              if(crossing){
                const along=(x-crossing.x)*crossing.dx+(y-crossing.y)*crossing.dy;
                if(route.returning?along<=1e-5:along>=crossing.distance-1e-5){world.updateWalkCrossing?.(crossingActor,false);crossing=null;crossingActor=world.createWalkCrossingActor?.()||{};crossingCompleted=true;}
                else world.updateWalkCrossing?.(crossingActor,true);
              }
            }else{
              // No sliding through walls, no queued catch-up after a blockage.
              blocked=true;blockedReason=reason(nx,ny)||'obstacle';sideSpeed=speed=pending=0;break;
            }
          }
        }
        const desiredBob=reducedMotion||blocked||travel<1e-6?0:Math.sin(phase)*.007;
        bob+=(desiredBob-bob)*(1-Math.exp(-dt*15));
        if(!room)updateWalkRoute();
      },
      get active(){return active;},
      footSurface(){return room?'floor':world?.footSurface?.(x,y)||'paving';},
      get pose(){return {x:ride?.x??x,y:ride?.y??y,height:ride?.eye??((room?.venue||room?.area==="flat" ? .29 : EYE)+(room?.levelHeight||0)+bob),heading,pitch,speed,footfalls,blocked,blockedReason,recoveryFailed,source,follow,pending,sensorTime:lastSensor,reducedMotion,sensitivity,navigation:navigationPose()};}
    };
  }
  // Merge independently held keyboard and touch sources. Releasing one source
  // must not cancel another still-held input; opposing directions settle neutral.
  function createManualInput(camera){
    const held=new Map(),turns=new Map();
    const sync=()=>{
      let forward=false,backward=false;
      for(const dir of held.values()){if(dir>0)forward=true;else if(dir<0)backward=true;}
      camera.manual(forward===backward?0:forward?1:-1);
    };
    return {
      set(id,dir){if(id===undefined||id===null)return false;dir=Number(dir);if(!Number.isFinite(dir)||dir===0)return this.release(id);held.set(id,dir>0?1:-1);sync();return true;},
      turn(id,dir){
        if(dir)turns.set(id,Math.sign(dir));else turns.delete(id);
        camera.steer(Math.sign([...turns.values()].reduce((sum,d)=>sum+d,0)));
      },
      release(id){if(turns.has(id)){this.turn(id,0);return true;}const changed=held.delete(id);if(changed)sync();return changed;},
      clear(){if(turns.size){turns.clear();camera.steer(0);}if(held.size){held.clear();sync();}},
      get size(){return held.size+turns.size;}
    };
  }
  // Standard mapping only. A controller must pass through centre after a
  // focus change or reconnect. No button or hardware identifiers are saved.
  function createGamepad(readPads,enabled){
    let slot=-1,ready=false;
    const reset=()=>{slot=-1;ready=false;};
    function stick(x,y){
      const n=Math.hypot(x,y);
      if(n<=.18)return {x:0,y:0};
      const k=((Math.min(1,n)-.18)/.82)**1.5/n;
      return {x:x*k,y:y*k};
    }
    function sample(){
      if(!enabled()){reset();return null;}
      let pads;
      try{pads=readPads();}catch(e){reset();return null;}
      const valid=p=>p&&p.connected!==false&&p.mapping==='standard'&&
        Number.isFinite(p.axes?.[0])&&Number.isFinite(p.axes[1])&&Number.isFinite(p.axes[2])&&Number.isFinite(p.axes[3]);
      if(!valid(pads?.[slot])){
        reset();
        for(let i=0;i<Math.min(pads?.length||0,8);i++)if(valid(pads[i])){slot=i;break;}
      }
      if(slot<0)return null;
      const pad=pads[slot],pressed=i=>pad.buttons?.[i]?.pressed?1:0;
      const left=stick(pad.axes[0],pad.axes[1]),right=stick(pad.axes[2],pad.axes[3]);
      const forward=pressed(12)-pressed(13),turn=pressed(15)-pressed(14);
      if(!ready){
        ready=!(left.x||left.y||right.x||right.y||forward||turn);
        return null;
      }
      return {forward:forward||-left.y,side:forward?0:left.x,turn:turn||right.x,tilt:right.y};
    }
    return {sample,reset,get connected(){return slot>=0;}};
  }
  function loadReducedMotionPreference(storage,systemDefault=false){
    try{
      const value=storage&&storage.getItem(MOTION_PREFERENCE_KEY);
      if(value==='1')return true;
      if(value==='0')return false;
    }catch(e){/* private mode / unavailable storage: use system default */}
    return !!systemDefault;
  }
  function saveReducedMotionPreference(storage,value){
    try{if(!storage)return false;storage.setItem(MOTION_PREFERENCE_KEY,value?'1':'0');return true;}
    catch(e){return false;}
  }
  return {create,createManualInput,createGamepad,browserHeading,discHitsRect,loadReducedMotionPreference,saveReducedMotionPreference,EYE,STRIDE};
})();
const SofiaWalk = WalkCamera.create();
if(typeof window!=='undefined'){
  // Android elapsedRealtime and performance.now have different origins.
  // Map sample time once per walk so queued WebView callbacks cannot make
  // an old sensor reading appear fresh. No orientation data is persisted.
  let generation=0,subscription=null;
  window.SofiaWalk={
    startNative(bridge){
      subscription=null;
      generation=generation===2147483647?1:generation+1;
      const start=performance.now(),base=bridge.start(generation);
      if(!Number.isSafeInteger(base)||base<0)return false;
      subscription={base,start,last:-1,session:generation};
      return true;
    },
    stopNative(){subscription=null;},
    heading(packet){
      const sub=subscription;
      if(!sub||!SofiaWalk.active||document.hidden||packet?.v!==1||packet.session!==sub.session||
         !['rotation','geomagnetic'].includes(packet.source)||![0,90,180,270].includes(packet.rotation)||
         ![1,2,3].includes(packet.accuracy)||!Number.isSafeInteger(packet.sample)||
         packet.sample<sub.base||packet.sample<=sub.last)return false;
      const now=performance.now(),time=sub.start+(packet.sample-sub.base);
      if(time>now+1||now-time>500)return false;
      if(!SofiaWalk.heading(packet.degrees,'native',Math.min(time,now)))return false;
      sub.last=packet.sample;
      return true;
    }
  };
}
