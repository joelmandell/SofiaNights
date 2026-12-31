'use strict';
/* Isolated bridge from SofiaLive to the existing simulation occupancy APIs.
   It is deliberately read-only: it neither moves actors nor claims a route. */
const SofiaLiveOccupancy = (() => {
  function create({SofiaLive,Drivers,Renderer,Trams,VehicleGeometry}) {
    if(!SofiaLive||!Drivers||!Renderer||!Trams||!VehicleGeometry)throw Error('live occupancy requires all actor owners');
    const TRAM_BUCKET=1.5,ROAD_BUCKET=1.5;
    let tramKey=null,tramBuckets=new Map(),roadKey=null,roadBuckets=new Map();
    const buildIndex=(rows,cell)=>{
      const buckets=new Map();
      for(const row of rows){
        const k=Math.floor(row.x/cell)+','+Math.floor(row.y/cell);
        if(!buckets.has(k))buckets.set(k,[]);
        buckets.get(k).push(row);
      }
      return buckets;
    };
    const nearby=(buckets,x,y,r,cell)=>{
      const n=Math.ceil(r/cell),bx=Math.floor(x/cell),by=Math.floor(y/cell),out=[];
      for(let ix=bx-n;ix<=bx+n;ix++)for(let iy=by-n;iy<=by+n;iy++)out.push(...(buckets.get(ix+','+iy)||[]));
      return out;
    };
    const roadIndex=()=>{
      const frame=Math.floor(Date.now()/16),staged=SofiaLive.stagedRows||[];
      const key=`${SofiaLive.revision}:${frame}:${staged.length}`;
      if(key===roadKey)return roadBuckets;
      roadKey=key;
      const current=SofiaLive.withClearancePaused(()=>[
        ...SofiaLive.list('bus'),...SofiaLive.list('trolleybus')
      ])||[];
      roadBuckets=buildIndex([...current,...staged],ROAD_BUCKET);
      return roadBuckets;
    };
    const tramIndex=()=>{
      // Trams.clock advances in Trams.update every visual tick; SofiaLive
      // revision advances for each feed snapshot. Both invalidate this index.
      const clock=Trams.clock;
      if(!Number.isFinite(clock)){
        const rows=SofiaLive.withClearancePaused(()=>Trams.list())||[];
        return buildIndex(rows,TRAM_BUCKET);
      }
      const key=`${SofiaLive.revision}:${clock}`;
      if(key===tramKey)return tramBuckets;
      tramKey=key;tramBuckets=new Map();
      const rows=SofiaLive.withClearancePaused(()=>Trams.list())||[];
      for(const row of rows){
        const k=Math.floor(row.x/TRAM_BUCKET)+','+Math.floor(row.y/TRAM_BUCKET);
        if(!tramBuckets.has(k))tramBuckets.set(k,[]);
        tramBuckets.get(k).push(row);
      }
      return tramBuckets;
    };
    const levelAt=(from,to,t)=>{
      if(!!from.underground===!!to.underground)return !!to.underground;
      if(Number.isFinite(from.portalDepth)&&Number.isFinite(to.portalDepth))
        return from.portalDepth*(1-t)+to.portalDepth*t>=0;
      return t<.5?!!from.underground:!!to.underground;
    };
    const angleOf=row=>Number.isFinite(row.ang)?row.ang:Math.atan2(row.dy??Math.sin((row.bearing||0)*Math.PI/180),row.dx??-Math.cos((row.bearing||0)*Math.PI/180));
    const sweptOverlap=(kind,pose,otherKind,other)=>{
      const a=pose.sweepFrom||pose,b=other.sweepFrom||other;
      const distance=Math.max(Math.hypot(pose.x-a.x,pose.y-a.y),Math.hypot(other.x-b.x,other.y-b.y));
      const n=Math.max(1,Math.ceil(distance/.025)),a0=angleOf(a),a1=angleOf(pose),b0=angleOf(b),b1=angleOf(other);
      const arc=(x,y,t)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t;
      for(let i=0;i<=n;i++){
        const t=i/n,pa={x:a.x+(pose.x-a.x)*t,y:a.y+(pose.y-a.y)*t,ang:arc(a0,a1,t)},pb={x:b.x+(other.x-b.x)*t,y:b.y+(other.y-b.y)*t,ang:arc(b0,b1,t)};
        if(levelAt(a,pose,t)===levelAt(b,other,t)&&VehicleGeometry.vehicleFootprintsOverlap(kind,pa,otherKind,pb))return true;
      }
      return false;
    };
    function clear(pose,_previous,diagnostic){
      const reject=reason=>{if(diagnostic)diagnostic.reason=reason;return false;};
      const kind=pose.kind==='trolleybus'?'trolleybus':pose.kind;
      const bearing=Number.isFinite(pose.bearing)?pose.bearing:0,rad=bearing*Math.PI/180;
      const angle=Math.atan2(-Math.cos(rad),Math.sin(rad));
      const size=VehicleGeometry.size(kind),reach=Math.hypot(size.l,size.w)+.42;
      const claimActor=kind==='tram'?{r:true}:{kind,off:0};
      const claimBlocked=pose.underground?false:Drivers.pedestrianClaimBlocksVehicle
        ? Drivers.pedestrianClaimBlocksVehicle(claimActor,kind,{x:pose.x,y:pose.y,ang:angle},0)
        : kind==='tram'&&Drivers.pedestrianClaimBlocksTram&&Drivers.pedestrianClaimBlocksTram({x:pose.x,y:pose.y,dx:Math.sin(rad),dy:-Math.cos(rad)},0);
      if(claimBlocked)return reject('pedestrian-claim');
      // Only the coach actually replaced by this observation may be
      // omitted. Other departures on the same line remain obstacles.
      const replacement=pose.replacementId!==undefined?pose.replacementId:
        kind==='tram'?Trams.tramReplacement?.(pose):Drivers.busReplacement?.(pose);
      const sameService=(actor,actorKind)=>replacement!=null&&actor?.id===replacement&&
        actorKind==='bus'&&pose.lineKnown===true&&(actor.source==null||actor.source==='sim')&&
        actor.kind===pose.kind&&String(actor.num)===String(pose.num);

      for(const q of Drivers.nearbyVehicles(pose.x,pose.y,reach,!!pose.underground)){
        if(q.actor?.id===pose.id||sameService(q.actor,q.kind))continue;
        if((q.actor?.source==='live'||q.actor?.source==='stale')
          ?sweptOverlap(kind,pose,q.kind,q.actor):VehicleGeometry.vehicleFootprintsOverlap(kind,{...pose,ang:angle},q.kind,q.p))return reject('vehicle-overlap');
      }
      // The road index is refreshed by Drivers.update, so during a feed
      // snapshot it may not yet include another row accepted earlier in this
      // same batch. Read existing live road rows without re-entering clearance,
      // then check the staged batch too.
      for(const other of nearby(roadIndex(),pose.x,pose.y,reach+.38,ROAD_BUCKET)){
        if(other.id===pose.id)continue;
        const otherKind=other.kind==='trolleybus'?'trolleybus':other.kind;
        const otherAngle=Math.atan2(other.dy??-Math.cos((other.bearing||0)*Math.PI/180),other.dx??Math.sin((other.bearing||0)*Math.PI/180));
        if(sweptOverlap(kind,pose,otherKind,{...other,ang:otherAngle}))return reject('live-road-overlap');
      }
      if(pose.underground&&(!pose.sweepFrom||pose.sweepFrom.underground))return true;
      // Rail actors are owned by Trams, not the road vehicle index. As above,
      // only same-service simulation is exempted from the prospective handoff.
      const index=tramIndex(),cells=Math.ceil(reach/TRAM_BUCKET),bx=Math.floor(pose.x/TRAM_BUCKET),by=Math.floor(pose.y/TRAM_BUCKET);
      for(let ix=bx-cells;ix<=bx+cells;ix++)for(let iy=by-cells;iy<=by+cells;iy++)
        for(const tram of index.get(ix+','+iy)||[]){
          if(tram.id===pose.id||(kind==='tram'&&tram.source==='sim'&&replacement!=null&&tram.id===replacement))continue;
          if(Math.hypot(pose.x-tram.x,pose.y-tram.y)>reach+Math.hypot(VehicleGeometry.size('tram').l,VehicleGeometry.size('tram').w))continue;
          const ang=Math.atan2(tram.dy??0,tram.dx??1);
          if(sweptOverlap(kind,pose,'tram',{...tram,ang}))return reject('tram-overlap');
        }
      if(pose.underground)return true;
      // Reuse the Renderer spatial buckets and its inside/gone lifecycle.
      for(const p of Renderer.nearPeds(pose.x,pose.y,reach+.20)){
        if(p.gone||p.state==='inside')continue;
        if(VehicleGeometry.intersectsDisc(kind,p.x,p.y,.19,pose.x,pose.y,angle))return reject('pedestrian-overlap');
      }
      return true;
    }
    return clear;
  }
  return Object.freeze({create});
})();
