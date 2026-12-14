'use strict';
// Timetable-derived simulated poses. The service day follows the central
// calendar. Between turns only physical motion advances.
const OuterTransit=(()=>{
  let stamp=-1,elapsed=0,simulation=null;
  function create(data,table,network){
    const paths=new Map(),active=[],fleet=[];
    const traffic=data.carRoutes?OuterTraffic.create(data.carRoutes,network):null;
    let current=null,crossing=null;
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
    function select(minute){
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
          if(at>=end||!services.has(service))continue;
          const pattern=table.patterns[index],route=pattern[0];
          const [type,num]=data.routes[route];
          const kind=type==='0'?'tram':type==='11'?'trolleybus':'bus';
          const segments=path(route);
          if(!segments.length)continue;
          const id='sim:outer:'+date+':'+i;
          const existing=prior.get(id);
          if(existing){existing.age=at-start;active.push(existing);continue;}
          const actor={id,kind,num,source:'sim',route,ang:0};
          active.push({actor,pattern,segments,age:at-start,duration:end-start});
        }
      }
      current=minute;
    }
    function update(minute,seconds){
      // Admit departures throughout a long turn, including midnight.
      // An economy turn reanchors the schedule to Game.dayTime.
      const offset=Math.floor(seconds/60);
      minute+=offset;seconds-=offset*60;
      if(current!==minute)select(minute);
      fleet.length=0;
      for(const row of active){
        const {pattern:p,segments,actor:a}=row;
        const scheduled=row.age+seconds;
        const dt=scheduled-row.last;
        row.last=scheduled;
        if(!(dt>=0&&dt<=.101))row.delay=0;
        const t=scheduled-row.delay;
        if(t>=row.duration)continue;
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

        if(crossing&&conflict(crossing.movement,a.kind,pose.x,pose.y)){
          // Hold the service cursor too, so release follows the original
          // curved path instead of cutting through to a later timetable fix.
          if(dt>=0&&dt<=.101&&Number.isFinite(a.x)){
            row.delay+=dt;
            a.stopped=a.braking=true;
            a.waitReason='crossing';
            if(!OuterStreets.central(a.x,a.y))fleet.push(a);
          }
          continue;
        }
        a.waitReason=null;
        a.x=pose.x;a.y=pose.y;a.dx=a.ux=pose.dx;a.dy=a.uy=pose.dy;
        a.ang=Math.atan2(a.dy,a.dx);a.distance=distance/25;
        a.stopped=a.braking=t<=leave;
        a.platformIndex=a.stopped?j:null;
        if(!OuterStreets.central(a.x,a.y))fleet.push(a);
      }
      return fleet;
    }
    function drive(dt,time){traffic?.update(dt,time,fleet,crossingBlocked);}
    return {fleet,update,reserve,release,drive,traffic};
  }
  function tick(minute,dt,time=elapsed,second=null){
    if(Number.isFinite(second)){stamp=minute;elapsed=second;}
    else if(stamp!==minute){stamp=minute;elapsed=0;}
    else elapsed+=Math.max(0,Math.min(.1,dt));
    simulation?.update(stamp,elapsed);
    simulation?.drive(Math.max(0,Math.min(.1,dt)),time);
  }
  function attach(data,table,network){
    if(!simulation)simulation=create(data,table,network);
    if(stamp>=0)simulation.update(stamp,elapsed);
  }
  function vehicleAt(x,y,r){
    const hit=a=>Math.abs(x-a.x)<2&&Math.abs(y-a.y)<2&&
      VehicleGeometry.intersectsDisc(a.kind,x,y,r,a.x,a.y,a.ang);
    return simulation?.fleet.some(hit)||simulation?.traffic?.cars.some(hit)||false;
  }
  function reserve(owner,movement){return !simulation||simulation.reserve(owner,movement);}
  function release(owner){simulation?.release(owner);}
  function poleAt(x,y,r){return !!simulation?.traffic?.poleAt(x,y,r);}
  const empty=[];
  return {create,tick,attach,vehicleAt,poleAt,reserve,release,get fleet(){return simulation?.fleet||empty;},get cars(){return simulation?.traffic?.cars||empty;},get signals(){return simulation?.traffic?.signals||empty;}};
})();
