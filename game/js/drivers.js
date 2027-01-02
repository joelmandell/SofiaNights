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
  const NODE = 1e5;                // endpoint key precision: 0.00001 tile
  const KINDS = ['sedan', 'hatch', 'van', 'taxi', 'police', 'semi', 'sedan', 'hatch', 'van'];
  const COLS = ['#e8e4dc', '#b9bfc4', '#2f3a4a', '#c9483c', '#d9b23e', '#7d8288', '#dfe3e6', '#8f5a3c'];

  let nodes=null,edges=null,fleet=[],signals=[],clock=0,world=null,worldSignature='';
  let tripEdges;
  let worldRoadRevision=-1;
  const customRoadEdges=new Map();
  let customTurnChecks=new Map();
  let spawnSerial=0,desiredCars=96,nextAdmission=0,initialized=false;
  const routeStats={plans:0,expanded:0,failed:0};
  const poses=new WeakMap();
  const unmatchedSignals=[],suppressedSignals=[];
  let signalSource={kind:'inferred',mapped:0,matched:0};
  const MAJOR = new Set(['trunk','primary','secondary','tertiary']);
  let busRoutes = null, buses = [];
  const GAP=.065;
  const gapFor=(a,b)=>VehicleGeometry.size(a).l+VehicleGeometry.size(b).l+GAP;     // a car and the gap it leaves
  const BAY = 3.0 / 25;                         // how far a bus pulls to the kerb
  function bayLimit(dim){return BAY+Math.max(0,dim.w+.012-LANE*.5);}
  const BUS_EXIT_FADE_SECONDS=.9;
  // Each linear ramp costs half its duration in lost progress. Allocate
  // both from the existing 0.7 s empty-stop allowance. Boarding still
  // owns its full door timeout.
  const BUS_RAMP_SECONDS=.4, EMPTY_STOP_SECONDS=.3;
  const MAX_CITIZEN_BUS_PASSENGERS=12,boardingTimeout=4;
  const VEHICLE_BUCKET=1;
  let vehicleBuckets=new Map();
  let vehicleIndex=new Map();
  let liveSweepT0=0,liveSweepT1=1;
  const junctionOwners=new Map(),junctionClaimBuckets=new Map();
  let activePedestrianClaims=0,emergencyClaimSerial=0;
  const junctionBuckets=new Map(),interiorNodes=[];
  const transitJunctions=new WeakMap();
  let junctionRevision=0;
  const parkingByEdge=new Map(),deliveryByEdge=new Map();
  const parkingKinds=new Set(['sedan','hatch','taxi','van']);
  const parkingStats={arrivals:0,departures:0};
  const networkStats={travelTiles:0,delaySeconds:0,junctionsCleared:0,laneChanges:0};
  const recoveryStats={rerouted:0,mapClosed:0,disconnected:0,stalled:0,boundaryExit:0,tramBlocked:0};
  const recoveryEvents=[];
  const transitRecoveryStats={rerouted:0,tramBlocked:0};
  const RETIRE_SECONDS=.8, ADMIT_SECONDS=.55;
  const entryEdges=[];
  const boardEdge=node=>Math.min(node.x,node.y,GRID-node.x,GRID-node.y)<.015;
  const hashUnit=(n)=>{let x=(n|0)+0x6d2b79f5;x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);return ((x^x>>>14)>>>0)/4294967296;};
  function roadClear(kind,x,y,angle){
    return VehicleGeometry.roadClear(kind,x,y,angle,paintedAt);
  }
  const paintedAt=(x,y)=>!!world&&StreetGeometry.paintedCarriageway(world,x,y,true);

  // Visual demand only. One simulated day is 420 turn-owned seconds.
  function demandBand(g){
    const time=Math.max(0,Number(g?.t)||0),dayNumber=time/420+.665,
      calendarDay=Math.floor(dayNumber+1e-10),hour=(((dayNumber%1)+1e-10)%1)*24;
    const weekend=calendarDay%7>=5,morning=hour>=7&&hour<10,evening=hour>=16&&hour<19;
    const quiet=hour<5||hour>=23,rush=morning||evening;
    const target=quiet?78:weekend?(rush?96:84):rush?114:96;
    const purpose=quiet||evening?'home':weekend?'leisure':morning?'work':'errand';
    return {target,purpose,calendarDay,rush,quiet,weekend};
  }
  let roadCapacity=Infinity,demandPools={},growthAt=0;
  function demandFor(g){
    return Math.min(demandBand(g).target,g&&g===world?roadCapacity:Infinity);
  }
  function refreshDemand(g){
    // Leave headroom for junction queues and transit on the playable
    // network. The spacing budget is a simulation policy in lane tiles.
    let laneTiles=0;
    for(const e of edges)if(!e.closed&&!e.round&&!e.railPinch&&e.len>=.25&&canLeave(e,'sedan'))
      laneTiles+=e.len*e.lanes;
    roadCapacity=Math.floor(laneTiles/48);
    demandPools={home:[],work:[],leisure:[],errand:[]};
    if(typeof BUILDINGS==='undefined')return;
    for(const b of g.buildings){
      const cat=BUILDINGS[b.type]?.cat;
      if(!cat||!['home','prod','service','park','landmark'].includes(cat))continue;
      if(cat==='home')demandPools.home.push(b);
      if(cat==='prod'||cat==='service')demandPools.work.push(b);
      if(cat==='park'||cat==='landmark')demandPools.leisure.push(b);
      if(cat==='service')demandPools.errand.push(b);
    }
    for(const pool of Object.values(demandPools))pool.sort((a,b)=>a.y-b.y||a.x-b.x);
  }
  function zoneDestination(x,y,seed,origin,kind,context=null){
    if(!world||!origin||kind==='police'||kind==='semi')return null;
    const band=context?.band??demandBand(world),salt=seed+band.calendarDay*65537;
    // Most journeys still cross the wider road network. A small shop
    // should not attract the entire city when it is the only one built.
    const purpose=kind==='van'?'work':band.purpose,pool=demandPools[purpose];
    if(!pool?.length||hashUnit(salt+5431)>=Math.min(band.rush?.36:.18,pool.length*.045))return null;
    const b=pool[Math.floor(hashUnit(salt+8171)*pool.length)];
    // Neighborhood trips stay within a 500 m catchment. Distribute
    // them among nearby approaches instead of funneling all trips to
    // the same junction. A building under construction has no visitors.
    if(b.state==='build'||Math.hypot(b.x+b.w/2-x,b.y+b.h/2-y)>20)return null;
    const approaches=nearbyTripNodes(b);
    const offset=Math.floor(hashUnit(salt+1709)*approaches.length);
    for(let i=0;i<approaches.length;i++){
      const {node}=approaches[(offset+i)%approaches.length];
      if(Math.hypot(node.x-x,node.y-y)<4||enclosedStreetTree(node))continue;
      if(!node.incoming.some(e=>allowed(e,kind)&&canLeave(e,kind)&&!(context?.queue??queueDelay).has(e)&&
        !StreetGeometry.underground(e.road)))continue;
      return {x:node.x,y:node.y,purpose};
    }
    return null;
  }
  const key = (p) => Math.round(p[0] * NODE) + ',' + Math.round(p[1] * NODE);

  // Short rail crossings can use a timed gap. A long single lane with
  // no intermediate turn needs enough space to pass an opposing tram.
  // Keep the whole approach available to transit and avoid stranding
  // ordinary trips halfway down an uninterrupted row of segments.
  function markSharedRailCorridors(){
    if(typeof RailGeometry==='undefined'||!RailGeometry.nearest)return;
    const tram=VehicleGeometry.size('tram'),car=VehicleGeometry.size('hatch');
    const visited=new Set();
    for(const start of edges){
      if(start.a.incoming.length!==0&&!start.a.junction&&!start.a.signal)continue;
      const run=[];
      let blocked=0;
      for(let e=start;e&&e.one&&!e.round&&!visited.has(e);e=e.b.out[0]){
        visited.add(e);
        if(StreetGeometry.underground(e.road))break;
        run.push(e);
        const limit=tram.w+2*car.w-StreetGeometry.width(e.road)/2;
        if(limit>0&&e.lanes===1){
          const n=Math.ceil(e.len/.08);
          for(let i=0;i<n;i++){
            const s=e.len*(i+.5)/n;
            const r=RailGeometry.nearest(e.a.x+s*e.dx,e.a.y+s*e.dy);
            if(r&&r.d<limit&&Math.abs(r.ux*e.dx+r.uy*e.dy)>.95)blocked+=e.len/n;
          }
        }
        if(e.b.junction||e.b.signal||e.b.out.length!==1||e.b.incoming.length!==1)break;
      }
      // Treat more than two full tram lengths as sustained shared running.
      if(blocked<=4*tram.l)continue;
      for(const e of run)e.railPinch=run;
    }
  }
  // Re-evaluate the last available diversion when a player edits
  // connections or a building closes a street.
  function refreshRailApproaches(){
    for(const edge of edges){
      edge.railApproach=null;
      edge.railMergeMargin=0;
    }
    for(const start of edges){
      // At Maria Luiza two through lanes become one beside the rail.
      // Keep both queue noses outside the intersecting carriageway
      // while a car from the cross street turns into the shifted lane.
      if(start.sharedTrack&&start.railOffset&&start.lanes===1){
        for(const e of start.a.incoming){
          if(!e.one||e.lanes<2||e.dx*start.dx+e.dy*start.dy<.95)continue;
          for(const arm of start.a.incoming){
            const sine=Math.abs(e.dx*arm.dy-e.dy*arm.dx);
            if(!arm.one||sine<.7)continue;
            const margin=StreetGeometry.width(arm.road)/2/sine+GAP;
            if(e.len>margin+VehicleGeometry.size('semi').l*2+GAP)
              e.railMergeMargin=Math.max(e.railMergeMargin,margin);
          }
        }
      }
      const run=start.railPinch;
      if(!run||run[0]!==start)continue;
      const upstream=new Set([start]);
      for(const edge of upstream)for(const prev of edge.a.incoming){
        if(prev.railPinch||prev.railApproach||!reachesExit(prev,'sedan')||
           reachesExit(prev,'sedan',true))continue;
        prev.railApproach=run;
        upstream.add(prev);
      }
    }
  }
  function directionalLanes(r){
    return Math.max(1,Math.min(4,Math.ceil((r.l||2)/((r.o||r.r)?1:2))));
  }
  /* one pass over the streets: every way becomes an edge between the nodes
     its ends land on, with its length, its direction and its lanes */
  function build() {
    if (edges) return;
    nodes = new Map();
    edges = [];
    const exitTails=[];
    const add = (p) => {
      const k = key(p);
      let n = nodes.get(k);
      if (!n) nodes.set(k, n = { id:`junction:${k}`, stableId:`junction:${k}`, x: p[0], y: p[1], out: [], incoming: [] });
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
        const stableId=`osm:${r.i}:segment:${i}:forward`;
        const e = { id:stableId,stableId,sourceWayId:String(r.i),sourceSegment:i,direction:'forward',
                    a, b, dx: dx / len, dy: dy / len, len,
                    lanes: directionalLanes(r),
                    round: !!r.r, one: !!r.o, name: r.n || '', road: r };
        // TM51 uses the inside lane along Botev and through the bend.
        // Only one freight queue fits between the tram and the kerb.
        if(e.one&&e.sourceWayId==='300226733'){e.lanes=1;e.railOffset=.25;}
        // Maria Luiza at Ekzarh Yosif. The road source follows the
        // running rail. Keep the queue outside the southbound cab.
        if(e.one&&(e.sourceWayId==='671108374'||e.sourceWayId==='311177017'))e.railOffset=.27;
        // Southbound on Maria Luiza, the road and its approach run
        // between tracks. Stay right of the opposing cab and let a
        // following tram queue behind traffic on the shared rail.
        if(e.one&&(e.sourceWayId==='1189405695'||e.sourceWayId==='672182803'||
           e.sourceWayId==='1001137134'||e.sourceWayId==='1001137133')){
          e.railOffset=.27;
          e.sharedTrack=true;
          e.lanes=1;
        }
        // The San Stefano westbound tracks occupy the inside strip.
        // Keep one through queue across the change in mapped lane count.
        if(e.one&&(e.sourceWayId==='769475704'||e.sourceWayId==='1083608012')){
          e.railOffset=.27;
          e.lanes=1;
        }
        if(e.one&&e.lanes===1&&StreetGeometry.width(r)>=.94&&
           Math.min(a.x,b.x)<79.95&&Math.max(a.x,b.x)>65.08&&Math.abs(e.dx)>.98&&
           !e.round&&!StreetGeometry.underground(r)&&typeof RailGeometry!=='undefined'&&RailGeometry.nearest){
          // Single-lane carriageways may be mapped along the track
          // itself. Confirm a parallel rail and room for the truck
          // on the right before shifting the entire through queue.
          const off=.35;
          e.railOffset=[0,.25,.5,.75,1].every(f=>{
            const x=a.x+f*dx,y=a.y+f*dy,n=RailGeometry.nearest(x,y);
            return n&&n.d<.08&&Math.abs(n.ux*e.dx+n.uy*e.dy)>.99&&
              RailGeometry.nearest(x-e.dy*off,y+e.dx*off).d>.29;
          }) ? off : 0;
        }
        // The parallel track turns across the last short link.
        // Carry the outer strip through the bend without recentering.
        if(e.sourceWayId==='1462612854')e.railOffset=.35;
        // Preserve the mapped count on the source road. Only the
        // outer strip can carry an independent queue on Botev.
        if(e.one&&e.lanes<=2&&botevRailWays.has(e.sourceWayId)){
          e.railMedian=true;
          if(e.sourceWayId==='671908754'||e.sourceWayId==='671908752'||e.sourceWayId==='292558505')e.sharedTrack=true;
          e.lanes=1;
        }
        // At the northern turnback TM32 returns through the inner
        // lane. Merge into one outer queue before the board edge.
        if(e.one&&(e.sourceWayId==='936872678'||e.sourceWayId==='1198095905')){
          e.railOffset=.26;
          e.lanes=1;
        }
        // On the southbound Vitosha exit TM32 occupies the inner
        // lanes. Continue a single queue through
        // the bend, leaving .025 tiles between a semi and the kerb.
        if(e.one&&(e.sourceWayId==='1292783807'||e.sourceWayId==='379952744')){
          e.railOffset=.23;
          e.lanes=1;
        }
        // Vitosha's inside lane overlaps TM55. Keep the mapped width
        // but queue in one outer strip through the signal and its exit.
        if(e.one&&(e.sourceWayId==='23129354'||e.sourceWayId==='1050186715')){
          e.railOffset=.15;
          e.lanes=1;
        }
        // Dondukov's inner strip is occupied by the tram. Preserve
        // the mapped road width and queue on the clear outer strip.
        if(e.one&&e.sourceWayId==='541620979'){
          e.railOffset=.35;
          e.lanes=1;
        }
        // The diagonal tram tracks leave one usable queue on the left.
        // Keep the mapped lane count on the source road for rendering.
        // Continue the Praga queue left of the opposing rail curve.
        if(e.one&&(e.sourceWayId==='544840020'||e.sourceWayId==='544840019')){
          e.pragaLane=-.37;e.lanes=1;
        }
        if(pragaExit(e)||e.one&&e.sourceWayId==='1338889272'){
          e.pragaLane=-.30;
          e.lanes=1;
        }
        const reverseId=`osm:${r.i}:segment:${i}:reverse`;
        e.rev = { id:reverseId,stableId:reverseId,sourceWayId:String(r.i),sourceSegment:i,direction:'reverse',
                  a: b, b: a, dx: -e.dx, dy: -e.dy, len, lanes: e.lanes, round: e.round,
                  one: false, name: e.name, twin: e, road: r };
        e.twin = e.rev;
        a.out.push(e); b.incoming.push(e);
        // A restored one-way exit splits an existing approach. Keep
        // its short clipped tail for routing, never as an independent
        // origin or destination. Defer IDs to preserve seed order.
        if(r.exitNode&&i===1&&r.o&&boardEdge(b)){exitTails.push(e);continue;}
        e.uid=edgeSerial++;
        e.rev.uid=edgeSerial++;
        /* a roundabout is a ring driven one way: the way is drawn in the
           direction of travel, so only its forward edge exists */
        if (!r.o && !r.r) { b.out.push(e.rev); a.incoming.push(e.rev); edges.push(e.rev); }
        edges.push(e);
      }
    }
    tripEdges=edges.slice();
    for(const e of exitTails){
      e.uid=edgeSerial++;
      e.rev.uid=edgeSerial++;
      edges.push(e);
      // Rozova Dolina and Akatsia merge before the south boundary.
      // The inner lane of a turning van sweeps across both queues.
      // Stage the Akatsia queue on the segment before the last bend.
      for(const arm of e.a.incoming)arm.exitMargin=arm.road===e.road ? .64 : .53;
    }
    // A verified OSM junction can fall inside a simplified through link.
    // Keep route IDs and turn permissions intact. Both streets reserve
    // the same box, starting on the long edges before the short link.
    for(const link of edges){
      const cross=link.road.crossing;
      if(!cross)continue;
      const arm=edges.find(q=>q.sourceWayId===String(cross.incoming)&&
        q.b.out.some(out=>out.sourceWayId===String(cross.outgoing)));
      if(!arm||!!arm.road.tunnel!==!!link.road.tunnel||
          (arm.road.layer||0)!==(link.road.layer||0))continue;
      const node=arm.b;
      const dx=node.x-link.a.x,dy=node.y-link.a.y,along=dx*link.dx+dy*link.dy;
      if(along<=0||along>=link.len||Math.abs(dx*link.dy-dy*link.dx)>.01)continue;
      arm.crossingBox={node,offset:0};
      link.crossingStart=along;
      for(const out of node.out)if(out.sourceWayId===String(cross.outgoing))out.crossingStart=0;
      for(const out of link.b.out)if(out!==link.twin)out.crossingStart=along-link.len;
      for(const approach of link.a.incoming){
        if(approach!==link.twin)approach.crossingBox={node,offset:along,link};
      }
    }
    function addBox(e,box){
      if(!e.crossingBox)e.crossingBox=box;
      else (e.extraCrossings??=[]).push(box);
    }
    // Verified shared nodes omitted from the simplified through chords.
    // Geofabrik Bulgaria 2026-12-09, OSM/ODbL. Preserve the existing
    // directed routes and reserve the shared space on both roads.
    function protectCrossing(armId,segment,direction,wayId,waySegment,armMargin=.30){
      const arm=edges.find(e=>e.sourceWayId===armId&&e.sourceSegment===segment&&e.direction===direction);
      if(!arm||arm.road.tunnel)return;
      const node=arm.b;
      const links=edges.filter(e=>e.sourceWayId===wayId&&e.sourceSegment===waySegment);
      if(!links.length||links.some(e=>e.road.tunnel||
          (arm.road.layer||0)!==(e.road.layer||0)))return;
      const approaches=links.map(e=>{
        const x=node.x-e.a.x,y=node.y-e.a.y;
        return {e,at:x*e.dx+y*e.dy,error:Math.abs(x*e.dy-y*e.dx)};
      });
      if(approaches.some(({e,at,error})=>error>.05||at<=0||at>=e.len))return;
      function reserve(e,at){
        addBox(e,{node,offset:at-e.len,margin:e===arm?armMargin:.30});
        if(e.crossingStart==null)e.crossingStart=at;
        // A short entry cannot hold the full stop margin. Claim on
        // the feeding edge before advancing onto the short segment.
        if(at<.65)for(const prev of e.a.incoming){
          if(prev!==e.twin)addBox(prev,{node,offset:at,link:e});
        }
        if(e.len-at<.65)for(const out of e.b.out){
          if(out!==e.twin&&out.crossingStart==null)out.crossingStart=at-e.len;
        }
      }
      // Project transit onto the verified crossing without inserting
      // lane connections or giving cars any new turn permissions.
      node.throughApproaches=links;
      reserve(arm,arm.len);
      for(const {e,at} of approaches)reserve(e,at);
    }
    // Tsar Asen / Patriarch Evtimiy share OSM node 207559101
    // (Bulgaria 2026-12-09), dropped from the simplified boulevard.
    protectCrossing('1180238388',0,'forward','406712454',0,.42);
    protectCrossing('157694474',0,'reverse','255070977',0); // Dospat, 1699545500
    protectCrossing('157694459',0,'forward','157694430',1); // Stambolski, 1699545488
    protectCrossing('1412674584',0,'forward','424435386',0); // Paisiy, 243138010
    // The inside lane cuts diagonally across the approach before the shared node.
    protectCrossing('20210179',0,'forward','20270542',0,.48); // Akatsia, 3146661313
    // These OSM pairs share a mapped node inside two simplified chords.
    // Register a common right of way, never an extra routing connection.
    // Each direction and lane must clear the full width of the other road.
    if(typeof SOFIA_INTERIOR_CROSSINGS!=='undefined'){
      const segments=new Map();
      for(const e of edges)if(e.direction==='forward')segments.set(e.sourceWayId+':'+e.sourceSegment,e);
      for(const [osmId,wayA,i,wayB,j] of SOFIA_INTERIOR_CROSSINGS){
        const a=segments.get(wayA+':'+i),b=segments.get(wayB+':'+j);
        if(!a||!b||a.road.tunnel||b.road.tunnel||a.road.bridge||b.road.bridge||
            (a.road.layer||0)!==(b.road.layer||0))continue;
        const x=b.a.x-a.a.x,y=b.a.y-a.a.y,det=a.dx*b.dy-a.dy*b.dx;
        if(Math.abs(det)<.95)continue;
        const sa=(x*b.dy-y*b.dx)/det,sb=(x*a.dy-y*a.dx)/det;
        // The generator checks storage on the original chords. Clipping
        // at the board edge can shorten the unused tail (Dospat at Hristo
        // Stanchev). Keep the verified intersection if the clipped arm can
        // still hold the largest vehicle at the line. Spawn checks below
        // reject an entry whose initial pose would already occupy the box.
        const skew=Math.abs(a.dx*b.dx+a.dy*b.dy);
        const stopMargin=(road,across)=>Math.max(.30,
          (StreetGeometry.width(across.road)+skew*StreetGeometry.width(road.road))/(2*Math.abs(det))+.025);
        const fits=(road,at,across)=>{
          const clear=stopMargin(road,across)+VehicleGeometry.size('semi').l;
          return at>=(boardEdge(road.a)?clear:.9)&&road.len-at>=(boardEdge(road.b)?clear:.9);
        };
        if(!fits(a,sa,b)||!fits(b,sb,a))continue;
        // Every edge has a geometric twin, including one-way streets.
        // Only directed approaches in the graph can take a reservation.
        const node={osmId,x:a.a.x+sa*a.dx,y:a.a.y+sa*a.dy,incoming:[],out:[],
          throughApproaches:[a,a.twin,b,b.twin].filter(q=>q&&q.a.out.includes(q))};
        for(const [road,at,across] of [[a,sa,b],[b,sb,a]]){
          const margin=stopMargin(road,across);
          for(const e of [road,road.twin]){
            if(!node.throughApproaches.includes(e))continue;
            const s=e===road?at:e.len-at;
            addBox(e,{node,offset:s-e.len,margin});
            if(e.crossingStart==null)e.crossingStart=s;
          }
        }
        interiorNodes.push(node);
      }
    }
    protectCrossing('19851266',0,'forward','503016684',0); // Aksakov, 207611768
    // A mapped vertex can survive simplification on one road but
    // disappear from another. Preserve turns and use the existing
    // junction controller for both halves of the crossing.
    if(typeof SOFIA_THROUGH_CROSSINGS!=='undefined'){
      const segments=new Map();
      for(const e of edges)if(e.direction==='forward')segments.set(e.sourceWayId+':'+e.sourceSegment,e);
      for(const [id,way,i,side,other,j] of SOFIA_THROUGH_CROSSINGS){
        const arm=segments.get(way+':'+i),link=segments.get(other+':'+j);
        if(!arm||!link||arm.road.tunnel||link.road.tunnel||arm.road.bridge||link.road.bridge||
           (arm.road.layer||0)!==(link.road.layer||0))continue;
        const node=side?arm.b:arm.a;
        if(node.throughApproaches||!node.incoming.length||!node.out.length)continue;
        const dx=node.x-link.a.x,dy=node.y-link.a.y,along=dx*link.dx+dy*link.dy;
        if(Math.min(along,link.len-along)<.9||Math.abs(dx*link.dy-dy*link.dx)>.06)continue;
        const arms=[...node.incoming,...node.out];
        const line=Math.max(.33,StreetGeometry.width(link.road)/2+.07);
        if(arms.some(q=>q.round||q.road.tunnel||q.road.bridge||q.len<line+VehicleGeometry.size('semi').l+.04||
          (q.road.layer||0)!==(link.road.layer||0)))continue;
        const across=Math.max(...arms.map(q=>StreetGeometry.width(q.road)));
        node.throughId=id;
        node.throughApproaches=[link,link.twin].filter(q=>q&&q.a.out.includes(q));
        node.throughMargin=line;
        for(const e of node.throughApproaches){
          const at=e===link?along:e.len-along;
          addBox(e,{node,offset:at-e.len,margin:Math.max(.35,across/2+.10),through:true});
          if(e.crossingStart==null)e.crossingStart=at;
        }
        for(const e of node.incoming){
          addBox(e,{node,offset:0,margin:node.throughMargin});
        }
      }
    }
    buildSignals();
    refreshJunctions();
    markParallelMerges();
    markSharedRailCorridors();
    refreshRailApproaches();
    // At the Levski bend the opposed coach terminal leaves room
    // for a single through queue outside the turning envelope.
    for(const e of edges)if(e.dy>.9&&(e.sourceWayId==='53562667'||e.sourceWayId==='950163404')){
      e.terminalLane=true;
      e.lanes=1;
    }
    for(const e of edges)if(!e.round&&boardEdge(e.a)&&!boardEdge(e.b))entryEdges.push(e);
  }

  // Some one-way carriageways overlap well before their mapped
  // junction. At Nansen the two through lanes become one about 1.5
  // tiles upstream. Yield while still on the parallel approaches,
  // then use the ordinary junction checks at the end of the taper.
  function markParallelMerges(){
    const margin=VehicleGeometry.size('semi').l+GAP;
    for(const node of nodes.values()){
      if(node.signal||node.incoming.length!==2||node.out.length!==1)continue;
      const [a,b]=node.incoming,exit=node.out[0];
      if(!exit.one||!exit.name||!a.one||!b.one||a.name!==exit.name||b.name!==exit.name||
         a.round||b.round||exit.round||a.dx*b.dx+a.dy*b.dy<.95)continue;
      // A trailer may already be turning at the start of the taper.
      // Measure from the shared node so both sides stop before it.
      const reach=Math.max(a.len,b.len)+margin;
      const chain=arm=>{
        let tail=arm,offset=arm.len-reach;
        const path=[{e:tail,offset}];
        while(offset<margin){
          if(tail.a.junction||tail.a.incoming.length!==1)return null;
          const e=tail.a.incoming[0];
          if(!e.one||e.round||e.name!==exit.name||e.dx*tail.dx+e.dy*tail.dy<.95)return null;
          offset+=e.len;
          path.push({e,offset});
          tail=e;
        }
        return path;
      };
      const left=chain(a),right=chain(b);
      if(!left||!right)continue;
      for(const path of [left,right])for(const {e,offset} of path)
        e.parallelMerge={offset,other:path===left?right:left};
    }
  }
  function parallelMergeRoom(c,body,byEdge,step){
    const merge=c.e.parallelMerge;
    const gap=merge.offset-c.s-body;
    if(gap< -1e-6)return Infinity;
    for(const {e,offset} of merge.other)for(const peer of byEdge.get(e)||[]){
      if(peer.e!==e)continue;
      const left=offset-peer.s-VehicleGeometry.size(peer.kind).l;
      // The leading bumper owns the taper until it reaches the
      // shared exit. Break simultaneous arrivals by stable identity.
      if(left< -1e-6||gap<=c.v*step&&left<=peer.v*step&&peer.id<c.id)return Math.max(0,gap);
    }
    return Infinity;
  }

  // Fit the foot of the signal to an actual pavement. A constant
  // setback puts it inside the crossing street at a skew junction.
  function signalFoot(s,e,halfWidth,feet){
    const w=halfWidth+.085;
    const x=s.x-e.dx*.26-e.dy*w,y=s.y-e.dy*.26+e.dx*w;
    let best=null,score=Infinity;
    function consider(px,py){
      const dx=px-s.x,dy=py-s.y,back=-dx*e.dx-dy*e.dy,side=dy*e.dx-dx*e.dy;
      if(back<-.85||back>1.55||Math.abs(side)>1.35||px<.05||py<.05||px>GRID-.05||py>GRID-.05)return;
      // Prefer the near right corner. A far-side head retains the
      // incoming direction and controller of its original approach.
      const cost=(px-x)**2+(py-y)**2+(side<0 ? .25 : 0)+(back<.06 ? .23 : 0);
      if(cost>=score||StreetGeometry.carriageway(px,py,.045))return;
      if(feet.some(h=>(h.x-px)**2+(h.y-py)**2<.12**2))return;
      if(typeof RailGeometry!=='undefined'&&RailGeometry.nearest(px,py)?.d<RailGeometry.HALF_BED+.025)return;
      if(signs.some(q=>{
        const along=Math.max(-q.hw,Math.min(q.hw,(px-q.x)*q.dx+(py-q.y)*q.dy));
        return (px-q.x-along*q.dx)**2+(py-q.y-along*q.dy)**2<.065**2;
      }))return;
      best={x:px,y:py};score=cost;
    }
    const nearby=StreetGeometry.nearby(x-1.6,y-1.6,x+1.6,y+1.6);
    const signs=StreetGeometry.signSites().filter(q=>Math.abs(q.x-x)<3&&Math.abs(q.y-y)<3);
    if(e.len>=.26){
      consider(x,y);
      if(best)return best;
    }
    for(const seg of nearby){
      if(!StreetGeometry.motorRoad(seg.r)||StreetGeometry.underground(seg.r))continue;
      const start=(x-seg.a[0])*seg.dx+(y-seg.a[1])*seg.dy;
      for(const sign of [1,-1]){
        const off=(seg.w/2+.065)*sign;
        const across=(y-seg.a[1])*seg.dx-(x-seg.a[0])*seg.dy-off;
        if(Math.abs(across)>1.8||across*across>=score)continue;
        const low=Math.max(0,start-1.8),high=Math.min(seg.len,start+1.8);
        if(low>high)continue;
        const n=Math.max(1,Math.ceil((high-low)/.04));
        for(let i=0;i<=n;i++){
          const d=low+(high-low)*i/n;
          consider(seg.a[0]+seg.dx*d-seg.dy*off,seg.a[1]+seg.dy*d+seg.dx*off);
        }
      }
    }
    return best||{x,y};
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
        if(best){
          matched++;
          if(!matches.has(best.n))matches.set(best.n,{...best,observations:[]});
          // Several OSM signal heads can map to one simulated controller.
          // Preserve source direction separately from the inferred approach.
          matches.get(best.n).observations.push({id:point.id,x:point.x,y:point.y,
            direction:point.direction??null,distanceTiles:dist});
        }else unmatchedSignals.push({...point});
      }
      chosen=[...matches.values()];
      signalSource={kind:'osm',mapped:snap.nodes.length,matched,at:snap.at||null};
    }
    const feet=[];
    for(const q of chosen){
      const nearby=signals.find(s=>Math.hypot(s.x-q.n.x,s.y-q.n.y)<(signalSource.kind==='osm'?.42:1.8));
      if(nearby){
        for(const p of q.observations||[])suppressedSignals.push({...p,junction:q.n.id,nearby:nearby.id});
        continue;
      }
      const s={id:'signal:'+q.n.id,observations:q.observations||[],timingSource:'simulated',
        x:q.n.x,y:q.n.y,source:signalSource.kind,dx:q.axis.dx,dy:q.axis.dy,offset:((q.n.x*13+q.n.y*7)%16+16)%16,heads:[]};
      // Coordinate the Botev pair in simulation. The far southbound
      // light opens after a westbound coach traverses the short link.
      // OSM supplies the junction locations only, not phase timing.
      if(s.x===7.37&&s.y===21.93)s.offset=5;
      for(const e of q.approaches){
        const halfWidth=StreetGeometry.width(e.road)/2;
        const head={approachId:e.id,halfWidth,...signalFoot(s,e,halfWidth,feet),dx:e.dx,dy:e.dy};
        s.heads.push(head);feet.push(head);
      }
      q.n.signal=s;signals.push(s);
    }
  }
  const SIGNAL_CYCLE=16;
  function signalProgress(signal,dx,dy,t) {
    const offset=Math.abs(dx*signal.dx+dy*signal.dy)>.707?0:.5;
    return (((t+signal.offset)/SIGNAL_CYCLE+offset)%1+1)%1;
  }
  function phase(signal,dx,dy,t) {
    const p=signalProgress(signal,dx,dy,t);
    return {green:p<.40,amber:p>=.40&&p<.46,red:p>=.46};
  }
  function junctionId(node){return Math.round(node.x*10000)+','+Math.round(node.y*10000);}
  function activeJunction(id){
    const held=junctionOwners.get(id);
    if(!held)return null;
    const expired=held.clearAt===null?held.until<=clock:(held.actor.distance||0)>=held.clearAt;
    if(expired||held.actor.gone||(held.actor.boarding&&!held.actor.boardingVehicle)||held.actor.state==='inside'||held.actor.state==='dormant'){
      if(expired&&held.clearAt!==null&&held.actor.e)networkStats.junctionsCleared++;
      releaseJunction(held.actor,id);
      return null;
    }
    return held;
  }
  function segmentDistance(a,b){
    const px=a[0].x,py=a[0].y,rx=a[1].x-px,ry=a[1].y-py,qx=b[0].x,qy=b[0].y,sx=b[1].x-qx,sy=b[1].y-qy;
    const den=rx*sy-ry*sx;
    if(den!==0){const t=((qx-px)*sy-(qy-py)*sx)/den,u=((qx-px)*ry-(qy-py)*rx)/den;if(t>=0&&t<=1&&u>=0&&u<=1)return 0;}
    const pointSeg=(x,y,c)=>{const dx=c[1].x-c[0].x,dy=c[1].y-c[0].y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-c[0].x)*dx+(y-c[0].y)*dy)/l)):0;return Math.hypot(x-c[0].x-t*dx,y-c[0].y-t*dy);};
    return Math.min(pointSeg(px,py,b),pointSeg(a[1].x,a[1].y,b),pointSeg(qx,qy,a),pointSeg(b[1].x,b[1].y,a));
  }
  let carSweepCache=new WeakMap(),busSweepCache=new WeakMap(),carSweepRevision=null,carSweepWorld=null,carSweepTopology=null;
  // A single budget spans every edge and event; a per-edge cap alone would
  // still grow with the size of the graph.
  let sweepEntries=new Map();
  const SWEEP_ENTRY_LIMIT=1024;
  function sweepCacheGet(cache,key){
    if(!cache.has(key))return undefined;
    const entry=cache.get(key);sweepEntries.delete(entry);sweepEntries.set(entry,true);return entry.value;
  }
  function sweepCacheSet(cache,key,value){
    const entry={cache,key,value};cache.set(key,entry);sweepEntries.set(entry,true);
    if(sweepEntries.size>SWEEP_ENTRY_LIMIT){
      const oldest=sweepEntries.keys().next().value;sweepEntries.delete(oldest);oldest.cache.delete(oldest.key);
    }
    return value;
  }
  // A signal node may lie between two running tracks. Intersect the
  // approach with each transverse rail and stop before the first one.
  const railSetbacks=new WeakMap();
  // Westbound at the split signal the separate TM33/34/55 shapes
  // cross a short approach. The angled cab sweep extends beyond the
  // rail tangent. Keep .38 tiles clear ahead of the waiting nose.
  function westRailApproach(e){
    return e.sourceWayId==='609935114'&&e.sourceSegment===0&&e.direction==='reverse';
  }
  function railSetback(e){
    // TM27 sweeps all three diagonal lanes on the turn. TM30
    // crosses the Botev merge beyond the paired-track chords.
    if(e.sourceWayId==='538086282'&&e.direction==='reverse')return .80;
    if(e.sourceWayId==='424435386'&&e.direction==='forward')return .25;
    // Rakovski crosses fitted tram curves. Their short chords are
    // outside the straight paired-track index used below.
    if(e.b?.x===38.14&&e.b.y===55.04)return e.dx<0?.43:.37;
    if(westRailApproach(e))return .38;
    // At Evlogi Georgiev the same line crosses the long approach
    // on short fitted chords outside the paired-track index.
    if(e.sourceWayId==='280990334'&&e.direction==='forward')return .38;
    if(railSetbacks.has(e))return railSetbacks.get(e);
    // A broad signal can span a diagonal crossing. Include approaches
    // down to about 41 degrees while excluding parallel running lanes.
    const maxDot=e.node&&e.setback>=.38 ? .75 : .5;
    let extent=0;
    for(const rail of RailGeometry.edges()){
      const dot=e.dx*rail.dx+e.dy*rail.dy;
      if(!rail.pairedTrack||Math.abs(dot)>maxDot)continue;
      const cross=e.dx*rail.dy-e.dy*rail.dx;
      const x=(e.railAnchor||e.b||e.node).x-rail.a[0],y=(e.railAnchor||e.b||e.node).y-rail.a[1];
      const back=(x*rail.dy-y*rail.dx)/cross;
      const at=(e.dx*y-e.dy*x)/cross;
      if(back<-.2||back>.45||at<0||at>rail.len)continue;
      const half=VehicleGeometry.size('tram').w;
      extent=Math.max(extent,back+(half+.4*Math.abs(dot))/Math.abs(cross)+GAP);
    }
    railSetbacks.set(e,extent);
    return extent;
  }
  // Extend both lines on isolated one-way crossings. Require enough
  // straight exit for the coach to clear before the next bend.
  function isolatedOneWayCrossing(node){
    return node?.signal?.heads.length===2&&node.incoming.length===2&&
      node.incoming.every(e=>e.one&&!e.a.junction&&e.len>1.6)&&
      node.out.length>0&&node.out.every(e=>e.len>2*VehicleGeometry.size("bus").l+.22);
  }
  // The two links past the Pirotska merge run through a tram
  // turnback. Neither lane can store a queue beside the platform.
  function pirotskaApproach(e,next){
    return e.sourceWayId==='672924369'&&next?.sourceWayId==='1302311014'||
      e.sourceWayId==='1302311015'&&next?.sourceWayId==='1041804302';
  }
  function reserveSpur(c,remain,body,t,R){
    const side=c.next.sourceWayId==='1041804302';
    const link=side?c.next.b.out[0]:c.next;
    if(!link||link.sourceWayId!=='1302311014')return false;
    const spur=link.b.out[0];
    if(link.b.out.length!==1||spur?.sourceWayId!=='672924371'||!spur.b.signal)return false;
    const node=spur.b;
    if(activeJunction(junctionId(node))?.actor===c)return true;
    const approach=side?[c.next,link,spur]:[link,spur];
    const planned=approach.every((q,i)=>c.routeEdges?.[i]===q)&&c.routeEdges[approach.length];
    const exit=planned||spur.b.out.find(q=>legalTurn(spur,q,c.kind));
    if(!exit||!legalTurn(spur,exit,c.kind))return false;
    // A tram leaving the turnback can stop just beyond the junction
    // envelope. Do not trap it behind a through car awaiting the
    // opposite cab. The separate turn still uses its own sweep.
    // Also protect the inbound cab on the last bend into Pirotska.
    // A southbound claim here can block its reversal while the car
    // itself must wait for that cab. Through trams keep normal priority.
    if(exit.sourceWayId==='672924372'&&R?.networkTrams?.some(q=>
      q.dx*exit.dx+q.dy*exit.dy>.7&&Math.hypot(q.x-node.x,q.y-node.y)<1.5||
      q.turnbackDistance<3.8&&q.dy<-.7&&Math.abs(q.x-9)<.55&&q.y>15&&q.y<17.3))return false;
    const reach=remain+link.len+spur.len+(side?c.next.len:0);
    // Allow for acceleration from rest, and check the actual light
    // again when the vehicle reaches its stop line.
    const arrival=(reach-entryStopLine(spur,exit,body))/c.v;
    if(!phase(node.signal,spur.dx,spur.dy,t+arrival-.05).green||
       !phase(node.signal,spur.dx,spur.dy,t+reach/c.v+.45).green)return false;
    const mid=laneOffset(link,c.lane,c.kind),lane=laneOffset(spur,mid.idx,c.kind);
    const projected={...c,e:spur,prev:link,prevOff:mid.off,off:lane.off,lane:lane.idx,next:exit};
    if(!downstreamSpace(node,exit.dx,exit.dy,body+.22,c,projected)||
       !downstreamJunctionSpace(c,node,exit.dx,exit.dy,body+.22,R)||
       junctionPedestrian(node,R?.nearPeds?.(node.x,node.y,.5),R))return false;
    const turn=vehicleMovement(projected,node);
    // A short turning exit can lack a lane strip. Keep the full
    // segment bound in that case, including for approaching trams.
    const strips=turn.segments.map(([a,b],i)=>turn.strips?.[i]||{
      x:(a.x+b.x)/2,y:(a.y+b.y)/2,ang:Math.atan2(b.y-a.y,b.x-a.x),
      halfLength:Math.hypot(b.x-a.x,b.y-a.y)/2+turn.radius,halfWidth:turn.radius,pad:0
    });
    const movement={...turn,segments:turn.segments.slice(),strips,railTurn:true,railApproach:true,bounds:null};
    for(const edge of approach){
      const x=(edge.a.x+edge.b.x)/2,y=(edge.a.y+edge.b.y)/2;
      for(const q of nearbyVehicles(x,y,edge.len/2+.7,false)){
        if(q.actor!==c&&q.actor.e===edge)return false;
      }
      movement.segments.push([edge.a,edge.b]);
      movement.strips.push({x,y,ang:Math.atan2(edge.dy,edge.dx),halfLength:edge.len/2+body,
        halfWidth:LANE/2+VehicleGeometry.size(c.kind).w+.02,pad:.06});
    }
    if(tramConflictsMovement(node,movement,R)||!claimJunction(c,node,reach+body+.22,movement))return false;
    if(!planned)c.routeEdges=[...approach,exit];
    return true;
  }
  // The turning sweeps at Tsar Osvoboditel reach upstream of the
  // normal signal line. Stage approaching cars before those sweeps,
  // leaving the regular line and junction reservation intact on release.
  function coachTurnRoom(c,remain,body,t,step){
    const e=c.e;
    // At UASG, the converging coach lane crosses the inner waiting lane
    // just beyond the line. Let a coach abreast take the junction first.
    if(e.sourceWayId==='276767618'&&e.direction==='forward'&&c.next){
      const gap=remain-entryStopLine(e,c.next,body);
      if(gap< -1e-6||gap>c.v*step||!(c.v>0))return Infinity;
      for(const {actor:bus,p} of nearbyVehicles(e.b.x,e.b.y,1.35,false)){
        if(!bus.r?.pts||bus.retired||bus.dir!==1||p.ux<.55||p.uy>-.35)continue;
        const ahead=(p.x-e.b.x)*e.dx+(p.y-e.b.y)*e.dy+remain;
        if(ahead>-.1&&ahead<1.1)return Math.max(0,gap);
      }
    }
    // The projected bus chord crosses Tsankov between signal nodes.
    // Yield before committing if a coach can reach the median before
    // the rear leaves it, including a restart from the waiting line.
    if(e.sourceWayId==='603512964'&&c.next?.sourceWayId==='603512959'){
      const gap=remain-entryStopLine(e,c.next,body);
      if(gap< -1e-6||gap>c.v*step||!(c.v>0))return Infinity;
      const seconds=(remain+body+.55)/c.v+.5;
      for(const {actor:bus,p} of nearbyVehicles(e.b.x,e.b.y,seconds+1,false)){
        if(!bus.r?.pts||bus.retired||bus.dir!==1||bus.wait>seconds||p.ux<.55||p.uy>-.35)continue;
        const reach=Math.min(bus.r.len-bus.s,seconds*bus.v);
        for(let i=0,n=Math.ceil(reach/.08);i<=n;i++){
          const q=i?placeBus({...bus,s:bus.s+reach*i/n}):p;
          if(Math.hypot(q.x-e.b.x,q.y-e.b.y)<.64)return Math.max(0,gap);
        }
      }
      return Infinity;
    }
    if(e.sourceWayId!=='220886123'||e.direction!=='reverse')return Infinity;
    const gap=remain-body-.41;
    if(gap< -1e-6||gap>c.v*step+c.speed*c.speed/1.8)return Infinity;
    const look=1.25;
    for(const {actor:bus} of nearbyVehicles(e.b.x,e.b.y,look,false)){
      if(!bus.r?.pts||bus.retired||bus.dir!==1||bus.wait>0)continue;
      // Bus events are projected copies of the junction. Match by ID
      // and route distance so a later visit cannot block this one.
      const event=busJunctionEvents(bus.r).find(ev=>ev.s>=bus.s-.85&&ev.s<=bus.s+look&&
        junctionId(ev.node)===junctionId(e.b));
      if(!event||event.dx*e.dx+event.dy*e.dy>.6)continue;
      const ahead=event.s-bus.s;
      if(ahead>.7&&bus.waitReason)continue;
      if(ahead>.7&&event.sig&&!phase(event.sig,event.dx,event.dy,t).green)continue;
      return Math.max(0,gap);
    }
    return Infinity;
  }
  // OSM node 207603659 is inside the simplified Levski chord.
  // Han Krum traffic yields before entering the boulevard. Once
  // committed, keep clearing instead of stopping across its lanes.
  function hanKrumRoom(c,remain,body){
    const e=c.e;
    if(c.next?.sourceWayId!=='27408688')return Infinity;
    const line=body+.56;
    if(remain<line-1e-6||remain>line+.6)return Infinity;
    const seconds=(line+body+.56)/Math.max(.1,c.v)+.6;
    for(const q of nearbyVehicles(e.b.x,e.b.y,seconds*1.1+1,false)){
      if(q.actor.e?.sourceWayId!=='33851628'&&q.kind!=='bus')continue;
      const dx=Math.cos(q.p.ang),dy=Math.sin(q.p.ang);
      if(dx<.9||dy>-.16||dy<-.48)continue;
      const x=e.b.x-q.p.x,y=e.b.y-q.p.y;
      const along=x*dx+y*dy,reach=VehicleGeometry.size(q.kind).l+.32;
      if(Math.abs(x*dy-y*dx)<.6&&along>=-reach&&along<=reach+seconds*Math.max(.1,q.actor.v||q.actor.speed||1.1))return Math.max(0,remain-line);
    }
    return Infinity;
  }
  // The short Pirotska crossover can hold a car at the far signal.
  // Stop short of its side only while occupied. Moving the signal line
  // permanently would push the queue back onto the tram turnback.
  function crossoverRoom(c,remain,body,byEdge){
    // An eastbound feeder already owns the box. Stage new opposing
    // crossover arrivals outside its swept receiving lane, not at every red.
    if(c.e.sourceWayId==='288281160'&&c.e.direction==='reverse'&&c.next){
      const owner=activeJunction(junctionId(c.e.b))?.actor;
      if(owner&&(owner.e?.sourceWayId==='672925846'&&owner.next===c.e.twin||
         owner.e===c.e.twin&&owner.prev?.sourceWayId==='672925846')){
        // Retain the original crossover staging. Other opposing
        // turns need it only when their actual nominal waiting body
        // intersects this owner's remaining receiving sweep.
        if(c.next.sourceWayId==='672924362')return Math.max(0,remain-body-.50);
        const waiting=place({...c,s:c.e.len-entryStopLine(c.e,c.next,body)});
        const span=owner.e===c.e.twin?Math.min(owner.e.len-owner.s,1.15):
          owner.e.len-owner.s+Math.min(owner.next.len,1.15);
        const n=Math.max(1,Math.ceil(span/.01));
        for(let i=0;i<=n;i++)if(vehicleFootprintsOverlap(owner.kind,carStepPose(owner,span*i/n),c.kind,waiting,.025))
          return Math.max(0,remain-body-.50);
      }
    }
    // The skew side street ends over the southbound running lane.
    // Yield upstream while traffic on the main road crosses its nose.
    if(c.e.sourceWayId==='258407815'&&c.e.direction==='forward'&&remain<body+1&&
       !c.junctions?.has(junctionId(c.e.b))){
      const approach=c.e.b.incoming.find(e=>e.sourceWayId==='1224028544');
      const exit=c.e.b.out.find(e=>e.sourceWayId==='1223476496');
      if(approach&&exit&&(
        byEdge.get(approach)?.some(q=>q.next===exit&&approach.len-q.s<1.2)||
        byEdge.get(exit)?.some(q=>q.prev===approach&&q.s<VehicleGeometry.size(q.kind).l+.32)))
        return Math.max(0,remain-body-.34);
    }
    if(c.e.sourceWayId==='1120597863')return hanKrumRoom(c,remain,body);
    if(c.e.sourceWayId!=='672925846')return Infinity;
    const link=c.e.b.incoming.find(e=>e.sourceWayId==='672924362');
    if(!link)return Infinity;
    const queue=byEdge.get(link);
    if(!queue?.length)return Infinity;
    const s=c.e.len-entryStopLine(c.e,c.next,body);
    if(s<c.s)return Infinity;
    const stop=place({...c,s});
    for(const q of queue){
      if(vehicleFootprintsOverlap(c.kind,stop,q.kind,place(q)))return Math.max(0,remain-body-.40);
    }
    return Infinity;
  }
  // The Dunav median lies on the westbound tram alignment. Claim
  // both junctions before entering and use one sweep for both ends.
  function dunavEntry(e,link){
    return e.sourceWayId==='1315708431'&&link?.sourceWayId==='951270561';
  }
  function splitRailEntry(e,link){
    if(dunavEntry(e,link))return true;
    // Through traffic crosses Botev on two synchronized signals. The
    // short link straddles the tracks. Turning entries run on the
    // opposite phase and cannot require simultaneous green.
    if(link?.sourceWayId==='1198097540'&&e.dx*link.dx+e.dy*link.dy>.99)return true;
    return !e.b.signal&&e.len>1&&link?.b?.signal&&link.len<.45&&link.one&&
      e.dx*link.dx+e.dy*link.dy>.98&&typeof RailGeometry!=='undefined'&&
      railSetback(e)>.045&&railSetback(link)>link.len+.045;
  }
  function dividedCrossing(e){
    if(!e.one||!e.b?.signal||e.a?.junction||!(e.lanes>=3))return false;
    return e.b.incoming?.some(arm=>!arm.one&&arm.lanes>=4&&Math.abs(e.dx*arm.dy-e.dy*arm.dx)>.9);
  }
  const STEFANO_SETBACK=1.12;
  const stefanoSignal=node=>node?.x===80.36&&node.y===31.73;
  const vladayskaTurn=(e,next)=>e.sourceWayId==='1054414078'&&next?.sourceWayId==='22878513';
  // Narrow two-way feeders need to clear the full diagonal sweep of
  // both directions of the boulevard, including its outer coach lane.
  function boulevardGap(e){
    if(e.one||e.lanes!==1||!e.b.signal||e.b.incoming.length!==4)return 0;
    let width=0;
    for(const arm of e.b.incoming){
      const sine=Math.abs(e.dx*arm.dy-e.dy*arm.dx);
      if(arm.lanes>=2&&sine>.7)width=Math.max(width,StreetGeometry.width(arm.road)/2/sine);
    }
    return width?width+GAP:0;
  }
  // Turning trailers from Oborishte sweep both Levski approaches.
  // Leave their inside corners clear when forming a red queue.
  function levskiQueueGap(e,byEdge){
    if(!e.b.signal||e.b.x!==70.91||e.b.y!==36.68)return 0;
    // A red queue on the inner northbound lane forms before the
    // Oborishte left turn arrives. Keep its tail swing clear on every
    // phase, including when there was no cross traffic on approach.
    if(e.sourceWayId==='28107681'&&e.direction==='forward')return .37;
    const arm=e.b.incoming.find(q=>q.sourceWayId==='682251439');
    if(!arm)return 0;
    const crossing=byEdge.get(arm)?.length||nearbyVehicles(e.b.x,e.b.y,4).some(q=>
      q.actor.r&&q.p.x>e.b.x&&Math.cos(q.p.ang)<-.5);
    if(e.sourceWayId==='524238719'&&e.direction==='reverse'){
      // Opposing left turns also cross the nose of the southbound queue.
      // Keep the setback until the rear has passed onto Oborishte.
      const opposite=e.b.incoming.find(q=>q.sourceWayId==='28107681');
      const exit=e.b.out.find(q=>q.sourceWayId==='1190019663');
      const owner=activeJunction(junctionId(e.b))?.actor;
      const approaching=opposite&&exit&&byEdge.get(opposite)?.some(c=>c.next===exit&&opposite.len-c.s<1.5);
      if(!crossing&&!approaching&&exit&&owner?.e===exit&&owner.prev===e)return .24;
      if(crossing||approaching||owner&&exit&&opposite&&(
         owner.e===opposite&&owner.next===exit||owner.e===exit&&owner.prev===opposite))return .54;
      // The short western approach can arrive after this queue forms.
      // Its turn into the same southbound lane sweeps up to .175 tiles.
      return .20;
    }
    return 0;
  }
  // The turning trailer sweeps the inside lane of a signalized T.
  // Keep the side street clear of all four through lanes, and set
  // the boulevard queue back when the side approach is occupied.
  function boulevardTurnGap(e,body,byEdge){
    if(!e.b.signal||e.len<=body*2+.8||e.b.incoming.length!==2||e.b.out.length!==2)return 0;
    const cross=e.b.incoming.find(a=>a!==e);
    const side=e.one?cross:e,main=e.one?e:cross;
    if(side.one||side.lanes!==2||!main.one||main.lanes<4)return 0;
    // A red queue may already exist when a side vehicle arrives.
    // Always reserve the space in the permanent line. Treat the turn
    // as active for the advance signal check only with traffic present.
    if(e.one&&byEdge&&!byEdge.get(side)?.length)return 0;
    const sine=Math.abs(e.dx*cross.dy-e.dy*cross.dx);
    return sine>.9?StreetGeometry.width(main.road)/(2*sine)+GAP:0;
  }
  // At a two-lane one-way approach turning onto an undivided road,
  // the inside lane swings across the centre before joining its lane.
  function insideTurn(a,b){
    return a?.one&&a.lanes===2&&!a.round&&a.len>=1&&!a.b.signal&&
      a.b.incoming?.length===3&&a.b.out?.length===3&&b?.twin&&!b.one&&
      (b.lanes===1||b.lanes===2)&&b.len>=1&&a.dx*b.dy-a.dy*b.dx>.9;
  }
  // A one-way feeder can have no usable continuation except a right
  // turn onto a two-way spur. Returning traffic then has to reverse
  // into that same lane. Count only exits with a legal continuation.
  function returnMerge(e,next){
    return e?.one&&e.lanes===2&&!e.round&&e.b.junction&&!e.b.signal&&
      next?.twin&&!next.one&&next.lanes===1&&next.len>=1&&
      e.dx*next.dy-e.dy*next.dx>.9&&e.b.out.every(q=>q===next||!canLeave(q,'sedan'));
  }
  function returnMergeGap(e,next){
    // The inside feeder lane sweeps .44 tiles beyond the returning
    // vehicle's nose. Short feeders reserve from their previous link.
    if(next&&next===e.twin&&e.b.incoming.some(a=>returnMerge(a,next)))return .46;
    return e.len>=.70&&returnMerge(e,next) ? .30 : 0;
  }
  function facesInsideTurn(e){
    return !e.one&&(e.lanes===1||e.lanes===2)&&e.twin&&e.b.incoming?.length===3&&
      e.b.incoming.some(a=>insideTurn(a,e.twin));
  }
  // TM40's arc reaches .53 tiles back along this approach. Keep both
  // newly admitted traffic and waiting vehicles upstream of the sweep.
  function tsankovApproach(e){
    return e.sourceWayId==='603512962'&&e.direction==='reverse';
  }
  // Keep the northbound queue clear while a side-street vehicle
  // approaches the same exit. Preserve the normal line once past it.
  function rakovskiMergeLine(e,next,remain,body,byEdge){
    if(e.sourceWayId!=='661793090'||next?.sourceWayId!=='953080942'||remain<body+.38-1e-6)return 0;
    return e.b.incoming.some(arm=>
      arm.sourceWayId==='22896494'&&byEdge.get(arm)?.some(q=>arm.len-q.s<1.6)||
      arm.sourceWayId==='1093799009'&&byEdge.get(arm)?.some(q=>q.next===next&&arm.len-q.s<2)
    ) ? body+.38 : 0;
  }
  // The inside feeder lane on a two-to-three lane merge can cross
  // both through queues. Stage both approaches outside the projected
  // boulevard half-width until the shared exit is reserved.
  function mergeSetback(n){
    if(n.signal)return 0;
    // At a two-way boulevard the short one-way side road can turn
    // across either queue. Calculate a common stop line for both
    // directions and reserve from the feeder before the short link.
    if(n.incoming.length===3&&n.out.length===2){
      const side=n.incoming.find(e=>e.one);
      if(!side||side.closed||side.round||side.lanes!==2||side.len>=.8||
         side.a.signal||side.a.incoming.length!==1)return 0;
      const [a,b]=n.out;
      if(a.dx*b.dx+a.dy*b.dy>-.95)return 0;
      let gap=0;
      for(const q of n.out){
        const sine=Math.abs(side.dx*q.dy-side.dy*q.dx);
        if(q.one||q.lanes!==2||q.closed||q.round||!n.incoming.includes(q.twin)||
           q.twin.closed||q.len<1.5||sine<.95)return 0;
        gap=Math.max(gap,StreetGeometry.width(q.road)/(2*sine)+GAP);
      }
      const feeder=side.a.incoming[0];
      return !feeder.closed&&feeder.len+side.len>gap+2*VehicleGeometry.size('van').l+GAP ? gap : 0;
    }
    if(n.incoming.length!==2||n.out.length!==1)return 0;
    const out=n.out[0];
    if(!out.one||out.lanes!==3||out.round||out.closed)return 0;
    const main=n.incoming.find(q=>q.lanes===out.lanes);
    const side=n.incoming.find(q=>q.lanes===2);
    if(!main||!side||!main.one||!side.one||main.round||side.round||main.closed||side.closed||
       main.dx*out.dx+main.dy*out.dy<.95)return 0;
    const sine=Math.abs(side.dx*out.dy-side.dy*out.dx);
    if(sine<.85)return 0;
    const gap=Math.max(StreetGeometry.width(main.road),StreetGeometry.width(out.road))/(2*sine)+GAP;
    return Math.min(main.len,side.len)>2*VehicleGeometry.size('semi').l+gap+GAP?gap:0;
  }
  function entryStopLine(e,next,body,remain=Infinity){
    if(e.b.mergeSetback&&e.b.out.includes(next))return body+e.b.mergeSetback;
    if(e.exitMargin&&e.len>=body+e.exitMargin)return body+e.exitMargin;
    if(dondukovNorth(e,next))return body+.39;
    // Keep the approach queue clear of the right turn onto the
    // short link at Vazrazhdane, including the van's front overhang.
    if(e.sourceWayId==='1390469245')return Math.min(e.len-.035,body+.30);
    // Westbound traffic shares the TM24 exit with an incoming van
    // turning across two very short links. Its outside corner reaches
    // both waiting lanes before the mapped junction.
    if(e.sourceWayId==='1198097538'&&e.direction==='forward')return body+.41;
    // At UASG, both cabs on the terminal bend sweep all three lanes.
    // Keep the nose behind the full swept envelope while queued.
    if(e.sourceWayId==='276767618'&&e.direction==='forward'&&e.b.x===58.52&&e.b.y===78.25)return body+.45;
    // The inside queue on Dondukov must allow the northbound turn
    // to complete across the centreline even when a trailer waits at red.
    if(e.sourceWayId==='554835481'&&e.direction==='forward'&&e.sourceSegment===1)return body+.26;
    // The side turn onto Tsar Osvoboditel enters the opposing queue
    // during the first part of the receiving lane blend.
    if(e.sourceWayId==='375681829'&&e.direction==='reverse')return body+.32;
    // Wait short of the coach lanes on Dyakon Ignatiy. A turning
    // vehicle cannot clear if it has already straddled the first lane.
    if(e.sourceWayId==='950054987')return body+.30;
    // At Oborishte turns swing into the opposing queue after the
    // receiving lane blend starts. Rakovski curves at this junction,
    // putting the other two queues within the outer trailer sweep.
    if(e.b.x===54.81&&e.b.y===33.67)return body+(e.sourceWayId==='439815630' ? .35 : .72);
    // The short approach at Gurko can already have a queue when the
    // side-street passenger car arrives. Reserve outside its trailer sweep.
    if(e.sourceWayId==='454967846'&&next?.sourceWayId==='672185579')return body+.35;
    // The Gurko left turn occupies .325 tiles past the near lane.
    // Even an earlier red queue must leave its rear corner clear.
    if(e.sourceWayId==='672185579'&&next?.sourceWayId==='454967846')return body+.35;
    if(gurkoLeftTurn(e,next))return body+.41;
    // The Pencho turn and the Vitosha queue merge onto the same exit.
    if(e.sourceWayId==='456124574'&&next?.sourceWayId==='23129609')return body+.19;
    // At the diagonal merge into Evlogi the eastbound coach sweeps
    // across the waiting side street before turning into its lane.
    if(e.sourceWayId==='157691307'&&e.direction==='forward')return body+.31;
    // On Dondukov a turning trailer reaches the opposing lane during
    // the receiving blend, even after its centre crosses the stop line.
    if(e.sourceWayId==='542482296'&&e.direction==='reverse')return body+.58;
    if(e.sourceWayId==='951268898'&&next?.sourceWayId==='96644676')return body+.21;
    // The four-to-three lane merge has two feeders. Hold far enough
    // back for an adjacent car to straighten out across the inside lane.
    if(e.sourceWayId==='672412395'&&next?.sourceWayId==='728202362')return body+.15;
    // Leave the opposing Levski left turn clear while queued northbound.
    if(e.sourceWayId==='287905046'&&next?.sourceWayId==='28107681')return body+.31;
    // Compact vehicles fit behind the diagonal sweep of trolleybus 6.
    // Trailers must reserve from the previous segment in shortLinkRoom.
    if(e.sourceWayId==='882277033'&&next?.sourceWayId==='157691258'&&body<.30)return body+.19;
    // The Levski westbound trailer crosses the inner waiting line even
    // after the southbound turn has passed its conditional staging point.
    // Keep the nose clear across all three approach lanes.
    if(e.sourceWayId==='672349357'&&next?.sourceWayId==='546579783')return body+.56;
    // The TM32 turnback leaves one southbound lane on the west side
    // of the rails. Stop both feeder lanes outside its trailer sweep.
    if(e.sourceWayId==='267650890'&&e.direction==='forward')return body+.39;
    // The northbound-to-westbound turn off the median also sweeps the
    // through queue, even when the feeder was empty at the outer line.
    if(e.sourceWayId==='672349357'&&next?.sourceWayId==='546579788')return body+.63;
    // The returning trolleybus starts within the four-lane merge.
    // Keep all queue noses behind its tail until it clears the signal.
    if(e.sourceWayId==='280990331'&&next?.sourceWayId==='43699756')return body+.27;
    // On the wider Botev arc, hold the trailer before it starts
    // swinging into the TM32 envelope.
    if(e.sourceWayId==='671908755'&&next?.sourceWayId==='300225753'&&body===VehicleGeometry.size('semi').l)return body+.17;
    // Keep both westbound lanes behind the Rakovski merge sweep.
    if(e.sourceWayId==='22896494'&&(next?.sourceWayId==='953080942'||next?.sourceWayId==='661793090'))return body+.22;
    // The short eastern feeder meets the cross street at an angle.
    // A trailer's outside corner reaches .34 tiles into this approach.
    if(e.sourceWayId==='23201625'&&e.direction==='reverse'&&next?.sourceWayId==='951266243')return body+.36;
    // The short Veslets feeder merges into the same outgoing lane.
    if(e.sourceWayId==='546580468'&&next?.sourceWayId==='1189693526')return body+.29;
    // The Budapest Street turn into Dondukov sweeps the westbound
    // queue as it clears the median. Keep the nose behind that arc
    // so the turning car can also clear the tram crossing.
    if(e.sourceWayId==='672141057'&&e.direction==='forward')return body+.34;
    // The short Skobelev link can hold the full nose setback. The
    // usual half-link cap leaves a trailer in line 9's turning path.
    if(e.sourceWayId==='956532189'&&next?.sourceWayId==='34605333')return body+.045;
    // The UASG cross street carries line 204 across both northbound
    // lanes. Use the complete coach sweep, including the bay transition.
    if(e.sourceWayId==='676835085'&&next?.sourceWayId==='676835087')return body+.30;
    // The returning trolleybus 9 crosses both approach lanes before
    // drivers turn or continue straight across Rakovski.
    if(e.sourceWayId==='15362903')return body+.36;
    // The opposing van turns past the centre line before it lines up
    // with the short two-way link. A trailer waiting here needs .24.
    if(e.sourceWayId==='1429173844'&&e.direction==='forward')return body+.25;
    // Do not wait between the Veslets tram tracks. Even the shortest
    // car projects over the opposite rail at the far reservation line.
    if(e.sourceWayId==='951274609'&&next?.sourceWayId==='673196825')return body+.30;
    // At UASG keep the southbound nose behind both the terminal cab
    // and the opposing trailer. Krum Popov joins the same exit.
    if(e.sourceWayId==='676835085'&&e.direction==='reverse')return body+.30;
    if(e.sourceWayId==='661793085')return body+.32;
    // Keep all three lanes behind the trailer sweep through
    // the two short links shared with trolleybus 7.
    if(e.sourceWayId==="1301038791")return body+.37;
    // The northbound trailer from Patriarch Evtimiy sweeps across
    // the southbound nose until its steering straightens on Rakovski.
    if(e.sourceWayId==="459903185"&&e.direction==="reverse")return body+.61;
    // The opposing turn across the northbound Rakovski queue cuts
    // through the first .15 tiles of both waiting lanes.
    if(e.sourceWayId==='459903185'&&next?.sourceWayId==='661793090')return body+.17;
    // A turn out of the short diagonal spur crosses the queue before
    // both approaches join the same tram-side lane.
    if(e.sourceWayId==='936872655'&&next?.sourceWayId==='936872660')return body+.31;
    // Both arms of the Botev merge enter the outer tram-side lane.
    // Leave room for the other approach to finish its steering blend.
    if(next?.sourceWayId==='936872662'){
      if(e.sourceWayId==='455401389')return body+.42;
      if(e.sourceWayId==='936872660')return body+.38;
    }
    // The crossing arm swings into the through queue before reaching
    // its exit. A late arrival must still be able to clear its claim.
    if(e.sourceWayId==='69975255'&&next?.sourceWayId==='953078700')return body+.22;
    // Turning from 69975255 into 1209298975 sweeps the opposing approach.
    if(e.sourceWayId==='953078700'&&next?.sourceWayId==='69975255')return body+.14;
    // A vehicle can reach the Aksakov light on red before an opposing
    // driver is visible. Keep its nose outside the through lane from
    // the outset. The queue check still protects the end of green.
    if(aksakovTurn(e,next))return body+.45;
    // The skewed three-lane turn sweeps .60 tiles into the opposing queue.
    if(e.sourceWayId==='258890155'&&next?.sourceWayId==='258890156')return body+.62;
    if(e.sourceWayId==='20210186'&&next?.sourceWayId==='603512964')return body+.46;
    // The angled nose of bus 204 sweeps the Tsankov median before the light.
    if(e.sourceWayId==='603512964'&&next?.sourceWayId==='603512959')return body+.15;
    // Keep the southbound trailer outside the turn onto the western arm.
    if(e.sourceWayId==='953072136'&&next?.sourceWayId==='953073758')return body+.32;
    // Keep the southbound approach outside the northeast exit sweep.
    if(e.sourceWayId==='460104609'&&next?.sourceWayId==='111639651')return body+.32;
    // The angled tram body reaches past the rail centreline at these approaches.
    if(e.sourceWayId==='630209977'&&next?.sourceWayId==='904431778')return body+.22;
    if(e.sourceWayId==='672925846'&&next?.sourceWayId==='288281161')return body+.12;
    // Both northbound feeder lanes meet TM22 before the turnback.
    // The usual stop line leaves the nose on the westbound track.
    if(e.sourceWayId==='672925846'&&next?.sourceWayId==='288281160')return body+.28;
    // A turn from the outer boulevard lane sweeps .62 tiles down
    // 15 November. Both destinations share this single approach lane.
    if(e.sourceWayId==='670306239'&&
       (next?.sourceWayId==='444904616'||next?.sourceWayId==='322427020'))return body+.65;
    // Trolleybus 9 crosses the two outer lanes while joining the tunnel.
    if(e.sourceWayId==='157725744'&&next?.sourceWayId==='22729886')return body+.38;
    // Keep the waiting nose outside the sweep from the crossing arm.
    // These movements share an exit, including the northbound turn
    // across the through queue. Other exits retain their own stop line.
    if(e.sourceWayId==='255060358'&&next?.sourceWayId==='454580589'||
       e.sourceWayId==='1093799009'&&next?.sourceWayId==='661793090')return body+.22;
    // The opposing turn also sweeps the through lane from the west.
    if(e.sourceWayId==='444904616'&&next?.sourceWayId==='322427020')return body+.48;
    // Turning north from the side street crosses the southbound
    // trolleybus lane before reaching the centre of Rakovski.
    if(e.sourceWayId==='1093799009'&&next?.sourceWayId==='953080942')return body+.32;
    if(e.sourceWayId==='157740286'&&next?.sourceWayId==='934550597'||
       e.sourceWayId==='404864480'&&next?.sourceWayId==='672141057'||
       e.sourceWayId==='953080942'&&next?.sourceWayId==='661793090'||
       e.sourceWayId==='444904616'&&next?.sourceWayId==='670306239')return body+.32;
    // Keep the Ivan Vazov queue clear of the trailer sweep across the short link.
    if(e.sourceWayId==='503016691'&&next?.sourceWayId==='953079241')return body+.30;
    // The diagonally crossing line 9 cab reaches both through lanes.
    if(e.sourceWayId==='503016691'&&next?.sourceWayId==='1315643034')return body+.46;
    // Leave room for a later diagonal arrival even before it reserves the median.
    if(e.sourceWayId==='56806552'&&next?.sourceWayId==='609935111')return body+.14;
    // Stage through traffic before the diagonal turn into the short signal link.
    if(e.sourceWayId==='56806552'&&e.direction==='forward'&&next?.sourceWayId==='609935113')return body+.45;
    // The diagonal feeder meets the northbound trolleybus lane
    // before the node. Leave the entire cab clear on either turn.
    if(e.sourceWayId==='15067688'&&e.sourceSegment===1&&e.direction==='forward')return body+.41;
    if(e.sourceWayId==='672093824'&&e.direction==='forward')return body+.55;
    // Keep Byalo More clear of the diagonal coach approach.
    if(e.sourceWayId==='980089237'&&e.direction==='forward')return body+.24;
    // A van from 1291695472 sweeps across both opposing queues.
    if(e.sourceWayId==='1291695472'&&e.direction==='forward')return body+.36;
    if(e.sourceWayId==='953080099'&&e.direction==='reverse')return body+.42;
    if(e.sourceWayId==='953080550'&&e.direction==='forward')return body+.32;
    // The diagonal exit onto 255117114 sweeps across the northbound
    // waiting lane before the trailer clears the fork.
    if(e.sourceWayId==='946378366'&&e.direction==='forward')return body+.4;
    if(e.sourceWayId==='255117119'&&e.direction==='reverse')return body+.5;
    // Keep waiting noses out of the turn onto the shared exit. The
    // wider crossing also has a diagonal trailer approach.
    if(e.direction==='forward'&&(
       e.sourceWayId==='23960271'&&e.sourceSegment===1||
       e.sourceWayId==='23694744'))return body+.38;
    if(e.sourceWayId==='672353545'&&e.direction==='forward')return body+.55;
    // The inside lane of the crossing boulevard sweeps across all three waiting lanes.
    if(e.sourceWayId==='672338624')return body+.17;
    const mergeGap=returnMergeGap(e,next);
    if(mergeGap)return body+mergeGap;
    // Leave room for a car turning onto the return lane from the
    // other approach while waiting to reverse at a one-way merge.
    if(next&&next===e.twin&&e.b.incoming.length>1&&e.b.out.every(q=>q===next||sealedTreeIngress(q)))
      return body+.38;
    // The opposing trolleybus sweeps across the north-east approach
    // before reaching the mapped junction centre.
    if(e.sourceWayId==='953080550'&&e.direction==='reverse')return body+.56;
    // The left turn from 672141058 sweeps .62 tiles into the inner queue.
    if(dondukovTurn(e,next))return body+.63;
    // The southbound trailer swings into this queue before it is
    // straight on the two short links joining Dondukov and Rakovski.
    if(e.sourceWayId==='672141058')return body+.43;
    // A westbound van turns across the inner Evlogi stop line.
    // The trailer queue reserves from the preceding segment.
    if(e.sourceWayId==='1224369993')return Math.min(e.len-.01,body+.08);
    // A blocked exit can strand a car beyond the upstream route 94
    // hold. Leave room for the inner Evlogi lane's trailer sweep.
    if(e.sourceWayId==='769446289'&&e.direction==='forward')
      return Math.min(e.len-.01,body+.16);
    // Keep through traffic behind the swept turn of the single-lane
    // feeder, including the body width projected onto the through lane.
    if(!e.b.signal&&e.one&&e.lanes>=2&&e.len>body*2+.8&&e.b.incoming.length===2&&
       e.b.out.length===1&&next?.one&&next.lanes===e.lanes&&e.dx*next.dx+e.dy*next.dy>.95){
      const side=e.b.incoming.find(a=>a!==e);
      if(side?.one&&side.lanes===1){
        const sine=Math.abs(side.dx*e.dy-side.dy*e.dx);
        if(sine>.9)return body+StreetGeometry.width(side.road)/(2*sine)+GAP;
      }
    }
    if(tsankovApproach(e))return body+.55;
    // Leave room for the incoming turn through its exit blend.
    if(e.sourceWayId==='1189693525'&&next?.sourceWayId==='546580469')return body+.34;
    if(e.sourceWayId==='1232453510'&&next?.sourceWayId==='908498535')return body+.19;
    if(e.sourceWayId==='280653320'&&next?.sourceWayId==='1050186715')return body+.32;
    // Keep northbound Han Krum traffic behind the westbound inner lane.
    if(e.sourceWayId==='690327060'&&e.direction==='forward')return body+.24;
    if(e.sourceWayId==='1283100159'&&e.direction==='forward')return body+.32;
    // The westbound trolleybus crosses north of the mapped node.
    if(e.sourceWayId==='111639651'&&e.direction==='forward'&&e.sourceSegment===0)return body+.23;
    // At a hairpin fork the departing tail crosses both approach lanes
    // again before reaching the downstream signal. Reserve the turn
    // before the following driver reaches its swept path.
    if(e.one&&e.lanes===2&&e.len>=1.6&&!e.b.signal&&
       e.b.incoming?.length===2&&e.b.out?.length===2&&
       e.b.out.some(q=>q.one&&q.lanes===2&&q.b.signal&&q.dx*e.dx+q.dy*e.dy<-.65))
      return body+.36;
    // The diagonal coach lane and the northern trailer turn sweep
    // across the feeder before reaching the mapped junction.
    if(e.sourceWayId==='615374341'&&e.direction==='forward')return body+.60;
    if(e.sourceWayId==='672179287'&&e.direction==='forward')return body+.55;
    // A two-lane one-way approach can swing across an adjacent
    // through queue. Allow for both a short median and a three-lane
    // boulevard where a turning van cuts across the inside lane.
    if(!e.one&&(e.lanes===2||e.lanes===3)&&e.len>=1.5&&!e.b.signal&&
       e.b.incoming?.length===3&&e.b.out?.length===2){
      const cross=e.b.incoming.find(a=>a.one&&a.lanes===2&&a.len>=1);
      const exit=e.b.out.find(q=>q!==e.twin);
      if(cross&&exit?.lanes===e.lanes&&(e.lanes===3||exit.len<=.6)&&
         e.dx*exit.dx+e.dy*exit.dy>.95&&
         e.dx*cross.dy-e.dy*cross.dx<-.9)return body+.32;
    }
    if(facesInsideTurn(e))return body+.46;
    // At the Dondukov fork an opposing turn can take the junction
    // after a through car has already crossed the advance line.
    if(e.sourceWayId==='672974536'&&e.direction==='forward')return body+.12;
    // At a two-way T the opposing turn into the single-lane branch
    // sweeps across the inner through lane even for compact cars.
    // On Dondukov the lane count also drops to one before the
    // unsignalled junction with Serdika. Neither approach can
    // move its queue back once the opposing car claims the turn.
    if(!e.one&&(e.b.signal?e.lanes===2:e.lanes===1)&&e.len>=1.5&&
       e.b.incoming?.length===3&&e.b.out?.length===3){
      const oncoming=e.b.incoming.find(q=>q!==e&&!q.one&&q.lanes===2&&e.dx*q.dx+e.dy*q.dy<-.95);
      if(oncoming&&e.b.out.some(q=>q.twin&&!q.one&&q.lanes===1&&
         oncoming.dx*q.dy-oncoming.dy*q.dx<-.9))return body+.32;
    }
    // At an oblique one-way feeder, the two queues overlap well
    // upstream of the junction. Claim the shared pavement before
    // either nose enters the projected half-width of the boulevard.
    if(!e.b.signal&&e.len>body*2+.8&&e.b.incoming?.length===3&&e.b.out?.length===2){
      const arms=e.b.incoming,side=arms.find(q=>q.one&&q.lanes===1);
      if(side&&side.len>1.3&&arms.every(q=>q===side||(!q.one&&q.lanes===2&&q.len>1.3))){
        const main=arms.find(q=>q!==side),other=arms.find(q=>q!==side&&q!==main);
        const sine=Math.abs(side.dx*main.dy-side.dy*main.dx);
        if(sine>.5&&sine<.9&&main.dx*other.dx+main.dy*other.dy<-.98){
          const width=Math.max(StreetGeometry.width(main.road),StreetGeometry.width(other.road));
          return body+width/(2*sine)+GAP;
        }
      }
    }
    const turnGap=(e.one?e.lanes>=4:e.lanes===2)&&boulevardTurnGap(e,body);
    if(turnGap)return body+turnGap;
    // At a one-way T merge the outgoing boulevard carries the same
    // through queue as the opposite arm. Keep the side street clear
    // of the outer lane until its driver owns the merge.
    if(!e.b.signal&&e.one&&e.lanes===1&&e.len>body*2+.8&&e.b.incoming.length===2&&
       e.b.out.length===1&&next?.one&&next.lanes>=3){
      const through=e.b.incoming.find(q=>q!==e);
      const sine=Math.abs(e.dx*next.dy-e.dy*next.dx);
      if(through?.one&&through.lanes>=2&&sine>.9&&through.dx*next.dx+through.dy*next.dy>.95)
        return body+Math.max(StreetGeometry.width(through.road),StreetGeometry.width(next.road))/(2*sine)+GAP;
    }
    // Leave room for the TM22 cab swinging across the Veslets fork.
    if(e.sourceWayId==='20310063'&&(next?.sourceWayId==='20310203'||next?.sourceWayId==='20310067'))return body+.42;
    // Leave the diagonal coach sweep and the curved Levski queue clear.
    if(e.sourceWayId==='953082076'&&e.b.x===30.86&&e.b.y===78.26)return body+.46;
    // Leave room for eastbound traffic crossing the feeder at right angles.
    if(e.sourceWayId==='940759213')return body+.24;
    if(e.sourceWayId==='1224868379'&&e.direction==='forward')return Math.min(e.len-.03,body+.24);
    // The TM55 loop crosses both lanes at the unsignalled bend.
    // The northbound trailer entering the same exit sweeps .38
    // tiles into both waiting lanes, beyond the tram's clearance.
    if(e.sourceWayId==='672354313')return body+.40;
    // At the Levski merge the westbound coach cuts across the curved
    // feeder. Keep the queue on the final link, behind the coach tail.
    if(e.sourceWayId==='1510873265'&&e.sourceSegment===1)
      return Math.min(e.len-.03,body+.30);
    // Keep the Levski queue behind the swept tail of the turning truck.
    if(e.terminalLane&&e.b.junction&&!e.b.signal)return body+.22;
    const gap=boulevardGap(e);
    if(gap)return body+gap;
    // Leave room for northbound buses crossing the Bulgaria approach.
    if(e.sourceWayId==='280653317')return body+.44;
    // The reversing tram sweeps both lanes on Marko Balabanov.
    if(e.sourceWayId==='24597058')return body+.40;
    // Reserve the inside corner for the turn from the 11 August median.
    if(e.sourceWayId==='455891709')return body+.35;
    // Route 9 cuts furthest across the three waiting lanes here.
    if(e.sourceWayId==='280990338'&&e.direction==='reverse')return body+.59;
    // Keep the left-turn queue clear of TM20 and the northbound turn.
    if(e.sourceWayId==='672925846'&&next?.sourceWayId==='672924362')return body+.22;
    // Keep red-light queues behind the same turning sweep as coachTurnRoom.
    if(e.sourceWayId==='220886123'&&e.direction==='reverse')return body+.41;
    // At Botev the two queues flank the tram bend. The eastern
    // approach faces TM51 and the western one a wide trailer turn.
    // The fitted Botev trailer reaches the inner van lane .70 tiles
    // before the junction. Leave clearance on both signal approaches.
    if(e.sourceWayId==='1198097539'&&e.direction==='reverse')return body+.72;
    if(e.sourceWayId==='1198097541'&&e.direction==='forward')return body+.48;
    // The returning trolleybus crosses the eastbound trailer nose.
    if(e.sourceWayId==='672412385'&&next?.sourceWayId==='33851628')return body+.46;
    // Keep the side of trolleybus 9 and the nose of line 11 clear
    // of the Patriarch Evtimiy and Oborishte queues respectively.
    // The line 7 return turns across the inner and outer lanes.
    if(e.sourceWayId==='672412404')return body+.41;
    if(e.sourceWayId==='682251439')return body+.30;
    // Leave room to keep going north if the tram blocks the left turn.
    if(vladayskaTurn(e,next))return body+.32;
    // At Vladayska a turning car sweeps the southbound Botev
    // queue after its centre passes the merge onto the outer lane.
    if(e.sourceWayId==='936872673')return body+.20;
    // The inside turn onto Nansen sweeps the following lane.
    if(e.sourceWayId==='672412400')return body+.32;
    // The diagonal through services sweep farther than the returning 94.
    if(e.sourceWayId==='283133452'&&e.direction==='forward')return body+.44;
    // The inside of both southbound approaches lies in the westbound
    // turn sweep. Claim the junction before entering that shared space.
    if(e.sourceWayId==='670304475'&&e.direction==='reverse'||
       e.sourceWayId==='673180522'&&e.direction==='forward')return body+.65;
    // Dondukov: neither arm may wait inside the shallow merge sweep.
    if(e.sourceWayId==='22893228'&&e.direction==='forward'&&e.b.x===54.9&&e.b.y===24.52)return body+.81;
    if(e.sourceWayId==='672180402'&&next?.sourceWayId==='546580466')return body+.21;
    if(e.sourceWayId==='19790306'&&e.sourceSegment===2&&e.direction==='forward'&&e.b.x===70.12&&e.b.y===22.86)return body+.66;
    // Rakovski / Tsar Osvoboditel: the long north/south approaches can
    // stage behind the full diagonal turn envelope. Short links use their
    // existing upstream signal reservation instead of storing a queue.
    if(e.b.x===52.36&&e.b.y===38.34&&e.len>1&&
       (e.sourceWayId==='22893222'||e.sourceWayId==='451756746'))return body+.65;
    // Positano Square: keep each waiting nose clear of the other arms' turn sweep.
    if(e.b.x===14.27&&e.b.y===36.63)return Math.min(e.len*.85,body+.45);
    // Keep the southbound nose outside the short westbound link
    // on Botev even when both approaches are waiting for green.
    if(e.sourceWayId==='300226733')return body+.43;
    // Pirotska's diagonal feeder crosses the eastbound tram bend
    // well before the mapped road junction. Keep the nose upstream
    // of the swept cab and tail while waiting for the short link.
    if(e.sourceWayId==='672971956')return body+1.40;
    // Vitosha northbound. Leave the eastern turn clear of the queue,
    // including the trailer's rear corner at the tightest part of the bend.
    if(e.sourceWayId==='23129354')return body+.40;
    // Pencho surface crossing. Passenger cars and vans fit behind
    // both turning sweeps. Trailers need the short-link calculation
    // below to release the upstream signal before joining the queue.
    if(e.sourceWayId==='23129609'&&body<.30)return body+.43;
    if(e.sourceWayId==='280653323'&&body<.30)return body+.30;
    // Leave room for the diagonal coach as it pulls alongside the inner
    // through trailer. The turning lane has a different swept envelope.
    if(e.sourceWayId==='280653323'&&next?.sourceWayId==='280653325')return body+.55;
    // Keep a waiting van outside the turn blend so a late diversion
    // does not change the heading or lateral position at rest.
    if(next?.railApproach&&!e.railApproach)return Math.max(body+.045,body*1.25+.01);
    // At Parensov a queue on either boulevard approach can block
    // the opposite feeder's turning sweep even after releasing its claim.
    if(e.b.x===53.85&&e.b.y===66.55&&!e.one)return body+.37;
    // Long one-way approaches to a signal where the crossing road
    // spans three lanes or the far side narrows into two. Keep the
    // queue clear of both the turning lane and the through traffic.
    if(!e.railOffset&&e.one&&e.b.signal&&e.len>2*body+1&&e.b.incoming.length===e.b.out.length&&
       (e.lanes===1&&e.b.incoming.length===2&&e.b.incoming.some(q=>q.one&&q.lanes===3)||
        e.lanes===3&&e.b.incoming.length===3&&e.b.incoming.every(q=>q===e||!q.one&&q.lanes===1))){
      let width=0;
      for(const q of e.b.incoming){
        const sine=Math.abs(e.dx*q.dy-e.dy*q.dx);
        if(sine>.7)width=Math.max(width,StreetGeometry.width(q.road)/2/sine);
      }
      if(width)return body+width+GAP+(e.lanes===3?.12:0);
    }
    // At Tsar Osvoboditel each queue needs the same nose clearance
    // regardless of body length. The northbound approach also has to
    // clear the outer westbound lane at the skewed crossing.
    if(e.b.x===68.66&&e.b.y===47.38){
      // A southbound coach turns across the outer diagonal queue.
      if(e.sourceWayId==='503016672')return body+.89;
      return body+(e.dy<-.95 ? .80 : .55);
    }
    // The short Vasil Levski links can leave a stopped trailer
    // projecting back into the previous junction. Allow for the
    // shortest signal stop distance and the change in heading.
    if(e.len>1&&(e.sourceWayId==='672349357'||e.sourceWayId==='19790306'&&e.sourceSegment===2)){
      const link=e.b.out.find(q=>q.b.signal&&q.len<.5&&e.dx*q.dx+e.dy*q.dy>.98);
      if(link){
        const truck=VehicleGeometry.size('semi');
        // The trailer may halt at the start of the link when the
        // downstream junction is occupied, before reaching the line.
        return body+Math.hypot(truck.l,truck.w)+GAP+.025;
      }
    }
    // Keep waiting noses behind diagonal coach traffic on the
    // southbound approaches at Nansen and 6-ti Septemvri.
    if(e.sourceWayId==='422219428')return body+.55;
    if(e.sourceWayId==='157756032')return body+.35;
    // The 6-ti Septemvri van turns across the three-lane Evlogi approach.
    // A red queue formed first must leave the entire swept nose clear.
    if(e.sourceWayId==='693090946'&&next?.sourceWayId==='693090945')return body+.35;
    // At Botev and Todor Aleksandrov the turning trailer overhangs
    // the short signal link while waiting at the downstream red.
    if(e.sourceWayId==='1167966916')return body+.30;
    // The crossing van follows the offset lane across the tram median.
    if(e.sourceWayId==='658247780')return body+.36;
    // Tsar Simeon turns into both Botev strips. Leave the swept rear
    // corners of a turning semi clear of both southbound queues.
    if(e.sourceWayId==='672924370'&&e.direction==='forward')return body+.24;
    // The .40-tile median cannot store an eastbound turn clear of the
    // northbound queue. Stop both lanes before the median's swept exit.
    if(e.sourceWayId==='672924367'&&e.direction==='forward')return body+.39;
    // At Serdika the eastbound queue sits diagonally across the
    // northbound inner lane. Trucks must stage on the preceding link.
    if(e.sourceWayId==='457343665')return Math.min(e.len-.035,body+.30);
    // Keep the westbound red queue behind the northbound tram nose
    // through the Botev crossing, including the angled outer lane.
    if(e.sourceWayId==='668557311')return body+.58;
    // At San Stefano the tram cab sweeps across the southbound lane.
    if(e.sourceWayId==='671108369')return body+STEFANO_SETBACK;
    // At Praga the diagonal exit crosses the eastern waiting lanes.
    // The short northern link also needs clearance from turning buses.
    if(e.sourceWayId==='608968959')return body+1.06;
    if(e.sourceWayId==='672354312'&&e.sourceSegment===1)return Math.min(e.len-.03,body+.45);
    // The displaced outer lane crosses the waiting coach before the rail.
    if(e.railOffset&&e.len>1&&e.b.junction)return body+.44;
    if(e.railMergeMargin)return body+e.railMergeMargin;
    if(dunavEntry(e,next))return body+.32;
    if(splitRailEntry(e,next))return body+Math.max(railSetback(e),railSetback(next)-next.len);
    if(pirotskaApproach(e,next))return body+.55;
    // The trolleybus body swings beyond the terminal node before
    // turning back. Keep the waiting nose outside its swept path.
    // A trailer in the outer northbound lane sweeps .50 tiles
    // into the opposing queue before it lines up with the exit.
    // Vehicles already inside this setback still reserve from their
    // current position down to the original .30-tile stop line.
    if(terminalSignalTurn(e,next))return Math.max(body+.30,Math.min(body+.53,remain));
    // A roundabout node lies on the ring centreline. Keep the vehicle
    // nose outside the circulating lane, bounded by the approach length.
    if(next?.round&&!e.round)return Math.min(body+StreetGeometry.width(next.road)/2+GAP,e.len*.85);
    // At Han Asparuh and Bistritsa the through lane runs beside the
    // tram median. Both lanes of the perpendicular street turn right
    // into this single strip. Even with the junction reserved a truck's
    // rear corner sweeps farther back than half the side street width.
    if(e.railMedian&&e.one&&e.lanes===1&&e.b.junction&&!e.b.signal&&!e.round&&
       e.len>body*2+.8&&e.b.incoming.length===2&&e.b.out.length===1){
      const exit=e.b.out[0],side=e.b.incoming.find(arm=>arm!==e);
      if(exit.railMedian&&exit.lanes===1&&exit.dx*e.dx+exit.dy*e.dy>.98&&
         side?.one&&side.lanes>=2&&!side.round&&!side.closed){
        const sine=side.dx*e.dy-side.dy*e.dx;
        if(sine>.95){
          const truck=VehicleGeometry.size('semi');
          return body+Math.max(StreetGeometry.width(side.road)/2,Math.hypot(truck.l,truck.w))/sine+GAP;
        }
      }
    }
    // Keep waiting noses out of the crossing carriageway on long
    // uncontrolled single-lane one-way approaches, even when both cars arrive together.
    if(e.b.junction&&!e.b.signal&&!e.round&&e.len>body*2+.8&&
       e.b.incoming.every(arm=>arm.one&&arm.lanes===1&&!arm.round)){
      let cross=0;
      for(const arm of e.b.incoming){
        const sine=Math.abs(e.dx*arm.dy-e.dy*arm.dx);
        if(sine>.7)cross=Math.max(cross,StreetGeometry.width(arm.road)/2/sine);
      }
      if(cross)return Math.min(body+cross+GAP,e.len*.45);
    }
    const rail=e.b.signal&&(e.len>=.85||westRailApproach(e))&&typeof RailGeometry!=='undefined'?railSetback(e):0;
    // At a signalized T the terminating side street has to stop short
    // of both halves of the through road, including changes in lane count.
    if(e.b.signal&&!e.one&&e.lanes===1&&e.len>body*2+.8&&e.b.incoming.length===3&&
       e.b.out.length===3&&e.b.incoming.every(a=>a===e||(!a.one&&a.lanes>=2&&
         Math.abs(e.dx*a.dx+e.dy*a.dy)<.3))){
      let cross=0;
      for(const arm of e.b.incoming)if(arm!==e){
        const sine=Math.abs(e.dx*arm.dy-e.dy*arm.dx);
        cross=Math.max(cross,StreetGeometry.width(arm.road)/2/sine);
      }
      return Math.min(e.len*.85,body+Math.max(rail,cross+GAP));
    }
    // A divided approach can meet both directions of a broad avenue.
    // Keep the nose behind the full crossing width on the final link.
    if(e.len>body+.55&&dividedCrossing(e)){
      let cross=0;
      for(const arm of e.b.incoming){
        if(arm.one||arm.lanes<4)continue;
        const sine=Math.abs(e.dx*arm.dy-e.dy*arm.dx);
        if(sine>.9)cross=Math.max(cross,StreetGeometry.width(arm.road)/2/sine);
      }
      if(cross)return Math.min(e.len-.05,body+Math.max(rail,cross+GAP));
    }
    // Where a one-way boulevard meets a two-way street that becomes
    // one-way, hold both queues outside the crossing and turning paths.
    if(e.b.signal&&e.lanes===2&&e.len>body*2+.8&&e.b.out.length===2&&
       e.b.incoming.length===3&&e.b.incoming.some(arm=>!arm.one&&arm.lanes===2)){
      for(const arm of e.b.incoming){
        if(!arm.one||arm.lanes<3||Math.abs(e.dx*arm.dx+e.dy*arm.dy)>.25)continue;
        // The one-way queue only needs to clear the turning sweep.
        // Holding it a full half-width back obstructs following trolleybuses.
        const setback=e.one ? .36 : StreetGeometry.width(arm.road)/2+GAP;
        return body+Math.max(rail,setback);
      }
    }
    // A short link between split signal heads must leave room behind
    // the trailer for the previous junction as well as ahead for buses.
    // A wide one-way crossing needs full setback even for compact
    // vehicles. A short downstream exit does not narrow the cross street.
    const wideCrossing=e.one&&e.b.signal&&e.lanes>=4&&!e.a.junction&&e.len>1.6&&
      e.b.incoming.length===2&&e.b.incoming.every(a=>a.one&&a.lanes>=4);
    if(e.one&&e.b.signal&&(body>=.3||wideCrossing||isolatedOneWayCrossing(e.b))){
      let cross=0;
      for(const arm of e.b.incoming){
        if(!arm.one||Math.abs(e.dx*arm.dx+e.dy*arm.dy)>.5)continue;
        cross=Math.max(cross,StreetGeometry.width(arm.road)/2);
      }
      const upstream=e.a.junction||e.a.signal?body+.22:.05;
      const space=Math.min(body+cross+GAP,e.len-upstream,e.a.junction ? .50 : Infinity);
      if(cross&&space>body+.045)return Math.max(space,Math.min(body+rail,e.len*.85));
    }
    // A long vehicle on a crossing approach can occupy several lane
    // widths before the centre. Stage outside the crossing carriageway.
    if(e.b.signal&&!e.one&&e.lanes>=3&&(!e.a.junction||e.len>body*2+.8)){
      let cross=0;
      for(const arm of e.b.incoming){
        if(arm.one||arm.lanes<3||Math.abs(e.dx*arm.dx+e.dy*arm.dy)>.5)continue;
        cross=Math.max(cross,StreetGeometry.width(arm.road)/2);
      }
      if(cross)return Math.min(body+Math.max(rail,cross+GAP),e.len*.85);
    }
    if(rail>.045)return Math.min(body+rail,e.len*.85);
    return Math.min(body+.045,e.len*.45);
  }
  // A short signal approach after a degree-two road split cannot
  // always hold a vehicle clear of the crossing. Stage upstream of
  // the split and reserve the actual turn before entering the link.
  function terminalSignalTurn(e,link){
    return e.sourceWayId==='524238720'&&e.direction==='reverse'&&
      link?.sourceWayId==='1510873262'&&link.sourceSegment===0&&!!link.b.signal;
  }
  // The short approach between these two junctions cannot store
  // a waiting semi clear of the straight queue or its turning path.
  function blockedTrailerMerge(c,byEdge){
    if(!trailerMerge(c))return false;
    const merge=c.next.b,straight=merge.incoming.find(e=>e.sourceWayId==='1167966916');
    const exit=merge.out.find(e=>e.sourceWayId==='672925847');
    if(!straight||!exit)return false;
    return !!byEdge.get(exit)?.length||(byEdge.get(straight)||[]).some(q=>straight.len-q.s<1);
  }
  // The turning trailer spans both Botev junctions. Secure the merge
  // before committing the tractor to the rail crossing.
  function reserveTrailerMerge(c,remain,body,R){
    const link=c.next,node=link.b;
    const planned=c.routeEdges?.[0]===link&&c.routeEdges[1];
    // Plan once even if the tram has to finish a platform dwell.
    // Keep the intended turn for retries without occupying either box.
    const preview=planned?null:{...c,e:link,next:null,chosen:false,routeEdges:null};
    const exit=planned||nextEdge(preview);
    if(!exit||!legalTurn(link,exit,c.kind))return false;
    if(!planned){
      c.routeEdges=[link,...(preview.routeEdges?.[0]===exit?preview.routeEdges:[exit])];
      c.goal=preview.goal;c.trip=preview.trip;c.choice=preview.choice;
      c.routeMisses=preview.routeMisses;c.retryRouteAt=preview.retryRouteAt;
    }
    const lane=laneOffset(link,c.lane,c.kind);
    const projected={...c,e:link,next:exit,prev:c.e,prevOff:c.off,lane:lane.idx,off:lane.off,s:0};
    if(!downstreamSpace(node,exit.dx,exit.dy,body+.22,c,projected)||
       !downstreamJunctionSpace(c,node,exit.dx,exit.dy,body+.22,R)||
       junctionPedestrian(node,R?.nearPeds?.(node.x,node.y,.5),R))return false;
    const turn=vehicleMovement(projected,node);
    const movement={...turn,railTurn:true,railApproach:true};
    if(tramConflictsMovement(node,movement,R)||
       !claimJunction(c,node,remain+link.len+body+.22,movement))return false;
    return true;
  }
  function trailerMerge(c){
    return c.kind==='semi'&&c.e.sourceWayId==='668557311'&&c.next?.sourceWayId==='672999662';
  }
  // The two Rakovski stubs span the two tram tracks. There is no
  // waiting space between the first junction and the north signal.
  function dondukovNorth(e,link){
    return e.sourceWayId==='671934347'&&link?.sourceWayId==='1234144805';
  }
  function reserveDondukovNorth(c,remain,body,t,R){
    const first=c.next,second=first.b.out.find(e=>e.sourceWayId==='22893221');
    if(!second||!second.b.signal||!legalTurn(first,second,c.kind))return false;
    const node=second.b,reach=remain+first.len+second.len;
    const time=reach/Math.max(.1,c.v)+.55;
    if(!phase(node.signal,second.dx,second.dy,t).green||
       !phase(node.signal,second.dx,second.dy,t+time).green)return false;
    const planned=c.routeEdges?.[0]===first&&c.routeEdges[1]===second&&c.routeEdges[2];
    const preview=planned?null:{...c,e:second,next:null,chosen:false,routeEdges:null};
    const exit=planned||nextEdge(preview);
    if(!exit||!legalTurn(second,exit,c.kind))return false;
    const lane=laneOffset(first,c.lane,c.kind),far=laneOffset(second,lane.idx,c.kind);
    const projected={...c,e:second,next:exit,prev:first,prevOff:lane.off,lane:far.idx,off:far.off,s:0};
    if(!downstreamSpace(node,exit.dx,exit.dy,body+.22,c,projected)||
       !downstreamJunctionSpace(c,node,exit.dx,exit.dy,body+.22,R)||
       junctionPedestrian(node,R?.nearPeds?.(node.x,node.y,.5),R))return false;
    const strip={x:(c.e.b.x+node.x)/2,y:(c.e.b.y+node.y)/2,ang:Math.atan2(second.dy,second.dx),
      halfLength:(first.len+second.len)/2+body+.28,halfWidth:.42,pad:.06};
    if(R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep&&
       tramSweepsStrip(R,strip,time+(body+.32)/c.v,null,c.id,true))return false;
    const movement={...vehicleMovement(projected,node),railTurn:true,railSweep:strip,railPoses:[strip],bounds:null};
    if(tramConflictsMovement(node,movement,R)||!claimJunction(c,node,reach+body+.28,movement))return false;
    if(!planned){
      c.routeEdges=[first,second,...(preview.routeEdges?.[0]===exit?preview.routeEdges:[exit])];
      c.goal=preview.goal;c.trip=preview.trip;c.choice=preview.choice;
      c.routeMisses=preview.routeMisses;c.retryRouteAt=preview.retryRouteAt;
    }
    return true;
  }
  // Stop before the tram starts turning across the outer lane. Both
  // signal admission and rail clearance must use the same waiting pose.
  const DONDUKOV_CURVE_GAP=.16;
  function dondukovCurve(e,link){
    return e.sourceWayId==='20568936'&&link?.sourceWayId==='1462612854';
  }
  // Even a hatchback queued on the final curve can straddle the tram tracks.
  // Moving trams already enter the junction check. Include vehicles
  // that will leave a platform during the crossing as well.
  function terminalRailBusy(c,R,remain,body){
    if(c.e.sourceWayId!=='43699756'||c.next?.sourceWayId!=='1510873261'||
       !R?.networkTrams?.length||typeof Trams==='undefined'||!Trams.departureSweep||!(c.v>0))return false;
    let link=c.next,reach=remain;
    for(let i=0;i<3;i++){
      if(link.b.out.length!==1)return false;
      reach+=link.len;
      link=link.b.out[0];
    }
    const a=c.e.b,b=link.b,dim=VehicleGeometry.size(c.kind);
    const strip={x:(a.x+b.x)/2,y:(a.y+b.y)/2,ang:Math.atan2(b.y-a.y,b.x-a.x),
      halfLength:Math.hypot(b.x-a.x,b.y-a.y)/2+body,halfWidth:dim.w+.24,pad:.06};
    const departures=R.networkTrams.filter(t=>!t.stopped||t.dwellRemaining>0);
    const seconds=(reach+link.len+body)/c.v+.4;
    if(!tramSweepsStrip({networkTrams:departures},strip,seconds,'crossing',c.id,true))return false;
    // A tram held outside the crossing may otherwise consume every green
    // with its predicted departure. Reserve the strip through rear clearance
    // only when moving traffic and every current tram body are clear.
    const moving=departures.filter(t=>!t.clearanceBlocked);
    if(moving.length===departures.length||
       tramSweepsStrip({networkTrams:moving},strip,seconds,'crossing',c.id,true))return true;
    const tram=VehicleGeometry.size('tram'),shape={halfLength:tram.l,halfWidth:tram.w,pad:0};
    if(R.networkTrams.some(t=>boxesOverlap(strip,strip,{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},shape)))return true;
    c.pendingTerminalGap={terminalStrip:strip,turns:[{railPoses:[strip]}],until:clock+seconds+1,
      clearAt:(c.distance||0)+reach+link.len+body};
    return false;
  }
  // The last of four short links cannot hold a van or trailer clear
  // of the opposing turn. Yield at the upstream signal while a truck
  // or scheduled service has time to clear the far light.
  function yieldAtTerminal(c,t){
    if(c.e.sourceWayId!=='43699756'||c.next?.sourceWayId!=='1510873261'||!(c.v>0))return false;
    let link=c.next,distance=c.e.len-c.s+link.len;
    for(let i=0;i<3;i++){
      if(link.b.out.length!==1)return false;
      link=link.b.out[0];
      distance+=link.len;
    }
    const corner=link.b;
    // The inside of the terminal turn cuts across even the smallest
    // car on the last bend. Hold behind the preceding signal until
    // the opposing turn has released the corner.
    const owner=activeJunction(junctionId(corner))?.actor;
    if(owner?.e&&(terminalSignalTurn(owner.e,owner.next)||
       owner.e.sourceWayId==='1510873262'&&owner.prev?.sourceWayId==='524238720'))return true;
    if(c.kind!=='semi'&&c.kind!=='van')return false;
    if(c.kind==='semi'&&(owner?.kind==='van'||owner?.r))return true;
    for(const q of nearbyVehicles(corner.x,corner.y,1,false)){
      const car=q.actor;
      // A trailer spans the coach lane. Even after two cycles a coach
      // already waiting for its departure window can still cross first.
      if(c.kind==='semi'&&car.r&&car.dir===1&&car.v>0&&
         (c.stuck<2*SIGNAL_CYCLE||car.waitReason==='signal-window')){
        const events=busJunctionEvents(car.r);
        const i=events.findIndex(ev=>ev.node===corner&&ev.s>=car.s&&ev.s-car.s<=1);
        if(i>=0)for(let dt=0;dt<3;dt+=.25)if(closeSignalWindowClear(events,i,car,t+dt))return true;
      }
      // A van's rear would stay on the tracks if an older opposing
      // turn already queues at the far end. Let that driver clear first.
      if(c.kind==='van'&&car.e?.b===corner&&terminalSignalTurn(car.e,car.next)&&
         car.stuck>0&&car.stuck>=c.stuck&&c.stuck<SIGNAL_CYCLE)return true;
      if(c.stuck>=SIGNAL_CYCLE)continue;
      if(car.kind!=='semi'||!car.e||!terminalSignalTurn(car.e,car.next)||car.e.b!==corner||
         !(car.v>0)||car.junctions?.size)continue;
      // The inner through lane has no refuge from a turning trailer.
      // Give an equally long or longer waiting truck first use of the
      // next green, without making the van yield to successive arrivals.
      const through=c.kind==='van'&&c.lane===0&&c.routeEdges?.[4]===car.e.twin;
      if(!(car.stuck>=SIGNAL_CYCLE)&&!(through&&car.stuck>=c.stuck))continue;
      const out=car.next,d=car.e.len-car.s;
      if(Math.abs(d-entryStopLine(car.e,out,VehicleGeometry.size(car.kind).l,d))>1e-6)continue;
      const duration=(d+out.len)/car.v+.35;
      const reach=Math.min(SIGNAL_CYCLE,distance/c.v+.35);
      for(let dt=0;dt<=reach+1;dt+=.25)if(phase(out.b.signal,out.dx,out.dy,t+dt).green&&
        phase(out.b.signal,out.dx,out.dy,t+dt+duration).green)return true;
    }
    return false;
  }
  function serdikaRailExit(exit){
    return exit.b.signal&&exit.a.x===27.29&&exit.a.y===27.12&&exit.b.x===27.81&&exit.b.y===27.07;
  }
  function shortLinkRoom(c,remain,body,t,R,room,step){
    const e=c.e,link=c.next;
    // The tight trolleybus return has a junction at the upstream
    // end too. Check the downstream signal before taking either box.
    // On Serdika the eastbound outside lane swings south as the
    // tracks end. Even a hatchback waiting at the northbound stop
    // line blocks that lane. Reserve on the preceding segment.
    const serdika=e.sourceWayId==='1198210004'&&link?.sourceWayId==='457343665';
    // The short southbound turn at Krakra sits across the northbound
    // tram bend. Stay on Dondukov until both junctions are available.
    const krakra=e.sourceWayId==='96644676'&&link?.sourceWayId==='19790452';
    const terminal=terminalSignalTurn(e,link)||splitRailEntry(e,link)||serdika||krakra;
    if(!link?.b||c.parking)return room;
    if(terminalSignalTurn(e,link)&&c.junctions?.has(junctionId(link.b)))return room;
    // On both Parensov approaches the entire last segment
    // fits inside the six-lane crossing. Stage on its continuation.
    const dondukovMerge=e.sourceWayId==='672180402'&&link.sourceWayId==='546580466'&&link.b.x===54.9&&link.b.y===24.52;
    // These short two-way links leave no safe storage. Keep the queue
    // upstream until the turning vehicle has released the whole stub.
    // The westbound 0.18-tile connector cannot hold even a hatchback
    // outside the turning path from the south. Claim the merge upstream.
    // The Vladayska median also leaves a turning car on the
    // tracks. Reserve the exit and check tram arrivals before entry.
    const botevTurn=e.sourceWayId==='904431776'&&link.sourceWayId==='460832882';
    const acrossTracks=botevTurn||vladayskaTurn(e,link)||e.sourceWayId==='951274609'&&link.sourceWayId==='673196825';
    // The Skobelev outside lane crosses the trolleybus chord.
    // Trucks cannot wait on this short link without blocking both
    // approaches. Claim the exit before leaving the long straight.
    const skobelev=e.sourceWayId==='405939394'&&link.sourceWayId==='956532189'&&c.lane===2;
    // A compact feeder bends into the return sweep before its final
    // segment. Keep the queue upstream until the whole exit is free.
    const shortReturn=link.len<.70&&link.one&&link.b.out.some(out=>returnMerge(link,out));
    const mergeGap=link.exitMargin||link.b.mergeSetback;
    const exitMerge=mergeGap&&link.len<body+mergeGap;
    const shortFork=exitMerge||shortReturn||skobelev||acrossTracks||vesletsEntry(e,link,c.kind,R)||
      e.sourceWayId==='542482296'&&link.sourceWayId==='951266244'||
      // The turn from Shishman sweeps .37 tiles into the westbound
      // lane. Reserve from the preceding link before the .36 stub.
      e.sourceWayId==='1314374153'&&link.sourceWayId==='1224868380'||
      e.sourceWayId==='953080942'&&link.sourceWayId==='260618020'||
      e.sourceWayId==='667945906'&&link.sourceWayId==='1104923027';
    const feeder=(shortFork||dunavEntry(e,link)||dondukovMerge||((e.sourceWayId==='503016700'&&link.sourceWayId==='1340857572')||
      (e.sourceWayId==='280465080'&&link.sourceWayId==='1340857571')))&&
      link.b.junction&&!link.b.signal;
    if(!link.b.signal&&!feeder){
      // A lane split immediately beyond a merge can leave too little
      // storage for a trailer at red. At the shallow Dondukov merge
      // the lanes converge one segment before the mapped junction.
      const early=e.sourceWayId==='672180402'&&link.sourceWayId==='546580466'&&body>=.30;
      const merge=early?link.b:e.b;
      if(!merge.junction||merge.signal)return room;
      const middle=early?merge.out.find(q=>q.sourceWayId==='1429173845'):link;
      if(!middle?.one||middle.b.junction||middle.len>=2*body+GAP||middle.b.out.length!==1)return room;
      const stub=middle.b.out[0],signal=stub.b.signal;
      if(signal&&stub.len<body+.045&&middle.dx*stub.dx+middle.dy*stub.dy>.99){
        const line=remain-Math.max(body+GAP,entryStopLine(e,link,body));
        if(line>=-1e-6&&line<room&&line<=c.v*step){
          const arrival=t+(remain+(early?link.len:0)+middle.len+stub.len)/c.v+.35;
          if(!phase(signal,stub.dx,stub.dy,t).green||!phase(signal,stub.dx,stub.dy,arrival).green){
            c.waitReason='signal';return Math.max(0,line);
          }
        }
      }
      return room;
    }
    // On Tsar Ivan Asen II, a queue on the final bend obstructs
    // route 94. If the light will be red at arrival, hold upstream.
    // The usual signal and junction checks still apply on the link.
    if(link.b.signal&&link.sourceWayId==='769446289'&&link.direction==='forward'){
      const line=remain+link.len-body-.54;
      if(line>=-1e-6&&line<=c.v*step&&line<room){
        const arrival=phase(link.b.signal,link.dx,link.dy,t+(remain+link.len)/c.v+.35);
        if(arrival.red){c.waitReason='signal';return Math.max(0,line);}
        // A green at arrival still leaves the van's front in the
        // departing outer lane on Evlogi. Wait for the last vehicle's
        // tail to clear the short link and the beginning of its exit.
        const owner=activeJunction(junctionId(link.b))?.actor;
        if(owner&&owner!==c||nearbyVehicles(link.b.x,link.b.y,1.3,false).some(q=>{
          const arm=q.actor.e;
          return q.actor!==c&&(arm?.sourceWayId==='769446288'||
            arm?.sourceWayId==='34606902'&&q.actor.s<body+.35);
        })){
          c.waitReason='junction';return Math.max(0,line);
        }
      }
    }
    // Tsar Osvoboditel is split just before the Rakovski signal.
    // Neither two-way stub can hold a car clear of the trolleybus.
    // Even a hatchback on this short Evlogi link would project into
    // route 94's turn. Stage on the preceding segment until green.
    const evlogi=e.sourceWayId==='431860079'&&link.sourceWayId==='431859930'&&link.dx<0;
    // A crossing trailer sweeps farther than route 94. Cars already
    // inside the new line must still obey the original red-light gate.
    const evlogiGap=evlogi&&remain>=body+.54-link.len-1e-6 ? .54 : .34;
    const curve=dondukovCurve(e,link);
    const rakovski=link.b.x===52.36&&link.b.y===38.34&&
      (link.sourceWayId==='1128202025'||link.sourceWayId==='1128202026')&&
      !e.b.junction&&!e.b.signal&&e.dx*link.dx+e.dy*link.dy>.99;
    // A queue on a single-lane continuation cannot pass a waiting
    // vehicle. Keep its full length upstream when the final segment
    // cannot store it. Multi-lane approaches still need nose clearance.
    // Even a hatch on the final Dondukov segment projects into the
    // southbound trolleybus sweep. Reserve the signal before entering.
    const dondukovSignal=link.sourceWayId==='951273141';
    const storage=link.lanes===1?2*body:body;
    // The short Gurko approach cannot store even a hatchback clear
    // of route 9. Stage on the preceding segment in both lanes.
    const gurko=link.sourceWayId==='1341771839'&&link.direction==='reverse';
    // Praga's last southbound segment lies inside the return sweep
    // of trolleybus 7. Hold behind the curve until the signal clears.
    const pragaApproach=e.sourceWayId==='672354312'&&link.sourceWayId===e.sourceWayId&&
      e.sourceSegment===0&&link.sourceSegment===1;
    // The short Bulgaria/Nansen link leaves even a compact queued car in
    // the southbound turning sweep. Admit all bodies via the downstream gate.
    const longApproach=e.sourceWayId==='19790670'&&link.sourceWayId==='882277033';
    const ivanAsen=link.sourceWayId==='1224369993'&&body+.08>link.len;
    const stub=(ivanAsen||gurko||dondukovSignal||link.len<storage+Math.max(.045,boulevardGap(link)))&&!e.b.junction&&!e.b.signal&&
      e.b.out.every(q=>q===link||q===e.twin)&&e.dx*link.dx+e.dy*link.dy>.99;
    // The final Evlogi stop line leaves even a compact car in the sweep
    // of routes 76 and 204. Reserve the signal on the upstream approach.
    const eastern=e.sourceWayId==='431860079'&&link.sourceWayId==='20275109'&&link.direction==='reverse';
    if(!pragaApproach&&!longApproach&&!eastern&&!evlogi&&!terminal&&!feeder&&!curve&&!rakovski&&!stub&&(e.b.junction||e.b.signal||e.b.out.length!==1||
       !link.one||link.lanes<2||link.len>=body+.35||e.len<1||
       e.dx*link.dx+e.dy*link.dy<.95))return room;
    // On Levski a westbound trailer sweeps the inner southbound
    // lane. Look down the feeder while waiting for green. Once the
    // window opens, yield only to traffic within the crossing approach.
    // Vehicles past the staging line retain the normal reservation point.
    if(e.sourceWayId==='672349357'&&link.sourceWayId==='546579788'&&c.v>0){
      const early=remain-body-.65;
      if(early>=-1e-6&&early<=c.v*step){
        const red=!phase(link.b.signal,link.dx,link.dy,t).green||
          !phase(link.b.signal,link.dx,link.dy,t+(remain+link.len)/c.v+.35).green;
        // A vehicle outside the search radius can reach the inner lane
        // during red. Keep that lane clear until there is time to cross.
        // A trailer following a queue can miss the green and strand
        // its tail in the westbound sweep. Require room for the rear
        // to clear the far end of the short link before advancing.
        const blockedTrailer=c.kind==='semi'&&room<remain+link.len+body;
        // A leader can release the merge while its rear still
        // occupies the short signal link. Check both reservations
        // before letting the inner queue enter the westbound sweep.
        const near=activeJunction(junctionId(e.b))?.actor;
        const far=activeJunction(junctionId(link.b))?.actor;
        const occupied=near&&near!==c&&(near.e===link||near.prev===link)||
          far&&far!==c&&(far.e===link||far.prev===link);
        if(((red||blockedTrailer||occupied)&&c.lane===0)||nearbyVehicles(e.b.x,e.b.y,red?4:1.55,false).some(q=>{
          const arm=q.actor.e;
          if(!arm)return false;
          if(arm.sourceWayId==='546579783')return q.actor.s<.85;
          return arm.sourceWayId==='258888784'||arm.sourceWayId==='96644678'||
            arm.sourceWayId==='258888366';
        })){
          c.waitReason=red?'signal':'junction';
          return Math.min(room,Math.max(0,early));
        }
      }
    }
    const node=link.b;
    let width=0;
    for(const arm of node.incoming){
      const sine=Math.abs(link.dx*arm.dy-link.dy*arm.dx);
      if(sine>.7)width=Math.max(width,StreetGeometry.width(arm.road)/2/sine);
    }
    // The outer trailer swings beyond the asphalt edge of the crossing
    // before it straightens. Include the overhang on the western feeder.
    if(rakovski&&link.sourceWayId==='1128202026')width=Math.max(width,.42);
    const setback=ivanAsen?body+.08-link.len:skobelev?body+.08:botevTurn?body+.64:acrossTracks?entryStopLine(e,link,body):pragaApproach?body+.28:longApproach?body+.06:shortFork?body+(exitMerge?mergeGap:shortReturn ? .46 : .38)-link.len:gurko||dondukovSignal?body+(gurko ? .55 : .25)-link.len:
      dondukovMerge?entryStopLine(e,link,body):e.sourceWayId==='672353546'&&link.sourceWayId==='451618682'&&link.b.x===79.12&&link.b.y===57.81?body+.46-link.len:evlogi?body+evlogiGap-link.len:curve?body+DONDUKOV_CURVE_GAP:terminal?entryStopLine(e,link,body,remain):body+width+GAP-link.len;
    if((!terminal&&!width&&!dondukovMerge&&!shortFork)||setback<=0)return room;
    // A queued car can start just inside the wider rail setback but
    // still before the ordinary stop line. Reserve both signals there
    // too, without moving the driver backwards or reclaiming on entry.
    const inside=remain<setback-1e-6;
    if(inside&&(!link.b.out.some(serdikaRailExit)||remain<entryStopLine(e,link,body)-1e-6||
       c.junctions?.has(junctionId(link.b))))return room;
    const line=inside?0:remain-setback;
    if(line>=room||line>c.v*step)return room;
    if(krakra&&R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      // Check through departure and the first part of the receiving
      // lane. The turning cab reaches that lane before the signal node.
      const distance=link.len+.7;
      const strip={x:link.a.x+link.dx*distance/2,y:link.a.y+link.dy*distance/2,
        ang:Math.atan2(link.dy,link.dx),halfLength:distance/2+body,halfWidth:.35,pad:.06};
      const seconds=(remain+distance+body)/Math.max(.1,c.v)+.55;
      if(tramSweepsStrip(R,strip,seconds,null,null,true)){
        c.waitReason='tram';return Math.max(0,line);
      }
    }
    if(acrossTracks&&R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const seconds=(remain+link.len+body+.8)/Math.max(.1,c.v)+1;
      const strip={x:(link.a.x+link.b.x)/2,y:(link.a.y+link.b.y)/2,
        ang:Math.atan2(link.dy,link.dx),halfLength:link.len/2+body,halfWidth:.48,pad:.06};
      if(tramSweepsStrip(R,strip,seconds,null,c.id,true)){
        c.waitReason='tram';return Math.max(0,line);
      }
    }
    const planned=c.routeEdges?.[0]===link&&c.routeEdges[1];
    const preview=planned?null:{...c,e:link,routeEdges:null};
    const exit=planned||nextEdge(preview);
    if(!exit||!legalTurn(link,exit,c.kind))return room;
    // Retain the downstream signal-storage gate for vehicles that cannot
    // fit before the far stop line, even with an upstream merge claim.
    if(dondukovMerge&&exit.b.out.length===1){
      const stub=exit.b.out[0],signal=stub.b.signal;
      if(signal&&exit.len<2*body+GAP&&stub.len<body+.045&&exit.dx*stub.dx+exit.dy*stub.dy>.99){
        const arrival=t+(remain+link.len+exit.len+stub.len)/c.v+.35;
        if(!phase(signal,stub.dx,stub.dy,t).green||!phase(signal,stub.dx,stub.dy,arrival).green){
          c.waitReason='signal';return Math.max(0,line);
        }
      }
    }
    if(!feeder){
      // Two trailers fill the terminal approach and block the service
      // lane behind them. After a missed cycle, request a gap up to
      // four seconds before green. Trams already inside can leave.
      if(terminalSignalTurn(e,link)&&c.kind==='semi'&&c.stuck>=SIGNAL_CYCLE&&queuedServiceBehind(c)&&
         nearbyVehicles(e.b.x,e.b.y,1.7,false).some(q=>q.actor!==c&&q.kind==='semi'&&
           q.actor.waitReason==='queue'&&q.actor.next===e)&&
         !railGaps.has(c)&&!c.junctions?.size&&phase(node.signal,link.dx,link.dy,t).red&&
         phase(node.signal,link.dx,link.dy,t+4).green&&R?.networkTrams?.length){
        const lane=laneOffset(link,c.lane,c.kind);
        const m=vehicleMovement({...c,e:link,next:exit,prev:e,prevOff:c.off,off:lane.off,lane:lane.idx,s:0},node);
        if(m?.terminalSweep)railGaps.set(c,{turns:[{railPoses:m.terminalSweep}],until:clock+10,
          clearAt:(c.distance||0)+remain+link.len+m.terminalReach});
      }
      // Enter only on green. At Rakovski a committed car may finish
      // the short link during amber while holding the crossing.
      const arrival=phase(node.signal,link.dx,link.dy,t+(remain+link.len)/c.v+.35);
      if(!phase(node.signal,link.dx,link.dy,t).green||!(arrival.green||rakovski&&arrival.amber)){
        c.waitReason='signal';return Math.max(0,line);
      }
    }
    const lane=laneOffset(link,c.lane,c.kind);
    const projected={...c,e:link,next:exit,prev:e,prevOff:c.off,off:lane.off,lane:lane.idx,s:0};
    // The eastern leg of this split crosses two directional rail
    // shapes. Its stop line is on the tracks, so reserve the far
    // movement before the first claim can commit.
    const railLink=serdikaRailExit(exit);
    let far;
    if(railLink){
      // Protect the early part of a staggered coach window while a
      // passing tram prevents the coach from claiming these boxes.
      for(const q of nearbyVehicles(node.x,node.y,1.3,!!node.underground)){
        const bus=q.actor;
        if(!bus.r?.pts||bus.dir!==1||bus.retired||bus.waitReason!=='rail-crossing')continue;
        const events=busJunctionEvents(bus.r),i=events.findIndex(e=>e.s>bus.s);
        // Transit signal events use projected copies of the graph nodes.
        if(i<0||events[i].sig||!events[i+1]?.sig||!events[i+2]?.sig||
           junctionId(events[i+1].node)!==junctionId(node)||
           junctionId(events[i+2].node)!==junctionId(exit.b))continue;
        if(closeSignalWindowClear(events,i,bus,t)){
          c.waitReason='junction';return Math.max(0,line);
        }
      }
      const after=planned?c.routeEdges[2]:preview.routeEdges?.[1];
      const nextLane=laneOffset(exit,lane.idx,c.kind);
      const car={...projected,...(preview||{}),e:exit,prev:link,prevOff:lane.off,off:nextLane.off,
        lane:nextLane.idx,next:after,routeEdges:null};
      if(!after)car.next=nextEdge(car);
      const turn=car.next,target=exit.b,reach=remain+link.len+exit.len;
      if(!turn||!legalTurn(exit,turn,c.kind))return room;
      const arrival=(reach-entryStopLine(exit,turn,body))/c.v;
      if(!phase(target.signal,exit.dx,exit.dy,t+arrival-.05).green||
         !phase(target.signal,exit.dx,exit.dy,t+reach/c.v+.45).green){
        c.waitReason='signal';return Math.max(0,line);
      }
      const sweep=vehicleMovement(car,target);
      // The trailer still occupies the far rail after its centre passes
      // the second light. Trace approaching trams around the bend until
      // the rear has cleared, allowing time to accelerate from rest.
      if(typeof Trams!=='undefined'&&Trams.departureSweep){
        const seconds=(reach+body+.22)/c.v+.45;
        for(const tram of R?.networkTrams||[]){
          if(tram.source!=='sim'||tram.stopped||!(tram.speed>0))continue;
          if(Math.hypot(tram.x-target.x,tram.y-target.y)>2+tram.speed*seconds)continue;
          const poses=Trams.departureSweep(tram,seconds);
          if(poses.some(p=>tramConflictsMovement(target,sweep,{networkTrams:[
            {x:p.x,y:p.y,dx:Math.cos(p.ang),dy:Math.sin(p.ang)}
          ]}))){
            c.waitReason='tram';return Math.max(0,line);
          }
        }
      }
      if(!downstreamSpace(target,turn.dx,turn.dy,body+.22,c,car)||
         !downstreamJunctionSpace(c,target,turn.dx,turn.dy,body+.22,R)||
         junctionPedestrian(target,R?.nearPeds?.(target.x,target.y,.5),R)||
         tramConflictsMovement(target,sweep,R)){
        c.waitReason='junction';return Math.max(0,line);
      }
      far={target,turn,sweep,reach,plan:after?null:car};
    }
    // At Krakra the short eastbound exit cannot store a queue.
    // A coach queued at the next signal needs this claim to depart.
    // Check the receiving lane before entering the curved rail link.
    if(curve&&exit.sourceWayId==='541620978'){
      const through=exit.b.out.find(q=>q.sourceWayId==='951268898');
      const plannedTurn=planned?c.routeEdges[2]:preview.routeEdges?.[1];
      if(through&&(!plannedTurn||plannedTurn===through)){
        const incoming={...projected,e:exit,next:through,lane:laneOffset(exit,lane.idx,c.kind).idx};
        if(!downstreamSpace(exit.b,through.dx,through.dy,body+.22,c,incoming)){
          c.waitReason='junction';return Math.max(0,line);
        }
      }
    }
    // The eastern stub is shorter than a vehicle. An upstream
    // follower must never reserve the signal ahead of its leader
    // already on the stub, even if they occupy different lanes.
    if(link.sourceWayId==='20275109'&&node.x===79.55&&node.y===59.56&&
       nearbyVehicles(node.x,node.y,1,false).some(q=>q.actor!==c&&q.actor.e===link)){
      c.waitReason='queue';return Math.max(0,line);
    }
    // A car clears the first signal before reaching the terminal
    // corner. It cannot stop safely anywhere on the three curved links.
    // Yield to the whole committed approach, including a hatch still
    // on the penultimate segment when the opposing green begins.
    if(terminalSignalTurn(e,link)&&nearbyVehicles(e.b.x,e.b.y,1.4,false).some(q=>{
      const way=q.actor.e?.sourceWayId;
      return way==='1510873265'||way==='1510873264'||way==='1510873261';
    })){
      c.waitReason='junction';return Math.max(0,line);
    }
    const movement=vehicleMovement(projected,node);
    if(movement?.terminalSweep&&R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const seconds=(remain+link.len+movement.terminalReach)/c.v+.4;
      const dim=VehicleGeometry.size('tram'),shape={halfLength:dim.l,halfWidth:dim.w,pad:0};
      for(const tram of R.networkTrams){
        if(tram.source!=='sim'||Math.hypot(tram.x-node.x,tram.y-node.y)>3+seconds*tram.speed)continue;
        const poses=c.id&&tram.yieldingTo===c.id&&railGaps.has(c)?[]:Trams.departureSweep(tram,seconds,true);
        poses.push({x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)});
        if(poses.some(p=>movement.terminalSweep.some(q=>
          Math.abs(q.x-p.x)<1.25&&Math.abs(q.y-p.y)<1.25&&boxesOverlap(q,q,p,shape)))){
          c.waitReason='tram';return Math.max(0,line);
        }
      }
    }
    if(feeder){
      for(const q of nearbyVehicles(node.x,node.y,1,false)){
        if(q.actor===c)continue;
        for(let i=0;i<=24;i++){
          const p=place({...projected,s:link.len*i/24});
          if(vehicleFootprintsOverlap(c.kind,p,q.kind,q.p,.03)){
            c.waitReason='junction';return Math.max(0,line);
          }
        }
      }
    }
    // An upstream reservation must protect the same exit distance as
    // admission at the junction itself, including the Praga rail bend.
    const clearance=remain+link.len+body+.22+(movement?.railExtension||0);
    if(!downstreamSpace(node,exit.dx,exit.dy,body+.22,c,projected)||
       !downstreamJunctionSpace(c,node,exit.dx,exit.dy,body+.22,R)||
       junctionPedestrian(node,R?.nearPeds?.(node.x,node.y,.5),R)||
       tramConflictsMovement(node,movement,R)||
       !claimJunction(c,node,clearance,movement)){
      c.waitReason='junction';return Math.max(0,line);
    }
    if((terminal||acrossTracks)&&(!downstreamSpace(e.b,link.dx,link.dy,body+.22,c)||
       !downstreamJunctionSpace(c,e.b,link.dx,link.dy,body+.22,R)||
       !reserveVehicleCrossing(c,e.b,remain,body,R))){
      releaseJunction(c,junctionId(node));
      c.waitReason='junction';return Math.max(0,line);
    }
    if(far&&!claimJunction(c,far.target,far.reach+body+.22,far.sweep)){
      releaseJunction(c,junctionId(node));
      c.waitReason='junction';return Math.max(0,line);
    }
    // Keep an unplanned turn consistent with the movement we reserved.
    if(preview){
      c.goal=preview.goal;c.trip=preview.trip;c.routeMisses=preview.routeMisses;
      c.routeEdges=[link,exit];
    }
    if(far){
      if(far.plan){
        const {goal,trip,routeMisses,retryRouteAt,choice}=far.plan;
        Object.assign(c,{goal,trip,routeMisses,retryRouteAt,choice});
      }
      if(!c.routeEdges[2])c.routeEdges.push(far.turn);
    }
    return room;
  }
  function vehicleMovement(actor,node,event){
    const rev=world?.roadRevision;
    if(rev!==carSweepRevision||world!==carSweepWorld||junctionRevision!==carSweepTopology){
      carSweepCache=new WeakMap();busSweepCache=new WeakMap();sweepEntries=new Map();carSweepRevision=rev;carSweepWorld=world;carSweepTopology=junctionRevision;
    }
    const dim=VehicleGeometry.size(actor.kind),body=Math.hypot(dim.l,dim.w);
    // Every possible oriented footprint fits in a disc of radius body around
    // its pose. The pose lies within the maximum lane/join offset of the
    // source centerline, even when clearance fallback switches abruptly.
    if(actor.e&&actor.next){
      const a=actor.e,b=actor.next;
      if(!a.a||!a.b||!b.a||!b.b||!Number.isFinite(a.len)||!Number.isFinite(b.len))return null;
      let cache=carSweepCache.get(a);if(!cache){cache=new Map();carSweepCache.set(a,cache);}
      // A truck already beyond the Vitosha stop line cannot travel
      // backwards into the upstream queue. Keep a separate cached
      // envelope for that shorter remaining approach.
      const advanced=a.sourceWayId==='23129354'&&a.len-actor.s<=.55;
      const key=[advanced,b.uid,actor.kind,actor.lane,actor.off,actor.prev?.uid,actor.prevOff,actor.parking?.bay?.offset].join(':');
      if(cache.has(key))return sweepCacheGet(cache,key);
      const off=laneOffset(b,actor.lane,actor.kind).off;
      const shift=Math.max(.36,Math.abs(actor.off||0),Math.abs(actor.prevOff||0),Math.abs(off),Math.abs(actor.parking?.bay?.offset||0));
      const p=(e,s)=>({x:e.a.x+e.dx*s,y:e.a.y+e.dy*s});
      const extent=botevTrailerTurn(a,b,actor.kind)?BOTEV_TRAILER_SPAN:.55;
      const curve=actor.parking?null:shortTurn(a,b,actor.off,off,actor.kind);
      const approach=advanced ? .55 : Math.max(extent,entryStopLine(a,b,dim.l)+.05);
      const departure=pragaExit(b)?PRAGA_CLEAR:Math.max(extent,curve?.exit||0);
      const segments=[[p(a,Math.max(0,a.len-approach)),p(a,a.len)],[p(b,0),p(b,Math.min(departure,b.len))]];
      const movement={radius:body+shift+.005,segments};
      // Each side of a turn has its own lane and blend. A short link
      // can include a second blend. Bound it if its neighbour is known,
      // otherwise retain the full disc.
      if(!actor.parking&&Number.isFinite(actor.off)){
        const j=laneJoin(a,actor.off,b,off);
        const delta=Math.abs(Math.atan2(a.dx*b.dy-a.dy*b.dx,a.dx*b.dx+a.dy*b.dy))/2;
        // Each quadratic half leaves its lane monotonically up to the
        // shared midpoint. Unequal tangent lengths can rotate the body
        // beyond half the turn angle there, so reserve its diagonal.
        const span=offsetTurnSpan(a,b,actor.off,off,actor.kind);
        const bend=span&&offsetBend(a,actor.off,b,off,0,span,actor.kind);
        // Wide inside turns still occupy the crossing until the
        // vehicle has straightened along its receiving lane.
        if(curve?.exit>.55){
          movement.turnExit=curve.exit;
          movement.railExtension=curve.exit-.22;
        }
        if(curve)movement.radius=Math.max(movement.radius,body+curve.radius+.005);
        movement.strips=segments.map(([p,q],i)=>{
          const e=i?b:a,extent=i ? departure : approach;
          let far=null,extraAngle=0,adjacent=null;
          if(e.len<extent+Math.max(.12,dim.l*1.25)){
            // On the Pirotska crossover the second blend starts
            // inside this claim. Bound every outgoing lane join and
            // use the body diagonal for arbitrary intermediate yaw.
            if(i&&(e.sourceWayId==='672924362'||e.sourceWayId==='267646678')&&e.b.out.length){
              const lane=laneOffset(e,actor.lane,actor.kind);
              const joins=e.b.out.map(next=>laneJoin(e,off,next,laneOffset(next,lane.idx,actor.kind).off));
              joins.push(j,{x:-e.dy*off,y:e.dx*off},{x:0,y:0});
              const side=joins.map(v=>v.y*e.dx-v.x*e.dy);
              const along=joins.map(v=>v.x*e.dx+v.y*e.dy);
              const lo=Math.min(...side),hi=Math.max(...side),mid=(lo+hi)/2;
              const min=Math.min(...along),max=Math.max(...along),centre=(min+max)/2;
              // Keep the full road reservation across the next junction.
              const envelope={x:(p.x+q.x)/2-e.dy*mid+e.dx*centre,y:(p.y+q.y)/2+e.dx*mid+e.dy*centre,
                ang:Math.atan2(e.dy,e.dx),halfLength:e.len/2+body+(max-min)/2,
                halfWidth:(hi-lo)/2+body,pad:.005};
              if(e.sourceWayId==='267646678')movement.turnbackExit=envelope;
              else movement.railExit=envelope;
              return null;
            }
            if(i&&e.b.out.length!==1)return null;
            const next=i?e.b.out[0]:actor.prev;
            if(!next||(!i&&!Number.isFinite(actor.prevOff)))return null;
            const lane=laneOffset(e,actor.lane,actor.kind);
            const target=i?laneOffset(next,lane.idx,actor.kind).off:actor.prevOff;
            adjacent=i?shortTurn(e,next,off,target,actor.kind):shortTurn(next,e,target,actor.off,actor.kind);
            if(adjacent)movement.radius=Math.max(movement.radius,body+adjacent.radius+.005);
            far=i?laneJoin(e,off,next,target):
              laneJoin(next,actor.prevOff,e,actor.off);
            extraAngle=Math.abs(Math.atan2(e.dx*next.dy-e.dy*next.dx,e.dx*next.dx+e.dy*next.dy))/2;
          }
          const side=-j.x*e.dy+j.y*e.dx,lane=i?off:actor.off;
          const farSide=far?-far.x*e.dy+far.y*e.dx:0;
          const lateral=bend?(bend.y-node.y)*e.dx-(bend.x-node.x)*e.dy:0;
          const lo=Math.min(0,lane,side,farSide,lateral),hi=Math.max(0,lane,side,farSide,lateral),mid=(lo+hi)/2;
          const along=j.x*e.dx+j.y*e.dy,farAlong=far?far.x*e.dx+far.y*e.dy:0;
          const min=Math.min(0,along,farAlong),max=Math.max(0,along,farAlong),centre=(min+max)/2;
          const strip={x:(p.x+q.x)/2-e.dy*mid+e.dx*centre,y:(p.y+q.y)/2+e.dx*mid+e.dy*centre,
            ang:Math.atan2(e.dy,e.dx),halfLength:Math.min(extent,e.len)/2+body+(max-min)/2,
            halfWidth:(hi-lo)/2+(bend?body:dim.w+dim.l*Math.sin(Math.max(delta,extraAngle))),pad:.005};
          // A cubic can swing beyond the old miter or rotate further
          // than half the turn. Include its measured corner extrema.
          for(const bound of [curve?.bounds[i],adjacent?.bounds[1-i]])if(bound){
            strip.halfWidth=Math.max(strip.halfWidth,mid-bound.left,bound.right-mid);
            strip.halfLength=Math.max(strip.halfLength,Math.min(extent,e.len)/2+body+Math.abs(centre)+bound.along);
          }
          return strip;
        });
      }
      // Stamboliyski at the western boundary. TM24 turns back beside
      // the short merge. Use the same rail envelope at both nodes so
      // the second claim cannot block the car holding the tram back.
      // The approach axis bounds both lanes through the boundary exit.
      if(a.sourceWayId==='1198097538'&&b.sourceWayId==='1198097536'||
         a.sourceWayId==='1198097536'&&b.sourceWayId==='658247783'){
        const first=a.sourceWayId==='1198097538',link=first?b:a;
        const approachEdge=first?a:link.a.incoming.find(q=>q.sourceWayId==='1198097538');
        if(approachEdge){
          movement.railTurn=true;
          movement.railSweep={x:link.a.x,y:link.a.y,ang:Math.atan2(approachEdge.dy,approachEdge.dx),
            halfLength:body+Math.max(.55,entryStopLine(approachEdge,link,body)),halfWidth:dim.w+.28,pad:.085};
        }
      }
      if(stefanoSignal(a.b))movement.railTurn=true;
      // This short southbound turn can admit a car before TM22 arrives.
      // Keep the existing reservation AND the actual fitted car sweep,
      // including its .06 clearance, so a held cab cannot pin its owner.
      if(a.sourceWayId==='671108369'&&b.sourceWayId==='1209298976'&&!actor.parking){
        const start=Math.max(0,a.len-approach),span=a.len-start+b.len;
        const staged={...actor,s:start},n=Math.max(1,Math.ceil(span/.02));
        movement.railExtraPoses=[];
        const append=p=>movement.railExtraPoses.push({...p,halfLength:dim.l,halfWidth:dim.w,pad:.08});
        for(let i=0;i<=n;i++)append(carStepPose(staged,span*i/n));
        // The non-junction link feeds one southbound lane. The rear can
        // still occupy the westbound cab sweep after crossing that link.
        const receive=b.b.out.find(e=>e.sourceWayId==='19790454');
        if(receive){
          const lane=laneOffset(b,actor.lane,actor.kind),out=laneOffset(receive,lane.idx,actor.kind);
          const extension=Math.min(.55,receive.len);
          for(let i=0,n=Math.ceil(b.len/.02);i<=n;i++)
            append(place({kind:actor.kind,e:b,next:receive,prev:a,prevOff:actor.off,lane:lane.idx,off:lane.off,s:b.len*i/n}));
          for(let i=0,n=Math.max(1,Math.ceil(extension/.02));i<=n;i++)
            append(place({kind:actor.kind,e:receive,prev:b,prevOff:lane.off,lane:out.idx,off:out.off,s:extension*i/n}));
          movement.railExtension=Math.max(movement.railExtension||0,b.len+extension-dim.l-.22);
        }
      }
      if(dunavEntry(a,b)||a.sourceWayId==='951270561'&&b.sourceWayId==='951270565'){
        const link=dunavEntry(a,b)?b:a;
        movement.railTurn=true;
        movement.railSweep={x:link.a.x,y:link.a.y,ang:Math.atan2(link.dy,link.dx),
          halfLength:body+.65,halfWidth:dim.w+.08,pad:.085};
      }
      // The terminal exit crosses the tracks twice before reaching
      // the long straight. Include both short links and the first
      // part of the straight in the cached admission check.
      if(a.sourceWayId==='1510873262'&&a.sourceSegment===0&&b.sourceWayId==='1510873262'){
        const bend=b.b.out[0],straight=bend?.b.out[0];
        if(bend?.sourceWayId==='15090648'&&straight?.sourceWayId==='43699758'){
          movement.terminalSweep=[];
          let prev=a,prevOff=actor.off,lane=actor.lane;
          for(const [e,next,end] of [[a,b,a.len],[b,bend,b.len],[bend,straight,bend.len],[straight,null,.65]]){
            const l=laneOffset(e,lane,actor.kind);
            const n=Math.ceil(end/.04);
            for(let k=0;k<=n;k++){
              const p=place({kind:actor.kind,e,next,prev:e===a?actor.prev:prev,prevOff:e===a?actor.prevOff:prevOff,
                off:e===a?actor.off:l.off,lane:l.idx,s:end*k/n});
              movement.terminalSweep.push({x:p.x,y:p.y,ang:p.ang,halfLength:dim.l,halfWidth:dim.w,pad:.10});
            }
            prev=e;prevOff=l.off;lane=l.idx;
          }
          movement.terminalReach=b.len+bend.len+.65;
        }
      }
      // The short northbound link on Botev ends inside the westbound
      // tram crossing. Hold an approaching tram outside the driver's
      // own clearance margin until the rear leaves the signal.
      if(a.sourceWayId==='904431778'&&b.sourceWayId==='287247457'){
        movement.railTurn=true;
        const x=a.b.x-a.dy*actor.off,y=a.b.y+a.dx*actor.off;
        movement.railSweep={x,y,ang:Math.atan2(a.dy,a.dx),halfLength:body+.55,halfWidth:dim.w+.04,pad:.085};
      }
      if(pragaExit(b)){
        movement.railTurn=true;
        movement.railExtension=departure-dim.l-.22;
      }
      movement.railApproach=!!(a.b.signal&&typeof RailGeometry!=='undefined'&&railSetback(a));
      return sweepCacheSet(cache,key,movement);
    }
    if(actor.r&&event){
      let cache=busSweepCache.get(event);if(!cache){cache=new Map();busSweepCache.set(event,cache);}
      if(cache.has(actor.kind))return sweepCacheGet(cache,actor.kind);
      const setback=event.sig&&event.setback>=.38&&typeof RailGeometry!=='undefined'?
        Math.max(event.setback,railSetback(event)):event.setback||0;
      const path=actor.r,low=Math.max(0,event.s-Math.max(.55,dim.l+setback)),points=[];
      const release=Math.min(path.len,event.s+dim.l+.22);
      let high=release;
      // San Stefano has a passenger stop just inside the approach.
      // Protect the crossing through dwell and until the rear clears.
      const stefanoTurn=stefanoSignal(node)&&event.dy>.98;
      // At Praga both the westbound turn and the southeast return run
      // along the second rail. Protect the rear through the whole bend.
      const pragaTurn=node.x===2.1&&node.y===63.72&&event.sig&&
        (event.dx<-.95||event.dy>.98||event.dx>.65&&Math.abs(event.dy)>.6);
      if((path.networkReturn&&event.sig&&setback>.6||pragaTurn||stefanoTurn)&&typeof RailGeometry!=='undefined'){
        const limit=Math.min(path.len,release+5*dim.l);
        for(let s=release;s<=limit;s+=.05){
          const p=placeBus({...actor,s,bay:0}),rail=RailGeometry.nearest(p.x,p.y);
          if(!rail||rail.d>dim.w+VehicleGeometry.size('tram').w+.06+
            dim.l*Math.abs(p.ux*rail.uy-p.uy*rail.ux)){
            high=s;break;
          }
        }
      }
      const offsets=busLaneOffsets(path);
      // Full kerb travel only occurs next to a platform. Keep remote
      // junctions clear of the extra width reserved for docking.
      let lateral=path.stops?.some(st=>st.s>=low-.75&&st.s<=high+.75)?bayLimit(dim):BAY;
      for(let i=1;i<path.pts.length;i++){
        const start=path.cum[i-1],end=path.cum[i];if(end<low||start>high||end<=start)continue;
        if(offsets)lateral=Math.max(lateral,offsets[i-1],offsets[i]);
        const a=path.pts[i-1],b=path.pts[i],point=s=>{const t=(s-start)/(end-start);return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t};};
        const p=point(Math.max(start,low)),q=point(Math.min(end,high));points.push([p,q]);
      }
      // Include the outbound leg until the rear has cleared the box.
      if(path.throughReturn&&event.s+dim.l+.22>path.len){
        const back=path.returnPath,until=event.s+dim.l+.22-path.len;
        for(let i=1;i<back.pts.length&&back.cum[i-1]<until;i++){
          const [x,y]=back.pts[i-1],[u,v]=back.pts[i];
          const t=Math.min(1,(until-back.cum[i-1])/(back.cum[i]-back.cum[i-1]));
          points.push([{x,y},{x:x+(u-x)*t,y:y+(v-y)*t}]);
        }
        lateral=Math.max(lateral,MAX_BUS_SHIFT);
      }
      if(!points.length)return null;
      // Distance to a convex segment is convex, so the largest deviation of
      // each linear route piece occurs at an endpoint. One padded chord thus
      // encloses every bend while keeping cache entry size bounded.
      const chord=[points[0][0],points.at(-1)[1]];
      let bend=0;for(const seg of points)for(const p of seg)bend=Math.max(bend,segmentDistance([p,p],chord));
      // A left-hand approach cannot use the right-only coach rectangle.
      const stop=pragaApproaches.get(path);
      const left=stop!=null&&high>stop-PRAGA_IN&&low<stop+PRAGA_OUT;
      const width=Math.max(left?PRAGA_OFFSET:0,LANE*.5+lateral);
      const movement={radius:body+width+bend+.005,segments:[chord]};
      // At the Levski terminal the returning coach still spans the
      // TM58 crossing during layover and the change of direction.
      if(path.networkReturn&&!path.throughReturn&&event.sig&&event.s+dim.l+.22>path.len&&
         node.x===50.97&&node.y===70.1){
          movement.railTurn=true;
          // The departing coach still intersects the padded TM58
          // sweep at .58 tiles. Measure release from the new path.
          movement.returnClearance=dim.l+.28;
        }
      // A stopped tram beside a crossing can lie within the broad turning
      // radius while clearing every possible coach pose. Bound the axle
      // chord between successive axle/vertex crossings. The chord varies
      // linearly there, so endpoint directions bound every intermediate
      // heading in a forward cone. Include raw road fallback tangents.
      // placeBus blends the terminal heading for at most a quarter
      // tile. Beyond that point it uses the raw tangent on the joining
      // segment, which is already included in the bound below.
      const entryJoin=path.entryAngle!=null&&low<=Math.min(.25,path.cum[1]);
      const exitJoin=path.exitAngle!=null&&high>=Math.max(path.len-.25,path.cum.at(-2));
      if(!left&&!path.turnAngles&&!entryJoin&&!exitJoin){
        const [a,b]=chord,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
        const axle=dim.l*.62;
        let angle=0;
        function include(x,y){
          angle=Math.max(angle,Math.atan2(Math.abs(dx*y-dy*x),dx*x+dy*y));
        }
        function sample(s,i){
          if(s<low||s>high||s<axle||s>path.len-axle)return;
          const front=busAxle(path,i,s+axle),rear=busAxle(path,i,s-axle);
          include(front[0]-rear[0],front[1]-rear[1]);
        }
        sample(Math.max(low,axle),0);
        sample(Math.min(high,path.len-axle),0);
        for(let i=1;i<path.pts.length;i++){
          if(path.cum[i]<low-axle||path.cum[i-1]>high+axle)continue;
          if(path.cum[i]>=low&&path.cum[i-1]<=high){
            const p=path.pts[i-1],q=path.pts[i];
            include(q[0]-p[0],q[1]-p[1]);
          }
          sample(path.cum[i]-axle,i-1);
          sample(path.cum[i]+axle,i-1);
        }
        if(len>.01&&angle<.35){
          const sin=Math.sin(angle);
          movement.coach={x:(a.x+b.x-dy*width/len)/2,y:(a.y+b.y+dx*width/len)/2,
            ang:Math.atan2(dy,dx),halfLength:len/2+dim.l+(width+dim.w)*sin,
            halfWidth:width/2+dim.w+dim.l*sin,pad:bend+.005};
          // The axle bound covers this path only. Keep the broad test
          // when a return leg or extended rail approach is involved.
          if(path.entryAngle==null&&path.exitAngle==null&&high<path.len&&(!event.sig||typeof RailGeometry==='undefined'||Math.max(event.setback||0,railSetback(event))+dim.l<=.55)){
            movement.coachSweep=movement.coach;
            // The rectangle already fits straight approaches. Only
            // retain the route pieces when the bend adds padding.
            if(bend>.01)movement.coachPath={points,angle,width,dim};
          }
        }
      }
      // Protect transverse turns and merges onto the outgoing track.
      // Shared-track priority continues only for trams behind the bus.
      // A tram can arrive after admission while the trolleybus is
      // still between tracks. Keep its crossing protected to release.
      if(event.sig&&(setback>.6||event.doubleTrack||pragaTurn)&&typeof RailGeometry!=='undefined'&&
         (stefanoTurn||!path.stops?.some(st=>st.s>=low&&st.s<=high))){
        const exit=placeBus({...actor,s:release,bay:0}),rail=RailGeometry.nearest(exit.x,exit.y);
        movement.railMerge=rail&&rail.d<=dim.w&&Math.abs(exit.ux*rail.ux+exit.uy*rail.uy)>.9;
        // An oblique crossing can run alongside the opposing rail
        // before clearing it. Include the rear overhang at release.
        movement.railExtension=high-release;
        movement.railTurn=stefanoTurn||event.dondukov||high>release||movement.railMerge||
          rail&&Math.abs(exit.ux*rail.ux+exit.uy*rail.uy)<.75;
      }
      // Both approaches to the Botev rail fan have straight coach sweeps.
      // Reserve those rectangles instead of blocking the parallel track.
      const positano=node.x===6.05&&(node.y===31.43||node.y===31.65)&&event.dy>.98;
      if(positano&&movement.coach)movement.parallelSweep={...movement.coach,pad:movement.coach.pad+.075};
      if(movement.coach&&(event.splitEntry||event.splitLight||isBotevBox(node)&&event.dy>.98||
         event.botevEntry||node.x===6.43&&node.y===40.14&&event.dy<-.98)){
        movement.railSweep={...movement.coach,pad:movement.coach.pad+.075};
        movement.railTurn=true;
      }
      // The exit bends away from the platform. Bound the rotating
      // coach along its actual lane rather than the whole junction disc.
      // Lines 94 and 200 also turn here, but their clipped paths have
      // no return connector. Cover the approach across both tracks.
      const clippedExit=!path.returnPath&&event.dy<0&&path.len-event.s<1.5;
      const terminalEntry=(path.terminalBend||clippedExit)&&event.sig&&node.x===50.97&&node.y===70.1;
      const terminalExit=event.sig&&node.x===51.15&&node.y===69.28&&event.dx<-.8;
      // The southwest approach begins at an extended stop line
      // before the signal. Protect its full turn from that line.
      const terminalApproach=node.x===51.57&&node.y===69.13&&!event.sig&&
        event.dx<-.6&&event.dy>0;
      movement.terminalApproach=terminalApproach;
      movement.clippedTerminalEntry=!!(terminalEntry&&clippedExit);
      const terminalCorner=path.terminalBend&&Math.abs(event.s-path.terminalBend.s)<1e-6;
      // Northbound N4 stays in the outer lane beside the Botev tracks.
      // The centreline envelope includes both tracks, so test the
      // actual coach footprint from the stop line to rear clearance.
      // Southbound Krakra crosses the curved rail at the near vertex,
      // then runs beside the opposing tram past the projected signal.
      const krakra=event.krakra;
      const parallelBotev=node.x===6.12&&node.y===42.5&&event.dy<-.98;
      // The UASG queue ends beside the approach. Reserve the actual
      // coach path so a tram outside it can wait without blocking green.
      const southwest=node.x===56.87&&node.y===76.4&&event.dx<-.7&&event.dy>.6;
      const northeast=node.x===58.52&&node.y===78.25&&event.dx>.7&&event.dy<-.4;
      if((southwest||northeast||krakra||parallelBotev||terminalEntry||terminalApproach||terminalCorner||terminalExit||pragaTurn||
          node.x===51.57&&node.y===69.13&&!event.sig&&event.dy<0)&&
         !path.stops?.some(st=>st.s>=low-.75&&st.s<=high+.75)){
        movement.railTurn=true;
        movement.railPoses=[];
        const start=terminalEntry?Math.max(0,event.s-dim.l-Math.max(.045,setback,railSetback(event))):(southwest||northeast||krakra||pragaTurn||terminalApproach)?low:Math.max(low,event.s-dim.l-.045);
        let end=path.terminalBend&&path.throughReturn?Math.max(high,event.s+dim.l+.22):high;
        // The rear of 604 still crosses the near rail at the normal
        // release point. Retain the sampled sweep until the tail clears.
        if(southwest||northeast){
          end=Math.max(end,Math.min(path.len,event.s+.95));
          movement.railExtension=end-release;
        }
        if(krakra){
          end=Math.min(path.len,event.s+2.2);
          movement.railExtension=end-release;
        }
        const coachAt=s=>placeBus(s>path.len&&path.throughReturn?
          {...actor,r:path.returnPath,s:s-path.len,bay:0}:{...actor,s,bay:0});
        // The second rail lies beyond the ordinary junction exit.
        // Follow the rear across the route join until both tracks clear.
        if(terminalExit&&typeof RailGeometry!=='undefined'){
          const limit=Math.min(path.len+(path.throughReturn?path.returnPath.len:0),event.s+2);
          while(end<limit){
            const p=coachAt(end),rail=RailGeometry.nearest(p.x,p.y);
            if(!rail||rail.d>dim.w+VehicleGeometry.size('tram').w+.09+
               dim.l*Math.abs(p.ux*rail.uy-p.uy*rail.ux))break;
            end=Math.min(limit,end+.025);
          }
          movement.railExtension=Math.max(0,end-event.s-dim.l-.22);
        }
        const count=Math.max(1,Math.ceil((end-start)/.025));
        for(let i=0;i<=count;i++){
          const s=start+(end-start)*i/count;
          const p=coachAt(s);
          movement.railPoses.push({x:p.x,y:p.y,ang:p.ang,halfLength:dim.l,halfWidth:dim.w,pad:.09});
        }
      }
      // The three eastern junctions have overlapping centreline
      // envelopes. Use the same sampled footprint as the Opera turn
      // so a bus waiting on the feeder leaves the through lane clear.
      const eastern=node.x===79.55&&node.y===59.56||node.x===78.2&&node.y===58.25||
        node.x===79.12&&node.y===57.81;
      const opera=operaTurns.has(path)&&Math.abs(operaTurns.get(path).s-event.s)<.01;
      if((eastern||opera)&&!path.stops.some(st=>st.s>=low-.75&&st.s<=high+.75)){
        const n=Math.max(1,Math.ceil((high-low)/.025));
        movement.strips=[];movement.segments=[];movement.railTurn=opera||movement.railTurn;
        for(let i=0;i<=n;i++){
          const p=placeBus({...actor,s:low+(high-low)*i/n,bay:0});
          movement.strips.push({x:p.x,y:p.y,ang:p.ang,halfLength:dim.l,halfWidth:dim.w,pad:.065});
          movement.segments.push([p,p]);
        }
      }
      // Dondukov is straight through the junction, but the lane offset
      // tapers. Enclose each linear piece separately so a tram on the
      // parallel approach does not block a clear crossing.
      if(event.dondukov&&movement.coach&&bend<1e-6&&offsets){
        const {dx,dy}=event;
        movement.segments=points;
        const pose=p=>placeBus({...actor,s:low+(p.x-chord[0].x)*dx+(p.y-chord[0].y)*dy,bay:0});
        movement.strips=points.map(([a,b])=>{
          const u=pose(a),v=pose(b);
          const length=Math.hypot(b.x-a.x,b.y-a.y);
          return {x:(u.x+v.x)/2,y:(u.y+v.y)/2,ang:Math.atan2(dy,dx),
            halfLength:length/2+dim.l,halfWidth:dim.w+Math.abs((v.y-u.y)*dx-(v.x-u.x)*dy)/2,pad:.075};
        });
      }
      return sweepCacheSet(cache,actor.kind,movement);
    }
    return null;
  }
  function boxesOverlap(a,ma,b,mb){
    return VehicleGeometry.clearanceOverlap(a,ma,b,mb);
  }
  function segmentHitsBox(segment,pose,vehicle,radius){
    const c=Math.cos(pose.ang),s=Math.sin(pose.ang),p=segment.map(q=>({x:(q.x-pose.x)*c+(q.y-pose.y)*s,y:-(q.x-pose.x)*s+(q.y-pose.y)*c}));
    const L=vehicle.halfLength+vehicle.pad+radius,W=vehicle.halfWidth+vehicle.pad+radius;
    let t0=0,t1=1;for(const [v,d,limit] of [[p[0].x,p[1].x-p[0].x,L],[p[0].y,p[1].y-p[0].y,W]]){
      if(Math.abs(d)<1e-12){if(Math.abs(v)>limit)return false;continue;}
      let a=(-limit-v)/d,b=(limit-v)/d;if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)return false;
    }return true;
  }
  function movementsConflict(a,b){
    if(!a||!b)return false;
    const x=movementBounds(a),y=movementBounds(b);
    if(x.x0>y.x1||x.x1<y.x0||x.y0>y.y1||x.y1<y.y0)return false;
    if(a.strips||b.strips)return a.segments.some((s,i)=>b.segments.some((t,j)=>{
      // A circular coach bound can reach a neighbouring junction
      // even when its swept lane clears every strip of the car turn.
      const p=a.strips?.[i]||a.coachSweep,q=b.strips?.[j]||b.coachSweep;
      if(p&&q)return boxesOverlap(p,p,q,q);
      if(p)return segmentHitsBox(t,p,p,b.radius);
      if(q)return segmentHitsBox(s,q,q,a.radius);
      return segmentDistance(s,t)<=a.radius+b.radius;
    }));
    if(a.poses&&b.poses)return a.poses.some(p=>b.poses.some(q=>boxesOverlap(p,a,q,b)));
    if(a.poses||b.poses){const v=a.poses?a:b,p=a.poses?b:a;return v.poses.some(q=>p.segments.some(segment=>segmentHitsBox(segment,q,v,p.radius)));}
    return a.segments.some(q=>b.segments.some(r=>segmentDistance(q,r)<=a.radius+b.radius));
  }
  // Project the whole coach path onto the departing tram's axis.
  // Projection is linear on each route segment. Bound every heading
  // within the axle cone and every offset from centreline to kerb.
  function coachFront(movement,dx,dy){
    const {points,angle,width,dim}=movement.coachPath;
    let front=-Infinity;
    for(const segment of points)for(const p of segment)front=Math.max(front,p.x*dx+p.y*dy);
    const delta=Math.atan2(dy,dx)-movement.coach.ang;
    // The projected extent is the maximum over the four corners.
    // Each corner traces an arc, with its maximum at an endpoint or
    // where the radial vector aligns with the projection axis.
    let extent=0;
    for(const x of [-dim.l,dim.l])for(const y of [-dim.w,dim.w+width]){
      const a=delta-Math.atan2(y,x);
      const turn=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
      extent=Math.max(extent,Math.hypot(x,y)*Math.cos(Math.max(0,turn-angle)));
    }
    return front+extent+.005;
  }
  function tramConflictsMovement(node,movement,R,clearSeconds=Infinity,coachActor=null){
    if(!R?.networkTrams?.length)return false;
    const tramSize=VehicleGeometry.size('tram'),reach=Math.hypot(tramSize.l,tramSize.w);
    const bounds=movement?movementBounds(movement):{x0:node.x-.8,y0:node.y-.8,x1:node.x+.8,y1:node.y+.8};
    for(const tram of R.networkTrams){
      if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y)||!Number.isFinite(tram.dx)||!Number.isFinite(tram.dy))continue;
      // A moving tram can reach a crossing after a stopped car commits
      // but before it accelerates clear. Bound the approaching front.
      // A tram at Rakovski can depart just after the signal opens.
      // Include only the travel possible after its remaining dwell.
      const rakovski=node.x===38.14&&node.y===55.04&&!coachActor;
      const dwell=tram.stopped?Math.max(0,tram.dwellRemaining||0):0;
      // A yielding tram stays behind this reservation until the rear
      // clears. Still test its current footprint and all other approaches.
      const held=tram.source==='sim'&&tram.clearanceBlocked&&
        (movement?.evlogiThrough||movement?.heldFor&&movement.heldFor===tram.yieldingTo);
      const lead=held?0:rakovski&&tram.source==='sim'&&tram.speed>0?
        Math.min(1.7,tram.speed*Math.max(0,3.5-dwell)):
        movement?.strips&&movement.railApproach&&tram.source==='sim'&&!tram.stopped&&tram.speed>0?
          Math.min(.9,tram.speed*1.75):0;
      // segmentHitsBox expands both tram axes. A rotated corner can
      // extend beyond the world-axis padding in movementBounds.
      const radius=reach+lead+(movement?.railTurn?(Math.SQRT2-1)*movement.radius:0);
      if(tram.x<bounds.x0-radius||tram.x>bounds.x1+radius||tram.y<bounds.y0-radius||tram.y>bounds.y1+radius)continue;
      const pose={x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)},shape={halfLength:tramSize.l,halfWidth:tramSize.w,pad:0};
      // A following simulated tram held behind the stop line can
      // wait for its leader to enter on green. Keep swept clearance.
      if(coachActor?.id&&tram.source==='sim'&&tram.yieldingTo===coachActor.id){
        const gap=railGaps.get(coachActor);
        if(gap?.m===movement&&!boxesOverlap(movement.coach,movement.coach,pose,{...shape,pad:.06}))continue;
        const p=placeBus(coachActor);
        if(p.ux*tram.dx+p.uy*tram.dy>.85&&
           (p.x-tram.x)*p.ux+(p.y-tram.y)*p.uy>tramSize.l+VehicleGeometry.size(coachActor.kind).l&&
           !vehicleFootprintsOverlap(coachActor.kind,p,'tram',pose,.06))continue;
      }
      // At Positano a northbound tram waiting for the switch stands
      // beside the southbound coach. Preserve full exit clearance for
      // moving, following and unverified trams.
      if(movement?.parallelSweep&&tram.source==='sim'&&tram.clearanceBlocked&&tram.dy<-.98&&tram.x>6.4&&tram.y>31&&tram.y<31.2&&
         !boxesOverlap(movement.parallelSweep,movement.parallelSweep,pose,shape))continue;
      // The trailing tram is already yielding to this car. The
      // approach strip extends back past its current rear bumper.
      if(movement?.railLeader&&tram.source==='sim'&&tram.clearanceBlocked&&tram.yieldingTo===movement.railLeader.id){
        const car=movement.railLeader,p=place(car);
        const along=(p.x-tram.x)*tram.dx+(p.y-tram.y)*tram.dy;
        // The follower is stationary and yielding. Project the entire rear
        // bumper onto its heading, including the width of a skewed car.
        const dim=VehicleGeometry.size(car.kind),angle=p.ang-Math.atan2(tram.dy,tram.dx);
        const rear=dim.l*Math.abs(Math.cos(angle))+dim.w*Math.abs(Math.sin(angle));
        if(along>tramSize.l+rear+.006&&
           car.e.dx*tram.dx+car.e.dy*tram.dy>.98&&car.next.dx*tram.dx+car.next.dy*tram.dy>0)continue;
      }
      if(lead){
        pose.x+=tram.dx*lead/2;pose.y+=tram.dy*lead/2;
        shape.halfLength+=lead/2;
      }
      const coach=movement?.coach;
      // A departing simulated tram cannot re-enter the coach sweep
      // while both bogies remain on the same straight. Even a stopped
      // tram is safe here if its rear has already passed the whole box.
      if(coach&&tram.source==='sim'&&tram.speed>0&&
         tram.straightAhead>clearSeconds*tram.speed){
        const along=(tram.x-coach.x)*tram.dx+(tram.y-coach.y)*tram.dy;
        const across=Math.abs(Math.sin(coach.ang-pose.ang));
        const extent=coach.halfLength*Math.abs(Math.cos(coach.ang-pose.ang))+coach.halfWidth*across;
        if(along>extent+coach.pad+tramSize.l+.06)continue;
        if(movement.coachPath&&tram.x*tram.dx+tram.y*tram.dy>
           coachFront(movement,tram.dx,tram.dy)+tramSize.l+.06)continue;
      }
      // At simulated platforms prefer the same padded route samples
      // used after admission. The whole-turn rectangle can include
      // a stationary tram outside every pose of a curved lane.
      if(movement?.railExtraPoses?.some(p=>boxesOverlap(p,p,pose,shape)))return true;
      const sampled=movement?.railPoses&&tram.source==='sim';
      if(!sampled&&coach&&tram.stopped&&Number.isFinite(tram.dwellRemaining)&&
         tram.dwellRemaining>=clearSeconds&&Math.abs(Math.cos(coach.ang-pose.ang))<.5){
        if(boxesOverlap(coach,coach,pose,shape))return true;
        continue;
      }
      // Live positions lack the simulated path guarantee. Keep the
      // broad exclusion on the approach and clipped terminal turns.
      if(movement?.railPoses&&(!(movement.terminalApproach||movement.clippedTerminalEntry)||tram.source==='sim')){
        if(movement.railPoses.some(p=>boxesOverlap(p,p,pose,shape)))return true;
      }else if(movement?.railSweep&&(!movement.simOnlySweep||tram.source==='sim')){
        if(boxesOverlap(movement.railSweep,movement.railSweep,pose,shape))return true;
      }else if(movement?.strips){
        if(movement.segments.some((seg,i)=>{
          const p=i===1&&movement.railExit?movement.railExit:movement.strips[i];
          return p?boxesOverlap(p,p,pose,shape):segmentHitsBox(seg,pose,shape,movement.radius);
        }))return true;
      }else if(movement?.poses){if(movement.poses.some(p=>boxesOverlap(p,movement,pose,shape)))return true;}
      else if(movement?.segments){if(movement.segments.some(seg=>segmentHitsBox(seg,pose,shape,movement.radius)))return true;}
      else if(VehicleGeometry.intersectsDisc('tram',node.x,node.y,.8,pose.x,pose.y,pose.ang))return true;
    }
    return false;
  }
  function movementBounds(m){
    if(m.bounds)return m.bounds;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const segment of m.segments)for(const p of segment){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
    for(const p of m.railExtraPoses?[...(m.railPoses||[]),...m.railExtraPoses]:(m.railPoses||[])){
      const reach=Math.hypot(p.halfLength,p.halfWidth)+p.pad;
      x0=Math.min(x0,p.x-reach+m.radius);x1=Math.max(x1,p.x+reach-m.radius);
      y0=Math.min(y0,p.y-reach+m.radius);y1=Math.max(y1,p.y+reach-m.radius);
    }
    return m.bounds={x0:x0-m.radius,y0:y0-m.radius,x1:x1+m.radius,y1:y1+m.radius};
  }
  function unknownNearMovement(node,m){
    const b=movementBounds(m),r=.8;
    if(node.x<b.x0-r||node.x>b.x1+r||node.y<b.y0-r||node.y>b.y1+r)return false;
    return m.segments.some(s=>segmentDistance(s,[node,node])<m.radius+r);
  }
  function claimCells(node,movement){
    const b=movement?movementBounds(movement):{x0:node.x-.8,y0:node.y-.8,x1:node.x+.8,y1:node.y+.8},cells=[];
    for(let x=Math.floor(b.x0);x<=Math.floor(b.x1);x++)for(let y=Math.floor(b.y0);y<=Math.floor(b.y1);y++)cells.push(x+','+y);
    return cells;
  }
  const railTurns=new Set();
  function unindexClaim(id,record){
    railTurns.delete(id);
    for(const key of record?.cells||[]){const bucket=junctionClaimBuckets.get(key);if(!bucket)continue;bucket.delete(id);if(!bucket.size)junctionClaimBuckets.delete(key);}
  }
  function indexClaim(id,record){
    if(record.movement?.railTurn&&!record.node.underground)railTurns.add(id);
    record.cells=claimCells(record.node,record.movement);
    for(const key of record.cells){let bucket=junctionClaimBuckets.get(key);if(!bucket){bucket=new Set();junctionClaimBuckets.set(key,bucket);}bucket.add(id);}
  }
  // At a terminal the bus may stop at another signal after its
  // steering blend ends. Keep exclusive ownership of the terminal,
  // but test adjacent traffic against the straight exit still occupied.
  function remainingReturn(held){
    const b=held.actor,r=held.returnPath;
    if(!r||b.r!==r||b.dir!==1||r.turnAngles||r.entryAngle==null||
       b.s<.25||held.clearAt==null)return null;
    const remaining=held.clearAt-b.distance;
    if(!(remaining>0&&b.s+remaining<r.cum[1]))return null;
    const [a,z]=r.pts,dx=(z[0]-a[0])/r.cum[1],dy=(z[1]-a[1])/r.cum[1];
    const dim=VehicleGeometry.size(b.kind),mid=b.s+remaining/2;
    const offsets=busLaneOffsets(r);
    const width=LANE*.5+Math.max(bayLimit(dim),offsets?.[0]||0,offsets?.[1]||0);
    const strip={x:a[0]+dx*mid-dy*width/2,y:a[1]+dy*mid+dx*width/2,
      ang:Math.atan2(dy,dx),halfLength:remaining/2+dim.l,halfWidth:width/2+dim.w,pad:.005};
    return {strips:[strip],segments:[[strip,strip]],radius:Math.hypot(strip.halfLength,strip.halfWidth)+.01};
  }
  // On short links a second turn can begin before rear clearance.
  // Project every possible lane join onto the line between junctions.
  // Smooth blends and road-clearance fallback stay in the convex hull
  // of these offsets and zero. The diagonal covers arbitrary rotation.
  function turnReach(c,m,x,y){
    const a=c.e,b=c.next,dim=VehicleGeometry.size(c.kind);
    const lane=laneOffset(b,c.lane,c.kind);
    const dot=p=>p.x*x+p.y*y;
    const join=dot(laneJoin(a,c.off,b,lane.off));
    const offset=(e,off)=>off*(e.dx*y-e.dy*x);
    let incoming=Math.max(0,join,offset(a,c.off)),outgoing=Math.max(0,join,offset(b,lane.off));
    if(c.prev)incoming=Math.max(incoming,dot(laneJoin(c.prev,c.prevOff,a,c.off)));
    for(const next of b.b.out)outgoing=Math.max(outgoing,dot(laneJoin(b,lane.off,next,laneOffset(next,lane.idx,c.kind).off)));
    const origin=dot(a.b);
    return Math.hypot(dim.l,dim.w)+.005+Math.max(incoming+Math.max(0,(c.s-a.len)*(a.dx*x+a.dy*y)),
      outgoing+Math.max(0,dot(m.segments[1][1])-origin));
  }
  function disjointTurns(c,node,m,other){
    const q=other.actor;
    if(c.e?.b!==node||!q.e?.b||!other.node||!c.next||!q.next||c.parking||q.parking||q.e.b.x!==other.node.x||q.e.b.y!==other.node.y||
       !Number.isFinite(c.s)||!Number.isFinite(q.s)||!m.strips||!other.movement?.strips||m.segments.length!==2||other.movement.segments.length!==2)return false;
    const x=q.e.b.x-c.e.b.x,y=q.e.b.y-c.e.b.y,d=Math.hypot(x,y);
    return d>0&&turnReach(c,m,x/d,y/d)+turnReach(q,other.movement,-x/d,-y/d)<d;
  }
  // An exiting car may be waiting at a second light. Keep the original
  // reservation, but check new cars against only the path left to cover.
  // Pedestrians and buses still get the full protected movement.
  function remainingMovement(held){
    const c=held.actor;
    if(!c.e?.a||!c.next||!Number.isFinite(c.off)||c.parking||held.clearAt===null||!held.movement||c.e.a.x!==held.node.x||c.e.a.y!==held.node.y)return held.movement;
    const remaining=held.clearAt-c.distance;
    const dim=VehicleGeometry.size(c.kind);
    const blend=Math.min(Math.max(.12,dim.l*1.25),c.e.len*.5);
    if(!(remaining>0&&c.s>=blend&&c.s+remaining<c.e.len)||c.s<(held.movement.turnExit||0))return held.movement;
    const e=c.e,mid=c.s+remaining/2;
    const t=Math.max(0,1-(e.len-c.s-remaining)/blend),weight=t*t*(3-2*t);
    // Bound the offset change and corner rotation through the final
    // blend. A half-turn changes heading by at most pi/2 at the join.
    const extra=weight*(.36+Math.abs(c.off)+Math.hypot(dim.l,dim.w)*Math.PI/2);
    const pose={x:e.a.x+e.dx*mid-e.dy*c.off/2,y:e.a.y+e.dy*mid+e.dx*c.off/2,ang:Math.atan2(e.dy,e.dx),
      halfLength:dim.l+remaining/2,halfWidth:dim.w+Math.abs(c.off)/2,pad:.005+extra};
    return {strips:[pose],segments:[[pose,pose]],radius:Math.hypot(pose.halfLength,pose.halfWidth)+2*pose.pad};
  }
  function claimJunction(actor,node,clearance=null,movement=null){
    const id=junctionId(node),held=activeJunction(id);
    if(held&&held.actor!==actor)return false;
    if(held&&(held.clearAt!==null||held.movement===movement)){held.until=clock+1.5;if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadClaimObservation(actor,id,clearance,true);return true;}
    if(!held&&(stageBlocksNewClaim(actor)||initialQueueWaiter(actor)))return false;
    if(INTERLOCK_LOCAL_RESOURCE_ENABLED&&localResourceClaimFits(actor,id,clearance,movement)===false)return false;
    if(INTERLOCK_PAIRED_ROAD_ENABLED&&!pairedRoadClaimFits(actor,id,clearance,movement))return false;
    const candidates=new Set();
    for(const key of claimCells(node,movement))for(const otherId of junctionClaimBuckets.get(key)||[])candidates.add(otherId);
    for(const otherId of candidates){
      const other=activeJunction(otherId);
      if(!other||other.actor===actor||!!node.underground!==!!other.node?.underground)continue;
      // Opposite lanes of Tsanko Tserkovski diverge toward separate
      // crossings. The default junction bounds also cover the opposite
      // approach behind the car, which has already left that crossing.
      const arm=actor.e;
      if(arm?.sourceWayId==='20210179'&&arm.twin===other.actor.e&&
         actor.next!==arm.twin&&other.actor.next!==arm&&
         id===junctionId(arm.b)&&otherId===junctionId(arm.a))continue;
      const occupied=other.movement?(actor.e?remainingMovement(other):other.movement)
        :movement&&clearance!==null&&remainingReturn(other);
      if(movement&&occupied){if(movementsConflict(movement,occupied)&&!(actor.stuck>=SIGNAL_CYCLE&&disjointTurns(actor,node,movement,other)))return false;}
      else if(other.node&&((movement&&unknownNearMovement(other.node,movement))||
        (other.movement&&unknownNearMovement(node,other.movement))||
        (!movement&&!other.movement&&Math.hypot(node.x-other.node.x,node.y-other.node.y)<.8)))return false;
    }
    const clearAt=clearance===null?null:(actor.distance||0)+clearance;
    const record={actor,node:{x:node.x,y:node.y,underground:!!node.underground},movement:movement||held?.movement||null,until:clock+1.5,clearAt,pedestrian:!!held?.pedestrian};
    if(held)unindexClaim(id,held);junctionOwners.set(id,record);indexClaim(id,record);
    (actor.junctions??=new Set()).add(id);
    if(INTERLOCK_INITIAL_QUEUE_ENABLED)initialQueueClaimReceipt(actor,id,record);
    if(INTERLOCK_LOCAL_RESOURCE_ENABLED)localResourceClaimReceipt(actor,id,record);
    if(INTERLOCK_FAN_TRAVEL_ENABLED)pairedFanClaimReceipt(actor,id,record);
    if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadClaimObservation(actor,id,clearance,false);
    return true;
  }
  function releaseJunction(actor,id=null){
    if(!actor?.junctions)return;
    for(const key of id===null?actor.junctions:[id]){
      const record=junctionOwners.get(key);if(record?.actor===actor){if(record.pedestrian)activePedestrianClaims--;unindexClaim(key,record);junctionOwners.delete(key);}
      actor.junctions.delete(key);
    }
  }
  function refreshJunctions(){
    junctionBuckets.clear();
    junctionRevision++;
    for(const n of [...nodes.values(),...interiorNodes]){
      const approaches=new Set();
      for(const e of n.incoming)if(!e.closed)approaches.add(e.a);
      for(const e of n.out)if(!e.closed)approaches.add(e.b);
      n.underground=n.incoming.length>0&&n.out.length>0&&
        n.incoming.every(e=>StreetGeometry.underground(e.road))&&n.out.every(e=>StreetGeometry.underground(e.road));
      if(n.signal)n.signal.underground=n.underground;
      n.junction=!!n.signal||approaches.size>=3||[...n.incoming,...n.out].some(e=>e.connector&&!e.closed);
      n.mergeSetback=n.junction?mergeSetback(n):0;
      if(!n.junction&&!n.throughApproaches)continue;
      const cell=Math.floor(n.x)+','+Math.floor(n.y);
      if(!junctionBuckets.has(cell))junctionBuckets.set(cell,[]);
      junctionBuckets.get(cell).push(n);
    }
  }
  function pedestrianJunction(x,y,underground=false){
    if(!nodes)build();
    const ix=Math.floor(x),iy=Math.floor(y);
    let best=null,dist=.64;
    for(let i=ix-1;i<=ix+1;i++)for(let j=iy-1;j<=iy+1;j++){
      for(const n of junctionBuckets.get(i+','+j)||[]){
        if(!!n.underground!==underground)continue;
        const d=Math.hypot(n.x-x,n.y-y);
        if(d<dist){best=n;dist=d;}
      }
    }
    return best;
  }
  // The kerb can sit outside the junction search radius or next to a
  // different, unsignalled node. Find the controller crossed by the route
  // itself and take the heading of the leg beside it. The simulated walk
  // interval follows parallel green traffic. A turn across it still has to
  // acquire a non-conflicting swept path. Timing is not sourced from OSM.
  const crossingSignals=new WeakMap();
  function crossingSignal(movement){
    const saved=crossingSignals.get(movement);
    if(saved?.revision===junctionRevision)return saved.entry;
    const b=movementBounds(movement),reach=.64;
    let entry=null,distance=reach;
    for(let i=Math.floor(b.x0-reach);i<=Math.floor(b.x1+reach);i++)
      for(let j=Math.floor(b.y0-reach);j<=Math.floor(b.y1+reach);j++){
        for(const node of junctionBuckets.get(i+','+j)||[]){
          if(!node.signal||node.underground)continue;
          for(const seg of movement.segments){
            const d=segmentDistance(seg,[node,node]);
            if(d>=distance)continue;
            const dx=seg[1].x-seg[0].x,dy=seg[1].y-seg[0].y,len=Math.hypot(dx,dy);
            if(len<1e-8)continue;
            entry={node,dx:dx/len,dy:dy/len};distance=d;
          }
        }
      }
    crossingSignals.set(movement,{revision:junctionRevision,entry});
    return entry;
  }
  function reservePedestrianCrossing(p,x,y,movement=null,R=null){
    let node=pedestrianJunction(x,y);
    if(movement?.segments?.length){
      const control=crossingSignal(movement);
      if(control){
        node=control.node;
        if(!phase(node.signal,control.dx,control.dy,R?.g?.vt??clock).green)return false;
      }
    }
    if(!node&&movement?.segments?.length){
      const a=movement.segments[0][0],b=movement.segments.at(-1)[1];
      node={x:(a.x+b.x)/2,y:(a.y+b.y)/2,virtualCrossing:true};
    }
    if(!node)return true;
    // Admission and vehicle motion use the same physical crossing envelope.
    // Query the live vehicle index before publishing the pedestrian claim, so
    // the two operations are atomic within this single simulation thread.
    if(movement){
      const bounds=movementBounds(movement),cx=(bounds.x0+bounds.x1)/2,cy=(bounds.y0+bounds.y1)/2;
      // The board's maximum road width bounds all indexed lane offsets. The
      // actor-specific check below computes the actual join/parking bound.
      const reach=Math.hypot(bounds.x1-bounds.x0,bounds.y1-bounds.y0)/2+3;
      for(const q of nearbyVehicles(cx,cy,reach)){
        const dim=VehicleGeometry.size(q.kind),r=Math.hypot(dim.l,dim.w)+vehicleOffsetAllowance(q.actor);
        if(movement.segments.some(seg=>segmentDistance(seg,[q.p,q.p])<=movement.radius+r))return false;
      }
      for(const tram of R?.networkTrams||[]){
        if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y))continue;
        const dim=VehicleGeometry.size('tram'),r=Math.hypot(dim.l,dim.w)+2*(LANE*.5+BAY);
        if(movement.segments.some(seg=>segmentDistance(seg,[tram,tram])<=movement.radius+r))return false;
      }
    }
    if(!claimJunction(p,node,null,movement))return false;
    const record=activeJunction(junctionId(node));
    if(!record)return false;
    if(!record.pedestrian){record.pedestrian=true;activePedestrianClaims++;}
    // An occupied corridor must survive a signal change and a stalled
    // pedestrian update. Only a safe exit or removal clears the body.
    if(movement)record.until=Infinity;
    p.crossingJunction=node;p.crossingMovement=movement;p.crossingSegment=0;
    return true;
  }
  // An actor found in a hazard already occupies it even if no reservation
  // survived. Publish that fact without removing any existing owner's claim.
  // This blocks new movement while the actor attempts a checked curb exit.
  function recoverPedestrianCrossing(p,movement){
    const id=p.crossingEmergencyId||('ped-recovery:'+(++emergencyClaimSerial));
    let record=activeJunction(id);
    if(!record){
      const a=movement.segments[0][0],b=movement.segments.at(-1)[1],node={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      record={actor:p,node,movement,until:Infinity,clearAt:null,pedestrian:true,emergency:true};
      junctionOwners.set(id,record);indexClaim(id,record);activePedestrianClaims++;
      (p.junctions??=new Set()).add(id);
    }else if(record.movement!==movement){
      const a=movement.segments[0][0],b=movement.segments.at(-1)[1];
      unindexClaim(id,record);record.node={x:(a.x+b.x)/2,y:(a.y+b.y)/2};record.movement=movement;indexClaim(id,record);
    }
    p.crossingEmergencyId=id;p.crossingJunction=record.node;p.crossingMovement=record.movement;p.crossingSegment=0;
    return true;
  }
  // Exact sweep of a passenger disc around a vehicle. The expanded
  // rectangle has rounded corners, just like intersectsDisc at rest.
  function passengerSweepHits(seg,kind,pose){
    const {l,w}=VehicleGeometry.size(kind),radius=.10;
    const strip=(halfLength,halfWidth)=>segmentHitsBox(seg,pose,{halfLength,halfWidth,pad:0},0);
    if(!strip(l+radius,w+radius))return false;
    if(strip(l+radius,w)||strip(l,w+radius))return true;
    const c=Math.cos(pose.ang),s=Math.sin(pose.ang);
    for(const x of [-l,l])for(const y of [-w,w]){
      const corner={x:pose.x+x*c-y*s,y:pose.y+x*s+y*c};
      if(segmentDistance(seg,[corner,corner])<=radius)return true;
    }
    return false;
  }
  function pedestrianRecoveryStepClear(p,x,y,R,ignore=null){
    // nearbyVehicles already expands by each vehicle's circumscribed radius.
    const seg=[{x:p.x,y:p.y},{x,y}],center={x:(p.x+x)/2,y:(p.y+y)/2},reach=Math.hypot(x-p.x,y-p.y)/2+.100001;
    const hits=(kind,pose)=>passengerSweepHits(seg,kind,pose);
    for(const q of nearbyVehicles(center.x,center.y,reach))if(q.actor!==ignore&&hits(q.kind,q.p))return false;
    for(const q of R?.networkTrams||[])if(!(ignore?.kind==='tram'&&q.source==='sim'&&q.id===ignore.id)&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.dx)&&Number.isFinite(q.dy)&&hits('tram',{x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)}))return false;
    return true;
  }
  function passengerPose(bus){
    return bus.kind==='tram'?Trams.passengerPose(bus):placeBus(bus);
  }
  function passengerMovingOutward(p,x,y,bus){
    const pose=passengerPose(bus),dim=VehicleGeometry.size(bus.kind),c=Math.cos(pose.ang),s=Math.sin(pose.ang);
    const signed=(x,y)=>{const dx=x-pose.x,dy=y-pose.y,a=Math.abs(dx*c+dy*s)-dim.l,b=Math.abs(-dx*s+dy*c)-dim.w;return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0);};
    const start=signed(p.x,p.y);
    if(start>=.10)return !passengerSweepHits([p,{x,y}],bus.kind,pose);
    return signed(x,y)>start+1e-9;
  }
  function reservePassengerPath(p,movement,bus,R){
    const bounds=movementBounds(movement),cx=(bounds.x0+bounds.x1)/2,cy=(bounds.y0+bounds.y1)/2;
    const reach=Math.hypot(bounds.x1-bounds.x0,bounds.y1-bounds.y0)/2+3;
    for(const q of nearbyVehicles(cx,cy,reach)){
      if(q.actor===bus)continue;
      const dim=VehicleGeometry.size(q.kind),r=Math.hypot(dim.l,dim.w)+vehicleOffsetAllowance(q.actor);
      if(movement.segments.some(seg=>segmentDistance(seg,[q.p,q.p])<=movement.radius+r))return false;
    }
    for(const tram of R?.networkTrams||[]){
      if(bus.kind==='tram'&&tram.source==='sim'&&tram.id===bus.id)continue;
      if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y))continue;
      const size=VehicleGeometry.size('tram'),r=Math.hypot(size.l,size.w)+2*(LANE*.5+BAY);
      if(movement.segments.some(seg=>segmentDistance(seg,[tram,tram])<=movement.radius+r))return false;
    }
    const node={x:cx,y:cy},seen=new Set();
    for(const key of claimCells(node,movement))for(const id of junctionClaimBuckets.get(key)||[]){
      if(seen.has(id))continue;seen.add(id);const held=activeJunction(id);
      // Passengers assigned to the same stopped bus share its boarding
      // corridor; unrelated actors still conflict with every corridor.
      if(!held||held.actor===p||held.actor===bus||held.actor.boardingVehicle===bus)continue;
      if(held.movement?movementsConflict(movement,held.movement):unknownNearMovement(held.node,movement))return false;
    }
    recoverPedestrianCrossing(p,movement);return true;
  }
  // This broad circle accounts for the complete vehicle body and lane/join
  // fallback. It deliberately holds traffic before the reserved path; it does
  // not grant permission to enter a pedestrian claim on timeout.
  function vehicleOffsetAllowance(actor){
    if(actor.r)return 2*(LANE*.5+(outerLanePaths.has(actor.r)?DONDUKOV_SHIFT:MAX_BUS_SHIFT));
    const nextOff=actor.next?laneOffset(actor.next,actor.lane,actor.kind).off:0;
    return 2*Math.max(.36,Math.abs(actor.off||0),Math.abs(actor.prevOff||0),Math.abs(nextOff),Math.abs(actor.parking?.bay?.offset||0));
  }
  function pedestrianClaimBlocksVehicle(actor,kind,pose,advance){
    if(!activePedestrianClaims)return false;
    const dim=VehicleGeometry.size(kind),r=Math.hypot(dim.l,dim.w)+vehicleOffsetAllowance(actor)+Math.max(0,advance);
    const x0=Math.floor(pose.x-r),x1=Math.floor(pose.x+r),y0=Math.floor(pose.y-r),y1=Math.floor(pose.y+r),seen=new Set();
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(const id of junctionClaimBuckets.get(x+','+y)||[]){
      if(seen.has(id))continue;seen.add(id);const held=activeJunction(id);
      if(!held?.pedestrian||!held.movement)continue;
      if(held.movement.segments.some(seg=>segmentDistance(seg,[pose,pose])<=r+held.movement.radius))return true;
    }
    return false;
  }
  function pedestrianClaimBlocksTram(pose,advance){
    return pedestrianClaimBlocksVehicle({r:true},'tram',pose,advance);
  }
  function updatePedestrianCrossing(p,onRoad){
    if(!p.crossingJunction)return;
    if((onRoad||p.boardingVehicle||p.clearanceVehicle)&&!p.gone&&(!p.boarding||p.boardingVehicle)&&p.state!=='inside'&&p.state!=='dormant'){
      const held=activeJunction(p.crossingEmergencyId||junctionId(p.crossingJunction));
      // Rebuilding the vehicle graph can clear the index under an occupied
      // crossing. Publish the pedestrian again without displacing any owner.
      if(p.crossingMovement){
        if(held?.actor!==p||!held.pedestrian)recoverPedestrianCrossing(p,p.crossingMovement);
      }else claimJunction(p,p.crossingJunction,null,p.crossingMovement);
    }else{
      releaseJunction(p);
      p.crossingJunction=null;p.crossingMovement=null;p.crossingSegment=0;p.crossingEmergencyId=null;p.emergencyExit=null;
    }
  }
  // Both Levski medians can leave the rear of a stopped vehicle on
  // Dondukov's tracks while it still owns the entry junction.
  function levskiMedian(e){
    return e?.sourceWayId==='258888366'||e?.sourceWayId==='546579788';
  }
  // A short signal link can carry the same queue as the shared
  // approach behind it. The trailer is still on the track when its
  // centre changes edges. Keep following clearance through that link.
  function sharedRailLane(e){
    return e.sourceWayId==='56806552'||e.sourceWayId==='672127631'||e.sourceWayId==='672925847'||
      e.lanes===1&&(e.sharedTrack||(!e.one&&e.len>=2));
  }
  function sharedRailLink(car){
    const e=car.e,prev=car.prev;
    return e?.one&&e.b?.signal&&e.len<.55&&prev?.one&&prev.b===e.a&&prev.lanes===e.lanes&&
      prev.dx*e.dx+prev.dy*e.dy>.98&&sharedRailLane(prev);
  }
  // The split Nansen/Levski junction cannot store a coach nose beside an
  // already claimed semi sweep. Measure the actual remaining movement; a
  // reservation continues to protect its owner until rear clearance.
  function nansenLevskiSweep(car){
    if(car.kind!=='semi'||!car.e)return null;
    const corridor=['255069197','65699525','1301038792','157725692'];
    const directions=['forward','reverse','forward','forward'];
    const index=corridor.indexOf(car.e.sourceWayId);
    if(index<0||car.e.direction!==directions[index])return null;
    const next=car.next||car.e.b.out.find(e=>e.sourceWayId===corridor[index+1]&&e.direction===directions[index+1]);
    if(index<3&&(next?.sourceWayId!==corridor[index+1]||next.direction!==directions[index+1]))return null;
    let state={...car,next},poses=[],steps=0;
    // Continue through the short shared throat to one body length beyond
    // the downstream node, where the rear clears the crossing.
    for(let j=index;j<4;j++){
      const end=j===3?Math.min(state.e.len,VehicleGeometry.size(car.kind).l+.025):state.e.len;
      const distance=end-state.s;
      if(distance<0)return null;
      const count=Math.max(1,Math.ceil(distance/.005));
      if((steps+=count)>1000)return null;
      for(let i=0;i<=count;i++)poses.push(carStepPose(state,distance*i/count));
      if(j===3)break;
      const e=state.next;
      if(!e)return null;
      const planned=state.routeEdges?.[0]===e?state.routeEdges.slice(1):null;
      const following=planned?.[0]||e.b.out.find(q=>q.sourceWayId===corridor[j+2]&&q.direction===directions[j+2]);
      if(j<2&&(following?.sourceWayId!==corridor[j+2]||following.direction!==directions[j+2]))return null;
      const lane=laneOffset(e,state.lane,car.kind);
      state={...state,e,next:following,routeEdges:planned,prev:state.e,prevOff:state.off,s:0,lane:lane.idx,off:lane.off};
    }
    return poses;
  }
  function firstSafeNansenStage(hits){
    if(!hits(.045))return 0;
    for(let i=1;i<=16;i++){const gap=.045+i*.025;if(!hits(gap))return gap;}
    // No proven safe staged position: do not advance to the ordinary line.
    return Infinity;
  }
  function nansenCoachStage(bus,event,remain,distance,body){
    if(event.sig||event.node.x!==25.9||event.node.y!==79.85||event.dy>-.2||event.dy<-.4||bus.dir!==1||
       remain<body+.045-1e-6||remain>body+.445+distance)return 0;
    const held=junctionOwners.get('253100,797800');
    const cars=new Set();
    if(held?.actor&&!held.actor.gone&&held.clearAt>(held.actor.distance||0))cars.add(held.actor);
    for(const q of nearbyVehicles(25.9,79.85,1.3,false)){
      const car=q.actor;if(car.e?.sourceWayId==='65699525'&&car.e.direction==='reverse'||car.e?.sourceWayId==='1301038792'&&car.e.direction==='forward'||car.e?.sourceWayId==='157725692'&&car.e.direction==='forward'&&car.prev?.sourceWayId==='1301038792')cars.add(car);
    }
    const sweeps=[...cars].map(car=>({car,poses:nansenLevskiSweep(car)})).filter(q=>q.poses);
    if(!sweeps.length)return 0;
    const hits=gap=>{
      const s=event.s-body-gap;
      // Preserve ordinary lane/kerb blending; bound the two endpoints
      // and the intermediate offset rather than assuming a parked coach.
      for(const bay of new Set([0,(bus.bay||0)/2,bus.bay||0])){
        const p=placeBus({...bus,s,bay});
        if(sweeps.some(({car,poses})=>poses.some(q=>vehicleFootprintsOverlap(car.kind,q,bus.kind,p,.025))))return true;
      }
      return false;
    };
    return firstSafeNansenStage(hits);
  }
  function nansenIncomingCoachBlocked(car,node){
    if(node.x!==25.31||node.y!==79.78||car.e?.sourceWayId!=='255069197'||
       car.next?.sourceWayId!=='65699525'||car.next.direction!=='reverse')return false;
    const poses=nansenLevskiSweep(car);
    if(!poses)return false;
    for(const q of nearbyVehicles(25.9,79.85,1.3,false)){
      const bus=q.actor;
      if(!bus.r?.pts||bus.retired||bus.dir!==1)continue;
      const body=VehicleGeometry.size(bus.kind).l;
      const event=busJunctionEvents(bus.r).find(e=>!e.sig&&e.node.x===25.9&&e.node.y===79.85&&e.dy<-.2&&e.dy>-.4&&
        e.s>=bus.s-body&&e.s-bus.s<=body+.6);
      if(!event)continue;
      const p=placeBus(bus);
      if(poses.some(c=>vehicleFootprintsOverlap(car.kind,c,bus.kind,p,.025)))return true;
    }
    return false;
  }
  // Preserve the exact native Botev first-junction augmentation in one
  // source-owned function. The geometry observer below uses this same rule.
  function augmentBotevEntryMovement(actor,node,movement){
    if(actor.e?.sourceWayId==='936872668'&&actor.next?.sourceWayId==='442347182'&&
       !actor.parking&&movement?.strips){
      const a=actor.e,x=node.x-a.dy*actor.off,y=node.y+a.dx*actor.off;
      const dim=VehicleGeometry.size(actor.kind);
      const railSweep={x,y,ang:Math.atan2(a.dy,a.dx),halfLength:Math.hypot(dim.l,dim.w)+.565,
        halfWidth:dim.w+.04,pad:.065};
      movement={...movement,railTurn:true,railSweep,simOnlySweep:!(actor.stuck>=6*SIGNAL_CYCLE)};
    }
    return movement;
  }
  const BOTEV_EXIT_RAIL_EXTENSION=1.15;
  function augmentBotevExitMovement(actor,node,movement,R){
    if(actor.e?.sourceWayId==='904431778'&&actor.next?.sourceWayId==='287247457'&&
       R?.networkTrams?.some(t=>t.source==='sim'&&t.clearanceBlocked&&t.dy>.8&&
         t.y<node.y&&Math.hypot(t.x-node.x,t.y-node.y)<2.5)){
      movement={...movement,railExtension:BOTEV_EXIT_RAIL_EXTENSION};
    }
    return movement;
  }
  function reserveVehicleCrossing(actor,node,remain,body,R,event=null){
    const id=junctionId(node),owner=activeJunction(id);
    if(owner?.actor===actor)return true;
    // The four-to-three Levski drop can put a trailer beside a coach
    // queued for the next light. Its rear still swings across the coach
    // lane while clearing this first box. Wait before owning the box
    // only when the actual remaining swept body meets that stationary
    // coach. Existing owners retain their ordinary clearance protection.
    if(actor.kind==='semi'&&actor.e?.sourceWayId==='280990331'&&actor.next?.sourceWayId==='43699756'&&
       actor.e.b===node&&!actor.parking){
      const span=remain+body+Math.max(node.throughMargin||0,.22);
      const count=Math.ceil(span/.01);
      for(const q of nearbyVehicles(node.x,node.y,1.8,false)){
        const bus=q.actor;
        if(bus===actor||!bus.r?.pts||bus.retired||bus.dir!==1||bus.waitReason!=='queue'||
           !(bus.blockedSeconds>0)||!bus.braking||!followsSameDirection(q.p,actor.e.dx,actor.e.dy))continue;
        if(!(count>0&&count<=256&&span<=remain+actor.next.len))return false;
        for(let i=0;i<=count;i++)if(vehicleFootprintsOverlap(actor.kind,carStepPose(actor,span*i/count),bus.kind,q.p,.025))return false;
      }
    }
    // At Gurko/Levski a coach can already be waiting on the opposite
    // receiving lane before the turning trailer requests the box. The
    // trailer sweeps its nose after its centre enters the next edge.
    // Keep that new claim out until the actual waiting body clears.
    if(actor.e?.sourceWayId==='608148980'&&actor.e.direction==='forward'&&
       actor.next?.sourceWayId==='53562670'&&actor.next.direction==='forward'&&
       actor.e.b===node&&!actor.parking){
      const span=remain+body+Math.max(node.throughMargin||0,.22),count=Math.ceil(span/.01);
      for(const q of nearbyVehicles(node.x,node.y,1.8,false)){
        const bus=q.actor,w=bus.signalQueue;
        if(!w||bus.retired||bus.dir!==1||bus.r!==w.path||!bus.waitReason||
           Math.abs(bus.s-w.s)>1e-6)continue;
        const ev=w.events[w.index];
        if(!ev?.node||junctionId(ev.node)!==id||!ev.sig||ev.dx*actor.next.dx+ev.dy*actor.next.dy>-.95)continue;
        if(!(count>0&&count<=256&&span<=remain+actor.next.len))return false;
        const p=placeBus(bus);
        for(let i=0;i<=count;i++)if(vehicleFootprintsOverlap(actor.kind,carStepPose(actor,span*i/count),bus.kind,p,.025))return false;
      }
    }
    // At Pirotska the opposite crossover waiting nose may already
    // occupy the feeder turn. Do not acquire the box until its actual
    // remaining sweep is clear; an existing owner still finishes first.
    if(actor.e?.sourceWayId==='672925846'&&actor.next?.sourceWayId==='288281160'&&
       actor.next.direction==='forward'&&!actor.parking){
      const span=remain+Math.min(actor.next.len,1.15),n=Math.max(1,Math.ceil(span/.01));
      for(const q of nearbyVehicles(node.x,node.y,2,false)){
        // The waiting body's present pose can obstruct the feeder
        // regardless of the turn selected for its later departure.
        if(q.actor===actor||q.actor.e!==actor.next.twin)continue;
        const p=place(q.actor);
        for(let i=0;i<=n;i++)if(vehicleFootprintsOverlap(actor.kind,carStepPose(actor,span*i/n),q.kind,p,.025))return false;
      }
    }
    // Han Krum: a westbound trolleybus can already be past its
    // protective line after waiting for downstream space. Do not give
    // a new northbound turn a reservation that its body cannot clear.
    if(actor.e?.sourceWayId==='690327060'&&actor.next?.sourceWayId==='111639651'&&
       actor.next.direction==='reverse'){
      const span=remain+Math.min(actor.next.len,1.15);
      const n=Math.max(1,Math.ceil(span/.01));
      for(const q of nearbyVehicles(node.x,node.y,1.3,false)){
        const bus=q.actor;
        if(!bus.r||bus.dir!==1||bus.retired||bus.kind!=='trolleybus')continue;
        const line=VehicleGeometry.size(bus.kind).l+.32;
        const ev=busJunctionEvents(bus.r).find(ev=>ev.node===node&&ev.dx<-.95&&
          ev.s-bus.s>=-line&&ev.s-bus.s<=line+1e-6);
        if(!ev)continue;
        const p=placeBus(bus);
        for(let i=0;i<=n;i++)if(vehicleFootprintsOverlap(actor.kind,carStepPose(actor,span*i/n),bus.kind,p,.015))return false;
      }
    }
    // Both left turns cross the Dondukov tracks before a second
    // signal. Neither median can store a waiting vehicle.
    const west=actor.e?.sourceWayId==='96644678'&&actor.next?.sourceWayId==='258888784';
    const east=actor.e?.sourceWayId==='673181475'&&actor.next?.sourceWayId==='1289683093';
    if((west||east)&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const link=actor.next,turn=link.b.out.find(q=>q.sourceWayId===(west?'546579788':'258888366'));
      if(turn?.b.signal&&actor.v>0&&(!actor.routeEdges?.[1]||actor.routeEdges[1]===turn)){
        const signal=turn.b.signal;
        const arrival=(remain+link.len+turn.len)/actor.v+.4;
        const progress=signalProgress(signal,turn.dx,turn.dy,(R?.g?.vt??clock)+arrival);
        const wait=progress<.4?0:(1-progress)*SIGNAL_CYCLE;
        const strip={x:(turn.a.x+turn.b.x)/2,y:(turn.a.y+turn.b.y)/2,
          ang:Math.atan2(turn.dy,turn.dx),halfLength:turn.len/2+body,halfWidth:.35,pad:.06};
        if(wait>0&&tramSweepsStrip(R,strip,arrival+wait+(body+.55)/actor.v+.4,'crossing',actor.id,true))return false;
      }
    }
    // Two successive trailers can fill the short Evlogi exit for
    // consecutive coach greens. After a missed cycle, defer new
    // trailer claims for one cycle. Existing owners can still leave.
    if(actor.kind==='semi'&&actor.e?.sourceWayId==='769446293'&&actor.next?.sourceWayId==='20275109'&&
       !actor.junctions?.size&&nearbyVehicles(node.x,node.y,1,false).some(q=>{
         const b=q.actor,w=b.signalQueue;
         if(!w||b.retired||b.dir!==1||b.r!==w.path||b.wait>0||Math.abs(b.s-w.s)>1e-6)return false;
         const event=w.events[w.index],age=clock-w.since;
         return junctionId(event.node)===id&&event.dx<-.65&&event.dy<-.65&&
           age>=SIGNAL_CYCLE&&age<2*SIGNAL_CYCLE;
       }))return false;
    // The four-to-three lane merge can fill while the coach waits
    // behind the light. Leave one cycle to drain the downstream queue.
    if(actor.next?.sourceWayId==='43699756'&&actor.e?.sourceWayId==='280990331'&&
       !actor.junctions?.size&&nearbyVehicles(node.x,node.y,1,false).some(q=>{
         const b=q.actor,w=b.signalQueue;
         if(!w||b.retired||b.wait>0||b.dir!==1||b.r!==w.path||Math.abs(b.s-w.s)>1e-6)return false;
         const waited=clock-w.since;
         // A trailer arriving after the coach can occupy both boxes
         // through another green. Give the older coach first use of
         // the next phase. Only a clear exit permits it to enter.
         const olderCoach=actor.kind==='semi'&&waited>=SIGNAL_CYCLE/2&&waited>actor.stuck;
         return w.blockedExit&&(olderCoach||waited>=SIGNAL_CYCLE)&&waited<2*SIGNAL_CYCLE&&
           junctionId(w.events[w.index].node)===id;
       }))return false;
    // The previous owner may have cleared during this same car pass.
    // Retry queued services before a later car takes the released slot.
    if(!owner&&actor.e&&skewQueue.length&&id===skewQueue[0].id){
      for(const q of skewQueue){
        if(reserveBusApproach(q.bus,q.events,q.index,q.body,R,q.time))return false;
      }
    }
    // Also cover actors already on the short connector at initialization.
    if(actor.e?.sourceWayId==='22893228'&&node.x===54.9&&node.y===24.52&&
       nearbyVehicles(node.x,node.y,1.3,!!node.underground).some(q=>q.actor!==actor&&q.actor.e?.sourceWayId==='546580466'))return false;
    const peds=R&&R.nearPeds?R.nearPeds(node.x,node.y,.5):[];
    if(!node.underground&&junctionPedestrian(node,peds,R))return false;
    // A Pencho trailer turning south sweeps the nose of a trailer
    // stopped on Vitosha. Wait on the longer approach. Moving the
    // Vitosha stop line back would strand the rear in the prior box.
    if(actor.kind==='semi'&&actor.e?.sourceWayId==='280653323'&&actor.next?.sourceWayId==='1050186713'){
      for(const q of nearbyVehicles(node.x,node.y,1,false)){
        if(q.kind!=='semi'||q.actor.e?.sourceWayId!=='23129609')continue;
        for(let i=0;i<=24;i++){
          const p=place({...actor,s:actor.s+remain*i/24});
          if(vehicleFootprintsOverlap(actor.kind,p,q.kind,q.p,.01))return false;
        }
      }
    }
    // The projected westbound coach line extends into the northbound
    // turn. Check the nose before claiming the crossing, including
    // the outgoing blend after the vehicle changes edges.
    if(actor.e?.sourceWayId==='951268898'&&actor.next?.sourceWayId==='1183712813'){
      for(const q of nearbyVehicles(node.x,node.y,1,false)){
        if(q.kind!=='bus'||!followsSameDirection(q.p,-actor.e.dx,-actor.e.dy))continue;
        const lane=laneOffset(actor.next,actor.lane,actor.kind);
        const after={...actor,e:actor.next,prev:actor.e,prevOff:actor.off,next:null,lane:lane.idx,off:lane.off};
        const count=Math.ceil((remain+.65)/.025);
        for(let i=0;i<=count;i++){
          const s=(remain+.65)*i/count-remain;
          const p=s<0?place({...actor,s:actor.e.len+s}):place({...after,s});
          if(vehicleFootprintsOverlap(actor.kind,p,q.actor.kind,q.p,.02))return false;
        }
      }
    }
    // A turn across an adjacent coach lane can swing the rear into
    // a bus waiting at the same light before the front reaches the exit.
    if(actor.e&&actor.next&&actor.e.dx*actor.next.dy-actor.e.dy*actor.next.dx>.35){
      const car=place(actor);
      for(const q of nearbyVehicles(node.x,node.y,.8)){
        if(q.kind!=='bus'&&q.kind!=='trolleybus')continue;
        if(!followsSameDirection(q.p,actor.e.dx,actor.e.dy))continue;
        const lateral=(q.p.y-car.y)*actor.e.dx-(q.p.x-car.x)*actor.e.dy;
        if(lateral<=0||lateral>.45)continue;
        for(let i=1;i<=10;i++){
          const pose=place({...actor,s:actor.s+remain*i/10});
          if(vehicleFootprintsOverlap(actor.kind,pose,q.kind,q.p,.01))return false;
        }
      }
    }
    // Do not commit the first box if the outgoing vehicle on the median
    // still needs to claim the second. Its tail occupies our exit.
    if(actor.e?.sourceWayId==='280653323'&&actor.next?.sourceWayId==='1050186713'&&
       nearbyVehicles(node.x,node.y,1,false).some(q=>q.actor.e?.sourceWayId==='280653325'&&
         q.actor.next?.sourceWayId==='23129354'&&!q.actor.junctions?.has(junctionId(q.actor.e.b))))return false;
    let movement=vehicleMovement(actor,node,event);
    if(actor.e?.sourceWayId==='43699756'&&actor.next?.sourceWayId==='1510873261'){
      // The timed sweep already checked moving trams. Use current
      // footprints for held trams instead of predicting a second departure.
      const strip=actor.pendingTerminalGap?.terminalStrip;
      if(strip)movement={...movement,railPoses:[strip],terminalApproach:true,railApproach:false,bounds:null};
    }
    // At Pirotska a westbound car can stop across the rails between
    // the two lights. While the exit is closed, allow one crossover
    // length (rounded up) for a departing tram. Keep the cached road
    // strips and the original approach check intact.
    if(movement?.railExit&&actor.next.direction==='reverse'&&
       actor.next.b.signal&&!phase(actor.next.b.signal,actor.next.dx,actor.next.dy,R?.g?.vt??clock).green){
      movement={...movement,railExit:{...movement.railExit,pad:.45}};
    }
    // Both signals can be green while a departing cab turns across
    // the far end of the Pirotska connector. Protect both approaches
    // through the time needed to accelerate and clear the second box.
    if((actor.e?.sourceWayId==='288281160'||actor.e?.sourceWayId==='672925846')&&
       actor.next?.sourceWayId==='672924362'&&
       movement?.railExit&&actor.v>0&&R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const seconds=(remain+actor.next.len+body+.22)/actor.v+.4;
      if(tramSweepsStrip(R,movement.railExit,seconds,'crossing',actor.id,true))return false;
    }
    // TM55 follows a curved queue. TM30 and TM34 cross short medians.
    // Once the tram yields, reserve only the remaining drive from the
    // stopped pose against rail traffic. Keep the full road reservation.
    // At Levski the terminal feeder bends away from TM24. Its
    // approach strip extends back onto the track behind the queue.
    const terminalThrough=actor.e?.sourceWayId==='1510873265'&&actor.e.sourceSegment===1&&
      actor.next?.sourceWayId==='524238720';
    if((sharedRailLink(actor)||levskiMedian(actor.e)||terminalThrough||actor.e?.sourceWayId==='566099550'||
        actor.e?.sourceWayId==='511717872'||actor.e?.sourceWayId==='280653325'||actor.e?.sourceWayId==='672925847')&&
       actor.next&&!actor.parking&&movement?.strips&&actor.id&&
       R?.networkTrams?.some(t=>t.source==='sim'&&t.clearanceBlocked&&t.yieldingTo===actor.id)){
      const dim=VehicleGeometry.size(actor.kind),railPoses=[];
      const lane=laneOffset(actor.next,actor.lane,actor.kind);
      const exit={kind:actor.kind,e:actor.next,prev:actor.e,prevOff:actor.off,lane:lane.idx,off:lane.off};
      for(const [car,start,end] of [[actor,actor.s,actor.e.len],[exit,0,Math.min(.55,exit.e.len)]]){
        const n=Math.max(1,Math.ceil((end-start)/.02));
        for(let i=0;i<=n;i++){
          const p=place({...car,s:start+(end-start)*i/n});
          railPoses.push({...p,halfLength:dim.l,halfWidth:dim.w,pad:.072});
        }
      }
      movement={...movement,railTurn:true,railPoses,heldFor:actor.id,bounds:null,
        terminalApproach:terminalThrough||movement.terminalApproach};
    }
    // At Pirotska a waiting westbound tram can sit behind the car
    // inside its cached approach. After two cycles protect only the
    // remaining sweep against trams, retaining full road reservations.
    if(actor.e?.sourceWayId==='288281160'&&actor.next?.sourceWayId==='267646678'&&
       actor.stuck>=2*SIGNAL_CYCLE&&!actor.parking&&movement?.turnbackExit&&movement.strips?.[0]){
      const e=actor.e,p=movement.strips[0],cut=Math.max(0,(.55-remain)/2);
      const incoming={...p,x:p.x+e.dx*cut,y:p.y+e.dy*cut,halfLength:p.halfLength-cut};
      movement={...movement,railTurn:true,railPoses:[incoming,movement.turnbackExit]};
    }
    // The two Pencho Slaveykov signals straddle the tram tracks.
    // Once a coach owns both boxes, protect the entire crossing from
    // approaching trams until the rear clears the far signal.
    if(event?.sig&&node.x===5.43&&node.y===91.96&&event.dx>.65&&event.dy>.65&&actor.r){
      const p=placeBus(actor),span=event.s-actor.s;
      const railSweep={x:p.x+p.ux*span/2,y:p.y+p.uy*span/2,ang:p.ang,
        halfLength:span/2+body,halfWidth:VehicleGeometry.size(actor.kind).w,pad:.08};
      movement={...movement,railTurn:true,railSweep};
    }
    // The shallow Botev bend stays in the outer lane alongside the
    // switch. Check the fitted corridor from the first request with
    // simulated trams. Keep the existing wider check for live fixes.
    movement=augmentBotevEntryMovement(actor,node,movement);
    // After a missed cycle, reserve the through movement against a
    // tram held at the switch. Check its current body and hold any
    // attempted advance until the car clears. Never mutate cached strips.
    if(actor.e?.sourceWayId==='280990334'&&actor.next?.sourceWayId==='280990332'&&actor.stuck>=SIGNAL_CYCLE){
      movement={...movement,railTurn:true,evlogiThrough:true,railExtension:.92};
    }
    if(actor.id&&((actor.e?.sourceWayId==='603512959'&&actor.next?.sourceWayId==='603512962')||
       (actor.e?.sourceWayId==='672925846'&&actor.next?.sourceWayId==='288281161'))&&
       R?.networkTrams?.some(t=>t.source==='sim'&&t.clearanceBlocked&&t.yieldingTo===actor.id)){
      // Share this reservation with the tram controller only while
      // the follower is held. Keep cached lane strips immutable.
      movement={...movement,railLeader:actor,railTurn:true};
    }
    // The outer lane merges back toward the through lane. A car already
    // at its line must clear before a bus can claim the shared exit.
    if(event?.dondukov&&movement?.strips){
      for(const q of nearbyVehicles(node.x,node.y,2,false)){
        if(q.actor===actor||!q.actor.e)continue;
        const dim=VehicleGeometry.size(q.kind);
        // A stopped follower behind the actual rear bumper cannot
        // obstruct the forward sweep. The cached strip includes the
        // entire approach, even parts already cleared by the coach.
        if(q.actor.e.sourceWayId==='20568936'&&followsSameDirection(q.p,event.dx,event.dy)){
          const bus=placeBus(actor);
          const along=(bus.x-q.p.x)*event.dx+(bus.y-q.p.y)*event.dy;
          if(along>Math.hypot(dim.l,dim.w)+Math.hypot(body,VehicleGeometry.size(actor.kind).w)+.015)continue;
        }
        if(movement.strips.some(p=>boxesOverlap(p,p,q.p,{halfLength:dim.l,halfWidth:dim.w,pad:0})))return false;
      }
    }
    // A scheduled platform hold must last until the rear clears the box.
    // Unknown dwell, live feeds and stops inside the box keep the broad test.
    // At Tsar Osvoboditel the coach rear still crosses the northbound
    // lane when ordinary rear clearance would release the signal.
    const skewTurn=event&&node.x===68.66&&node.y===47.38&&event.dy>.95;
    // The westbound trolleybus lane crosses the northbound turn.
    // Hold the junction until the tail clears the outer bus lane.
    const northTurn=actor.e?.sourceWayId==='672412404'&&actor.next?.sourceWayId==='459903185';
    // A southbound tram held at Botev needs to wait until the car's
    // rear clears the opposing curve beyond the next short link.
    movement=augmentBotevExitMovement(actor,node,movement,R);
    // At Veslets the 0.23-tile link ends before the opposing trailer
    // straightens. Retain the crossing through the following lane join.
    const vesletsExit=actor.e?.sourceWayId==='1189693526'&&actor.next?.sourceWayId==='1228681005';
    // The Gurko exit cuts across the outer diagonal lane after the
    // normal .22 clearance expires. Retain the claim until the rear
    // clears that lane and keep new arrivals behind its swept area.
    const gurkoExit=actor.next?.sourceWayId==='1315643035'&&actor.next.direction==='reverse';
    // The hatchback's rear just clears the merge at its red line.
    // Keep ownership up to that line so an opposing tram leaves the
    // signal exit clear, as for longer northbound vehicles.
    const botevMerge=actor.e?.sourceWayId==='630209977'&&actor.next?.sourceWayId==='904431778';
    const clearAt=remain+body+Math.max(node.throughMargin||0,botevMerge ? .25 : gurkoExit ? .44 : northTurn ? .55 : vesletsExit ? .22+actor.next.len : .22)+(movement?.railExtension||0)+(skewTurn ? .40 : 0);
    if(nansenIncomingCoachBlocked(actor,node))return false;
    const canClear=movement?.coach&&actor.v>0&&actor.dir===1&&actor.r.len>=actor.s+clearAt&&
      !actor.r.stops?.some(stop=>stop.s>actor.s&&stop.s<=actor.s+clearAt);
    const clearSeconds=canClear?clearAt/actor.v+.5:Infinity;
    if(!node.underground&&tramConflictsMovement(node,movement,R,clearSeconds,actor.r?actor:null)){
      if(event)actor.approachBlock='rail-crossing';
      return false;
    }
    const admitted=claimJunction(actor,node,clearAt,movement);
    if(admitted&&movement?.turnbackExit&&movement.railPoses)actor.turnbackUntil=clock+4*SIGNAL_CYCLE;
    return admitted;
  }
  // Advance reservations may look several edges ahead. Test the lane
  // at that future junction while excluding the real vehicle from its
  // own occupancy query. A projected approach has no current stop pose.
  function downstreamSpace(node,dx,dy,clearance,owner,actor=owner){
    // A queue beyond the Tsankov median can leave the next car
    // stranded on the diagonal tracks. Require storage for its rear
    // on the protected approach before entering the connector.
    if(actor.next?.sourceWayId==='544150315'&&actor.next.direction==='reverse'&&actor.next.a===node){
      const approach=actor.next.b.out.find(e=>e.sourceWayId==='20210186');
      if(approach){
        const length=2*VehicleGeometry.size(actor.kind).l;
        for(const q of nearbyVehicles(approach.a.x,approach.a.y,length+1,false)){
          const lead=q.actor;
          if(lead===owner)continue;
          if(lead.e===actor.next)return false;
          if(lead.e===approach&&lead.s<length+VehicleGeometry.size(q.kind).l+gapFor(actor.kind,q.kind)+.06)return false;
        }
      }
    }
    // A second queueing car can clear the nominal box while its
    // tail still occupies the through trailer sweep at the fork.
    if(actor.next?.sourceWayId==='314726789'&&actor.next.a===node){
      const lane=laneOffset(actor.next,actor.lane,actor.kind);
      for(const q of nearbyVehicles(node.x,node.y,1.5,false)){
        const lead=q.actor;
        if(lead.e===actor.next&&lead.waitReason==='signal'&&sharesStrip(actor.kind,lane.idx,lane.off,lead)&&
           lead.s<clearance+.23+gapFor(actor.kind,lead.kind))return false;
      }
    }
    // At Nansen the turn reservation overlaps the second westbound
    // connector. Its occupant needs that space to clear the queue.
    if(actor.e?.sourceWayId==='672412400'&&nearbyVehicles(node.x,node.y,1,false)
      .some(q=>q.actor!==owner&&q.actor.e?.sourceWayId==='1282586721'))return false;
    // Both inbound strips merge beside the tracks. Leave room to get
    // the rear past the curved rails before committing to this exit.
    if(pragaExit(actor.next)&&actor.next.a===node){
      const exit=actor.next,off=laneOffset(exit,actor.lane,actor.kind).off;
      for(const q of nearbyVehicles(node.x+dx,node.y+dy,1.5,false)){
        if(q.actor===owner||!followsSameDirection(q.p,dx,dy))continue;
        const x=q.p.x-node.x,y=q.p.y-node.y,along=x*dx+y*dy;
        if(along>0&&along<PRAGA_CLEAR+gapFor(actor.kind,q.kind)&&
           Math.abs(y*dx-x*dy-off)<.22)return false;
      }
    }
    // Clearance is measured to the entering vehicle's centre when its
    // rear clears the box. Leave its front half and the following gap too.
    for(const q of nearbyVehicles(node.x+dx*clearance*.5,node.y+dy*clearance*.5,clearance+.4,!!node.underground)){
      if(q.actor===owner||!followsSameDirection(q.p,dx,dy))continue;
      const x=q.p.x-node.x,y=q.p.y-node.y,along=x*dx+y*dy,cross=Math.abs(-x*dy+y*dx);
      if(along<=0||along>=clearance+gapFor(actor.kind,q.kind))continue;
      // At a one-way lane drop the centreline can intersect a stopped
      // coach even though the through lane passes beside it. Check the
      // actual blended poses all the way to rear clearance.
      if(owner===actor&&actor.stuck>=3*SIGNAL_CYCLE&&q.kind==='bus'&&node.signal&&actor.e?.one&&actor.next?.one&&actor.next.a===node&&
         actor.e.lanes>actor.next.lanes&&actor.next.lanes>=3&&actor.next.len>=clearance&&
         actor.e.dx*dx+actor.e.dy*dy>.99&&actor.e.b===node){
        const e=actor.e,out=actor.next,off=laneOffset(out,actor.lane,actor.kind).off;
        const remain=e.len-actor.s,span=remain+clearance;
        const count=Math.ceil(span/.04);
        const after={...actor,e:out,prev:e,prevOff:actor.off,next:null,off};
        const before={...actor};
        for(let i=0;i<=count;i++){
          const s=span*i/count-remain;
          const sample=s<0?before:after;
          sample.s=s<0?e.len+s:s;
          if(vehicleFootprintsOverlap(actor.kind,place(sample),q.kind,q.p,.03))return false;
        }
        continue;
      }
      if(cross<.16){
        if(owner.r)owner.approachBlockerId=q.actor.id;
        return false;
      }
      // The centreline can clear a coach while the actual exit lane
      // queues behind it. Use the same strip as the following check
      // before acquiring a reservation the leader may need to leave.
      // A queue can extend across a short, straight continuation.
      // Compare the actual exit strip, including its lateral offset.
      const exit=actor.next,leader=q.actor.e;
      // An undivided road can have just one through route even
      // when the graph also lists the reverse of the entry link.
      const continuation=exit&&leader&&exit.a===node&&(exit===leader||exit.b===leader.a&&
        !exit.b.junction&&exit.b.out.every(q=>q===leader||q===exit.twin)&&
        exit.dx*leader.dx+exit.dy*leader.dy>.99);
      if(actor.e&&exit&&(q.kind==='bus'||continuation)){
        const {off}=laneOffset(actor.next,actor.lane,actor.kind);
        const lateral=y*dx-x*dy-off;
        if(Math.abs(lateral)<VehicleGeometry.size(actor.kind).w+VehicleGeometry.size(q.kind).w+.01)return false;
      }
    }
    return true;
  }
  // Keep the exit of a junction open through any nearby junction that the
  // same vehicle must clear before its rear can leave the first one.
  function downstreamJunctionSpace(actor,node,dx,dy,clearance,R){
    for(let i=1;i<=4;i++){
      const distance=clearance*i/4;
      const next=pedestrianJunction(node.x+dx*distance,node.y+dy*distance,!!node.underground);
      if(!next||next===node)continue;
      const owner=activeJunction(junctionId(next));
      if(owner&&owner.actor!==actor)return false;
      const peds=R?.nearPeds?R.nearPeds(next.x,next.y,.5):[];
      if(!next.underground&&junctionPedestrian(next,peds,R))return false;
    }
    return true;
  }
  function junctionPedestrian(node,peds,R){
    return (peds||[]).some(p=>!p.gone&&p.state!=='inside'&&!p.boarding&&Math.hypot(p.x-node.x,p.y-node.y)<.38&&
      (p.state==='crossing'||!!(R&&R.onCarriageway&&R.onCarriageway(p.x,p.y))));
  }
  function mustStopSignal(signal,dx,dy,t,speed,distance){
    const p=phase(signal,dx,dy,t);
    if(p.red)return true;
    if(!p.amber)return false;
    const stoppingDistance=(Math.max(0,speed)**2)/1.8;
    return Math.max(0,distance) > stoppingDistance;
  }
  // Keep the two queues distinct alongside parallel tracks. Test the
  // widest road vehicle on both lanes before shifting either one.
  const SKOBELEV_THROUGH='58789674';
  // The six trolleybus alignments fan across both car lanes in the
  // covered bend. Preserve the running order on the shared ramp.
  function skobelevTunnel(e){
    return e.sourceWayId==='544840016'||e.sourceWayId==='946378367'&&e.sourceSegment<=1;
  }
  const PRAGA_CLEAR=1.10;
  const pragaExit=e=>e?.sourceWayId==='81104257'&&e.one;
  const railLaneCache=new WeakMap();
  function railLaneCandidate(e,half){
    if(!e.one||e.round||e.custom||e.lanes!==2||half<.45||e.len<.65||
       typeof RailGeometry==='undefined'||!RailGeometry.nearest)return null;
    if(railLaneCache.has(e))return railLaneCache.get(e);
    const edge=Math.min(half-VehicleGeometry.size('semi').w-.014,2.5*LANE);
    // Skobelev shares the outside lane with wider trolleybuses. Their
    // extra width is on the rail side and the bogies follow a slight bend.
    const extra=e.sourceWayId===SKOBELEV_THROUGH?
      2*(VehicleGeometry.size('bus').w-VehicleGeometry.size('semi').w)+.01:0;
    const clearance=VehicleGeometry.size('tram').w+VehicleGeometry.size('semi').w+.06+extra;
    const steps=Math.max(100,Math.ceil(e.len/.08)),theta=Math.atan2(e.dy,e.dx);
    let parallel=0,lane=null;
    for(let i=0;i<=steps;i++){
      const s=e.len*i/steps;
      const rail=RailGeometry.nearest(e.a.x+s*e.dx,e.a.y+s*e.dy);
      if(rail&&rail.d<clearance+LANE/2&&Math.abs(rail.ux*e.dx+rail.uy*e.dy)>.97)parallel++;
    }
    if(parallel>=(steps+1)*.7){
      function fits(off){
        for(let i=0;i<=steps;i++){
          const s=e.len*i/steps;
          const x=e.a.x+s*e.dx-e.dy*off,y=e.a.y+s*e.dy+e.dx*off;
          if(RailGeometry.nearest(x,y).d<clearance||
             !VehicleGeometry.roadClear('semi',x,y,theta))return false;
        }
        return true;
      }
      const separation=2*VehicleGeometry.size('semi').w+.014;
      for(let d=separation/2;d<edge+.025&&!lane;d+=.025){
        const off=Math.min(edge,d);
        if(fits(-off)&&fits(off))lane=[-off,off];
        else if(off>=separation&&fits(off-separation)&&fits(off))lane=[off-separation,off];
        else if(off>=separation&&fits(-off+separation)&&fits(-off))lane=[-off,-off+separation];
      }
    }
    railLaneCache.set(e,lane);
    return lane;
  }
  // Avoid moving a queue sideways for just one isolated segment.
  function railLane(e,half){
    const lane=railLaneCandidate(e,half);
    if(!lane)return null;
    const continues=q=>{
      if(q.dx*e.dx+q.dy*e.dy<.97)return false;
      const next=railLaneCandidate(q,StreetGeometry.width(q.road)/2);
      return next&&Math.abs(next[0]-lane[0])<LANE/2;
    };
    return e.a.incoming.some(continues)||e.b.out.some(continues)?lane:null;
  }
  // Adjacent nominal lanes may be narrower than the enlarged bodies.
  // Reserve longitudinal space whenever their lateral footprints overlap.
  // Lane arrows are not mapped. Infer the preferred side from a committed
  // turn on a tagged one-way street, without changing the route itself.
  const CHANGE_RUN=1.45,CHANGE_NOTICE=.32;
  function laneChangePose(e,s,m){
    const t=Math.max(0,Math.min(1,(s-m.start)/CHANGE_RUN));
    const delta=m.off-m.from,off=m.from+delta*t*t*(3-2*t);
    return {x:e.a.x+s*e.dx-off*e.dy,y:e.a.y+s*e.dy+off*e.dx,
      ang:Math.atan2(e.dy,e.dx)+Math.atan(delta*6*t*(1-t)/CHANGE_RUN)};
  }
  // A mapped bus turn can use both strips. Never infer a preferred
  // turning lane there from the road angle alone.
  let coachNodes=null;
  function coachJunction(node){
    if(!busRoutes)return false;
    if(coachNodes?.routes!==busRoutes||coachNodes.revision!==junctionRevision){
      const busy=new Set();
      for(const r of busRoutes)for(const path of [r,r.returnPath]){
        if(path)for(const event of busJunctionEvents(path))busy.add(junctionId(event.node));
      }
      coachNodes={routes:busRoutes,revision:junctionRevision,busy};
    }
    return coachNodes.busy.has(junctionId(node));
  }
  function prepareLaneChange(c,list,R){
    if(localResourceActor(c)||initialQueueActor(c))return; // Preserve an accepted finite lane footprint.
    const e=c.e,n=c.next;
    if(c.change||!e.one||e.round||e.custom||e.closed||e.lanes<2||e.road.l!==e.lanes||
       !n||n.closed||n.round||!n.one||n.lanes!==e.lanes||n.len<2||e.b.out.length<2||c.parking||c.junctions?.size||e.railMedian||e.railOffset||
       c.s<1||e.len-c.s<CHANGE_RUN+CHANGE_NOTICE+1.6||c.speed<.18||
       clock<(c.mergeAfter||0)||StreetGeometry.underground(e.road))return;
    const cross=e.dx*n.dy-e.dy*n.dx;
    if(Math.abs(cross)<.6||e.dx*n.dx+e.dy*n.dy<-.65)return;
    const dir=Math.sign(cross),lane=c.lane+dir;
    if(lane<0||lane>=e.lanes)return;
    c.mergeAfter=clock+.5;
    if(!legalTurn(e,n,c.kind)||coachJunction(e.b))return;
    const target=laneOffset(e,lane,c.kind),delta=target.off-c.off;
    if(target.idx!==lane||dir*delta<.09||dir*delta>.18)return;
    const start=c.s+CHANGE_NOTICE,end=start+CHANGE_RUN;
    const m={e,lane,from:c.off,off:target.off,start,end};
    // Reserve both strips. Leave a full manoeuvre ahead and room for
    // a faster follower to react and brake if the merging driver stops.
    for(const q of list){
      if(q===c||!sharesStrip(c.kind,lane,target.off,q)&&!sharesStrip(c.kind,c.lane,c.off,q))continue;
      const speed=Math.max(0,q.speed||0),ds=q.s-c.s;
      const margin=ds>=0?end-c.s+.18:speed*.65+speed*speed/.8+.12;
      if(Math.abs(ds)<gapFor(c.kind,q.kind)+margin)return;
    }
    const body=VehicleGeometry.size(c.kind);
    const mid=laneChangePose(e,(c.s+end)/2,m);
    if(nearbyVehicles(mid.x,mid.y,2.4).some(q=>q.actor.e!==e)||
       R?.nearPeds?.(mid.x,mid.y,1.8).some(p=>!p.gone&&p.state!=='inside')||
       R?.networkTrams?.some(q=>Math.hypot(q.x-mid.x,q.y-mid.y)<3))return;
    for(let i=0;i<=16;i++){
      const p=laneChangePose(e,start+CHANGE_RUN*i/16,m);
      if(!roadClear(c.kind,p.x,p.y,p.ang)||world&&!vehicleParcelClear(world,p,body,true))return;
    }
    c.change=m;
  }
  function sharesStrip(kind,lane,off,q){
    if(q.change&&(lane===q.change.lane||Math.abs(off-q.change.off)<=VehicleGeometry.size(kind).w+VehicleGeometry.size(q.kind).w+.006))return true;
    return lane===q.lane||Math.abs(off-q.off)<=VehicleGeometry.size(kind).w+VehicleGeometry.size(q.kind).w+.006;
  }
  // The arc length around a turn can overstate physical separation.
  // Inspect the current and receiving edges using the leader's latest
  // pose. Never trap a pair that already overlaps at the start of a step.
  // At a fork the incoming tangent can point straight at a queued
  // vehicle even after a committed driver has started turning away.
  // Check the remaining bend and the exit until the rear clears.
  function clearsDivergingQueue(c,leader,remain,body){
    const e=c.e,out=c.next;
    if(!out||leader.actor.e.a!==e.b||remain>=turnBlend(e,c.kind)||
       !c.junctions?.has(junctionId(e.b))||e.dx*out.dx+e.dy*out.dy>=.5||
       out.len<body+.2+turnBlend(out,c.kind))return false;
    const lane=laneOffset(out,c.lane,c.kind);
    const exit={kind:c.kind,e:out,prev:e,prevOff:c.off,lane:lane.idx,off:lane.off};
    const span=remain+body+.2,steps=Math.ceil(span/.01);
    for(let i=0;i<=steps;i++){
      const d=span*i/steps-remain;
      const p=place(d<0?{...c,s:e.len+d}:{...exit,s:d});
      if(vehicleFootprintsOverlap(c.kind,p,leader.kind,leader.p,.02))return false;
    }
    return true;
  }
  function rearBlocksTurn(c,pose,advance,leaders){
    let projected;
    const remain=c.e.len-c.s;
    for(const leader of leaders){
      if(leader===c)continue;
      if(leader.e===c.e){
        if(leader.s<c.s||leader.s-c.s>1.1)continue;
      }else if(leader.s>1.1-remain)continue;
      const rear=place(leader);
      if((rear.x-pose.x)*Math.cos(pose.ang)+(rear.y-pose.y)*Math.sin(pose.ang)<=0)continue;
      projected??=place({...c,s:Math.min(c.e.len,c.s+advance)});
      if(vehicleFootprintsOverlap(c.kind,projected,leader.kind,rear,.012)&&
         !vehicleFootprintsOverlap(c.kind,pose,leader.kind,rear,.012))return true;
    }
    return false;
  }
  function turnBlend(e,kind){
    return Math.min(Math.max(.12,VehicleGeometry.size(kind).l*1.25),e.len*.5);
  }
  function returnGap(c,q,edge){
    const dim=VehicleGeometry.size(q.kind);
    return turnBlend(edge,q.kind)+VehicleGeometry.size(c.kind).l+Math.hypot(dim.l,dim.w)+GAP;
  }
  // Centreline distance overstates separation around the inside of
  // a bend. Project both lane offsets onto the bisector and bound the
  // rotating bodies by their corner radii. Limit this to uninterrupted
  // carriageways, where the following lane continues through the join.
  function bendGap(c,q){
    const a=c.e,b=c.next,gap=gapFor(c.kind,q.kind);
    // Arc distance via a dead end counts the same stretch twice.
    // Keep the nose behind the returning body's swept corner until
    // the leader has straightened onto the opposite strip.
    if(b&&b===a.twin&&q.prev===a){
      if(q.s<turnBlend(b,q.kind))return returnGap(c,q,b)+q.s;
    }
    // At Maria Luiza the inside follower can catch the outer
    // vehicle's swinging rear on the short Stamboliyski exit.
    // Carry the lateral separation until it leaves the bend.
    if(a.sourceWayId==='511717872'&&b?.sourceWayId==='505244612'&&
       q.prev===a&&q.lane>c.lane)return gap+(q.lane-c.lane)*LANE;
    if(!b||a.b.junction||a.b.signal||a.b.out.length!==1||a.lanes<2||
       a.sourceWayId!==b.sourceWayId||a.lanes!==b.lanes)return gap;
    const dot=a.dx*b.dx+a.dy*b.dy;
    if(dot>.98||dot<.5)return gap;
    const cross=a.dx*b.dy-a.dy*b.dx;
    const loss=cross*(c.off+q.off)/(1+dot);
    if(loss<=0)return gap;
    const u=VehicleGeometry.size(c.kind),v=VehicleGeometry.size(q.kind);
    return loss+(Math.hypot(u.l,u.w)+Math.hypot(v.l,v.w)+GAP)/Math.sqrt((1+dot)/2);
  }
  // Opposing trolleybus 8 and bus 94 axle sweeps at the diagonal joins.
  const diagonalCoachWays=new Set(['280993924','53562670','53562668',
    '1207733482','1206698202','1207733481']);
  // The northbound Botev centreline follows the track even where the
  // mapped count falls to one. Keep the queue on the same outer strip
  // through the lane changes so the entry taper stays clear of the cab.
  const botevRailWays=new Set(['671908754','671908752','292558505','671908756','904431763','671908755',
    '442347179','936872652','936872654','936872655',
    '936872660','936872662','749217714',
    '317182842','408154961','448856110','904431772',
    '936872673','936872675','672354314','292556575','904431776','630209975',
    '936872668','442347182','630209977','904431778','287247457','630209981',
    '1054414078','936872670','936872672','904431770','658247780']);
  function laneOffset(e,index,kind='sedan') {
    const seed=Math.abs(Math.imul(Math.round(e.a.x*1000),31)^Math.imul(Math.round(e.a.y*1000),17)^Math.round(e.b.x*1000));
    const idx=index==null?Math.floor(hashUnit(seed)*e.lanes):Math.min(e.lanes-1,index);
    // Keep the Skobelev fork queue on the right, outside the swept
    // front corner of northbound trolleybus 9.
    if(e.sourceWayId==='690320355')return {idx,off:.105};
    // Two separate outbound carriageways converge at the southern clip.
    // Carry the inner through lane past the line 72 terminus.
    if(e.sourceWayId==='280653321')return {idx,off:-.13};
    // Keep the inner eastbound queue clear of the westbound trailer swing.
    if(e.sourceWayId==='609935109'&&idx===0)return {idx,off:.01};
    // On Ivan Asen the eastbound lane must clear a westbound van
    // stopped at the bend, including its rear corner on the straight.
    if((e.sourceWayId==='907861156'||e.sourceWayId==='769446289')&&e.direction==='reverse')
      return {idx,off:.115};
    // The opposite cab swings across the centre of Maria Luiza on
    // this bend. Carry both northbound queues outside its rear sweep.
    if(e.sourceWayId==='1198210004'||e.sourceWayId==='457343666')return {idx,off:.079+idx*.176};
    // Reserve the outer strip for westbound trolleybuses at Nansen.
    if(e.sourceWayId==='672412400')return {idx,off:(idx-1.5)*LANE-.12};
    // Keep northbound bodies clear of southbound trolleybus 9 at the signal.
    if(e.sourceWayId==='670304475'&&e.direction==='forward')return {idx,off:.17+idx*.07};
    // Carry the shared right-hand strip over the Dragan Tsankov stop
    // line so queued cars clear the opposing UASG tram overhang.
    if((e.sourceWayId==='20210186'||e.sourceWayId==='603512964')&&e.direction==='reverse')return {idx,off:.245};
    // On Smirnenski the inner part of each shared lane is swept by
    // opposing trams. Keep right through the approach to the UASG taper.
    if(e.sourceWayId==='96399109'||e.sourceWayId==='673693843')return {idx,off:.19};
    // Keep the Tsar Osvoboditel fork clear of both Dondukov approaches.
    // The two lanes diverge gradually from the opposing stop line.
    if(e.sourceWayId==='157756008')return {idx,off:.075+idx*.184};
    // On the narrow bend the turning van's tail sweeps the opposing
    // lane. Give the outside lane additional clearance at the apex.
    if(e.sourceWayId==='1223449815')
      return {idx,off:e.sourceSegment===2 ? .154 : e.sourceSegment===1 ? .10 : 0};
    if(e.sourceWayId==='1223449813'&&e.direction==='reverse')return {idx,off:0.154};
    const half=StreetGeometry.width(e.road)/2;
    // The opposing carriageways converge beside trolleybus 8. Keep
    // both directions right of the shared centre through the fork.
    // Neighbouring lanes closer than body width queue via sharesStrip.
    if(e.sourceWayId==='676214282'||e.sourceWayId==='503016664'&&e.sourceSegment===0)
      return {idx,off:.17+idx*.08};
    // Continue the inside westbound lane across the short link.
    // Its centreline lies in the eastbound TM22 sweep at the stop line.
    if(e.sourceWayId==='96644676')return {idx,off:.12};
    // On Dondukov westbound the mapped centreline clips the opposing
    // TM22 cab. Stay on the right through both segments up to Veslets.
    if(e.sourceWayId==='404864480'||e.sourceWayId==='672141057'||e.sourceWayId==='546580468')return {idx,off:.245};
    // On the short eastbound Veslets link, the rear of a turning
    // tram swings across the centreline before the divided road.
    if(e.sourceWayId==='1228681005'&&e.direction==='reverse')return {idx,off:.24};
    // Continue the right-hand line on both southbound segments
    // from Dondukov past the opposing TM20 and TM22 cabs.
    if(e.sourceWayId==='1189693526'||e.sourceWayId==='671108370'||e.sourceWayId==='671108369')return {idx,off:.23};
    // Eastbound, carry the offset through the Veslets entry taper.
    if(e.sourceWayId==='951274609')return {idx,off:.34};
    // Keep wide vans and trailers clear of the opposing tram overhang past Veslets.
    if(e.sourceWayId==='1189693525'&&(kind==='semi'||kind==='van'))return {idx,off:.34};
    // At Moskovska a southbound trailer swings across the centre
    // of the short Rakovski bend. Carry its inside lane to the right
    // past the queue. sharesStrip protects its outer neighbour.
    if(e.sourceWayId==='1429173844'&&e.direction==='reverse'&&idx===0)return {idx,off:.13};
    // Rakovski widens into two northbound lanes. The single approach
    // needs room for the opposing trolleybus tail at the stop line.
    if(e.sourceWayId==='953078700'&&e.direction==='forward')return {idx,off:.17};
    // Keep freight to the right of trolleybus 9 through both segments
    // of the Vasil Levski bend, including the final blend at red.
    if(e.sourceWayId==='157725692')return {idx,off:.22};
    // Keep all mapped turn lanes. The two inner queues share
    // longitudinal clearance via sharesStrip where bodies are wider
    // than the lateral separation left by the opposing bus chord.
    if(!e.one&&e.lanes===3&&idx===0&&diagonalCoachWays.has(e.sourceWayId))
      return {idx,off:.175};
    if(e.terminalLane)return {idx,off:.275};
    // The narrow road initially shares the outside of the TM32 bend.
    if(e.sourceWayId==='415759689'&&e.sourceSegment===0)return {idx,off:-.105};
    if(e.pragaLane)return {idx,off:e.pragaLane};
    if(e.railMedian||e.railOffset)
      return {idx,off:e.railOffset||half-VehicleGeometry.size('semi').w-.014};
    const shared=railLane(e,half);
    if(shared)return {idx,off:shared[idx]};
    const insetPair=e.one?StreetGeometry.carriagewayInset(e.sourceWayId,e.lanes):0;
    const off0=e.one||e.round ? (idx+.5-e.lanes/2)*LANE+insetPair : (idx+.5)*LANE;
    const margin=VehicleGeometry.size(kind).w+.014;
    // A model wider than the geographic lane still needs its full half-width
    // on its own side of an undivided road. Keep one-way lanes centered.
    // Reserve curb space only where a bay actually fits. Even there the
    // opposing through lanes need to clear each vehicle's half-width.
    // Preserve a small centre gap even when a turning van has not
    // quite straightened out beside the opposing parking lane.
    const inset=!parkingStreet(e) ? .014 : facesInsideTurn(e)||e.twin&&facesInsideTurn(e.twin) ? .007 : .005;
    const center=e.one||e.round?off0:Math.max(off0,VehicleGeometry.size(kind).w+inset);
    // Heavy vehicles on broad arterials need additional room for the
    // trailer when passing coaches on a slightly angled alignment.
    const extra=kind==='semi'&&!e.one&&!e.round&&half>=.45?LANE*.35:0;
    // The clipped Praga exit and the opposing trolleybus shape have
    // different centre lines. Keep long trailers outside the cab sweep.
    const clearance=kind==='semi'&&e.sourceWayId==='298468525'&&e.direction==='reverse' ? .245:-Infinity;
    const off=Math.max(-half+margin,Math.min(half-margin,Math.max(clearance,center+extra)));
    return {idx,off};
  }
  function angleMix(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
  // The delivery bay can begin or end inside the diagonal fork's
  // taper. Use the same through offset and tangent during the merge.
  function forkLane(e,s,off){
    const forward=e.direction==='forward',d=forward?s:e.len-s;
    const t=Math.max(0,Math.min(1,(1.9-d)/1.1)),delta=.14-off;
    return {shift:delta*t*t*(3-2*t),slope:(forward?-1:1)*delta*6*t*(1-t)/1.1};
  }
  function parkingPose(e,laneOffset,bay,s,kind='sedan'){
    const entering=s<=bay.center;
    const start=entering?bay.entry:bay.center,end=entering?bay.center:bay.exit;
    // A tangent at the centre of a short bay path swings the nose or
    // tail over the opposing lane. Steer along the chord between the
    // two ends of the vehicle. Shorten the sample spacing near the
    // endpoints so both ends straighten on the through lane and at
    // the kerb. A lead of t*(1-t) keeps both samples monotone.
    const half=VehicleGeometry.size(kind).l,span=end-start;
    const t=Math.max(0,Math.min(1,(s-start)/span));
    const lead=t*(1-t)*Math.min(1,4*half/span),front=t+lead,rear=t-lead;
    const f=front*front*(3-2*front),r=rear*rear*(3-2*rear);
    const fork=e.sourceWayId==='255117119'?forkLane(e,s,laneOffset):null;
    const through=laneOffset+(fork?.shift||0),shift=(bay.offset-through)*(entering?1:-1);
    const blend=(f+r)*.5;
    const offset=(entering?through:bay.offset)+blend*shift;
    const slope=(f-r)*shift/(2*half)+(fork?.slope||0)*(entering?1-blend:blend);
    return {x:e.a.x+e.dx*s-e.dy*offset,y:e.a.y+e.dy*s+e.dx*offset,
      ang:Math.atan2(e.dy,e.dx)+Math.atan(slope)};
  }
  function laneJoin(a,ao,b,bo){
    // Merge on the left of the opposing cab, then follow the bend.
    if(a.sourceWayId==='856362907'&&b.sourceWayId==='415759689')
      return {x:a.dy*.17,y:-a.dx*.17};
    // Use the same fork width for turn reservations and axle poses.
    if(a.sourceWayId==='255117119'&&a.direction==='reverse')ao=.14;
    if(b.sourceWayId==='255117119'&&b.direction==='forward')bo=.14;
    // At Aksakov the southbound lanes merge on a shallow bend. The
    // outer miter falls back to the centreline. Use the mean of the
    // two normals on both approaches and carry the northbound offset
    // until the rear of the trailer clears the opposing queue.
    if(a.sourceWayId==='451756746'&&b.sourceWayId==='953078700'||
       a.sourceWayId==='953078700'&&b.sourceWayId==='451756746'){
      const offset=a.sourceWayId==='953078700' ? ao : .14;
      return {x:-(a.dy+b.dy)*offset/2,y:(a.dx+b.dx)*offset/2};
    }
    // Taper out from the single-lane feeder. Intersecting its nearly
    // parallel offsets would put the join behind the approaching car.
    // At Levski the inside lane narrows across a shallow bend. Its
    // offset intersection lies .30 tiles behind the signal and reverses
    // the leading trailer into its follower during the approach blend.
    if(a.sourceWayId==='676214282'&&b.sourceWayId==='670649270'||
       a.sourceWayId==='53562668'&&b.sourceWayId==='503016672'||
       a.sourceWayId==='1223449815'&&b.sourceWayId==='1223449815')
      return {x:(-a.dy*ao-b.dy*bo)/2,y:(a.dx*ao+b.dx*bo)/2};
    // Clear the opposed route 2 trolleybus through the bend. Only the
    // join shifts outward. The exit blend returns to the assigned lane.
    if(a.terminalLane&&b.sourceWayId==='280998224')bo=.22;
    // Complete the Dondukov merge at the start of the single lane.
    // Averaging offsets here leaves the trailer inside the tram sweep.
    if(b.sourceWayId==='404864480'&&a.sourceWayId==='951273141')return {x:-b.dy*bo,y:b.dx*bo};
    // Finish merging to the right before the divided rail crossing
    // narrows into a two-way street. The inside strip ends here.
    if(a.sourceWayId==='566099550'&&b.sourceWayId==='609935114')return {x:-b.dy*bo,y:b.dx*bo};
    // At a one-way to two-way transition an inside lane may be
    // left of the receiving centreline. Finish merging before the
    // oncoming queue rather than averaging across opposing lanes.
    if(a.one&&!a.round&&!b.one&&b.twin&&b.lanes>=2&&a.len>=.4&&ao<0&&bo>0&&a.dx*b.dx+a.dy*b.dy>.8){
      const outer=Math.min(StreetGeometry.width(b.road)/2-.1,bo+.045);
      return {x:-b.dy*outer,y:b.dx*outer};
    }
    // A wide rail-side offset on Dondukov would put the miter back
    // inside the Levski queue. Finish merging onto the receiving lane
    // at the stop approach, before the cab can be held by the signal.
    if((b.sourceWayId==='546579788'||b.sourceWayId==='258888366')&&
       a.dx*b.dx+a.dy*b.dy<.5)return {x:-b.dy*bo,y:b.dx*bo};
    const cross=a.dx*b.dy-a.dy*b.dx;
    const ax=-a.dy*ao,ay=a.dx*ao,bx=-b.dy*bo,by=b.dx*bo;
    // Wide parallel offsets can exceed the miter limit even on shallow
    // bends. Keep the join on their side of the tracks.
    const wideBend=Math.max(Math.abs(ao),Math.abs(bo))>=.36&&ao*bo>0&&a.dx*b.dx+a.dy*b.dy>.97;
    if(Math.abs(cross)<.10||wideBend)return {x:(ax+bx)/2,y:(ay+by)/2};
    const t=((bx-ax)*b.dy-(by-ay)*b.dx)/cross;
    const x=ax+a.dx*t,y=ay+a.dy*t;
    // Smoothstep peaks at 1.5 times the average slope. A long miter
    // can pull a circulating car backwards during the short entry or exit blend.
    if(a.round&&!b.round&&(t<-.075||x*b.dx+y*b.dy>.075))return {x:ax-a.dx*.075,y:ay-a.dy*.075};
    if(!a.round&&b.round&&x*b.dx+y*b.dy>.075)return {x:bx+b.dx*.075,y:by+b.dy*.075};
    return Math.hypot(x,y)<.36?{x,y}:{x:0,y:0};
  }
  // The receiving rail-side lane starts beyond the heading blend.
  // Join offset tangents with a quadratic curve so the front never
  // backs up toward a follower. At the TM55 loop the turn must start
  // after the stop line and fit the narrower outer lane.
  // Hold before steering left while oncoming traffic is approaching
  // or its trailer is still passing. Keep the normal line on a clear road.
  function aksakovQueueGap(e,next,byEdge){
    if(!aksakovTurn(e,next))return 0;
    const passing=byEdge.get(e.twin)?.some(q=>q.s<1.2);
    const approaching=e.b.incoming.some(arm=>arm!==e&&byEdge.get(arm)?.some(q=>
      q.next===e.twin&&arm.len-q.s<2.2));
    return passing||approaching ? .45 : 0;
  }
  // Gurko's left-turn queue must leave room for traffic on the
  // side street, even if it arrives after the queue forms.
  function gurkoLeftTurn(a,b){
    return a?.sourceWayId==='454967846'&&b?.sourceWayId==='69975256';
  }
  function aksakovTurn(a,b){
    return a?.sourceWayId==='953078700'&&b?.sourceWayId==='20316164';
  }
  const turnFits=new WeakMap();
  function dondukovTurn(a,b){
    return a?.sourceWayId==='671934347'&&b?.sourceWayId==='672127631';
  }
  function byaloTurn(a,b){
    return a?.sourceWayId==='980089237'&&b?.sourceWayId==='691268843';
  }
  // Botev's rail-side approach meets a divided boulevard. Start the
  // trailer turn early enough to straighten before the opposite queue.
  const BOTEV_TRAILER_SPAN=.70;
  function botevNorthTurn(a,b){
    return a?.sourceWayId==='1198097541'&&b?.sourceWayId==='671908756';
  }
  function botevTrailerTurn(a,b,kind){
    return kind==='semi'&&a?.sourceWayId==='671908755'&&b?.sourceWayId==='300225753';
  }
  // The eastern fork diverges from a two-way road and bends again
  // immediately. Round the split before starting the second turn.
  const EAST_FORK_SPAN=.50;
  function easternFork(a,b){
    return a?.sourceWayId==='907861146'&&b?.sourceWayId==='19790611'&&b.sourceSegment===0;
  }
  function offsetTurnSpan(a,b,ao,bo,kind){
    // Three westbound lanes turn onto the same northbound strip.
    // The usual lane join falls back to the middle of the tram track
    // on the outside lane. A .48 tangent fits all six body types.
    if(botevNorthTurn(a,b))return .48;
    if(easternFork(a,b))return EAST_FORK_SPAN;
    if(botevTrailerTurn(a,b,kind))return BOTEV_TRAILER_SPAN;
    // Byalo More turns into the boulevard beside a stopped coach.
    // Trailers have a longer nose setback and can start steering earlier.
    if(byaloTurn(a,b))return .55;
    if(a?.sourceWayId==='15067688'&&b?.sourceWayId==='672093824')return .55;
    if(dondukovTurn(a,b))return .55;
    if(aksakovTurn(a,b))return .55;
    if(a?.sourceWayId==='1223449813'&&b?.sourceWayId==='1223449814')return .22;
    if(a?.sourceWayId==='672354313'&&b?.sourceWayId==='936872652'&&kind!=='semi')return .44;
    if(a?.sourceWayId==='672349357'&&b?.sourceWayId==='546579783'||
       a?.sourceWayId==='1315708431'&&b?.sourceWayId==='951270562')return .55;
    if(!a||!b||a.len<.88||b.len<.88||a.round||b.round)return 0;
    const dot=a.dx*b.dx+a.dy*b.dy;
    if(dot>.7||dot<-.45)return 0;
    // Signed distances from the junction to the tangent intersection.
    // The usual smoothstep blend peaks at 1.5 times its mean slope.
    // Near two thirds of the blend length it can reverse the vehicle.
    const cross=a.dx*b.dy-a.dy*b.dx;
    const incoming=(ao*dot-bo)/cross,outgoing=(ao-bo*dot)/cross;
    const blend=Math.max(.12,VehicleGeometry.size(kind).l*1.25);
    if(Math.max(-incoming,outgoing)<blend*.65||incoming<-.36||outgoing>.36)return 0;
    if(a.b.signal||a.custom||b.custom||!Number.isFinite(ao)||!Number.isFinite(bo))return 0;
    let cache=turnFits.get(a);
    if(!cache)turnFits.set(a,cache=new Map());
    const key=[b.uid,ao,bo,kind].join(':');
    if(cache.has(key))return cache.get(key);
    // Signal approaches need a separate fit against their stop lines.
    // Avoid blending both ends of a short edge at once.
    for(const span of [.44,.38,.50]){
      if(span>Math.min(a.len,b.len)/2||Math.max(-incoming,outgoing)+.06>span)continue;
      let clear=true;
      for(let i=-48;i<=48;i++){
        const p=offsetBend(a,ao,b,bo,span*i/48,span,kind);
        if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang)){clear=false;break;}
      }
      if(clear){cache.set(key,span);return span;}
    }
    cache.set(key,0);
    return 0;
  }
  function offsetBend(a,ao,b,bo,s,span,kind){
    // Stay square to oncoming traffic at the stop line. Start steering
    // only after admission, using the full departure to clear the queue.
    const right=dondukovTurn(a,b);
    const entry=right ? .35 : byaloTurn(a,b)&&kind!=='semi' ? .35 : span;
    if(right)bo=Math.max(0,bo);
    if(s<-entry)return {x:a.b.x+a.dx*s-a.dy*ao,y:a.b.y+a.dy*s+a.dx*ao,ang:Math.atan2(a.dy,a.dx)};
    const t=(s+entry)/(entry+span),u=1-t;
    const ax=-a.dy*ao,ay=a.dx*ao,bx=-b.dy*bo,by=b.dx*bo;
    const d=((bx-ax)*b.dy-(by-ay)*b.dx)/(a.dx*b.dy-a.dy*b.dx);
    const mx=ax+a.dx*d,my=ay+a.dy*d;
    const x0=ax-entry*a.dx,y0=ay-entry*a.dy,x2=bx+span*b.dx,y2=by+span*b.dy;
    let x=a.b.x+u*u*x0+2*u*t*mx+t*t*x2,y=a.b.y+u*u*y0+2*u*t*my+t*t*y2;
    let dx=u*(mx-x0)+t*(x2-mx),dy=u*(my-y0)+t*(y2-my);
    // Keep the trailer inside the diagonal turn and clear of the
    // opposing queue. Preserve the position and tangent at both ends.
    if(a.sourceWayId==='15067688'&&b.sourceWayId==='672093824'&&kind==='semi'){
      const weight=.025*16;
      y+=weight*t*t*u*u;
      dy+=weight*t*u*(u-t);
    }
    if(aksakovTurn(a,b)){
      // The Aksakov left turn must clear both southbound Rakovski queues.
      // Ease toward the approach after the apex, preserving both endpoint
      // tangents. Like dx and dy, slope is half the derivative with respect to t.
      const weight=.045*16,skew=.5+t;
      const bias=weight*t*t*u*u*skew,slope=weight*t*u*((u-t)*skew+.5*t*u);
      x-=a.dx*bias;y-=a.dy*bias;
      dx-=a.dx*slope;dy-=a.dy*slope;
    }
    return {x,y,ang:Math.atan2(dy,dx)};
  }
  // A short receiving edge, a sharp intersection or a sudden offset
  // change can leave too little room for a miter. On Stamboliyski
  // the offset lines meet .267 tiles along a .036 tile link.
  // These shared-track approaches have clearance for a wider curve.
  // Elsewhere first try the original steering distances to avoid
  // swinging across a neighbouring queue before the stop line.
  const sweptTurnApproaches=new Set([
    '1198097538','157725692','541620980','1041898722','936872652','936872672',
    '546579788','258888366','1289683093','258888784','1189693525','215631370',
    '951274609','17364799','451618682'
  ]);
  // These constrained approaches must steer entirely between the
  // existing blend points to avoid the stop lines and rail queues.
  const compactApproaches=new Set([
    '936872660','260618020','671108374','20210179',
    '157690212','297760943','431859927','1232453510'
  ]);
  const shortTurnFits=new WeakMap();
  let paintedTurnCurves=new WeakMap();
  function rakovskiMedianTurn(a,b,ao){
    return ao>.15&&a.sourceWayId==='22893222'&&b.sourceWayId==='1128202025';
  }
  // A wide boulevard inside turn can intersect the offset lane
  // more than .7 tiles before the junction centre.
  const MAX_TURN_SPAN=.9;
  function cherniLeft(a,b,ao,bo){
    return a.sourceWayId==='577845202'&&b.sourceWayId==='257782893'&&
      ao<-.15&&bo<-.15&&a.a.incoming[0]?.sourceWayId==='882277037'&&b.b.out[0]?.sourceWayId==='882277035';
  }
  // The inside left turn from Cherni Vrah onto Bulgaria has less
  // room than the offset tangents need. Use both short links, from
  // the preceding lane join to the next through join, so the van's
  // rear corner clears the trolleybus waiting alongside. A quintic
  // preserves both endpoint headings and the two interior controls
  // steer the rear out before settling in the receiving lane.
  function cherniPath(a,b,ao,bo,kind){
    const from=a.a.incoming[0],to=b.b.out[0];
    // Leave the first .05 tile to the incoming blend. A step that
    // reaches this link can publish a pose before the next turn is set.
    const j=laneJoin(from,ao,a,ao),end=laneJoin(b,bo,to,bo);
    const head=e=>Math.atan2(e.dy,e.dx);
    const f=.05/turnBlend(a,kind),w=f*f*(3-2*f);
    const start={x:a.a.x+.05*a.dx-a.dy*ao*w+j.x*(1-w),y:a.a.y+.05*a.dy+a.dx*ao*w+j.y*(1-w)};
    const entry=angleMix(head(from),head(a),.5+.5*w),exit=angleMix(head(b),head(to),.5);
    const axis=(key,unit,middle1,middle2)=>{
      const p=start[key],q=b.b[key]+end[key];
      return [p,p+.065*unit(entry),a.b[key]+middle1,a.b[key]+middle2,q-.054*unit(exit),q];
    };
    const x=axis('x',Math.cos,.273,.316),y=axis('y',Math.sin,-.115,-.274);
    return d=>{
      const t=(d+a.len-.05)/(a.len+b.len-.05),u=1-t,tt=t*t,uu=u*u;
      const at=p=>uu*uu*u*p[0]+5*t*uu*uu*p[1]+10*tt*u*uu*p[2]+10*tt*t*uu*p[3]+5*tt*tt*u*p[4]+tt*tt*t*p[5];
      const slope=p=>uu*uu*(p[1]-p[0])+4*t*u*uu*(p[2]-p[1])+6*tt*uu*(p[3]-p[2])+
        4*t*tt*u*(p[4]-p[3])+tt*tt*(p[5]-p[4]);
      return {x:at(x),y:at(y),ang:Math.atan2(slope(y),slope(x))};
    };
  }
  function shortTurn(a,b,ao,bo,kind){
    // A speed bound on the ordinary blend has no replacement pose.
    const turn=turnMotion(a,b,ao,bo,kind);
    return turn?.pose ? turn : null;
  }
  function turnMotion(a,b,ao,bo,kind){
    if(!a||!b||!Number.isFinite(ao)||!Number.isFinite(bo))return null;
    const painted=a.custom||b.custom;
    const fits=painted?paintedTurnCurves:shortTurnFits;
    let cache=fits.get(a);
    if(!cache)fits.set(a,cache=new Map());
    const key=[b.uid,ao,bo,kind].join(':');
    if(!cache.has(key)){
      let curve=null;
      // A miter pulls the inside lanes backwards across the coach
      // queue. Hold the arc within the two signal setbacks.
      const coachRight=a.sourceWayId==='220886123'&&b.sourceWayId==='769446292'&&ao>.15||
        a.sourceWayId==='283133452'&&b.sourceWayId==='220886123'&&bo>.15||
        a.sourceWayId==='672412404'&&b.sourceWayId==='459903185'&&bo>.15;
      // A displaced outside lane needs the full exit to clear the
      // TM25 merge and the short westbound link on Dondukov.
      if(a.sourceWayId==='950288597'&&b.sourceWayId==='630209975'&&ao>0){
        curve=fitShortTurn(a,b,ao,bo,kind,.45,.25,.9);
      }else if(a.sourceWayId==='951273141'&&b.sourceWayId==='670304475'&&kind==='semi'&&ao>0){
        curve=fitShortTurn(a,b,ao,bo,kind,.25,.7,.9);
      }else if(a.sourceWayId==='904431766'&&b.sourceWayId==='1198097537'){
        // At Vazrazhdane only .015 tiles are available for the
        // exit. Complete the turn on the incoming lane.
        curve=fitShortTurn(a,b,ao,bo,kind,.25,.45,.44)||
          fitShortTurn(a,b,ao,bo,kind,.7,.1);
      }else if(a.sourceWayId==='69975256'&&b.sourceWayId==='454967846'&&kind!=='semi'){
        // At Gurko the diagonal van nose used to swing into the
        // inside red queue. Straighten on the receiving lane before
        // reaching the opposing stop line. Keep the trailer restriction.
        const tangent=kind==='van'?1.1:1;
        curve=fitShortTurn(a,b,ao,bo,kind,tangent,tangent,.54);
      }else if(kind==='semi'&&(a.sourceWayId==='69975256'&&b.sourceWayId==='672185579'||
                a.sourceWayId==='1315643035'&&b.sourceWayId==='454967846')){
        // The trailer takes the two wider turns at this signal. The
        // short symmetric tangents keep its tail outside both queues.
        curve=fitShortTurn(a,b,ao,bo,kind,.6,.6,.35);
      }else if(a.sourceWayId==='950163404'&&b.sourceWayId==='280998224'&&kind!=='semi'){
        // Keep the outside of route 2 clear. The long exit tangent
        // carries the rear corner past the cab before merging.
        const van=kind==='van';
        curve=fitShortTurn(a,b,ao,bo,kind,van ? .2 : .25,1,van ? .42 : .36);
      }else if(a.sourceWayId==='673181475'&&b.sourceWayId==='673170247'){
        // Hold the entire turn outside the TM20 approach. Start on
        // the south side of the tracks and straighten by the exit.
        const semi=kind==='semi';
        curve=fitShortTurn(a,b,ao,bo,kind,semi ? .7 : .45,semi ? .1 : .25,.54);
      }else if(a.sourceWayId==='283133452'&&b.sourceWayId==='220886123'&&kind==='semi'&&bo<.15){
        // Finish the inner trailer turn before the oncoming red queue.
        // Its cab used to swing back across the centre line on exit.
        curve=fitShortTurn(a,b,ao,bo,kind,.45,.45,.44);
      }else if(coachRight&&kind!=='semi'){
        curve=fitShortTurn(a,b,ao,bo,kind,.45,.45,.44);
      }else if(a.sourceWayId==='442347179'&&b.sourceWayId==='442347179'&&a.sourceSegment===0&&kind==='semi'&&ao>.25){
        // The trailer grazes the kerb midway through the outer bend.
        curve=fitShortTurn(a,b,ao,bo,kind,.25,.25,.44);
      }else if(a.sourceWayId==='1198097540'&&b.sourceWayId==='671908756'&&kind==='semi'){
        // The trailer crosses the kerb midway through the Botev
        // median. A shorter outer-lane tangent keeps it off the
        // opposing northbound queue at the second signal.
        const inner=ao<.15;
        curve=fitShortTurn(a,b,ao,bo,kind,inner ? .7 : .55,inner ? .7 : .6,.44);
      }else if(cherniLeft(a,b,ao,bo)){
        curve=measureShortTurn(a,b,kind,a.len-.05,b.len,cherniPath(a,b,ao,bo,kind),true);
      }else if(needsShortTurn(a,b,ao,bo,kind)&&!offsetTurnSpan(a,b,ao,bo,kind)){
        // Try asymmetric tangents when the primary fit fails the
        // footprint test. Cache misses as well as successful fits.
        for(const [ta,tb] of [[0,0],[.7,.22],[.22,.7],[.25,.25],[.8,.8],[.2,1],[1,.2],[.7,1]]){
          curve=fitShortTurn(a,b,ao,bo,kind,ta,tb);
          if(curve)break;
        }
        // Compact curves can still clip the outer kerb. Only expand
        // mapped through turns. Never extend beyond half either edge.
        if(!curve&&!painted&&a.twin!==b&&!sweptTurnApproaches.has(a.sourceWayId)){
          for(const [ta,tb] of [
            [.45,.45],[.7,.1],[.25,.25],[.25,.45],[1,.7],[.7,1],
            [.1,1],[.45,.1],[.1,.45],[.7,.25],[.7,.45],
            [1.4,.25],[1.4,.7],[1.4,.05],[.05,.45]
          ]){
            curve=fitShortTurn(a,b,ao,bo,kind,ta,tb,.44);
            if(curve)break;
          }
          // Beyond a right angle, hold both endpoint tangents on
          // their own side of the miter. Use the extra space only
          // when the signal setback and both edges can contain it.
          if(!curve&&a.b.signal&&a.dx*b.dx+a.dy*b.dy<-.5&&
             Math.min(a.len,b.len)>=MAX_TURN_SPAN*2&&
             entryStopLine(a,b,VehicleGeometry.size(kind).l)>=MAX_TURN_SPAN){
            curve=fitShortTurn(a,b,ao,bo,kind,.45,.45,MAX_TURN_SPAN);
          }
        }
      }
      if(!curve&&!painted&&!offsetTurnSpan(a,b,ao,bo,kind)){
        curve=laneBlendLimit(a,b,ao,bo,kind);
      }
      cache.set(key,curve);
    }
    return cache.get(key);
  }
  // The rendered lane may cover much more distance than the centreline
  // on a short merge. Bound both translation and rotation at the peak
  // derivative of the smoothstep blend (1.5). Cache this with the fit.
  function laneBlendLimit(a,b,ao,bo,kind){
    const entry=turnBlend(a,kind),exit=turnBlend(b,kind);
    const j=laneJoin(a,ao,b,bo);
    const turn=a.twin===b ? Math.PI : Math.abs(Math.atan2(a.dx*b.dy-a.dy*b.dx,a.dx*b.dx+a.dy*b.dy));
    // Leave room under .07 tiles and .28 radians per 50 ms update.
    // The blend rotates halfway on each arm. Its endpoint derivative
    // is zero and the peak at the midpoint applies to both components.
    let limit=Infinity;
    for(const [e,off,scale] of [[a,ao,1.5/entry],[b,bo,-1.5/exit]]){
      const vx=e.dx+scale*(j.x+e.dy*off),vy=e.dy+scale*(j.y-e.dx*off);
      limit=Math.min(limit,1.36/Math.hypot(vx,vy),5.35/(Math.abs(scale)*turn*.5));
    }
    // All six car classes cruise at .48 to .74 tiles per second.
    return limit<.74 ? {entry,exit,limit} : null;
  }
  function unstableLaneJoin(a,b,ao,bo,kind,j){
    // Retain the roundabout and terminal joins. Wider turns at these
    // crossings reach into the Botev median, TM20 or an opposed bus.
    if(a.round||b.round||a.terminalLane||a.sourceWayId==='882277037'||
       a.sourceWayId==='220886123'||b.sourceWayId==='220886123'||
       a.sourceWayId==='1198097540'&&b.sourceWayId==='671908756'||
       a.sourceWayId==='673181475'&&b.sourceWayId==='673170247'||
       a.sourceWayId==='904431766'&&b.sourceWayId==='1198097537'||
       a.sourceWayId==='672412404'&&b.sourceWayId==='459903185'||
       a.sourceWayId==='280998224'&&b.sourceWayId==='280993921')return false;
    const turn=Math.atan2(a.dx*b.dy-a.dy*b.dx,a.dx*b.dx+a.dy*b.dy);
    // Differentiate the two smoothstep halves in each arm's local
    // axes and project onto the interpolated heading. This catches
    // sideways offset changes that reverse a car even when its
    // centreline progress increases. Computed once per cached join.
    for(const [e,off,sign] of [[a,ao,-1],[b,bo,1]]){
      const blend=turnBlend(e,kind);
      const along=-sign*(j.x*e.dx+j.y*e.dy)/blend;
      const across=sign*(off+j.x*e.dy-j.y*e.dx)/blend;
      // Large forward miters can leave the lane and jump to a
      // fallback pose. A negative slope peaks at 1.5 times its mean.
      if(along>=1.8)return true;
      if(along>-.65&&turn*sign*across<=0)continue;
      for(let i=1;i<16;i++){
        const f=i/16,w=f*f*(3-2*f),r=6*f*(1-f),delta=-sign*turn*(1-w)*.5;
        // A near-zero projection can still reverse against the
        // end heading of a bounded 50 ms step.
        if((1+along*r)*Math.cos(delta)+across*r*Math.sin(delta)<=.08)return true;
      }
    }
    // A long van can catch the outer kerb even at equal offsets.
    // Probe the raw miter before per-pose fallback can make the
    // vehicle shift sideways for just one step of an otherwise
    // continuous turn. This test runs once per cached connector.
    const van=kind==='van';
    if(Math.abs(turn)<(van ? .25 : .5))return false;
    // On a short skewed link a displaced lane can graze the kerb
    // for less than 1/64 of the arc, even on a compact saloon.
    const shortSkew=Math.min(a.len,b.len)<.35&&Math.abs(ao-bo)>.15;
    const from=Math.atan2(a.dy,a.dx),samples=shortSkew?256:van||kind==='semi'?64:32;
    for(const [e,off,sign] of [[a,ao,-1],[b,bo,1]]){
      const blend=turnBlend(e,kind);
      for(let i=0;i<samples;i++){
        const f=i/samples,w=f*f*(3-2*f),d=f*sign*blend;
        const x=a.b.x+e.dx*d-e.dy*off*w+j.x*(1-w),y=a.b.y+e.dy*d+e.dx*off*w+j.y*(1-w);
        if(!VehicleGeometry.roadClear(kind,x,y,from+turn*(.5+.5*sign*w)))return true;
      }
    }
    return false;
  }
  function needsShortTurn(a,b,ao,bo,kind){
    // On the smallest rings a van's outside corner crosses the kerb
    // between adjacent quarter turns. Fit the outer lane to both
    // tangents, ending by the midpoint of the following segment.
    if(a.round&&b.round&&kind==='van'&&ao>0&&bo>0&&Math.max(a.len,b.len)<.30)return true;
    // A van's outside corner can graze the Botev kerb for less than
    // .001 tile on the outside lane of this short median.
    if(a.sourceWayId==='672925939'&&b.sourceWayId==='300226733'&&kind==='van'&&ao>0)return true;
    // On the 0.25 tile Rakovski link the outer lane accelerates
    // across the exit and a trailer clips the kerb twice.
    if(rakovskiMedianTurn(a,b,ao)||kind==='semi'&&ao>.15&&
       a.sourceWayId==='451756746'&&b.sourceWayId==='1128202026')return true;
    // Tight hairpins at the split ends of divided roads.
    if(a.sourceWayId==='667945916'&&b.sourceWayId==='1206698203'||
       a.sourceWayId==='566099550'&&b.sourceWayId==='17364799')return true;
    if(a.custom||b.custom){
      if(a.twin===b)return true;
      // Check the *unclamped* lane blend on the painted apron.
      // The per-pose road fallback would otherwise mask the breach
      // and pop a driver sideways between two successive samples.
      const j=laneJoin(a,ao,b,bo),from=Math.atan2(a.dy,a.dx),to=Math.atan2(b.dy,b.dx);
      for(const [e,off,sign] of [[a,ao,-1],[b,bo,1]]){
        const span=turnBlend(e,kind);
        for(let i=0;i<32;i++){
          const f=i/32,w=f*f*(3-2*f),d=f*sign*span;
          const ang=angleMix(from,to,.5+.5*sign*w);
          const x=a.b.x+e.dx*d-e.dy*off*w+j.x*(1-w),y=a.b.y+e.dy*d+e.dx*off*w+j.y*(1-w);
          if(!roadClear(kind,x,y,ang))return true;
        }
      }
      return false;
    }
    if(a.twin===b)return a.len<.30||Math.abs(ao-bo)>.04;
    const j=laneJoin(a,ao,b,bo),entry=turnBlend(a,kind),exit=turnBlend(b,kind);
    const dot=a.dx*b.dx+a.dy*b.dy;
    // At halfway the smoothstep derivative peaks at 1.5. The
    // tangent intersection can reverse movement on either side.
    const da=(a.dx*j.x+a.dy*j.y)/entry,db=(b.dx*j.x+b.dy*j.y)/exit;
    const reverse=-da>=.65||db>=.65;
    if(compactApproaches.has(a.sourceWayId))
      return !a.round&&!b.round&&(reverse||dot<.8&&Math.abs(ao-bo)>.04);
    if(!sweptTurnApproaches.has(a.sourceWayId))return unstableLaneJoin(a,b,ao,bo,kind,j);
    if(reverse||da>1.3||-db>1.3||dot<-.45)return true;
    return dot<.45&&(ao*bo<=0||Math.max(Math.abs(ao),Math.abs(bo))>=.15)||
      kind==='van'&&(dot<.35||Math.abs(ao-bo)>.04&&dot<.95);
  }
  const fittedRoadCurveControls=new WeakMap();
  function fitShortTurn(a,b,ao,bo,kind,ka,kb,span=0){
    // Use up to half of each link independently, so two consecutive
    // curves can meet at the lane centre without requiring advance
    // knowledge of the driver's second turn.
    const compact=a.twin!==b&&!sweptTurnApproaches.has(a.sourceWayId);
    const narrow=!span&&(compact||a.twin===b);
    const entry=narrow?turnBlend(a,kind):Math.min(span||.44,a.len*.5);
    const exit=narrow?turnBlend(b,kind):Math.min(span||.44,b.len*.5,
      b.sourceWayId==='96644678'&&kind==='semi'?turnBlend(b,kind):Infinity);
    const x0=-a.dx*entry-a.dy*ao,y0=-a.dy*entry+a.dx*ao;
    const x3=b.dx*exit-b.dy*bo,y3=b.dy*exit+b.dx*bo;
    const chord=Math.hypot(x3-x0,y3-y0);
    if(chord<1e-6)return null;
    // The van needs a longer approach tangent to clear the Botev
    // kerb. At Volov the trailer must also straighten earlier.
    const acrossTrack=a.sourceWayId==='951274609'&&b.sourceWayId==='673196825'||
      a.sourceWayId==='1189693525'&&b.sourceWayId==='546580469'&&ao>.3;
    const [ta,tb]=ka?[ka,kb]:a.twin===b?[.7,.7]:
      acrossTrack?[.4,.4]:
      a.sourceWayId==='1198097538'&&kind==='semi'&&ao>.15?[.5,.2]:
      a.sourceWayId==='936872652'&&kind==='van'?[1,.2]:
      a.sourceWayId==='936872672'&&kind==='van'?[.75,.2]:
      b.sourceWayId==='96644678'&&kind==='semi'?[1,1]:[.45,.45];
    const x1=x0+a.dx*ta*chord,y1=y0+a.dy*ta*chord;
    const x2=x3-b.dx*tb*chord,y2=y3-b.dy*tb*chord;
    function pose(d){
      // TM56 passes beside the approach on Veslets. Keep the nose
      // outside its sweep until the car owns the crossing.
      const f=(d+entry)/(entry+exit),t=acrossTrack?f*(.18+.82*f*f):f,u=1-t;
      const x=a.b.x+u*u*u*x0+3*t*u*u*x1+3*t*t*u*x2+t*t*t*x3;
      const y=a.b.y+u*u*u*y0+3*t*u*u*y1+3*t*t*u*y2+t*t*t*y3;
      const dx=u*u*(x1-x0)+2*t*u*(x2-x1)+t*t*(x3-x2);
      const dy=u*u*(y1-y0)+2*t*u*(y2-y1)+t*t*(y3-y2);
      return {x,y,ang:Math.atan2(dy,dx)};
    }
    const fitted=measureShortTurn(a,b,kind,entry,exit,pose,compact);
    if(fitted)fittedRoadCurveControls.set(fitted,Object.freeze({entry,exit,acrossTrack:!!acrossTrack,
      origin:Object.freeze([a.b.x,a.b.y]),
      controls:Object.freeze([[x0,y0],[x1,y1],[x2,y2],[x3,y3]].map(Object.freeze))}));
    return fitted;
  }
  function measureShortTurn(a,b,kind,entry,exit,pose,compact){
    // Convert physical speed and angular velocity into bounds on
    // distance per second along the source road. Long offset turns
    // cover more pavement per unit of centreline distance.
    let prior=null,limit=Infinity,radius=0,rotation=0;
    const dim=VehicleGeometry.size(kind);
    const bounds=Array.from({length:2},()=>({left:0,right:0,along:0}));
    const step=(entry+exit)/128;
    const clearsRoad=a.custom||b.custom?roadClear:VehicleGeometry.roadClear;
    for(let i=0;i<=128;i++){
      const d=i*step-entry,p=pose(d);
      if(!clearsRoad(kind,p.x,p.y,p.ang))return null;
      // Long or tightly turning van corners can graze an outside
      // kerb between samples. Refine the fit, not the pose fallback.
      if(i&&(kind==='van'&&compact||a.twin===b)&&!a.custom&&!b.custom){
        for(let k=1;k<4;k++){
          const q=pose(d-step*k/4);
          if(!clearsRoad(kind,q.x,q.y,q.ang))return null;
        }
      }
      if(prior){
        const dx=p.x-prior.x,dy=p.y-prior.y,ang=p.ang-prior.ang;
        if(dx*Math.cos(p.ang)+dy*Math.sin(p.ang)<=0)return null;
        const yaw=Math.atan2(Math.sin(ang),Math.cos(ang));
        rotation+=yaw;
        limit=Math.min(limit,step/Math.hypot(dx,dy),4*step/Math.abs(yaw));
      }
      // Include the junction on both arms even when d=0 is between samples.
      for(let j=0;j<2;j++){
        if(j?d<-step:d>step)continue;
        const e=j?b:a,bound=bounds[j],x=p.x-a.b.x-d*e.dx,y=p.y-a.b.y-d*e.dy;
        const side=y*e.dx-x*e.dy,angle=p.ang-Math.atan2(e.dy,e.dx);
        const width=dim.w*Math.abs(Math.cos(angle))+dim.l*Math.abs(Math.sin(angle));
        bound.left=Math.min(bound.left,side-width);
        bound.right=Math.max(bound.right,side+width);
        bound.along=Math.max(bound.along,Math.abs(x*e.dx+y*e.dy));
        radius=Math.max(radius,Math.hypot(x,y));
      }
      prior=p;
    }
    // If a corner is tighter than its lateral offset, the incoming
    // and outgoing tangents can intersect behind the axle. Reject a
    // three-quarter spin or a cusp that would stall the vehicle.
    if(compact&&(Math.abs(rotation)>Math.PI+.001||limit<.06))return null;
    return {entry,exit,pose,limit,radius,bounds};
  }
  function shortTurnLimit(c,remain){
    let limit=Infinity;
    if(c.prev&&c.s<MAX_TURN_SPAN){
      const motion=turnMotion(c.prev,c.e,c.prevOff,c.off,c.kind);
      if(motion&&c.s<motion.exit)limit=motion.limit;
    }
    if(c.next&&(remain<.8||remain<MAX_TURN_SPAN+.35&&c.e.dx*c.next.dx+c.e.dy*c.next.dy<-.5)){
      // Stay on the rail-safe taper on Dondukov, but slow before
      // merging across two offset lanes on the short signal link.
      if(c.e.sourceWayId==='951273141'&&c.next.sourceWayId==='404864480'&&c.off<0)
        return Math.min(limit,.33);
      const motion=turnMotion(c.e,c.next,c.off,laneOffset(c.next,c.lane,c.kind).off,c.kind);
      if(motion)limit=Math.min(limit,Math.sqrt(motion.limit**2+Math.max(0,remain-motion.entry-.04)*1.8));
    }
    return limit;
  }
  function place(c){
    if(c.retiring?.pose)return c.retiring.pose;
    if(c.mapHold)return c.mapHold.pose;
    const e=c.e,cached=poses.get(c),change=c.change?.e===e?c.change:null,bay=c.parking?.bay;
    if(cached&&cached.e===e&&cached.s===c.s&&cached.next===c.next&&cached.prev===c.prev&&
       cached.change===change&&cached.bay===bay&&cached.world===world&&cached.rev===worldRoadRevision&&
       cached.off===c.off&&cached.prevOff===c.prevOff&&cached.lane===c.lane&&cached.kind===c.kind)return cached.p;
    if(change||bay){
      const p=change?laneChangePose(e,c.s,change):parkingPose(e,c.off,bay,c.s,c.kind);
      if(StreetGeometry.underground(e.road))p.underground=true;
      return cacheCarPose(c,p,change,bay);
    }
    const theta=Math.atan2(e.dy,e.dx);
    let ang=theta,ox=-e.dy*c.off,oy=e.dx*c.off;
    // Widen the two lanes only at the diagonal fork. Keep the centre
    // section at its normal through offset alongside the parking bays.
    if(e.sourceWayId==='255117119'){
      const {shift,slope}=forkLane(e,c.s,c.off);
      ox-=e.dy*shift;oy+=e.dx*shift;ang+=Math.atan(slope);
    }
    const blend=easternFork(c.prev,e)?Math.min(e.len-EAST_FORK_SPAN,turnBlend(e,c.kind)):turnBlend(e,c.kind);
    const smooth=t=>t*t*(3-2*t);
    if(e.sourceWayId==='96399109'){
      const d=e.direction==='forward'?c.s:e.len-c.s;
      const t=Math.max(0,Math.min(1,(5-d)/3));
      const spread=e.direction==='forward' ? .18 : .066;
      const delta=spread*smooth(t);
      ox-=e.dy*delta;oy+=e.dx*delta;
      ang+=Math.atan((e.direction==='forward'?-1:1)*2*spread*t*(1-t));
    }
    if(c.prev&&c.s<blend){
      const t=smooth(c.s/blend),p=c.prev,j=laneJoin(p,c.prevOff,e,c.off);
      ox=j.x*(1-t)+ox*t;oy=j.y*(1-t)+oy*t;
      // On a twin return the shortest arc has two solutions. The
      // lane offsets, not floating-point sin(PI), determine which
      // side the driver must turn toward on both halves.
      const from=Math.atan2(p.dy,p.dx);
      ang=p.twin===e?from-Math.sign(c.prevOff+c.off)*Math.PI*(.5+.5*t):angleMix(from,theta,.5+.5*t);
    }else if(c.next&&e.len-c.s<blend){
      const t=smooth(1-(e.len-c.s)/blend),n=c.next,off=laneOffset(n,c.lane,c.kind).off,j=laneJoin(e,c.off,n,off);
      ox=ox*(1-t)+j.x*t;oy=oy*(1-t)+j.y*t;
      ang=e.twin===n?theta-Math.sign(c.off+off)*Math.PI*t*.5:angleMix(theta,Math.atan2(n.dy,n.dx),t*.5);
    }
    const x=e.a.x+e.dx*c.s,y=e.a.y+e.dy*c.s;
    let p={x:x+ox,y:y+oy,ang};
    if(c.next&&e.len-c.s<BOTEV_TRAILER_SPAN){
      const off=laneOffset(c.next,c.lane,c.kind).off;
      const span=offsetTurnSpan(e,c.next,c.off,off,c.kind);
      if(span&&e.len-c.s<span)p=offsetBend(e,c.off,c.next,off,c.s-e.len,span,c.kind);
    }
    if(c.prev&&c.s<BOTEV_TRAILER_SPAN){
      const span=offsetTurnSpan(c.prev,e,c.prevOff,c.off,c.kind);
      if(span&&c.s<span)p=offsetBend(c.prev,c.prevOff,e,c.off,c.s,span,c.kind);
    }
    if(c.prev&&c.s<MAX_TURN_SPAN){
      const curve=shortTurn(c.prev,e,c.prevOff,c.off,c.kind);
      if(curve&&c.s<curve.exit)p=curve.pose(c.s);
    }
    if(c.next&&e.len-c.s<MAX_TURN_SPAN){
      const curve=shortTurn(e,c.next,c.off,laneOffset(c.next,c.lane,c.kind).off,c.kind);
      if(curve&&e.len-c.s<curve.entry)p=curve.pose(c.s-e.len);
    }
    // At Pencho the left through lane narrows at the median. Ease
    // trailers away from the Vitosha queue without moving it onto rail.
    if(c.kind==='semi'&&c.lane===0){
      const before=e.sourceWayId==='280653323'&&c.next?.sourceWayId==='280653325';
      const after=e.sourceWayId==='280653325'&&c.prev?.sourceWayId==='280653323';
      if(before||after){
        const approach=before?e:c.prev;
        const d=(before?c.s-e.len:c.s)+.16;
        const span=.8,width=.055,t=Math.max(0,1-Math.abs(d)/span),shift=width*smooth(t);
        p.x-=approach.dy*shift;p.y+=approach.dx*shift;
        p.ang-=Math.atan(width*6*t*(1-t)*Math.sign(d)/span);
      }
    }
    // Round the outside diagonal turn across the width of the box.
    // Carry the vehicle along the receiving lane as the road bends,
    // preserving both endpoint tangents and the stop approach.
    if(c.lane===2&&c.kind!=='semi'){
      const entry=e.sourceWayId==='28107587'&&c.next?.sourceWayId==='53562668';
      const exit=c.prev?.sourceWayId==='28107587'&&e.sourceWayId==='53562668';
      if(entry||exit){
        const d=entry?c.s-e.len:c.s;
        if(d>-.55&&d<2.1){
          const a=entry?e:c.prev,b=entry?c.next:e;
          const ao=entry?c.off:c.prevOff,bo=entry?laneOffset(b,c.lane,c.kind).off:c.off;
          const t=(d+.55)/2.65,u=1-t;
          const x0=-.55*a.dx-ao*a.dy,y0=-.55*a.dy+ao*a.dx;
          const x3=2.1*b.dx-bo*b.dy,y3=2.1*b.dy+bo*b.dx;
          const x1=x0+0.8*a.dx,y1=y0+0.8*a.dy,x2=x3-0.8*b.dx,y2=y3-0.8*b.dy;
          const bias=.21,shift=bias*16*t*t*u*u,rate=bias*32*t*u*(u-t)/3;
          p.x=a.b.x+u*u*u*x0+3*t*u*u*x1+3*t*t*u*x2+t*t*t*x3+b.dy*shift;
          p.y=a.b.y+u*u*u*y0+3*t*u*u*y1+3*t*t*u*y2+t*t*t*y3-b.dx*shift;
          p.ang=Math.atan2(u*u*(y1-y0)+2*t*u*(y2-y1)+t*t*(y3-y2)-b.dx*rate,
            u*u*(x1-x0)+2*t*u*(x2-x1)+t*t*(x3-x2)+b.dy*rate);
        }
      }
    }
    // Clear the westbound queue before easing back into the inner lane.
    if(dondukovTurn(c.prev,e)&&c.off<0&&c.s>=.55&&c.s<1.85){
      const t=(c.s-.55)/1.3,delta=(-c.off)*(1-smooth(t));
      p.x-=e.dy*delta;p.y+=e.dx*delta;
      p.ang-=Math.atan((-c.off)*6*t*(1-t)/1.3);
    }
    if(!roadClear(c.kind,p.x,p.y,p.ang)){
      outer:for(const factor of [.75,.5,.25,0])for(const a of [ang,angleMix(ang,theta,.5),theta]){
        const q={x:x+ox*factor,y:y+oy*factor,ang:a};
        if(roadClear(c.kind,q.x,q.y,q.ang)){p=q;break outer;}
      }
    }
    if(StreetGeometry.underground(e.road))p.underground=true;
    return cacheCarPose(c,p,change,bay);
  }
  function cacheCarPose(c,p,change,bay){
    poses.set(c,{e:c.e,s:c.s,next:c.next,prev:c.prev,prevOff:c.prevOff,off:c.off,lane:c.lane,kind:c.kind,
      change,bay,world,rev:worldRoadRevision,p});
    return Object.freeze(p);
  }
  // The mapped Veslets link shares a long alignment with opposing
  // trams. This is a simulation clearance constraint, not an OSM ban.
  // Recheck the available pavement if either source geometry changes.
  const vesletsClearance=new WeakMap();
  function vesletsPinch(e){
    if(typeof RailGeometry==='undefined'||!RailGeometry.nearest||!e.road)return false;
    if(vesletsClearance.has(e))return vesletsClearance.get(e);
    const half=StreetGeometry.width(e.road)/2;
    const car=VehicleGeometry.size('hatch').w;
    const required=VehicleGeometry.size('tram').w+car+.06;
    let blocked=true;
    for(const f of [.5,.6,.7]){
      const rail=RailGeometry.nearest(e.a.x+e.dx*e.len*f,e.a.y+e.dy*e.len*f);
      if(!rail||Math.abs(rail.ux*e.dx+rail.uy*e.dy)<.98||rail.d+half-car>=required){
        blocked=false;break;
      }
    }
    vesletsClearance.set(e,blocked);
    return blocked;
  }
  function avoidVesletsConflict(c,R){
    const link=c.next;
    if(link?.sourceWayId!=='20310067'||!R?.networkTrams?.length||!vesletsPinch(link)||!c.goal)return;
    // Bound the time to clear the far bend, including acceleration.
    // Use current tram motion only as a route preference. Stop-line
    // and footprint checks remain authoritative after the choice.
    const seconds=(c.e.len-c.s+link.len+VehicleGeometry.size(c.kind).l)/Math.max(.1,c.v)+1;
    const reach=VehicleGeometry.size('tram').l+.06;
    const threat=R.networkTrams.some(t=>{
      const x=t.x-link.b.x,y=t.y-link.b.y;
      const along=x*link.dx+y*link.dy,side=Math.abs(x*link.dy-y*link.dx);
      if(along>=-link.len&&along<=0&&side<.4)return t.dx*link.dx+t.dy*link.dy<0;
      const distance=Math.hypot(x,y);
      return distance<reach||(x>0&&t.dx<-.8&&Math.abs(y)<1.2&&(x*t.dx+y*t.dy)<-.95*distance&&
        distance<=reach+seconds*Math.max(0,t.speed||0));
    });
    if(!threat)return;
    const route=planCarRoute(c,link);
    if(route.length){c.routeEdges=route;c.next=route[0];}
  }
  // Look along the whole uninterrupted approach before taking a turn.
  // An opposing tram can enter while the driver is still on the first
  // segment. Include its possible travel before the rear clears the run.
  function railCorridorBusy(c,R){
    const run=c.next?.railPinch||c.next?.railApproach;
    if(!run||c.e.railPinch===run||c.e.railApproach===run||!R?.networkTrams?.length)return false;
    return tramOnRun(run,R.networkTrams,c.e.len-c.s,Math.max(.1,c.v));
  }
  function tramOnRun(run,trams,travel,speed,opposingOnly=false){
    const reach=VehicleGeometry.size('tram').l+.3;
    for(const e of run){
      travel+=e.len;
      const seconds=travel/speed+1;
      for(const t of trams){
        if(opposingOnly&&t.dx*e.dx+t.dy*e.dy>=-.7)continue;
        const x=t.x-e.a.x,y=t.y-e.a.y;
        const along=x*e.dx+y*e.dy,side=Math.abs(x*e.dy-y*e.dx);
        if(along>=-reach&&along<=e.len+reach&&side<.6)return true;
        const d=Math.hypot(t.x-e.b.x,t.y-e.b.y);
        if(d<=reach+seconds*(t.speed||0)&&t.dx*e.dx+t.dy*e.dy<-.7&&
           along>e.len&&side<1.5)return true;
      }
    }
    return false;
  }
  // A revised plan is only intent. It cannot inherit a different
  // crossing's claim, snap the axle onto another curve, or skip a line.
  function adoptRailDetour(c,next,plan=null,reason='tram'){
    const e=c.e,blocked=c.next;
    if(!next||next===blocked||c.parking||c.change||c.mapHold||e.round||
       c.junctions?.has(junctionId(e.b))||!legalTurn(e,next,c.kind)||
       !canLeave(next,c.kind)||!sameCarPose(place(c),place({...c,next})))return false;
    if((e.b.junction||next===e.twin)&&e.len-c.s<entryStopLine(e,next,VehicleGeometry.size(c.kind).l)-1e-6)return false;
    if(INTERLOCK_FAN_TRAVEL_ENABLED&&!pairedFanOptionalRetarget(c,next))return false;
    c.next=next;c.routeEdges=plan;
    c.turn=Math.sign(e.dx*next.dy-e.dy*next.dx);
    recordRecovery(c,reason,'rerouted',blocked);
    recoveryStats.rerouted++;
    return true;
  }
  function divertFromRail(c){
    const e=c.e;
    if(c.junctions?.has(junctionId(e.b))||c.parking||e.round)return;
    for(const turn of e.b.out){
      if(turn===c.next||!reachesExit(turn,c.kind,true)||turn.round||!legalTurn(e,turn,c.kind)||
         !canLeave(turn,c.kind)||reachesExit(e,c.kind)&&!reachesExit(turn,c.kind))continue;
      if(adoptRailDetour(c,turn))return;
    }
  }
  function allowed(e,kind){
    if(e.closed)return false;
    if(e.custom&&(kind==='bus'||kind==='trolleybus'))return false;
    // The single lane crosses the adjacent tram alignment lengthwise.
    // Articulated freight lacks room to wait clear of the track.
    if(kind==='semi'&&e.sourceWayId==='157694430')return false;
    // Botev's southbound strip pinches between the kerb and the
    // opposing rail curve. The trailer cannot clear the outer shoulder.
    if(kind==='semi'&&e.sourceWayId==='317182842')return false;
    if(kind==='semi'&&(StreetGeometry.width(e.road)<.65||e.round&&e.len<.30))return false;
    return true;
  }
  function legalTurn(a,b,kind){
    // A disconnected Rakovski approach in an older map has too
    // little space to reverse clear of the Dondukov tracks.
    if(b.sourceWayId==='22893221'&&b.b.out.length===1&&b.b.out[0]===b.twin&&
       b.len<2*VehicleGeometry.size(kind).l)return false;
    // The Vitosha turn leaves less than a trailer plus signal clearance
    // between the two Pencho Slaveykov crossings. Through traffic stays legal.
    if(kind==='semi'&&(
       a.sourceWayId==='23129354'&&b.sourceWayId==='280653326'||
       a.sourceWayId==='23129609'&&b.sourceWayId==='280653325'))return false;
    // A trailer cannot stage on Botev's .48-tile median without
    // blocking the previous light while waiting for the opposing phase.
    if(kind==='semi'&&a.sourceWayId==='300226733'&&b.sourceWayId==='1198097540')return false;
    if(!allowed(b,kind))return false;
    const dot=a.dx*b.dx+a.dy*b.dy;
    if(a.twin===b)return !a.closed&&!a.round&&!a.one&&kind!=='semi'&&paintedTurnFits(a,b,kind);
    if((a.connector||b.connector)&&a.twin!==b)return !a.closed&&dot>-.5&&paintedTurnFits(a,b,kind);
    return kind!=='semi'||dot>-.15;
  }
  // A van's outer front corner can leave a narrow road even with
  // symmetric lane offsets. Check the unmodified return before the
  // per-pose fallback can disguise an excursion onto the kerb.
  function returnSweepClear(a,b,ao,bo,kind){
    if(Math.abs(ao-bo)<=.04&&kind!=='van'||shortTurn(a,b,ao,bo,kind))return true;
    const j=laneJoin(a,ao,b,bo),from=Math.atan2(a.dy,a.dx);
    for(const [e,off,sign] of [[a,ao,-1],[b,bo,1]]){
      const blend=turnBlend(e,kind);
      for(let i=0;i<=32;i++){
        const f=i/32,w=f*f*(3-2*f),d=f*sign*blend;
        const angle=from-Math.sign(ao+bo)*Math.PI*(.5+.5*sign*w);
        const x=a.b.x+e.dx*d-e.dy*off*w+j.x*(1-w),y=a.b.y+e.dy*d+e.dx*off*w+j.y*(1-w);
        if(!roadClear(kind,x,y,angle))return false;
      }
    }
    return true;
  }
  function paintedTurnFits(a,b,kind){
    const id=`${a.uid}:${b.uid}:${kind}`;
    if(customTurnChecks.has(id))return customTurnChecks.get(id);
    let fits=true;
    for(let index=0;index<a.lanes&&fits;index++){
      const lane=laneOffset(a,index,kind),next=laneOffset(b,lane.idx,kind);
      if(a.twin===b&&!returnSweepClear(a,b,lane.off,next.off,kind)&&
         (boardEdge(a.b)||a.b.out.some(out=>out!==b&&legalTurn(a,out,kind)))){
        fits=false;
        break;
      }
      const entry={e:a,kind,off:lane.off,lane:lane.idx,next:b};
      const exit={e:b,kind,off:next.off,lane:next.idx,prev:a,prevOff:lane.off};
      for(let i=0;i<=8&&fits;i++){
        entry.s=a.len-i*Math.min(a.len,.32)/8;
        exit.s=i*Math.min(b.len,.32)/8;
        for(const car of [entry,exit]){
          const p=place(car);
          if(!roadClear(kind,p.x,p.y,p.ang)){fits=false;break;}
        }
      }
    }
    customTurnChecks.set(id,fits);
    return fits;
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
        if(legalTurn(edge,e,c.kind)&&(c.kind!=='semi'||truckRoute(e))&&(!reachesExit(entry,c.kind)||reachesExit(e,c.kind)))exits.push(e);
      }
      edge=node.out.find(e=>e.round&&e!==edge.twin&&legalTurn(edge,e,c.kind));
    }
    return exits;
  }
  function chooseRoundExit(entry,c){
    const exits=roundExits(entry,c);
    if(!exits.length)return null;
    if(c.goal){
      const ranked=exits.map(e=>({e,d:Math.hypot(e.b.x-c.goal.x,e.b.y-c.goal.y)})).sort((a,b)=>a.d-b.d);
      const near=ranked.filter(q=>q.d<=ranked[0].d+.25);
      return near[Math.floor(hashUnit((c.seed||0)+Math.round(entry.a.x*10000)^Math.round(entry.b.y*10000))*near.length)].e;
    }
    return exits[Math.floor(hashUnit(Math.round(entry.a.x*10000)^Math.round(entry.b.y*10000))*exits.length)];
  }
  // Prune one-way chains into sealed interior stubs before admission.
  // Walk backwards until only paths leading to a boundary or a legal
  // local circuit survive. A two-way dead end can serve local traffic
  // only if this driver's body can make the return turn.
  const continuations=new Map();
  function truckRoute(edge){return canLeave(edge,'semi');}
  function canLeave(edge,kind){
    if(!continuations.has(kind)){
      const choices=new Map(),dead=[];
      for(const e of edges){
        if(!allowed(e,kind))continue;
        const n=boardEdge(e.b)?Infinity:e.b.out.filter(q=>legalTurn(e,q,kind)&&!sealedTreeIngress(q)).length;
        choices.set(e,n);
        if(!n)dead.push(e);
      }
      while(dead.length){
        const e=dead.pop();
        choices.delete(e);
        if(sealedTreeIngress(e))continue;
        for(const p of e.a.incoming){
          const n=choices.get(p);
          if(!n||!Number.isFinite(n)||!legalTurn(p,e,kind))continue;
          choices.set(p,n-1);
          if(n===1)dead.push(p);
        }
      }
      continuations.set(kind,choices);
    }
    return continuations.get(kind).has(edge);
  }
  // Road service owns the vehicle leg only. The caller owns the traveller
  // and any walk from the destination junction to the building.
  const itineraries=new Map();
  let tripNodes=null;
  function finishTrip(c,status){
    const leg=itineraries.get(c);
    if(!leg)return;
    leg.status=status;
    itineraries.delete(c);
    if(status!=='arrived'&&c.goal===leg.goal){
      c.goal=null;c.routeEdges=null;
    }
  }
  function resetTrips(){
    for(const c of itineraries.keys())finishTrip(c,'cancelled');
  }
  function roadTrips(){
    return fleet.filter(c=>!c.retiring).map(c=>{
      const leg=itineraries.get(c),goal=leg?.node||c.goal;
      const routeClass=leg?.activity||goal?.purpose||(c.driverProfile==='delivery'?'delivery':
        c.driverProfile==='service'?'service':c.admittedAt!=null?'through':'local');
      const trip=leg?.trip??c.trip,laneId=c.e.stableId+':lane:'+c.lane;
      const nextLane=c.next&&!c.mapHold?laneOffset(c.next,c.lane,c.kind).idx:null;
      const nextLaneId=nextLane!==null?c.next.stableId+':lane:'+nextLane:null;
      return {vehicleId:c.id,trip,routeId:c.id+':trip:'+trip,routeClass,source:leg?'citizen':'sim',
        slot:leg?.slot??null,targetKey:leg?.targetKey??null,edgeId:c.e.stableId,
        blockedEdgeId:c.mapHold?.blocked?.stableId??null,
        laneId,nextLaneId,connectorId:nextLaneId?laneId+'>'+nextLaneId:null,
        alongTiles:c.s,travelTiles:c.distance,kind:c.kind,variant:c.variant,paint:c.col,
        destination:goal?{x:goal.x,y:goal.y}:null};
    });
  }
  function nearbyTripNodes(b){
    if(!tripNodes){
      tripNodes=new Map();
      for(const node of nodes.values()){
        const cell=Math.floor(node.y)*(GRID+1)+Math.floor(node.x);
        if(!tripNodes.has(cell))tripNodes.set(cell,[]);
        tripNodes.get(cell).push(node);
      }
    }
    const candidates=[];
    for(let y=Math.max(0,b.y-3);y<=Math.min(GRID,b.y+b.h+3);y++)
      for(let x=Math.max(0,b.x-3);x<=Math.min(GRID,b.x+b.w+3);x++){
        for(const node of tripNodes.get(y*(GRID+1)+x)||[]){
          const d=Math.hypot(Math.max(0,b.x-node.x,node.x-b.x-b.w),Math.max(0,b.y-node.y,node.y-b.y-b.h));
          if(d<=3&&node.incoming.some(e=>!e.closed&&!StreetGeometry.underground(e.road)))candidates.push({node,d});
        }
      }
    return candidates.sort((a,b)=>a.d-b.d).slice(0,4);
  }
  function assignRoadTrip(vehicleId,slot){
    if(!world||typeof Citizens==='undefined'||!Number.isInteger(slot)||slot<0||slot>=Citizens.LIMIT)return null;
    const c=fleet.find(q=>q.id===vehicleId);
    if(!c||c.chosen||c.next||c.retiring||c.parking||c.junctions?.size||c.e.closed||c.e.round||
       !['taxi','sedan','hatch'].includes(c.kind)||itineraries.has(c))return null;
    for(const leg of itineraries.values())if(leg.slot===slot)return null;
    const plan=Citizens.plan(world,slot),b=plan?.target;
    if(!b||!world.buildings.includes(b)||b.state==='build')return null;
    for(const {node} of nearbyTripNodes(b)){
      const path=planCarRoute({...c,goal:node});
      if(!path.length||StreetGeometry.underground(path[path.length-1].road))continue;
      c.goal={x:node.x,y:node.y};c.routeEdges=path;c.routeMisses=0;c.retryRouteAt=0;c.roundExit=null;
      c.trip=(c.trip||0)+1;
      const leg={slot,node,goal:c.goal,trip:c.trip,activity:plan.activity,targetKey:plan.targetKey,
        deadline:clock+Citizens.MAX_TRIP_SECONDS,
        building:b,status:'travelling'};
      itineraries.set(c,leg);
      return Object.freeze({vehicleId,slot,targetKey:leg.targetKey,x:node.x,y:node.y,
        get status(){return leg.status;},
        cancel(){if(itineraries.get(c)===leg)finishTrip(c,'cancelled');}});
    }
    return null;
  }
  function chooseDestination(x,y,seed,origin=null,kind='sedan',context=null){
    if(!edges||!edges.length)return null;
    const local=origin?enclosedStreetTree(origin.b):null;
    if(local){
      const goals=[...local].filter(n=>n!==origin.b);
      if(goals.length){const n=goals[Math.floor(hashUnit(seed)*goals.length)];return {x:n.x,y:n.y};}
      return {x:origin.b.x,y:origin.b.y};
    }
    const zone=zoneDestination(x,y,seed,origin,kind,context);
    if(zone)return zone;
    let best=null,bestDistance=-1;
    for(let i=0;i<48;i++){
      const e=tripEdges[Math.floor(hashUnit(seed+i*104729)*tripEdges.length)];
      if(!e||e.closed||origin&&enclosedStreetTree(e.b))continue;
      const n=e.b,d=Math.hypot(n.x-x,n.y-y);
      if(d>bestDistance){bestDistance=d;best={x:n.x,y:n.y};}
      if(d>=8&&hashUnit(seed+i*7919)<.38)return {x:n.x,y:n.y};
    }
    return best;
  }
  let edgeSerial=0;
  // Account for waiting behind rail traffic on shared alignments.
  // Cache by directed edge. Transverse crossings retain their normal cost.
  const railDelay=new WeakMap();
  function railRouteDelay(e){
    if(e.len<1||!e.road||StreetGeometry.underground(e.road)||typeof RailGeometry==='undefined'||!RailGeometry.nearest)return 0;
    if(railDelay.has(e))return railDelay.get(e);
    const off=laneOffset(e,0).off;
    let shared=0;
    for(const f of [.2,.4,.6,.8]){
      const p=RailGeometry.nearest(e.a.x+e.dx*e.len*f-e.dy*off,e.a.y+e.dy*e.len*f+e.dx*off);
      if(p&&p.d<.24&&Math.abs(p.ux*e.dx+p.uy*e.dy)>.94)shared++;
    }
    const delay=shared>=3?Math.min(8,e.len*1.5):0;
    railDelay.set(e,delay);
    return delay;
  }
  // Freeze delays before any car moves. Only sustained queues affect
  // new route choices, so a normal red light cannot cause route churn.
  // Simulated trip preferences only. Every profile uses the same legal
  // turns, signal phases, reservations, braking and clearance checks.
  const queueWeight={patient:.75,normal:1,delivery:1.15,service:1.3};
  function driverProfile(kind,seed){
    if(kind==='semi'||kind==='van')return 'delivery';
    if(kind==='police'||kind==='taxi')return 'service';
    return hashUnit(seed+1709)<.35?'patient':'normal';
  }
  const queueDelay=new Map();
  // Match the existing stop-distance controller (tiles and seconds).
  // After reaction, both cars can brake at the same rate. The static
  // bumper reserve is already excluded from gap. A blocked leader's
  // measured speed can be zero while its controller still asks to move.
  const FOLLOW_BRAKE=.9,FOLLOW_REACTION=.25;
  function followingLimit(gap,speed){
    const margin=FOLLOW_BRAKE*FOLLOW_REACTION;
    return Math.sqrt(margin*margin+speed*speed+2*FOLLOW_BRAKE*Math.max(0,gap))-margin;
  }
  function roadSpeed(e,cruise){
    // Bundled ways generally lack posted speeds. A missing, symbolic or
    // ambiguous value leaves the simulated cruise limit in charge.
    const raw=e.road?.maxspeed;
    if(raw==null)return cruise;
    const m=/^(\d+(?:\.\d+)?)\s*(mph|km\/h)?$/i.exec(String(raw).trim());
    if(!m||!(+m[1]>0))return cruise;
    const kmh=+m[1]*(m[2]?.toLowerCase()==='mph'?1.609344:1);
    return Math.min(cruise,kmh/(3.6*WorldScale.metresPerTile));
  }
  function snapshotQueues(byEdge){
    queueDelay.clear();
    for(const [edge,cars] of byEdge){
      if(cars.length<2)continue;
      let waiting=0,longest=0;
      for(const car of cars){
        if(car.parking||car.retiring||!car.waitReason||!(car.stuck>=2))continue;
        waiting++;
        longest=Math.max(longest,car.stuck);
      }
      // Convert seconds to equivalent travel tiles at the typical
      // .6 tile/s cruise speed, plus two tiles per queued departure.
      // Bound the penalty so the street remains routable.
      if(waiting>=2&&longest>=SIGNAL_CYCLE)
        queueDelay.set(edge,Math.min(32,longest*.6+waiting*2));
    }
  }
  function planCarRoute(c,avoid=null,stats=routeStats,queue=queueDelay){
    stats.plans++;
    const goal=nodes.get(key([c.goal.x,c.goal.y])),start=c.e.b;
    if(!goal||goal===start)return [];
    // Through traffic entering at the boundary needs a route back out.
    // Other trips keep their normal routing, except sealed one-way ingress.
    const weight=queueWeight[c.driverProfile]??1;
    const preserveExit=c.admittedAt!=null&&reachesExit(c.e,c.kind);
    const heap=[],best=new Map([['start',0]]),startState={node:start,prev:c.e,via:null,parent:null,g:0,distance:0,key:'start',f:Math.hypot(start.x-goal.x,start.y-goal.y)};
    const push=q=>{let i=heap.length;heap.push(q);while(i){const p=(i-1)>>1;if(heap[p].f<=q.f)break;heap[i]=heap[p];i=p;}heap[i]=q;};
    const pop=()=>{const q=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){let k=i*2+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1].f<heap[k].f)k++;if(heap[k].f>=last.f)break;heap[i]=heap[k];i=k;}heap[i]=last;}return q;};
    push(startState);let finish=null,visited=0;
    while(heap.length&&visited++<2048){
      const state=pop();if(state.g!==best.get(state.key))continue;
      if(state.node===goal){finish=state;break;}
      for(const e of state.node.out){
        if(e===avoid||e===state.prev.twin||sealedTreeIngress(e)||!legalTurn(state.prev,e,c.kind))continue;
        if(!canLeave(e,c.kind))continue;
        if(preserveExit&&!reachesExit(e,c.kind))continue;
        // A simulated delay must not consume the physical distance budget.
        const distance=state.distance+e.len;if(distance>GRID*2)continue;
        const cost=state.g+e.len+railRouteDelay(e)+weight*(queue.get(e)||0);
        const k=String(e.uid);if(cost>=(best.get(k)??Infinity))continue;
        best.set(k,cost);const h=Math.hypot(e.b.x-goal.x,e.b.y-goal.y);
        push({node:e.b,prev:e,via:e,parent:state,g:cost,distance,key:k,f:cost+h});
      }
    }
    stats.expanded+=visited;
    if(!finish){stats.failed++;return [];}
    const path=[];for(let state=finish;state&&state.parent;state=state.parent)path.push(state.via);
    return path.reverse();
  }
  function queueAhead(c,queue=queueDelay){
    let reach=(c.v||.6)*SIGNAL_CYCLE;
    for(const edge of c.routeEdges){
      if(queue.has(edge))return true;
      if((reach-=edge.len)<0)break;
    }
    return false;
  }
  function nextEdge(c) {
    return planNextEdge(c,null,routeStats,finishTrip);
  }
  function planNextEdge(c,context,stats,finishBlocked) {
    const now=context?.clock??clock,queue=context?.queue??queueDelay;
    const back=c.e.twin,here=c.e.b;
    if(c.routeMisses>=3)finishBlocked(c,'blocked');
    if(!c.goal||c.routeMisses>=3||Math.hypot(here.x-c.goal.x,here.y-c.goal.y)<.001){
      c.trip=(c.trip||0)+1;
      c.goal=chooseDestination(here.x,here.y,(c.seed||0)+c.trip*65537,c.e,c.kind,context);
      c.routeEdges=null;c.roundExit=null;c.routeMisses=0;c.retryRouteAt=0;
    }
    const preserveExit=reachesExit(c.e,c.kind);
    if(c.routeEdges?.some(e=>e.closed||(c.kind==='semi'&&!truckRoute(e))||sealedTreeIngress(e)||(c.admittedAt!=null&&preserveExit&&!reachesExit(e,c.kind)))){
      c.routeEdges=null;c.retryRouteAt=0;
    }
    const existing=c.routeEdges;
    if(c.goal&&c.routeEdges?.[0]?.a!==here&&now>=(c.retryRouteAt||0)){
      c.routeEdges=planCarRoute(c,null,stats,queue);
      if(c.routeEdges.length){c.routeMisses=0;c.retryRouteAt=0;}
      else {
        c.routeMisses=(c.routeMisses||0)+1;
        c.retryRouteAt=now+4+hashUnit(c.seed||0)*2;
      }
    }
    // Reconsider an approaching queue at a real choice point, before
    // signalling or reserving a turn. Keep a full cycle between attempts.
    const plannedNext=c.routeEdges?.[0];
    if(!localResourceActor(c)&&!initialQueueActor(c)&&existing===c.routeEdges&&queue.size&&plannedNext&&c.goal&&!c.chosen&&!c.parking&&!c.junctions?.size&&
       !c.e.round&&!plannedNext.round&&now>=(c.reviewAt||0)&&
       queueAhead(c,queue)&&
       here.out.some(q=>q!==plannedNext&&q!==c.e.twin&&legalTurn(c.e,q,c.kind))){
      c.reviewAt=now+SIGNAL_CYCLE*(c.driverProfile==='patient'?2:1);
      const alternate=planCarRoute(c,null,stats,queue);
      if(alternate.length&&alternate[0]!==plannedNext)c.routeEdges=alternate;
    }
    const route=c.routeEdges||[];
    if(c.e.round){
      const exits=roundExits(c.e,c);
      if(!c.roundExit||!exits.includes(c.roundExit))c.roundExit=route.find(e=>exits.includes(e))||chooseRoundExit(c.e,c);
      if(c.roundExit&&here.out.includes(c.roundExit)&&legalTurn(c.e,c.roundExit,c.kind))return c.roundExit;
      const ring=here.out.filter(e=>e!==back&&e.round&&legalTurn(c.e,e,c.kind));
      if(ring.length)return ring[0];
    }
    const planned=route[0];
    if(planned&&here.out.includes(planned)&&legalTurn(c.e,planned,c.kind)){
      if(planned.round&&!c.e.round){
        const exits=roundExits(planned,c);
        c.roundExit=route.find(e=>exits.includes(e))||chooseRoundExit(planned,c);
      }
      else if(!planned.round&&!c.e.round)c.roundExit=null;
      return planned;
    }
    const opts=here.out.filter(e=>e!==back&&!sealedTreeIngress(e)&&canLeave(e,c.kind)&&
      (!preserveExit||reachesExit(e,c.kind))&&legalTurn(c.e,e,c.kind)&&(!e.round||roundExits(e,c).length>0));
    // At a clipped edge the road continues outside the simulation.
    // Do not turn back into oncoming traffic on the shared rail lane.
    if(!opts.length)return !boardEdge(here)&&here.out.includes(back)&&legalTurn(c.e,back,c.kind)?back:null;
    c.choice=(c.choice||0)+1;const want=hashUnit((c.seed||0)+c.choice*7919);let best=null,bestScore=-Infinity;
    // A short spur cannot fit the car beyond the upstream reservation
    // before it must reverse. Prefer a through street for unplanned trips.
    const shortLimit=2*VehicleGeometry.size(c.kind).l+.22;
    const through=e=>e.b.out.some(out=>out!==e.twin&&legalTurn(e,out,c.kind));
    const preferThrough=opts.length>1&&opts.some(e=>e.len<shortLimit)&&opts.some(through);
    for(const e of opts){
      if(preferThrough&&e.len<shortLimit&&!boardEdge(e.b)&&!through(e))continue;
      const dot=e.dx*c.e.dx+e.dy*c.e.dy;
      const random=hashUnit((c.seed||0)+c.choice*104729+Math.round(e.b.x*1000));
      const progress=c.goal?Math.hypot(here.x-c.goal.x,here.y-c.goal.y)-Math.hypot(e.b.x-c.goal.x,e.b.y-c.goal.y):0;
      const score=(c.goal?progress*2:dot*(want<.7?1:want<.9?.3:-.2))+random*(c.goal?.15:.35);
      if(score>bestScore){bestScore=score;best=e;}
    }
    return best;
  }
  // Immediate, synchronous preview only. No reservation or future commit.
  function previewNextEdge(c){
    const leg=itineraries.get(c),context={clock,queue:new Map(queueDelay),band:demandBand(world)};
    const draft={...c,routeEdges:c.routeEdges?.slice()??c.routeEdges};
    const stats={plans:0,expanded:0,failed:0};
    let itineraryEffect=null;
    const finishBlocked=(actor,status)=>{
      if(!leg)return;
      itineraryEffect=status;
      if(status!=='arrived'&&actor.goal===leg.goal){actor.goal=null;actor.routeEdges=null;}
    };
    const next=planNextEdge(draft,context,stats,finishBlocked);
    const id=e=>e?.stableId??null;
    const fields=Object.freeze({
      trip:draft.trip,goal:draft.goal?Object.freeze({...draft.goal}):null,
      routeEdges:draft.routeEdges?Object.freeze(draft.routeEdges.map(id)):null,
      roundExit:id(draft.roundExit),routeMisses:draft.routeMisses,retryRouteAt:draft.retryRouteAt,
      reviewAt:draft.reviewAt,choice:draft.choice
    });
    return Object.freeze({actorId:c.id,sourceEdge:id(c.e),sourceTrip:c.trip,sourceClock:clock,
      sourceRoadRevision:worldRoadRevision,sourceJunctionRevision:junctionRevision,
      next:id(next),fields,stats:Object.freeze(stats),itineraryEffect});
  }
  // Nominal route decisions at the current clock only: not motion, admission
  // or a promise to retain these choices after the simulation advances.
  // On-demand observation of the actual chosen movement and a nominal suffix.
  // This is not a reservation or movement proof. The caller must retain the
  // actual actor reference; car IDs can be reused after a fleet reset.
  // The nominal suffix is an observation at capture time only, never current
  // authorization. isCurrentSelectedRouteIntent validates the selected source,
  // not planner inputs such as mutable queue context or future route choices.
  const routeIntentActors=new WeakMap();
  function routeIntentSource(c){
    const id=e=>e?.stableId??null;
    return Object.freeze({edge:id(c.e),prev:id(c.prev),next:id(c.next),chosen:!!c.chosen,
      kind:c.kind,s:c.s,distance:c.distance??0,speed:c.speed??0,progressSpeed:c.progressSpeed??0,
      cruise:c.v,lane:c.lane,off:c.off,prevOff:c.prevOff,seed:c.seed,trip:c.trip,
      admittedAt:c.admittedAt??null,driverProfile:c.driverProfile??null,
      choice:c.choice,goal:c.goal?Object.freeze({x:c.goal.x,y:c.goal.y}):null,
      routeEdges:c.routeEdges?Object.freeze(c.routeEdges.map(id)):null,
      routeMisses:c.routeMisses,retryRouteAt:c.retryRouteAt,reviewAt:c.reviewAt,
      roundExit:id(c.roundExit),reviewedExit:!!c.reviewedExit,turn:c.turn});
  }
  function routeIntentActorValid(c){
    return !!c&&fleet.includes(c)&&!c.gone&&!c.parking&&!c.change&&!c.retiring&&!c.mapHold&&
      !c.boarding&&!c.boarders&&['sedan','taxi'].includes(c.kind)&&!!c.e&&
      edges?.includes(c.e)&&!c.e.closed&&!c.e.round&&[c.s,c.e.len,c.distance??0,c.speed??0,c.progressSpeed??0,c.v,c.off].every(Number.isFinite)&&
      c.s>=0&&c.s<=c.e.len&&c.e.len>0&&(c.distance??0)>=0&&(c.speed??0)>=0&&(c.progressSpeed??0)>=0&&c.v>=0&&
      Number.isInteger(c.lane)&&c.lane>=0&&(!c.goal||[c.goal.x,c.goal.y].every(Number.isFinite))&&
      [c.seed,c.trip,c.choice,c.routeMisses,c.retryRouteAt,c.reviewAt,c.admittedAt,c.turn].every(x=>x==null||Number.isFinite(x))&&
      (c.driverProfile==null||typeof c.driverProfile==='string')&&
      (!c.next||edges.includes(c.next))&&(!c.roundExit||edges.includes(c.roundExit))&&
      (!c.prev||edges.includes(c.prev)&&c.prev.b===c.e.a&&Number.isFinite(c.prevOff))&&
      (!c.routeEdges||Array.isArray(c.routeEdges)&&c.routeEdges.length<=2048&&c.routeEdges.every(e=>edges.includes(e)));
  }
  function snapshotRouteIntent(c,bounds={}){
    const revision='route-intent-1';
    const common={revision,actorId:typeof c?.id==='string'?c.id:null,sourceClock:clock,sourceRoadRevision:worldRoadRevision,
      sourceJunctionRevision:junctionRevision,nominalSuffixCurrent:false,clearanceProven:false,admissionSupported:false};
    if(!routeIntentActorValid(c))return Object.freeze({...common,status:'unsupported-source',
      authoritativeNext:null,source:null,nominal:null,ownedJunctions:null});
    const nominal=previewRouteContinuation(c,bounds),source=routeIntentSource(c);
    // The chosen edge is the sole authoritative intent. Even that edge may
    // be rejected by the native admission guards. Future steps are nominal.
    const selected=c.chosen&&c.next&&c.next.a===c.e.b&&!c.next.closed&&
      edges.includes(c.next)&&c.e.b.out.includes(c.next)&&!c.next.round;
    const status=!c.chosen?'unchosen':!c.next?'no-next':selected?'selected':'unresolved';
    const value=Object.freeze({...common,status,authoritativeNext:selected?c.next.stableId:null,
      source,nominal,ownedJunctions:snapshotOwnedJunctionProgress(c)});
    routeIntentActors.set(value,{actor:c,world,edge:c.e,prev:c.prev,next:c.next,goal:c.goal,route:(c.routeEdges||[]).slice(),roundExit:c.roundExit});
    return value;
  }
  function isCurrentSelectedRouteIntent(c,intent){
    const token=intent&&routeIntentActors.get(intent);
    if(!token||token.actor!==c||intent.status!=='selected'||token.world!==world||token.edge!==c.e||token.prev!==c.prev||token.next!==c.next||token.goal!==c.goal||token.roundExit!==c.roundExit||!routeIntentActorValid(c)||
       token.route.length!==(c.routeEdges||[]).length||token.route.some((e,i)=>e!==c.routeEdges[i])||
       intent.revision!=='route-intent-1'||intent.sourceClock!==clock||
       intent.sourceRoadRevision!==worldRoadRevision||intent.sourceJunctionRevision!==junctionRevision)
      return false;
    const selected=c.chosen&&c.next&&edges.includes(c.next)&&c.next.a===c.e.b&&!c.next.closed&&!c.next.round&&c.e.b.out.includes(c.next);
    if((selected?c.next.stableId:null)!==intent.authoritativeNext)return false;
    const source=routeIntentSource(c);
    return JSON.stringify(source)===JSON.stringify(intent.source)&&
      JSON.stringify(snapshotOwnedJunctionProgress(c))===JSON.stringify(intent.ownedJunctions);
  }

  // Dormant until the local shared-admission coordinator is implemented.
  // This private feature is enabled only by deterministic test fixtures.
  const ROAD_STAGE_INTENT_ENABLED=false;
  const roadStageIntents=new WeakMap();
  const BOTEV_ROAD_STAGE=Object.freeze({
    station:2.072213749463703,x:6.226268847995537,y:43.437800049022016,ang:-1.3813161689137492,
    prev:'osm:749217714:segment:0:forward',edge:'osm:936872668:segment:0:forward',
    route:Object.freeze(['442347182','630209977','904431778','287247457','630209981','1054414078','22878513'].map(w=>'osm:'+w+':segment:0:forward'))
  });
  function stageRouteSource(c){
    const t=BOTEV_ROAD_STAGE;
    return c?.kind==='taxi'&&c.e?.stableId===t.edge&&c.prev?.stableId===t.prev&&c.chosen&&
      c.next?.stableId===t.route[0]&&c.lane===0&&Math.abs(c.off-.281)<1e-10&&
      routeIntentActorValid(c)&&Array.isArray(c.routeEdges)&&c.routeEdges[0]===c.next&&
      t.route.every((id,i)=>c.routeEdges[i]?.stableId===id&&!c.routeEdges[i].closed&&!c.routeEdges[i].round&&
        c.routeEdges[i].a===(i?c.routeEdges[i-1]:c.e).b);
  }
  function stageOwnerProgress(c){
    if(!c||!Number.isFinite(c.distance))return null;
    const raw=[...junctionOwners].filter(([,q])=>q.actor===c);
    const o=snapshotOwnedJunctionProgress(c);
    if(!o.complete||o.rows.length!==raw.length||raw.length!==(c.junctions?.size??0))return null;
    if(o.rows.some(r=>r.status!=='measured'||!raw.some(([k,q])=>k===r.junctionId&&q.clearAt===r.clearAt&&c.distance===r.distance)))return null;
    return {count:raw.length,remaining:Math.max(0,...o.rows.map(r=>r.remaining)),keys:raw.map(([k])=>k)};
  }
  function stageIdentityCurrent(c,i){
    return i.world===world&&i.fleet===fleet&&i.roadRevision===worldRoadRevision&&i.junctionRevision===junctionRevision&&
      i.edge===c.e&&i.prev===c.prev&&i.next===c.next&&i.lane===c.lane&&i.off===c.off&&i.prevOff===c.prevOff&&
      i.goal===c.goal&&i.goalX===c.goal?.x&&i.goalY===c.goal?.y&&i.trip===c.trip&&
      i.route.length===c.routeEdges?.length&&i.route.every((e,n)=>e===c.routeEdges[n])&&stageRouteSource(c);
  }
  function requestStageIntention(c,R){
    if(!ROAD_STAGE_INTENT_ENABLED||!c||roadStageIntents.has(c)||!stageRouteSource(c))return null;
    const t=BOTEV_ROAD_STAGE,remaining=t.station-c.s,owner=stageOwnerProgress(c);
    const v=Math.max(c.speed??0,c.progressSpeed??0);
    if(!owner||remaining<0||owner.count&&owner.remaining>=remaining-1e-8||
       remaining<v*v/(2*FOLLOW_BRAKE)+FOLLOW_REACTION*v)return null;
    if(!Array.isArray(R?.peds)||R.peds.length||activePedestrianClaims||
       !Array.isArray(R?.networkTrams)||R.networkTrams.some(q=>q.source!=='sim'||![q.x,q.y,q.ang].every(Number.isFinite)))return null;
    const p=place({...c,s:t.station}),current=place(c);
    if(!roadClear(c.kind,p.x,p.y,p.ang)||Math.hypot(p.x-t.x,p.y-t.y)>1e-10||Math.abs(p.ang-t.ang)>1e-10)return null;
    if(R.networkTrams.some(q=>q.yieldingTo===c.id||vehicleFootprintsOverlap(c.kind,p,'tram',q,.085)||vehicleFootprintsOverlap(c.kind,current,'tram',q,.06)))return null;
    if(fleet.length+buses.length>512)return null;
    const rows=[];
    for(const a of fleet)if(a!==c)rows.push({kind:a.kind,p:place(a)});
    for(const a of buses){
      if(a.source==='live'||a.source==='stale')return null;
      rows.push({kind:a.kind,p:placeBus(a)});
    }
    if(rows.some(q=>!q.p||![q.p.x,q.p.y,q.p.ang].every(Number.isFinite)))return null;
    if([p,current].some(v=>rows.some(q=>vehicleFootprintsOverlap(c.kind,v,q.kind,q.p,.06))))return null;
    const i={world,fleet,roadRevision:worldRoadRevision,junctionRevision,edge:c.e,prev:c.prev,next:c.next,
      lane:c.lane,off:c.off,prevOff:c.prevOff,goal:c.goal,goalX:c.goal?.x,goalY:c.goal?.y,trip:c.trip,
      route:c.routeEdges.slice(),station:t.station,createdAt:clock,draining:owner.count>0,geometryKnown:true,status:owner.count?'draining':'approaching'};
    roadStageIntents.set(c,i);
    return i;
  }
  function stageGeometryCurrent(c,R,i){
    if(!Array.isArray(R?.peds)||R.peds.length||activePedestrianClaims||
       !Array.isArray(R?.networkTrams)||R.networkTrams.some(q=>q.source!=='sim'||![q.x,q.y,q.ang].every(Number.isFinite)))return false;
    const t=BOTEV_ROAD_STAGE,p=place({...c,s:i.station});
    return roadClear(c.kind,p.x,p.y,p.ang)&&Math.hypot(p.x-t.x,p.y-t.y)<1e-10&&Math.abs(p.ang-t.ang)<1e-10&&
      !R.networkTrams.some(q=>q.yieldingTo===c.id||vehicleFootprintsOverlap(c.kind,p,'tram',q,.085));
  }
  function stageIntention(c,R){
    if(!ROAD_STAGE_INTENT_ENABLED)return null;
    const i=roadStageIntents.get(c);
    if(!i)return null;
    if(!stageIdentityCurrent(c,i)||c.s>i.station+1e-8){i.status='invalid-identity';roadStageIntents.delete(c);return null;}
    i.geometryKnown=stageGeometryCurrent(c,R,i);
    if(!i.geometryKnown)i.status='unknown-stage';
    return i;
  }
  function cancelStageIntention(c,i){
    if(!ROAD_STAGE_INTENT_ENABLED||roadStageIntents.get(c)!==i)return false;
    const owner=stageOwnerProgress(c);
    if(!owner||owner.count||!stageIdentityCurrent(c,i)||!i.geometryKnown)return false;
    roadStageIntents.delete(c);
    return true;
  }
  function stageRoom(c,i){
    if(!i||roadStageIntents.get(c)!==i)return Infinity;
    if(!stageIdentityCurrent(c,i)){i.status='invalid-identity';roadStageIntents.delete(c);return Infinity;}
    const owner=stageOwnerProgress(c),remaining=i.station-c.s;
    if(!owner||remaining< -1e-8||owner.count&&owner.remaining>=remaining-1e-8){
      // Never force an owner to stop or expire. Unsupported intention is not admission.
      i.status='unknown-owner-or-station';return Infinity;
    }
    i.draining=owner.count>0;
    if(i.draining){i.status='draining';return Infinity;}
    if(!i.geometryKnown){i.status='unknown-stage';return remaining<=1e-8?0:Math.max(0,remaining);}
    i.status=remaining<=1e-8?'staged':'approaching';
    return Math.max(0,remaining);
  }
  function stageBlocksNewClaim(c){
    if(!ROAD_STAGE_INTENT_ENABLED)return false;
    const i=roadStageIntents.get(c);
    return !!i&&Number.isFinite(stageRoom(c,i));
  }

  // Bounded previous-frame observation; not a clearance or admission proof.
  // Optional native pre-advance caller only. No change to normal routing.
  let interlockIdentity=null,interlockIdentitySerial=0;
  const interlockOrder=(a,b)=>a<b?-1:a>b?1:0;
  function interlockToken(a){
    if(!a||typeof a!=='object')return null;
    interlockIdentity??=new WeakMap();
    let token=interlockIdentity.get(a);
    if(token===undefined){token=++interlockIdentitySerial;interlockIdentity.set(a,token);}
    return token;
  }
  // Current storage observation only. The geometry is the exact native
  // straight receiver interior for this already-committed taxi route.
  // It is neither a route clearance nor a reservation, and may be stale
  // after any actor advances. No speculative pose or owner mutation.

  // Outward interval arithmetic over the exact native fitted control
  // coefficients. The bound includes all possible normal/fallback poses,
  // not proof of pavement continuity or dynamic traffic clearance.
  function interlockRoadBodyBounds(state,lo,hi){
    const e=state?.e,kind=state?.kind;
    if(!e||kind!=='taxi'||state.lane!==0||state.parking||state.change||state.retiring||state.mapHold||state.gone||state.boarding||state.boarders||
       [e,state.prev,state.next].some(q=>q&&(q.closed||q.round||q.custom||!q.road||StreetGeometry.underground(q.road)))||
       ![lo,hi,state.off,e.len,e.dx,e.dy,e.a.x,e.a.y].every(Number.isFinite)||lo<0||hi<lo||hi>e.len||
       ['255117119','96399109'].includes(e.sourceWayId)||easternFork(state.prev,e)||dondukovTurn(state.prev,e))
      return null;
    if(state.prev&&(!Number.isFinite(state.prevOff)||state.prev.b!==e.a)||state.next&&state.next.a!==e.b)return null;
    const dv=new DataView(new ArrayBuffer(8)),finite=Number.isFinite;
    function adjacent(x,d){
      if(!finite(x))throw Error('nonfinite');
      if(x===0)return d*Number.MIN_VALUE;
      dv.setFloat64(0,x);let b=dv.getBigUint64(0);b+=(x>0)===(d>0)?1n:-1n;
      dv.setBigUint64(0,b);const q=dv.getFloat64(0);if(!finite(q))throw Error('overflow');return q;
    }
    const I=x=>[x,x],O=(l,h)=>[adjacent(l,-1),adjacent(h,1)],
      add=(x,y)=>O(x[0]+y[0],x[1]+y[1]),sub=(x,y)=>O(x[0]-y[1],x[1]-y[0]);
    const mul=(x,y)=>{const a=[x[0]*y[0],x[0]*y[1],x[1]*y[0],x[1]*y[1]];return O(Math.min(...a),Math.max(...a));};
    const div=(x,y)=>{if(y[0]<=0&&y[1]>=0)throw Error('division-domain');return mul(x,O(1/y[1],1/y[0]));};
    const union=(a,b)=>a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
    try{
      const dim=VehicleGeometry.size(kind),radius=adjacent(Math.hypot(dim.l+.03,dim.w+.03)+1e-8,1);
      if(![dim.l,dim.w,radius].every(finite)||dim.l<=0||dim.w<=0)return null;
      let center=null,branches=new Set();
      const push=(x,y)=>{center=union(center,[x[0],y[0],x[1],y[1]]);};
      const along=[lo,hi],normal=[-e.dy*state.off,e.dx*state.off],blend=turnBlend(e,kind),offsets=[normal,[0,0]];
      if(!finite(blend)||blend<=0)return null;
      if(state.prev&&lo<blend){const j=laneJoin(state.prev,state.prevOff,e,state.off);offsets.push([j.x,j.y]);}
      const outgoing=state.next?laneOffset(state.next,state.lane,kind).off:null;
      if(state.next&&e.len-hi<blend){const j=laneJoin(e,state.off,state.next,outgoing);offsets.push([j.x,j.y]);}
      const x=add(I(e.a.x),mul(I(e.dx),along)),y=add(I(e.a.y),mul(I(e.dy),along));
      for(const q of offsets){if(!q.every(v=>finite(v)&&Math.abs(v)<=GRID*4))return null;push(add(x,O(q[0],q[0])),add(y,O(q[1],q[1])));}
      branches.add('lane-and-fallback-hull');
      // Interval de Casteljau on a single interval parameter. This is
      // conservative even when weights are correlated, not sampled.
      const bezier=(controls,param,origin)=>{
        if(!param.every(finite)||param[0]<-1e-10||param[1]>1+1e-10||controls.some(q=>!q.every(v=>finite(v)&&Math.abs(v)<=GRID*4)))throw Error('curve-domain');
        const t=param,u=sub(I(1),t);
        const evalAxis=k=>{
          let q=controls.map(p=>I(p[k]));
          while(q.length>1)q=q.slice(0,-1).map((v,j)=>add(mul(u,v),mul(t,q[j+1])));
          return add(I(origin[k]),q[0]);
        };
        push(evalAxis(0),evalAxis(1));
      };
      const corner=(a,b,ao,bo,from,to,approach)=>{
        if(!a||!b)return;
        // Each native corner call uses one side of the junction. The
        // interval-distance form also handles a straddling domain.
        const near=from<=0&&to>=0?0:Math.min(Math.abs(from),Math.abs(to));
        if(near<BOTEV_TRAILER_SPAN){
          const span=offsetTurnSpan(a,b,ao,bo,kind);
          if(span){
            const d0=Math.max(from,-BOTEV_TRAILER_SPAN,-span),d1=Math.min(to,BOTEV_TRAILER_SPAN,span);
            if(d0<=d1){
              if(aksakovTurn(a,b)||dondukovTurn(a,b)||byaloTurn(a,b))throw Error('special-offset');
              const ax=-a.dy*ao,ay=a.dx*ao,bx=-b.dy*bo,by=b.dx*bo,cross=a.dx*b.dy-a.dy*b.dx;
              const d=((bx-ax)*b.dy-(by-ay)*b.dx)/cross;
              if(![d,span].every(finite)||span<=0)throw Error('offset-domain');
              const controls=[[ax-span*a.dx,ay-span*a.dy],[ax+a.dx*d,ay+a.dy*d],[bx+span*b.dx,by+span*b.dy]];
              bezier(controls,div(add([d0,d1],I(span)),I(span+span)),[a.b.x,a.b.y]);
              branches.add('quadratic-offset');
            }
          }
        }
        if(near<MAX_TURN_SPAN){
          const curve=shortTurn(a,b,ao,bo,kind);
          if(curve&&(approach?to>-curve.entry:from<curve.exit)){
            const c=fittedRoadCurveControls.get(curve);
            if(!c||c.entry!==curve.entry||c.exit!==curve.exit||c.origin[0]!==a.b.x||c.origin[1]!==a.b.y)throw Error('unknown-fitted-curve');
            const z0=Math.max(from,-c.entry),z1=Math.min(to,c.exit);
            if(z1<z0||!(c.entry>0&&c.exit>0))throw Error('fit-domain');
            let f=div(add([z0,z1],I(c.entry)),I(c.entry+c.exit));
            if(c.acrossTrack)f=mul(f,add(I(.18),mul(I(.82),mul(f,f))));
            bezier(c.controls,f,c.origin);branches.add('fitted-cubic');
          }
        }
      };
      if(state.prev)corner(state.prev,e,state.prevOff,state.off,lo,hi,false);
      if(state.next)corner(e,state.next,state.off,outgoing,lo-e.len,hi-e.len,true);
      if(!center||!center.every(finite))return null;
      // Floating evaluation of the native direct Bernstein polynomial
      // differs from de Casteljau. Add explicit conservative roundoff
      // margin for this bounded local map and finite coefficients.
      const pad=1e-8;
      if(center.some(v=>Math.abs(v)>GRID*4))return null;
      center=[adjacent(center[0]-pad,-1),adjacent(center[1]-pad,-1),adjacent(center[2]+pad,1),adjacent(center[3]+pad,1)];
      const box=Object.freeze([adjacent(center[0]-radius-pad,-1),adjacent(center[1]-radius-pad,-1),
        adjacent(center[2]+radius+pad,1),adjacent(center[3]+radius+pad,1)]);
      return Object.freeze({center:Object.freeze(center),box,branches:Object.freeze([...branches])});
    }catch{return null;}
  }
  function interlockMovementBundle(a){
    // Use native movement shape builder; caches may populate with exact
    // deterministic geometry, never alter actual claims or route state.
    let m=vehicleMovement(a,a.e.b,null);
    if(!m)return null;
    m=augmentBotevEntryMovement(a,a.e.b,m);
    if(Object.hasOwn(m,'bounds')){
      if(!pairedDerivedBoundsValid(m))return null;
      const {bounds,...shape}=m;m=shape;
    }
    if(Object.keys(m).some(k=>!['radius','segments','strips','railTurn','railSweep','simOnlySweep','railApproach','turnExit','railExtension'].includes(k))||
       !Number.isFinite(m.radius)||m.radius<=0||!Array.isArray(m.segments)||m.segments.length!==2||
       !Array.isArray(m.strips)||m.strips.length!==2)return null;
    const rect=p=>{
      if(!p||![p.x,p.y,p.ang,p.halfLength,p.halfWidth,p.pad].every(Number.isFinite)||p.halfLength<0||p.halfWidth<0||p.pad<0)return null;
      const l=p.halfLength+p.pad,w=p.halfWidth+p.pad,x=Math.abs(Math.cos(p.ang))*l+Math.abs(Math.sin(p.ang))*w,
        y=Math.abs(Math.sin(p.ang))*l+Math.abs(Math.cos(p.ang))*w;
      return [p.x-x-1e-8,p.y-y-1e-8,p.x+x+1e-8,p.y+y+1e-8];
    };
    const boxes=[];
    for(let n=0;n<2;n++){
      const seg=m.segments[n],strip=m.strips[n];
      if(!Array.isArray(seg)||seg.length!==2||seg.some(p=>![p.x,p.y].every(Number.isFinite)))return null;
      if(strip===null)boxes.push([Math.min(...seg.map(p=>p.x))-m.radius-1e-8,Math.min(...seg.map(p=>p.y))-m.radius-1e-8,
        Math.max(...seg.map(p=>p.x))+m.radius+1e-8,Math.max(...seg.map(p=>p.y))+m.radius+1e-8]);
      else {const b=rect(strip);if(!b)return null;boxes.push(b);}
    }
    if(m.railSweep){const b=rect(m.railSweep);if(!b)return null;boxes.push(b);}
    const freezeRect=p=>p&&Object.freeze({...p});
    const movement=Object.freeze({...m,segments:Object.freeze(m.segments.map(seg=>Object.freeze(seg.map(freezeRect)))),
      strips:Object.freeze(m.strips.map(freezeRect)),...(m.railSweep?{railSweep:freezeRect(m.railSweep)}:{})});
    // This scalar extends measured native ownership, not the shape AABB.
    // A coordinator must retain the full road corridor until actual
    // measured ownership and physical rear clearance, not release on it.
    const ext=a.e.sourceWayId==='904431778'&&a.next.sourceWayId==='287247457'?Math.max(m.railExtension||0,BOTEV_EXIT_RAIL_EXTENSION):m.railExtension||0;
    return Object.freeze({movement,boxes:Object.freeze(boxes.map(Object.freeze)),maximumRailExtension:ext,extensionIsOwnershipDistance:true});
  }
  function captureInterlockRoadCorridor(c){
    const fail=reason=>Object.freeze({complete:false,reason,clearanceProven:false,admissionSupported:false});
    if(!ROAD_STAGE_INTENT_ENABLED||!fleet.includes(c))return fail('actor-unavailable');
    const i=roadStageIntents.get(c),own=stageOwnerProgress(c);
    if(!i||!stageIdentityCurrent(c,i)||!i.geometryKnown||!own||own.count||Math.abs(c.s-i.station)>1e-8||
       ![c.speed,c.progressSpeed].every(v=>Number.isFinite(v)&&v>=0&&v<=.02))return fail('stage-not-stationary-and-claim-free');
    const rows=[],moves=[],route=[c.e,...c.routeEdges.slice(0,7)];
    let a={...c},total=0,required=0,receiver=null;
    for(let n=0;n<7;n++){
      const e=route[n],next=route[n+1],end=n===6?2.9:e?.len;
      if(!e||!Number.isFinite(end)||a.e!==e||!next||next.a!==e.b||!legalTurn(e,next,c.kind)||end<a.s||end>e.len)return fail('route-geometry');
      a.next=next;a.chosen=true;
      const length=end-a.s,N=Math.max(1,Math.ceil(length/.05));
      if(rows.length+N>256||total+length>12)return fail('route-bound');
      for(let j=0;j<N;j++){
        const lo=a.s+length*j/N,hi=j===N-1?end:a.s+length*(j+1)/N;
        const chosen=interlockRoadBodyBounds(a,lo,hi),unchosen=n?interlockRoadBodyBounds({...a,next:null,chosen:false},lo,hi):chosen;
        if(!chosen||!unchosen)return fail('continuous-road-branch-unknown:'+e.stableId);
        const box=Object.freeze([Math.min(chosen.box[0],unchosen.box[0]),Math.min(chosen.box[1],unchosen.box[1]),
          Math.max(chosen.box[2],unchosen.box[2]),Math.max(chosen.box[3],unchosen.box[3])]);
        rows.push(Object.freeze({edge:e.stableId,lo,hi,box,chosen,unchosen}));
      }
      if(n<6){
        const m=interlockMovementBundle(a);
        if(!m)return fail('native-movement-unknown:'+e.stableId);
        const dim=VehicleGeometry.size(c.kind),margin=Math.max(e.b.throughMargin||0,e.sourceWayId==='630209977'?.25:.22);
        const threshold=total+e.len-a.s+dim.l+margin+m.maximumRailExtension;
        if(!Number.isFinite(threshold))return fail('native-threshold-unknown');
        required=Math.max(required,threshold);
        moves.push(Object.freeze({edge:e.stableId,next:next.stableId,node:junctionId(e.b),threshold,...m}));
      }else{
        const stop=Math.max(entryStopLine(e,next,VehicleGeometry.size(c.kind).l,e.len-end),VehicleGeometry.size(c.kind).l+(e.b.throughMargin||0));
        if(!Number.isFinite(stop)||end>e.len-stop||total+length<required+.025)return fail('receiver-too-short');
        receiver=Object.freeze({edge:e.stableId,s:end,station:total+length,staticStop:stop});
      }
      total+=length;
      const l=laneOffset(next,a.lane,a.kind);
      if(!l||!Number.isInteger(l.idx)||!Number.isFinite(l.off))return fail('route-lane-unknown');
      a={...a,e:next,prev:e,prevOff:a.off,lane:l.idx,off:l.off,s:0,next:null,chosen:false};
    }
    return Object.freeze({complete:true,reason:null,actorId:c.id,generation:interlockToken(c),clock,worldRoadRevision,junctionRevision,
      rows:Object.freeze(rows),moves:Object.freeze(moves),receiver,maximumNominalClaimThreshold:required,
      knownRouteOnly:true,pavementContinuousProven:false,clearanceProven:false,admissionSupported:false});
  }

  // Native offers and acknowledgments are diagnostic until a paired
  // source-owned certificate can authorize a bounded stop. No caller
  // may supply a cap, claim, or movement. Disabled path allocates none.
  const INTERLOCK_NATIVE_OFFERS_ENABLED=false;
  let nativeRoadOfferActor=null,nativeRoadOfferRoute=null,nativeRoadOfferCurrent=null,nativeRoadOfferLast=null;
  function clearNativeRoadOffers(){nativeRoadOfferActor=null;nativeRoadOfferRoute=null;nativeRoadOfferCurrent=null;nativeRoadOfferLast=null;}
  function nativeRoadOfferLifecycle(){if(nativeRoadOfferActor&&!nativeRoadOfferValid(nativeRoadOfferActor))clearNativeRoadOffers();}
  function requestNativeRoadOffers(c){
    if(!INTERLOCK_NATIVE_OFFERS_ENABLED||nativeRoadOfferActor)return false;
    const proof=captureInterlockRoadCorridor(c);
    if(!proof.complete)return false;
    nativeRoadOfferActor=c;
    nativeRoadOfferRoute={world,fleet,goal:c.goal,goalX:c.goal?.x,goalY:c.goal?.y,trip:c.trip,
      revision:worldRoadRevision,junctionRevision,route:[c.e,...c.routeEdges],startDistance:c.distance,
      stopDistance:c.distance+proof.receiver.station,terminal:proof.receiver,proof};
    return true;
  }
  function nativeRoadOfferValid(c){
    const q=nativeRoadOfferRoute;
    if(!q||c!==nativeRoadOfferActor||!fleet.includes(c)||world!==q.world||fleet!==q.fleet||
       q.revision!==worldRoadRevision||q.junctionRevision!==junctionRevision||q.goal!==c.goal||
       q.goalX!==c.goal?.x||q.goalY!==c.goal?.y||q.trip!==c.trip||!Number.isFinite(c.distance)||
       c.kind!=='taxi'||c.lane!==0||c.parking||c.change||c.retiring||c.mapHold||c.gone||c.boarding||c.boarders)return false;
    const index=q.route.indexOf(c.e);
    return index>=0&&q.route.lastIndexOf(c.e)===index&&Array.isArray(c.routeEdges)&&
      c.routeEdges.length===q.route.length-index-1&&c.routeEdges.every((e,n)=>e===q.route[index+n+1])&&
      (!c.chosen||c.next===q.route[index+1]);
  }
  function nativeRoadOfferBegin(c,step){
    if(c!==nativeRoadOfferActor)return;
    const valid=nativeRoadOfferValid(c),own=stageOwnerProgress(c);
    nativeRoadOfferCurrent={actor:c,sourceClock:clock,railClock:typeof Trams!=='undefined'?Trams.clock:null,step,generation:interlockToken(c),sourceDistance:c.distance,
      sourceEdge:c.e?.stableId??null,sourceS:c.s,valid:valid&&!!own,
      stopRemaining:valid?nativeRoadOfferRoute.stopDistance-c.distance:null,
      ownRemaining:own?.remaining??null,claims:[],overflow:false,offered:null};
  }
  function nativeRoadClaimObservation(actor,id,clearance,renewal){
    const q=nativeRoadOfferCurrent;
    if(!q||q.actor!==actor||q.sourceClock!==clock)return;
    if(q.claims.length>=32){q.overflow=true;return;}
    const valid=Number.isFinite(clearance)&&clearance>=0,remaining=nativeRoadOfferRoute.stopDistance-actor.distance;
    const fits=!renewal&&q.valid&&nativeRoadOfferValid(actor)&&valid&&Number.isFinite(remaining)&&clearance<=remaining-1e-8;
    q.claims.push(Object.freeze({id,renewal,requestedClearance:valid?clearance:null,
      requestedAtDistance:actor.distance,remainingToStop:remaining,fitsNewClaim:fits,actualMeasuredClearAt:junctionOwners.get(id)?.clearAt??null}));
  }
  function nativeRoadOfferAmount(c,advance){
    const q=nativeRoadOfferCurrent;
    if(q?.actor===c&&q.sourceClock===clock)q.offered=Number.isFinite(advance)&&advance>=0?advance:null;
  }
  function nativeRoadOfferFinish(){
    const q=nativeRoadOfferCurrent;
    if(!q)return;
    const c=q.actor,own=stageOwnerProgress(c),actual=c.distance-q.sourceDistance;
    nativeRoadOfferLast=Object.freeze({key:'road:'+c.id,generation:q.generation,sourceClock:q.sourceClock,sourceRailClock:q.railClock,commonPreadvanceFrame:false,temporalCoherenceProven:false,step:q.step,
      sourceDistance:q.sourceDistance,sourceEdge:q.sourceEdge,sourceS:q.sourceS,sourceValid:q.valid,
      stopRemaining:q.stopRemaining,ownRemaining:q.ownRemaining,offered:q.offered,
      actual:Number.isFinite(actual)?actual:null,afterEdge:c.e?.stableId??null,afterS:c.s,
      afterDistance:c.distance,afterValid:nativeRoadOfferValid(c),afterOwnCount:own?.count??null,
      claims:Object.freeze(q.claims),complete:!!own&&q.valid&&nativeRoadOfferValid(c)&&!q.overflow&&q.offered!==null&&Number.isFinite(actual),
      admissionSupported:false,capApplied:false});
    nativeRoadOfferCurrent=null;
  }
  function nativeRoadOfferObservation(){return nativeRoadOfferLast;}

  // Controlled rolling pair, never enabled by default. The private
  // rail coordinator issues only source-derived cap acknowledgments.
  const INTERLOCK_PAIRED_ROAD_ENABLED=false;
  let pairedRoad=null;
  function pairedReceiverPose(c,proof){
    const route=[c.e,...c.routeEdges];
    const e=route[6],prev=route[5],next=route[7];
    if(!e||!prev||!next||e.stableId!==proof.receiver.edge||proof.receiver.s!==2.9)return null;
    const lane=laneOffset(e,c.lane,c.kind),pLane=laneOffset(prev,c.lane,c.kind);
    if(lane.idx!==0||pLane.idx!==0||![lane.off,pLane.off].every(Number.isFinite))return null;
    const a={...c,e,prev,next,chosen:true,s:proof.receiver.s,lane:lane.idx,off:lane.off,prevOff:pLane.off};
    const p=place(a),q=place({...a,next:null,chosen:false});
    if(![p.x,p.y,p.ang,q.x,q.y,q.ang].every(Number.isFinite)||
       !roadClear(c.kind,p.x,p.y,p.ang)||!roadClear(c.kind,q.x,q.y,q.ang))return null;
    // Exact current closed one-car index provides the occupancy evidence,
    // separately from the native painted pose and continuous body enclosure.
    return Object.freeze({edge:e.stableId,s:a.s,chosen:Object.freeze({x:p.x,y:p.y,ang:p.ang}),
      unchosen:Object.freeze({x:q.x,y:q.y,ang:q.ang})});
  }
  // Explicit finite queue acquisition; only the foremost source-native
  // approach actor may consume the common corridor. The waiters are
  // participants with their own pre-entry stop leases, not foreign omissions.
  const INTERLOCK_INITIAL_QUEUE_ENABLED=false;
  let initialQueue=null;
  const initialQueueWaiter=c=>INTERLOCK_INITIAL_QUEUE_ENABLED&&initialQueue?.waiters.find(r=>r.actor===c);
  const initialQueueActor=c=>INTERLOCK_INITIAL_QUEUE_ENABLED&&initialQueue&&(initialQueue.leader===c||!!initialQueueWaiter(c));
  function initialQueueIdentity(q,r){
    const c=r.actor;
    return fleet===q.fleet&&world===q.world&&q.roadRevision===worldRoadRevision&&q.junctionRevision===junctionRevision&&fleet.includes(c)&&
      interlockToken(c)===r.generation&&c.e===r.edge&&c.prev===r.prev&&c.next===r.next&&c.chosen&&c.kind==='taxi'&&c.lane===r.lane&&c.off===r.off&&c.prevOff===r.prevOff&&
      c.goal===r.goal&&c.goal?.x===r.goalX&&c.goal?.y===r.goalY&&c.trip===r.trip&&Array.isArray(c.routeEdges)&&
      c.routeEdges.length===r.suffix.length&&c.routeEdges.every((e,k)=>e===r.suffix[k])&&c.nextParkingAt===Infinity&&!itineraries.has(c)&&
      !c.parking&&!c.change&&!c.retiring&&!c.gone&&!c.mapHold&&!c.boarding&&!c.boarders&&Number.isFinite(c.s)&&Number.isFinite(c.distance)&&
      [c.speed,c.progressSpeed,c.distance].every(v=>Number.isFinite(v)&&v>=0)&&c.s>=r.sourceS&&c.s<=r.stop+1e-8&&Math.abs(c.distance-r.sourceDistance-(c.s-r.sourceS))<=1e-8;
  }
  function initialQueueRoom(c){
    const r=initialQueueWaiter(c);if(!r)return Infinity;
    if(!initialQueueIdentity(initialQueue,r))throw Error('controlled initial queue source drift');
    const own=stageOwnerProgress(c);
    if(!own||own.count)throw Error('controlled initial queue unexpected waiter ownership');
    return Math.max(0,r.stop-c.s);
  }
  function initialQueuePrearm(R){
    if(!INTERLOCK_INITIAL_QUEUE_ENABLED||initialQueue||fleet.length!==3||buses.length||junctionOwners.size||activePedestrianClaims||
       !Array.isArray(R?.peds)||R.peds.length||!Array.isArray(R.networkTrams)||R.networkTrams.length||
       !Array.isArray(SofiaLive.simulationRows)||SofiaLive.simulationRows.length)return false;
    const actors=fleet.slice().sort((a,b)=>b.s-a.s),[leader,...waiters]=actors,edge=leader.e,next=leader.next;
    if(new Set(actors).size!==3||new Set(actors.map(c=>c.id)).size!==3||actors.some(c=>typeof c.id!=='string'||!c.id)||
       !edge||!next||edge.stableId!==BOTEV_ROAD_STAGE.prev||next.stableId!==BOTEV_ROAD_STAGE.edge||
       actors.some(c=>c.e!==edge||c.next!==next||!c.chosen||c.kind!=='taxi'||c.lane!==0||c.nextParkingAt!==Infinity||
         itineraries.has(c)||c.parking||c.change||c.retiring||c.gone||c.mapHold||c.boarding||c.boarders||
         ![c.s,c.speed,c.progressSpeed,c.distance,c.off,c.prevOff].every(Number.isFinite)||c.s<0||c.s>edge.len||
         c.speed<0||c.progressSpeed<0||c.distance<0||!c.goal||![c.goal.x,c.goal.y].every(Number.isFinite)||c.trip==null||
         !c.prev||c.prev.b!==edge.a||!legalTurn(edge,next,c.kind)||!canLeave(next,c.kind)||
         !Array.isArray(c.routeEdges)||c.routeEdges[0]!==next||!BOTEV_ROAD_STAGE.route.every((id,i)=>c.routeEdges[i+1]?.stableId===id)||
         c.routeEdges.some((e,i)=>!e||!edges.includes(e)||e.closed||e.round||e.a!==(i?c.routeEdges[i-1]:edge).b)||
         !stageOwnerProgress(c)||stageOwnerProgress(c).count))return false;
    const plans=[];
    for(const c of waiters){
      const dim=VehicleGeometry.size(c.kind),v=Math.max(c.speed,c.progressSpeed),
        from=c.s+v*v/(2*FOLLOW_BRAKE)+FOLLOW_REACTION*v+.025,limit=edge.len-dim.l;
      if(!Number.isFinite(from)||from>=limit)return false;
      const N=Math.ceil((limit-from)/.025);if(N>128)return false;
      let plan=null;
      for(let j=N;j>=0;j--){
        const stop=j===N?limit:from+(limit-from)*j/N,line=entryStopLine(edge,next,dim.l,edge.len-stop);
        if(!Number.isFinite(line)||line<0||edge.len-stop<Math.max(line,dim.l+(edge.b.throughMargin||0),dim.l+(edge.b.mergeSetback||0)))continue;
        const body=interlockRoadBodyBounds(c,Math.max(c.s,stop-1e-8),stop),reach=interlockRoadBodyBounds(c,c.s,stop),pose=place({...c,s:stop});
        if(!body||!reach||!roadClear(c.kind,pose.x,pose.y,pose.ang)||plans.some(q=>!localResourceDisjoint([q.box],[body.box,reach.box])))continue;
        if(plans.length&&stop>=plans.at(-1).stop)continue;
        plan={actor:c,generation:interlockToken(c),edge,prev:c.prev,next,lane:c.lane,off:c.off,prevOff:c.prevOff,goal:c.goal,goalX:c.goal.x,goalY:c.goal.y,
          trip:c.trip,suffix:c.routeEdges.slice(),sourceS:c.s,sourceDistance:c.distance,stop,box:body.box,reach:reach.box,arrived:false};
        break;
      }
      if(!plan)return false;plans.push(plan);
    }
    // Same-lane moving road actors retain native following/collision
    // controls; overlapping time-independent approach envelopes are
    // not simultaneous occupancy proof. No rail exists during this
    // controlled prearm; exact stationary slots are checked before grant.
    const current=actors.map(c=>interlockRoadBodyBounds(c,c.s,c.s));
    if(current.some(r=>!r)||current.some((r,i)=>current.slice(i+1).some(b=>!localResourceDisjoint([r.box],[b.box])))||
       plans.some((r,i)=>!localResourceDisjoint([r.box],current.slice(i+2).map(b=>b.box))))return false;
    initialQueue={world,fleet,roadRevision:worldRoadRevision,junctionRevision,leader,leaderGeneration:interlockToken(leader),waiters:plans,offer:null,claims:new Map(),transitions:[],lastEdge:null,lastDistance:null,required:[]};
    return true;
  }
  function initialQueuePost(){
    const q=initialQueue;if(!q)return;
    for(const r of q.waiters){
      if(!initialQueueIdentity(q,r)||stageOwnerProgress(r.actor)?.count!==0)throw Error('controlled initial queue waiter drift');
      const c=r.actor;
      if(!r.arrived&&Math.abs(c.s-r.stop)<=1e-8&&c.speed<=.02&&c.progressSpeed<=.02){
        const b=interlockRoadBodyBounds(c,c.s,c.s),p=place(c);
        if(!b||b.box.some((v,i)=>i<2?v<r.box[i]:v>r.box[i])||!roadClear(c.kind,p.x,p.y,p.ang)||c.distance<=r.sourceDistance)
          throw Error('controlled initial queue stationary slot invalid');
        r.arrived=Object.freeze({s:c.s,distance:c.distance,clock});
      }
      if(r.arrived&&(c.s!==r.arrived.s||c.distance!==r.arrived.distance))throw Error('controlled initial queue waiter moved after ACK');
    }
    if(q.offer&&['road','receiver'].includes(pairedRoad?.status)){
      const c=q.leader,k=q.route.indexOf(q.lastEdge),to=q.route.indexOf(c.e);
      if(c.e!==q.lastEdge){
        if(to!==k+1||q.transitions.length!==k||c.distance<=q.lastDistance)throw Error('controlled initial queue lead transition');
        q.transitions.push(Object.freeze({occurrence:k,from:q.lastEdge.stableId,to:c.e.stableId,distance:c.distance,clock}));q.lastEdge=c.e;
      }
      q.lastDistance=c.distance;
      for(const row of q.claims.values())if(row.releasedAt===null&&junctionOwners.get(row.id)?.actor!==q.leader){
        if(q.leader.distance<row.clearAt-1e-8)throw Error('controlled initial queue premature lead owner release');row.releasedAt=q.leader.distance;
      }
    }
  }
  function initialQueueRoster(c,frame=null){
    const q=initialQueue;
    if(!q||q.leader!==c||fleet.length!==3||!fleet.includes(c)||interlockToken(c)!==q.leaderGeneration||
       world!==q.world||fleet!==q.fleet||worldRoadRevision!==q.roadRevision||junctionRevision!==q.junctionRevision||
       !q.waiters.every(r=>r.arrived&&initialQueueIdentity(q,r)&&stageOwnerProgress(r.actor)?.count===0&&
         r.actor.s===r.arrived.s&&r.actor.distance===r.arrived.distance&&r.actor.speed<=.02&&r.actor.progressSpeed<=.02))return false;
    if(frame&&(!frame.observationComplete||frame.counts.cars!==3||frame.rows.length!==3||
       ![c,...q.waiters.map(r=>r.actor)].every(a=>frame.rows.some(v=>v.key==='road:'+a.id&&v.generation===interlockToken(a)))||
       frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows))return false;
    return true;
  }
  function initialQueueRoadOffer(R,epoch,observations){
    const q=initialQueue,c=q?.leader;
    if(!INTERLOCK_INITIAL_QUEUE_ENABLED||!q||q.offer||pairedRoad||!INTERLOCK_NATIVE_OFFERS_ENABLED||
       buses.length||activePedestrianClaims||junctionOwners.size||R?.peds?.length!==0||!Array.isArray(observations)||observations.length)return null;
    const frame=captureInterlockRoadFrame(R,epoch,observations);
    if(!initialQueueRoster(c,frame)||frame.claims.length)return null;
    const proof=captureInterlockRoadCorridor(c);
    if(!proof.complete)return null;
    const road=proof.rows.map(r=>r.box).concat(proof.moves.flatMap(m=>m.boxes)),waiters=Object.freeze(q.waiters.map(r=>r.box));
    if(!localResourceDisjoint(road,waiters))return null;
    const receiver=pairedReceiverPose(c,proof),anchor=roadStageIntents.get(c),roadBox=interlockRoadBodyBounds(c,c.s,c.s);
    if(!receiver||!anchor||!roadBox||!requestNativeRoadOffers(c))return null;
    const offer=Object.freeze({key:'road:'+c.id,generation:proof.generation,epoch,sourceClock:clock,stageBox:roadBox.box,
      receiverBox:proof.rows.at(-1).box,receiver,proof,stopDistance:nativeRoadOfferRoute.stopDistance,queueWaiters:waiters});
    q.route=[c.e,...c.routeEdges.slice(0,6)];q.required=proof.moves.filter((m,k)=>q.route[k].b.junction||q.route[k+1]===q.route[k].twin).map(m=>m.node);
    q.lastEdge=c.e;q.lastDistance=c.distance;q.offer=offer;pairedRoad={actor:c,anchor,offer,status:'staged',permit:null,firstDistance:c.distance,receiverAck:null,initialQueue:true};return offer;
  }
  function initialQueueClaimReceipt(actor,id,record){
    const q=initialQueue;if(!q?.offer||actor!==q.leader||pairedRoad?.status!=='road')return;
    const k=q.route.indexOf(actor.e),m=q.offer.proof.moves[k];
    if(!m||m.node!==id||q.claims.has(id)||!Number.isFinite(record.clearAt))throw Error('controlled initial queue duplicate/unknown lead owner');
    q.claims.set(id,{id,occurrence:k,clearAt:record.clearAt,releasedAt:null});
  }
  function initialQueueLeadComplete(c){
    const q=initialQueue;return !!q?.offer&&q.leader===c&&q.transitions.length===q.offer.proof.moves.length&&
      q.required.every(id=>q.claims.has(id))&&[...q.claims.values()].every(r=>r.releasedAt!==null&&r.releasedAt>=r.clearAt-1e-8);
  }
  function initialQueueObservation(){
    const q=initialQueue;return q?Object.freeze({leader:q.leader.id,offer:q.offer,required:Object.freeze(q.required.slice()),transitions:Object.freeze(q.transitions.slice()),waiters:Object.freeze(q.waiters.map(r=>Object.freeze({id:r.actor.id,sourceS:r.sourceS,sourceDistance:r.sourceDistance,stop:r.stop,arrived:r.arrived,box:r.box,reach:r.reach}))),claims:Object.freeze([...q.claims.values()].map(r=>Object.freeze({...r})))}):null;
  }
  function pairedRoadOffer(R,epoch,observations){
    if(INTERLOCK_INITIAL_QUEUE_ENABLED&&initialQueue)return initialQueueRoadOffer(R,epoch,observations);
    if(!INTERLOCK_PAIRED_ROAD_ENABLED||pairedRoad||!INTERLOCK_NATIVE_OFFERS_ENABLED||
       fleet.length!==1||buses.length||!Array.isArray(observations)||observations.length||
       !Array.isArray(R?.peds)||R.peds.length||activePedestrianClaims||junctionOwners.size)return null;
    const c=fleet[0],proof=captureInterlockRoadCorridor(c);
    if(!proof.complete)return null;
    const frame=captureInterlockRoadFrame(R,epoch,observations);
    if(!frame.observationComplete||frame.rows.length!==1||frame.rows[0].key!=='road:'+c.id||
       frame.rows[0].generation!==proof.generation||frame.claims.length||frame.counts.cars!==1||
       frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows)return null;
    const receiver=pairedReceiverPose(c,proof);
    if(!receiver||!requestNativeRoadOffers(c))return null;
    const anchor=roadStageIntents.get(c),roadBox=interlockRoadBodyBounds(c,c.s,c.s);
    if(!anchor||!roadBox){clearNativeRoadOffers();return null;}
    const endpoint=proof.rows.at(-1);
    const offer=Object.freeze({key:'road:'+c.id,generation:proof.generation,epoch,sourceClock:clock,
      stageBox:roadBox.box,receiverBox:endpoint.box,receiver,proof,stopDistance:nativeRoadOfferRoute.stopDistance});
    pairedRoad={actor:c,anchor,offer,status:'staged',permit:null,firstDistance:c.distance,receiverAck:null};
    return offer;
  }
  function pairedRoadRefused(offer){
    if(pairedRoad?.offer!==offer||pairedRoad.status!=='staged')return false;
    if(pairedRoad.initialQueue){if(initialQueue?.offer!==offer)return false;initialQueue.offer=null;}
    // No rail cap was installed. Preserve the independently native stage.
    clearNativeRoadOffers();pairedRoad=null;return true;
  }
  const INTERLOCK_PAIRED_COMPOSITE_ENABLED=false;
  function pairedCompositeProof(c){
 const fail=(reason,detail={})=>({complete:false,reason,...detail});
 if(!pairedReceiverCurrent(pairedRoad,c)||!c.chosen||!c.next)return fail('stationary-or-native-choice');
 const e=c.e,link=c.next;
 const info=q=>({edge:q.stableId,len:q.len,through:q.b.throughMargin??0,merge:q.b.mergeSetback??0,signal:!!q.b.signal});
 if(!legalTurn(e,link,c.kind)||!canLeave(link,c.kind)||link.a!==e.b||link.round||link.closed||link.custom)return fail('native-link-invalid',{link:info(link)});
 // The native planned branch can select any legal graph edge, not just
 // fallback opts; include legal back even when canLeave is false. Native
 // detours remain inside this literal adjacency. Unknown branches refuse.
 if(!Array.isArray(link.b.out)||link.b.out.length===0||link.b.out.length>8||
    link.b.out.some(q=>!q||q.a!==link.b||!Number.isFinite(q.len)||q.len<=0))return fail('outgoing-graph-unknown',{link:info(link)});
 const firstOut=link.b.out.filter(q=>legalTurn(link,q,c.kind));
 if(firstOut.length!==1)return fail('unique-second-edge-unavailable',{link:info(link),outs:firstOut.map(info)});
 const second=firstOut[0];
 if(second===link.twin||second.round||second.closed||second.custom||!second.road||StreetGeometry.underground(second.road)||!canLeave(second,c.kind))
 return fail('second-edge-unsupported',{link:info(link),second:info(second)});
 return pairedPathGeometry(c,[e,link,second]);
}
 // Geometry only: caller must prove that every supplied path is native-
 // eligible and reserve all branch alternatives before any movement.
 function pairedPathGeometry(c,route){
 const fail=(reason,detail={})=>({complete:false,reason,...detail});
 if(!c||!Array.isArray(route)||route.length<3||route.length>6||route[0]!==c.e||
    route[1]!==c.next||!c.chosen||route.some(q=>!q||!edges.includes(q)||!q.b||!Number.isFinite(q.len)||q.len<=0)||new Set(route).size!==route.length||
    new Set(route.slice(0,-1).map(e=>e?.b)).size!==route.length-1)
   return fail('path-occurrence-unsupported');
 const e=c.e,link=c.next,second=route.at(-1),dim=VehicleGeometry.size(c.kind),remaining=e.len-c.s;
 const info=q=>({edge:q.stableId,len:q.len,through:q.b.throughMargin??0,merge:q.b.mergeSetback??0,signal:!!q.b.signal});
 if(!Number.isFinite(remaining)||remaining<0||remaining>e.len||![dim.l,dim.w].every(v=>Number.isFinite(v)&&v>0))return fail('path-source-unknown');
 if(!Array.isArray(second.b.out)||second.b.out.length===0||second.b.out.length>8||
    second.b.out.some(q=>!q||q.a!==second.b||!Number.isFinite(q.len)||q.len<=0))
 return fail('second-outgoing-graph-unknown',{link:info(link),second:info(second)});
 const outs=second.b.out.filter(q=>legalTurn(second,q,c.kind)),possible=[null,...outs];
 if(!outs.length||outs.some(q=>q.round||q.closed||q.custom||!q.road||StreetGeometry.underground(q.road)))
 return fail('second-outgoing-branch-unknown',{link:info(link),second:info(second),outs:outs.map(info)});
 const parts=[],moves=[],lanes=[],offs=[];
 let a={...c},total=0;
 for(let k=0;k<route.length;k++){
   const q=route[k],next=route[k+1]??null;
   if(!q||a.e!==q||q.closed||q.round||q.custom||!q.road||StreetGeometry.underground(q.road)||
      !Number.isFinite(q.len)||q.len<=0||!Number.isFinite(a.s)||a.s<0||a.s>q.len||
      a.lane!==0||!Number.isFinite(a.off))return fail('path-edge-unknown',{occurrence:k});
   lanes.push(a.lane);offs.push(a.off);
   if(!next){parts.push({a,from:a.s,to:null,choices:possible});break;}
   if(next.a!==q.b||next===q.twin||!legalTurn(q,next,c.kind)||!canLeave(next,c.kind))
     return fail('path-native-choice-unknown',{occurrence:k});
   a={...a,next,chosen:true};
   const m=interlockMovementBundle(k===0?c:a);
   if(!m)return fail('native-movement-unknown',{occurrence:k});
   total+=q.len-a.s;
   if(!Number.isFinite(total)||total>12)return fail('path-distance-bound');
   const threshold=total+dim.l+Math.max(q.b.throughMargin||0,.22)+m.maximumRailExtension;
   if(!Number.isFinite(threshold))return fail('native-threshold-unknown',{occurrence:k});
   moves.push(Object.freeze({occurrence:k,edge:q.stableId,next:next.stableId,node:junctionId(q.b),
     required:!!q.b.junction||next===q.twin,threshold,...m}));
   parts.push({a,from:a.s,to:q.len,choices:k?[null,next]:[next]});
   const l=laneOffset(next,a.lane,c.kind);
   if(!l||l.idx!==0||!Number.isFinite(l.off))return fail('lane-unsupported');
   a={...a,e:next,prev:q,prevOff:a.off,lane:l.idx,off:l.off,s:0,next:null,chosen:false};
 }
 const firstThreshold=moves[0].threshold,secondThreshold=moves[1].threshold,
   threshold=Math.max(...moves.map(m=>m.threshold)),base=a;
 // A stationary source slot must precede every possible outgoing
 // native line. Evaluate actual entryStopLine over the proposed endpoint
 // remainder rather than merely at edge start; special dynamic approaches
 // or named line overrides are not certified by this generic witness.
 const margins=[MAX_TURN_SPAN,BOTEV_TRAILER_SPAN,turnBlend(second,c.kind),dim.l+.025,dim.l+(second.b.throughMargin||0)];
 if(second.b.mergeSetback)margins.push(dim.l+second.b.mergeSetback);
 if(!margins.every(v=>Number.isFinite(v)&&v>=0))return fail('native-stop-margin-unknown',{link:info(link),second:info(second)});
 let stop=second.len-Math.max(...margins);
 for(let i=0;i<8;i++){
   const native=possible.map(q=>entryStopLine(second,q,dim.l,second.len-stop));
   if(native.some(v=>!Number.isFinite(v)||v<0))return fail('native-stop-line-unknown',{link:info(link),second:info(second)});
   const next=second.len-Math.max(...margins,...native);
   if(next>=stop-1e-10)break;
   stop=next;
 }
 const stopLines=possible.map(q=>entryStopLine(second,q,dim.l,second.len-stop));
 if(!Number.isFinite(stop)||stop<=0||total+stop<=threshold+.025||
    stopLines.some(v=>!Number.isFinite(v)||second.len-stop<v-1e-10))
 return fail('two-hop-claim-storage',{link:info(link),second:info(second),outs:possible.map(q=>q&&info(q)),threshold,firstThreshold,secondThreshold,remaining,stop,stopLines});
 // Source-specific dynamic stop-line overrides cannot be inferred merely
 // from a legal adjacency. This witness records entry margins only; any
 // positive is geometry candidate, not native signal or room permission.
 const union=boxes=>[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
 const rows=[],intervals=[],append=(a,from,to,choices,occurrence)=>{
   const count=Math.max(1,Math.ceil((to-from)/.05));
   if(rows.length+count>256)return false;
   for(let j=0;j<count;j++){
     const lo=j===0?from:from+(to-from)*j/count,hi=j===count-1?to:from+(to-from)*(j+1)/count;
     if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<from||hi>to||hi<lo)return false;
     const all=choices.map(next=>interlockRoadBodyBounds({...a,next,chosen:!!next},lo,hi));
     if(all.some(q=>!q))return false;
     const box=Object.freeze(union(all.map(q=>q.box)));rows.push(box);
     intervals.push(Object.freeze({occurrence,edge:a.e.stableId,lo,hi,box}));
   }
   return true;
 };
 if(total+stop>12||!parts.every((part,k)=>append(part.a,part.from,k===parts.length-1?stop:part.to,part.choices,k)))return fail('continuous-road-unknown',{link:info(link),second:info(second),outs:possible.map(q=>q&&info(q)),stop,threshold,firstThreshold,secondThreshold});
 // The native travel cap is a distance, while the accumulated edge
 // station may round slightly below the nominal stop. Enclose that
 // entire attainable final interval; never enlarge the permitted stop.
 const receiverStation=Object.freeze([Math.max(0,stop-1e-8),stop]);
 if(!(receiverStation[0]>0)||total+receiverStation[0]<=threshold+.025)
   return fail('receiver-station-margin');
 const end=possible.map(next=>{
   const a={...base,next,chosen:!!next,s:stop},b=interlockRoadBodyBounds(a,receiverStation[0],receiverStation[1]),pose=place(a);
   const innerLine=entryStopLine(second,next,dim.l,second.len-receiverStation[0]);
   // This is a geometry envelope, not a proof of dynamic stop/room.
   // Native movement still stops at the original distance and checks
   // every actual signal/claim/room, then actual roadClear at acquisition.
   return b&&Number.isFinite(innerLine)&&innerLine>=0&&second.len-receiverStation[0]>=innerLine-1e-10&&
     roadClear(a.kind,pose.x,pose.y,pose.ang)?b.box:null;
 });
 if(end.some(q=>!q))return fail('receiver-branch-unknown',{link:info(link),second:info(second),stop});
 return Object.freeze({complete:true,route:Object.freeze(route.slice()),choices:Object.freeze(possible),stop,threshold,firstThreshold,secondThreshold,remaining,total:total+stop,lanes:Object.freeze(lanes),offs:Object.freeze(offs),moves:Object.freeze(moves),intervals:Object.freeze(intervals),rows:Object.freeze(rows.concat(moves.flatMap(m=>m.boxes)).map(Object.freeze)),receiverStation,receiver:Object.freeze(union(end))});
}
  function pairedCompositeOffer(){return pairedCompositeSource(false);}
  const INTERLOCK_PAIRED_REGION_ROAD_ENABLED=false;
  function pairedRegionRoadOffer(){return INTERLOCK_PAIRED_REGION_ROAD_ENABLED?pairedCompositeSource(true):null;}
  function pairedRegionRoadRefused(offer){
    const x=pairedRoad;
    if(!INTERLOCK_PAIRED_REGION_ROAD_ENABLED||!offer?.repeat||x?.status!=='receiver'||x.compositePending!==offer||x.receiverAck!==offer.source||!pairedReceiverCurrent(x))return false;
    x.compositePending=null;return true;
  }
  function pairedCompositeSource(repeat){
    const x=pairedRoad,c=x?.actor;
    if(!INTERLOCK_PAIRED_COMPOSITE_ENABLED||x?.status!=='receiver'||(repeat?!x.composite||x.compositePending:!!x.composite)||!pairedReceiverCurrent(x,c)||
       !c.chosen||!c.next||c.next.stableId===x.receiverAck.next)return null;
    const proof=pairedCompositeProof(c);
    if(!proof.complete||repeat&&(x.composite.offer.source===x.receiverAck||x.composite.offer.proof.receiver!==x.receiverAck.box||!x.composite.selectedSecond||x.composite.transitions.length!==2||!x.composite.offer.proof.moves.filter(m=>m.required).every(m=>x.composite.claims.has(m.node))||[...x.composite.claims.values()].some(q=>!Number.isFinite(q.releasedAt)||q.releasedAt<q.clearAt-1e-8)))return null;
    const candidate=Object.freeze({source:x.receiverAck,generation:x.offer.generation,proof,...(repeat?{repeat:true}:{}),
      stopDistance:c.distance+proof.remaining+proof.route[1].len+proof.stop});
    x.compositePending=candidate;return candidate;
  }
  function pairedCompositeValid(x,c=x?.actor){
    const t=x?.composite,i=t?.sourceLease,p=t?.offer.proof;
    if(!i||!p||c!==x.actor||c!==i.actor||fleet!==i.fleet||world!==i.world||!fleet.includes(c)||
       interlockToken(c)!==i.generation||worldRoadRevision!==i.roadRevision||junctionRevision!==i.junctionRevision||
       c.goal!==i.goal||c.goal?.x!==i.goalX||c.goal?.y!==i.goalY||c.trip!==i.trip||
       c.kind!=='taxi'||c.parking||c.change||c.retiring||c.mapHold||c.gone||c.boarding||c.boarders||
       !Number.isFinite(c.distance)||fleet.length!==1||buses.length||activePedestrianClaims)return false;
    const k=p.route.indexOf(c.e);
    return k>=0&&p.route.lastIndexOf(c.e)===k&&c.lane===p.lanes[k]&&c.off===p.offs[k]&&
      (k===0?c.prev===i.prev&&c.prevOff===i.prevOff:c.prev===p.route[k-1]&&c.prevOff===p.offs[k-1])&&
      (k===0?c.chosen&&c.next===p.route[1]:k===1?(!c.chosen&&!c.next||c.chosen&&c.next===p.route[2]):
        (!c.chosen&&!c.next||c.chosen&&p.choices.includes(c.next)))&&
      c.distance>=i.distance&&c.distance<=t.offer.stopDistance+1e-8&&Number.isFinite(c.s)&&c.s>=0&&c.s<=c.e.len&&
      (k!==2||c.s<=p.stop+1e-8)&&Math.abs(c.distance-i.distance-(k===0?c.s-i.s:k===1?p.remaining+c.s:p.remaining+p.route[1].len+c.s))<=1e-8;
  }
  function pairedCompositeAccept(x,R,offer){
    const c=x.actor;
    if(offer!==x.compositePending||!pairedReceiverCurrent(x,c)||offer.source!==x.receiverAck||c.next!==offer.proof.route[1])return false;
    const lease=x.receiverLease,p=offer.proof;
    if(p.route[0]!==c.e||p.route[1]!==c.next||p.route[1].b.out.filter(q=>legalTurn(p.route[1],q,c.kind)).length!==1||
       p.route[1].b.out.filter(q=>legalTurn(p.route[1],q,c.kind))[0]!==p.route[2]||p.route[2].closed||!canLeave(p.route[2],c.kind))return false;
    const epoch=Trams.pairedCompositeEpoch(offer);
    if(!Number.isInteger(epoch))return false;
    const frame=captureInterlockRoadFrame(R,epoch,SofiaLive.simulationRows);
    if(!frame.observationComplete||frame.rows.length!==1||frame.rows[0].generation!==offer.generation||frame.claims.length||
       frame.counts.cars!==1||frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows)return false;
    const previous=x.composite;
    if(offer.repeat?(!INTERLOCK_PAIRED_REGION_ROAD_ENABLED||!previous||!x.receiverAck?.composite):!!previous)return false;
    x.composite={offer,sourceLease:lease,claims:new Map(),transitions:[],lastEdge:c.e,lastDistance:c.distance,selectedSecond:false};
    if(!pairedCompositeValid(x,c)){x.composite=previous;return false;}
    if(previous)x.previousCompositeReceipt=Object.freeze({offer:previous.offer,receiver:x.receiverAck,claims:Object.freeze([...previous.claims.values()].map(q=>Object.freeze({...q}))),transitions:Object.freeze(previous.transitions.slice()),selectedSecond:previous.selectedSecond});
    x.receiverLease=null;x.receiverAck=null;x.compositePending=null;x.status='composite';return true;
  }
  function pairedTravelValid(x,c){return x.status==='receiver'?pairedReceiverCurrent(x,c):
    x.status==='fan'?pairedFanTravelValid(x,c):x.status==='composite'?pairedCompositeValid(x,c):nativeRoadOfferValid(c);}
  function pairedTravelStop(x){return x.status==='fan'?x.fanTravel.sourceLease.distance+Math.min(...x.fanTravel.viable.map(p=>p.total)):x.status==='composite'?x.composite.offer.stopDistance:x.offer.stopDistance;}
  function pairedTravelProof(x){return x.status==='composite'?x.composite.offer.proof:x.offer.proof;}
  function pairedReceiverCurrent(x,c=x?.actor){
    const i=x?.receiverLease;
    if(!i||c!==x.actor||c!==i.actor||fleet!==i.fleet||world!==i.world||!fleet.includes(c)||
       interlockToken(c)!==i.generation||worldRoadRevision!==i.roadRevision||junctionRevision!==i.junctionRevision||
       c.goal!==i.goal||c.goal?.x!==i.goalX||c.goal?.y!==i.goalY||c.trip!==i.trip||
       c.e!==i.edge||c.prev!==i.prev||c.prevOff!==i.prevOff||c.lane!==i.lane||c.off!==i.off||
       c.s!==i.s||c.distance!==i.distance||c.kind!=='taxi'||c.parking||c.change||c.retiring||c.mapHold||
       c.gone||c.boarding||c.boarders||!Number.isFinite(c.speed)||!Number.isFinite(c.progressSpeed)||
       c.speed<0||c.progressSpeed<0||c.speed>.02||c.progressSpeed>.02||(x.initialQueue?!initialQueueRoster(c):fleet.length!==1)||buses.length||activePedestrianClaims||
       junctionOwners.size||!stageOwnerProgress(c)||stageOwnerProgress(c).count!==0)return false;
    const pose=place(c),body=interlockRoadBodyBounds(c,c.s,c.s),b=i.box;
    return !!body&&[pose.x,pose.y,pose.ang].every(Number.isFinite)&&
      pose.x===i.pose.x&&pose.y===i.pose.y&&pose.ang===i.pose.ang&&
      body.box[0]>=b[0]&&body.box[1]>=b[1]&&body.box[2]<=b[2]&&body.box[3]<=b[3]&&
      roadClear(c.kind,pose.x,pose.y,pose.ang);
  }
  function pairedCompositeEndpointContains(p,s){
    return !!p&&Array.isArray(p.receiverStation)&&p.receiverStation.length===2&&Number.isFinite(s)&&
      p.receiverStation.every(Number.isFinite)&&p.receiverStation[0]<=s&&s<=p.receiverStation[1];
  }
  function pairedReceiverAcquire(x,c){
    if(!pairedTravelValid(x,c)||junctionOwners.size)return false;
    if(x.initialQueue&&!initialQueueLeadComplete(c))return false;
    if(x.status==='fan'&&!pairedFanTravelComplete(x,c))return false;
    if(x.status==='composite'){
      const t=x.composite,p=t.offer.proof;
      if(!pairedCompositeEndpointContains(p,c.s)||!t.selectedSecond||t.transitions.length!==2||!p.moves.filter(m=>m.required).every(m=>t.claims.has(m.node))||
         [...t.claims.values()].some(q=>q.releasedAt===null||q.releasedAt<q.clearAt-1e-8))return false;
    }
    const pose=place(c),body=interlockRoadBodyBounds(c,c.s,c.s);
    if(!body||![pose.x,pose.y,pose.ang].every(Number.isFinite)||!roadClear(c.kind,pose.x,pose.y,pose.ang))return false;
    const b=x.status==='fan'?x.fanTravel.chosenPath.receiver:x.status==='composite'?x.composite.offer.proof.receiver:x.offer.receiverBox;
    if(body.box[0]<b[0]||body.box[1]<b[1]||body.box[2]>b[2]||body.box[3]>b[3])return false;
    // Source-owned immutable stationary lease, independent of the now
    // consumed travel route. No new direction/route grants are possible.
    x.receiverLease=Object.freeze({actor:c,fleet,world,generation:interlockToken(c),
      roadRevision:worldRoadRevision,junctionRevision,goal:c.goal,goalX:c.goal?.x,goalY:c.goal?.y,trip:c.trip,
      edge:c.e,prev:c.prev,prevOff:c.prevOff,lane:c.lane,off:c.off,s:c.s,distance:c.distance,
      pose:Object.freeze({x:pose.x,y:pose.y,ang:pose.ang}),box:b});
    if(!pairedReceiverCurrent(x,c)){x.receiverLease=null;return false;}
    x.receiverAck=Object.freeze({distance:c.distance,edge:c.e.stableId,s:c.s,box:b,clock,pose:x.receiverLease.pose,
      next:c.next?.stableId??null,travelAck:nativeRoadOfferLast,composite:x.status!=='fan'&&!!x.composite,fan:x.status==='fan'});
    x.status='receiver';clearNativeRoadOffers();return true;
  }
  function pairedReceiverPost(){
    const x=pairedRoad;if(x?.status!=='receiver')return;
    if(!pairedReceiverCurrent(x)){x.status='fault';throw Error('controlled paired stationary receiver post-step invalid');}
  }
  // Dormant source-mode prerequisite for a future bounded branch-fan lease.
  // It cannot authorize movement or constrain the ordinary native planner.
  const INTERLOCK_FAN_MODE_ENABLED=false;
  const fanModeSources=new WeakMap();
  function pairedFanNodeMode(e,kind){
    if(!e||e.closed||e.round||e.custom||!e.road||StreetGeometry.underground(e.road)||
       !Array.isArray(e.b.out)||!e.b.out.length||e.b.out.length>8||e.b.out.some(q=>!q||q.a!==e.b||!Number.isFinite(q.len)||q.len<=0))return null;
    const preserve=reachesExit(e,kind);
    const legal=e.b.out.filter(q=>legalTurn(e,q,kind)),nonback=legal.filter(q=>q!==e.twin);
    if(!nonback.length||nonback.some(q=>q.closed||q.round||q.custom||!q.road||StreetGeometry.underground(q.road)||!canLeave(q,kind)||sealedTreeIngress(q)||preserve&&!reachesExit(q,kind)))return null;
    // A* and normal fallback exclude immediate back whenever a nonback
    // option is available. The native rail-diversion preference can choose
    // back; refuse this mode if any possible nonback choice can trigger it.
    if(nonback.some(q=>q.sourceWayId==='20310067'||q.sourceWayId==='288281160'&&q.dx<0||
       (q.railPinch||q.railApproach)&&e.railPinch!==(q.railPinch||q.railApproach)&&e.railApproach!==(q.railPinch||q.railApproach)))return null;
    return Object.freeze({edge:e,back:e.twin??null,preserve,legal:Object.freeze(legal.slice()),allowed:Object.freeze(nonback.slice())});
  }
  function pairedFanMode(c){
    const x=pairedRoad,i=x?.receiverLease;
    if(!INTERLOCK_FAN_MODE_ENABLED||!pairedReceiverCurrent(x,c)||!i||!c.chosen||!c.next||
       !routeIntentActorValid(c)||c.routeEdges!==null||itineraries.has(c)||!c.goal||c.routeMisses>=3||
       c.e.b===c.goal||Math.hypot(c.e.b.x-c.goal.x,c.e.b.y-c.goal.y)<.001||
       Math.hypot(c.next.b.x-c.goal.x,c.next.b.y-c.goal.y)<.001)return null;
    const first=c.next,mode=pairedFanNodeMode(first,c.kind);
    if(!mode||mode.allowed.length>4)return null;
    // This prerequisite limits downstream proof to one additional native
    // choice. A leaf with multiple alternatives is a receiver candidate,
    // not a committed continuation. Geometry/ownership/room remain separate.
    const nextModes=[];
    for(const e of mode.allowed){
      const m=pairedFanNodeMode(e,c.kind);if(!m)return null;
      nextModes.push(m);
    }
    const token=Object.freeze({generation:i.generation,sourceClock:clock,roadRevision:worldRoadRevision,junctionRevision,
      source:routeIntentSource(c),first: first.stableId,choices:Object.freeze(mode.allowed.map(e=>e.stableId)),
      nextModes:Object.freeze(nextModes.map(m=>Object.freeze({edge:m.edge.stableId,choices:Object.freeze(m.allowed.map(e=>e.stableId))}))),
      admissionSupported:false});
    fanModeSources.set(token,{actor:c,lease:i,world,fleet,goal:c.goal,first,mode,nextModes});
    return token;
  }
  function pairedFanModeCurrent(c,token){
    const x=pairedRoad,i=fanModeSources.get(token);
    if(!INTERLOCK_FAN_MODE_ENABLED||!i||i.actor!==c||i.lease!==x?.receiverLease||i.world!==world||i.fleet!==fleet||
       i.goal!==c.goal||i.first!==c.next||token.generation!==interlockToken(c)||token.roadRevision!==worldRoadRevision||
       token.junctionRevision!==junctionRevision||token.sourceClock!==clock||!pairedReceiverCurrent(x,c)||itineraries.has(c)||
       JSON.stringify(routeIntentSource(c))!==JSON.stringify(token.source))return false;
    const same=(a,b)=>a&&b&&a.edge===b.edge&&a.back===b.back&&a.preserve===b.preserve&&
      a.legal.length===b.legal.length&&a.legal.every((q,n)=>q===b.legal[n])&&
      a.allowed.length===b.allowed.length&&a.allowed.every((q,n)=>q===b.allowed[n]);
    return same(i.mode,pairedFanNodeMode(i.first,c.kind))&&i.nextModes.every(m=>same(m,pairedFanNodeMode(m.edge,c.kind)));
  }
  function pairedFanChoiceMember(c,token,edge,next){
    // Diagnostic membership only from the actual current source. The
    // future accepted lease must own a separate monotonic traversal token
    // and validate the native choice after handoff before any claim.
    if(!pairedFanModeCurrent(c,token))return false;
    const i=fanModeSources.get(token),m=edge===i.first?i.mode:i.nextModes.find(q=>q.edge===edge);
    return !!m&&m.allowed.includes(next)&&edges.includes(next);
  }
  // Same-clock geometry family, never an admission or native route lock.
  const INTERLOCK_FAN_GEOMETRY_ENABLED=false;
  const fanGeometrySources=new WeakMap();
  function pairedFanGeometry(c,token){
    if(!INTERLOCK_FAN_GEOMETRY_ENABLED||!pairedFanModeCurrent(c,token))return null;
    const i=fanModeSources.get(token),paths=[];
    for(const choice of i.mode.allowed){
      let route=[c.e,i.first,choice],p=pairedPathGeometry(c,route);
      // Extend only when the first receiver lacks storage, and the next
      // source mode has exactly one native nonback choice. Other unknown
      // shapes do not become proof by continuing past them.
      if(!p.complete&&['two-hop-claim-storage','receiver-station-margin'].includes(p.reason)){
        const m=i.nextModes.find(q=>q.edge===choice);
        if(!m||m.allowed.length!==1)return null;
        route=route.concat(m.allowed[0]);p=pairedPathGeometry(c,route);
      }
      if(!p.complete||!Object.isFrozen(p)||p.moves.length!==route.length-1)return null;
      paths.push(p);
    }
    if(paths.length!==i.mode.allowed.length||paths.length<2||paths.length>4)return null;
    const fit=pairedFanCommonFit(paths);
    if(!fit)return null;
    const proof=Object.freeze({generation:token.generation,sourceClock:clock,roadRevision:worldRoadRevision,junctionRevision,
      mode:token,paths:Object.freeze(paths),shared:fit.shared,commonTarget:fit.commonTarget,admissionSupported:false});
    fanGeometrySources.set(proof,{actor:c,token,world,fleet});
    return proof;
  }
  function pairedFanCommonFit(paths){
    if(!Array.isArray(paths)||paths.length<2||paths.length>4||paths.some(p=>!p?.complete||!Array.isArray(p.moves)||!Array.isArray(p.route)||p.moves.length!==p.route.length-1||p.moves.some((m,k)=>!m||m.occurrence!==k||!m.movement||typeof m.node!=='string'||m.edge!==p.route[k]?.stableId||m.next!==p.route[k+1]?.stableId||typeof m.required!=='boolean'||!Number.isFinite(m.threshold)||m.threshold<0||m.threshold>=p.total-.025||!pairedDerivedBoundsValid(m.movement))||!Number.isFinite(p.total)||p.total<=0))return null;
    const commonTarget=Math.min(...paths.map(p=>p.total)),shared=[];
    // This is a common distance budget before the native branch choice,
    // not a common physical receiver or an admission certificate.
    // Only occurrences whose current and next native edge are common to
    // every path may claim before actual branch selection.
    for(let k=0;k<Math.min(...paths.map(p=>p.moves.length));k++){
      const m=paths[0].moves[k];
      if(!paths.every(p=>p.route[k]===paths[0].route[k]&&p.route[k+1]===paths[0].route[k+1]))break;
      if(!paths.every(p=>{const q=p.moves[k];return q.node===m.node&&q.required===m.required&&q.threshold===m.threshold&&pairedMovementMatches(m,q.movement)&&pairedMovementMatches(q,m.movement);})||
         !Number.isFinite(m.threshold)||m.threshold>=commonTarget-.025)return null;
      shared.push(m);
    }
    if(!shared.length||!Number.isFinite(commonTarget)||commonTarget<=0)return null;
    return Object.freeze({commonTarget,shared:Object.freeze(shared)});
  }
  function pairedFanGeometryCurrent(c,proof){
    const i=fanGeometrySources.get(proof);
    return !!i&&i.actor===c&&i.world===world&&i.fleet===fleet&&pairedFanModeCurrent(c,i.token);
  }
  // Dormant source acceptance observation, not an admission or actuation.
  const INTERLOCK_FAN_LOCK_ENABLED=false;
  const fanLockSources=new WeakMap();
  function pairedFanLaneExcluded(c,p){
    for(let k=0;k<p.route.length;k++){
      const e=p.route[k],from=k===0?c.s:0,to=k===p.route.length-1?p.stop:e.len;
      for(const n of k===p.route.length-1?p.choices:[p.route[k+1]]){
        // Literal necessary conditions from prepareLaneChange, independent
        // of transient speed, other cars, or native signal state.
        if(!n||!e.one||e.round||e.custom||e.closed||e.lanes<2||e.road.l!==e.lanes||
           n.closed||n.round||!n.one||n.lanes!==e.lanes||n.len<2||e.b.out.length<2||e.railMedian||e.railOffset||
           StreetGeometry.underground(e.road)||to<1||Math.max(from,1)>e.len-(CHANGE_RUN+CHANGE_NOTICE+1.6))continue;
        const cross=e.dx*n.dy-e.dy*n.dx,lane=p.lanes[k]+Math.sign(cross);
        if(Math.abs(cross)<.6||e.dx*n.dx+e.dy*n.dy<-.65||lane<0||lane>=e.lanes)continue;
        return false;
      }
    }
    return true;
  }
  function pairedFanLockLifecycle(c,family){
    if(!c||!family||c.routeMisses!==0||c.routeEdges!==null||itineraries.has(c)||c.nextParkingAt!==Infinity||
       !c.goal||![c.goal.x,c.goal.y].every(Number.isFinite)||!family.paths.every(p=>pairedFanLaneExcluded(c,p)))return false;
    // At most the two certified interior native decisions plus a terminal
    // decision. Refuse goal arrival at any node, including the terminal
    // outgoing choice; do not rely on a guessed future suffix.
    return family.paths.every(p=>p.route.length<=4&&p.route.every(e=>Math.hypot(e.b.x-c.goal.x,e.b.y-c.goal.y)>=.001));
  }
  function pairedFanLockOffer(c,family){
    const x=pairedRoad;
    if(!INTERLOCK_FAN_LOCK_ENABLED||x?.status!=='receiver'||x.fanLockPending||x.fanLockObservation?.offer.source===x.receiverAck||
       !pairedFanGeometryCurrent(c,family)||!pairedFanLockLifecycle(c,family))return null;
    const i=fanModeSources.get(family.mode);
    const offer=Object.freeze({family,source:x.receiverAck,generation:family.generation,sourceClock:clock,
      roadRevision:worldRoadRevision,junctionRevision,admissionSupported:false});
    fanLockSources.set(offer,{actor:c,sourceLease:x.receiverLease,world,fleet,goal:c.goal,
      first:i.first,mode:i.mode,nextModes:i.nextModes});
    x.fanLockPending=offer;return offer;
  }
  function pairedFanLockModeSame(a,b){
    return !!a&&!!b&&a.edge===b.edge&&a.back===b.back&&a.preserve===b.preserve&&
      a.legal.length===b.legal.length&&a.legal.every((q,n)=>q===b.legal[n])&&
      a.allowed.length===b.allowed.length&&a.allowed.every((q,n)=>q===b.allowed[n]);
  }
  function pairedFanLockPreflight(c,offer,step){
    const x=pairedRoad,i=fanLockSources.get(offer);
    if(!INTERLOCK_FAN_LOCK_ENABLED||!i||c!==i.actor||x?.fanLockPending!==offer||x.status!=='receiver'||
       x.receiverLease!==i.sourceLease||x.receiverAck!==offer.source||world!==i.world||fleet!==i.fleet||
       c.goal!==i.goal||c.next!==i.first||interlockToken(c)!==offer.generation||
       worldRoadRevision!==offer.roadRevision||junctionRevision!==offer.junctionRevision||
       !Number.isFinite(step)||step<=0||step>.05||clock!==offer.sourceClock+step||
       !pairedReceiverCurrent(x,c)||!pairedFanLockLifecycle(c,offer.family)||
       JSON.stringify(routeIntentSource(c))!==JSON.stringify(offer.family.mode.source))return false;
    return pairedFanLockModeSame(i.mode,pairedFanNodeMode(i.first,c.kind))&&
      i.nextModes.every(m=>pairedFanLockModeSame(m,pairedFanNodeMode(m.edge,c.kind)))&&
      !!pairedFanCommonFit(offer.family.paths);
  }
  function pairedFanLockObserve(R,step){
    const x=pairedRoad,offer=x?.fanLockPending;
    if(!offer)return;
    const c=x.actor,valid=pairedFanLockPreflight(c,offer,step)&&Array.isArray(R?.peds)&&!R.peds.length&&
      typeof SofiaLive!=='undefined'&&Array.isArray(SofiaLive.simulationRows)&&!SofiaLive.simulationRows.length;
    x.fanLockPending=null;
    // A one-substep source acceptance receipt. Deliberately never changes
    // x.status, receiverLease, any room/claim, planner field, or rail cap.
    x.fanLockObservation=Object.freeze({offer,acceptedSource:!!valid,sourceClock:offer.sourceClock,
      acceptedClock:clock,step,generation:offer.generation,admissionSupported:false});
  }
  function pairedFanLockObservation(c,offer){
    const x=pairedRoad,r=x?.fanLockObservation,i=fanLockSources.get(offer);
    return i?.actor===c&&r?.offer===offer&&i.sourceLease===x.receiverLease&&i.world===world&&i.fleet===fleet?r:null;
  }
  const INTERLOCK_FAN_TRAVEL_ENABLED=false;
  function pairedFanTravelOffer(){
    const x=pairedRoad,c=x?.actor;
    if(!INTERLOCK_FAN_TRAVEL_ENABLED||x?.status!=='receiver'||x.fanTravel)return null;
    const mode=pairedFanMode(c),family=mode&&pairedFanGeometry(c,mode);
    return family&&pairedFanLockOffer(c,family);
  }
  function pairedFanTravelRefused(offer){
    const x=pairedRoad;
    if(x?.status!=='receiver'||x.fanLockPending!==offer||x.receiverAck!==offer.source||!pairedReceiverCurrent(x))return false;
    x.fanLockPending=null;return true;
  }
  function pairedFanTravelAccept(x,R,offer){
    const c=x.actor,i=fanLockSources.get(offer),r=x.fanLockObservation,epoch=Trams.pairedFanTravelEpoch(offer);
    if(!INTERLOCK_FAN_TRAVEL_ENABLED||!i||r?.offer!==offer||!r.acceptedSource||r.acceptedClock!==clock||
       !Number.isInteger(epoch)||!pairedReceiverCurrent(x,c)||i.sourceLease!==x.receiverLease||
       x.receiverAck!==offer.source||!Trams.pairedFanTravelPermission(offer,R.networkTrams))return false;
    const frame=captureInterlockRoadFrame(R,epoch,SofiaLive.simulationRows);
    if(!frame.observationComplete||frame.rows.length!==1||frame.rows[0].generation!==offer.generation||frame.claims.length||
       frame.counts.cars!==1||frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows)return false;
    x.fanTravel={offer,source:i,sourceLease:x.receiverLease,viable:offer.family.paths.slice(),chosenPath:null,
      claims:new Map(),transitions:[],lastEdge:c.e,lastDistance:c.distance,choices:[]};
    x.status='fan';
    if(!pairedFanTravelValid(x,c)){x.status='receiver';x.fanTravel=null;return false;}
    x.receiverLease=null;x.receiverAck=null;return true;
  }
  function pairedFanTravelValid(x,c=x?.actor){
    const f=x?.fanTravel,i=f?.sourceLease,j=f?.source;
    if(!i||!j||c!==x.actor||c!==i.actor||fleet!==i.fleet||world!==i.world||!fleet.includes(c)||
       interlockToken(c)!==i.generation||worldRoadRevision!==i.roadRevision||junctionRevision!==i.junctionRevision||
       c.goal!==i.goal||c.goal?.x!==i.goalX||c.goal?.y!==i.goalY||c.trip!==i.trip||
       c.kind!=='taxi'||c.nextParkingAt!==Infinity||itineraries.has(c)||c.parking||c.change||c.retiring||c.mapHold||
       c.gone||c.boarding||c.boarders||!Number.isFinite(c.distance)||fleet.length!==1||buses.length||activePedestrianClaims||
       !Number.isFinite(c.s)||!c.e||c.s<0||c.s>c.e.len||!f.viable.length)return false;
    if(!Number.isInteger(c.routeMisses)||c.routeMisses<0||c.routeMisses>3||!pairedFanLockModeSame(j.mode,pairedFanNodeMode(j.first,c.kind))||
       !j.nextModes.every(m=>pairedFanLockModeSame(m,pairedFanNodeMode(m.edge,c.kind))))return false;
    return f.viable.every(p=>{
      const k=p.route.indexOf(c.e);
      if(k<0||c.routeMisses>=3&&(k!==p.route.length-1||!c.chosen)||c.lane!==p.lanes[k]||c.off!==p.offs[k]||
         (k===0?c.prev!==i.prev||c.prevOff!==i.prevOff:c.prev!==p.route[k-1]||c.prevOff!==p.offs[k-1]))return false;
      const next=p.route[k+1],position=k===0?c.s-i.s:p.remaining+p.route.slice(1,k).reduce((sum,e)=>sum+e.len,0)+c.s;
      if(Array.isArray(c.routeEdges)&&k>=1&&k<p.route.length-1&&c.routeEdges.length&&
         !f.viable.some(q=>q.route[k]===c.e&&q.route[k+1]===c.routeEdges[0]))return false;
      return (k===0?c.chosen&&c.next===next:!c.chosen&&!c.next||c.chosen&&(next?c.next===next:p.choices.includes(c.next)))&&
        Math.abs(c.distance-i.distance-position)<=1e-8&&c.distance>=i.distance&&c.distance<=i.distance+p.total+1e-8&&
        (k!==p.route.length-1||c.s<=p.stop+1e-8);
    });
  }
  function pairedFanBeforeNativeChoice(c){
    const x=pairedRoad,f=x?.fanTravel;
    if(!INTERLOCK_FAN_TRAVEL_ENABLED||x?.status!=='fan'||c!==x.actor)return;
    const i=f.sourceLease,route=c.routeEdges,k=f.viable[0].route.indexOf(c.e);
    if(!pairedFanTravelValid(x,c)||c.chosen||c.next||k<1||c.routeMisses>=3||
       Math.hypot(c.e.b.x-i.goalX,c.e.b.y-i.goalY)<.001||
       k===1&&route!==null||
       Array.isArray(route)&&route.length&&!f.viable.some(p=>p.route[k]===c.e&&(p.route[k+1]?p.route[k+1]===route[0]:p.choices.includes(route[0]))))
      throw Error('controlled fan native planner precondition invalid');
  }
  function pairedFanTravelChoose(c,next){
    const x=pairedRoad,f=x?.fanTravel;
    if(!INTERLOCK_FAN_TRAVEL_ENABLED||x?.status!=='fan'||c!==x.actor)return;
    const viable=f.viable.filter(p=>{
      const k=p.route.indexOf(c.e);
      return k>=1&&(k===p.route.length-1?p.choices.includes(next):p.route[k+1]===next);
    });
    if(c.goal!==f.sourceLease.goal||c.goal?.x!==f.sourceLease.goalX||c.goal?.y!==f.sourceLease.goalY||c.trip!==f.sourceLease.trip||f.choices.length>=3||!viable.length||viable.some(p=>f.sourceLease.distance+p.total<c.distance))throw Error('controlled fan native choice outside protected occurrence');
    const own=stageOwnerProgress(c);
    if(!own||own.count&&own.remaining>Math.min(...viable.map(p=>f.sourceLease.distance+p.total-c.distance))-1e-8)
      throw Error('controlled fan native choice owner fit lost');
    f.viable=viable;if(viable.length===1)f.chosenPath=viable[0];
    f.choices.push(Object.freeze({edge:c.e.stableId,next:next?.stableId??null,clock,distance:c.distance}));
  }
  function pairedFanOptionalRetarget(c,next){
    const x=pairedRoad;
    // Do not alter the accepted native choice while inside a protected
    // occurrence. Native stopping, signals, room and ownership remain.
    return !((localResourceActor(c)||initialQueueActor(c))&&next!==c.next)&&!(INTERLOCK_FAN_TRAVEL_ENABLED&&x?.status==='fan'&&x.actor===c&&next!==c.next);
  }
  function pairedFanTravelClaim(x,c,id,clearance,movement){
    if(!pairedFanTravelValid(x,c)||!c.chosen||!Number.isFinite(clearance)||clearance<0)return false;
    const f=x.fanTravel,k=f.viable[0].route.indexOf(c.e),m=f.viable[0].moves[k];
    if(!m||m.node!==id||id!==junctionId(c.e.b)||m.next!==c.next?.stableId||f.claims.has(k))return false;
    return f.viable.every(p=>p.moves[k]?.node===id&&p.moves[k]?.next===m.next&&pairedMovementMatches(p.moves[k],movement))&&
      clearance<=pairedTravelStop(x)-c.distance-1e-8;
  }
  function pairedFanClaimReceipt(actor,id,record){
    const x=pairedRoad;
    if(!INTERLOCK_FAN_TRAVEL_ENABLED||x?.status!=='fan'||x.actor!==actor)return;
    const f=x.fanTravel,k=f.viable[0].route.indexOf(actor.e);
    if(f.claims.has(k)||!Number.isFinite(record.clearAt)||!f.viable.every(p=>p.moves[k]?.node===id))
      throw Error('controlled fan native claim occurrence drift');
    f.claims.set(k,{occurrence:k,id,clearAt:record.clearAt,firstObservedDistance:actor.distance,releasedAt:null});
  }
  function pairedFanTravelPost(x){
    const f=x.fanTravel,c=x.actor,p=f.viable[0];
    if(!pairedFanTravelValid(x,c)||c.distance<f.lastDistance)throw Error('controlled fan native post-step invalid');
    if(c.e!==f.lastEdge){
      const k=p.route.indexOf(f.lastEdge),to=p.route.indexOf(c.e);
      if(to!==k+1||c.distance<=f.lastDistance||f.transitions.length!==k||!f.viable.every(q=>q.route[to]===c.e))
        throw Error('controlled fan native transition invalid');
      f.transitions.push(Object.freeze({occurrence:k,from:f.lastEdge.stableId,to:c.e.stableId,distance:c.distance,clock}));
      f.lastEdge=c.e;
    }
    f.lastDistance=c.distance;
    for(const [id,held] of junctionOwners){
      const row=[...f.claims.values()].find(q=>q.id===id);
      if(held.actor!==c||!row||row.releasedAt!==null||row.clearAt!==held.clearAt)throw Error('controlled fan native owner invalid');
    }
    for(const row of f.claims.values())if(row.releasedAt===null&&!junctionOwners.has(row.id)){
      if(c.distance<row.clearAt-1e-8)throw Error('controlled fan premature measured release');
      row.releasedAt=c.distance;
    }
  }
  function pairedFanTravelComplete(x,c){
    const f=x.fanTravel,p=f?.chosenPath;
    return !!p&&f.viable.length===1&&c.e===p.route.at(-1)&&pairedCompositeEndpointContains(p,c.s)&&
      f.transitions.length===p.moves.length&&p.moves.every((m,k)=>!m.required||f.claims.get(k)?.id===m.node)&&
      [...f.claims.values()].every(q=>p.moves[q.occurrence]?.node===q.id&&Number.isFinite(q.releasedAt)&&q.releasedAt>=q.clearAt-1e-8);
  }
  function pairedRoadState(){
    if(!pairedRoad)return null;
    const x=pairedRoad,c=x.actor,own=stageOwnerProgress(c);
    return Object.freeze({offer:x.offer,status:x.status,valid:pairedTravelValid(x,c),distance:c.distance,
      edge:c.e?.stableId??null,s:c.s,speed:c.speed,progressSpeed:c.progressSpeed,
      ownerCount:own?.count??null,ownerRemaining:own?.remaining??null,ack:nativeRoadOfferLast,
      receiverAck:x.receiverAck,receiverOnly:x.status==='receiver',generation:interlockToken(c),fanTravel:x.fanTravel?Object.freeze({offer:x.fanTravel.offer,path:x.fanTravel.chosenPath,claims:Object.freeze([...x.fanTravel.claims.values()].map(q=>Object.freeze({...q}))),transitions:Object.freeze(x.fanTravel.transitions.slice()),choices:Object.freeze(x.fanTravel.choices.slice())}):null,next:c.next?.stableId??null,routeKnown:Array.isArray(c.routeEdges),composite:x.composite?.offer??null,compositeClaims:Object.freeze([...(x.composite?.claims.keys()??[])]),
      compositeClaimProof:Object.freeze([...(x.composite?.claims.values()??[])].map(q=>Object.freeze({...q}))),
      compositeTransitions:Object.freeze(x.composite?.transitions.slice()??[]),compositeSelectedSecond:!!x.composite?.selectedSecond});
  }
  // Native broad-phase bounds are a derived cache, never a new shape.
  function pairedDerivedBoundsValid(m){
    if(!Object.hasOwn(m,'bounds'))return true;
    const b=m.bounds;
    if(!b||Object.keys(b).length!==4||!['x0','y0','x1','y1'].every(k=>Object.hasOwn(b,k)&&Number.isFinite(b[k])))return false;
    const derived=movementBounds({...m,bounds:null});
    return ['x0','y0','x1','y1'].every(k=>b[k]===derived[k]);
  }
  function pairedMovementMatches(expected,movement){
    if(!expected||!movement)return false;
    const shape=m=>JSON.stringify([m.radius,m.segments,m.strips,m.railSweep??null]);
    const e=expected.movement;
    return shape(e)===shape(movement)&&
      ['railTurn','railApproach','turnExit','simOnlySweep'].every(k=>e[k]===movement[k])&&
      Object.keys(movement).every(k=>Object.hasOwn(e,k)||k==='railExtension'||k==='bounds')&&
      pairedDerivedBoundsValid(movement)&&
      Number.isFinite(movement.railExtension??0)&&(movement.railExtension??0)>=0&&
      (movement.railExtension??0)<=expected.maximumRailExtension;
  }
  function pairedRoadClaimFits(actor,id,clearance,movement){
    const x=pairedRoad;
    if(!x)return true;
    if(actor!==x.actor)return false; // Closed fixture: never authorize detached/foreign claims.
    if(x.status==='fan')return pairedFanTravelClaim(x,actor,id,clearance,movement);
    if(!['road','composite'].includes(x.status)||!pairedTravelValid(x,actor)||!Number.isFinite(clearance)||clearance<0)return false;
    const expected=pairedTravelProof(x).moves.find(m=>m.node===id);
    if(x.status==='composite'&&expected&&id!==junctionId(actor.e.b))return false;
    if(!expected||!movement)return false;
    return pairedMovementMatches(expected,movement)&&
      clearance<=pairedTravelStop(x)-actor.distance-1e-8;
  }
  // Finite local resource handoff; old paired controller is archived,
  // not generalized by relaxing its closed-roster assertions.
  const INTERLOCK_LOCAL_RESOURCE_ENABLED=false;
  let localResource=null,localResourcePending=null;
  const localResources=new WeakMap(),localResourceCandidates=new WeakSet();
  function localResourceDisjoint(a,b){return a.every(x=>b.every(y=>x[2]<y[0]||y[2]<x[0]||x[3]<y[1]||y[3]<x[1]));}
  function localResourcePath(c){
    if(!fleet.includes(c)||c.kind!=='taxi'||c.lane!==0||c.nextParkingAt!==Infinity||itineraries.has(c)||
       c.parking||c.change||c.retiring||c.gone||c.mapHold||c.boarding||c.boarders||!c.chosen||!c.next||
       !Array.isArray(c.routeEdges)||c.routeEdges[0]!==c.next||!c.goal||c.routeMisses>=3||!stageOwnerProgress(c)||stageOwnerProgress(c).count)return null;
    const suffix=[c.e,...c.routeEdges];
    for(let n=3;n<=Math.min(6,suffix.length);n++){
      const route=suffix.slice(0,n),p=pairedPathGeometry(c,route);
      if(!p.complete||!p.moves.some(m=>m.required)||route.some(e=>!Number.isInteger(e.lanes)||e.lanes<1))continue;
      if(route.some((e,k)=>Math.hypot(e.b.x-c.goal.x,e.b.y-c.goal.y)<.001||
         k<route.length-1&&(!legalTurn(e,route[k+1],c.kind)||!canLeave(route[k+1],c.kind)||sealedTreeIngress(route[k+1])||
           c.admittedAt!=null&&reachesExit(e,c.kind)&&!reachesExit(route[k+1],c.kind))||
         ['20310067','288281160'].includes(e.sourceWayId)))continue;
      return p;
    }
    return null;
  }
  function localResourceHandoff(){
    const x=pairedRoad,c=x?.actor;
    if(!INTERLOCK_LOCAL_RESOURCE_ENABLED||localResource||localResourcePending||!pairedReceiverCurrent(x,c))return null;
    const proof=localResourcePath(c);if(!proof)return null;
    const offer=Object.freeze({source:x.receiverAck,generation:interlockToken(c),proof,sourceClock:clock});
    localResources.set(offer,{actor:c,source:x.receiverLease,world,fleet,goal:c.goal,trip:c.trip,suffix:c.routeEdges.slice()});
    localResourcePending=offer;return offer;
  }
  function localResourceSource(offer,R,epoch){
    const i=localResources.get(offer),x=pairedRoad,c=i?.actor;
    if(!INTERLOCK_LOCAL_RESOURCE_ENABLED||offer!==localResourcePending||!i||i.source!==x?.receiverLease||offer.source!==x.receiverAck||
       i.world!==world||i.fleet!==fleet||!fleet.includes(c)||interlockToken(c)!==offer.generation||
       worldRoadRevision!==i.source.roadRevision||junctionRevision!==i.source.junctionRevision||
       c.goal!==i.goal||c.trip!==i.trip||c.goal.x!==i.source.goalX||c.goal.y!==i.source.goalY||
       !Number.isFinite(c.speed)||!Number.isFinite(c.progressSpeed)||c.speed<0||c.progressSpeed<0||
       c.e!==i.source.edge||c.prev!==i.source.prev||c.s!==i.source.s||c.distance!==i.source.distance||
       c.lane!==i.source.lane||c.off!==i.source.off||c.prevOff!==i.source.prevOff||
       !c.chosen||c.next!==offer.proof.route[1]||!Array.isArray(c.routeEdges)||c.routeEdges.length!==i.suffix.length||
       c.routeEdges.some((e,k)=>e!==i.suffix[k])||c.speed>.02||c.progressSpeed>.02||
       !stageOwnerProgress(c)||stageOwnerProgress(c).count||junctionOwners.size)return null;
    const pose=place(c);if(pose.x!==i.source.pose.x||pose.y!==i.source.pose.y||pose.ang!==i.source.pose.ang)return null;
    const frame=captureInterlockRoadFrame(R,epoch,SofiaLive.simulationRows);
    if(!frame.observationComplete||frame.claims.length||frame.counts.cars!==2||frame.rows.length!==2||
       frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows)return null;
    const donor=fleet.find(q=>q!==c),proof=localResourcePath(donor);
    if(!proof||!localResourceDisjoint(offer.proof.rows.concat([offer.proof.receiver]),proof.rows.concat([proof.receiver])))return null;
    const plan=(a,p)=>({actor:a,generation:interlockToken(a),goal:a.goal,goalX:a.goal.x,goalY:a.goal.y,trip:a.trip,
      sourceDistance:a.distance,sourceS:a.s,sourcePrev:a.prev,sourcePrevOff:a.prevOff,sourceSuffix:a.routeEdges.slice(),p,lastEdge:a.e,lastDistance:a.distance,
      claims:new Map(),transitions:[],arrival:null});
    const q={offer,epoch,sourceClock:clock,world,fleet,roadRevision:worldRoadRevision,junctionRevision,plans:[plan(c,offer.proof),plan(donor,proof)]};
    localResourceCandidates.add(q);return q;
  }
  function localResourceRoadValid(q,r){
    const c=r.actor,p=r.p,k=p.route.indexOf(c.e),own=stageOwnerProgress(c);
    if(q.world!==world||q.fleet!==fleet||worldRoadRevision!==q.roadRevision||junctionRevision!==q.junctionRevision||
       !fleet.includes(c)||interlockToken(c)!==r.generation||c.goal!==r.goal||c.goal?.x!==r.goalX||c.goal?.y!==r.goalY||c.trip!==r.trip||
       c.kind!=='taxi'||c.nextParkingAt!==Infinity||itineraries.has(c)||c.parking||c.change||c.retiring||c.gone||c.mapHold||c.boarding||c.boarders||
       !own||k<0||c.routeMisses>=3||c.lane!==p.lanes[k]||c.off!==p.offs[k]||!Number.isFinite(c.s)||c.s<0||c.s>c.e.len||
       (k===0?c.prev!==r.sourcePrev||c.prevOff!==r.sourcePrevOff:c.prev!==p.route[k-1]||c.prevOff!==p.offs[k-1]))return false;
    const next=p.route[k+1],suffix=r.sourceSuffix.slice(k);
    if(!Array.isArray(c.routeEdges)||c.routeEdges.length!==suffix.length||c.routeEdges.some((e,j)=>e!==suffix[j]))return false;
    if(k===0?(!c.chosen||c.next!==next):c.chosen?(next?c.next!==next:!p.choices.includes(c.next)):!!c.next)return false;
    const pos=k===0?c.s-r.sourceS:p.remaining+p.route.slice(1,k).reduce((sum,e)=>sum+e.len,0)+c.s;
    const remain=r.sourceDistance+p.total-c.distance;
    if(k===p.route.length-1&&c.s>p.stop+1e-8)return false;
    return Number.isFinite(c.distance)&&c.distance>=r.sourceDistance&&Math.abs(c.distance-r.sourceDistance-pos)<=1e-8&&remain>=-1e-8&&
      (!own.count||own.remaining<=remain-1e-8)&&(!r.arrival||c.s===r.arrival.s&&c.distance===r.arrival.distance&&own.count===0&&(()=>{const v=place(c);return v.x===r.arrival.pose.x&&v.y===r.arrival.pose.y&&v.ang===r.arrival.pose.ang;})());
  }
  function localResourceAccept(q){
    if(!INTERLOCK_LOCAL_RESOURCE_ENABLED||localResource||!localResourceCandidates.has(q)||q?.offer!==localResourcePending||q.sourceClock!==clock||!q.plans.every(r=>localResourceRoadValid(q,r)))return false;
    localResourceCandidates.delete(q);localResource=q;localResourcePending=null;pairedRoad=null;clearNativeRoadOffers();return true;
  }
  const localResourceActor=c=>INTERLOCK_LOCAL_RESOURCE_ENABLED&&localResource?.plans.find(r=>r.actor===c);
  function localResourceClaimFits(actor,id,clearance,movement){
    if(!localResource)return null;
    const r=localResourceActor(actor),p=r?.p,k=p?.route.indexOf(actor.e),m=p?.moves[k];
    if(!r||!localResourceRoadValid(localResource,r)||r.arrival||!m||!actor.chosen||m.node!==id||id!==junctionId(actor.e.b)||
       m.next!==actor.next?.stableId||r.claims.has(k)||!Number.isFinite(clearance)||clearance<0)return false;
    return pairedMovementMatches(m,movement)&&clearance<=r.sourceDistance+p.total-actor.distance-1e-8;
  }
  function localResourceRoom(c){
    if(!localResource)return Infinity;
    const r=localResourceActor(c);
    if(!r||!localResourceRoadValid(localResource,r))throw Error('controlled local resource native road identity');
    return Math.max(0,r.sourceDistance+r.p.total-c.distance);
  }
  function localResourceClaimReceipt(actor,id,record){
    const r=localResourceActor(actor);if(!r)return;
    const k=r.p.route.indexOf(actor.e);
    if(r.claims.has(k)||r.p.moves[k]?.node!==id||!Number.isFinite(record.clearAt))throw Error('controlled local resource native claim');
    r.claims.set(k,{occurrence:k,id,clearAt:record.clearAt,firstObservedDistance:actor.distance,releasedAt:null});
  }
  function localResourceRoadStep(R){
    const q=localResource;if(!q)return;
    if(!Array.isArray(R?.peds)||R.peds.length||buses.length||activePedestrianClaims||!Array.isArray(SofiaLive.simulationRows)||SofiaLive.simulationRows.length||
       fleet.length!==q.plans.length||!q.plans.every(r=>localResourceRoadValid(q,r))||!Trams.localResourcePermission(q.offer,R.networkTrams))
      throw Error('controlled local resource current road/rail source');
  }
  function localResourceRoadPost(){
    const q=localResource;if(!q)return;
    for(const r of q.plans){
      const c=r.actor,p=r.p,own=stageOwnerProgress(c);
      if(!localResourceRoadValid(q,r)||c.distance<r.lastDistance)throw Error('controlled local resource native road post-step');
      if(c.e!==r.lastEdge){
        const k=p.route.indexOf(r.lastEdge),to=p.route.indexOf(c.e);
        if(to!==k+1||r.transitions.length!==k||c.distance<=r.lastDistance)throw Error('controlled local resource native transition');
        r.transitions.push(Object.freeze({occurrence:k,from:r.lastEdge.stableId,to:c.e.stableId,distance:c.distance,clock}));r.lastEdge=c.e;
      }
      r.lastDistance=c.distance;
      for(const [id,held] of junctionOwners)if(held.actor===c){
        const row=[...r.claims.values()].find(v=>v.id===id);
        if(!row||row.releasedAt!==null||row.clearAt!==held.clearAt)throw Error('controlled local resource foreign claim drift');
      }
      for(const row of r.claims.values())if(row.releasedAt===null&&junctionOwners.get(row.id)?.actor!==c){
        if(c.distance<row.clearAt-1e-8)throw Error('controlled local resource premature owner release');row.releasedAt=c.distance;
      }
      if(!r.arrival&&c.e===p.route.at(-1)&&pairedCompositeEndpointContains(p,c.s)&&!own.count&&
         c.speed<=.02&&c.progressSpeed<=.02&&r.transitions.length===p.moves.length&&
         p.moves.every((m,k)=>!m.required||r.claims.get(k)?.id===m.node)&&[...r.claims.values()].every(v=>v.releasedAt!==null)){
        const b=interlockRoadBodyBounds(c,c.s,c.s),pose=place(c),box=p.receiver;
        if(!b||b.box[0]<box[0]||b.box[1]<box[1]||b.box[2]>box[2]||b.box[3]>box[3]||!roadClear(c.kind,pose.x,pose.y,pose.ang))
          throw Error('controlled local resource receiver invalid');
        r.arrival=Object.freeze({edge:c.e.stableId,s:c.s,distance:c.distance,box,pose:Object.freeze({x:pose.x,y:pose.y,ang:pose.ang}),clock});
      }
    }
  }
  function localResourcePendingOffer(){return localResourcePending;}
  function localResourceRoadObservation(){
    return localResource?Object.freeze({epoch:localResource.epoch,plans:Object.freeze(localResource.plans.map(r=>Object.freeze({id:r.actor.id,sourceDistance:r.sourceDistance,
      distance:r.actor.distance,arrival:r.arrival,transitions:Object.freeze(r.transitions.slice()),claims:Object.freeze([...r.claims.values()].map(v=>Object.freeze({...v})))})))}):null;
  }

  function pairedRoadRoom(c){
    const x=pairedRoad;
    if(!x||c!==x.actor)return Infinity;
    if(x.status==='staged')return Infinity; // A native stage retains its own cap.
    if(x.status==='receiver'){
      if(!pairedReceiverCurrent(x,c)){x.status='fault';throw Error('controlled paired stationary receiver room invalid');}
      return 0;
    }
    const remain=pairedTravelStop(x)-c.distance,own=stageOwnerProgress(c);
    if(!pairedTravelValid(x,c)||!own||!Number.isFinite(remain)||remain< -1e-8||
       own.count&&own.remaining>remain-1e-8){x.status='fault';throw Error('controlled paired road identity or occupied stop drift');}
    return Math.max(0,remain);
  }
  function pairedRoadSubstep(R){
    const x=pairedRoad;if(!x)return;
    const c=x.actor,own=stageOwnerProgress(c);
    if(!pairedTravelValid(x,c)||!own||(x.initialQueue?!initialQueueRoster(c):fleet.length!==1)||buses.length||R?.peds?.length!==0||activePedestrianClaims||
       typeof SofiaLive==='undefined'||!Array.isArray(SofiaLive.simulationRows)||SofiaLive.simulationRows.length){x.status='fault';throw Error('controlled paired road invalidation');}
    if(x.status==='staged'){
      // Exact native private lease must authenticate the same offer.
      // No callback takes caller-supplied arbitrary actuation fields.
      const permit=Trams.pairedRoadPermission(x.offer,R.networkTrams);
      if(!permit)return;
      if(own.count||Math.abs(c.s-x.anchor.station)>1e-8||c.speed>.02||c.progressSpeed>.02||
         !stageGeometryCurrent(c,R,x.anchor))return;
      const frame=captureInterlockRoadFrame(R,permit.epoch,SofiaLive.simulationRows);
      if(!frame.observationComplete||frame.claims.length||(x.initialQueue?!initialQueueRoster(c,frame):
         frame.rows.length!==1||frame.rows[0].key!==x.offer.key||frame.rows[0].generation!==x.offer.generation||frame.counts.cars!==1)||
         frame.counts.buses||frame.counts.peds||frame.counts.visibleRoad||frame.counts.liveRows||
         JSON.stringify(pairedReceiverPose(c,x.offer.proof))!==JSON.stringify(x.offer.receiver))return;
      if(!cancelStageIntention(c,x.anchor))return;
      x.permit=permit;x.status='road';
    }
    if(x.status==='road'&&!Trams.pairedRoadPermission(x.offer,R.networkTrams)){x.status='fault';throw Error('controlled paired current cap ACK lost');}
    if(x.status==='receiver'&&x.compositePending&&Trams.pairedCompositePermission(x.compositePending,R.networkTrams)){
      if(!pairedCompositeAccept(x,R,x.compositePending))throw Error('controlled paired composite source changed');
    }
    if(x.status==='composite'&&!Trams.pairedCompositePermission(x.composite.offer,R.networkTrams))throw Error('controlled paired composite cap ACK lost');
    if(INTERLOCK_FAN_TRAVEL_ENABLED&&x.status==='receiver'&&x.fanLockObservation?.acceptedSource&&
       x.fanLockObservation.acceptedClock===clock&&Trams.pairedFanTravelPermission(x.fanLockObservation.offer,R.networkTrams)){
      if(!pairedFanTravelAccept(x,R,x.fanLockObservation.offer))throw Error('controlled fan source acceptance lost');
    }
    if(x.status==='fan'&&!Trams.pairedFanTravelPermission(x.fanTravel.offer,R.networkTrams))throw Error('controlled fan current rail ACK lost');
    if(x.status==='road'||x.status==='composite'||x.status==='fan'){
      const remain=pairedTravelStop(x)-c.distance;
      if(remain< -1e-8||own.count&&own.remaining>remain-1e-8){x.status='fault';throw Error('controlled paired road owner fit lost');}
      const path=x.status==='fan'?x.fanTravel.chosenPath:null;
      const terminal=x.status==='fan'?(path?{edge:path.route.at(-1).stableId,s:path.stop}:null):x.status==='composite'?{edge:x.composite.offer.proof.route[2].stableId,s:x.composite.offer.proof.stop}:x.offer.proof.receiver;
      if(terminal&&c.e?.stableId===terminal.edge&&Math.abs(c.s-terminal.s)<=1e-8&&
         own.count===0&&Math.abs(remain)<=1e-8&&c.speed<=.02&&c.progressSpeed<=.02){
        if(!pairedReceiverAcquire(x,c)){x.status='fault';throw Error('controlled paired stationary receiver certificate failed');}
      }
    }
  }

  function captureInterlockReceiverSlots(stamp,rows,claims,unknown){
    if(!ROAD_STAGE_INTENT_ENABLED)return Object.freeze([]);
    if(fleet.length>2048)return Object.freeze([Object.freeze({status:'unknown',reason:'receiver-candidate-bound',storageCurrent:null,admissionSupported:false})]);
    const staged=fleet.filter(c=>roadStageIntents.has(c));
    const result=[];
    if(staged.length>16)return Object.freeze([{status:'unknown',reason:'receiver-candidate-bound',storageCurrent:null,admissionSupported:false}].map(Object.freeze));
    for(const c of staged){
      const i=roadStageIntents.get(c),key='road:'+c.id;
      const base={...stamp,key,generation:interlockToken(c),scope:'current-indexed-road-storage',receiver:null,blockers:Object.freeze([]),
        storageCurrent:null,rearClearProven:false,railClearProven:false,futureCapacityGuaranteed:false,admissionSupported:false};
      const fail=reason=>result.push(Object.freeze({...base,status:'unknown',reason}));
      if(unknown.length){fail('road-observation-incomplete');continue;}
      const own=stageOwnerProgress(c);
      if(!stageIdentityCurrent(c,i)||!i.geometryKnown||!own||own.count||Math.abs(c.s-i.station)>1e-8||
         ![c.speed,c.progressSpeed].every(v=>Number.isFinite(v)&&v>=0&&v<=.02)){fail('stage-not-stationary-and-claim-free');continue;}
      const stage=rows.find(q=>q.key===key&&q.generation===base.generation&&q.pose);
      if(!stage||Math.hypot(stage.pose.x-BOTEV_ROAD_STAGE.x,stage.pose.y-BOTEV_ROAD_STAGE.y)>1e-8||
         Math.abs(stage.pose.ang-BOTEV_ROAD_STAGE.ang)>1e-8){fail('stage-index-unavailable');continue;}
      let lane=c.lane,off=c.off,prev=c.e,prevOff=off,valid=true;
      for(let n=0;n<6;n++){
        const e=c.routeEdges[n];
        if(!e||!e.a||!e.b||e.a!==prev.b){valid=false;break;}
        const l=laneOffset(e,lane,c.kind);
        if(!l||!Number.isInteger(l.idx)||!Number.isFinite(l.off)||e.a!==prev.b||!legalTurn(prev,e,c.kind)){
          valid=false;break;
        }
        lane=l.idx;prevOff=off;off=l.off;prev=e;
      }
      const e=c.routeEdges[5],incoming=c.routeEdges[4],next=c.routeEdges[6],s=2.688;
      const dim=VehicleGeometry.size(c.kind);
      if(!valid||!e||!incoming||!next||prev!==e||e.sourceWayId!=='1054414078'||incoming?.sourceWayId!=='630209981'||next?.sourceWayId!=='22878513'||
         e.closed||e.round||!legalTurn(e,next,c.kind)||[e,incoming,next].some(q=>!q.road||StreetGeometry.underground(q.road))||
         ![e.len,e.dx,e.dy,e.a.x,e.a.y,off,prevOff,dim.l,dim.w].every(Number.isFinite)||
         dim.l<=0||dim.w<=0||lane!==0||s<=MAX_TURN_SPAN||e.len-s<=MAX_TURN_SPAN||s<=turnBlend(e,c.kind)||e.len-s<=turnBlend(e,c.kind)){
        fail('receiver-geometry-unsupported');continue;
      }
      const p=Object.freeze({x:e.a.x+e.dx*s-e.dy*off,y:e.a.y+e.dy*s+e.dx*off,ang:Math.atan2(e.dy,e.dx),underground:false});
      // Exact primary pose of place() on this source branch; refuse if
      // native roadClear would switch to a different fallback offset.
      if(!roadClear(c.kind,p.x,p.y,p.ang)){fail('receiver-primary-pose-offroad');continue;}
      const stop=Math.max(entryStopLine(e,next,dim.l,e.len-s),dim.l+(e.b.throughMargin||0));
      if(!Number.isFinite(stop)||stop<0||s>e.len-stop){fail('receiver-stop-line');continue;}
      const receiver=Object.freeze({edge:e.stableId,lane,off,s,pose:p,halfLength:dim.l+GAP,halfWidth:dim.w,
        nativeStaticStop:stop,stationarySlotOnly:true,nativeRoadPoseAccepted:true});
      const blockers=[],unresolved=[];
      for(const row of rows){
        if(row.key===key)continue;
        if(row.kind==='pedestrian'){
          // No native pedestrian motion/occupancy proof at this layer.
          unresolved.push(row.key);continue;
        }
        if(row.key.startsWith('live-road:')){unresolved.push(row.key);continue;}
        // A raw hidden bus is not a current indexed physical body, but
        // can activate later. Future storage is explicitly never asserted.
        if(row.key.startsWith('bus:')&&!row.visible){if(row.expectedVisible!==false)unresolved.push(row.key);continue;}
        const kind=row.indexedBodyKind??row.kind;
        if(!['sedan','hatch','taxi','police','van','semi','bus','trolleybus'].includes(kind)||!row.pose){unresolved.push(row.key);continue;}
        const q=VehicleGeometry.size(kind);
        if(![q.l,q.w,row.pose.x,row.pose.y,row.pose.ang].every(Number.isFinite)||q.l<=0||q.w<=0){unresolved.push(row.key);continue;}
        // Native SAT with both true body projections and a following
        // margin on the receiving taxi's longitudinal axis.
        // Deliberately conservative across layers: no underground exemption here.
        if(VehicleGeometry.boxesOverlap({l:receiver.halfLength,w:receiver.halfWidth},p,q,row.pose,.006))blockers.push(row.key);
      }
      // A claim nearby is not physical occupancy, but its movement could
      // cross this slot; no claim clearance or future capacity is issued.
      const nativeClaims=Object.freeze(claims.filter(q=>q.actor!==key).map(q=>q.key).sort(interlockOrder));
      result.push(Object.freeze({...base,receiver,blockers:Object.freeze(blockers.sort(interlockOrder)),
        unresolved:Object.freeze(unresolved.sort(interlockOrder)),nativeClaims,
        status:blockers.length?'occupied':unresolved.length?'unknown':'current-clear',
        reason:blockers.length?'indexed-body':unresolved.length?'unresolved-participant':null,
        storageCurrent:blockers.length?false:unresolved.length?null:true}));
    }
    return Object.freeze(result);
  }

  function captureInterlockRoadFrame(R,epoch,liveObservationRows){
    const unknown=[],unsupported=[],rows=[],claims=[],seen=new Set(),actors=new Map();
    const counts={cars:fleet.length,buses:buses.length,peds:Array.isArray(R?.peds)?R.peds.length:null,
      visibleRoad:null,liveRows:Array.isArray(liveObservationRows)?liveObservationRows.filter(q=>['bus','trolleybus'].includes(q?.kind)).length:null};
    const stamp={epoch,roadClock:clock,worldRoadRevision,junctionRevision,worldGeneration:interlockToken(world),fleetGeneration:interlockToken(fleet)};
    const out=()=>Object.freeze({...stamp,counts:Object.freeze(counts),rows:Object.freeze(rows.sort((a,b)=>interlockOrder(a.key,b.key))),
      claims:Object.freeze(claims.sort((a,b)=>interlockOrder(a.key,b.key))),unknown:Object.freeze([...new Set(unknown)].sort(interlockOrder)),unsupported:Object.freeze([...new Set(unsupported)].sort(interlockOrder)),
      receiverSlots:captureInterlockReceiverSlots(stamp,rows,claims,unknown),observationComplete:unknown.length===0,clearanceProven:false,admissionSupported:false});
    if(!Number.isSafeInteger(epoch)||epoch<1||!Number.isFinite(clock)||!R||R.g!==world||!Array.isArray(R.peds)||!Array.isArray(R.cars)){
      unknown.push('road-world-or-renderer-unavailable');return out();
    }
    if(!Array.isArray(liveObservationRows))unknown.push('live-frame-unavailable');
    if(R.cars.length)unknown.push('legacy-road-roster-present');
    if(fleet.length+buses.length+R.peds.length>2048||junctionOwners.size>256||
       (Array.isArray(liveObservationRows)&&liveObservationRows.length>1024)){unknown.push('road-roster-bound');return out();}
    const pose=p=>p&&[p.x,p.y,p.ang].every(Number.isFinite)?Object.freeze({x:p.x,y:p.y,ang:p.ang,underground:!!p.underground}):null;
    const add=(a,key,kind,p,extra)=>{
      if(typeof key!=='string'||!key||key.length>160||seen.has(key)){unknown.push('road-duplicate-or-unknown-id');return;}
      seen.add(key);actors.set(a,key);
      const q=pose(p);if(!q&&extra.poseRequired!==false)unknown.push('road-pose-unknown:'+key);
      rows.push(Object.freeze({key,generation:interlockToken(a),kind,pose:q,...extra}));
    };
    for(const c of fleet){
      const key='road:'+c.id;
      add(c,key,c.kind,vehicleIndex.get(c)?.p??null,{source:'sim',edge:c.e?.stableId??null,lane:Number.isInteger(c.lane)?c.lane:null,s:Number.isFinite(c.s)?c.s:null,measuredDistance:Number.isFinite(c.distance)?c.distance:null,
        active:!c.gone,retiring:!!c.retiring,parking:!!c.parking,laneChanging:!!c.change,mapHold:!!c.mapHold,
        boarding:!!c.boarding,chosen:!!c.chosen,next:c.next?.stableId??null});
      if(typeof c.id!=='string'||!c.e||!Number.isFinite(c.s))unknown.push('road-source:'+key);
      if(c.retiring||c.gone||c.parking||c.change||c.mapHold||c.boarding)unsupported.push('road-lifecycle:'+key);
    }
    // Raw bus actors include suppressed/parked/retiring instances. Never reconstruct actual ownership from visible clones.
    // Use the native index refreshed immediately before the actual rail prepass. No place()/placeBus() calls.
    // Visible buses may be clones during handoff; report unmatched or multiply matched IDs explicitly.
    const carObjects=new Set(fleet),indexedRoad=[...vehicleIndex.values()].filter(q=>q.actor&&!carObjects.has(q.actor));
    if(indexedRoad.length>2048){unknown.push('indexed-road-bound');return out();}
    counts.visibleRoad=indexedRoad.length;
    const visibleById=new Map();
    for(const q of indexedRoad){
      const id=q.actor.id;if(typeof id!=='string'){unknown.push('indexed-road-id-unknown');continue;}
      const list=visibleById.get(id)??[];list.push(q);visibleById.set(id,list);
    }
    // Native bus construction has no source field. Membership of the raw
    // service fleet and its registered servicePath establishes provenance;
    // current return paths and lifecycle remain separate from that identity.
    const rawServices=new Set(busRoutes??[]);
    const busIds=new Set(buses.map(b=>b.id));
    const represented=Array.isArray(liveObservationRows)?representedBusServices(liveRoadTransit(liveObservationRows)):null;
    for(const b of buses){
      const key='bus:'+b.id,exact=vehicleIndex.get(b),matches=visibleById.get(b.id)??[];
      const indexed=exact??(matches.length===1?matches[0]:null),visible=!!indexed;
      const nativeSource=(b.source==null||b.source==='sim')&&typeof b.id==='string'&&b.id.startsWith('sim:')&&
        ['bus','trolleybus'].includes(b.kind)&&rawServices.has(b.servicePath);
      const shouldIndex=represented===null?null:!!((!b.retired||b.fadeRemaining>0||b.fadeInRemaining>0||b.transitionBlocked)&&
        (!(b.layover>0)||b.terminalHold)&&!represented.has(b.id));
      const direct=!!exact&&exact.actor===b&&exact.kind==='bus';
      const clone=!!indexed&&!exact&&indexed.kind==='bus'&&indexed.actor.r===b.r&&indexed.actor.servicePath===b.servicePath&&
        indexed.actor.s===b.s&&indexed.actor.dir===b.dir&&indexed.actor.source!=='live'&&indexed.actor.source!=='stale';
      add(b,key,b.kind,indexed?.p??null,{source:nativeSource?'sim':b.source??null,rawSource:b.source??null,
        nativeService:nativeSource,visible,expectedVisible:shouldIndex,poseRequired:visible,poseFromClone:clone,indexedBodyKind:visible?indexed.kind:null,
        retiring:!!b.retired,finishing:!!b.finishing,represented:represented?.has(b.id)??null,
        layover:(b.layover??0)>0,fade:!!(b.fadeRemaining||b.fadeInRemaining),transitionBlocked:!!b.transitionBlocked,
        terminalHold:!!b.terminalHold,turning:!!b.turning,boarding:!!(b.boarding||b.boarders?.length),
        waiting:(b.wait??0)>0,pendingReturn:!!b.pendingReturn,registeredCurrentPath:rawServices.has(b.r),
        s:Number.isFinite(b.s)?b.s:null,dir:[1,-1].includes(b.dir)?b.dir:null,measuredDistance:Number.isFinite(b.distance)?b.distance:null});
      if(!nativeSource||!b.r||!Number.isFinite(b.s)||![1,-1].includes(b.dir)||matches.length>1||
         visible!==shouldIndex||visible&&!direct&&!clone)unknown.push('bus-source-or-index:'+key);
      if(!nativeSource||!direct||b.retired||b.finishing||b.layover>0||b.transitionBlocked||b.turning||b.fadeRemaining||b.fadeInRemaining||
         b.terminalHold||b.pendingReturn||b.boarding||b.boarders?.length||b.wait>0||!rawServices.has(b.r))unsupported.push('bus-lifecycle-or-source:'+key);
    }
    if(indexedRoad.some(q=>!busIds.has(q.actor.id)&&!['live','stale'].includes(q.actor.source)))unknown.push('indexed-road-unbound');
    // Anonymous pedestrians cannot establish stable cross-frame identity; retain bounded observations, mark incomplete.
    let anonymous=0;
    for(const p of R.peds){
      const stable=typeof p.citizenId==='string'&&p.citizenId;
      const key='ped:'+(stable||'anonymous-observation-'+(++anonymous));
      add(p,key,'pedestrian',{x:p.x,y:p.y,ang:0},{source:'sim',stableIdentity:!!stable,state:p.state??null,
        boarding:!!p.boarding,crossing:!!p.crossingJunction,gone:!!p.gone,dormant:p.citizenLifecycle==='dormant'});
      if(!stable)unknown.push('pedestrian-identity-unknown');
      if(p.boarding||p.crossingJunction||p.gone||p.citizenLifecycle==='dormant'||p.state==='inside')unsupported.push('pedestrian-lifecycle');
    }
    if(Array.isArray(liveObservationRows))for(let n=0;n<liveObservationRows.length;n++){
      const q=liveObservationRows[n];if(q?.kind==='tram')continue;
      if(!['bus','trolleybus'].includes(q?.kind)){unknown.push('live-unrecognized-row');continue;}
      unsupported.push('live-road-motion-unknown');
      const key='live-road:'+String(q.id??q.vehicleId??'unknown:'+n);
      add(q,key,q.kind,q,{source:q.source??'unknown',stableIdentity:false,active:true});
    }
    for(const [key,q] of junctionOwners){
      const actor=actors.get(q.actor)??null;
      claims.push(Object.freeze({key,actor,generation:actor?interlockToken(q.actor):null,x:q.node?.x??null,y:q.node?.y??null,
        underground:!!q.node?.underground,clearAt:Number.isFinite(q.clearAt)?q.clearAt:null,pedestrian:!!q.pedestrian,movementPresent:!!q.movement,
        measuredDistance:Number.isFinite(q.actor?.distance)?q.actor.distance:null}));
      if(!actor||!q.node||![q.node.x,q.node.y].every(Number.isFinite)||q.clearAt!==null&&!Number.isFinite(q.clearAt))unknown.push('road-owner-unbound');
    }
    if(activePedestrianClaims!==claims.filter(q=>q.pedestrian).length)unknown.push('pedestrian-claim-count-mismatch');
    return out();
  }

  function previewRouteContinuation(c,{maxEdges=6,maxDistance=8}={}){
    if(!Number.isInteger(maxEdges)||maxEdges<1||maxEdges>12||
       !Number.isFinite(maxDistance)||maxDistance<=0||maxDistance>12)
      throw new RangeError('Invalid continuation bounds');
    const id=e=>e?.stableId??null;
    const context={clock,queue:new Map(queueDelay),band:demandBand(world)};
    const draft={...c,routeEdges:c.routeEdges?.slice()??c.routeEdges};
    const stats={plans:0,expanded:0,failed:0},steps=[];
    let leg=itineraries.get(c),distance=0,reason='edge-limit',effect=null,attempted=null;
    const fields=()=>Object.freeze({
      edge:id(draft.e),prev:id(draft.prev),s:draft.s,lane:draft.lane,
      off:draft.off,prevOff:draft.prevOff,trip:draft.trip,
      goal:draft.goal?Object.freeze({...draft.goal}):null,
      routeEdges:draft.routeEdges?Object.freeze(draft.routeEdges.map(id)):null,
      roundExit:id(draft.roundExit),routeMisses:draft.routeMisses,
      retryRouteAt:draft.retryRouteAt,reviewAt:draft.reviewAt,choice:draft.choice,
      chosen:!!draft.chosen,next:id(draft.next),turn:draft.turn,reviewedExit:!!draft.reviewedExit
    });
    const finish=(actor,status)=>{
      if(!leg)return;
      effect=status;
      if(status!=='arrived'&&actor.goal===leg.goal){actor.goal=null;actor.routeEdges=null;}
      leg=null;
    };
    const source=fields();
    const known=e=>e&&e.stableId!=null&&edges.includes(e)&&Number.isFinite(e.len)&&e.len>0;
    if(!['sedan','taxi'].includes(draft.kind)||!known(draft.e)||
       !Number.isFinite(draft.s)||draft.s<0||draft.s>draft.e.len||
       !Number.isInteger(draft.lane)||!Number.isFinite(draft.off)||
       !Number.isFinite(draft.v)||draft.v<=0||draft.e.closed||
       draft.parked||draft.parking||draft.change||draft.retiring||draft.mapHold)
      reason='unsupported-source';
    else for(let i=0;i<maxEdges;i++){
      const e=draft.e,span=e.len-draft.s;
      if(e.round){reason='roundabout-unsupported';break;}
      if(distance+span>maxDistance){reason='distance-limit';break;}
      if((!draft.chosen&&draft.next!=null)||
         (draft.chosen&&draft.next!=null&&!known(draft.next))){
        reason='invalid-choice';break;
      }
      effect=null;
      const before=fields();
      if(!draft.chosen){draft.next=planNextEdge(draft,context,stats,finish);draft.chosen=true;}
      const n=draft.next;
      if(!n){reason='no-next-edge';attempted=Object.freeze({before,after:fields(),next:null,itineraryEffect:effect});break;}
      if(!known(n)||n.round||n.a!==e.b||n.closed||
         !legalTurn(e,n,draft.kind)||!canLeave(n,draft.kind)){
        reason='unsupported-transition';attempted=Object.freeze({before,after:fields(),next:id(n),itineraryEffect:effect});break;
      }
      if(leg?.node===e.b)finish(draft,'arrived');
      distance+=span;
      draft.prev=e;draft.prevOff=draft.off;
      if(draft.routeEdges&&draft.routeEdges[0]===n)draft.routeEdges.shift();else draft.routeEdges=null;
      draft.e=n;draft.roundExit=null;draft.s=0;
      const lane=laneOffset(n,draft.lane,draft.kind);draft.off=lane.off;draft.lane=lane.idx;
      draft.chosen=false;draft.next=null;draft.turn=0;draft.reviewedExit=false;
      steps.push(Object.freeze({before,after:fields(),next:id(n),nominalDistance:distance,
        projectedTransition:true,itineraryEffect:effect}));
    }
    return Object.freeze({actorId:c.id,sourceClock:clock,sourceRoadRevision:worldRoadRevision,
      sourceJunctionRevision:junctionRevision,source,steps:Object.freeze(steps),attempted,
      nominalDistance:distance,stopReason:reason,stats:Object.freeze(stats),
      clearanceProven:false,admissionSupported:false});
  }
  // Follow outgoing edges only. One-way entrances into a small street
  // tree do not let local drivers escape repeated opposing turnarounds.
  // Limit this startup check to six nodes to bound work per candidate.
  function enclosedStreetTree(start){
    const seen=new Set([start]);
    let connections=0;
    for(const n of seen){
      if(boardEdge(n)||seen.size>6)return null;
      for(const e of n.out){
        if(e.closed)continue;
        if(e.one||!e.b.out.includes(e.twin))return null;
        seen.add(e.b);
        connections++;
      }
    }
    return connections===2*(seen.size-1)?seen:null;
  }
  // An incoming edge with no reverse connection into a closed street
  // tree is a trap for through traffic, not a local resident's route.
  // Check current topology (including closures), not the OSM way ID.
  function sealedTreeIngress(e){
    return !e.b.out.includes(e.twin)&&!!enclosedStreetTree(e.b);
  }
  // Reverse reachability is over directed edges, since arriving from a
  // different approach changes the legal turns. Only allow a U-turn when
  // the normal route fallback would have no forward continuation.
  const exitAccess=new Map(),railFreeAccess=new Map();
  function reachesExit(edge,kind,avoidRail=false){
    const cache=avoidRail?railFreeAccess:exitAccess;
    // Even a two-way dead end tests this body's turn clearance.
    if(!cache.has(kind)){
      const reached=new Set();
      for(const e of edges)if(boardEdge(e.b)&&allowed(e,kind)&&!(avoidRail&&e.railPinch))reached.add(e);
      for(const next of reached)for(const prev of next.a.incoming){
        if((avoidRail&&prev.railPinch)||reached.has(prev)||!allowed(prev,kind)||!legalTurn(prev,next,kind))continue;
        if(prev.twin===next&&next.a.out.some(e=>e!==next&&legalTurn(prev,e,kind)))continue;
        reached.add(prev);
      }
      cache.set(kind,reached);
    }
    return cache.get(kind).has(edge);
  }
  function seedApproach(q,kind,initialLane,tramRows,threatened){
    const body=VehicleGeometry.size(kind).l,tram=VehicleGeometry.size('tram');
    const tramRadius=Math.hypot(tram.l,tram.w);
    // Keep the intended first link and destination. Stage on a
    // legal approach before the crossing, outside the tram sweep.
    const options=[[q]];
    for(const route of options){
      const link=route[0];
      for(const prev of link.a.incoming){
        if(prev===link.twin||route.includes(prev)||prev.round||prev.closed||prev.railPinch||prev.railApproach||
           !allowed(prev,kind)||!legalTurn(prev,link,kind)||!paintedTurnFits(prev,link,kind)||
           StreetGeometry.underground(prev.road))continue;
        if(route.length===1&&prev.len<2*body+.55)options.push([prev,q]);
        const line=prev.len-entryStopLine(prev,link,body);
        const start=Math.min(line,prev.len-body-.55);
        if(start<body+GAP)continue;
        const lane=laneOffset(prev,initialLane,kind);
        const staged={kind,e:prev,next:link,s:start,lane:lane.idx,off:lane.off};
        const p=place(staged),horizon=(prev.len-start+route.reduce((n,r)=>n+r.len,body))/.48+SIGNAL_CYCLE;
        if(p.x<0||p.y<0||p.x>GRID||p.y>GRID||!roadClear(kind,p.x,p.y,p.ang))continue;
        if(fleet.some(c=>c.e===prev&&sharesStrip(kind,lane.idx,lane.off,c)&&Math.abs(c.s-start)<gapFor(c.kind,kind)))continue;
        const tree=enclosedStreetTree(prev.b);
        if(tree&&fleet.some(c=>tree.has(c.e.a)||tree.has(c.e.b)))continue;
        if(threatened(place({...staged,s:line}),horizon)||threatened(p,horizon)||
           nearbyVehicles(p.x,p.y,1,false).some(other=>vehicleFootprintsOverlap(kind,p,other.kind,other.p,GAP))||
           tramRows.some(t=>t&&Math.hypot(p.x-t.x,p.y-t.y)<Math.hypot(body,VehicleGeometry.size(kind).w)+tramRadius+GAP))continue;
        return {e:prev,s:start,lane,route};
      }
    }
    return null;
  }
  function spawn(i,entering=false,R=null) {
    build();
    const source=entering?entryEdges:tripEdges;
    if(!source?.length)return null;
    // Prefer long edges with room, distributed across the complete board.
    let e=null,s=0,lane=null,approach=null;
    const kind=KINDS[(i||0)%KINDS.length];
    const serial=spawnSerial++,seed=(i||0)*65537+serial*8191;
    for(let k=0;k<Math.min(source.length,64);k++){
      const q=source[Math.floor(hashUnit(seed+k*17)*source.length)];
      if(q.round||!allowed(q,kind)||q.len<(kind==='semi'?.65:.25)||q.a.x<0||q.a.y<0||q.a.x>GRID||q.a.y>GRID||q.b.x<0||q.b.y<0||q.b.x>GRID||q.b.y>GRID)continue;
      if(entering&&!reachesExit(q,kind))continue;
      if(q.railPinch||q.railApproach&&R?.networkTrams?.length&&tramOnRun(q.railApproach,R.networkTrams,0,.48))continue;
      // Local trips can circulate away from the boundary. Do not start
      // one on a clipped interior stub without a legal way off it.
      if(!entering&&!canLeave(q,kind))continue;
      const body=VehicleGeometry.size(kind).l;
      let l=laneOffset(q,null,kind);
      let pos=entering?body+.025:hashUnit(seed+k*31)*q.len;
      // Keep local trips on their selected street when the lane begins at a crossing.
      if(!entering&&q.crossingStart===0&&pos<body+.30&&q.len>2*body+.31)pos=body+.31;
      if(entering){
        // Move along the offset lane until its centre is inside the board.
        // Never clamp world coordinates independently of route distance.
        const ox=q.a.x-q.dy*l.off,oy=q.a.y+q.dx*l.off;
        if(q.dx>0)pos=Math.max(pos,(.001-ox)/q.dx);
        if(q.dx<0)pos=Math.max(pos,(GRID-.001-ox)/q.dx);
        if(q.dy>0)pos=Math.max(pos,(.001-oy)/q.dy);
        if(q.dy<0)pos=Math.max(pos,(GRID-.001-oy)/q.dy);
        if(pos>q.len-body-.425)continue;
      }
      if(entering&&q.len<2*body+.45)continue;
      if(!entering){
        // Never seed a car inside a roundabout yield zone. It would
        // obstruct the very circulating vehicle it needs to wait for.
        const ring=q.b.out.find(out=>out.round);
        // The Stambolov merge has three converging short one-way
        // approaches. A car born past the reservation line cannot
        // yield to an adjacent vehicle already entering the same lane.
        if(q.b.out.some(out=>out.sourceWayId==='1387544994')&&
           q.len-pos<entryStopLine(q,q.b.out[0],body))continue;
        let end=ring||boulevardGap(q)||tsankovApproach(q)?q.len-entryStopLine(q,ring,body):q.len;
        // Never start downstream of a merge reservation, including
        // the advance line on the feeder of a short one-way exit.
        const gap=q.exitMargin||(q.b.out.length===2&&q.b.mergeSetback);
        if(gap)end=Math.min(end,q.len-body-gap);
        const link=q.b.out.length===1&&q.b.out[0];
        if(link?.exitMargin)end=Math.min(end,q.len+link.len-body-link.exitMargin);
        for(const out of q.b.out)if(out.b.mergeSetback&&out.len<body+out.b.mergeSetback)
          end=Math.min(end,q.len+out.len-body-out.b.mergeSetback);
        if(pos>end)continue;
        // A neighbouring lane on this road preserves the intended route.
        const first=l.idx,radius=Math.hypot(body,VehicleGeometry.size(kind).w)+.02;
        const initial=pos;
        for(let attempt=0;attempt<q.lanes*2;attempt++){
          if(attempt===q.lanes){
            // Try one body half-length farther along the same lane before
            // changing streets. Keep the entire front inside the segment.
            pos=initial+body;
            if(pos+body>q.len||pos>end)break;
          }
          const lane=laneOffset(q,(first+attempt)%q.lanes,kind);
          if(q.sourceWayId==='956532189'&&lane.idx===2&&q.len-pos<body+.28){l=null;continue;}
          const p={x:q.a.x+q.dx*pos-q.dy*lane.off,y:q.a.y+q.dy*pos+q.dx*lane.off,ang:Math.atan2(q.dy,q.dx)};
          if(StreetGeometry.underground(q.road))p.underground=true;
          if(!nearbyVehicles(p.x,p.y,radius,!!p.underground).some(other=>
              vehicleFootprintsOverlap(kind,p,other.kind,other.p))){
            l=lane;break;
          }
          l=null;
        }
        if(!l)continue;
      }
      // Initial placement must not bypass the crossing reservation.
      if(q.crossingBox&&q.crossingBox.offset>=0&&q.len-pos+q.crossingBox.offset<body+(q.crossingBox.margin??.30)||
         q.crossingStart!=null&&Math.abs(pos-q.crossingStart)<body+(q.crossingBox?.margin??.30)||
         q.extraCrossings?.some(box=>Math.abs(q.len-pos+box.offset)<body+(box.margin??.30)))continue;
      const x=q.a.x+q.dx*pos-q.dy*l.off,y=q.a.y+q.dy*pos+q.dx*l.off,ang=Math.atan2(q.dy,q.dx);
      // Clipping the road centreline does not clip the offset lane.
      if(x<0||y<0||x>GRID||y>GRID)continue;
      if(!roadClear(kind,x,y,ang)||turningCoaches.size&&inCoachTurn(null,kind,{x,y,ang}))continue;
      // Initial placement and later admission both reserve the real tram
      // footprint. A missing heading is checked conservatively by radius;
      // malformed positions are ignored rather than poisoning SAT math.
      const tramRows=StreetGeometry.underground(q.road)?[]:R?.networkTrams||[];
      let blockedByTram=false;
      for(const tr of tramRows){
        if(!tr||!Number.isFinite(tr.x)||!Number.isFinite(tr.y))continue;
        const dx=Number(tr.dx),dy=Number(tr.dy),hasDirection=Number.isFinite(dx)&&Number.isFinite(dy)&&(Math.hypot(dx,dy)>1e-8);
        const suppliedAngle=Number(tr.ang),tramAng=hasDirection?Math.atan2(dy,dx):Number.isFinite(suppliedAngle)?suppliedAngle:0;
        if(hasDirection||Number.isFinite(suppliedAngle)){
          if(vehicleFootprintsOverlap(kind,{x,y,ang},'tram',{x:tr.x,y:tr.y,ang:tramAng})){blockedByTram=true;break;}
          // At a clipped entrance a car has no retreat if an opposing
          // tram reaches its lane before it can clear the first segment.
          if(entering&&hasDirection&&tr.source==='sim'&&dx*q.dx+dy*q.dy<-.85&&tr.speed>0){
            const along=(tr.x-x)*q.dx+(tr.y-y)*q.dy;
            const side=Math.abs((tr.x-x)*q.dy-(tr.y-y)*q.dx);
            const reach=VehicleGeometry.size('tram').l+body;
            if(along>0&&along<q.len-pos+reach&&side<.5&&
               along<reach+tr.speed*4&&typeof Trams!=='undefined'&&Trams.departureSweep&&
               Trams.departureSweep(tr,4).some(p=>vehicleFootprintsOverlap(kind,{x,y,ang},'tram',p,.04))){
              blockedByTram=true;break;
            }
          }
        }else{
          const carSize=VehicleGeometry.size(kind),tramSize=VehicleGeometry.size('tram');
          const safeRadius=Math.hypot(carSize.l,carSize.w)+Math.hypot(tramSize.l,tramSize.w)+.006;
          if(Math.hypot(x-tr.x,y-tr.y)<=safeRadius){blockedByTram=true;break;}
        }
      }
      if(blockedByTram)continue;
      if(entering&&nearbyVehicles(x,y,1,StreetGeometry.underground(q.road)).some(other=>VehicleGeometry.intersectsDisc(
        other.kind,x,y,body+.06,other.p.x,other.p.y,other.p.ang)))continue;
      if(entering&&R?.nearPeds&&R.nearPeds(x,y,body+.15).some(p=>!p.gone&&p.state!=='inside'&&
        VehicleGeometry.intersectsDisc(kind,p.x,p.y,.09,x,y,ang)))continue;
      if(entering&&pedestrianClaimBlocksVehicle({e:q,off:l.off,lane:l.idx,kind},kind,{x,y,ang},0))continue;
      if(fleet.some(c=>c.e===q&&sharesStrip(kind,l.idx,l.off,c)&&Math.abs(c.s-pos)<gapFor(c.kind,kind)))continue;
      if(!entering){
        const tree=enclosedStreetTree(q.b);
        if(tree&&fleet.some(c=>tree.has(c.e.a)||tree.has(c.e.b)))continue;
      }
      if(!entering&&q.len<2*body+.55&&typeof Trams!=='undefined'&&Trams.departureSweep){
        const seconds=(q.len-pos+body+.55)/.48+.6;
        const threatened=(p,secondsAhead=seconds)=>tramRows.some(tr=>tr?.source==='sim'&&tr.speed>0&&
          Math.hypot(p.x-tr.x,p.y-tr.y)<=secondsAhead*tr.speed+body+1&&
          Trams.departureSweep(tr,secondsAhead,true).some(t=>vehicleFootprintsOverlap(kind,p,'tram',t,.06)));
        if(threatened({x,y,ang})){
          approach=seedApproach(q,kind,l.idx,tramRows,threatened);
          if(!approach)continue;
        }
      }
      e=q;s=pos;lane=l;break;
    }
    if(!e)return null;
    const car={id:`car:${serial}`,e,s,distance:0,wheelDistance:0,off:lane.off,lane:lane.idx,v:.48+hashUnit(seed+101)*.26,speed:.25,turn:0,blink:0,seed,choice:0,goal:chooseDestination(e.a.x,e.a.y,seed+31337,e,kind),trip:0,
      // Replacement cars often occupy the same fleet slot for their entire
      // life. Use the admission serial for appearance, never that slot.
      kind,driverProfile:driverProfile(kind,seed),variant:(Math.floor(serial/KINDS.length)+serial)%24,col:COLS[serial%COLS.length],stuck:0,roundExit:null,
      routeEdges:null,routeMisses:0,retryRouteAt:0,admittedAt:entering?clock:null};
    if(approach)Object.assign(car,{e:approach.e,s:approach.s,lane:approach.lane.idx,off:approach.lane.off,
      next:approach.route[0],routeEdges:approach.route,chosen:true,turn:Math.sign(approach.e.dx*approach.route[0].dy-approach.e.dy*approach.route[0].dx)});
    return car;
  }
  function seed(n,R=null) {
    initialized=true;growthAt=0;
    resetTrips();
    for(const c of fleet)releaseParking(c);
    queueDelay.clear();railGaps.clear();fleet=[];spawnSerial=0;nextAdmission=clock;junctionOwners.clear();railTurns.clear();junctionClaimBuckets.clear();activePedestrianClaims=0;
    Object.assign(parkingStats,{arrivals:0,departures:0});
    resetPoseDiagnostics();
    resetPressure();
    Object.assign(networkStats,{travelTiles:0,delaySeconds:0,junctionsCleared:0,laneChanges:0});
    for(const reason of Object.keys(recoveryStats))recoveryStats[reason]=0;
    recoveryEvents.length=0;
    for(const reason of Object.keys(transitRecoveryStats))transitRecoveryStats[reason]=0;
    // Seeding replaces only cars. A coach mid-turn still owns its sweep.
    for(const bus of turningCoaches){
      const arc=bus.turning.arc;
      claimJunction(bus,arc.center,2,arc.movement);
    }
    const spawnSnapshot=R||{networkTrams:typeof Trams!=='undefined'&&Trams.list?Trams.list():[]};
    // Clear the old fleet and retain any buses already on the road.
    indexVehicles();
    for(let i=0;i<n;i++){
      const c=spawn(i,false,spawnSnapshot);
      if(!c)continue;
      fleet.push(c);
      moveIndexedVehicle(c,c.kind,place(c));
    }
    indexVehicles();
  }
  // Keep the infrequent outer-world queries distinct from board cells.
  function vehicleCell(x,y){
    return x>=-256&&x<256&&y>=-256&&y<256?x*512+y:x+','+y;
  }
  function indexVehicles(){
    const publish=rows=>{
      const next=new Map(),index=new Map();
      const add=(actor,kind,p)=>{
        const bx=Math.floor(p.x/VEHICLE_BUCKET),by=Math.floor(p.y/VEHICLE_BUCKET),key=vehicleCell(bx,by);
        if(!next.has(key))next.set(key,[]);
        const item={actor,kind,p,r:Math.hypot(VehicleGeometry.size(kind).l,VehicleGeometry.size(kind).w),bucket:key};
        next.get(key).push(item);index.set(actor,item);
      };
      for(const c of fleet)add(c,c.kind||'sedan',place(c));
      for(const b of rows)add(b,'bus',placeBus(b));
      vehicleBuckets=next;vehicleIndex=index;
    };
    // The provisional index lets live clearance query current simulated
    // poses. Without any observations no callback can consult it.
    if(typeof SofiaLive==='undefined'||SofiaLive.simulationRows||SofiaLive.tracks?.size===0){
      publish(visibleBuses());
      return;
    }
    const sim=buses.filter(b=>(!b.retired||b.fadeRemaining>0||b.fadeInRemaining>0||b.transitionBlocked)&&(!(b.layover>0)||b.terminalHold)&&
      (!officialRoadFleet()||protectedRoadDeparture(b)));
    const readLive=()=>[...SofiaLive.list('bus'),...SofiaLive.list('trolleybus')];
    const oldLive=typeof SofiaLive==='undefined'?[]:(SofiaLive.withClearancePaused?SofiaLive.withClearancePaused(readLive):readLive())||[];
    publish([...sim,...oldLive]);
    publish(visibleBuses());
  }
  function removeIndexedVehicle(actor){
    const old=vehicleIndex.get(actor);
    if(old){const list=vehicleBuckets.get(old.bucket);if(list){const i=list.indexOf(old);if(i>=0)list.splice(i,1);if(!list.length)vehicleBuckets.delete(old.bucket);}}
    vehicleIndex.delete(actor);
  }
  function moveIndexedVehicle(actor,kind,p){
    removeIndexedVehicle(actor);
    const bucket=vehicleCell(Math.floor(p.x/VEHICLE_BUCKET),Math.floor(p.y/VEHICLE_BUCKET));
    const item={actor,kind,p,r:Math.hypot(VehicleGeometry.size(kind).l,VehicleGeometry.size(kind).w),bucket};
    if(!vehicleBuckets.has(bucket))vehicleBuckets.set(bucket,[]);
    vehicleBuckets.get(bucket).push(item);vehicleIndex.set(actor,item);
  }
  function nearbyVehicles(x,y,r=1,underground=false){
    // Search only cells touching the actual radius plus the longest
    // vehicle half diagonal. Preserve x-major ordering and exact ties.
    const reach=Math.max(0,r)+.75,out=[];
    const x1=Math.floor((x+reach)/VEHICLE_BUCKET),y1=Math.floor((y+reach)/VEHICLE_BUCKET);
    const y0=Math.floor((y-reach)/VEHICLE_BUCKET);
    for(let ix=Math.floor((x-reach)/VEHICLE_BUCKET);ix<=x1;ix++)for(let iy=y0;iy<=y1;iy++){
      const rows=vehicleBuckets.get(vehicleCell(ix,iy));
      if(!rows)continue;
      for(const q of rows)if(!!q.p.underground===underground&&Math.hypot(q.p.x-x,q.p.y-y)<=r+q.r)out.push(q);
    }
    return out;
  }
  function followsSameDirection(p,dx,dy){
    return (p.ux??Math.cos(p.ang))*dx+(p.uy??Math.sin(p.ang))*dy>.55;
  }
  // Sample on demand. A red light by itself is not evidence of congestion.
  function queueLocations(){
    const points=[];
    for(const c of fleet){
      if(c.parking||c.retiring||!(c.stuck>.5)||c.waitReason!=='queue')continue;
      const p=place(c);
      if(!p.underground)points.push({x:p.x,y:p.y,height:VehicleGeometry.size(c.kind).h});
    }
    return points;
  }
  // The transit panel requests this at most once per second. Group only
  // stopped followers, never signal waits or inferred real-world traffic.
  function streetQueues(){
    const groups=new Map();
    for(const c of fleet){
      if(c.retiring||c.parking||c.waitReason!=='queue'||!(c.stuck>.5)||!c.e?.road?.n)continue;
      const street=c.e.road.n;
      const group=groups.get(street)||{street,cars:0,longest:0};
      group.cars++;
      group.longest=Math.max(group.longest,Math.floor(c.stuck));
      groups.set(street,group);
    }
    return [...groups.values()].sort((a,b)=>b.cars-a.cars||b.longest-a.longest||
      (a.street<b.street?-1:a.street>b.street?1:0)).slice(0,3);
  }
  function trafficSnapshot(area=null){
    let active=0,queued=0,signals=0,yielding=0;
    for(const c of fleet){
      if(c.parking||c.retiring)continue;
      if(area){
        const p=place(c);
        if(p.underground||Math.hypot(p.x-area.x,p.y-area.y)>area.radius)continue;
      }
      active++;
      if(!(c.stuck>.5))continue;
      if(c.waitReason==='queue')queued++;
      else if(c.waitReason==='signal')signals++;
      else if(['junction','roundabout','crossing','tram','live-traffic'].includes(c.waitReason))yielding++;
    }
    return {active,queued,signals,yielding};
  }
  // Sample on demand only. Distance to the latest observation includes
  // intentional playback lag and does not measure real-world accuracy.
  // Session counters for simulated road trips. Readouts never feed route
  // choice or the economy. Districts are game expansion bands, assigned
  // once by edge midpoint so a trip cannot be counted on both sides.
  const segmentStats=new Map();
  let pressureStart=0;
  function resetPressure(){
    segmentStats.clear();
    pressureStart=clock;
  }
  function emptyTraffic(){
    return {vehicleSeconds:0,travelTiles:0,stopSeconds:0,queueSeconds:0,
      freeFlowSeconds:0,blockedTrips:0,passages:0,queued:0};
  }
  function segmentCounter(e){
    let row=segmentStats.get(e);
    if(!row){
      const x=(e.a.x+e.b.x-GRID)/2,y=(e.a.y+e.b.y-GRID)/2;
      const districtIndex=typeof DISTRICTS==='undefined'?-1:DISTRICTS.findIndex(({size})=>
        x>=-size/2&&x<size/2&&y>=-size/2&&y<size/2);
      row={...emptyTraffic(),districtIndex,id:e.id,name:e.name||'',lengthTiles:e.len};
      segmentStats.set(e,row);
    }
    return row;
  }
  // Preserve the .0005 tile threshold at a 50 ms simulation step.
  // Shorter substeps cover less ground even at the same road speed.
  const stoppedProgress=(advance,step)=>advance<.01*step;
  function sampleSegment(c,step,advance){
    if(c.parking||c.retiring||!c.e.id)return;
    const r=segmentCounter(c.e);
    r.vehicleSeconds+=step;
    r.travelTiles+=advance;
    if(c.v>0)r.freeFlowSeconds+=Math.min(step,advance/c.v);
    if(stoppedProgress(advance,step)&&c.waitReason){
      r.stopSeconds+=step;
      if(c.waitReason==='queue')r.queueSeconds+=step;
    }
    if(c.s>=c.e.len-1e-7)r.passages++;
  }
  function trafficPressure(){
    const seconds=clock-pressureStart,groups=new Map(),segments=[],queues=new Map();
    for(const c of fleet)if(!c.parking&&!c.retiring&&c.waitReason==='queue'&&c.stuck>0)
      queues.set(c.e,(queues.get(c.e)||0)+1);
    // Mean segment length at observed space-mean speed. No motion
    // provides no finite estimate. Aggregate raw exposure before ratios.
    const rates=r=>({
      estimatedSeconds:r.travelTiles>0?r.lengthTiles*r.vehicleSeconds/r.travelTiles:null,
      congestion:r.vehicleSeconds?Math.max(0,1-r.freeFlowSeconds/r.vehicleSeconds):0,
      meanQueue:seconds?r.queueSeconds/seconds:0,
      passagesPerMinute:seconds?r.passages*60/seconds:0
    });
    const fields=Object.keys(emptyTraffic());
    for(const [e,row] of segmentStats){
      const r={...row,queued:queues.get(e)||0};
      segments.push({...r,...rates(r)});
      let group=groups.get(r.districtIndex);
      if(!group){
        group={...emptyTraffic(),districtIndex:r.districtIndex,lengthTiles:0,segments:0};
        groups.set(r.districtIndex,group);
      }
      group.segments++;
      group.lengthTiles+=r.lengthTiles;
      for(const field of fields)group[field]+=r[field];
    }
    const districts=Array.from(groups.values(),g=>{
      g.lengthTiles/=g.segments;
      return {...g,...rates(g)};
    });
    return {seconds,segments,districts};
  }
  function railWaitChain(tram,simulated){
    // Resolve the queue from one immutable snapshot. Distinct vehicles
    // on the same line must remain distinct, including in a wait cycle.
    const seen=new Set([tram.id]),chain=[];
    let current=tram,cycle=false,section=null;
    while(current.clearanceBlocked&&!current.stopped){
      if(current.clearanceReason==='rail-junction')section=current.railSection??section;
      const next=simulated.get(current.junctionOwner||current.queueLeader);
      if(!next)break;
      if(seen.has(next.id)){cycle=true;break;}
      seen.add(next.id);
      chain.push({id:next.id,num:next.num});
      current=next;
    }
    const cause=cycle?'cycle':section?'junction:'+section:
      current.stopped?'stop':!current.clearanceBlocked?'unblocked':
      current.clearanceReason==='road-crossing'?'road-crossing':'unresolved';
    return {chain,cycle,section,cause};
  }
  // Group by directed segment and lane. A count across a junction would
  // combine unrelated turns. Only collect this detail on diagnostic demand.
  function laneQueues(){
    const groups=new Map();
    for(const c of fleet){
      if(c.parking||c.retiring||!(c.stuck>.5)||!c.waitReason)continue;
      const lane=c.lane??0,key=c.e.id+'|'+lane;
      let q=groups.get(key);
      if(!q){
        q={edge:c.e.id,name:c.e.name||'',lane,count:0,oldestSeconds:0,head:null};
        groups.set(key,q);
      }
      q.count++;
      q.oldestSeconds=Math.max(q.oldestSeconds,c.stuck);
      if(!q.head||c.s>q.head.s||(c.s===q.head.s&&c.id<q.head.id))
        q.head={id:c.id,s:c.s,seconds:c.stuck,reason:c.waitReason};
    }
    return [...groups.values()].sort((a,b)=>b.count-a.count||b.oldestSeconds-a.oldestSeconds||
      a.edge.localeCompare(b.edge)||a.lane-b.lane);
  }
  // Match the replay's 50 ms screening thresholds. One previous pose per
  // visible ID is enough. Never export IDs, positions or a movement trace.
  const poseGroups=['car','bus','trolleybus','tram'];
  const poseHistory=poseGroups.map(()=>new Map());
  const poseLimit=512;
  const motion=poseGroups.map(()=>({}));
  let poseStep=0;
  function resetPoseDiagnostics(){
    poseStep=0;
    for(let i=0;i<motion.length;i++){
      poseHistory[i].clear();
      Object.assign(motion[i],{pairs:0,translationFlags:0,yawFlags:0,cabChanges:0,skipped:0});
    }
  }
  resetPoseDiagnostics();
  function comparePose(i,actor,p,frameSeconds){
    const id=actor.id;
    if(id==null)return;
    const history=poseHistory[i],stats=motion[i];
    const observed=actor.source==='live'||actor.source==='stale';
    // The tram and GTFS snapshots move once per frame. Do not compare
    // a 100 ms displacement against a single 50 ms road substep.
    if((i===3||observed)&&frameSeconds>.050001){stats.skipped++;return;}
    const sign=i===3&&actor.bodySign===-1?-1:1;
    const ang=(Number.isFinite(p.ang)?p.ang:Math.atan2(p.dy,p.dx))+(sign<0?Math.PI:0);
    if(!Number.isFinite(ang)||!Number.isFinite(p.x)||!Number.isFinite(p.y)){stats.skipped++;return;}
    let prev=history.get(id);
    if(!prev){
      if(history.size>=poseLimit){stats.skipped++;return;}
      prev={};history.set(id,prev);
    }else if(prev.step===poseStep-1&&prev.observed===observed){
      const dx=p.x-prev.x,dy=p.y-prev.y;
      stats.pairs++;
      if(sign!==prev.sign)stats.cabChanges++;
      if(dx*dx+dy*dy>.12*.12)stats.translationFlags++;
      // cos is periodic, so wraparound at +/-PI is a short turn.
      if(Math.cos(ang-prev.ang)<Math.SQRT1_2)stats.yawFlags++;
    }
    prev.x=p.x;prev.y=p.y;prev.ang=ang;prev.sign=sign;
    prev.step=poseStep;prev.observed=observed;
  }
  function recordPoseDiagnostics(trams,frameSeconds){
    poseStep++;
    // The collision index already contains the post-move poses. Reading
    // it avoids a second round of live clearance and shape projections.
    for(const entry of vehicleIndex.values()){
      const actor=entry.actor;
      const i=entry.kind==='bus'?(actor.kind==='trolleybus'?2:1):0;
      comparePose(i,actor,entry.p,frameSeconds);
    }
    if(trams)for(const tr of trams)comparePose(3,tr,tr,frameSeconds);
    for(const history of poseHistory)
      history.forEach((prev,id)=>{if(prev.step!==poseStep)history.delete(id);});
  }
  function trafficDiagnostics(trams,now=Date.now()){
    const cars=trafficSnapshot(),road={checked:0,offRoad:0,invalid:0};
    const transit={live:0,stale:0,sim:0,held:0,oldestSeconds:null,maxPlaybackMetres:null};
    const check=(kind,p)=>{
      if(![p.x,p.y,p.ang].every(Number.isFinite)){road.invalid++;return;}
      road.checked++;
      if(!roadClear(kind,p.x,p.y,p.ang))road.offRoad++;
    };
    for(const c of fleet)if(!c.parking&&!c.retiring)check(c.kind,place(c));
    const routes=new Map();
    const reservations={vehicles:junctionOwners.size-activePedestrianClaims,pedestrians:activePedestrianClaims};
    let boarders=0;
    const observe=(p,kind)=>{
      const num=String(p.num??'—'),key=kind+'|'+num;
      let line=routes.get(key);
      if(!line){line={kind,num,live:0,stale:0,sim:0};routes.set(key,line);}
      line[p.source==='live'||p.source==='stale'?p.source:'sim']++;
      if(p.source!=='live'&&p.source!=='stale'){transit.sim++;return;}
      transit[p.source]++;
      if(p.transitionBlocked)transit.held++;
      if(Number.isFinite(p.observedAt))transit.oldestSeconds=Math.max(transit.oldestSeconds??0,(now-p.observedAt)/1000);
      if([p.x,p.y,p.reportedX,p.reportedY].every(Number.isFinite)){
        const metres=WorldScale.toMetres(Math.hypot(p.x-p.reportedX,p.y-p.reportedY));
        transit.maxPlaybackMetres=Math.max(transit.maxPlaybackMetres??0,metres);
      }
    };
    const busHolds=[],visible=visibleBuses();
    // Resolve only the IDs present in this snapshot. A vehicle may
    // have retired between the last approach check and opening the UI.
    const blockers=new Map();
    for(const c of fleet)if(c.id&&!c.retiring)blockers.set(c.id,c);
    for(const b of visible)if(b.id&&!b.retired)blockers.set(b.id,b);
    for(const b of visible){
      observe(b,b.kind==='trolleybus'?'trolleybus':'bus');
      for(const p of b.boarders||[])if(p.boarding&&!p.gone&&(p.state!=='inside'||p.stationTrip?.phase==='door'))boarders++;
      if(b.source!=='live'&&b.source!=='stale'){
        check(b.kind,placeBus(b));
        if(!b.retired&&b.blockedSeconds>0&&b.waitReason){
          const hold={id:b.id,num:b.num,kind:b.kind,seconds:b.blockedSeconds,reason:b.waitReason};
          const seen=new Set([b.id]);
          let current=b;
          while(current){
            const id=current.waitReason==='downstream'?current.approachBlockerId:
              current.waitReason==='queue'?current.queueBlockerId:null;
            const leader=blockers.get(id);
            if(!leader)break;
            if(seen.has(id)){hold.cycle=true;break;}
            seen.add(id);
            (hold.chain??=[]).push({id,kind:leader.kind,num:leader.num});
            if(!leader.r||!leader.blockedSeconds)break;
            current=leader;
          }
          busHolds.push(hold);
        }
      }
    }
    const simulated=new Map(),railWaits=[];
    let tramBoarders=0,tramDwell=0;
    for(const tram of trams){
      observe(tram,'tram');
      if(tram.source==='sim'&&tram.id){
        simulated.set(tram.id,tram);
        if(tram.stopped&&tram.dwellRemaining>0)tramDwell++;
      }
    }
    if(simulated.size&&typeof Trams!=='undefined'&&Trams.passengerServices){
      for(const tr of Trams.passengerServices()){
        if(!simulated.get(tr.id)?.stopped)continue;
        for(const p of tr.boarders||[])if(p.boardingVehicle===tr&&p.boarding&&!p.gone&&
           (p.state!=='inside'||p.stationTrip?.phase==='door'))tramBoarders++;
      }
    }
    for(const tram of simulated.values()){
      if(!tram.clearanceBlocked||tram.stopped||!(tram.blockedSeconds>0))continue;
      const {chain,cycle,section}=railWaitChain(tram,simulated);
      railWaits.push({id:tram.id,num:tram.num,seconds:tram.blockedSeconds,
        reason:tram.clearanceReason,section,leader:chain[0]?.num??null,chain,cycle});
    }
    railWaits.sort((a,b)=>b.seconds-a.seconds||a.id.localeCompare(b.id));
    busHolds.sort((a,b)=>b.seconds-a.seconds||String(a.id).localeCompare(String(b.id)));
    const poses=poseGroups.map((kind,i)=>({kind,...motion[i]}));
    return {cars,road,transit,poses,tramBoarders,tramDwell,laneQueues:laneQueues(),busHolds,railWaits,reservations,boarders,routes:[...routes.values()].sort((a,b)=>
      a.kind.localeCompare(b.kind)||a.num.localeCompare(b.num,'en',{numeric:true}))};
  }
  // A last-moment clearance check can clamp motion after the speed
  // controller runs. Report progress along the road for that substep.
  function measuredSpeed(c){
    return c.retiring||c.parking?.phase==='parked'?0:(c.progressSpeed??c.speed??0);
  }
  function diagnostics(){
    const visible=visibleBuses(),live=visible.filter(b=>b.source==='live').length,stale=visible.filter(b=>b.source==='stale').length,sim=visible.length-live-stale;
    const stuck=fleet.filter(c=>(c.stuck||0)>0),t={green:0,amber:0,red:0};
    for(const s of signals){const p=phase(s,s.dx,s.dy,Number.isFinite(world?.vt)?world.vt:clock);t[p.green?'green':p.amber?'amber':'red']++;}
    const parked=fleet.filter(c=>c.parking?.phase==='parked').length;
    const queuedCars=fleet.filter(c=>c.stuck>.5&&!c.parking&&c.waitReason).length;
    // Diagnose long waits independently of the motion counter used
    // for recovery. A stopped car can be waiting legally at a light.
    const stopped=fleet.filter(c=>!c.parking&&!c.retiring&&measuredSpeed(c)<.02);
    const longWaits=stopped.filter(c=>c.stuck>=2*SIGNAL_CYCLE);
    const longByReason={};
    for(const c of longWaits){
      const reason=c.waitReason||'stalled';
      longByReason[reason]=(longByReason[reason]||0)+1;
    }
    const carWaits={stopped:stopped.length,long:longWaits.length,longByReason,threshold:2*SIGNAL_CYCLE,
      longest:stopped.reduce((max,c)=>Math.max(max,c.stuck||0),0)};
    const busWaits={};
    for(const b of visible)if(b.waitReason)busWaits[b.waitReason]=(busWaits[b.waitReason]||0)+1;
    const driverProfiles={patient:0,normal:0,delivery:0,service:0};
    for(const c of fleet)driverProfiles[c.driverProfile??'normal']++;
    return {driverProfiles,busWaits,carWaits,cars:fleet.length,targetCars:desiredCars,buses:visible.length,liveBuses:live,staleBuses:stale,simBuses:sim,
      parking:{bays:parkingByEdge.size+deliveryByEdge.size,parked,...parkingStats},
      throughput:{...networkStats,queuedCars},
      recovery:{...recoveryStats},recentRecovery:recoveryEvents.map(q=>({...q})),
      transitRecovery:{...transitRecoveryStats},
      pairedBusRuns:busRoutes?busRoutes.filter(r=>r.returnPath).length:0,
      linkedBusRuns:busRoutes?busRoutes.filter(r=>r.returnPath&&r.returnPath.linkedRoute).length:0,
      validatedReverseRuns:busRoutes?busRoutes.filter(r=>r.returnPath&&r.returnPath.reverseOf===r).length:0,
      networkReturnBusRuns:busRoutes?busRoutes.filter(r=>r.returnPath&&r.returnPath.networkReturn).length:0,
      unmatchedBusRuns:busRoutes?busRoutes.filter(r=>!r.returnPath).length:0,retiredBuses:buses.filter(b=>b.retired).length,
      destinationCars:fleet.filter(c=>c.goal).length,
      routing:{...routeStats},
      stoppedCars:fleet.filter(c=>measuredSpeed(c)<.02).length,stuckCars:stuck.length,
      maxStuck:stuck.reduce((m,c)=>Math.max(m,c.stuck||0),0),busDwell:visible.filter(b=>b.source!=='live'&&b.source!=='stale'&&b.wait>0&&busOpacity(b)>0).length,
      signalCycleSeconds:SIGNAL_CYCLE,signals:{...t},signalSource:signalSource.kind};
  }
  // Build detached audit rows only on request, never in the frame loop.
  // OSM lanes are a way total. Even an exact tag does not establish a
  // directional allocation, swept clearance or a permitted turn.
  function networkSources(){
    build();
    const roads=edges.map(e=>{
      const r=e.road,total=r.l;
      const nominal=directionalLanes(r);
      return {id:e.id,way:e.sourceWayId,geometry:e.custom?'player':'osm',
        totalLanes:total??null,totalSource:e.custom?'game':r.laneSource||'unknown',
        lanes:e.lanes,laneSource:e.custom?'game':e.lanes!==nominal?'clearance':
          !r.o&&!r.r?'inferred-split':r.laneSource==='tag'&&total===e.lanes?'tag':'inferred'};
    });
    const controllers=signals.map(s=>({id:s.id,x:s.x,y:s.y,source:s.source,
      observations:s.observations.map(p=>({...p})),timing:s.timingSource,
      headPlacement:'inferred',approaches:s.heads.map(h=>h.approachId)}));
    return {roads,controllers,signalSnapshot:{...signalSource,
      unmatched:unmatchedSignals.map(p=>({...p})),suppressed:suppressedSignals.map(p=>({...p}))},
      turnRules:'simulated',
      restrictionRelations:false};
  }
  function identityDiagnostics(){
    if(!edges)build();
    const nodeRows=[...(nodes||new Map()).values()];
    const graphEdges=edges||[],edgeIds=graphEdges.map(e=>e.stableId).filter(Boolean);
    let badAdjacency=0,invalidPose=0,oneWay=0,roundabout=0;
    for(const e of graphEdges){
      if(!e.a.out.includes(e)||!e.b.incoming.includes(e))badAdjacency++;
      if(![e.a.x,e.a.y,e.b.x,e.b.y,e.len,e.dx,e.dy].every(Number.isFinite)||e.len<=0)invalidPose++;
      if(e.one){oneWay++;if(e.direction!=='forward'||graphEdges.includes(e.rev))badAdjacency++;}
      if(e.round){roundabout++;if(e.direction!=='forward'||graphEdges.includes(e.rev))badAdjacency++;}
    }
    const seen=new Set();let weakComponents=0;
    for(const first of nodeRows){
      if(seen.has(first))continue;
      weakComponents++;seen.add(first);const stack=[first];
      while(stack.length){const n=stack.pop();for(const e of [...n.out,...n.incoming]){
        const q=e.a===n?e.b:e.a;if(!seen.has(q)){seen.add(q);stack.push(q);}
      }}
    }
    return {nodes:nodeRows.length,nodesWithStableId:nodeRows.filter(n=>typeof n.stableId==='string'&&n.stableId.length>0).length,
      edges:graphEdges.length,edgesWithStableId:edgeIds.length,uniqueEdgeIds:new Set(edgeIds).size,
      weakComponents,badAdjacency,invalidPose,oneWayEdges:oneWay,roundaboutEdges:roundabout};
  }

  /* Advance front-to-back, never push a car backwards to manufacture a
     gap. Look into the next edge before entering a junction. */
  function roundClear(c) {
    const node=c.e.b,oblique=c.e.sourceWayId==='1083608011';
    const trailer=c.kind==='semi'&&c.e.sourceWayId==='503016664';
    // On the north entry, the last arc is shorter than the gap needed
    // to clear a circulating trailer. Measure around the preceding arc.
    const northEntry=c.e.sourceWayId==='673170247'&&c.e.sourceSegment===2;
    const approach=trailer||northEntry?entryStopLine(c.e,c.next,VehicleGeometry.size(c.kind).l):0;
    for(const o of fleet){
      if(o===c||!o.e.round)continue;
      if(o.e.a===node&&o.s<.8)return false;
      if(o.e.b===node&&o.e.len-o.s<.8)return false;
      // A Levski trailer needs to travel from the yield line to
      // the merge and leave a full following gap. Count short arcs
      // along the ring even when the circulating car is two arcs back.
      if(oblique||trailer||northEntry){
        const clearance=oblique?1.6:approach+gapFor(c.kind,o.kind);
        let distance=o.e.len-o.s,arc=o.e;
        while(distance<clearance){
          if(arc.b===node)return false;
          arc=arc.b.out.find(link=>link.round);
          if(!arc||!(arc.len>0))break;
          distance+=arc.len;
        }
      }
    }
    // On the oblique approach the nose crosses the circulating coach
    // lane before reaching the mapped node. Check inbound coaches far
    // enough upstream for the trailer to clear. Ignore passing traffic
    // whose heading misses the entry and release receding coaches.
    for(const q of nearbyVehicles(node.x,node.y,oblique?1.3:.55)){
      if(q.actor===c||q.kind!=='bus')continue;
      if(!oblique)return false;
      const dx=node.x-q.p.x,dy=node.y-q.p.y;
      if(Math.hypot(dx,dy)<=.55+q.r)return false;
      if(dx*q.p.ux+dy*q.p.uy>0&&Math.abs(dx*q.p.uy-dy*q.p.ux)<.55+q.r)return false;
    }
    return true;
  }
  function pedestrianClearanceDistance(x,y,ux,uy,distance,peds){
    const {l,w}=VehicleGeometry.size('bus'),radius=.10;
    let allowed=distance;
    for(const p of peds||[]){
      if(p.state==='inside'||p.state==='dormant'||p.gone||p.boarding)continue;
      const dx=p.x-x,dy=p.y-y,along=dx*ux+dy*uy,cross=Math.abs(-dx*uy+dy*ux);
      // Distance to first contact with the moving nose, including the
      // rounded corner of the walker's collision disc on either approach.
      if(along<=0||along>allowed+l+radius||cross>w+radius)continue;
      const gap=Math.max(0,cross-w);
      allowed=Math.min(allowed,Math.max(0,along-l-Math.sqrt(Math.max(0,radius*radius-gap*gap))-.001));
    }
    return allowed;
  }
  function customNode(x,y){
    const k=key([x,y]);let n=nodes.get(k);
    if(!n)nodes.set(k,n={id:`junction:${k}`,stableId:`junction:${k}`,x,y,out:[],incoming:[]});
    return n;
  }
  function activatePaintedRoad(active,id,a,b,paving,connector=false){
    active.add(id);
    let pair=customRoadEdges.get(id);
    if(!pair){
      const len=Math.hypot(b.x-a.x,b.y-a.y);
      const road={i:'custom:'+id,n:'',c:'residential',l:2,o:0,r:0,custom:true,paving};
      const stableId=`custom:${id}:forward`,reverseId=`custom:${id}:reverse`;
      const e={id:stableId,stableId,sourceWayId:String(road.i),direction:'forward',a,b,dx:(b.x-a.x)/len,dy:(b.y-a.y)/len,len,lanes:1,round:false,one:false,name:'',road,custom:true,connector,uid:edgeSerial++};
      const rev={...e,id:reverseId,stableId:reverseId,sourceWayId:String(road.i),direction:'reverse',a:b,b:a,dx:-e.dx,dy:-e.dy,uid:edgeSerial++,twin:e};
      e.rev=e.twin=rev;rev.rev=e;
      a.out.push(e);b.incoming.push(e);b.out.push(rev);a.incoming.push(rev);
      edges.push(e,rev);
      tripEdges.push(e,rev);
      customRoadEdges.set(id,pair={e,rev});
    }
    pair.e.painted=pair.rev.painted=true;
    pair.e.road.paving=paving;
  }
  function refreshCustomRoads(g){
    const active=new Set();
    const has=(x,y)=>x>=0&&y>=0&&x<GRID&&y<GRID&&StreetGeometry.custom(g,x,y)>0;
    for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
      if(!has(x,y))continue;
      for(const [dx,dy] of [[1,0],[0,1]]){
        const nx=x+dx,ny=y+dy;if(!has(nx,ny))continue;
        const aidx=g.idx(x,y),bidx=g.idx(nx,ny),id=aidx<bidx?aidx+':'+bidx:bidx+':'+aidx;
        activatePaintedRoad(active,id,customNode(x+.5,y+.5),customNode(nx+.5,ny+.5),Math.max(g.road[aidx],g.road[bidx]));
      }
    }
    for(const link of StreetGeometry.paintedConnections(g).links){
      const b=nodes.get(key(link.b));
      if(!b||b.out.some(e=>e.round)||b.incoming.some(e=>e.round))continue;
      const a=customNode(...link.a);
      activatePaintedRoad(active,`join:${key(link.a)}:${key(link.b)}`,a,b,StreetGeometry.custom(g,link.x,link.y),true);
    }
    for(const [id,pair] of customRoadEdges)if(!active.has(id)){
      pair.e.painted=pair.rev.painted=false;
      pair.e.closed=pair.rev.closed=true;
    }
  }
  function refreshWorld(g){
    if(!g||!g.buildings)return;
    const sig=g.buildings.map(b=>[b.id,b.x,b.y,b.w,b.h].join(',')).join('|');
    const roadRev=Number(g.roadRevision)||0;
    if(world===g&&sig===worldSignature&&roadRev===worldRoadRevision)return;
    const networkChanged=world!==g||roadRev!==worldRoadRevision;
    // Keep the published axle and heading. Re-evaluating the old turn
    // after a painted connector disappears can move it to the kerb.
    const prior=new Map();
    for(const c of fleet)if(!c.retiring)prior.set(c,place(c));
    if(world!==g){resetPressure();resetTrips();}
    if(networkChanged)tripNodes=null;
    for(const [c,leg] of itineraries){
      if(!g.buildings.includes(leg.building)||leg.building.state==='build'||Citizens.key(leg.building)!==leg.targetKey)
        finishTrip(c,'cancelled');
    }
    world=g;worldSignature=sig;worldRoadRevision=roadRev;
    customTurnChecks=new Map();
    paintedTurnCurves=new WeakMap();
    exitAccess.clear();railFreeAccess.clear();continuations.clear();
    if(networkChanged)refreshCustomRoads(g);
    for(const e of edges){
      if(e.custom&&!e.painted)continue;
      e.closed=false;
      const n=Math.max(1,Math.ceil(e.len/.13));
      for(let i=0;i<=n;i++){
        const x=e.a.x+e.dx*e.len*i/n,y=e.a.y+e.dy*e.len*i/n;
        const ix=Math.floor(x),iy=Math.floor(y);
        if(ix<0||iy<0||ix>=GRID||iy>=GRID)continue;
        if(g.occ[g.idx(ix,iy)]){e.closed=true;break;}
      }
    }
    for(const signal of signals)signal.heads=signal.heads.filter(h=>!h.paintedApproach);
    for(const {e} of customRoadEdges.values())if(e.connector&&!e.closed&&e.b.signal){
      const s=e.b.signal,w=StreetGeometry.width(e.road)/2+.085;
      if(s.heads.some(h=>h.dx*e.dx+h.dy*e.dy>.94))continue;
      s.heads.push({x:s.x-e.dx*.26-e.dy*w,y:s.y-e.dy*.26+e.dx*w,dx:e.dx,dy:e.dy,paintedApproach:true});
    }
    refreshJunctions();
    refreshRailApproaches();
    refreshDemand(g);
    refreshParking(g);
    for(const [c,pose] of prior)reconcileEditedRoute(c,g,pose);
  }

  function recordRecovery(c,reason,outcome,blocked=null){
    const leg=itineraries.get(c);
    recoveryEvents.push({at:clock,vehicleId:c.id,trip:leg?.trip??c.trip,slot:leg?.slot??null,
      edgeId:c.e.id,blockedEdgeId:blocked?.id??null,nextEdgeId:c.next?.id??null,reason,outcome});
    if(recoveryEvents.length>48)recoveryEvents.shift();
  }
  function sameCarPose(a,b){
    return Math.hypot(a.x-b.x,a.y-b.y)<1e-7&&Math.abs(Math.sin((a.ang-b.ang)/2))<1e-7;
  }
  function clearEditedTurn(c,next,g,prior){
    const e=c.e,body=VehicleGeometry.size(c.kind);
    if(c.parking&&e.closed)return false;
    if(next){
      // Closed approaches are unavailable to incoming traffic. A
      // resident already past the cut can still leave on the intact
      // portion of its connector after checking the whole remaining arc.
      if(e.closed&&e.connector){
        if(!allowed(next,c.kind)||next===e.twin||e.dx*next.dx+e.dy*next.dy<=-.5)return false;
      }else if(!legalTurn(e,next,c.kind))return false;
      if(c.kind==='semi'&&!truckRoute(next))return false;
      // Changing turns on the far side of the stop line would let a
      // newly chosen crossing inherit the previous turn's admission.
      if(next!==c.next&&(e.b.junction||next===e.twin)&&
         e.len-c.s<entryStopLine(e,next,body.l)-1e-6)return false;
    }else if(!boardEdge(e.b))return false;
    const probe={...c,next,mapHold:null};
    if(!sameCarPose(prior,place(probe)))return false;
    const end=e.len-c.s+(next?Math.min(next.len/2,Math.max(.44,body.l*2)):0);
    const n=Math.max(1,Math.ceil(end/.03));
    for(let i=0;i<=n;i++){
      const p=carStepPose(probe,end*i/n);
      if(!roadClear(c.kind,p.x,p.y,p.ang)||!vehicleParcelClear(g,p,body,false,true))return false;
    }
    return true;
  }
  function reconcileEditedRoute(c,g,prior){
    const e=c.e,blocked=e.closed?e:c.next?.closed?c.next:c.routeEdges?.find(q=>q.closed);
    if(!blocked&&!c.mapHold)return;
    // A closure farther down a planned trip does not invalidate a
    // committed turn. Discard its suffix and replan from the next node.
    if(!e.closed&&!c.next?.closed&&!c.mapHold){
      c.routeEdges=null;c.retryRouteAt=0;
      if(c.roundExit?.closed)c.roundExit=null;
      recordRecovery(c,'mapClosed','invalidated',blocked);
      return;
    }
    const cut=blocked||c.mapHold.blocked;
    const plan=c.goal&&!e.closed&&c.next?.closed?planCarRoute(c):[];
    const options=new Set([c.next,plan[0],...e.b.out.filter(q=>q!==e.twin),e.twin]);
    for(const next of options){
      if(!next&&!boardEdge(e.b)||next?.closed)continue;
      if(next!==c.next&&(c.junctions?.size||c.change||c.parking))continue;
      if(next&&next!==c.next&&c.admittedAt!=null&&reachesExit(e,c.kind)&&!reachesExit(next,c.kind))continue;
      if(!clearEditedTurn(c,next,g,prior))continue;
      const outcome=c.mapHold?'resumed':next===c.next?'continued':'rerouted';
      c.next=next;c.chosen=true;c.retryRouteAt=0;c.mapHold=null;
      if(c.waitReason==='mapClosed'||c.waitReason==='disconnected')c.waitReason=null;
      c.turn=next?Math.sign(e.dx*next.dy-e.dy*next.dx):0;
      if(plan.length&&plan[0]===next)c.routeEdges=plan;
      else if(c.routeEdges?.[0]!==next||c.routeEdges?.some(q=>q.closed))c.routeEdges=null;
      if(c.roundExit?.closed)c.roundExit=null;
      if(outcome==='rerouted')recoveryStats.rerouted++;
      recordRecovery(c,'mapClosed',outcome,cut);
      return;
    }
    // A turn already underway cannot snap to a different connector.
    // On intact pavement keep the last legal pose and reservation.
    // A topology change will re-evaluate all the exits, including the
    // original one. Elapsed time cannot make a different pose legal.
    if(!e.closed&&roadClear(c.kind,prior.x,prior.y,prior.ang)&&
       vehicleParcelClear(g,prior,VehicleGeometry.size(c.kind),false,true)){
      if(!c.mapHold){
        c.mapHold={pose:prior,blocked:cut};
        recordRecovery(c,'mapClosed','waiting',cut);
      }
      c.speed=c.progressSpeed=0;c.braking=true;c.waitReason='mapClosed';
    }else retireCar(c,'mapClosed',prior,cut);
  }
  // Reservations use progress along the road. Wheels follow the actual
  // lane curve, including its lateral movement, once per moving substep.
  function rollCar(c,from,to){
    const ds=Math.hypot(to.x-from.x,to.y-from.y);
    c.wheelDistance=(c.wheelDistance||0)+ds;
    if(ds<1e-7)return;
    // Bicycle approximation from actual motion. Wrap north-west joins
    // and damp by distance so a parked car holds its last steering angle.
    const delta=to.ang-from.ang,yaw=Math.atan2(Math.sin(delta),Math.cos(delta));
    const wheelbase=VehicleGeometry.size(c.kind).l*1.2;
    const target=Math.max(-.46,Math.min(.46,Math.atan(wheelbase*yaw/ds)));
    const previous=c.steer||0;
    c.steer=previous+(target-previous)*(1-Math.exp(-ds/.075));
  }
  function retireCar(c,reason,pose=null,blocked=null){
    if(localResourceActor(c)||initialQueueActor(c))throw Error('controlled local resource native retirement before release');
    if(c.retiring)return;
    if(c.e?.id&&reason!=='boundaryExit')segmentCounter(c.e).blockedTrips++;
    recordRecovery(c,reason,'retired',blocked);
    finishTrip(c,'blocked');
    c.retiring={reason,at:clock,pose};c.mapHold=null;
    c.speed=0;c.stuck=0;c.braking=false;c.blink=0;
    recoveryStats[reason]++;
  }
  function carOpacity(c){
    if(c.retiring)return Math.max(0,1-(clock-c.retiring.at)/RETIRE_SECONDS);
    if(c.admittedAt==null)return 1;
    return Math.max(0,Math.min(1,(clock-c.admittedAt)/ADMIT_SECONDS));
  }
  function sweepRetiredCars(){
    for(let i=fleet.length-1;i>=0;i--){
      const c=fleet[i];
      if(!c.retiring||carOpacity(c)>0)continue;
      if(localResourceActor(c)||initialQueueActor(c))throw Error('controlled local resource retired actor sweep before release');
      releaseJunction(c);releaseParking(c);
      fleet.splice(i,1);
    }
  }
  function queuedServiceBehind(c){
    const p=place(c),{dx,dy}=c.e;
    return nearbyVehicles(p.x,p.y,2,false).some(q=>{
      if(q.kind!=='bus'||q.actor.waitReason!=='queue'||!followsSameDirection(q.p,dx,dy))return false;
      const x=p.x-q.p.x,y=p.y-q.p.y;
      return x*dx+y*dy>0&&Math.abs(y*dx-x*dy)<.4;
    });
  }
  // Two missed cycles trigger route review, never admission. Retain
  // the trip and its destination. A failed search can retry once per
  // cycle. Commit at most one replacement on this approach so two
  // obstructed exits cannot cause alternating turn signals.
  function reviewJunctionWait(c,byEdge){
    const e=c.e,blocked=c.next;
    if(!blocked||!e.b.junction||!c.goal||c.parking||c.change||c.mapHold||
       e.closed||e.round||blocked.round||c.junctions?.size||c.reviewedExit||
       clock<(c.nextDetourAt||0))return;
    c.nextDetourAt=clock+SIGNAL_CYCLE;
    if(e.b.out.some(q=>q!==blocked&&q!==e.twin&&!q.closed&&!q.round&&legalTurn(e,q,c.kind))){
      const route=planCarRoute(c,blocked),next=route[0];
      if(next&&!next.round&&!route.includes(e)&&paintedTurnFits(e,next,c.kind)){
        const lane=laneOffset(next,c.lane,c.kind);
        const occupied=(byEdge.get(next)||[]).some(q=>sharesStrip(c.kind,lane.idx,lane.off,q)&&
          q.s<gapFor(c.kind,q.kind)+.12);
        if(!occupied&&adoptRailDetour(c,next,route,c.waitReason)){
          c.reviewedExit=true;
          return;
        }
      }
    }
    recordRecovery(c,c.waitReason,'waiting',blocked);
  }

  function tryDetour(c,byEdge){
    if(!c.next||c.e.round||c.parking||c.change||c.mapHold||c.e.closed||c.e.len-c.s<.42||c.junctions?.size||
       clock<(c.nextDetourAt||0))return false;
    c.nextDetourAt=clock+5;
    const e=c.e;
    for(const next of e.b.out){
      if(reachesExit(e,c.kind)&&!reachesExit(next,c.kind))continue;
      if(next===c.next||next===e.twin||next.round||!canLeave(next,c.kind)||!legalTurn(e,next,c.kind)||!paintedTurnFits(e,next,c.kind))continue;
      const lane=laneOffset(next,c.lane,c.kind);
      if((byEdge.get(next)||[]).some(q=>sharesStrip(c.kind,lane.idx,lane.off,q)&&q.s<gapFor(c.kind,q.kind)+.12))continue;
      // Curved approaches can begin before the nominal decision point.
      // Never snap to a neighbouring turn once steering has started.
      if(!sameCarPose(place(c),place({...c,next})))continue;
      if(INTERLOCK_FAN_TRAVEL_ENABLED&&!pairedFanOptionalRetarget(c,next))continue;
      const blocked=c.next;
      c.next=next;c.turn=Math.sign(e.dx*next.dy-e.dy*next.dx);c.routeEdges=null;
      recordRecovery(c,c.waitReason||'queue','rerouted',blocked);
      recoveryStats.rerouted++;
      return true;
    }
    return false;
  }

  // Only consecutive samples against the same stationary rail body
  // count as a blockage. Compare against an anchor, not the last frame,
  // so even a tram creeping out of a stop makes measurable progress.
  function noteRailObstruction(c,tram,step){
    if(!tram||tram.stopped||tram.dwellRemaining>0||tram.clearanceBlocked||
       tram.source==='live'||tram.source==='stale'){
      c.tramObstruction=null;
      return;
    }
    const held=c.tramObstruction,id=tram.id??tram;
    // A simulator-owned tram has a route controller. Let its queue
    // clear or replan around it. A timeout cannot end a road trip.
    const managed=tram.source==='sim';
    if(!held||held.id!==id||held.managed!==managed||Math.hypot(held.x-tram.x,held.y-tram.y)>.025||
       Number.isFinite(tram.distance)&&Math.abs(held.distance-tram.distance)>.025){
      c.tramObstruction={id,managed,x:tram.x,y:tram.y,distance:tram.distance,seconds:step,tried:false};
    }else held.seconds+=step;
  }

  function releaseParking(c){
    if(!c.parking)return;
    if(c.parking.bay.driver===c)c.parking.bay.driver=null;
    c.parking=null;
    c.turn=c.next?Math.sign(c.e.dx*c.next.dy-c.e.dy*c.next.dx):0;
  }
  function vehicleParcelClear(g,p,body,excludeTrack=false,roadDeck=false){
    const dx=Math.cos(p.ang),dy=Math.sin(p.ang);
    for(const along of [-body.l,0,body.l])for(const across of [-body.w,0,body.w]){
      const x=Math.floor(p.x+dx*along-dy*across),y=Math.floor(p.y+dy*along+dx*across);
      if(x<0||y<0||x>=GRID||y>=GRID)return false;
      const i=g.idx(x,y);
      if(g.occ[i]||(excludeTrack&&g.track[i]))return false;
      // The terrain mask includes water underneath mapped carriageways.
      // An existing bus route can use a road deck. A parking bay cannot.
      if(g.blocked[i]&&!(roadDeck&&g.realRoad?.[i]&&StreetGeometry.carriageway(
        p.x+dx*along-dy*across,p.y+dy*along+dx*across,.008)))return false;
    }
    return true;
  }
  function parkingStreet(e){
    return !e.one&&!e.round&&!e.custom&&!StreetGeometry.underground(e.road)&&e.lanes===1&&e.len>=3.8&&StreetGeometry.width(e.road)>=.68&&
      ['tertiary','residential','unclassified'].includes(e.road.c);
  }
  function deliveryFits(g,bay){
    const e=bay.e,body=VehicleGeometry.size('van'),off=laneOffset(e,0,'van').off;
    // Check static bus corridors once per bay. A passing coach needs
    // more space than the remaining through strip alongside a van.
    if(bay.busNearby===undefined){
      const p=parkingPose(e,off,bay,bay.center,'van');
      bay.busNearby=typeof SOFIA_BUS==='undefined'||SOFIA_BUS.some(r=>r.p?.some(([x,y],i)=>{
        if(!i)return false;
        const [u,v]=r.p[i-1];
        if(Math.min(u,x)>p.x+1.5||Math.max(u,x)<p.x-1.5||Math.min(v,y)>p.y+1.5||Math.max(v,y)<p.y-1.5)return false;
        return segmentDistance([p,p],[{x,y},{x:u,y:v}])<1.5;
      }));
    }
    if(bay.busNearby||bay.offset+body.w>StreetGeometry.width(e.road)/2+1e-6||
       bay.offset-laneOffset(e,0,'semi').off<VehicleGeometry.size('semi').w+body.w+.004)return false;
    for(let i=0;i<=48;i++){
      const p=parkingPose(e,off,bay,bay.entry+(bay.exit-bay.entry)*i/48,'van');
      if(!roadClear('van',p.x,p.y,p.ang)||!vehicleParcelClear(g,p,body,true))return false;
    }
    return true;
  }
  function refreshParking(g){
    const transitStops=typeof SOFIA_BUS_STOPS==='undefined'?[]:SOFIA_BUS_STOPS;
    for(const e of edges){
      if(e.closed||!parkingStreet(e))continue;
      const offset=StreetGeometry.width(e.road)/2-VehicleGeometry.size('sedan').w-.01;
      const through=laneOffset(e,0,'sedan').off;
      if(offset-through<VehicleGeometry.size('bus').w+.075+.01)continue;
      // Keep short passenger manoeuvres separate from longer van sweeps.
      // Moving the original bays also changes when unrelated cars rejoin.
      for(const loading of [false,true]){
        if(loading&&e.len<5.6)continue;
        const slots=loading?deliveryByEdge:parkingByEdge;
        const existing=slots.get(e);
        if(existing){if(loading)existing.delivery=deliveryFits(g,existing);continue;}
        for(const fraction of loading?[.5,.4,.6,.35,.65,.3,.7,.25,.75]:[.5,.4,.6]){
          const center=e.len*fraction,run=loading?1.1:.62;
          const ordinary=parkingByEdge.get(e);
          if(loading&&ordinary&&center+run+.42>ordinary.entry&&center-run-.42<ordinary.exit)continue;
          const bay={e,entry:center-run,exit:center+run,center,offset,driver:null};
          if(bay.entry<1.1||e.len-bay.exit<1.1)continue;
          const point=parkingPose(e,through,bay,center);
          if(transitStops.some(q=>Math.hypot(q.x-point.x,q.y-point.y)<1.9))continue;
          let safe=true;
          for(let i=0;i<=24&&safe;i++){
            const s=bay.entry+(bay.exit-bay.entry)*i/24;
            const pose=parkingPose(e,through,bay,s);
            if(!roadClear('sedan',pose.x,pose.y,pose.ang)){safe=false;break;}
            if(!vehicleParcelClear(g,pose,{l:.18,w:.076},true)){safe=false;break;}
            for(const q of StreetGeometry.nearby(pose.x-.4,pose.y-.4,pose.x+.4,pose.y+.4)){
              if(q.r!==e.road&&StreetGeometry.gameplay(q.r)&&StreetGeometry.distance(q,pose.x,pose.y)<q.w/2+.24){safe=false;break;}
            }
          }
          if(safe){
            bay.loading=loading;
            if(loading&&!deliveryFits(g,bay))continue;
            bay.delivery=loading;
            bay.x=point.x;bay.y=point.y;
            const mark=(along,across)=>[point.x+e.dx*along-e.dy*across,point.y+e.dy*along+e.dx*across];
            bay.marks=[
              [mark(-.28,-.087),mark(-.28,.087)],
              [mark(-.28,.087),mark(.28,.087)],
              [mark(.28,.087),mark(.28,-.087)]
            ];
            if(loading)bay.marks.push([mark(-.28,-.087),mark(-.16,.087)],[mark(.16,-.087),mark(.28,.087)]);
            slots.set(e,bay);break;
          }
        }
      }
    }
    for(const slots of [parkingByEdge,deliveryByEdge])for(const [e,bay] of slots)if(e.closed){
      if(bay.driver)releaseParking(bay.driver);
      slots.delete(e);
    }
  }
  function parkingGapClear(car,bay,R){
    const e=car.e,x=e.a.x+e.dx*car.s-e.dy*car.off,y=e.a.y+e.dy*car.s+e.dx*car.off;
    if(nearbyVehicles(x,y,1.15).some(q=>{
      if(q.actor===car)return false;
      const dx=q.p.x-x,dy=q.p.y-y;
      const along=dx*e.dx+dy*e.dy,cross=Math.abs(-dx*e.dy+dy*e.dx);
      if(cross>=Math.abs(bay.offset-car.off)+.16||along<=-.85||along>=.95)return false;
      // A coach unable to pass the parked car on Rakovski waits
      // behind it. The car must be able to leave that queue. Its
      // centre advances along the edge throughout the pull-out, so
      // a circumscribed rear corner bounds the entire steering sweep.
      const bus=q.actor;
      if(car.parking?.phase==='parked'&&q.kind==='bus'&&bus.dir===1&&bus.blockedSeconds>0&&
         car.id!=null&&bus.source!=='live'&&bus.source!=='stale'&&
         bus.waitReason==='queue'&&bus.queueBlockerId===car.id&&followsSameDirection(q.p,e.dx,e.dy)){
        const rear=VehicleGeometry.size(car.kind),front=VehicleGeometry.size(bus.kind);
        if(-along>Math.hypot(rear.l,rear.w)+Math.hypot(front.l,front.w)+.025)return false;
      }
      return true;
    }))return false;
    return !(R&&R.nearPeds&&R.nearPeds(bay.x,bay.y,1).some(p=>!p.gone&&p.state!=='inside'));
  }
  function startParking(car,bay,R){
    if(itineraries.has(car)||!bay||bay.driver||!!bay.loading!==(car.kind==='van')||!parkingKinds.has(car.kind)||(car.kind==='van'&&!bay.delivery)||!parkingGapClear(car,bay,R))return false;
    bay.driver=car;
    car.parking={phase:'entering',bay};
    car.nextParkingAt=clock+70;
    return true;
  }
  const skewQueue=[];
  function requestWaitingBusGaps(R,t){
    skewQueue.length=0;
    // After a complete signal cycle, let a queued service request
    // the next available gap before newly arriving cars. The same
    // reservations, downstream space and rail checks still apply.
    for(const b of buses){
      const wait=b.signalQueue;
      if(!wait||b.retired||b.dir!==1||b.wait>0||
         b.r!==wait.path||wait.events!==busJunctionEvents(b.r)||Math.abs(b.s-wait.s)>1e-6||!vehicleIndex.has(b))continue;
      const event=wait.events[wait.index];
      const skew=event.node.x===68.66&&event.node.y===47.38;
      if(!skew&&clock-wait.since<SIGNAL_CYCLE)continue;
      if(!phase(event.sig,event.dx,event.dy,t).green)continue;
      // At Tsar Osvoboditel two queued services can miss the entire
      // green if another turn gets the gap between their departures.
      if(clock-wait.since<SIGNAL_CYCLE){
        const p=placeBus(b);
        if(!nearbyVehicles(p.x,p.y,1,false).some(q=>q.actor!==b&&q.actor.r&&
          q.actor.waitReason==='queue'&&followsSameDirection(q.p,p.ux,p.uy)&&
          (q.p.x-p.x)*p.ux+(q.p.y-p.y)*p.uy<0))continue;
      }
      // Respect older parallel queues. At Praga the diagonal truck
      // approach shares green with the returning trolleybus too.
      // Both still request the normal reservation this step. After
      // two cycles the coach regains its early request unconditionally.
      if(clock-wait.since<2*SIGNAL_CYCLE&&nearbyVehicles(event.node.x,event.node.y,.9,!!event.node.underground).some(q=>{
        const c=q.actor;
        if(!c.e||c.parking||c.retiring||!c.next||c.junctions?.size||
           !(c.stuck>clock-wait.since)||junctionId(c.e.b)!==junctionId(event.node)||
           (c.e.dx*event.dx+c.e.dy*event.dy<.95&&
            !(pragaExit(c.next)&&phase(c.e.b.signal,c.e.dx,c.e.dy,t).green)))return false;
        const line=entryStopLine(c.e,c.next,VehicleGeometry.size(c.kind).l);
        return Math.abs(c.e.len-c.s-line)<1e-6;
      }))continue;
      const body=VehicleGeometry.size(b.kind).l;
      if(skew&&activeJunction(junctionId(event.node))){
        skewQueue.push({id:junctionId(event.node),bus:b,events:wait.events,index:wait.index,body,time:t});
      }else reserveBusApproach(b,wait.events,wait.index,body,R,t);
    }
  }
  function update(dt,R) {
    build();
    refreshWorld(R&&R.g);
    const target=demandFor(R?.g);
    if(!initialized&&edges.length)seed(Math.min(96,roadCapacity),Array.isArray(R?.networkTrams)?R:null);
    // Refill ordinary exits at the usual rate. Spread new demand over
    // simulation seconds even when a turn skips straight to rush hour.
    if(target>desiredCars&&target>fleet.length)growthAt=clock+.5;
    if(target<=fleet.length)growthAt=0;
    desiredCars=target;
    // Large dt from background tabs/tests is split into stable substeps.
    const measure=typeof performance!=='undefined'&&typeof performance.now==='function'&&typeof SofiaPerf!=='undefined';
    let left=Math.min(Math.max(0,dt),5),elapsed=0,total=left||1;
    while(left>1e-8){
      const started=measure?performance.now():0;
      const step=Math.min(left,.05);left-=step;clock+=step;
      liveSweepT0=Math.max(0,Math.min(1,elapsed/total));
      liveSweepT1=Math.max(liveSweepT0,Math.min(1,(elapsed+step)/total));
      for(const id of junctionOwners.keys())activeJunction(id);
      sweepRetiredCars();
      for(const [c,leg] of itineraries)if(clock>=leg.deadline)finishTrip(c,'blocked');
      if(fleet.length<desiredCars&&clock>=nextAdmission&&clock>=growthAt){
        const c=spawn(fleet.length,true,R);
        if(c){
          fleet.push(c);
          if(growthAt>0)growthAt=fleet.length>=desiredCars?0:clock+.5;
        }
        // A clipped board has many independent entry streets. Pace recovery
        // with a bounded rate and keep the physical entry-clearance check.
        nextAdmission=clock+.10;
      }
      const t=R&&R.g&&Number.isFinite(R.g.vt)?R.g.vt:clock;
      // Cars normally reserve first. If a coach is holding a shared
      // track, let it request the next free green before new arrivals.
      // No controller, existing owner or exit check is bypassed.
      for(const tram of R?.networkTrams||[]){
        if(!tram.yieldingTo||tram.source!=='sim')continue;
        const b=buses.find(b=>b.id===tram.yieldingTo);
        if(!b||b.wait>0||b.retired||!vehicleIndex.has(b)||b.dir!==1)continue;
        const body=VehicleGeometry.size(b.kind).l,events=busJunctionEvents(b.r);
        const i=events.findIndex(e=>e.s>b.s);
        if(i<0)continue;
        const e=events[i];
        if(!e.sig||!phase(e.sig,e.dx,e.dy,t).green)continue;
        if(Math.abs(e.s-b.s-body-Math.max(.045,e.setback||0,railSetback(e)))>1e-6)continue;
        reserveBusApproach(b,events,i,body,R,t);
      }
      requestWaitingBusGaps(R,t);
      const byEdge=new Map();
      for(const c of fleet){
        // Preserve the last completed substep through the leader-first
        // pass. An earlier update must not change a follower's reaction.
        c.leadSpeed=measuredSpeed(c);
        if(!byEdge.has(c.e))byEdge.set(c.e,[]);
        byEdge.get(c.e).push(c);
      }
      snapshotQueues(byEdge);
      // Reorder only competing approach slots. Keep followers behind
      // their leader and leave all clearance checks to the normal pass.
      const groups=[...byEdge.values()].map(list=>list.sort((a,b)=>b.s-a.s||
        (a.id<b.id?-1:a.id>b.id?1:0)));
      const arrivals=new Map();
      for(let i=0;i<groups.length;i++){
        const c=groups[i][0],e=c.e,node=e.b;
        if(!node.junction||node.signal||e.round||!c.next||c.next.round||c.parking||c.retiring)continue;
        const gap=e.len-c.s-entryStopLine(e,c.next,VehicleGeometry.size(c.kind).l);
        if(gap< -1e-6||gap>c.v*step)continue;
        if(!arrivals.has(node))arrivals.set(node,[]);
        arrivals.get(node).push(i);
      }
      for(const slots of arrivals.values()){
        if(slots.length<2)continue;
        const rank=slots.map(i=>{
          const group=groups[i],c=group[0],e=c.e;
          const since=c.waitNode===e.b?c.waitSince:clock;
          // In south-positive coordinates a vehicle coming from
          // the right travels against our right-hand normal.
          const yieldRight=slots.some(j=>{
            const q=groups[j][0];
            return (q.waitNode===e.b?q.waitSince:clock)===since&&e.dx*q.e.dy-e.dy*q.e.dx<-.2;
          });
          return {group,since,yieldRight,id:c.id};
        });
        rank.sort((a,b)=>a.since-b.since||a.yieldRight-b.yieldRight||(a.id<b.id?-1:a.id>b.id?1:0));
        slots.forEach((slot,i)=>groups[slot]=rank[i].group);
      }
      if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadOfferLifecycle();
      if(INTERLOCK_FAN_LOCK_ENABLED)pairedFanLockObserve(R,step);
      if(INTERLOCK_LOCAL_RESOURCE_ENABLED)localResourceRoadStep(R);
      if(INTERLOCK_PAIRED_ROAD_ENABLED)pairedRoadSubstep(R);
      const order=groups.flat();
      for(const c of order){
        if(c.retiring)continue;
        if(c.mapHold)continue;
        if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadOfferBegin(c,step);
        const e=c.e,remain=e.len-c.s;
        const bay=(c.kind==='van'?deliveryByEdge:parkingByEdge).get(e);
        if(c.parking?.phase==='parked'){
          if(clock<c.parking.until||!parkingGapClear(c,c.parking.bay,R))continue;
          c.parking.phase='leaving';
        }else if(!c.parking&&bay&&c.s>=bay.entry&&c.s-bay.entry<.045&&
                 clock>=(c.nextParkingAt||0)&&hashUnit(c.seed+e.uid*65537)<.6){
          startParking(c,bay,R);
        }
        if(!c.chosen){
          c.railRetryEdge=null;
          if(INTERLOCK_FAN_TRAVEL_ENABLED)pairedFanBeforeNativeChoice(c);
          c.next=nextEdge(c);c.chosen=true;
          if(INTERLOCK_FAN_TRAVEL_ENABLED)pairedFanTravelChoose(c,c.next);
          avoidVesletsConflict(c,R);
          // Avoid returning immediately through the opposite lane of
          // the same blocked tram corridor after clearing the switch.
          if(c.turnbackUntil>clock&&c.next?.sourceWayId==='288281160'&&c.next.dx<0&&
             R?.networkTrams?.length&&tramOnRun([c.next],R.networkTrams,remain,c.v)){
            const alt=c.goal&&planCarRoute(c,c.next);
            if(!alt?.length||!adoptRailDetour(c,alt[0],alt))divertFromRail(c);
          }
          if(railCorridorBusy(c,R))divertFromRail(c);
          if(c.next&&c.next.round&&!e.round)c.roundExit=c.roundExit||chooseRoundExit(c.next,c);
          else if(e.round&&c.next&&!c.next.round)c.roundExit=c.next;
          else if(!e.round&&(!c.next||!c.next.round))c.roundExit=null;
          c.turn=c.next?Math.sign(e.dx*c.next.dy-e.dy*c.next.dx):0;
        }
        if(c.change&&c.change.e!==e)c.change=null;
        prepareLaneChange(c,byEdge.get(e),R);
        if(c.change)c.turn=Math.sign(c.change.off-c.change.from);
        if(c.parking)c.turn=c.parking.phase==='entering'?1:-1;
        c.blink=c.turn&&(c.change||c.parking||remain<.8)?(clock*2)%1:0;
        const stageIntent=stageIntention(c,R);
        const body=VehicleGeometry.size(c.kind).l;
        // At the Dondukov fork the outer trailer lane crosses the normal
        // queue position. Reserve at the outer line even on green so
        // a blocked exit cannot trap a trailer in the crossing.
        // Set the westbound queue back only while the crossing approach is occupied.
        const westFork=e.sourceWayId==='314726788'&&e.direction==='reverse'&&e.b.signal&&
          e.b.incoming.some(q=>q.sourceWayId==='314726789'&&byEdge.get(q)?.length);
        const fork=e.sourceWayId==='314726789'&&e.b.signal;
        // The turning sweep from 15 November extends across both
        // boulevard lanes. Check the side street before entering it.
        const turning=e.sourceWayId==='322427020'&&e.direction==='reverse'&&
          e.b.incoming.some(q=>q.sourceWayId==='670306239'&&byEdge.get(q)?.length);
        const sideGap=e.one&&e.lanes>=4&&boulevardTurnGap(e,body,byEdge);
        // A red queue can form before the crossing vehicle reaches
        // Gurko's short final link. Retain the outer line even then.
        const diagonalGap=e.b.x===43.91&&e.b.y===49.62&&e.lanes===2&&
          !gurkoLeftTurn(e,c.next)&&(
          e.sourceWayId==='454967846'&&c.lane===1&&e.b.out.some(out=>out.sourceWayId==='1315643035'&&
            byEdge.get(out)?.some(car=>car.s<VehicleGeometry.size(car.kind).l+.44))||
          e.sourceWayId==='672185579'&&c.lane===1&&c.next?.sourceWayId==='1315643035'&&
          e.b.signal&&phase(e.b.signal,e.dx,e.dy,t).red||
          e.b.incoming.some(q=>q.lanes===1&&byEdge.get(q)?.some(v=>q.len-v.s<1.5))) ? .35 : 0;
        // The .13-tile median is shorter than a trailer. Watch the
        // approach before the truck reaches the turn across our queue.
        const medianGap=e.sourceWayId==='280990336'&&e.direction==='forward'&&
          e.b.incoming.some(link=>link.sourceWayId==='1341771838'&&
            (byEdge.get(link)?.length||link.a.incoming.some(arm=>arm!==link.twin&&
              byEdge.get(arm)?.some(v=>v.next===link&&arm.len-v.s<1.6)))) ? .50 : 0;
        // The turning lane can wait through several greens while the
        // median is occupied. Keep it clear of later TM25 arrivals.
        const botevGap=e.sourceWayId==='904431776'&&(c.next?.sourceWayId==='460832882'||
          c.next?.sourceWayId==='630209975'&&R?.networkTrams?.some(tr=>tr.dx>.55&&tr.dy<-.25&&
            tr.x<e.b.x&&Math.hypot(tr.x-e.b.x,tr.y-e.b.y)<3)) ? .64 : 0;
        const queueGap=botevGap||medianGap||diagonalGap||aksakovQueueGap(e,c.next,byEdge)||sideGap||(westFork ? .35 : fork ? .51 : turning ? .66 :
          c.queueEdge===e?c.queueGap:levskiQueueGap(e,byEdge));
        const committed=queueGap&&c.junctions?.has(junctionId(e.b));
        const toQueue=remain-body-queueGap;
        const early=!turning&&queueGap&&toQueue>=-1e-6&&(
          mustStopSignal(e.b.signal,e.dx,e.dy,t,c.speed||0,toQueue)||
          toQueue<=c.v*c.v/1.8+c.v*step&&phase(e.b.signal,e.dx,e.dy,t+.54/c.v+.35).red);
        if(!fork&&early){c.queueEdge=e;c.queueGap=queueGap;}
        else if(c.queueEdge){c.queueEdge=null;c.queueGap=0;}
        // Claim the Levski crossing before entering the swept area,
        // even on green. A coach may still occupy the junction.
        const outerLine=queueGap&&toQueue>=-1e-6;
        // On Levski a westbound trailer sweeps across the turning
        // queue. Check the reservation before entering its path.
        let westbound=false,unreserved=false;
        if(e.sourceWayId==='672349357'&&c.next?.sourceWayId==='546579783'&&
           remain>=body+.65-1e-6&&remain<=body+.65+c.v*step){
          for(const {actor,kind} of nearbyVehicles(e.b.x,e.b.y,1.55,false)){
            const arm=actor.e?.sourceWayId;
            if(arm==='258888784'||arm==='96644678'){
              westbound=true;
              // A vehicle starting past the feeder line may not own
              // a claim yet. Yield until it has cleared the median.
              if(kind==='semi'&&!actor.junctions?.size&&(arm==='258888784'||
                 actor.e.len-actor.s<entryStopLine(actor.e,actor.next,VehicleGeometry.size(kind).l)))unreserved=true;
            }else if(arm==='258888366'||arm==='546579783'&&actor.s<.85)westbound=true;
          }
        }
        // Protect the trailer turning across the north approach until its rear clears.
        const medianTurn=e.sourceWayId==='56806552'&&c.next?.sourceWayId==='609935111'&&c.kind==='semi'&&
          remain>=body+.18-1e-6&&nearbyVehicles(e.b.x,e.b.y,1.3,false).some(q=>
            q.kind==='semi'&&(q.actor.e?.sourceWayId==='17364799'&&q.actor.next===c.next||
            q.actor.e===c.next&&q.actor.prev?.sourceWayId==='17364799'&&q.actor.s<.7));
        // A car turning from Rakovski onto Tsar Simeon crosses the
        // opposing stop line. Yield while it owns the approach.
        const simeonTurn=e.sourceWayId==='953074961'&&c.next?.sourceWayId==='404864481'&&
          remain>=body+.32-1e-6&&remain<=body+.32+c.v*step&&
          activeJunction(junctionId(e.b))?.actor.next?.sourceWayId==='22893216';
        // A trailer crossing Neofit Rilski still sweeps the turning car's
        // normal waiting position after its centre enters Rakovski.
        const rakovskiTurn=e.sourceWayId==='22896494'&&
          (c.next?.sourceWayId==='661793090'||c.next?.sourceWayId==='953080942')&&
          remain>=body+.32-1e-6&&remain<=body+.32+c.v*step&&
          (activeJunction(junctionId(e.b))?.actor.kind==='semi'||
           e.b.incoming.some(arm=>arm.sourceWayId==='661793090'&&byEdge.get(arm)?.some(q=>
             q.kind==='semi'&&q.next?.sourceWayId==='953080942'&&arm.len-q.s<1.6)));
        // A vehicle leaving the Evlogi median sweeps across the
        // ordinary stop line. Wait outside its path until release.
        const evlogiTurn=e.sourceWayId==='1203490293'&&c.next?.sourceWayId==='20275109'&&
          remain>=body+.55-1e-6&&remain<=body+.55+c.v*step&&
          activeJunction(junctionId(e.b))?.actor!=null;
        // At this unsignalled merge the turning vehicle sweeps the
        // inside lane before the two approaches align on the exit.
        const skewMerge=e.sourceWayId==='69975255'&&c.next?.sourceWayId==='953078700'&&
          remain>=body+.41-1e-6&&remain<=body+.41+c.v*step&&
          e.b.incoming.some(arm=>arm.sourceWayId==='346640091'&&(
            byEdge.get(arm)?.some(q=>q.next===c.next&&arm.len-q.s<1.5)||
            byEdge.get(c.next)?.some(q=>q.prev===arm&&q.s<.85)));
        let stopLine=skewMerge ? body+.41 : evlogiTurn ? body+.55 : rakovskiTurn||simeonTurn ? body+.32 : medianTurn ? body+.18 :
          westbound ? body+.65 : outerLine ? body+queueGap : entryStopLine(e,c.next,body,remain);
        // Seeded cars can start on the short segment itself. Hold
        // their noses clear of the line 6 trolleybus and keep the
        // junction gate active for cars already beyond the new line.
        if(e.sourceWayId==='956532189'&&c.lane===2&&c.next?.sourceWayId==='672412395'&&
           !c.junctions?.has(junctionId(e.b)))
          stopLine=Math.min(remain,body+.28);
        stopLine=rakovskiMergeLine(e,c.next,remain,body,byEdge)||stopLine;
        if(e.b.throughMargin)stopLine=Math.max(stopLine,body+e.b.throughMargin);
        // A vehicle may join this short approach inside the outer line.
        // It must still reserve the junction before entering the median.
        if(e.sourceWayId==='630209977'&&c.next?.sourceWayId==='904431778'&&
           remain<stopLine-1e-6&&!c.junctions?.has(junctionId(e.b)))stopLine=body+.045;
        // A car already inside the new clearance must still reserve
        // the shared lane before entering. Never move it backwards.
        if(remain<stopLine-1e-6&&!c.junctions?.has(junctionId(e.b))&&
           (e.b.mergeSetback||gurkoLeftTurn(e,c.next)||returnMergeGap(e,c.next)||
            e.sourceWayId==='672185579'&&c.next?.sourceWayId==='454967846'||
            e.sourceWayId==='69975255'&&c.next?.sourceWayId==='953078700'||
            e.sourceWayId==='693090946'&&c.next?.sourceWayId==='693090945'||
            e.sourceWayId==='1224369993'))
          stopLine=remain;
        // A vehicle already inside the widened Patriarch approach
        // still needs to claim the trolleybus crossing before turning.
        if(e.sourceWayId==='672412404'&&c.next?.sourceWayId==='459903185'&&
           remain<stopLine-1e-6&&!c.junctions?.has(junctionId(e.b)))
          stopLine=Math.min(remain,body+.30);
        const beforeLine=!committed&&remain>=stopLine-1e-6;
        // The turning queue needs to clear the diagonal rails before
        // opposing traffic gets green. Include acceleration from rest.
        const stop=beforeLine&&e.b.signal&&(early||
          mustStopSignal(e.b.signal,e.dx,e.dy,t,c.speed||0,remain-stopLine)||
          pragaExit(c.next)&&(stopLine+PRAGA_CLEAR)/c.v+.35>
            (.5-signalProgress(e.b.signal,e.dx,e.dy,t))*SIGNAL_CYCLE);
        let room=Math.min(crossoverRoom(c,remain,body,byEdge),coachTurnRoom(c,remain,body,t,step));
        if(e.parallelMerge)room=Math.min(room,parallelMergeRoom(c,body,byEdge,step));
        let follow=Infinity;
        c.waitReason=null;
        for(const q of byEdge.get(e)||[]){
          if(q===c||(!sharesStrip(c.kind,c.lane,c.off,q)&&
             !(c.change&&sharesStrip(c.kind,c.change.lane,c.change.off,q)))||q.s<c.s||(q.s===c.s&&q.id>c.id)||q.parking?.phase==='parked')continue;
          const gap=Math.max(0,q.s-c.s-gapFor(c.kind,q.kind));
          room=Math.min(room,gap);
          follow=Math.min(follow,followingLimit(gap,q.leadSpeed));
          // Leave room for the returning vehicle before its centre
          // changes edges. bendGap keeps the same limit after the turn.
          if(q.next&&q.next===e.twin)
            room=Math.min(room,Math.max(0,remain-returnGap(c,q,q.next)));
        }
        if(c.next){
          const l=laneOffset(c.next,c.lane,c.kind);
          for(const q of byEdge.get(c.next)||[]){
            if(q===c||!sharesStrip(c.kind,l.idx,l.off,q)||q.parking?.phase==='parked')continue;
            const gap=Math.max(0,remain+q.s-bendGap(c,q));
            room=Math.min(room,gap);
            follow=Math.min(follow,followingLimit(gap,q.leadSpeed));
          }
          // A leader can enter the exit of a short fork while its rear
          // is still on the approach. Project the rotated rear onto our
          // lane until it clears, even when our route takes another exit.
          if(c.next.b.junction&&remain+c.next.len<body+.85&&
             e.dx*c.next.dx+e.dy*c.next.dy>.95){
            for(const exit of c.next.b.out)for(const lead of byEdge.get(exit)||[]){
              if(lead.prev!==c.next||lead.s>.65||lead===c)continue;
              const rear=place(lead),dim=VehicleGeometry.size(lead.kind);
              const x=rear.x-e.b.x,y=rear.y-e.b.y;
              const angle=rear.ang-Math.atan2(e.dy,e.dx);
              const cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
              const lateral=Math.abs(y*e.dx-x*e.dy-c.off);
              if(lateral>dim.w*cos+dim.l*sin+VehicleGeometry.size(c.kind).w+.01)continue;
              const along=remain+x*e.dx+y*e.dy;
              if(along>0)room=Math.min(room,Math.max(0,along-dim.l*cos-dim.w*sin-body-GAP));
            }
          }
          // A short continuation can be shorter than the safe gap.
          // Follow only unbranched, aligned lanes up to the longest
          // possible leader gap, carrying the lane index across joins.
          const reach=body+VehicleGeometry.size('semi').l+GAP+c.v*step;
          let link=c.next,lane=l,along=remain+link.len;
          while(along<reach&&!link.b.junction&&!link.b.signal&&link.b.out.length===1){
            const after=link.b.out[0];
            if(!(after.len>0)||after.round||after===link||link.dx*after.dx+link.dy*after.dy<.98)break;
            lane=laneOffset(after,lane.idx,c.kind);
            for(const q of byEdge.get(after)||[]){
              if(q===c||!sharesStrip(c.kind,lane.idx,lane.off,q)||q.parking?.phase==='parked')continue;
              const gap=Math.max(0,along+q.s-gapFor(c.kind,q.kind));
              room=Math.min(room,gap);
              follow=Math.min(follow,followingLimit(gap,q.leadSpeed));
            }
            along+=after.len;link=after;
          }
        }
        // A leader can stop just beyond the fork on a different exit.
        // Its rear still occupies our approach until the turn clears.
        if(e.b.junction&&remain<body+1){
          for(const branch of e.b.out){
            if(branch===c.next)continue;
            for(const q of byEdge.get(branch)||[]){
              if(q.prev!==e||q.s>=VehicleGeometry.size(q.kind).l+GAP||
                 Math.abs(c.off-q.prevOff)>VehicleGeometry.size(c.kind).w+VehicleGeometry.size(q.kind).w+.006)continue;
              const p=place(q),dx=p.x-e.b.x,dy=p.y-e.b.y;
              const dim=VehicleGeometry.size(q.kind),angle=p.ang-Math.atan2(e.dy,e.dx);
              const rear=dim.l*Math.abs(Math.cos(angle))+dim.w*Math.abs(Math.sin(angle));
              room=Math.min(room,Math.max(0,remain+dx*e.dx+dy*e.dy-rear-body-GAP));
            }
          }
        }
        // Yield before entry. Once committed, clear the reserved box even
        // if another coach approaches behind the stop line.
        const give=c.next&&c.next.round&&!e.round&&
          (beforeLine||!c.junctions?.has(junctionId(e.b)))&&!roundClear(c);
        const lineRoom=Math.max(0,remain-stopLine);
        if(stop||give){room=Math.min(room,lineRoom);c.waitReason=stop?'signal':'roundabout';}
        /* Bus poses share the same local occupancy buckets as cars. Stop at
           the physical gap when a bus is ahead on the current approach. */
        const pose=place(c);
        // The coach reaches the covered lane before the truck. Keep
        // following its rear across the portal while their levels differ.
        if(e.sourceWayId==='544840019'&&remain<1.1){
          // The trolleybus centre enters the tunnel before its tail.
          // Only look across levels on this continuous ramp.
          for(const q of nearbyVehicles(pose.x+e.dx*.5,pose.y+e.dy*.5,1,true)){
            if(q.kind!=='bus'||!followsSameDirection(q.p,e.dx,e.dy)||!(q.p.portalDepth<1.4))continue;
            const x=q.p.x-pose.x,y=q.p.y-pose.y,along=x*e.dx+y*e.dy;
            if(along>0&&Math.abs(x*e.dy-y*e.dx)<.45){
              room=Math.min(room,Math.max(0,along-gapFor(c.kind,'bus')));
              c.waitReason='queue';
            }
          }
        }
        if(e.sourceWayId===SKOBELEV_THROUGH&&remain<1.3){
          for(const q of nearbyVehicles(pose.x+e.dx*.5,pose.y+e.dy*.5,1,true)){
            if(q.kind!=='bus'||!q.actor.r?.relationPoints||!followsSameDirection(q.p,e.dx,e.dy))continue;
            const x=q.p.x-pose.x,y=q.p.y-pose.y,along=x*e.dx+y*e.dy;
            const coach=VehicleGeometry.size(q.kind);
            const skew=Math.abs(Math.sin(q.p.ang-pose.ang));
            // The outside truck lane narrows at the portal. Project
            // both bumpers onto the receiving lane as well.
            const out=c.next;
            if(!out||along<=0)continue;
            const lateral=(q.p.y-out.a.y)*out.dx-(q.p.x-out.a.x)*out.dy-laneOffset(out,c.lane,c.kind).off;
            if(Math.min(Math.abs(lateral),Math.abs(x*e.dy-y*e.dx))<VehicleGeometry.size(c.kind).w+coach.w+coach.l*skew+.01){
              room=Math.min(room,Math.max(0,along-gapFor(c.kind,q.kind)));
              c.waitReason='queue';
            }
          }
        }
        for(const q of nearbyVehicles(pose.x+e.dx*.3,pose.y+e.dy*.3,.8,!!pose.underground)){
          // Different mapped ways can run closer together than the
          // two vehicle bodies. Follow the leading bumper across the
          // split until the two lane centres have separated.
          const peer=q.actor.e;
          if(peer&&e.name&&e.name===peer.name&&peer!==e&&peer!==c.next&&peer!==c.prev&&peer.one&&e.one&&
             e.dx*peer.dx+e.dy*peer.dy>.998&&followsSameDirection(q.p,e.dx,e.dy)){
            const x=q.p.x-pose.x,y=q.p.y-pose.y;
            const along=x*e.dx+y*e.dy,lateral=Math.abs(x*e.dy-y*e.dx);
            const other=VehicleGeometry.size(q.kind);
            const skew=Math.abs(Math.sin(q.p.ang-Math.atan2(e.dy,e.dx)));
            if(along>0&&lateral<VehicleGeometry.size(c.kind).w+other.w+other.l*skew+.01){
              if(along-gapFor(c.kind,q.kind)<room&&clearsDivergingQueue(c,q,remain,body))continue;
              room=Math.min(room,Math.max(0,along-gapFor(c.kind,q.kind)));
            }
          }
          if(q.actor===c||q.kind!=='bus'||!followsSameDirection(q.p,e.dx,e.dy))continue;
          const dx=q.p.x-pose.x,dy=q.p.y-pose.y,along=dx*e.dx+dy*e.dy,cross=Math.abs(-dx*e.dy+dy*e.dx);
          // A right turn from the inside lane swings across a parallel
          // coach. Queue behind it before drawing level, otherwise the
          // coach cannot advance and our turn cannot be reserved.
          const width=VehicleGeometry.size(c.kind).w+VehicleGeometry.size(q.kind).w;
          // A tunnel slip lane merges left into a parallel bus lane.
          // Yield before turning when a coach is already alongside or
          // can reach the merge before the rear of the car clears it.
          if(pose.underground&&beforeLine&&c.next&&e.b.junction&&
             e.dx*c.next.dy-e.dy*c.next.dx<-.5&&
             dx*e.dy-dy*e.dx>width&&cross<.65&&along<remain+body&&
             along>remain-gapFor(c.kind,'bus')-c.next.len){
            room=Math.min(room,lineRoom);c.waitReason='queue';
          }
          const turnAcross=beforeLine&&c.next&&e.b.junction&&e.dx*c.next.dy-e.dy*c.next.dx>.35&&
            remain-along<VehicleGeometry.size(q.kind).l+.1&&remain-along>0&&
            dy*e.dx-dx*e.dy>0&&cross<width+.015&&q.actor.waitReason;
          // On a bend the incoming tangent can miss a coach queued on
          // the continuation. Measure the gap along the outgoing lane
          // before the follower crosses the segment boundary.
          const out=c.next;
          if(out&&!e.b.junction&&remain<1&&e.dx*out.dx+e.dy*out.dy>.85&&
             cross>=width+.01&&followsSameDirection(q.p,out.dx,out.dy)){
            const x=q.p.x-e.b.x,y=q.p.y-e.b.y,ahead=x*out.dx+y*out.dy;
            const lateral=y*out.dx-x*out.dy-laneOffset(out,c.lane,c.kind).off;
            if(ahead>0&&ahead<=out.len&&Math.abs(lateral)<width+.01){
              room=Math.min(room,Math.max(0,remain+ahead-gapFor(c.kind,q.kind)));
              c.waitReason='queue';
            }
          }
          const coveredMerge=pose.underground&&skobelevTunnel(e)&&cross<.40;
          if(along>0&&along<1.6&&(turnAcross||coveredMerge||cross<width+.01)){
            // At the eastern junction the left turn is already leaving
            // the incoming lane. Check the actual remaining turn before
            // treating a stopped bus on the straight exit as a leader.
            if(e.sourceWayId==='769446293'&&out?.sourceWayId==='20275109'&&
               remain<body&&c.junctions?.has(junctionId(e.b))&&q.actor.waitReason){
              const lane=laneOffset(out,c.lane,c.kind);
              const after=out.b.out.find(edge=>edge!==out.twin);
              const n=Math.ceil((remain+out.len)/.015);
              let clear=true;
              for(let i=0;i<=n;i++){
                const s=(remain+out.len)*i/n-remain;
                const p=place(s<0?{...c,s:e.len+s}:{kind:c.kind,e:out,s,lane:lane.idx,
                  off:lane.off,prev:e,prevOff:c.off,next:after});
                if(vehicleFootprintsOverlap(c.kind,p,q.kind,q.p,.03)){clear=false;break;}
              }
              if(clear)continue;
            }
            room=Math.min(room,Math.max(0,along-gapFor(c.kind,'bus')));c.waitReason='queue';
          }
        }
        // Brake for a person occupying the actual lane rather than the old
        // fixed crossroads. People already crossing are allowed to clear.
        if(!pose.underground&&R&&R.nearPeds){
          const p=place(c);
          for(const q of R.nearPeds(p.x+e.dx*.35,p.y+e.dy*.35,.7)){
            if(q.state==='inside'||q.gone||q.boarding)continue;
            const dx=q.x-p.x,dy=q.y-p.y,along=dx*e.dx+dy*e.dy,cross=Math.abs(-dx*e.dy+dy*e.dx);
            if(along>0&&along<.65&&cross<.18){room=Math.min(room,Math.max(0,along-.23));c.waitReason='crossing';}
          }
        }
        if(beforeLine&&room>lineRoom&&lineRoom<c.v*step&&tramMergeBusy(c,R,remain,t)){
          room=lineRoom;c.waitReason='tram';
          // Replan once at the line. The next update validates the
          // alternative against the signal and junction reservations.
          // On the Pirotska feeder the queue can pin a following
          // tram behind a car waiting for the westbound track.
          const feeder=c.stuck>=4&&e.sourceWayId==='672971956'&&c.next?.sourceWayId==='288281160'&&
            R.networkTrams.some(tram=>tram.source==='sim'&&tram.clearanceBlocked&&tram.yieldingTo&&
              (tram.yieldingTo===c.id||byEdge.get(e)?.some(q=>q.id===tram.yieldingTo&&q.s<c.s)));
          if(c.stuck>=4&&(c.next?.sourceWayId==='362916615'||feeder)&&
             !c.junctions?.has(junctionId(e.b))&&c.railRetryEdge!==e){
            c.railRetryEdge=e;
            const alt=c.goal&&planCarRoute(c,c.next);
            if(!alt?.length||!adoptRailDetour(c,alt[0],alt))divertFromRail(c);
          }
        }
        if(beforeLine&&room>lineRoom&&lineRoom<c.v*step&&railCorridorBusy(c,R)){
          room=lineRoom;c.waitReason='tram';
          // Reconsider an occupied strip before committing to the
          // junction. Let the next step validate the revised turn.
          if(c.stuck>=4&&remain>=body*1.25)divertFromRail(c);
        }
        const curveRoom=railCurveRoom(c,R,midRailRoom(c,R,room));
        if(curveRoom<room){room=curveRoom;c.waitReason='tram';}
        if(INTERLOCK_LOCAL_RESOURCE_ENABLED)room=Math.min(room,localResourceRoom(c));
        if(INTERLOCK_INITIAL_QUEUE_ENABLED)room=Math.min(room,initialQueueRoom(c));
        if(INTERLOCK_PAIRED_ROAD_ENABLED)room=Math.min(room,pairedRoadRoom(c));
        room=shortLinkRoom(c,remain,body,t,R,room,step);
        const beforeStageRoom=stageIntent?stageRoom(c,stageIntent):Infinity;
        const stageBinding=beforeStageRoom===0&&room>0&&follow>0&&!c.waitReason;
        if(stageIntent)room=Math.min(room,beforeStageRoom);
        if(e.sourceWayId==='22893217')room=simeonRoom(c,remain,body,room);
        for(let i=0,box=e.crossingBox;box;box=e.extraCrossings?.[i++]){
          if(c.parking||box.node.junction&&!box.through)continue;
          const link=c.next||(e.b.out.length===1?e.b.out[0]:null);
          if(box.link?box.link!==link:!c.next&&box.offset>=0)continue;
          // Include both lane offsets and the turning body overhang.
          const reach=remain+box.offset,gap=reach-body-(box.margin??.30);
          if(gap>=-1e-6&&gap<room&&gap<=c.v*step&&!claimJunction(c,box.node,reach+body+(box.margin??.30))){
            room=Math.max(0,gap);c.waitReason='junction';
          }
        }
        // A left turn from Botev enters the short median on the
        // opposite phase. Its stopping point is on the TM51 bend.
        // Look through the downstream red and the restart from rest.
        if(beforeLine&&!stop&&room>lineRoom&&lineRoom<=c.v*step&&
           e.sourceWayId==='300226733'&&c.next?.sourceWayId==='1198097540'&&
           R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
          const link=c.next,progress=signalProgress(link.b.signal,link.dx,link.dy,t);
          const seconds=(progress<.4?0:(1-progress)*SIGNAL_CYCLE)+(link.len+body)/c.v+.4;
          const strip={x:(link.a.x+link.b.x)/2,y:(link.a.y+link.b.y)/2,
            ang:Math.atan2(link.dy,link.dx),halfLength:link.len/2+body,halfWidth:.35,pad:.02};
          if(tramSweepsStrip(R,strip,seconds,'crossing')){
            room=lineRoom;c.waitReason='tram';
          }
        }
        if(beforeLine&&!stop&&room>lineRoom&&lineRoom<=c.v*step&&e.sourceWayId==='672354313'&&
           R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
          const strip={x:e.b.x,y:e.b.y,ang:Math.atan2(e.dy,e.dx),halfLength:body+.55,halfWidth:.35,pad:.06};
          if(tramSweepsStrip(R,strip,(remain+body+.55)/c.v+.4,'crossing',c.id,true)){
            room=lineRoom;c.waitReason='tram';
          }
        }
        if(beforeLine&&!stop&&!give&&room>lineRoom&&lineRoom<=c.v*step&&terminalRailBusy(c,R,remain,body)){
          room=lineRoom;c.waitReason='tram';
        }
        // Queuing vehicles stop before the line without reserving the box.
        if(beforeLine&&c.next&&(e.b.junction||c.next===e.twin)&&!e.round&&!stop&&!give&&room>lineRoom&&
           !(c.junctions?.has(junctionId(e.b))&&(terminalSignalTurn(e,c.next)||splitRailEntry(e,c.next)))&&
           lineRoom<=c.v*step&&(unreserved||yieldAtTerminal(c,t)||blockedTrailerMerge(c,byEdge)||!downstreamSpace(e.b,c.next.dx,c.next.dy,body+.22,c)||
           !downstreamJunctionSpace(c,e.b,c.next.dx,c.next.dy,body+.22,R)||
           (trailerMerge(c)&&!reserveTrailerMerge(c,remain,body,R))||
           (dondukovNorth(e,c.next)&&!reserveDondukovNorth(c,remain,body,t,R))||
           (pirotskaApproach(e,c.next)&&!reserveSpur(c,remain,body,t,R))||
           !reserveVehicleCrossing(c,e.b,remain,body,R))){
          if(trailerMerge(c))releaseJunction(c,junctionId(c.next.b));
          if(dondukovNorth(e,c.next)){
            const second=c.next.b.out.find(q=>q.sourceWayId==='22893221');
            if(second)releaseJunction(c,junctionId(second.b));
          }
          if(pirotskaApproach(e,c.next)){
            const link=c.next.sourceWayId==='1041804302'?c.next.b.out[0]:c.next;
            if(link?.b.out.length===1)releaseJunction(c,junctionId(link.b.out[0].b));
          }
          room=Math.min(room,lineRoom);
          c.waitReason='junction';
        }
        if(c.waitReason==='junction'&&!e.b.signal&&!e.round){
          if(c.waitNode!==e.b){c.waitNode=e.b;c.waitSince=clock;}
        }else c.waitNode=null;
        if(room<Infinity&&!c.waitReason)c.waitReason=stageBinding&&stageIntent.status==='staged'?'road-stage':'queue';
        // Stop on the straight portion, leaving enough room to choose
        // a turn after a disconnected segment is restored.
        const terminalRoom=!c.next&&!boardEdge(e.b)?Math.max(0,remain-Math.max(body+.025,MAX_TURN_SPAN)):Infinity;
        if(terminalRoom<room){room=terminalRoom;c.waitReason='disconnected';}
        if(c.parking?.phase==='entering')room=Math.min(room,Math.max(0,c.parking.bay.center-c.s));
        // A mini-roundabout can turn almost ninety degrees in less
        // than one car length. Ease down before the first short arc.
        const miniLimit=e.round&&e.len<.30 ? .18 :
          c.next?.round&&c.next.len<.30 ? Math.sqrt(.18*.18+Math.max(0,remain-.22)*1.8) : Infinity;
        const turnLimit=shortTurnLimit(c,remain);
        const cruise=roadSpeed(e,c.v),nextSpeed=c.next?roadSpeed(c.next,c.v):c.v;
        const limit=Math.min(cruise,Math.sqrt(nextSpeed*nextSpeed+2*FOLLOW_BRAKE*remain));
        if(INTERLOCK_LOCAL_RESOURCE_ENABLED)room=Math.min(room,localResourceRoom(c));
        if(INTERLOCK_INITIAL_QUEUE_ENABLED)room=Math.min(room,initialQueueRoom(c));
        if(INTERLOCK_PAIRED_ROAD_ENABLED)room=Math.min(room,pairedRoadRoom(c));
        const remainingStage=stageIntent?stageRoom(c,stageIntent):Infinity;
        if(Number.isFinite(remainingStage))room=Math.min(room,remainingStage);
        const target=Math.min(c.parking?.phase==='entering'?.34:Infinity,limit,miniLimit,turnLimit,follow,Math.sqrt(Math.max(0,room)*1.8));
        c.braking=target+1e-4<(c.speed||0);
        c.speed+=(target-(c.speed||0))*Math.min(1,step*(target<c.speed?8:3));
        c.speed=Math.min(c.speed,turnLimit,cruise);
        // On very short links the next turn can already be underway
        // when nextEdge is called. Stop this step at the midpoint,
        // where the pose is independent of the next steering choice.
        const transfer=c.next ? remain+c.next.len*.5 : Infinity;
        let advance=Math.max(0,Math.min(room,c.speed*step,transfer));
        // The car stop line can sit inside a reserved coach taper.
        if(advance>0&&railTurns.size&&!pose.underground){
          const dim=VehicleGeometry.size(c.kind);
          for(const id of railTurns){
            const claim=activeJunction(id);
            if(claim?.actor===c||!claim?.movement?.strips||Math.abs(claim.node.x-pose.x)>2||Math.abs(claim.node.y-pose.y)>2)continue;
            const shape={halfLength:dim.l,halfWidth:dim.w,pad:0};
            const hits=q=>claim.movement.strips.some((p,i)=>p?boxesOverlap(p,p,q,shape):segmentHitsBox(claim.movement.segments[i],q,shape,claim.movement.radius));
            if(!hits(pose)&&hits(place({...c,s:Math.min(e.len,c.s+advance)}))){
              advance=0;c.waitReason='junction';c.braking=true;break;
            }
          }
        }
        if(advance>0&&!pose.underground&&pedestrianClaimBlocksVehicle(c,c.kind,pose,advance)){
          advance=0;c.waitReason='crossing';c.braking=true;
        }
        // A turning coach may still sweep across the approach before the
        // nominal stop line. Yield to its actual rear until it clears.
        if(advance>0&&beforeLine&&remain<body+.55&&e.b.junction){
          const leader=activeJunction(junctionId(e.b))?.actor;
          if(leader?.r?.pts&&!leader.retired){
            const projected=place({...c,s:c.s+advance});
            if(vehicleFootprintsOverlap(c.kind,projected,leader.kind,placeBus(leader),.025)){
              advance=0;c.waitReason='junction';c.braking=true;
            }
          }
        }
        // A short curved link can put the tail of a stopped car
        // beside its follower two segments back. Check the same
        // swept rear as on the immediate turn for this single exit.
        const bend=c.next?.one&&c.next.lanes===2&&c.next.len<.40&&!c.next.b.junction&&!c.next.b.signal&&
          c.next.b.out.length===1&&c.next.b.out[0];
        if(advance>0&&c.next&&(rearBlocksTurn(c,pose,advance,byEdge.get(e))||
            remain<1.1&&rearBlocksTurn(c,pose,advance,byEdge.get(c.next)||[])||
            bend?.one&&bend.lanes===2&&remain+c.next.len<1.1&&c.next.dx*bend.dx+c.next.dy*bend.dy<.98&&
              rearBlocksTurn(c,pose,advance,byEdge.get(bend)||[]))){
          advance=0;c.waitReason='queue';c.braking=true;
        }
        // The rear cab swings back towards the queue on these bends.
        // Leave lateral clearance before the tram starts to straighten.
        const cabMargin=e.sourceWayId==='856362907' ? .15 : e.sourceWayId==='658247782' ? .10 : .06;
        const trainSafe=tramClearance(c.kind,pose,advance,R,d=>carStepPose(c,d),cabMargin,e.sourceWayId==='672182803',c,step);
        if(trainSafe<advance){advance=trainSafe;c.waitReason='tram';c.braking=true;}
        else if(c.tramObstruction)c.tramObstruction=null;
        const roadSafe=occupiedRoadClearance(c.kind,pose,advance,d=>carStepPose(c,d),c);
        if(roadSafe<advance){advance=roadSafe;c.braking=true;}
        if(turningCoaches.size&&advance>0&&inCoachTurn(c,c.kind,place({...c,s:Math.min(e.len,c.s+advance)}))){
          advance=0;c.waitReason='junction';c.braking=true;
        }
        // A lane offset at a clipped board edge can put the center just
        // outside the board. Retire from the last legal pose before that
        // happens; the existing fade keeps the transition continuous.
        if(!c.next&&boardEdge(e.b)){
          const projected=place({...c,s:Math.min(e.len,c.s+advance)});
          if(projected.x<0||projected.y<0||projected.x>GRID||projected.y>GRID){retireCar(c,'boundaryExit');continue;}
        }
        // Publish only after every downstream and movement check passes.
        if(c.pendingTerminalGap){
          if(advance>lineRoom&&c.junctions?.has(junctionId(e.b)))railGaps.set(c,c.pendingTerminalGap);
          c.pendingTerminalGap=null;
        }
        if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadOfferAmount(c,advance);
        if(INTERLOCK_PAIRED_ROAD_ENABLED&&pairedRoad?.actor===c&&pairedRoad.status==='receiver'){
          if(advance!==0||!pairedReceiverCurrent(pairedRoad,c))throw Error('controlled paired stationary receiver advance invalid');
        }
        c.s+=advance;
        const moved=c.parking||c.change?place(c):null;
        if(c.change&&c.s>=c.change.end){
          c.lane=c.change.lane;c.off=c.change.off;c.change=null;
          c.turn=c.next?Math.sign(e.dx*c.next.dy-e.dy*c.next.dx):0;
          c.blink=0;c.mergeAfter=clock+2;networkStats.laneChanges++;
        }
        const actual=moved?Math.hypot(moved.x-pose.x,moved.y-pose.y):advance;
        if(advance>0&&(!c.next||c.s<e.len-1e-7))rollCar(c,pose,moved||place(c));
        c.progressSpeed=step>0?actual/step:0;
        c.distance=(c.distance||0)+actual;
        sampleSegment(c,step,advance);
        networkStats.travelTiles+=actual;
        if(!c.parking&&c.waitReason&&c.v>0)networkStats.delaySeconds+=Math.max(0,step-advance/c.v);
        if(c.parking?.phase==='entering'&&c.s>=c.parking.bay.center-1e-7){
          c.parking.phase='parked';c.parking.until=clock+(c.kind==='van'?10:4)+hashUnit(c.seed)*5;
          c.speed=0;c.stuck=0;c.braking=false;c.blink=0;
          parkingStats.arrivals++;
          continue;
        }
        if(c.parking?.phase==='leaving'&&c.s>=c.parking.bay.exit){
          releaseParking(c);
          parkingStats.departures++;
        }
        c.stuck=stoppedProgress(advance,step)?(c.stuck||0)+step:0;
        if(!c.stuck)c.stallReported=false;
        if(terminalRoom<=advance+1e-7){
          // A road edit can seal an entire downstream chain. Keep
          // the vehicle indexed on intact pavement until the network
          // changes. Reconciliation then tries through and return turns.
          c.mapHold={pose:place(c),blocked:e};
          c.speed=c.progressSpeed=0;c.braking=true;c.waitReason='disconnected';
          recordRecovery(c,'disconnected','waiting',e);
          continue;
        }
        if(c.s>=e.len-1e-7){
          if(itineraries.get(c)?.node===e.b)finishTrip(c,'arrived');
          if(!c.next){
            c.s=e.len;
            // Interior dead ends stop short at terminalRoom above.
            if(boardEdge(e.b))retireCar(c,'boundaryExit');
            continue;
          }
          const q=byEdge.get(e);q.splice(q.indexOf(c),1);
          c.prev=e;c.prevOff=c.off;
          if(c.routeEdges&&c.routeEdges[0]===c.next)c.routeEdges.shift();else c.routeEdges=null;
          c.e=c.next;
          if(!c.e.round)c.roundExit=null;
          c.s=Math.max(0,Math.min(c.s-e.len,c.e.len));
          const lane=laneOffset(c.e,c.lane,c.kind);c.off=lane.off;c.lane=lane.idx;
          c.chosen=false;c.next=null;c.turn=0;c.reviewedExit=false;
          // Count the remainder on the receiving edge with its new offset.
          if(advance>0)rollCar(c,pose,place(c));
          if(!byEdge.has(c.e))byEdge.set(c.e,[]);byEdge.get(c.e).push(c);
        }else if(c.stuck>=2*SIGNAL_CYCLE&&(
          c.waitReason==='junction'&&(trailerMerge(c)||vladayskaTurn(e,c.next))||
          c.waitReason==='tram'&&vladayskaTurn(e,c.next))){
          // Still behind the first line after two missed cycles. Only
          // change intent here. The next update checks the new crossing.
          tryDetour(c,byEdge);
        }else if(c.stuck>=SIGNAL_CYCLE&&e.sourceWayId==='280990334'&&c.next?.sourceWayId==='544150315'&&
                 !c.parking&&!c.change&&!c.junctions?.size&&clock>=(c.nextDetourAt||0)&&
                 (c.waitReason==='tram'&&(c.stuck>=2*SIGNAL_CYCLE||c.goal&&queuedServiceBehind(c))||
                  c.waitReason==='junction'&&c.stuck>=2*SIGNAL_CYCLE)){
          // Trams can fill the short left-turn link through successive
          // greens. Give queued transit priority after one cycle, then
          // let any driver replan. Never carry a claim into the new path.
          const alt=c.goal&&planCarRoute(c,c.next);
          if(alt?.length)adoptRailDetour(c,alt[0],alt);
          else if(c.stuck>=2*SIGNAL_CYCLE&&!itineraries.has(c))tryDetour(c,byEdge);
          c.nextDetourAt=clock+SIGNAL_CYCLE;
        }else if(c.stuck>4&&c.waitReason==='queue'){
          // The short Evlogi exit backs up until the downstream green.
          // Give the left turn a full cycle before abandoning its route.
          if(e.sourceWayId==='769446293'&&c.next?.sourceWayId==='20275109'&&c.stuck<SIGNAL_CYCLE)continue;
          tryDetour(c,byEdge);
        }else if(c.tramObstruction?.seconds>=12&&c.waitReason==='tram'){
          const held=c.tramObstruction;
          if(!held.tried){
            held.tried=true;
            if(!tryDetour(c,byEdge))recordRecovery(c,'tramBlocked','waiting',c.e);
          }
          // Allow a full opposing phase and clearance before the
          // stationary fallback. An assigned trip keeps its own deadline.
          if(!held.managed&&held.seconds>=2*SIGNAL_CYCLE&&!itineraries.has(c)){
            if(INTERLOCK_FAN_TRAVEL_ENABLED&&pairedRoad?.status==='fan'&&pairedRoad.actor===c)throw Error('controlled fan native retirement boundary');
            retireCar(c,'tramBlocked',pose,c.e);
          }
        }else if(c.stuck>=2*SIGNAL_CYCLE&&(c.waitReason==='junction'||c.waitReason==='tram')){
          reviewJunctionWait(c,byEdge);
        }else if(c.stuck>35&&!c.waitReason){
          // An unexplained stop on an intact lane cannot create a
          // vacancy. Keep the same identity and retry legal exits.
          c.waitReason='stalled';
          if(!tryDetour(c,byEdge)&&!c.stallReported){
            recordRecovery(c,'stalled','waiting',c.next);c.stallReported=true;
          }
        }
      }
      /* Cars have now advanced together in front-to-back order. Refresh the
         shared pose buckets before buses query them, then update bus entries
         incrementally so following buses see the leader's current pose. */
      indexVehicles();
      if(INTERLOCK_NATIVE_OFFERS_ENABLED)nativeRoadOfferFinish();
      if(INTERLOCK_PAIRED_ROAD_ENABLED){
        if(pairedRoad?.status==='composite'){
          const x=pairedRoad,t=x.composite,c=x.actor,p=t.offer.proof;
          if(!pairedCompositeValid(x))throw Error('controlled paired composite post-step invalid');
          if(c.distance<t.lastDistance)throw Error('controlled paired composite measured reversal');
          if(c.e!==t.lastEdge){
            const from=p.route.indexOf(t.lastEdge),to=p.route.indexOf(c.e);
            if(to!==from+1||c.distance<=t.lastDistance||t.transitions.length>=2)
              throw Error('controlled paired composite transition invalid');
            t.transitions.push(Object.freeze({from:t.lastEdge.stableId,to:c.e.stableId,distance:c.distance,clock}));
            t.lastEdge=c.e;
          }
          if(c.e===p.route[1]&&c.chosen&&c.next===p.route[2])t.selectedSecond=true;
          t.lastDistance=c.distance;
          for(const [id,held] of junctionOwners){
            if(held.actor!==c||!p.moves.some(m=>m.node===id)||!Number.isFinite(held.clearAt))
              throw Error('controlled paired unexpected composite owner');
            const prior=t.claims.get(id);
            if(prior?.releasedAt!==null&&prior)throw Error('controlled paired composite reclaimed node');
            if(prior&&prior.clearAt!==held.clearAt)throw Error('controlled paired composite owner threshold changed');
            if(!prior)t.claims.set(id,{id,clearAt:held.clearAt,firstObservedDistance:c.distance,releasedAt:null});
          }
          for(const [id,claim] of t.claims)if(claim.releasedAt===null&&!junctionOwners.has(id)){
            if(c.distance<claim.clearAt-1e-8)throw Error('controlled paired composite premature owner release');
            claim.releasedAt=c.distance;
          }
        }
        if(INTERLOCK_FAN_TRAVEL_ENABLED&&pairedRoad?.status==='fan')pairedFanTravelPost(pairedRoad);
        pairedReceiverPost();
      }
      if(INTERLOCK_LOCAL_RESOURCE_ENABLED)localResourceRoadPost();
      if(INTERLOCK_INITIAL_QUEUE_ENABLED)initialQueuePost();
      skewQueue.length=0;
      updateBuses(step,R);
      recordPoseDiagnostics(R?.networkTrams,total);
      if(measure)SofiaPerf.recordTrafficStep(performance.now()-started);
      elapsed+=step;
    }
    liveSweepT0=0;liveSweepT1=1;
    indexVehicles();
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
  function busRuns(raw,includeCrossings=false){
    const result=[];
    for(const pts of StreetGeometry.runs(raw,GRID)){
      let cur=[];
      function finish(){
        // A complete board crossing can be short near the boundary. Keep
        // served crossings, but never join fragments across rejected roads.
        const edge=([x,y])=>Math.min(x,y,GRID-x,GRID-y)<1e-6;
        if(cur.length>1&&(polyLen(cur)>=6||
          (includeCrossings&&edge(cur[0])&&edge(cur.at(-1)))))result.push(cur);
        cur=[];
      }
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<1e-6)continue;
        const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len,n=Math.ceil(len/.15);
        for(let k=0;k<n;k++){
          const x=a[0]+dx*len*(k+.5)/n,y=a[1]+dy*len*(k+.5)/n;
          const valid=[...StreetGeometry.nearby(x-.12,y-.12,x+.12,y+.12)].some(s=>StreetGeometry.motorRoad(s.r)&&StreetGeometry.distance(s,x,y)<Math.min(.22,s.w/2)&&((s.r.o||s.r.r)?s.dx*dx+s.dy*dy>.35:Math.abs(s.dx*dx+s.dy*dy)>.35));
          const ang=Math.atan2(dy,dx);
          const fits=[0,.5,1].every(f=>roadClear('bus',a[0]+dx*len*(k+f)/n,a[1]+dy*len*(k+f)/n,ang));
          if(!valid||!fits){finish();continue;}
          const p=[a[0]+dx*len*k/n,a[1]+dy*len*k/n],q=[a[0]+dx*len*(k+1)/n,a[1]+dy*len*(k+1)/n];
          if(!cur.length)cur.push(p);cur.push(q);
        }
      }
      finish();
    }
    return result;
  }
  function legalBusConnector(a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),ux=dx/(len||1),uy=dy/(len||1),ang=Math.atan2(uy,ux);
    if(len>.65)return null;
    if(len<1e-6){
      // The endpoint is already shared; there is no connector direction to
      // validate. Use the adjacent mapped street tangent for the bus footprint
      // check instead of the undefined zero-vector heading.
      const touching=[...StreetGeometry.nearby(a[0]-.13,a[1]-.13,a[0]+.13,a[1]+.13)]
        .filter(s=>StreetGeometry.motorRoad(s.r)&&StreetGeometry.distance(s,a[0],a[1])<Math.min(.22,s.w/2));
      const valid=touching.some(s=>{
        const hx=s.dx,hy=s.dy,h=Math.hypot(hx,hy)||1,tx=hx/h,ty=hy/h;
        const forward=tx*s.dx+ty*s.dy;
        return ((s.r.o||s.r.r)?forward>.35:Math.abs(forward)>.35)&&roadClear('bus',a[0],a[1],Math.atan2(ty,tx));
      });
      return valid?[[a[0],a[1]]]:null;
    }
    const n=Math.max(1,Math.ceil(len/.06)),pts=[];
    for(let i=0;i<=n;i++){
      const f=i/n,x=a[0]+dx*f,y=a[1]+dy*f;
      if(!roadClear('bus',x,y,ang))return null;
      if(i<n){
        const valid=[...StreetGeometry.nearby(x-.13,y-.13,x+.13,y+.13)].some(s=>StreetGeometry.motorRoad(s.r)&&StreetGeometry.distance(s,x,y)<Math.min(.22,s.w/2)&&((s.r.o||s.r.r)?s.dx*ux+s.dy*uy>.35:Math.abs(s.dx*ux+s.dy*uy)>.35));
        if(!valid)return null;
      }
      pts.push([x,y]);
    }
    return pts;
  }
  function linkedBusPath(base,start,end,id){
    const lead=legalBusConnector(start,base.pts[0]),tail=legalBusConnector(base.pts.at(-1),end);
    if(!lead||!tail)return null;
    const pts=[...lead.slice(0,-1),...base.pts,...tail.slice(1)];
    const compact=pts.filter((p,i)=>!i||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>1e-5);
    if(compact.length<2)return null;
    const cum=[0];for(let i=1;i<compact.length;i++)cum.push(cum[i-1]+Math.hypot(compact[i][0]-compact[i-1][0],compact[i][1]-compact[i-1][1]));
    const leadLength=polyLen(lead),stops=base.stops.map(st=>({...st,s:leadLength+st.s}));
    const lights=base.lights.map(light=>({...light,s:leadLength+light.s}));
    return {id,num:base.num,kind:base.kind,pts:compact,len:cum.at(-1),cum,stops,lights,linkedRoute:base};
  }
  function vehicleFootprintsOverlap(...args){
    return VehicleGeometry.vehicleFootprintsOverlap(...args);
  }

  // The two western N4 fragments meet nose to nose on Oborishte.
  // Complete the turn on the mapped Dunav / Moskovska / 11 August
  // one-way circuit. Only the simulation's linked copies gain length.
  // Keep the original runs, source IDs, schedules and platforms intact.
  function oborishteCircuit(inbound,outbound){
    if(inbound.num!=='N4'||inbound.kind!=='bus')return;
    const tip=inbound.pts.at(-1),node=nodes.get(key(tip));
    if(node?.x!==66.22||node.y!==35.96||node.signal||
       outbound.pts[0][0]!==node.x||outbound.pts[0][1]!==node.y)return;
    const lead=node.incoming.find(e=>e.sourceWayId==='1223449811'&&allowed(e,'bus'));
    const from=lead?.a.incoming.find(e=>e.sourceWayId===lead.sourceWayId&&e!==lead.twin);
    if(!from||!lead.twin||!from.twin||![from,lead,lead.twin,from.twin].every(e=>
       allowed(e,'bus')&&!StreetGeometry.underground(e.road)&&StreetGeometry.width(e.road)>=.47)||
       !legalTurn(from,lead,'bus')||!legalTurn(lead.twin,from.twin,'bus'))return;
    // Restrict the fit to the measured directed edges. A missing edge,
    // blocked way, changed turn or grade must invalidate the entire loop.
    const ways=[1223449813,1223449813,1223449813,1223449813,1223449814,
      15067490,15067490,690346025,15362123,1223449815,1223449815,1223449815,
      1223449813,1223449813,1223449813,1223449813];
    const loop=[tip],lengths=[0];
    let prev=lead;
    for(const id of ways){
      const e=prev.b.out.find(e=>e.sourceWayId===String(id)&&e!==prev.twin&&legalTurn(prev,e,'bus'));
      if(!e||e.round||e.b.signal||StreetGeometry.underground(e.road)||
         StreetGeometry.width(e.road)<.47||prev.dx*e.dx+prev.dy*e.dy<-.55)return;
      loop.push([e.b.x,e.b.y]);
      lengths.push(lengths.at(-1)+e.len);
      prev=e;
    }
    if(prev.b!==node||!legalTurn(prev,lead.twin,'bus'))return;
    const span=lengths.at(-1);
    const corner=[from.a.x,from.a.y],bend=[lead.a.x,lead.a.y];
    const approach=Math.hypot(corner[0]-tip[0],corner[1]-tip[1]);
    // The source relation skips the intermediate bend on 15 November.
    // Follow the road for those two edges and rejoin the source tangent
    // after the wheelbase clears the corner. No platform lies on this fit.
    const reach=approach+.58;
    if(inbound.stops.some(q=>inbound.len-q.s<reach+1)||outbound.stops.some(q=>q.s<reach+1))return;
    const anchor=outbound.pts.find((p,i)=>outbound.cum[i]>reach);
    if(!anchor)return;
    const points=[anchor,corner,bend,...loop,bend,corner,anchor];
    const road=lead.len+from.len,extent=road+.58;
    const at=[-extent,-road,-lead.len,...lengths,span+lead.len,span+road,span+extent];
    const unit=(p,q)=>{
      const x=q[0]-p[0],y=q[1]-p[1],l=Math.hypot(x,y);
      return [x/l,y/l];
    };
    const directions=points.slice(1).map((q,i)=>unit(points[i],q));
    const passing=VehicleGeometry.size('bus').w+.012;
    // Rounded tangent trims in tiles. The two-way lead needs a full
    // passing lane. The three sharp one-way turns can use the full road.
    const trim=[0,.33,.30,.34,.34,.34,.31,.24,.1,.20,.4,.42,.2,.2,.4,.24,.31,.34,.34,.34,.30,.33,0];
    if(at.some((d,i)=>i&&d-at[i-1]<trim[i]+trim[i-1]))return;
    const profile=[[-extent,passing],[-road-.4,.115],[-road-.2,.118],
      [-road,.119],[-road+.26,.114],[at[2],.113],[lengths[4],.113],
      [lengths[5],.09],[lengths[6],.018],[lengths[11],.018],[lengths[12],.107],
      [lengths[13],.113],[span,.113],[span-at[2],.115],[span+road-.26,.119],
      [span+road,.127],[span+road+.2,.132],[span+road+.4,.100],[span+extent,passing]];
    function pose(s){
      if(s<0)s*=extent/reach;
      if(s>span)s=span+(s-span)*extent/reach;
      let i=1,j=1;
      while(i<points.length-2&&s>at[i]+trim[i])i++;
      while(j<profile.length-1&&s>profile[j][0])j++;
      const [d,offset]=profile[j-1],[end,target]=profile[j];
      const off=offset+(target-offset)*(s-d)/(end-d);
      const [x,y]=points[i],w=trim[i],u=s-at[i];
      const a=directions[i-1],b=directions[i];
      const t=Math.max(0,Math.min(1,.5+u/(2*w))),v=1-t;
      const [ux,uy]=unit([0,0],[a[0]*v+b[0]*t,a[1]*v+b[1]*t]);
      const extra=u-w*(t-v);
      return {x:x+w*(b[0]*t*t-a[0]*v*v)+ux*extra-uy*off,
        y:y+w*(b[1]*t*t-a[1]*v*v)+uy*extra+ux*off,ux,uy,ang:Math.atan2(uy,ux)};
    }
    // Both mapped directions must be tangent to the new lane at its
    // extremities. A future source edit can change one without the other.
    const ab=inbound.returnPath,ba=outbound.returnPath;
    for(const [r,s,d] of [[inbound,inbound.len-reach,-reach],[ba,ba.len-reach,-reach],
      [outbound,reach,span+reach],[ab,reach,span+reach]]){
      const p=pose(d),q=placeBus({kind:'bus',r:{...r},s});
      if(q.underground||Math.hypot(p.x-q.x,p.y-q.y)>1e-6||p.ux*q.ux+p.uy*q.uy<.999999)return;
    }
    // Test the actual turning coach rather than the sharp node chords.
    // Reject a fit that would require custom pavement or a discontinuity.
    let last;
    for(let i=0,count=Math.ceil((span+2*reach)/.02);i<=count;i++){
      const p=pose((span+2*reach)*i/count-reach);
      if(!VehicleGeometry.roadClear('bus',p.x,p.y,p.ang)||last&&
        (Math.hypot(p.x-last.x,p.y-last.y)>.04||p.ux*last.ux+p.uy*last.uy<.99))return;
      last=p;
    }
    const before=ba.len;
    ab.pts=[...loop,...ab.pts.slice(1)];
    ab.cum=[...lengths,...ab.cum.slice(1).map(s=>s+span)];
    ab.len+=span;
    for(const q of [...ab.stops,...ab.lights])q.s+=span;
    ba.pts.push(...loop.slice(1));
    ba.cum.push(...lengths.slice(1).map(s=>before+s));
    ba.len+=span;
    for(const [a,b,start] of [[inbound,ab,0],[ba,outbound,span]]){
      a.throughReturn=true;
      a.exitAngle=b.entryAngle=pose(start).ang;
      a.inferredCircuit={pose,origin:a.len-start,span,reach,ways};
      b.inferredCircuit={pose,origin:-start,span,reach,ways};
    }
  }
  // A clipped relation ending at a signal cannot turn around in the
  // intersection. Seek a short directed circuit back to the same approach.
  function terminalCircuit(path,back){
    const end=path.pts.at(-1),node=nodes.get(key(end));
    if(path.stops.some(st=>path.len-st.s<=.32)||!node?.signal||Math.hypot(node.x-end[0],node.y-end[1])>1e-5)return;
    const prev=path.pts.at(-2),dx=node.x-prev[0],dy=node.y-prev[1],len=Math.hypot(dx,dy);
    const incoming=node.incoming.find(e=>allowed(e,'bus')&&e.dx*dx+e.dy*dy>.99*len);
    const exit=incoming?.twin;
    if(!exit||!allowed(exit,'bus'))return;
    const open=[{node,edge:incoming,edges:[],length:0}],seen=new Set();
    for(let i=0;open.length&&i<128;i++){
      const state=open.shift();
      for(const edge of state.node.out){
        if(edge.round||seen.has(edge)||state.length+edge.len>10||
           !legalTurn(state.edge,edge,'bus')||state.edge.dx*edge.dx+state.edge.dy*edge.dy<-.6)continue;
        seen.add(edge);
        const edges=[...state.edges,edge];
        if(edge.b!==node){
          open.push({node:edge.b,edge,edges,length:state.length+edge.len});
          continue;
        }
        if(!legalTurn(edge,exit,'bus')||edge.dx*exit.dx+edge.dy*exit.dy<-.6)continue;
        const pts=[end,...edges.map(e=>[e.b.x,e.b.y])];
        const full=[...pts,...back.pts.slice(1)],runs=busRuns(full);
        if(runs.length!==1||Math.abs(polyLen(runs[0])-polyLen(full))>1e-5)continue;
        const lights=[],cum=[0];
        for(const e of edges){
          cum.push(cum.at(-1)+e.len);
          if(e.b.signal)lights.push({s:cum.at(-1),dx:e.dx,dy:e.dy,sig:e.b.signal});
        }
        const offset=cum.at(-1);
        path.exitAngle=back.entryAngle=Math.atan2(dy,dx);
        back.turnAngles=edges.map((e,i)=>{
          const next=edges[i+1]||exit;
          return Math.atan2(e.dy+next.dy,e.dx+next.dx);
        });
        back.pts=full;
        back.cum=[...cum,...back.cum.slice(1).map(s=>s+offset)];
        back.len+=offset;
        back.stops=back.stops.map(st=>({...st,s:st.s+offset}));
        back.lights=[...lights,...back.lights.map(l=>({...l,s:l.s+offset}))];
        path.lights.push({s:path.len,dx:dx/len,dy:dy/len,sig:node.signal});
        path.throughReturn=true;
        return;
      }
    }
  }
  function legalReverseRun(path){
    const reverse=path.pts.slice().reverse(),runs=busRuns(reverse);
    if(runs.length!==1||runs[0].length<2)return null;
    const pts=runs[0],len=polyLen(pts);if(len<6||Math.hypot(pts[0][0]-path.pts.at(-1)[0],pts[0][1]-path.pts.at(-1)[1])>.03||Math.hypot(pts.at(-1)[0]-path.pts[0][0],pts.at(-1)[1]-path.pts[0][1])>.03)return null;
    const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
    const stops=path.stops.map(st=>({s:Math.max(0,len-st.s),x:st.x,y:st.y,n:st.n??null,inferred:true})).reverse();
    const lights=[];
    for(const sig of signals){
      let at=0,best={d:Infinity,s:0,dx:1,dy:0};
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<1e-6)continue;
        const dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,t=Math.max(0,Math.min(l,(sig.x-a[0])*dx+(sig.y-a[1])*dy)),d=Math.hypot(sig.x-a[0]-t*dx,sig.y-a[1]-t*dy);
        if(d<best.d)best={d,s:at+t,dx,dy};at+=l;
      }
      if(best.d<.4&&best.s>.25&&best.s<len-.25)lights.push({...best,sig});
    }
    return {id:`${path.id}:reverse`,num:path.num,kind:path.kind,pts,len,cum,stops,lights,returnPath:path,reverseOf:path};
  }
  // A clipped service may end partway along a directed edge. Follow that
  // edge to its junction, keeping the join on the same road throughout.
  function busEdgeEndpoint(point,adjacent,leaving){
    const sign=leaving?1:-1;
    const hx=sign*(point[0]-adjacent[0]),hy=sign*(point[1]-adjacent[1]);
    let best=null,nearest=Infinity;
    for(const e of edges){
      if(!allowed(e,'bus')||e.round)continue;
      const x=point[0]-e.a.x,y=point[1]-e.a.y;
      const along=x*e.dx+y*e.dy,offset=Math.abs(x*e.dy-y*e.dx);
      if(along<0||along>e.len||offset>=Math.min(.13,nearest,StreetGeometry.width(e.road)/2))continue;
      const ax=adjacent[0]-e.a.x,ay=adjacent[1]-e.a.y;
      const previous=ax*e.dx+ay*e.dy;
      if(previous<0||previous>e.len||Math.abs(ax*e.dy-ay*e.dx)>.13||sign*(along-previous)<=0)continue;
      const node=leaving?e.b:e.a;
      const dx=sign*(node.x-point[0]),dy=sign*(node.y-point[1]),length=Math.hypot(dx,dy);
      if(length<.28||dx*e.dx+dy*e.dy<.98*length||dx*hx+dy*hy<.35*length*Math.hypot(hx,hy))continue;
      best=node;nearest=offset;
    }
    return best;
  }
  function busNetworkReturn(path){
    const from=path.pts.at(-1),to=path.pts[0];
    let start=null,goal=null,sd=.28,gd=.28;
    for(const n of nodes.values()){
      const a=Math.hypot(n.x-from[0],n.y-from[1]),b=Math.hypot(n.x-to[0],n.y-to[1]);
      if(a<sd&&legalBusConnector(from,[n.x,n.y])){start=n;sd=a;}
      if(b<gd&&legalBusConnector([n.x,n.y],to)){goal=n;gd=b;}
    }
    const partialEdge=!start||!goal;
    if(partialEdge&&path.pts.length>2){
      if(!start)start=busEdgeEndpoint(from,path.pts.at(-2),true);
      if(!goal)goal=busEdgeEndpoint(to,path.pts[1],false);
    }
    if(!start||!goal)return null;
    const dist=new Map([[start,0]]),prev=new Map(),heap=[];
    const push=(item)=>{let i=heap.length;heap.push(item);while(i){const p=(i-1)>>1;if(heap[p][0]<=item[0])break;heap[i]=heap[p];i=p;}heap[i]=item;};
    const pop=()=>{const root=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){let c=i*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c;}heap[i]=last;}return root;};
    push([Math.hypot(start.x-goal.x,start.y-goal.y),0,start]);let visited=0;
    while(heap.length&&visited++<2048){
      const [,cost,node]=pop();if(cost!==dist.get(node))continue;if(node===goal)break;
      for(const e of node.out){
        if(!allowed(e,'bus'))continue;
        const next=cost+e.len;if(next>Math.max(14,path.len*2.5))continue;
        if(next>=(dist.get(e.b)??Infinity))continue;
        dist.set(e.b,next);prev.set(e.b,e);push([next+Math.hypot(e.b.x-goal.x,e.b.y-goal.y),next,e.b]);
      }
    }
    if(!dist.has(goal))return null;
    const route=[];for(let n=goal;n!==start;){const e=prev.get(n);if(!e)return null;route.push(e);n=e.a;}route.reverse();
    const pts=[from,[start.x,start.y]];
    for(const e of route)pts.push([e.b.x,e.b.y]);
    pts.push(to);
    let compact=pts.filter((p,i)=>!i||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>1e-5);
    if(compact.length<2||polyLen(compact)>Math.max(14,path.len*2.5))return null;
    // A terminal can lie just beyond its nearest node. Avoid backtracking
    // to that node when the outgoing road admits a short direct join.
    let directDeparture=false;
    if(!partialEdge&&compact.length>3&&path.pts.length>2){
      const a=path.pts.at(-2),b=compact[1],c=compact[2];
      const dx=from[0]-a[0],dy=from[1]-a[1];
      const alignment=q=>(dx*(q[0]-from[0])+dy*(q[1]-from[1]))/
        (Math.hypot(dx,dy)*Math.hypot(q[0]-from[0],q[1]-from[1]));
      if(alignment(b)<-.95&&alignment(c)>-.6&&legalBusConnector(from,c)){
        compact.splice(1,1);
        directDeparture=true;
      }
    }
    if(partialEdge){
      const points=[path.pts.at(-2),...compact,path.pts[1]];
      for(let i=1;i<points.length-1;i++){
        const [x,y]=points[i],a=points[i-1],b=points[i+1];
        const dx=x-a[0],dy=y-a[1],vx=b[0]-x,vy=b[1]-y;
        if(dx*vx+dy*vy<-.6*Math.hypot(dx,dy)*Math.hypot(vx,vy))return null;
      }
    }
    compact=skobelevThroughLane(compact);
    for(let i=1;i<compact.length;i++){
      const a=compact[i-1],b=compact[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),ang=Math.atan2(b[1]-a[1],b[0]-a[0]),n=Math.max(1,Math.ceil(len/.08));
      for(let j=0;j<=n;j++)if(!roadClear('bus',a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n,ang))return null;
    }
    const cum=[0];for(let i=1;i<compact.length;i++)cum.push(cum[i-1]+Math.hypot(compact[i][0]-compact[i-1][0],compact[i][1]-compact[i-1][1]));
    const project=(x,y)=>{let at=0,best={d:Infinity,s:0};for(let i=1;i<compact.length;i++){const a=compact[i-1],b=compact[i],l=cum[i]-cum[i-1],dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,t=Math.max(0,Math.min(l,(x-a[0])*dx+(y-a[1])*dy)),d=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);if(d<best.d)best={d,s:at+t};at+=l;}return best;};
    const stops=path.stops.map(st=>{const q=project(st.x,st.y);return q.d<.8?{s:q.s,x:st.x,y:st.y,n:st.n??null,inferred:true}:null;}).filter(Boolean).sort((a,b)=>a.s-b.s);
    const lights=[];for(const sig of signals){const q=project(sig.x,sig.y);if(q.d<.4&&q.s>.25&&q.s<cum.at(-1)-.25){const i=cum.findIndex(s=>s>=q.s),a=compact[Math.max(0,i-1)],b=compact[Math.min(compact.length-1,i)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;lights.push({...q,dx:(b[0]-a[0])/l,dy:(b[1]-a[1])/l,sig});}}
    // A clipped relation ending at a signal is not a layover bay. Only
    // continue through a matching legal turn with no passenger stop in it.
    const clearance=VehicleGeometry.size(path.kind).l+.22;
    if(sd<1e-6&&start.signal&&route.length&&!directDeparture&&!partialEdge&&
       !path.stops.some(q=>path.len-q.s<clearance)&&!stops.some(q=>q.s<clearance)){
      const a=path.pts.at(-2),len=path.len-path.cum.at(-2);
      const dx=(from[0]-a[0])/len,dy=(from[1]-a[1])/len,out=route[0];
      if(start.signal.heads.some(h=>h.dx*dx+h.dy*dy>.8)&&
         start.incoming.some(e=>e.dx*dx+e.dy*dy>.98&&legalTurn(e,out,'bus'))){
        path.lights.push({s:path.len,dx,dy,sig:start.signal});
        path.throughReturn=true;
        path.exitAngle=Math.atan2(dy+out.dy,dx+out.dx);
      }
    }
    return {entryAngle:path.exitAngle,id:`${path.id}:network-return`,num:path.num,kind:path.kind,pts:compact,len:cum.at(-1),cum,stops,lights,returnPath:path,networkReturn:true,partialEdge,directDeparture};
  }
  // Keep existing run IDs across metadata refreshes. Fingerprint source
  // geometry and the clipped run, independent of array order and labels.
  function busRunId(route,pts){
    const key=JSON.stringify([route.p,pts]);
    let hash=2166136261;
    for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
    return route.n+':shape:'+(hash>>>0).toString(36);
  }

  // The simplified Skobelev trolleybus relation cuts across the tram
  // reservation. Follow the adjacent directed through lane, easing back
  // to the source before the next junction. Keep source IDs unchanged.
  function skobelevThroughLane(source){
    let pts=source;
    const start=pts.findIndex(([x,y])=>Math.hypot(x-4.75,y-66.42)<.001);
    if(start<0)return source;
    const through=pts.slice(start).some(([x,y])=>Math.hypot(x-6.72,y-69.03)<.001);
    const network=pts[start+1]?.[0]===5.49&&pts[start+1][1]===67.23&&
      pts[start+2]?.[0]===11.06&&pts[start+2][1]===73.21;
    if(!through&&!network)return source;
    const edge=edges.find(e=>e.sourceWayId===SKOBELEV_THROUGH&&allowed(e,'bus'));
    if(!edge)return source;
    const lane=railLane(edge,StreetGeometry.width(edge.road)/2);
    if(!lane)return source;
    // Keep the left side of the wider coach aligned with the truck
    // lane boundary. placeBus adds its own rightward passing offset.
    const centre=lane[1]+VehicleGeometry.size('bus').w-VehicleGeometry.size('semi').w;
    const target=centre-(VehicleGeometry.size('bus').w+.012);
    if(network){
      // Graph returns only have the two end nodes on this block.
      // Insert both taper endpoints so the lane stays straight between them.
      const a=pts[start+2],z=pts[start+3];
      if(!z||z[0]!==15.32||z[1]!==77.71)return source;
      const t=2.5/Math.hypot(z[0]-a[0],z[1]-a[1]);
      const lead=[edge.a.x+.5*edge.dx,edge.a.y+.5*edge.dy];
      pts=[...pts.slice(0,start+2),lead,pts[start+2],[a[0]+t*(z[0]-a[0]),a[1]+t*(z[1]-a[1])],...pts.slice(start+3)];
    }
    // On the six trolleybus relations start easing back 2.2 tiles
    // before the portal. The front corners reach the covered lane
    // while the rear is still on the surface beside TM30. A sparse
    // graph return instead follows the adjacent surface through lane.
    const taper=network?2.8:6.2,finish=edge.len+(network?2.25:4);
    const mapped=pts.slice();
    for(let i=start+1;i<pts.length;i++){
      const [x,y]=pts[i],dx=x-edge.a.x,dy=y-edge.a.y;
      const s=dx*edge.dx+dy*edge.dy;
      if(s>finish+.1)return mapped;
      if(s< -1.1)return source;
      const side=dy*edge.dx-dx*edge.dy;
      if(Math.abs(side)>.55)return source;
      const u=Math.max(0,Math.min(1,(s+1.05)/1.42,(finish-s)/taper));
      const shift=(target-side)*u*u*(3-2*u);
      mapped[i]=[x-edge.dy*shift,y+edge.dx*shift];
    }
    return source;
  }

  // Some clipped line ends double back a fraction of a tile into the
  // junction. Continue along the validated graph exit instead, keeping
  // the signal and its stop line on the approaching leg.
  function joinTerminalExit(path,back){
    const pts=path.pts,n=pts.length;
    if(!back.directDeparture||n<4||back.pts.length<3)return;
    const corner=pts[n-3],exit=back.pts[1],s=path.cum[n-3];
    if(path.len-s>.34||path.stops.some(st=>st.s>=s-.6)||
       path.lights.some(e=>e.s>=s)||back.stops.some(st=>st.s<=back.cum[1]+.6))return;
    const node=nodes.get(key(corner)),out=node?.out.find(e=>e.b.x===exit[0]&&e.b.y===exit[1]);
    const incoming=node?.incoming.find(e=>e.dx*(corner[0]-pts[n-4][0])+e.dy*(corner[1]-pts[n-4][1])>.99*(s-path.cum[n-4]));
    if(!incoming||!out?.b.signal||out.len<=VehicleGeometry.size(path.kind).l*.62||
       !legalTurn(incoming,out,'bus')||
       !legalBusConnector(corner,exit)||!legalBusConnector(exit,back.pts[2]))return;
    const light=back.lights.find(e=>e.sig===out.b.signal&&Math.abs(e.s-back.cum[1])<1e-6);
    if(!light||back.lights.some(e=>e!==light&&e.s<=back.cum[1]))return;
    const next=out.b.out.find(e=>e.b.x===back.pts[2][0]&&e.b.y===back.pts[2][1]);
    if(!next||!legalTurn(out,next,'bus'))return;
    const shift=back.cum[1];
    pts.splice(n-2,2,exit);
    if(path.relationPoints)path.relationPoints.splice(n-2,2,exit);
    path.terminalBend={s,from:Math.atan2(incoming.dy,incoming.dx),to:Math.atan2(out.dy,out.dx)};
    path.len=s+out.len;
    path.cum.splice(n-2,2,path.len);
    path.lights.push({...light,s:path.len,dx:out.dx,dy:out.dy});
    path.throughReturn=true;
    back.pts.shift();
    back.cum=back.cum.slice(1).map(d=>d-shift);
    back.len-=shift;
    back.lights=back.lights.filter(e=>e!==light);
    for(const q of [...back.stops,...back.lights])q.s-=shift;
  }

  let busScheduleKey=null;
  function scheduleBuses(R,initial=false){
    if(typeof TransitCalendar==='undefined')return;
    const live=liveRoadTransit();
    const official=officialRoadFleet();
    const key=TransitCalendar.stamp+'|'+official+'|'+live.map(v=>v.source+v.kind+':'+v.num+':'+v.replacementId).join('|');
    if(!initial&&key===busScheduleKey)return;
    busScheduleKey=key;
    // Through coaches with neither a local stop nor a timetable have no
    // evidence for simulated departures. Keep their routes for live matches.
    const eligible=TransitCalendar.stamp<0?buses:buses.filter(b=>
      b.r.stops.length||TransitCalendar.count(b.kind,b.num)!==null);
    const wanted=official?new Set():TransitCalendar.allocate(eligible,live,b=>b.kind,b=>b.num,b=>b.slot);
    const withdrawn=new Set();
    for(const b of buses){
      if(!initial&&!b.finishing&&!wanted.has(b))withdrawn.add(b.id);
      b.finishing=!wanted.has(b);
      if(initial&&b.finishing){b.retired=true;b.dispatchWait=0;}
    }
    // Already boarding riders own their doorway. Release walkers and
    // platform queues so they can resume the same errand immediately.
    if(withdrawn.size)for(const p of R?.peds||[]){
      if(!p.boarding&&p.transitPlan&&withdrawn.has(p.transitPlan.vehicleId))p.transitPlan.cancelled=true;
    }
  }

  // OSM uses Cyrillic Х for the Vrana express, GTFS uses Latin X.
  function busLine(num){return num==='Х50'?'X50':String(num);}

  // Some OSM relations are assembled backwards. Recover only a complete
  // clipped crossing when the supplied order yields no usable service.
  // Never reverse individual fragments or bridge a rejected road segment.
  function directedBusRuns(route){
    const runs=busRuns(route.p,true);
    // At Maria Luiza, relation 17898776 approaches the N3 join on
    // a service way. The first interval's midpoint can match the new
    // shared node while its origin still lies on the opposing one-way.
    // Start line 200 at its first supported point, before fingerprinting.
    if(route.relationId===17898776)for(const run of runs){
      if(run[2]?.[0]!==24.58||run[2][1]!==30.83)continue;
      if(!legalBusConnector(run[0],run[1])&&legalBusConnector(run[1],run[2]))run.shift();
    }
    if(runs.length||!route.s?.length)return {runs};
    const clipped=StreetGeometry.runs(route.p,GRID);
    if(clipped.length!==1)return {runs};
    const pts=clipped[0];
    const boundary=([x,y])=>Math.min(x,y,GRID-x,GRID-y)<1e-6;
    if(!boundary(pts[0])||!boundary(pts.at(-1)))return {runs};
    const reverse=busRuns(route.p.slice().reverse(),true);
    if(reverse.length!==1||Math.abs(polyLen(reverse[0])-polyLen(pts))>1e-6)return {runs};
    if(!route.s.every(st=>reverse[0].some(([x,y])=>Math.hypot(st.x-x,st.y-y)<.8)))return {runs};
    return {runs:reverse,reversed:true};
  }

  function buildBuses(R) {
    if(busRoutes||typeof SOFIA_BUS==='undefined')return;
    busRoutes=[];buses=[];
    for(const r of SOFIA_BUS){
      if(!r.p||r.p.length<2)continue;
      const {runs,reversed}=directedBusRuns(r);
      for(const source of runs){
        const pts=skobelevThroughLane(source);
        const len=polyLen(pts);if(len<1.5)continue;
        const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
        const kind=r.mode==='bus'||r.mode==='trolleybus'?r.mode:
          /^[1-9]$/.test(String(r.n))?'trolleybus':'bus';
        const num=busLine(r.n);
        const path={id:busRunId(r,source),sourceRelationId:r.relationId??null,num,kind,pts,len,cum,stops:[],lights:[],returnPath:null};
        // A recovered reverse crossing does not inherit the relation headsign.
        if(!reversed&&r.t)path.destination=r.t;
        // Lane clearance shifts the coach away from the tram tracks.
        // Preserve the corresponding relation points for grade matching.
        if(pts!==source&&pts.length===source.length)path.relationPoints=source;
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
          if(q.d<.8)path.stops.push({s:q.s,n:st.n||null,x:st.x,y:st.y,nodeId:st.nodeId??null});
        }
        if(len<6&&!path.stops.length)continue;
        path.stops.sort((a,b)=>a.s-b.s);
        path.stops=path.stops.filter((q,i,a)=>i===0||q.s-a[i-1].s>.15);
        for(const sig of signals){
          const q=project(sig.x,sig.y);
          if(q.d<.4&&q.s>.25&&q.s<len-.25)path.lights.push({...q,sig});
        }
        busRoutes.push(path);
      }
    }
    /* OSM route relations include both directions for many lines. Match only
       measured in-board termini for turnaround; never send a vehicle back to
       the start of an unrelated route run. */
    const links=[];
    for(let i=0;i<busRoutes.length;i++)for(let j=0;j<busRoutes.length;j++){
      const a=busRoutes[i],b=busRoutes[j];if(i===j||a.num!==b.num||a.kind!==b.kind)continue;
      const aEnd=a.pts.at(-1),bStart=b.pts[0],bEnd=b.pts.at(-1),aStart=a.pts[0];
      const gapAB=Math.hypot(aEnd[0]-bStart[0],aEnd[1]-bStart[1]),gapBA=Math.hypot(bEnd[0]-aStart[0],bEnd[1]-aStart[1]);
      const ab=legalBusConnector(aEnd,bStart),ba=legalBusConnector(bEnd,aStart);
      if(ab&&ba)links.push({a,b,d:gapAB+gapBA});
      // Near endpoints are not a connection by themselves. A reciprocal run
      // must have a road-clear connector in both directions; otherwise later
      // recovery may find a legal network return or leave the run unmatched.
    }
    links.sort((a,b)=>a.d-b.d);
    for(const q of links)if(!q.a.returnPath&&!q.b.returnPath){
      const aEnd=q.a.pts.at(-1),aStart=q.a.pts[0],bEnd=q.b.pts.at(-1),bStart=q.b.pts[0];
      const ab=linkedBusPath(q.b,aEnd,aStart,`${q.a.id}:return:${q.b.id}`),ba=linkedBusPath(q.a,bEnd,bStart,`${q.b.id}:return:${q.a.id}`);
      if(ab&&ba){
        q.a.returnPath=ab;ab.returnPath=q.a;q.b.returnPath=ba;ba.returnPath=q.b;
        oborishteCircuit(q.a,q.b);
        oborishteCircuit(q.b,q.a);
      }
    }
    /* A missing OSM reverse relation is recoverable only when the exact
       reversed centerline independently passes the same directed-road and
       bus-clearance checks. Never bounce back to an unrelated run start. */
    for(const path of busRoutes)if(!path.returnPath){
      const reverse=legalReverseRun(path);
      if(reverse){
        const joined=linkedBusPath(reverse,path.pts.at(-1),path.pts[0],`${reverse.id}:joined`);
        if(joined){path.returnPath=joined;joined.returnPath=path;joined.reverseOf=path;terminalCircuit(path,joined);}
      }
    }
    for(const path of busRoutes)if(!path.returnPath){
      // Short edge-to-edge services leave the board and re-enter via
      // dispatch. A synthetic U-turn here would reverse at the boundary.
      if(path.len<6)continue;
      const network=busNetworkReturn(path);
      if(network){
        path.returnPath=network;network.returnPath=path;
        joinTerminalExit(path,network);
        if(network.partialEdge||network.directDeparture){
          for(const incoming of [path,network]){
            if(network.directDeparture&&incoming===network)continue;
            const outgoing=incoming.returnPath;
            const a=incoming.pts.at(-2),b=incoming.pts.at(-1),c=outgoing.pts[1];
            const before=Math.atan2(b[1]-a[1],b[0]-a[0]),after=Math.atan2(c[1]-b[1],c[0]-b[0]);
            const angle=before+.5*Math.atan2(Math.sin(after-before),Math.cos(after-before));
            incoming.exitAngle=outgoing.entryAngle=angle;
          }
        }
      }
    }
    // An unmatched run can end exactly at a controlled intersection.
    // Keep that signal active through the last visible pose, even
    // though the usual projection skips the ends of clipped shapes.
    for(const path of busRoutes){
      if(path.returnPath||path.stops.some(st=>path.len-st.s<=.32))continue;
      const end=path.pts.at(-1),sig=nodes.get(key(end))?.signal;
      if(!sig||sig.x!==end[0]||sig.y!==end[1]||path.lights.some(e=>e.sig===sig))continue;
      const prev=path.pts.at(-2),len=path.len-path.cum.at(-2);
      const dx=(end[0]-prev[0])/len,dy=(end[1]-prev[1])/len;
      if(sig.heads.some(h=>dx*h.dx+dy*h.dy>.99))
        path.lights.push({s:path.len,d:0,dx,dy,sig});
    }
    // Opposed runs can share a clipped terminal. The lane offset tapers
    // over the first tile, so a queue here also blocks the return lane.
    const returns=busRoutes.map(r=>r.returnPath).filter(r=>r?.networkReturn);
    for(const path of new Set(busRoutes.flatMap(r=>[r,r.returnPath]).filter(Boolean))){
      const [x,y]=path.pts[0];
      // A paired service changes its sign when the active path changes.
      // Without a relation headsign we can show only an actual served stop.
      path.destination=path.destination||path.linkedRoute?.destination||path.stops.at(-1)?.n||null;
      if(Math.min(x,y,GRID-x,GRID-y)>=.02)continue;
      path.sharedEntry=returns.some(r=>{
        const [u,v]=r.pts.at(-1);
        return Math.hypot(u-x,v-y)<.02;
      });
    }
    coordinateBusSignals();
    for(const path of busRoutes){
      const count=path.len>45?2:1;
      for(let i=0;i<count;i++)buses.push(createBus(path,i,0,path.len*(i+.35)/count));
    }
    scheduleBuses(R,true);
    spaceInitialBuses(R);
  }

  function spaceInitialBuses(R){
    // Existing cars and live road vehicles are already indexed. Add each
    // reserved departure immediately so the next run sees it, even on the
    // first substep. Keep unambiguous slots before resolving shared ones.
    const trams=(R?.networkTrams||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&
      Number.isFinite(t.dx)&&Number.isFinite(t.dy)).map(t=>({x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx),snapshot:t}));
    const ordered=buses.filter(b=>!b.retired).sort((a,b)=>a.r.len-b.r.len||(a.id<b.id?-1:1));
    function reserve(b,s,headway=false){
      // A new coach has no prior crossing reservation. Keep its nose
      // behind extended stop lines as well as clear of the junction.
      const body=VehicleGeometry.size(b.kind).l;
      if(busJunctionEvents(b.r).some(e=>Math.abs(e.s-s)<.45||
         e.s>s&&e.s-s<body+(e.setback||0)))return false;
      const p=placeBus(s===b.s?b:{...b,s});
      if(!roadClear(b.kind,p.x,p.y,p.ang))return false;
      if(nearbyVehicles(p.x,p.y,.5,!!p.underground).some(q=>vehicleFootprintsOverlap(b.kind,p,q.kind,q.p,GAP)))return false;
      if(trams.some(t=>Math.abs(t.x-p.x)<2&&Math.abs(t.y-p.y)<2&&vehicleFootprintsOverlap(b.kind,p,'tram',t,GAP)))return false;
      // Check the next four seconds of the actual running curve.
      // Keep live observations at their measured poses.
      if(!p.underground&&typeof Trams!=='undefined'&&Trams.departureSweep&&trams.some(t=>{
        if(Math.abs(t.x-p.x)>4||Math.abs(t.y-p.y)>4)return false;
        const sweep=t.sweep??=Trams.departureSweep(t.snapshot,4);
        return sweep.some(q=>vehicleFootprintsOverlap(b.kind,p,'tram',q,GAP));
      }))return false;
      if(headway&&nearbyVehicles(p.x,p.y,1.3,!!p.underground).some(q=>{
        const dx=q.p.x-p.x,dy=q.p.y-p.y;
        return followsSameDirection(q.p,p.ux,p.uy)&&Math.abs(dx*p.uy-dy*p.ux)<.2&&
          Math.abs(dx*p.ux+dy*p.uy)<gapFor(b.kind,q.kind)+b.v;
      }))return false;
      b.s=s;
      moveIndexedVehicle(b,'bus',p);
      return true;
    }
    const conflicts=ordered.filter(b=>{
      // Departures inside an extended stop line can begin beyond the
      // intersection if the full body clears it and no stop is skipped.
      const body=VehicleGeometry.size(b.kind).l;
      const event=busJunctionEvents(b.r).find(e=>e.s>b.s&&e.s-b.s<body+(e.setback||0));
      if(event){
        // Linked entries must stage before the first controller. A
        // position beyond it can still be inside the next crossing.
        if(event.splitLight||event.splitEntry){
          const line=event.s-body-event.setback-.001;
          return line<0||!reserve(b,line);
        }
        const clear=event.s+body+Math.max(.22,event.setback);
        for(let s=clear;s<clear+1.5&&s<b.r.len-body;s+=.125){
          if(b.r.stops.some(st=>st.s>=b.s&&st.s<=s))break;
          if(reserve(b,s))return false;
        }
      }
      return !reserve(b,b.s);
    });
    for(const b of conflicts){
      let placed=false;
      for(const headway of [true,false])for(let k=1;k<=Math.ceil(b.r.len*8)&&!placed;k++){
        const s=b.s+(k%2?-1:1)*Math.ceil(k/2)*.125;
        if(s>=.3&&s<=b.r.len-.3)placed=reserve(b,s,headway);
      }
      // A completely occupied short run must wait for a clear departure.
      if(!placed){b.retired=true;b.dispatchWait=1;}
    }
    indexVehicles();
  }

  // Mapped controllers have simulated offsets. A coach longer than the
  // link must be able to reserve both boxes during a common green. Change
  // only incompatible phase origins, never the heads or conflict groups.
  function coordinateBusSignals(){
    const paths=new Set(busRoutes.flatMap(r=>[r,r.returnPath]).filter(Boolean));
    const axisShift=e=>Math.abs(e.dx*e.sig.dx+e.dy*e.sig.dy)>.707?0:8;
    for(const path of [...paths].sort((a,b)=>a.id.localeCompare(b.id))){
      const lights=busJunctionEvents(path);
      const span=VehicleGeometry.size(path.kind).l*2+.22;
      for(let i=1;i<lights.length;i++){
        const a=lights[i-1],b=lights[i],gap=b.s-a.s;
        if(!a.sig||!b.sig||gap>span||a.sig===b.sig)continue;
        const origin=a.sig.offset+axisShift(a),delta=(b.sig.offset+axisShift(b)-origin+32)%16;
        // Test the green intervals on both sides of the cycle boundary.
        const usable=6.4-(gap+span)/.48;
        if(delta<usable||16-delta<6.4)continue;
        b.sig.offset=(origin-axisShift(b)+16)%16;
      }
    }
  }

  function createBus(path,slot,trip,s=0){
    return {
      id:`sim:${path.kind}:${path.id}:${slot}:${trip}`,
      r:path, servicePath:path, slot, trip, s, dir:1, layover:0,
      v:.48+(Math.imul(Number(path.num)||0,31)%17)/100,
      wait:0, num:path.num, col:'#2f7a4f', stop:-1, bay:0, kind:path.kind
    };
  }

  // A clipped line can leave the board without a mapped return. End that
  // trip and admit a new departure only when its mapped entry is clear.
  function dispatchBus(ended,R){
    const service=ended.servicePath;
    let path=service;
    if(ended.recoveryReason){
      const entry=r=>{
        const [x,y]=r.pts[0];
        return Math.min(x,y,GRID-x,GRID-y)<.02||r.stops.some(st=>st.s<=.32);
      };
      // An interrupted service can have an interior origin with no
      // platform. A reciprocal mapped run can still enter from the edge.
      // Keep the slot and trip sequence on the original service.
      if(!entry(service)){
        const back=service.returnPath;
        if(!back?.linkedRoute||back.returnPath!==service||back.kind!==service.kind||
           back.num!==service.num||!entry(back))return null;
        path=back;
      }
    }
    const bus=createBus(service,ended.slot,ended.trip+1);
    bus.r=path;
    const p=placeBus(bus),size=VehicleGeometry.size(bus.kind);
    // An interior origin can coincide with another service's signal.
    // Wait for approaching coaches whose crossing overlaps departure.
    const [ox,oy]=path.pts[0];
    const origin=nodes.get(key(path.pts[0]));
    if(origin?.signal){
      for(const q of nearbyVehicles(ox,oy,2,!!p.underground)){
        const other=q.actor;
        if(!other.r||other.dir!==1||other.retired||other.wait>0)continue;
        const crossing=busJunctionEvents(other.r).find(e=>e.sig===origin.signal&&e.s>=other.s&&e.s-other.s<1.6);
        if(!crossing)continue;
        for(let i=0;i<=24;i++){
          const a=placeBus({...bus,s:Math.min(path.len,i*.1*bus.v)});
          const b=placeBus({...other,s:Math.min(other.r.len,other.s+i*.1*other.v)});
          if(vehicleFootprintsOverlap(bus.kind,a,other.kind,b,.04))return null;
        }
      }
    }
    const radius=Math.hypot(size.l,size.w);
    if(path.sharedEntry){
      // Leave space for a full departure past the taper, including the
      // following gap. An inbound coach already committed to the terminal
      // gets to finish its turn before another service enters.
      const exit=placeBus({...bus,s:1});
      for(const q of nearbyVehicles(p.x,p.y,2.5,!!p.underground)){
        if(q.kind!=='bus')continue;
        const r=q.actor.r;
        if(r?.networkReturn&&r.len-q.actor.s<2.5&&
           Math.hypot(r.pts.at(-1)[0]-path.pts[0][0],r.pts.at(-1)[1]-path.pts[0][1])<.02)return null;
        if(followsSameDirection(q.p,exit.ux,exit.uy)&&
           vehicleFootprintsOverlap(bus.kind,exit,q.kind,q.p,GAP))return null;
      }
    }
    if(!roadClear(bus.kind,p.x,p.y,p.ang))return null;
    if(pedestrianClaimBlocksVehicle(bus,bus.kind,p,0))return null;
    for(const q of nearbyVehicles(p.x,p.y,1.3,!!p.underground)){
      const other=VehicleGeometry.size(q.kind);
      if(Math.hypot(q.p.x-p.x,q.p.y-p.y)<radius+Math.hypot(other.l,other.w)+GAP)return null;
    }
    if(R&&R.nearPeds&&R.nearPeds(p.x,p.y,radius+.12).some(q=>
      !q.gone&&q.state!=='inside'&&VehicleGeometry.intersectsDisc(bus.kind,q.x,q.y,.12,p.x,p.y,p.ang)))return null;
    if((R?.networkTrams||[]).some(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.dx)&&Number.isFinite(q.dy)&&vehicleFootprintsOverlap(bus.kind,p,'tram',{x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)})))return null;
    // A replacement service needs the same rail clearance as a
    // startup slot. A tram approaching the origin can otherwise
    // strand the new coach across the previous junction's exit.
    if(!p.underground&&typeof Trams!=='undefined'&&Trams.departureSweep){
      for(const tram of R?.networkTrams||[]){
        if(Math.hypot(tram.x-p.x,tram.y-p.y)>4)continue;
        // A platform departure matters if the coach's rear still
        // covers its origin when the tram reaches it. Keep the existing
        // four-second approach check for trams already moving.
        const clearance=(2*size.l+GAP)/bus.v+.4;
        const sweep=tram.stopped?Trams.departureSweep(tram,clearance,true):Trams.departureSweep(tram,4);
        if(sweep.some(q=>vehicleFootprintsOverlap(bus.kind,p,'tram',q,GAP)))return null;
      }
    }
    // A car or coach can be clear of the departure pose but already
    // committed to it as a junction exit. The new bus would block
    // that vehicle and need the same claim to leave.
    const box={...p,halfLength:size.l,halfWidth:size.w,pad:GAP};
    const entry={segments:[[p,p]],strips:[box],radius:radius+GAP};
    for(const key of claimCells(p,entry))for(const id of junctionClaimBuckets.get(key)||[]){
      const held=activeJunction(id);
      if(!(held?.actor.e||held?.actor.r&&buses.includes(held.actor))||!!held.node.underground!==!!p.underground)continue;
      if(held.movement?movementsConflict(entry,held.movement):unknownNearMovement(held.node,entry))return null;
    }
    // An approaching coach may already have missed a green here.
    // Avoid dispatching into its exit as the next window opens.
    if(!p.underground&&typeof RailGeometry!=='undefined'&&RailGeometry.nearest(p.x,p.y)?.d<radius+.08){
      for(const q of nearbyVehicles(p.x,p.y,2,false)){
        const waiting=q.actor;
        if(q.kind!=='bus'||waiting.terminalSince==null||clock-waiting.terminalSince<12||
           clock-waiting.terminalSince>=48||waiting.retired)continue;
        const events=busJunctionEvents(waiting.r);
        const i=events.findIndex(e=>e.s>waiting.s);
        if(i<0||!pairedRailExit(events[i],events[i+1]))continue;
        const t=Number.isFinite(R?.g?.vt)?R.g.vt:clock;
        const e=events[i];
        if(!phase(e.sig,e.dx,e.dy,t).green&&!phase(e.sig,e.dx,e.dy,t+2).green)continue;
        if(movementsConflict(entry,vehicleMovement(waiting,e.node,e)))return null;
      }
    }
    // A clipped origin beside the rails may have no storage before
    // the first signal. Wait off the board until the coach can clear
    // the crossing instead of spawning it into a red-light queue.
    const events=busJunctionEvents(path),first=events[0];
    if(first?.sig&&first.s<=size.l+.16&&typeof RailGeometry!=='undefined'&&
       RailGeometry.nearest(p.x,p.y)?.d<=radius+.08){
      const t=Number.isFinite(R?.g?.vt)?R.g.vt:clock;
      const green=at=>phase(first.sig,first.dx,first.dy,at).green;
      if(!green(t)||!green(t+(first.s+size.l+.22)/bus.v)||
         !reserveBusApproach(bus,events,0,size.l,R,t))return null;
    }
    // Line 280 starts inside the Levski junction. Protect the rear
    // through the offset transition even on a scheduled replacement.
    if(origin?.x===69.89&&origin.y===41.41&&
       !claimJunction(bus,origin,size.l+.32)){
      releaseJunction(bus);return null;
    }
    if(ended.recoveryReason){
      const node=pedestrianJunction(p.x,p.y,!!p.underground);
      if(node&&!claimJunction(bus,node,size.l+.22)){releaseJunction(bus);return null;}
      bus.fadeInRemaining=BUS_EXIT_FADE_SECONDS;
    }
    return bus;
  }

  // Measure door positions in the coach frame, including at angled stops.
  function busDoorLayout(bus){
    // The tram fallback mesh has two portals at +/- .14 tiles.
    if(bus?.kind==='tram')return [.21875,-.21875];
    if(!bus?.id||typeof SofiaVehicles==='undefined')return null;
    return SofiaVehicles.transitProfile(bus.kind,bus.id).doors;
  }
  function busDoorPoint(p,stop,kind,slot=0,clearance=0,bus=null){
    const angle=p.ang??0,dx=Math.cos(angle),dy=Math.sin(angle);
    // OSM stop markers can be projected to the road centre or behind
    // the coach. Both road coach meshes have doors on their right only.
    // Rail portals and generic geometry probes use the platform side.
    const side=bus&&kind!=='tram'?1:stop&&(stop.y-p.y)*dx-(stop.x-p.x)*dy<0?-1:1;
    const body=VehicleGeometry.size(kind);
    const doors=busDoorLayout(bus);
    const along=(doors?.[slot]??(1-slot)*.65)*body.l,across=side*(body.w+clearance);
    return {x:p.x+dx*along-dy*across,y:p.y+dy*along+dx*across};
  }
  function closeBoardingWindow(b,stop,R){
    if(!stop||!R?.peds)return;
    for(const q of R.peds){
      const plan=q.transitPlan;
      if(!plan?.boardStop||q.boarding||q.gone||q.inTransit||plan.vehicleId!==b.id||plan.runId!==b.r.id)continue;
      if((plan.dir!=null&&plan.dir!==b.dir)||(plan.boardStop.s-stop.s)*(b.dir||1)<=1e-6)
        plan.cancelled=true;
    }
  }
  // Forecast peak seat use along the requested leg. A platform where one
  // rider exits and another boards consumes one seat, not two. The actual
  // doorway still enforces capacity if an exit is obstructed.
  function citizenSeatAvailable(b,board,destination,peds,requester){
    const dir=b.dir||1,start=board.s*dir,end=destination.s*dir;
    if(!(end>start))return false;
    const changes=[],seen=new Set();
    function consider(q,onboard){
      if(!q||q===requester||seen.has(q))return;
      const plan=q.transitPlan;
      if(!onboard&&(q.gone||plan?.cancelled||!plan||plan.vehicleId!==b.id||
         plan.runId!==b.r.id||plan.dir!=null&&plan.dir!==dir))return;
      seen.add(q);
      const from=onboard||q.boarding?start:Math.max(start,plan.boardStop?.s*dir);
      const exit=plan?.destinationStop?.s*dir;
      const to=Number.isFinite(exit)&&plan.runId===b.r.id&&exit>b.s*dir?Math.min(end,exit):end;
      if(from<to)changes.push([from,1],[to,-1]);
    }
    for(const rider of b.passengers||[])consider(rider,true);
    for(const q of peds||[])consider(q,false);
    if(changes.length<2*MAX_CITIZEN_BUS_PASSENGERS)return true;
    changes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let seats=0;
    for(const [,delta] of changes)if((seats+=delta)>=MAX_CITIZEN_BUS_PASSENGERS)return false;
    return true;
  }
  // The actual stopped simulation actor owns this exchange. Neither a
  // matched live observation nor a red-light hold is a passenger platform.
  function passengerStop(b){
    const stop=Number.isInteger(b?.stop)?b.r?.stops?.[b.stop]:null;
    if(!stop||b.retired||b.turning||b.layover>0||b.source==='live'||b.source==='stale'||
       !(Math.abs(stop.s-b.s)<1e-6)||!(b.doorOpen>=.95))return null;
    if(b.kind==='tram')return b.at===stop&&b.dwell>0?stop:null;
    return b.stopProfileSpeed===0&&(b.wait>0||b.waitReason==='alighting')?stop:null;
  }
  // Stops repeat on loop routes. Match the along-run occurrence, never
  // just the platform name, distance from a pedestrian or public number.
  function boardingIntentMatches(b,q,stop){
    const t=q?.transitPlan;
    if(!stop||!t||t.cancelled||q.gone||q.inTransit||q.off>0||q.queueBuilding||
       q.state==='queue'||q.state==='dormant'||q.citizenLifecycle==='retiring'||
       b.id==null||b.r?.id==null||b.num==null||Math.abs(b.dir)!==1||
       t.vehicleId!==b.id||t.runId!==b.r.id||
       t.kind!==b.kind||t.dir!==b.dir||String(t.routeNum)!==String(b.num)||
       !(Math.abs(t.boardStop?.s-stop.s)<1e-6)||!Number.isFinite(t.destinationStop?.s)||
       !Number.isFinite(t.errandTarget?.x)||!Number.isFinite(t.errandTarget?.y))return false;
    const end=t.destinationStop.s;
    return (end-stop.s)*b.dir>1e-6&&b.r.stops.some(s=>Math.abs(s.s-end)<1e-6)&&
      (b.kind!=='tram'||(Trams.turnback(b)-end)*b.dir>=0);
  }
  function boardingAuthorized(b,q){
    return !!b&&q?.boarding&&q.boardingVehicle===b&&q.transitLeg==='boarding'&&
      b.boarders?.includes(q)&&boardingIntentMatches(b,q,passengerStop(b))&&
      (b.passengers?.length||0)<MAX_CITIZEN_BUS_PASSENGERS;
  }
  function busDoors(b, p, R) {
    const stop=passengerStop(b);
    if(!R?.peds||!stop)return 0;
    if(b.boarders?.some(q=>q.boarding&&!q.gone&&q.boardingVehicle===b))return 0;
    R.networkBusDoors?.(b,stop);
    if(b.pendingAlight)return 0;
    if(b.finishing){closeBoardingWindow(b,stop,R);b.boarders=null;return 0;}
    const boarders=[],doorCount=busDoorLayout(b)?.length??3;
    // Alighting frees seats first. Reserve each remaining seat as its
    // passenger starts walking, before the next candidate is checked.
    let seats=MAX_CITIZEN_BUS_PASSENGERS-(b.passengers?.length||0);
    // Longest waiting first. Never reorder the simulation's pedestrian list.
    const waiting=R.peds.filter(q=>q.transitLeg==='waiting'&&!q.boarding&&boardingIntentMatches(b,q,stop))
      .sort((a,b)=>(b.transitWaitElapsed||0)-(a.transitWaitElapsed||0)||
        (a.citizenSlot??Infinity)-(b.citizenSlot??Infinity)||(a.seed||0)-(b.seed||0));
    for(const q of waiting){
      if(boarders.length>=doorCount||seats<=0)break;
      if(q.boarding)continue;
      if(p.underground){
        if(q.stationTrip?.phase!=='platform'||!R.beginPlatformBoarding?.(q,b,p))continue;
      }else{
        if(q.state==='inside'||q.stationTrip||!(Math.hypot(q.x-p.x,q.y-p.y)<=2.4))continue;
        if(b.kind!=='tram'&&(q.y-p.y)*Math.cos(p.ang??0)-(q.x-p.x)*Math.sin(p.ang??0)<
           VehicleGeometry.size(b.kind).w+.05)continue;
        const {x,y}=busDoorPoint(p,stop,b.kind,boarders.length,0,b);
        if(!R.beginBoarding?.(q,x,y,b))continue;
      }
      seats--;
      boarders.push(q);
    }
    closeBoardingWindow(b,stop,R);
    b.boarders = boarders.length ? boarders : null;
    return boarders.length;
  }

  function busJunctionEvents(path){
    const cached=transitJunctions.get(path);
    if(cached?.revision===junctionRevision)return cached.events;
    // A nearby controller can govern the opposite carriageway. Only attach
    // it to this route when it has a mapped approach facing this direction.
    const events=[];
    for(const light of path.lights){
      if(!!light.sig.underground!==StreetGeometry.busTunnels(path).some(span=>light.s>=span.start&&light.s<span.end))continue;
      const heads=light.sig.heads;
      // Projection at a shared vertex can select the outgoing road,
      // including a valid head for the cross street. Use the incoming
      // tangent when the vertex and a mapped approach both agree.
      // Coupled controllers still require a jointly feasible phase plan.
      const linked=path.lights.some(other=>other!==light&&Math.abs(other.s-light.s)<=2*VehicleGeometry.size(path.kind).l+.22);
      // Two one-way approaches also need space for the cross street,
      // including shapes projected between vertices rather than on one.
      const isolated=!linked&&heads.length===2&&isolatedOneWayCrossing(nodes.get(key([light.sig.x,light.sig.y])));
      // A route may miss the shared vertex by centimetres. Use the
      // same broad crossing as cars even on a projected approach.
      const broad=!linked&&heads.length>=3&&nodes.get(key([light.sig.x,light.sig.y]))?.incoming.some(dividedCrossing);
      const crossWidth=(dx,dy)=>isolated||broad?
        Math.max(0,...heads.map(h=>Math.abs(dx*h.dx+dy*h.dy)<.5?h.halfWidth+GAP:0)):0;
      // A projected route on a two-way arterial needs the same
      // clearance as a vertex hit. Include tertiary cross streets
      // where turning trucks sweep past a waiting coach.
      const approachWidth=(dx,dy,vertex)=>{
        let setback=crossWidth(dx,dy);
        if(linked||heads.length<3)return setback;
        const aligned=heads.some(h=>h.dx*dx+h.dy*dy>.99);
        const arterial=aligned&&heads.some(h=>h.halfWidth>=.47&&h.dx*dx+h.dy*dy>.99)&&
          heads.some(h=>h.halfWidth>=.47&&h.dx*dx+h.dy*dy<-.95);
        const distant=!vertex&&aligned&&heads.length>=4&&light.d>VehicleGeometry.size(path.kind).w;
        for(const h of heads){
          if(Math.abs(dx*h.dx+dy*h.dy)>.55)continue;
          if(arterial&&h.halfWidth>=.34||vertex&&h.halfWidth>=.38)setback=Math.max(setback,h.halfWidth);
          if(distant&&h.halfWidth>=.38)setback=Math.max(setback,h.halfWidth+GAP);
        }
        return setback;
      };
      const projected=heads.some(h=>h.dx*light.dx+h.dy*light.dy>.8);
      if(light.d<1e-8&&(!projected||!linked)){
        const i=path.cum.findIndex(s=>Math.abs(s-light.s)<1e-8);
        if(i>0){
          const a=path.pts[i-1],b=path.pts[i],len=path.cum[i]-path.cum[i-1];
          const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
          if(heads.some(h=>h.dx*dx+h.dy*dy>.99)){
            // At a broad crossing, keep the coach nose outside the
            // intersecting carriageway while it waits for its turn.
            const setback=approachWidth(dx,dy,true);
            events.push({...light,dx,dy,setback,node:light.sig});
            continue;
          }
        }
      }
      if(projected){
        // A projected approach can miss the source vertex by a lane.
        // Keep the coach nose outside the full crossing carriageway.
        let setback=approachWidth(light.dx,light.dy,false);
        // Both trolley approaches cross two separate mapped track
        // centre lines. The ordinary stop puts the nose on the near
        // rail. Allow for the wider offset on the southwest-bound bend.
        const doubleTrack=light.sig.x===38.14&&light.sig.y===55.04;
        if(doubleTrack)
          setback=Math.max(setback,light.dx>0 ? .40 : .50);
        // Eastbound Dondukov approaches the curved tracks at Krakra.
        // Leave the entire coach behind the bend while waiting on red.
        const dondukov=light.sig.x===80.63&&light.sig.y===21.45&&light.dx>.98;
        const krakra=light.sig.x===80.63&&light.sig.y===21.45&&light.dy>.98;
        events.push({...light,doubleTrack,setback:dondukov||krakra ? .98 : setback,dondukov,krakra,node:light.sig});
      }
    }
    // The Gurko turns sweep both diagonal trolleybus approaches.
    // The tighter left turn needs more space on the northeast arm.
    for(const e of events)if(e.node.x===43.91&&e.node.y===49.62)
      e.setback=Math.max(e.setback||0,e.dx>0 ? .43 : .35);
    // A northeast queue must leave room for the returning line 7 cab.
    for(const e of events)if(path.num==='8'&&e.node.x===50.16&&e.node.y===70.78&&e.dx>.7&&e.dy<-.6)
      e.setback=Math.max(e.setback||0,.25);
    // Keep the coach nose clear while inside traffic turns right.
    // The through coach keeps its straight heading while 79 curves
    // south. Its front corner needs extra space behind the trailer.
    for(const e of events)if(e.sig?.x===94.53&&e.sig.y===13.77&&e.dx>0){
      if(path.num==='79')e.setback=Math.max(e.setback||0,.14);
      if(path.num==='305')e.setback=Math.max(e.setback||0,.38);
    }
    // Leave trailer swing room in front of the westbound trolleybus.
    for(const e of events)if(e.node.x===27.57&&e.node.y===66.96&&e.dx<-.8)
      e.setback=Math.max(e.setback||0,.52);
    // Keep northbound trolleybus 9 behind the outer westbound
    // turn at Patriarch Evtimiy, including the trailer sweep.
    for(const e of events)if(e.sig?.x===32.06&&e.sig.y===67.51&&e.dy<-.95)
      e.setback=Math.max(e.setback||0,.45);

    // The diagonal Bulgaria approach crosses the Nansen lanes
    // before reaching the light. Leave room for the innermost trailer.
    for(const e of events)if(e.node.x===23.48&&e.node.y===91.5&&e.dx<-.8)
      e.setback=Math.max(e.setback||0,.57);

    // Southbound 6, 7 and N2 wait behind the westbound coach sweep.
    for(const e of events)if(e.node.x===23.48&&e.node.y===91.5&&e.dy>.8)
      e.setback=Math.max(e.setback||0,.44);

    // At this skewed merge, the northbound chord crosses the two
    // turning coach sweeps before the signal node. Keep waiting noses
    // beyond the last measured overlap on each approach.
    for(const e of events)if(e.node.x===68.66&&e.node.y===47.38){
      // On the northbound chord the trailer turning onto the diagonal
      // sweeps across the queue up to .78 before the node. Line 1 also
      // needs clearance for the opposing van at .92.
      if(e.dy<-.95)e.setback=Math.max(e.setback||0,path.id==='1:shape:5rnulw' ? .94 : .80);
      else if(e.dy>.95)e.setback=Math.max(e.setback||0,.55);
      else if(e.dx<-.6&&e.dy<-.7)e.setback=Math.max(e.setback||0,path.num==='3' ? .52 : .34);
      else if(e.dx>.6&&e.dy>.5)e.setback=Math.max(e.setback||0,.57);
    }
    // The inside trolleybus turns sharply north. Its rear sweeps
    // across the adjacent queue before the two projected lights.
    // The shallow Skobelev approach also needs room for the
    // rear of the trolleybus arriving from the steeper diagonal.
    for(const e of events)if(e.node.x===30.86&&e.node.y===78.26&&e.dx>0)
      e.setback=Math.max(e.setback||0,e.dy<-.45 ? .36 : .16);
    // Both Rakovski approaches need space for the nose of a trailer
    // turning out of the short cross street while line 9 waits at red.
    for(const e of events)if(e.node.x===52.36&&e.node.y===38.34)
      e.setback=Math.max(e.setback||0,Math.abs(e.dy)>.85 ? .78 : .42);
    // At the diagonal feeder just north of Iskar, trailers swing
    // across the northbound trolleybus nose. The opposite queue must
    // also clear vans turning north before they straighten out.
    for(const e of events)if(e.node.x===52.68&&e.node.y===13.94&&Math.abs(e.dy)>.95)
      e.setback=Math.max(e.setback||0,e.dy<0 ? .33 : .45);
    // Six southwest services cross the outside rail before the light.
    for(const e of events)if(e.node.x===56.87&&e.node.y===76.4&&e.dx<-.7&&e.dy>.6)
      e.setback=Math.max(e.setback||0,.33);
    // At the next light the northbound 94 passes the front corner
    // of the eastbound queue at an oblique angle.
    for(const e of events)if(e.node.x===24.85&&e.node.y===93.67&&e.dy<-.95)
      e.setback=Math.max(e.setback||0,.40);
    for(const e of events)if(e.node.x===24.85&&e.node.y===93.67&&e.dx>.9)
      e.setback=Math.max(e.setback||0,.09);
    // Keep eastbound noses outside the trolleybus terminal sweep.
    for(const e of events)if(e.node.x===23.8&&e.node.y===94.12&&e.dx>.9&&e.dy<0)
      e.setback=Math.max(e.setback||0,.28);
    const local=new Map(),radius=.20;
    for(let i=1;i<path.pts.length;i++){
      const a=path.pts[i-1],b=path.pts[i],len=path.cum[i]-path.cum[i-1];
      const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
      const x0=Math.floor(Math.min(a[0],b[0])-radius),x1=Math.floor(Math.max(a[0],b[0])+radius);
      const y0=Math.floor(Math.min(a[1],b[1])-radius),y1=Math.floor(Math.max(a[1],b[1])+radius);
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(const node of junctionBuckets.get(x+','+y)||[]){
        if(node.signal||node.incoming.some(e=>e.round)||node.out.some(e=>e.round))continue;
        const along=Math.max(0,Math.min(len,(node.x-a[0])*dx+(node.y-a[1])*dy));
        const d=Math.hypot(node.x-a[0]-along*dx,node.y-a[1]-along*dy);
        const s=path.cum[i-1]+along;
        // The clipped coach is still visible as it doubles back into
        // this junction. Keep the exact vertex through the exit fade.
        const clippedCorner=!path.returnPath&&node.x===51.57&&node.y===69.13&&dy<0&&d<1e-6;
        const circuitJoin=path.inferredCircuit&&path.throughReturn&&d<1e-6&&s===path.len;
        if(d>radius||s<.45||s>path.len-.5&&!path.terminalBend&&!clippedCorner&&!circuitJoin)continue;
        if(!!node.underground!==StreetGeometry.busTunnels(path).some(span=>s>=span.start&&s<span.end))continue;
        const through=node.throughApproaches?.some(e=>!e.closed&&e.dx*dx+e.dy*dy>.95);
        if(!through&&!node.incoming.some(e=>!e.closed&&!e.custom&&e.dx*dx+e.dy*dy>.6))continue;
        const k=junctionId(node),prior=local.get(k);
        if(prior&&s-prior.s<.45){
          if(d<prior.d)Object.assign(prior,{d,s,dx,dy});
        }else{
          const event={node,s,d,dx,dy};
          if(path.inferredCircuit&&s>=path.inferredCircuit.origin-1e-6&&
             s<=path.inferredCircuit.origin+path.inferredCircuit.span+1e-6)event.setback=.22;
          if(node.throughApproaches)event.setback=.35;
          // Leave the southwest coach turn clear while the southbound
          // queue waits for both downstream lights.
          if(node.x===27.36&&node.y===26.86&&dy>.95&&Math.abs(dx)<.3)event.setback=.36;
          // Keep the southwest approach outside the swept rear of
          // trolleybuses turning west from the rail crossing.
          if(node.x===51.57&&node.y===69.13&&dx<-.6&&dy>0)
            event.setback=.35;
          // A northbound semi can stop on the short signal link after
          // turning across the coach lane. Leave its trailer clear.
          if(node.x===7.84&&node.y===22.04&&dy<-.95)event.setback=.26;
          // Both lanes from the short feeder turn across the southwest
          // trolleybus queue. The outside trailer sweeps 0.35 past its nose.
          if(node.x===53.85&&node.y===66.55&&Math.abs(dx)>.6&&Math.abs(dy)>.7)
            event.setback=dx<0 ? .38 : .20;
          // Line 9 meets northbound traffic turning into Rakovski. The
          // turning bodies sweep the approach before the normal stop line.
          if(node.x===32.81&&node.y===61.88&&dy>.95)event.setback=.78;
          // Northbound Botev crosses the first rail before the signal.
          if(node.x===6.36&&node.y===40.72&&dy<-.98){
            event.botevEntry=true;
            event.setback=.65;
          }
          local.set(k,event);events.push(event);
        }
      }
    }
    // The inside turn into Rakovski sweeps both line 9 directions.
    // Wait outside the turning van's nose and rear corner.
    for(const e of events)if(e.node.x===55.12&&e.node.y===31.68)
      e.setback=Math.max(e.setback||0,e.dy<0 ? .25 : .37);
    for(const e of events)if(e.sig?.x===79.12&&e.sig.y===57.81&&e.dx<-.7&&e.dy<-.5)
      e.setback=Math.max(e.setback||0,.40);
    // On the northeast approach the opposing trailer swings across
    // the waiting coach before aligning with the southeast exit.
    for(const e of events)if(e.sig?.x===58.87&&e.sig.y===60.99&&e.dx>.6&&e.dy<-.7)
      e.setback=Math.max(e.setback||0,.50);
    // TM23's rear cab swings .43 tiles beyond the UASG tracks.
    // Stage both northeast coach shapes behind that arc, alongside
    // the car queue, so the tram can clear while the signal is red.
    for(const e of events)if(e.node.x===58.52&&e.node.y===78.25&&e.dx>.7&&e.dy<-.4)
      e.setback=Math.max(e.setback||0,.45);
    // At the paired diagonal signals, keep the coach nose behind
    // the same turn envelope as the adjacent road queue.
    for(const e of events)if(e.sig&&(e.node.x===68.86&&e.node.y===68.79&&e.dy<-.6||
       e.node.x===67.16&&e.node.y===67.48&&e.dx<-.6&&e.dy>.5))
      e.setback=Math.max(e.setback||0,e.node.x===68.86 ? 0.42 : .36);
    // Conversely, the returning 94 turns across five diagonal queues.
    for(const e of events)if(e.sig?.x===79.12&&e.sig.y===57.81&&e.dx<-.9&&e.dy>.3)
      e.setback=Math.max(e.setback||0,.42);
    // At Pencho Slaveykov the southbound trailer continues across
    // the diagonal bus approach before reaching the tram median.
    for(const e of events)if(e.sig?.x===4.98&&e.sig.y===91.46&&e.dx>.65&&e.dy>.65)
      e.setback=Math.max(e.setback||0,.30);
    // A turn out of the feeder also needs room past the waiting
    // coaches. The northeast queue faces the wider outside turn.
    for(const e of events)if(e.node.x===62.75&&e.node.y===56.67)
      e.setback=Math.max(e.setback||0,e.dx<0 ? .32 : .45);
    for(const e of events)if(e.sig?.x===67.07&&e.sig.y===10.6&&e.dy>.95)
      e.setback=Math.max(e.setback||0,.27);
    // The short two-way fork is inside the returning trolleybus turn.
    for(const e of events)if(e.node.x===33.21&&e.node.y===58.48&&e.dx<-.8&&e.dy>.55)
      e.setback=Math.max(e.setback||0,.64);
    // Keep northwest queues clear of westbound trailers on the diagonal.
    for(const e of events)if(e.sig&&e.node.x===78.2&&e.node.y===58.25&&e.dx<-.65&&e.dy<-.65)
      e.setback=Math.max(e.setback||0,.52);
    // The westbound return of 94 must wait outside the swept rear
    // of trolleybus 3 at the diagonal crossing.
    for(const e of events)if(e.sig&&e.node.x===78.2&&e.node.y===58.25&&e.dx<-.89&&e.dy>.4)
      e.setback=Math.max(e.setback||0,.30);
    // The rear of 604 turns across both diagonal approaches, including
    // the steeper kerb lane shared by trolleybus 5 and bus 84.
    for(const e of events)if(e.sig&&e.node.x===78.2&&e.node.y===58.25&&e.dx>.65&&e.dy>.65)
      e.setback=Math.max(e.setback||0,.44);
    // Northbound coaches face the same trailer sweep at the next light.
    for(const e of events)if(e.sig?.x===24.46&&e.sig.y===91.02&&e.dy<-.8)
      e.setback=Math.max(e.setback||0,.46);
    // Keep diagonal queues clear of northbound returns and line 94.
    for(const e of events)if(e.sig?.x===24.46&&e.sig.y===91.02&&e.dx<-.9)
      e.setback=Math.max(e.setback||0,.43);
    // Northbound line 6 must leave room for traffic crossing both
    // signals on the short diagonal connector.
    for(const e of events)if(e.sig&&e.node.x===67.49&&e.node.y===10.51&&e.dy<-.95)
      e.setback=Math.max(e.setback||0,.23);
    // The westbound N2 waits on the far side of the tracks while N3
    // turns across it. The rail clearance alone leaves N2's front corner
    // inside the N3 swing, trapping both routes on the next green.
    for(const e of events)if(e.node.x===27.81&&e.node.y===27.07&&e.dx<-.95&&path.num==='N2')
      e.setback=Math.max(e.setback||0,.53);
    // At the eastern boundary the trailer entering the westbound lanes
    // sweeps across the eastbound trolleybus nose on red.
    for(const e of events)if(e.sig&&e.node.x===95.23&&e.node.y===19.32&&e.dx>.95)
      e.setback=Math.max(e.setback||0,.54);
    // Line 9 turns across the outer westbound queue. The inside lanes
    // must also clear the return of 7 as its tail swings out from the south.
    for(const e of events)if(e.sig?.x===32.06&&e.sig.y===67.51&&e.dx<-.95)
      e.setback=Math.max(e.setback||0,.38);
    // At the Opera an inner-lane trailer entering from the median
    // sweeps across the coach nose before its cab straightens out.
    // Keep the stop line outside all three lane approaches.
    for(const e of events)if(e.sig?.x===70.04&&e.sig.y===22.48&&e.dx<-.98)
      e.setback=Math.max(e.setback||0,.40);
    // At Botev, the trailer turning north from the .48-tile median
    // swings across the westbound bus nose before reaching its exit.
    // The full coach must wait upstream until it can claim the turn.
    for(const e of events)if(e.sig?.x===6.69&&e.sig.y===27.21&&e.dx<-.95)
      e.setback=Math.max(e.setback||0,.60);
    // At Milin Kamak a following coach can arrive on the opposite
    // phase. Its nose must clear the full turn from the side street.
    for(const e of events)if(e.node.x===42.82&&e.node.y===85.65&&e.dx>.9)
      e.setback=Math.max(e.setback||0,.15);
    // The southbound return turns across the diagonal waiting lane.
    for(const e of events)if(e.sig?.x===37.88&&e.sig.y===75.7&&e.dx>.9)
      e.setback=Math.max(e.setback||0,.39);
    // On the reciprocal approach the waiting return must also leave
    // the inner diagonal lane clear for turning cars.
    for(const e of events)if(e.sig?.x===37.88&&e.sig.y===75.7&&e.dy>.95)
      e.setback=Math.max(e.setback||0,.39);
    // Route 6 returns around the inside corner here. Its rear sweeps
    // across the opposing queue before it aligns with the outbound lane.
    for(const e of events)if(e.sig&&e.node.x===41.27&&e.node.y===83.53&&(e.dx<-.9||e.dy>.9))
      e.setback=Math.max(e.setback||0,.30);
    // Route 9 shares the inside of a trailer turn before the first
    // signal and the lane taper at the second. Leave its tail clear.
    for(const e of events)if(e.sig){
      if(e.node.x===30.86&&e.node.y===78.26&&e.dx>.9)e.setback=Math.max(e.setback||0,.42);
      if(e.node.x===32.06&&e.node.y===67.51&&e.dy<-.95)e.setback=Math.max(e.setback||0,.59);
    }
    // The inside Praga lane turns back across the westbound coach
    // queue. Hold clear of both the van's rear and the trailer sweep
    // over the entire .90 tile steering approach.
    for(const e of events)if(e.sig?.x===2.1&&e.sig.y===63.72&&e.dx<-.9)
      e.setback=Math.max(e.setback||0,1.15);
    // The diagonal approach shares the Praga tracks even when the
    // projected signal has no transverse road width on this route.
    for(const e of events)if(e.sig?.x===2.1&&e.sig.y===63.72&&e.dx>.65&&e.dy>.6)
      e.setback=Math.max(e.setback||0,.38);
    // Keep the southbound trolleybus clear of long northbound turns.
    for(const e of events)if(e.sig&&e.node.x===54.11&&e.node.y===24.62&&e.dy>.98)
      e.setback=Math.max(e.setback||0,.59);
    // The westbound lane meets the outside of a diagonal tram bend
    // before reaching the intersection centre. Clear the full overhang.
    for(const e of events)if(stefanoSignal(e.sig)&&e.dy>.98)
      e.setback=Math.max(e.setback||0,STEFANO_SETBACK);
    for(const e of events)if(stefanoSignal(e.sig)&&e.dx<-.98)
      e.setback=Math.max(e.setback||0,.76);
    // A trailer may commit after the northbound trolley has already
    // stopped at red. Keep the queue outside its complete turning sweep.
    for(const e of events)if(e.sig?.x===69.89&&e.sig.y===41.41&&e.dy<-.8)
      e.setback=Math.max(e.setback||0,.32);
    // The opposing turn also sweeps the trolleybus lane at Oborishte.
    // The northbound coach faces the outer trailer arc from the side road.
    for(const e of events)if(e.node.x===54.81&&e.node.y===33.67)
      e.setback=Math.max(e.setback||0,e.dy<0 ? .68 : .54);
    // At Tsar Osvoboditel the short feeder swings across both coach
    // approaches. The westbound queue faces the longer trailer sweep.
    for(const e of events)if(e.node.x===46&&e.node.y===34.91)
      e.setback=Math.max(e.setback||0,e.dx<0 ? .69 : .42);
    // The turn from Evlogi into Smirnenski starts before the light.
    // Wait outside the full right-turn sweep, including the trailer.
    for(const e of events)if(e.node.x===55.68&&e.node.y===79.97&&e.dx>.9)
      e.setback=Math.max(e.setback||0,.72);
    // Ivan Vazov turns sweep across the diagonal trolleybus approach.
    for(const e of events)if(e.node.x===46.38&&e.node.y===47.29&&e.dy<-.6)
      e.setback=Math.max(e.setback||0,.48);
    // Keep the westbound coach nose outside the Panayot Volov crossing.
    for(const e of events)if(path.num==='78'&&e.node.x===75.31&&e.node.y===21.77&&e.dx<-.95)
      e.setback=Math.max(e.setback||0,.28);
    events.sort((a,b)=>a.s-b.s);
    // A projected controller can be at the far side of the tracks
    // while the actual path turns at the near vertex. Measure the
    // stop distance from the path point used for movement.
    for(const light of events)if(light.sig&&light.d>.3&&light.node.x>69&&light.node.x<71&&light.node.y>22&&light.node.y<23){
      const entry=events.find(e=>!e.sig&&Math.abs(e.s-light.s)<.001&&e.d<.001);
      if(entry)light.railAnchor=entry.node;
    }
    // A divided crossing can put the first junction on the near
    // rail and the signal on the far rail. Stage at the earlier of
    // their safe lines so the bus reserves both before entering.
    if(typeof RailGeometry!=='undefined')for(let i=1;i<events.length;i++){
      const entry=events[i-1],light=events[i],gap=light.s-entry.s;
      if(!light.sig||entry.sig||gap>.45||entry.dx*light.dx+entry.dy*light.dy<.98||railSetback(light)<=.045)continue;
      const back=railSetback(light)-gap;
      if(back>.045&&railSetback(entry)>.045){
        entry.setback=Math.max(entry.setback||0,back,railSetback(entry));
        if(entry.node.incoming?.some(edge=>edge.railOffset))entry.setback=Math.max(entry.setback,.60);
        // A trailer turns across the northbound coach before the far light.
        if(entry.node.x===54.17&&entry.node.y===25.01&&entry.dy<-.95)entry.setback=Math.max(entry.setback,.60);
        light.setback=Math.max(light.setback||0,entry.setback+gap);
        entry.splitLight=light;
        light.splitEntry=true;
      }
    }
    // A later junction may have a stop line upstream of the current
    // vertex. Keep the early exit valid for all remaining events.
    let lookahead=1;
    for(let i=events.length-1;i>=0;i--){
      lookahead=Math.max(lookahead,events[i].setback||0);
      events[i].lookahead=lookahead;
    }
    transitJunctions.set(path,{revision:junctionRevision,events});
    return events;
  }

  function returnPoseAvailable(bus,R){
    if(!bus.pendingReturn)return false;
    const candidate={...bus,r:bus.pendingReturn,s:0,bay:0},p=placeBus(candidate);
    if(!roadClear('bus',p.x,p.y,p.ang)||inCoachTurn(bus,bus.kind,p))return false;
    if(pedestrianClaimBlocksVehicle(candidate,bus.kind,p,0))return false;
    const size=VehicleGeometry.size(bus.kind),radius=Math.hypot(size.l,size.w);
    for(const q of nearbyVehicles(p.x,p.y,radius+.6,!!p.underground)){
      if(q.actor===bus)continue;
      if(vehicleFootprintsOverlap(bus.kind,p,q.kind,q.p))return false;
    }
    // Canvas/GL renderers cache the shared tram poses once per simulation
    // frame. Reuse that snapshot when present; do not synthesize positions.
    for(const tram of R&&Array.isArray(R.networkTrams)?R.networkTrams:[]){
      if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y))continue;
      const tramPose={x:tram.x,y:tram.y,ang:Math.atan2(tram.dy||0,tram.dx||0)};
      if(vehicleFootprintsOverlap(bus.kind,p,'tram',tramPose))return false;
    }
    if(R&&R.nearPeds&&R.nearPeds(p.x,p.y,radius+.12).some(q=>
      !q.gone&&q.state!=='inside'&&!q.boarding&&
      VehicleGeometry.intersectsDisc(bus.kind,q.x,q.y,.12,p.x,p.y,p.ang)))return false;
    const node=pedestrianJunction(p.x,p.y,!!p.underground);
    if(node){
      const owner=activeJunction(junctionId(node));
      if(owner&&owner.actor!==bus)return false;
      if(!claimJunction(bus,node,size.l+.22))return false;
      const record=activeJunction(junctionId(node));
      if(!record.movement)record.returnPath=candidate.r;
    }
    return true;
  }
  function startPendingReturn(bus){
    const p=placeBus({...bus,r:bus.pendingReturn,s:0,bay:0});
    const returnNode=pedestrianJunction(p.x,p.y,!!p.underground),keepId=returnNode?junctionId(returnNode):null;
    // The destination reservation is acquired before this transition. Drop
    // stale terminal claims only after that succeeds; otherwise a bus can
    // hold an abandoned crossing for the rest of the route.
    for(const id of [...(bus.junctions||[])]){
      const claim=activeJunction(id);
      if(claim?.actor===bus&&claim.movement?.returnClearance&&bus.r.returnPath===bus.pendingReturn){
        claim.clearAt=(bus.distance||0)+claim.movement.returnClearance;
      }else if(id!==keepId)releaseJunction(bus,id);
    }
    bus.r=bus.pendingReturn;bus.pendingReturn=null;bus.s=0;bus.wait=0;bus.stop=-1;
    bus.retired=false;bus.transitionBlocked=false;bus.fadeInRemaining=BUS_EXIT_FADE_SECONDS;
    bus.terminalHold=false;bus.bay=0;bus.dispatchWait=0;
  }

  function isBotevBox(node){
    return node&&(node.x===5.94&&node.y===40.21||node.x===5.81&&node.y===41.33);
  }
  function pairedRailExit(first,next){
    return first.sig&&first.node?.x===50.97&&first.node.y===70.1&&
      next?.node?.x===51.57&&next.node.y===69.13&&!next.sig&&next.s-first.s<1.3;
  }
  function trakiaTurn(event,b){
    if(event?.node?.x!==88.11||event.node.y!==20.26||event.dx>=-.95)return false;
    const c=activeJunction(junctionId(event.node))?.actor;
    if(c===b)return false;
    return c?.e?.sourceWayId==='23201620'||c?.prev?.sourceWayId==='23201620'||
      nearbyVehicles(event.node.x,event.node.y,1.5).some(({actor:a})=>
        a.e?.b===event.node&&a.e.sourceWayId==='23201620'&&a.next?.sourceWayId==='96644683');
  }
  // At a rail terminal the next stop line can sit on the return track.
  // Reserve the entire hairpin before leaving the first safe setback.
  function busApproachSpan(events,index,b,body){
    const first=events[index],exit=events[index+2],next=events[index+1];
    // A coach waiting for a turn from Trakia cannot clear the
    // preceding side street. Hold it before entering the short link.
    if(first.node?.x===89.21&&first.node.y===20.11&&trakiaTurn(next,b)&&
       next.s-first.s<2*body+.58+.22)return next.s-first.s;
    // A bus stopped at the unsignalled exit still overhangs the
    // northwestern rail. Reserve both boxes before crossing.
    if(pairedRailExit(first,next)&&b.dir===1){
      if(exit?.sig&&exit.node.x===51.15&&exit.node.y===69.28&&
         (b.r.networkReturn||b.r.throughReturn&&exit.s===b.r.len))return exit.s-first.s;
      return next.s-first.s;
    }
    // On Botev the ordinary signal line lies in the rail fan. Keep
    // southbound buses upstream until both junctions can be cleared.
    if(b.dir===1&&first.node?.x===5.94&&first.node.y===40.21&&
       next?.sig&&next.node.x===5.81&&next.node.y===41.33&&next.s-first.s<1.2)
      return next.s-first.s;
    if(b.dir===1&&b.r?.networkReturn&&first.sig&&!events[index+1]?.sig&&exit?.sig&&
       exit.s-first.s>body*2+.22&&exit.s-first.s<2&&first.dx*exit.dx+first.dy*exit.dy<0&&
       typeof RailGeometry!=='undefined'&&railSetback(first)>.045)return exit.s-first.s;
    return body*2+.22;
  }

  function closeSignalWindowClear(events,index,b,t){
    const first=events[index],body=VehicleGeometry.size(b.kind).l;
    const secondLight=events[index+2],span=busApproachSpan(events,index,b,body);
    const light=events[index+1];
    const staggered=secondLight?.sig&&secondLight.s-first.s<=body*2+.22;
    // A turn can use the same arrival prediction as a straight when
    // both lane sweeps are bounded and reserved. The route distance
    // already measures travel along the bend.
    const straight=light&&first.dx*light.dx+first.dy*light.dy>.999;
    const insideSplit=light&&first.splitLight===light&&b.s>first.s-body-first.setback+1e-6;
    const retry=!first.sig&&b.windowEntry===first&&clock-b.windowSince>=16&&light?.sig&&
      light.s-first.s<=span&&Number.isFinite(b.s)&&
      (insideSplit||!light.setback&&typeof RailGeometry!=='undefined'&&!railSetback(light))&&
      (straight||
       b.r?.networkReturn&&vehicleMovement(b,first.node,first)?.coachSweep&&
       vehicleMovement(b,light.node,light)?.coachSweep);
    // A terminating coach can be approaching from the opposite side
    // without owning either box. Its layover would block this turn.
    if(retry&&!straight&&!phase(light.sig,light.dx,light.dy,t).green){
      for(const q of nearbyVehicles(first.node.x,first.node.y,1.8,!!first.node.underground)){
        const other=q.actor;
        if(other===b||!other.r||other.r.len-other.s>2)continue;
        // A through service will not park, but its current body may
        // still occupy the turning lane during a predicted green.
        const end=placeBus(other.r.throughReturn?other:{...other,s:other.r.len});
        const dim=VehicleGeometry.size(other.kind);
        for(const event of [first,light]){
          const box=vehicleMovement(b,event.node,event).coachSweep;
          if(boxesOverlap(box,box,end,{halfLength:dim.l,halfWidth:dim.w,pad:GAP}))return false;
        }
      }
    }
    // A short unsignalled link may separate two lights whose green
    // phases never overlap. Predict the far phase only from a green
    // departure at the actual line, with all three boxes reserved
    // together below. Never predict through an extended rail setback.
    const split=first.sig&&light&&!light.sig&&staggered&&
      b.windowEntry===first&&clock-b.windowSince>=16&&
      phase(first.sig,first.dx,first.dy,t).green&&
      Math.abs(first.s-body-.045-b.s)<1e-6&&
      !first.setback&&!light.setback&&!secondLight.setback&&
      typeof RailGeometry!=='undefined'&&!railSetback(first)&&!railSetback(secondLight);
    const cruise=(split||!first.sig&&light?.sig&&(staggered||retry))&&b.dir===1&&Array.isArray(b.r?.stops)&&b.v>0&&
      (b.stopProfileSpeed??b.v)>=b.v-1e-8;
    // A window query describes departure from the first line even
    // when the caller is still planning from farther upstream.
    const entryLine=first.s-body-Math.max(.045,first.setback||0);
    const from=retry&&!staggered?Math.max(b.s,entryLine-b.v*.05):b.s;
    for(let i=index+1;i<events.length;i++){
      const next=events[i],gap=next.s-first.s;
      if(gap>span)break;
      if(!next.sig)continue;
      // A downstream light can turn green between stop lines. Predict
      // arrival only for a continuous run through reserved boxes. Each
      // stop line still checks the current phase before entry.
      if((cruise||span>body*2+.22)&&!b.r.stops.some(st=>st.s>from&&st.s<=next.s+body+.22)){
        const setback=insideSplit&&next===light ? .045 : Math.max(.045,railSetback(next));
        // The substep that crosses the line samples phase at its start.
        const arrival=Math.max(0,(next.s-body-setback-from)/b.v-.05);
        const clear=(next.s+body+.22-from)/b.v;
        if(clear-arrival>=16*.40||!phase(next.sig,next.dx,next.dy,t+arrival).green||
           !phase(next.sig,next.dx,next.dy,t+clear).green)return false;
        continue;
      }
      // A stopped bus can span both boxes. Enter the first only if the next
      // signal stays green for the minimum time needed to clear both.
      // At the coordinated Botev pair include the approach setback
      // and the fractional final interval before the rear clears.
      const botev=first.node?.x===7.92&&first.node.y===21.69&&next.node?.x===7.37&&next.node.y===21.93;
      const duration=(botev?next.s+body+.22-entryLine:gap+body*2+.22)/Math.max(.05,b.v);
      if(botev&&!phase(next.sig,next.dx*b.dir,next.dy*b.dir,t+duration).green)return false;
      for(let d=0;d<=duration+.001;d+=.25)if(!phase(next.sig,next.dx*b.dir,next.dy*b.dir,t+d).green)return false;
    }
    return true;
  }

  // Leave room for route 200 to turn left past N4 at Botev.
  function botevTurnSetback(bus,event){
    if(bus.r.id!=='N4:shape:1kz5mom'||event.node.x!==7.92||event.node.y!==21.69)return 0;
    for(const q of nearbyVehicles(event.node.x,event.node.y,1.8,false)){
      if(q.actor.r?.id==='200:shape:zhmkbj'&&q.p.uy<-.8)return .46;
    }
    return 0;
  }
  // The return turn at the Dondukov fork can leave a car across
  // the nose of a waiting coach. Preserve the normal line when clear.
  function forkSetback(event){
    if(event.node.x!==32.51||event.node.y!==28.19||event.dx<.95)return 0;
    for(const q of nearbyVehicles(event.node.x,event.node.y,.65,false)){
      const car=q.actor;
      if(car.e?.b===event.node&&car.next&&car.e.dx*car.next.dx+car.e.dy*car.next.dy<-.9)return .20;
    }
    return 0;
  }
  // At shared boundary terminals the opposing lanes taper to the same
  // point. Keep arrivals outside the taper while a departing coach is
  // still queued there, including its layover before changing direction.
  // A coach arriving after the Levski trailer has legally acquired
  // the lane-drop box must not enter the still-occupied rear sweep.
  // Wait outside the measured region, never trap a coach already in it.
  function levskiClaimCoachRoom(b,current,distance){
    if(!(distance>0)||b.dir!==1||current.underground||Math.hypot(current.x-50.16,current.y-70.78)>1.8)return distance;
    const id=junctionId({x:50.16,y:70.78}),held=junctionOwners.get(id),car=held?.actor;
    if(car?.kind!=='semi'||car.parking||!car.junctions?.has(id)||!car.e||
       !(car.e.sourceWayId==='280990331'&&car.next?.sourceWayId==='43699756'||
         car.e.sourceWayId==='43699756'&&car.prev?.sourceWayId==='280990331')||
       !followsSameDirection(current,car.e.dx,car.e.dy))return distance;
    const remaining=held.clearAt-car.distance,n=Math.ceil(remaining/.01);
    if(!(remaining>0&&n<=256&&remaining<=car.e.len-car.s+(car.next?.len||0)))return distance;
    const poses=[];
    for(let i=0;i<=n;i++)poses.push(carStepPose(car,remaining*i/n));
    const hits=p=>poses.some(q=>vehicleFootprintsOverlap(car.kind,q,b.kind,p,.025));
    if(hits(current))return distance;
    const steps=Math.ceil(distance/.005);
    for(let i=1;i<=steps;i++){
      const d=distance*i/steps;
      if(hits(placeBus({...b,s:Math.min(b.r.len,b.s+d)}))){
        b.queueBlockerId=car.id;
        return distance*(i-1)/steps;
      }
    }
    return distance;
  }
  function terminalQueueRoom(b,distance){
    const path=b.r,remain=path.len-b.s;
    if(!path.networkReturn||!path.returnPath?.sharedEntry||remain>1.55+distance||remain<1.55-1e-6)return distance;
    const [x,y]=path.pts.at(-1);
    for(const q of nearbyVehicles(x,y,1.3,false)){
      const other=q.actor,r=other.r;
      if(other===b||!r||q.kind!=='bus')continue;
      const departing=r.sharedEntry&&other.s<1;
      const turning=(r.networkReturn||r.returnPath?.sharedEntry)&&r.len-other.s<1;
      if(!departing&&!turning)continue;
      const [u,v]=departing?r.pts[0]:r.pts.at(-1);
      if(Math.hypot(u-x,v-y)<.02)return Math.max(0,remain-1.55);
    }
    return distance;
  }

  function busQueueRoom(b,current,ux,uy,distance,entry=null,record=false){
    // At a tunnel mouth the leader changes grade before its follower.
    // Keep checking buses on the same ramp across that transition.
    // A street above the tunnel must remain independent.
    if(b.r?.pts&&distance>0){
      const underground=!!current.underground;
      for(const span of StreetGeometry.busTunnels(b.r)){
        const boundary=underground?span.end:span.start;
        const ahead=boundary-b.s;
        if(ahead<0||ahead>gapFor('bus','bus')+distance)continue;
        for(const q of nearbyVehicles(current.x+ux*.35,current.y+uy*.35,.8,!underground)){
          // At the Skobelev entrance the car ahead can already
          // be underground when the trolleybus reaches the grade.
          if(!underground&&q.actor.e?.sourceWayId==='544840016'&&q.actor.s<1.1&&
             followsSameDirection(q.p,ux,uy)){
            const x=q.p.x-current.x,y=q.p.y-current.y,along=x*ux+y*uy;
            if(along>0&&Math.abs(y*ux-x*uy)<.45){
              const gap=Math.max(0,along-gapFor(b.kind,q.kind));
              if(record&&gap<distance)b.queueBlockerId=q.actor.id;
              distance=Math.min(distance,gap);
            }
          }
          if(q.kind!=='bus'||!q.actor.r?.pts||!followsSameDirection(q.p,ux,uy))continue;
          const dx=q.p.x-current.x,dy=q.p.y-current.y;
          if(dx*ux+dy*uy<=0)continue;
          const ax=ux+q.p.ux,ay=uy+q.p.uy,norm=Math.hypot(ax,ay);
          if(Math.abs(dy*ax-dx*ay)/norm>VehicleGeometry.size('bus').w*2+.01)continue;
          for(const other of StreetGeometry.busTunnels(q.actor.r)){
            const behind=q.actor.s-(underground?other.end:other.start);
            if(behind<0||behind>gapFor('bus','bus'))continue;
            const along=(dx*ax+dy*ay)/norm;
            if(Math.abs(ahead+behind-along)<.1)
              distance=Math.min(distance,Math.max(0,along-gapFor('bus','bus')));
          }
        }
      }
    }
    for(const q of nearbyVehicles(current.x+ux*.35,current.y+uy*.35,.8,!!current.underground)){
      // On the north entrance to the Levski roundabout a circulating
      // trailer reaches the coach lane before their headings align.
      // Keep the coach behind the entry until the trailer clears.
      const arc=q.actor.e;
      // On the southern entry the ring turns into the trolleybus lane.
      // Yield before the circulating vehicle aligns with the coach.
      if(arc?.round&&ux>0&&uy<-.7&&(
         arc.sourceWayId==='679010800'&&arc.sourceSegment===1&&q.actor.next?.sourceWayId==='1151004370'||
         arc.sourceWayId==='1151004370'&&q.actor.prev?.sourceWayId==='679010800'&&
           q.actor.s<VehicleGeometry.size(q.kind).l+.1)){
        const node=arc.sourceWayId==='1151004370'?arc.a:arc.b;
        const dx=node.x-current.x,dy=node.y-current.y;
        const ahead=dx*ux+dy*uy;
        if(ahead>0&&Math.abs(dx*uy-dy*ux)<.35){
          const room=Math.max(0,ahead-VehicleGeometry.size(b.kind).l-.2);
          if(record&&room<distance)b.queueBlockerId=q.actor.id;
          distance=Math.min(distance,room);
        }
      }
      // At Levski a right-turning leader swings its tail across the
      // trolleybus lane after its heading stops matching the approach.
      if(record&&uy<-.8&&q.actor.junctions?.size&&
         ((arc?.sourceWayId==='287905046'&&q.actor.next?.sourceWayId==='1189701283')||
          (arc?.sourceWayId==='1189701283'&&q.actor.prev?.sourceWayId==='287905046'&&q.actor.s<.55))){
        const dx=q.p.x-current.x,dy=q.p.y-current.y,along=dx*ux+dy*uy;
        const room=Math.max(0,along-gapFor(b.kind,q.kind)-.10);
        if(along>0&&Math.abs(dx*uy-dy*ux)<.38&&room<distance){
          distance=room;
          b.queueBlockerId=q.actor.id;
        }
      }
      if(q.kind==='semi'&&arc?.round&&arc.sourceWayId==='480520074'&&
         q.actor.next?.sourceWayId==='676214284'){
        const dx=arc.b.x-current.x,dy=arc.b.y-current.y;
        const ahead=dx*ux+dy*uy;
        if(ahead>0&&Math.abs(dx*uy-dy*ux)<.35&&arc.len-q.actor.s<1.1)
          distance=Math.min(distance,Math.max(0,ahead-VehicleGeometry.size(b.kind).l-.2));
      }
      // The short feeder converges before the cab rotates parallel
      // to the coach. Respect the merge owner throughout that turn.
      if(q.kind==='semi'&&q.actor.e?.sourceWayId==='19790611'&&q.actor.next?.sourceWayId==='907861145'&&
         q.actor.junctions?.has(junctionId(q.actor.e.b))){
        const along=(q.p.x-current.x)*ux+(q.p.y-current.y)*uy;
        if(along>0)distance=Math.min(distance,Math.max(0,along-gapFor(b.kind,q.kind)));
      }
      if(q.actor===b||!followsSameDirection(q.p,ux,uy))continue;
      // Clipping can leave two converging exits with separate endpoints.
      // A departing car still occupies its lane until retirement completes.
      if(!entry&&distance>0&&arc&&!q.actor.next&&boardEdge(arc.b)&&
         arc.len-q.actor.s<.8&&b.r.len-b.s<.8&&
         (q.p.x-current.x)*ux+(q.p.y-current.y)*uy>0){
        const end=b.r.pts.at(-1);
        if(Math.min(end[0],end[1],GRID-end[0],GRID-end[1])<.02){
          const projected=placeBus({...b,s:Math.min(b.r.len,b.s+distance)});
          if(vehicleFootprintsOverlap(b.kind,projected,q.kind,q.p,.025)&&
             !vehicleFootprintsOverlap(b.kind,current,q.kind,q.p,0))return 0;
        }
      }
      // Cars beyond the entry on a diverging leg can project back
      // into this lane. Their clearance belongs to the exit checks.
      if(entry&&(q.p.x-entry.x)*ux+(q.p.y-entry.y)*uy>0)continue;
      // Measure the lane gap along the shared tangent on bends. Using
      // only the follower heading can put the leader outside the lane.
      const dx=q.p.x-current.x,dy=q.p.y-current.y;
      const ax=ux+(q.p.ux??Math.cos(q.p.ang)),ay=uy+(q.p.uy??Math.sin(q.p.ang));
      const norm=Math.hypot(ax,ay),along=(dx*ax+dy*ay)/norm,cross=Math.abs(dy*ax-dx*ay)/norm;
      const width=VehicleGeometry.size(q.kind).w+VehicleGeometry.size(b.kind).w+.01;
      // Northbound at Botev, the bus and the outer car lane converge
      // as they approach the median. Stay behind a leader on the taper
      // before its rear corner starts to swing across the coach nose.
      if(record&&uy<-.95&&arc?.sourceWayId==='658247780'&&along>0&&cross<.38){
        const room=Math.max(0,along-gapFor(b.kind,q.kind)-.10);
        if(room<distance){distance=room;b.queueBlockerId=q.actor.id;}
      }
      // A returning coach can swing into the lane before the two
      // centre lines align. Follow its rear through the entry bend.
      if(record&&q.kind==='bus'&&(q.actor.r?.reverseOf||q.actor.r?.networkReturn)&&q.actor.s<.45&&
         along>0&&along<gapFor('bus','bus')+distance&&cross>=width&&cross<.55){
        const ahead=placeBus({...q.actor,s:Math.min(q.actor.r.len,q.actor.s+.35)});
        if(Math.abs((ahead.x-current.x)*uy-(ahead.y-current.y)*ux)<width){
          b.queueBlockerId=q.actor.id;
          distance=Math.min(distance,Math.max(0,along-gapFor('bus','bus')));
        }
      }
      // When the car reached the inside stop line first, leave its
      // right turn open even where the two straight lanes just clear.
      const car=q.actor;
      // Trolleybus 1 converges on the waiting Levski trailer from
      // the adjacent strip before the mapped centre lines meet.
      if(car.kind==='semi'&&car.e?.sourceWayId==='503016664'&&car.next?.round&&along>0&&cross<width+.16)
        distance=Math.min(distance,Math.max(0,along-gapFor(b.kind,q.kind)));
      const turning=along>0&&cross<width+.015&&dy*ux-dx*uy<0&&
        car.e?.b.junction&&car.next&&(car.waitReason==='junction'||car.waitReason==='crossing')&&
        car.e.dx*car.next.dy-car.e.dy*car.next.dx>.35;
      // Trolleybus 11 runs alongside the southbound feeder before
      // the truck lane bends across its cab. Allow for the trailer
      // before it swings into the common strip.
      const merging=car.kind==='semi'&&
        (car.e?.sourceWayId==='676214282'||car.next?.sourceWayId==='676214282'||car.e?.sourceWayId==='676214284')&&
        cross<width+.22;
      // A vehicle braking for a tram at the Praga taper can straddle
      // the coach lane. Include the projected front and rear corners of
      // both bodies when their headings differ at this merge.
      const taper=arc?.sourceWayId==='544840019'&&arc.len-car.s<.8&&
        cross<width+(VehicleGeometry.size(q.kind).l+VehicleGeometry.size(b.kind).l)*
          Math.abs(Math.sin((current.ang-q.p.ang)*.5));
      // A leading vehicle on Skobelev shifts right at the tunnel.
      // Compare its receiving lane with the coach before the blend starts.
      const portal=arc?.sourceWayId===SKOBELEV_THROUGH&&car.next?.sourceWayId==='1327924318'&&
        arc.len-car.s<1.1&&cross<width+.1&&
        Math.abs((current.y-car.next.a.y)*car.next.dx-(current.x-car.next.a.x)*car.next.dy-
          laneOffset(car.next,car.lane,car.kind).off)<width;
      // On the Nansen approach the two coach lanes converge between
      // samples. Check the actual next footprint before the lateral
      // shift carries a follower inside the standing queue.
      const mergingCoach=record&&distance>0&&q.kind==='bus'&&cross>=width&&cross<width+GAP&&
        along>0&&along<gapFor(b.kind,q.kind)+distance&&
        vehicleFootprintsOverlap(b.kind,placeBus({...b,s:b.s+distance*b.dir}),q.kind,q.p,.012)&&
        !vehicleFootprintsOverlap(b.kind,current,q.kind,q.p,0);
      const coveredMerge=current.underground&&arc&&skobelevTunnel(arc)&&cross<.40;
      if(along>0&&along<1.6&&(cross<width||coveredMerge||turning||merging||taper||portal||mergingCoach)){
        const room=Math.max(0,along-gapFor('bus',q.kind));
        if(room<distance){
          if(entry)b.approachBlockerId=q.actor.id;
          else if(record)b.queueBlockerId=q.actor.id;
          distance=room;
        }
      }
    }
    return distance;
  }

  function reserveBusApproach(bus,events,index,body,R,t){
    bus.approachBlock=null;
    bus.approachBlockerId=null;
    const first=events[index],held=activeJunction(junctionId(first.node));
    if(held?.actor===bus)return true;
    // A red light can separate the first approach check from the
    // actual departure. Recheck both rails on green before committing
    // to the bend, including the cab leaving the UASG platform.
    if(first.node.x===58.52&&first.node.y===78.25&&first.dx>.7&&first.dy<-.4&&
       R?.networkTrams?.length&&bus.v>0&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const movement=vehicleMovement(bus,first.node,first);
      const reach=first.s-bus.s+body+.8,seconds=reach/bus.v+.25;
      const shape=VehicleGeometry.size('tram');
      for(const tram of R.networkTrams){
        if(tram.source!=='sim'||tram.yieldingTo===bus.id||
           Math.hypot(tram.x-first.node.x,tram.y-first.node.y)>2+seconds*tram.speed)continue;
        const arc=Trams.departureSweep(tram,seconds,true);
        const box={halfWidth:shape.w,halfLength:shape.l,pad:0};
        if(arc.some(q=>movement.railPoses?.some(p=>boxesOverlap(p,p,q,box)))){
          bus.approachBlock='tram';return false;
        }
      }
    }
    // Give the second westbound coach a chance to follow the first
    // through this green. A fresh request expires after four seconds.
    // The usual signal, queue and exit checks still govern both legs.
    if(first.node.x===68.66&&first.node.y===47.38&&first.dx>.6&&first.dy>.5&&
       nearbyVehicles(first.node.x,first.node.y,1.3,false).some(q=>{
         const other=q.actor,wait=other.signalQueue;
         if(!wait||other.retired||wait.path!==other.r||other.dir!==1||
            q.p.ux>=-.6||clock-wait.since>=4||Math.abs(other.s-wait.s)>1e-6)return false;
         const ev=wait.events[wait.index];
         return ev.node.x===first.node.x&&ev.node.y===first.node.y&&phase(ev.sig,ev.dx,ev.dy,t).green;
       })){bus.approachBlock='yield';return false;}
    // On Tsar Osvoboditel a car can clear the ordinary junction box
    // while its rear still crosses the northbound trolleybus chord.
    // Check the receiving lane without delaying unrelated approaches.
    if(first.node.x===68.66&&first.node.y===47.38&&first.dy<-.95){
      for(const q of nearbyVehicles(first.node.x,first.node.y,1.3,false)){
        const c=q.actor;
        if(c.e?.sourceWayId!=='53562668'||c.e.direction!=='reverse'||c.s>1.15)continue;
        for(let i=0;i<=12;i++){
          const pose=placeBus({r:bus.r,kind:bus.kind,s:bus.s+.04*i,bay:bus.bay});
          if(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,q.p,bus.kind,pose,.015))continue;
          bus.approachBlock='junction';bus.approachBlockerId=c.id;
          return false;
        }
      }
    }
    // A leader stopped between a rail setback and the junction needs
    // this same claim to leave. Exit checks alone look beyond it.
    if(first.sig&&bus.r?.pts&&first.s-bus.s>body+.045+1e-6){
      const p=placeBus(bus),reach=first.s-bus.s;
      if(busQueueRoom(bus,p,p.ux,p.uy,reach,first.node)<reach){
        bus.queueBlockerId=bus.approachBlockerId;
        bus.approachBlock='queue';return false;
      }
    }
    if(!closeSignalWindowClear(events,index,bus,t)){
      if(bus.windowEntry!==first){bus.windowEntry=first;bus.windowSince=clock;}
      bus.approachBlock='signal-window';return false;
    }
    // Opposite approaches share the terminal hairpin. A fresh
    // through service can occupy both boxes just before the waiting
    // coach gets a green. Give the older queue first opportunity.
    if(pairedRailExit(first,events[index+1])){
      // Bound the courtesy wait to two cycles even if the older
      // approach remains blocked by a tram or a downstream queue.
      bus.terminalSince??=clock;
      const corner=events[index+1].node;
      for(const q of nearbyVehicles(corner.x,corner.y,1,false)){
        // A queued coach may be behind a car taking the same
        // signal link. Allow the head of that queue to clear first.
        const car=q.actor;
        if(car.e&&car.v>0&&car.stuck>=SIGNAL_CYCLE&&terminalSignalTurn(car.e,car.next)&&
           car.e.b===corner&&!car.junctions?.size&&clock-bus.terminalSince<16&&
           clock-car.stuck<bus.terminalSince){
          // A coach queued behind the lead car loses the same green.
          // Give that queue a chance after one cycle instead of two.
          // Beyond the immediate queue, require a coach behind
          // this car in the same approach corridor.
          const priorityDue=car.stuck>=2*SIGNAL_CYCLE||nearbyVehicles(q.p.x,q.p.y,2,false).some(x=>{
            if(x.kind!=='bus'||x.actor.waitReason!=='queue'||!followsSameDirection(x.p,car.e.dx,car.e.dy))return false;
            const dx=q.p.x-x.p.x,dy=q.p.y-x.p.y;
            return Math.hypot(dx,dy)<=1+x.r||
              dx*car.e.dx+dy*car.e.dy>0&&Math.abs(dy*car.e.dx-dx*car.e.dy)<.4;
          });
          if(!priorityDue)continue;
          const link=car.next,remain=car.e.len-car.s;
          if(Math.abs(remain-entryStopLine(car.e,link,VehicleGeometry.size(car.kind).l,remain))<1e-6){
            const duration=(remain+link.len)/car.v+.35;
            // The coach can occupy both boxes for five seconds.
            for(let dt=0;dt<=5;dt+=.25)if(phase(link.b.signal,link.dx,link.dy,t+dt).green&&
               phase(link.b.signal,link.dx,link.dy,t+dt+duration).green){
              bus.approachBlock='yield';return false;
            }
          }
        }
        const other=q.actor,entry=other.windowEntry;
        if(!entry||entry.node!==corner||entry.sig||other===bus||other.retired||
           other.junctions?.size||other.wait>0||other.dir!==1||
           clock-other.windowSince<16||other.windowSince>=bus.terminalSince||
           clock-bus.terminalSince>=32)continue;
        const path=busJunctionEvents(other.r),j=path.indexOf(entry);
        if(j<0||!path[j+1]?.sig||!vehicleMovement(other,corner,entry)?.terminalApproach)continue;
        for(let dt=0;dt<=3;dt+=.25)if(closeSignalWindowClear(path,j,other,t+dt)){
          bus.approachBlock='yield';return false;
        }
      }
    }
    const group=[],span=busApproachSpan(events,index,bus,body);
    for(let i=index;i<events.length;i++){
      const e=events[i];if(e.s-first.s>span)break;
      if(!group.some(q=>junctionId(q.node)===junctionId(e.node)))group.push(e);
    }
    for(const e of group){
      if(!downstreamSpace(e.node,e.dx,e.dy,body+.22,bus)){bus.approachBlock='downstream';return false;}
      if(!downstreamJunctionSpace(bus,e.node,e.dx,e.dy,body+.22,R))return false;
    }
    // The approach tangent can point across the exit on a bend. Check
    // the actual release pose against vehicles queued on the outgoing leg.
    for(const event of group){
      if(!bus.r?.pts)continue;
      const s=event.s+body+.22;
      const exit=bus.r.throughReturn&&s>bus.r.len?
        placeBus({...bus,r:bus.r.returnPath,s:s-bus.r.len,bay:0}):placeBus({...bus,s,bay:0});
      // A clipped terminal can fall inside the reservation. A leader
      // may clear the parked footprint but still leave less than the
      // following gap, stranding the bus short of its layover while
      // the same reservation prevents that leader from departing.
      if(s>bus.r.len&&!bus.r.throughReturn){
        // A diagonal leader may leave the lane at the endpoint but
        // still block the final part of the bend.
        const reach=Math.min(bus.r.len-event.s,body);
        const approach=placeBus({...bus,s:bus.r.len-reach,bay:0});
        if(busQueueRoom(bus,approach,approach.ux,approach.uy,reach)<reach||
           busQueueRoom(bus,exit,exit.ux,exit.uy,1e-6)<1e-6){
          bus.approachBlock='downstream';return false;
        }
      }
      for(const q of nearbyVehicles(exit.x,exit.y,body+.2,!!exit.underground)){
        if(q.actor===bus||!followsSameDirection(q.p,exit.ux,exit.uy))continue;
        if(vehicleFootprintsOverlap(bus.kind,exit,q.kind,q.p,GAP)){
          bus.approachBlockerId=q.actor.id;
          bus.approachBlock='downstream';return false;
        }
      }
    }
    const prior=new Set(bus.junctions||[]);
    group.sort((a,b)=>junctionId(a.node).localeCompare(junctionId(b.node)));
    for(const e of group){
      if(!reserveVehicleCrossing(bus,e.node,(e.s-bus.s)*bus.dir,body,R,e)){
        for(const id of bus.junctions||[])if(!prior.has(id))releaseJunction(bus,id);
        return false;
      }
    }
    // Only grant following protection after the entire group commits.
    for(const e of group){
      const claim=junctionOwners.get(junctionId(e.node));
      if(claim?.movement?.railMerge)bus.railMergeEnd=claim.clearAt+2*body;
      // A northbound network return from the diagonal crosses the
      // through lane again with its rear after straightening. Keep
      // the green queue at its existing line until that corner clears.
      if(claim?.actor===bus&&bus.r.networkReturn&&e.node.x===24.46&&e.node.y===91.02&&e.dx<-.9)
        claim.clearAt=Math.max(claim.clearAt,(bus.distance||0)+e.s-bus.s+body+.44);
    }
    return true;
  }

  // After missing a green because of rail traffic, ask approaching
  // simulated trams to leave a gap for the next green. Trams already
  // inside the sweep keep priority. All ordinary entry checks still run.
  const railGaps=new Map();
  function requestRailGap(b,events,index,t,body,R){
    const e=events[index];
    if(!e.sig||e.node.underground||b.dir!==1||b.missedRail!==e||railGaps.has(b)||
       phase(e.sig,e.dx,e.dy,t).green||!phase(e.sig,e.dx,e.dy,t+2).green||
       (!pairedRailExit(e,events[index+1])&&events[index+1]?.s-e.s<=busApproachSpan(events,index,b,body))||
       !downstreamSpace(e.node,e.dx,e.dy,body+.22,b))return;
    const m=vehicleMovement(b,e.node,e);
    // Give a queued through service one green window after a missed
    // cycle. An occupied track stays open for trams to leave. Only new
    // arrivals yield, and admission still checks all three junctions.
    if(b.r.terminalBend&&pairedRailExit(e,events[index+1])&&m?.railPoses){
      if(clock-b.railWaitStart<12||!downstreamJunctionSpace(b,e.node,e.dx,e.dy,body+.22,R))return;
      const turns=events.slice(index,index+3).map(q=>vehicleMovement(b,q.node,q));
      if(turns.length!==3||!turns.every(q=>q?.railPoses))return;
      railGaps.set(b,{turns,until:clock+6,clearAt:(b.distance||0)+e.s-b.s+body+.22});
      b.missedRail=null;
      return;
    }
    if(!(m?.coachSweep||e.splitEntry&&m?.coach)||m.coachPath||b.r.stops.some(st=>st.s>b.s&&st.s<=e.s+body+.22))return;
    // After three missed cycles on a paired crossing let the occupying
    // simulated tram finish while holding the next arrival outside.
    // Admission still checks both boxes and the current tram footprint.
    const queuedPair=pairedRailExit(e,events[index+1])&&clock-b.railWaitStart>=48;
    if(!downstreamJunctionSpace(b,e.node,e.dx,e.dy,body+.22,R))return;
    const size=VehicleGeometry.size('tram'),shape={halfLength:size.l,halfWidth:size.w,pad:.085};
    // On the first retry protect only an imminent conflict. A later
    // arrival keeps priority until we have actually lost a full cycle.
    let imminent=false;
    const untilGreen=16*(1-signalProgress(e.sig,e.dx,e.dy,t));
    for(const tr of R?.networkTrams||[]){
      if(Math.hypot(tr.x-m.coach.x,tr.y-m.coach.y)>3)continue;
      const pose={x:tr.x,y:tr.y,ang:Math.atan2(tr.dy,tr.dx)};
      if(boxesOverlap(m.coach,m.coach,pose,shape)){
        if(!queuedPair||tr.source!=='sim'||tr.stopped)return;
        continue;
      }
      if(tr.source==='sim'&&!tr.stopped&&tr.speed>0&&tr.straightAhead>untilGreen*tr.speed&&
         Math.abs(Math.cos(m.coach.ang-pose.ang))<=.5&&
         boxesOverlap(m.coach,m.coach,{...pose,x:tr.x+untilGreen*tr.speed*tr.dx,y:tr.y+untilGreen*tr.speed*tr.dy},shape))
        imminent=true;
    }
    if(!imminent&&clock-b.railWaitStart<16)return;
    b.missedRail=null;
    railGaps.set(b,{m,until:clock+5,clearAt:(b.distance||0)+e.s-b.s+body+.22});
  }
  function holdsForCoach(current,distance,poseAt,tram){
    for(const [b,{m,turns,botevMerge}] of railGaps){
      if(turns){
        const anchor=turns[0].railPoses[0];
        if(Math.hypot(current.x-anchor.x,current.y-anchor.y)>4)continue;
        const size=VehicleGeometry.size('tram'),shape={halfLength:size.l,halfWidth:size.w,pad:0};
        const hits=p=>(!botevMerge||Math.sin(p.ang)<=-.28)&&
          turns.some(turn=>turn.railPoses.some(q=>boxesOverlap(q,q,p,shape)));
        if(hits(current))continue;
        const steps=Math.ceil(distance/.01);
        for(let i=1;i<=steps;i++)if(hits(poseAt(distance*i/steps))){
          if(b.e)tram.yieldingTo=b.id;
          return true;
        }
        continue;
      }
      if(Math.hypot(current.x-m.coach.x,current.y-m.coach.y)>3||
         Math.abs(Math.cos(m.coach.ang-current.ang))>.5)continue;
      const size=VehicleGeometry.size('tram'),shape={halfLength:size.l,halfWidth:size.w,pad:.085};
      const hits=p=>boxesOverlap(m.coach,m.coach,p,shape);
      if(!hits(current)&&hits(poseAt(distance))){
        tram.yieldingTo=b.id;
        return true;
      }
    }
    return false;
  }

  // At a wide rail crossing a turning bus can change heading before
  // its rear clears. Respect the same sweep that admitted the bus,
  // allowing trams already inside that sweep to leave.
  function enteringRailTurn(current,distance,poseAt){
    const dim=VehicleGeometry.size('tram'),shape={halfLength:dim.l,halfWidth:dim.w,pad:0};
    for(const id of railTurns){
      const claim=activeJunction(id);
      if(!claim||claim.clearAt==null)continue;
      const m=claim.movement,b=movementBounds(m),r=Math.hypot(dim.l,dim.w)+distance+(Math.SQRT2-1)*m.radius;
      if(current.x<b.x0-r||current.x>b.x1+r||current.y<b.y0-r||current.y>b.y1+r)continue;
      const hits=p=>m.railExtraPoses?.some(q=>boxesOverlap(q,q,p,shape))||
        (m.railPoses?m.railPoses.some(q=>boxesOverlap(q,q,p,shape)):
        m.railSweep?boxesOverlap(m.railSweep,m.railSweep,p,shape):
        m.segments.some((seg,i)=>m.strips?.[i]?
          boxesOverlap(m.strips[i],m.strips[i],p,shape):segmentHitsBox(seg,p,shape,m.radius)));
      if(hits(current)){
        // A following tram may already be inside the approach sweep
        // when the coach takes the green. Keep following the actual
        // body as the coach turns away from the shared track.
        if(!m.railPoses||!claim.actor.r)continue;
        const coach=placeBus(claim.actor);
        const touches=p=>vehicleFootprintsOverlap('tram',p,claim.actor.kind,coach,.075);
        if(touches(current))continue;
        const steps=Math.ceil(distance/.01);
        for(let i=1;i<=steps;i++)if(touches(poseAt(distance*i/steps)))return true;
        continue;
      }
      const n=Math.ceil(distance/.01);
      for(let i=1;i<=n;i++)if(hits(poseAt(distance*i/n)))return true;
    }
    return false;
  }
  // A reserved bus can be delayed by a queue after entering the tracks.
  // Leave more than the coach's .06 clearance so it can still depart.
  function tramCrossingRoom(current,distance,poseAt,tram=null){
    if(railTurns.size&&enteringRailTurn(current,distance,poseAt))return 0;
    if(tram&&railGaps.size&&holdsForCoach(current,distance,poseAt,tram))return 0;
    // On the southbound Praga bend a tram needs room behind the
    // short signal link so the leader can reserve its turn on green.
    const praga=current.x<4&&current.y>57&&current.y<64&&Math.sin(current.ang)>.8;
    // A southbound cab reaches the reserved Botev exit before it is
    // within a single tram length of the vehicle waiting at the light.
    const botev=current.x>5&&current.x<8&&current.y>37&&current.y<41&&Math.sin(current.ang)>.8;
    for(const q of nearbyVehicles(current.x,current.y,(botev?2.5:praga?1.85:1.1)+distance)){
      // Check the actual cab before applying the longer approach buffers.
      // A stalled vehicle can still be on the tracks after its reservation
      // ends. The ordinary following/merge logic below owns headway.
      // Do not block a tram for nearby cars in nonintersecting lanes.
      if(tram&&distance>0&&q.actor.source!=='live'&&q.actor.source!=='stale'&&
         Math.hypot(current.x-q.p.x,current.y-q.p.y)<=.76+q.r+distance&&
         !vehicleFootprintsOverlap('tram',current,q.kind,q.p,0)){
        const n=Math.ceil(distance/.01);
        for(let i=1;i<=n;i++){
          if(!vehicleFootprintsOverlap('tram',poseAt(distance*i/n),q.kind,q.p,0))continue;
          tram.yieldingTo=q.actor.id;
          distance=distance*(i-1)/n;
          break;
        }
      }
      const alignment=Math.cos(q.p.ang-current.ang);
      // On long shared track (e.g. Hristo Smirnenski) a road queue
      // can form well before a junction. Hold the following tram outside
      // the car's own .06 rail exclusion so the leader can pull away.
      if(q.kind!=='bus'){
        const e=q.actor.e;
        // At Botev the merge still covers the rear of a northbound
        // vehicle waiting on red. A westbound tram must leave its exit
        // open. Reuse the strip that will protect the car on green.
        if(e?.sourceWayId==='904431778'&&q.actor.next?.sourceWayId==='287247457'&&
           (botev||(tram?.path?.terminal&&tram.dir!==tram.path.terminal)||
            (tram?.path?.northBend&&Math.cos(current.ang)<-.8&&
             e.len-q.actor.s<VehicleGeometry.size(q.kind).l+.31-1e-6))&&
           q.actor.junctions?.size&&activeJunction(junctionId(e.a))?.actor===q.actor){
          const sweep=vehicleMovement(q.actor,e.b).railSweep;
          const size=VehicleGeometry.size('tram'),shape={halfLength:size.l,halfWidth:size.w,pad:0};
          // Let a tram already inside finish crossing.
          if(sweep&&!boxesOverlap(sweep,sweep,current,shape)){
            const steps=Math.ceil(distance/.01);
            for(let i=1;i<=steps;i++){
              if(!boxesOverlap(sweep,sweep,poseAt(distance*i/steps),shape))continue;
              distance=distance*(i-1)/steps;
              break;
            }
          }
        }
        // Serdika, Pencho Slaveykov and Todor Aleksandrov medians straddle tracks.
        // On the eastbound exit a trailer can still span the far rail
        // until its distance-based junction claim expires.
        // At the northern crossing the road claim may expire before
        // the trailer clears the transverse rail. Keep the crossing
        // protected by its physical footprint through the exit.
        const transverseExit=e?.sharedTrack&&tram?.path?.northCrossing?.arm==='east-west'&&
          Math.abs(alignment)<.5&&q.actor.s<VehicleGeometry.size(q.kind).l+.5;
        // The Levski feeder curves off the track before its queue
        // clears the rail. The previous junction claim can already
        // have expired while the rear still occupies the crossing.
        const terminalExit=e?.sourceWayId==='1510873265';
        // Preserve the northbound turn if the car has entered on a
        // clear signal but the downstream queue stalls during the merge.
        const turningNorth=botevNorthTurn(e,q.actor.next)&&
          e.len-q.actor.s<entryStopLine(e,q.actor.next,VehicleGeometry.size(q.kind).l)-1e-6||
          botevNorthTurn(q.actor.prev,e)&&q.actor.s<.55;
        const pirotskaTurn=e?.sourceWayId==='672925846'&&q.actor.next?.sourceWayId==='288281160'&&
          activeJunction(junctionId(e.b))?.actor===q.actor||
          q.actor.prev?.sourceWayId==='672925846'&&e?.sourceWayId==='288281160'&&q.actor.s<.55&&
          activeJunction(junctionId(e.a))?.actor===q.actor;
        const median=turningNorth||pirotskaTurn||terminalExit||transverseExit||(levskiMedian(e)||e?.sourceWayId==='566099550'||e?.sourceWayId==='672999662'||e?.sourceWayId==='671910669'||
          e?.sourceWayId==='300225753'||e?.sourceWayId==='280653325')&&q.actor.prev&&
          q.actor.junctions?.size&&activeJunction(junctionId(e.a))?.actor===q.actor;
        // The Pirotska turnback shares a lane even on the two-lane
        // approach. The footprint sweep excludes adjacent traffic.
        // TM55 also follows a curved approach to the signal.
        // The diagonal Pirotska feeder shares the bend with TM22
        // and TM56. Include their changing heading while following
        // the queue, then test each swept footprint as on straight track.
        const northernLink=praga&&e?.sourceWayId==='672354312';
        const feeder=northernLink||e?.sourceWayId==='672971956'||e?.sourceWayId==='511717872';
        // On the short Dondukov signal link a car can already be
        // steering across the rails. Still test its swept footprint.
        // The long arm converges at about 20 degrees. Its stopped
        // leader may already occupy the shared lane before the join.
        const merging=e?.sourceWayId==='22893228'&&q.actor.next?.sourceWayId==='1429173845'&&
          q.actor.s>e.len-entryStopLine(e,q.actor.next,VehicleGeometry.size(q.kind).l);
        // The nose can already face north while the rear is still on
        // the westbound track. Follow the occupied approach through
        // the whole turn, including the last part past 45 degrees.
        const signalTurn=e?.sourceWayId==='951273141';
        const approachAlignment=signalTurn?Math.max(alignment,e.dx*Math.cos(current.ang)+e.dy*Math.sin(current.ang)):alignment;
        const alignmentLimit=merging||signalTurn ? .65 : feeder ? .82 : .98;
        if(!e||(!median&&(approachAlignment<alignmentLimit||
           (q.p.x-current.x)*e.dx+(q.p.y-current.y)*e.dy<=0)))continue;
        // A trailer at the second Botev signal still occupies the track
        // on the short connector before the shared southbound lane.
        // Eastbound TM22 shares the inner Dondukov lane with trailers
        // even after they release the junction behind them.
        // TM55 shares the inner southbound lane on Maria Luiza before
        // Todor Aleksandrov. Leave room for a queued trailer to restart.
        const shared=sharedRailLane(e)||sharedRailLink(q.actor);
        // TM33 shares the inner Botev lane with through traffic.
        // On Dondukov, TM56 must also clear the turn reservation
        // behind the short signal approach so its leader can depart.
        const dondukov=merging||e.sourceWayId==='672127623'||e.sourceWayId==='672180402'||e.sourceWayId==='546580466'||
          e.sourceWayId==='951273141'||e.sourceWayId==='1429173845';
        const pirotska=feeder||e.sourceWayId==='672925846'||pirotskaApproach(e,q.actor.next);
        // TM30 follows the queue past Pencho Slaveykov even on the
        // short segment immediately beyond the two signals.
        const pencho=e.sourceWayId==='157694430'||e.sourceWayId==='1005303927';
        // A tram following the Evlogi turn reaches the tail of the
        // signal queue on the short Dragan Tsankov median.
        const tsankov=e.sourceWayId==='603512959'&&e.direction==='forward';
        if(!median&&!shared&&!tsankov&&!dondukov&&!pencho&&e.sourceWayId!=='658247782'&&!pirotska)continue;
        // Allow the rear corner to swing clear on the first step of green.
        const gap=levskiMedian(e) ? .14 : northernLink ? .75 : dondukov ? .35 : .085;
        if(vehicleFootprintsOverlap('tram',current,q.kind,q.p,gap)){
          // A turning car may enter the Dondukov buffer between steps.
          // Hold before physical contact while the car clears the tracks.
          if((turningNorth||pirotskaTurn||merging||terminalExit||transverseExit||e.sourceWayId==='951273141')&&!vehicleFootprintsOverlap('tram',current,q.kind,q.p,0)){
            if(tram)tram.yieldingTo=q.actor.id;
            return 0;
          }
          continue;
        }
        const steps=Math.ceil(distance/.01);
        for(let i=1;i<=steps;i++){
          if(!vehicleFootprintsOverlap('tram',poseAt(distance*i/steps),q.kind,q.p,gap))continue;
          distance=distance*(i-1)/steps;
          if(tram)tram.yieldingTo=q.actor.id;
          break;
        }
        continue;
      }
      if(!q.actor.r?.pts)continue;
      // A shared-track coach can be stopped at a signal before it owns
      // the junction. Compare progress on the common heading at bends.
      const wasLeader=tram?.previousLeader&&tram.previousLeader===q.actor.id;
      const pairedWait=isBotevBox(q.actor.windowEntry?.node);
      const railWait=q.actor.waitReason==='rail-crossing'||pairedWait||wasLeader;
      const following=(q.actor.railMergeEnd>q.actor.distance||q.actor.waitReason==='signal'||railWait)&&alignment>.95&&
        (q.p.x-current.x)*(Math.cos(current.ang)+Math.cos(q.p.ang))+
        (q.p.y-current.y)*(Math.sin(current.ang)+Math.sin(q.p.ang))>0;
      // At the northern Botev merge an eastbound tram curves onto
      // the southbound coach lane. Only the turning branch yields.
      const fork=q.p.x>5.6&&q.p.x<6.4&&q.p.y>28&&q.p.y<30&&q.p.uy>.95&&
        current.x<q.p.x&&Math.cos(current.ang)>.4;
      // Positano: the coach and the following tram need the same
      // junction exit. Leave enough clearance for the coach to claim it.
      const positano=following&&railWait&&q.p.uy>.98&&q.p.x>5.7&&q.p.x<5.9&&
        q.p.y>30.95&&q.p.y<31.15;
      let crossing=fork||positano;
      if(following&&!crossing){
        const rail=RailGeometry.nearest(q.p.x,q.p.y);
        // Check the actual rail tangent before assigning a leader.
        // A parallel service on another carriageway must not stop us.
        if(rail&&rail.d<=VehicleGeometry.size(q.actor.kind).w&&
           Math.abs(rail.ux*Math.cos(q.p.ang)+rail.uy*Math.sin(q.p.ang))>.95){
          const exit=placeBus({...q.actor,s:q.actor.s+1.5,bay:0});
          // A stopped bus can be waiting for this same tram to clear
          // its junction. On a shared straight the tram is a follower.
          const shared=pairedWait||railWait&&Math.cos(exit.ang-q.p.ang)>.98&&
            RailGeometry.nearest(exit.x,exit.y).d<=VehicleGeometry.size(q.actor.kind).w;
          crossing=shared||q.actor.railMergeEnd>q.actor.distance||
            Math.cos(exit.ang-q.p.ang)<.85&&RailGeometry.nearest(exit.x,exit.y).d>.30;
        }
      }
      if(!crossing&&(!q.actor.junctions?.size||Math.abs(alignment)>.65))continue;
      if(!crossing)for(const id of q.actor.junctions){
        const claim=junctionOwners.get(id);
        if(claim?.actor!==q.actor||!claim.movement?.coach||claim.clearAt==null||
           (q.actor.distance||0)>=claim.clearAt)continue;
        if(Math.hypot(claim.node.x-q.p.x,claim.node.y-q.p.y)<.8){crossing=true;break;}
      }
      if(!crossing)continue;
      const gap=positano ? .11 : .075;
      if(vehicleFootprintsOverlap('tram',current,'bus',q.p,gap))continue;
      const n=Math.ceil(distance/.01);
      for(let i=1;i<=n;i++){
        if(vehicleFootprintsOverlap('tram',poseAt(distance*i/n),'bus',q.p,gap)){
          if(tram)tram.yieldingTo=following?q.actor.id:null;
          distance=distance*(i-1)/n;
          break;
        }
      }
    }
    return distance;
  }
  function tramMergeBusy(c,R,remain,t=clock){
    const link=c.next;
    // Keep the entire turn outside an arriving northbound tram. At
    // the apex the trailer has swung across the shared rail, although
    // its approach and its lane afterwards are clear. Include dwell
    // and acceleration from a red light, and test the actual cab path.
    if(botevNorthTurn(c.e,link)&&R?.networkTrams?.length&&
       typeof Trams!=='undefined'&&Trams.departureSweep&&c.v>0){
      const size=VehicleGeometry.size(c.kind);
      const seconds=(remain+size.l+.55)/c.v+1;
      const strip={x:link.a.x+link.dx*.14,y:link.a.y+link.dy*.14,
        ang:Math.atan2(link.dy,link.dx),halfLength:.48+size.l,halfWidth:.29,pad:.085};
      if(tramSweepsStrip(R,strip,seconds,null,c.id,true))return true;
    }
    // At UASG, trams from both arms of the fork can sweep the whole
    // straight exit before a car has cleared it. Reserve through departure.
    if(c.e.sourceWayId==='276767618'&&link?.sourceWayId==='673724111'&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep&&c.v>0){
      const dim=VehicleGeometry.size(c.kind),off=laneOffset(link,c.lane,c.kind).off;
      const seconds=(remain+dim.l+1)/c.v+1;
      const strip={x:link.a.x+link.dx*.3-link.dy*off,y:link.a.y+link.dy*.3+link.dx*off,
        ang:Math.atan2(link.dy,link.dx),halfLength:.7+dim.l,halfWidth:dim.w,pad:.085};
      if(tramSweepsStrip(R,strip,seconds,null,c.id,true))return true;
    }
    // The Tsankov median has no safe waiting position. The restored
    // UASG node carries the signal on the first link, while older maps
    // put it on the far link. Check the actual red phase at arrival.
    if(c.e.sourceWayId==='20210186'&&link?.sourceWayId==='603512964'&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep&&c.v>0){
      const exit=link.b.out.find(e=>e.sourceWayId==='603512959');
      if(exit&&(exit.b.signal||link.b.signal)){
        const body=VehicleGeometry.size(c.kind).l;
        const arrival=t+(remain+link.len+exit.len-body)/c.v+.5;
        const controlled=exit.b.signal?exit:link;
        const atLight=arrival-(controlled===link?exit.len/c.v:0);
        const progress=signalProgress(controlled.b.signal,controlled.dx,controlled.dy,atLight);
        const delay=progress<.4?0:(1-progress)*SIGNAL_CYCLE;
        const seconds=arrival-t+delay+(2*body+1.1)/c.v+.6;
        const a=link.a,b=exit.b;
        const strip={x:(a.x+b.x)/2,y:(a.y+b.y)/2,ang:Math.atan2(b.y-a.y,b.x-a.x),
          halfLength:Math.hypot(b.x-a.x,b.y-a.y)/2+body+.4,halfWidth:.35,pad:.06};
        if(tramSweepsStrip(R,strip,seconds,'opposing',c.id,true)||
           tramSweepsStrip(R,strip,seconds,'crossing',c.id,true))return true;
      }
    }
    // A tram can arrive after the front clears the junction but before
    // the rear leaves the short link. Check the entire outgoing lane.
    const evlogi=c.e.sourceWayId==='280990334'&&link?.sourceWayId==='280990332';
    const tsankov=c.e.sourceWayId==='603512962'&&link?.sourceWayId==='603512959';
    const pencho=c.e.sourceWayId==='280653320'&&link?.sourceWayId==='280653326';
    if((evlogi||tsankov||pencho)&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const size=VehicleGeometry.size(c.kind),off=laneOffset(link,c.lane,c.kind).off;
      const strip={x:link.a.x+link.dx*link.len/2-link.dy*off,y:link.a.y+link.dy*link.len/2+link.dx*off,
        ang:Math.atan2(link.dy,link.dx),halfLength:link.len/2+size.l,halfWidth:size.w,pad:.06};
      // The opposing cab on Tsankov can stay almost parallel to the
      // lane throughout the approach before crossing the turning car.
      let seconds=(remain+link.len+size.l)/Math.max(.1,c.v)+.4;
      // TM40 crosses the queue approaching from the southeast.
      // Include the red and restart before entering the shared lane.
      if(tsankov&&link.b.signal&&c.v>0){
        const exit=c.routeEdges?.[1];
        const atLight=t+(remain+link.len-entryStopLine(link,exit,size.l))/c.v;
        const progress=signalProgress(link.b.signal,link.dx,link.dy,atLight);
        if(progress>=.4)seconds+=(1-progress)*SIGNAL_CYCLE+.6;
      }
      return tsankov&&tramSweepsStrip(R,strip,seconds,'opposing',c.id,true)||
        tramSweepsStrip(R,strip,seconds,'crossing',c.id,true,evlogi&&c.stuck>=SIGNAL_CYCLE);
    }
    // TM55 passes diagonally across both short links of this fork.
    // Wait at the preceding junction until the rear can clear the bend.
    if(link?.sourceWayId==='1166075032'&&link.sourceSegment===0&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const size=VehicleGeometry.size(c.kind),end=link.b.out[0];
      if(end?.sourceWayId==='1166075032'){
        const seconds=(remain+link.len+end.len+size.l)/Math.max(.1,c.v)+.6;
        for(const part of [link,end]){
          const strip={x:(part.a.x+part.b.x)/2,y:(part.a.y+part.b.y)/2,
            ang:Math.atan2(part.dy,part.dx),halfLength:part.len/2+size.l,halfWidth:size.w,pad:.06};
          if(tramSweepsStrip(R,strip,seconds,null,c.id,true))return true;
        }
      }
    }
    // At the Veslets fork either exit can carry an opposing tram.
    // Recheck at commitment because a tram can round the bend during
    // the long approach, after the driver's route choice.
    if((link?.sourceWayId==='20310067'||link?.sourceWayId==='20310203')&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind),off=laneOffset(link,c.lane,c.kind).off;
      const seconds=(remain+link.len+dim.l)/Math.max(.1,c.v)+1;
      const strip={x:link.a.x+link.dx*link.len/2-link.dy*off,y:link.a.y+link.dy*link.len/2+link.dx*off,
        ang:Math.atan2(link.dy,link.dx),halfLength:link.len/2+dim.l,halfWidth:dim.w,pad:.06};
      return tramSweepsStrip(R,strip,seconds,'opposing',c.id,true);
    }
    // On Dragan Tsankov the first two blocks share the opposing track.
    // Wait before entering the short median, while the diversion is open.
    if(c.next?.sourceWayId==='544150315'&&c.next.direction==='reverse'&&R?.networkTrams?.length){
      const run=[c.next];
      for(const id of ['20210186','603512964','603512959']){
        const next=run[run.length-1].b.out.find(e=>e.sourceWayId===id);
        if(!next)break;
        run.push(next);
      }
      // Include the downstream red in the opposing tram's arrival
      // window. A vehicle stopped here has no lane clear of TM34.
      const approach=run[1],body=VehicleGeometry.size(c.kind).l;
      // The UASG signal moved one short link downstream when the
      // diagonal OSM approach rejoined the median. Measure both the
      // red phase and the cab sweep to the same actual stop line.
      const arm=!approach?.b.signal&&run[2]?.b.signal&&run[3]?2:1;
      const controlled=run[arm],out=run[arm+1];
      const span=(approach?.len||0)+(arm===2?controlled.len:0);
      let delay=0;
      if(controlled?.b.signal&&out&&c.v>0){
        const distance=remain+c.next.len+span-entryStopLine(controlled,out,body);
        const arrival=t+distance/c.v;
        const progress=signalProgress(controlled.b.signal,controlled.dx,controlled.dy,arrival);
        if(progress>=.4)delay=(1-progress)*SIGNAL_CYCLE;
      }
      if(tramOnRun(run,R.networkTrams,remain+body+delay*c.v,c.v,true))return true;
      // A trailer waiting for junction clearance can miss the next
      // green. Include a platform departure during the extra cycle.
      if(c.kind==='semi')delay=Math.max(delay,SIGNAL_CYCLE);
      if(!controlled||!out||!delay||typeof Trams==='undefined'||!Trams.departureSweep)return false;
      const lane=laneOffset(controlled,c.lane,c.kind);
      const waiting=place({kind:c.kind,e:controlled,next:out,lane:lane.idx,off:lane.off,
        s:controlled.len-entryStopLine(controlled,out,body)});
      const seconds=(remain+body+c.next.len+span)/c.v+delay+1;
      // Include the merge from the median. The nose at the red light
      // can clear the cab while a following vehicle still spans the join.
      const strip={x:(approach.a.x+waiting.x)/2,y:(approach.a.y+waiting.y)/2,
        ang:Math.atan2(approach.dy,approach.dx),halfLength:span/2+body,
        halfWidth:VehicleGeometry.size(c.kind).w+Math.abs(lane.off)/2,pad:.06};
      if(tramSweepsStrip(R,strip,seconds,'opposing',c.id,true))return true;
      // A cab leaving the platform faces across the road before
      // rounding the bend. Its sampled footprint covers both headings.
      for(const tram of R.networkTrams){
        if(tram.source!=='sim'||Math.hypot(tram.x-waiting.x,tram.y-waiting.y)>seconds*tram.speed+1)continue;
        for(const q of Trams.departureSweep(tram,seconds,true)){
          if(vehicleFootprintsOverlap(c.kind,waiting,'tram',q,.06))return true;
        }
      }
      return false;
    }
    // The clipped tram path reverses just beyond Vazrazhdane Square.
    // Check both headings through the last bend before entering.
    if(c.next?.sourceWayId==='1180240086'&&c.next.direction==='reverse'&&c.next.sourceSegment===2&&R?.networkTrams?.length){
      const run=[c.next];
      for(const edge of run){
        const next=edge.b.out.find(q=>q!==edge.twin&&
          (q.sourceWayId==='1180240086'||q.sourceWayId==='1390469271')&&q.direction==='reverse');
        if(next&&!run.includes(next))run.push(next);
      }
      return tramOnRun(run,R.networkTrams,remain+VehicleGeometry.size(c.kind).l,c.v);
    }
    // TM25 reverses on the simulated Knyaz Boris I run. Following it
    // into the single lane can leave the car facing the returning cab.
    if(c.next?.sourceWayId==='566032575'&&R?.networkTrams?.length)return tramOnRun([c.next],R.networkTrams,remain+VehicleGeometry.size(c.kind).l,c.v);
    // West of Maria Luiza the long one-way stretch has no passing
    // space for oncoming TM20/22. Same-direction cars can follow.
    if(c.next?.sourceWayId==='362916615'&&R?.networkTrams?.length)
      return tramOnRun([c.next],R.networkTrams,remain+VehicleGeometry.size(c.kind).l,c.v,true);

    // The eastbound feeder turns into the same shared run. Include the
    // platform dwell near the switch and both car lanes in the sweep.
    if(c.e.sourceWayId==='672925846'&&link?.sourceWayId==='288281160'&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind),span=Math.min(link.len,1.7);
      const strip={x:link.a.x+link.dx*span/2,y:link.a.y+link.dy*span/2,
        ang:Math.atan2(link.dy,link.dx),halfLength:span/2+dim.l,halfWidth:dim.w+.15,pad:.07};
      const seconds=(remain+span+dim.l)/Math.max(.1,c.v)+1;
      return tramSweepsStrip(R,strip,seconds,null,c.id,true);
    }
    // Westbound traffic leaves the turnback into opposing tram tracks.
    // Wait at the switch until the rear can clear the entire shared run.
    if(c.next?.sourceWayId==='288281160'&&c.next.dx<0&&R?.networkTrams?.length)
      return tramOnRun([c.next],R.networkTrams,remain+VehicleGeometry.size(c.kind).l,c.v);

    // TM55 curves into the southern exit and TM30 opposes the westbound
    // turn. Check the planned exit before committing. The short connecting
    // road is inside TM27's opposing sweep, so wait one junction back.
    // Keep the intended turn while yielding to the moving tram.
    if(c.e.sourceWayId!=='255117119'||c.next?.sourceWayId!=='255117114'||
       !R?.networkTrams?.length||typeof Trams==='undefined'||!Trams.departureSweep)return false;
    // A destination can end on this connector. In that case the next
    // trip chooses its exit only after entry, too late to wait off the rails.
    const planned=c.routeEdges?.[0]===link&&c.routeEdges[1]?.a===link.b?c.routeEdges[1]:null;
    const dim=VehicleGeometry.size(c.kind);
    for(const e of planned?[planned]:link.b.out){
      if(e.sourceWayId!=='946378368'&&e.sourceWayId!=='157725694')continue;
      if(!planned&&!legalTurn(link,e,c.kind))continue;
      const seconds=(remain+link.len+e.len+dim.l)/Math.max(.1,c.v)+.6;
      const strip={x:(e.a.x+e.b.x)/2,y:(e.a.y+e.b.y)/2,ang:Math.atan2(e.dy,e.dx),
        halfLength:e.len/2+dim.l,halfWidth:dim.w,pad:.06};
      if(tramSweepsStrip(R,strip,seconds,null,c.id,true))return true;
    }
    return false;
  }
  // The simplified links retain through routing at the two shared
  // OSM nodes on Tsar Simeon (3167553810 and 3167553784). Yield before
  // the southbound outer lane so no car waits between the tram tracks.
  function simeonRoom(c,remain,body,room){
    const gap=remain-body-.96;
    if(gap<-.00001||gap>c.v*c.v/1.8+.05||gap>=room||c.parking)return room;
    const node=c.e.b;
    // Cross both carriageways, including restart time from the line.
    const seconds=(remain+body+.36)/Math.max(.1,c.v)+.55;
    for(const q of nearbyVehicles(node.x,node.y,seconds*1.1+1,false)){
      const road=q.actor.e;
      if(!road||(road.sourceWayId!=='1189405695'&&road.sourceWayId!=='362916614'))continue;
      const along=(node.x-q.p.x)*road.dx+(node.y-q.p.y)*road.dy;
      const half=VehicleGeometry.size(q.kind).l+.24;
      if(along>=-half&&along<=half+seconds*q.actor.v){
        c.waitReason='junction';
        return Math.max(0,gap);
      }
    }
    return room;
  }
  // Road and rail sources can cross between road nodes. Locate the
  // occupied strips per lane, including adjacent parallel tracks.
  const midRail=new WeakMap();
  function midRailRoom(c,R,room){
    const e=c.e;
    if(!R?.networkTrams?.length||c.parking||e.len<.85||e.custom||e.round||
       StreetGeometry.underground(e.road)||typeof RailGeometry==='undefined'||!RailGeometry.crossings||
       typeof Trams==='undefined'||!Trams.departureSweep)return room;
    let lanes=midRail.get(e);
    if(!lanes){lanes=new Map();midRail.set(e,lanes);}
    let spans=lanes.get(c.off);
    if(!spans){
      lanes.set(c.off,spans=[]);
      const x=e.a.x-e.dy*c.off,y=e.a.y+e.dx*c.off;
      for(const {at,sine} of RailGeometry.crossings(x,y,e.dx,e.dy,e.len)){
        if(sine<.6)continue;
        // Include the tram half-width and .175 tile for the bogie
        // offset on bends and clearance from the waiting nose.
        const half=(VehicleGeometry.size("tram").w+.175)/sine;
        const last=spans[spans.length-1];
        if(last&&at-half<last.end+.4){
          last.start=Math.min(last.start,at-half);
          last.end=Math.max(last.end,at+half);
        }
        else spans.push({start:at-half,end:at+half});
      }
    }
    for(const span of spans){
      const size=VehicleGeometry.size(c.kind),gap=span.start-size.l-c.s;
      if(gap<-.00001||gap>.3||gap>=room||e.b.junction&&span.end>e.len-.2)continue;
      const center=(span.start+span.end)/2;
      const strip={x:e.a.x+e.dx*center-e.dy*c.off,y:e.a.y+e.dy*center+e.dx*c.off,
        ang:Math.atan2(e.dy,e.dx),halfLength:(span.end-span.start)/2,halfWidth:size.w,pad:.06};
      const seconds=(span.end+size.l-c.s)/Math.max(.1,c.v)+.55;
      if(tramSweepsStrip(R,strip,seconds,'crossing',null,true))return Math.max(0,gap);
    }
    return room;
  }
  function vesletsEntry(e,link,kind,R){
    if(e.sourceWayId!=='1210604386'||link?.sourceWayId!=='1228681005')return false;
    // The opposing tram turns north across the end of the short link.
    // Even a small car cannot wait there without obstructing its cab.
    // On the outbound bend compact cars can still queue on the link.
    return VehicleGeometry.size(kind).l>=.20||R?.networkTrams?.some(t=>
      t.source==='sim'&&t.dx<0&&t.x>link.a.x&&Math.hypot(t.x-link.b.x,t.y-link.b.y)<4);
  }
  // The Botev curve crosses the southbound strip between junctions.
  // Wait before the bend if a simulated tram will sweep the lane
  // before the rear can clear it, including a restart from rest.
  function railCurveRoom(c,R,room){
    const e=c.e,link=c.next;
    // The UASG turnback crosses the northbound lane twice. The
    // intervening bend cannot store even a hatchback clear of both
    // tracks. Check the entire bend before leaving the straight.
    if(e.sourceWayId==='96399109'&&link?.sourceWayId==='673693843'&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind),gap=e.len-c.s-dim.l-.12;
      if(gap>=-1e-6&&room>gap){
        const bend=link.b.out.find(q=>q.sourceWayId==='908498529');
        if(bend){
          const dx=bend.b.x-link.a.x,dy=bend.b.y-link.a.y;
          const strip={x:link.a.x+dx/2-e.dy*c.off,y:link.a.y+dy/2+e.dx*c.off,
            ang:Math.atan2(dy,dx),halfLength:Math.hypot(dx,dy)/2+dim.l,halfWidth:dim.w+.12,pad:.06};
          const seconds=(gap+link.len+bend.len+2*dim.l)/Math.max(.1,c.v)+1;
          // A tram following on our track needs the lane ahead to drain.
          const ahead=R.networkTrams.filter(t=>t.dy>0||t.y<link.a.y);
          if(tramSweepsStrip({networkTrams:ahead},strip,seconds,null,c.id,true))return Math.max(0,gap);
        }
      }
    }
    // At Lavele the TM25 tail sweeps across the end of the lane.
    // Keep a full body clear until the final approach is safe.
    if(!link&&e.sourceWayId==='157690186'&&e.sourceSegment===1&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind),gap=e.len-c.s-dim.l-.32;
      if(gap>=-1e-6&&gap<.30&&room>gap){
        const p=place({...c,s:e.len-dim.l-.17});
        const strip={x:p.x,y:p.y,ang:p.ang,halfLength:dim.l+.15,halfWidth:dim.w,pad:.06};
        if(tramSweepsStrip(R,strip,(gap+.32)/Math.max(.1,c.v)+1.4,null,c.id,true))return Math.max(0,gap);
      }
    }
    // On Dondukov the normal junction line puts the nose on the near
    // track. Test that pose before committing to the last .25 tiles.
    if(e.sourceWayId==='671934347'&&e.direction==='forward'&&link&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind);
      const gap=e.len-c.s-dim.l-.25;
      if(gap>=-1e-6&&gap<.25&&room>gap){
        const p=place({...c,s:e.len-dim.l-.05});
        const strip={x:p.x,y:p.y,ang:p.ang,halfLength:dim.l+.05,halfWidth:dim.w,pad:.06};
        const seconds=(gap+2*dim.l+1.28)/Math.max(.1,c.v)+.6;
        // A tram approaching along the exit can delay the turn until
        // a second tram arrives. Cover a platform dwell plus restart.
        const blocked=R.networkTrams.some(t=>!t.stopped&&t.dx*link.dx+t.dy*link.dy<-.8&&
          Math.hypot(t.x-e.b.x,t.y-e.b.y)<3&&(t.x-e.b.x)*link.dx+(t.y-e.b.y)*link.dy>0);
        if(tramSweepsStrip(R,strip,blocked?12:seconds,null,c.id,true))return Math.max(0,gap);
      }
    }
    // The TM58 rear swings across the northbound stop line at Botev.
    // Stage before the bend when a westbound tram can reach the fork.
    // From the western median, staging here leaves the tail on the
    // tracks. Finish the reserved merge so tramCrossingRoom can hold
    // the approaching cab at the protected northbound stop line.
    if(e.sourceWayId==='904431778'&&e.b.signal&&link?.sourceWayId==='287247457'&&
       !(c.prev?.sourceWayId==='630209977'&&activeJunction(junctionId(e.a))?.actor===c)&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind);
      const gap=e.len-c.s-Math.min(dim.l+.31,e.len-.025);
      if(gap>=-1e-6&&gap<.25&&room>gap){
        const p=place({...c,s:e.len-entryStopLine(e,link,dim.l)});
        const strip={x:p.x,y:p.y,ang:p.ang,halfLength:dim.l,halfWidth:dim.w,pad:.06};
        const progress=signalProgress(e.b.signal,e.dx,e.dy,R.g?.vt??clock);
        const seconds=(progress<.4?0:(1-progress)*SIGNAL_CYCLE)+(gap+dim.l*2+.55)/Math.max(c.v,.1)+.4;
        const size=VehicleGeometry.size('tram'),shape={halfLength:size.l,halfWidth:size.w,pad:0};
        for(const t of R.networkTrams){
          // Track the cab through the bend until its tail clears.
          const approaching=t.x>e.b.x&&(t.dx<-.8||t.dy<-.5&&t.y<e.b.y);
          if(t.source!=='sim'||!approaching||t.yieldingTo===c.id||
             Math.hypot(t.x-p.x,t.y-p.y)>seconds*t.speed+size.l+dim.l+.4)continue;
          const path=Trams.departureSweep(t,seconds,true);
          path.push({x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)});
          if(path.some(q=>Math.sin(q.ang)<-.5&&boxesOverlap(strip,strip,q,shape)))return Math.max(0,gap);
        }
      }
    }
    // Both the TM27 connector and the westbound Veslets bend lie
    // inside tram turns. Wait on the approach until the rear can clear.
    const connector=link?.sourceWayId==='946378364';
    if(link&&(connector||e.sourceWayId==='1189693526'&&e.sourceSegment===0)&&
       R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const dim=VehicleGeometry.size(c.kind);
      const gap=connector?e.len-c.s-entryStopLine(e,link,dim.l):e.len-c.s-dim.l-.18;
      if(gap>=-1e-6&&gap<.25&&room>gap){
        const p=place({e:link,prev:e,prevOff:c.off,kind:c.kind,s:link.len/2,lane:c.lane,off:laneOffset(link,c.lane,c.kind).off});
        const strip={x:p.x,y:p.y,ang:p.ang,halfLength:dim.l+link.len/2,halfWidth:dim.w+(connector ? .05 : 0),pad:.06};
        const seconds=(connector?gap+2*dim.l+1.6:gap+2*dim.l+link.len+.65)/Math.max(.1,c.v)+.6;
        if(tramSweepsStrip(R,strip,seconds,null,c.id,true))return Math.max(0,gap);
      }
    }
    // Iskar crosses the tram bend at a shallow angle. The approaching
    // cab is still on the perpendicular leg when a car must decide.
    if(e.sourceWayId==='230378259'&&link&&R?.networkTrams?.length&&typeof Trams!=='undefined'&&Trams.departureSweep){
      const size=VehicleGeometry.size(c.kind),start=e.len-1.52;
      const gap=start-size.l-c.s;
      if(gap>=-1e-6&&gap<.25&&room>gap){
        const span=e.len-start,center=start+span/2;
        const strip={x:e.a.x+e.dx*center-e.dy*c.off,y:e.a.y+e.dy*center+e.dx*c.off,
          ang:Math.atan2(e.dy,e.dx),halfLength:span/2+size.l,halfWidth:size.w,pad:.06};
        const seconds=(e.len-c.s+size.l+.65)/Math.max(.1,c.v)+.6;
        if(tramSweepsStrip(R,strip,seconds,null,null,true))return Math.max(0,gap);
      }
    }
    const dondukov=dondukovCurve(e,link);
    // The TM28 bend has no safe waiting space even for a hatch. Stage on the
    // outer approach clear of TM51 and account for a full signal cycle.
    const bend=link?.sourceWayId==='292558505';
    const botev=e.sourceWayId==='317182842'&&e.sourceSegment===0&&link?.sourceWayId===e.sourceWayId;
    // On 6 September Street the near track crosses before the bend.
    // Include the approach in the sweep and in the time to clear it.
    // The westbound turn onto Botev also crosses the near track.
    // Stage at the same setback as the signal, before committing.
    const northbound=e.sourceWayId==='668557311'&&link?.sourceWayId==='658247782';
    // Turning from Dondukov onto 11 August crosses the second track
    // before the car can wait again. Check TM22 before leaving the first stop line.
    const august=e.sourceWayId==='951270563'&&link?.sourceWayId==='15362166';
    // TM20 curves across the westbound trailer lane before Veslets.
    const veslets=e.sourceWayId==='546580468'&&link?.sourceWayId==='1189693526';
    // The eastbound trailer occupies both Veslets junctions while
    // turning TM20/22 cabs swing over the short link. At the TM58
    // platform the bend reaches back onto the first segment.
    const eastVeslets=vesletsEntry(e,link,c.kind,R);
    const platform=e.sourceWayId==='230377101'&&e.sourceSegment===0&&e.direction==='forward'&&link;
    // Check both tracks from the first line. There is no waiting
    // space for a turning car on the short Budapest Street median.
    const budapest=e.sourceWayId==='1189693525'&&link?.sourceWayId==='546580469';
    // The TM32 rear cab swings across the northbound Botev lane
    // before the merge. Stage on the preceding segment and include
    // platform restarts in the predicted sweep.
    const botevMerge=e.sourceWayId==='442347182'&&link?.sourceWayId==='630209977';
    const approach=botevMerge ? .12 : budapest ? .34 : eastVeslets ? .18 : platform ? .32 : veslets ? .92 : august ? .045 :
      link?.sourceWayId==='1209042746' ? .65 : northbound ? .58 : 0;
    if(!(dondukov||botev||bend||approach)||
       !R?.networkTrams?.length||typeof Trams==='undefined'||!Trams.departureSweep)return room;
    const dim=VehicleGeometry.size(c.kind),body=dim.l;
    const gap=e.len-c.s-body-(approach||(dondukov?DONDUKOV_CURVE_GAP:bend ? .18 : .12));
    if(gap<-.001||gap>.35||room<=gap)return room;
    // Once aligned northbound, the tram follows the queue. Only
    // reserve the turn itself to avoid holding through repeated greens.
    const span=budapest||eastVeslets||platform ? link.len+.5 : Math.min(link.len,northbound ? .62 : 1.28);
    const seconds=(gap+2*body+span+approach)/Math.max(.1,c.v)+(bend||botevMerge?SIGNAL_CYCLE:.6);
    const offset=laneOffset(link,c.lane,c.kind).off;
    // Only the approach to the stop line needs advance protection.
    // The junction owner checks the rest of the manoeuvre separately.
    // Extending past the line would count every crossing tram even
    // when it cannot touch this queue in any direction.
    const end=botevMerge?span-entryStopLine(link,link.b.out[0],body):span;
    const center=(end-approach)/2;
    const strip={x:link.a.x+link.dx*center-link.dy*offset,y:link.a.y+link.dy*center+link.dx*offset,
      ang:Math.atan2(link.dy,link.dx),halfLength:body+(end+approach)/2,halfWidth:dim.w,pad:.06};
    // TM51 starts nearly parallel to Botev. Its cab sweeps the
    // lane before its heading meets the crossing-angle threshold.
    if(budapest||platform||eastVeslets)strip.halfWidth+=.12;
    // During close headways a tram can always be predicted at the
    // merge before the end of the next cycle. Reserve a bounded gap
    // for the waiting leader. Trams already entering keep priority.
    if(botevMerge&&gap<=1e-6&&c.stuck>=SIGNAL_CYCLE&&!c.junctions?.size&&
       !nearbyVehicles(link.a.x,link.a.y,1.8,false).some(q=>q.actor!==c&&
         (q.actor.e===link||q.actor.e===link.b.out[0]))){
      // The near edge keeps following cabs beyond the full merge
      // claim, leaving room for a service held at the switch to wait.
      const rear=.085,front=span+.35,mid=(front-rear)/2;
      const guard={x:link.a.x+link.dx*mid-link.dy*offset,y:link.a.y+link.dy*mid+link.dx*offset,
        ang:strip.ang,pad:.12,halfWidth:dim.w+.22,halfLength:(front+rear)/2};
      if(tramSweepsStrip(R,guard,1.7,'northbound',null,true,false,true))return Math.max(0,gap);
      railGaps.set(c,{botevMerge:true,turns:[{railPoses:[guard]}],until:clock+SIGNAL_CYCLE,
        clearAt:(c.distance||0)+e.len-c.s+link.len+link.b.out[0].len+body+.22});
      return room;
    }
    return tramSweepsStrip(R,strip,seconds,botevMerge?'northbound':null,bend&&e.sharedTrack?c.id:null,
      !!(budapest||platform||eastVeslets||bend||botevMerge))?Math.max(0,gap):room;
  }
  function tramSweepsStrip(R,strip,seconds,direction=null,leaderId=null,departures=false,skipHeld=false,holdArrivals=false){
    const t=VehicleGeometry.size('tram'),shape={halfLength:t.l,halfWidth:t.w,pad:0};
    for(const tram of R.networkTrams){
      // Evlogi still checks the held body in the crossing reservation.
      if(skipHeld&&tram.clearanceBlocked)continue;
      // A following tram explicitly yielding to this trailer cannot
      // take its projected turn until the trailer clears the bend.
      if(leaderId!=null&&tram.yieldingTo===leaderId)continue;
      if(tram.source!=='sim'||Math.hypot(tram.x-strip.x,tram.y-strip.y)>strip.halfLength+t.l+.25+seconds*tram.speed)continue;
      // A gap can hold a stationary tram at its current position.
      // Its body remains an obstacle, as does every moving approach.
      const poses=holdArrivals&&tram.clearanceBlocked?[]:Trams.departureSweep(tram,seconds,departures);
      poses.push({x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)});
      for(const q of poses){
        // The Botev merge guard covers the northbound cab and its
        // diagonal approach. Transverse service crosses beyond it.
        if(direction==='northbound'&&Math.sin(q.ang)>-.28)continue;
        if(direction==='opposing'&&Math.cos(q.ang-strip.ang)>-.8)continue;
        if(direction==='crossing'&&Math.abs(Math.sin(q.ang-strip.ang))<=.35)continue;
        if(boxesOverlap(strip,strip,q,shape))return true;
      }
    }
    return false;
  }
  // UASG has a double-track bend between road junctions. A coach
  // checking only the current cab can stop across the approaching rail.
  // Reserve enough time to clear both tracks, including the rear axle.
  function coachBendRoom(b,current,distance,R){
    if(distance<=0||!R?.networkTrams?.length||current.underground||
       Math.abs(current.x-58.6)>1.6||Math.abs(current.y-78.3)>1.6)return distance;
    const body=VehicleGeometry.size(b.kind);
    // Allow for the cab swinging across the second track after
    // departure. Include remaining platform dwell in the prediction.
    const seconds=(2*body.l+2*VehicleGeometry.size('tram').w+.4)/b.v+1.6;
    const next=placeBus({...b,s:b.s+b.dir*distance});
    for(const t of R.networkTrams){
      if(t.source!=='sim'||Math.hypot(current.x-t.x,current.y-t.y)>1.25+t.speed*seconds)continue;
      const sweep=Trams.departureSweep(t,seconds,true).filter(p=>Math.abs(Math.cos(p.ang-current.ang))<=.7);
      // The wider entry margin absorbs changes in sample spacing as the tram moves.
      // A committed coach needs to clear the crossing without stopping.
      if(sweep.some(p=>vehicleFootprintsOverlap(b.kind,current,'tram',p,.06)))continue;
      if(sweep.some(p=>vehicleFootprintsOverlap(b.kind,next,'tram',p,.12)))return 0;
    }
    return distance;
  }

  function tramClearance(kind,current,distance,R,poseAt,margin=.06,mariaBend=false,actor=null,step=0){
    if(current.underground||!R?.networkTrams?.length||distance<=0)return distance;
    const B=VehicleGeometry.size(kind),T=VehicleGeometry.size('tram');
    const reach=Math.hypot(B.l,B.w)+Math.hypot(T.l,T.w)+distance+(mariaBend ? .16 : margin)+.02;
    for(const tram of R.networkTrams){
      if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y)||!Number.isFinite(tram.dx)||!Number.isFinite(tram.dy))continue;
      if((tram.x-current.x)**2+(tram.y-current.y)**2>reach*reach)continue;
      const tp={x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)},from=tram.sweepFrom||tp;
      const n=Math.max(1,Math.ceil(distance/.01)),delta=Math.atan2(Math.sin(tp.ang-(from.ang??tp.ang)),Math.cos(tp.ang-(from.ang??tp.ang)));
      for(let i=0;i<=n;i++){
        const travelled=distance*i/n,phase=liveSweepT0+(liveSweepT1-liveSweepT0)*(distance>1e-8?travelled/distance:0),pose=i===0?current:poseAt(travelled);
        const moving={x:from.x+(tp.x-from.x)*phase,y:from.y+(tp.y-from.y)*phase,ang:(from.ang??tp.ang)+delta*phase};
        // The trailing cab of TM33 swings towards the truck after passing.
        // Preserve ordinary spacing on the perpendicular TM22 crossing.
        const pad=mariaBend&&tram.dy>.8 ? .16 : margin;
        if(vehicleFootprintsOverlap(kind,pose,'tram',moving,pad)){
          const safe=Math.min(distance,Math.max(0,distance*(i-1)/n));
          if(actor)noteRailObstruction(actor,safe<1e-8?tram:null,step);
          return safe;
        }
      }
    }
    return distance;
  }

  // An edge can end partway through this step. Test the same receiving
  // lane and remainder that will be published, including the rear swing.
  // Sample an already-selected nominal one-transition trajectory only.
  // Detached poses may warm the existing geometry caches; no actor, queue,
  // itinerary, or junction ownership is changed. Not a swept-clearance proof.
  function previewCarMovement(c,travel,{maxSamples=256}={}){
    if(!Number.isInteger(maxSamples)||maxSamples<2||maxSamples>256)
      throw new RangeError('Invalid movement sample bound');
    const id=e=>e?.stableId??null;
    const known=e=>e&&e.stableId!=null&&edges.includes(e)&&Number.isFinite(e.len)&&e.len>0;
    const out=(reason,rows=[])=>Object.freeze({actorId:c.id,sourceClock:clock,
      sourceRoadRevision:worldRoadRevision,sourceJunctionRevision:junctionRevision,
      sourceEdge:id(c.e),sourceNext:id(c.next),sourceS:c.s,requestedTravel:travel,
      stopReason:reason,rows:Object.freeze(rows),sampledOnly:true,clearanceProven:false,
      admissionSupported:false,geometryCachesMayWarm:rows.length>0||reason==='invalid-pose'});
    if(!Number.isFinite(travel)||travel<0)return out('invalid-travel');
    if(!['sedan','taxi'].includes(c.kind)||!known(c.e)||c.e.closed||c.e.round||
       !Number.isFinite(c.s)||c.s<0||c.s>c.e.len||
       !Number.isInteger(c.lane)||c.lane<0||c.lane>=c.e.lanes||!Number.isFinite(c.off)||
       (c.prev!=null&&(!known(c.prev)||c.prev.b!==c.e.a||!Number.isFinite(c.prevOff)))||
       c.parked||c.parking||c.change||c.retiring||c.mapHold)
      return out('unsupported-source');
    const seam=c.e.len-c.s,threshold=seam-1e-7;
    // carStepPose enters its selected successor slightly before the endpoint.
    // Unknown successor means no crossing, even if requested travel is small.
    if(c.next!=null&&(!c.chosen||!known(c.next)||c.next.closed||c.next.round||
       c.next.a!==c.e.b||!legalTurn(c.e,c.next,c.kind)||!canLeave(c.next,c.kind)))
      return out('unsupported-successor');
    if(travel>=Math.max(0,threshold)&&!c.next)return out('no-selected-successor');
    if(c.next&&travel>seam+c.next.len)return out('second-transition');
    const count=Math.ceil(travel/.005);
    if(count+1>maxSamples)return out('sample-limit');
    const offsets=new Set([0,travel]);
    for(let i=1;i<count;i++)offsets.add(travel*i/count);
    // Include both actual branch sides rather than interpolating across them.
    if(c.next)for(const d of [threshold-1e-8,threshold,threshold+1e-8,seam])
      if(d>=0&&d<=travel)offsets.add(d);
    if(offsets.size>maxSamples)return out('sample-limit');
    const rows=[];
    for(const d of [...offsets].sort((a,b)=>a-b)){
      const p=carStepPose({...c,routeEdges:c.routeEdges?.slice()??c.routeEdges},d);
      if(!p||![p.x,p.y,p.ang].every(Number.isFinite))return out('invalid-pose');
      rows.push(Object.freeze({travel:d,edge:c.next&&c.s+d>=c.e.len-1e-7?id(c.next):id(c.e),
        x:p.x,y:p.y,ang:p.ang,underground:!!p.underground}));
    }
    return out('sampled',rows);
  }
  // Inspect measured ownership progress without invoking activeJunction,
  // whose expiry/release path mutates reservations and statistics.
  function snapshotOwnedJunctionProgress(c){
    const rows=[],keys=c.junctions;
    const out=complete=>Object.freeze({actorId:c.id,sourceClock:clock,
      complete,rows:Object.freeze(rows),rearClearProven:false});
    if(keys==null)return out(true);
    if(!(keys instanceof Set)||keys.size>32)return out(false);
    for(const key of [...keys].sort()){
      const held=junctionOwners.get(key);
      if(!held||held.actor!==c){
        rows.push(Object.freeze({junctionId:key,status:'missing-or-foreign',
          distance:null,clearAt:null,remaining:null,reachedMeasuredThreshold:false}));
        continue;
      }
      const distance=Number.isFinite(c.distance)?c.distance:null;
      const clearAt=Number.isFinite(held.clearAt)?held.clearAt:null;
      const measured=distance!==null&&clearAt!==null;
      rows.push(Object.freeze({junctionId:key,status:held.clearAt===null?'timed':measured?'measured':'unknown',
        distance,clearAt,remaining:measured?Math.max(0,clearAt-distance):null,
        reachedMeasuredThreshold:measured&&distance>=clearAt}));
    }
    return out(true);
  }
  function carStepPose(c,d){
    const s=c.s+d;
    if(!c.next||s<c.e.len-1e-7)return place({...c,s:Math.min(s,c.e.len)});
    const lane=laneOffset(c.next,c.lane,c.kind);
    return place({kind:c.kind,e:c.next,prev:c.e,prevOff:c.off,lane:lane.idx,off:lane.off,
      s:Math.max(0,Math.min(s-c.e.len,c.next.len))});
  }
  // The bucket index holds start-of-step car poses. Query once with
  // room for the substep, then use each leader's current committed pose.
  // Coaches update their index entry immediately. Never clamp a body
  // already overlapping after an edit so it remains able to separate.
  function occupiedRoadClearance(kind,current,distance,poseAt,actor){
    if(!(distance>0))return distance;
    const body=VehicleGeometry.size(kind),reach=Math.hypot(body.l,body.w)+distance+.18;
    const n=Math.ceil(distance/.01),stride=distance/n;
    let safe=distance,checkedLive=false;
    for(const q of nearbyVehicles(current.x,current.y,reach,!!current.underground)){
      if(q.actor===actor)continue;
      if(q.actor.source==='live'||q.actor.source==='stale'){
        if(checkedLive)continue;
        checkedLive=true;
        const d=liveRoadClearance(kind,current,safe,poseAt,actor);
        if(d<safe){actor.waitReason='live-traffic';safe=d;}
        continue;
      }
      const p=q.actor.e?place(q.actor):q.p;
      if(vehicleFootprintsOverlap(kind,current,q.kind,p,0))continue;
      for(let i=1;i<=n&&stride*i<=safe+1e-10;i++){
        if(!vehicleFootprintsOverlap(kind,poseAt(stride*i),q.kind,p,0))continue;
        safe=stride*(i-1);actor.waitReason='queue';break;
      }
      if(safe===0)break;
    }
    return safe;
  }
  function liveRoadClearance(kind,current,distance,poseAt,actor){
    if(distance<=0)return distance;
    const body=VehicleGeometry.size(kind),reach=Math.hypot(body.l,body.w)*2+.12;
    const n=Math.max(1,Math.ceil(distance/.01)),stride=distance/n;
    for(let i=0;i<=n;i++){
      const travelled=stride*i,p=i===0?current:poseAt(travelled);
      for(const q of nearbyVehicles(p.x,p.y,reach,!!p.underground)){
        if(q.actor===actor||(q.actor.source!=='live'&&q.actor.source!=='stale'))continue;
        const from=q.actor.sweepFrom||q.p,to=q.p,phase=liveSweepT0+(liveSweepT1-liveSweepT0)*(distance>1e-8?travelled/distance:0);
        const angleDelta=Math.atan2(Math.sin(to.ang-from.ang),Math.cos(to.ang-from.ang));
        const livePose={underground:to.underground,x:from.x+(to.x-from.x)*phase,y:from.y+(to.y-from.y)*phase,ang:from.ang+angleDelta*phase};
        if(vehicleFootprintsOverlap(kind,p,q.kind,livePose,.04))return Math.max(0,travelled-stride);
      }
    }
    return distance;
  }

  function tryBusRecoveryReroute(bus,current,R){
    if(bus.r.stops.some(stop=>stop.s>bus.s+.01))return false;
    const target=bus.r.pts.at(-1),candidate=busNetworkReturn({...bus.r,id:bus.r.id+':recovery',stops:[],pts:[target,[current.x,current.y]]});
    if(!candidate)return false;
    const initial=placeBus({...bus,r:candidate,s:0,bay:0});
    if(Math.hypot(initial.x-current.x,initial.y-current.y)>.01||Math.abs(Math.atan2(Math.sin(initial.ang-current.ang),Math.cos(initial.ang-current.ang)))>.08)return false;
    for(const tram of R?.networkTrams||[]){
      if(!Number.isFinite(tram.x)||!Number.isFinite(tram.y)||!Number.isFinite(tram.dx)||!Number.isFinite(tram.dy))continue;
      const tp={x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)},n=Math.max(1,Math.ceil(candidate.len/.10));
      for(let i=0;i<=n;i++)if(vehicleFootprintsOverlap(bus.kind,placeBus({...bus,r:candidate,s:candidate.len*i/n,bay:0}),'tram',tp))return false;
    }
    candidate.returnPath=bus.r.returnPath;bus.r=candidate;bus.s=0;bus.bay=0;bus.tramObstruction=null;
    bus.lastRecoveryReason='rerouted';transitRecoveryStats.rerouted++;return true;
  }

  // Publish a turn only when the bus is close to the route vertex. The
  // direction uses the same x-east/y-south convention as the road graph.
  function busTurnIntent(b,horizon=.9){
    const r=b?.r;if(!r?.pts||!r?.cum||r.pts.length<3)return 0;
    const dir=b.dir===-1?-1:1,s=b.s;
    const consider=vertex=>{
      const remain=dir>0?r.cum[vertex]-s:s-r.cum[vertex];if(remain<0||remain>horizon)return 0;
      const a=dir>0?r.pts[vertex-1]:r.pts[vertex+1],v=r.pts[vertex],z=dir>0?(r.pts[vertex+1]||r.returnPath.pts[1]):r.pts[vertex-1];
      const ax=(v[0]-a[0])*dir,ay=(v[1]-a[1])*dir,bx=(z[0]-v[0])*dir,by=(z[1]-v[1])*dir;
      const angle=Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
      return Math.abs(angle)>.30?Math.sign(angle):0;
    };
    // Lower bound on the ordered arc lengths. Skip every vertex
    // already behind the cab, even on densely subdivided return paths.
    let lo=1,hi=r.cum.length-1;
    const at=s+dir*1e-5;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(dir>0?r.cum[mid]<=at:r.cum[mid]<at)lo=mid+1;else hi=mid;
    }
    if(dir>0){
      for(let i=lo;i<r.cum.length-1;i++){if(r.cum[i]-s>horizon)break;const turn=consider(i);if(turn)return turn;}
      if(r.throughReturn)return consider(r.pts.length-1);
    }else{
      for(let i=lo-1;i>0;i--){if(s-r.cum[i]>horizon)break;const turn=consider(i);if(turn)return turn;}
    }
    return 0;
  }

  // Assign each OSM platform for one simulation step before advancing any
  // coaches. Rebuilding the small set of approaching services releases
  // claims after departure, route replacement, handoff and withdrawal.
  function platformApproaches(represented){
    const groups=new Map();
    for(const b of buses){
      b.berthOwnerId=null;b.berthNodeId=null;
      if(b.retired||b.layover>0||b.turning||b.dir!==1||
         represented.has(b.id)&&!hasPassengerActivity(b))continue;
      const current=b.r.stops[b.stop];
      const docked=current&&(b.wait>0||b.doorOpen>0||b.passengers?.length&&current===b.r.stops.at(-1))&&
        Math.abs(current.s-b.s)<1e-6;
      const stop=docked?current:b.r.stops.find(st=>st.s>b.s+1e-6);
      if(stop?.nodeId==null||stop.s-b.s>=1.5)continue;
      let group=groups.get(stop.nodeId);
      if(!group)groups.set(stop.nodeId,group=[]);
      b.berthNodeId=stop.nodeId;b.berthOwnerId=b.id;
      group.push({b,stop,remaining:docked?0:stop.s-b.s});
    }
    for(const group of groups.values()){
      if(group.length<2)continue;
      // The leading coach keeps physical priority. Equal-distance arrivals
      // use the stable departure ID, independent of fleet iteration order.
      group.sort((a,b)=>a.remaining-b.remaining||(a.b.id<b.b.id?-1:a.b.id>b.b.id?1:0));
      for(const row of group)row.pose=placeBus({...row.b,s:row.stop.s,bay:1});
      for(let i=1;i<group.length;i++){
        const row=group[i],p=row.pose;
        for(let j=0;j<i;j++){
          const first=group[j],q=first.pose;
          if(!followsSameDirection(q,p.ux,p.uy)||
             !vehicleFootprintsOverlap(row.b.kind,p,first.b.kind,q,GAP))continue;
          row.b.berthOwnerId=first.b.berthOwnerId;break;
        }
      }
    }
  }
  // Check the destination lane before leaving a stop. A queue alongside
  // can be behind the coach centre and invisible to the forward probe.
  function blockedBayShift(b,bay,departure=false,R=null){
    const current=placeBus(b),dim=VehicleGeometry.size(b.kind);
    const lane=placeBus({...b,bay});
    const travel=Math.hypot(lane.x-current.x,lane.y-current.y);
    if(travel<1e-6)return false;
    if(inCoachTurn(b,b.kind,lane))return true;
    // The longitudinal controller starts at the *new* kerb offset. Test
    // the lateral movement separately against the swept tram and walkers.
    const dx=lane.x-current.x,dy=lane.y-current.y;
    if(!current.underground&&!departure){
      if(tramClearance(b.kind,current,travel,R,d=>({...current,
        x:current.x+dx*d/travel,y:current.y+dy*d/travel}),.005)<travel)return true;
      const near=R?.nearPeds?.(current.x,current.y,Math.hypot(dim.l,dim.w)+travel+.11);
      if(near?.some(q=>!q.gone&&q.state!=='inside'&&
        !VehicleGeometry.intersectsDisc(b.kind,q.x,q.y,.1,current.x,current.y,current.ang)&&
        VehicleGeometry.intersectsDisc(b.kind,q.x,q.y,.1,lane.x,lane.y,lane.ang)))return true;
      if(bay>b.bay){
        // Check the leading side of the swept footprint. A mapped road
        // crossing remains legal. The lateral move must not jump a parallel
        // rail or move a coach corner beyond the paved road.
        for(const a of [-dim.l,0,dim.l]){
          const x=current.x+a*current.ux,y=current.y+a*current.uy;
          if(typeof RailGeometry!=='undefined'&&RailGeometry.crossings?.(x,y,dx/travel,dy/travel,travel)
              .some(hit=>hit.sine>.8))return true;
          const edgeX=x-current.uy*dim.w,edgeY=y+current.ux*dim.w;
          if(!StreetGeometry.carriageway(edgeX,edgeY,.008))continue;
          const samples=Math.ceil(travel/.04);
          for(let i=1;i<=samples;i++)
            if(!StreetGeometry.carriageway(edgeX+dx*i/samples,edgeY+dy*i/samples,.008))return true;
        }
      }
    }
    for(const q of nearbyVehicles(current.x,current.y,Math.hypot(dim.l,dim.w)+travel+.02,!!current.underground)){
      // Wait until the rear of a passing vehicle has cleared too.
      if(q.actor===b||departure&&!followsSameDirection(q.p,current.ux,current.uy))continue;
      if(vehicleFootprintsOverlap(b.kind,current,q.kind,q.p))continue;
      if(vehicleFootprintsOverlap(b.kind,lane,q.kind,q.p,departure ? .01 : .006))return true;
    }
    return false;
  }

  // Several clipped services reverse on the same broad two-way carriageway.
  // Infer a low-speed left turn only when the opposing lane runs alongside,
  // both tangents agree and the entire body clears the road. This maneuver
  // is simulation geometry, never a stop, GTFS shape or live observation.
  const coachTurns=new WeakMap(),turningCoaches=new Set(),TURN_INSET=.55;
  function coachTurn(path){
    if(coachTurns.has(path))return coachTurns.get(path);
    coachTurns.set(path,null);
    const back=path.returnPath,kind=path.kind;
    if(!back||path.throughReturn||back.kind!==kind||back.num!==path.num||
       path.len<2||back.len<2)return null;
    // At a clipped end keep the last served platform on each side.
    // The street snapshot extends beyond the board. Validate the outside
    // corners explicitly, since normal in-board clearance skips them.
    const tip=path.pts.at(-1),edge=Math.min(tip[0],tip[1],GRID-tip[0],GRID-tip[1])<.02;
    const inset=edge?0:TURN_INSET;
    if(path.stops.some(st=>path.len-st.s<inset+(edge?.15:.8))||
       back.stops.some(st=>st.s<inset+(edge?.15:.8))||
       busJunctionEvents(path).some(e=>path.len-e.s<inset+.35)||
       busJunctionEvents(back).some(e=>e.s<inset+.35))return null;
    const enter=path.len-inset;
    const a=placeBus({kind,r:path,s:enter}),b=placeBus({kind,r:back,s:inset});
    const dx=b.x-a.x,dy=b.y-a.y,width=Math.hypot(dx,dy);
    if(a.underground||b.underground||width>.42)return null;
    const dot=a.ux*b.ux+a.uy*b.uy,left=dx*a.uy-dy*a.ux;
    if(edge?dot>-.78||left<.10:dot>-.995||left<.26||Math.abs(dx*a.ux+dy*a.uy)>.02)return null;
    const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const {x,y}=center;
    if(!edge&&Math.min(x,y,GRID-x,GRID-y)<1)return null;
    const lanes=[...StreetGeometry.nearby(x,y,x,y)].filter(s=>StreetGeometry.motorRoad(s.r)&&
      !s.r.o&&!s.r.r&&!StreetGeometry.underground(s.r)&&s.w>=(edge?.68:.90)&&
      StreetGeometry.distance(s,x,y)<.16&&Math.abs(s.dx*a.ux+s.dy*a.uy)>(edge?.84:.98));
    if(!lanes.length||typeof RailGeometry!=='undefined'&&RailGeometry.nearest(x,y)?.d<1.2)return null;

    // Start and end tangents match the road lanes. At a narrow map seam
    // a symmetric arc can swing a rear corner past the curb. Try a small
    // bounded set of asymmetric leads, never move either service stop.
    const candidates=edge?[[.15,.15,0],[.11,.11,0],[.225,.225,0],[.16,.30,0],
      [.34,.22,-.09],[.38,.38,-.15]]:[[width*.5,width*.5,0]];
    const dim=VehicleGeometry.size(kind);
    for(const [lead,trail,bow] of candidates){
      const samples=[],segments=[],strips=[];
      const ax=a.ux*lead,ay=a.uy*lead,bx=b.ux*trail,by=b.uy*trail;
      const count=edge?192:64;
      let cost=0,countersteer=0;
      for(let i=0;i<=count;i++){
        const w=i*Math.PI/count,c=Math.cos(w),z=Math.sin(w),u=(1-c)*.5;
        const hx=ax-u*(ax+bx),hy=ay-u*(ay+by);
        const vx=dx*z*.5+c*hx-z*z*.5*(ax+bx)-2*z*c*bow*a.uy;
        const vy=dy*z*.5+c*hy-z*z*.5*(ay+by)+2*z*c*bow*a.ux;
        const speed=Math.hypot(vx,vy);
        if(speed<.001)break;
        const p=i===0?a:i===count?b:{x:a.x+dx*u+z*hx-z*z*bow*a.uy,
          y:a.y+dy*u+z*hy+z*z*bow*a.ux,ang:Math.atan2(vy,vx),ux:vx/speed,uy:vy/speed};
        if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang)||edge&&!seamClear(p,dim))break;
        if(i){
          const q=samples[i-1].p;
          const yaw=Math.atan2(q.uy*p.ux-q.ux*p.uy,q.ux*p.ux+q.uy*p.uy);
          // A diagonal exit can require gentle countersteering to align
          // the rear with the departing lane. Reject loops and cusps.
          countersteer+=Math.max(0,-yaw);
          if(countersteer>.22||Math.abs(yaw)>.095)break;
          // Limit the speed of the outer corner as well as the centre.
          cost+=Math.hypot(p.x-q.x,p.y-q.y)+Math.abs(yaw)*dim.l;
        }
        samples.push({p,cost});
        strips.push({...p,halfLength:dim.l,halfWidth:dim.w,pad:.021});
        segments.push([p,p]);
      }
      if(samples.length!==count+1)continue;
      const movement={segments,strips,radius:Math.hypot(dim.l,dim.w)+.03};
      // Limit the outside corner to .46 tiles/s on average. A long
      // diagonal at the seam needs longer than the ordinary 3.4 s.
      const duration=Math.max(3.4,cost/.46);
      const arc={center,enter,inset,edge,samples,cost,movement,back,duration};
      coachTurns.set(path,arc);
      return arc;
    }
    return null;
  }

  function seamClear(p,dim,parcels=false){
    for(const along of [-dim.l,-dim.l/2,0,dim.l/2,dim.l])for(const across of [-dim.w,0,dim.w]){
      const x=p.x+p.ux*along-p.uy*across,y=p.y+p.uy*along+p.ux*across;
      if(!StreetGeometry.carriageway(x,y,.008))return false;
      if(parcels&&world?.occ&&world.blocked&&x>=0&&y>=0&&x<GRID&&y<GRID){
        const index=world.idx(Math.floor(x),Math.floor(y));
        if(world.occ[index]||world.blocked[index]&&!world.realRoad?.[index])return false;
      }
    }
    return true;
  }

  function sampleCoachTurn(arc,t){
    const target=arc.cost*t,rows=arc.samples;
    if(t<=0)return rows[0].p;
    if(t>=1)return rows.at(-1).p;
    let lo=0,hi=rows.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(rows[mid].cost<target)lo=mid;else hi=mid;}
    const a=rows[lo].p,b=rows[hi].p,f=(target-rows[lo].cost)/(rows[hi].cost-rows[lo].cost);
    const ang=Math.atan2(a.uy+(b.uy-a.uy)*f,a.ux+(b.ux-a.ux)*f);
    return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,ang,ux:Math.cos(ang),uy:Math.sin(ang)};
  }

  function turnConflict(arc,kind,p){
    if(p.underground||Math.abs(arc.center.x-p.x)>1.4||Math.abs(arc.center.y-p.y)>1.4)return false;
    return arc.movement.strips.some(s=>vehicleFootprintsOverlap('bus',s,kind,p,s.pad));
  }
  function inCoachTurn(actor,kind,p){
    for(const bus of turningCoaches){
      if(actor!==bus&&turnConflict(bus.turning.arc,kind,p))return true;
    }
    return false;
  }
  function beginCoachTurn(b,arc,R){
    const {x,y}=arc.center;
    for(const q of nearbyVehicles(x,y,1,false)){
      if(q.actor!==b&&turnConflict(arc,q.kind,q.p))return false;
    }
    if(world?.occ&&world.blocked&&arc.movement.strips.some(p=>arc.edge?
      !seamClear(p,VehicleGeometry.size(b.kind),true):!vehicleParcelClear(world,p,VehicleGeometry.size(b.kind),false,true)))return false;
    if(arc.edge&&typeof OuterTransit!=='undefined'&&OuterTransit.turnBlocked?.(arc.movement))return false;
    if(R?.nearPeds?.(x,y,1).some(q=>!q.gone&&q.state!=='inside'&&
      arc.movement.strips.some(p=>VehicleGeometry.intersectsDisc(b.kind,q.x,q.y,.14,p.x,p.y,p.ang))))return false;
    if(!claimJunction(b,arc.center,2,arc.movement))return false;
    b.turning={arc,t:0,pose:arc.samples[0].p};
    turningCoaches.add(b);
    return true;
  }
  function advanceCoachTurn(b,dt,R){
    const turn=b.turning,{arc}=turn;
    const t=Math.min(1,turn.t+dt/arc.duration),pose=sampleCoachTurn(arc,t*t*(3-2*t));
    b.turn=-1;b.blink=clock*2%1;b.braking=t>.65;b.stopProfileSpeed=0;
    // Recheck the next pose, including newcomers and live observations.
    if(nearbyVehicles(pose.x,pose.y,.5,false).some(q=>q.actor!==b&&
         vehicleFootprintsOverlap(b.kind,pose,q.kind,q.p,.012))||
       R?.nearPeds?.(pose.x,pose.y,.55).some(q=>!q.gone&&q.state!=='inside'&&
         VehicleGeometry.intersectsDisc(b.kind,q.x,q.y,.125,pose.x,pose.y,pose.ang))){
      b.braking=true;b.waitReason='return';return;
    }
    b.distance=(b.distance||0)+Math.hypot(pose.x-turn.pose.x,pose.y-turn.pose.y);
    turn.t=t;turn.pose=pose;
    if(t===1){
      releaseJunction(b,junctionId(arc.center));
      turningCoaches.delete(b);b.turning=null;
      b.r=arc.back;b.s=arc.inset;b.stop=-1;b.bay=0;b.turn=0;b.blink=0;
    }
    moveIndexedVehicle(b,'bus',pose);
  }

  function terminalOverhang(actor){
    // A wide vehicle's claim can outlive its approach edge.
    if(actor?.kind==='semi'||actor?.kind==='van')return true;
    if(!actor?.e)return false;
    // The short curved connector swings even a hatchback's rear into
    // the trolleybus envelope. Keep protecting it after the edge change.
    return terminalSignalTurn(actor.e,actor.next)||actor.e.sourceWayId==='1510873262'&&actor.e.sourceSegment===0;
  }
  function updateBuses(dt,R) {
    for(const [b,r] of railGaps)if(clock>=r.until||b.retired||!vehicleIndex.has(b)||
      (b.distance||0)>=r.clearAt)railGaps.delete(b);
    buildBuses(R);
    scheduleBuses(R);
    const t=R&&R.g&&Number.isFinite(R.g.vt)?R.g.vt:clock;
    const represented=representedBusServices(liveRoadTransit());
    platformApproaches(represented);
    for(let i=0;i<buses.length;i++){
      const b=buses[i];
      // Dwell, dispatch, a turn or a queue interrupts the evidence for
      // a stationary obstruction even if the tram is still in view.
      const priorRail=b.tramObstruction;
      b.tramObstruction=null;
      // Door travel belongs to the served stop, never to the render clock.
      const priorOpen=b.doorOpen||0;
      b.doorOpen=0;
      // Count uninterrupted stationary time across changing traffic reasons.
      // Dwell, dispatch, terminal and hidden replacement services reset it.
      const priorBlocked=b.blockedSeconds||0;
      b.blockedSeconds=0;
      b.queueBlockerId=null;
      const previousQueue=b.signalQueue;
      b.signalQueue=null;
      b.waitReason=null;
      b.turn=busTurnIntent(b);b.blink=b.turn?(clock*2%1):0;b.braking=false;
      if(b.turning){
        advanceCoachTurn(b,dt,R);
        if(b.waitReason)b.blockedSeconds=priorBlocked+dt;
        continue;
      }
      const covered=represented.has(b.id)&&!hasPassengerActivity(b);
      if(covered)releaseJunction(b);
      if(officialRoadFleet()&&covered){
        // No invisible simulated coach may reserve, block, board or
        // advance a departure during official-only operation.
        b.finishing=true;b.retired=true;b.fadeRemaining=0;b.fadeInRemaining=0;
        b.transitionBlocked=false;b.pendingReturn=null;b.dispatchWait=0;
        removeIndexedVehicle(b);
        continue;
      }
      if(b.retired){
        b.turn=0;b.blink=0;b.braking=false;
        if(!b.servicePath)continue;
        b.waitReason=b.transitionBlocked?'return':b.fadeRemaining>0?'terminal':'dispatch';
        if(b.transitionBlocked){
          if(returnPoseAvailable(b,R))startPendingReturn(b);
          if(!covered)moveIndexedVehicle(b,'bus',placeBus(b));
          continue;
        }
        if(b.fadeRemaining>0){
          b.fadeRemaining=Math.max(0,b.fadeRemaining-dt);
          if(b.fadeRemaining===0){
            if(b.pendingReturn){
              // The terminal remains solid. Transfer ownership only when
              // the new pose and its junction are available.
              if(returnPoseAvailable(b,R))startPendingReturn(b);
              else b.transitionBlocked=true;
            }else {releaseJunction(b);b.dispatchWait=8;}
          }
          if(!covered&&(b.fadeRemaining>0||b.fadeInRemaining>0||b.transitionBlocked))moveIndexedVehicle(b,'bus',placeBus(b));
          continue;
        }
        if(b.finishing&&!hasPassengerActivity(b))continue;
        b.dispatchWait=Math.max(0,b.dispatchWait-dt);
        if(b.dispatchWait>0)continue;
        const departure=dispatchBus(b,R);
        if(!departure){b.dispatchWait=1;continue;}
        buses[i]=departure;
        if(!covered)moveIndexedVehicle(departure,'bus',placeBus(departure));
        continue;
      }
      if(b.fadeInRemaining>0)b.fadeInRemaining=Math.max(0,b.fadeInRemaining-dt);
      if(b.layover>0){
        b.turn=0;b.blink=0;b.braking=true;
        b.waitReason='layover';
        b.stopProfileSpeed=0;
        b.layover=Math.max(0,b.layover-dt);
        if(b.layover===0){
          b.pendingReturn=b.finishing&&!hasPassengerActivity(b)?null:b.r.returnPath||null;
          b.retired=true;b.fadeRemaining=BUS_EXIT_FADE_SECONDS;b.dispatchWait=0;
          b.wait=0;b.terminalHold=true;
        }
        if(!covered&&b.terminalHold)moveIndexedVehicle(b,'bus',placeBus(b));
        continue;
      }
      // A passenger may complete boarding before the timeout. Finish
      // closing the leaves at the platform before allowing departure.
      if(!covered&&priorOpen>0&&!(b.wait>0)&&Math.abs(b.r.stops[b.stop]?.s-b.s)<1e-6&&
         !(b.passengers?.length&&b.r.stops[b.stop]===b.r.stops.at(-1))){
        b.doorOpen=Math.max(0,priorOpen-dt/.35);
        b.waitReason='dwell';b.stopProfileSpeed=0;b.braking=true;
        b.turn=0;b.blink=0;
        continue;
      }
      // Pull toward the kerb before the stop, not only after the doors open.
      const nextStop=b.r.stops.find(st=>st.s>b.s+1e-6);
      // At the stadium metro stop, pulling in early shifts the tail
      // outside the straight crossing reservation while still on rails.
      const approaching=!!nextStop&&nextStop.s-b.s<(nextStop.nodeId===387817267 ? .65 : 1.5);
      // Keep the doorway fixed against the platform until departure.
      // A late or obstructed approach may have reached only part of the bay.
      const lastPlatform=b.r.stops.at(-1);
      const unloadingLast=b.passengers?.length&&lastPlatform&&Math.abs(lastPlatform.s-b.s)<1e-6;
      const atPlatform=unloadingLast||b.wait>0&&Math.abs(b.r.stops[b.stop]?.s-b.s)<1e-6;
      const queued=b.berthOwnerId!=null&&b.berthOwnerId!==b.id&&b.berthNodeId===nextStop?.nodeId;
      const want=atPlatform?b.bay:((b.wait>0||approaching&&!queued)?1:0);
      // A passenger clearing a cancelled boarding owns the space at the
      // door. The lateral approach must honour that claim too.
      const bayStep=(want-b.bay)*Math.min(1,dt*2.6);
      if(bayStep<0&&b.bay>.01&&!covered&&b.r.stops.some(st=>Math.abs(st.s-b.s)<1e-6)&&blockedBayShift(b,0,true)){
        b.blockedSeconds=priorBlocked+dt;
        b.waitReason='queue';b.braking=true;b.stopProfileSpeed=0;
        continue;
      }
      // Between stops a queue can still be alongside. Defer the lateral
      // step independently so the coach can move forward to clear it.
      if(bayStep&&(covered||!blockedBayShift(b,b.bay+bayStep,false,R))&&
         (!activePedestrianClaims||!pedestrianClaimBlocksVehicle(b,b.kind,placeBus(b),bayLimit(VehicleGeometry.size(b.kind))*Math.abs(bayStep))))
        b.bay+=bayStep;
      if(b.wait>0){
        b.waitReason='dwell';
        b.stopProfileSpeed=0;
        // Retain occupancy while passengers use the stationary doorway.
        if(!covered)moveIndexedVehicle(b,'bus',placeBus(b));
        b.turn=0;b.blink=0;b.braking=true;
        /* Hold the doors open until the boarders actually reach the bus, not
           for a fixed guess. The four-second walk timeout still releases a
           passenger who cannot reach the door. */
        const still=(b.boarders||[]).some(q=>q.boarding&&!q.gone&&(q.state!=='inside'||q.stationTrip?.phase==='door'));
        // All passenger exchanges wait for the leaves before transferring riders.
        // Alight first so the same stop can reuse the released seats.
        if(b.pendingDoors){
          if(covered||!atPlatform||b.pendingDoors!==b.r.stops[b.stop]){
            closeBoardingWindow(b,b.pendingDoors,R);b.pendingDoors=null;b.wait=0;continue;
          }
          b.doorOpen=Math.min(1,priorOpen+dt/.35);
          if(b.doorOpen<1)continue;
          if(b.exitRetry>0&&(b.exitRetry-=dt)>0)continue;
          const n=busDoors(b,placeBus(b),R);
          if(b.pendingAlight){
            // Retry a busy portal. Give each passenger time to clear the
            // anchor, but do not strand the fleet on a blocked intermediate
            // platform. A missed exit remains on board for the next stop.
            if(unloadingLast||b.exitBudget>0){
              b.exitRetry=.5;b.exitBudget-=.5;continue;
            }
            closeBoardingWindow(b,b.pendingDoors,R);
          }
          b.pendingDoors=null;
          b.wait=n>0?Math.min(9,3.2+n*1.4):.7;
          continue;
        }
        if(b.boarders&&!still){b.wait=0;b.boarders=null;if(!covered)b.doorOpen=priorOpen;}
        else b.wait=Math.max(0,b.wait-dt);
        if(!covered&&b.wait>0&&atPlatform){
          const stroke=b.boarders?.length||b.passengerStop ? .35 : EMPTY_STOP_SECONDS*.4;
          b.doorOpen=Math.min(1,priorOpen+dt/stroke,b.wait/stroke);
        }
        if(b.wait===0){
          for(const p of b.boarders||[])if(p.boarding&&!p.gone&&R?.cancelBoarding)R.cancelBoarding(p);
          b.boarders=null;
        }
        continue;
      }
      // A blocked landing must not carry a rider past the last platform
      // or into an off-board dispatch. Retry only alighting, never boarding.
      if(unloadingLast){
        b.waitReason='alighting';b.stopProfileSpeed=0;b.braking=true;
        if(!covered)b.doorOpen=Math.min(1,priorOpen+dt/.35);
        b.exitRetry=(b.exitRetry||0)-dt;
        if(b.exitRetry<=0&&b.doorOpen===1){
          R?.networkBusDoors?.(b,lastPlatform);
          b.exitRetry=b.passengers.length ? .5 : 0;
        }
        if(!covered)moveIndexedVehicle(b,'bus',placeBus(b));
        continue;
      }
      // Keep v as the service cruise speed for trip estimates. Keep the
      // stop profile separate from junction clearance and emergency holds.
      const speed=b.stopProfileSpeed??b.v;
      const decel=b.v/BUS_RAMP_SECONDS,brakeStep=decel*dt;
      const accelerated=Math.min(b.v,speed+brakeStep);
      // Leave enough distance to brake on subsequent fixed steps. With
      // deceleration a, the next speed u must fit u*dt + u²/(2a).
      const arc=!covered&&!b.finishing&&b.dir===1&&!nextStop&&!hasPassengerActivity(b)&&
        b.r.len-b.s<=2&&coachTurn(b.r);
      if(arc&&b.s<=arc.enter+1e-7){
        b.turn=-1;b.blink=clock*2%1;
        if(b.s>=arc.enter-1e-7){
          b.stopProfileSpeed=0;b.braking=true;
          // Release the last kerb offset gradually after a nearby stop.
          if(b.bay>.001){b.waitReason='return';moveIndexedVehicle(b,'bus',placeBus(b));continue;}
          if(!beginCoachTurn(b,arc,R)){b.waitReason='return';b.blockedSeconds=priorBlocked+dt;}
          continue;
        }
      }
      const berthRoom=queued?Math.max(0,nextStop.s-b.s-gapFor(b.kind,'bus')):Infinity;
      const remaining=queued?berthRoom:arc&&b.s<arc.enter?arc.enter-b.s:nextStop&&b.dir===1?nextStop.s-b.s:Infinity;
      const limit=Math.sqrt(brakeStep*brakeStep+2*decel*remaining)-brakeStep;
      // A newly positioned coach may already be inside its braking
      // distance. Brake at the service rate and let the existing swept
      // stop check clamp travel exactly at the platform.
      const planned=Math.min(accelerated,Math.max(speed-brakeStep,limit));
      const desiredDistance=remaining<=brakeStep*dt*.5?remaining:planned*dt;
      let distance=arc?Math.min(remaining,desiredDistance):desiredDistance,stop=null;
      const current=placeBus(b),ux=current.ux??Math.cos(current.ang),uy=current.uy??Math.sin(current.ang);
      if(distance>0&&!current.underground&&pedestrianClaimBlocksVehicle(b,b.kind,current,distance))distance=0;
      if(!current.underground&&R&&R.nearPeds)distance=pedestrianClearanceDistance(current.x,current.y,ux,uy,distance,R.nearPeds(current.x+ux*.35,current.y+uy*.35,.7));
      if(distance<desiredDistance)b.waitReason='crossing';
      const queueRoom=busQueueRoom(b,current,ux,uy,terminalQueueRoom(b,distance),null,true);
      if(queueRoom<distance){distance=queueRoom;b.waitReason='queue';}
      const laneDropRoom=levskiClaimCoachRoom(b,current,distance);
      if(laneDropRoom<distance){distance=laneDropRoom;b.waitReason='queue';}
      if(queued&&distance>=berthRoom){
        distance=berthRoom;b.waitReason='queue';b.queueBlockerId=b.berthOwnerId;
      }
      for(let i=0;i<b.r.stops.length;i++){
        const st=b.r.stops[i],d=(st.s-b.s)*b.dir;
        if(d>1e-6&&d<=distance){distance=d;stop=i;}
      }
      const junctionEvents=busJunctionEvents(b.r);
      for(let eventIndex=0;eventIndex<junctionEvents.length;eventIndex++){
        const event=junctionEvents[eventIndex];
        const remain=(event.s-b.s)*b.dir,body=VehicleGeometry.size(b.kind).l;
        // Vehicles turning at the terminal reach the ordinary
        // waiting position. Keep the approaching coach outside its arc
        // until release, without reserving the junction any earlier.
        if(remain>=body+.27-1e-6&&remain<=body+.27+distance&&
           event.node.x===51.57&&event.node.y===69.13&&event.dx>0&&event.dy<0&&
           (terminalOverhang(activeJunction(junctionId(event.node))?.actor)||
            nearbyVehicles(event.node.x,event.node.y,1.4,false).some(q=>q.actor.e?.b===event.node&&terminalSignalTurn(q.actor.e,q.actor.next)&&
              phase(q.actor.next.b.signal,q.actor.next.dx,q.actor.next.dy,t+.15).green&&
              phase(q.actor.next.b.signal,q.actor.next.dx,q.actor.next.dy,t+2).green))){
          distance=Math.max(0,remain-body-.27);
          b.waitReason='junction';stop=null;
          break;
        }
        // A car can enter the short Levski connector after the coach
        // reaches its normal line. Wait outside the swept turn until
        // both the approach and the crossing are clear.
        if(remain>=body+.20-1e-6&&remain<=body+.20+distance&&event.node.x===25.9&&
           event.node.y===79.85&&event.dx>.95&&b.r.num==='7'&&
           (activeJunction(junctionId(event.node))?.actor.e||
            nearbyVehicles(event.node.x,event.node.y,1.6,false).some(({actor:c})=>
              c.e?.sourceWayId==='65699525'||c.next?.sourceWayId==='65699525'||
              c.next?.sourceWayId==='1301038792'))){
          distance=Math.max(0,remain-body-.20);
          b.waitReason='junction';stop=null;
          break;
        }
        // A Han Krum vehicle may reach its stop line after the
        // westbound coach, or have already released the junction
        // while its rear still sweeps the coach lane.
        if(event.node.x===42.41&&event.node.y===68.78&&event.dx<-.95&&
           remain>=body+.32-1e-6&&remain<=body+.32+distance&&
           nearbyVehicles(event.node.x,event.node.y,1.1).some(({actor:c})=>{
             if(!c.e)return false;
             if(c.e.b===event.node)return c.e.sourceWayId==='111639651'||c.next?.sourceWayId==='111639651';
             return c.e.sourceWayId==='111639651'&&c.e.direction==='reverse'&&c.s<.7;
           })){
          distance=Math.max(0,remain-body-.32);
          b.waitReason='junction';stop=null;
          break;
        }
        // A southbound left turn crosses the northbound coach nose
        // before the trailer straightens on the side street.
        if(event.sig?.x===69.89&&event.sig.y===41.41&&event.dy<-.8&&
           remain>=body+.32-1e-6&&remain<=body+.32+distance){
          const owner=activeJunction(junctionId(event.node))?.actor;
          const turning=nearbyVehicles(event.node.x,event.node.y,1.6,false).some(({actor:c})=>
            c.kind==='semi'&&c.e?.sourceWayId==='28107681'&&c.next?.sourceWayId==='1189701283');
          if(turning||owner?.next?.sourceWayId==='1189701283'||owner?.e?.sourceWayId==='1189701283'){
            distance=Math.max(0,remain-body-.32);
            b.waitReason='junction';stop=null;
            break;
          }
        }
        // A turning vehicle can leave the following lane before its
        // rear clears the trolleybus nose. Retain the extra space only
        // while that vehicle owns the crossing.
        if(event.dx<-.95&&remain>=body+.28-1e-6&&remain<=body+.32+distance){
          const {x,y}=event.node;
          const branch=x===82.63&&y===20.99?'1183712813':x===42.41&&y===68.78?'111639651':null;
          const gap=branch==='1183712813' ? .32 : .28;
          if(branch&&remain>=body+gap-1e-6&&remain<=body+gap+distance){
            const owner=activeJunction(junctionId(event.node))?.actor;
            if(owner?.next?.sourceWayId===branch||owner?.e?.sourceWayId===branch&&owner.e.direction==='reverse'){
              distance=Math.max(0,remain-body-gap);
              b.waitReason='junction';stop=null;
              break;
            }
          }
        }
        // The northbound coaches turn east here. The leader becomes
        // perpendicular to its follower while its rear still crosses
        // the approach. Keep the nose behind that sweep until release.
        const coachGap=event.node.x===25.9&&event.node.y===79.85&&
          (b.r.num==='94'||event.dx>.95&&remain>=body+.30-1e-6&&remain<=body+.30+distance&&
            (activeJunction(junctionId(event.node))?.actor.r||
             b.r.networkReturn&&nearbyVehicles(current.x,current.y,1.4).some(q=>q.actor.r?.num==='94'&&q.p.ux>.65))) ? .30 : 0;
        // If a Gurko turn already owns this crossing, hold an arriving
        // southwest coach outside the actual remaining trailer sweep.
        // The nominal line can trap the trailer after its centre enters
        // Levski. Retain the ordinary line in every clear case.
        if(event.node.x===58.87&&event.node.y===60.99&&event.dx<-.6&&event.dy>.7&&
           b.dir===1&&Math.abs((event.setback||0)-.34)<1e-6&&
           remain>=body+.54-1e-6&&remain<=body+.54+distance){
          const claim=activeJunction(junctionId(event.node)),car=claim?.actor;
          const receiving=car?.e?.sourceWayId==='53562670'&&car.e.direction==='forward'&&
            car.prev?.sourceWayId==='608148980'&&car.prev.direction==='forward';
          const approaching=car?.e?.sourceWayId==='608148980'&&car.e.direction==='forward'&&
            car.next?.sourceWayId==='53562670'&&car.next.direction==='forward';
          if((receiving||approaching)&&!car.parking){
            const left=claim.clearAt===null?NaN:claim.clearAt-(car.distance||0),n=Math.ceil(left/.01);
            const reach=car.e.len-car.s+(approaching?car.next.len:0);
            if(!(left>0&&n<=256&&left<=reach+1e-8)){
              distance=0;b.waitReason='junction';stop=null;break;
            }
            {
              const nominal=placeBus({...b,s:event.s-body-.34});
              const staged=placeBus({...b,s:event.s-body-.54});
              let conflict=false,clear=true;
              for(let i=0;i<=n;i++){
                const p=carStepPose(car,left*i/n);
                if(vehicleFootprintsOverlap(car.kind,p,b.kind,nominal,.025))conflict=true;
                if(vehicleFootprintsOverlap(car.kind,p,b.kind,staged,.025))clear=false;
              }
              if(conflict){
                distance=clear?Math.max(0,remain-body-.54):0;
                b.waitReason='junction';stop=null;
                break;
              }
            }
          }
        }
        const measuredNansenGap=nansenCoachStage(b,event,remain,distance,body);
        if(measuredNansenGap===Infinity){b.waitReason='junction';distance=0;break;}
        const rail=!event.sig?Math.max(measuredNansenGap,coachGap||event.setback||(remain<body+.30&&remain>=body+.20-1e-6?forkSetback(event):0)):event.sig&&b.dir===1&&remain>=body+.045-1e-6&&remain<=body+event.lookahead+distance?
          Math.max(event.setback||0,botevTurnSetback(b,event),typeof RailGeometry!=='undefined'?railSetback(event):0):0;
        // A bus starting inside the extended approach still obeys the
        // signal at the ordinary line unless it already owns the crossing.
        const committed=!event.splitEntry&&rail>.045&&remain<body+rail-1e-6&&activeJunction(junctionId(event.node))?.actor===b;
        let d=remain-body-(remain>=body+rail-1e-6||committed?Math.max(.045,rail):.045);
        // A service can start between Praga's outer turn setback and
        // its rail line. It still needs admission before the tram bend.
        // Do not move an already-committed vehicle back to either line.
        if(!committed&&event.sig?.x===2.1&&event.sig.y===63.72&&event.dx<-.9&&
           remain<body+rail-1e-6&&remain>=body+.78-1e-6)d=remain-body-.78;
        if(b.dir===1&&remain-body>distance+event.lookahead)break;
        // A vehicle can approach Trakia after the coach has entered
        // the link. Claim from behind the turn before either advances.
        if(remain>=body+.58-1e-6&&remain<=body+.58+distance&&trakiaTurn(event,b))
          d=remain-body-.58;
        // A northbound trolleybus stopped on red must reserve from behind the
        // eastbound turn even if the next green starts with a blocked exit.
        const turnGap=remain-body-.25;
        if(event.sig?.x===67.49&&event.sig.y===10.51&&event.dy<-.95&&(b.r.num==='6'||b.r.num==='11')&&
           turnGap>=-1e-6&&turnGap<distance&&turnGap<d&&
           (previousQueue?.events===junctionEvents&&previousQueue.index===eventIndex||
            mustStopSignal(event.sig,event.dx,event.dy,t,b.v,turnGap)))d=turnGap;
        if(measuredNansenGap>.045&&d>=-1e-6&&d<distance){b.waitReason='junction';distance=Math.max(0,d);break;}
        if(d>=-1e-6&&d<distance){
          const red=event.sig&&mustStopSignal(event.sig,event.dx*b.dir,event.dy*b.dir,t,b.v,d);
          if(red||(!covered&&!reserveBusApproach(b,junctionEvents,eventIndex,body,R,t))){
            b.waitReason=red?'signal':b.approachBlock||'junction';
            if(!covered&&event.sig&&b.dir===1&&Math.abs(d)<1e-6){
              b.signalQueue=previousQueue?.events===junctionEvents&&previousQueue.index===eventIndex&&
                previousQueue.path===b.r&&Math.abs(previousQueue.s-b.s)<1e-6?previousQueue:
                {since:clock,events:junctionEvents,index:eventIndex,path:b.r,s:b.s};
              if(!red&&b.approachBlock==='downstream')b.signalQueue.blockedExit=true;
            }
            if(event.splitLight&&b.approachBlock==='rail-crossing'&&b.missedRail!==event.splitLight){
              b.missedRail=event.splitLight;b.railWaitStart=clock;
            }
            if(red&&b.missedRail)requestRailGap(b,junctionEvents,eventIndex,t,body,R);
            if(!red&&event.sig&&b.approachBlock==='rail-crossing'&&b.missedRail!==event){
              b.missedRail=event;b.railWaitStart=clock;
            }
            distance=Math.max(0,d);stop=null;
          }
        }
      }
      const beforeTram=distance,bendRoom=coachBendRoom(b,current,distance,R);
      if(bendRoom>1e-8)b.tramObstruction=priorRail;
      const tramDistance=tramClearance(b.kind,current,bendRoom,R,d=>placeBus({...b,s:b.s+d*b.dir}),.06,false,b,dt);
      if(tramDistance>=bendRoom)b.tramObstruction=null;
      if(tramDistance<beforeTram){distance=tramDistance;stop=null;b.waitReason='tram';}
      const roadDistance=occupiedRoadClearance(b.kind,current,distance,d=>placeBus({...b,s:Math.max(0,Math.min(b.r.len,b.s+d*b.dir))}),b);
      if(roadDistance<distance){distance=roadDistance;stop=null;}
      // A coach creeping behind a leader can advance by micrometres as
      // the kerb offset settles. Keep the queue visible below 0.02 tiles/s.
      if(turningCoaches.size&&distance>0&&inCoachTurn(b,b.kind,placeBus({...b,s:b.s+distance*b.dir}))){
        distance=0;stop=null;b.waitReason='junction';
      }
      if(distance>dt*.02){b.waitReason=null;b.missedRail=null;b.windowEntry=null;b.terminalSince=null;}
      b.stopProfileSpeed=stop!==null?0:dt>0?desiredDistance/dt:speed;
      b.braking=b.stopProfileSpeed+1e-7<speed||distance+1e-7<desiredDistance;
      if(b.tramObstruction?.seconds>=12&&!b.tramObstruction.tried&&!hasPassengerActivity(b)){
        b.tramObstruction.tried=true;
        if(tryBusRecoveryReroute(b,current,R))continue;
        if(!b.tramObstruction.managed){
          b.retired=true;b.fadeRemaining=BUS_EXIT_FADE_SECONDS;b.pendingReturn=null;b.dispatchWait=0;
          b.recoveryReason='tramBlocked';transitRecoveryStats.tramBlocked++;b.tramObstruction=null;
          continue;
        }
      }
      // A stop-line residual can round away at this route position but
      // still advance a smaller odometer, breaking continuous wait tracking.
      const priorS=b.s;
      b.s+=distance*b.dir;
      if(!covered&&b.waitReason&&b.s===priorS&&stop===null&&b.s<b.r.len)
        b.blockedSeconds=priorBlocked+dt;
      b.distance=(b.distance||0)+Math.abs(b.s-priorS);
      if(stop!==null){
        b.stop=stop;
        const platform=b.r.stops[stop];
        b.passengerStop=!covered&&(!!b.passengers?.length||!!R?.peds?.some(q=>
          q.transitLeg==='waiting'&&!q.boarding&&boardingIntentMatches(b,q,platform)));
        b.pendingDoors=b.passengerStop?platform:null;
        b.pendingAlight=false;b.exitRetry=0;b.exitBudget=1+(b.passengers?.length||0);
        if(!b.pendingDoors)closeBoardingWindow(b,platform,R);
        b.wait=b.pendingDoors?1.05:EMPTY_STOP_SECONDS;
      }
      // When the platform coincides with the terminus, finish its door
      // event before deciding whether the vehicle can leave service.
      if(b.s>=b.r.len&&stop!==null&&hasPassengerActivity(b))continue;
      if(arc?.edge&&b.s>=b.r.len){b.s=b.r.len;b.stopProfileSpeed=0;}
      else if(b.s>=b.r.len){
        const overshoot=b.s-b.r.len;
        b.s=b.r.len;b.wait=0;
        const end=b.r.pts.at(-1),atBoardEdge=Math.min(end[0],end[1],GRID-end[0],GRID-end[1])<.02;
        const hasTerminalStop=b.r.stops.some(st=>b.r.len-st.s<=.32);
        if(b.finishing&&!hasPassengerActivity(b)){
          b.retired=true;b.fadeRemaining=BUS_EXIT_FADE_SECONDS;b.pendingReturn=null;b.dispatchWait=0;
        }else if(b.r.throughReturn&&b.r.returnPath){
          b.r=b.r.returnPath;b.s=overshoot;b.stop=-1;
        }else if(!b.r.returnPath&&(atBoardEdge||!hasTerminalStop)){
          // Keep the terminal curb offset and any junction claim during the
          // fade: the visible coach still occupies that physical footprint.
          // An in-board endpoint without a mapped stop is a clipped run, not
          // evidence of a passenger terminal.
          b.retired=true;b.fadeRemaining=BUS_EXIT_FADE_SECONDS;b.dispatchWait=0;
        }else {
          b.layover=2.5;b.terminalHold=true;
        }
      }
      if(!covered&&(!(b.layover>0)||b.terminalHold))moveIndexedVehicle(b,'bus',placeBus(b));
    }
  }

  function hasPassengerActivity(b){return (b?.passengers?.length||0)>0||(b?.boarders||[]).some(p=>!p.gone&&p.boarding&&p.transitPlan)||
    !!(typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.()&&typeof SofiaWalk!=='undefined'&&SofiaWalk.ride?.id===b?.id);}
  // OSM runs have no GTFS trip IDs. Only replace a single coincident,
  // aligned simulated coach. An ambiguous match leaves clearance in charge.
  function busReplacement(row){
    if(!row.lineKnown||!Number.isFinite(row.bearing))return null;
    const angle=(row.bearing-90)*Math.PI/180;
    let match=null;
    for(const b of buses){
      if(b.turning||b.kind!==row.kind||String(b.num)!==String(row.num)||b.retired||b.layover>0||hasPassengerActivity(b))continue;
      const p=placeBus(b);
      if(!!p.underground!==!!row.underground||Math.cos(angle-p.ang)<.8||
         !vehicleFootprintsOverlap(b.kind,p,row.kind,{...row,ang:angle}))continue;
      if(match)return null;
      match=b.id;
    }
    return match;
  }
  const liveRoadTransit=(observations)=>{
    if(!observations&&typeof SofiaLive==='undefined')return [];
    observations??=SofiaLive.simulationRows;
    const live=observations?observations.filter(v=>v.kind==='bus'||v.kind==='trolleybus'):
      [...SofiaLive.list('bus'),...SofiaLive.list('trolleybus')];
    if(!live.length)return live;
    const protectedIds=new Set(buses.filter(b=>b.turning||hasPassengerActivity(b)).map(b=>b.id));
    return live.filter(row=>!protectedIds.has(row.replacementId));
  };
  function officialRoadFleet(){return typeof SofiaLive!=='undefined'&&SofiaLive.officialOnly?.();}
  function protectedRoadDeparture(b){return b.turning||hasPassengerActivity(b);}
  function representedBusServices(live){
    const represented=new Set(live.filter(v=>v.lineKnown&&v.replacementId!=null).map(v=>v.replacementId));
    if(officialRoadFleet())for(const b of buses)if(!protectedRoadDeparture(b))represented.add(b.id);
    return represented;
  }
  function visibleBuses(observations){
    const live=liveRoadTransit(observations),represented=representedBusServices(live);
    return [...live,...buses.filter(b=>(!b.retired||b.fadeRemaining>0||b.fadeInRemaining>0||b.transitionBlocked)&&
      (!(b.layover>0)||b.terminalHold)&&!represented.has(b.id))].map(b=>{
      if(b.source==='live'||b.source==='stale')return b;
      // Preserve intermediate presentation snapshots without applying
      // another trip's zero-opacity ownership flag to unrelated coaches.
      const opacity=typeof SofiaLive!=='undefined'?SofiaLive.simOpacity?.(b.kind,b.num):1;
      return opacity>0&&opacity<1?{...b,handoffOpacity:opacity,handoffPhase:'to-live'}:b;
    });
  }
  // A circular relation can repeat its departure platform as its terminal.
  // The final segment may be absent from the road-validated simulation.
  // Use only the observed approach on that segment, never another lap.
  const terminalApproaches=new WeakMap();
  function liveTerminalEta(b,stop){
    if(typeof SOFIA_BUS==='undefined'||!SofiaLive.routePaths||!SofiaLive.closedPath)return null;
    const routes=SOFIA_BUS.filter(r=>r.mode===b.kind&&busLine(r.n)===String(b.num));
    if(routes.length!==1)return null;
    const stops=routes[0].s,first=stops?.[0],last=stops?.at(-1);
    if(!first?.nodeId||stops.length<3||first.nodeId!==last.nodeId||
       last.x!==stop.x||last.y!==stop.y)return null;
    const paths=SofiaLive.routePaths(b);
    if(paths.length!==1||!SofiaLive.closedPath(paths[0]))return null;
    const path=paths[0],end=path.pts.at(-1);
    if(Math.hypot(end[0]-stop.x,end[1]-stop.y)>.8)return null;
    const p=SofiaLive.project(path,b.x,b.y,b.etaBearing,true,true);
    if(!p||p.ambiguous||p.s<=path.cum.at(-2)||p.s>=path.len)return null;
    const seconds=SofiaLive.conservativeEta(path.len-p.s,b);
    if(!Number.isFinite(seconds))return null;
    let crossings=terminalApproaches.get(path);
    if(!crossings){
      const start=path.pts.at(-2),len=path.len-path.cum.at(-2);
      const dx=(end[0]-start[0])/len,dy=(end[1]-start[1])/len;
      crossings=[];
      for(const sig of signals){
        const x=sig.x-start[0],y=sig.y-start[1],along=x*dx+y*dy;
        if(along>0&&along<len&&Math.abs(x*dy-y*dx)<.4)crossings.push(path.cum.at(-2)+along);
      }
      terminalApproaches.set(path,crossings);
    }
    return seconds+16*crossings.filter(s=>s>p.s).length;
  }
  // While the transit panel is open, match platform coordinates,
  // never just the name shared by opposite directions. A return path
  // carries simulated stop events but is not evidence for a live trip.
  function roadArrivals(x,y,kind){
    if(!busRoutes||typeof SOFIA_BUS_STOPS==='undefined'||!Number.isFinite(x)||!Number.isFinite(y))return null;
    const fleet=visibleBuses().filter(b=>b.kind===kind&&!b.finishing&&!b.retired&&!b.transitionBlocked&&!b.layover);
    const runs=busRoutes.filter(r=>r.kind===kind);
    const key=p=>p.x+','+p.y;
    const served=new Set(runs.flatMap(r=>r.stops.map(key)));
    const liveRuns=new Map();
    for(const r of runs){
      const num=String(r.num);
      if(!liveRuns.has(num))liveRuns.set(num,[]);
      liveRuns.get(num).push(r);
    }
    let stop=null,distance=Infinity;
    for(const st of SOFIA_BUS_STOPS){
      if(!st.n||!served.has(key(st))||st.x<0||st.y<0||st.x>GRID||st.y>GRID)continue;
      const d=Math.hypot(x-st.x,y-st.y);
      if(d<distance){stop=st;distance=d;}
    }
    if(!stop)return null;
    const rows=new Map();
    const onward=(r,target)=>{
      const next=r.stops.find(s=>s.s>target.s);
      if(!next)return null;
      return SOFIA_BUS_STOPS.find(s=>key(s)===key(next)&&s.n)?.n||null;
    };
    for(const b of fleet){
      if(!stop.nums.some(n=>busLine(n)===String(b.num)))continue;
      const live=b.source==='live',stale=b.source==='stale';
      let seconds=null,upperSeconds=null,nextStop=null,terminal=false;
      if(live||stale){
        if(!b.lineKnown)continue;
        if(live&&Number.isFinite(b.etaBearing)){
          const fix=SofiaLive.arrivalPose?.(b,true)??b;
          const candidates=pose=>{
            const matches=[];
            for(const r of liveRuns.get(String(b.num))||[]){
              const p=SofiaLive.project(r,pose.x,pose.y,pose.etaBearing,true,true);
              if(p)matches.push({r,s:p.s,ambiguous:p.ambiguous});
            }
            return matches;
          };
          const matches=candidates(fix);
          if(!matches.length){
            seconds=liveTerminalEta(fix,stop);
            terminal=Number.isFinite(seconds);
          }
          if(matches.length===1&&!matches[0].ambiguous){
            const {r,s}=matches[0],targets=r.stops.filter(st=>key(st)===key(stop));
            if(!targets.length||targets[0].s<s)continue;
            if(targets.length===1&&(!SofiaLive.orderedPlatforms||SofiaLive.orderedPlatforms(r))){
              const estimate=from=>{
                const between=st=>st.s>from&&st.s<targets[0].s;
                const base=SofiaLive.conservativeEta(targets[0].s-from,b,r.stops.filter(between).length);
                return Number.isFinite(base)?base+16*r.lights.filter(between).length:null;
              };
              seconds=estimate(s);
              if(Number.isFinite(seconds))nextStop=onward(r,targets[0]);
              if(fix!==b&&Number.isFinite(seconds)){
                const views=candidates(b),shown=views[0];
                if(views.length===1&&shown.r===r&&!shown.ambiguous&&shown.s<s)upperSeconds=estimate(shown.s);
              }
            }
          }
        }
      }else{
        if(b.dir!==1||!b.r||!Number.isFinite(b.s))continue;
        const targets=b.r.stops.filter(st=>key(st)===key(stop));
        if(!targets.length)continue;
        const target=targets[0],remaining=target.s-b.s;
        const ordered=targets.length===1&&(typeof SofiaLive==='undefined'||!SofiaLive.orderedPlatforms||
          SofiaLive.orderedPlatforms(b.r));
        if(ordered)nextStop=onward(b.r,target);
        const here=b.wait>0&&b.r.stops[b.stop]===target;
        if(remaining<=1e-6&&!here)continue;
        if(here)seconds=0;
        else if(ordered&&Number.isFinite(b.v)&&b.v>0&&Number.isFinite(b.wait)&&b.wait>=0&&(!b.waitReason||b.waitReason==='dwell')){
          const between=st=>st.s>b.s&&st.s<target.s;
          const signals=busJunctionEvents(b.r).filter(e=>e.sig&&between(e)).length;
          const stops=b.r.stops.filter(between).length;
          // Budget a full signal cycle and maximum passenger dwell.
          seconds=Math.ceil(remaining/b.v+(b.wait||0)+16*signals+9*stops+(stops+1)*BUS_RAMP_SECONDS);
        }
      }
      const old=rows.get(String(b.num));
      if(!old||seconds!==null&&(old.seconds===null||seconds<old.seconds))
        rows.set(String(b.num),{num:b.num,seconds,upperSeconds,live,stale,stopped:live&&!!b.stopped,noProgress:live&&!!b.noProgress,observedAt:b.observedAt,nextStop,terminal,
          waitReason:!live&&!stale&&seconds===null?b.waitReason:null,
          reportedStop:live&&typeof SofiaLive!=='undefined'?SofiaLive.reportedStop?.(b):null});
    }
    const eta=[...rows.values()].sort((a,b)=>(a.seconds??Infinity)-(b.seconds??Infinity)).slice(0,4);
    return {stop,eta:typeof SofiaLive!=='undefined'&&SofiaLive.arrivalDetails?
      eta.map(row=>SofiaLive.arrivalDetails(kind,row)):eta};
  }
  const busPoseCache=new WeakMap();
  // Shift only on straight stretches with room on the mapped road.
  // Limit lateral travel to .2 tiles per tile, tapering at both ends.
  const MAX_BUS_SHIFT=.19,DONDUKOV_SHIFT=.33;
  const outerLanePaths=new WeakSet();
  const nansenApproaches=new WeakMap(),evlogiApproaches=new WeakMap(),laneProfiles=new WeakMap(),pragaApproaches=new WeakMap(),operaTurns=new WeakMap(),coachCorners=new WeakMap();
  const PRAGA_IN=3.45,PRAGA_OUT=1.85,PRAGA_OFFSET=.235;
  let trackCells;
  // A simplified transit shape can cut across the centre of a two-way
  // road. Recover the missing right-hand clearance from the nearest
  // aligned segment, without moving the route or its stop distances.
  function mappedBusShift(x,y,ux,uy){
    let best=.18,shift=0;
    for(const e of StreetGeometry.nearby(x-.18,y-.18,x+.18,y+.18)){
      if(!StreetGeometry.motorRoad(e.r))continue;
      const dot=ux*e.dx+uy*e.dy;
      if(Math.abs(dot)<.99)continue;
      const d=StreetGeometry.distance(e,x,y);
      if(d>=best)continue;
      best=d;
      const side=((y-e.a[1])*e.dx-(x-e.a[0])*e.dy)*Math.sign(dot);
      // Keep space for a passing car on the same half of the carriageway.
      const room=2*(VehicleGeometry.size('bus').w+VehicleGeometry.size('sedan').w)+GAP+.012;
      if(StreetGeometry.width(e.r)/2<room){
        // Narrow undivided arterials have no separate passing strip.
        // Centre the coach on its own side of the mapped road even
        // when a simplified route cuts inside the opposing lane.
        const half=StreetGeometry.width(e.r)/2;
        shift=!e.r.o&&!e.r.r&&half>=.33&&side<0?
          Math.min(MAX_BUS_SHIFT,LANE-side-LANE*.5):0;
        continue;
      }
      // A small centreline error still puts mirrors into the opposing
      // lane. Reserve one lane width from the mapped centre, tapering
      // continuously to the normal passing offset on the correct side.
      const passing=VehicleGeometry.size('bus').w+.012;
      shift=e.r.o||e.r.r||side>=LANE-passing?0:Math.min(MAX_BUS_SHIFT,LANE-side-LANE*.5);
    }
    return shift;
  }
  const insideTurns=new WeakMap();
  function busLaneOffsets(path){
    if(!path.cum||path.len<4)return null;
    let offsets=laneProfiles.get(path);
    if(!offsets){
      if(!trackCells){
        trackCells=new Map();
        for(const e of typeof RailGeometry==='undefined'?[]:RailGeometry.edges()){
          for(let x=Math.floor(Math.min(e.a[0],e.b[0])-.5);x<=Math.max(e.a[0],e.b[0])+.5;x++)
          for(let y=Math.floor(Math.min(e.a[1],e.b[1])-.5);y<=Math.max(e.a[1],e.b[1])+.5;y++){
            const key=x*(GRID+2)+y;
            if(!trackCells.has(key))trackCells.set(key,[]);
            trackCells.get(key).push(e);
          }
        }
      }
      offsets=new Float32Array(path.pts.length);
      const junctions=path.lights?busJunctionEvents(path):[];
      const evlogi=junctions.find(e=>e.node.x===78.2&&e.node.y===58.25&&e.dx>.65&&e.dx<=.68&&e.dy>.65);
      if(evlogi)evlogiApproaches.set(path,evlogi.s);
      const nansen=junctions.find(e=>e.node.x===27.57&&e.node.y===66.96&&e.dx<-.8);
      const approach=nansen&&edges.find(e=>e.sourceWayId==='672412400'&&e.b.x===nansen.node.x&&e.b.y===nansen.node.y);
      if(approach)nansenApproaches.set(path,{s:nansen.s,approach});
      const clear=VehicleGeometry.size('bus').w+VehicleGeometry.size('tram').w+.06;
      for(let i=1;i<offsets.length-1;i++){
        const [x,y]=path.pts[i],a=path.pts[i-1],b=path.pts[i+1];
        // Opposing Levski route chords converge at two bends and
        // the divided-road split. Use the axle direction to exclude
        // crossing services and keep the larger offset at the split.
        const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<.001)continue;
        const ux=(b[0]-a[0])/len,uy=(b[1]-a[1])/len;
        // Westbound coaches pass the outer corner of the TM22 bend
        // between two junctions. Leave room for the articulated tail.
        if(ux<-.98&&Math.abs(x-79.65)<1.25&&Math.abs(y-21.25)<.35&&
           roadClear('bus',x-uy*.21,y+ux*.21,Math.atan2(uy,ux)))
          offsets[i]=Math.max(offsets[i],.21-LANE*.5);
        // Opposing 94 and trolleybus 3 chords converge before the bend.
        if(Math.hypot(x-70.3,y-49.3)<1.9&&Math.abs(ux*.66+uy*.751)>.99&&
           roadClear("bus",x-uy*.17,y+ux*.17,Math.atan2(uy,ux)))offsets[i]=.17-LANE*.5;
        const split=Math.abs(x-71.23)<.7&&Math.abs(y-34.52)<2&&Math.abs(uy)>.9;
        if(split||
           Math.abs(x-61.3)<1.9&&Math.abs(y-58.2)<1.9&&Math.abs(ux*.666-uy*.746)>.99||
           Math.abs(x-69.2)<.65&&Math.abs(y-44.5)<2&&Math.abs(ux*.21-uy*.978)>.99){
          const off=split ? .19 : .15;
          if(roadClear('bus',x-uy*off,y+ux*off,Math.atan2(uy,ux)))
            offsets[i]=off-LANE*.5;
        }
        const span=(path.cum[i]-path.cum[i-1])*(path.cum[i+1]-path.cum[i]);
        if((x-a[0])*(b[0]-x)+(y-a[1])*(b[1]-y)<.999*span)continue;
        const near=trackCells.get(Math.floor(x)*(GRID+2)+Math.floor(y));
        const parallel=near?.some(e=>Math.abs(ux*e.dx+uy*e.dy)>.98&&StreetGeometry.distance(e,x,y)<.22);
        // Keep mid-block departures on their source alignment.
        if(!parallel&&!junctions.some(e=>Math.abs(e.s-path.cum[i])<3))continue;
        const shift=parallel?MAX_BUS_SHIFT:mappedBusShift(x,y,ux,uy);
        if(!shift)continue;
        const px=x-uy*(LANE*.5+shift),py=y+ux*(LANE*.5+shift);
        if(near?.some(e=>StreetGeometry.distance(e,px,py)<clear))continue;
        if(!VehicleGeometry.roadClear('bus',px,py,Math.atan2(uy,ux)))continue;
        // At Sofia University the northbound platform is outside the
        // through lane. Dropping the mapped offset before the bay opens
        // steers the trolleybus into opposing traffic before boarding.
        if(path.stops?.some(stop=>Math.abs(stop.s-path.cum[i])<.45&&
          !(stop.nodeId===1509496719&&uy<-.96)))continue;
        offsets[i]=Math.max(offsets[i],shift);
      }
      // Route 79 turns between two queues. A rotating lateral offset
      // at the raw vertex swings the rear through both stop lines.
      // Intersect the offset tangents and round their join instead.
      const corner=path.pts.findIndex(([x,y])=>x===94.53&&y===13.77);
      if(corner>0&&corner+1<path.pts.length){
        const [x,y]=path.pts[corner],a=path.pts[corner-1],b=path.pts[corner+1];
        const from=Math.atan2(y-a[1],x-a[0]),to=Math.atan2(b[1]-y,b[0]-x);
        if(from>0&&from<.6&&to>1.3&&to<1.6){
          const ax=Math.cos(from),ay=Math.sin(from),bx=Math.cos(to),by=Math.sin(to);
          const span=1.05;
          const off=VehicleGeometry.size('bus').w+.012;
          const inset=off*Math.tan((to-from)/2);
          coachCorners.set(path,{s:path.cum[corner],ax,ay,bx,by,
            x:x-ay*off-ax*inset,y:y+ax*off-ay*inset,inset,span});
        }
      }
      // Opposite source chords cut across the waiting trolleybus nose.
      // Keep both coaches right through the bend and taper on the straights.
      const diagonal=junctions.find(e=>e.node.x===67.63&&e.node.y===51.19&&Math.abs(e.dy)>.7);
      if(diagonal)for(let i=1;i<offsets.length-1;i++){
        if(Math.abs(path.cum[i]-diagonal.s)>2.1)continue;
        const [x,y]=path.pts[i],a=path.pts[i-1],b=path.pts[i+1];
        const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),off=.19;
        if(roadClear('bus',x-Math.sin(angle)*off,y+Math.cos(angle)*off,angle))
          offsets[i]=Math.max(offsets[i],off-LANE*.5);
      }
      // Southbound line 9 cuts toward oncoming traffic at the two
      // Rakovski bends. Ease the coach right within the carriageway.
      if(path.num==='9')for(let i=1;i<offsets.length-1;i++){
        const [x,y]=path.pts[i],a=path.pts[i-1],b=path.pts[i+1];
        if(b[1]<=a[1])continue;
        const u=Math.min(1,x>52.9&&x<54.1?Math.min(y-17.5,22.2-y):
          x>54.6&&x<55.5?1.7-Math.abs(y-31.34):0);
        if(u<=0)continue;
        const ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const off=.11+.075*u*u*(3-2*u);
        if(roadClear(path.kind,x-Math.sin(ang)*off,y+Math.cos(ang)*off,ang))
          offsets[i]=Math.max(offsets[i],off-LANE*.5);
      }
      // Opposing line 9 chords share a vertex here. Keep both cabs
      // right until the rear axle clears, then use the usual taper.
      if(path.num==='9'){
        const bend=path.pts.findIndex(([x,y])=>x===55.11&&y===31.34);
        if(bend>0)for(let i=1;i<offsets.length-1;i++){
          if(Math.abs(path.cum[i]-path.cum[bend])<1.6)offsets[i]=Math.max(offsets[i],.075);
        }
      }
      // At both Rakovski bends the simplified chord cuts into the
      // opposing lane. Keep the coach to the right through the vertex,
      // including the rear axle, before easing back toward the platform.
      const rakovski=junctions.find(e=>e.node.x===52.36&&e.node.y===38.34&&e.dy<-.85);
      if(rakovski&&path.num==='9')for(let i=1;i<offsets.length-1;i++){
        const d=path.cum[i]-rakovski.s;
        // Continue past the Oborishte platform. Dropping back to the
        // centre here brings the rear into a queued southbound trailer.
        if(!(d>=-6.1&&d<=-3.6||d>=4.5&&d<=7.4))continue;
        const [x,y]=path.pts[i],a=path.pts[i-1],b=path.pts[i+1];
        const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const off=.19;
        if(roadClear('bus',x-Math.sin(angle)*off,y+Math.cos(angle)*off,angle))
          offsets[i]=Math.max(offsets[i],off-LANE*.5);
      }
      const turn=junctions.find(e=>e.node.x===70.04&&e.node.y===22.48&&e.dx<-.98);
      const east=junctions.find(e=>e.node.x===70.12&&e.node.y===22.86&&e.d<.001);
      // The event tangent at the source vertex may be the incoming
      // one. Use the actual outgoing segment to identify a right turn.
      const k=east?path.cum.findIndex(s=>Math.abs(s-east.s)<.001):-1;
      const out=k>=0&&path.pts[k+1],length=out&&path.cum[k+1]-path.cum[k];
      if(out&&length>0&&(out[0]-path.pts[k][0])/length>.98){
        outerLanePaths.add(path);
        operaTurns.set(path,{s:east.s,dx:(out[0]-path.pts[k][0])/length,dy:(out[1]-path.pts[k][1])/length});
      }
      if(turn){
        outerLanePaths.add(path);
        operaTurns.set(path,turn);
      }
      // N4 waits here beside the western turnout. Carry the outer
      // lane through the signal instead of moving back onto the rails.
      const west=path.pts.findIndex(([x,y])=>x===6.03&&y===28.09);
      if(west>=0&&path.pts[west+1]?.[1]>28.09){
        outerLanePaths.add(path);
        for(let i=west;i<offsets.length-1;i++){
          if(path.pts[i][1]<29.85)continue;
          const [x,y]=path.pts[i];
          if(y>38||Math.abs(x-6.1)>.2)break;
          const shift=.205;
          if(roadClear('bus',x-LANE*.5-shift,y,Math.PI/2))
            offsets[i]=Math.max(offsets[i],shift);
        }
      }
      const terminal=path.pts.findIndex(([x,y])=>x===68.1&&y===50.11);
      if(terminal>1&&path.pts[terminal-1][1]<50.11){
        for(let i=1;i<offsets.length-1;i++){
          const d=path.cum[i]-path.cum[terminal];
          if(d>=-2.1&&d<=1.7)offsets[i]=Math.max(offsets[i],.21);
        }
      }
      const eastern=junctions.find(e=>stefanoSignal(e.node)&&e.dy>.98);
      if(eastern)for(let i=1;i<offsets.length-1;i++){
        const d=path.cum[i]-eastern.s;
        if(d< -7||d>.55)continue;
        const [x,y]=path.pts[i],shift=.115;
        if(roadClear('bus',x-eastern.dy*(LANE*.5+shift),y+eastern.dx*(LANE*.5+shift),Math.atan2(eastern.dy,eastern.dx)))
          offsets[i]=Math.max(offsets[i],shift);
      }
      // Westbound coaches cut across the inside eastbound queue
      // when the two carriageways diverge at the Dondukov fork.
      const fork=junctions.find(e=>e.node.x===32.51&&e.node.y===28.19&&e.dx<-.95);
      if(fork)for(let i=1;i<offsets.length-1;i++){
        if(path.cum[i]<fork.s-.01||path.cum[i]>fork.s+.46)continue;
        const [x,y]=path.pts[i],shift=.13;
        if(roadClear('bus',x-fork.dy*(LANE*.5+shift),y+fork.dx*(LANE*.5+shift),Math.atan2(fork.dy,fork.dx)))
          offsets[i]=Math.max(offsets[i],shift);
      }
      // Keep northbound Botev traffic on the outer lane while it
      // waits for the downstream signal beside the transverse rail.
      const entry=junctions.find(e=>e.botevEntry);
      if(entry){
        outerLanePaths.add(path);
        for(let i=1;i<offsets.length-1;i++){
          const d=path.cum[i]-entry.s;
          if(d< -2.6||d>1.3)continue;
          const [x,y]=path.pts[i],shift=.213;
          if(roadClear('bus',x-entry.dy*(LANE*.5+shift),y+entry.dx*(LANE*.5+shift),Math.atan2(entry.dy,entry.dx)))
            offsets[i]=Math.max(offsets[i],shift);
        }
      }
      // The shared GTFS chord lies on the rails between the two
      // carriageways. Follow the outer lane until the tracks turn south.
      const bend=junctions.find(e=>e.dondukov);
      if(bend)outerLanePaths.add(path);
      if(bend)for(let i=1;i<offsets.length-1;i++){
        const d=path.cum[i]-bend.s;
        const u=Math.min(1,(d+7)/1.7,(.78-d)/1.7);
        if(u<=0)continue;
        const [x,y]=path.pts[i],shift=DONDUKOV_SHIFT*u;
        if(VehicleGeometry.roadClear('bus',x-bend.dy*(LANE*.5+shift),y+bend.dx*(LANE*.5+shift),Math.atan2(bend.dy,bend.dx)))
          offsets[i]=Math.max(offsets[i],shift);
      }
      // The short airport services terminate on the shared boulevard.
      // Keep the inbound cab on its side during the terminal layover.
      const last=path.pts.length-1,tip=path.pts[last];
      const inbound=tip[0]===60.69&&tip[1]===58.98&&path.pts[last-1][0]>tip[0];
      if(inbound)for(let i=last;i>0&&path.len-path.cum[i]<2.5;i--)
        offsets[i]=Math.max(offsets[i],.14);
      // Preserve the three-metre docking envelope on both ends of a
      // stop segment before the slope limit propagates up the road.
      for(const stop of path.stops||[]){
        for(let i=1;i<offsets.length&&path.cum[i-1]<=stop.s;i++){
          if(path.cum[i]<stop.s)continue;
          offsets[i-1]=Math.min(offsets[i-1],3/25);
          offsets[i]=Math.min(offsets[i],3/25);
        }
      }
      for(let i=1;i<offsets.length;i++)offsets[i]=Math.min(offsets[i],offsets[i-1]+.2*(path.cum[i]-path.cum[i-1]));
      for(let i=offsets.length-2;i>=0;i--)offsets[i]=Math.min(offsets[i],offsets[i+1]+.2*(path.cum[i+1]-path.cum[i]));
      // Trolleybuses approaching Skobelev share a one-way carriageway
      // with the Praga tracks. Keep the stop and approach on the left
      // of the rails, including graph returns with sparse vertices.
      const stop=path.pts.findIndex(([x,y])=>Math.hypot(x-4.75,y-66.42)<.001);
      if(stop>0&&junctions.some(e=>e.node.x===2.1&&e.node.y===63.72&&e.s<path.cum[stop]))
        pragaApproaches.set(path,path.cum[stop]);
      // At a sharp right turn the rotating lane offset can outrun
      // the forward movement of the chassis. At the bisector the
      // angular rate per tile is tan(halfAngle)/axle. Round the
      // affected inside lanes without changing a boarding anchor.
      const body=VehicleGeometry.size(path.kind),axle=body.l*.62;
      for(let i=1;i+1<path.pts.length;i++){
        const [x,y]=path.pts[i],a=path.pts[i-1],b=path.pts[i+1];
        const dx=x-a[0],dy=y-a[1],ux=b[0]-x,uy=b[1]-y;
        const dot=dx*ux+dy*uy,cross=dx*uy-dy*ux;
        if(dot>=0||cross<=0||dot*dot*3>cross*cross)continue; // coachBend owns hairpins
        const s=path.cum[i],kerb=path.stops?.some(st=>st.s>s&&st.s-s<1.5);
        // Begin steering only after the bus leaves its stop line.
        const entry=junctions.find(e=>e.sig&&Math.abs(e.s-s)<1e-6);
        const span=entry?Math.min(.45,body.l+(entry.setback||0)):.45;
        if(s<span||s>path.len-span||path.stops?.some(st=>Math.abs(st.s-s)<=span))continue;
        const off=Math.max(body.w+.012,LANE*.5+offsets[i],kerb?LANE*.5+BAY:0);
        const half=Math.atan2(cross,dot)*.5,factor=Math.tan(half);
        if(off*factor<axle*Math.cos(half))continue;
        const la=Math.hypot(dx,dy),lb=Math.hypot(ux,uy);
        if(!insideTurns.has(path))insideTurns.set(path,[]);
        insideTurns.get(path).push({x,y,s,span,factor,ax:dx/la,ay:dy/la,bx:ux/lb,by:uy/lb});
      }
      laneProfiles.set(path,offsets);
    }
    return offsets;
  }
  function busAxle(path,i,s){
    const {cum,pts}=path;
    while(i>0&&cum[i]>s)i--;
    while(i+2<pts.length&&cum[i+1]<s)i++;
    const a=pts[i],b=pts[i+1],t=(s-cum[i])/(cum[i+1]-cum[i]||1);
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  // At a hairpin the axle chord nearly vanishes. Interpolate the
  // signed change of tangent across the wheelbase instead of snapping
  // to the current segment. Search across short source subdivisions.
  function coachBend(path,lo,s,axle){
    const {pts,cum}=path;
    let i=lo;
    while(i>0&&cum[i]>s-axle)i--;
    for(i++;i+1<pts.length&&cum[i]<s+axle;i++){
      if(cum[i]<axle||cum[i]>path.len-axle)continue;
      const [x,y]=pts[i],a=pts[i-1],b=pts[i+1];
      const dx=x-a[0],dy=y-a[1],ux=b[0]-x,uy=b[1]-y;
      const dot=dx*ux+dy*uy;
      if(dot>=0)continue;
      const cross=dx*uy-dy*ux;
      if(dot*dot*3<=cross*cross)continue;
      return Math.atan2(dy,dx)+Math.atan2(cross,dot)*(.5+(s-cum[i])/(2*axle));
    }
    return null;
  }
  function placeBus(b){
    if(b.source==='live'||b.source==='stale')return b;
    if(b.turning)return Object.freeze(b.turning.pose);
    const {pts,cum}=b.r,s=Math.max(0,Math.min(b.r.len,b.s)),bay=b.bay||0,rev=world?.roadRevision;
    const cached=busPoseCache.get(b);
    if(cached&&cached.r===b.r&&cached.s===s&&cached.bay===bay&&cached.kind===b.kind&&cached.world===world&&cached.rev===rev)return cached.pose;
    const circuit=b.r.inferredCircuit;
    if(circuit&&s>=circuit.origin-circuit.reach&&s<=circuit.origin+circuit.span+circuit.reach)
      return cacheBusPose(b,s,bay,rev,circuit.pose(s-circuit.origin));
    let lo=0,hi=pts.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(cum[mid]<=s)lo=mid;else hi=mid;}
    const a=pts[lo],q=pts[hi],dx=q[0]-a[0],dy=q[1]-a[1],len=Math.hypot(dx,dy)||1e-6;
    const t=Math.max(0,Math.min(1,(s-cum[lo])/len));
    let ux=dx/len,uy=dy/len,ang=Math.atan2(uy,ux);
    // Rotate the lane offset with the bus through a partial-edge join.
    const join=lo===0?(b.r.directDeparture&&s>.25?null:b.r.entryAngle):
      hi===pts.length-1?b.r.exitAngle:null;
    const turns=b.r.turnAngles;
    if(turns&&lo<=turns.length){
      const start=lo===0?join:turns[lo-1],end=turns[lo];
      const width=Math.min(.25,len*.5);
      const target=t<.5?start:end;
      if(target!=null){
        const blend=1-Math.min(1,Math.min(t,1-t)*len/width);
        ang+=blend*Math.atan2(Math.sin(target-ang),Math.cos(target-ang));
        ux=Math.cos(ang);uy=Math.sin(ang);
      }
    }else if(join!=null){
      const width=b.r.terminalBend?.s===cum[lo]?len-VehicleGeometry.size(b.kind).l*.62:Math.min(.25,len);
      const blend=1-Math.min(1,(lo===0?s:b.r.len-s)/width);
      const heading=ang+blend*Math.atan2(Math.sin(join-ang),Math.cos(join-ang));
      if(roadClear('bus',a[0]+dx*t,a[1]+dy*t,heading)){
        ang=heading;ux=Math.cos(ang);uy=Math.sin(ang);
      }
    }
    let x=a[0]+dx*t,y=a[1]+dy*t;
    // A long coach starts turning before its centre reaches a corner.
    // Use the chord between axle positions for both following and drawing.
    const axle=VehicleGeometry.size(b.kind).l*.62;
    // A clipped network return may have a very short connector along
    // the board edge. Keep the rear bogie on the approach when the
    // front reaches the endpoint instead of snapping to that stub.
    const shortExit=(b.r.networkReturn&&b.r.returnPath?.sharedEntry||
      pts.at(-2)?.[0]===68.1&&pts.at(-2)?.[1]===50.11)&&
      b.r.len-cum.at(-2)<axle&&s>b.r.len-axle;
    // If the route starts inside a turn, extend the first tangent
    // behind the origin for the rear axle. The centre stays on route.
    const shortEntry=cum[1]<axle&&b.r.entryAngle==null;
    if(!turns&&join==null&&(s>=axle||shortEntry)&&(s<=b.r.len-axle||shortExit)){
      const front=shortExit?pts.at(-1):busAxle(b.r,lo,s+axle);
      // Do not extrapolate a boundary stub shorter than half a metre.
      const clipped=shortEntry&&cum[1]<.02&&s<axle;
      const rear=busAxle(b.r,lo,shortExit?b.r.len-2*axle:clipped?0:s-axle);
      // A tiny connector at the western seam points back against
      // the route. Interpolate the centre along the axle chord while
      // keeping the exact join and the preceding stop in place.
      if(clipped&&rear[0]===0&&pts[1][0]===0){
        const end=busAxle(b.r,lo,axle);
        x=end[0]*s/axle;y=rear[1]+(end[1]-rear[1])*s/axle;
      }
      const ax=front[0]-rear[0],ay=front[1]-rear[1],span=Math.hypot(ax,ay);
      if(span>(clipped?axle*.5:axle)&&Math.abs(ax*uy-ay*ux)>1e-6&&roadClear('bus',x,y,Math.atan2(ay,ax))){
        ux=ax/span;uy=ay/span;ang=Math.atan2(ay,ax);
      }
    }
    // Finish steering into the western seam at a constant angular
    // rate after the last stop. A two-segment stub can point back
    // against the whole approach (N4 at Five Corners).
    if(s>b.r.len-1.25*axle&&pts.at(-1)[0]===0&&pts.at(-2)[0]===0&&b.r.len>3*axle){
      const end=pts.at(-1),rear=busAxle(b.r,lo,b.r.len-2*axle);
      if((end[1]-rear[1])*(end[1]-pts.at(-2)[1])<0){
        const u=(b.r.len-s)/axle;
        if(u<=1){
          const back=busAxle(b.r,lo,b.r.len-axle);
          x=back[0]*u;y=end[1]+(back[1]-end[1])*u;
        }else{
          const a=busAxle(b.r,lo,b.r.len-2.25*axle),b0=busAxle(b.r,lo,b.r.len-.25*axle);
          const from=Math.atan2(b0[1]-a[1],b0[0]-a[0]),to=Math.atan2(end[1]-rear[1],end[0]-rear[0]);
          ang=to+(u-1)*4*Math.atan2(Math.sin(from-to),Math.cos(from-to));
          ux=Math.cos(ang);uy=Math.sin(ang);
        }
      }
    }
    // A clipped exit can turn inside the final half wheelbase.
    // Keep the approach chord, blending toward a continuous service
    // join or the final tangent when the stub can carry the coach.
    // Once a hairpin straightens, stay on its outgoing tangent.
    if(!turns&&!shortExit&&!b.r.terminalBend&&s>b.r.len-axle&&
       b.r.len>2*axle&&b.r.len-cum.at(-2)<axle&&
       coachBend(b.r,lo,b.r.len-axle,axle)==null){
      const rear=busAxle(b.r,lo,b.r.len-2*axle),end=pts.at(-1),prev=pts.at(-2);
      const start=Math.atan2(end[1]-rear[1],end[0]-rear[0]);
      const target=b.r.exitAngle??(b.r.len-cum.at(-2)<axle*.5?start:
        Math.atan2(end[1]-prev[1],end[0]-prev[0]));
      const u=1-(b.r.len-s)/axle;
      const heading=start+u*Math.atan2(Math.sin(target-start),Math.cos(target-start));
      if(roadClear('bus',x,y,heading)){ang=heading;ux=Math.cos(ang);uy=Math.sin(ang);}
    }
    const bend=b.r.terminalBend;
    if(!turns&&!bend&&join==null){
      const heading=coachBend(b.r,lo,s,axle);
      if(heading!=null&&roadClear('bus',x,y,heading)){
        ang=heading;ux=Math.cos(ang);uy=Math.sin(ang);
      }
    }
    // A tight turn can collapse the axle chord. Interpolate the two
    // directed tangents, keeping the same orientation across the join.
    if(bend&&Math.abs(s-bend.s)<axle){
      const blend=.5+(s-bend.s)/(2*axle);
      ang=bend.from+blend*Math.atan2(Math.sin(bend.to-bend.from),Math.cos(bend.to-bend.from));
      ux=Math.cos(ang);uy=Math.sin(ang);
    }
    const offsets=busLaneOffsets(b.r),shift=offsets?offsets[lo]*(1-t)+offsets[hi]*t:0;
    // Two opposed coaches need half a body width each beyond the
    // centreline, including a small separation for mirrors.
    // A terminal circuit uses a narrow offset around the loop. Restore
    // normal passing clearance on the shared road after its final turn.
    const circuitEnd=turns?cum[turns.length]:0;
    // Opposing coaches pass at the clipped eastern edge. Neither
    // service turns around there, so keep the normal passing width
    // through the boundary instead of narrowing it for a cab change.
    const tip=pts.at(-1),start=pts[0];
    const eastExit=tip[0]===GRID&&tip[1]>19&&tip[1]<19.3&&coachCorners.has(b.r);
    const eastEntry=start[0]===GRID&&start[1]>19&&start[1]<19.3&&!turns;
    const blend=Math.max(0,Math.min(1,eastEntry?1:s-circuitEnd,eastExit?1:b.r.len-s));
    const passing=blend*(VehicleGeometry.size(b.kind).w+.012-LANE*.5);
    // Pull over from the moving lane, retaining a wider mapped offset.
    let dock=0;
    if(bay)for(const st of b.r.stops||[]){
      const u=Math.max(0,1-Math.abs(st.s-s)/.75);
      if(u>dock)dock=u;
    }
    let off=LANE*.5+Math.max(passing,bay*(BAY+passing*dock*dock*(3-2*dock)),shift);
    // West of Tsar Osvoboditel the opposing chords converge. Keep
    // each service in its outer lane until the rear clears the bend.
    if(b.r.id==='N1:shape:ncw89d'){
      const u=Math.max(0,Math.min(1,(1.9-Math.abs(s-73.83))/1.25));
      off+=.105*u*u*(3-2*u);
    }
    if(x>65&&x<71&&y>44&&y<50&&ux<-.35&&uy<-.25){
      const u=Math.max(0,Math.min(1,(2.2-Math.hypot(x-67.86,y-46.84))/1.75));
      const a=Math.min(1,(-ux-.35)/.24,(-uy-.25)/.2);
      off+=.105*u*u*(3-2*u)*a*a*(3-2*a);
    }
    // On the westbound approach the inside trailer swings into the
    // adjacent trolleybus lane as it turns south. Ease out before the
    // stop line and meet the through lane again after the bend.
    if(ux<-.97&&Math.abs(y-65.88)<.5&&Math.abs(x-18.57)<1.6){
      const u=Math.max(0,Math.min(1,(1.55-Math.abs(x-18.57))/.85));
      off+=Math.max(0,.21-off)*u*u*(3-2*u);
    }
    // Carry the coach in the outer Pencho lane beside the narrowing median.
    if(ux>.65&&uy>.65&&Math.abs(x-4.48)<.64&&Math.abs(y-91.05)<.64){
      const u=Math.max(0,1-Math.hypot(x-4.48,y-91.05)/.64);
      off+=.095*u*u*(3-2*u);
    }
    // Line 1 turns beside the Levski signal queue. Ease right across
    // the bend and return to the mapped lane before the next stop.
    if(b.r.id==="1:shape:5rnulw"){
      const u=Math.max(0,1-Math.abs(s-61.92)/.95);
      off+=.15*u*u*(3-2*u);
    }
    // Keep northbound line 9 in the outer lane as the mapped route
    // drifts toward oncoming traffic on the straight north of Simeon.
    if(b.r.num==='9'&&uy<-.98&&Math.abs(x-51.75)<1){
      // At the northern boundary the shape converges on the centre
      // line again. Keep passing clearance through the clipped exit.
      const north=b.r.id==='9:shape:e9pyb8'?(3.75-y)/.9:0;
      const u=Math.max(0,Math.min(1,Math.max(north,(1.55-Math.abs(y-6.82))/.85)));
      off+=u*u*(3-2*u)*Math.max(0,.19-off);
    }
    // Ease both directions west across Dondukov to clear the east queue.
    if(b.r.num==='9'&&Math.abs(uy)>.95&&x>53.7&&x<54.65){
      const u=Math.max(0,Math.min(1,1.65-Math.abs(y-24.62)));
      off+=(uy>0 ? .055 : -.061)*u*u*(3-2*u);
    }
    // Network returns from Praga converge with the opposing clipped
    // trolleybus approach. Taper back to the shared terminal position.
    if(b.r.networkReturn&&tip[0]===0&&tip[1]>61.4&&tip[1]<61.5){
      const d=b.r.len-s,u=Math.max(0,Math.min(1,d,4.2-d));
      off+=.145*u*u*(3-2*u);
    }
    // The southeast lane bends beside returning 94. Ease right before
    // reaching the stop line, keeping the route distance unchanged.
    const evlogi=evlogiApproaches.get(b.r);
    if(evlogi!=null){
      const u=Math.max(0,Math.min(1,(1.6-Math.abs(s-evlogi+.72))/1.2,(evlogi-s)/.72));
      off+=.09*u*u*(3-2*u);
    }
    const nansen=nansenApproaches.get(b.r);
    if(nansen!=null){
      // Ease out of the kerb lane before the junction bends.
      const {dx,dy,b:node}=nansen.approach;
      const d=s-nansen.s;
      const u=Math.max(0,Math.min(1,(d+2.4)/.85,(-.1-d)/.6));
      const lateral=(y-node.y)*dx-(x-node.x)*dy;
      off+=u*u*(3-2*u)*(.36-lateral-off);
    }
    const praga=pragaApproaches.get(b.r);
    if(praga!=null){
      const d=s-praga;
      const u=Math.max(0,Math.min(1,(d+PRAGA_IN)/1.1,(PRAGA_OUT-d)/1.15));
      // Leave space for the door on the right, then match the narrower
      // lane on departure before blending back to the through profile.
      const approach=Math.max(bay,Math.min(1,(d+.2)/.75));
      let target=-PRAGA_OFFSET+.055*approach;
      // The sparse graph return enters the freight lane sooner.
      if(b.r.networkReturn)target=Math.max(target,Math.min(off,-.18+(d-.88)*.37));
      off+=u*u*(3-2*u)*(target-off);
    }
    // Carry the lateral shift along the rail-side normal until the
    // rear is through the turn. Rotating it around the sharp source
    // vertex would move the bus backwards through its own approach.
    let p={x:x-uy*off,y:y+ux*off,ang,ux,uy};
    // Carry returning line 9 east of the short Rakovski link until
    // the rear clears southbound traffic. Docking already shifts it east.
    if(b.r.id==="9:shape:1ar9uic:return:9:shape:e9pyb8"){
      const u=Math.max(0,Math.min(1,(.82-Math.abs(s-58.46))/.60));
      p.x+=(.14-.07*bay)*u*u*(3-2*u);
    }
    const corner=insideTurns.get(b.r)?.find(c=>Math.abs(s-c.s)<c.span)||coachCorners.get(b.r);
    if(corner&&Math.abs(s-corner.s)<corner.span){
      // Quadratic Bézier with the same endpoints and tangent directions
      // as the two straight lanes. Use the derivative for body heading.
      const {ax,ay,bx,by,span}=corner;
      // The inside lane can change as the coach pulls into a bay.
      const inset=corner.inset??off*corner.factor;
      const cx=corner.factor?corner.x-ay*off-ax*inset:corner.x;
      const cy=corner.factor?corner.y+ax*off-ay*inset:corner.y;
      const t=.5+(s-corner.s)/(2*span),u=1-t,w=span-inset;
      const vx=u*ax+t*bx,vy=u*ay+t*by,length=Math.hypot(vx,vy);
      ang=Math.atan2(vy,vx);
      p={x:cx+w*(t*t*bx-u*u*ax),y:cy+w*(t*t*by-u*u*ay),
        ang,ux:vx/length,uy:vy/length};
    }
    const opera=operaTurns.get(b.r);
    if(opera){
      const d=(s-opera.s)*(opera.dx>0?-1:1),u=Math.max(0,Math.min(1,(d+9)/1.5,(2-d)/1.4));
      const extra=u*u*(3-2*u)*Math.max(0,.345-off);
      const px=x-uy*off-opera.dy*extra,py=y+ux*off+opera.dx*extra;
      if(extra&&roadClear('bus',px,py,ang)){p.x=px;p.y=py;}
    }
    for(const f of [.75,.5,.25,0]){
      if(roadClear('bus',p.x,p.y,ang))break;
      p={x:x-uy*off*f,y:y+ux*off*f,ang,ux,uy};
    }
    StreetGeometry.busLevel(p,b.r,s);
    return cacheBusPose(b,s,bay,rev,p);
  }
  function cacheBusPose(b,s,bay,rev,p){
    busPoseCache.set(b,{r:b.r,s,bay,kind:b.kind,world,rev,pose:p});
    return Object.freeze(p);
  }
  function busOpacity(b){
    // Keep scheduled public transport solid through route/recovery changes.
    // Source handoff still selects exactly one representation; alpha fades
    // made otherwise healthy buses look like intermittent render loss.
    return 1;
  }

  return {
    build, update, seed, phase, pairedRoadOffer, pairedRoadState, pairedRoadRefused, pairedCompositeOffer, pairedRegionRoadOffer, pairedRegionRoadRefused, pairedFanTravelOffer, pairedFanTravelRefused, captureInterlockRoadFrame,
    localResourceHandoff, localResourcePendingOffer, localResourceSource, localResourceAccept,
    initialQueueRoster:frame=>initialQueueRoster(initialQueue?.leader,frame), queueLocations, streetQueues, trafficSnapshot, trafficDiagnostics, railWaitChain, trafficPressure, roadTrips, assignRoadTrip, roadArrivals, mustStopSignal, demandFor, pedestrianClearanceDistance,
    get signals() { build(); return signals; },
    get signalSource(){build();return {...signalSource,controllers:signals.length};},
    get fleet() { return fleet; },
    get size() { return fleet.length; },
    get edges() { return edges ? edges.length : 0; },
    get nodes() { return nodes ? nodes.size : 0; },
    get buses() { return buses; },
    // Static service geometry survives changes of timetable and live coverage.
    walkingPlatforms(){
      const stops=new Map();
      for(const run of busRoutes||[])for(const st of run.stops){
        const id=run.kind+':'+st.x+','+st.y;
        if(!stops.has(id))stops.set(id,{id,kind:run.kind,x:st.x,y:st.y,n:st.n,nums:[]});
        const row=stops.get(id);
        row.n ||= st.n;
        if(!row.nums.includes(run.num))row.nums.push(run.num);
      }
      return [...stops.values()].filter(st=>st.n);
    },
    busReplacement,
    busesForObservations:visibleBuses,
    get visibleBuses(){return visibleBuses();},
    diagnostics,identityDiagnostics,networkSources,
    nearbyVehicles,
    tramCrossingRoom,liveRoadClearance,refreshVehicleIndex:indexVehicles,
    get parkingBays(){return [...parkingByEdge.values(),...deliveryByEdge.values()];},
    reservePedestrianCrossing, updatePedestrianCrossing, recoverPedestrianCrossing, pedestrianRecoveryStepClear, passengerMovingOutward, reservePassengerPath, pedestrianClaimBlocksVehicle, pedestrianClaimBlocksTram,
    // Static infrastructure includes the routes without an active
    // departure, including after the last scheduled run of the night.
    forEachTrolleyPath(visit){
      for(const path of busRoutes||[])if(path.kind==='trolleybus'){
        visit(path);
        if(path.returnPath)visit(path.returnPath);
      }
    },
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
    canTurnCoach:path=>!!path?.returnPath&&!!coachTurn(path),
    seamTurnBlocked:(kind,p)=>turningCoaches.size>0&&inCoachTurn(null,kind,p), measuredSpeed, place, placeBus, snapshotRouteIntent, isCurrentSelectedRouteIntent,
    citizenSeatAvailable, busDoorPoint, busDoors, passengerPose, passengerStop,
    boardingIntentMatches, boardingAuthorized, boardingTimeout, carOpacity, busOpacity
  };
})();
