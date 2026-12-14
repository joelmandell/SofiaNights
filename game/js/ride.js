'use strict';
// Read-only adapter for public transport. A red light or a held observation
// does not open a door. The service must report an actual platform event.
const SofiaRide=(()=>{
  function sample(a,kind,outer=false){
    if(!a?.id||a.retired||a.layover>0||a.transitionBlocked||a.source==='stale')return null;
    const tram=kind==='tram',p=tram||outer?a:Drivers.placeBus(a);
    const dx=p.ux??p.dx??Math.cos(p.ang),dy=p.uy??p.dy??Math.sin(p.ang);
    if(![p.x,p.y,dx,dy].every(Number.isFinite)||Math.hypot(dx,dy)<.1)return null;
    let stop=null,approach=null;
    if(outer){
      if(a.stopped&&!a.waitReason&&a.platformIndex!=null)stop='outer:'+a.platformIndex;
    }else if(a.source==='live'){
      if(a.atPlatform&&a.at&&!a.estimatedPosition)stop='live:'+a.at;
    }else if(tram){
      if(a.stopped&&a.at)stop='tram:'+a.at;
    }else{
      const platform=a.r?.stops?.[a.stop];
      if(a.wait>0&&platform&&Math.abs(platform.s-a.s)<.01)stop=a.r.id+':'+a.stop;
      else if(!a.finishing){
        approach=a.r?.stops?.find(st=>(st.s-a.s)*a.dir>0&&(st.s-a.s)*a.dir<3);
      }
    }
    const bearing=Math.atan2(dx,-dy);
    return {id:a.id,kind,num:String(a.num??''),x:p.x,y:p.y,bearing,stop,approach,
      underground:!!p.underground,eye:tram?.233:.182,outer};
  }
  function vehicle(ride){
    const list=ride.outer?OuterTransit.fleet:ride.kind==='tram'?Trams.list():Drivers.visibleBuses;
    return sample(list.find(a=>a.id===ride.id),ride.kind,ride.outer);
  }
  function accessible(q,x,y,clear){
    if(!clear)return true;
    const steps=Math.ceil(Math.hypot(x-q.x,y-q.y)/.07);
    for(let i=1;i<steps;i++){
      if(!clear(x+(q.x-x)*i/steps,y+(q.y-y)*i/steps))return false;
    }
    return true;
  }
  function near(x,y,id=null,clear){
    let best=null,score=Infinity;
    function consider(a,kind,outer){
      if(id&&a.id!==id)return;
      if(outer&&Math.hypot(a.x-x,a.y-y)>1.25)return;
      const car=sample(a,kind,outer);
      if(!car||car.underground||(!car.stop&&!car.approach))return;
      const q=car.stop?car:car.approach,d=Math.hypot(x-q.x,y-q.y);
      if(d>1.18)return;
      const rank=d+(car.stop?0:2);
      if(rank<score&&accessible(q,x,y,clear)){best=car;score=rank;}
    }
    for(const a of Drivers.visibleBuses)consider(a,a.kind==='trolleybus'?'trolleybus':'bus',false);
    for(const a of Trams.list())consider(a,'tram',false);
    if(typeof OuterTransit!=='undefined')for(const a of OuterTransit.fleet)consider(a,a.kind,true);
    return best;
  }
  function exitPoint(car,clear,pathClear){
    if(!car.stop||car.underground)return null;
    const dx=Math.sin(car.bearing),dy=-Math.cos(car.bearing);
    // Prefer the kerb beside the door. A median platform may be on the left.
    for(const side of [1,-1])for(let d=.25;d<=1.17;d+=.08){
      for(const f of [.15,0,-.18,.32,-.34]){
        const x=car.x-dy*d*side+dx*f,y=car.y+dx*d*side+dy*f;
        if(clear(x,y)&&accessible(car,x,y,pathClear))return {x,y};
      }
    }
    return null;
  }
  return Object.freeze({sample,near,vehicle,exitPoint});
})();
