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
      v += (byte & 0x7f) * Math.pow(2, shift);
      shift += 7;
    } while (byte & 0x80);
    return [v, i];
  }
  /* decode one message into { fieldNumber: [values] }, where a value is a
     number (varint), a float (wire type 5) or a Uint8Array (wire type 2) */
  function decode(buf) {
    const out = {};
    let i = 0;
    while (i < buf.length) {
      let key;
      [key, i] = varint(buf, i);
      const field = key >>> 3, wt = key & 7;
      if(!field)throw Error('invalid field');
      let val;
      if (wt === 0) { [val, i] = varint(buf, i); }
      else if (wt === 1) {
        /* Fixed64; tolerate providers using double precision positions */
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 8);
        val = dv.getFloat64(0, true);
        i += 8;
      } else if (wt === 2) {
        let len;
        [len, i] = varint(buf, i);
        if(!Number.isSafeInteger(len)||len<0||i+len>buf.length)throw Error('truncated field');
        val = buf.subarray(i, i + len);
        i += len;
      } else if (wt === 5) {
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 4);
        val = dv.getFloat32(0, true);
        i += 4;
      } else { throw Error('unsupported wire type'); }
      (out[field] || (out[field] = [])).push(val);
    }
    return out;
  }
  const num = (m, f) => (m && m[f] && typeof m[f][0] === 'number' ? m[f][0] : null);
  const str = (m, f) => {
    const v = m && m[f] && m[f][0];
    if (!v || typeof v === 'string') return v || null;
    let s = '';
    for (let i = 0; i < v.length; i++) s += String.fromCharCode(v[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  };
  const msg = (m, f) => (m && m[f] && m[f][0] && m[f][0].length !== undefined ? decode(m[f][0]) : null);
  return { decode, num, str, msg };
})();

/* One network adapter for all surface transit. Raw observations are kept
   separate from display interpolation. Never invent future GPS positions. */
const SofiaLive = {
  URL:'https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions',
  ATTRIB:'GTFS Realtime © Център за градска мобилност (София), CC BY 4.0',
  POLL:20000, MAX_AGE:90000, BLEND:1800,
  busy:false,pending:null,error:null,via:null,at:0,feedAt:0,count:0,timer:0,timeout:0,onChange:null,
  tracks:new Map(),coverage:new Set(),revision:0,displayCache:null,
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
  parse(buf,now=Date.now()){
    const feed=PB.decode(buf),header=PB.msg(feed,1);
    if(!header||!PB.str(header,1))throw Error('missing GTFS header');
    const feedAt=(PB.num(header,3)||0)*1000;
    if(feedAt&&(now-feedAt>this.MAX_AGE||feedAt-now>30000))throw Error('stale or future feed');
    if(PB.num(header,2)===1)throw Error('differential snapshot unsupported');
    const rows=[],seen=new Set(),coverage=new Set();
    for(const raw of feed[2]||[]){
      const ent=PB.decode(raw),veh=PB.msg(ent,4);
      if(!veh||PB.num(ent,2)===1)continue;
      const trip=PB.msg(veh,1),routeId=PB.str(trip,5),mode=this.mode(routeId);
      if(!mode)continue;
      const pos=PB.msg(veh,2),lat=PB.num(pos,1),lon=PB.num(pos,2);
      if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<42.4||lat>43||lon<22.9||lon>23.8)continue;
      const at=(PB.num(veh,5)||feedAt/1000||now/1000)*1000;
      if(now-at>this.MAX_AGE||at-now>30000)continue;
      const desc=PB.msg(veh,8);
      const id=PB.str(desc,1)||PB.str(ent,1)||PB.str(trip,1);
      if(!id)continue;
      const key=mode.kind+':'+id;
      if(seen.has(key))continue;seen.add(key);coverage.add(mode.kind);
      const t=geoToTile(lat,lon),bearing=PB.num(pos,3),speed=PB.num(pos,5);
      const route=mode.kind==='tram'&&mode.lineKnown?Trams.routeOf(mode.num):null;
      rows.push({...mode,id:key,routeId,tripId:PB.str(trip,1),x:t.x,y:t.y,lat,lon,observedAt:at,
        bearing:Number.isFinite(bearing)&&bearing>=0&&bearing<=360?bearing:null,
        speed:Number.isFinite(speed)&&speed>=0?speed:null,
        stopped:PB.num(veh,4)===1||(Number.isFinite(speed)&&speed<.6),
        at:PB.str(veh,7),name:route?route.name:'',color:route?route.color:mode.kind==='trolleybus'?'#3275aa':mode.kind==='tram'?'#F7941D':'#2f7a4f',source:'live'});
    }
    return {rows,coverage,feedAt:feedAt||now};
  },
  sample(track,now){
    const v=track.row,f=Math.max(0,Math.min(1,(now-track.start)/this.BLEND));
    const a=track.from,heading=a.bearing+Math.atan2(Math.sin((v.bearing-a.bearing)*Math.PI/180),Math.cos((v.bearing-a.bearing)*Math.PI/180))*180/Math.PI*f;
    const rad=heading*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad);
    return {...v,x:a.x+(v.x-a.x)*f,y:a.y+(v.y-a.y)*f,bearing:heading,dx,dy,ux:dx,uy:dy,ang:Math.atan2(dy,dx),
      reportedX:v.x,reportedY:v.y,wait:v.stopped?1:0,bay:0,layover:0,live:true};
  },
  apply(snapshot,now=Date.now()){
    const next=new Map();
    for(const row of snapshot.rows){
      const old=this.tracks.get(row.id);
      if(old&&row.observedAt<old.row.observedAt){next.set(row.id,old);continue;}
      const prev=old?this.sample(old,now):null;
      let bearing=row.bearing;
      if(bearing===null&&old&&Math.hypot(row.x-old.row.x,row.y-old.row.y)>.025)
        bearing=(Math.atan2(row.x-old.row.x,-(row.y-old.row.y))*180/Math.PI+360)%360;
      if(bearing===null&&old)bearing=old.row.bearing;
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
      const v={...row,bearing};
      // A very large jump is a new observation, not an animated drive across blocks.
      // Keep exact reported coordinates accessible; interpolate only short changes.
      const from=prev&&Math.hypot(prev.x-v.x,prev.y-v.y)<=.55?prev:v;
      next.set(v.id,{row:v,from,start:now});
    }
    this.tracks=next;this.coverage=new Set(snapshot.coverage);this.at=now;this.feedAt=snapshot.feedAt;
    this.revision++;this.displayCache=null;this.count=this.list().length;
  },
  fresh(now=Date.now()){return this.at>0&&now-this.at<=this.MAX_AGE&&now-this.feedAt<=this.MAX_AGE;},
  covered(kind,now=Date.now()){
    if(!this.fresh(now)||!this.coverage.has(kind))return false;
    for(const t of this.tracks.values())if(t.row.kind===kind&&now-t.row.observedAt<=this.MAX_AGE)return true;
    return false;
  },
  list(kind,now=Date.now()){
    if(!this.fresh(now))return [];
    // Shared presentation poses within a 16 ms interval, across both cameras.
    const bucket=Math.floor(now/16);
    if(!this.displayCache||this.displayCache.bucket!==bucket){
      const all=[];
      for(const t of this.tracks.values()){
        if(now-t.row.observedAt>this.MAX_AGE)continue;
        const p=this.sample(t,now);
        if(p.x>=0&&p.x<=GRID&&p.y>=0&&p.y<=GRID)all.push(p);
      }
      this.displayCache={bucket,all};
    }
    return kind?this.displayCache.all.filter(p=>p.kind===kind):this.displayCache.all;
  },
  start(){if(this.timer)return;this.poll();this.timer=setInterval(()=>this.poll(),this.POLL);},
  stop(){clearInterval(this.timer);clearTimeout(this.timeout);this.timer=0;this.timeout=0;this.pending=null;this.busy=false;this.at=0;this.tracks.clear();this.coverage.clear();this.displayCache=null;this.emit();},
  poll(force=false){
    if(this.busy)return;
    if(!force&&typeof document!=='undefined'&&document.hidden)return;
    this.busy=true;this.error=null;
    const id='l'+Math.random().toString(36).slice(2,9);this.pending=id;
    this.timeout=setTimeout(()=>this.deliver(id,null,'request timeout'),19000);
    const bridge=window.AndroidTrams;
    if(bridge&&typeof bridge.get==='function'){
      this.via='bridge';try{bridge.get(this.URL,id);return;}catch(e){this.via=null;}
    }
    if(typeof fetch==='function'){
      this.via='fetch';
      fetch(this.URL,{cache:'no-store'}).then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('http '+r.status)))
        .then(ab=>this.deliver(id,new Uint8Array(ab),null)).catch(e=>this.deliver(id,null,String(e.message||e)));
      return;
    }
    this.deliver(id,null,'no transport');
  },
  deliver(id,body,err){
    if(id!==this.pending)return;
    clearTimeout(this.timeout);this.timeout=0;this.pending=null;this.busy=false;
    try{
      if(typeof body==='string')body=this.unbase64(body);
      if(!body||!body.length)throw Error(err||'empty response');
      const snapshot=this.parse(body);
      if(!snapshot.rows.length)throw Error('no recognised fresh surface vehicles');
      this.apply(snapshot);this.error=null;
    }catch(e){this.error=String(e.message||e);}
    this.emit();
  },
  unbase64(s){const bin=atob(s),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;},
  emit(){if(typeof this.onChange==='function')this.onChange();},
  status(){
    const a=this.list(),trams=a.filter(v=>v.kind==='tram').length,buses=a.filter(v=>v.kind==='bus').length,trolleybuses=a.filter(v=>v.kind==='trolleybus').length;
    const tramLive=this.covered('tram'),roadLive=this.covered('bus')||this.covered('trolleybus');
    return {on:!!this.timer,source:tramLive&&roadLive?'live':tramLive||roadLive?'mixed':'sim',trams,buses,trolleybuses,count:a.length,
      tramLive,roadLive,at:this.at,feedAt:this.feedAt,via:this.via,error:this.error,attrib:this.ATTRIB};
  }
};
