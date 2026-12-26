'use strict';
// Directed circulation paths are compiled from OSM at build time. Positions
// use the same metre origin and right-hand lane convention as outer transit.
const OuterTraffic=(()=>{
  function create(routes,network){
    const cars=[],signals=[],controllers=new Map(),cells=new Map();
    const palette=['#d6d5ca','#53637e','#853d39','#b9bec7','#4c6359','#393f49'];
    function compile(points){
      let length=0;
      const edges=points.map(([x,y,major,id],i)=>{
        const [u,v]=points[(i+1)%points.length];
        const size=Math.hypot(u-x,v-y);
        const e={x:48+x/25,y:48+y/25,dx:(u-x)/size,dy:(v-y)/size,
          start:length,len:size/25,major,id};
        length+=e.len;
        return e;
      });
      const stops=[];
      for(let i=0;i<edges.length;i++){
        const e=edges[i],prev=edges[(i+edges.length-1)%edges.length];
        // Preserve the lane separation through bends. Averaging the
        // offsets alone collapses the inside and outside lanes together.
        const off=e.major&&prev.major?.11:.087;
        const scale=off/Math.max(.7,1+prev.dx*e.dx+prev.dy*e.dy);
        e.lx=e.x-(prev.dy+e.dy)*scale;
        e.ly=e.y+(prev.dx+e.dx)*scale;
        if(!e.id)continue;
        let signal=controllers.get(e.id);
        if(!signal){
          signal={id:'osm:'+e.id,x:e.x,y:e.y,dx:prev.dx,dy:prev.dy,offset:e.id%16,heads:[]};
          signals.push(signal);controllers.set(e.id,signal);
        }
        if(!signal.heads.some(h=>h.dx*prev.dx+h.dy*prev.dy>.93)){
          const side=prev.major?.25:.16;
          signal.heads.push({x:e.x-prev.dx*.18-prev.dy*side,y:e.y-prev.dy*.18+prev.dx*side,dx:prev.dx,dy:prev.dy});
        }
        stops.push({s:e.start,signal,dx:prev.dx,dy:prev.dy});
      }
      return {edges,stops,length};
    }
    function pose(route,s){
      const {edges,length}=route;
      s=(s+length)%length;
      let lo=0,hi=edges.length-1;
      while(lo<hi){
        const m=(lo+hi+1)>>1;
        if(edges[m].start>s)hi=m-1;else lo=m;
      }
      const e=edges[lo],next=edges[(lo+1)%edges.length],t=(s-e.start)/e.len;
      return {x:e.lx+(next.lx-e.lx)*t,y:e.ly+(next.ly-e.ly)*t,major:e.major};
    }
    function sample(route,s){
      const p=pose(route,s),a=pose(route,s-.13),b=pose(route,s+.13);
      p.ang=Math.atan2(b.y-a.y,b.x-a.x);
      return p;
    }
    const key=(x,y)=>Math.floor(x/2)*4096+Math.floor(y/2);
    function remove(a){
      const bucket=cells.get(a.trafficCell);
      if(!bucket)return;
      bucket.delete(a);
      if(!bucket.size)cells.delete(a.trafficCell);
    }
    function add(a){
      const k=key(a.x,a.y);
      let bucket=cells.get(k);
      if(!bucket){bucket=new Set();cells.set(k,bucket);}
      bucket.add(a);a.trafficCell=k;
    }
    function overlaps(actor,p,approach=false){
      const k=key(p.x,p.y);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const bucket=cells.get(k+4096*i+j);
        if(!bucket)continue;
        for(const other of bucket){
          if(other===actor||Math.abs(other.x-p.x)>1||Math.abs(other.y-p.y)>1)continue;
          if(approach&&other.route?.edges){
            // Grant the first vehicle reaching a conflicting path enough
            // room to clear it. Break simultaneous arrivals by stable ID.
            const dot=Math.cos(p.ang-other.ang);
            if(dot<.85){
              const ox=other.x-p.x,oy=other.y-p.y;
              const ahead=ox*Math.cos(p.ang)+oy*Math.sin(p.ang);
              const theirs=-ox*Math.cos(other.ang)-oy*Math.sin(other.ang);
              if(ahead>.08&&(theirs<.08||ahead>theirs+.03||
                  (Math.abs(ahead-theirs)<=.03&&actor.id>other.id))){
                const future=sample(actor.route,actor.s+.32);
                if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,future,other.kind,other,.025))return true;
                const otherFuture=sample(other.route,other.s+.32);
                if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,future,other.kind,otherFuture,.025))return true;
              }
            }
          }
          if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,p,other.kind,other,.009))return true;
        }
      }
      return false;
    }
    for(let i=0;i<routes.length;i++){
      const route=compile(routes[i]);
      const count=Math.max(1,Math.min(10,Math.floor(route.length/24)));
      for(let j=0;j<count;j++){
        const n=cars.length;
        const car={id:'outer-car:'+i+':'+j,kind:['sedan','hatch','taxi','sedan'][n%4],
          col:n%4===2?'#e7b342':palette[(i+j)%palette.length],variant:n%24,
          route,s:route.length*(j+.5)/count,speed:0,distance:0};
        const p=sample(route,car.s);
        if(overlaps(car,p)||!network.clearDisc(p.x,p.y,.075))continue;
        Object.assign(car,p);cars.push(car);add(car);
      }
    }
    const poles=new Map();
    for(const signal of signals)for(const h of signal.heads){
      const k=key(h.x,h.y);
      if(!poles.has(k))poles.set(k,[]);
      poles.get(k).push(h);
    }
    function poleAt(x,y,r){
      const k=key(x,y);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const heads=poles.get(k+4096*i+j);
        if(heads&&heads.some(h=>Math.hypot(x-h.x,y-h.y)<r+.014))return true;
      }
      return false;
    }
    const previous=[];
    function update(dt,time,transit,crossingBlocked){
      for(const a of previous)remove(a);
      previous.length=0;
      for(const a of transit){add(a);previous.push(a);}

      for(const a of cars){
        const route=a.route;
        let limit=a.major?.52:.32,room=Infinity;
        for(const stop of route.stops){
          const d=(stop.s-a.s+route.length)%route.length;
          if(d>1.5||d<.2)continue;
          const phase=Drivers.phase(stop.signal,stop.dx,stop.dy,time);
          const gap=d-.32;
          if(phase.red||(phase.amber&&gap>=a.speed*a.speed/.56))room=Math.min(room,Math.max(0,gap));
        }
        limit=Math.min(limit,Math.sqrt(.56*room));
        const speed=Math.max(a.speed-.32*dt,Math.min(limit,a.speed+.16*dt));
        const ds=Math.min(speed*dt,room);
        const p=sample(route,a.s+ds);
        const reason=room<=.00001?'signal':crossingBlocked(a.kind,p.x,p.y)?'crossing':
          (Math.max(Math.abs(p.x-48),Math.abs(p.y-48))<50&&Drivers.seamTurnBlocked?.(a.kind,p)||
            overlaps(a,p,true))?'queue':null;
        a.waitReason=reason;
        a.braking=!!reason||speed<a.speed;
        a.speed=reason?0:speed;
        if(reason)continue;
        const moved=key(p.x,p.y)!==a.trafficCell;
        if(moved)remove(a);
        a.s=(a.s+ds)%route.length;a.distance+=ds;
        Object.assign(a,p);if(moved)add(a);
      }
    }
    // Look up only the indexed cells at a central-road turn, never
    // scan the exterior fleet for each of the sampled poses.
    function nearTurn(x,y,hit){
      const k=key(x,y);
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        for(const actor of cells.get(k+4096*i+j)||[]){
          if(actor.route?.edges&&hit(actor))return true;
        }
      }
      return false;
    }
    return {cars,signals,update,overlaps,poleAt,nearTurn};
  }
  return {create};
})();
