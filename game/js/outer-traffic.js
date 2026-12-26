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
    // Consecutive samples normally share a segment. Follow the hint in
    // either direction for the heading probes, even around the loop seam.
    function pose(route,s,i,out){
      const {edges,length}=route;
      s=(s+length)%length;
      if(s<edges[i].start&&i===0)i=edges.length-1;
      else if(s<edges[i].start&&i===edges.length-1&&s<edges[0].len)i=0;
      while(i>0&&s<edges[i].start)i--;
      while(i+1<edges.length&&s>=edges[i+1].start)i++;
      const e=edges[i],next=edges[i+1]||edges[0],t=(s-e.start)/e.len;
      out.x=e.lx+(next.lx-e.lx)*t;out.y=e.ly+(next.ly-e.ly)*t;
      return i;
    }
    const tail={},nose={};
    function sample(route,s,hint,p){
      const i=pose(route,s,hint,p);
      pose(route,s-.13,i,tail);pose(route,s+.13,i,nose);
      p.ang=Math.atan2(nose.y-tail.y,nose.x-tail.x);
      p.major=route.edges[i].major;
      return i;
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
    const future={},otherFuture={};
    function overlaps(actor,p,approach=false){
      // The one-tile broad phase spans at most two 2-tile cells per
      // axis. Preserve the same detailed checks and actor ordering.
      const k=key(p.x-1,p.y-1);
      let projected=false;
      for(let i=0;i<=1;i++)for(let j=0;j<=1;j++){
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
                if(!projected){
                  sample(actor.route,actor.s+.32,actor.edge,future);
                  projected=true;
                }
                if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,future,other.kind,other,.025))return true;
                sample(other.route,other.s+.32,other.edge,otherFuture);
                if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,future,other.kind,otherFuture,.025))return true;
              }
            }
          }
          if(VehicleGeometry.vehicleFootprintsOverlap(actor.kind,p,other.kind,other,.009))return true;
        }
      }
      return false;
    }
    const p={};
    for(let i=0;i<routes.length;i++){
      const route=compile(routes[i]);
      const count=Math.max(1,Math.min(10,Math.floor(route.length/24)));
      for(let j=0;j<count;j++){
        const n=cars.length;
        const car={id:'outer-car:'+i+':'+j,kind:['sedan','hatch','taxi','sedan'][n%4],
          col:n%4===2?'#e7b342':palette[(i+j)%palette.length],variant:n%24,
          route,s:route.length*(j+.5)/count,speed:0,distance:0};
        car.edge=sample(route,car.s,0,p);
        car.firstSignal=0;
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
        // Stops are sorted by chainage. Find the first upcoming one,
        // then visit only the 1.5-tile decision window across the seam.
        const stops=route.stops;
        while(a.firstSignal<stops.length&&stops[a.firstSignal].s<a.s)a.firstSignal++;
        for(let i=0;i<stops.length;i++){
          const index=a.firstSignal+i;
          const stop=stops[index<stops.length?index:index-stops.length];
          const d=(stop.s-a.s+route.length)%route.length;
          if(d>1.5)break;
          if(d<.2)continue;
          const phase=Drivers.phase(stop.signal,stop.dx,stop.dy,time);
          const gap=d-.32;
          if(phase.red||(phase.amber&&gap>=a.speed*a.speed/.56))room=Math.min(room,Math.max(0,gap));
        }
        limit=Math.min(limit,Math.sqrt(.56*room));
        const speed=Math.max(a.speed-.32*dt,Math.min(limit,a.speed+.16*dt));
        const ds=Math.min(speed*dt,room);
        const edge=sample(route,a.s+ds,a.edge,p);
        const reason=room<=.00001?'signal':crossingBlocked(a.kind,p.x,p.y)?'crossing':
          (Math.max(Math.abs(p.x-48),Math.abs(p.y-48))<50&&Drivers.seamTurnBlocked?.(a.kind,p)||
            overlaps(a,p,true))?'queue':null;
        a.waitReason=reason;
        a.braking=!!reason||speed<a.speed;
        a.speed=reason?0:speed;
        if(reason)continue;
        const moved=key(p.x,p.y)!==a.trafficCell;
        if(moved)remove(a);
        if(a.s+ds>=route.length)a.firstSignal=0;
        a.s=(a.s+ds)%route.length;a.distance+=ds;
        a.x=p.x;a.y=p.y;a.ang=p.ang;a.major=p.major;a.edge=edge;
        if(moved)add(a);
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
