'use strict';
/* Shared continuous geometry for roads, pavements, traffic and crossing checks.
   The saved placement mask remains separate for backward compatibility. */
const StreetGeometry = (() => {
  const CELL = 4;
  let buckets;
  // A one-tile lane index serves the nine footprint samples per pose.
  // Both indices refer to the same immutable surface segments.
  const motorCells=new Map();
  const motorRoad=r=>!!r&&r.c!=='service'&&r.c!=='pedestrian';
  const legacyGameplay=r=>!!r&&!!r.c&&r.c!=='service'&&!!r.n;
  const gameplay=r=>legacyGameplay(r)||motorRoad(r);
  function width(r,legacy=false) {
    if(!legacy&&r.turnback)return .94;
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
  // Widen only the final approach to the shared Smirnenski rail tip.
  // Keep the source road intact for graph routing and historical saves.
  function surfaceRuns(r){
    const [a,b]=r.p;
    if(r.i!==96399109||r.p.length!==2||a[1]<=96||b[1]>=91)return [r];
    const split=[a[0]+(b[0]-a[0])*(91-a[1])/(b[1]-a[1]),91];
    return [{...r,p:[a,split],turnback:true},{...r,p:[split,b]}];
  }
  function init() {
    if(buckets)return;
    buckets=new Map();
    for(const road of typeof SOFIA_ROADS==='undefined'?[]:SOFIA_ROADS)for(const r of surfaceRuns(road)){
      for(let i=1;i<r.p.length;i++){
        const a=r.p[i-1],b=r.p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<.001)continue;
        const w=width(r),pad=w/2+sidewalk(r),s={a,b,r,w,len,dx:(b[0]-a[0])/len,dy:(b[1]-a[1])/len};
        if(motorRoad(r)){
          const x0=Math.max(0,Math.floor(Math.min(a[0],b[0])-pad)),x1=Math.min(GRID,Math.floor(Math.max(a[0],b[0])+pad));
          const y0=Math.max(0,Math.floor(Math.min(a[1],b[1])-pad)),y1=Math.min(GRID,Math.floor(Math.max(a[1],b[1])+pad));
          for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
            const id=x*(GRID+1)+y;
            let rows=motorCells.get(id);
            if(!rows)motorCells.set(id,rows=[]);
            rows.push(s);
          }
        }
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
    init();
    // The .10 sidewalk pad contains this entire radius. Larger
    // tolerances and off-board coordinates use the original wide query.
    if(tolerance<=.10&&x>=0&&y>=0&&x<=GRID&&y<=GRID){
      const rows=motorCells.get(Math.floor(x)*(GRID+1)+Math.floor(y));
      if(!rows)return false;
      for(const s of rows){
        const radius=s.w/2+tolerance;if(radius<=0)continue;
        const ax=x-s.a[0],ay=y-s.a[1];
        const along=Math.max(0,Math.min(s.len,ax*s.dx+ay*s.dy));
        const dx=ax-s.dx*along,dy=ay-s.dy*along;
        if(dx*dx+dy*dy<radius*radius)return true;
      }
      return false;
    }
    for(let ix=Math.floor((x-.05)/CELL);ix<=Math.floor((x+.05)/CELL);ix++){
      for(let iy=Math.floor((y-.05)/CELL);iy<=Math.floor((y+.05)/CELL);iy++){
        for(const s of buckets.get(ix+','+iy)||[]){
          if(!motorRoad(s.r))continue;
          const radius=s.w/2+tolerance;if(radius<=0)continue;
          const along=Math.max(0,Math.min(s.len,(x-s.a[0])*s.dx+(y-s.a[1])*s.dy));
          const dx=x-s.a[0]-s.dx*along,dy=y-s.a[1]-s.dy*along;
          if(dx*dx+dy*dy<radius*radius)return true;
        }
      }
    }
    return false;
  }
  // Simulated lane alignment for close opposing carriageways. At
  // Dondukov the Vasil Levski centre lines approach within .30 tiles.
  // On the eastern corridor leave the bus 200 side unchanged.
  const levskiWays=new Set(['19790306','258888366','546579788','673170247',
    '672349357']);
  // Todor Aleksandrov west of Serdika. The opposing inner lanes
  // need room for the corners of long vehicles at the lane taper.
  const aleksandrovWays=new Set(['668557312','672974537','22804104','1259179086']);
  const pairedWays=new Set(['609935109','609935111','1259179085','566099549']);
  function carriagewayInset(id,lanes){
    // Leave room between the inside lanes of the split east and west
    // carriageways. On the centreline the lanes meet beyond the end
    // of the signal link, leaving a reversing path into the return.
    if(id==='17364799')return .125;
    if(id==='667945916'||id==='1206698203')return .175;
    // The opposing western approaches share a narrow median. Keep
    // more of the separation on the eastbound side so westbound
    // trailers can turn past the southbound Botev queue.
    if(lanes===3&&(id==='141322634'||id==='672999662'))return .04;
    if(lanes===3&&(id==='258849358'||id==='671910670'||id==='671910669'))return .08;
    if(lanes===3&&id==='668557311')return .14;
    if(lanes===3&&aleksandrovWays.has(id))return .105;
    if(lanes===3&&levskiWays.has(id))return .105;
    if(lanes===3&&pairedWays.has(id))return .08;
    return 0;
  }
  const markCache=new WeakMap();
  // Only an explicit covered motor way below ground is a road tunnel.
  // OSM layer is relative ordering, not a measured elevation.
  function underground(r){return !!r?.tunnel&&r.layer<0&&motorRoad(r);}
  // NDK platform 2658199883. Projected OSM stair and passage nodes,
  // © OpenStreetMap contributors (ODbL), snapshot and IDs in docs/real-city.md.
  const palaceAccess=[
    [[16.765,79.896],[17.072,79.941],[17.424,79.992],[17.861,79.644],[18.081,79.469],[18.363,79.241],[19.645,79.424]],
    [[21.189,80.473],[20.759,80.415],[20.408,80.368],[19.837,80.278],[19.744,79.863],[19.665,79.516],[19.645,79.424]]
  ].map(path=>path.map(([x,y])=>({x,y})));
  const stationApproaches=[
    [palaceAccess[0][0],{x:16.586,y:79.890},{x:15.536,y:79.855}],
    [palaceAccess[1][0],{x:22.187,y:80.631}],
    [palaceAccess[1][0],{x:21.269,y:80.011},{x:21.350,y:79.539}]
  ];
  const stairTiles=new Set();
  for(const [a,b] of palaceAccess){
    for(let x=Math.floor(Math.min(a.x,b.x)-.14);x<=Math.floor(Math.max(a.x,b.x)+.14);x++)
      for(let y=Math.floor(Math.min(a.y,b.y)-.14);y<=Math.floor(Math.max(a.y,b.y)+.14);y++)
        if(clip([a.x,a.y],[b.x,b.y],x-.14,y-.14,x+1.14,y+1.14))stairTiles.add(y*65536+x);
  }
  function stationTile(x,y){return stairTiles.has(y*65536+x);}
  function platformPaths(stop){
    return stop&&Math.hypot(stop.x-19.688,stop.y-79.397)<.04?palaceAccess:null;
  }
  const busTunnelCache=new WeakMap();
  // Clipped bus paths lack way IDs. Match the unshifted route, never the
  // offset body, and require a close parallel road along the whole span.
  function busTunnels(path){
    if(busTunnelCache.has(path))return busTunnelCache.get(path);
    const spans=[];
    const points=path.relationPoints||path.pts;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1];
      const len=Math.hypot(dx,dy);
      if(!len)continue;
      // Live paths retain long OSM chords. Sample them at the same
      // resolution as the clipped simulation runs.
      const count=Math.max(1,Math.ceil(len/.15-1e-8));
      for(let j=0;j<count;j++){
        const t=(j+.5)/count,x=a[0]+dx*t,y=a[1]+dy*t;
        let matched=false;
        for(const s of nearby(x-.16,y-.16,x+.16,y+.16)){
          if(!underground(s.r))continue;
          const dot=(s.dx*dx+s.dy*dy)/len;
          if((s.r.o?dot:Math.abs(dot))>=.94&&distance(s,x,y)<.16){matched=true;break;}
        }
        if(!matched)continue;
        // Project the match back onto the actual travel distance. A
        // tapered lane can be longer than its source chord.
        const travel=path.cum[i]-path.cum[i-1];
        const last=spans.at(-1),start=path.cum[i-1]+travel*j/count;
        const end=j+1===count?path.cum[i]:path.cum[i-1]+travel*(j+1)/count;
        if(last&&last.end===start)last.end=end;
        else spans.push({start,end});
      }
    }
    const covered=spans.filter(q=>q.end-q.start>=.6);
    busTunnelCache.set(path,covered);
    return covered;
  }
  function busLevel(p,path,s){
    for(const span of busTunnels(path)){
      const depth=Math.min(s-span.start,span.end-s);
      if(depth>=0)p.underground=true;
      if(depth>-.36)p.portalDepth=Math.max(p.portalDepth??-Infinity,depth);
    }
    return p;
  }
  function tunnelPortal(point){
    const [x,y]=point;
    for(const s of nearby(x,y,x,y)){
      if(!motorRoad(s.r)||underground(s.r))continue;
      if(s.a[0]===x&&s.a[1]===y||s.b[0]===x&&s.b[1]===y)return true;
    }
    return false;
  }
  function laneMarks(s){
    if(underground(s.r))return [];
    if(markCache.has(s))return markCache.get(s);
    if(!motorRoad(s.r)||s.len<.32||s.r.r)return [];
    const one=!!s.r.o,lanes=Math.max(1,Math.min(6,s.r.l||2)),offsets=[];
    if(!one&&lanes>=2)offsets.push(0);
    if(one&&lanes>1){
      const inset=carriagewayInset(String(s.r.i),lanes);
      for(let i=1;i<lanes;i++)offsets.push(inset?inset+(i-lanes/2)*3.25/25:(i/lanes-.5)*s.w*.88);
    }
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

  // Painted parcels meet the mapped street through a short paved apron.
  // Keep the apron in reserved street land and outside any rail parcel.
  const connectionCache=new WeakMap(), linkRadius=.24, linkReach=1.65;
  const linkClasses=new Set(['residential','unclassified','tertiary']);
  function clipPolygon(points,axis,bound,sign){
    const clipped=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      const da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign;
      if(da>=0)clipped.push(a);
      if((da<0)!==(db<0)){
        const t=da/(da-db);
        clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
    }
    return clipped;
  }
  function connectorParts(g,x,y,a,b,dx,dy){
    const nx=-dy*linkRadius,ny=dx*linkRadius;
    const polygon=[
      [a[0]+nx,a[1]+ny],[a[0]-nx,a[1]-ny],
      [b[0]-nx,b[1]-ny],[b[0]+nx,b[1]+ny]
    ];
    const minX=Math.floor(Math.min(...polygon.map(p=>p[0]))),maxX=Math.floor(Math.max(...polygon.map(p=>p[0])));
    const minY=Math.floor(Math.min(...polygon.map(p=>p[1]))),maxY=Math.floor(Math.max(...polygon.map(p=>p[1])));
    const parts=[];
    for(let iy=minY;iy<=maxY;iy++)for(let ix=minX;ix<=maxX;ix++){
      const points=clipPolygon(clipPolygon(clipPolygon(clipPolygon(polygon,0,ix,1),0,ix+1,-1),1,iy,1),1,iy+1,-1);
      if(points.length<3)continue;
      const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-p[1]*q[0];},0);
      if(Math.abs(area)<1e-8)continue;
      if(ix<0||iy<0||ix>=GRID||iy>=GRID)return null;
      const index=g.idx(ix,iy);
      if(g.blocked[index]||g.track[index]||g.occ[index])return null;
      if(ix===x&&iy===y)continue;
      if(!g.realRoad[index])return null;
      parts.push({x:ix,y:iy,points});
    }
    return parts.length?parts:null;
  }
  function paintedConnections(g){
    const previous=connectionCache.get(g);
    if(previous?.revision===g.roadRevision&&previous.road===g.road)return previous;
    const result={revision:g.roadRevision,road:g.road,links:[],tiles:new Map()};
    for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
      if(!custom(g,x,y))continue;
      const a=[x+.5,y+.5],seen=new Set(),rings=new Set();let best=null;
      const candidates=nearby(a[0]-linkReach,a[1]-linkReach,a[0]+linkReach,a[1]+linkReach);
      for(const s of candidates)if(s.r.r){rings.add(s.a.join(','));rings.add(s.b.join(','));}
      for(const s of candidates){
        if(!linkClasses.has(s.r.c)||s.r.o||s.r.r)continue;
        for(const b of [s.a,s.b]){
          const id=b.join(',');
          if(seen.has(id)||rings.has(id))continue;
          seen.add(id);
          const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
          if(len<.55||len>linkReach||(best&&len>=best.len))continue;
          const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
          const parts=connectorParts(g,x,y,a,b,dx,dy);
          if(parts)best={x,y,a,b,dx,dy,len,parts};
        }
      }
      if(!best)continue;
      result.links.push(best);
      for(const part of best.parts){
        const index=g.idx(part.x,part.y);
        if(!result.tiles.has(index))result.tiles.set(index,[]);
        result.tiles.get(index).push({...part,link:best});
      }
    }
    connectionCache.set(g,result);
    return result;
  }
  function paintedCarriageway(g,x,y,includePaving=false){
    const ix=Math.floor(x),iy=Math.floor(y);
    if(ix<0||iy<0||ix>=GRID||iy>=GRID)return false;
    const surface=custom(g,ix,iy);
    if(surface===1||(surface===2&&includePaving))return true;
    for(const {link} of paintedConnections(g).tiles.get(g.idx(ix,iy))||[]){
      const px=x-link.a[0],py=y-link.a[1],along=px*link.dx+py*link.dy;
      if(along>=0&&along<=link.len&&Math.abs(py*link.dx-px*link.dy)<=linkRadius)return true;
    }
    return false;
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
  return {surfaceRuns,gameplay,motorRoad,underground,tunnelPortal,busTunnels,busLevel,platformPaths,stationTile,stationApproaches,stationPaths:palaceAccess,width,sidewalk,clip,runs,nearby,distance,overlaps,frontage,carriageway,custom,paintedConnections,paintedCarriageway,paintedLinkRadius:linkRadius,carriagewayInset,laneMarks,namedStreet,signSites};
})();

/* GTFS is route geometry, not a surveyed track plan. Join only compatible
   pairs; never average all branches of a junction or flip a rail ribbon. */
const RailGeometry = (() => {
  const HALF_BED=.205, GAUGE=.085, RAIL=.018;
  let cache=null;
  function build(raw,fitted=false){
    const joints=new Map(),edges=[],seen=new Set();
    const key=keyOf;
    for(const [a0,b0,pairedTrack,bedShift] of raw){
      const clipped=StreetGeometry.clip(a0,b0,0,0,GRID,GRID);
      if(!clipped)continue;
      let [a,b]=clipped,ka=key(a),kb=key(b);
      if(ka>kb){[a,b]=[b,a];[ka,kb]=[kb,ka];}
      const id=ka+'|'+kb,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      // The sampled Garibaldi curve has a .00941-tile chord between
      // two distinct joints. Keep the source cutoff for raw geometry,
      // but retain short fitted chords unless both joints coincide.
      if(ka===kb||!Number.isFinite(len)||(!fitted&&len<.01)||seen.has(id))continue;
      seen.add(id);
      const e={a,b,len,dx:(b[0]-a[0])/len,dy:(b[1]-a[1])/len,ka,kb};
      if(pairedTrack===true)e.pairedTrack=true;
      if(bedShift)e.bedShift=key(a0)===ka?bedShift:-bedShift;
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
  function sourceEdges(){return cache||(cache=build(typeof TRAM_RAILS==='undefined'?[]:TRAM_RAILS));}
  // GTFS shapes are quantized. Pair only coextensive, nearly parallel
  // runs. Infer two running tracks with body clearance, tapering to the
  // original endpoints before any branch, platform loop or reversal.
  const keyOf=p=>Math.round(p[0]*1000)+','+Math.round(p[1]*1000);
  let paired,tracks;
  let variantOrigins=new WeakMap(),registeredRuns=new WeakSet();
  const turnoutLength=3,turnoutSteps=18;
  // Keep the full transition on long runs. Shorter parallel segments
  // need two smooth approaches and a common straight passing section.
  function turnoutFraction(run){
    const len=run.main?run.e.len:Math.min(run.e.len,run.mate.edge.len);
    return Math.min(turnoutLength/len,1/3);
  }
  // UASG: the two quantized shapes touch at the platform. Fit an
  // inferred double-track bend between the same approach and exit
  // vertices. Match complete source chains so a data refresh cannot
  // silently connect a different branch or capture a partial route.
  function platformBend(){
    const chains=[
      [[58.5,78.25],[58.75,78.5],[58.75,79],[58.5,79.75],[58,80],[56.5,81],[56.25,81.25],[56.25,81.75]],
      [[58.5,78.5],[58.5,79],[58.25,79.75],[58,80],[56.5,80.75],[56.25,81.5],[56,82]]
    ];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=[];
    for(const chain of chains){
      const lengths=[0];
      for(let i=1;i<chain.length;i++){
        const key=[keyOf(chain[i-1]),keyOf(chain[i])].sort().join('|'),e=edges.get(key);
        if(!e||paired.has(key))return;
        lengths.push(lengths[i-1]+e.len);
        parts.push({key,e,chain,lengths,i});
      }
    }
    // Continue the paired Tsankov tracks into the UASG curve. Tapering
    // each source back to its own vertex here puts returning short
    // services on the opposing road queue at the stop line.
    const leads=chains.map((chain,i)=>paired.get(keyOf(i?[37.75,54.75]:[38,54.5])+'|'+keyOf(chain[0])));
    if(leads.some(r=>!r?.mate))return;
    const [x,y]=[58.73,78.36];
    (leads[1].joins??=[])[1]={x,y,nx:0,ny:0,side:-1};
    const paths=new Map();
    for(const chain of chains){
      const sides=[];
      for(const side of [-1,1]){
        const pts=[],cum=[0];
        for(let i=0;i<=80;i++){
          const p=bendPoint(chain,i/80,side);
          if(i)cum.push(cum[i-1]+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]));
          pts.push(p);
        }
        // Preserve the original distance parameter beyond the join,
        // including the platform and the southern turnback.
        if(chain===chains[1]&&side===-1){
          const end=24,station=cum[end];
          for(let i=0;i<=end;i++){
            pts[i]=bendPoint([[x,y],chain.at(-1)],i/80,side);
            if(i)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
          }
          const scale=station/cum[end];
          for(let i=1;i<=end;i++)cum[i]*=scale;
        }
        sides.push({pts,cum});
      }
      paths.set(chain,sides);
    }
    for(const {key,e,chain,lengths,i} of parts){
      const forward=e.ka===keyOf(chain[i-1]),len=lengths.at(-1);
      const a=lengths[i-1]/len,b=lengths[i]/len;
      paired.set(key,{e,bend:paths.get(chain),from:forward?a:b,to:forward?b:a});
    }
  }
  function bendPoint(chain,u,side){
    const v=1-u;
    // Cubic controls follow the incoming diagonal and southern tangent.
    const a=chain[0],b=chain.at(-1);
    const x=58.5*v*v*v+3*59.7*v*v*u+3*56.1*v*u*u+56.125*u*u*u;
    const y=78.375*v*v*v+3*79.9*v*v*u+3*80.1*v*u*u+81.875*u*u*u;
    const dx=1.2*v*v-7.2*v*u+.025*u*u,dy=1.525*v*v+.4*v*u+1.775*u*u;
    const f=Math.min(1,Math.min(u,v)*6),blend=f*f*(3-2*f);
    const off=side*.26*blend/Math.hypot(dx,dy);
    const end=u<.5?a:b;
    return [x-dy*off+(1-blend)*(end[0]-(u<.5?58.5:56.125)),
            y+dx*off+(1-blend)*(end[1]-(u<.5?78.375:81.875))];
  }
  // Garibaldi Square: several quantized variants share individual
  // segments but disagree about the corner. Give shared vertices the
  // same distance along the curve to keep each branch connected.
  function garibaldiBend(through=false){
    const a=[25.5,39.5],b=[25.5,39.75],c=[28.75,40.25],d=[28.5,40.25];
    const end=[31,44.5];
    const chains=[
      [a,c,end],[a,[28.5,40],c,end],[a,[28.75,40],[29,40.25],end],
      [b,d,[28.75,40.5],[31,44.75]],[b,d,c,[30.75,44.75]]
    ];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{e,p,q});
    }
    const corner=[28.75,40.2],start=[25.5,39.625],finish=[30.925,44.675];
    const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
    const before=length(start,corner),after=length(corner,finish),total=before+after;
    // Carry both running rails onto the three staggered southern links.
    // Only fit a shared join when all continuations have paired geometry.
    const exits=new Map();
    for(const chain of chains){
      const p=chain.at(-1),q=p===end?[38,54.5]:[37.75,54.75];
      const run=paired.get([keyOf(p),keyOf(q)].sort().join('|'));
      if(run&&(run.main||run.mate))exits.set(run,run.e.ka===keyOf(p)?0:1);
    }
    const connected=exits.size===3;
    // Measure short links from the common corner. The longer
    // approaches absorb the differences in source route lengths.
    const stations=new Map();
    for(const chain of chains){
      const anchor=chain.includes(c)?chain.indexOf(c):1;
      const origin=chain[anchor]===d?before-length(d,c):
        chain[anchor]===c?before:length(chain[0],chain[anchor]);
      for(let i=0;i<chain.length;i++){
        const p=chain[i];
        const s=i===0?0:i===chain.length-1?total:
          origin+Math.sign(i-anchor)*length(p,chain[anchor]);
        stations.set(keyOf(p),s);
      }
    }
    const station=p=>stations.get(keyOf(p));
    const tangent=(a,b,len)=>[(b[0]-a[0])/len,(b[1]-a[1])/len];
    const u=tangent(start,corner,before),v=tangent(corner,finish,after);
    if(connected)for(const [run,i] of exits){
      const sign=i?-1:1;
      (run.joins??=[])[i]={x:finish[0],y:finish[1],nx:-sign*.205*v[1],ny:sign*.205*v[0]};
    }
    function point(s,side,p,q){
      // A quadratic fillet joins the two tangents without a heading jump.
      const k=1.15,t=Math.max(0,Math.min(1,(s-before+k)/(2*k)));
      const dx=u[0]*(1-t)+v[0]*t,dy=u[1]*(1-t)+v[1]*t;
      const out=t===1?s-before:k*t*t,inc=s-before-out;
      const f=Math.min(1,through?1:s/2,connected?1:(total-s)/2),blend=f*f*(3-2*f);
      // Allow for rigid cab overhang on the inside of the bend. Taper
      // the extra spacing to zero with a level tangent at both joins.
      const flare=Math.max(0,1-((s-before)/2.8)**2)**2;
      const off=side*(through?.205+.115*Math.max(0,1-s/2)+.07*flare:.205)*blend/Math.hypot(dx,dy);
      const shift=i=>s<2?p[i]-start[i]:q[i]-finish[i];
      const lead=through&&side<0?Math.max(0,1-s/2):0;
      return [corner[0]+u[0]*inc+v[0]*out-dy*off+(1-blend)*shift(0)+lead*.18,
              corner[1]+u[1]*inc+v[1]*out+dx*off+(1-blend)*shift(1)+lead*(-.24)];
    }
    fitBend(chains,parts,station,point);
    return true;
  }
  // NDK. The variants subdivide the same turn differently. Project each
  // source vertex onto a common arc between the two diagonal approaches.
  function palaceBend(){
    const start=[10.75,83.25],lead=[11.5,82.5],stop=[14.25,80],turn=[14.75,79.5];
    const south=[7.25,89.25],west=[7,89],alt=[10.75,83];
    const approach=[10.75,73.75],end=[13,75.5],top=[15.25,77.75],low=[15.25,78.75];
    const chains=[
      [end,approach],[south,start],[west,[8.25,87.25],[10,84.25],alt],
      [start,lead,turn,low,[15.25,78],top,end],
      [lead,stop,turn,low,[15.25,78.25],top],
      [stop,[15,79],[15.25,78.5],top],
      [turn,[15,79]],
      [alt,[11.25,82.25],[14.25,79.75],[15,78.75],[15,78.25],[15,78],[15,77.75],end],
      [[15,78.25],[15,77.75]]
    ];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{e,p,q});
    }
    const r=1.6,cx=13.45,cy=78.25,k=Math.SQRT1_2,arc=r*Math.PI/4;
    function station([x,y]){
      // Align both vertical chains. Shift the westbound stop toward
      // the bend to preserve speed on its shorter approach.
      const dx=(x===15&&y<=78.75?15.25:x)-cx,dy=y-cy;
      // Project the split southwest alignment onto the same seven
      // tiles as the unsplit variant, using approximate length fractions.
      if(y>=83){
        const t=x===7||x===7.25?0:x===8.25?.30:x===10?.79:1;
        return (start[0]-cx-start[1]+cy)*k-arc+(t-1)*7;
      }
      if(dy>dx)return (dx-dy)*k-arc+(x===14.25&&y===79.75?.18:0);
      if(-dy>dx)return (dx+dy)*-k+arc;
      return -Math.atan2(dy,dx)*r;
    }
    function point(s,side,p,q){
      const theta=Math.max(-arc,Math.min(arc,s))/r;
      const nx=Math.cos(theta),ny=-Math.sin(theta),extra=s-r*theta;
      const b=station(q);
      // Blend over both sides of the join to keep bogie turns gradual.
      const southJoin=s<=station(lead)+1;
      const u=southJoin?Math.max(0,(s-station(start)+1)/(station(lead)-station(start)+2)):
        q===end?Math.min(1,(b-s)/1.85):p===end?0:1;
      const f=u*u*(3-2*u),radius=r+side*.23;
      const x=cx+radius*nx+extra*ny,y=cy+radius*ny-extra*nx;
      if(f===1)return [x,y];
      // Continue both rails over the shared alignment to the next
      // paired straight. Ease the centreline onto the source vertex.
      if(q===end||p===end){
        const t=(s-station(end))/(station(approach)-station(end));
        const offset=side*.23*k;
        const ex=end[0]+(approach[0]-end[0])*t+offset;
        const ey=end[1]+(approach[1]-end[1])*t-offset;
        return [x*f+ex*(1-f),y*f+ey*(1-f)];
      }
      const t=(s-station(south))/(station(start)-station(south));
      const ex=7.125+3.725*t+side*.23*.86,ey=89.125-6.12*t+side*.23*.51;
      return [x*f+ex*(1-f),y*f+ey*(1-f)];
    }
    // Fill the median between the wider running tracks without
    // widening the outside edge toward the sidewalk.
    fitBend(chains,parts,station,point,.23);
    for(const run of paired.values()){
      if(!run.mate&&!run.main)continue;
      for(const end of [0,1]){
        const v=end?run.e.b:run.e.a;
        if(keyOf(v)!==keyOf(south)&&keyOf(v)!==keyOf(west))continue;
        const sign=end?1:-1;
        (run.joins??=[])[end]={x:7.125,y:89.125,nx:sign*.23*.86,ny:sign*.23*.51};
      }
    }
  }
  function fitBend(chains,parts,station,point,halfSpacing=HALF_BED){
    const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    // Use identical sample boundaries on coincident rails. build()
    // can then deduplicate the common section across route variants.
    const knots=[...new Set(chains.flat().map(station))].sort((a,b)=>a-b);
    const samples=[knots[0]];
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1],b=knots[i],n=Math.ceil((b-a)/.1);
      for(let j=1;j<n;j++)samples.push(a+(b-a)*j/n);
      samples.push(b);
    }
    for(const [key,{e,p,q}] of parts){
      const a=station(p),b=station(q),bend=[];
      for(const side of [-1,1]){
        const pts=[],cum=[0];
        for(const s of samples){
          if(s<a||s>b)continue;
          const xy=point(s,side,p,q);
          if(pts.length)cum.push(cum.at(-1)+length(pts.at(-1),xy));
          pts.push(xy);
        }
        bend.push({pts,cum,bedShift:-side*(halfSpacing-HALF_BED)/2});
      }
      const forward=e.ka===keyOf(p);
      paired.set(key,{e,bend,from:forward?0:1,to:forward?1:0});
    }
  }
  // National Opera, lines 20–22. One GTFS direction has an extra
  // vertex at the platform. Match the complete split and unsplit
  // alignments, preserving the original junctions at both ends.
  function operaTracks(){
    const west=[43.75,26.25],stop=[58.25,24.25],east=[80,21.5];
    const a=[45,26],b=[79.75,21.25];
    const parts=[[west,stop],[stop,east],[a,b]].map(([p,q])=>{
      const key=[keyOf(p),keyOf(q)].sort().join('|');
      return {p,q,key,e:sourceEdges().find(e=>e.ka+'|'+e.kb===key)};
    });
    if(parts.some(r=>!r.e||paired.has(r.key)))return;
    const slope=(b[1]-a[1])/(b[0]-a[0]),unit=1/Math.hypot(1,slope);
    for(const {p,q,key,e} of parts){
      const bend=[];
      for(const side of [-1,1]){
        const pts=[],cum=[0];
        function add(x){
          const t=(x-p[0])/(q[0]-p[0]),y=p[1]+(q[1]-p[1])*t;
          const u=Math.min(1,p===stop?1:(x-p[0])/(46.75-p[0]),
            q===stop?1:(q[0]-x)/(q[0]-77));
          const f=u*u*(3-2*u),center=a[1]+(x-a[0])*slope+.10;
          const point=[x-f*side*.19*slope*unit,y+f*(center-y+side*.19*unit)];
          if(pts.length)cum.push(cum.at(-1)+Math.hypot(point[0]-pts.at(-1)[0],point[1]-pts.at(-1)[1]));
          pts.push(point);
        }
        // Identical sample boundaries let build deduplicate the common rails.
        if(p!==stop)for(let i=0;i<=turnoutSteps;i++)add(p[0]+(46.75-p[0])*i/turnoutSteps);
        add(stop[0]);
        if(q!==stop)for(let i=0;i<=turnoutSteps;i++)add(77+(q[0]-77)*i/turnoutSteps);
        bend.push({pts,cum});
      }
      const forward=e.ka===keyOf(p);
      paired.set(key,{e,bend,pairedTrack:true,from:forward?0:1,to:forward?1:0});
    }
  }
  // Vazrazhdane Square. The two quantized TM28 shapes cut across
  // each other at the platform. Fit both to one tangent arc, then
  // taper back to the original vertices before the next junction.
  function vazrazhdaneTracks(){
    const chains=[[[1.5,24.25],[6,25],[6.5,24.75],[7,24.5],[8.75,16.75]],
      [[2.25,24],[5.75,24.75],[6.25,24.75],[6.75,24.25],[8.75,15.25]]];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{e,p,q});
    }
    const cx=5.85,cy=23.55,r=1.28,start=-.18,end=1.30;
    function station([x,y]){
      if(x<5)return x-cx;
      if(y<18)return r*end+cy-y;
      if(x===5.75)return 0;
      if(x===6)return .25;
      if(x===6.25)return .45;
      if(x===6.5)return .72;
      return x===7?1.19:1.09;
    }
    function point(s,side,p,q){
      const theta=Math.max(start,Math.min(end,s/r)),d=s-r*theta;
      const radius=r+side*.26;
      const x=cx+radius*Math.sin(theta)+d*Math.cos(theta);
      const y=cy+radius*Math.cos(theta)-d*Math.sin(theta);
      const a=s<0?p:q,b=station(a);
      const t=Math.max(0,Math.min(1,1-Math.abs(b-s)/1.65));
      if(!t||Math.abs(b)<2)return [x,y];
      const u=b-r*theta,f=t*t*(3-2*t);
      return [x+f*(a[0]-cx-radius*Math.sin(theta)-u*Math.cos(theta)),
              y+f*(a[1]-cy-radius*Math.cos(theta)+u*Math.sin(theta))];
    }
    fitBend(chains,parts,station,point,.26);
  }
  // Praga Boulevard. Match the shared diagonal despite staggered
  // vertices on the approach and the exit around the platform.
  function pragaTracks(){
    const a=[2.25,64.25],b=[5,67.25],end=[10.75,73.75];
    const chains=[[[2.25,63.25],[2.25,64],a,[5.5,67.5],[5.75,68.25],end],
      [[2,63.75],a,b,[5.25,68],end],[[2,63.5],[2,64],[2.5,64.5],b],[[2.25,63.75],a],[[2.25,63.75],[2.25,64]]];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{e,p,q});
    }
    // Fit a common arc to the quantized approach. Compress the short
    // links along it so even the outer rail stays within the speed bound.
    const cx=3.68,cy=63.52,r=1.5,angle=.73;
    const dx=Math.sin(angle),dy=Math.cos(angle);
    const start=[cx-r*dy,cy+r*dx];
    function station([x,y]){
      if(y===64.5)return .94;
      if(y<=64.25)return (y-cy)*.87;
      return r*angle+(x-start[0])*dx+(y-start[1])*dy;
    }
    const len=station(end);
    function point(s,side){
      const theta=Math.max(0,Math.min(angle,s/r)),d=s-r*theta;
      const t=Math.min(1,(len-s)/2),f=t*t*(3-2*t);
      const u=Math.max(0,Math.min(1,(s-r*angle)/2));
      // Ease the tracks away from through traffic on Skobelev,
      // keeping the bed inside the reserved corridor at both ends.
      const rise=Math.max(0,Math.min(1,(s-r*angle-5.2)/2));
      const fall=Math.max(0,Math.min(1,(len-s)/3));
      const median=-.045*rise*rise*(3-2*rise)*fall*fall*(3-2*fall);
      // Ease away from the trolleybus stop on the Praga approach.
      const entry=Math.max(0,Math.min(1,(s-.1)/2.4,(4.65-s)/2.5));
      const radius=r+side*(.27-.08*u*u*(3-2*u))*f+median+.15*entry*entry*(3-2*entry);
      const x=cx-radius*Math.cos(theta)+d*Math.sin(theta);
      const y=cy+radius*Math.sin(theta)+d*Math.cos(theta);
      const offset=side*.23*Math.SQRT1_2;
      return [x+(1-f)*(end[0]-start[0]-(len-r*angle)*dx-offset),
              y+(1-f)*(end[1]-start[1]-(len-r*angle)*dy+offset)];
    }
    fitBend(chains,parts,station,point,.27);
    for(const key of parts.keys())paired.get(key).pairedTrack=true;
    // Match incoming tracks to the same arc, including the route
    // that skips the short link at the north end of the platform.
    const entries=new Set(chains.map(c=>keyOf(c[0])));
    entries.add(keyOf([2.25,64]));
    for(const run of paired.values()){
      if(run.bend)continue;
      for(const end of [0,1]){
        const p=end?run.e.b:run.e.a;
        if(!entries.has(keyOf(p)))continue;
        const a=point(station(p),Math.sign(run.e.dy)),b=point(station(p),-Math.sign(run.e.dy));
        (run.joins??=[])[end]={x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,nx:(a[0]-b[0])/2,ny:(a[1]-b[1])/2};
      }
    }
  }
  function macedoniaWest(){
    // Three source variants converge on the western edge. Use a common
    // pair of running tracks, tapering to the original turnout and tips.
    const tip=[0,44.72],stop=[3.25,42.5],east=[5.5,41];
    const chains=[[[0,44.507],[1.75,43.25],stop,[5.5,40.75]],
      [tip,[1.75,43.5],stop,east],[tip,[1.75,43.5],stop,[5.25,41.25],east]];
    const parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=sourceEdges().find(e=>e.ka+'|'+e.kb===key);
      if(!e||paired.has(key))return;
      parts.set(key,{p,q,e});
    }
    const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
    function point(x,side,p,q){
      const offset=side*.205*smooth(x/1.6)*smooth((5.5-x)/1.7);
      const west=(p[1]===44.507?44.507:44.72)-44.6135;
      const branch=q[1]===40.75?-.125:.125;
      const y=44.6135-(44.6135-40.875)*x/5.5+west*(1-smooth(x/1.6))+branch*smooth((x-3.8)/1.7);
      return [x+.562*offset,y+.827*offset];
    }
    fitBend(chains,parts,p=>p[0],point,.205);
  }

  // West branch into the north-south corridor. Three quantized
  // shapes describe one turn. Fit both rails to a common quarter arc
  // and taper the western straight back to the original junction.
  function westTurn(){
    const a=[1.25,28],b=[6.25,30];
    const chains=[[a,[5.25,28.75],[5.75,28.75],[6.25,29],b],
      [a,[5.5,28.75],[6,29],[6.25,29.25],b],
      [a,[5.5,29],[6,29.25],b]];
    const parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=sourceEdges().find(e=>e.ka+'|'+e.kb===key);
      if(!e||paired.has(key))return;
      parts.set(key,{p,q,e});
    }
    const half=.28,r=1.35,cx=b[0]-r,cy=b[1],angle=1.37,arc=r*angle;
    const start=[cx+r*Math.cos(angle),cy-r*Math.sin(angle)];
    const straight=Math.hypot(start[0]-a[0],start[1]-a[1]);
    const stations=new Map();
    for(const chain of chains){
      const distances=[0];
      for(let i=1;i<chain.length;i++){
        const [x,y]=chain[i-1],[u,v]=chain[i];
        distances.push(distances.at(-1)+Math.hypot(u-x,v-y));
      }
      // Bound the faster outer rail by its own length.
      chain.forEach((p,i)=>{
        const d=(straight+arc+half*angle)*distances[i]/distances.at(-1)-straight;
        stations.set(p,i===chain.length-1?arc:d>0?d*r/(r+half):d);
      });
    }
    const station=p=>stations.get(p);
    function point(s,side){
      const theta=Math.min(angle,(arc-s)/r),d=Math.min(0,s);
      const u=Math.min(1,(s+straight)/2.5);
      const radius=r-side*half*u*u*(3-2*u);
      return [cx+radius*Math.cos(theta)+d*(start[0]-a[0])/straight,
              cy-radius*Math.sin(theta)+d*(start[1]-a[1])/straight];
    }
    fitBend(chains,parts,station,point,half);
    for(const run of paired.values()){
      if(run.bend||run.e.ka!==keyOf(b))continue;
      (run.joins??=[])[0]={x:b[0],y:b[1],nx:-half,ny:0};
    }
  }
  // Central Market Hall, lines 20–22. The two shapes split at
  // staggered points beyond the stop. Carry the paired approach
  // through the platform before easing back to each original branch.
  function marketTracks(){
    const links=[[[33,17],[39.75,20]],[[33,16.75],[38.75,19.25]]];
    const runs=links.map(([p,q])=>{
      const key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=sourceEdges().find(e=>e.ka+'|'+e.kb===key);
      if(!e||paired.has(key))return null;
      const end=e.ka===keyOf(p)?0:1;
      return {key,e,end};
    });
    if(runs.some(r=>!r))return;
    const dx=6.25,dy=2.75,len=Math.hypot(dx,dy);
    for(const {key,e,end} of runs){
      paired.set(key,{e,approach:true,halfSpacing:.20,lead:{end,len:3.6,dx:dx/len,dy:dy/len}});
    }
  }
  // Paired tracks continue across degree-two route vertices. Collapse
  // to the source point only at a branch, a terminal or a tight turn.
  function throughRails(){
    const groups=[];
    for(const e of sourceEdges())for(const end of [0,1]){
      const p=end?e.b:e.a;
      let group=groups.find(g=>Math.hypot(g.p[0]-p[0],g.p[1]-p[1])<.45);
      if(!group){group={p,arms:[]};groups.push(group);}
      group.arms.push({e,end,p,run:paired.get(e.ka+'|'+e.kb)});
    }
    for(const {arms} of groups){
      if(arms.length<2||!arms.some(a=>a.run)||arms.some(a=>a.run?.bend))continue;
      // A short approach may end before the paired corridor. Carry the
      // separation through the platform and taper on the approach only.
      const short=arms.filter(a=>!a.run);
      if(short.some(a=>a.e.len<1.6||a.e.len>=6))continue;
      const axis=arms[0].e;
      let x=0,y=0,dx=0,dy=0,forward=false,back=false;
      for(const a of arms){
        const dot=axis.dx*a.e.dx+axis.dy*a.e.dy;
        if(Math.abs(dot)<.94){forward=false;break;}
        a.sign=Math.sign(dot);
        if((a.end?-1:1)*a.sign>0)forward=true;else back=true;
        x+=a.p[0];y+=a.p[1];dx+=a.e.dx*a.sign;dy+=a.e.dy*a.sign;
      }
      if(!forward||!back)continue;
      // Do not redirect a branch that runs alongside a through line.
      if(short.length&&short.some(s=>arms.some(a=>a.run&&
        (a.end?-1:1)*a.sign===(s.end?-1:1)*s.sign)))continue;
      const spacing=arms.find(a=>a.run?.halfSpacing)?.run.halfSpacing;
      const scale=(spacing??(short.length ? .28 : .19))/Math.hypot(dx,dy);
      for(const a of short){
        const key=a.e.ka+'|'+a.e.kb;
        if(!paired.has(key))paired.set(key,{e:a.e,approach:true});
        a.run=paired.get(key);
      }
      // Near a platform, overlapping short variants share a straight
      // lead before diverging. Keep enough length for the outer turnout.
      if(short.length>1&&short.every(a=>Math.abs(a.e.dx*short[0].e.dx+a.e.dy*short[0].e.dy)>.9999)){
        const len=Math.min(...short.map(a=>a.e.len));
        for(const {run,end,sign} of short){
          const m=Math.hypot(dx,dy),dir=(end?-1:1)*sign;
          run.lead={end,len:len*.5,dx:dx*dir/m,dy:dy*dir/m};
        }
      }
      for(const {run,end,sign} of arms){
        if(short.length&&run.mate)run.mate.half=Math.max(run.mate.half,.205);
        (run.joins??=[])[end]={x:x/arms.length,y:y/arms.length,nx:-dy*scale*sign,ny:dx*scale*sign};
      }
    }
  }
  // Sample each approach once. The existing bend lookup then uses
  // distance along these same rendered segments for both directions.
  function approachBend(run){
    const {e,joins,lead}=run,bend=[];
    const reverse=lead.end===1;
    for(const side of [-1,1]){
      const endpoint=(p,j)=>j?[j.x+side*j.nx,j.y+side*j.ny]:p;
      const a=endpoint(e.a,joins[0]),b=endpoint(e.b,joins[1]);
      const from=reverse?b:a,to=reverse?a:b;
      const {dx,dy,len:start}=lead;
      const pts=[from],cum=[0];
      if(start)pts.push([from[0]+start*dx,from[1]+start*dy]);
      for(let i=1;i<turnoutSteps;i++){
        const u=i/turnoutSteps,s=start+(e.len-start)*u,blend=u*u*(3-2*u);
        pts.push([from[0]+s*dx+blend*(to[0]-from[0]-e.len*dx),
                  from[1]+s*dy+blend*(to[1]-from[1]-e.len*dy)]);
      }
      pts.push(to);
      if(reverse)pts.reverse();
      for(let i=1;i<pts.length;i++)
        cum.push(cum.at(-1)+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
      bend.push({pts,cum});
    }
    Object.assign(run,{bend,from:0,to:1});
  }
  // The straight and the northern turnout meet the same running
  // rails at the entrance to the Garibaldi curve.
  function eastJoin(side){
    const scale=side*.32/Math.hypot(3.25,.575);
    return [25.5+(side<0?.18:0)-.575*scale,39.625+(side<0?-.24:0)+3.25*scale];
  }
  function vitoshaEast(){
    const north=[25.5,34.75],a=[25.5,35.25],b=[25,38.5],c=[25,39.25],d=[25.5,39.5];
    const split=[24.75,38.25];
    const chains=[[a,b,[25,39],c,d],[b,c],
      [north,split,[24.75,39],[24.75,39.25],[25,39.5],[25.5,39.75]],[north,a]];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.has(key))return false;
      parts.set(key,{e,p,q});
    }
    const stations=new Map();
    for(const chain of [chains[0],chains[2]]){
      let s=0;
      for(let i=chain.length-1;i>=0;i--){
        const p=chain[i],q=chain[i+1];
        if(q)s-=Math.hypot(q[0]-p[0],q[1]-p[1]);
        stations.set(keyOf(p),s);
      }
    }
    const station=p=>stations.get(keyOf(p));
    const alternate=new Set(chains[2]);
    const curves=new Map();
    for(const side of [-1,1]){
      const [x,y]=eastJoin(side),pts=[],cum=[0];
      // Carry the outside track farther west around the corner.
      const px=side>0?24.72:25.32,py=37.95;
      for(let i=0;i<=64;i++){
        const t=i/64,v=1-t;
        const u=v*v*px+2*t*v*(px-(side>0?.06:.3))+t*t*x;
        const w=v*v*py+2*t*v*(y-(side>0?.37:.5))+t*t*y;
        if(i)cum.push(cum.at(-1)+Math.hypot(u-pts[i-1][0],w-pts[i-1][1]));
        pts.push([u,w]);
      }
      curves.set(side,{pts,cum});
    }
    function platformX(y,side){
      const t=Math.max(0,Math.min(1,(y-34.75)/3.2));
      return 25.5-side*.28+((side>0?24.72:25.32)-25.5+side*.28)*t*t*(3-2*t);
    }
    function point(s,side,p){
      const xy=curvePoint(s,side,p);
      // Carry both platform rails through the split, then follow the
      // original curve as the western service diverges.
      if(p===north||p===a){
        const t=Math.max(0,Math.min(1,(37.95-xy[1])/1.35));
        xy[0]+=(platformX(xy[1],side)-xy[0])*t*t*(3-2*t);
      }
      return xy;
    }
    function curvePoint(s,side,p){
      const {pts,cum}=curves.get(side);
      // The outside rail is longer. Absorb the extra source length
      // of the split variant before the final common approach.
      const rate=side>0?1.098:.77;
      const shift=side<0&&alternate.has(p)?Math.min(Math.max(0,-s-.56)*.42,.68):0;
      const at=cum.at(-1)+s*rate+shift;
      if(at<=0){
        const origin=alternate.has(p)?north:a;
        const t=at/(cum.at(-1)+station(origin)*rate+shift);
        return pts[0].map((x,i)=>x+t*(origin[i]-x));
      }
      let i=1;
      while(i<cum.length-1&&cum[i]<at)i++;
      const t=(at-cum[i-1])/(cum[i]-cum[i-1]);
      return pts[i].map((x,k)=>pts[i-1][k]*(1-t)+x*t);
    }
    // TM55 shares the northern lead before diverging west. Carry
    // both running rails to its western approach without a gap.
    const west=[split,[24.5,39],[24,39.25]],links=new Map();
    for(let i=1;i<west.length;i++){
      const p=west[i-1],q=west[i],key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.has(key))return false;
      links.set(key,{e,p,q});
    }
    const distance=p=>p===split?0:p===west[1]?Math.hypot(.25,.75):Math.hypot(.25,.75)+Math.hypot(.5,.25);
    // The opposite TM55 shape subdivides the same two legs at
    // different points. Reuse the fitted rails in reverse route order.
    const other=[north,[25.5,35.75],[24.75,39],[24.25,39.25],[24,39.5]];
    const variants=new Map(),lengths=[0];
    for(let i=1;i<other.length;i++){
      const p=other[i-1],q=other[i],key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.has(key))return false;
      variants.set(key,{e,p,q});
      lengths.push(lengths.at(-1)+Math.hypot(q[0]-p[0],q[1]-p[1]));
    }
    if(!garibaldiBend(true))return false;
    fitBend([west],links,distance,(s,side)=>{
      const [x,y]=point(station(split),side,split),t=s/distance(west[2]);
      const [u,v]=westJoin(-side);
      return [x+(u-x)*t,y+(v-y)*t];
    });
    const key=[keyOf(north),keyOf(a)].sort().join('|');
    fitBend([[north,a]],new Map([[key,parts.get(key)]]),p=>p[1],(y,side)=>[platformX(y,side),y],.3);
    parts.delete(key);
    fitBend(chains.slice(0,3),parts,station,point,.3);
    const lead=station(split)-station(north),total=lead+distance(west[2]);
    fitBend([other],variants,p=>lengths[other.indexOf(p)],(s,side)=>{
      const at=s*total/lengths.at(-1);
      if(at<=lead)return point(station(north)+at,side,north);
      const [x,y]=point(station(split),side,split),[u,v]=westJoin(-side);
      const t=(at-lead)/(total-lead);
      return [x+t*(u-x),y+t*(v-y)];
    });
    return true;
  }
  // Vitosha platform. Two short TM55 variants leave the through
  // corridor just east of the stop. Use the same directional rails
  // across the western join, tapering back to each original branch.
  function westJoin(side){return side<0?[24,39.25]:[24.10,39.28];}
  function vitoshaTracks(joined){
    const a=[19.25,38.75],b=[19,38.75];
    const fork=[24,39.25];
    const chains=[[a,[25.5,39.5]],[a,[25.5,39.75]],[a,[23.5,39.25],fork],[b,[24,39.5]]];
    const western=[[8.75,40],[8.75,40.25],[8.25,40],[8.25,40.25]].map(p=>[p,a]);
    western.push([[8.25,40.25],b]);
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map(),joins=[];
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i];
      const key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.get(key)?.bend)return;
      parts.set(key,{e,p,q});
    }
    for(const [p,q] of western){
      const run=paired.get([keyOf(p),keyOf(q)].sort().join('|'));
      if(!run||run.bend)return;
      joins.push({run,end:run.e.ka===keyOf(q)?0:1});
    }
    for(const {run,end} of joins){
      (run.joins??=[])[end]={x:19.125,y:38.75,nx:0,ny:end?.21:-.21};
    }
    const station=([x])=>x<=19.25?0:x-19.125;
    function point(s,side,p,q){
      if(joined&&q[0]===25.5){
        const u=Math.max(0,(s-4)/2.375),w=u*u*(3-2*u);
        const [x,y]=eastJoin(side);
        return [19.125+s+w*(x-25.5),38.75+s*.14+side*.21+w*(y-38.75-6.375*.14-side*.21)];
      }
      if(q[0]===23.5)q=fork;
      if(joined&&q[0]===24){
        const [x,y]=westJoin(side),t=Math.max(0,1-(station(q)-s)/1.4);
        return [19.125+s+t*(x-24),38.75+s*.14+side*.21+t*t*(3-2*t)*(y-38.75-station(q)*.14-side*.21)];
      }
      const len=station(q),t=Math.max(0,1-(len-s)/1.4),blend=t*t*(3-2*t);
      const y=38.75+s*.14+side*.21;
      return [19.125+s,y+(q[1]-38.75-len*.14-side*.21)*blend];
    }
    fitBend(chains,parts,station,point,.21);
  }
  // Three quantized shapes north of the Vitosha turnout share the
  // same corridor. Infer directional rails and retain the source
  // endpoints at the switches. Station increases towards the south.
  function northVitoshaLead(){
    const end=[25.5,34.75],fork=[24.75,30.25];
    // The northern terminals differ by 5.25 tiles in latitude.
    // These unequal chords escape the parallel-edge matcher. Keep the
    // short terminal on its western rail and the longer service east.
    const leads=[[[30.25,14.5],[27.75,27.25]],[[29,19.75],[27.5,27.25]]];
    const chains=[
      [[27.75,27.25],[27.25,28],[27,28.25],[25.25,29.75],[24.75,30.5],[24.75,30.75],[24.5,31.5],[24.75,32.25],[25.5,34],end],
      [[27.5,27.25],[27.25,27.75],[27,28],[25,30],fork],
      [fork,[24.5,31.25],[24.5,32.5],[25.25,34],end],
      [fork,[24.5,30.75],[24.5,32],[25.25,34],end]
    ];
    const edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e])),parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{e,p,q});
    }
    const smooth=t=>t*t*(3-2*t);
    const leadParts=new Map();
    for(const [p,q] of leads){
      const key=[keyOf(p),keyOf(q)].sort().join('|'),e=edges.get(key);
      if(!e||paired.has(key))return;
      leadParts.set(key,{e,p,q});
    }
    fitBend(leads,leadParts,p=>p[1],(y,side,p)=>{
      const x=27.625+(27.25-y)*.2;
      const t=smooth(Math.max(0,Math.min(1,(y-p[1]-1.1)/2)));
      // Keep the east rail clear of the Maria Luiza queue. The short
      // terminal is inferred .275 tiles west of the quantized endpoint
      // so its two cab directions coincide without a last-metre kink.
      const east=.23*smooth(Math.max(0,Math.min(1,(y-20.95)/2.25)));
      const west=.23+.17*smooth(Math.min(1,(27.25-y)/2));
      const start=p[0]===29?x-.40:p[0]+(p[1]-y)*2.5/12.75;
      return [start+(x+(side>0?-west:east)-start)*t-.1*smooth(Math.max(0,(y-25.25)/2)),y];
    },.23);
    // Redistribute the short quantized segments along the curve so
    // neither outside rail stretches a single step by more than 10%.
    const station=([x,y])=>y===30.5?30.45:y===30.75?30.68:y===28&&x===27.25?27.975:y===28.25?28.20:y;
    fitBend(chains,parts,station,(y,side)=>{
      const t=Math.max(0,Math.min(1,(y-27.25)/3.85));
      const x=27.625-3.125*smooth(t)-.55*t*(1-t)*(1-t);
      const v=Math.max(0,Math.min(1,(y-31.6)/3.15));
      const fade=Math.max(0,Math.min(1,(y-27.25)/1.6));
      const lead=side*(.23+.11*smooth(fade)-.11*smooth(Math.max(0,Math.min(1,y-31))));
      const widen=.05*smooth(Math.max(0,Math.min(1,y-33)));
      return [x-.1*(1-smooth(fade))+smooth(v)-lead-side*widen,y];
    },.34);
  }

  // Botev between the western turnout and the southern rail fan.
  // Seven staggered GTFS chords share one pair of through tracks.
  // Preserve the branch endpoints and the joins on the adjoining arcs.
  function botevTracks(){
    const links=[];
    for(const run of paired.values()){
      const {a,b}=run.e;
      if(Math.min(a[1],b[1])<28.75||Math.min(a[1],b[1])>30||
         Math.max(a[1],b[1])<39.25||Math.max(a[1],b[1])>39.75||
         Math.min(a[0],b[0])<6||Math.max(a[0],b[0])>6.5||run.bend)continue;
      const forward=a[1]<b[1];
      const ends=[-1,1].map(side=>[0,1].map(t=>trackPoint(run,forward?t:1-t,forward?side:-side)));
      links.push({run,forward,ends});
    }
    if(links.length!==7)return;
    for(const {run,forward,ends} of links){
      const bend=ends.map(([a,b],i)=>{
        const pts=[],cum=[0],side=i?1:-1;
        function add(x,y){
          if(pts.length)cum.push(cum.at(-1)+Math.hypot(x-pts.at(-1)[0],y-pts.at(-1)[1]));
          pts.push([x,y]);
        }
        // Keep both tracks inside the median and clear of outer queues.
        for(const [end,y,x,sign] of [[a,30.9,6.295,1],[b,37.5,6.36,-1]]){
          const n=turnoutSteps;
          for(let j=0;j<=n;j++){
            const t=sign>0?j/n:1-j/n,f=t*t*(3-2*t);
            add(end[0]+f*(x-side*.19-end[0]),end[1]+t*(y-end[1]));
          }
        }
        return {pts,cum,bedShift:-side*(.19-HALF_BED)/2};
      });
      run.botevMedian=true;
      Object.assign(run,{bend,from:forward?0:1,to:forward?1:0,pairedTrack:true});
    }
  }
  // TM55 at Macedonia Square. Fit both GTFS variants to the same
  // directional pair, retaining the joins to Praga and the east branch.
  function macedoniaSouth(){
    const base=[2.75,60],fork=[6,40.75],middle=[6.25,41],east=[6.25,40.75];
    const chains=[[base,middle,[8.25,40.25]],[base,fork,east,[8.25,40]]];
    const parts=new Map(),edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e]));
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e)return;
      parts.set(key,{p,q,e});
    }
    const join=(p,q,side)=>{
      const run=paired.get([keyOf(p),keyOf(q)].sort().join('|'));
      const forward=run.e.ka===keyOf(p);
      return trackPoint(run,forward?0:1,forward?side:-side);
    };
    // Place the extra quarter-tile link on the same curve as the
    // unsplit variant without stretching either outside rail.
    const station=p=>p===base?0:p===middle?19.52:p===fork?19.35:p===east?19.7:21.9;
    const ends=[-1,1].map(side=>[join(base,middle,side),join(chains[0][2],middle,-side)]);
    fitBend(chains,parts,station,(s,side)=>{
      const [a,b]=ends[side>0?1:0];
      const x=5.725+side*.19,y=42.9+side*.034;
      if(s<=17.35){
        const t=s/17.35;
        return [a[0]+t*(x-a[0]),a[1]+t*(y-a[1])];
      }
      const t=(s-17.35)/4.55,u=1-t;
      const r=2.09-side*.19;
      return [u*u*u*x+3*u*u*t*(x+.175*r)+3*u*t*t*(b[0]-r)+t*t*t*b[0],
              u*u*u*y+3*u*u*t*(y-r)+3*u*t*t*(b[1]+.17*r)+t*t*t*b[1]];
    },.19);
  }
  // Hristo Botev platform west of Women's Market. The two through
  // shapes and the short turn share the same directional tracks.
  function botevPlatform(){
    const a=[7.75,15.75],b=[9.25,16],c=[8.75,15.75],d=[12.75,16.75],end=[13.25,16.75];
    const e=[17,13],f=[16.25,13.25],g=[13,16.75];
    const chains=[[[0,13.75],a,b,d,end,[13.5,16.5],[16.5,13.25],e],
      [[0,13.5625],c,[10,16],d,[13.5,16.25],f,[16.75,13],e],
      [a,b,[12.25,16.75],g,end,f,[16.75,13.25],e],
      [c,b,[12.25,16.5],g,[13.25,16.5],f,[16.5,13],e]];
    const parts=new Map(),edges=new Map(sourceEdges().map(e=>[e.ka+'|'+e.kb,e]));
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=edges.get(key);
      if(!e||paired.has(key))return;
      parts.set(key,{p,q,e});
    }
    const leads=[[29.5,16],[29.5,15.75]].map(q=>paired.get([keyOf(e),keyOf(q)].sort().join('|')));
    if(leads.some(run=>!run||run.bend||run.e.ka!==keyOf(e)))return;
    for(const run of leads)(run.joins??=[])[0]={x:17,y:13.21,nx:0,ny:.36};
    const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    const station=([x,y])=>x<=13?x:x===13.25?(y===16.75?13.25:13.35):
      x===13.5?(y===16.5?13.6:13.65):x===16.25?17.85:x===16.5?18.16:x===16.75?18.41:18.66;
    fitBend(chains,parts,station,(s,side,p)=>{
      if(s<=11.5){
        const start=(p[1]-13.65625)*(1-smooth(s/2));
        const taper=smooth(s/2)*smooth((Math.abs(s-8.9)-.98)/1.15);
        return [s,13.65625+.24*s+start+side*.23*taper];
      }
      // Smooth the two quantized corners with quadratic transitions.
      const offset=side*(.23+.13*smooth((s-12)/4));
      const x=13+offset*.39,y=16.77625+offset*1.094;
      const blend=(a,b,c,t)=>a*(1-t)*(1-t)+2*b*t*(1-t)+c*t*t;
      const midX=15+offset*.52,midY=14.993+offset*.88;
      if(s<15.2){
        const t=(s-11.5)/3.7;
        return [blend(11.5,x,midX,t),blend(16.41625+side*.23,y,midY,t)];
      }
      const t=(s-15.2)/3.46;
      return [blend(midX,16.22+offset*.2,17,t),blend(midY,13.21+offset,13.21+offset,t)];
    },.23);
  }
  function runningTracks(){
    if(tracks)return tracks;
    paired=new Map();tracks=[];
    variantOrigins=new WeakMap();registeredRuns=new WeakSet();
    // Pirotska gets a shared fit below. Keep its long chords from
    // capturing shorter branches in the generic parallel-track pass.
    const candidates=sourceEdges().filter(e=>e.len>=6&&
      !(e.a[0]===12.5&&e.a[1]===0&&e.b[1]===27.75));
    for(const e of candidates){
      let mate=null,score=Infinity;
      for(const f of candidates){
        if(e===f||Math.abs(e.dx*f.dx+e.dy*f.dy)<.999)continue;
        const forward=e.dx*f.dx+e.dy*f.dy>0;
        const a=forward?f.a:f.b,b=forward?f.b:f.a;
        const d=Math.max(Math.hypot(a[0]-e.a[0],a[1]-e.a[1]),Math.hypot(b[0]-e.b[0],b[1]-e.b[1]));
        if(d>.55||d>=score)continue;
        const side=(p,q)=>(p[0]-q[0])*e.nx+(p[1]-q[1])*e.ny;
        const u=side(a,e.a),v=side(b,e.b);
        // A shared endpoint can represent a turnout. The other end
        // must still establish a distinct side and plausible track gap.
        const gap=Math.max(Math.abs(u),Math.abs(v));
        const shared=keyOf(a)===e.ka||keyOf(b)===e.kb;
        // San Stefano's two GTFS approaches converge at the bend
        // before separating toward the eastern board boundary.
        const east=p=>p[0]===GRID&&p[1]>32.8&&p[1]<33;
        const bend=p=>p[0]>=80.75&&p[0]<=81&&p[1]===32;
        const sanStefano=(east(a)&&east(e.a)&&bend(b)&&bend(e.b))||
          (east(b)&&east(e.b)&&bend(a)&&bend(e.a));
        if(!sanStefano&&(u*v<0||gap<.15||gap>.40||(!shared&&Math.min(Math.abs(u),Math.abs(v))<.15)))continue;
        mate={a,b,edge:f,sign:Math.sign(u+v),half:Math.max(.17,Math.abs(u+v)/4)};score=d;
      }
      if(!mate)continue;
      const run={e,mate};
      paired.set(e.ka+'|'+e.kb,run);
    }
    for(const [key,{e,mate}] of paired){
      const f=mate.edge;
      const reverse=paired.get(f.ka+'|'+f.kb);
      if(reverse?.mate.edge!==e)paired.delete(key);
      else mate.half=Math.max(mate.half,reverse.mate.half);
    }
    // When multiple services share one side of the alignment, retain
    // that rail and expand the less constrained side for passing room.
    for(const {e,mate} of paired.values()){
      const f=mate.edge;
      const count=q=>candidates.filter(o=>Math.abs(o.dx*q.dx+o.dy*q.dy)>.999&&
        StreetGeometry.distance(o,(q.a[0]+q.b[0])/2,(q.a[1]+q.b[1])/2)<.09).length;
      mate.bias=Math.sign(count(f)-count(e));
    }
    // Other services can start or end partway along the same corridor.
    // Project both ends onto the paired centreline, keeping source distance
    // and the original branch positions at either end of the run.
    const mains=[...paired.values()];
    for(const e of candidates){
      const key=e.ka+'|'+e.kb;
      if(paired.has(key))continue;
      let best=.41,variant;
      for(const main of mains){
        const f=main.e,dot=e.dx*f.dx+e.dy*f.dy;
        if(Math.abs(dot)<.999)continue;
        const start=trackPoint(main,0,0,true),end=trackPoint(main,1,0,true);
        const dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy);
        const project=p=>((p[0]-start[0])*dx+(p[1]-start[1])*dy)/len;
        const a=project(e.a),b=project(e.b);
        if(Math.min(a,b)<-.55||Math.max(a,b)>len+.55)continue;
        const lateral=p=>Math.abs((p[0]-start[0])*dy-(p[1]-start[1])*dx)/len;
        const error=Math.max(lateral(e.a),lateral(e.b));
        if(error>=best)continue;
        best=error;
        variant={e,main,a:a/len,b:b/len,sign:Math.sign(dot)};
        variantOrigins.set(variant,{edge:e,target:main,projection:Object.freeze({
          start:Object.freeze(start.slice()),end:Object.freeze(end.slice()),
          sourceA:Object.freeze(e.a.slice()),sourceB:Object.freeze(e.b.slice()),
          sourceKey:Object.freeze([e.ka,e.kb]),targetKey:Object.freeze([f.ka,f.kb]),
          a,b,len,dot,lateral:error,normalizedA:variant.a,normalizedB:variant.b,sign:variant.sign
        })});
      }
      if(variant)paired.set(key,variant);
    }
    platformBend();
    const joined=vitoshaEast();
    if(!joined)garibaldiBend();
    operaTracks();
    // The UASG southern lead has one shape and no parallel variant.
    // Infer both running rails about its centre, keeping the platform
    // and clipped turnback fixed. Match the complete source alignment.
    for(const e of sourceEdges()){
      const key=e.ka+'|'+e.kb;
      if(key!=='56250,81750|58802,96000'||paired.has(key))continue;
      const bend=[-1,1].map(side=>{
        const pts=[],cum=[0];
        // Leave the platform tangent intact for the trailing bogie.
        for(const [start,end] of [[.55,2.55],[e.len,e.len-2]]){
          const section=[];
          for(let i=0;i<=turnoutSteps;i++){
            const t=i/turnoutSteps,s=start+(end-start)*t;
            const offset=side*.18*t*t*(3-2*t);
            section.push([e.a[0]+s*e.dx+offset*e.nx,e.a[1]+s*e.dy+offset*e.ny]);
          }
          pts.push(...(start>end?section.reverse():section));
        }
        pts.unshift(e.a);
        for(let i=1;i<pts.length;i++)
          cum.push(cum.at(-1)+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
        return {pts,cum};
      });
      paired.set(key,{e,bend,from:0,to:1,pairedTrack:true});
    }
    palaceBend();
    marketTracks();
    throughRails();
    vitoshaTracks(joined);
    northVitoshaLead();
    vazrazhdaneTracks();
    pragaTracks();
    westTurn();
    macedoniaWest();
    // Two short parallel approaches continue south onto the same
    // pair of tracks. The staggered long variants share the join too.
    for(const run of paired.values()){
      const {a,b}=run.e;
      const end=a[1]===41.25?0:1,p=end?b:a;
      if(p[1]!==41.25||(p[0]!==6&&p[0]!==6.25))continue;
      (run.joins??=[])[end]={x:6.045,y:41.25,nx:.21,ny:.032};
    }
    for(const run of paired.values())if(run.lead)approachBend(run);
    botevTracks();
    macedoniaSouth();
    botevPlatform();
    // Two Botev approaches meet the same median. Share their running
    // rails through the Pirotska straight, tapering at the board edge.
    const north=[12.5,0],south=[6.25,29];
    const chains=[6.25,6.5].map(x=>[north,[x,27.75],south]);
    chains.push([[8.75,15.25],[6.25,26.75],[6,28.75]]);
    const parts=new Map();
    for(const chain of chains)for(let i=1;i<chain.length;i++){
      const p=chain[i-1],q=chain[i],key=[keyOf(p),keyOf(q)].sort().join('|');
      const e=sourceEdges().find(e=>e.ka+'|'+e.kb===key);
      if(e)parts.set(key,{p,q,e});
    }
    if(parts.size===6)fitBend(chains,parts,p=>p[1],(y,side,p,q)=>{
      const spur=q[1]===26.75||q[1]===28.75;
      const t=Math.min(1,y/2,(29-y)/2);
      const x=y<27.75?12.5-6.125*y/27.75:6.375-.1*(y-27.75);
      const rail=x-side*.21*t*t*(3-2*t);
      if(!spur)return [rail,y];
      const u=Math.min(1,(y-15.25)/1.8,(28.75-y)/1.8);
      return [(y<20?8.75:6)+(rail-(y<20?8.75:6))*u*u*(3-2*u),y];
    },.21);
    const raw=[];
    for(const e of sourceEdges()){
      const run=paired.get(e.ka+'|'+e.kb);
      if(!run){raw.push([e.a,e.b]);continue;}
      if(run.bend){
        if(!run.from||!run.to)for(const {pts,bedShift} of run.bend){
          for(let j=1;j<pts.length;j++)raw.push([pts[j-1],pts[j],run.pairedTrack,bedShift]);
        }
        continue;
      }
      if(run.approach){
        for(const side of [-1,1]){
          let a=trackPoint(run,0,side);
          for(let i=1;i<=turnoutSteps*2;i++){
            const b=trackPoint(run,i/(turnoutSteps*2),side);
            raw.push([a,b]);a=b;
          }
        }
        continue;
      }
      // Include both turnout paths. The two sources share the same
      // central rails, so only draw their common section once.
      const taper=turnoutFraction(run);
      for(const side of [-1,1]){
        for(const end of [0,1]){
          let a=trackPoint(run,end,side);
          for(let i=1;i<=turnoutSteps;i++){
            const t=taper*i/turnoutSteps;
            const b=trackPoint(run,end?1-t:t,side);
            raw.push([a,b]);a=b;
          }
        }
        if(!run.main&&side===-run.mate.sign){
          const a=trackPoint(run,taper,side),b=trackPoint(run,1-taper,side);
          raw.push([a,b,true]);
        }else if(run.main){
          const main=run.main,limit=turnoutFraction(main);
          for(const t of [taper,1-taper]){
            const s=run.a+(run.b-run.a)*t;
            if(s<limit||s>1-limit)raw.push([trackPoint(run,t,side),
              trackPoint(main,Math.max(limit,Math.min(1-limit,s)),side*run.sign)]);
          }
        }
      }
    }
    tracks=build(raw,true);
    for(const run of paired.values())registeredRuns.add(run);
    return tracks;
  }
  function trackPoint(run,t,side,straight=false){
    if(run.bend){
      const {pts,cum}=run.bend[side*(run.to-run.from)>0?1:0];
      const s=(run.from+(run.to-run.from)*t)*cum.at(-1);
      let i=0,j=cum.length-1;
      while(i+1<j){
        const m=(i+j)>>1;
        if(cum[m]<=s)i=m;else j=m;
      }
      const f=(s-cum[i])/(cum[j]-cum[i]);
      return [pts[i][0]+f*(pts[j][0]-pts[i][0]),pts[i][1]+f*(pts[j][1]-pts[i][1])];
    }
    if(run.approach){
      const {e,joins}=run,f=t*t*(3-2*t);
      const endpoint=(p,j)=>j?[j.x+side*j.nx,j.y+side*j.ny]:p;
      const a=endpoint(e.a,joins[0]),b=endpoint(e.b,joins[1]);
      return [0,1].map(i=>e.a[i]+(e.b[i]-e.a[i])*t+
        (a[i]-e.a[i])*(1-f)+(b[i]-e.b[i])*f);
    }
    const end=t<.5?0:1,join=!straight&&run.joins?.[end];
    if(join&&(join.side==null||join.side===side)){
      const f=Math.min(1,Math.min(t,1-t)/turnoutFraction(run));
      const weight=1-f*f*(3-2*f);
      const p=end?run.e.b:run.e.a,[x,y]=trackPoint(run,t,side,true);
      // Interpolate the offset from the original endpoint to the
      // shared rail, preserving the along-track motion through the join.
      const ax=run.e.a[0]+t*(run.e.b[0]-run.e.a[0]);
      const ay=run.e.a[1]+t*(run.e.b[1]-run.e.a[1]);
      return [x+weight*(ax-x+join.x+side*join.nx-p[0]),
              y+weight*(ay-y+join.y+side*join.ny-p[1])];
    }
    const {e,mate}=run;
    const x=e.a[0]+t*(e.b[0]-e.a[0]),y=e.a[1]+t*(e.b[1]-e.a[1]);
    if(run.main){
      const s=run.a+t*(run.b-run.a);
      const target=trackPoint(run.main,s,side*run.sign,true);
      const u=Math.min(1,Math.min(t,1-t)/turnoutFraction(run));
      const blend=straight?1:u*u*(3-2*u);
      return [x+blend*(target[0]-x),y+blend*(target[1]-y)];
    }
    const vx=mate.a[0]+t*(mate.b[0]-mate.a[0])-x;
    const vy=mate.a[1]+t*(mate.b[1]-mate.a[1])-y;
    const f=mate.edge,sign=e.dx*f.dx+e.dy*f.dy>0?1:-1;
    const nx=e.nx+sign*f.nx,ny=e.ny+sign*f.ny,n=Math.hypot(nx,ny);
    const u=Math.min(1,Math.min(t,1-t)/turnoutFraction(run));
    const blend=straight?1:u*u*(3-2*u);
    const halfGap=Math.abs(vx*nx+vy*ny)/(2*n);
    // Preserve along-track distance at platforms even when paired endpoints are staggered.
    const offset=((vx*nx+vy*ny)/(2*n)+side*mate.half-mate.bias*mate.sign*(mate.half-halfGap))/n;
    return [x+blend*offset*nx,y+blend*offset*ny];
  }
  // Enclose the actual trackPoint centre over a bounded normalized interval.
  // This is geometry only: no heading/body, arrival, occupancy or admission proof.
  // The run must be one of the currently built registered source runs.
  function trackBounds(run,lo,hi,side,straight=false){
    const unknown=reason=>Object.freeze({complete:false,reason,revision:"rail-bounds-1",center:null,branches:Object.freeze([])});
    if(!run||!registeredRuns.has(run)||!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>1||hi<lo||hi-lo>.25||
       ![1,-1].includes(side)||typeof straight!=="boolean")return unknown("invalid-input");
    const dv=new DataView(new ArrayBuffer(8)),finite=Number.isFinite;
    const adjacent=(x,d)=>{if(!finite(x))throw Error("nonfinite interval");if(x===0)return d*Number.MIN_VALUE;
      dv.setFloat64(0,x);let b=dv.getBigUint64(0);b+=(x>0)===(d>0)?1n:-1n;dv.setBigUint64(0,b);let y=dv.getFloat64(0);if(!finite(y))throw Error("interval overflow");return y;};
    const I=x=>{if(!finite(x))throw Error("bad scalar");return [x,x];},J=(l,h)=>{if(!finite(l)||!finite(h)||h<l)throw Error("bad interval");return [l,h];};
    const O=(l,h)=>J(adjacent(l,-1),adjacent(h,1)),a=(x,y)=>O(x[0]+y[0],x[1]+y[1]),m=(x,y)=>{const p=[x[0]*y[0],x[0]*y[1],x[1]*y[0],x[1]*y[1]];return O(Math.min(...p),Math.max(...p));};
    const v=(x,y)=>O(x[0]-y[1],x[1]-y[0]),div=(x,y)=>{if(y[0]<=0&&y[1]>=0)throw Error("zero divisor");const p=[x[0]/y[0],x[0]/y[1],x[1]/y[0],x[1]/y[1]];return O(Math.min(...p),Math.max(...p));};
    const mi=(x,y)=>J(Math.min(x[0],y[0]),Math.min(x[1],y[1])),abs=x=>J(x[0]<=0&&x[1]>=0?0:Math.min(Math.abs(x[0]),Math.abs(x[1])),Math.max(Math.abs(x[0]),Math.abs(x[1])));
    const h=(x,y)=>J(Math.min(x[0],y[0]),Math.max(x[1],y[1])),H=(x,y)=>x?[h(x[0],y[0]),h(x[1],y[1])]:y;
    const one=I(1),smooth=t=>m(m(t,t),v(I(3),m(I(2),t))),lin=(p,q,t)=>a(I(p),m(v(I(q),I(p)),t));
    const affine=(p,q,t)=>[0,1].map(i=>lin(p[i],q[i],t));
    const branches=new Set();let visits=0;
    const counted=k=>branches.add(k);
    const railRun=(run,t,side,straight=false,depth=0,parent=null)=>{
      if(!run||depth>8||++visits>64||![1,-1].includes(side))throw Error("recursion-bound");
      const tol=64*Number.EPSILON*Math.max(1,Math.abs(t[0]),Math.abs(t[1]));
      if(t[0]<-tol||t[1]>1+tol){
        const p=parent&&variantProjection(parent);
        if(!p||parent.main!==run||!straight||run.bend||run.approach||run.main||!run.mate||
           t[0]<Math.min(p.normalizedA,p.normalizedB)-tol||t[1]>Math.max(p.normalizedA,p.normalizedB)+tol)
          throw Error("parameter-domain");
        counted("paired-main-extension");
      }
      const e=run.e;
      if(run.bend){
        counted("bend");const r=run.bend[side*(run.to-run.from)>0?1:0],{pts,cum}=r;
        if(!Array.isArray(cum)||cum.length<2||cum.length>4096||pts.length!==cum.length||cum.some((x,i)=>!finite(x)||(i>0&&x<=cum[i-1])))throw Error("bend knots");
        const s=m(a(I(run.from),m(v(I(run.to),I(run.from)),t)),I(cum.at(-1)));
        const knotTol=64*Number.EPSILON*Math.max(1,Math.abs(cum[0]),Math.abs(cum.at(-1)));
        if(s[0]<cum[0]-knotTol||s[1]>cum.at(-1)+knotTol)throw Error("bend-domain");
        let b=null;for(let i=0;i<cum.length-1;i++){
          const lo=i===0?s[0]:Math.max(s[0],cum[i]),hi=i===cum.length-2?s[1]:Math.min(s[1],cum[i+1]);if(hi<lo)continue;
          const f=div(v(J(lo,hi),I(cum[i])),v(I(cum[i+1]),I(cum[i])));b=H(b,affine(pts[i],pts[i+1],f));
        }
        if(!b)throw Error("bend interval");return b;
      }
      const raw=affine(e.a,e.b,t);
      if(run.approach){
        counted("approach");const f=smooth(t),ep=(p,j,i)=>j?a(I(i===0?j.x:j.y),m(I(side),I(i===0?j.nx:j.ny))):I(p[i]);
        return raw.map((q,i)=>a(a(q,m(v(ep(e.a,run.joins[0],i),I(e.a[i])),v(one,f))),m(v(ep(e.b,run.joins[1],i),I(e.b[i])),f)));
      }
      const frac=turnoutFraction(run);
      if(!finite(frac)||frac<=0)throw Error("turnout fraction");
      const taper=z=>mi(one,div(mi(z,v(one,z)),I(frac)));
      function core(z,end){
        const join=!straight&&run.joins?.[end],r=affine(e.a,e.b,z);
        if(join&&(join.side==null||join.side===side)){
          counted("join");const w=v(one,smooth(taper(z))),p=end?e.b:e.a,b=railRun(run,z,side,true,depth+1);
          return b.map((q,i)=>a(q,m(w,v(a(a(v(r[i],q),I(i===0?join.x:join.y)),m(I(side),I(i===0?join.nx:join.ny))),I(p[i])))));
        }
        const blend=straight?one:smooth(taper(z));
        if(run.main){
          counted("main");const s=a(I(run.a),m(z,v(I(run.b),I(run.a)))),target=railRun(run.main,s,side*run.sign,true,depth+1,run);
          return r.map((q,i)=>a(q,m(blend,v(target[i],q))));
        }
        counted("paired");const mate=run.mate,f=mate.edge,sign=e.dx*f.dx+e.dy*f.dy>0?1:-1,nx=e.nx+sign*f.nx,ny=e.ny+sign*f.ny,n=Math.hypot(nx,ny);
        if(!finite(n)||n<=0)throw Error("paired normal");
        const other=affine(mate.a,mate.b,z),D=a(m(v(other[0],r[0]),I(nx)),m(v(other[1],r[1]),I(ny))),den=I(2*n);
        const middle=div(D,den),gap=div(abs(D),den),offset=div(v(a(middle,m(I(side),I(mate.half))),m(I(mate.bias*mate.sign),v(I(mate.half),gap))),I(n));
        return r.map((q,i)=>a(q,m(m(blend,offset),I(i===0?nx:ny))));
      }
      if(t[0]<.5&&t[1]>=.5)return H(core(J(t[0],.5),0),core(J(.5,t[1]),1));
      return core(t,t[0]<.5?0:1);
    };

    try{
      const b=railRun(run,J(lo,hi),side,straight);
      return Object.freeze({complete:true,reason:null,revision:"rail-bounds-1",
        center:Object.freeze([b[0][0],b[1][0],b[0][1],b[1][1]]),branches:Object.freeze([...branches].sort())});
    }catch(err){
      // A malformed or unsupported geometry must never imply clearance.
      return unknown(typeof err?.message==="string"&&err.message.length<=64?err.message:"unsupported-geometry");
    }
  }
  // Only the interior of a paired straight has a constant tangent.
  // Exclude fitted bends and branch joins that can steer either bogie.
  function straightMargin(run,t){
    if(run.bend||run.approach||run.main||!run.mate)return 0;
    return Math.max(0,Math.min(t,1-t)-turnoutFraction(run));
  }
  // The fitted target may later change shape. Keep the original route
  // projection evidence separate from mutable current track geometry.
  function variantProjection(run){
    const record=variantOrigins.get(run);
    if(!record||run.e!==record.edge||run.main!==record.target)return null;
    const p=record.projection;
    if(run.a!==p.normalizedA||run.b!==p.normalizedB||run.sign!==p.sign||
       run.e.ka!==p.sourceKey[0]||run.e.kb!==p.sourceKey[1]||
       run.main.e.ka!==p.targetKey[0]||run.main.e.kb!==p.targetKey[1])return null;
    return p;
  }
  function runningSegment(a,b){
    runningTracks();
    const ka=keyOf(a),kb=keyOf(b),forward=ka<kb;
    const run=paired.get(forward?ka+'|'+kb:kb+'|'+ka);
    return run?{run,forward}:null;
  }
  // Static bounds tree shared by walking, platform placement and live
  // matching. Preserve source order on exact ties at a branch.
  let root;
  function branch(rows){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const {e} of rows){
      x0=Math.min(x0,e.a[0],e.b[0]);y0=Math.min(y0,e.a[1],e.b[1]);
      x1=Math.max(x1,e.a[0],e.b[0]);y1=Math.max(y1,e.a[1],e.b[1]);
    }
    const node={x0,y0,x1,y1};
    if(rows.length<=8){node.rows=rows;return node;}
    const axis=x1-x0>y1-y0?0:1,mid=rows.length>>1;
    rows.sort(({e:a},{e:b})=>(a.a[axis]+a.b[axis])-(b.a[axis]+b.b[axis]));
    node.left=branch(rows.slice(0,mid));node.right=branch(rows.slice(mid));
    return node;
  }
  // Exact lane/track intersections. The running-track tree includes
  // both directions of paired rail and the fitted chords around curves.
  function crossings(x,y,dx,dy,len){
    if(!root)root=branch(runningTracks().map((e,i)=>({e,i})));
    const endX=x+dx*len,endY=y+dy*len;
    const x0=Math.min(x,endX),x1=Math.max(x,endX),y0=Math.min(y,endY),y1=Math.max(y,endY);
    const hits=[];
    function visit(node){
      if(node.x0>x1||node.x1<x0||node.y0>y1||node.y1<y0)return;
      if(!node.rows){visit(node.left);visit(node.right);return;}
      for(const {e} of node.rows){
        const cross=dx*e.dy-dy*e.dx;
        if(Math.abs(cross)<1e-8)continue;
        const ax=e.a[0]-x,ay=e.a[1]-y;
        const at=(ax*e.dy-ay*e.dx)/cross,rail=(ax*dy-ay*dx)/cross;
        if(at>=0&&at<=len&&rail>=0&&rail<=e.len)hits.push({at,sine:Math.abs(cross)});
      }
    }
    visit(root);
    return hits.sort((a,b)=>a.at-b.at);
  }
  function nearest(x,y){
    if(!root)root=branch(runningTracks().map((e,i)=>({e,i})));
    let best=null,dist=Infinity,index=Infinity;
    function bound(n){
      const dx=Math.max(n.x0-x,0,x-n.x1),dy=Math.max(n.y0-y,0,y-n.y1);
      return dx*dx+dy*dy;
    }
    function visit(n){
      if(!n.rows){
        let a=n.left,b=n.right,da=bound(a),db=bound(b);
        if(da>db){a=n.right;b=n.left;const tmp=da;da=db;db=tmp;}
        if(da<=dist*dist+1e-10)visit(a);
        if(db<=dist*dist+1e-10)visit(b);
        return;
      }
      for(const {e,i} of n.rows){
        const t=Math.max(0,Math.min(e.len,(x-e.a[0])*e.dx+(y-e.a[1])*e.dy));
        const px=e.a[0]+t*e.dx,py=e.a[1]+t*e.dy,d=Math.hypot(x-px,y-py);
        if(d<dist||(d===dist&&i<index)){
          dist=d;index=i;
          best={x:px,y:py,d,ux:e.dx,uy:e.dy,side:((x-px)*e.nx+(y-py)*e.ny)<0?-1:1};
        }
      }
    }
    visit(root);
    return best;
  }
  return {build,edges:runningTracks,runningSegment,trackPoint,straightMargin,variantProjection,trackBounds,nearest,crossings,HALF_BED,GAUGE,RAIL};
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
  function roadClear(kind,x,y,angle,customRoad=null){
    const q=size(kind),ux=Math.cos(angle),uy=Math.sin(angle);
    for(const a of [-q.l*.92,0,q.l*.92])for(const b of [-q.w*.92,0,q.w*.92]){
      const px=x+ux*a-uy*b,py=y+uy*a+ux*b;
      if(px<0||py<0||px>GRID||py>GRID)continue;
      if(StreetGeometry.carriageway(px,py,.008))continue;
      if(!customRoad||!customRoad(px,py))return false;
    }
    return true;
  }
  function vehicleFootprintsOverlap(kindA,a,kindB,b,pad=.006){
    if(!!a.underground!==!!b.underground)return false;
    return boxesOverlap(size(kindA),a,size(kindB),b,pad);
  }
  // Project onto both local axes of each rectangle. Keep the original
  // dot products even for a box's own axes so grazing ties are stable.
  function orientedOverlap(a,al,aw,ap,b,bl,bw,bp,pad){
    const ax=Math.cos(a.ang),ay=Math.sin(a.ang),bx=Math.cos(b.ang),by=Math.sin(b.ang);
    const dx=b.x-a.x,dy=b.y-a.y;
    const aa=ax*ax+ay*ay,bb=bx*bx+by*by;
    const dot=Math.abs(ax*bx+ay*by),cross=Math.abs(ax*by-ay*bx);
    if(Math.abs(dx*ax+dy*ay)>(al*aa+ap)+(bl*dot+bw*cross+bp)+pad)return false;
    if(Math.abs(dy*ax-dx*ay)>(aw*aa+ap)+(bl*cross+bw*dot+bp)+pad)return false;
    if(Math.abs(dx*bx+dy*by)>(al*dot+aw*cross+ap)+(bl*bb+bp)+pad)return false;
    if(Math.abs(dy*bx-dx*by)>(al*cross+aw*dot+ap)+(bw*bb+bp)+pad)return false;
    return true;
  }
  function boxesOverlap(A,a,B,b,pad=0){
    return orientedOverlap(a,A.l,A.w,0,b,B.l,B.w,0,pad);
  }
  function clearanceOverlap(a,A,b,B){
    return orientedOverlap(a,A.halfLength,A.halfWidth,A.pad,b,B.halfLength,B.halfWidth,B.pad,0);
  }
  return {size,contains,intersectsDisc,roadClear,boxesOverlap,clearanceOverlap,vehicleFootprintsOverlap};
})();
