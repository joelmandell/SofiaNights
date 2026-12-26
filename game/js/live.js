'use strict';
/* ============================================================
   SofiaNights · live public transport
   The Sofia Urban Mobility Centre publishes GTFS Realtime at
   gtfs.sofiatraffic.bg (CC-BY-4.0): every tram, bus and trolleybus in the
   city, with its position, its line and where it is going. We read the
   vehicle-positions feed and display all supported surface transport.

   The payload is protobuf. Rather than ship a protobuf runtime for four
   message types, `pb()` below reads the wire format directly — varints, length-delimited fields and fixed-width floating-point values.

   In the APK the request goes through AndroidTrams (a native bridge pinned
   to one host) so the WebView stays in its file:// sandbox; on the web it
   falls back to fetch(). Everything degrades to the simulated network when
   the feed is gone.
   ============================================================ */

/* ---- a very small protobuf reader ---- */
const PB = (() => {
  function varint(b, i) {
    let v = 0, shift = 0, byte;
    do {
      if (i >= b.length) throw new Error('truncated varint');
      if (shift > 63) throw Error('oversize varint');
      byte = b[i++];
      if(shift===63&&byte>1)throw Error('oversize varint');
      v += (byte & 0x7f) * Math.pow(2, shift);
      shift += 7;
    } while (byte & 0x80);
    return [v, i];
  }
  /* decode one message into { fieldNumber: [values] }, where a value is a
     number (varint), a float (wire type 5) or a Uint8Array (wire type 2) */
  function decode(buf,feed=false) {
    if(!buf||typeof buf.subarray!=='function')throw Error('invalid message');
    let fields=0;
    const out = {};
    let i = 0;
    while (i < buf.length) {
      let key;
      [key, i] = varint(buf, i);
      if(key>0xffffffff||++fields>(feed?10064:256))throw Error('invalid key or field count');
      const field = key >>> 3, wt = key & 7;
      if(feed&&field===2&&(wt!==2||out[2]?.length>=10000))throw Error('invalid or excessive entities');
      if(!field)throw Error('invalid field');
      let val;
      if (wt === 0) { [val, i] = varint(buf, i); }
      else if (wt === 1) {
        if(i+8>buf.length)throw Error('truncated fixed64');
        /* Fixed64; tolerate providers using double precision positions */
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 8);
        val = dv.getFloat64(0, true);
        i += 8;
      } else if (wt === 2) {
        let len;
        [len, i] = varint(buf, i);
        if(!Number.isSafeInteger(len)||len<0||i+len>buf.length)throw Error('truncated field');
        if(len>65536)throw Error('oversize field');
        val = buf.subarray(i, i + len);
        i += len;
      } else if (wt === 5) {
        if(i+4>buf.length)throw Error('truncated fixed32');
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 4);
        val = dv.getFloat32(0, true);
        i += 4;
      } else { throw Error('unsupported wire type'); }
      // Fixed-width floats can have the same JS value as an enum or clock.
      // Keep that distinction for singular integer fields.
      const values=out[field]||(out[field]=[]);
      if(wt===1||wt===5)values.floating=true;
      values.push(val);
    }
    return out;
  }
  const num = (m, f) => (m && m[f] && typeof m[f][0] === 'number' ? m[f][0] : null);
  const integer=(m,f)=>m?.[f]?.floating?null:num(m,f);
  const str = (m, f) => {
    const v = m && m[f] && m[f][0];
    if(v==null)return null;
    if(typeof v.subarray!=='function'||v.length>1024)throw Error('invalid text field');
    let s = '';
    for (let i = 0; i < v.length; i++) s += String.fromCharCode(v[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { throw Error('invalid UTF-8'); }
  };
  const msg = (m, f) => m?.[f] ? decode(m[f][0]) : null;
  return { decode, num, integer, str, msg };
})();

/* One network adapter for all surface transit. Raw observations are kept
   separate from display interpolation. Never invent future GPS positions. */
const SofiaLive = {
  URL:'https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions',
  ATTRIB:'GTFS Realtime © Център за градска мобилност (София), CC BY 4.0',
  MAX_BYTES:4194304, POLL:20000, MAX_AGE:90000, MIN_PLAY:6000,
  routeCache:new Map(),MAX_ROUTE_CACHE:256,
  busy:false,pending:null,error:null,via:null,at:0,feedAt:0,lastPublication:0,count:0,timer:0,timeout:0,fetchController:null,onChange:null,
  tracks:new Map(),coverage:new Set(),revision:0,displayCache:null,clearance:null,stagedRows:null,
  handoffs:new Map(),HANDOFF_MS:650,pendingSnapshot:null,pendingAt:0,framePrevious:new Map(),frameCurrent:new Map(),frameAt:0,frameDuration:0,
  serviceKey(kind,num){return `${kind}:${String(num)}`;},
  transition(key,phase,now){const h=this.handoffs.get(key);return h&&h.phase===phase&&now-h.start<this.HANDOFF_MS?h:null;},
  alpha(h,now){return this.HANDOFF_MS<=0?1:Math.max(0,Math.min(1,(now-h.start)/this.HANDOFF_MS));},
  simOpacity(kind,num,now=Date.now()){
    if(this.clockRolledBack(now))return 1;
    const h=this.handoffs.get(this.serviceKey(kind,num));if(!h)return 1;
    if(h.phase==='toLive')return now-h.start<this.HANDOFF_MS?1:0;
    if(h.phase==='live')return 0;
    // Road vehicles do not call covered() (tram snapshots do), so the
    // outgoing live owner must release its hidden simulated fallback here
    // once the serial handoff interval ends. Otherwise a bus can stay hidden
    // indefinitely after a feed expires.
    if(h.phase==='toSim')return now-h.start<this.HANDOFF_MS?0:1;
    return 1;
  },
  beginReturnToSimulation(now){
    for(const [id,t] of this.tracks){
      const key=this.serviceKey(t.row.kind,t.row.num),h=this.handoffs.get(key);
      if(!h||h.phase==='toSim'||h.phase==='sim')continue;
      // A late resume must not replay an old fix for a new handoff.
      if(t.pending||now-t.row.observedAt>this.MAX_AGE+this.HANDOFF_MS)continue;
      this.handoffs.set(key,{phase:'toSim',start:Math.min(now,t.row.observedAt+this.MAX_AGE),trackId:id});
    }
    for(const [key,h] of this.handoffs){
      if(h.phase==='live'||h.phase==='toLive')this.handoffs.delete(key);
    }
  },
  setClearance(fn){this.clearance=typeof fn==='function'?fn:null;this.displayCache=null;},
  canPresent(pose,previous=null){
    if(!this.clearance)return true;
    try{return this.clearance(pose,previous)!==false;}catch(e){return false;}
  },
  // Trams.list() consults SofiaLive.list(). An occupancy callback may need
  // that consumer's simulated fallback poses while SofiaLive.list() is itself
  // evaluating a candidate. Pause the callback only for this synchronous
  // nested query, then restore both callback and cache exactly.
  withClearancePaused(read){
    if(typeof read!=='function')return null;
    const clearance=this.clearance,cache=this.displayCache,paused=this.checkingOccupancy;
    this.checkingOccupancy=true;
    this.clearance=null;this.displayCache=null;
    try{return read();}
    finally{this.checkingOccupancy=paused;this.clearance=clearance;this.displayCache=cache;}
  },
  mode(routeId){
    if(typeof routeId!=='string'||routeId.length>80)return null;
    const routes=typeof SOFIA_TRANSIT_ROUTES==='undefined'?null:SOFIA_TRANSIT_ROUTES;
    const mapped=routes&&Object.prototype.hasOwnProperty.call(routes,routeId)?routes[routeId]:null;
    if(mapped)return {kind:mapped.kind,num:mapped.num,lineKnown:true};
    const tram=typeof TRAM_ROUTES==='undefined'?null:TRAM_ROUTES.find(r=>r.id===routeId);
    if(tram)return {kind:'tram',num:String(tram.num),lineKnown:true};
    const m=/^(TB|TM|A)[-_ ]?[0-9]+[A-Za-zА-Яа-я]*$/i.exec(routeId);
    if(!m)return null;
    return {kind:m[1].toUpperCase()==='TM'?'tram':m[1].toUpperCase()==='TB'?'trolleybus':'bus',num:routeId,lineKnown:false};
  },
  // GTFS TripDescriptor. Direction zero is a value, not missing data.
  journey(trip){
    const direction=PB.integer(trip,6);
    return {tripId:PB.str(trip,1),routeId:PB.str(trip,5),startDate:PB.str(trip,3),
      startTime:PB.str(trip,2),directionId:direction===0||direction===1?direction:null};
  },
  compatibleJourney(a,b){
    return ['routeId','tripId','startDate','startTime','directionId'].every(k=>
      a[k]==null||b[k]==null||a[k]===b[k]);
  },
  notices:new Map(),
  mergeNotices(previous,incoming,now){
    const merged=new Map();
    for(const source of [previous,incoming]){
      if(!source)continue;
      for(const [id,entries] of source)for(const notice of entries){
        if(now-notice.at>this.MAX_AGE)continue;
        if(!merged.has(id))merged.set(id,[]);
        const list=merged.get(id);
        const index=list.findIndex(c=>c.routeId===notice.routeId&&c.startDate===notice.startDate&&
          c.startTime===notice.startTime&&c.directionId===notice.directionId);
        if(index<0)list.push(notice);
        else if(list[index].at<notice.at)list[index]=notice;
      }
    }
    return merged;
  },
  cancelled(row,cancellations){
    return cancellations?.get(row.tripId)?.some(c=>c.at>=row.observedAt&&this.compatibleJourney(c,row));
  },
  parse(buf,now=Date.now()){
    if(buf?.length>this.MAX_BYTES)throw Error('oversize feed');
    const feed=PB.decode(buf,true),header=PB.msg(feed,1);
    const version=PB.str(header,1);
    if(!version)throw Error('missing GTFS header');
    if(version!=='2.0'&&version!=='1.0')throw Error('unsupported GTFS version');
    if(feed[1].length!==1||header[2]?.length>1||header[3]?.length>1)throw Error('ambiguous GTFS header');
    const stamp=PB.integer(header,3);
    if(header[3]&&(!Number.isSafeInteger(stamp)||stamp<=0))throw Error('invalid feed timestamp');
    const feedAt=(stamp||0)*1000;
    if(feedAt&&(now-feedAt>this.MAX_AGE||feedAt-now>30000))throw Error('stale or future feed');
    if(header[2]&&PB.integer(header,2)!==0)throw Error('differential or unknown snapshot unsupported');
    const rows=[],seen=new Map(),cancellations=new Map();
    const entities=new Map(),ambiguous=new Set();
    const validId=id=>id==null||id.trim().length>0&&!/[\x00-\x1f\x7f]/.test(id);
    let missingTimes=0;
    for(const raw of feed[2]||[]){
      const ent=PB.decode(raw),veh=PB.msg(ent,4);
      if(ent[2]&&(ent[2].length!==1||PB.integer(ent,2)!==0))continue;
      if(ent[1]?.length>1||ent[3]?.length>1||ent[4]?.length>1||ent[3]&&ent[4])continue;
      const update=veh?null:PB.msg(ent,3),payload=veh||update;
      if(payload?.[1]?.length>1||veh?.[5]?.length>1||update?.[4]?.length>1)continue;
      const trip=PB.msg(payload,1);
      if(!trip)continue;
      // An invalid direction must not become a wildcard cancellation.
      // Reject repeated identity fields rather than choosing a wire order.
      if([1,2,3,4,5,6].some(f=>trip[f]?.length>1)||
         trip[6]&&![0,1].includes(PB.integer(trip,6)))continue;
      const journey=this.journey(trip),{tripId,routeId}=journey;
      if(!validId(tripId)||!validId(routeId))continue;
      const relation=PB.integer(trip,4);
      if(trip[4]&&relation==null)continue;
      if(relation===3||relation===7){
        // A cancellation can omit position and route. Require a trip and
        // source time so a delayed message cannot retire a newer fix.
        const hasTime=veh?.[5]||update?.[4];
        const at=hasTime?(PB.integer(veh,5)??PB.integer(update,4))*1000:feedAt;
        if(!Number.isSafeInteger(at)||at<=0)continue;
        if(tripId&&at&&now-at<=this.MAX_AGE&&at-now<=30000){
          if(!cancellations.has(tripId))cancellations.set(tripId,[]);
          cancellations.get(tripId).push({...journey,at});
        }
        continue;
      }
      if(!veh)continue;
      const mode=this.mode(routeId);
      if(!mode)continue;
      const pos=PB.msg(veh,2),lat=PB.num(pos,1),lon=PB.num(pos,2);
      // Singular fields cannot resolve conflicting observations by wire order.
      if(veh[4]?.length>1||veh[7]?.length>1||pos?.[1]?.length>1||
         pos?.[2]?.length>1||pos?.[3]?.length>1||pos?.[5]?.length>1)continue;
      if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<42.4||lat>43||lon<22.9||lon>23.8)continue;
      // A publication or receipt timestamp cannot date a vehicle fix.
      const at=PB.integer(veh,5)*1000;
      if(!Number.isSafeInteger(at)||at<=0){missingTimes++;continue;}
      if(now-at>this.MAX_AGE||at-now>30000)continue;
      const desc=PB.msg(veh,8);
      if(desc?.[1]?.length>1||veh[8]?.length>1||veh[2]?.length>1)continue;
      const entityId=PB.str(ent,1),vehicleId=PB.str(desc,1);
      if(!validId(entityId)||!validId(vehicleId))continue;
      const id=vehicleId||entityId||tripId;
      if(!id)continue;
      const key=mode.kind+':'+id;
      // One entity cannot identify two vehicles in a full snapshot.
      // Quarantine both conflicting keys without losing unrelated fixes.
      if(entityId){
        const prior=entities.get(entityId);
        if(prior&&prior!==key){ambiguous.add(prior);ambiguous.add(key);}
        entities.set(entityId,key);
      }
      const index=seen.get(key)??rows.length,prior=rows[index];
      if(prior&&prior.observedAt>at)continue;
      seen.set(key,index);
      const t=geoToTile(lat,lon),bearing=PB.num(pos,3),rawSpeed=PB.num(pos,5);
      // A deliberately broad plausibility bound in metres per second.
      // Discard a bad optional sensor value without inventing a stop.
      const speed=Number.isFinite(rawSpeed)&&rawSpeed>=0&&rawSpeed<=55?rawSpeed:null;
      const route=mode.kind==='tram'&&mode.lineKnown?Trams.routeOf(mode.num):null;
      const fix={...mode,id:key,...journey,x:t.x,y:t.y,lat,lon,observedAt:at,
        bearing:Number.isFinite(bearing)&&bearing>=0&&bearing<=360?bearing:null,
        speed,
        atPlatform:PB.integer(veh,4)===1,
        stopped:PB.integer(veh,4)===1||(speed!=null&&speed<.6),
        at:PB.str(veh,7),name:route?route.name:'',color:route?route.color:mode.kind==='trolleybus'?'#3275aa':mode.kind==='tram'?'#F7941D':'#2f7a4f',source:'live'};
      // A newer fix supersedes an older tie. Equal timestamps with
      // incompatible observations cannot be ordered by wire position.
      if(prior?.observedAt===at){
        if(Object.keys(fix).some(k=>fix[k]!==prior[k]))prior.conflict=true;
      }else rows[index]=fix;
    }
    const active=rows.filter(row=>!row.conflict&&!ambiguous.has(row.id)&&!this.cancelled(row,cancellations));
    return {rows:active,coverage:new Set(active.map(row=>row.kind)),cancellations,
      feedAt:feedAt||null,receivedAt:now,missingTimes};
  },
  // Match two observations to the same route polyline. Motion follows bends,
  // never extrapolates beyond the newest observation, and deliberately lags GPS.
  routePaths(row){
    // Only cache routes that resolve to bundled geometry. Unknown public
    // IDs may change every poll and must not grow a persistent negative cache.
    const key=row.kind+':'+row.routeId;
    if(this.routeCache.has(key)){
      const cached=this.routeCache.get(key);
      this.routeCache.delete(key);this.routeCache.set(key,cached);
      return cached;
    }
    let raw=[];
    if(row.kind==='tram'&&typeof TRAM_ROUTES!=='undefined'){
      const r=TRAM_ROUTES.find(r=>r.id===row.routeId||String(r.num)===String(row.num));
      if(r)raw=r.paths;
    }else if(row.lineKnown&&typeof SOFIA_BUS!=='undefined'){
      raw=SOFIA_BUS.filter(r=>(!r.mode||r.mode===row.kind)&&
        (r.n==='Х50'?'X50':String(r.n))===String(row.num)).map(r=>r.p);
    }
    const paths=raw.filter(p=>p&&p.length>1).map(pts=>{
      const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
      return {pts,cum,len:cum[cum.length-1]};
    });
    if(paths.length){
      if(this.routeCache.size>=this.MAX_ROUTE_CACHE)this.routeCache.delete(this.routeCache.keys().next().value);
      this.routeCache.set(key,paths);
    }
    return paths;
  },
  project(path,x,y,bearing=null,forward=false,arrival=false){
    let best=null,score=Infinity,firstPass=null,ambiguous=false;
    for(let i=1;i<path.pts.length;i++){
      const a=path.pts[i-1],b=path.pts[i],len=path.cum[i]-path.cum[i-1];
      if(len<.00001)continue;
      const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len,t=Math.max(0,Math.min(len,(x-a[0])*dx+(y-a[1])*dy));
      const px=a[0]+t*dx,py=a[1]+t*dy,d=Math.hypot(px-x,py-y);
      const dot=bearing===null?1:dx*Math.sin(bearing*Math.PI/180)-dy*Math.cos(bearing*Math.PI/180);
      if(forward&&dot<.15)continue;
      // For an arrival, require a close directional match and reject
      // repeated passes through the same point on a loop.
      if(arrival){
        if(d>=.16||dot<=.8)continue;
        const s=path.cum[i-1]+t;
        if(firstPass===null)firstPass=s;
        else if(s-firstPass>.5)ambiguous=true;
      }
      const cost=d+(bearing===null?0:(1-(forward?dot:Math.abs(dot)))*.16);
      if(cost<score){score=cost;best={s:path.cum[i-1]+t,x:px,y:py,d,dot};}
    }
    if(best&&ambiguous)best.ambiguous=true;
    return best;
  },
  closedPath(path){
    const first=path.pts[0],last=path.pts[path.pts.length-1];
    return path.len>0&&path.pts.length>=4&&first[0]===last[0]&&first[1]===last[1];
  },
  routeDistance(path,s){
    if(s>=0&&s<=path.len)return s;
    return this.closedPath(path)?((s%path.len)+path.len)%path.len:Math.max(0,Math.min(path.len,s));
  },
  point(path,s,dir){
    s=this.routeDistance(path,s);let lo=0,hi=path.pts.length-1;
    while(lo+1<hi){const m=(lo+hi)>>1;if(path.cum[m]<=s)lo=m;else hi=m;}
    const a=path.pts[lo],b=path.pts[hi],len=path.cum[hi]-path.cum[lo]||1e-6,t=(s-path.cum[lo])/len;
    const dx=(b[0]-a[0])/len*dir,dy=(b[1]-a[1])/len*dir;
    return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,bearing:(Math.atan2(dx,-dy)*180/Math.PI+360)%360};
  },
  // Sanity bound for city transit, not a local speed limit. Allow a
  // combined ten metres of position noise between successive fixes.
  impossibleTravel(a,b,distance){
    const elapsed=(b.observedAt-a.observedAt)/1000;
    return elapsed>0&&WorldScale.toMetres(distance)>10+elapsed*30;
  },
  match(a,b,diagnostic=null,observed=a){
    if(this.impossibleTravel(observed,b,Math.hypot(b.x-observed.x,b.y-observed.y))){
      if(diagnostic)diagnostic.speed=true;
      return null;
    }
    const preferred=[],reverse=[];const forward=b.kind!=='tram';
    for(const path of this.routePaths(b)){
      const p=this.project(path,a.x,a.y,a.bearing,forward),q=this.project(path,b.x,b.y,b.bearing,forward);
      if(!p||!q||p.d>.42||q.d>.42)continue;
      // Keep progress continuous across a closed shape's origin. Only
      // unwrap the shorter arc. Open runs can end near their start.
      let delta=q.s-p.s;
      if(Math.abs(delta)>path.len/2&&this.closedPath(path))
        delta-=Math.sign(delta)*path.len;
      const dir=delta<0?-1:1;
      if(forward&&delta<-.025)continue;
      // Without a heading, project() uses a neutral forward score.
      // It cannot exclude a reverse tram on a bidirectional shape.
      if(Math.abs(delta)>.08&&((Number.isFinite(a.bearing)&&p.dot*dir<-.15)||
         (Number.isFinite(b.bearing)&&q.dot*dir<-.15)))continue;
      // Reject a wrong branch/loop or physically implausible observation pair.
      const distance=Math.abs(delta),chord=Math.hypot(b.x-a.x,b.y-a.y);
      if(distance>Math.max(chord*2.8+.35,.65)||distance>18)continue;
      // The sampled pose can lag the last real fix by a whole poll.
      // Compare measured chainage only when both fixes fit this path.
      const last=observed===a?p:this.project(path,observed.x,observed.y,null,forward);
      let progressSpeed=null;
      if(last&&last.d<=.42){
        let arc=Math.abs(q.s-last.s);
        if(this.closedPath(path))arc=Math.min(arc,path.len-arc);
        if(this.impossibleTravel(observed,b,arc)){
          if(diagnostic)diagnostic.speed=true;
          continue;
        }
        // Use the short arc between actual observations, never playback
        // distance. Ignore jitter and brief sampling intervals.
        const seconds=(b.observedAt-observed.observedAt)/1000;
        const metres=WorldScale.toMetres(arc);
        if(seconds>=5&&seconds<=this.MAX_AGE/1000&&metres>=10)
          progressSpeed=metres/seconds;
      }
      // Preserve a valid ordered route variant when both orientations
      // explain the same two heading-free fixes. Reverse is a fallback
      // on shared rail geometry with no matching forward variant.
      const reverseFallback=dir<0&&Math.abs(delta)>.08&&
        (!Number.isFinite(a.bearing)||!Number.isFinite(b.bearing));
      const cost=p.d+q.d+.015*distance;
      (reverseFallback?reverse:preferred).push({path,a:p.s,b:p.s+delta,dir,distance,cost,progressSpeed});
    }
    const candidates=preferred.length?preferred:reverse;
    candidates.sort((a,b)=>a.cost-b.cost);
    const best=candidates[0];
    if(!best)return null;
    // Near-equal endpoint fits do not establish which branch was used
    // between observations. Equivalent reciprocal/duplicate shapes are
    // harmless, but a distinct trajectory must await a disambiguating fix.
    const pose=(m,f)=>this.point(m.path,m.a+(m.b-m.a)*f,m.dir);
    for(const other of candidates.slice(1)){
      if(other.cost-best.cost>.035)break;
      const steps=Math.max(8,Math.ceil(Math.max(best.distance,other.distance)/.08));
      for(let i=0;i<=steps;i++){
        const f=i/steps,p=pose(best,f),q=pose(other,f);
        if(Math.hypot(p.x-q.x,p.y-q.y)>.12){
          if(diagnostic)diagnostic.ambiguous=true;
          return null;
        }
      }
    }
    return best;
  },
  // Only a known directional road service can establish a covered route.
  // Never infer a level from proximity to a crossing alone.
  roadLevel(row){
    if(row.kind==='tram'||!row.lineKnown||typeof StreetGeometry==='undefined'||!StreetGeometry.busLevel)return row;
    let best=null;
    for(const path of this.routePaths(row)){
      const q=this.project(path,row.x,row.y,row.bearing??null,true);
      if(q&&q.d<.16&&q.dot>.8&&(!best||q.d<best.d))best={path,d:q.d,s:q.s};
    }
    return best?StreetGeometry.busLevel({...row},best.path,best.s):row;
  },
  motionHeading(m,s){
    const pa=this.point(m.path,s-.10*m.dir,m.dir),pb=this.point(m.path,s+.10*m.dir,m.dir);
    return Math.hypot(pb.x-pa.x,pb.y-pa.y)>.001?
      (Math.atan2(pb.x-pa.x,-(pb.y-pa.y))*180/Math.PI+360)%360:this.point(m.path,s,m.dir).bearing;
  },
  sample(track,now){
    const v=track.row,a=track.from,f=Math.max(0,Math.min(1,(now-track.start)/track.duration));
    // Linear progress avoids repeated acceleration/braking every poll. Ease
    // into an observed stop, but never invent movement beyond the fix.
    const u=v.stopped?f*(2-f):f;
    let x,y,heading,routeHeading;
    if(track.stationary){
      x=a.x;y=a.y;heading=a.bearing;
    }else if(track.motion){
      const m=track.motion,p=this.point(m.path,m.a+(m.b-m.a)*u,m.dir);
      x=p.x;y=p.y;
      heading=m.distance<.025?v.bearing:this.motionHeading(m,m.a+(m.b-m.a)*u);
      routeHeading=heading;
      // Preserve the last displayed pose at a poll boundary. Decay the
      // projection error while following the route, without adding wheel
      // travel or treating a display correction as a direction observation.
      if(track.correction){
        const c=track.correction,t=Math.min(1,f*track.duration/c.ms);
        const weight=1-t*t*(3-2*t);
        x+=c.x*weight;y+=c.y*weight;
        heading=(heading+c.yaw*weight+360)%360;
      }
    }else{
      // An unmatched fix is not a destination to interpolate to. Keep the last
      // trusted pose until observations establish a continuous same-route path.
      const k=track.hold?0:u;
      x=a.x+(v.x-a.x)*k;y=a.y+(v.y-a.y)*k;
      heading=a.bearing+Math.atan2(Math.sin((v.bearing-a.bearing)*Math.PI/180),Math.cos((v.bearing-a.bearing)*Math.PI/180))*180/Math.PI*k;
    }
    const rad=heading*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad);
    const pose=track.hold?{...v,...a,source:'live'}:v;
    // During matched movement the rendered location can still be before
    // a bend that the newest observation has already passed.
    const etaBearing=track.hold?a.etaBearing:f<1&&track.motion?.distance>=.025&&Number.isFinite(v.etaBearing)?routeHeading:v.etaBearing;
    // Integrate the displayed arc, never a GPS correction or elapsed
    // wall time. A replacement track starts at the last sampled phase.
    const travelled=track.hold||track.stationary?0:track.motion?track.motion.distance*u:Math.hypot(x-a.x,y-a.y);
    const wheelDistance=(a.wheelDistance||0)+travelled;
    const result={...pose,x,y,bearing:heading,etaBearing,wheelDistance,dx,dy,ux:dx,uy:dy,ang:Math.atan2(dy,dx),
      reportedAt:v.observedAt,reportedX:v.x,reportedY:v.y,estimatedPosition:f<1||!!track.stationary||!!track.motion||!!track.hold,transitionBlocked:!!track.hold,
      // Lamp state is inferred from playback, not a reported brake switch.
      braking:!!(track.hold?a.braking:v.stopped),
      wait:track.hold||track.stationary||v.stopped&&f>=1?1:0,layover:0,bay:0,live:true};
    if(v.kind!=='tram'&&v.lineKnown&&typeof StreetGeometry!=='undefined'&&StreetGeometry.busLevel){
      // Level follows the displayed position, not the newest feed endpoint.
      delete result.portalDepth;delete result.underground;
      if(track.hold||track.stationary){
        if(a.underground)result.underground=true;
        if(a.portalDepth!=null)result.portalDepth=a.portalDepth;
      }else if(track.motion){
        const m=track.motion;
        StreetGeometry.busLevel(result,m.path,this.routeDistance(m.path,m.a+(m.b-m.a)*u));
      }else if(a!==v&&f<1)return this.roadLevel(result);
      else{
        if(v.underground)result.underground=true;
        if(v.portalDepth!=null)result.portalDepth=v.portalDepth;
      }
    }
    return result;
  },
  // The display intentionally follows behind the last matched fix. Use
  // its measured chainage for platform queries without moving the model
  // or advancing beyond the observation. Never borrow a newer journey.
  arrivalPose(vehicle,includeStopped=false){
    if(vehicle.source!=='live'||vehicle.transitionBlocked||(vehicle.stopped&&!includeStopped)||
       !Number.isFinite(vehicle.etaBearing))return vehicle;
    const track=this.tracks.get(vehicle.id),m=track?.motion;
    if(!m||(vehicle.stopped&&!track.row.stopped)||track.hold||track.pending||m.distance<.025||
       track.row.observedAt!==vehicle.observedAt||!this.compatibleJourney(track.row,vehicle))return vehicle;
    const end=this.point(m.path,m.b,m.dir);
    return {...vehicle,x:end.x,y:end.y,etaBearing:track.arrivalBearing};
  },
  // The provider's stop ID can refer to a later stop than the next
  // predicted arrival. Treat it as a reported platform only, never
  // as proof of direction, proximity or a scheduled arrival.
  reportedStop(vehicle,now=Date.now()){
    if(typeof SOFIA_TRANSIT_CALENDAR==='undefined'||!vehicle?.lineKnown||
       vehicle.source!=='live'||vehicle.transitionBlocked||!vehicle.tripId||
       !vehicle.at||!Number.isSafeInteger(vehicle.observedAt)||vehicle.observedAt<=0||
       vehicle.observedAt>8640000000000000||!Number.isFinite(now)||
       now-vehicle.observedAt>this.MAX_AGE||vehicle.observedAt-now>30000)return null;
    const {platforms,first,last}=SOFIA_TRANSIT_CALENDAR;
    // Missing trip dates are common. The fix date only bounds use of
    // this static name index. It does not assign a service day.
    const day=vehicle.startDate??new Date(vehicle.observedAt).toISOString().slice(0,10).replaceAll('-','');
    if(!platforms||!Object.hasOwn(platforms,vehicle.at)||!/^\d{8}$/.test(day)||
       day<first.replaceAll('-','')||day>last.replaceAll('-',''))return null;
    const [name,routes]=platforms[vehicle.at];
    return routes.includes(vehicle.routeId)?name:null;
  },
  conservativeEta(distance,vehicle,stops=0,now=Date.now()){
    // The feed header can advance while a vehicle has no new fix.
    // Keep an old observation from implying a fresh arrival prediction.
    if(!vehicle||vehicle.source==='stale'||vehicle.transitionBlocked||vehicle.stopped||
       !Number.isFinite(vehicle.speed)||vehicle.speed<=0||
       !Number.isFinite(vehicle.observedAt)||vehicle.observedAt<=0||!Number.isFinite(now)||
       !Number.isFinite(distance)||distance<0||!Number.isSafeInteger(stops)||stops<0)return null;
    const age=now-vehicle.observedAt;
    if(age>this.MAX_AGE||age< -30000)return null;
    // Tiles are 25 m. Never use an optimistic instantaneous top speed.
    if(vehicle.etaSpeed===null)return null;
    const speed=Math.min(vehicle.kind==='tram'?6:5,vehicle.speed,vehicle.etaSpeed??vehicle.speed);
    if(!Number.isFinite(speed)||speed<=0)return null;
    const seconds=Math.ceil(WorldScale.toMetres(distance)/speed+Math.max(20,age/1000)+stops*20);
    // Missing provenance or impossible input is unknown, never a fresh ETA.
    return Number.isSafeInteger(seconds)?seconds:null;
  },
  // Count the latest observations without advancing display handoffs via list().
  matchDiagnostics(now=Date.now()){
    const counts={pending:0,matched:0,initial:0,local:0,ambiguous:0,journeyChanged:0,unmatched:0,expired:0};
    for(const t of this.tracks.values()){
      if(now-t.row.observedAt>this.MAX_AGE||(t.hold&&now-t.holdSince>=this.MAX_AGE))counts.expired++;
      else if(t.pending)counts.pending++;
      else counts[t.matchState]++;
    }
    return counts;
  },
  apply(snapshot,now=Date.now()){
    this.notices=this.mergeNotices(this.notices,snapshot.cancellations,now);
    if(this.notices.size&&(snapshot.rows.length||snapshot.cancellations?.size)){
      const rows=snapshot.rows.filter(row=>!this.cancelled(row,this.notices));
      if(snapshot.rows.length&&!rows.length&&!snapshot.cancellations?.size)return;
      snapshot={...snapshot,rows,coverage:rows.length===snapshot.rows.length?snapshot.coverage:new Set(rows.map(r=>r.kind)),cancellations:this.notices};
    }
    const next=new Map(),coverage=new Set(snapshot.coverage),staged=[];
    // A standalone trip update changes only the named journeys. It is
    // not a new vehicle snapshot and cannot renew unrelated tracks.
    if(!snapshot.rows.length&&snapshot.cancellations?.size){
      for(const [id,t] of this.tracks)if(this.cancelled(t.row,snapshot.cancellations))this.tracks.delete(id);
      const remaining=new Set(Array.from(this.tracks.values(),t=>this.serviceKey(t.row.kind,t.row.num)));
      for(const key of this.handoffs.keys())if(!remaining.has(key))this.handoffs.delete(key);
      this.displayCache=null;this.revision++;this.count=this.list(undefined,now).length;
      return;
    }
    this.stagedRows=staged;
    try{
    for(const observation of snapshot.rows){
      let row=this.roadLevel(observation);
      let old=this.tracks.get(row.id);
      if(old&&row.observedAt<=old.row.observedAt){if(coverage.has(old.row.kind))next.set(row.id,old);continue;}
      // A stream of fresh reports can outlive an expired display hold.
      // Require two fixes on the same journey and a connected route before
      // admitting the vehicle again. Never sweep across the missing leg.
      if(old&&(old.reacquiring||old.hold&&now-old.holdSince>=this.MAX_AGE)){
        const prior=old.row;
        const coherent=prior.tripId&&prior.tripId===row.tripId&&this.compatibleJourney(prior,row)&&
          row.observedAt-prior.observedAt<=this.MAX_AGE&&
          this.match(prior.etaBearing===null?{...prior,bearing:null}:prior,row);
        if(!coherent){
          next.set(row.id,{row,pending:true,reacquiring:true});
          continue;
        }
        // The feed often omits headings. Use the matched direction at
        // the new fix for admission, never the tangent at the old hold.
        if(row.bearing===null&&coherent.distance>.025)
          row={...row,bearing:this.motionHeading(coherent,coherent.b)};
        old={row:prior,pending:true,reacquiring:true};
      }
      // Bind only on admission or retry. Never switch departures merely
      // because the live vehicle passed another vehicle on its line.
      const replacement=row.kind==='tram'?
        (typeof Trams!=='undefined'&&Trams.tramReplacement):
        (typeof Drivers!=='undefined'&&Drivers.busReplacement);
      if(replacement){
        const continuing=old&&this.compatibleJourney(old.row,row)&&row.observedAt-old.row.observedAt<=this.MAX_AGE;
        let candidate=row;
        if(continuing&&old.pending&&row.bearing===null){
          const dx=row.x-old.row.x,dy=row.y-old.row.y;
          const distance=Math.hypot(dx,dy),seconds=(row.observedAt-old.row.observedAt)/1000;
          if(distance>.025&&WorldScale.toMetres(distance)<=seconds*20)
            candidate={...row,bearing:(Math.atan2(dx,-dy)*180/Math.PI+360)%360};
        }
        const replacementId=continuing&&!old.pending?old.row.replacementId:replacement(candidate);
        row={...candidate,replacementId};
      }
      // A first live fix has no trusted predecessor. Keep it pending until the
      // integrator confirms that the spawn pose is clear; this leaves the
      // route's simulated fleet visible while occupancy is unresolved.
      const admitAt=old?.reacquiring?now+this.HANDOFF_MS:old?.admitAt;
      if(old&&old.pending){
        if(!this.canPresent(row,null)){next.set(row.id,{...old,row});continue;}
        old=null;
      }else if(!old&&!this.canPresent(row,null)){
        next.set(row.id,{row,from:null,start:now,duration:1,motion:null,hold:false,holdSince:null,pending:true});
        continue;
      }
      const prev=old?this.sample(old,now):null;
      const sameRoute=!!old&&old.row.routeId===row.routeId&&this.compatibleJourney(old.row,row);
      let bearing=row.bearing;
      if(bearing===null&&sameRoute&&Math.hypot(row.x-old.row.x,row.y-old.row.y)>.025)
        bearing=(Math.atan2(row.x-old.row.x,-(row.y-old.row.y))*180/Math.PI+360)%360;
      if(bearing===null&&sameRoute)bearing=old.row.bearing;
      if(bearing===null&&row.kind==='tram'){
        const rail=typeof RailGeometry!=='undefined'?RailGeometry.nearest(row.x,row.y):null;
        if(rail)bearing=(Math.atan2(rail.ux,-rail.uy)*180/Math.PI+360)%360;
      }
      if(bearing===null){
        const segments=StreetGeometry.nearby(row.x-.4,row.y-.4,row.x+.4,row.y+.4);
        let best=null,dist=Infinity;
        for(const s of segments){if(!StreetGeometry.motorRoad(s.r))continue;const d=StreetGeometry.distance(s,row.x,row.y);if(d<dist){best=s;dist=d;}}
        bearing=best?(Math.atan2(best.dx,-best.dy)*180/Math.PI+360)%360:0;
      }
      // A rail tangent is useful for drawing a coach but cannot tell us
      // which platform it is travelling toward. Keep ETA evidence separate.
      const sameJourney=sameRoute&&!old.hold&&
        old.row.tripId===row.tripId&&row.observedAt-old.row.observedAt<=this.MAX_AGE;
      const moved=sameJourney&&Math.hypot(row.x-old.row.x,row.y-old.row.y)>.025;
      const etaBearing=Number.isFinite(row.bearing)?row.bearing:
        moved?bearing:sameJourney?old.row.etaBearing:null;
      // A slowdown applies immediately. Require a second moving fix to
      // confirm recovery from a stop or a higher speed on the same trip.
      // Compare raw observations so an old delay cannot latch indefinitely.
      const etaSpeed=!sameJourney?row.speed:
        old.row.stopped||!Number.isFinite(old.row.speed)?null:Math.min(old.row.speed,row.speed);
      const v={...row,bearing,etaBearing,etaSpeed},from=prev||v,dist=Math.hypot(from.x-v.x,from.y-v.y);
      const key=this.serviceKey(v.kind,v.num),handoff=this.handoffs.get(key);
      if(!handoff||handoff.phase==='sim'||handoff.phase==='toSim')this.handoffs.set(key,{phase:'toLive',start:now,trackId:v.id});
      // A display-only street or rail tangent must never veto a valid match.
      const origin=from.etaBearing===null?{...from,bearing:null}:from;
      const matching={};
      // Repeated stopped observations are often offset from the line.
      // Anchor to the displayed stop, not the last noisy GPS fix, so a
      // series of small errors cannot walk a parked coach down the street.
      const stationary=!!(sameJourney&&old.row.stopped&&v.stopped&&
        old.row.at===v.at&&dist<=.08&&(old.stationary||now>=old.start+old.duration));
      // A rejected fix cannot validate another one or prevent recovery
      // near the last credible observation.
      const anchor=old?.trustedFix||old?.row;
      const motion=prev&&sameRoute&&!stationary?this.match(origin,v,matching,anchor):null;
      // Keep reported speed for telemetry. A slower measured trip
      // segment bounds the estimate without assuming feed-specific units.
      if(sameJourney&&Number.isFinite(v.etaSpeed)&&Number.isFinite(motion?.progressSpeed))
        v.etaSpeed=Math.min(v.etaSpeed,motion.progressSpeed);
      const routeChanged=!!old&&!sameRoute;
      // Large unmatched displacements, ambiguous branches and route changes
      // hold the last trusted pose, even for short ambiguous displacements.
      // Never snap to a reported endpoint at the playback horizon.
      const hold=!!prev&&(routeChanged||matching.ambiguous||(!motion&&(matching.speed||dist>.55))||!!(old&&old.hold&&!motion&&dist>.1));
      const interval=old?Math.max(this.MIN_PLAY,Math.min(this.MAX_AGE,v.observedAt-old.row.observedAt)):this.MIN_PLAY;
      const travelMs=WorldScale.toMetres(motion?motion.distance:dist)/8*1000;
      const duration=prev?Math.min(this.MAX_AGE,Math.max(interval,travelMs)):1;
      const holdSince=hold?(old&&old.hold?old.holdSince:now):null;
      const matchState=!prev?'initial':routeChanged?'journeyChanged':matching.ambiguous?'ambiguous':
        hold?'unmatched':motion?'matched':'local';
      let correction=null;
      if(motion){
        const p=this.point(motion.path,motion.a,motion.dir);
        const h=motion.distance<.025?v.bearing:this.motionHeading(motion,motion.a);
        const yaw=((from.bearing-h+540)%360)-180,x=from.x-p.x,y=from.y-p.y;
        if(Math.abs(yaw)>.00001||Math.hypot(x,y)>1e-8){
          const ms=Math.min(duration,Math.max(650,Math.abs(yaw)*15,WorldScale.toMetres(Math.hypot(x,y))*400));
          correction={x,y,yaw,ms};
        }
      }
      const trustedFix=hold?anchor:v;
      const arrivalBearing=motion&&motion.distance>=.025&&Number.isFinite(etaBearing)?
        row.bearing??this.motionHeading(motion,motion.b):etaBearing;
      next.set(v.id,{row:v,trustedFix,arrivalBearing,admitAt,from,start:now,duration,motion,correction,stationary,hold,holdSince,matchState});
      staged.push(v);
    }
    // A snapshot can cover only part of a vehicle class. Preserve still-fresh
    // identities for covered classes; uncovered classes fall back immediately.
    for(const [id,track] of this.tracks){
      if(next.has(id)||!coverage.has(track.row.kind)||now-track.row.observedAt>this.MAX_AGE||
          this.cancelled(track.row,snapshot.cancellations))continue;
      next.set(id,track);
    }
    const continuing=new Set();
    for(const track of next.values()){
      if(!track.pending&&now-track.row.observedAt<=this.MAX_AGE)
        continuing.add(this.serviceKey(track.row.kind,track.row.num));
    }
    // A removed service has no outgoing pose to display. Retaining its
    // ownership would hide the simulated fallback indefinitely.
    for(const key of this.handoffs.keys())if(!continuing.has(key))this.handoffs.delete(key);
    this.tracks=next;this.coverage=coverage;this.at=snapshot.receivedAt??now;this.feedAt=snapshot.feedAt;
    this.missingTimes=snapshot.missingTimes||0;
    this.revision++;this.displayCache=null;
    }finally{this.stagedRows=null;}
    this.count=this.list(undefined,now).length;
  },
  // A phone can correct its wall clock while suspended. Discard only
  // presentation and feed history, preserving polling and the offline fleet.
  clockRolledBack(now){
    return Math.max(this.at,this.pendingAt,this.frameAt)-now>30000;
  },
  clearObservations(){
    this.pendingSnapshot=null;this.pendingAt=0;
    this.framePrevious.clear();this.frameCurrent.clear();this.frameAt=0;this.frameDuration=0;
    this.at=0;this.feedAt=0;this.lastPublication=0;this.count=0;this.missingTimes=0;
    this.tracks.clear();this.notices.clear();this.coverage.clear();this.handoffs.clear();
    this.displayCache=null;this.revision++;
  },
  stage(snapshot,now=Date.now()){
    if(!snapshot||!Array.isArray(snapshot.rows)||!(snapshot.coverage instanceof Set))return false;
    if(this.clockRolledBack(now))this.clearObservations();
    // Position headers are optional. Keep the publication order across
    // missing timestamps and merged cancellation notices without using
    // the notice timestamp as the age of a vehicle position.
    const newest=Math.max(this.lastPublication,this.feedAt||0);
    if(Number.isFinite(snapshot.feedAt)&&snapshot.feedAt<newest)return false;
    this.lastPublication=Number.isFinite(snapshot.feedAt)?snapshot.feedAt:newest;
    const pending=this.pendingSnapshot;
    if(pending&&(pending.cancellations?.size||snapshot.cancellations?.size)){
      const cancellations=this.mergeNotices(pending.cancellations,snapshot.cancellations,now);
      // A notice arriving between simulation frames must not discard an
      // already staged position snapshot or replace its publication time.
      const positions=snapshot.rows.length?snapshot:pending;
      snapshot={...positions,cancellations};
    }
    this.pendingSnapshot=snapshot;this.pendingAt=now;return true;
  },
  commitPending(now=Date.now()){
    const snapshot=this.pendingSnapshot;if(!snapshot)return false;
    this.pendingSnapshot=null;this.pendingAt=0;
    this.apply(snapshot,now);this.emit();return true;
  },
  beginSimulationFrame(now=Date.now(),dt=0){
    const reset=this.clockRolledBack(now);
    if(reset)this.clearObservations();
    // Sampling at "now" for both ends erases the entire playback sweep.
    // Only simulation boundaries advance history, never camera or HUD reads.
    this.framePrevious=this.frameCurrent;
    this.frameCurrent=new Map();
    this.displayCache=null;
    this.frameAt=now;this.frameDuration=Math.max(0,Number(dt)||0);
    if(reset)this.emit();
  },
  captureSimulationFrame(){
    for(const p of this.list(undefined,this.frameAt)){
      if(p.source==='live'||p.source==='stale'){
        this.frameCurrent.set(p.id,{underground:!!p.underground,portalDepth:p.portalDepth,x:p.x,y:p.y,ang:p.ang,source:p.source,observedAt:p.observedAt});
      }
    }
  },
  fresh(now=Date.now()){return !this.clockRolledBack(now)&&this.at>0&&now-this.at<=this.MAX_AGE&&(!this.feedAt||now-this.feedAt<=this.MAX_AGE);},
  covered(kind,now=Date.now()){
    // A feed is not service coverage until its current pose passes clearance.
    // list() already guards re-entry by querying occupancy with the callback
    // paused while its owners read the same live list.
    const present=this.list(kind,now).some(p=>p.source==='live'||p.source==='stale');
    for(const t of this.tracks.values())if(t.row.kind===kind){
      const key=this.serviceKey(t.row.kind,t.row.num),h=this.handoffs.get(key);
      if(h&&h.phase==='toLive'&&(this.HANDOFF_MS<=0||now-h.start>=this.HANDOFF_MS))this.handoffs.set(key,{phase:'live',start:now,trackId:t.row.id});
      else if(h&&h.phase==='toSim'&&(this.HANDOFF_MS<=0||now-h.start>=this.HANDOFF_MS))this.handoffs.set(key,{phase:'sim',start:now,trackId:t.row.id});
    }
    return present;
  },
  list(kind,now=Date.now()){
    if(this.clockRolledBack(now))return [];
    if(!this.fresh(now))this.beginReturnToSimulation(now);
    // Shared presentation poses within a 16 ms interval, across both cameras.
    const bucket=Math.floor(now/16);let all=null;
    if(this.clearance||this.tracks.size||this.handoffs.size||!this.displayCache||this.displayCache.bucket!==bucket){
      all=[];
      // A handoff belongs to a service. Resolve it once after checking
      // every coach so one obstructed row cannot hide a clear sibling.
      const blocked=new Map(),available=new Set(),retry=new Map(),expired=new Set();
      for(const t of this.tracks.values()){
        const key=this.serviceKey(t.row.kind,t.row.num);let h=this.handoffs.get(key);const isStale=!this.fresh(now);
        if(t.pending||now<t.admitAt)continue;
        if(isStale&&(!h||now-t.row.observedAt>this.MAX_AGE+this.HANDOFF_MS||h.phase!=='toSim'||this.HANDOFF_MS<=0||now-h.start>=this.HANDOFF_MS))continue;
        if(!isStale&&(now-t.row.observedAt>this.MAX_AGE||
            (t.hold&&now-t.holdSince>=this.MAX_AGE))){expired.add(key);continue;}
        if(!isStale&&h&&h.phase==='toLive'&&this.HANDOFF_MS>0&&now-h.start<this.HANDOFF_MS)continue;
        if(t.hold&&now-t.holdSince>=this.MAX_AGE)continue;
        const p=this.sample(t,Math.min(now,t.row.observedAt+this.MAX_AGE));
        const inBoard=p.x>=0&&p.x<=GRID&&p.y>=0&&p.y<=GRID;
        const makeShown=()=>{
          const alpha=1;
          return {...p,source:isStale?'stale':'live',live:!isStale,stale:isStale,
            sweepFrom:this.framePrevious.get(p.id)||null,handoffOpacity:alpha,handoffPhase:isStale?'to-sim':h&&h.phase==='toLive'?'to-live':'active'};
        };
        if(!inBoard||!this.canPresent(makeShown(),t.from)){
          if(inBoard||!blocked.has(key))blocked.set(key,{
            phase:inBoard?'sim':'toLive',start:now,trackId:t.row.id,blocked:true
          });
          continue;
        }
        available.add(key);
        if(h?.phase==='sim'&&h.blocked){
          h={phase:'toLive',start:now,trackId:t.row.id};
          retry.set(key,h);
          if(this.HANDOFF_MS>0)continue;
        }
        all.push(makeShown());
      }
      if(!this.checkingOccupancy){
        for(const key of expired)if(!available.has(key)&&!blocked.has(key)&&
            !this.transition(key,'toLive',now))this.handoffs.delete(key);
        for(const [key,h] of blocked)if(!available.has(key))this.handoffs.set(key,h);
        for(const [key,h] of retry)this.handoffs.set(key,h);
      }
      this.displayCache=this.clearance?null:{bucket,all};
    }
    const poses=this.clearance?all:this.displayCache.all;
    return kind?poses.filter(p=>p.kind===kind):poses;
  },
  // Request identity is presentation-owned; polling must not draw economy RNG.
  requestSerial:0,
  requestEpoch:(()=>{
    // sessionStorage survives same-tab document reloads, so an old native
    // callback cannot match the new document's counter.
    try{if(typeof sessionStorage!=='undefined'){
      const key='sofianights.live.requestEpoch.v1',previous=Number(sessionStorage.getItem(key)||0);
      if(Number.isSafeInteger(previous)&&previous>=0&&previous<Number.MAX_SAFE_INTEGER){
        const next=previous+1;sessionStorage.setItem(key,String(next));return 's'+next.toString(36);
      }
    }}catch(e){}
    try{if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function'){
      const a=new Uint32Array(2);crypto.getRandomValues(a);return a[0].toString(36)+'-'+a[1].toString(36);
    }}catch(e){}
    const clock=typeof performance!=='undefined'&&typeof performance.now==='function'?Math.floor(performance.now()*1000):0;
    return Date.now().toString(36)+'-'+clock.toString(36);
  })(),
  failures:0,retryAt:0,requestedAt:0,
  pollClock(){return typeof performance!=='undefined'&&performance.now?performance.now():Date.now();},
  start(){if(this.timer)return;this.poll();this.timer=setInterval(()=>this.poll(),this.POLL);},
  cancelTransport(id){
    if(this.fetchController)this.fetchController.abort();
    this.fetchController=null;
    if(id&&this.via==='bridge'){
      try{window.AndroidTrams?.cancel?.(id);}catch(_){}
    }
  },
  cancelRequest(){
    const id=this.pending;
    this.pending=null;this.busy=false;
    clearTimeout(this.timeout);this.timeout=0;
    this.cancelTransport(id);
  },
  nativePaused:false,
  pauseNative(){this.nativePaused=true;this.cancelRequest();},
  resumeNative(){
    if(!this.nativePaused)return;
    this.nativePaused=false;
    this.visibilityChanged();
  },
  visibilityChanged(){
    // Preserve accepted observations and their original freshness clocks.
    if(document.hidden){this.cancelRequest();return;}
    if(this.timer)this.poll();
  },
  stop(){
    clearInterval(this.timer);this.cancelRequest();this.timer=0;this.failures=0;this.retryAt=0;
    this.busy=false;this.clearObservations();this.emit();
  },
  poll(force=false){
    if(this.busy||this.nativePaused)return;
    if(typeof document!=='undefined'&&document.hidden)return;
    const now=this.pollClock();
    if(!force&&now<this.retryAt)return;
    this.requestedAt=now;
    this.busy=true;this.error=null;
    const id='l'+this.requestEpoch+'-'+(++this.requestSerial).toString(36);this.pending=id;
    this.timeout=setTimeout(()=>{if(this.pending!==id)return;this.cancelTransport(id);this.deliver(id,null,'request timeout');},19000);
    const bridge=window.AndroidTrams;
    if(bridge&&typeof bridge.get==='function'){
      this.via='bridge';try{bridge.get(this.URL,id);return;}catch(e){this.via=null;}
    }
    if(typeof fetch==='function'){
      this.via='fetch';const controller=this.fetchController=typeof AbortController==='function'?new AbortController():null;
      fetch(this.URL,{cache:'no-store',...(controller?{signal:controller.signal}:{})}).then(r=>this.readFeed(r,id))
        .then(bytes=>this.deliver(id,bytes,null)).catch(e=>this.deliver(id,null,String(e.message||e))).finally(()=>{if(this.fetchController===controller)this.fetchController=null;});
      return;
    }
    this.deliver(id,null,'no transport');
  },
  // Check decoded bytes too. Content-Length may be missing or compressed.
  async readFeed(response,id){
    if(!response.ok)throw Error('http '+response.status);
    const reader=response.body?.getReader?.();
    if(!reader)throw Error('streaming feed unavailable');
    try{
      if(Number(response.headers?.get?.('Content-Length'))>this.MAX_BYTES)throw Error('oversize feed');
      let data=new Uint8Array(65536),used=0;
      while(id===this.pending){
        const {done,value}=await reader.read();
        if(done)return data.subarray(0,used);
        const end=used+value.byteLength;
        if(end>this.MAX_BYTES)throw Error('oversize feed');
        if(end>data.length){
          const next=new Uint8Array(Math.min(this.MAX_BYTES,Math.max(end,data.length*2)));
          next.set(data);data=next;
        }
        data.set(value,used);used=end;
      }
      throw Error('superseded feed');
    }catch(error){
      try{await reader.cancel();}catch(_){}
      throw error;
    }finally{reader.releaseLock();}
  },
  deliver(id,body,err){
    if(id!==this.pending)return;
    clearTimeout(this.timeout);this.timeout=0;this.pending=null;this.busy=false;
    try{
      if(typeof body==='string')body=this.unbase64(body);
      if(!body||!body.length)throw Error(err||'empty response');
      const snapshot=this.parse(body);
      if(!snapshot.rows.length&&snapshot.missingTimes)this.missingTimes=snapshot.missingTimes;
      if(!snapshot.rows.length&&!snapshot.cancellations?.size)throw Error('no recognised fresh surface vehicles');
      if(!this.stage(snapshot))throw Error('older feed');
      this.error=null;this.failures=0;this.retryAt=this.requestedAt+this.POLL;
    }catch(e){
      this.error=String(e.message||e);
      this.failures=Math.min(3,this.failures+1);
      this.retryAt=this.requestedAt+this.POLL*2**this.failures;
    }
    this.emit();
  },
  unbase64(s){
    if(s.length>4*Math.ceil(this.MAX_BYTES/3))throw Error('oversize feed');
    const bin=atob(s),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;},
  emit(){if(typeof this.onChange==='function')this.onChange();},
  status(now=Date.now()){
    // Resolve ownership once at the caller's timestamp. A simulated coach
    // carrying riders can retain a departure after a live fix was admitted.
    const fixes=this.list(undefined,now);
    const road=typeof Drivers!=='undefined'&&Drivers.busesForObservations?
      Drivers.busesForObservations(fixes):null;
    const a=road?fixes.filter(v=>v.kind==='tram').concat(road.filter(v=>v.source==='live'||v.source==='stale')):fixes;
    const held=a.filter(v=>v.transitionBlocked);
    const current=a.filter(v=>!v.transitionBlocked&&v.source==='live');
    const stale=a.filter(v=>!v.transitionBlocked&&v.source==='stale');
    const trams=current.filter(v=>v.kind==='tram').length,buses=current.filter(v=>v.kind==='bus').length,trolleybuses=current.filter(v=>v.kind==='trolleybus').length;
    const tramLive=current.some(v=>v.kind==='tram'),busLive=current.some(v=>v.kind==='bus'),trolleybusLive=current.some(v=>v.kind==='trolleybus');
    const anyLive=tramLive||busLive||trolleybusLive,allLive=tramLive&&busLive&&trolleybusLive;
    const busesShown=road??(typeof Drivers!=='undefined'?Drivers.visibleBuses:[]);
    const simBuses=busesShown.some(v=>v.source!=='live'&&v.source!=='stale');
    const rail=typeof Trams!=='undefined'?Trams.departureCounts?.(fixes):null;
    const simTrams=rail?rail.simulated>0:typeof Trams!=='undefined'&&Trams.list().some(v=>v.source==='sim');
    const shown=rail&&road?{trams:rail.total,road:road.length,trolley:road.filter(v=>v.kind==='trolleybus').length}:null;
    const mixed=held.length||stale.length||!allLive||simBuses||simTrams;
    return {shown,on:!!this.timer,source:anyLive?(mixed?'mixed':'live'):held.length?'held':stale.length?'stale':'sim',trams,buses,trolleybuses,count:a.length,held:held.length,stale:stale.length,
      tramLive,busLive,trolleybusLive,roadLive:busLive||trolleybusLive,at:this.at,feedAt:this.feedAt,missingTimes:this.missingTimes||0,via:this.via,error:this.error,attrib:this.ATTRIB};
  }
};
