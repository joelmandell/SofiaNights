'use strict';
/* ============================================================
   SofiaNights · traffic on the real streets
   The cars of the board drive the network in roads.js: they keep to
   the right-hand lane of the street they are on, follow it to the
   junction, and pick the next street there — straight on, or a turn
   with the indicator going before the wheel does. A roundabout is a
   ring of one-way edges with its own rule: a car circles it in the
   direction the way was drawn and yields to whoever is already on it.
   ============================================================ */

const Drivers = (() => {
  const LANE = 3.25 / 25;          // one lane, in tiles
  const NODE = 1e5;                // endpoints are keyed to a centimetre
  const KINDS = ['sedan', 'hatch', 'van', 'taxi', 'police', 'semi', 'sedan', 'hatch', 'van'];
  const COLS = ['#e8e4dc', '#b9bfc4', '#2f3a4a', '#c9483c', '#d9b23e', '#7d8288', '#dfe3e6', '#8f5a3c'];

  let nodes=null,edges=null,fleet=[],signals=[],clock=0,world=null,worldSignature='';
  const poses=new WeakMap();
  let signalSource={kind:'inferred',mapped:0,matched:0};
  const MAJOR = new Set(['trunk','primary','secondary','tertiary']);
  let busRoutes = null, buses = [];
  const GAP=.065;
  const gapFor=(a,b)=>VehicleGeometry.size(a).l+VehicleGeometry.size(b).l+GAP;     // a car and the gap it leaves
  const BAY = 3.0 / 25;                         // how far a bus pulls to the kerb

  const key = (p) => Math.round(p[0] * NODE) + ',' + Math.round(p[1] * NODE);

  /* one pass over the streets: every way becomes an edge between the nodes
     its ends land on, with its length, its direction and its lanes */
  function build() {
    if (edges) return;
    nodes = new Map();
    edges = [];
    const add = (p) => {
      const k = key(p);
      let n = nodes.get(k);
      if (!n) nodes.set(k, n = { x: p[0], y: p[1], out: [], incoming: [] });
      return n;
    };
    if (typeof SOFIA_ROADS === 'undefined') return;
    for (const r of SOFIA_ROADS) {
      if (r.c === 'service' || r.c === 'pedestrian' || !r.p || r.p.length < 2) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const seg=StreetGeometry.clip(r.p[i],r.p[i+1],0,0,GRID,GRID);
        if(!seg)continue;
        const a=add(seg[0]),b=add(seg[1]);
        if (a === b) continue;
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len < .001) continue;
        const e = { a, b, dx: dx / len, dy: dy / len, len,
                    lanes: Math.max(1, Math.min(4, Math.ceil((r.l || 2) / ((r.o || r.r) ? 1 : 2)))),
                    round: !!r.r, one: !!r.o, name: r.n || '', road: r };
        e.rev = { a: b, b: a, dx: -e.dx, dy: -e.dy, len, lanes: e.lanes, round: e.round,
                  one: false, name: e.name, twin: e, road: r };
        e.twin = e.rev;
        a.out.push(e); b.incoming.push(e);
        /* a roundabout is a ring driven one way: the way is drawn in the
           direction of travel, so only its forward edge exists */
        if (!r.o && !r.r) { b.out.push(e.rev); a.incoming.push(e.rev); edges.push(e.rev); }
        edges.push(e);
      }
    }
    buildSignals();
  }

  /* Signalise real non-collinear junctions on the main network. One
     reference approach defines the two conflict groups, even on angled roads. */
  function buildSignals() {
    const candidates=[];
    for(const n of nodes.values()){
      if(n.x<.6||n.y<.6||n.x>GRID-.6||n.y>GRID-.6)continue;
      if(n.out.some(e=>e.round)||n.incoming.some(e=>e.round))continue;
      const approaches=[];
      for(const e of [...n.incoming].sort((a,b)=>Number(MAJOR.has(b.road.c))-Number(MAJOR.has(a.road.c)))){
        if(!approaches.some(q=>q.dx*e.dx+q.dy*e.dy>.94))approaches.push(e);
      }
      if(approaches.length<2||!approaches.some(e=>MAJOR.has(e.road.c)))continue;
      const branches=[...n.out,...n.incoming.map(e=>({dx:-e.dx,dy:-e.dy}))];
      const unique=[];
      for(const e of branches)if(!unique.some(q=>q.dx*e.dx+q.dy*e.dy>.94))unique.push(e);
      if(unique.length<3)continue;
      const axis=approaches[0];
      if(!approaches.some(e=>Math.abs(e.dx*axis.dx+e.dy*axis.dy)<.72))continue;
      candidates.push({n,axis,approaches,score:unique.length+approaches.filter(e=>MAJOR.has(e.road.c)).length});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const snap=typeof SOFIA_SIGNAL_SNAPSHOT==='undefined'?null:SOFIA_SIGNAL_SNAPSHOT;
    let chosen=candidates;
    if(snap&&Array.isArray(snap.nodes)&&snap.nodes.length){
      const matches=new Map();let matched=0;
      for(const point of snap.nodes){
        let best=null,dist=1.35;
        for(const q of candidates){const delta=Math.hypot(point.x-q.n.x,point.y-q.n.y);if(delta<dist){dist=delta;best=q;}}
        if(!best){
          for(const n of nodes.values()){
            const delta=Math.hypot(point.x-n.x,point.y-n.y);
            if(delta>=Math.min(.5,dist)||n.incoming.length===0||n.incoming.some(e=>e.round)||n.out.some(e=>e.round))continue;
            const approaches=[];for(const e of n.incoming)if(!approaches.some(q=>q.dx*e.dx+q.dy*e.dy>.94))approaches.push(e);
            best={n,axis:approaches[0],approaches,score:approaches.length};dist=delta;
          }
        }
        if(best){matched++;if(!matches.has(best.n))matches.set(best.n,best);}
      }
      chosen=[...matches.values()];
      signalSource={kind:'osm',mapped:snap.nodes.length,matched,at:snap.at||null};
    }
    for(const q of chosen){
      if(signals.some(s=>Math.hypot(s.x-q.n.x,s.y-q.n.y)<(signalSource.kind==='osm'?.42:1.8)))continue;
      const s={x:q.n.x,y:q.n.y,source:signalSource.kind,dx:q.axis.dx,dy:q.axis.dy,offset:((q.n.x*13+q.n.y*7)%16+16)%16,heads:[]};
      for(const e of q.approaches){
        const w=StreetGeometry.width(e.road)/2+.085;
        s.heads.push({x:s.x-e.dx*.26-e.dy*w,y:s.y-e.dy*.26+e.dx*w,dx:e.dx,dy:e.dy});
      }
      q.n.signal=s;signals.push(s);
    }
  }
  function phase(signal,dx,dy,t) {
    const offset=Math.abs(dx*signal.dx+dy*signal.dy)>.707?0:.5;
    const p=(((t+signal.offset)/16+offset)%1+1)%1;
    return {green:p<.40,amber:p>=.40&&p<.46,red:p>=.46};
  }
  function laneOffset(e,index,kind='sedan') {
    const idx=index==null?Math.floor(Math.random()*e.lanes):Math.min(e.lanes-1,index);
    const half=StreetGeometry.width(e.road)/2;
    const off0=e.one||e.round ? (idx+.5-e.lanes/2)*LANE : (idx+.5)*LANE;
    const margin=VehicleGeometry.size(kind).w+.014;
    const off=Math.max(-half+margin,Math.min(half-margin,off0));
    return {idx,off};
  }
  function angleMix(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
  function place(c){
    const e=c.e,cached=poses.get(c);
    if(cached&&cached.e===e&&cached.s===c.s&&cached.next===c.next&&cached.prev===c.prev&&cached.off===c.off)return cached.p;
    const theta=Math.atan2(e.dy,e.dx);
    let ang=theta,ox=-e.dy*c.off,oy=e.dx*c.off;
    const blend=Math.min(Math.max(.12,VehicleGeometry.size(c.kind).l*1.25),e.len*.5);
    function join(a,ao,b,bo){
      const cross=a.dx*b.dy-a.dy*b.dx;
      const ax=-a.dy*ao,ay=a.dx*ao,bx=-b.dy*bo,by=b.dx*bo;
      if(Math.abs(cross)<.10)return {x:(ax+bx)/2,y:(ay+by)/2};
      const t=((bx-ax)*b.dy-(by-ay)*b.dx)/cross;
      const x=ax+a.dx*t,y=ay+a.dy*t;
      return Math.hypot(x,y)<.36?{x,y}:{x:0,y:0};
    }
    const smooth=t=>t*t*(3-2*t);
    if(c.prev&&c.s<blend){
      const t=smooth(c.s/blend),p=c.prev,j=join(p,c.prevOff,e,c.off);
      ox=j.x*(1-t)+ox*t;oy=j.y*(1-t)+oy*t;
      ang=angleMix(Math.atan2(p.dy,p.dx),theta,.5+.5*t);
    }else if(c.next&&e.len-c.s<blend){
      const t=smooth(1-(e.len-c.s)/blend),n=c.next,off=laneOffset(n,c.lane,c.kind).off,j=join(e,c.off,n,off);
      ox=ox*(1-t)+j.x*t;oy=oy*(1-t)+j.y*t;
      ang=angleMix(theta,Math.atan2(n.dy,n.dx),t*.5);
    }
    const x=e.a.x+e.dx*c.s,y=e.a.y+e.dy*c.s;
    let p={x:x+ox,y:y+oy,ang};
    if(!VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang)){
      outer:for(const factor of [.75,.5,.25,0])for(const a of [ang,angleMix(ang,theta,.5),theta]){
        const q={x:x+ox*factor,y:y+oy*factor,ang:a};
        if(VehicleGeometry.roadClear(c.kind,q.x,q.y,q.ang)){p=q;break outer;}
      }
    }
    poses.set(c,{e,s:c.s,next:c.next,prev:c.prev,off:c.off,p});return p;
  }
  function allowed(e,kind){
    if(e.closed)return false;
    if(kind==='semi'&&(StreetGeometry.width(e.road)<.65||e.round&&e.len<.30))return false;
    return true;
  }
  function legalTurn(a,b,kind){
    if(!allowed(b,kind))return false;
    const dot=a.dx*b.dx+a.dy*b.dy;
    return kind!=='semi'||dot>-.15;
  }
  /* A roundabout is not just a ring of ordinary edges. On entry the car
     picks one exit on the ring and then circulates until that exit arrives;
     it does not dice again at every node and it never cuts across the middle. */
  function roundExits(entry,c){
    let edge=entry;
    const seen=new Set(),exits=[];
    while(edge&&!seen.has(edge)){
      seen.add(edge);
      const node=edge.b;
      for(const e of node.out){
        if(e.round||e===c.e||e===c.e.twin||e===edge.twin)continue;
        if(legalTurn(edge,e,c.kind))exits.push(e);
      }
      edge=node.out.find(e=>e.round&&e!==edge.twin&&legalTurn(edge,e,c.kind));
    }
    return exits;
  }
  function chooseRoundExit(entry,c){
    const exits=roundExits(entry,c);
    return exits.length?exits[Math.floor(Math.random()*exits.length)]:null;
  }
  function nextEdge(c) {
    const back=c.e.twin,here=c.e.b;
    if(c.e.round){
      if(!c.roundExit||!roundExits(c.e,c).includes(c.roundExit))c.roundExit=chooseRoundExit(c.e,c);
      if(c.roundExit&&here.out.includes(c.roundExit)&&legalTurn(c.e,c.roundExit,c.kind))return c.roundExit;
      const ring=here.out.filter(e=>e!==back&&e.round&&legalTurn(c.e,e,c.kind));
      if(ring.length)return ring[0];
    }
    const opts=here.out.filter(e=>e!==back&&legalTurn(c.e,e,c.kind)&&(!e.round||roundExits(e,c).length>0));
    // A legal U-turn is preferable to a teleport at a two-way dead end.
    if(!opts.length)return here.out.includes(back)&&legalTurn(c.e,back,c.kind)?back:null;
    const want=Math.random();let best=null,bestScore=-Infinity;
    for(const e of opts){
      const dot=e.dx*c.e.dx+e.dy*c.e.dy;
      const score=dot*(want<.7?1:want<.9?.3:-.2)+Math.random()*.35;
      if(score>bestScore){bestScore=score;best=e;}
    }
    return best;
  }
  function spawn(i) {
    build();
    if(!edges||!edges.length)return null;
    // Prefer long edges with room, distributed across the complete board.
    let e=null,s=0,lane=null;
    const kind=KINDS[(i||0)%KINDS.length];
    for(let k=0;k<32;k++){
      const q=edges[(Math.random()*edges.length)|0];
      if(q.round||!allowed(q,kind)||q.len<(kind==='semi'?.65:.25)||q.a.x<0||q.a.y<0||q.a.x>GRID||q.a.y>GRID||q.b.x<0||q.b.y<0||q.b.x>GRID||q.b.y>GRID)continue;
      const pos=Math.random()*q.len,l=laneOffset(q,null,kind);
      if(!VehicleGeometry.roadClear(kind,q.a.x+q.dx*pos-q.dy*l.off,q.a.y+q.dy*pos+q.dx*l.off,Math.atan2(q.dy,q.dx)))continue;
      if(fleet.some(c=>c.e===q&&c.lane===l.idx&&Math.abs(c.s-pos)<gapFor(c.kind,kind)))continue;
      e=q;s=pos;lane=l;break;
    }
    if(!e)return null;
    return {e,s,off:lane.off,lane:lane.idx,v:.48+Math.random()*.26,speed:.25,turn:0,blink:0,
      kind,variant:(Math.floor((i||0)/KINDS.length)+(i||0))%24,col:COLS[(i||0)%COLS.length],stuck:0,roundExit:null};
  }
  function seed(n) {
    fleet=[];
    for(let i=0;i<n;i++){const c=spawn(i);if(c)fleet.push(c);}
  }

  /* Advance front-to-back, never push a car backwards to manufacture a
     gap. Look into the next edge before entering a junction. */
  function roundClear(c) {
    const node=c.e.b;
    for(const o of fleet){
      if(o===c||!o.e.round)continue;
      if(o.e.a===node&&o.s<.8)return false;
      if(o.e.b===node&&o.e.len-o.s<.8)return false;
    }
    return true;
  }
  function refreshWorld(g){
    if(!g||!g.buildings)return;
    const sig=g.buildings.map(b=>[b.id,b.x,b.y,b.w,b.h].join(',')).join('|');
    if(world===g&&sig===worldSignature)return;
    world=g;worldSignature=sig;
    for(const e of edges){
      e.closed=false;
      const n=Math.max(1,Math.ceil(e.len/.13));
      for(let i=0;i<=n;i++){
        const x=e.a.x+e.dx*e.len*i/n,y=e.a.y+e.dy*e.len*i/n;
        const ix=Math.floor(x),iy=Math.floor(y);
        if(ix<0||iy<0||ix>=GRID||iy>=GRID)continue;
        if(g.occ[g.idx(ix,iy)]){e.closed=true;break;}
      }
    }
    for(const c of fleet){
      if(c.e.closed){const q=spawn(fleet.indexOf(c));if(q)Object.assign(c,q,{chosen:false,next:null,prev:null});}
      else if(c.next&&c.next.closed){c.chosen=false;c.next=null;}
    }
  }
  function update(dt,R) {
    build();
    refreshWorld(R&&R.g);
    if(!fleet.length&&edges.length)seed(96);
    // Large dt from background tabs/tests is split into stable substeps.
    let left=Math.min(Math.max(0,dt),5);
    while(left>1e-8){
      const step=Math.min(left,.05);left-=step;clock+=step;
      const t=R&&R.g&&Number.isFinite(R.g.vt)?R.g.vt:clock;
      const byEdge=new Map();
      for(const c of fleet){
        if(!byEdge.has(c.e))byEdge.set(c.e,[]);
        byEdge.get(c.e).push(c);
      }
      const order=[...byEdge.values()].flatMap(list=>[...list].sort((a,b)=>b.s-a.s));
      for(const c of order){
        const e=c.e,remain=e.len-c.s;
        if(!c.chosen){
          c.next=nextEdge(c);c.chosen=true;
          if(c.next&&c.next.round&&!e.round)c.roundExit=chooseRoundExit(c.next,c);
          else if(e.round&&c.next&&!c.next.round)c.roundExit=c.next;
          else if(!e.round&&(!c.next||!c.next.round))c.roundExit=null;
          c.turn=c.next?Math.sign(e.dx*c.next.dy-e.dy*c.next.dx):0;
        }
        c.blink=c.turn&&remain<.8?(clock*2)%1:0;
        const stop=e.b.signal&&!phase(e.b.signal,e.dx,e.dy,t).green;
        let room=Infinity;
        for(const q of byEdge.get(e)||[]){
          if(q===c||q.lane!==c.lane||q.s<c.s)continue;
          room=Math.min(room,Math.max(0,q.s-c.s-gapFor(c.kind,q.kind)));
        }
        if(c.next){
          const l=laneOffset(c.next,c.lane,c.kind).idx;
          for(const q of byEdge.get(c.next)||[]){
            if(q===c||q.lane!==l)continue;
            room=Math.min(room,Math.max(0,remain+q.s-gapFor(c.kind,q.kind)));
          }
        }
        const give=c.next&&c.next.round&&!e.round&&!roundClear(c);
        if(stop||give)room=Math.min(room,Math.max(0,remain-Math.min(.20,e.len*.45)));
        // Brake for a person occupying the actual lane rather than the old
        // fixed crossroads. People already crossing are allowed to clear.
        if(R&&R.nearPeds){
          const p=place(c);
          for(const q of R.nearPeds(p.x+e.dx*.35,p.y+e.dy*.35,.7)){
            if(q.state==='inside'||q.gone||q.boarding)continue;
            const dx=q.x-p.x,dy=q.y-p.y,along=dx*e.dx+dy*e.dy,cross=Math.abs(-dx*e.dy+dy*e.dx);
            if(along>0&&along<.65&&cross<.18)room=Math.min(room,Math.max(0,along-.23));
          }
        }
        const target=Math.min(c.v,Math.sqrt(Math.max(0,room)*1.8));
        c.speed+=(target-(c.speed||0))*Math.min(1,step*(target<c.speed?8:3));
        const advance=Math.max(0,Math.min(room,c.speed*step));
        c.s+=advance;
        c.stuck=advance<.0005?(c.stuck||0)+step:0;
        if(c.s>=e.len-1e-7){
          if(!c.next){
            const n=spawn(fleet.indexOf(c));
            if(n){const q=byEdge.get(e);q.splice(q.indexOf(c),1);Object.assign(c,n,{next:null,chosen:false,prev:null});if(!byEdge.has(c.e))byEdge.set(c.e,[]);byEdge.get(c.e).push(c);}
            else c.s=e.len;
            continue;
          }
          const q=byEdge.get(e);q.splice(q.indexOf(c),1);
          c.prev=e;c.prevOff=c.off;c.e=c.next;
          if(!c.e.round)c.roundExit=null;
          c.s=Math.max(0,Math.min(c.s-e.len,c.e.len));
          const lane=laneOffset(c.e,c.lane,c.kind);c.off=lane.off;c.lane=lane.idx;
          c.chosen=false;c.next=null;c.turn=0;
          if(!byEdge.has(c.e))byEdge.set(c.e,[]);byEdge.get(c.e).push(c);
        }else if(c.stuck>35&&!stop){
          // Bounded recovery for disconnected/blocked map geometry.
          const n=spawn(fleet.indexOf(c));
          if(n){const q=byEdge.get(e);q.splice(q.indexOf(c),1);Object.assign(c,n,{next:null,chosen:false,prev:null});if(!byEdge.has(c.e))byEdge.set(c.e,[]);byEdge.get(c.e).push(c);}
        }
      }
      updateBuses(step,R);
    }
  }

  /* ---------- the buses ---------- */
  function polyLen(pts) {
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) n += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    return n;
  }

  /* Retain every in-board route run, not just eight central lines. Each
     route turns at the map boundary rather than jumping across the city. */
  // Split discontinuous route relations and reject reverse one-way segments.
  function busRuns(raw){
    const result=[];
    for(const pts of StreetGeometry.runs(raw,GRID)){
      let cur=[];
      function finish(){if(cur.length>1&&polyLen(cur)>=6)result.push(cur);cur=[];}
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<1e-6)continue;
        const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len,n=Math.ceil(len/.15);
        for(let k=0;k<n;k++){
          const x=a[0]+dx*len*(k+.5)/n,y=a[1]+dy*len*(k+.5)/n;
          const valid=[...StreetGeometry.nearby(x-.12,y-.12,x+.12,y+.12)].some(s=>StreetGeometry.motorRoad(s.r)&&StreetGeometry.distance(s,x,y)<Math.min(.22,s.w/2)&&((s.r.o||s.r.r)?s.dx*dx+s.dy*dy>.35:Math.abs(s.dx*dx+s.dy*dy)>.35));
          const ang=Math.atan2(dy,dx);
          const fits=[0,.5,1].every(f=>VehicleGeometry.roadClear('bus',a[0]+dx*len*(k+f)/n,a[1]+dy*len*(k+f)/n,ang));
          if(!valid||!fits){finish();continue;}
          const p=[a[0]+dx*len*k/n,a[1]+dy*len*k/n],q=[a[0]+dx*len*(k+1)/n,a[1]+dy*len*(k+1)/n];
          if(!cur.length)cur.push(p);cur.push(q);
        }
      }
      finish();
    }
    return result;
  }
  function buildBuses() {
    if(busRoutes||typeof SOFIA_BUS==='undefined')return;
    busRoutes=[];buses=[];
    for(const r of SOFIA_BUS){
      if(!r.p||r.p.length<2)continue;
      for(const pts of busRuns(r.p)){
        const len=polyLen(pts);if(len<1.5)continue;
        const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
        const path={num:r.n,pts,len,cum,stops:[],lights:[]};
        const stops=r.s||[];
        function project(x,y){
          let at=0,best={d:Infinity,s:0,dx:1,dy:0};
          for(let i=1;i<pts.length;i++){
            const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<1e-6)continue;
            const dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,t=Math.max(0,Math.min(l,(x-a[0])*dx+(y-a[1])*dy));
            const d=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
            if(d<best.d)best={d,s:at+t,dx,dy};
            at+=l;
          }
          return best;
        }
        for(const st of stops){
          const q=project(st.x,st.y);
          if(q.d<.8)path.stops.push({s:q.s,x:st.x,y:st.y});
        }
        path.stops.sort((a,b)=>a.s-b.s);
        path.stops=path.stops.filter((q,i,a)=>i===0||q.s-a[i-1].s>.15);
        for(const sig of signals){
          const q=project(sig.x,sig.y);
          if(q.d<.4&&q.s>.25&&q.s<len-.25)path.lights.push({...q,sig});
        }
        busRoutes.push(path);
        const count=len>45?2:1;
        /* Sofia's low-numbered city routes are the trolleybus lines; the rest
           are diesel/gas buses. Keeping the kind on the actor is what lets the
           renderer pick the reviewed trolleybus body and its roof poles. */
        const kind=/^[1-9]$/.test(String(r.n))?'trolleybus':'bus';
        for(let i=0;i<count;i++)buses.push({r:path,s:len*(i+.35)/count,dir:1,layover:0,
          v:.48+Math.random()*.16,wait:0,num:r.n,col:'#2f7a4f',stop:-1,bay:0,kind});
      }
    }
  }

  /* whoever is waiting at the stop gets on: the door is the bus itself, so a
     walker heads there and the board's boarding state removes it */
  function busDoors(b, p, R) {
    if (!R || !R.peds) { b.boarders = null; return 0; }
    const boarders = [];
    for (const q of R.peds) {
      if (boarders.length >= 3) break;
      if (q.boarding || q.gone || q.state === 'inside' || q.off > 0) continue;
      if (Math.hypot(q.x - p.x, q.y - p.y) > 2.4) continue;
      q.boarding = true;
      q.tx = p.x + (Math.random() - .5) * 1.2;
      q.ty = p.y + (Math.random() - .5) * .6;
      boarders.push(q);
    }
    b.boarders = boarders.length ? boarders : null;
    return boarders.length;
  }

  function updateBuses(dt,R) {
    buildBuses();
    const t=R&&R.g&&Number.isFinite(R.g.vt)?R.g.vt:clock;
    for(const b of buses){
      if(b.layover>0){b.layover=Math.max(0,b.layover-dt);if(b.layover===0){b.s=0;b.wait=0;b.bay=0;}continue;}
      // Pull toward the kerb before the stop, not only after the doors open.
      const nextStop=b.r.stops.find(st=>st.s>b.s+1e-6);
      const approaching=!!nextStop&&nextStop.s-b.s<1.5;
      const want=(b.wait>0||approaching)?1:0;
      b.bay+=(want-b.bay)*Math.min(1,dt*2.6);
      if(b.wait>0){
        /* Hold the doors open until the boarders actually reach the bus, not
           for a fixed guess. The four-second walk timeout still releases a
           passenger who cannot reach the door. */
        const still=(b.boarders||[]).some(q=>q.boarding&&!q.gone&&q.state!=='inside');
        if(b.boarders&&!still){b.wait=0;b.boarders=null;}
        else b.wait=Math.max(0,b.wait-dt);
        if(b.wait===0)b.boarders=null;
        continue;
      }
      let distance=b.v*dt,stop=null;
      for(let i=0;i<b.r.stops.length;i++){
        const st=b.r.stops[i],d=(st.s-b.s)*b.dir;
        if(d>1e-6&&d<=distance){distance=d;stop=i;}
      }
      for(const light of b.r.lights){
        const d=(light.s-b.s)*b.dir-.22;
        if(d>=-1e-6&&d<distance&&!phase(light.sig,light.dx*b.dir,light.dy*b.dir,t).green){distance=Math.max(0,d);stop=null;}
      }
      b.s+=distance*b.dir;
      if(stop!==null){
        b.stop=stop;
        const atDoor=placeBus({...b,bay:1});
        const n=roadLive()?0:busDoors(b,atDoor,R);
        /* Allow enough time for the walk to the door; the boarders themselves
           release the bus earlier once they are aboard. */
        b.wait=n>0?Math.min(9,3.2+n*1.4):.7;
      }
      if(b.s>=b.r.len){b.s=b.r.len;b.layover=2.5;b.wait=0;}
    }
  }

  function roadLive(){return typeof SofiaLive!=='undefined'&&(SofiaLive.covered('bus')||SofiaLive.covered('trolleybus'));}
  function visibleBuses(){return roadLive()?SofiaLive.list().filter(b=>b.kind==='bus'||b.kind==='trolleybus'):buses.filter(b=>!(b.layover>0));}
  function placeBus(b){
    if(b.source==='live')return b;
    const {pts,cum}=b.r,s=Math.max(0,Math.min(b.r.len,b.s));
    let lo=0,hi=pts.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(cum[mid]<=s)lo=mid;else hi=mid;}
    const a=pts[lo],q=pts[hi],dx=q[0]-a[0],dy=q[1]-a[1],len=Math.hypot(dx,dy)||1e-6;
    const t=Math.max(0,Math.min(1,(s-cum[lo])/len)),ux=dx/len,uy=dy/len,ang=Math.atan2(uy,ux);
    const x=a[0]+dx*t,y=a[1]+dy*t;
    const off=LANE*.5+(b.bay||0)*BAY;
    let p={x:x-uy*off,y:y+ux*off,ang,ux,uy};
    for(const f of [.75,.5,.25,0]){
      if(VehicleGeometry.roadClear('bus',p.x,p.y,ang))break;
      p={x:x-uy*off*f,y:y+ux*off*f,ang,ux,uy};
    }
    return p;
  }

  return {
    build, update, seed, phase,
    get signals() { build(); return signals; },
    get signalSource(){build();return {...signalSource,controllers:signals.length};},
    get fleet() { return fleet; },
    get size() { return fleet.length; },
    get edges() { return edges ? edges.length : 0; },
    get nodes() { return nodes ? nodes.size : 0; },
    get buses() { return buses; },
    get visibleBuses(){return visibleBuses();},
    get routes() { return busRoutes ? busRoutes.length : 0; },
    /* the rings, and whether the twin of each is out of the graph */
    get rounds() {
      if (!edges) build();
      let n = 0, oneWay = 0, deadEnd = 0;
      for (const e of edges || []) {
        if (!e.round) continue;
        n++;
        if (!e.b.out.includes(e.twin)) oneWay++;
        if (!e.b.out.some(x => x.round)) deadEnd++;
      }
      let onRing = 0, withExit = 0;
      for (const c of fleet) if (c.e.round) { onRing++; if (c.roundExit) withExit++; }
      return { edges: n, oneWay, deadEnd, onRing, withExit };
    },
    get minGap() { return GAP; },
    place, placeBus
  };
})();
