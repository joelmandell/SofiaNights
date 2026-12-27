'use strict';
// Timetable-derived simulated poses. The service day follows the central
// calendar. Between turns only physical motion advances.
const OuterTransit=(()=>{
  let stamp=-1,elapsed=0,simulation=null,streets=null;
  function create(data,table,network){
    const paths=new Map(),active=[],fleet=[];
    // The map seam changes who renders street traffic. It does not end an
    // occupied timetable journey. Publish only poses accepted this tick.
    const trips=new Map();
    function publish(a){
      trips.set(a.id,a);
      if(!OuterStreets.central(a.x,a.y))fleet.push(a);
    }
    function trip(id){return trips.get(id)||null;}
    const traffic=data.carRoutes?OuterTraffic.create(data.carRoutes,network):null;
    let current=null,crossing=null,officialDiagnostics=null;
    const officialFit=new Map(),officialTracks=new Map(),linePaths=new Map(),routeGroups=new Map();
    const pendingMatches=new Map(),MATCH_BUDGET=48;let officialFrame=0;
    const kindFor=type=>type==='0'?'tram':type==='11'?'trolleybus':type==='3'?'bus':null;
    const lineKey=(kind,num)=>kind+':'+String(num).replace(/^Х/,'X');
    for(let i=0;i<data.routes.length;i++){
      const [type,num]=data.routes[i],kind=kindFor(type);if(!kind)continue;
      const k=lineKey(kind,num);if(!routeGroups.has(k))routeGroups.set(k,[]);routeGroups.get(k).push(i);
    }
    function shapes(row){
      if(!row.lineKnown)return [];
      const k=lineKey(row.kind,row.num);
      if(!linePaths.has(k)){
        const list=(routeGroups.get(k)||[]).map(index=>{
          const route=data.routes[index],pts=[],cum=[0];
          for(let i=2;i<route.length;i+=2){
            const q=[48+route[i]/25,48+route[i+1]/25];
            if(pts.length){const a=pts.at(-1),d=Math.hypot(q[0]-a[0],q[1]-a[1]);if(d<.00001)continue;cum.push(cum.at(-1)+d);}
            pts.push(q);
          }
          return {pts,cum,len:cum.at(-1),index};
        }).filter(p=>p.pts.length>1);
        if(list.length)linePaths.set(k,list);else return [];
      }
      return linePaths.get(k);
    }
    function poseFromBearing(row,bearing,source){
      const ang=(bearing-90)*Math.PI/180,dx=Math.cos(ang),dy=Math.sin(ang);
      return {...row,bearing,ang,dx,dy,ux:dx,uy:dy,bearingSource:source};
    }
    const sameOfficialReport=(old,row)=>old&&old.raw.observedAt===row.observedAt&&old.raw.x===row.x&&old.raw.y===row.y&&old.raw.bearing===row.bearing&&old.raw.tripId===row.tripId&&old.raw.routeId===row.routeId&&old.raw.kind===row.kind&&old.raw.num===row.num;
    function freshReport(row,now){
      const limit=typeof SofiaLive!=='undefined'?SofiaLive.MAX_AGE:90000;
      return Number.isFinite(row?.observedAt)&&row.observedAt-now<=30000&&now<=(row.validUntil??row.observedAt+limit);
    }
    function requiresRouteMatch(old,row,now){
      const index=data.tripDirectionIndex;
      // A stopped report with measured heading of this same trip needs no
      // static tangent or route projection. Match the retention guard below.
      if(!Number.isFinite(row.bearing)&&old?.pose&&old.pose.bearingSource!=='static-trip-direction'&&
          row.observedAt>old.raw.observedAt&&freshReport(old.raw,now)&&old.raw.kind===row.kind&&old.raw.num===row.num&&
          old.raw.routeId===row.routeId&&old.raw.tripId&&old.raw.tripId===row.tripId&&
          typeof SofiaLive!=='undefined'&&SofiaLive.compatibleJourney(old.raw,row)&&Math.hypot(row.x-old.raw.x,row.y-old.raw.y)<.025)return false;
      if(index?.valid(now)&&!Number.isFinite(row.bearing)&&
          (!sameOfficialReport(old,row)||((!old?.pose||old.pose.bearingSource==='static-trip-direction')&&
            (old?.staticIndex!==index||old?.staticValid!==true))))return true;
      return !sameOfficialReport(old,row)&&old&&row.observedAt>old.raw.observedAt&&
        typeof SofiaLive!=='undefined'&&row.observedAt-old.raw.observedAt<=SofiaLive.MAX_AGE&&
        old.raw.kind===row.kind&&old.raw.num===row.num&&old.raw.routeId===row.routeId&&SofiaLive.compatibleJourney(old.raw,row)&&
        Math.hypot(row.x-old.raw.x,row.y-old.raw.y)>=.025;
    }
    function resolveOfficial(row,now){
      const old=officialTracks.get(row.id),staticIndex=data.tripDirectionIndex,staticValid=!!staticIndex?.valid(now);
      if(sameOfficialReport(old,row)){
        if(old.pose&&old.pose.bearingSource!=='static-trip-direction')return old;
        if(!old.pose&&old.staticIndex===staticIndex&&old.staticValid===staticValid)return old;
        if(old.pose&&old.staticIndex===staticIndex&&staticValid)return old;
      }
      let pose=Number.isFinite(row.bearing)?poseFromBearing(row,row.bearing,'reported'):null;
      let headingReason='no-fresh-trip-index';
      const live=typeof SofiaLive!=='undefined'?SofiaLive:null;
      let matched=null,shapeLookup;
      const shapeFor=()=>shapeLookup!==undefined?shapeLookup:(shapeLookup=staticValid?staticIndex.routeFor(row,now):null);
      if(live&&old&&row.observedAt>old.raw.observedAt&&row.observedAt-old.raw.observedAt<=live.MAX_AGE&&
          old.raw.kind===row.kind&&old.raw.num===row.num&&old.raw.routeId===row.routeId&&live.compatibleJourney(old.raw,row)){
        const movement=Math.hypot(row.x-old.raw.x,row.y-old.raw.y);
        // A stopped vehicle may retain the previously established direction
        // of this same journey; a new/changed journey needs fresh evidence.
        if(!pose&&movement<.025&&old.pose&&old.pose.bearingSource!=='static-trip-direction'&&old.raw.tripId&&old.raw.tripId===row.tripId)
          pose=poseFromBearing(row,old.pose.bearing,'same-stopped-journey');
        else if(movement>=.025){
          const all=shapes(row),shape=shapeFor();
          // When the exact same verified trip establishes the directed
          // shape for both observations, other variants do not describe
          // this journey. Keep all-variant evidence only when unavailable.
          const exact=shape!=null&&old.raw.tripId&&old.raw.tripId===row.tripId&&staticIndex.routeFor(old.raw,now)===shape;
          const candidates=exact?all.filter(p=>p.index===shape):all;
          const previous=old.pose&&(old.pose.bearingSource!=='static-trip-direction'||exact&&old.staticIndex===staticIndex)
            ?{...old.raw,bearing:old.pose.bearing}:old.raw;
          const candidate=live.match(previous,row,null,old.raw,candidates);
          if(candidate&&candidate.distance>=.025){
            const a=live.point(candidate.path,candidate.a,candidate.dir),b=live.point(candidate.path,candidate.b,candidate.dir);
            // Preserve observed position at both endpoints. The route is
            // evidence for direction and motion, not a lane-centre substitute.
            if(Math.hypot(a.x-old.raw.x,a.y-old.raw.y)<=.42&&Math.hypot(b.x-row.x,b.y-row.y)<=.42){
              matched=candidate;
              if(!pose)pose=poseFromBearing(row,live.motionHeading(candidate,candidate.b),'matched-observations');
            }
          }
        }
      }
      if(!pose&&staticIndex?.valid(now)&&typeof SofiaTripDirections!=='undefined'){
        const shape=shapeFor();
        headingReason='trip-not-indexed';
        if(shape!=null){
          const directed=shapes(row).find(p=>p.index===shape);
          if(!directed)headingReason='shape-unavailable';
          else{
            const evidence=SofiaTripDirections.tangentEvidence(directed,row);
            headingReason=evidence.reason;
            if(Number.isFinite(evidence.bearing))pose=poseFromBearing(row,evidence.bearing,'static-trip-direction');
          }
        }
      }
      const travelled=old?.rendered?.wheelDistance??old?.pose?.wheelDistance??0;
      if(pose)pose={...pose,wheelDistance:travelled};
      const state={raw:row,pose,headingReason,rendered:null,motion:null,progress:0,staticIndex,staticValid};
      if(pose&&matched&&old.rendered&&!old.rendered.transitionBlocked&&
          Math.hypot(old.rendered.x-old.raw.x,old.rendered.y-old.raw.y)<=.06&&matched.distance<=6){
        const m=matched,a=live.point(m.path,m.a,m.dir),b=live.point(m.path,m.b,m.dir);
        // Animate a finite, already observed leg at <=25 m/s over at most
        // six seconds. Long updates or an unfinished prior leg reacquire
        // the latest measured pose instead of speeding up or extrapolating.
        const yaw=(h,k)=>Math.atan2(Math.sin(h-k),Math.cos(h-k));
        const first=(live.motionHeading(m,m.a)-90)*Math.PI/180,last=(live.motionHeading(m,m.b)-90)*Math.PI/180;
        const from={x:old.rendered.x-a.x,y:old.rendered.y-a.y,yaw:yaw(old.rendered.ang,first)};
        const to={x:pose.x-b.x,y:pose.y-b.y,yaw:yaw(pose.ang,last)};
        const travelBound=m.distance+Math.hypot(to.x-from.x,to.y-from.y);
        if(travelBound<=6&&Math.abs(from.yaw)<=.65&&Math.abs(to.yaw)<=.65){
          state.rendered=old.rendered;
          state.motion={...m,start:now,duration:Math.max(350,travelBound*1000),travelBound,from,to};
        }
      }
      if(pose&&old&&!state.motion&&old.rendered&&Math.hypot(old.rendered.x-pose.x,old.rendered.y-pose.y)>.06)
        state.pose={...pose,positionDiscontinuity:true};
      officialTracks.set(row.id,state);
      return state;
    }
    function observedPose(state,f){
      const m=state.motion,live=SofiaLive;
      if(f>=1)return {...state.pose,wheelDistance:state.pose.wheelDistance+m.distance};
      const s=m.a+(m.b-m.a)*f,p=live.point(m.path,s,m.dir);
      const angle=(live.motionHeading(m,s)-90)*Math.PI/180+m.from.yaw*(1-f)+m.to.yaw*f;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      return {...state.pose,x:p.x+m.from.x*(1-f)+m.to.x*f,y:p.y+m.from.y*(1-f)+m.to.y*f,
        ang:angle,dx,dy,ux:dx,uy:dy,bearing:(angle*180/Math.PI+450)%360,
        estimatedPosition:true,reportedX:state.raw.x,reportedY:state.raw.y,positionDiscontinuity:false,
        stopped:false,wheelDistance:state.pose.wheelDistance+m.distance*f};
    }
    // Exterior transit and road traffic use the same local collision index,
    // not a quadratic scan of the entire metropolitan vehicle population.
    const cells=new Map(),cellKey=(i,j)=>i+','+j;
    function indexOfficial(a){
      const k=cellKey(Math.floor(a.x/2),Math.floor(a.y/2));
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(a);
    }
    function officialOccupied(a){
      const hit=q=>VehicleGeometry.vehicleFootprintsOverlap(a.kind,a,q.kind,q,.06);
      const i=Math.floor(a.x/2),j=Math.floor(a.y/2);
      // Two longest tram radii plus the .06 pad fit within two tiles.
      for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)
        if(cells.get(cellKey(u,v))?.some(hit))return 'official-overlap';
      return traffic?.nearTurn(a.x,a.y,hit)?'road-traffic-overlap':null;
    }
    function staticOfficialFit(a){
      const old=officialFit.get(a.id);
      if(old&&old.x===a.x&&old.y===a.y&&old.ang===a.ang&&old.kind===a.kind)return old.reason;
      const dim=VehicleGeometry.size(a.kind),radius=Math.hypot(dim.l,dim.w);
      const reason=!network?.onRoad(a.x,a.y,.20)?'off-road':
        (network.wallVehicleAt?network.wallVehicleAt(a.x,a.y,a.ang,dim):network.wallAt?.(a.x,a.y,radius))?'building-overlap':
        (network.waterVehicleAt?network.waterVehicleAt(a.x,a.y,a.ang,dim):network.waterAt?.(a.x,a.y,radius))?'water-overlap':null;
      officialFit.set(a.id,{x:a.x,y:a.y,ang:a.ang,kind:a.kind,reason});
      return reason;
    }
    const crossingBlocked=(kind,x,y)=>crossing&&conflict(crossing.movement,kind,x,y);
    // The swept capsule includes the camera at both curbs. Use a bounding
    // circle for coaches so steering cannot swing a corner into the walker.
    function conflict(movement,kind,x,y){
      const size=VehicleGeometry.size(kind);
      const clearance=movement.radius+Math.hypot(size.l,size.w);
      for(const [a,b] of movement.segments){
        const dx=b.x-a.x,dy=b.y-a.y,px=x-a.x,py=y-a.y;
        const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
        if((px-t*dx)**2+(py-t*dy)**2<=clearance**2)return true;
      }
      return false;
    }
    function turnBlocked(movement){
      const center=movement.strips[0];
      const hit=a=>Math.abs(center.x-a.x)<1.8&&Math.abs(center.y-a.y)<1.8&&
        movement.strips.some(p=>VehicleGeometry.vehicleFootprintsOverlap('bus',p,a.kind,a,p.pad));
      return !!(traffic?.nearTurn(center.x,center.y,hit)||fleet.some(hit)||
        crossing&&movement.strips.some(p=>conflict(crossing.movement,'bus',p.x,p.y)));
    }
    function reserve(owner,movement){
      if(crossing)return crossing.owner===owner;
      const occupied=a=>conflict(movement,a.kind,a.x,a.y);
      if(fleet.some(occupied)||traffic?.cars.some(occupied))return false;
      crossing={owner,movement};
      return true;
    }
    function release(owner){
      if(crossing?.owner===owner)crossing=null;
    }
    function path(index){
      if(paths.has(index))return paths.get(index);
      const points=data.routes[index],segments=[];
      let length=0;
      for(let i=4;i<points.length;i+=2){
        const x=points[i-2],y=points[i-1],dx=points[i]-x,dy=points[i+1]-y;
        const size=Math.hypot(dx,dy);
        if(!size)continue;
        segments.push({x,y,dx:dx/size,dy:dy/size,start:length,end:length+size});
        length+=size;
      }
      paths.set(index,segments);
      return segments;
    }
    // Older timetables store chainage only. Resolve against the bundled
    // snapshot, never a later feed or another mode's nearby platform.
    const stopCells=new Map(),stopCache=new Map();
    const cell=(x,y)=>Math.floor(x/32)+','+Math.floor(y/32);
    for(const stop of data.stops||[]){
      const key=cell(stop[0],stop[1]);
      if(!stopCells.has(key))stopCells.set(key,[]);
      stopCells.get(key).push(stop);
    }
    function platform(row,j){
      const p=row.pattern;
      if(j<1||j+2>=p.length)return null;
      const at=p[j+2],key=row.index+':'+j;
      if(stopCache.has(key))return stopCache.get(key);
      const segments=row.segments;
      let lo=0,hi=segments.length-1;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(segments[mid].end<=at)lo=mid+1;else hi=mid;
      }
      const s=segments[lo],d=Math.min(s.end,at)-s.start;
      const x=s.x+s.dx*d,y=s.y+s.dy*d;
      const index=table.platforms?.[row.index]?.[(j-1)/3];
      let name=table.labels?.[index]||null;
      const exact=!!name;
      if(!exact){
        const mode=data.routes[p[0]][0],names=new Set();
        for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
          for(const [a,b,n,modes] of stopCells.get(cell(x+i*32,y+k*32))||[]){
            if(n&&modes.includes(mode)&&Math.hypot(a-x,b-y)<=16)names.add(n);
          }
        }
        if(names.size===1)name=names.values().next().value;
      }
      const q={x:48+x/25,y:48+y/25,n:name,exact};
      stopCache.set(key,q);
      return q;
    }
    function select(minute,continuous){
      const prior=new Map(active.map(row=>[row.actor.id,row]));
      active.length=0;
      const day=Math.floor(minute/1440);
      for(let back=0;back<=1;back++){
        const date=day-back;
        const services=new Set(table.days[date+1]??table.days[1+((date%7+7)%7)]);
        const at=(minute-date*1440)*60;
        for(let i=0;i<table.trips.length;i++){
          const [start,end,service,index]=table.trips[i];
          if(start>at)break;
          if(!services.has(service))continue;
          const id='sim:outer:'+date+':'+i;
          const existing=prior.get(id);
          // Keep the delayed final approach through a minute boundary.
          // Never resurrect completed trips after a clock jump.
          if(at>=end&&!(continuous&&existing&&at-start<existing.duration+existing.delay))continue;
          const pattern=table.patterns[index],route=pattern[0];
          const [type,num]=data.routes[route];
          const kind=type==='0'?'tram':type==='11'?'trolleybus':'bus';
          const segments=path(route);
          if(!segments.length)continue;
          if(existing){existing.age=at-start;active.push(existing);continue;}
          const actor={id,kind,num,source:'sim',route,ang:0};
          const duration=Math.max(end-start,pattern[pattern.length-3]+5);
          active.push({actor,index,pattern,segments,age:at-start,duration,scheduledEnd:end-start});
        }
      }
      current=minute;
    }
    let lastTime=null;
    function update(minute,seconds,officialRows=null,protectedRideId=null,officialNow=Date.now()){
      // Admit departures throughout a long turn, including midnight.
      // An economy turn reanchors the schedule to Game.dayTime.
      const offset=Math.floor(seconds/60);
      minute+=offset;seconds-=offset*60;
      const now=minute*60+seconds;
      const continuous=lastTime!==null&&now>=lastTime&&now-lastTime<=.101;
      if(officialRows===null||protectedRideId){
        if(current!==minute)select(minute,continuous);
      }else if(active.length||current!==null){active.length=0;current=null;}
      lastTime=now;
      fleet.length=0;trips.clear();
      for(const row of active){
        const {pattern:p,segments,actor:a}=row;
        if(officialRows!==null&&a.id!==protectedRideId)continue;
        const scheduled=row.age+seconds;
        const dt=scheduled-row.last;
        row.last=scheduled;
        if(!(dt>=0&&dt<=.101))row.delay=0;
        const t=scheduled-row.delay;
        if(!continuous||row.expired==null)row.expired=scheduled>=row.scheduledEnd;
        if(scheduled<0)continue;
        if(row.expired||t>=row.duration)continue;
        let j=1;
        while(j+3<p.length&&p[j+3]<=t)j+=3;
        const terminal=j+3>=p.length;
        const dwell=terminal?0:Math.min(5,(p[j+3]-p[j])*.15);
        const leave=Math.max(p[j+1],p[j]+dwell);
        const f=t<=leave?0:(t-leave)/(p[j+3]-leave);
        const distance=terminal?p[j+2]:p[j+2]+(p[j+5]-p[j+2])*f;
        let lo=0,hi=segments.length-1;
        while(lo<hi){
          const mid=(lo+hi)>>1;
          if(segments[mid].end<=distance)lo=mid+1;else hi=mid;
        }
        const s=segments[lo],d=Math.min(s.end,distance)-s.start;
        const x=48+(s.x+s.dx*d)/25,y=48+(s.y+s.dy*d)/25;
        const matched=a.kind!=='tram'&&network?.matchRoad(x,y,s.dx,s.dy);
        const pose=matched||{x,y,dx:s.dx,dy:s.dy};
        // Adjacent segments can select different carriageways. Bound the
        // physical correction independently of camera visibility and FPS.

        if(dt>=0&&dt<=.101&&Number.isFinite(a.x)){
          const dx=pose.x-a.x,dy=pose.y-a.y,len=Math.hypot(dx,dy);
          const f=len?Math.min(1,dt*.85/len):0;
          pose.x=a.x+dx*f;pose.y=a.y+dy*f;
          const turn=Math.atan2(a.dx*pose.dy-a.dy*pose.dx,a.dx*pose.dx+a.dy*pose.dy);
          const angle=a.ang+Math.min(dt*2.5,Math.max(-dt*2.5,turn));
          pose.dx=Math.cos(angle);pose.dy=Math.sin(angle);
        }

        const atSeam=Math.abs(Math.max(Math.abs(pose.x-48),Math.abs(pose.y-48))-48)<1.8;
        const turning=atSeam&&typeof Drivers!=='undefined'&&Drivers.seamTurnBlocked?.(a.kind,
          {x:pose.x,y:pose.y,ang:Math.atan2(pose.dy,pose.dx)});
        if(turning||crossing&&conflict(crossing.movement,a.kind,pose.x,pose.y)){
          // Hold the service cursor too, so release follows the original
          // curved path instead of cutting through to a later timetable fix.
          if(dt>=0&&dt<=.101&&Number.isFinite(a.x)){
            row.delay+=dt;
            a.stopped=a.braking=true;
            a.waitReason=turning?'queue':'crossing';
            publish(a);
          }
          continue;
        }
        a.waitReason=null;
        a.x=pose.x;a.y=pose.y;a.dx=a.ux=pose.dx;a.dy=a.uy=pose.dy;
        a.ang=Math.atan2(a.dy,a.dx);a.distance=distance/25;
        a.stopped=a.braking=terminal||t<=leave;
        a.platformIndex=a.stopped?j:null;
        a.terminal=terminal;
        if(row.cursor!==j){
          row.cursor=j;
          row.current=platform(row,j);
          row.next=platform(row,j+3);
        }
        a.at=a.stopped?row.current?.n||null:null;
        a.nextPlatform=row.next;
        a.approach=!a.stopped&&j+6<p.length&&row.next&&p[j+5]>distance&&p[j+5]-distance<75?row.next:null;
        publish(a);
      }
      if(officialRows===null){officialFit.clear();officialTracks.clear();pendingMatches.clear();officialFrame=0;officialDiagnostics=null;return fleet;}
      cells.clear();for(const a of fleet)indexOfficial(a);
      const reportedIds=new Set(officialRows.filter(a=>a?.id&&freshReport(a,officialNow)).map(a=>a.id));
      for(const id of officialFit.keys())if(!reportedIds.has(id))officialFit.delete(id);
      for(const id of officialTracks.keys())if(!reportedIds.has(id))officialTracks.delete(id);
      // One terminal outcome per supplied report on this tick. Counters
      // retain neither vehicle identifiers nor historical coordinates.
      const clock=()=>typeof performance!=='undefined'?performance.now():Date.now(),started=clock();
      const diagnostics={at:officialNow,reports:officialRows.length,admitted:0,held:0,reasons:{},heldReasons:{},headingReasons:{}};
      const count=(table,key)=>table[key]=(table[key]||0)+1;
      function accept(a,heldReason=null){
        publish(a);indexOfficial(a);diagnostics.admitted++;
        if(heldReason){diagnostics.held++;count(diagnostics.heldReasons,heldReason);}
      }
      function blockedOfficial(a){
        if(!a?.id||a.source!=='live'||![a.x,a.y,a.ang].every(Number.isFinite))return 'invalid-pose';
        if(OuterStreets.central(a.x,a.y))return 'central-owner';
        if(trips.has(a.id))return 'duplicate-id';
        const fit=staticOfficialFit(a);if(fit)return fit;
        if(typeof SofiaWalk!=='undefined'&&SofiaWalk.active&&!SofiaWalk.ride){
          const p=SofiaWalk.pose;
          if(VehicleGeometry.intersectsDisc(a.kind,p.x,p.y,.075,a.x,a.y,a.ang))return 'player-overlap';
        }
        if(crossing&&conflict(crossing.movement,a.kind,a.x,a.y))return 'crossing-claim';
        return officialOccupied(a);
      }
      function presentState(state){
        if(!state?.pose){count(diagnostics.headingReasons,state?.headingReason||'unknown');return 'unresolved-heading';}
        let blockedReason=null;
        let a=state.pose,m=state.motion;
        if(m){
          const f=Math.max(state.progress,Math.min(1,(officialNow-m.start)/m.duration));
          // Every traversed intermediate footprint must be clear. A
          // paused/hidden frame never causes a long unverified sweep.
          const steps=Math.max(1,Math.ceil((f-state.progress)*m.travelBound/.035));
          if(steps>32||officialNow>m.start+m.duration+2000){
            state.motion=null;a=state.pose={...state.pose,wheelDistance:state.rendered?.wheelDistance??state.pose.wheelDistance,positionDiscontinuity:true};
          }else{
            let clear=true,last=state.rendered,progress=state.progress;
            for(let i=1;i<=steps;i++){
              const fraction=state.progress+(f-state.progress)*i/steps,q=observedPose(state,fraction);
              if((blockedReason=blockedOfficial(q))){clear=false;break;}
              // Probe the oriented body during sharp heading changes as
              // well as along the route, not only its centreline.
              if(last){
                const turn=Math.atan2(Math.sin(q.ang-last.ang),Math.cos(q.ang-last.ang));
                const count=Math.ceil(Math.abs(turn)/.10);
                for(let j=1;j<count;j++){
                  const w=j/count,ang=last.ang+turn*w;
                  const swept={...q,x:last.x+(q.x-last.x)*w,y:last.y+(q.y-last.y)*w,ang};
                  if((blockedReason=blockedOfficial(swept))){clear=false;break;}
                }
                if(!clear)break;
              }
              last=q;progress=fraction;
            }
            if(clear){state.progress=f;a=last;if(f>=1){state.motion=null;state.pose=a;}}
            else{
              state.progress=progress;
              // Hold only a still-clear physical pose from this observed
              // leg, never a new boarding/ETA claim or imaginary destination.
              if(!last||blockedOfficial(last)){state.rendered=null;return 'swept-'+blockedReason;}
              a={...last,transitionBlocked:true,estimatedPosition:true,reportedX:state.raw.x,reportedY:state.raw.y};
            }
          }
        }
        const blocked=blockedOfficial(a);if(blocked)return blocked;
        state.rendered=a;accept(a,blockedReason?'swept-'+blockedReason:null);
        return null;
      }
      // Keep arrival order across frames, but coalesce each identity to its
      // newest currently supplied observation. A frequently updated feed
      // prefix cannot jump in front of identities already waiting. Choose
      // work before physical admission, whose source order remains intact.
      officialFrame++;
      const matching=new Set(),scheduled=new Set();
      for(const row of officialRows){
        if(!row?.id||!freshReport(row,officialNow))continue;
        if(!requiresRouteMatch(officialTracks.get(row.id),row,officialNow))continue;
        matching.add(row.id);
        if(!pendingMatches.has(row.id))pendingMatches.set(row.id,officialFrame);
      }
      for(const id of pendingMatches.keys())if(!matching.has(id))pendingMatches.delete(id);
      for(const id of pendingMatches.keys()){
        if(scheduled.size>=MATCH_BUDGET)break;
        scheduled.add(id);pendingMatches.delete(id);
      }
      let oldest=0;
      for(const frame of pendingMatches.values())oldest=Math.max(oldest,officialFrame-frame+1);
      diagnostics.routeMatches={processed:scheduled.size,pending:pendingMatches.size,oldestWaitFrames:oldest,workMs:0};
      const consumed=new Set();
      for(const report of officialRows){
        if(!report?.id){count(diagnostics.reasons,'invalid-report');continue;}
        if(!freshReport(report,officialNow)){count(diagnostics.reasons,'expired-report');continue;}
        if(consumed.has(report.id)){count(diagnostics.reasons,'duplicate-id');continue;}
        consumed.add(report.id);
        const old=officialTracks.get(report.id);
        if(matching.has(report.id)&&!scheduled.has(report.id)){
          const last=old?.rendered;
          // Never display an old journey under a new service identity while
          // waiting. The fresh raw ledger already contains the new report.
          if(last&&freshReport(old.raw,officialNow)&&(last.bearingSource!=='static-trip-direction'||
              old.staticIndex===data.tripDirectionIndex&&old.staticIndex?.valid(officialNow))&&
              old.raw.kind===report.kind&&old.raw.num===report.num&&
              old.raw.routeId===report.routeId&&typeof SofiaLive!=='undefined'&&SofiaLive.compatibleJourney(old.raw,report)){
            const pending={...last,transitionBlocked:true,estimatedPosition:true,reportedX:report.x,reportedY:report.y};
            if(!blockedOfficial(pending)){accept(pending,'route-match-budget');continue;}
          }
          count(diagnostics.reasons,'route-match-budget');continue;
        }
        const measure=scheduled.has(report.id),before=measure?clock():0;
        const state=resolveOfficial(report,officialNow);
        if(measure)diagnostics.routeMatches.workMs+=Math.max(0,clock()-before);
        const reason=presentState(state);if(reason)count(diagnostics.reasons,reason);
      }
      diagnostics.routeMatches.workMs=Math.round(diagnostics.routeMatches.workMs*10)/10;
      diagnostics.updateMs=Math.round(Math.max(0,clock()-started)*10)/10;
      officialDiagnostics=diagnostics;
      return fleet;
    }
    function drive(dt,time){traffic?.update(dt,time,fleet,crossingBlocked);}
    return {fleet,trip,update,reserve,release,drive,traffic,turnBlocked,admissionDiagnostics:()=>officialDiagnostics?JSON.parse(JSON.stringify(officialDiagnostics)):null};
  }
  function tick(minute,dt,time=elapsed,second=null){
    if(Number.isFinite(second)){stamp=minute;elapsed=second;}
    else if(stamp!==minute){stamp=minute;elapsed=0;}
    else elapsed+=Math.max(0,Math.min(.1,dt));
    const official=typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.();
    const ride=typeof SofiaWalk!=='undefined'?SofiaWalk.ride:null,officialNow=Date.now();
    // Ledger expiry and admission share the same simulation boundary.
    simulation?.update(stamp,elapsed,official?SofiaLive.exteriorReports(officialNow):null,
      ride?.outer&&ride.id?.startsWith('sim:outer:')?ride.id:null,officialNow);
    simulation?.drive(Math.max(0,Math.min(.1,dt)),time);
  }
  function attach(data,table,network){
    if(simulation)return streets;
    simulation=create(data,table,network);
    streets=network;
    if(stamp>=0){
      const official=typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.();
      const officialNow=Date.now();
      simulation.update(stamp,elapsed,official?SofiaLive.exteriorReports(officialNow):null,null,officialNow);
    }
    return streets;
  }
  // One simulation owner. Reopening the street guide, switching views
  // or restoring WebGL never reseeds actors or advances the schedule.
  function prepare(data){
    return streets||attach(data,data.timetable,OuterStreets.create(data));
  }
  function trip(id){return simulation?.trip(id)||null;}
  function vehicleAt(x,y,r){
    const hit=a=>Math.abs(x-a.x)<2&&Math.abs(y-a.y)<2&&
      VehicleGeometry.intersectsDisc(a.kind,x,y,r,a.x,a.y,a.ang);
    return simulation?.fleet.some(hit)||simulation?.traffic?.cars.some(hit)||false;
  }
  function reserve(owner,movement){return !simulation||simulation.reserve(owner,movement);}
  function release(owner){simulation?.release(owner);}
  function poleAt(x,y,r){return !!simulation?.traffic?.poleAt(x,y,r);}
  const empty=[];
  return {create,tick,attach,prepare,trip,vehicleAt,poleAt,reserve,release,admissionDiagnostics:()=>simulation?.admissionDiagnostics()??null,turnBlocked:movement=>!!simulation?.turnBlocked(movement),get fleet(){return simulation?.fleet||empty;},get cars(){return simulation?.traffic?.cars||empty;},get signals(){return simulation?.traffic?.signals||empty;}};
})();
