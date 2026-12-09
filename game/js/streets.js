'use strict';
/* Shared continuous geometry for roads, pavements, traffic and crossing checks.
   The saved placement mask remains separate for backward compatibility. */
const StreetGeometry = (() => {
  const CELL = 4;
  let buckets;
  const motorRoad=r=>!!r&&r.c!=='service'&&r.c!=='pedestrian';
  const legacyGameplay=r=>!!r&&!!r.c&&r.c!=='service'&&!!r.n;
  const gameplay=r=>legacyGameplay(r)||motorRoad(r);
  function width(r,legacy=false) {
    const min=legacy?{trunk:.85,primary:.85,secondary:.65,tertiary:.60,pedestrian:.45,residential:.38,unclassified:.32,service:.16}:
      {trunk:1.04,primary:.94,secondary:.76,tertiary:.68,pedestrian:.30,residential:.47,unclassified:.40,service:.19};
    const lanes = Math.max(1,Math.min(6,Number(r.l)||2));
    return Math.max(min[r.c]||.22,r.c==='pedestrian'?(legacy?.35:.30):lanes*3.25/25);
  }
  const sidewalk=(r,legacy=false)=>(legacy?legacyGameplay(r):motorRoad(r))?(legacy?.075:.10):0;
  function clip(a,b,x0,y0,x1,y1) {
    let lo=0,hi=1;
    const dx=b[0]-a[0],dy=b[1]-a[1],p=[-dx,dx,-dy,dy],q=[a[0]-x0,x1-a[0],a[1]-y0,y1-a[1]];
    for(let i=0;i<4;i++){
      if(Math.abs(p[i])<1e-9){if(q[i]<0)return null;continue;}
      const t=q[i]/p[i];if(p[i]<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
      if(lo>hi)return null;
    }
    return [[a[0]+lo*dx,a[1]+lo*dy],[a[0]+hi*dx,a[1]+hi*dy]];
  }
  function runs(pts,size) {
    const out=[];let cur=null;
    for(let i=1;i<pts.length;i++){
      const seg=clip(pts[i-1],pts[i],0,0,size,size);
      if(!seg||Math.hypot(seg[1][0]-seg[0][0],seg[1][1]-seg[0][1])<1e-6){cur=null;continue;}
      if(!cur||Math.hypot(cur[cur.length-1][0]-seg[0][0],cur[cur.length-1][1]-seg[0][1])>1e-6){cur=[seg[0]];out.push(cur);}
      cur.push(seg[1]);
      if(Math.hypot(seg[1][0]-pts[i][0],seg[1][1]-pts[i][1])>1e-6)cur=null;
    }
    return out;
  }
  function init() {
    if(buckets)return;
    buckets=new Map();
    for(const r of typeof SOFIA_ROADS==='undefined'?[]:SOFIA_ROADS){
      for(let i=1;i<r.p.length;i++){
        const a=r.p[i-1],b=r.p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<.001)continue;
        const w=width(r),pad=w/2+sidewalk(r),s={a,b,r,w,len,dx:(b[0]-a[0])/len,dy:(b[1]-a[1])/len};
        for(let x=Math.floor((Math.min(a[0],b[0])-pad)/CELL);x<=Math.floor((Math.max(a[0],b[0])+pad)/CELL);x++)
          for(let y=Math.floor((Math.min(a[1],b[1])-pad)/CELL);y<=Math.floor((Math.max(a[1],b[1])+pad)/CELL);y++){
            const k=x+','+y;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(s);
          }
      }
    }
  }
  function nearby(x0,y0,x1,y1){
    init();const out=new Set();
    for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)
      for(let y=Math.floor(y0/CELL);y<=Math.floor(y1/CELL);y++)
        for(const s of buckets.get(x+','+y)||[])out.add(s);
    return out;
  }
  function distance(s,x,y){
    const t=Math.max(0,Math.min(s.len,(x-s.a[0])*s.dx+(y-s.a[1])*s.dy));
    return Math.hypot(x-s.a[0]-s.dx*t,y-s.a[1]-s.dy*t);
  }
  /* Exact segment-to-rectangle distance (not merely the centre tile or
     an inflated bounding box). The rendered building inset is .07 tiles. */
  function overlaps(x,y,w=1,h=1,legacy=false) {
    const inset=.07,a=x+inset,b=y+inset,c=x+w-inset,d=y+h-inset;
    for(const s of nearby(x-1,y-1,x+w+1,y+h+1)){
      if(!(legacy?legacyGameplay(s.r):gameplay(s.r)))continue;
      if(clip(s.a,s.b,a,b,c,d))return true;
      const rectDistance=p=>Math.hypot(Math.max(a-p[0],0,p[0]-c),Math.max(b-p[1],0,p[1]-d));
      const gap=Math.min(rectDistance(s.a),rectDistance(s.b),distance(s,a,b),distance(s,a,d),distance(s,c,b),distance(s,c,d));
      if(gap<width(s.r,legacy)/2+sidewalk(s.r,legacy)*.5)return true;
    }
    return false;
  }
  function frontage(x,y){
    let best=null,score=Infinity;
    for(const s of nearby(x-2,y-2,x+2,y+2)){
      if(!motorRoad(s.r))continue;
      const d=distance(s,x,y)-s.w/2;
      if(d<score){score=d;best=s;}
    }
    return best?{segment:best,gap:score}:null;
  }
  function carriageway(x,y,tolerance=0){
    for(const s of nearby(x-.05,y-.05,x+.05,y+.05))if(motorRoad(s.r)&&distance(s,x,y)<s.w/2+tolerance)return true;
    return false;
  }
  const markCache=new WeakMap();
  function laneMarks(s){
    if(markCache.has(s))return markCache.get(s);
    if(!motorRoad(s.r)||s.len<.32||s.r.r)return [];
    const one=!!s.r.o,lanes=Math.max(1,Math.min(6,s.r.l||2)),offsets=[];
    if(!one&&lanes>=2)offsets.push(0);
    if(one&&lanes>1)for(let i=1;i<lanes;i++)offsets.push((i/lanes-.5)*s.w*.88);
    if(!one&&lanes>=4)offsets.push(-s.w*.25,s.w*.25);
    if(!offsets.length)return [];
    const out=[],pad=Math.min(.14,s.len*.18);
    for(let d=pad;d+.08<s.len-pad;d+=.28){
      const end=Math.min(d+.13,s.len-pad),m=(d+end)/2,x=s.a[0]+s.dx*m,y=s.a[1]+s.dy*m;
      if([...nearby(x-.18,y-.18,x+.18,y+.18)].some(q=>q.r!==s.r&&motorRoad(q.r)&&Math.abs(q.dx*s.dx+q.dy*s.dy)<.90&&distance(q,x,y)<q.w/2+.12))continue;
      for(const o of offsets)out.push({a:[s.a[0]+s.dx*d-s.dy*o,s.a[1]+s.dy*d+s.dx*o],b:[s.a[0]+s.dx*end-s.dy*o,s.a[1]+s.dy*end+s.dx*o],w:.018});
    }
    markCache.set(s,out);return out;
  }
  function custom(g,x,y){
    const i=g.idx(x,y);return g.road[i]&&!g.realRoad[i]&&!g.track[i]?g.road[i]:0;
  }
  // OSM names; inferred furniture locations, not surveyed sign positions.
  let signCache=null;
  function namedStreet(x,y){
    let best=null,score=1.6;
    for(const s of nearby(x-2,y-2,x+2,y+2)){
      if(!s.r.n||s.r.c==='service')continue;
      const d=Math.max(0,distance(s,x,y)-s.w/2);
      if(d<score){score=d;best=s.r.n;}
    }
    return best;
  }
  function signSites(){
    if(signCache)return signCache;
    signCache=[];const byName=new Map(),named=[...nearby(0,0,GRID,GRID)].filter(s=>s.r.n&&s.r.c!=='service');
    const order={trunk:0,primary:1,secondary:2,tertiary:3,residential:4,unclassified:5,pedestrian:6};
    named.sort((a,b)=>(order[a.r.c]??9)-(order[b.r.c]??9)||b.len-a.len);
    for(const s of named){
      const run=clip(s.a,s.b,0,0,GRID,GRID);if(!run)continue;
      const start=Math.max(0,(run[0][0]-s.a[0])*s.dx+(run[0][1]-s.a[1])*s.dy);
      const end=Math.min(s.len,(run[1][0]-s.a[0])*s.dx+(run[1][1]-s.a[1])*s.dy);
      if(end-start<.65)continue;
      const name=s.r.n,hw=Math.max(.24,Math.min(.50,name.length*.017)),prior=byName.get(name)||[];
      const ts=[start+.42,end-.42];for(let t=start+4;t<end-.5;t+=5)ts.push(t);
      for(const t of ts){
        if(t<start+.25||t>end-.25)continue;
        const x=s.a[0]+s.dx*t,y=s.a[1]+s.dy*t;
        if(prior.some(q=>Math.hypot(q.x-x,q.y-y)<4))continue;
        let site=null;
        outer:for(const off of [.105,.16,.22,.30])sides:for(const side of [1,-1]){
          const px=x-s.dy*side*(s.w/2+off),py=y+s.dx*side*(s.w/2+off);
          for(const d of [-hw,0,hw]){
            const a=px+s.dx*d,b=py+s.dy*d;
            if(a<.05||b<.05||a>GRID-.05||b>GRID-.05||carriageway(a,b,.025))continue sides;
            const rail=typeof RailGeometry==='undefined'?null:RailGeometry.nearest(a,b);
            if(rail&&rail.d<RailGeometry.HALF_BED+.06)continue sides;
          }
          if(signCache.some(q=>Math.hypot(q.x-px,q.y-py)<.50))continue;
          site={name,x:px,y:py,dx:s.dx,dy:s.dy,hw};break outer;
        }
        if(site){prior.push(site);byName.set(name,prior);signCache.push(site);}
      }
    }
    return signCache;
  }
  return {gameplay,motorRoad,width,sidewalk,clip,runs,nearby,distance,overlaps,frontage,carriageway,custom,laneMarks,namedStreet,signSites};
})();

/* GTFS is route geometry, not a surveyed track plan. Join only compatible
   pairs; never average all branches of a junction or flip a rail ribbon. */
const RailGeometry = (() => {
  const HALF_BED=.205, GAUGE=.085, RAIL=.018;
  let cache=null;
  function build(raw){
    const joints=new Map(),edges=[],seen=new Set();
    const key=p=>Math.round(p[0]*1000)+','+Math.round(p[1]*1000);
    for(const [a0,b0] of raw){
      const clipped=StreetGeometry.clip(a0,b0,0,0,GRID,GRID);
      if(!clipped)continue;
      let [a,b]=clipped,ka=key(a),kb=key(b);
      if(ka>kb){[a,b]=[b,a];[ka,kb]=[kb,ka];}
      const id=ka+'|'+kb,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(len<.01||seen.has(id))continue;
      seen.add(id);
      const e={a,b,len,dx:(b[0]-a[0])/len,dy:(b[1]-a[1])/len,ka,kb};
      e.nx=-e.dy;e.ny=e.dx;edges.push(e);
      for(const k of [ka,kb]){if(!joints.has(k))joints.set(k,[]);joints.get(k).push(e);}
    }
    function normal(e,k){
      const list=joints.get(k);
      if(list.length!==2)return {nx:e.nx,ny:e.ny};
      const other=list[0]===e?list[1]:list[0],dot=e.nx*other.nx+e.ny*other.ny;
      if(Math.abs(dot)<.55)return {nx:e.nx,ny:e.ny};
      const sign=dot<0?-1:1,nx=e.nx+other.nx*sign,ny=e.ny+other.ny*sign,l=Math.hypot(nx,ny);
      const scale=1/Math.max(.82,(nx*e.nx+ny*e.ny)/l);
      return {nx:nx/l*scale,ny:ny/l*scale};
    }
    for(const e of edges){e.na=normal(e,e.ka);e.nb=normal(e,e.kb);}
    return edges;
  }
  function edges(){return cache||(cache=build(typeof TRAM_RAILS==='undefined'?[]:TRAM_RAILS));}
  function nearest(x,y){
    let best=null,dist=Infinity;
    for(const e of edges()){
      const t=Math.max(0,Math.min(e.len,(x-e.a[0])*e.dx+(y-e.a[1])*e.dy));
      const px=e.a[0]+t*e.dx,py=e.a[1]+t*e.dy,d=Math.hypot(x-px,y-py);
      if(d<dist){dist=d;best={x:px,y:py,d,ux:e.dx,uy:e.dy,side:((x-px)*e.nx+(y-py)*e.ny)<0?-1:1};}
    }
    return best;
  }
  return {build,edges,nearest,HALF_BED,GAUGE,RAIL};
})();

/* Shared visual and collision dimensions: half-length, half-width, height. */
const VehicleGeometry = (() => {
  const sizes={sedan:{l:.175,w:.070,h:.160},hatch:{l:.155,w:.070,h:.166},
    taxi:{l:.175,w:.070,h:.160},police:{l:.175,w:.070,h:.160},
    van:{l:.205,w:.080,h:.205},semi:{l:.305,w:.085,h:.230},
    bus:{l:.34,w:.095,h:.220},trolleybus:{l:.34,w:.095,h:.220},tram:{l:.64,w:.145,h:.41}};
  const size=k=>sizes[k]||sizes.sedan;
  function contains(kind,x,y,px,py,angle,pad=.025){
    const q=size(kind),dx=x-px,dy=y-py,ux=Math.cos(angle),uy=Math.sin(angle);
    return Math.abs(dx*ux+dy*uy)<q.l+pad&&Math.abs(-dx*uy+dy*ux)<q.w+pad;
  }
  // Exact circular walker vs oriented rectangular vehicle footprint.
  function intersectsDisc(kind,x,y,radius,px,py,angle){
    const q=size(kind),dx=x-px,dy=y-py,ux=Math.cos(angle),uy=Math.sin(angle);
    const a=Math.max(0,Math.abs(dx*ux+dy*uy)-q.l);
    const b=Math.max(0,Math.abs(-dx*uy+dy*ux)-q.w);
    return a*a+b*b<=radius*radius;
  }
  function roadClear(kind,x,y,angle){
    const q=size(kind),ux=Math.cos(angle),uy=Math.sin(angle);
    for(const a of [-q.l*.92,0,q.l*.92])for(const b of [-q.w*.92,0,q.w*.92]){
      const px=x+ux*a-uy*b,py=y+uy*a+ux*b;
      if(px<0||py<0||px>GRID||py>GRID)continue;
      if(!StreetGeometry.carriageway(px,py,.008))return false;
    }
    return true;
  }
  return {size,contains,intersectsDisc,roadClear};
})();
