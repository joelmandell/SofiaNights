'use strict';
/* ============================================================
   SofiaNights · the tram network
   The lines are the real ones: TRAM_ROUTES in tramroutes.js is generated
   from the Sofia GTFS feed, so route 5 really does run Knyazhevo to the
   court house and the sign on the platform says so in Bulgarian.

   A tram follows its own polyline at a fixed speed, both directions, and
   stops for a while at every platform. When the live feed is up
   (js/live.js) the real vehicles replace the simulated ones and the game
   shows where the trams actually are.
   ============================================================ */

const Trams = (() => {
  const SPEED = .42;        // tiles a second: about 38 km/h, which is a tram
  const DWELL = 9;          // seconds at a platform
  const SPACING = 26;       // tiles between trams on one direction of a line
  const MAX_PER_DIR = 3;

  /* the feed's own polylines, before anything is cut to the city */
  const raw = TRAM_ROUTES.map(r => ({ num: r.num, id: r.id, color: r.color, name: r.name,
                                      paths: r.paths, stops: r.stops }));
  const routes = [];

  /* Liang-Barsky: the stretch of one segment inside the square, or null */
  function clipSeg(ax, ay, bx, by, lo, hi) {
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    const p = [-dx, dx, -dy, dy], q = [ax - lo, hi - ax, ay - lo, hi - ay];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return null; continue; }
      const r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
      else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [t0, t1];
  }

  /* the part of a line that runs through the city the player has: a tram is
     only worth watching where there are streets under it, so the line is cut
     at the edge of the built board instead of crossing empty grass to
     Knyazhevo and back */
  function clipPath(pts,lo,hi) {
    // Preserve all disconnected in-board runs, not just the first one.
    if(lo===0) return StreetGeometry.runs(pts,hi);
    const shifted=pts.map(p=>[p[0]-lo,p[1]-lo]);
    return StreetGeometry.runs(shifted,hi-lo).map(run=>run.map(p=>[p[0]+lo,p[1]+lo]));
  }

  function withLength(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    const tracks=typeof RailGeometry!=='undefined'&&RailGeometry.runningSegment?
      pts.slice(1).map((b,i)=>RailGeometry.runningSegment(pts[i],b)):null;
    // Macedonia Square: both GTFS terminal variants share the switch
    // at (3.25,42.5). The parallel leads separate farther east and north.
    const tip=([x,y])=>x===0&&(y===44.507||y===44.72);
    const terminal=pts.some(([x,y])=>x===3.25&&y===42.5)?
      (tip(pts[0])?1:tip(pts.at(-1))?-1:0):0;
    const northTurn=terminal&&pts.some(([x,y])=>x===5.75&&y===40.25);
    // The short Botev service changes cabs between the two through
    // routes. Reserve the shared section and cab overhang until the
    // directional tracks separate before Women's Market.
    const fork=pts.findIndex(([x,y])=>x===17&&y===13);
    let botev=null;
    if(fork>0&&fork<pts.length-1){
      const sign=pts[fork+1][0]>17?1:-1;
      const west=sign>0?pts[0]:pts.at(-1);
      const short=west[0]===7.75||west[0]===8.75;
      const origin=cum[fork];
      const span=sign>0?origin:cum.at(-1)-origin;
      if((short||west[0]===0)&&pts.some(([x,y])=>x===9.25&&y===16||x===10&&y===16))
        botev={sign,origin,low:short?-span:5.6-span,high:-6.6,short};
    }
    // Western Botev turnout. Measure from the common median at y=30
    // along the seven directional chords. The short services change
    // cabs inside the switch and need an exclusive path back out.
    let western=null;
    const chord=tracks?.findIndex(t=>t?.run.botevMedian);
    if(chord>=0){
      const [x,y]=pts[chord],[u,v]=pts[chord+1];
      const sign=v>y?1:-1,origin=cum[chord]+(30-y)/(v-y)*(cum[chord+1]-cum[chord]);
      const span=sign>0?origin:cum.at(-1)-origin;
      const through=x===6&&u===6,short=span<3;
      western={sign,origin,exclusive:short||through,single:through,high:1.08,low:short?-span-.1:through?-3.8:span>25?-5:-2.35};
    }
    // Five shapes share a tight bend into the western boundary.
    // The reversing cab sweeps the inbound track until both bogies
    // are on the straight. Keep the reservation through the cab change.
    const westEnd=pts.at(-1)[0]===0&&pts.at(-1)[1]===25.75&&pts.at(-2)?.[1]===27.5?
      {origin:cum.at(-1),sign:1,low:-4.65,high:.1,short:true}:
      pts[0][0]===0&&pts[0][1]===26&&pts[1]?.[0]===.75&&pts[1]?.[1]===27.75?
        {origin:0,sign:-1,low:-4.65,high:.1,short:true}:null;
    // The clipped southwestern lead has three nearby tips which share
    // a tapered pair of rails. The measured opposing-body envelope over
    // all seven fitted shape variants ends at 3.24 tiles from the tip.
    // Keep this turnback exclusive through the cab change with margin.
    const southTip=(p,q)=>p[1]===96&&p[0]>=1.8&&p[0]<=2.3&&
      (q[0]===7&&q[1]===89||q[0]===7.25&&q[1]===89.25);
    const southEnd=southTip(pts[0],pts[1])?
      {origin:0,sign:-1,low:-3.30,high:.1,short:true}:
      southTip(pts.at(-1),pts.at(-2))?
      {origin:cum.at(-1),sign:1,low:-3.30,high:.1,short:true}:null;
    // Keep departures referenced to the original Botev switch. The
    // northern extension changes trip distance, not initial city slots.
    const northern=pts.findIndex(([x,y])=>x===12.5&&y===0);
    const northStart=northern===0?cum[1]:0;
    const northEnd=northern===pts.length-1?cum.at(-2):cum.at(-1);
    // Two separate crossings on Botev. The centre-to-centre distances
    // are measured along each shape, including the cab overhang at the
    // curves. Keep the paired straight between the crossings available.
    let vazrazhdane=null;
    if(northern>=0){
      const sign=northern===0?1:-1;
      const span=northern===0?cum[1]:cum.at(-1)-cum.at(-2);
      const origin=cum[northern]+sign*15.8*span/27.75;
      botev={sign,origin,low:-3.8,high:3.85,arm:'pirotska'};
      vazrazhdane={sign,origin,low:7.45,high:10.65,arm:'through'};
    }
    // Both short approaches reverse inside Pirotska. Hold the block
    // across the cab change until the rear clears the opposing track.
    if(pts[0][0]===8.75&&pts[0][1]===15.25&&pts[1][0]===9.25&&pts[1][1]===14.75){
      botev={sign:1,origin:cum[2],low:-cum[2]-.1,high:4.25,short:true};
      if(pts[2]?.[0]===8.75&&pts[2][1]===15.25&&pts[3]?.[0]===6.75&&pts[3][1]===24.25)
        vazrazhdane={origin:cum[2],sign:1,low:7.85,high:10.7,arm:'turn'};
      // The short straight service also crosses the turnout before
      // joining the single Botev lead. Keep the two reservations separate.
      else if(pts[3]?.[0]===6.25&&pts[3][1]===26.75)
        vazrazhdane={origin:cum[2],sign:1,low:7.85,high:11.2,arm:'through'};
    }
    const pirotska=pts.findIndex(([x,y])=>x===9&&y===16.5);
    if(pirotska>0&&pts[pirotska+1]?.[1]===15){
      botev={sign:1,origin:cum[pirotska],low:-3.25,high:3.1,short:true};
      vazrazhdane={origin:cum[pirotska],sign:1,low:-10,high:-7,arm:'turn'};
    }
    // San Stefano. Both directions converge before the right-angle
    // bend. Hold the opposite approach until the trailing cab clears.
    const corner=pts.findIndex(([x,y])=>x===80.5&&y===31.5);
    const eastern=corner>0&&corner<pts.length-1&&pts.some(([x,y])=>x===96&&y>32.8&&y<33)?
      {origin:cum[corner],sign:pts[0][0]===96?-1:1,low:-3.5,high:4.7}:null;
    // At the eastern clipping edge both tracks taper into a cab change.
    // The reversing coach sweeps the inbound rail for just over 3 tiles.
    // Keep this separate from San Stefano so the paired straight stays open.
    const eastEnd=eastern?{origin:eastern.sign>0?cum.at(-1):0,sign:eastern.sign,low:-3.25,high:.1,short:true}:null;
    // The north bend converges again after a stretch of paired
    // tracks. Reserve it separately so opposing trams can pass
    // between this curve and San Stefano.
    const northEast=eastern?{...eastern,low:-14.1,high:-5.8}:null;
    // Macedonia Square. Through services cross the western turnout
    // on three distinct movements, each with reciprocal running tracks.
    let square=null,northBend=null;
    if(!terminal){
      const north=pts.findIndex(([x,y])=>x>=6.25&&x<=6.5&&y>=39.25&&y<=39.75);
      const south=pts.findIndex(([x,y])=>x>=6&&x<=6.25&&y>=40.75&&y<=41.25);
      const east=pts.findIndex(([x,y])=>x>=8.25&&x<=8.75&&y>=40&&y<=40.25);
      if(north>=0&&south>=0){
        const sign=Math.sign(south-north);
        const a=cum[north]-sign*2.25,b=cum[south]+sign*1.2;
        square={arm:'through',low:Math.min(a,b),high:Math.max(a,b)};
      }
      else if(east>=0&&(north>=0||south>=0)){
        const n=Math.max(north,south),sign=Math.sign(east-n);
        // The southern chord cuts diagonally across the outgoing
        // northern cab. Hold its westbound queue on the common straight.
        // Opposing cabs on the northern bend overlap to x=8.42.
        // Keep this longer directional block independent of the switch
        // so an unrelated movement can clear the square.
        if(north>=0)northBend={origin:cum[east],sign,low:-5.65,high:-.2};
        const eastLimit=north>=0?7.95:8.55;
        const a=cum[n]-sign*(north>=0?2.75:1.25),b=cum[east]-sign*(pts[east][0]-eastLimit);
        square={arm:north>=0?'north':'south',low:Math.min(a,b),high:Math.max(a,b)};
      }
    }
    // Central Market Hall. Both variants share the platform but only
    // the outer branch continues around the single-track eastern curve.
    const marketIndex=pts.findIndex(([x,y])=>x===33&&(y===17||y===16.75));
    let market=null;
    if(marketIndex>0&&marketIndex+1<pts.length){
      const sign=pts[marketIndex+1][0]>33?1:-1;
      const next=pts[marketIndex+sign];
      if(next[0]===39.75&&next[1]===20||next[0]===38.75&&next[1]===19.25)
        market={origin:cum[marketIndex],sign,low:2.55,high:next[0]===39.75?9.4:21.5};
    }
    // The two branches rejoin east of the market. A service returning
    // on its original shape meets the other branch at the merge. Protect
    // that short section independently of the market platform.
    const southBranch=market&&pts[marketIndex+market.sign][0]===39.75;
    const merge=market&&{origin:market.origin,sign:market.sign,low:southBranch?15.6:16.5,
      high:21.5,dir:southBranch?-market.sign:market.sign};
    // Returning services also meet where the two market branches
    // converge. Keep their claims separate from outbound traffic.
    const returnMerge=merge&&{...merge,dir:-merge.dir};
    // The short UASG working reverses inside the southern taper.
    // Through services also need clearance until both tracks separate.
    // The southern taper reaches full spacing at 2.55 tiles. Opposing
    // bogie sweeps overlap to 2.62. Keep a buffer to 2.85 while
    // preserving the northern stop line upstream of the bus crossing.
    const uasgTip=pts.findIndex(([x,y])=>x===56.25&&y===81.75);
    const uasg=uasgTip>0&&pts[uasgTip-1][1]===96?
      {origin:cum[uasgTip],sign:-1,low:-8.5,high:2.85}:
      pts.at(-1)[0]===56&&pts.at(-1)[1]===82&&pts.at(-2)?.[1]===81.5?
      {origin:cum.at(-1),sign:1,low:-8.5,high:.1,short:true}:null;
    // The north-south terminal lead intersects the east-west routes
    // near (30,16). Keep the terminal lead exclusive through the cab
    // change and protect both parallel east-west running tracks.
    const northIndex=pts.findIndex(([x,y])=>x===29.5&&(y===16||y===15.75));
    let northCrossing=null;
    if(northIndex>0&&northIndex<pts.length-1){
      const sign=pts[northIndex+1][0]>29.5?1:-1;
      if(pts[northIndex+sign][0]===33&&pts[northIndex-sign][0]===17)
        northCrossing={origin:cum[northIndex],sign,low:-1.35,high:1.75,arm:'east-west'};
    }
    const tipNorth=pts.at(-1),approachNorth=pts.at(-2);
    if(tipNorth[0]===30.25&&tipNorth[1]===14.5&&approachNorth?.[0]===27.75&&approachNorth[1]===27.25)
      // Include the rear of a southbound coach dwelling at the platform.
      northCrossing={origin:cum.at(-1),sign:1,low:-3.65,high:.1,short:true};
    // The TM25 curve crosses the westbound track, then rejoins
    // beside eastbound traffic on its return. Separate the two
    // opposing pairs so through trams can still pass each other.
    const curve=pts.findIndex(([x,y])=>x===18.25&&y===39);
    const straight=pts.findIndex(([x,y])=>(x===19||x===19.25)&&y===38.75);
    let loopCrossing=null;
    if(curve>0&&pts[curve+1]?.[0]===18.5)
      loopCrossing={origin:cum[curve],sign:1,arm:'curve',offset:0};
    else if(straight>0&&pts[straight+1])
      loopCrossing={origin:cum[straight],sign:Math.sign(pts[straight+1][0]-pts[straight][0]),arm:'straight',offset:pts[straight][0]-18.25};
    // Opposite cabs use the same fitted TM25 curve through its clipped
    // terminal. Keep its actual opposing body envelope exclusive, separately
    // from the two existing curve/through crossings. The last conflicting
    // centre is 2.7435 tiles before the curve origin with .025 body padding.
    const loopCurveEnd=loopCrossing?.arm==='curve'?
      {origin:loopCrossing.origin,sign:loopCrossing.sign,low:-2.85,
       high:cum.at(-1)-loopCrossing.origin+.1,short:true}:null;
    return { pts, cum, tracks, loopCrossing, loopCurveEnd, westEnd, eastEnd, southEnd, uasg, vazrazhdane, northStart, northEnd, merge, returnMerge, market, northBend, square, eastern, northEast, northCrossing, terminal, northTurn, botev, western, block:vitoshaBlock(pts,cum), len: cum[cum.length - 1] };
  }

  let cityLo = null, cityHi = null;
  // GTFS markers identify platforms, not the centre of a long coach.
  // Keep the marker alongside the body while clearing transverse roads.
  function berth(path,s){
    if(typeof StreetGeometry==='undefined'||typeof VehicleGeometry==='undefined')return s;
    const dim=VehicleGeometry.size('tram'),p=pointAt(path,s);
    const roads=[...StreetGeometry.nearby(p.x-2,p.y-2,p.x+2,p.y+2)].filter(e=>
      StreetGeometry.motorRoad(e.r)&&Math.abs(e.dx*p.dx+e.dy*p.dy)<.5);
    function obstructs(q,margin){
      const car={x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)};
      return roads.some(e=>{
        const half=e.len/2;
        const road={x:e.a[0]+half*e.dx,y:e.a[1]+half*e.dy,ang:Math.atan2(e.dy,e.dx)};
        return VehicleGeometry.boxesOverlap(dim,car,{l:half,w:margin?e.w/2:0},road,margin);
      });
    }
    if(!obstructs(p,0))return s;
    for(let i=1;i*.025<dim.l-.05;i++)for(const sign of [-1,1]){
      const at=s+sign*i*.025;
      if(at<=0||at>=path.len)continue;
      const q=pointAt(path,at);
      // Both running rails serve this stop, including on the return trip.
      if(q.dx*p.dx+q.dy*p.dy<=.98||obstructs(q,.015))continue;
      if(!obstructs(pointAt(path,at,1),.015)&&!obstructs(pointAt(path,at,-1),.015))return at;
    }
    return s;
  }

  // An interior dead end describes the end of the rail, not the cab
  // centre. Never shorten a clipped through route, skip a platform or
  // swap running tracks at the reversal.
  function terminalInset(path,end,lo,hi){
    if(typeof VehicleGeometry==='undefined')return 0;
    const edge=end?path.len:0,sign=end?-1:1;
    if(path.pts.at(end?-1:0).some(v=>v<=lo+1e-6||v>=hi-1e-6))return 0;
    const half=VehicleGeometry.size('tram').l;
    const [x,y]=path.pts.at(end?-1:0);
    // A bend can consume more route distance than the straight body.
    // Keep the tip behind the endpoint in both cab orientations.
    for(let i=0;i<=40;i++){
      const inset=half+i*.01,s=edge+sign*inset;
      if(inset>=path.len/2||path.stops.some(st=>Math.abs(st.s-edge)<=inset))break;
      const a=pointAt(path,s,1),b=pointAt(path,s,-1);
      if(Math.hypot(a.x-b.x,a.y-b.y)>.01||a.dx*b.dx+a.dy*b.dy<Math.cos(.05))continue;
      if([a,b].some(q=>sign*((q.x-x)*q.dx+(q.y-y)*q.dy)<half-1e-8))continue;
      const inner=pointAt(path,s+sign*half,1);
      if(a.dx*inner.dx+a.dy*inner.dy<0)break;
      return inset;
    }
    return 0;
  }

  function fit(lo, hi) {
    if (lo === cityLo && hi === cityHi) return false;
    if(fleet.some(passengerActivity))return false;
    frame=null;
    cityLo = lo; cityHi = hi;
    routes.length = 0;
    for (const r of raw) {
      const paths = [];
      for (const pts of r.paths) {
        for(const run of clipPath(pts,lo,hi)){
          const p=withLength(run);if(p.len>3)paths.push(p);
        }
      }
      if (paths.length) routes.push({ num: r.num, id: r.id, color: r.color, name: r.name,
                                      paths, stops: r.stops });
    }
    /* every line starts its run at a different point of the street, or four
       lines sharing a corridor would leave the depot as one convoy */
    routes.forEach((r, i) => { r.phase = (i * .37) % 1; });
    for (const r of routes) {
      for (const p of r.paths) {
        p.stops = [];
        for (const st of r.stops) {
          const q = project(p, st.x, st.y);
          if (q.d > 2.2) continue;      // that platform is not on this direction
          p.stops.push({ s: berth(p,q.s), markerS:q.s, n: st.n, x: st.x, y: st.y });
        }
        p.stops.sort((a, b) => a.s - b.s);
        p.startS=terminalInset(p,false,lo,hi);
        p.endS=p.len-terminalInset(p,true,lo,hi);
        // A short A-B-A prefix repeats the same rail in reverse.
        // Keep source distances and the platform at B, but switch
        // cabs there instead of running back to A and reversing again.
        const [a,b,c]=p.pts;
        if(c&&a[0]===c[0]&&a[1]===c[1]&&p.cum[1]<1&&
           b.every(v=>v>lo&&v<hi)&&p.stops.every(st=>st.s>=p.cum[1]))
          p.serviceStart=p.cum[1];
        // The circular GTFS line name is ambiguous on clipped service.
        // Store the last reachable platform for each driving cab.
        const served=p.stops.filter(st=>st.s>=(p.serviceStart??p.startS)-1e-6&&st.s<=p.endS+1e-6);
        p.forwardSign=served.at(-1)?.n||null;
        p.reverseSign=served[0]?.n||null;
      }
    }
    spawn();
    return true;
  }

  /* where a stop sits along a path: the nearest point on the polyline */
  function project(path, x, y, checkPasses=false) {
    let best = { s: 0, d: Infinity },firstPass=null,ambiguous=false;
    for (let i = 0; i < path.pts.length - 1; i++) {
      const [ax, ay] = path.pts[i], [bx, by] = path.pts[i + 1];
      const dx = bx - ax, dy = by - ay;
      const l2 = dx * dx + dy * dy || 1e-9;
      let t = ((x - ax) * dx + (y - ay) * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t, py = ay + dy * t;
      const d = Math.hypot(px - x, py - y);
      const s=path.cum[i]+t*Math.sqrt(l2);
      if(checkPasses&&d<.16){
        if(firstPass===null)firstPass=s;
        else if(s-firstPass>.5)ambiguous=true;
      }
      if(d<best.d)best={s,d};
    }
    if(ambiguous)best.ambiguous=true;
    return best;
  }

  // The two rails merge for the cab change at the board edge.
  // Reserve only the taper and the trailing half of a coach.
  const TERMINAL_LIMIT=2.65;
  // The coach nose must stay on the parallel section before the rails taper.
  const TURNOUT_WEST=4.35;
  // The Botev curve keeps opposing coaches in conflict farther than
  // the straight branch. Allow clearance beyond the last swept contact.
  function turnoutEnd(tr){
    return tr.path.northTurn?10.4:9.8;
  }
  const fleet = [];
  let pathBoundTokens=new WeakMap(),pathBoundSerial=0;
  let clock = 0,frame=null;
  let live = null;          // { at, list } from js/live.js
  const listeners = [];

  let scheduleKey=null;
  function squareRequest(tr,s=tr.s){
    if(tr.path.terminal){
      const d=terminalDistance(tr,s),outbound=tr.dir===tr.path.terminal;
      const room=outbound?TURNOUT_WEST-d:d-turnoutEnd(tr);
      if(room<=.3&&(outbound?d<=turnoutEnd(tr):d>=TURNOUT_WEST))
        return {tr,arm:outbound?'out':'in',room};
    }
    const block=tr.path.square;
    if(!block)return null;
    const {arm,low,high}=block;
    const room=tr.dir>0?low-s:s-high;
    if(room<=.3&&(tr.dir>0?s<=high:s>=low))return {tr,arm,room};
    return null;
  }
  function corridorRequest(tr,block,s=tr.s){
    // A directional block only covers the conflicting return movements.
    // Normal outbound services use the paired tracks without this hold.
    if(!block||(block.dir!=null&&block.dir!==tr.dir))return null;
    const {sign,origin,low,high,short}=block;
    const at=(s-origin)*sign,east=tr.dir===sign;
    const room=east?low-at:at-high;
    if(room>.3||(east?at>high:at<low))return null;
    return {tr,arm:block.arm||(short?tr.id:east?'east':'west'),room};
  }
  function loopRequest(tr,s=tr.s){
    const block=tr.path.loopCrossing;
    if(!block)return null;
    const curve=block.arm==='curve',forward=tr.dir===block.sign;
    const group=curve===forward?0:1;
    const low=curve?(forward?-.55:-3.1):(forward?-4.35:-1.85);
    const q=corridorRequest(tr,{...block,low,high:curve?1.65:.7},s);
    return q&&{...q,group};
  }
  function westernRequest(tr,s=tr.s){
    if(!tr.path.western)return null;
    const {sign,origin,exclusive,low,high}=tr.path.western;
    const at=(s-origin)*sign,south=tr.dir===sign;
    const room=south?low-at:at-high;
    if(room>.3||(south?at>high:at<low))return null;
    return {tr,arm:exclusive?tr.id:south?'south':'north',room};
  }
  // The through route continues on a single rail to its northern
  // terminus. Reserve that lead before the junction, independently of
  // the branch, so the return trip can always leave the platform.
  function singleLead(tr,s=tr.s){
    if(!tr.path.western?.single)return null;
    const {sign,origin,high}=tr.path.western;
    const room=(s-origin)*sign-high;
    return room<0||tr.dir!==sign&&room<=.3?{tr,arm:tr.id,room}:null;
  }
  function scheduleTrams(){
    if(typeof TransitCalendar==='undefined')return;
    const live=visibleObservations();
    const official=typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.();
    const key=TransitCalendar.stamp+'|'+official+'|'+live.map(v=>v.source+v.num+':'+v.replacementId).join('|');
    if(key!==scheduleKey){
      const wanted=official?new Set():TransitCalendar.allocate(fleet,live,()=> 'tram',tr=>tr.route.num,tr=>tr.slot);
      for(const tr of fleet){
        tr.finishing=!wanted.has(tr);
        if((official||scheduleKey===null)&&tr.finishing&&!passengerActivity(tr))tr.parked=true;
      }
      scheduleKey=key;
    }
    for(const tr of fleet){
      if(!tr.parked||tr.finishing||clock<(tr.retryAt||0))continue;
      tr.retryAt=clock+1;
      const s=tr.dir>0?(tr.path.serviceStart??tr.path.startS??0):(tr.path.endS??tr.path.len);
      if(tr.path.terminal===tr.dir&&fleet.some(other=>other!==tr&&!other.parked&&
         other.path.terminal&&terminalDistance(other)<TERMINAL_LIMIT))continue;
      if(corridorRequest(tr,tr.path.westEnd,s)&&fleet.some(other=>other!==tr&&!other.parked&&
         corridorRequest(other,other.path.westEnd)))continue;
      if(corridorRequest(tr,tr.path.eastEnd,s)&&fleet.some(other=>other!==tr&&!other.parked&&
         corridorRequest(other,other.path.eastEnd)))continue;
      if(corridorRequest(tr,tr.path.southEnd,s)&&fleet.some(other=>other!==tr&&!other.parked&&
         corridorRequest(other,other.path.southEnd)))continue;
      if(corridorRequest(tr,tr.path.loopCurveEnd,s)&&fleet.some(other=>other!==tr&&!other.parked&&
         corridorRequest(other,other.path.loopCurveEnd)))continue;
      if(singleLead(tr,s)&&fleet.some(other=>other!==tr&&!other.parked&&singleLead(other)))continue;
      const loop=loopRequest(tr,s);
      if(loop&&fleet.some(other=>{
        if(other===tr||other.parked)return false;
        const q=loopRequest(other);
        return q&&q.group===loop.group&&q.arm!==loop.arm;
      }))continue;
      if(westernRequest(tr,s)&&fleet.some(other=>other!==tr&&!other.parked&&westernRequest(other)))continue;
      if(corridorRequest(tr,tr.path.merge,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.merge)))continue;
      if(corridorRequest(tr,tr.path.returnMerge,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.returnMerge)))continue;
      if(corridorRequest(tr,tr.path.eastern,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.eastern)))continue;
      if(corridorRequest(tr,tr.path.northEast,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.northEast)))continue;
      if(corridorRequest(tr,tr.path.northCrossing,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.northCrossing)))continue;
      if(corridorRequest(tr,tr.path.uasg,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.uasg)))continue;
      if(corridorRequest(tr,tr.path.vazrazhdane,s)&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.vazrazhdane)))continue;
      const entry=corridorRequest(tr,tr.path.botev,s);
      if(entry&&fleet.some(other=>other!==tr&&!other.parked&&corridorRequest(other,other.path.botev)))continue;
      const p=pointAt(tr.path,s,tr.dir);
      p.ang=Math.atan2(p.dy*tr.dir,p.dx*tr.dir);
      if(list().some(q=>Math.hypot(q.x-p.x,q.y-p.y)<1.5))continue;
      if(typeof Drivers!=='undefined'&&Drivers.nearbyVehicles(p.x,p.y,1.6,false).some(q=>
        VehicleGeometry.vehicleFootprintsOverlap('tram',p,q.kind,q.p,.12)))continue;
      Object.assign(tr,{s,parked:false,dwell:0,at:null,sweepFrom:null,clearanceBlocked:false,clearanceReason:null,blockedSeconds:0});
    }
  }

  function spawn() {
    scheduleKey=null;
    fleet.length=0;
    pathBoundTokens=new WeakMap();
    for(const r of routes){
      for(const [index,p] of r.paths.entries()){
        // Some second shapes already run back toward the first origin.
        // Infer initial simulation direction from endpoint pairing only.
        const first=r.paths[0].pts;
        const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
        const same=distance(first[0],p.pts[0])+distance(first.at(-1),p.pts.at(-1));
        const reverse=distance(first[0],p.pts.at(-1))+distance(first.at(-1),p.pts[0]);
        // Keep the original in-city departure phases when adding the
        // clipped western lead. Subsequent trips use the whole path.
        const firstS=p.terminal>0?p.cum[1]:p.northStart;
        const span=(p.terminal<0?p.cum.at(-2):p.northEnd)-firstS;
        const n=Math.max(1,Math.min(MAX_PER_DIR,Math.round(p.len/SPACING)));
        for(let i=0;i<n;i++)fleet.push({
          slot:i,id:`tram:sim:${r.id}:${index}:${i}`,
          vehicleId:`tram:sim:${r.id}:${index}:${i}`,
          routeId:r.id,runId:`${r.id}:${index}`,
          route:r,path:p,dir:index%2===0||reverse<same?1:-1,
          s:firstS+span*((((i+.5)/n)+r.phase)%1),travelDistance:0,dwell:0,at:null,
          speed:SPEED*(.9+.2*((i*37+index*11)%7)/7)
        });
      }
      if(r.paths.length===1&&r.paths[0].len>=24){
        const p=r.paths[0];
        const firstS=p.terminal>0?p.cum[1]:p.northStart;
        const span=(p.terminal<0?p.cum.at(-2):p.northEnd)-firstS;
        fleet.push({slot:0,id:`tram:sim:${r.id}:reverse`,vehicleId:`tram:sim:${r.id}:reverse`,routeId:r.id,runId:`${r.id}:reverse`,route:r,path:p,dir:-1,s:firstS+span*((r.phase+.15)%1),travelDistance:0,dwell:0,at:null,speed:SPEED});
      }
    }
    for(const tr of fleet){
      pathBoundTokens.set(tr,{path:tr.path,actorGeneration:++pathBoundSerial});
      Object.assign(tr,{kind:'tram',source:'sim',num:tr.route.num,
        r:{id:tr.runId,stops:tr.path.stops},passengers:[],platformVisit:0});
      Object.defineProperties(tr,{
        v:{get:()=>tr.speed},
        wait:{get:()=>tr.dwell},
        doorOpen:{get:()=>tr.at&&Math.abs(tr.s-tr.at.s)<1e-6&&tr.dwell>0?
          Math.max(0,Math.min(1,tr.dwell/.35,(DWELL-tr.dwell)/.35)):0},
        stop:{get:()=>tr.at?tr.path.stops.indexOf(tr.at):-1}
      });
    }
    if(typeof VehicleGeometry!=='undefined'){
      const cells=new Map(),size=VehicleGeometry.size('tram');
      const loopArms=[];
      let eastEndOccupied=false,southEndOccupied=false,loopCurveOccupied=false;
      let westEndOccupied=false,terminalOccupied=false,mergeArm=null,returnMergeArm=null,marketArm=null,bendArm=null,turnoutDirection=0,easternArm=null,northEastArm=null,northCrossingArm=null,vazArm=null,botevArm=null,westernArm=null,leadOccupied=false;
      // Preserve scheduled through departures before fitting short turns
      // or oncoming coaches into the remaining space outside the taper.
      const departures=fleet.filter(t=>t.path.uasg&&!t.path.uasg.short)
        .map(t=>corridorRequest(t,t.path.uasg)).filter(q=>q&&q.room<0);
      const count=arm=>departures.filter(q=>q.arm===arm).length;
      let uasgArm=departures.length?(count('west')>=count('east')?'west':'east'):null;
      const deferred=t=>{
        const q=corridorRequest(t,t.path.uasg);
        return Number(!!(q&&q.room<0&&uasgArm&&q.arm!==uasgArm));
      };
      for(const tr of fleet.slice().sort((a,b)=>deferred(a)-deferred(b)||
        (a.path.northEnd-a.path.northStart)-(b.path.northEnd-b.path.northStart)||(a.id<b.id?-1:1))){
        for(let i=0;i<=2*Math.ceil(tr.path.len/.2);i++){
          const s=tr.s+Math.ceil(i/2)*(i%2?.2:-.2);
          if(s<(tr.path.serviceStart??tr.path.startS)||s>tr.path.endS)continue;
          const southern=corridorRequest(tr,tr.path.uasg,s);
          if(southern&&southern.room<0&&uasgArm&&southern.arm!==uasgArm)continue;
          const end=corridorRequest(tr,tr.path.westEnd,s);
          if(end&&end.room<0&&westEndOccupied)continue;
          const tip=corridorRequest(tr,tr.path.eastEnd,s);
          if(tip&&tip.room<0&&eastEndOccupied)continue;
          const southTip=corridorRequest(tr,tr.path.southEnd,s);
          if(southTip&&southTip.room<0&&southEndOccupied)continue;
          const curveEnd=corridorRequest(tr,tr.path.loopCurveEnd,s);
          if(curveEnd&&curveEnd.room<0&&loopCurveOccupied)continue;
          const lead=singleLead(tr,s);
          if(lead&&lead.room<0&&leadOccupied)continue;
          const east=corridorRequest(tr,tr.path.eastern,s);
          const bendEntry=corridorRequest(tr,tr.path.northEast,s);
          if(east&&east.room<0&&easternArm&&east.arm!==easternArm)continue;
          if(bendEntry&&bendEntry.room<0&&northEastArm&&bendEntry.arm!==northEastArm)continue;
          const north=corridorRequest(tr,tr.path.northCrossing,s);
          if(north&&north.room<0&&northCrossingArm&&north.arm!==northCrossingArm)continue;
          const loop=loopRequest(tr,s);
          if(loop&&loop.room<0&&loopArms[loop.group]&&loop.arm!==loopArms[loop.group])continue;
          const west=westernRequest(tr,s);
          if(west&&west.room<0&&westernArm&&west.arm!==westernArm)continue;
          const turn=corridorRequest(tr,tr.path.vazrazhdane,s);
          if(turn&&turn.room<0&&vazArm&&turn.arm!==vazArm)continue;
          const request=corridorRequest(tr,tr.path.botev,s);
          if(request&&request.room<0&&botevArm&&request.arm!==botevArm)continue;
          const inTerminal=tr.path.terminal&&terminalDistance(tr,s)<TERMINAL_LIMIT;
          if(inTerminal&&terminalOccupied)continue;
          const merge=corridorRequest(tr,tr.path.merge,s);
          const returnMerge=corridorRequest(tr,tr.path.returnMerge,s);
          if(merge&&merge.room<0&&mergeArm&&merge.arm!==mergeArm)continue;
          if(returnMerge&&returnMerge.room<0&&returnMergeArm&&returnMerge.arm!==returnMergeArm)continue;
          const market=corridorRequest(tr,tr.path.market,s);
          if(market&&market.room<0&&marketArm&&market.arm!==marketArm)continue;
          const bend=corridorRequest(tr,tr.path.northBend,s);
          if(bend&&bend.room<0&&bendArm&&bend.arm!==bendArm)continue;
          const square=squareRequest(tr,s);
          const movement=square&&square.room<0?square.arm:null;
          if(movement&&turnoutDirection&&movement!==turnoutDirection)continue;
          const p=pointAt(tr.path,s,tr.dir),bx=Math.floor(p.x/2),by=Math.floor(p.y/2);
          let clear=true;
          for(let x=bx-1;x<=bx+1&&clear;x++)for(let y=by-1;y<=by+1&&clear;y++){
            for(const q of cells.get(x+','+y)||[]){
              if(Math.hypot(p.x-q.x,p.y-q.y)<2*Math.hypot(size.l,size.w)+.06){clear=false;break;}
            }
          }
          if(!clear)continue;
          const key=bx+','+by;
          if(!cells.has(key))cells.set(key,[]);
          if(loop&&loop.room<0)loopArms[loop.group]=loop.arm;
          if(southern&&southern.room<0)uasgArm=southern.arm;
          if(end&&end.room<0)westEndOccupied=true;
          if(tip&&tip.room<0)eastEndOccupied=true;
          if(southTip&&southTip.room<0)southEndOccupied=true;
          if(curveEnd&&curveEnd.room<0)loopCurveOccupied=true;
          if(lead&&lead.room<0)leadOccupied=true;
          if(east&&east.room<0)easternArm=east.arm;
          if(bendEntry&&bendEntry.room<0)northEastArm=bendEntry.arm;
          if(north&&north.room<0)northCrossingArm=north.arm;
          if(west&&west.room<0)westernArm=west.arm;
          if(turn&&turn.room<0)vazArm=turn.arm;
          if(request&&request.room<0)botevArm=request.arm;
          if(inTerminal)terminalOccupied=true;
          if(merge&&merge.room<0)mergeArm=merge.arm;
          if(returnMerge&&returnMerge.room<0)returnMergeArm=returnMerge.arm;
          if(market&&market.room<0)marketArm=market.arm;
          if(bend&&bend.room<0)bendArm=bend.arm;
          if(movement)turnoutDirection=movement;
          cells.get(key).push(p);tr.s=s;break;
        }
      }
    }
  }
  /* Transit coverage is a property of the map, never of player expansion. */
  fit(0, GRID);

  // The coach follows the chord between its bogies. Keep its centre
  // on the directional running track and use the same heading for clearance and drawing.
  function pointAt(path,s,dir=0){
    const p=coachPose(path,s,dir);
    if(!dir)return p;
    // At a shared rail tip the two cab centres coincide, but the
    // trailing bogies still describe different chords through the
    // turnout. Ease both headings into one axis before changing cabs.
    const start=path.serviceStart??path.startS??0,end=path.endS??path.len;
    const gap=Math.min(s-start,end-s);
    if(gap>=.3)return p;
    const q=coachPose(path,s,-dir),t=Math.max(0,gap/.3);
    const w=.5*(1-t*t*(3-2*t));
    // Only inset ends can have a residual lateral separation. At
    // uncut tips stay on the actual directional rail through the taper.
    if(start>0&&s-start<.1||end<path.len&&end-s<.1){
      const u=Math.min(1,t*3),lateral=.5*(1-u*u*(3-2*u));
      p.x+=(q.x-p.x)*lateral;p.y+=(q.y-p.y)*lateral;
    }
    const dx=p.dx+(q.dx-p.dx)*w,dy=p.dy+(q.dy-p.dy)*w;
    const len=Math.hypot(dx,dy);
    if(len>1e-6){p.dx=dx/len;p.dy=dy/len;}
    return p;
  }
  function coachPose(path,s,dir){
    const p=samplePath(path,s,dir,true);
    if(typeof VehicleGeometry==='undefined')return p;
    // Common nominal spacing across the .62–.64 profile range.
    const axle=VehicleGeometry.size('tram').l*.63;
    if(p.straight)p.straight=Math.max(0,p.straight-axle);
    const a=samplePath(path,s-axle,dir),b=samplePath(path,s+axle,dir);
    const x=b.x-a.x,y=b.y-a.y,len=Math.hypot(x,y);
    if(len>1e-6){p.dx=x/len;p.dy=y/len;}
    return p;
  }
  function samplePath(path, s,dir=0,centre=false) {
    const cum = path.cum;
    s = s < 0 ? 0 : s > path.len ? path.len : s;
    let lo = 0, hi = cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const seg = Math.max(1e-6, cum[hi] - cum[lo]);
    const t = (s - cum[lo]) / seg;
    const rail=dir&&path.tracks?.[lo];
    if(rail){
      const {run,forward}=rail;
      const [x,y]=RailGeometry.trackPoint(run,forward?t:1-t,forward?dir:-dir);
      const straight=centre&&RailGeometry.straightMargin?.(run,t)*seg||0;
      return {x,y,straight,dx:forward?run.e.dx:-run.e.dx,dy:forward?run.e.dy:-run.e.dy};
    }
    const [ax, ay] = path.pts[lo], [bx, by] = path.pts[hi];
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: (bx - ax) / seg, dy: (by - ay) / seg };
  }

  // The actual simulated car owns the manifest for both directions of
  // its journey. Live observations and render snapshots never own people.
  function passengerActivity(tr){
    return !!tr.passengers?.length||tr.boarders?.some(p=>p.boarding&&p.boardingVehicle===tr)||
      !!(typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.()&&typeof SofiaWalk!=='undefined'&&SofiaWalk.ride?.id===tr.id);
  }
  function passengerServices(){
    const published=publishedFrame();
    if(published)return [...published.byVehicle.keys()];
    const covered=representedTrams(visibleObservations());
    return fleet.filter(tr=>!tr.parked&&!covered(tr));
  }
  function passengerPose(tr,s=tr.s){
    if(s===tr.s&&publishedFrame()){
      const pose=frame.byVehicle.get(tr),run=simulatedSnapshotPath.get(pose);
      if(run&&run.path===tr.path&&run.s===s&&run.dir===tr.dir)return pose;
    }
    const p=pointAt(tr.path,s,tr.dir);
    return Object.freeze({x:p.x,y:p.y,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)});
  }
  function protectPassengers(rows){
    if(!rows.length)return rows;
    const occupied=fleet.filter(passengerActivity);
    // The legacy adapter has only line IDs. Defer those same-line rows
    // while a rider is aboard, just as a matched realtime row is deferred.
    return occupied.length?rows.filter(v=>!occupied.some(tr=>v.replacementId===undefined?
      String(v.num)===String(tr.route.num):tr.id===v.replacementId)):rows;
  }
  // Serve each stop once on the same simulation tick as the street crowd.
  // Alighting retries while the tram is still at the berth. Never start a
  // new boarding after the doors begin to close.
  function servePassengers(services,renderer){
    for(const tr of services){
      if(!Drivers.passengerStop(tr))continue;
      if(tr.servedVisit!==tr.platformVisit||tr.pendingAlight&&clock>=tr.exitRetryAt){
        // A newly visible departure must leave the entire four-second
        // approach budget plus door travel. Existing riders may still exit.
        tr.servedVisit=tr.platformVisit;
        if(tr.dwell>Drivers.boardingTimeout+.35)Drivers.busDoors(tr,passengerPose(tr),renderer);
        else renderer.networkBusDoors(tr,tr.at);
        tr.exitRetryAt=clock+.5;
      }else if(tr.passengers.length&&clock>=tr.exitRetryAt){
        renderer.networkBusDoors(tr,tr.at);
        tr.exitRetryAt=clock+.5;
      }
    }
  }

  function visibleObservations(){
    if(typeof SofiaLive!=='undefined'){
      const rows=SofiaLive.simulationRows;
      if(rows){
        const trams=rows.filter(v=>v.kind==='tram');
        if(trams.length)return protectPassengers(trams);
      }else if(SofiaLive.covered('tram'))return protectPassengers(SofiaLive.list('tram'));
    }
    if(typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.())return [];
    return live?protectPassengers(live.list.filter(t=>t.x>=0&&t.x<=GRID&&t.y>=0&&t.y<=GRID)):[];
  }
  function tramReplacement(row){
    if(!row.lineKnown||!Number.isFinite(row.bearing)||typeof VehicleGeometry==='undefined')return null;
    const ang=(row.bearing-90)*Math.PI/180;
    let match=null;
    for(const tr of fleet){
      if(tr.parked||passengerActivity(tr)||String(row.num)!==String(tr.route.num))continue;
      const p=pointAt(tr.path,tr.s,tr.dir);
      p.ang=Math.atan2(p.dy*tr.dir,p.dx*tr.dir);
      if(Math.cos(p.ang-ang)<.8||!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',{...row,ang}))continue;
      if(match)return null;
      match=tr.id;
    }
    return match;
  }
  function representedTrams(real){
    // setLive is the legacy line-level adapter. Parsed observations
    // always supply a replacementId, explicitly null when unpaired.
    const ids=new Set(),lines=new Set();
    for(const t of real){
      if(t.replacementId===undefined)lines.add(String(t.num));
      else if(t.replacementId!==null)ids.add(t.replacementId);
    }
    const official=typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.();
    return tr=>!passengerActivity(tr)&&(official||ids.has(tr.id)||lines.has(String(tr.route.num)));
  }
  function serviceRepresented(tr) {
    return representedTrams(visibleObservations())(tr);
  }

  // Vitosha triangle. Distances are measured along the bundled shapes
  // from the east or west switch. Include cab overhang on each arm.
  function vitoshaBlock(pts,cum){
    const i=pts.findIndex(([x,y])=>x===25.5&&(y===39.5||y===39.75)||
      x===24&&(y===39.25||y===39.5));
    if(i<=0||i>=pts.length-1)return null;
    const west=pts[i][0]===24;
    const sign=pts[i+1][0]>pts[i][0]?1:-1;
    const through=!west&&pts[i-sign][0]<24;
    return {origin:cum[i],sign,arm:west?'west':through?'through':'north',
      low:west?-1.5:through?-3:-3.3,high:west?3.5:1.55};
  }

  // Decide from the previous simulation snapshot. A waiting incompatible
  // movement closes admission behind the current group until it clears.
  function crossingLimits(rows,section){
    const limits=new Map();
    const order=(a,b)=>a.arrival-b.arrival||a.tr.id.localeCompare(b.tr.id);
    const inside=rows.filter(q=>q.room< -1e-8).sort(order);
    const pending=rows.filter(q=>q.room>= -1e-8).sort(order);
    const admitted=inside[0]||pending[0];
    if(!admitted)return limits;
    let closed=false;
    for(const q of pending){
      if(q.arm!==admitted.arm)closed=true;
      if(closed){
        limits.set(q.tr,{room:Math.max(0,q.room),owner:admitted.tr.id,section});
      }
    }
    return limits;
  }

  // Measure from the common turnback along each variant. Keep the
  // approach behind the split until an outbound cab has passed it.
  function terminalDistance(tr,s=tr.s){
    return tr.path.terminal>0?s:tr.path.len-s;
  }

  // A shared-track queue spans route IDs. Rebuild once per bounded step
  // from the previous poses so update order cannot favour a particular line.
  function railTraffic(observeTurnout=null,observeInterlock=null){
    let botevLimits=null;
    const loops=[[],[]];
    const cells=new Map(),requests=[],uasg=[],terminal=[],turnout=[],bends=[],markets=[],merges=[],returnMerges=[],vaz=[],botev=[],eastern=[],northEast=[],northCrossings=[],western=[],westEnds=[],eastEnds=[],southEnds=[],loopCurveEnds=[],lead=[];
    const served=representedTrams(visibleObservations());
    const northboundQueue=[];
    for(const tr of fleet){
      // Remember the start of this specific rail wait. blockedSeconds
      // may also include time at another obstruction or behind a third
      // cab, neither of which gives this service priority here.
      const u=tr.path.uasg;
      if(u&&!u.short){
        const room=(tr.s-u.origin)*u.sign-u.high;
        if(tr.parked||served(tr)||tr.dir!==-u.sign||room>2||room< -1e-8)tr.uasgQueue=null;
        else if(!tr.uasgQueue?.paired){
          if(tr.queueLeader&&tr.clearanceReason==='rail-queue'&&tr.blockedSeconds>0){
            if(tr.uasgQueue?.leader!==tr.queueLeader)tr.uasgQueue={leader:tr.queueLeader,arrival:clock};
            northboundQueue.push(tr);
          }else tr.uasgQueue=null;
        }
      }
      if(tr.parked||served(tr)){tr.loopArrival=null;tr.vazArrival=null;tr.uasgArrival=null;tr.uasgFollower=false;tr.uasgPartner=null;tr.blockArrival=null;tr.terminalArrival=null;tr.marketArrival=null;tr.mergeArrival=null;tr.returnMergeArrival=null;tr.bendArrival=null;tr.turnoutArrival=null;tr.botevArrival=null;tr.easternArrival=null;tr.northEastArrival=null;tr.northCrossingArrival=null;tr.westernArrival=null;tr.leadArrival=null;tr.westEndArrival=null;tr.eastEndArrival=null;tr.southEndArrival=null;tr.loopCurveArrival=null;continue;}
      const southern=corridorRequest(tr,u);
      if(southern){
        tr.uasgArrival??=clock;
        southern.arrival=tr.uasgArrival;
        uasg.push(southern);
      }else {tr.uasgArrival=null;tr.uasgFollower=false;tr.uasgPartner=null;}
      const merge=corridorRequest(tr,tr.path.merge);
      if(merge){
        tr.mergeArrival??=clock;
        merge.arrival=tr.mergeArrival;
        merges.push(merge);
      }else tr.mergeArrival=null;
      const returnMerge=corridorRequest(tr,tr.path.returnMerge);
      if(returnMerge){
        tr.returnMergeArrival??=clock;
        returnMerge.arrival=tr.returnMergeArrival;
        returnMerges.push(returnMerge);
      }else tr.returnMergeArrival=null;
      const market=corridorRequest(tr,tr.path.market);
      if(market){
        tr.marketArrival??=clock;
        market.arrival=tr.marketArrival;
        markets.push(market);
      }else tr.marketArrival=null;
      const bend=corridorRequest(tr,tr.path.northBend);
      if(bend&&(bend.room< -1e-8||!(tr.dwell>0))){
        tr.bendArrival??=clock;
        bend.arrival=tr.bendArrival;
        bends.push(bend);
      }else tr.bendArrival=null;
      const square=squareRequest(tr);
      // Boarding before the stop line must not reserve the turnout. Keep protection inside.
      if(square&&(square.room< -1e-8||!(tr.dwell>0))){
        tr.turnoutArrival??=clock;
        square.arrival=tr.turnoutArrival;
        turnout.push(square);
      }else tr.turnoutArrival=null;
      if(tr.path.terminal){
        const room=terminalDistance(tr)-TERMINAL_LIMIT;
        if(room<0||room<=.3&&tr.dir!==tr.path.terminal){
          tr.terminalArrival??=clock;
          terminal.push({tr,arm:tr.id,room,arrival:tr.terminalArrival});
        }else tr.terminalArrival=null;
      }
      const end=corridorRequest(tr,tr.path.westEnd);
      if(end&&(end.room< -1e-8||tr.dir===tr.path.westEnd.sign&&!(tr.dwell>0))){
        tr.westEndArrival??=clock;
        end.arrival=tr.westEndArrival;
        westEnds.push(end);
      }else tr.westEndArrival=null;
      const tip=corridorRequest(tr,tr.path.eastEnd);
      if(tip&&(tip.room< -1e-8||tr.dir===tr.path.eastEnd.sign&&!(tr.dwell>0))){
        tr.eastEndArrival??=clock;
        tip.arrival=tr.eastEndArrival;
        eastEnds.push(tip);
      }else tr.eastEndArrival=null;
      const southTip=corridorRequest(tr,tr.path.southEnd);
      if(southTip&&(southTip.room< -1e-8||tr.dir===tr.path.southEnd.sign&&!(tr.dwell>0))){
        tr.southEndArrival??=clock;
        southTip.arrival=tr.southEndArrival;
        southEnds.push(southTip);
      }else tr.southEndArrival=null;
      const curveEnd=corridorRequest(tr,tr.path.loopCurveEnd);
      if(curveEnd&&(curveEnd.room< -1e-8||tr.dir===tr.path.loopCurveEnd.sign&&!(tr.dwell>0))){
        tr.loopCurveArrival??=clock;
        curveEnd.arrival=tr.loopCurveArrival;
        loopCurveEnds.push(curveEnd);
      }else tr.loopCurveArrival=null;
      const single=singleLead(tr);
      if(single){
        tr.leadArrival??=clock;
        single.arrival=tr.leadArrival;
        lead.push(single);
      }else tr.leadArrival=null;
      const bendRequest=corridorRequest(tr,tr.path.northEast);
      if(bendRequest){
        tr.northEastArrival??=clock;
        bendRequest.arrival=tr.northEastArrival;
        northEast.push(bendRequest);
      }else tr.northEastArrival=null;
      const east=corridorRequest(tr,tr.path.eastern);
      if(east){
        tr.easternArrival??=clock;
        east.arrival=tr.easternArrival;
        eastern.push(east);
      }else tr.easternArrival=null;
      const north=corridorRequest(tr,tr.path.northCrossing);
      if(north){
        tr.northCrossingArrival??=clock;
        north.arrival=tr.northCrossingArrival;
        northCrossings.push(north);
      }else tr.northCrossingArrival=null;
      const loop=loopRequest(tr);
      if(loop){
        tr.loopArrival??=clock;
        loop.arrival=tr.loopArrival;
        loops[loop.group].push(loop);
      }else tr.loopArrival=null;
      const west=westernRequest(tr);
      if(west){
        tr.westernArrival??=clock;
        west.arrival=tr.westernArrival;
        western.push(west);
      }else tr.westernArrival=null;
      const turn=corridorRequest(tr,tr.path.vazrazhdane);
      if(turn){
        tr.vazArrival??=clock;
        turn.arrival=tr.vazArrival;
        vaz.push(turn);
      }else tr.vazArrival=null;
      const request=corridorRequest(tr,tr.path.botev);
      if(request){
        tr.botevArrival??=clock;
        request.arrival=tr.botevArrival;
        botev.push(request);
      }else tr.botevArrival=null;
      const block=tr.path.block;
      if(block){
        const {origin,sign,arm,low,high}=block;
        const s=(tr.s-origin)*sign,forward=tr.dir===sign;
        const room=forward?low-s:s-high;
        if(room<=.3&&(forward?s<=high:s>=low)){
          tr.blockArrival??=clock;
          requests.push({tr,arm,room,arrival:tr.blockArrival});
        }else tr.blockArrival=null;
      }
      const p=pointAt(tr.path,tr.s,tr.dir);
      const key=Math.floor(p.x/2)+','+Math.floor(p.y/2);
      if(!cells.has(key))cells.set(key,[]);
      // A tailback from the southern reservation can reach Vasil Levski.
      if(tr.clearanceBlocked&&p.dy*tr.dir>0&&p.x>52&&p.x<57&&
         Math.abs(p.y-70.1-(p.x-50.97)*1.15)<.6)cells.southernQueue=true;
      cells.get(key).push({tr,s:tr.s,dir:tr.dir,x:p.x,y:p.y,dx:p.dx*tr.dir,dy:p.dy*tr.dir});
    }
    // A tram held outside the single lead cannot own the junction
    // while the returning tram needs it to release the lead.
    // Keep the controlling cab separate from road yieldingTo, which
    // participates in coach priority on the next step.
    const leadLimits=crossingLimits(lead,'singleLead');
    // A short service needs exclusive use while it approaches the
    // terminus and changes cabs. Once its trailing end clears the taper,
    // a northbound through service can follow on the shared exit track.
    // Only pair the oldest waiting movement, never bypass another arm.
    const active=uasg.filter(q=>q.room< -1e-8);
    const returning=active.find(q=>q.tr.path.uasg.short);
    if(returning){
      const t=returning.tr,u=t.path.uasg;
      const cleared=(u.origin-t.s)*u.sign;
      if(active.length===1&&t.dir===-u.sign&&cleared>=2.85&&!t.dwell&&!t.clearanceBlocked){
        const first=uasg.filter(q=>q.room>=-1e-8)
          .sort((a,b)=>a.arrival-b.arrival||a.tr.id.localeCompare(b.tr.id))[0];
        if(first?.arm==='west'&&clock-first.arrival>=45&&!t.uasgPartner){
          t.uasgPartner=first.tr.id;
          // The second cab cannot reach the detector (.3 tiles) until
          // the first moves. Remember its own wait, never the leader's.
          const next=northboundQueue.find(tr=>tr.queueLeader===first.tr.id);
          if(next)next.uasgQueue.paired=true;
        }
      }
    }
    // A turnback and its partner stay exclusive until the turnback's
    // rear is clear. Only then can that partner hand off to one older
    // northbound request. An earlier opposing arrival retains priority.
    // Normal headway, swept road clearance and both station dwells apply.
    const handoff=active.length===1&&active[0].arm==='west'&&!active[0].tr.clearanceBlocked&&
      uasg.find(q=>q.tr.uasgQueue?.paired&&q.tr.uasgQueue.leader===active[0].tr.id);
    if(handoff)handoff.arrival=handoff.tr.uasgQueue.arrival;
    const southernLimits=crossingLimits(uasg,'uasg');
    if(handoff&&!southernLimits.has(handoff.tr))handoff.tr.uasgFollower=true;
    if(returning?.tr.uasgPartner){
      // A late-arriving short service can have a younger timestamp than
      // its partner. Keep the turnback exclusive to that pair regardless
      // of which one crossingLimits selected as the oldest inside cab.
      for(const q of uasg){
        if(q.room< -1e-8)continue;
        if(q.tr.id===returning.tr.uasgPartner&&q.arm==='west'){
          southernLimits.delete(q.tr);
          q.tr.uasgFollower=true;
        }else southernLimits.set(q.tr,{room:Math.max(0,q.room),owner:returning.tr.id,section:'uasg'});
      }
    }
    // On either approach, let one through tram follow its
    // leader while the leader still occupies the entrance. The next
    // incompatible service keeps its original place in the queue.
    if(active.length===1&&!uasg.some(q=>q.arm!==active[0].arm&&clock-q.arrival>30)){
      const leader=active[0];
      if(!leader.tr.path.uasg.short&&!leader.tr.uasgFollower&&leader.room>=-2.6){
        const follower=uasg.filter(q=>q.arm===leader.arm&&q.room>=-1e-8)
          .sort((a,b)=>a.room-b.room||a.arrival-b.arrival||a.tr.id.localeCompare(b.tr.id))[0];
        if(follower&&southernLimits.has(follower.tr)){
          southernLimits.delete(follower.tr);
          follower.tr.uasgFollower=true;
        }
      }
    }
    cells.limits=crossingLimits(requests,'vitosha');
    const bendLimits=crossingLimits(bends,'northBend');
    const ready=turnout.filter(q=>!bendLimits.has(q.tr));
    const turnoutLimits=crossingLimits(ready,'turnout');
    const available=western.filter(q=>!leadLimits.has(q.tr));
    for(const limits of [leadLimits,bendLimits,southernLimits,crossingLimits(westEnds,'westEnd'),crossingLimits(eastEnds,'eastEnd'),crossingLimits(southEnds,'southEnd'),
      crossingLimits(loopCurveEnds,'loopCurveEnd'),crossingLimits(loops[0],'loop0'),crossingLimits(loops[1],'loop1'),
      crossingLimits(markets,'market'),crossingLimits(merges,'merge'),
      crossingLimits(returnMerges,'returnMerge'),crossingLimits(terminal,'terminal'),
      turnoutLimits,crossingLimits(vaz,'vazrazhdane'),
      (botevLimits=crossingLimits(botev,'botev')),crossingLimits(eastern,'eastern'),
      crossingLimits(northEast,'northEast'),crossingLimits(northCrossings,'northCrossing'),
      crossingLimits(available,'western')]){
      for(const [tr,limit] of limits)
        if(limit.room<(cells.limits.get(tr)?.room??Infinity))cells.limits.set(tr,limit);
    }
    if(observeTurnout)observeTurnout(snapshotTurnoutRequests(turnout,ready,turnoutLimits,cells.limits));
    if(observeInterlock)observeInterlock([interlockSectionObservation('northBend',bends,bends,bendLimits),interlockSectionObservation('turnout',turnout,ready,turnoutLimits),interlockSectionObservation('botev',botev,botev,botevLimits)],served);
    if(INTERLOCK_RAIL_CAP_ENABLED||INTERLOCK_PAIRED_RAIL_ENABLED){
      // These are the actual raw rows consumed by the native prepass.
      // Protect every requester, including ineligible or handoff rows,
      // not just the selected owner or a merged limiting-map owner.
      const all=[lead,bends,uasg,westEnds,eastEnds,southEnds,loopCurveEnds,loops[0],loops[1],
        markets,merges,returnMerges,terminal,turnout,vaz,botev,eastern,northEast,northCrossings,western,requests];
      cells.interlockRawRequests=all.flat();
      cells.interlockTurnout={rows:turnout,ready,limits:turnoutLimits};
      cells.interlockRepresented=served;
    }
    return cells;
  }
  // Keep the limiting tram separate from road priority (yieldingTo).
  // Break equal gaps by stable ID so the diagnostic survives fleet reorder.
  function limitFollowing(tr,leader,travel,gap){
    const room=Math.max(0,gap);
    if(room<travel||room===travel&&tr.queueLeader&&leader.id<tr.queueLeader)
      tr.queueLeader=leader.id;
    return Math.min(travel,room);
  }

  // At sharp turns the lead coach can be broadside to the following
  // cab. Order them along their common route instead of on either axis.
  // Use the previous tick's s and dir for both, even if the leader has
  // already moved. The clearances include both bodies' swept corners.
  function curveRoom(tr,q,travel,a,b,low,high,spacing){
    if(!a||!b||tr.dir*a.sign!==q.dir*b.sign)return travel;
    const at=(tr.s-a.origin)*a.sign+(a.offset||0),other=(q.s-b.origin)*b.sign+(b.offset||0);
    if(at<low||at>high||other<low||other>high)return travel;
    const gap=(other-at)*tr.dir*a.sign;
    return gap>0||gap===0&&tr.id>q.tr.id?limitFollowing(tr,q.tr,travel,gap-spacing):travel;
  }

  function followingRoom(tr,p,cells,travel){
    const dx=p.dx*tr.dir,dy=p.dy*tr.dir,size=VehicleGeometry.size('tram');
    const bx=Math.floor(p.x/2),by=Math.floor(p.y/2);
    // Keep a queue behind the Vasil Levski crossing until the entire
    // coach fits after it. Use the actual leader on the same rail.
    const approach=(50.97-p.x)*dx+(70.1-p.y)*dy;
    const staging=approach-1.25;
    const crossing=cells.southernQueue&&dy>0&&staging>=-1e-8&&staging<=travel&&
      Math.abs((50.97-p.x)*dy-(70.1-p.y)*dx)<.4;
    const span=crossing?2:1;
    for(let i=bx-span;i<=bx+span;i++)for(let j=by-span;j<=by+span;j++){
      const rows=cells.get(i+','+j);
      if(!rows)continue;
      for(const q of rows){
        if(q.tr===tr)continue;
        // The two alignments share the eastern bends but split around
        // the market. At TM25 reference both arms to the curve's toe.
        const path=tr.path,otherPath=q.tr.path;
        if(path.eastern&&otherPath.eastern){
          travel=curveRoom(tr,q,travel,path.eastern,otherPath.eastern,-16,6,1.85);
          if(path.market&&path.market.high===otherPath.market?.high)
            travel=curveRoom(tr,q,travel,path.market,otherPath.market,7,20,1.55);
        }
        if(path.loopCrossing&&otherPath.loopCrossing&&path.loopCrossing.arm!==otherPath.loopCrossing.arm)
          travel=curveRoom(tr,q,travel,path.loopCrossing,otherPath.loopCrossing,-5,3,1.95);
        // Both approaches to Macedonia Square curve into the same
        // inbound track. Use distance from the switch while headings
        // differ enough that the tangent test misses a leading coach.
        if(tr.path.terminal&&q.tr.path.terminal&&tr.dir!==tr.path.terminal&&q.tr.dir!==q.tr.path.terminal){
          const d=terminalDistance(tr),other=terminalDistance(q.tr);
          if(tr.path.northTurn!==q.tr.path.northTurn&&d<8.5&&other>TURNOUT_WEST&&
             (d>other||d===other&&tr.id>q.tr.id))
            travel=limitFollowing(tr,q.tr,travel,d-other-1.55);
        }
        // At the UASG hairpin a leading cab can face across the
        // following cab. Measure progress along the common track.
        const u=tr.path.uasg,v=q.tr.path.uasg;
        if(u&&v&&tr.dir*u.sign===q.tr.dir*v.sign){
          const at=(tr.s-u.origin)*u.sign,other=(q.tr.s-v.origin)*v.sign;
          if(at> -6.5&&at< -2.5&&other> -6.5&&other< -2.5){
            const gap=(other-at)*tr.dir*u.sign;
            if(gap>0||gap===0&&tr.id>q.tr.id)
              travel=limitFollowing(tr,q.tr,travel,gap-1.55);
          }
        }
        // Southbound branches converge before sharing the median.
        const a=tr.path.western,b=q.tr.path.western;
        // Both clipped western variants share the Macedonia approach
        // curve. Their tangents can be almost perpendicular while the
        // trailing cab closes on the leading body's swept rear. Use
        // measured distance from the common median, only across variants.
        if(a&&b&&path.westEnd&&otherPath.westEnd&&a.sign!==b.sign)
          travel=curveRoom(tr,q,travel,a,b,7,13.25,tr.dir*a.sign<0?1.85:1.70);
        if(a&&b&&a.low!==b.low&&!a.exclusive&&!b.exclusive&&tr.dir===a.sign&&q.tr.dir===b.sign){
          const at=(tr.s-a.origin)*a.sign,other=(q.tr.s-b.origin)*b.sign;
          if(at> -3&&at<.5&&(other>at||other===at&&tr.id>q.tr.id))
            travel=limitFollowing(tr,q.tr,travel,other-at-1.6);
        }
        const dot=q.dx*dx+q.dy*dy;
        if(dot<.45)continue;
        const x=q.x-p.x,y=q.y-p.y,along=x*dx+y*dy;
        if(crossing&&dot>.98&&along>0&&along<approach+1.45+2*size.l+.06&&
           Math.abs(x*dy-y*dx)<2*size.w)travel=limitFollowing(tr,q.tr,travel,staging);
        // Both cars must agree on their order even where two source
        // tracks merge at an angle. Project onto their shared tangent.
        const order=x*(dx+q.dx)+y*(dy+q.dy);
        if(order<0||(order===0&&tr.id<q.tr.id))continue;
        if(dot<.85||Math.abs(x*dy-y*dx)>=2*size.w){
          // A leader around a bend can be well outside the follower's
          // tangent. The chord of a circular arc follows the bisector.
          const norm=Math.sqrt(2+2*dot);
          const across=Math.abs(x*(dy+q.dy)-y*(dx+q.dx))/norm;
          if(across>=2*size.w)continue;
          travel=limitFollowing(tr,q.tr,travel,order/norm-2*Math.hypot(size.l,size.w)-.06);
          continue;
        }
        travel=limitFollowing(tr,q.tr,travel,along-2*size.l-.06);
      }
    }
    return travel;
  }

  // The southbound road lane on Hristo Botev crosses the opposing
  // rail envelope near Pirotska. A stationary road vehicle can be
  // outside the old same-direction following policy but still in the
  // next tram pose. Yield to its actual footprint until it clears or
  // the existing road recovery retires it; do not move the car here.
  function opposingBotevRoom(tr,current,travel){
    if(typeof Drivers==='undefined'||!Drivers.nearbyVehicles||
       typeof VehicleGeometry==='undefined'||travel<=0||
       current.x<6.5||current.x>10.5||current.y<14||current.y>22)return travel;
    for(const q of Drivers.nearbyVehicles(current.x,current.y,1.1+travel)){
      if(q.actor?.e?.sourceWayId!=='672924372'||
         Math.cos(q.p.ang-current.ang)>-.8)continue;
      const overlaps=(p,pad)=>VehicleGeometry.vehicleFootprintsOverlap('tram',p,q.kind,q.p,pad);
      // Allow an already intersecting pose to separate rather than
      // trapping both actors; new motion must not create an intersection.
      if(overlaps(current,0))continue;
      const gap=overlaps(current,.075)?0:.075;
      const n=Math.max(1,Math.ceil(travel/.01));
      for(let i=1;i<=n;i++){
        const s=tr.s+tr.dir*travel*i/n,p=pointAt(tr.path,s,tr.dir);
        if(!overlaps({x:p.x,y:p.y,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)},gap))continue;
        travel=travel*(i-1)/n;
        tr.yieldingTo=q.actor.id;
        break;
      }
    }
    return travel;
  }

  // Continuous directional path body bounds for local geometric admission prepasses.
  // Not an advance simulation: stops, dwell, signals, occupants and ownership are
  // separate. Never crosses a turnback or extrapolates an uncontrolled actor.
  // actorGeneration identifies this spawned object/path only. Revalidate its
  // source clock/s/dir and active lifecycle each epoch; not a durable lease.
  function tramPathIdentity(tr){
    const token=pathBoundTokens.get(tr);
    return token?.path===tr.path?token.actorGeneration:null;
  }
  function previewTramBodyBounds(tr,travel,options={}){
    return tramBodyWindow(tr,0,travel,options,false);
  }
  // Geometry-only page on the actual current registered path/direction.
  // Offset is from the unchanged measured source station, not a cloned
  // or relocated actor. Every page remains bounded to 32 tiles.
  function previewTramBodyWindow(tr,offset,travel,options={}){
    return tramBodyWindow(tr,offset,travel,options,true);
  }
    // Prospective geometry of the same registered path after the next
  // native direction reversal. No actor clone, mutation, route forecast
  // or permission; source identity and actual direction remain stamped.
  function previewTramTurnbackWindow(tr,offset,travel,options={}){
    return tramBodyWindow(tr,offset,travel,options,true,true);
  }
  function tramBodyWindow(tr,offset,travel,{maxSections=768,maxSectionLength=.05}={},paged=false,prospective=false){
    if(!Number.isInteger(maxSections)||maxSections<1||maxSections>768||
       !Number.isFinite(maxSectionLength)||maxSectionLength<=0||maxSectionLength>.05)
      throw new RangeError('Invalid tram body bound');
    const beforeClock=clock,sourceS=tr?.s??null,sourceDir=tr?.dir??null;
    let actorGeneration=null,windowStart=null,windowEnd=null,windowEndOffset=null,sourceTurnback=null,geometryS=sourceS,geometryDir=sourceDir;
    const out=(reason,rows=[],unknown=[])=>Object.freeze({actorId:tr?.id??null,
      actorGeneration,sourceClock:beforeClock,sourceS,sourceDir,requestedTravel:travel,
      ...(prospective?{prospectiveTurnback:true,geometryS,geometryDir,sourcePathGeneration:actorGeneration,transitionOnlyAtNativeTip:true}:{}),
      ...(paged?{windowOffset:offset,windowTravel:travel,windowStart,windowEnd,windowEndOffset,
        sourceTurnback,windowRevision:'tram-direction-window-1'}:{}),
      revision:'tram-path-body-bounds-1',stopReason:reason,complete:reason==='bounded',
      rows:Object.freeze(rows),unknown:Object.freeze(unknown),directionHorizonOnly:true,
      turnbackFutureCovered:false,clearanceProven:false,admissionSupported:false});
    if(!Number.isFinite(travel)||travel<0||travel>32)return out('invalid-travel');
    if(!Number.isFinite(offset)||offset<0||offset>128||offset+travel>128)return out('invalid-window-offset');
    if(!tr||!fleet.includes(tr)||tr.parked||tr.gone||tr.source!=='sim'||!tr.path||
       ![1,-1].includes(tr.dir)||!Number.isFinite(tr.s)||serviceRepresented(tr)||
       typeof RailGeometry==='undefined'||typeof RailGeometry.trackBounds!=='function'||
       typeof VehicleGeometry==='undefined')return out('unsupported-source');
    const p=tr.path,start=p.serviceStart??p.startS??0,end=p.endS??p.len;
    if(![start,end,p.len].every(Number.isFinite)||start<0||end>p.len||start>end||
       tr.s<start||tr.s>end||!Array.isArray(p.cum)||p.cum.length<2||p.cum.length>10000||
       !Array.isArray(p.pts)||p.pts.length!==p.cum.length||p.pts.some(q=>!Array.isArray(q)||q.length<2||!Number.isFinite(q[0])||!Number.isFinite(q[1]))||p.cum[0]!==0||p.cum.at(-1)!==p.len||
       p.cum.some((v,i)=>!Number.isFinite(v)||(i>0&&v<=p.cum[i-1])))return out('path-domain');
    if(prospective){geometryS=turnback(tr);geometryDir=-tr.dir;}
    sourceTurnback=geometryDir>0?end:start;
    const remaining=(sourceTurnback-geometryS)*geometryDir;
    windowEndOffset=offset+travel;
    if(offset>remaining||windowEndOffset>remaining)return out('turnback-limit');
    // Preserve the exact service tip and reuse a shared absolute offset
    // for adjoining pages, so their station endpoints are identical.
    windowStart=offset===remaining?sourceTurnback:geometryS+geometryDir*offset;
    const dst=windowEndOffset===remaining?sourceTurnback:geometryS+geometryDir*windowEndOffset;
    windowEnd=dst;
    if(![windowStart,dst].every(Number.isFinite)||windowStart<start||windowStart>end||dst<start||dst>end)return out('path-domain');
    actorGeneration=tramPathIdentity(tr);if(actorGeneration===null)return out('actor-generation');
    const dv=new DataView(new ArrayBuffer(8)),finite=Number.isFinite;
    function adjacent(x,d){
      if(!finite(x))throw Error('nonfinite');
      if(x===0)return d*Number.MIN_VALUE;
      dv.setFloat64(0,x);let b=dv.getBigUint64(0);b+=(x>0)===(d>0)?1n:-1n;
      dv.setBigUint64(0,b);const y=dv.getFloat64(0);if(!finite(y))throw Error('overflow');return y;
    }
    const I=x=>[x,x],O=(l,h)=>[adjacent(l,-1),adjacent(h,1)],
      sub=(x,y)=>O(x[0]-y[1],x[1]-y[0]),add=(x,y)=>O(x[0]+y[0],x[1]+y[1]);
    const mul=(x,y)=>{const a=[x[0]*y[0],x[0]*y[1],x[1]*y[0],x[1]*y[1]];return O(Math.min(...a),Math.max(...a));};
    const union=(a,b)=>a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
    const dimensions=VehicleGeometry.size('tram');
    if(!dimensions||![dimensions.l,dimensions.w].every(x=>finite(x)&&x>0))return out('body-domain');
    // Pad both rectangle axes by .03, then allow any heading. This also covers
    // bogie heading changes at the inset service tips without a heading forecast.
    const radius=adjacent(Math.hypot(dimensions.l+.03,dimensions.w+.03)+1e-8,1);
    function segment(i,lo,hi,dir){
      const base=p.cum[i],seg=Math.max(1e-6,p.cum[i+1]-base);
      const d=sub([lo,hi],I(base)),t=O(d[0]/seg,d[1]/seg);
      const rail=p.tracks?.[i];
      if(!rail){
        const x=add(I(p.pts[i][0]),mul(sub(I(p.pts[i+1][0]),I(p.pts[i][0])),t));
        const y=add(I(p.pts[i][1]),mul(sub(I(p.pts[i+1][1]),I(p.pts[i][1])),t));
        return [x[0],y[0],x[1],y[1]];
      }
      const z=rail.forward?t:sub(I(1),t),side=rail.forward?dir:-dir;
      // Exact physical segment guarantees samplePath t in [0,1] before
      // outward rounding. Only clip arithmetic overshoot at true seams.
      const exact=[(lo-base)/seg,(hi-base)/seg].map(x=>rail.forward?x:1-x);
      if(exact.some(x=>x<0||x>1))throw Error('parameter-domain');
      const b=RailGeometry.trackBounds(rail.run,Math.max(0,z[0]),Math.min(1,z[1]),side);
      if(!b.complete)throw Error(b.reason||'rail-unknown');
      return b.center;
    }
    const low=Math.min(windowStart,dst),high=Math.max(windowStart,dst),spans=[];
    for(let i=0;i<p.cum.length-1;i++){
      const lo=Math.max(low,p.cum[i]),hi=Math.min(high,p.cum[i+1]);if(hi<lo)continue;
      const n=Math.max(1,Math.ceil((hi-lo)/Math.min(maxSectionLength,(p.cum[i+1]-p.cum[i])*.2)));
      if(spans.length+n>maxSections)return out('section-limit');
      for(let k=0;k<n;k++)spans.push([i,k===0?lo:lo+(hi-lo)*k/n,k===n-1?hi:lo+(hi-lo)*(k+1)/n]);
    }
    const rows=[],unknown=[];
    for(const [i,lo,hi] of spans){
      try{
        let b=segment(i,lo,hi,geometryDir);
        // pointAt blends opposite directional centres only within .1 of
        // inset service tips. Convex union covers that taper; both branches
        // at a cum seam are also included (zero-width adjacent sections).
        if(start>0&&lo-start<.1||end<p.len&&end-hi<.1)b=union(b,segment(i,lo,hi,-geometryDir));
        if(!b.every(finite))throw Error('nonfinite-centre');
        const center=Object.freeze([adjacent(b[0]-1e-8,-1),adjacent(b[1]-1e-8,-1),
          adjacent(b[2]+1e-8,1),adjacent(b[3]+1e-8,1)]);
        const box=Object.freeze([adjacent(center[0]-radius,-1),adjacent(center[1]-radius,-1),
          adjacent(center[2]+radius,1),adjacent(center[3]+radius,1)]);
        rows.push(Object.freeze({segment:i,lo,hi,center,box}));
      }catch(err){
        unknown.push(Object.freeze({segment:i,lo,hi,reason:typeof err?.message==='string'&&err.message.length<=64?err.message:'geometry-unknown'}));
      }
    }
    if(!spans.length)return out('path-domain');
    return out(unknown.length?'geometry-unknown':'bounded',rows,unknown);
  }
  // Nominal samples of the exact simulated directional path. No extrapolation
  // through platform dwell, cab reversal, or uncontrolled live observations.
  function previewTramMovement(tr,travel,{maxSamples=256}={}){
    if(!Number.isInteger(maxSamples)||maxSamples<2||maxSamples>256)
      throw new RangeError('Invalid tram movement sample bound');
    const out=(reason,rows=[])=>Object.freeze({actorId:tr.id,sourceClock:clock,
      sourceS:tr.s,sourceDir:tr.dir,requestedTravel:travel,stopReason:reason,
      rows:Object.freeze(rows),sampledOnly:true,clearanceProven:false,admissionSupported:false});
    if(!Number.isFinite(travel)||travel<0)return out('invalid-travel');
    if(!fleet.includes(tr)||tr.parked||tr.source!=='sim'||!tr.path||![1,-1].includes(tr.dir)||
       !Number.isFinite(tr.s)||!Number.isFinite(tr.speed)||tr.speed<=0||
       !Number.isFinite(tr.dwell)||tr.dwell>0||tr.boarders||
       serviceRepresented(tr))return out('unsupported-source');
    const lo=tr.path.serviceStart??tr.path.startS??0,hi=tr.path.endS??tr.path.len;
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||tr.s<lo||tr.s>hi)
      return out('unsupported-source');
    const remaining=(turnback(tr)-tr.s)*tr.dir;
    if(travel>remaining)return out('turnback-limit');
    if(tr.path.stops.some(st=>{
      const d=(st.s-tr.s)*tr.dir;
      return d>0&&d<travel;
    }))return out('platform-limit');
    const count=Math.ceil(travel/.005);
    if(count+1>maxSamples)return out('sample-limit');
    const rows=[];
    for(let i=0;i<=count;i++){
      const d=count?travel*i/count:0,s=tr.s+tr.dir*d,p=pointAt(tr.path,s,tr.dir);
      const ang=Math.atan2(p.dy*tr.dir,p.dx*tr.dir);
      if(![p.x,p.y,ang].every(Number.isFinite))return out('invalid-pose');
      rows.push(Object.freeze({travel:d,s,x:p.x,y:p.y,ang}));
    }
    return out('sampled',rows);
  }
  // Serialize only the exact old-snapshot turnout decisions already made by
  // railTraffic. Do not recalculate arbitration or retain mutable tram/path
  // references. An inside row is the existing room proxy, not rear clearance.
  function snapshotTurnoutRequests(rows,ready,turnoutLimits,combinedLimits){
    const out=(complete,requests=[])=>Object.freeze({sourceClock:clock,complete,
      requests:Object.freeze(requests),rearClearProven:false,admissionSupported:false});
    if(rows.length>32)return out(false);
    const requests=[];
    for(const q of rows.slice().sort((a,b)=>a.arrival-b.arrival||a.tr.id.localeCompare(b.tr.id))){
      if(!Number.isFinite(q.room)||!Number.isFinite(q.arrival)||
         !Number.isFinite(q.tr.s)||![1,-1].includes(q.tr.dir)||typeof q.arm!=='string')return out(false);
      const eligible=ready.includes(q),limit=turnoutLimits.get(q.tr),combined=combinedLimits.get(q.tr);
      const tr=q.tr,distance=Number.isFinite(tr.travelDistance)?tr.travelDistance:null;
      const terminalRoom=tr.path.terminal?terminalDistance(tr):null;
      requests.push(Object.freeze({actorId:tr.id,arm:q.arm,arrival:q.arrival,
        room:q.room,positionClass:q.room< -1e-8?'inside':'pending',s:tr.s,dir:tr.dir,
        measuredTravel:distance,terminalDistance:terminalRoom,eligible,
        turnoutLimited:!!limit,turnoutLimitRoom:limit?.room??null,
        turnoutOwner:limit?.owner??null,combinedLimitRoom:combined?.room??null,
        combinedSection:combined?.section??null}));
    }
    return out(true,requests);
  }
  function turnback(tr){
    return tr.dir>0?(tr.path.endS??tr.path.len):(tr.path.serviceStart??tr.path.startS??0);
  }
  // Read actual native offered travel and later movement acknowledgment.
  // This prerequisite cannot cap, release or select an actor.
  const INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED=false;
  let nativeRailOfferActor=null,nativeRailOfferCurrent=null,nativeRailOfferLast=null,nativeRailOfferIdentity=null;
  function clearNativeRailOffers(){nativeRailOfferActor=null;nativeRailOfferCurrent=null;nativeRailOfferLast=null;nativeRailOfferIdentity=null;}
  function nativeRailOfferLifecycle(){const t=nativeRailOfferActor,i=nativeRailOfferIdentity;if(t&&(!i||!railCapIdentity(t)||i.generation!==tramPathIdentity(t)||i.path!==t.path||i.dir!==t.dir))clearNativeRailOffers();}
  function requestNativeRailOffers(tr){
    if(!INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED||nativeRailOfferActor||!railCapIdentity(tr))return false;
    nativeRailOfferActor=tr;nativeRailOfferIdentity={generation:tramPathIdentity(tr),path:tr.path,dir:tr.dir};return true;
  }
  function nativeRailOfferBegin(tr,dt){
    if(tr!==nativeRailOfferActor)return;
    nativeRailOfferCurrent={actor:tr,generation:tramPathIdentity(tr),clock,epoch:INTERLOCK_FRAME_CAPTURE_ENABLED?lastInterlockFrame?.epoch??null:null,dt,s:tr.s,dir:tr.dir,
      path:tr.path,offered:null,priorDistance:tr.travelDistance||0};
  }
  function nativeRailOfferAmount(tr,travel){
    const q=nativeRailOfferCurrent;
    if(q?.actor===tr&&q.clock===clock)q.offered=Number.isFinite(travel)&&travel>=0?travel:null;
  }
  function nativeRailOfferFinish(tr){
    const q=nativeRailOfferCurrent;
    if(!q||q.actor!==tr)return;
    const actual=(tr.travelDistance||0)-q.priorDistance;
    nativeRailOfferLast=Object.freeze({key:'rail:'+tr.id,generation:q.generation,sourceClock:q.clock,sourcePreadvanceEpoch:q.epoch,commonPreadvanceFrame:false,temporalCoherenceProven:false,step:q.dt,
      sourceS:q.s,sourceDir:q.dir,offered:q.offered,actual:Number.isFinite(actual)?actual:null,
      afterS:tr.s,afterDir:tr.dir,afterGeneration:tramPathIdentity(tr),
      complete:q.generation!==null&&q.generation===tramPathIdentity(tr)&&q.path===tr.path&&q.dir===tr.dir&&q.offered!==null&&Number.isFinite(actual),
      capApplied:false,admissionSupported:false});
    nativeRailOfferCurrent=null;
  }
  function nativeRailOfferObservation(){return nativeRailOfferLast;}

  // Dormant closed-roster rolling interlock; actual native request
  // matrices and source-issued road geometry are the only issuers.
  const INTERLOCK_PAIRED_RAIL_ENABLED=false;
  let pairedRail=null,pairedSnapshots=null;
function pairedDetectorIntervals(tr,lo,hi=lo){
const p=tr.path,rows=[],eps=1e-8,d=tr.dir;
const valid=(...v)=>v.every(Number.isFinite);
const overlap=(a,b,l,h)=>Math.max(a,b)+eps>=l&&Math.min(a,b)-eps<=h;
const affine=(origin,sign,l,h)=>!valid(origin,sign,l,h)||Math.abs(sign)!==1||l>h||overlap((lo-origin)*sign,(hi-origin)*sign,l,h);
const corridor=(q)=>q&&(q.dir==null||q.dir===d)&&affine(q.origin,q.sign,q.low-(d===q.sign?.3:0),q.high+(d===q.sign?0:.3));
for(const k of ['uasg','merge','returnMerge','market','northBend','westEnd','eastEnd','southEnd','loopCurveEnd','northEast','eastern','northCrossing','vazrazhdane','botev'])
if(corridor(p[k]))rows.push(k);
if(p.terminal){
const out=d===p.terminal,end=turnoutEnd(tr),l=TURNOUT_WEST-(out?.3:0),h=end+(out?0:.3);
if(!valid(l,h,p.len)||![-1,1].includes(p.terminal)||overlap(terminalDistance(tr,lo),terminalDistance(tr,hi),l,h))rows.push('terminal-square');
if(Math.min(terminalDistance(tr,lo),terminalDistance(tr,hi))-eps<=TERMINAL_LIMIT+(out?0:.3))rows.push('terminal');
}
const q=p.square;
if(q&&(!valid(q.low,q.high)||q.low>q.high||overlap(lo,hi,q.low-(d>0?.3:0),q.high+(d<0?.3:0))))rows.push('square');
const w=p.western;
if(w){
if(affine(w.origin,w.sign,w.low-(d===w.sign?.3:0),w.high+(d===w.sign?0:.3)))rows.push('western');
if(w.single&&(!valid(w.origin,w.sign,w.high)||Math.abs(w.sign)!==1||Math.min((lo-w.origin)*w.sign,(hi-w.origin)*w.sign)-eps<=w.high+(d===w.sign?0:.3)))rows.push('singleLead');
}
const x=p.loopCrossing;
if(x){const curve=x.arm==='curve',forward=d===x.sign,l=curve?(forward?-.55:-3.1):(forward?-4.35:-1.85);if(corridor({...x,low:l,high:curve?1.65:.7}))rows.push('loop');}
const z=p.block;if(z&&affine(z.origin,z.sign,z.low-(d===z.sign?.3:0),z.high+(d===z.sign?0:.3)))rows.push('block');
return rows;
}

  function pairedBoxesDisjoint(a,b){return a.every(x=>b.every(y=>x[2]<y[0]||y[2]<x[0]||x[3]<y[1]||y[3]<x[1]));}
  const INTERLOCK_PAIRED_COMPOSITE_RAIL_ENABLED=false;
  function pairedCompositeHeld(p){
    return p.caps.every(k=>pairedRailSame(k)&&k.ack&&Math.abs(k.actor.s-k.target)<=1e-10&&
      !p.raw.some(q=>q.tr===k.actor)&&!pairedDetectorIntervals(k.actor,k.actor.s).length);
  }
  function pairedCompositeScan(p,offer){
    if(!offer?.proof.complete||!pairedCompositeHeld(p))return null;
    const [a,b]=p.caps,dim=VehicleGeometry.size('tram'),radius=Math.hypot(dim.l+.03,dim.w+.03)+1e-8,
      ha=railCapBounds(a.actor,0),hb=railCapBounds(b.actor,0);
    if(!ha||!hb||!pairedBoxesDisjoint(offer.proof.rows,[...ha,...hb].map(q=>q.box)))return null;
    const remaining=Math.min(16,(turnback(a.actor)-a.actor.s)*a.dir-(radius+.3)),rows=railCapBounds(a.actor,remaining),
      exit=railCapEntryExit(a.actor)?.exit;
    if(!rows||!Number.isFinite(exit))return null;
    const target=pairedTarget(a.actor,rows,[offer.proof.receiver,...hb.map(q=>q.box)],a.actor.s,true);
    return target&&(target.s-exit)*a.dir>radius?Object.freeze({target:target.s,exit,radius,rows:Object.freeze(target.rows.slice())}):null;
  }
  function pairedCompositeEpoch(offer){const p=pairedRail;return p&&(p.composite===offer||p.status==='region'&&p.region?.offer===offer)?p.epoch:null;}
  function pairedCompositePermission(offer,rendererRows){
    const p=pairedRail;
    if(INTERLOCK_PAIRED_REGION_ENABLED&&p?.status==='region'&&p.region?.offer===offer){
      const [a,b]=p.caps,q=p.region;
      return p.rawClock===clock&&p.epoch===lastInterlockFrame?.epoch&&pairedRegionCurrent(p)&&pairedHeld(a,p)&&
        Array.isArray(rendererRows)&&rendererRows.length===2&&
        rendererRows.filter(v=>pairedSnapshotCurrent(v,a,p)).length===1&&
        rendererRows.filter(v=>pairedSnapshotCurrent(v,{...b,dir:q.dir},p)).length===1;
    }
    return INTERLOCK_PAIRED_COMPOSITE_RAIL_ENABLED&&p?.status==='composite-road'&&p.composite===offer&&
      p.rawClock===clock&&p.epoch===lastInterlockFrame?.epoch&&Array.isArray(rendererRows)&&rendererRows.length===p.caps.length&&
      p.caps.every(k=>pairedHeld(k,p)&&rendererRows.filter(q=>pairedSnapshotCurrent(q,k,p)).length===1);
  }
  function pairedRailSame(k){return fleet.includes(k.actor)&&k.generation===tramPathIdentity(k.actor)&&k.path===k.actor.path&&k.dir===k.actor.dir;}
  function pairedPlanRail(tr,target,rows,minClear){
    return {actor:tr,generation:tramPathIdentity(tr),path:tr.path,dir:tr.dir,target,rows,
      minClear,ack:null,latest:null,attempt:null,applied:false};
  }
  function pairedTarget(tr,rows,obstacles,minimum,allowDetectors){
    const order=rows.slice().sort((a,b)=>tr.dir>0?a.lo-b.lo||a.hi-b.hi:b.hi-a.hi||b.lo-a.lo);
    let target=null,used=[];
    for(const r of order){
      if(!pairedBoxesDisjoint([r.box],obstacles))break;
      const s=tr.dir>0?r.hi:r.lo;
      if(!allowDetectors&&pairedDetectorIntervals(tr,r.lo,r.hi).length)break;
      used.push(r);
      if((s-minimum)*tr.dir>1e-8&&!pairedDetectorIntervals(tr,s).length&&
         !tr.path.stops.some(q=>Math.abs(q.s-s)<=1e-8))target={s,rows:used.slice(),box:r.box};
    }
    return target;
  }
  const INTERLOCK_PAIRED_PLATFORM_ENABLED=false;
  function pairedPlatformPlan(p,road){
    const [a,b]=p.caps,t=b.actor;
    if(!INTERLOCK_PAIRED_PLATFORM_ENABLED||!road?.valid||!road.receiverOnly||road.ownerCount!==0||
       road.receiverAck!==p.firstReceiver||!pairedCompositeHeld(p)||
       !p.caps.every(k=>k.latest?.epoch===p.epoch-1&&k.latest?.afterS===k.actor.s))return null;
    const next=t.path.stops.filter(q=>(q.s-t.s)*t.dir>1e-8).sort((a,b)=>(a.s-b.s)*t.dir)[0],
      tip=turnback(t),travel=next?(next.s-t.s)*t.dir:null;
    if(!next||!Number.isFinite(travel)||travel<=0||travel>32||(tip-next.s)*t.dir<=1e-8)return null;
    const rows=railCapBounds(t,travel),held=railCapBounds(a.actor,0);
    if(!rows||!held||!pairedBoxesDisjoint(rows.map(q=>q.box),[road.receiverAck.box,...held.map(q=>q.box)]))return null;
    return {actor:t,generation:b.generation,path:b.path,dir:b.dir,start:t.s,startTravel:t.travelDistance||0,
      stop:next,arrival:null,firstMotion:null,rows,receiver:road.receiverAck,epoch:p.epoch,nativeRequests:new Set()};
  }
  function pairedPlatformCurrent(p){
    const q=p.platform,t=q?.actor,[a,b]=p.caps;
    return !!q&&t===b.actor&&pairedRailSame(a)&&pairedRailSame(b)&&q.generation===tramPathIdentity(t)&&
      q.path===t.path&&q.dir===t.dir&&Number.isFinite(t.s)&&
      (t.s-q.start)*q.dir>=0&&(q.stop.s-t.s)*q.dir>=0&&Math.abs(a.actor.s-a.target)<=1e-10&&
      !p.raw.some(r=>r.tr===a.actor)&&!pairedDetectorIntervals(a.actor,a.actor.s).length;
  }
  function pairedPlatformAck(p,tr,s,dir){
    const q=p.platform;
    if(!pairedPlatformCurrent(p)||dir!==q.dir||tr!==q.actor||(tr.s-s)*dir<0)throw Error('controlled paired platform movement invalid');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!q.firstMotion)q.firstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved,capApplied:false});
    if(tr.s===q.stop.s){
      if(tr.at!==q.stop||!(tr.dwell>0)||!q.firstMotion||
         Math.abs((tr.travelDistance||0)-q.startTravel-(q.stop.s-q.start)*q.dir)>1e-8)
        throw Error('controlled paired native platform arrival invalid');
      q.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:q.stop.n??null,measuredTravel:(tr.travelDistance||0)-q.startTravel,nativeRequests:Object.freeze([...q.nativeRequests])});
      p.status='old-platform-arrived';
    }
  }
  const INTERLOCK_PAIRED_TURNBACK_ENABLED=false;
  function pairedReturnPlan(p,road){
    const q=p.platform,[a,b]=p.caps,t=b.actor;
    if(!INTERLOCK_PAIRED_TURNBACK_ENABLED||!q?.arrival||!road?.valid||!road.receiverOnly||
       road.receiverAck!==q.receiver||road.ownerCount!==0||!pairedPlatformCurrent(p)||t.at!==q.stop||!(t.dwell>0)||
       a.latest?.epoch!==p.epoch-1||a.latest?.afterS!==a.actor.s)return null;
    const tip=turnback(t),rev=-t.dir,next=t.path.stops.filter(st=>(st.s-tip)*rev>1e-8).sort((a,b)=>(a.s-b.s)*rev)[0];
    if(next!==q.stop)return null;
    const beforeTravel=(tip-t.s)*t.dir,afterTravel=(next.s-tip)*rev;
    if(!(beforeTravel>0&&beforeTravel<=32&&afterTravel>0&&afterTravel<=32))return null;
    const before=railCapBounds(t,beforeTravel),after=previewTramTurnbackWindow(t,0,afterTravel),held=railCapBounds(a.actor,0);
    if(!before||!held||!after.complete||after.actorGeneration!==b.generation||after.sourceClock!==clock||
       after.sourceS!==t.s||after.sourceDir!==t.dir||after.geometryS!==tip||after.geometryDir!==rev||
       after.windowStart!==tip||after.windowEnd!==next.s||
       !pairedBoxesDisjoint(before.concat(after.rows).map(r=>r.box),[road.receiverAck.box,...held.map(r=>r.box)]))return null;
    return {actor:t,generation:b.generation,path:b.path,dir:t.dir,rev,tip,stop:next,start:t.s,startTravel:t.travelDistance||0,
      beforeTravel,afterTravel,before:Object.freeze(before.slice()),after,receiver:road.receiverAck,reversal:null,firstReverse:null,arrival:null,
      sourceEpoch:p.epoch,nativeRequests:new Set()};
  }
  function pairedReturnCurrent(p){
    const q=p.returnPlan,[a,b]=p.caps,t=q?.actor;
    if(!q||t!==b.actor||!pairedRailSame(a)||!fleet.includes(t)||tramPathIdentity(t)!==q.generation||
       t.path!==q.path||!Number.isFinite(t.s)||Math.abs(a.actor.s-a.target)>1e-10||
       p.raw.some(r=>r.tr===a.actor)||pairedDetectorIntervals(a.actor,a.actor.s).length)return false;
    return q.reversal?t.dir===q.rev&&(t.s-q.tip)*q.rev>=0&&(q.stop.s-t.s)*q.rev>=0:
      t.dir===q.dir&&(t.s-q.start)*q.dir>=0&&(q.tip-t.s)*q.dir>=0;
  }
  function pairedReturnAck(p,tr,s,dir){
    const q=p.returnPlan,[a,b]=p.caps;
    if(tr!==q.actor||tr.path!==q.path||tramPathIdentity(tr)!==q.generation)throw Error('controlled paired return identity invalid');
    if(!q.reversal&&tr.dir!==dir){
      if(dir!==q.dir||tr.dir!==q.rev||tr.s!==q.tip||(tr.s-s)*dir<0||
         Math.abs((tr.travelDistance||0)-q.startTravel-q.beforeTravel)>1e-8)
        throw Error('controlled paired unexpected native reversal');
      const actual=previewTramBodyWindow(tr,0,q.afterTravel);
      if(!actual.complete||actual.actorGeneration!==q.generation||actual.sourceS!==q.tip||actual.sourceDir!==q.rev||
         JSON.stringify(actual.rows)!==JSON.stringify(q.after.rows))throw Error('controlled paired prospective reversal geometry mismatch');
      q.reversal=Object.freeze({epoch:p.epoch,clock,s:tr.s,dirBefore:dir,dirAfter:tr.dir,measuredTravel:(tr.travelDistance||0)-q.startTravel,rows:actual.rows.length});
      return;
    }
    if(!pairedReturnCurrent(p)||dir!==tr.dir||(tr.s-s)*dir<0)throw Error('controlled paired return movement invalid');
    const moved=(tr.s-s)*dir;
    if(q.reversal&&moved>1e-8&&!q.firstReverse)q.firstReverse=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved,capApplied:false});
    if(q.reversal&&tr.s===q.stop.s){
      if(tr.at!==q.stop||!(tr.dwell>0)||!q.firstReverse||
         Math.abs((tr.travelDistance||0)-q.startTravel-q.beforeTravel-q.afterTravel)>1e-8)
        throw Error('controlled paired native return arrival invalid');
      q.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dir:tr.dir,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:q.stop.n??null,measuredTravel:(tr.travelDistance||0)-q.startTravel,nativeRequests:Object.freeze([...q.nativeRequests])});
      p.status='old-return-arrived';
    }
  }
  // Controlled, source-owned disjoint local continuation. The free rail
  // remains native: no synthetic cap or section withdrawal is issued.
  const INTERLOCK_PAIRED_REGION_ENABLED=false;
  function pairedRegionPlan(p,road){
    const r=p.returnPlan,[a,b]=p.caps,t=b.actor;
    if(!INTERLOCK_PAIRED_REGION_ENABLED||!r?.arrival||!pairedReturnCurrent(p)||
       t.dir!==r.rev||t.at!==r.stop||t.s!==r.stop.s||!(t.dwell>0)||
       !road?.valid||!road.receiverOnly||road.ownerCount!==0||road.receiverAck!==r.receiver||
       a.latest?.epoch!==p.epoch-1||a.latest?.afterS!==a.actor.s||
       !a.ack||a.latest.generation!==a.generation)return null;
    const stop=t.path.stops.filter(st=>(st.s-t.s)*t.dir>1e-8).sort((a,b)=>(a.s-b.s)*t.dir)[0],
      tip=turnback(t),travel=stop?(stop.s-t.s)*t.dir:null;
    if(!stop||!Number.isFinite(travel)||travel<=0||travel>32||(tip-stop.s)*t.dir<=1e-8)return null;
    const rows=railCapBounds(t,travel),held=railCapBounds(a.actor,0);
    if(!rows||!held||!pairedBoxesDisjoint(rows.map(v=>v.box),[road.receiverAck.box,...held.map(v=>v.box)]))return null;
    const block=t.path.loopCurveEnd;
    if(!block||![block.origin,block.low,block.high,block.sign].every(Number.isFinite)||![-1,1].includes(block.sign)||block.low>block.high)return null;
    const request=corridorRequest(t,block);
    if(!request||request.room>=-1e-8||!p.raw.some(v=>v.tr===t&&v.arm===request.arm))return null;
    const exit=block.origin+block.sign*(t.dir===block.sign?block.high:block.low),
      radius=Math.hypot(VehicleGeometry.size('tram').l+.03,VehicleGeometry.size('tram').w+.03)+1e-8;
    if((exit-t.s)*t.dir<=0||(stop.s-exit)*t.dir<=radius)return null;
    const offer=Drivers.pairedRegionRoadOffer();
    if(!offer)return null;
    if(!offer.repeat||offer.source!==road.receiverAck||!offer.proof.complete||
       !pairedBoxesDisjoint(offer.proof.rows.concat([offer.proof.receiver]),[...rows,...held].map(v=>v.box))){
      if(!Drivers.pairedRegionRoadRefused(offer))throw Error('controlled region refusal cleanup');
      return null;
    }
    return {offer,actor:t,path:t.path,generation:tramPathIdentity(t),dir:t.dir,start:t.s,startTravel:t.travelDistance||0,
      stop,rows:Object.freeze(rows.slice()),held:Object.freeze(held.slice()),exit,radius,sectionArm:request.arm,sourceEpoch:p.epoch,
      firstMotion:null,sectionExit:null,roadArrival:null,arrival:null,nativeRequests:new Set()};
  }
  function pairedRegionCurrent(p){
    const q=p.region,[a,b]=p.caps,t=q?.actor;
    return !!q&&t===b.actor&&pairedRailSame(a)&&railCapIdentity(t)&&t.path===q.path&&tramPathIdentity(t)===q.generation&&
       t.dir===q.dir&&Number.isFinite(t.travelDistance)&&Math.abs(t.travelDistance-q.startTravel-(t.s-q.start)*q.dir)<=1e-8&&(t.s-q.start)*q.dir>=0&&(q.stop.s-t.s)*q.dir>=0&&Math.abs(a.actor.s-a.target)<=1e-10&&
       !p.raw.some(r=>r.tr===a.actor)&&!pairedDetectorIntervals(a.actor,a.actor.s).length;
  }
  function pairedRegionRoadComplete(q,road){
    const proof=q.offer.proof,ids=proof.moves.map(m=>m.node),required=proof.moves.filter(m=>m.required).map(m=>m.node),
      transitions=road.compositeTransitions;
    return road.valid&&road.receiverOnly&&road.ownerCount===0&&road.composite===q.offer&&
      road.receiverAck?.box===proof.receiver&&required.every(id=>road.compositeClaims.includes(id))&&road.compositeClaims.every(id=>ids.includes(id))&&
      road.compositeClaimProof.length===road.compositeClaims.length&&road.compositeClaimProof.every(v=>road.compositeClaims.includes(v.id)&&Number.isFinite(v.clearAt)&&Number.isFinite(v.releasedAt)&&v.releasedAt>=v.clearAt-1e-8)&&
      road.compositeSelectedSecond&&transitions.length===2&&transitions.every((v,i)=>v.from===proof.route[i].stableId&&v.to===proof.route[i+1].stableId&&Number.isFinite(v.distance))&&
      transitions[1].distance>transitions[0].distance;
  }
  function pairedRegionPrepare(p,road,all){
    const q=p.region;
    if(!pairedRegionCurrent(p)||!road?.valid||!['receiver','composite'].includes(road.status))throw Error('controlled region source lost');
    if(road.status==='receiver'&&road.receiverAck!==q.offer.source){
      if(!pairedRegionRoadComplete(q,road))throw Error('controlled region new receiver invalid');
      if(q.roadArrival&&q.roadArrival.receiver!==road.receiverAck)throw Error('controlled region receiver receipt changed');
      if(!q.roadArrival)q.roadArrival=Object.freeze({epoch:p.epoch,receiver:road.receiverAck,claims:road.compositeClaims,claimProof:road.compositeClaimProof,transitions:road.compositeTransitions,next:road.next});
    }else if(road.status==='composite'&&road.composite!==q.offer)throw Error('controlled region foreign travel');
    if(q.arrival){
      if(q.actor.at!==q.stop||!(q.actor.dwell>p.dt))throw Error('controlled region native dwell ended before handoff');
    }
    for(const row of all)if(row.tr===q.actor)q.nativeRequests.add(row.arm);
    // Actual absence at this preadvance epoch and a conservative station
    // margin. No synthetic owner release and no geometric rear inference.
    if(!q.sectionExit&&(q.actor.s-q.exit)*q.dir>q.radius&&
       !corridorRequest(q.actor,q.actor.path.loopCurveEnd)&&
       !all.some(r=>r.tr===q.actor&&r.arm===q.sectionArm))
      q.sectionExit=Object.freeze({epoch:p.epoch,clock,s:q.actor.s,exit:q.exit,margin:(q.actor.s-q.exit)*q.dir,
        nativeRequests:all.filter(r=>r.tr===q.actor).map(r=>r.arm),physicalRearProven:false});
  }
  function pairedRegionAck(p,tr,s,dir){
    const q=p.region;
    if(!pairedRegionCurrent(p)||tr!==q.actor||dir!==q.dir||(tr.s-s)*dir<0)throw Error('controlled region native movement invalid');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!q.firstMotion)q.firstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved,capApplied:false});
    if(tr.s===q.stop.s&&!q.arrival){
      if(!q.sectionExit||!q.firstMotion||tr.at!==q.stop||!(tr.dwell>0)||
         Math.abs((tr.travelDistance||0)-q.startTravel-(q.stop.s-q.start)*q.dir)>1e-8)
        throw Error('controlled region boundary without complete road and rail handoff');
      q.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dir:tr.dir,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:q.stop.n??null,measuredTravel:(tr.travelDistance||0)-q.startTravel,nativeRequests:Object.freeze([...q.nativeRequests])});
    }
    if(q.arrival&&q.roadArrival)p.status='region-arrived';
  }
  const INTERLOCK_FAN_RAIL_TRAVEL_ENABLED=false;
  function pairedFanRailPlan(p,road){
    const q=p.region,[a,b]=p.caps,t=b.actor;
    if(!INTERLOCK_FAN_RAIL_TRAVEL_ENABLED||!q?.arrival||!q.roadArrival||!pairedRegionCurrent(p)||
       !road?.valid||!road.receiverOnly||road.ownerCount!==0||road.receiverAck!==q.roadArrival.receiver||
       t.at!==q.stop||t.s!==q.stop.s||!(t.dwell>0)||a.latest?.epoch!==p.epoch-1||
       a.latest?.afterS!==a.actor.s||a.latest.generation!==a.generation||!a.ack)return null;
    const stop=t.path.stops.filter(st=>(st.s-t.s)*t.dir>1e-8).sort((a,b)=>(a.s-b.s)*t.dir)[0],
      tip=turnback(t),travel=stop?(stop.s-t.s)*t.dir:null;
    if(!stop||!Number.isFinite(travel)||travel<=0||travel>32||(tip-stop.s)*t.dir<=1e-8)return null;
    const rows=railCapBounds(t,travel),held=railCapBounds(a.actor,0);
    if(!rows||!held||!pairedBoxesDisjoint(rows.map(v=>v.box),[road.receiverAck.box,...held.map(v=>v.box)]))return null;
    const offer=Drivers.pairedFanTravelOffer();
    if(!offer)return null;
    if(offer.source!==road.receiverAck||offer.generation!==road.generation||
       !pairedBoxesDisjoint(offer.family.paths.flatMap(v=>v.rows.concat([v.receiver])),[...rows,...held].map(v=>v.box))){
      if(!Drivers.pairedFanTravelRefused(offer))throw Error('controlled fan source refusal cleanup');
      return null;
    }
    return {offer,actor:t,path:t.path,generation:tramPathIdentity(t),dir:t.dir,start:t.s,startTravel:t.travelDistance||0,
      stop,rows:Object.freeze(rows.slice()),held:Object.freeze(held.slice()),sourceEpoch:p.epoch,
      firstMotion:null,arrival:null,roadArrival:null};
  }
  function pairedFanRailCurrent(p){
    const q=p.fan,[a,b]=p.caps,t=q?.actor;
    return !!q&&t===b.actor&&pairedRailSame(a)&&railCapIdentity(t)&&t.path===q.path&&tramPathIdentity(t)===q.generation&&
       t.dir===q.dir&&Number.isFinite(t.travelDistance)&&Math.abs(t.travelDistance-q.startTravel-(t.s-q.start)*q.dir)<=1e-8&&
       (t.s-q.start)*q.dir>=0&&(q.stop.s-t.s)*q.dir>=0&&Math.abs(a.actor.s-a.target)<=1e-10&&
       !p.raw.some(r=>r.tr===a.actor)&&!pairedDetectorIntervals(a.actor,a.actor.s).length;
  }
  function pairedFanRailPrepare(p,road){
    const q=p.fan,f=road?.fanTravel;
    if(!pairedFanRailCurrent(p)||!road?.valid||!['receiver','fan'].includes(road.status))throw Error('controlled fan rail/road source lost');
    if(road.status==='fan'&&f?.offer!==q.offer)throw Error('controlled fan foreign travel');
    if(road.receiverOnly&&road.receiverAck===q.offer.source&&p.epoch!==q.sourceEpoch)throw Error('controlled fan source not accepted on expected road substep');
    if(q.roadArrival&&(!road.receiverOnly||road.receiverAck!==q.roadArrival.receiver))throw Error('controlled fan receiver receipt changed');
    if(road.receiverOnly&&road.receiverAck!==q.offer.source){
      const path=f?.path;
      if(f?.offer!==q.offer||!q.offer.family.paths.includes(path)||road.ownerCount!==0||!road.receiverAck.fan||road.receiverAck.composite||
         road.receiverAck.box!==path.receiver||f.transitions.length!==path.moves.length||
         !path.moves.every((m,k)=>!m.required||f.claims.some(v=>v.occurrence===k&&v.id===m.node))||
         !f.claims.every(v=>path.moves[v.occurrence]?.node===v.id&&Number.isFinite(v.clearAt)&&Number.isFinite(v.releasedAt)&&v.releasedAt>=v.clearAt-1e-8)||
         !f.transitions.every((v,k)=>v.occurrence===k&&v.from===path.route[k].stableId&&v.to===path.route[k+1].stableId&&Number.isFinite(v.distance)&&(!k||v.distance>f.transitions[k-1].distance)))
        throw Error('controlled fan native receiver proof lost');
      if(!q.roadArrival)q.roadArrival=Object.freeze({epoch:p.epoch,receiver:road.receiverAck,claims:f.claims,transitions:f.transitions,choices:f.choices});
    }
    if(q.arrival&&(q.actor.at!==q.stop||!(q.actor.dwell>p.dt)))throw Error('controlled fan native dwell ended before handoff');
  }
  function pairedFanRailAck(p,tr,s,dir){
    const q=p.fan;
    if(!pairedFanRailCurrent(p)||tr!==q.actor||dir!==q.dir||(tr.s-s)*dir<0)throw Error('controlled fan native rail movement invalid');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!q.firstMotion)q.firstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved,capApplied:false});
    if(tr.s===q.stop.s&&!q.arrival){
      if(!q.firstMotion||tr.at!==q.stop||!(tr.dwell>0)||
         Math.abs((tr.travelDistance||0)-q.startTravel-(q.stop.s-q.start)*q.dir)>1e-8)
        throw Error('controlled fan native old platform arrival invalid');
      q.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dir:tr.dir,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:q.stop.n??null,measuredTravel:(tr.travelDistance||0)-q.startTravel});
    }
    if(q.arrival&&q.roadArrival&&pairedHeld(p.caps[0],p))p.status='fan-arrived';
  }
  function pairedFanTravelEpoch(offer){const p=pairedRail;return p?.status==='fan-road'&&p.fan?.offer===offer?p.epoch:null;}
  function pairedFanTravelPermission(offer,rendererRows){
    const p=pairedRail;
    if(!INTERLOCK_FAN_RAIL_TRAVEL_ENABLED||!['fan-road','fan-arrived'].includes(p?.status)||p.fan?.offer!==offer||p.rawClock!==clock||
       p.epoch!==lastInterlockFrame?.epoch||!pairedFanRailCurrent(p)||!Array.isArray(rendererRows)||rendererRows.length!==2)return false;
    const [a,b]=p.caps;
    return pairedHeld(a,p)&&rendererRows.filter(v=>pairedSnapshotCurrent(v,a,p)).length===1&&
      rendererRows.filter(v=>pairedSnapshotCurrent(v,{...b,dir:p.fan.dir},p)).length===1;
  }
  // Controlled rolling handoff: a new incoming cap is paired with an
  // uncapped native old-tram turnback. No road travel is authorized.
  const INTERLOCK_PAIRED_ROLLING_ENABLED=false;
  function pairedRollingPlan(p,road){
    const f=p.fan,[a,b]=p.caps,i=a.actor,o=b.actor;
    if(!INTERLOCK_PAIRED_ROLLING_ENABLED||!f?.arrival||!f.roadArrival||!pairedFanRailCurrent(p)||
       !road?.valid||!road.receiverOnly||road.ownerCount!==0||road.receiverAck!==f.roadArrival.receiver||
       o.at!==f.stop||o.s!==f.stop.s||!(o.dwell>0)||a.latest?.epoch!==p.epoch-1||
       a.latest.afterS!==i.s||a.latest.generation!==a.generation||!a.ack||a.heldEpoch!==p.epoch-1||
       p.raw.some(r=>r.tr===i)||pairedDetectorIntervals(i,i.s).length)return null;
    const tip=turnback(o),rev=-o.dir,stop=o.path.stops.filter(st=>(st.s-tip)*rev>1e-8).sort((x,y)=>(x.s-y.s)*rev)[0];
    const beforeTravel=(tip-o.s)*o.dir,afterTravel=stop?(stop.s-tip)*rev:null;
    if(!(beforeTravel>0&&beforeTravel<=32&&afterTravel>0&&afterTravel<=32))return null;
    const before=railCapBounds(o,beforeTravel),after=previewTramTurnbackWindow(o,0,afterTravel);
    if(!before||!after.complete||after.actorGeneration!==tramPathIdentity(o)||after.sourceClock!==clock||
       after.sourceS!==o.s||after.sourceDir!==o.dir||after.geometryS!==tip||after.geometryDir!==rev||
       after.windowStart!==tip||after.windowEnd!==stop.s)return null;
    const oldBoxes=before.concat(after.rows).map(r=>r.box),roadBox=road.receiverAck.box;
    if(!pairedBoxesDisjoint(oldBoxes,[roadBox]))return null;
    const dim=VehicleGeometry.size('tram'),radius=Math.hypot(dim.l+.03,dim.w+.03)+1e-8,
      next=i.path.stops.filter(st=>(st.s-i.s)*i.dir>1e-8).sort((x,y)=>(x.s-y.s)*i.dir)[0],
      horizon=Math.min(32,(turnback(i)-i.s)*i.dir-radius-.3,next?(next.s-i.s)*i.dir-radius-.3:Infinity);
    if(!(horizon>0&&radius>0))return null;
    const rows=railCapBounds(i,horizon);
    if(!rows)return null;
    const order=rows.slice().sort((x,y)=>i.dir>0?x.lo-y.lo||x.hi-y.hi:y.hi-x.hi||y.lo-x.lo);
    let used=[],target=null;
    for(const r of order){
      if(!pairedBoxesDisjoint([r.box],[roadBox,...oldBoxes]))break;
      used.push(r);
      const z=i.dir>0?r.hi:r.lo;
      if((z-i.s)*i.dir>1e-8&&z-radius>=0&&z+radius<=i.path.len&&
         !pairedDetectorIntervals(i,z-radius,z+radius).length)
        target={s:z,rows:Object.freeze(used.slice())};
    }
    if(!target)return null;
    return {receiver:road.receiverAck,actor:o,generation:tramPathIdentity(o),path:o.path,dir:o.dir,rev,tip,stop,
      start:o.s,startTravel:o.travelDistance||0,beforeTravel,afterTravel,before:Object.freeze(before.slice()),after,
      incoming:i,incomingStart:i.s,incomingTravel:i.travelDistance||0,previousAck:a.latest,target:target.s,rows:target.rows,radius,
      sourceEpoch:p.epoch,reversal:null,firstMotion:null,firstReverse:null,arrival:null,incomingFirstMotion:null,incomingAck:null,nativeRequests:new Set()};
  }
  function pairedRollingCurrent(p){
    const q=p.rolling,[a,b]=p.caps,t=q?.actor;
    return !!q&&t===b.actor&&q.incoming===a.actor&&pairedRailSame(a)&&railCapIdentity(t)&&
      q.generation===tramPathIdentity(t)&&q.path===t.path&&Number.isFinite(t.travelDistance)&&
      Math.abs(t.travelDistance-q.startTravel-(q.reversal?q.beforeTravel+(t.s-q.tip)*q.rev:(t.s-q.start)*q.dir))<=1e-8&&
      a.target===q.target&&(a.actor.s-q.incomingStart)*a.dir>=0&&(a.target-a.actor.s)*a.dir>=-1e-10&&
      Math.abs((a.actor.travelDistance||0)-q.incomingTravel-(a.actor.s-q.incomingStart)*a.dir)<=1e-8&&
      (q.reversal?t.dir===q.rev&&(t.s-q.tip)*q.rev>=0&&(q.stop.s-t.s)*q.rev>=0:
        t.dir===q.dir&&(t.s-q.start)*q.dir>=0&&(q.tip-t.s)*q.dir>=0);
  }
  function pairedRollingAck(p,tr,s,dir){
    const q=p.rolling;
    if(tr!==q.actor||tr.path!==q.path||tramPathIdentity(tr)!==q.generation)throw Error('controlled rolling old identity');
    if(!q.reversal&&tr.dir!==dir){
      if(dir!==q.dir||tr.dir!==q.rev||tr.s!==q.tip||(tr.s-s)*dir<0||
         Math.abs((tr.travelDistance||0)-q.startTravel-q.beforeTravel)>1e-8)throw Error('controlled rolling reversal');
      const actual=previewTramBodyWindow(tr,0,q.afterTravel);
      if(!actual.complete||actual.actorGeneration!==q.generation||actual.sourceS!==q.tip||actual.sourceDir!==q.rev||
         JSON.stringify(actual.rows)!==JSON.stringify(q.after.rows))throw Error('controlled rolling reversal geometry');
      q.reversal=Object.freeze({epoch:p.epoch,clock,s:tr.s,dirBefore:dir,dirAfter:tr.dir,rows:actual.rows.length});
      return;
    }
    if(!pairedRollingCurrent(p)||dir!==tr.dir||(tr.s-s)*dir<0)throw Error('controlled rolling old movement');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!q.firstMotion)q.firstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved});
    if(q.reversal&&moved>1e-8&&!q.firstReverse)q.firstReverse=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved});
    if(q.reversal&&tr.s===q.stop.s&&!q.arrival){
      if(!q.firstMotion||!q.firstReverse||tr.at!==q.stop||!(tr.dwell>0)||
         Math.abs((tr.travelDistance||0)-q.startTravel-q.beforeTravel-q.afterTravel)>1e-8)
        throw Error('controlled rolling native platform');
      q.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dir:tr.dir,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:q.stop.n??null,measuredTravel:(tr.travelDistance||0)-q.startTravel,nativeRequests:Object.freeze([...q.nativeRequests])});
    }
  }
  function pairedRollingComplete(p){
    const q=p.rolling,a=p.caps[0];
    if(q&&q.incomingFirstMotion&&pairedHeld(a,p)&&a.ack!==q.previousAck&&
       (a.actor.s-q.incomingStart)*a.dir>1e-8&&!pairedDetectorIntervals(a.actor,a.actor.s-q.radius,a.actor.s+q.radius).length){
      if(!q.incomingAck)q.incomingAck=a.ack;
      if(q.arrival&&q.actor.at===q.stop&&q.actor.dwell>0)p.status='rolling-arrived';
    }
  }

  function pairedDischargeRoadProof(tr,window,receiver){
    if(!receiver?.pose||!window?.complete||!railCapIdentity(tr)||window.actorGeneration!==tramPathIdentity(tr)||
       window.sourceClock!==clock||window.sourceS!==tr.s||window.sourceDir!==tr.dir||
       ![receiver.pose.x,receiver.pose.y,receiver.pose.ang].every(Number.isFinite))return null;
    try {
      const dv=new DataView(new ArrayBuffer(8)),finite=Number.isFinite;
      function outward(x,dir){if(!finite(x))throw Error('nonfinite arithmetic');if(x===0)return dir*Number.MIN_VALUE;dv.setFloat64(0,x);let b=dv.getBigUint64(0);b+=(x>0)===(dir>0)?1n:-1n;dv.setBigUint64(0,b);return dv.getFloat64(0);}
      const I=x=>[x,x],O=(l,h)=>[outward(l,-1),outward(h,1)],add=(a,b)=>O(a[0]+b[0],a[1]+b[1]),sub=(a,b)=>O(a[0]-b[1],a[1]-b[0]);
      const mul=(a,b)=>{const x=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];return O(Math.min(...x),Math.max(...x));};
      const div=(a,b)=>{if(b[0]<=0)throw Error('normalization-domain');return mul(a,O(1/b[1],1/b[0]));};
      const absMax=a=>Math.max(Math.abs(a[0]),Math.abs(a[1])),absMin=a=>a[0]<=0&&a[1]>=0?0:Math.min(Math.abs(a[0]),Math.abs(a[1]));
      const hull=(a,b)=>a?[Math.min(a[0],b[0]),Math.max(a[1],b[1])]:b;
      const union=(a,b)=>a?[hull(a[0],b[0]),hull(a[1],b[1])]:b;
      const dot=(a,b)=>add(mul(a[0],b[0]),mul(a[1],b[1]));
      function normal(v){const xx=mul(I(absMin(v[0])),I(absMin(v[0]))),yy=mul(I(absMin(v[1])),I(absMin(v[1]))),X=mul(I(absMax(v[0])),I(absMax(v[0]))),Y=mul(I(absMax(v[1])),I(absMax(v[1])));const n=O(Math.sqrt(Math.max(0,add(xx,yy)[0])),Math.sqrt(add(X,Y)[1]));if(n[0]<=1e-6)return null;return v.map(q=>div(q,n));}
      function sampleBounds(p,lo,hi,dir){
       lo=Math.max(0,Math.min(p.len,lo));hi=Math.max(0,Math.min(p.len,hi));let box=null;
       let l=0,h=p.cum.length-1;while(l+1<h){const mid=(l+h)>>1;if(p.cum[mid]<lo)l=mid;else h=mid;}
       for(let i=Math.max(0,l-1);i<p.cum.length-1&&p.cum[i]<=hi;i++){
        const a=Math.max(p.cum[i],lo),b=Math.min(p.cum[i+1],hi);if(b<a)continue;
        const len=Math.max(1e-6,p.cum[i+1]-p.cum[i]),z=div(sub([a,b],I(p.cum[i])),I(len)),q=p.tracks?.[i];let c;
        const exact=[(a-p.cum[i])/len,(b-p.cum[i])/len];if(exact.some(x=>x<0||x>1))return null;
        const u=[Math.max(0,z[0]),Math.min(1,z[1])];if(u[1]<u[0])return null;
        if(q){const v=q.forward?u:sub(I(1),u),r=RailGeometry.trackBounds(q.run,Math.max(0,v[0]),Math.min(1,v[1]),q.forward?dir:-dir);if(!r.complete)return null;c=[[r.center[0],r.center[2]],[r.center[1],r.center[3]]];}
        else {const a0=p.pts[i],b0=p.pts[i+1];c=[0,1].map(k=>add(I(a0[k]),mul(sub(I(b0[k]),I(a0[k])),u)));}
        box=union(box,c);
       }return box;
      }
      function railBounds(p,lo,hi,dir){
       const low=p.serviceStart??p.startS??0,high=p.endS??p.len;
       let c=sampleBounds(p,lo,hi,dir);if(!c)return null;
       const near=lo-low<=.3+1e-12||high-hi<=.3+1e-12;
       if(near&&(low>0&&lo-low<=.1+1e-12||high<p.len&&high-hi<=.1+1e-12)){const o=sampleBounds(p,lo,hi,-dir);if(!o)return null;c=union(c,o);}
       const chords=d=>{const a=sampleBounds(p,outward(lo-axle,-1),outward(hi-axle,1),d),b=sampleBounds(p,outward(lo+axle,-1),outward(hi+axle,1),d);return a&&b?normal(b.map((v,i)=>sub(v,a[i]))):null;};
       let h=chords(dir);
       if(near)h=null; // native tip heading blend or degenerate chord: use all headings, never infer orientation
       // Unresolved direction uses all headings; never certify using a guessed heading.
       c=c.map(v=>O(v[0]-1e-8,v[1]+1e-8));
       if(h)h=h.map(v=>O(v[0]-1e-8,v[1]+1e-8));
       return {c,h};
      }

      const t=VehicleGeometry.size('tram'),d=VehicleGeometry.size('taxi'),pad=.06,axle=t.l*.63;
      if(![t.l,t.w,d.l,d.w,axle].every(x=>Number.isFinite(x)&&x>0))throw Error('body-domain');
      const axis=(p,n)=>{const a=[O(Math.cos(p.ang),Math.cos(p.ang)),O(Math.sin(p.ang),Math.sin(p.ang))];return n?[mul(a[1],I(-1)),a[0]]:a;};
      function gapBound(center,heading,road,axis,along){
       const projection=dot(center.map((a,i)=>sub(a,road[i])),axis);
       let support;
       if(heading){const perp=[mul(heading[1],I(-1)),heading[0]];
       support=add(mul(I(t.l+pad),I(absMax(dot(heading,axis)))),mul(I(t.w+pad),I(absMax(dot(perp,axis)))))[1];}
       else support=outward(Math.hypot(t.l+pad,t.w+pad)+1e-8,1);
       return sub(I(absMin(projection)),add(I(support),I((along?d.l:d.w)+pad+1e-8)))[0];
      }
      function separation(b,a){
       const c=[O(a.p.x,a.p.x),O(a.p.y,a.p.y)];
       let g=Math.max(gapBound(b.c,b.h,c,a.u,true),gapBound(b.c,b.h,c,a.v,false));
       if(b.h){
        const delta=b.c.map((q,i)=>sub(q,c[i])),w=[mul(b.h[1],I(-1)),b.h[0]];
        // Each actual chord orientation is unit length. The moving axis is
        // enclosed component-wise; interval dot bounds remain conservative
        // despite dependency. Symmetric cab sign has no effect on support.
        for(const [axis,extent] of [[b.h,t.l],[w,t.w]]){
         const roadSupport=add(mul(I(d.l+pad),I(absMax(dot(a.u,axis)))),mul(I(d.w+pad),I(absMax(dot(a.v,axis)))))[1];
         const q=sub(I(absMin(dot(delta,axis))),add(I(roadSupport),I(extent+pad+1e-8)))[0];
         g=Math.max(g,q);
        }
       }
       return g;
      }



      const a={p:receiver.pose,u:axis(receiver.pose,0),v:axis(receiver.pose,1)};
      let visits=0,minGap=Infinity;
      function visit(lo,hi,depth){
        if(++visits>12000)return false;
        const b=railBounds(tr.path,lo,hi,tr.dir),gap=b?separation(b,a):-Infinity;
        if(gap>1e-8){minGap=Math.min(minGap,gap);return true;}
        const mid=(lo+hi)/2;
        return depth<7&&lo<mid&&mid<hi&&visit(lo,mid,depth+1)&&visit(mid,hi,depth+1);
      }
      if(!window.rows.length||!window.rows.every(r=>visit(r.lo,r.hi,0)))return null;
      return Object.freeze({rows:window.rows.length,visits,minGap});
    }catch(_err){return null;}
  }

  // Controlled withdrawal to two actual native platform boundaries.
  // The stationary road lease is retained; no further road grant exists.
  const INTERLOCK_PAIRED_DISCHARGE_ENABLED=false;
  function pairedDischargeSource(p,road,ackEpoch){
    const q=p?.rolling,a=p?.caps?.[0],b=p?.caps?.[1];
    return !!q&&!!a&&!!b&&q.arrival&&q.incomingAck&&pairedRollingCurrent(p)&&
      road?.valid&&road.receiverOnly&&road.ownerCount===0&&road.receiverAck===q.receiver&&
      q.actor===b.actor&&q.actor.at===q.stop&&q.actor.s===q.stop.s&&q.actor.dwell>0&&
      a.ack===q.incomingAck&&a.latest?.epoch===ackEpoch&&a.latest.generation===a.generation&&
      a.latest.afterS===a.actor.s&&a.heldEpoch===ackEpoch&&Math.abs(a.actor.s-a.target)<=1e-10&&
      !p.raw.some(r=>r.tr===a.actor)&&!pairedDetectorIntervals(a.actor,a.actor.s-q.radius,a.actor.s+q.radius).length;
  }
  function pairedDischargePlan(p,road){
    if(!INTERLOCK_PAIRED_DISCHARGE_ENABLED||!pairedDischargeSource(p,road,p.epoch-1))return null;
    const plans=[];
    for(const k of p.caps){
      const tr=k.actor,stop=tr.path.stops.filter(st=>(st.s-tr.s)*tr.dir>1e-8).sort((a,b)=>(a.s-b.s)*tr.dir)[0],
        travel=stop?(stop.s-tr.s)*tr.dir:null,tip=turnback(tr);
      if(!railCapIdentity(tr)||!stop||!(travel>0&&travel<=32)||(tip-stop.s)*tr.dir<=1e-8)return null;
      const window=previewTramBodyWindow(tr,0,travel);
      if(!window.complete||window.windowStart!==tr.s||window.windowEnd!==stop.s||
         window.actorGeneration!==tramPathIdentity(tr)||window.sourceClock!==clock||
         window.sourceS!==tr.s||window.sourceDir!==tr.dir)return null;
      const separation=pairedDischargeRoadProof(tr,window,road.receiverAck);
      if(!separation)return null;
      plans.push({actor:tr,generation:tramPathIdentity(tr),path:tr.path,dir:tr.dir,stop,start:tr.s,startTravel:tr.travelDistance||0,
        window,separation,firstMotion:null,arrival:null,nativeRequests:new Set()});
    }
    if(!pairedBoxesDisjoint(plans[0].window.rows.map(r=>r.box),plans[1].window.rows.map(r=>r.box)))return null;
    return {receiver:road.receiverAck,sourceEpoch:p.epoch,priorAck:p.caps[0].latest,plans};
  }
  function pairedDischargeCurrent(p){
    const q=p.discharge;
    return !!q&&q.plans.length===2&&q.plans.every((r,i)=>{
      const t=r.actor;
      return t===p.caps[i].actor&&railCapIdentity(t)&&r.path===t.path&&r.generation===tramPathIdentity(t)&&
        r.dir===t.dir&&Number.isFinite(t.travelDistance)&&(t.s-r.start)*r.dir>=0&&(r.stop.s-t.s)*r.dir>=0&&
        Math.abs(t.travelDistance-r.startTravel-(t.s-r.start)*r.dir)<=1e-8;
    });
  }
  function pairedDischargeAck(p,tr,s,dir){
    const q=p.discharge,r=q.plans.find(v=>v.actor===tr);
    if(!r||!pairedDischargeCurrent(p)||dir!==tr.dir||(tr.s-s)*dir<0)throw Error('controlled discharge native movement invalid');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!r.firstMotion)r.firstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved,capApplied:false});
    if(tr.s===r.stop.s&&!r.arrival){
      if(!r.firstMotion||tr.at!==r.stop||!(tr.dwell>0)||Math.abs((tr.travelDistance||0)-r.startTravel-(r.stop.s-r.start)*r.dir)>1e-8)
        throw Error('controlled discharge native platform invalid');
      r.arrival=Object.freeze({epoch:p.epoch,clock,s:tr.s,dir:tr.dir,dwell:tr.dwell,platformVisit:tr.platformVisit??null,
        stop:r.stop.n??null,measuredTravel:(tr.travelDistance||0)-r.startTravel,nativeRequests:Object.freeze([...r.nativeRequests])});
    }
    if(q.plans.every(v=>v.arrival&&v.actor.at===v.stop&&v.actor.dwell>0))p.status='discharge-arrived';
  }

  // Controlled finite local resource handoff. No new rail cap exists;
  // every relevant native movement remains governed by railTraffic.
  const INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED=false;
  let localRailResource=null;
  function localRailPath(tr){
    if(!railCapIdentity(tr))return null;
    const tip=turnback(tr),next=tr.path.stops.filter(st=>(st.s-tr.s)*tr.dir>1e-8).sort((a,b)=>(a.s-b.s)*tr.dir)[0],
      reverse=!(next&&(tip-next.s)*tr.dir>1e-8),stop=reverse?tr.path.stops.filter(st=>(st.s-tip)*(-tr.dir)>1e-8).sort((a,b)=>(b.s-a.s)*tr.dir)[0]:next,
      travel=reverse?(tip-tr.s)*tr.dir:(next.s-tr.s)*tr.dir,afterTravel=reverse&&stop?(stop.s-tip)*(-tr.dir):0;
    if(!stop||!(travel>0&&travel<=32)||reverse&&!(afterTravel>0&&afterTravel<=32))return null;
    const w=previewTramBodyWindow(tr,0,travel),after=reverse?previewTramTurnbackWindow(tr,0,afterTravel):null;
    if(!w.complete||w.actorGeneration!==tramPathIdentity(tr)||w.sourceClock!==clock||w.sourceS!==tr.s||w.sourceDir!==tr.dir||
       w.windowStart!==tr.s||w.windowEnd!==(reverse?tip:stop.s)||reverse&&(!after.complete||after.actorGeneration!==w.actorGeneration||
       after.sourceClock!==clock||after.sourceS!==tr.s||after.sourceDir!==tr.dir||after.geometryS!==tip||after.geometryDir!==-tr.dir||
       after.windowStart!==tip||after.windowEnd!==stop.s))return null;
    return {actor:tr,generation:w.actorGeneration,path:tr.path,dir:tr.dir,start:tr.s,startTravel:tr.travelDistance||0,
      tip,stop,travel,afterTravel,window:w,after,rows:Object.freeze(w.rows.concat(after?.rows??[])),
      reversal:null,firstMotion:null,arrival:null,requests:new Set()};
  }
  function localRailCurrent(q,r){
    const tr=r.actor,dir=r.reversal?-r.dir:r.dir,from=r.reversal?r.tip:r.start,to=r.after&&!r.reversal?r.tip:r.stop.s,
      measured=(r.reversal?r.travel:0)+(tr.s-from)*dir;
    return fleet.includes(tr)&&railCapIdentity(tr)&&tr.path===r.path&&tramPathIdentity(tr)===r.generation&&tr.dir===dir&&
      (tr.s-from)*dir>=0&&(to-tr.s)*dir>=0&&Number.isFinite(tr.travelDistance)&&Math.abs(tr.travelDistance-r.startTravel-measured)<=1e-8;
  }
  function localRailPrepare(cells,R,observations,dt){
    if(!INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED)return false;
    const frame=lastInterlockFrame,p=pairedRail;
    if(!localRailResource&&p?.status!=='discharge-arrived')return false;
    if(!Number.isFinite(dt)||dt<=0||dt>.05||!frame?.rail.observationComplete||!frame.road?.observationComplete||
       frame.rail.railClock!==clock||!Number.isFinite(frame.road.roadClock)||!Array.isArray(observations)||observations.length||
       fleet.length!==3||!fleet.every(t=>railCapIdentity(t)&&!cells?.interlockRepresented?.(t))||
       !Array.isArray(cells?.interlockRawRequests)||cells.interlockRawRequests.length>1024||
       cells.interlockRawRequests.some(r=>!fleet.includes(r.tr)||!Number.isFinite(r.room)||!Number.isFinite(r.arrival)||typeof r.arm!=='string')||
       frame.road.counts.cars!==2||frame.road.counts.buses||frame.road.counts.peds||frame.road.counts.visibleRoad||frame.road.counts.liveRows)
      throw Error('controlled local resource roster unavailable');
    if(!localRailResource){
      if(!p.discharge?.plans.every(r=>r.arrival&&r.actor.at===r.stop&&r.actor.s===r.stop.s&&r.actor.dwell>0)||
         !pairedDischargeCurrent(p)||p.caps.some(k=>k.ack||k.latest||k.heldEpoch!==null))
        throw Error('controlled local resource prior native discharge invalid');
      const offer=Drivers.localResourcePendingOffer(),road=Drivers.localResourceSource(offer,R,frame.epoch);
      if(!road||offer.source!==p.discharge.receiver)throw Error('controlled local resource road source unavailable');
      const plans=fleet.map(localRailPath);
      if(plans.some(r=>!r)||plans.some((r,i)=>plans.slice(i+1).some(q=>!pairedBoxesDisjoint(r.rows.map(x=>x.box),q.rows.map(x=>x.box))))||
         road.plans.some(r=>plans.some(q=>!pairedBoxesDisjoint(r.p.rows.concat([r.p.receiver]),q.rows.map(x=>x.box)))))
        throw Error('controlled local resource disjoint source unavailable');
      // Both road paths and every real rail path are proved before
      // retiring the old closed controller. Existing native owner rows
      // are not changed and no new cap is installed.
      if(!Drivers.localResourceAccept(road))throw Error('controlled local resource handoff refused');
      localRailResource={offer,plans,epoch:frame.epoch,roadClock:frame.road.roadClock,sourceEpoch:frame.epoch};
      pairedRail=null;
    }
    const q=localRailResource;
    if(q.plans.length!==fleet.length||!q.plans.every(r=>localRailCurrent(q,r))||
       q.plans.some(r=>r.arrival&&(r.actor.at!==r.stop||!(r.actor.dwell>dt))))
      throw Error('controlled local resource native horizon ended');
    q.epoch=frame.epoch;q.roadClock=frame.road.roadClock;
    for(const r of q.plans)for(const row of cells.interlockRawRequests)if(row.tr===r.actor)r.requests.add(row.arm);
    return true;
  }
  function localRailAck(tr,s,dir){
    const q=localRailResource,r=q?.plans.find(r=>r.actor===tr);
    if(!q)return;
    if(!r)throw Error('controlled local resource rail source missing');
    if(r.after&&!r.reversal&&tr.dir!==dir){
      if(dir!==r.dir||tr.dir!==-dir||tr.s!==r.tip||(tr.s-s)*dir<0||
         Math.abs((tr.travelDistance||0)-r.startTravel-r.travel)>1e-8)throw Error('controlled local resource native reversal');
      const w=previewTramBodyWindow(tr,0,r.afterTravel);
      if(!w.complete||w.actorGeneration!==r.generation||w.sourceS!==r.tip||w.sourceDir!==tr.dir||
         JSON.stringify(w.rows)!==JSON.stringify(r.after.rows))throw Error('controlled local resource prospective mismatch');
      r.reversal=Object.freeze({epoch:q.epoch,clock,s:tr.s,dirBefore:dir,dirAfter:tr.dir});
      return;
    }
    if(!localRailCurrent(q,r)||dir!==tr.dir||(tr.s-s)*dir<0)throw Error('controlled local resource native rail movement');
    const moved=(tr.s-s)*dir;
    if(moved>1e-8&&!r.firstMotion)r.firstMotion=Object.freeze({epoch:q.epoch,clock,from:s,to:tr.s,moved});
    if((!r.after||r.reversal)&&tr.s===r.stop.s&&!r.arrival){
      if(!r.firstMotion||tr.at!==r.stop||!(tr.dwell>0))throw Error('controlled local resource native platform');
      r.arrival=Object.freeze({epoch:q.epoch,clock,s:tr.s,dwell:tr.dwell,measuredTravel:(tr.travelDistance||0)-r.startTravel});
    }
  }
  function localResourcePermission(offer,rendererRows){
    const q=localRailResource;
    if(!INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED||!q||q.offer!==offer||q.epoch!==lastInterlockFrame?.epoch||q.roadClock!==lastInterlockFrame?.road?.roadClock||
       !Array.isArray(rendererRows)||rendererRows.length!==q.plans.length||!q.plans.every(r=>localRailCurrent(q,r)))return false;
    return q.plans.every(r=>rendererRows.filter(v=>pairedSnapshotCurrent(v,{actor:r.actor,generation:r.generation,dir:r.actor.dir},q)).length===1);
  }
  function localRailObservation(){
    const q=localRailResource;return q?Object.freeze({sourceEpoch:q.sourceEpoch,epoch:q.epoch,plans:Object.freeze(q.plans.map(r=>Object.freeze({id:r.actor.id,start:r.start,s:r.actor.s,dir:r.actor.dir,rows:r.rows.length,
      firstMotion:r.firstMotion,reversal:r.reversal,arrival:r.arrival,requests:Object.freeze([...r.requests])})))}):null;
  }

  function pairedPrepare(cells,R,observations,dt){
    const frame=lastInterlockFrame;
    if(!INTERLOCK_PAIRED_RAIL_ENABLED)return;
    if(!Number.isFinite(dt)||dt<=0||dt>.05||!frame||frame.rail.railClock!==clock||!frame.rail.observationComplete){
      if(pairedRail&&pairedRail.status!=='refused')throw Error('controlled paired unsupported frame');
      return;
    }
    const valid=Array.isArray(observations)&&!observations.length&&fleet.length===2&&
      fleet.every(t=>railCapIdentity(t)&&!cells?.interlockRepresented?.(t))&&
      frame.road?.observationComplete&&(frame.road.counts.cars===1||Drivers.initialQueueRoster(frame.road))&&frame.road.counts.buses===0&&
      frame.road.counts.peds===0&&frame.road.counts.liveRows===0&&
      Array.isArray(cells?.interlockRawRequests)&&cells.interlockRawRequests.length<=1024&&
      cells.interlockRawRequests.every(q=>fleet.includes(q.tr)&&Number.isFinite(q.room)&&Number.isFinite(q.arrival)&&typeof q.arm==='string')&&
      !!cells.interlockTurnout;
    if(!valid){if(pairedRail&&pairedRail.status!=='refused'){pairedRail.status='fault';throw Error('controlled paired roster lost');}return;}
    const all=cells.interlockRawRequests,co=cells.interlockTurnout;
    if(!pairedRail){
      const owners=railCapSectionCohort(co.rows,co.ready,co.limits);
      if(!owners||owners.length!==1)return;
      const old=owners[0],incoming=fleet.find(t=>t!==old);
      if(!co.rows.some(q=>q.tr===old&&q.room< -1e-8)||all.some(q=>q.tr===incoming))return;
      const offer=Drivers.pairedRoadOffer(R,frame.epoch,observations);
      if(!offer)return;
      const fail=reason=>{if(!Drivers.pairedRoadRefused(offer))throw Error('controlled paired refusal cleanup');pairedRail={offer,status:'refused',reason,caps:[]};};
      const route=railCapEntryExit(incoming),ownerRoute=railCapEntryExit(old),dim=VehicleGeometry.size('tram'),
        radius=Math.hypot(dim.l+.03,dim.w+.03)+1e-8;
      if(!route||!ownerRoute)return fail('native-section');
      const oldExit=ownerRoute.exit+old.dir*radius,oldRem=(turnback(old)-old.s)*old.dir,
        oldDrain=(oldExit-old.s)*old.dir,firstLimit=route.entry-incoming.dir*(.3+2*radius);
      const oldRows=railCapBounds(old,oldRem),drain=railCapBounds(old,oldDrain),first=railCapBounds(incoming,(firstLimit-incoming.s)*incoming.dir);
      if(!oldRows||!drain||!first)return fail('initial-bounds');
      const waiting=offer.queueWaiters??[],road=offer.proof.rows.map(r=>r.box).concat(offer.proof.moves.flatMap(m=>m.boxes),waiting);
      const a=pairedTarget(incoming,first,road.concat(drain.map(r=>r.box)),incoming.s,false);
      if(!a)return fail('incoming-stage');
      if(!pairedBoxesDisjoint(drain.map(r=>r.box),[offer.stageBox,...waiting]))return fail('old-owner-stage');
      // Old owner remains native until measured exit, then target only a
      // request-free stop before reversal. Its post-exit path must not
      // intersect first road corridor or incoming held stage.
      const oldAfter=oldRows.filter(r=>old.dir>0?r.hi>=oldExit:r.lo<=oldExit),
        limit=turnback(old)-old.dir*(radius+.3),after=oldAfter.filter(r=>old.dir>0?r.hi<=limit:r.lo>=limit);
      const b=pairedTarget(old,after,road.concat([a.box]),oldExit,true);
      if(!b)return fail('old-prearm-stage');
      if(!pairedBoxesDisjoint(a.rows.map(r=>r.box),oldRows.filter(r=>old.dir>0?r.lo<=b.s:r.hi>=b.s).map(r=>r.box)))return fail('rail-approach-pair');
      pairedRail={offer,status:'draining',reason:null,caps:[pairedPlanRail(incoming,a.s,a.rows,incoming.s),pairedPlanRail(old,b.s,b.rows,oldExit)],
        oldExit,firstTarget:a.s,secondTarget:null,permit:null,oldDrained:false,firstReceiver:null};
    }
    const p=pairedRail;
    if(p.status==='refused')return;
    if(p.status==='fault'||p.status==='discharge-arrived'||p.status==='rolling-arrived'&&!INTERLOCK_PAIRED_DISCHARGE_ENABLED||p.status==='fan-arrived'&&!INTERLOCK_PAIRED_ROLLING_ENABLED||p.status==='region-arrived'&&!INTERLOCK_FAN_RAIL_TRAVEL_ENABLED||p.status==='old-return-arrived'&&!INTERLOCK_PAIRED_REGION_ENABLED||p.status==='old-platform-arrived'&&!INTERLOCK_PAIRED_TURNBACK_ENABLED)throw Error('controlled paired rail fault or platform boundary reached');
    if(!(p.status==='discharge'?pairedDischargeCurrent(p):['rolling','rolling-arrived'].includes(p.status)?pairedRollingCurrent(p):['fan-road','fan-arrived'].includes(p.status)?pairedFanRailCurrent(p):['region','region-arrived'].includes(p.status)?pairedRegionCurrent(p):['old-return','old-return-arrived'].includes(p.status)?pairedReturnCurrent(p):p.caps.every(pairedRailSame))){p.status='fault';throw Error('controlled paired rail generation drift');}
    const [a,b]=p.caps,old=b.actor,dim=VehicleGeometry.size('tram'),radius=Math.hypot(dim.l+.03,dim.w+.03)+1e-8;
    p.raw=all;p.epoch=frame.epoch;p.dt=dt;p.rawClock=clock;
    if(!all.some(q=>q.tr===old)&&(old.s-p.oldExit)*old.dir>=0)p.oldDrained=true;
    const roadState=Drivers.pairedRoadState();
    if(p.status==='rolling-arrived'){
      const plan=pairedDischargePlan(p,roadState);
      if(!plan)throw Error('controlled discharge compatible source unavailable');
      p.discharge=plan;p.status='discharge';
      for(const k of p.caps){k.attempt=null;k.heldEpoch=null;k.ack=null;k.latest=null;k.applied=false;}
    }
    if(p.status==='discharge'){
      const q=p.discharge;
      if(!pairedDischargeCurrent(p)||!roadState?.valid||!roadState.receiverOnly||roadState.ownerCount!==0||roadState.receiverAck!==q.receiver||
         q.plans.some(r=>r.arrival&&(r.actor.at!==r.stop||!(r.actor.dwell>p.dt))))
        throw Error('controlled discharge current source lost');
      for(const r of q.plans)for(const row of all)if(row.tr===r.actor)r.nativeRequests.add(row.arm);
      p.permit=null;return;
    }
    if(p.status==='fan-arrived'){
      const plan=pairedRollingPlan(p,roadState);
      if(!plan)throw Error('controlled rolling compatible source stage unavailable');
      p.rolling=plan;p.status='rolling';
      a.target=plan.target;a.rows=plan.rows;a.minClear=plan.incomingStart;a.ack=null;a.latest=null;a.applied=false;
    }
    for(const k of p.caps){
      k.attempt=null;k.heldEpoch=null;
      if(p.status==='rolling'&&k===b)continue;
      if(['old-platform','old-platform-arrived','old-return','old-return-arrived','region','region-arrived','fan-road'].includes(p.status)&&k.actor===p.platform.actor)continue;
      // Do not cap an actual native owner/request. Its target is outside
      // the complete affine detector domain, and must be far enough that
      // the current step cannot reach it while still owning a section.
      const remaining=(k.target-k.actor.s)*k.dir;
      if(remaining<0){p.status='fault';throw Error('controlled paired rail overshoot');}
      if(all.some(q=>q.tr===k.actor)&&remaining<=k.actor.speed*dt+1e-8){p.status='fault';throw Error('controlled paired cap inside native request');}
    }
    // Permission is issued only after this epoch's actual advances and ACKs.
    p.permit=null;
    if(p.status==='rolling'){
      const q=p.rolling;
      if(!pairedRollingCurrent(p)||!roadState?.valid||!roadState.receiverOnly||roadState.ownerCount!==0||
         roadState.receiverAck!==q.receiver||q.arrival&&(q.actor.at!==q.stop||!(q.actor.dwell>p.dt)))
        throw Error('controlled rolling current source lost');
      for(const row of all)if(row.tr===q.actor)q.nativeRequests.add(row.arm);
      return;
    }
    if(['road','rail-next','paired-restaged'].includes(p.status)&&(!roadState||roadState.status==='fault'||roadState.offer!==p.offer||
       (p.status!=='road'&&(!roadState.receiverOnly||!roadState.valid||roadState.ownerCount!==0||roadState.receiverAck!==p.firstReceiver)))){
      p.status='fault';throw Error('controlled paired road state lost');
    }
    if(p.status==='region-arrived'){
      const plan=pairedFanRailPlan(p,roadState);
      if(!plan)throw Error('controlled fan source family unavailable');
      p.fan=plan;p.status='fan-road';
    }
    if(p.status==='fan-road'){pairedFanRailPrepare(p,roadState);return;}
    if(p.status==='old-return-arrived'){
      const plan=pairedRegionPlan(p,roadState);
      if(!plan)throw Error('controlled region source offer unavailable');
      p.region=plan;p.status='region';
    }
    if(p.status==='region'){pairedRegionPrepare(p,roadState,all);return;}
    if(p.status==='old-platform-arrived'){
      const plan=pairedReturnPlan(p,roadState);
      if(!plan)throw Error('controlled paired return prearm unavailable');
      p.returnPlan=plan;p.status='old-return';
    }
    if(p.status==='old-return'){
      if(!roadState?.valid||!roadState.receiverOnly||roadState.ownerCount!==0||roadState.receiverAck!==p.returnPlan.receiver||!pairedReturnCurrent(p))
        throw Error('controlled paired return source lost');
      for(const row of all)if(row.tr===p.returnPlan.actor)p.returnPlan.nativeRequests.add(row.arm);
      return;
    }
    if(p.status==='old-platform'){
      if(!roadState?.valid||!roadState.receiverOnly||roadState.ownerCount!==0||roadState.receiverAck!==p.platform.receiver||
         !pairedPlatformCurrent(p))throw Error('controlled paired platform source lost');
      for(const row of all)if(row.tr===p.platform.actor)p.platform.nativeRequests.add(row.arm);
      return;
    }
    if(p.status==='paired-restaged'&&INTERLOCK_PAIRED_PLATFORM_ENABLED){
      const plan=pairedPlatformPlan(p,roadState);
      if(plan){p.platform=plan;p.status='old-platform';return;}
    }
    if(p.status==='composite-road'){
      if(!roadState||roadState.offer!==p.offer||!roadState.valid||!['receiver','composite'].includes(roadState.status)||
         (roadState.composite&&roadState.composite!==p.composite)){p.status='fault';throw Error('controlled paired composite road lost');}
      if(roadState.receiverAck?.composite){
        const scan=pairedCompositeScan(p,p.composite);
        const moves=p.composite.proof.moves,ids=moves.map(m=>m.node),required=moves.filter(m=>m.required).map(m=>m.node),
          transitions=roadState.compositeTransitions,route=p.composite.proof.route;
        if(!scan||scan.target!==p.compositeScan.target||scan.exit!==p.compositeScan.exit||scan.radius!==p.compositeScan.radius||
           roadState.receiverAck.box!==p.composite.proof.receiver||roadState.ownerCount!==0||
           !required.every(id=>roadState.compositeClaims.includes(id))||!roadState.compositeClaims.every(id=>ids.includes(id))||
           roadState.compositeClaimProof.length!==roadState.compositeClaims.length||roadState.compositeClaimProof.some(q=>!roadState.compositeClaims.includes(q.id)||!Number.isFinite(q.clearAt)||!Number.isFinite(q.releasedAt)||q.releasedAt<q.clearAt-1e-8)||
           !roadState.compositeSelectedSecond||transitions.length!==2||
           transitions.some((q,i)=>q.from!==route[i].stableId||q.to!==route[i+1].stableId||!Number.isFinite(q.distance))||
           !(transitions[1].distance>transitions[0].distance)){
          p.status='fault';throw Error('controlled paired composite receiver proof lost');
        }
        a.target=scan.target;a.rows=scan.rows;a.ack=null;a.latest=null;a.applied=false;a.heldEpoch=null;
        p.secondTarget=scan.target;p.firstReceiver=roadState.receiverAck;p.status='rail-next';
      }
      return;
    }
    if(p.status==='road'&&roadState?.receiverAck){
      if(p.offer.queueWaiters)throw Error('controlled initial queue requires fresh next lease before rail release');
      if(roadState.offer!==p.offer||!roadState.receiverOnly||!roadState.valid||roadState.ownerCount!==0||roadState.speed>.02||roadState.progressSpeed>.02){p.status='fault';throw Error('controlled paired receiver state lost');}
      const remaining=Math.min(16,(turnback(a.actor)-a.actor.s)*a.dir-(radius+.3));
      const rows=railCapBounds(a.actor,remaining),held=railCapBounds(b.actor,0);
      if(!rows||!held)return;
      const target=pairedTarget(a.actor,rows,[roadState.receiverAck.box,...held.map(r=>r.box)],a.actor.s,true);
      if(!target){p.reason='second-stage-unavailable';return;}
      // At the new target the complete native section must be vacated,
      // not merely past a sampled collision. Require measured rear.
      const exit=railCapEntryExit(a.actor)?.exit;
      if(!Number.isFinite(exit)||(target.s-exit)*a.dir<=radius){
        p.reason='second-stage-owner-exit';
        if(INTERLOCK_PAIRED_COMPOSITE_RAIL_ENABLED&&pairedCompositeHeld(p)){
          const offer=Drivers.pairedCompositeOffer(),scan=offer&&pairedCompositeScan(p,offer);
          if(scan){p.composite=offer;p.compositeScan=scan;p.status='composite-road';p.reason=null;}
        }
        return;
      }
      a.target=target.s;a.rows=target.rows;a.ack=null;a.latest=null;a.applied=false;a.heldEpoch=null;
      p.secondTarget=target.s;p.firstReceiver=roadState.receiverAck;p.status='rail-next';
    }
    // Restage is acknowledged after actual native movement, not this prepass.
  }
  function pairedRailLimit(tr,travel){
    const p=pairedRail,k=p?.caps.find(q=>q.actor===tr);
    if(!k||p.status==='refused')return travel;
    if(p.status==='discharge'){
      if(!pairedDischargeCurrent(p))throw Error('controlled discharge native limit identity');
      return travel;
    }
    if(p.status==='rolling'&&tr===p.rolling.actor){
      if(!pairedRollingCurrent(p))throw Error('controlled rolling old native limit identity');
      return travel;
    }
    if(p.status==='fan-road'&&tr===p.fan.actor){
      if(!pairedFanRailCurrent(p))throw Error('controlled fan native rail continuation invalid');
      return travel;
    }
    if(p.status==='region'&&tr===p.region.actor){
      if(!pairedRegionCurrent(p))throw Error('controlled region native withdrawal invalid');
      return travel;
    }
    if(p.status==='old-return'&&tr===p.returnPlan.actor){
      if(!pairedReturnCurrent(p))throw Error('controlled paired return native withdrawal invalid');
      return travel;
    }
    if(p.status==='old-platform'&&tr===p.platform.actor){
      if(!pairedPlatformCurrent(p))throw Error('controlled paired platform cap withdrawal invalid');
      return travel; // Native platform handles exact stop/dwell; never cap an owner.
    }
    if(!pairedRailSame(k)||!Array.isArray(p.raw))throw Error('controlled paired rail cap identity lost');
    const remaining=(k.target-tr.s)*tr.dir;
    if(remaining<0){p.status='fault';throw Error('controlled paired negative cap remainder');}
    if(p.raw.some(q=>q.tr===tr)||pairedDetectorIntervals(tr,tr.s).length||
       p.status==='rolling'&&remaining<=travel+1e-8&&pairedDetectorIntervals(tr,k.target-p.rolling.radius,k.target+p.rolling.radius).length){
      if(remaining<=travel+1e-8)throw Error('controlled paired cap intersects native detector');
      return travel; // Never cap an existing native requester.
    }
    if((tr.s-k.minClear)*tr.dir<0||remaining>travel)return travel;
    const issued=Math.min(travel,Math.max(0,remaining));
    if(issued<travel-1e-8)k.attempt={s:tr.s,offered:travel,issued,clock,epoch:p.epoch};
    return issued;
  }
  function pairedRailAck(tr,s,dir){
    const p=pairedRail,k=p?.caps.find(q=>q.actor===tr);
    if(!k)return;
    if(p.status==='discharge'){pairedDischargeAck(p,tr,s,dir);return;}
    if(p.status==='rolling'&&tr===p.rolling.actor){pairedRollingAck(p,tr,s,dir);pairedRollingComplete(p);return;}
    if(p.status==='fan-road'&&tr===p.fan.actor){pairedFanRailAck(p,tr,s,dir);return;}
    if(p.status==='rolling'){
      const q=p.rolling;
      if(tr!==q.incoming||!pairedRollingCurrent(p)||dir!==tr.dir||(tr.s-s)*dir<0)throw Error('controlled rolling incoming movement');
      const moved=(tr.s-s)*dir;
      if(moved>1e-8&&!q.incomingFirstMotion)q.incomingFirstMotion=Object.freeze({epoch:p.epoch,clock,from:s,to:tr.s,moved});
    }
    if(p.status==='region'&&tr===p.region.actor){pairedRegionAck(p,tr,s,dir);return;}
    if(p.status==='old-return'&&tr===p.returnPlan.actor){pairedReturnAck(p,tr,s,dir);return;}
    if(p.status==='old-platform'&&tr===p.platform.actor){pairedPlatformAck(p,tr,s,dir);return;}
    if(!pairedRailSame(k)||dir!==tr.dir||(tr.s-k.target)*dir>1e-8){p.status='fault';throw Error('controlled paired rail ACK drift');}
    if(k.attempt&&k.attempt.clock===clock&&Math.abs(tr.s-k.target)<=1e-10&&
       Math.abs((tr.s-k.attempt.s)*dir-k.attempt.issued)<=1e-10){
      k.latest=Object.freeze({...k.attempt,actual:(tr.s-k.attempt.s)*dir,afterS:tr.s,generation:k.generation});
      if(!k.ack)k.ack=k.latest;k.applied=true;k.heldEpoch=p.epoch;
      if(p.status==='rail-next'&&p.caps.every(q=>pairedHeld(q,p)))p.status='paired-restaged';
      if(p.status==='rolling')pairedRollingComplete(p);
    }
  }
  function pairedHeld(k,p){
    return pairedRailSame(k)&&k.ack&&k.heldEpoch===p.epoch&&k.latest?.clock===clock&&
      Math.abs(k.actor.s-k.target)<=1e-10&&!p.raw.some(q=>q.tr===k.actor)&&
      !pairedDetectorIntervals(k.actor,k.actor.s).length;
  }
  function pairedSnapshotCurrent(snapshot,k,p){
    const stamp=pairedSnapshots?.get(snapshot),tr=k.actor,pose=pointAt(tr.path,tr.s,tr.dir);
    return stamp?.actor===tr&&stamp.path===tr.path&&stamp.generation===k.generation&&stamp.dir===tr.dir&&
      stamp.s===tr.s&&stamp.clock===clock&&stamp.epoch===p.epoch&&snapshot.source==='sim'&&snapshot.id===tr.id&&
      snapshot.x===pose.x&&snapshot.y===pose.y&&snapshot.ang===Math.atan2(pose.dy*tr.dir,pose.dx*tr.dir);
  }
  function pairedRoadPermission(offer,rendererRows){
    const p=pairedRail;
    if(!INTERLOCK_PAIRED_RAIL_ENABLED||!p||p.offer!==offer||!['draining','road'].includes(p.status)||
       !p.oldDrained||p.rawClock!==clock||p.epoch!==lastInterlockFrame?.epoch||
       !Array.isArray(rendererRows)||rendererRows.length!==p.caps.length||
       !p.caps.every(k=>pairedHeld(k,p)&&rendererRows.filter(q=>pairedSnapshotCurrent(q,k,p)).length===1))return null;
    p.status='road';p.permit=Object.freeze({epoch:p.epoch,roadGeneration:p.offer.generation});
    return p.permit;
  }
  function pairedForecastReach(snapshot,tr,reach){
    const p=pairedRail,k=p?.caps.find(q=>q.actor===tr);
    if(!k||!pairedHeld(k,p)||!pairedSnapshotCurrent(snapshot,k,p))return reach;
    return Math.min(reach,Math.max(0,(k.target-tr.s)*tr.dir));
  }
  function pairedRailObservation(){
    const p=pairedRail;return p?Object.freeze({status:p.status,reason:p.reason,firstTarget:p.firstTarget??null,
      secondTarget:p.secondTarget??null,oldDrained:!!p.oldDrained,firstReceiver:p.firstReceiver??null,
      epoch:p.epoch??null,oldExit:p.oldExit??null,discharge:p.discharge?Object.freeze({sourceEpoch:p.discharge.sourceEpoch,priorAck:p.discharge.priorAck,plans:Object.freeze(p.discharge.plans.map(r=>Object.freeze({id:r.actor.id,generation:r.generation,start:r.start,target:r.stop.s,firstMotion:r.firstMotion,arrival:r.arrival,separation:r.separation})))}):null,rolling:p.rolling?Object.freeze({sourceEpoch:p.rolling.sourceEpoch,target:p.rolling.target,incomingStart:p.rolling.incomingStart,radius:p.rolling.radius,firstMotion:p.rolling.firstMotion,reversal:p.rolling.reversal,firstReverse:p.rolling.firstReverse,arrival:p.rolling.arrival,incomingFirstMotion:p.rolling.incomingFirstMotion,incomingAck:p.rolling.incomingAck,rows:p.rolling.rows.length}):null,fan:p.fan?Object.freeze({sourceEpoch:p.fan.sourceEpoch,generation:p.fan.generation,start:p.fan.start,target:p.fan.stop.s,firstMotion:p.fan.firstMotion,roadArrival:p.fan.roadArrival,arrival:p.fan.arrival}):null,region:p.region?Object.freeze({sourceEpoch:p.region.sourceEpoch,generation:p.region.generation,start:p.region.start,target:p.region.stop.s,firstMotion:p.region.firstMotion,sectionExit:p.region.sectionExit,roadArrival:p.region.roadArrival,arrival:p.region.arrival}):null,returnPlan:p.returnPlan?Object.freeze({generation:p.returnPlan.generation,tip:p.returnPlan.tip,start:p.returnPlan.start,reversal:p.returnPlan.reversal,firstReverse:p.returnPlan.firstReverse,arrival:p.returnPlan.arrival}):null,platform:p.platform?Object.freeze({generation:p.platform.generation,start:p.platform.start,target:p.platform.stop.s,firstMotion:p.platform.firstMotion,arrival:p.platform.arrival}):null,
      caps:Object.freeze(p.caps.map(k=>Object.freeze({generation:k.generation,target:k.target,s:k.actor.s,ack:k.ack,latest:k.latest,heldEpoch:k.heldEpoch??null})))}):null;
  }

  function advance(tr, dt, cells, before) {
    // Feed-only refreshes preserve the brake and heading.
    if(dt===0)return;
    tr.clearanceBlocked=false;tr.clearanceReason=null;tr.junctionOwner=null;tr.railSection=null;tr.queueLeader=null;tr.previousLeader=tr.yieldingTo;tr.yieldingTo=null;
    const dirBefore=tr.dir||1;
    tr.sweepFrom={x:before.x,y:before.y,ang:Math.atan2(before.dy*dirBefore,before.dx*dirBefore)};
    if (tr.dwell > 0) {
      tr.dwell -= dt;
      if (tr.dwell <= 0) { tr.dwell = 0; tr.at = null; tr.boarders=null; }
      return;
    }
    // The fallback fleet is simulated and can yield to a pedestrian's
    // crossing. Live observations are never altered by this check.
    if(typeof Drivers!=='undefined'&&Drivers.pedestrianClaimBlocksTram){
      const p=before,travel=Math.max(0,tr.speed*dt);
      if(Drivers.pedestrianClaimBlocksTram(p,travel)){tr.clearanceBlocked=true;tr.clearanceReason='pedestrian';return;}
    }
    const prev=tr.s;
    const limit=turnback(tr);
    const remaining=(limit-prev)*tr.dir;
    if(remaining<=0){tr.dir=-tr.dir;return;}
    let travel=Math.min(remaining,tr.speed*dt);
    if(cells){
      const claim=cells.limits.get(tr),crossing=claim?.room??travel,following=followingRoom(tr,before,cells,travel);
      const room=Math.min(crossing,following);
      if(room<travel-1e-8){
        tr.clearanceBlocked=true;tr.clearanceReason=crossing<=following?'rail-junction':'rail-queue';
        if(crossing<=following){
          tr.junctionOwner=claim.owner;
          tr.railSection=claim.section;
        }
      }
      travel=room;
    }
    if(typeof Drivers!=='undefined'&&Drivers.tramCrossingRoom&&travel>0){
      const room=Drivers.tramCrossingRoom(tr.sweepFrom,travel,d=>{
        const q=pointAt(tr.path,tr.s+d*tr.dir,tr.dir);
        return {x:q.x,y:q.y,ang:Math.atan2(q.dy*tr.dir,q.dx*tr.dir)};
      },tr);
      if(room<travel-1e-8){tr.clearanceBlocked=true;tr.clearanceReason='road-crossing';}
      travel=room;
    }
    const opposingRoom=opposingBotevRoom(tr,tr.sweepFrom,travel);
    if(opposingRoom<travel-1e-8){tr.clearanceBlocked=true;tr.clearanceReason='opposing-car';}
    travel=opposingRoom;
    if(typeof Drivers!=='undefined'&&Drivers.liveRoadClearance&&travel>0){
      const p=before,ang=Math.atan2(p.dy*tr.dir,p.dx*tr.dir);
      const safe=Drivers.liveRoadClearance('tram',{x:p.x,y:p.y,ang},travel,d=>{
        const q=pointAt(tr.path,tr.s+d*tr.dir,tr.dir);return {x:q.x,y:q.y,ang:Math.atan2(q.dy*tr.dir,q.dx*tr.dir)};
      },tr);
      if(safe<travel-1e-8){tr.clearanceBlocked=true;tr.clearanceReason='live-traffic';}
      travel=Math.min(travel,safe);
    }
    if(INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED)nativeRailOfferAmount(tr,travel);
    if(INTERLOCK_RAIL_CAP_ENABLED)travel=railCapLimit(tr,travel);
    if(INTERLOCK_PAIRED_RAIL_ENABLED)travel=pairedRailLimit(tr,travel);
    // Stops are sorted along the path. Visit the first crossed platform
    // in travel order, including a terminal before the direction changes.
    const stops=tr.path.stops;
    for(let i=tr.dir>0?0:stops.length-1;i>=0&&i<stops.length;i+=tr.dir){
      const st=stops[i],d=(st.s-prev)*tr.dir;
      // Repeated fixed steps can leave a fraction of a tile before a
      // platform. A positive remainder still needs its dwell. Snap only
      // roundoff at the end of actual travel, never through a hold.
      if(d>travel+1e-10||d>remaining)break;
      if(d>0&&travel>0){
        tr.s = st.s;
        tr.travelDistance=(tr.travelDistance||0)+Math.abs(tr.s-prev);
        tr.dwell = DWELL;
        tr.at = st;tr.platformVisit=(tr.platformVisit||0)+1;tr.pendingAlight=false;
        if(!serviceRepresented(tr))for (const listener of listeners.slice()) { if(!listener.active)continue; try { listener.fn(tr, st); } catch (e) { /* a listener must not stop a tram */ } }
        return;
      }
    }
    if(travel<=0)return;
    tr.s += travel * tr.dir;
    if (travel>=remaining) {
      tr.s = limit;
      tr.travelDistance=(tr.travelDistance||0)+Math.abs(tr.s-prev);
      tr.dir = -tr.dir;
      return;
    }
    tr.travelDistance=(tr.travelDistance||0)+Math.abs(tr.s-prev);
  }


  // Private controlled rail-cap prerequisite. No road lease exists and no
  // road admission can be issued by this component. Never enable by default.
  const INTERLOCK_RAIL_CAP_ENABLED=false;
  let railCapIntent=null,railCapFrame=null;
  function railCapIdentity(tr){
    return tr&&fleet.includes(tr)&&tr.source==='sim'&&!tr.parked&&!tr.gone&&!tr.finishing&&
      !(tr.boarders?.length)&&[1,-1].includes(tr.dir)&&Number.isFinite(tr.s)&&Number.isFinite(tr.speed)&&tr.speed>0&&
      Number.isFinite(tr.dwell)&&tr.dwell>=0&&Array.isArray(tr.path?.stops)&&tr.path.stops.length<=1024&&
      tr.path.stops.every(q=>Number.isFinite(q.s)&&q.s>=0&&q.s<=tr.path.len)&&tramPathIdentity(tr)!==null;
  }
  function railCapEntryExit(tr){
    const p=tr.path;
    if(p.terminal){
      const out=tr.dir===p.terminal,entry=out?TURNOUT_WEST:turnoutEnd(tr),exit=out?turnoutEnd(tr):TURNOUT_WEST;
      return {entry:p.terminal>0?entry:p.len-entry,exit:p.terminal>0?exit:p.len-exit};
    }
    const b=p.square;
    return b&&[b.low,b.high].every(Number.isFinite)&&b.high>b.low?
      {entry:tr.dir>0?b.low:b.high,exit:tr.dir>0?b.high:b.low}:null;
  }
  function railCapSectionCohort(rows,ready,limits){
    if(!Array.isArray(rows)||rows.length>64||!Array.isArray(ready)||!(limits instanceof Map)||
       rows.some(q=>!railCapIdentity(q.tr)||!Number.isFinite(q.room)||!Number.isFinite(q.arrival)||typeof q.arm!=='string'))return null;
    return rows.filter(q=>q.room< -1e-8||!ready.includes(q)||!limits.has(q.tr)).map(q=>q.tr);
  }
  function railCapBounds(tr,travel){
    if(!Number.isFinite(travel)||travel<0||travel>32)return null;
    const b=previewTramBodyBounds(tr,travel);
    if(!b.complete||b.actorGeneration!==tramPathIdentity(tr)||b.sourceClock!==clock||b.sourceS!==tr.s||b.sourceDir!==tr.dir||
       !b.rows.length||b.rows.some(r=>!Array.isArray(r.box)||r.box.length!==4||!r.box.every(Number.isFinite)))return null;
    return b.rows;
  }
  function railCapDisjoint(a,b){
    return !!a&&!!b&&a.every(x=>b.every(y=>x.box[2]<y.box[0]||y.box[2]<x.box[0]||x.box[3]<y.box[1]||y.box[3]<x.box[1]));
  }
  function requestRailCapIntent(tr){
    if(!INTERLOCK_RAIL_CAP_ENABLED||railCapIntent||!railCapIdentity(tr)||!railCapEntryExit(tr))return false;
    railCapIntent={actor:tr,generation:tramPathIdentity(tr),path:tr.path,dir:tr.dir,status:'requested',
      owner:null,target:null,applied:null,withdrawRequested:false,withdrawAck:null,resumed:false,reason:null};
    return true;
  }
  function railCapCurrent(i,tr){
    return railCapIdentity(tr)&&i.actor===tr&&i.generation===tramPathIdentity(tr)&&i.path===tr.path&&i.dir===tr.dir;
  }
  function requestRailCapWithdrawal(tr){
    const i=railCapIntent;
    if(!INTERLOCK_RAIL_CAP_ENABLED||!i||!railCapCurrent(i,tr)||!i.applied||!i.ownerDrained)return false;
    i.withdrawRequested=true;return true;
  }
  function railCapPrepare(cells,observations,dt,previous){
    railCapFrame=null;
    const i=railCapIntent;
    if(!i||i.status==='invalid'||i.withdrawAck)return;
    const tr=i.actor;
    const reject=reason=>{i.status='invalid';i.reason=reason;};
    // This prerequisite is deliberately limited to a closed rail-only
    // controlled frame. Neither absence of a renderer nor missing road
    // rows is evidence of an empty road roster.
    const road=previous?.road;
    if(!previous||previous.epoch!==interlockFrameEpoch||previous.rail?.railClock!==clock||
       !road?.observationComplete||road.epoch!==previous.epoch||road.counts.cars!==0||road.counts.buses!==0||
       road.counts.peds!==0||road.counts.visibleRoad!==0||road.counts.liveRows!==0||road.rows.length||road.claims.length)
      return reject('road-roster-not-closed-empty');
    if(!railCapCurrent(i,tr)||!cells||!Array.isArray(cells.interlockRawRequests)||!cells.interlockTurnout||
       typeof cells.interlockRepresented!=='function'||!Array.isArray(observations)||observations.length||
       fleet.length!==2||fleet.some(t=>!railCapIdentity(t)||cells.interlockRepresented(t)))return reject('participant-or-generation');
    // No missing sections and no unknown source/lifecycle. Cap only an
    // actor with zero actual native requests, not a selected or admitted one.
    const all=cells.interlockRawRequests;
    if(all.length>1024||all.some(q=>!fleet.includes(q.tr)||!Number.isFinite(q.room)||!Number.isFinite(q.arrival)||typeof q.arm!=='string')||
       all.some(q=>q.tr===tr))return reject('native-request-or-incomplete');
    const {rows,ready,limits}=cells.interlockTurnout,cohort=railCapSectionCohort(rows,ready,limits);
    if(!cohort)return reject('native-cohort-unknown');
    const owner=fleet.find(t=>t!==tr),route=railCapEntryExit(tr),ownerRoute=railCapEntryExit(owner);
    if(!ownerRoute||!route)return reject('section-route-unknown');
    const body=VehicleGeometry.size('tram'),radius=Math.hypot(body.l+.03,body.w+.03)+1e-8;
    if(![body.l,body.w,radius].every(Number.isFinite)||body.l<=0||body.w<=0||radius<=0)return reject('body-geometry');
    if(i.owner===null){
      if(cohort.length!==1||cohort[0]!==owner||!rows.some(q=>q.tr===owner&&q.room< -1e-8))
        return reject('old-native-owner-unavailable');
      i.owner=owner;i.ownerGeneration=tramPathIdentity(owner);i.ownerPath=owner.path;i.ownerDir=owner.dir;
      i.ownerStart=owner.s;
      // The stop is before the .3 native detector by a full padded body
      // diameter. This is a conservative native entrance setback, not a
      // future road-release threshold.
      i.target=route.entry-tr.dir*(.3+2*radius);
      i.ownerExit=ownerRoute.exit+owner.dir*radius;
      if(![i.target,i.ownerExit].every(Number.isFinite))return reject('station-domain');
    }
    if(i.owner!==owner||i.ownerGeneration!==tramPathIdentity(owner)||i.ownerPath!==owner.path||i.ownerDir!==owner.dir)
      return reject('old-owner-generation');
    const rem=(i.target-tr.s)*tr.dir,ownerRemaining=(turnback(owner)-owner.s)*owner.dir;
    if(!Number.isFinite(dt)||dt<=0||dt>.1||!Number.isFinite(owner.speed)||owner.speed<0||ownerRemaining<=owner.speed*dt)return reject('owner-step-or-turnback');
    const ownerTravel=Math.max(0,(i.ownerExit-owner.s)*owner.dir,owner.speed*dt);
    if(!Number.isFinite(rem)||!Number.isFinite(ownerTravel)||rem< -1e-8||rem>32||ownerTravel>32||
       tr.path.stops.some(q=>Math.abs(q.s-i.target)<=1e-8)||squareRequest(tr,i.target)||squareRequest(tr))return reject('approach-domain');
    const a=railCapBounds(tr,Math.max(0,rem)),b=railCapBounds(owner,ownerTravel);
    if(!railCapDisjoint(a,b))return reject('directional-envelope-conflict-or-unknown');
    // Native section absence alone is not clearance; require measured
    // path progression past the protected exit plus padded-body radius.
    i.ownerDrained=!rows.some(q=>q.tr===owner)&&!cohort.includes(owner)&&
      (owner.s-i.ownerExit)*owner.dir>=0&&(owner.s-i.ownerStart)*owner.dir>0;
    i.geometry={clock,sections:all.length,candidateRequests:0,candidateIntervals:a.length,ownerIntervals:b.length,
      nativeOwnerProtected:cohort.includes(owner),directionalOnly:true};
    i.status=i.withdrawRequested?'withdrawing':i.applied?'held':'approaching';
    railCapFrame={intent:i,actor:tr,clock,room:Math.max(0,rem),withdrawing:i.withdrawRequested,attempt:null};
  }
  function railCapLimit(tr,travel){
    const f=railCapFrame;if(!f||f.actor!==tr||f.clock!==clock||f.withdrawing||!railCapCurrent(f.intent,tr))return travel;
    const room=Math.min(travel,f.room);
    if(room<travel-1e-8)f.attempt={before:tr.s,nativeTravel:travel,issuedTravel:room};
    return room;
  }
  function railCapObserve(tr,s,dir){
    const f=railCapFrame;
    if(!f||f.actor!==tr||f.clock!==clock)return;
    const i=f.intent;
    if(!railCapCurrent(i,tr)||dir!==tr.dir){i.status='invalid';i.reason='post-advance-generation';return;}
    if(f.withdrawing){
      i.withdrawAck=Object.freeze({clock,s:tr.s,moved:(tr.s-s)*dir,capApplied:false});
      i.resumed=(tr.s-s)*dir>1e-8;i.status='withdrawn';return;
    }
    if((tr.s-i.target)*dir>1e-8){i.status='invalid';i.reason='cap-overshoot';return;}
    if(!i.applied&&f.attempt&&Math.abs(tr.s-i.target)<=1e-10&&Math.abs((tr.s-f.attempt.before)*dir-f.attempt.issuedTravel)<=1e-10)
      i.applied=Object.freeze({clock,s:tr.s,nativeTravel:f.attempt.nativeTravel,issuedTravel:f.attempt.issuedTravel,actualTravel:(tr.s-f.attempt.before)*dir});
  }
  function railCapObservation(){
    const i=railCapIntent;
    return i?Object.freeze({key:'rail:'+i.actor.id,generation:i.generation,dir:i.dir,status:i.status,reason:i.reason,
      target:i.target,owner:i.owner?.id??null,ownerExit:i.ownerExit??null,ownerDrained:!!i.ownerDrained,
      geometry:i.geometry?Object.freeze({...i.geometry}):null,applied:i.applied?Object.freeze({...i.applied}):null,
      withdrawAck:i.withdrawAck?Object.freeze({...i.withdrawAck}):null,resumed:i.resumed,roadAdmissionSupported:false}):null;
  }

  // Explicit optional observer of the same pre-advance epoch. This is diagnostic only.
  const INTERLOCK_FRAME_CAPTURE_ENABLED=false;
  let interlockFrameEpoch=0,lastInterlockFrame=null;
  function captureInterlockRailFrame(epoch,sections,cells,observations,represented){
    const unknown=[],unsupported=[],rows=[],seen=new Set();
    const counts={raw:fleet.length,live:Array.isArray(observations)?observations.filter(v=>v?.kind==='tram').length:null};
    const out=()=>Object.freeze({epoch,railClock:clock,counts:Object.freeze(counts),rows:Object.freeze(rows.sort((a,b)=>a.key.localeCompare(b.key))),
      sections:Object.freeze(sections??[]),unknown:Object.freeze([...new Set(unknown)].sort()),unsupported:Object.freeze([...new Set(unsupported)].sort()),observationComplete:unknown.length===0,
      clearanceProven:false,admissionSupported:false});
    if(!Array.isArray(observations))unknown.push('live-frame-unavailable');
    if(!cells||!Array.isArray(sections)||sections.some(q=>!q.complete))unknown.push('native-rail-selection-unavailable');
    if(fleet.length>512||Array.isArray(observations)&&observations.length>1024){unknown.push('rail-roster-bound');return out();}
    // Raw parked/service-represented actors are retained, with explicit activity flags.
    const real=Array.isArray(observations)?observations.filter(v=>v?.kind==='tram'):null;
    const served=represented??null;
    if(real?.length)unsupported.push('live-rail-motion-unknown');
    if(!Array.isArray(observations)||!served)unknown.push('rail-representation-unknown');
    for(const tr of fleet){
      const key='rail:'+tr.id,generation=tramPathIdentity(tr);
      if(typeof tr.id!=='string'||seen.has(key)){unknown.push('rail-id-invalid');continue;}seen.add(key);
      const q=tr.path&&Number.isFinite(tr.s)&&[1,-1].includes(tr.dir)?pointAt(tr.path,tr.s,tr.dir):null;
      const p=q&&[q.x,q.y,q.dx,q.dy].every(Number.isFinite)?Object.freeze({x:q.x,y:q.y,ang:Math.atan2(q.dy*tr.dir,q.dx*tr.dir)}):null;
      const limit=cells?.limits?.get(tr);
      rows.push(Object.freeze({key,generation,source:tr.source??null,routeId:tr.routeId??null,runId:tr.runId??null,s:tr.s??null,dir:tr.dir??null,pose:p,
        parked:!!tr.parked,represented:served?served(tr):null,finishing:!!tr.finishing,dwell:tr.dwell??null,boarding:!!tr.boarders,
        travelDistance:Number.isFinite(tr.travelDistance)?tr.travelDistance:null,limit:limit?Object.freeze({room:limit.room,section:limit.section,owner:'rail:'+limit.owner}):null}));
      if(generation===null||!p||!served||!Number.isFinite(tr.s)||![1,-1].includes(tr.dir))unknown.push('rail-source:'+key);
      if(tr.source!=='sim'||tr.gone||tr.parked||tr.finishing||tr.boarders||tr.dwell>0||served?.(tr))unsupported.push('rail-lifecycle-or-source:'+key);
    }
    for(let n=0;n<(real?.length??0);n++){
      const q=real[n],key='live-rail:'+String(q.id??q.vehicleId??'unknown:'+n);
      if(seen.has(key)||key.length>160){unknown.push('live-rail-identity-unknown');continue;}seen.add(key);
      const ang=Number.isFinite(q.ang)?q.ang:[q.dx,q.dy].every(Number.isFinite)&&Math.hypot(q.dx,q.dy)>0?Math.atan2(q.dy,q.dx):null;
      const p=[q.x,q.y,ang].every(Number.isFinite)?Object.freeze({x:q.x,y:q.y,ang}):null;
      if(!p)unknown.push('live-rail-pose-unknown');
      rows.push(Object.freeze({key,generation:null,source:q.source??'unknown',kind:'tram',pose:p,stableIdentity:false,active:true}));
    }
    return out();
  }
  function interlockSectionObservation(section,rows,ready,limits){
    const list=rows.slice().sort((a,b)=>a.arrival-b.arrival||a.tr.id.localeCompare(b.tr.id));
    if(list.length>64||list.some(q=>!Number.isFinite(q.room)||!Number.isFinite(q.arrival)||typeof q.arm!=='string'))return Object.freeze({section,complete:false,requests:Object.freeze([])});
    // The existing crossingLimits order chooses the first inside, otherwise first pending.
    // Copy the actual limit output. This is an observation of selection, never an ownership/clearance certificate.
    const ranked=list.filter(q=>ready.includes(q));
    const selected=ranked.find(q=>q.room< -1e-8)??ranked[0];
    const requests=list.map(q=>{const l=limits.get(q.tr);return Object.freeze({key:'rail:'+q.tr.id,generation:tramPathIdentity(q.tr),dir:q.tr.dir,
      arm:q.arm,arrival:q.arrival,room:q.room,positionClass:q.room< -1e-8?'inside-proxy':'pending',
      eligible:ready.includes(q),limited:!!l,limitRoom:l?.room??null,limitOwner:l?'rail:'+l.owner:null});});
    return Object.freeze({section,complete:requests.every(q=>q.generation!==null),selected:selected?'rail:'+selected.tr.id:null,requests:Object.freeze(requests),
      nativeOwnerClosure:false,rearClearProven:false});
  }

  function update(dt,renderer=null) {
    frame=null;
    if(typeof SofiaLive!=='undefined'){
      const now=Date.now();
      SofiaLive.beginSimulationFrame?.(now,dt);
      SofiaLive.commitPending?.(now);
      SofiaLive.captureSimulationFrame?.();
    }
    clock += dt;
    if(typeof Drivers!=='undefined'&&Drivers.refreshVehicleIndex)Drivers.refreshVehicleIndex();
    if (live && Date.now() - live.at > 90000) live = null;
    scheduleTrams();
    // Keep the fallback fleet moving even while the live feed is available.
    let localSections=null,localRepresented=null;
    const cells=typeof VehicleGeometry!=='undefined'?railTraffic(null,INTERLOCK_FRAME_CAPTURE_ENABLED?(rows,served)=>{localSections=rows;localRepresented=served;}:null):null;
    if(INTERLOCK_FRAME_CAPTURE_ENABLED){
      const epoch=++interlockFrameEpoch,observations=typeof SofiaLive!=='undefined'?SofiaLive.simulationRows:null;
      const rail=captureInterlockRailFrame(epoch,localSections,cells,observations,localRepresented);
      const road=typeof Drivers!=='undefined'?Drivers.captureInterlockRoadFrame(renderer,epoch,observations):null;
      lastInterlockFrame=Object.freeze({epoch,road,rail,priorRoadPose:true,railPreAdvance:true,admissionSupported:false});
    }
    if(INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED)nativeRailOfferLifecycle();
    const local=INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED&&localRailPrepare(cells,renderer,typeof SofiaLive!=='undefined'?SofiaLive.simulationRows:null,dt);
    if(INTERLOCK_PAIRED_RAIL_ENABLED&&!local)pairedPrepare(cells,renderer,typeof SofiaLive!=='undefined'?SofiaLive.simulationRows:null,dt);
    if(INTERLOCK_RAIL_CAP_ENABLED)railCapPrepare(cells,typeof SofiaLive!=='undefined'?SofiaLive.simulationRows:null,dt,INTERLOCK_FRAME_CAPTURE_ENABLED?lastInterlockFrame:null);
    for(const tr of fleet){
      if(tr.parked)continue;
      const before=pointAt(tr.path,tr.s,tr.dir),dir=tr.dir,s=tr.s,sign=tr.bodySign||1;
      if(INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED)nativeRailOfferBegin(tr,dt);
      advance(tr,dt,cells,before);
      if(INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED)nativeRailOfferFinish(tr);
      if(INTERLOCK_RAIL_CAP_ENABLED)railCapObserve(tr,s,dir);
      if(INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED&&local)localRailAck(tr,s,dir);
      if(INTERLOCK_PAIRED_RAIL_ENABLED&&!local)pairedRailAck(tr,s,dir);
      // Count consecutive standstill only. A partial advance can apply
      // the brake without stopping, and platform dwell is scheduled.
      if(dt>0)tr.blockedSeconds=tr.clearanceBlocked&&tr.s===s?(tr.blockedSeconds||0)+dt:0;
      if(tr.finishing&&tr.dir!==dir&&!passengerActivity(tr)){tr.parked=true;continue;}
      if(tr.s===s&&tr.dir===dir)continue;
      // Switch cabs at a reversal. Lamps follow travel while the body
      // keeps its orientation and the wheels roll back continuously.
      const p=pointAt(tr.path,tr.s,tr.dir);
      tr.bodySign=(p.dx*before.dx+p.dy*before.dy)*tr.dir*dir<0?-sign:sign;
      // The rectangular sweep is unchanged by swapping its ends. Avoid
      // interpolating a fictitious half-turn through the neighbouring lane.
      if(tr.bodySign!==sign)tr.sweepFrom.ang+=Math.PI;
      tr.wheelDistance=(tr.wheelDistance||0)+sign*Math.abs(tr.s-s);
    }
  }

  /* what a renderer needs: where each tram is and which way it points */
  const simulatedSnapshotPath=new WeakMap();
  // Publish only after every tram has moved. The public list can be sorted
  // or extended by its caller, but shares the same read-only pose records
  // as crossing, boarding, ride cameras and ETAs throughout the frame.
  function publishedFrame(){
    if(!frame||typeof SofiaLive==='undefined')return frame;
    return !SofiaLive.checkingOccupancy&&frame.observations===SofiaLive.simulationRows?frame:null;
  }
  function publishPoses(){
    const cached=publishedFrame();
    if(cached)return cached.rows;
    const rows=Trams.list(true),byVehicle=new Map();
    for(const pose of rows){
      const run=simulatedSnapshotPath.get(pose);
      if(run){
        byVehicle.set(run.tr,pose);
        if(pose.sweepFrom)pose.sweepFrom=Object.freeze({...pose.sweepFrom});
      }
      Object.freeze(pose);
    }
    frame={rows:Object.freeze(rows),byVehicle,observations:typeof SofiaLive==='undefined'?null:SofiaLive.simulationRows};
    return frame.rows;
  }
  function readPoses(includeSimPath=false){
    return publishedFrame()?.rows.slice()??list(includeSimPath);
  }
  function list(includeSimPath=false) {
    const real=visibleObservations();
    const served=representedTrams(real);
    const out=[...real];
    for (const tr of fleet) {
      if(tr.parked||served(tr))continue;
      const p = pointAt(tr.path,tr.s,tr.dir);
      const turnbackDistance=Math.abs(turnback(tr)-tr.s);
      const snapshot={
        id:tr.id,vehicleId:tr.id,routeId:tr.routeId,runId:tr.runId,
        num: tr.route.num, color: tr.route.color, name: tr.route.name,
        destination:tr.dir>0?tr.path.forwardSign:tr.path.reverseSign,
        x: p.x, y: p.y, dx: p.dx * tr.dir, dy: p.dy * tr.dir,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir),
        bodySign:tr.bodySign||1,wheelDistance:tr.wheelDistance||0,
        braking:tr.dwell>0||!!tr.clearanceBlocked,
        stopped: tr.dwell > 0, at: tr.at ? tr.at.n : null,
        turnbackDistance,straightAhead:Math.min(p.straight||0,turnbackDistance),
        speed:tr.speed,dwellRemaining:Number.isFinite(tr.dwell)?Math.max(0,tr.dwell):null,clearanceBlocked:!!tr.clearanceBlocked,clearanceReason:tr.clearanceReason??null,
        // Keep coaches fully opaque while the service source changes. The
        // source selector already guarantees one representation per departure;
        // alpha fades made the same physical tram appear to flicker.
        source: 'sim',handoffOpacity:1,
        blockedSeconds:tr.blockedSeconds||0,
        queueLeader:tr.clearanceReason==='rail-queue'?tr.queueLeader:null,
        railSection:tr.clearanceReason==='rail-junction'?tr.railSection:null,
        junctionOwner:tr.clearanceReason==='rail-junction'?tr.junctionOwner:null,yieldingTo:tr.yieldingTo,distance:tr.travelDistance||0,sweepFrom:tr.sweepFrom
      };
      if(INTERLOCK_PAIRED_RAIL_ENABLED){
        (pairedSnapshots??=new WeakMap()).set(snapshot,{actor:tr,path:tr.path,generation:tramPathIdentity(tr),dir:tr.dir,s:tr.s,clock,epoch:lastInterlockFrame?.epoch});
      }
      if(includeSimPath)simulatedSnapshotPath.set(snapshot,{tr,path:tr.path,stop:tr.at,s:tr.s,dir:tr.dir});out.push(snapshot);
    }
    return out;
  }

  /* the live feed hands us real vehicles in board tiles; they replace the
     simulated ones for as long as the feed stays fresh */
  function setLive(vehicles) {
    frame=null;
    if (!vehicles || !vehicles.length) { live = null; return; }
    live = { at: Date.now(), list: vehicles.map(v => ({
      num: v.num, color: v.color || '#F7941D', name: v.name || '',
      x: v.x, y: v.y, dx: v.dx == null ? 1 : v.dx, dy: v.dy == null ? 0 : v.dy,
      etaBearing:Number.isFinite(v.bearing)?v.bearing:
        Number.isFinite(v.dx)&&Number.isFinite(v.dy)&&Math.hypot(v.dx,v.dy)>1e-6?
          (Math.atan2(v.dx,-v.dy)*180/Math.PI+360)%360:null,
      transitionBlocked:!!v.transitionBlocked,
      braking:!!v.stopped,stopped: !!v.stopped, at: v.at || null, source: 'live', bearing: v.bearing
    })) };
  }

  function routeOf(num) { return routes.find(r => r.num === num) || null; }

  // Resolve the vehicle before consulting the requested stop. Filtering
  // by destination first would silently decide which branch a tram takes.
  function observedApproach(route,tr,stop){
    let bearing=tr.etaBearing;
    if(bearing===undefined&&Math.hypot(tr.dx,tr.dy)>1e-6)
      bearing=Math.atan2(tr.dx,-tr.dy)*180/Math.PI;
    if(!Number.isFinite(bearing)||tr.transitionBlocked)return null;
    const matches=[];
    for(const path of route.paths){
      for(const dir of [1,-1]){
        let car;
        if(typeof SofiaLive!=='undefined'&&SofiaLive.project){
          car=SofiaLive.project(path,tr.x,tr.y,bearing+(dir<0?180:0),true,true);
        }else{
          car=project(path,tr.x,tr.y);
          const h=samplePath(path,car.s),angle=bearing*Math.PI/180;
          car.dot=dir*(h.dx*Math.sin(angle)-h.dy*Math.cos(angle));
          if(car.d>=.16||car.dot<=.8)continue;
        }
        if(!car)continue;
        if(car.ambiguous||typeof SofiaLive!=='undefined'&&SofiaLive.orderedPlatforms&&!SofiaLive.orderedPlatforms(path,true))return null;
        const marker=project(path,stop.x,stop.y,true);
        if(marker.ambiguous||marker.d>=2.2)return null;
        // The public stop can group offset directional platforms.
        const platforms=path.stops.filter(s=>s.n===stop.n&&Math.hypot(s.x-stop.x,s.y-stop.y)<.36);
        if(platforms.length>1||!platforms.length&&route.stops?.some(st=>st.n===stop.n&&
           Math.hypot(st.x-stop.x,st.y-stop.y)<.36))return null;
        const here=platforms[0],target=here?.markerS??marker.s;
        const along=(target-car.s)*dir;
        // Simulation berths move away from crossings. Live observations
        // follow the mapped platform, including the target itself.
        const stops=path.stops.filter(st=>{
          const at=st.markerS??st.s;
          return (at-car.s)*dir>0&&(target-at)*dir>0;
        }).length;
        // A projected marker is enough to estimate distance. Only name
        // the onward platform when this run actually serves both stops.
        const next=here&&path.stops[path.stops.indexOf(here)+dir];
        const served=s=>s.s>=(path.serviceStart??path.startS??0)&&s.s<=(path.endS??path.len);
        const nextStop=next&&served(here)&&served(next)&&(next.s-here.s)*dir>0?next.n:null;
        matches.push({along,stops,d:car.d,dot:car.dot,nextStop,path,dir});
      }
    }
    // An exact position and tangent distinguish diverging tracks at
    // the fork itself. Equal tangents still leave both branches possible.
    const exact=matches.filter(m=>m.d<1e-6&&m.dot>1-1e-6);
    const candidates=exact.length?exact:matches;
    // Reciprocal shapes can support the same prediction. Withhold it
    // when they disagree on direction, stop count or distance.
    candidates.sort((a,b)=>b.along-a.along);
    const first=candidates[0];
    if(!first||candidates.some(m=>(m.along<0)!==(first.along<0)||
      first.along-m.along>.16||first.stops!==m.stops))return null;
    // Agreement on arrival time does not imply agreement after a fork.
    if(matches.some(m=>m.nextStop!==first.nextStop))first.nextStop=null;
    return first;
  }

  /* the platform nearest a point, for the "next tram" card */
  function nextAt(x, y, within) {
    const r = within || 2.5;
    let best = null;
    for (const st of TRAM_STOPS) {
      const d = Math.hypot(st.x - x, st.y - y);
      if (d < r && (!best || d < best.d)) best = { stop: st, d };
    }
    if (!best) return null;
    const eta = [];
    const vehicles=readPoses(true);
    // Queue leaders may serve another line or skip this platform.
    // Follow only simulated IDs in this snapshot and stop at cycles.
    let byId;
    function waitingSection(tr){
      if(!tr.clearanceBlocked)return null;
      byId??=new Map(vehicles.filter(v=>v.source==='sim'&&v.id).map(v=>[v.id,v]));
      const seen=new Set();
      while(tr?.clearanceBlocked&&!tr.stopped&&!seen.has(tr.id)){
        if(tr.railSection)return tr.railSection;
        seen.add(tr.id);
        tr=byId.get(tr.queueLeader);
      }
      return null;
    }
    for (const tr of vehicles) {
      const route = routeOf(tr.num);
      if (!route || !best.stop.nums.includes(tr.num)) continue;
      const details=simulatedSnapshotPath.get(tr),knownPath=details?.path;
      const atSelected=!!(tr.stopped&&details?.stop&&details.stop.n===best.stop.n&&
        Math.hypot(details.stop.x-best.stop.x,details.stop.y-best.stop.y)<.36);
      if(!knownPath){
        const fix=typeof SofiaLive!=='undefined'&&SofiaLive.arrivalPose?SofiaLive.arrivalPose(tr,true):tr;
        const approach=observedApproach(route,fix,best.stop);
        if(approach&&approach.along<0)continue;
        const seconds=approach&&typeof SofiaLive!=='undefined'?
          SofiaLive.conservativeEta(approach.along,tr,approach.stops):null;
        // Show the spread only when both positions agree on the run
        // and direction. A passed platform must never reappear.
        let upperSeconds=null;
        if(fix!==tr&&Number.isFinite(seconds)){
          const shown=observedApproach(route,tr,best.stop);
          if(shown&&shown.path===approach.path&&shown.dir===approach.dir&&shown.along>approach.along)
            upperSeconds=SofiaLive.conservativeEta(shown.along,tr,shown.stops);
        }
        eta.push({num:tr.num,upperSeconds,nextStop:tr.source==='live'&&Number.isFinite(seconds)?approach.nextStop:null,seconds,live:tr.source==='live',
          stale:tr.source==='stale',uncertain:!!tr.transitionBlocked,
          reportedStop:typeof SofiaLive!=='undefined'?SofiaLive.reportedStop?.(tr):null,
          stopped:!!tr.stopped,noProgress:!!tr.noProgress,observedAt:tr.observedAt});
        continue;
      }
      const carS=details.s,direction=details.dir;
      // A matched simulated stop is the actual event position on this run.
      // The public stop marker can be a nearby platform on the same line.
      const namedStops=knownPath.stops.filter(s=>s.n===best.stop.n);
      const routeStops=namedStops.filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number.isFinite(s.s)&&Math.hypot(s.x-best.stop.x,s.y-best.stop.y)<.36);
      if(routeStops.length>1||namedStops.some(s=>!Number.isFinite(s.x)||!Number.isFinite(s.y)||!Number.isFinite(s.s))||
         typeof SofiaLive!=='undefined'&&SofiaLive.orderedPlatforms&&!SofiaLive.orderedPlatforms(knownPath)){
        eta.push({num:tr.num,seconds:null,live:false,stale:false});continue;
      }
      let stopS=atSelected?carS:routeStops[0]?.s;
      if(stopS==null){
        // A platform listed for this line but absent on this run belongs
        // to another direction or clipped section. Only project markers
        // without a corresponding entry in the line inventory.
        if(route.stops.some(s=>s.n===best.stop.n&&
          Math.hypot(s.x-best.stop.x,s.y-best.stop.y)<.36))continue;
        const marker=project(knownPath,best.stop.x,best.stop.y);
        if(marker.d>=2.2)continue;
        stopS=marker.s;
      }
      // A clipped source shape can continue beyond the actual cab-change
      // point (including a repeated terminal spur). Never advertise an
      // arrival or following platform that this service leg cannot reach.
      const serviceStart=knownPath.serviceStart??knownPath.startS??0;
      const serviceEnd=knownPath.endS??knownPath.len;
      const withinService=s=>Number.isFinite(s)&&s>=serviceStart-1e-8&&s<=serviceEnd+1e-8;
      if(!withinService(stopS))continue;
      const along=(stopS-carS)*direction;
      if(along>=0||atSelected){
        function travelTime(vehicle,s){
          if(vehicle.clearanceBlocked||!Number.isFinite(vehicle.speed)||vehicle.speed<=0||
             !Number.isFinite(vehicle.dwellRemaining))return null;
          const stops=knownPath.stops.filter(q=>(q.s-s)*direction>0&&(stopS-q.s)*direction>0).length;
          return (stopS-s)*direction/vehicle.speed+stops*DWELL+vehicle.dwellRemaining;
        }
        let simulated=atSelected||along<=1e-6?0:travelTime(tr,carS);
        let waitReason=simulated===null&&tr.clearanceBlocked?tr.clearanceReason:null;
        let blocker=tr;
        // No overtaking on a shared run. Bound arrival by the latest
        // leader departure, without adding time already spent in parallel.
        if(simulated>0){
          const queue=[];
          for(const leader of vehicles){
            const ahead=simulatedSnapshotPath.get(leader);
            if(ahead?.path!==knownPath||ahead.dir!==direction)continue;
            const remaining=(stopS-ahead.s)*direction;
            if(remaining>=0&&remaining<along)queue.push({leader,remaining,s:ahead.s});
          }
          let departure=0;
          for(const {leader,remaining,s} of queue.sort((a,b)=>a.remaining-b.remaining)){
            const time=travelTime(leader,s);
            if(time===null){simulated=null;waitReason='rail-queue';blocker=leader;break;}
            const upcomingDwell=routeStops.length&&remaining>1e-6?DWELL:0;
            departure=Math.max(departure,time)+upcomingDwell;
            simulated=Math.max(simulated,departure);
          }
        }
        if(simulated!==null)simulated=Math.ceil(simulated);
        // Only a known run identifies the next platform beyond this stop.
        const next=routeStops.length===1?
          knownPath.stops[knownPath.stops.indexOf(routeStops[0])+direction]:null;
        eta.push({num:tr.num,nextStop:next&&withinService(next.s)?next.n:null,seconds:simulated,live:false,stale:false,
          waitReason,...(waitReason?{railSection:waitingSection(blocker)}:{})});
      }
    }
    eta.sort((a, b) => (Number.isFinite(a.seconds)?a.seconds:Infinity) - (Number.isFinite(b.seconds)?b.seconds:Infinity));
    const nearby=eta.slice(0,4);
    return {stop:best.stop,eta:typeof SofiaLive!=='undefined'&&SofiaLive.arrivalDetails?
      nearby.map(row=>SofiaLive.arrivalDetails('tram',row)):nearby};
  }

  return {
    routes,
    fit,
    update,
    list:readPoses,publishPoses,
    setLive,tramReplacement,passengerServices,passengerPose,servePassengers,turnback,previewTramBodyBounds,previewTramBodyWindow,previewTramTurnbackWindow,dwellSeconds:DWELL,
    departureCounts(observations){
      const real=protectPassengers(observations.filter(v=>v.kind==='tram'));
      const rows=real.length?real:protectPassengers((live?.list||[]).filter(t=>t.x>=0&&t.x<=GRID&&t.y>=0&&t.y<=GRID));
      const served=representedTrams(rows);
      let simulated=0;
      for(const tr of fleet)if(!tr.parked&&!served(tr))simulated++;
      return {total:rows.length+simulated,simulated};
    },
    // Use the actual simulated run and cab direction, including turnbacks.
    ridePath(snapshot){
      const tr=fleet.find(t=>t.id===snapshot.id&&!t.parked);
      return tr?{stops:tr.path.stops,s:tr.s,dir:tr.dir,limit:turnback(tr)}:null;
    },
    // Startup checks end at the next platform. Longer reservations can
    // span a departure, but must pay each dwell in travel order and
    // never extrapolate through the turnback or move the actual fleet.
    departureSweep(snapshot,seconds,includeDepartures=false){
      if(snapshot.source!=='sim'||(snapshot.stopped&&!includeDepartures))return [];
      let tr=fleet.find(t=>t.id===snapshot.id);
      if(!tr||tr.parked)return [];
      let available=seconds-(includeDepartures?tr.dwell:0);
      if(!(available>0))return [];
      // At the repeated A-B-A spur the arriving cab still points at
      // the turnback throughout dwell. A departure reservation needs
      // the outbound cab after dwell, with no travel on the skipped spur.
      if(includeDepartures&&tr.dir<0&&tr.s===tr.path.serviceStart)
        tr={s:tr.s,speed:tr.speed,path:tr.path,dir:1};
      let reach=Math.min(tr.speed*available,(turnback(tr)-tr.s)*tr.dir);
      const stops=tr.path.stops;
      for(let i=tr.dir>0?0:stops.length-1;i>=0&&i<stops.length;i+=tr.dir){
        const d=(stops[i].s-tr.s)*tr.dir;
        if(d>=reach)break;
        if(d<=0)continue;
        if(!includeDepartures){reach=d;break;}
        available-=DWELL;
        reach=Math.min(reach,Math.max(d,tr.speed*available));
        if(reach<=d)break;
      }
      if(INTERLOCK_PAIRED_RAIL_ENABLED)reach=pairedForecastReach(snapshot,tr,reach);
      const poses=[],n=Math.ceil(reach/.08);
      for(let i=1;i<=n;i++){
        const p=pointAt(tr.path,tr.s+tr.dir*reach*i/n,tr.dir);
        poses.push({x:p.x,y:p.y,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)});
      }
      return poses;
    },
    routeOf,
    pairedRoadPermission, pairedCompositePermission, pairedCompositeEpoch, pairedFanTravelEpoch, pairedFanTravelPermission, localResourcePermission,
    nextAt,
    onStop(fn) {
      const listener={fn,active:true};listeners.push(listener);
      return () => {if(!listener.active)return;listener.active=false;const i=listeners.indexOf(listener);if(i>=0)listeners.splice(i,1);};
    },
    get live() { return !!live; },
    get source() {
      if(typeof SofiaLive!=='undefined'){
        const rows=SofiaLive.simulationRows?.filter(v=>v.kind==='tram')??SofiaLive.list('tram');
        if(rows.some(t=>t.source==='live'))return 'live';
        if(rows.some(t=>t.source==='stale'))return 'stale';
      }
      return live?'live':'sim';
    },
    get clock() { return clock; },
    /* for the tests: how many trams are out, and which way they are going */
    get fleet() { return fleet.filter(t=>!t.parked).map(t => ({ num: t.route.num, s: t.s, dir: t.dir, len: t.path.len, dwell: t.dwell, distance:t.travelDistance||0 })); },
    get speed() { return SPEED; }
  };
})();
