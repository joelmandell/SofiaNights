'use strict';
/* ============================================================
   SofiaNights · canvas renderer
   ============================================================ */

const shadeHex = shade;
const PED_SHIRT = ['#c9584a', '#4a6a8a', '#6a8a4a', '#b0894a', '#8a4a6a', '#3f6f6a', '#d8d2c4', '#7a5aa0', '#e0a13c'];
const PED_TROUSER = ['#3a3448', '#4a3f38', '#2f3a4a', '#55524a'];
const PED_HAIR = ['#2a2028', '#4a3020', '#6a4a2a', '#8a7a6a', '#1f1a22', '#c9b48a'];
const PED_SKIN = ['#e8b48f', '#d9a077', '#c08556', '#a9714a'];

/* ---------- tramway geometry (world units) ---------- */
const TRAM_V = 48.66;        // track centre, south lane of the boulevard
const TRAM_RAIL = .13;       // half gauge
const TRAM_POLE_V = 48.99;   // catenary poles on the south kerb
const TRAM_POLE_H = 19.0;
const TRAM_WIRE_H = 16.6;

/* ---------- traffic lights ---------- */
const TL_CYCLE = 16;               // seconds for a full red/amber/green round
const TL_CORNERS = [[46.78, 46.78], [49.22, 46.78], [49.22, 49.22], [46.78, 49.22]];
const TL_H = 13.5;
const QUEUE_SHOPS = new Set(['bakery', 'kiosk', 'grocery', 'cafe', 'pharmacy', 'breadfactory', 'brewery', 'halite']);
const DOOR_ONLY = new Set(['library', 'theater', 'school', 'clinic', 'hospital', 'metro', 'stadium',
  'gym', 'museum', 'church', 'police', 'firestation', 'office', 'mall', 'cityhall', 'university', 'pool']);
const TRAM_STOP_X = 49.5;
const MAX_QUEUE = 8;
const MAX_CROSSING = 4;   // people in the road at once, so traffic keeps moving    // the shelter on the boulevard platform
const CAR_LO = 39, CAR_HI = 56;          // the stretch of lane cars drive
const CAR_GAP = 1.3;                     // bumper to bumper, in tiles
const PED_R = .19;                       // half a pedestrian's shoulder width
const CAR_STOP_LO = 45.5, CAR_STOP_HI = 50.5;  // bumper position when waiting

/* phase for the axis that runs east-west (0 = red, 1 = green) */
function trafficPhase(t, offset) {
  const p = ((t / TL_CYCLE) + (offset || 0)) % 1;
  if (p < .40) return { green: true, amber: false, red: false };
  if (p < .46) return { green: false, amber: true, red: false };
  return { green: false, amber: false, red: true };
}

/* ---------- cached ground tiles ---------- */
const TILE_CACHE = new Map();
function tileCanvas(kind) {
  if (TILE_CACHE.has(kind)) return TILE_CACHE.get(kind);
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = TW * S; cv.height = TH * S;
  const c = cv.getContext('2d');
  c.scale(S, S);
  const A = [HW, 0], B = [TW, HH], C = [HW, TH], D = [0, HH];
  const path = () => { c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(C[0], C[1]); c.lineTo(D[0], D[1]); c.closePath(); };
  const palettes = [
    ['#6f9a52', '#7aa65c', '#648f49'],
    ['#739e56', '#7faa60', '#698f4d'],
    ['#6b9650', '#78a45a', '#5f8a47'],
    ['#779f59', '#83ab63', '#6b9450']
  ];
  if (kind.startsWith('grass')) {
    const p = palettes[+kind.slice(5) % 4];
    path(); c.fillStyle = p[0]; c.fill();
    // texture
    const r = rng(kind.length * 977 + (+kind.slice(5)) * 31 + 7);
    for (let k = 0; k < 16; k++) {
      const u = r(), v = r();
      const x = lerp(lerp(D[0], A[0], u), lerp(C[0], B[0], u), v);
      const y = lerp(lerp(D[1], A[1], u), lerp(C[1], B[1], u), v);
      c.fillStyle = k % 5 === 0 ? p[1] : p[2];
      c.globalAlpha = .35;
      c.beginPath(); c.arc(x, y, .9 + r() * 1.4, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    // top-left light edge
    c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(D[0], D[1]); c.lineTo(C[0], C[1]);
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1; c.stroke();
  } else if (kind === 'water') {
    const g = c.createLinearGradient(0, 0, 0, TH);
    g.addColorStop(0, '#79aec2'); g.addColorStop(.5, '#5b8fa8'); g.addColorStop(1, '#3d6b82');
    path(); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(230,250,255,.18)'; c.lineWidth = .8;
    for (let k = 0; k < 3; k++) {
      const y = 8 + k * 8;
      c.beginPath(); c.moveTo(HW - 14 + k * 3, y); c.lineTo(HW + 10 - k * 2, y + 3); c.stroke();
    }
  } else if (kind === 'road') {
    path(); c.fillStyle = '#8d8579'; c.fill();
    c.strokeStyle = 'rgba(55,50,46,.35)'; c.lineWidth = .6;
    for (let k = 1; k < 4; k++) {
      c.beginPath(); c.moveTo(lerp(D[0], A[0], k / 4), lerp(D[1], A[1], k / 4)); c.lineTo(lerp(C[0], B[0], k / 4), lerp(C[1], B[1], k / 4)); c.stroke();
      c.beginPath(); c.moveTo(lerp(A[0], B[0], k / 4), lerp(A[1], B[1], k / 4)); c.lineTo(lerp(D[0], C[0], k / 4), lerp(D[1], C[1], k / 4)); c.stroke();
    }
    c.strokeStyle = 'rgba(240,232,214,.42)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(lerp(D[0], A[0], .5), lerp(D[1], A[1], .5)); c.lineTo(lerp(C[0], B[0], .5), lerp(C[1], B[1], .5)); c.stroke();
  } else if (kind === 'yellow') {
    path(); c.fillStyle = '#d9bc63'; c.fill();
    c.strokeStyle = 'rgba(150,120,50,.38)'; c.lineWidth = .6;
    for (let k = 1; k < 4; k++) {
      c.beginPath(); c.moveTo(lerp(D[0], A[0], k / 4), lerp(D[1], A[1], k / 4)); c.lineTo(lerp(C[0], B[0], k / 4), lerp(C[1], B[1], k / 4)); c.stroke();
      c.beginPath(); c.moveTo(lerp(A[0], B[0], k / 4), lerp(A[1], B[1], k / 4)); c.lineTo(lerp(D[0], C[0], k / 4), lerp(D[1], C[1], k / 4)); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.beginPath(); c.arc(HW - 6, HH + 3, 1.6, 0, 7); c.fill();
  } else if (kind === 'mist') {
    path(); c.fillStyle = '#ccd6ee'; c.fill();
    c.strokeStyle = '#ccd6ee'; c.lineWidth = 1.4; c.stroke();
  } else if (kind === 'cloud') {
    const g = c.createRadialGradient(TW, TH * .5, 0, TW, TH * .5, TW);
    g.addColorStop(0, 'rgba(238,242,255,.85)');
    g.addColorStop(.45, 'rgba(224,230,250,.45)');
    g.addColorStop(1, 'rgba(220,228,250,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(TW, TH * .5, TW, TH * .5, 0, 0, 7); c.fill();
  }
  TILE_CACHE.set(kind, cv);
  return cv;
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function resGlyph(c, res, x, y, s) {
  c.save();
  if (res === 'coins') {
    const g = c.createLinearGradient(x - s, y - s, x + s, y + s);
    g.addColorStop(0, '#ffe7a6'); g.addColorStop(1, '#d99a2b');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
    c.strokeStyle = 'rgba(120,75,10,.55)'; c.lineWidth = s * .16; c.stroke();
    c.fillStyle = 'rgba(120,75,10,.62)';
    c.font = `800 ${s * 1.18}px Nunito`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('€', x, y + s * .06);
  } else if (res === 'mats') {
    c.fillStyle = '#c9a98a';
    c.fillRect(x - s, y - s * .2, s * 2, s * .55);
    c.fillRect(x - s * .7, y - s * .85, s * 1.4, s * .6);
    c.strokeStyle = 'rgba(90,60,40,.45)'; c.lineWidth = s * .12;
    c.strokeRect(x - s, y - s * .2, s * 2, s * .55);
  } else if (res === 'food') {
    c.fillStyle = '#e9b25a';
    c.beginPath(); c.ellipse(x, y, s * 1.05, s * .72, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(150,90,30,.5)'; c.lineWidth = s * .14; c.stroke();
    c.strokeStyle = 'rgba(255,240,200,.7)'; c.lineWidth = s * .16;
    for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x + k * s * .45, y - s * .4); c.lineTo(x + k * s * .3, y + s * .35); c.stroke(); }
  } else if (res === 'rose') {
    c.fillStyle = '#ef7fa0';
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2 - Math.PI / 2;
      c.beginPath(); c.arc(x + Math.cos(a) * s * .55, y + Math.sin(a) * s * .55, s * .48, 0, 7); c.fill();
    }
    c.fillStyle = '#ffd0dd'; c.beginPath(); c.arc(x, y, s * .38, 0, 7); c.fill();
  } else if (res === 'pop') {
    c.fillStyle = '#a9c8ff';
    c.beginPath(); c.arc(x, y - s * .3, s * .38, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x, y + s * .5, s * .62, s * .5, 0, 0, 7); c.fill();
  } else if (res === 'happy') {
    c.fillStyle = '#b7f0a6'; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
    c.strokeStyle = '#3a6a30'; c.lineWidth = s * .14;
    c.beginPath(); c.arc(x, y, s * .6, .35, Math.PI - .35); c.stroke();
    c.fillStyle = '#3a6a30';
    c.beginPath(); c.arc(x - s * .3, y - s * .25, s * .1, 0, 7); c.fill();
    c.beginPath(); c.arc(x + s * .3, y - s * .25, s * .1, 0, 7); c.fill();
  } else if (res === 'build') {
    c.strokeStyle = '#ffd98a'; c.lineWidth = s * .22; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - s * .6, y + s * .6); c.lineTo(x + s * .4, y - s * .4); c.stroke();
    c.fillStyle = '#c9c0ad'; c.fillRect(x + s * .15, y - s * .85, s * .7, s * .5);
  } else if (res === 'clock') {
    c.strokeStyle = '#ffd98a'; c.lineWidth = s * .2;
    c.beginPath(); c.arc(x, y, s * .8, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s * .45); c.moveTo(x, y); c.lineTo(x + s * .35, y + s * .2); c.stroke();
  }
  c.restore();
}

/* Canvas follows WebGL: rain and storms obscure stars immediately. */
function weatherStarVisibility(kind,atmosphere=null) {
  if(atmosphere)return 1-Math.max(0,Math.min(1,Math.max(atmosphere.rain||0,atmosphere.storm||0)));
  return kind === 'rain' || kind === 'storm' ? 0 : 1;
}

// Pedestrian choices belong to the world simulation, not a camera or UI view.
const pedestrianRandomStreams = new WeakMap();

class Renderer {
  constructor(canvas, game) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.g = game;
    this.z = 1;
    this.pitch = 1;      // camera tilt: 1 = the classic isometric angle
    this.pitchT = 1;
    this.cam = { x: 0, y: 0 };
    this.w = 1; this.h = 1;
    this.quality = 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._ft = 0; this._fn = 0;
    this.nf = 0;
    this.nightPrepared = false;
    this.nightQueue = [];
    this.floats = [];
    this.peds = [];
    this.flashes = [];
    this.cars = [];
    this.tram = { t: 0, dir: 1, wait: 0, dwell: 0, pass: 0, stopped: -1 };
    this.birds = [];
    this.clouds = [];
    this.stars = [];
    this.weatherParts = [];
    this._weatherParticleRandom = rng(0x51f15e);
    this._weatherStrikeRandom = rng(0x1028ac);
    this._weatherBoltRandom = rng(0xb017aa);
    this._weatherAudioRandom = rng(0xa0d10);
    this.strikeIn = 2.5;
    this.flash = 0;
    this.bolt = null;
    this.ghost = null;
    this.showBounds = false;
    this.selected = null;
    this.hover = null;
    this.onTap = null;
    this.onLongPress = null;
    this._pointers = new Map();
    this._pinch = 0;
    this._dragging = false;
    this._moved = 0;
    this._last = null;
    this.resize();
    this.initAmbient();
    this.bindInput();
  }

  get snow() { return this.g?.environment?.snow || 0; }
  get wet() { return this.g?.environment?.wet || 0; }

  setQuality(q) {
    q = clamp(q, 0, 2);
    if (q === this.quality) return;
    this.quality = q;
    this.dpr = Math.min(window.devicePixelRatio || 1, [1.1, 1.4, 2][q]);
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.cv.width = Math.round(this.w * this.dpr);
    this.cv.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  initAmbient() {
    const r = rng(4242);
    for (let k = 0; k < 26; k++) {
      this.stars.push({ x: r(), y: r() * .5, s: .6 + r() * 1.4, p: r() * 6.28 });
    }
    for (let k = 0; k < 7; k++) {
      this.clouds.push({ x: r() * 1.4 - .2, y: .04 + r() * .3, s: .6 + r() * .9, v: .003 + r() * .006, a: .1 + r() * .12 });
    }
    for (let k = 0; k < 4; k++) this.birds.push({ x: r(), y: .1 + r() * .25, v: .006 + r() * .008, p: r() * 6.28 });
    this.spawnPeds(26);
  }

  spawnPeds(n) {
    for (let k = 0; k < n; k++) {
      const a = this.randomWalkTile();
      const p=this.walkPoint(a);this.peds.push(this.makePed(p.x,p.y));
    }
  }

  // Pedestrian choices follow the world; presentation effects use a separate stream.
  pedRandom() {
    const world=this.g;
    if(world&&typeof world==='object'){
      let stream=pedestrianRandomStreams.get(world);
      if(!stream){stream=rng(0x5eeda11);pedestrianRandomStreams.set(world,stream);}
      return stream();
    }
    return (this._pedRandom||(this._pedRandom=rng(0x5eeda11)))();
  }
  effectRandom() { return (this._effectRandom||(this._effectRandom=rng(0xeffec7)))(); }

  makePed(x, y) {
    const t = this.walkPoint(this.randomWalkTile());
    const p={
      x, y, tx: t.x, ty: t.y,
      state: 'walk', dest: null, qSlot: -1, timer: 0, tourist: this.pedRandom() < .18,
      sp:.40+this.pedRandom()*.26,ph:this.pedRandom()*6.28,gait:0,seed:this.pedRandom(),
      /* how close it got to its target, and how long it has been stuck there:
         a crowd that closes round a door must not hold anyone for ever */
      prog: Infinity, stuck: 0, qStuck: 0,
      /* which way it is facing, and how tall it is: the 3D city turns a
         walker to its heading and gives it its own build */
      fx: 0, fy: 1, hgt: .94 + this.pedRandom() * .13,
      sh: PED_SHIRT[(this.pedRandom() * PED_SHIRT.length) | 0],
      tr: PED_TROUSER[(this.pedRandom() * PED_TROUSER.length) | 0],
      hr: PED_HAIR[(this.pedRandom() * PED_HAIR.length) | 0],
      sk: PED_SKIN[(this.pedRandom() * PED_SKIN.length) | 0]
    };
    const slot=this._citizenSerial||0;this._citizenSerial=slot+1;
    if(typeof Citizens!=='undefined'&&slot<Citizens.LIMIT){
      p.citizenSlot=slot;p.citizenId='representative:'+slot;p.citizenLifecycle=slot<Citizens.desiredCount(this.g?.pop)?'active':'dormant';p.tourist=false;
      p.seed=Citizens.seed(slot);p.sp=.40+Citizens.seed(slot+11)*.26;p.hgt=.94+Citizens.seed(slot+19)*.13;
      p.sh=PED_SHIRT[Math.floor(Citizens.seed(slot+23)*PED_SHIRT.length)];p.tr=PED_TROUSER[Math.floor(Citizens.seed(slot+29)*PED_TROUSER.length)];p.hr=PED_HAIR[Math.floor(Citizens.seed(slot+31)*PED_HAIR.length)];p.sk=PED_SKIN[Math.floor(Citizens.seed(slot+37)*PED_SKIN.length)];
      if(p.citizenLifecycle==='dormant')p.state='dormant';
      const record=this.g?.citizenRecords?.find(row=>row[0]===slot);
      if(record){
        const [,activity,phase,targetKey,state,rx,ry,lifecycle='active']=record;
        const eligible=slot<Citizens.desiredCount(this.g?.pop),savedDormant=state===3||lifecycle==='dormant';
        const building=this.g.buildings.find(b=>b.state!=='build'&&Citizens.key(b)===targetKey);
        p.routineActivity=activity;p.routinePhase=phase;p.routineTime=null;
        if(savedDormant&&!eligible){
          p.citizenLifecycle='dormant';p.state='dormant';
          if(rx!==null){p.x=rx;p.y=ry;}
        }else{
          // Validate every active/retiring saved pose after Drivers has built
          // the actual vehicle index. Keep the actor hidden until then.
          p.citizenLifecycle='pendingRestore';p.state='dormant';
          p.citizenRestorePending={record:record.slice(),x:rx,y:ry,eligible,lifecycle};
          if(building){p.routineBuilding=building;p.routineBuildingKey=targetKey;p.dest=building;const door=this.doorOf(building);p.tx=door.x;p.ty=door.y;}
          if(state===2){p.routineBuilding=null;p.routineBuildingKey=null;p.dest=null;}
        }
      }
    }
    if(p.tourist&&typeof Citizens!=='undefined'){
      // Two companions and one solo visitor per three tourist arrivals.
      // Only their plans are shared. They still navigate and queue independently.
      const member=(this._visitorCount||0)%3;
      this._visitorCount=(this._visitorCount||0)+1;
      if(member===0)this._visitorParty=slot;
      p.visitor=Citizens.visitorTrip(slot,x,y,member===1?this._visitorParty:slot,[-1,1,0][member]);
    }
    return p;
  }

  /* nearest car in the same lane ahead, as a p value */
  carAhead(c) {
    let best = null;
    for (const o of this.cars) {
      if (o === c || o.axis !== c.axis || o.dir !== c.dir) continue;
      const d = (o.p - c.p) * c.dir;
      if (d > 0 && (best === null || d < (best - c.p) * c.dir)) best = o.p;
    }
    return best;
  }

  /* somebody in the road ahead of this car? then it waits */
  pedInLane(c, np) {
    const h = c.axis === 'h';
    const x = h ? lerp(CAR_LO, CAR_HI, np) : (c.dir > 0 ? 47.72 : 48.28);
    const y = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, np);
    const fx = h ? c.dir : 0, fy = h ? 0 : c.dir;
    for (const p of this.peds) {
      if (p.state === 'inside' || p.state === 'dormant' || p.boarding) continue;
      const dx = p.x - x, dy = p.y - y;
      const along = dx * fx + dy * fy;
      if (along < -.25 || along > 1.15) continue;
      const lat = Math.abs(dx * fy - dy * fx);
      if (lat < .42) return true;
    }
    return false;
  }

  /* pedestrians are kept in a coarse grid so nobody has to look at everybody */
  buildPedGrid() {
    const cell = .6, g = new Map();
    for (const p of this.peds) {
      if (p.state === 'inside' || p.state === 'dormant') continue;
      const k = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell);
      let a = g.get(k);
      if (!a) g.set(k, a = []);
      a.push(p);
    }
    this._pg = g; this._pgc = cell;
  }

  nearPeds(x, y, r, skip) {
    const g = this._pg;
    if (!g) return [];
    const cell = this._pgc, out = [];
    const i0 = Math.floor((x - r) / cell), i1 = Math.floor((x + r) / cell);
    const j0 = Math.floor((y - r) / cell), j1 = Math.floor((y + r) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = g.get(i + ',' + j);
      if (!a) continue;
      for (const q of a) if (q !== skip && Math.hypot(q.x - x, q.y - y) < r) out.push(q);
    }
    return out;
  }

  // The separation radius is comfortable spacing. Use the same hard .10
  // disc as the vehicle sweeps for contact, even at a glancing corner.
  // Already-overlapping spawn or recovery poses may only move apart.
  pedestrianStepOpen(p,x,y){
    const dx=x-p.x,dy=y-p.y,len2=dx*dx+dy*dy;
    if(len2<1e-14)return true;
    const reach=.20+Math.sqrt(len2)/2;
    for(const q of this.nearPeds(p.x+dx/2,p.y+dy/2,reach,p)){
      if(q.gone||q.inTransit||q.state==='inside'||q.state==='dormant')continue;
      const ox=q.x-p.x,oy=q.y-p.y,dot=ox*dx+oy*dy;
      if(dot<=0)continue;
      const t=Math.min(1,dot/len2);
      if((ox-t*dx)**2+(oy-t*dy)**2<.20*.20-1e-10)return false;
    }
    return true;
  }

  /* shoulders are solid: nobody walks through anybody.  Queues and people
     posing for a photo hold their ground, everyone else gives way. */
  separatePeds(dt) {
    const R = PED_R * 2, max = dt * .60;
    for (const p of this.peds) {
      // Crossing claims protect a narrow swept corridor. A crowd nudge must
      // not move its owner outside that corridor, even while on the road.
      if (p.state === 'inside' || p.state === 'dormant' || p.boarding || p.crossingJunction) continue;
      /* someone standing on their own spot is barely nudged, not shoved off it */
      const settled = Math.hypot(p.tx - p.x, p.ty - p.y) < .3;
      for (const q of this.nearPeds(p.x, p.y, R, p)) {
        if (q.state === 'inside' || q.state === 'dormant' || q.boarding) continue;
        let dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 1e-3) {
          const a = (p.ph + q.ph) * 2.7;
          dx=Math.cos(a)*.001;dy=Math.sin(a)*.001;d=.001;
        }
        const give = (q.state === 'queue' || q.boarding ? 1 : .5) * (settled ? .25 : 1) * (p.state === 'queue' ? .6 : 1);
        const push = Math.min((R - d) * give, max);
        const clearBefore = !this.onCarriageway(p.x, p.y) && !this.onTrack(p.x, p.y);
        // A person waiting at the opposite kerb must leave room for the
        // current owner to exit. If directly backing away would enter the
        // road, try a bounded step along the pavement in either direction.
        let angles=[0];
        if(q.crossingJunction&&clearBefore){
          // A direct push away from the approaching walker can leave the
          // waiting body on the occupied exit corridor. Try a full turn of
          // bounded pavement-only candidates, lateral clearance first.
          const [a,b]=q.crossingMovement?.segments?.at(-1)||[q,p];
          const heading=Math.atan2(b.y-a.y,b.x-a.x);
          const outward=Math.atan2(dy,dx);
          const side=(p.y-b.y)*Math.cos(heading)-(p.x-b.x)*Math.sin(heading);
          const preferred=heading+(side>=0?1:-1)*Math.PI/2;
          angles=Array.from({length:16},(_,i)=>i*Math.PI/8)
            .sort((a,b)=>Math.cos(outward+b-preferred)-Math.cos(outward+a-preferred));
        }
        for(const angle of angles){
          const c=Math.cos(angle),s=Math.sin(angle);
          const nx=p.x+(dx*c-dy*s)/d*push,ny=p.y+(dy*c+dx*s)/d*push;
          if(clearBefore&&(this.onCarriageway(nx,ny)||this.onTrack(nx,ny)||this.crossingStepIntersects(p,nx,ny)))continue;
          if(!this.walkable(nx,ny)||!this.pedestrianStepOpen(p,nx,ny)||!Drivers.pedestrianRecoveryStepClear(p,nx,ny,this))continue;
          p.x=nx;p.y=ny;break;
        }
      }
    }
  }

  /* how far this spot is from the middle of a traffic lane */
  laneDist(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let d = 9;
    if (iy === 47 || iy === 48) d = Math.min(Math.abs(y - 47.72), Math.abs(y - 48.28));
    if (ix === 47 || ix === 48) d = Math.min(d, Math.abs(x - 47.72), Math.abs(x - 48.28));
    return d;
  }
  crossingCount() {
    let n = 0;
    for (const p of this.peds) if (this.onCarriageway(p.x, p.y)) n++;
    return n;
  }

  /* is a vehicle close enough that stepping out now would make it brake? */
  vehicleNear(x, y, r) {
    if (typeof Drivers !== 'undefined') {
      if(Drivers.nearbyVehicles){if(Drivers.nearbyVehicles(x,y,r).some(q=>q.actor.parking?.phase!=='parked'))return true;}
      else{
        for(const c of Drivers.fleet){const p=Drivers.place(c);if(Math.hypot(x-p.x,y-p.y)<r)return true;}
        for(const b of Drivers.visibleBuses){if(b.layover>0)continue;const p=Drivers.placeBus(b);if(Math.hypot(x-p.x,y-p.y)<r+.5)return true;}
      }
    }
    for (const c of this.cars) {
      if (c.hold) continue;
      const h = c.axis === 'h';
      const cx = h ? lerp(CAR_LO, CAR_HI, c.p) : (c.dir > 0 ? 47.72 : 48.28);
      const cy = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, c.p);
      if ((h ? Math.abs(y - cy) : Math.abs(x - cx)) > .7) continue;
      const d = (h ? x - cx : y - cy) * c.dir;   // tiles it still has to cover to reach us
      if (d > -1.3 && d < r) return true;
    }
    for(const t of this.networkTrams||[])if(Math.hypot(x-t.x,y-t.y)<r+.65)return true;
    const tx=this.legacyTram?this.tramX():0;
    if (tx > 0 && Math.abs(y - TRAM_V) < .6) {
      const d = (x - tx) * this.tram.dir;
      if (d > -1.5 && d < r + 1.2) return true;
    }
    return false;
  }

  /* is this spot inside a moving car or the tram? */
  vehicleAt(x, y, radius=null) {
    const hit=(kind,px,py,ang)=>radius===null?VehicleGeometry.contains(kind,x,y,px,py,ang):VehicleGeometry.intersectsDisc(kind,x,y,radius,px,py,ang);
    if (typeof Drivers !== 'undefined') {
      if(Drivers.nearbyVehicles){
        for(const q of Drivers.nearbyVehicles(x,y,radius===null?0:radius))if(hit(q.kind,q.p.x,q.p.y,q.p.ang))return true;
      }else{
        for(const c of Drivers.fleet){const p=Drivers.place(c);if(hit(c.kind,p.x,p.y,p.ang))return true;}
        for(const b of Drivers.visibleBuses){if(b.layover>0)continue;const p=Drivers.placeBus(b);if(hit('bus',p.x,p.y,p.ang))return true;}
      }
    }
    for (const c of this.cars) {
      if (c.hold&&radius===null) continue; // camera cannot enter stationary vehicles
      const h = c.axis === 'h';
      const cx = h ? lerp(CAR_LO, CAR_HI, c.p) : (c.dir > 0 ? 47.72 : 48.28);
      const cy = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, c.p);
      if (Math.abs(x-cx)<(h?.48:.28)+(radius||0)&&Math.abs(y-cy)<(h?.28:.48)+(radius||0)) return true;
    }
    for(const t of this.networkTrams||[]){const dx=x-t.x,dy=y-t.y;if(hit('tram',t.x,t.y,Math.atan2(t.dy,t.dx)))return true;}
    const tx=this.legacyTram?this.tramX():0;
    return tx>0&&Math.abs(y-TRAM_V)<.36+(radius||0)&&Math.abs(x-tx)<1.35+(radius||0);
  }
  randomWalkTile() {
    const g = this.g;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    let fallback = null;
    for (let k = 0; k < 90; k++) {
      const x = (o + this.pedRandom() * s) | 0, y = (o + this.pedRandom() * s) | 0;
      if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
      const i = g.idx(x, y);
      if (g.road[i] || g.occ[i] || g.blocked[i] || g.track[i]) continue;
      const near = (x > 0 && g.road[g.idx(x - 1, y)]) || (x < GRID - 1 && g.road[g.idx(x + 1, y)]) ||
                   (y > 0 && g.road[g.idx(x, y - 1)]) || (y < GRID - 1 && g.road[g.idx(x, y + 1)]);
      if (near) return { x, y };
      if (!fallback) fallback = { x, y };
    }
    return fallback || { x: (o + s / 2) | 0, y: (o + s / 2) | 0 };
  }

  /* ---------- camera ---------- */
  tiltTo(v) { this.pitchT = clamp(v, .78, 1.22); }
  get hh() { return HH * (this.pitch || 1); }
  get th() { return TH * (this.pitch || 1); }

  worldToScreen(x, y, z) {
    return {
      x: (x - y) * HW * this.z + this.cam.x,
      y: (x + y) * this.hh * this.z + this.cam.y - (z || 0) * this.z
    };
  }
  screenToWorld(sx, sy) {
    const a = (sx - this.cam.x) / (HW * this.z);
    const b = (sy - this.cam.y) / (this.hh * this.z);
    return { x: (a + b) / 2, y: (b - a) / 2 };
  }
  centerOn(x, y, instant) {
    this.cam.x = this.w / 2 - (x - y) * HW * this.z;
    this.cam.y = this.h / 2 - (x + y) * this.hh * this.z + 30;
  }
  clampCam() {
    const s = this.g.unlockedSize();
    const o = (GRID - s) / 2;
    const m = 2.5;
    const c = this.screenToWorld(this.w / 2, this.h / 2);
    const cx = clamp(c.x, o - m, o + s + m), cy = clamp(c.y, o - m, o + s + m);
    if (cx !== c.x || cy !== c.y) {
      this.cam.x += (c.x - cx - (c.y - cy)) * HW * this.z;
      this.cam.y += (c.x - cx + (c.y - cy)) * this.hh * this.z;
    }
  }
  zoomAt(sx, sy, factor) {
    this.zoomTo(this.z * factor, sx, sy, 0);
  }

  zoomTo(target, sx, sy, dur) {
    if (dur) { this._zt = { from: this.z, to: clamp(target, .45, 2.1), t: 0, dur, sx, sy }; return; }
    const before = this.screenToWorld(sx, sy);
    this.z = clamp(target, .45, 2.1);
    const after = this.screenToWorld(sx, sy);
    this.cam.x += (after.x - before.x - (after.y - before.y)) * HW * this.z;
    this.cam.y += (after.x - before.x + after.y - before.y) * this.hh * this.z;
    this.clampCam();
  }

  /* ---------- input ---------- */
  bindInput() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now() });
      if (this._pointers.size === 2) {
        const [a, b] = Array.from(this._pointers.values());
        this._pinch = Math.hypot(a.x - b.x, a.y - b.y);
        this._pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this._dragging = false;
        this._moved = 99;
      } else if (this._pointers.size === 1) {
        this._dragging = true;
        this._moved = 0;
        this._downTime = now();
      }
    });
    cv.addEventListener('pointermove', e => {
      const p = this._pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      this._moved += Math.hypot(dx, dy);
      if (this._pointers.size >= 2) {
        const [a, b] = Array.from(this._pointers.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const r = cv.getBoundingClientRect();
        if (this._pinch > 0 && this._pinchMid) {
          const prev = this.screenToWorld(this._pinchMid.x - r.left, this._pinchMid.y - r.top);
          this.z = clamp(this.z * (d / this._pinch), .45, 2.1);
          this.cam.x = (mid.x - r.left) - (prev.x - prev.y) * HW * this.z;
          this.cam.y = (mid.y - r.top) - (prev.x + prev.y) * this.hh * this.z;
          this.clampCam();
        }
        if (this._pinchMid) {
          const dy = mid.y - this._pinchMid.y;
          if (Math.abs(dy) > .4) this.tiltTo(this.pitchT - dy * .006);
        }
        this._pinch = d;
        this._pinchMid = mid;
        return;
      }
      if (this._dragging) {
        this.cam.x += dx; this.cam.y += dy;
        this.clampCam();
      }
    });
    const up = e => {
      const p = this._pointers.get(e.pointerId);
      if (!p) return;
      this._pointers.delete(e.pointerId);
      if (this._pointers.size < 2) this._pinch = 0;
      const dt = now() - (p.t || now());
      if (this._moved < 12 && dt < 420 && this._pointers.size === 0) {
        const r = cv.getBoundingClientRect();
        const sx = e.clientX - r.left, sy = e.clientY - r.top;
        const lt = this._lastTap;
        if (lt && now() - lt.t < 320 && Math.hypot(sx - lt.x, sy - lt.y) < 44) {
          this._lastTap = null;
          if (this.onDoubleTap) this.onDoubleTap(sx, sy);
        } else {
          this._lastTap = { x: sx, y: sy, t: now() };
          if (this.onTap) this.onTap(sx, sy, e);
        }
      }
      if (this._pointers.size === 1) {
        this._dragging = true;
        this._moved = 99;
      }
      if (this._pointers.size === 0) this._dragging = false;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const r = this.cv.getBoundingClientRect();
      this.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : .89);
    }, { passive: false });
  }

  /* ---------- effects ---------- */
  addFloat(x, y, text, color, z) {
    this.floats.push({ x, y, z: z || 30, text, color: color || '#f4c96a', t: 0 });
  }
  addBurst(x, y, color) {
    for (let k = 0; k < 10; k++) {
      const a = this.effectRandom() * 6.28, sp = 20 + this.effectRandom() * 40;
      this.floats.push({ x, y, z: 20, spark: true, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, color: color || '#ffd98a' });
    }
  }

  /* ---------- update ---------- */
  retireDepartedPeds() {
    if (this.peds.some(p => p.gone)) {
      // All passengers, including visiting pedestrians, return under
      // their original identity. Only actual departures get replacements.
      const gone = this.peds.filter(p => p.gone && !p.inTransit).length;
      // Clear any remaining queue slot before removing the street entry.
      for (const p of this.peds) {
        if(p.gone&&(p.queueBuilding||p.dest?.queue?.includes(p)))this.leaveShopLine(p);
      }
      this.peds = this.peds.filter(p => !p.gone);
      for (let k = 0; k < gone; k++) {
        const a = this.randomWalkTile();
        const p=this.walkPoint(a);this.peds.push(this.makePed(p.x,p.y));
      }
    }
  }

  update(dt) {
    const g = this.g;
    if (Math.abs(this.pitchT - this.pitch) > .0005) {
      const hh0 = this.hh, sy = this.h / 2, cy0 = this.cam.y;
      this.pitch += (this.pitchT - this.pitch) * Math.min(1, dt * 9);
      this.cam.y = sy - (sy - cy0) * (this.hh / hh0);   // hold the middle of the screen still
    }
    if (this._zt) {
      const z = this._zt;
      z.t += dt * 1000;
      const k = clamp(z.t / z.dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const before = this.screenToWorld(z.sx, z.sy);
      this.z = lerp(z.from, z.to, e);
      const after = this.screenToWorld(z.sx, z.sy);
      this.cam.x += (after.x - before.x - (after.y - before.y)) * HW * this.z;
      this.cam.y += (after.x - before.x + after.y - before.y) * this.hh * this.z;
      this.clampCam();
      if (k >= 1) this._zt = null;
    }
    this._ft += dt; this._fn++;
    if (this._fn >= 120) {
      if (this._fn / this._ft < 42 && this.quality > 0) this.setQuality(this.quality - 1);
      this._ft = 0; this._fn = 0;
    }
    this.nf = g.nightFactor();
    // night sprites
    if (this.nf > .35 && !this.nightPrepared) {
      this.nightPrepared = true;
      this.nightQueue = [];
      for (const b of g.buildings) this.nightQueue.push({type:b.type,w:b.w,h:b.h,level:b.level,appearance:buildingAppearance(b,this.pitch,g.season?.()??1)});
    }
    if (this.nf < .1) this.nightPrepared = false;
    if (this.nf > .5 && this.nightQueue.length) {
      const item = this.nightQueue.shift();
      if(item&&typeof item==='object')getSprite(item.type,item.w,item.h,item.level,true,null,item.appearance);
    }
    // Cache the shared tram positions once per simulation frame.
    this.networkTrams=Trams.publishPoses?.()??Trams.list();
    if(typeof Citizens!=='undefined')this.updateTramPassengers();
    if(typeof Citizens!=='undefined'){Citizens.reconcile(g,this.peds,p=>this.citizenPoseSafe(p),(p)=>this.findCitizenReactivationPose(p));Citizens.snapshotLocks(g,this.peds,[...(Drivers.buses||[]),...this.tramServices]);}
    // pedestrians
    this.beginCitizenRoutes();
    this.buildPedGrid();
    if(g.vt>=(this._bakeryCheck||0)){
      this._bakeryCheck=g.vt+2;
      if(g.buildings.some(b=>b.type==='bakery'&&b.state!=='build'))
        for(const p of this.peds)if(this.visitNearbyBakery(p))break;
    }
    for (const p of this.peds) {
      if(p.citizenLifecycle==='dormant'||p.citizenRestorePending)continue;
      if(p.boarding){
        // A live same-service observation can suppress the simulated bus
        // between frames. Check it before completing the boarding event.
        const bus=p.boardingVehicle;
        if(!bus||!this.boardingOpen(bus))this.cancelBoarding(p);
        // A rider already at the kerb must wait for the sliding leaves.
        if(p.boarding&&Math.hypot(p.tx-p.x,p.ty-p.y)<.024){
          this.completeBoarding(p);continue;
        }
        if(p.boarding){
          p.boardT=(p.boardT||0)+dt;
          if(p.boardT>Drivers.boardingTimeout)this.cancelBoarding(p);
        }
      }
      const x=p.x,y=p.y;
      this.updatePed(p,dt);
      const moved=Math.hypot(p.x-x,p.y-y),speed=moved/Math.max(.001,dt);
      const gait=Math.min(1,speed/.40);
      p.gait=(p.gait||0)+(gait-(p.gait||0))*(1-Math.exp(-dt*12));
      p.idle=p.gait<.04;
      const d=SofiaActorAssets.appearance(p,g),photo=p.photo>0||p.state==='photo';
      p.photoBlend=(p.photoBlend||0)+((photo?1:0)-(p.photoBlend||0))*(1-Math.exp(-dt*9));
      p.umbrellaBlend=(p.umbrellaBlend||0)+((!photo&&d.umbrella?1:0)-(p.umbrellaBlend||0))*(1-Math.exp(-dt*7));
    }
    this.separatePeds(dt);
    if(typeof Citizens!=='undefined')Citizens.conversations(this.peds,g.vt||0,dt,(p,r)=>this.nearPeds(p.x,p.y,r,p),(a,b)=>{
      for(let i=0;i<=5;i++){
        const x=a.x+(b.x-a.x)*i/5,y=a.y+(b.y-a.y)*i/5;
        if(!this.walkable(x,y)||this.onCarriageway(x,y)||this.onTrack(x,y))return false;
      }
      return true;
    });
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter(f => f.t < 2.6);
    this.retireDepartedPeds();
    Drivers.update(dt, this);
    this.resolveCitizenRestores();

    // cars
    // Legacy boulevard cars are retained only for old test scenarios.
    // The visible graph fleet is the sole source of production traffic.
    const hGreen = trafficPhase(this.g.vt, 0).green;
    const vGreen = trafficPhase(this.g.vt, .5).green;
    const lit = this.g.road[this.g.idx(47, 47)] === 1;
    for (const c of this.cars) {
      const pos = lerp(CAR_LO, CAR_HI, c.p);
      const green = c.axis === 'h' ? hGreen : vGreen;
      let np = c.p + c.dir * c.sp * dt;
      if (lit && !green) {
        const line = c.dir > 0 ? CAR_STOP_LO : CAR_STOP_HI;
        const next = lerp(CAR_LO, CAR_HI, np);
        if (c.dir > 0 ? (pos <= line && next > line) : (pos >= line && next < line)) {
          np = (line - CAR_LO) / (CAR_HI - CAR_LO);
        }
      }
      /* never drive into the car in front */
      const ahead = this.carAhead(c);
      if (ahead !== null) {
        const span = CAR_HI - CAR_LO;
        const room = (ahead - c.p) * c.dir * span - CAR_GAP;
        if (room <= 0) np = c.p;
        else if ((np - c.p) * c.dir * span > room) np = c.p + c.dir * room / span;
      }
      c.hold = this.pedInLane(c, np);
      if (c.hold) np = c.p;
      c.p = np;
      if (c.p > 1) { c.p = 1; c.dir = -1; }
      if (c.p < 0) { c.p = 0; c.dir = 1; }
    }
    const tr = this.tram;
    if (this.legacyTram) {
    if (tr.wait > 0) tr.wait -= dt;
    else if (tr.dwell > 0) tr.dwell -= dt;
    else if (this.tramPedAhead()) {
      tr.hold = (tr.hold || 0) + dt;
      if (tr.hold > 4) { this.clearOfRoad(this.tramPedAhead()); tr.hold = 0; }
    }
    else {
      tr.hold = 0;
      const prev = tr.t;
      tr.t += dt * .052 * tr.dir;
      if (tr.t >= 1) { tr.t = 1; tr.dir = -1; tr.wait = 5; tr.pass = (tr.pass || 0) + 1; }
      if (tr.t <= 0) { tr.t = 0; tr.dir = 1; tr.wait = 5; tr.pass = (tr.pass || 0) + 1; }
      const st = this.tramStopT();
      if (st > 0 && tr.stopped !== tr.pass &&
          (tr.dir > 0 ? (prev < st && tr.t >= st) : (prev > st && tr.t <= st))) {
        tr.t = st; tr.dwell = 3.4; tr.stopped = tr.pass;
      }
    }
    }
    // floats
    for (const f of this.floats) f.t += dt;
    this.floats = this.floats.filter(f => f.t < (f.spark ? .7 : 1.4));
    // weather
    const particleRandom=this._weatherParticleRandom||(this._weatherParticleRandom=rng(0x51f15e));
    const strikeRandom=this._weatherStrikeRandom||(this._weatherStrikeRandom=rng(0x1028ac));
    const atmosphere=g.environment?.atmosphere||{};
    const stormLevel=Number.isFinite(atmosphere.storm)?atmosphere.storm:(g.weather==='storm'?1:0);
    const rainLevel=Number.isFinite(atmosphere.rain)?atmosphere.rain:(g.weather==='rain'?1:0);
    const snowLevel=Number.isFinite(atmosphere.snowfall)?atmosphere.snowfall:(g.weather==='snow'?1:0);
    const target = Math.round(170*stormLevel+90*rainLevel+70*snowLevel);
    while (this.weatherParts.length < target) {
      this.weatherParts.push({ x: particleRandom() * this.w, y: particleRandom() * this.h, v: 180 + particleRandom() * 160, s: .5 + particleRandom(), a: particleRandom() * 6.28 });
    }
    if (this.weatherParts.length > target) this.weatherParts.length=Math.max(target,this.weatherParts.length-Math.ceil(dt*120));
    const windMps=Number.isFinite(g.environment?.windMps)?Math.max(0,g.environment.windMps):2;
    const across=((g.environment?.windEast??.951)-(g.environment?.windSouth??-.309))*Math.SQRT1_2;
    const slant=across*windMps*3.5;
    for (const p of this.weatherParts) {
      p.y += p.v*(snowLevel*.22+rainLevel+stormLevel*1.35)*dt;
      p.x += (Math.sin(p.a+p.y*.01)*14*snowLevel+slant*(rainLevel+stormLevel+.55*snowLevel))*dt;
      if (p.y > this.h + 8) { p.y = -10; p.x = particleRandom() * this.w; }
      else if (p.x > this.w + 10) p.x = -10;
      else if (p.x < -10) p.x = this.w + 10;
    }
    // lightning
    if (stormLevel>.7) {
      this.strikeIn -= dt;
      if (this.strikeIn <= 0) {
        this.strikeIn = 4 + strikeRandom() * 9;
        this.flash = 1;
        this.bolt = this.makeBolt();
        if (typeof SFX !== 'undefined') { const audioRandom=this._weatherAudioRandom||(this._weatherAudioRandom=rng(0xa0d10)); SFX.thunder(.35 + audioRandom() * 1.6, audioRandom); }
      }
    } else {
      this.strikeIn = 1.5;
      this.bolt = null;
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.6);
    // birds
    for (const b of this.birds) {
      b.x += b.v * dt;
      if (b.x > 1.2) b.x = -.2;
      b.p += dt * 3;
    }
  }

  /* ---------- sky ---------- */
  skyColors() {
    const d = this.g.dayTime();
    const keys = [
      [0, '#120c22', '#2a1c3a'],
      [.2, '#241636', '#4a2a48'],
      [.28, '#4a3358', '#e8906a'],
      [.36, '#5a86ac', '#bcd8e8'],
      [.62, '#5a86ac', '#cfe2ee'],
      [.74, '#3f2a52', '#f0a06a'],
      [.84, '#241636', '#5a2f45'],
      [1, '#120c22', '#2a1c3a']
    ];
    let a = keys[0], b = keys[keys.length - 1];
    for (let k = 0; k < keys.length - 1; k++) if (d >= keys[k][0] && d <= keys[k + 1][0]) { a = keys[k]; b = keys[k + 1]; break; }
    const t = inv(a[0], b[0], d);
    return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
  }
  drawSky() {
    const c = this.ctx, W = this.w, H = this.h;
    const [c1, c2] = this.skyColors();
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // stars
    if (this.nf > .25) {
      c.save();
      for (const s of this.stars) {
        const tw = .55 + .45 * Math.sin(this.g.vt * 1.4 + s.p);
        c.globalAlpha = (this.nf - .25) * tw * .9 * weatherStarVisibility(this.g.weather,this.g.environment?.atmosphere);
        c.fillStyle = '#fff6df';
        c.beginPath(); c.arc(s.x * W, s.y * H, s.s, 0, 7); c.fill();
      }
      c.restore();
    }
    // sun / moon
    const d = this.g.dayTime();
    const isDay = d > .26 && d < .78;
    const t = isDay ? inv(.26, .78, d) : (d >= .78 ? inv(.78, 1.26, d) : inv(-.22, .26, d));
    const px = W * (.1 + .8 * (isDay ? t : t));
    const py = H * (.46 - Math.sin(Math.PI * t) * .34);
    c.save();
    if (isDay) {
      const gg = c.createRadialGradient(px, py, 0, px, py, 70);
      gg.addColorStop(0, 'rgba(255,244,206,.95)');
      gg.addColorStop(.25, 'rgba(255,224,150,.55)');
      gg.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = gg; c.beginPath(); c.arc(px, py, 70, 0, 7); c.fill();
      c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(px, py, 18, 0, 7); c.fill();
    } else {
      const gg = c.createRadialGradient(px, py, 0, px, py, 60);
      gg.addColorStop(0, 'rgba(240,236,220,.55)');
      gg.addColorStop(1, 'rgba(240,236,220,0)');
      c.fillStyle = gg; c.beginPath(); c.arc(px, py, 60, 0, 7); c.fill();
      c.fillStyle = '#f4f0e2'; c.beginPath(); c.arc(px, py, 15, 0, 7); c.fill();
      c.fillStyle = 'rgba(190,190,175,.5)';
      c.beginPath(); c.arc(px - 4, py - 3, 3, 0, 7); c.fill();
      c.beginPath(); c.arc(px + 4, py + 4, 2, 0, 7); c.fill();
    }
    c.restore();
    // clouds
    c.save();
    for (const cl of this.clouds) {
      const x = ((cl.x + this.g.vt * cl.v) % 1.5 - .25) * W;
      const y = cl.y * H;
      const r = 46 * cl.s;
      const gg = c.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, `rgba(255,255,255,${cl.a})`);
      gg.addColorStop(.6, `rgba(255,255,255,${cl.a * .5})`);
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gg;
      c.beginPath(); c.ellipse(x, y, r * 1.7, r * .62, 0, 0, 7); c.fill();
    }
    c.restore();
  }

  /* ---------- world ---------- */
  visibleRange() {
    const pts = [[0, 0], [this.w, 0], [0, this.h], [this.w, this.h]].map(p => this.screenToWorld(p[0], p[1]));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    return { x0: Math.floor(x0) - 2, x1: Math.ceil(x1) + 2, y0: Math.floor(y0) - 4, y1: Math.ceil(y1) + 2 };
  }

  /* snow is a second pass: tile bleed would otherwise cut it into stripes */
  drawSnow(r) {
    if (this.snow < .02) return;
    const c = this.ctx, g = this.g, z = this.z;
    const ew = HW * z * 1.04, eh = this.hh * z * 1.04, et = this.th * z * 1.04, drop = (et - this.th * z) * .5;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        const k = g.idx(x, y);
        if (g.blocked[k] || !g.unlocked(x, y)) continue;
        const sa = this.snow * (g.road[k] ? .06 : .88);
        const sx = (x - y) * HW * z + this.cam.x;
        const sy = (x + y) * this.hh * z + this.cam.y;
        c.globalAlpha = sa;
        c.fillStyle = g.road[k] ? '#e2edff' : '#f7fbff';
        c.beginPath();
        c.moveTo(sx, sy - drop);
        c.lineTo(sx + ew, sy + eh - drop);
        c.lineTo(sx, sy + et);
        c.lineTo(sx - ew, sy + eh - drop);
        c.closePath(); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  /* ---------- the streets of the real city ----------
     roads.js carries every street OSM has for the 2.4 km the board covers,
     with its lane count. They are painted on the land the player has not
     built on yet: a square that holds a street or a building hides them, so
     the map you own is yours and the map you have not reached is Sofia. The
     paths are built once in world coordinates and stroked through the board's
     own transform, so a whole city of streets is a handful of strokes. */
  realRoads() {
    if (this._realRoads !== undefined) return this._realRoads;
    const CH = 8, byChunk = new Map();
    if (typeof SOFIA_ROADS === 'undefined') return (this._realRoads = byChunk);
    for (const road of SOFIA_ROADS) for(const r of StreetGeometry.surfaceRuns(road)) {
      if(StreetGeometry.underground(r))continue;
      /* the gameplay streets are ribbons too: the tile grid is only the
         placement rule, and a one-tile rasterised road reads as a row of
         grey diamonds. The minor ways stay decorative and thinner. */
      const game = isGameplayRoad(r);
      const w=StreetGeometry.width(r), walk=StreetGeometry.sidewalk(r),cls=r.c+'|'+w+'|'+walk;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1];
        const mx = (a[0] + b[0]) / 2, mz = ((r.turnback ? GRID : a[1]) + b[1]) / 2;
        if (mx < 1 || mz < 1 || mx > GRID - 1 || mz > GRID - 1) continue;
        const k = Math.floor(mx / CH) * 16 + Math.floor(mz / CH);
        let rec = byChunk.get(k);
        if (!rec) byChunk.set(k, rec = { paths: {}, w: {} });
        const pth = rec.paths[cls] || (rec.paths[cls] = new Path2D());
        pth.moveTo(a[0], a[1]);
        pth.lineTo(b[0], b[1]);
        rec.w[cls] = Math.max(rec.w[cls] || 0, w);
      }
    }
    return (this._realRoads = byChunk);
  }

  /* The real streets give way to the city the player lays on top of them: a
     square of eight by eight tiles keeps its streets while it is mostly open,
     and loses them once a good part of it has been built on. */
  builtSquare(cx, cy) {
    const g = this.g, CH = 8;
    let n = 0;
    for (let y = cy * CH; y < cy * CH + CH; y++) {
      for (let x = cx * CH; x < cx * CH + CH; x++) {
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        const k = g.idx(x, y);
        if (g.road[k] === 1 || g.blocked[k]) n++;
      }
    }
    return n > 9;
  }

  drawRealRoads(r) {
    const byChunk = this.realRoads();
    if (!byChunk.size) return;
    const c = this.ctx, z = this.z, CH = 8;
    const x0 = Math.max(0, Math.floor(r.x0 / CH)), x1 = Math.min(11, Math.floor(r.x1 / CH));
    const y0 = Math.max(0, Math.floor(r.y0 / CH)), y1 = Math.min(11, Math.floor(r.y1 / CH));
    c.save();
    c.setTransform(this.dpr * HW * z, this.dpr * this.hh * z, -this.dpr * HW * z,
                   this.dpr * this.hh * z, this.dpr * this.cam.x, this.dpr * this.cam.y);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const rec = byChunk.get(cx * 16 + cy);
        if (!rec) continue;
        for(const cls of Object.keys(rec.paths)){
          const walk=Number(cls.split('|')[2]);if(!walk)continue;
          c.strokeStyle='#b6b0a4';c.lineWidth=rec.w[cls]+walk*2;c.stroke(rec.paths[cls]);
        }
        for(const cls of Object.keys(rec.paths)){
          c.strokeStyle=/^(pedestrian|service)\|/.test(cls)?'#9d9587':'#54565a';c.lineWidth=rec.w[cls];c.stroke(rec.paths[cls]);
        }
      }
    }
    c.strokeStyle='#d7d4c6';c.lineWidth=.018;c.lineCap='butt';
    const marks=new Path2D();
    for(const s of StreetGeometry.nearby(r.x0,r.y0,r.x1,r.y1))for(const m of StreetGeometry.laneMarks(s)){marks.moveTo(...m.a);marks.lineTo(...m.b);}
    c.stroke(marks);
    c.lineWidth=.21;c.strokeStyle='#aaa69c';c.lineCap='round';
    for(const path of StreetGeometry.stationApproaches){
      c.beginPath();c.moveTo(path[0].x,path[0].y);
      for(const q of path.slice(1))c.lineTo(q.x,q.y);
      c.stroke();
    }
    for(const [a,b] of StreetGeometry.stationPaths){
      c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      const len=Math.hypot(b.x-a.x,b.y-a.y);
      c.fillStyle='#424954';c.fillRect(0,-.12,len,.24);
      c.fillStyle='#c2c6c7';
      for(let i=0;i<7;i++)c.fillRect(len*i/7,-.10,.018,.20);
      c.fillStyle='#e6ad3b';for(const side of [-1,1])c.fillRect(0,side*.12-.01,len,.02);
      c.restore();
    }
    c.restore();
  }

  /* the cars on the real streets: a car is a body the length of a car and
     the width of a lane, turned to the street it is on, with the indicator
     blinking on the side it is about to turn to */
  drawRealTraffic() {
    const fl = Drivers.fleet;
    const c = this.ctx, z = this.z, r = this.visibleRange();
    const drawBusLamps=(bus,sx,sy,angle,worldAngle,opacity)=>{
      const dim=VehicleGeometry.size(bus.kind==='trolleybus'?'trolleybus':'bus');
      const ux=Math.cos(worldAngle),uy=Math.sin(worldAngle),vx=uy,vy=-ux;
      const scaleX=HW*z,scaleY=this.hh*z;
      const lx=(ux-uy)*scaleX,ly=(ux+uy)*scaleY;
      const wx=(vx-vy)*scaleX,wy=(vx+vy)*scaleY;
      const lampY=dim.h*WorldScale.vehicleHeightFactor(bus.kind==='trolleybus'?'trolleybus':'bus')*.24*64*z;
      c.save();c.globalAlpha*=opacity;
      const lamp=(u,v,color)=>{
        const seam=u<0&&v<0,px=seam ? .5*z : 0,py=seam ? 3*z : 0;
        c.fillStyle=color;c.beginPath();
        c.arc(sx+lx*u+wx*v+px,sy+ly*u+wy*v-lampY+py,Math.max(.8,.19*z),0,Math.PI*2);c.fill();
      };
      for(const side of [-1,1]){
        lamp(dim.l*.88,side*dim.w*.62,this.nf>.3?'#fff0c6':'#b8c2c8');
        lamp(-dim.l*.88,side*dim.w*.62,bus.braking?'#ff2820':'#963b36');
      }
      if(bus.blink>.5&&bus.turn){const side=bus.turn>0?1:-1;for(const u of [-dim.l*.88,dim.l*.88])lamp(u,side*dim.w*.72,'#ffad32');}
      c.restore();
    };
    for (const car of fl) {
      const p = Drivers.place(car);
      if(p.underground)continue;
      if (p.x < r.x0 - 2 || p.x > r.x1 + 2 || p.y < r.y0 - 2 || p.y > r.y1 + 2) continue;
      const sx = (p.x - p.y) * HW * z + this.cam.x;
      const sy = (p.x + p.y) * this.hh * z + this.cam.y;
      const kind=car.kind||'sedan',profile=SofiaVehicles.variant(kind,car.variant);
      const bodyAngle=Math.atan2((Math.cos(p.ang)+Math.sin(p.ang))*this.hh,(Math.cos(p.ang)-Math.sin(p.ang))*HW);
      c.save();
      c.globalAlpha*=Drivers.carOpacity(car);
      if(z>=.9&&SofiaActorSprites.draw(c,SofiaActorSprites.vehicle(kind,profile,car.col,Math.PI/2-p.ang,this.pitch,this.nf>.4),sx,sy,z)){
        if(car.blink>.5&&car.turn){const rx=(-Math.sin(p.ang)-Math.cos(p.ang))*HW,ry=(-Math.sin(p.ang)+Math.cos(p.ang))*this.hh,n=Math.hypot(rx,ry)||1;c.fillStyle='#ffb03a';c.beginPath();c.arc(sx+car.turn*rx/n*2*z,sy-2*z+car.turn*ry/n*2*z,1*z,0,Math.PI*2);c.fill();}
        if(car.braking){const bx=sx-Math.cos(bodyAngle)*.22*z,by=sy-Math.sin(bodyAngle)*.22*z;c.fillStyle='#ff4939';for(const side of [-1,1]){c.beginPath();c.arc(bx+Math.sin(bodyAngle)*side*1.5*z,by-Math.cos(bodyAngle)*side*1.5*z,1.4*z,0,Math.PI*2);c.fill();}}
        c.restore();continue;
      }
      const len = (car.kind === 'semi' ? 9 : car.kind === 'van' ? 6.4 : 4.6) / 25;
      const wid = 1.85 / 25;
      const a = bodyAngle;
      c.translate(sx, sy);
      c.rotate(a);
      c.scale(z, z * .62);
      c.fillStyle = 'rgba(20,16,24,.28)';
      c.beginPath(); c.ellipse(0, wid * 6, len * HW, wid * HW * 1.2, 0, 0, 6.2832); c.fill();
      c.fillStyle = car.col;
      c.beginPath();
      c.roundRect ? c.roundRect(-len * HW, -wid * HW, len * HW * 2, wid * HW * 2, 2.2 * z)
                  : c.rect(-len * HW, -wid * HW, len * HW * 2, wid * HW * 2);
      c.fill();
      c.fillStyle = 'rgba(30,34,44,.55)';
      c.fillRect(-len * HW * .18, -wid * HW * .82, len * HW * .62, wid * HW * 1.64);
      if (car.blink > .5 && car.turn) {
        c.fillStyle = '#ffb03a';
        const by = car.turn * wid * HW * .78;
        c.beginPath(); c.arc(len * HW * .86, by, 1.7 * z, 0, 6.2832); c.fill();
        c.beginPath(); c.arc(-len * HW * .86, by, 1.7 * z, 0, 6.2832); c.fill();
      }
      if(car.braking){c.fillStyle='#ff2820';c.beginPath();c.arc(-len*HW*.9,-wid*HW*.7,1.5*z,0,6.2832);c.arc(-len*HW*.9,wid*HW*.7,1.5*z,0,6.2832);c.fill();}
      c.restore();
    }
    /* the buses, with their line number on the roof so a 94 is a 94 */
    // Keep an unrelated canvas effect from carrying alpha into service actors.
    c.save();
    c.globalAlpha = 1;
    for (const bus of Drivers.visibleBuses) {
      const p = Drivers.placeBus(bus);
      if(p.underground)continue;
      if (p.x < r.x0 - 3 || p.x > r.x1 + 3 || p.y < r.y0 - 3 || p.y > r.y1 + 3) continue;
      const sx = (p.x - p.y) * HW * z + this.cam.x;
      const sy = (p.x + p.y) * this.hh * z + this.cam.y;
      const kind=bus.kind==='trolleybus'?'trolleybus':'bus',profile=SofiaVehicles.transitProfile(kind,bus.id??bus.num??bus.route??bus.trip??'');
      const opacity=Drivers.busOpacity(bus);if(opacity<=0)continue;
      const a = Math.atan2((Math.cos(p.ang)+Math.sin(p.ang))*this.hh,(Math.cos(p.ang)-Math.sin(p.ang))*HW);
      if(z>=.9){
        c.save();c.globalAlpha*=opacity;
        if(SofiaActorSprites.draw(c,SofiaActorSprites.vehicle(kind,profile,null,Math.PI/2-p.ang,this.pitch,this.nf>.4),sx,sy,z)){
          c.fillStyle='#fff4dc';c.font='bold '+Math.max(6,7*z)+'px sans-serif';c.textAlign='center';c.fillText(String(bus.num),sx,sy-9*z);drawBusLamps(bus,sx,sy,a,p.ang,opacity);c.restore();continue;
        }
        c.restore();
      }
      const len = 12 / 25, wid = 2.5 / 25;
      c.save();
      c.globalAlpha*=opacity;
      c.translate(sx, sy);
      c.rotate(a);
      c.scale(z, z * .62);
      c.fillStyle = 'rgba(20,16,24,.3)';
      c.beginPath(); c.ellipse(0, wid * 5, len * HW, wid * HW * 1.3, 0, 0, 6.2832); c.fill();
      c.fillStyle = '#e9e6dc';
      c.beginPath();
      c.roundRect ? c.roundRect(-len * HW, -wid * HW, len * HW * 2, wid * HW * 2, 2.6 * z)
                  : c.rect(-len * HW, -wid * HW, len * HW * 2, wid * HW * 2);
      c.fill();
      c.fillStyle = bus.kind==='trolleybus'?'#3275aa':'#2f7a4f';
      c.fillRect(-len * HW * .95, -wid * HW * .55, len * HW * 1.9, wid * HW * .34);
      c.fillStyle = 'rgba(30,34,44,.5)';
      c.fillRect(-len * HW * .3, -wid * HW * .8, len * HW * .8, wid * HW * 1.6);
      if (z > .62) {
        c.fillStyle = '#1b2a20';
        c.font = '700 ' + (3.1 * z) + 'px ui-sans-serif, system-ui, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.save(); c.scale(1, .62);
        c.fillText(bus.num, 0, -wid * HW * 2.1 / .62);
        c.restore();
      }
      c.restore();drawBusLamps(bus,sx,sy,a,p.ang,opacity);
    }
    c.restore();
  }

  drawParkingBays(r){
    const c=this.ctx;
    c.save();
    c.strokeStyle='#e3dbc6';
    c.lineWidth=Math.max(.6,this.z*.7);
    c.beginPath();
    for(const bay of Drivers.parkingBays){
      if(bay.x<r.x0||bay.x>r.x1||bay.y<r.y0||bay.y>r.y1)continue;
      for(const [a,b] of bay.marks){
        const p=this.worldToScreen(...a,0),q=this.worldToScreen(...b,0);
        c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);
      }
    }
    c.stroke();c.restore();
  }

  drawRailNetwork(r) {
    const c=this.ctx,z=this.z;
    c.save();c.lineCap='round';c.lineJoin='round';
    const paths=[new Path2D(),new Path2D(),new Path2D()];
    for(const {a,b,na,nb,bedShift} of RailGeometry.edges()){
      if(Math.max(a[0],b[0])<r.x0||Math.min(a[0],b[0])>r.x1||Math.max(a[1],b[1])<r.y0||Math.min(a[1],b[1])>r.y1)continue;
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.001)continue;
      const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
      if(bedShift){
        const p=this.worldToScreen(a[0]+na.nx*2*bedShift,a[1]+na.ny*2*bedShift,0);
        const q=this.worldToScreen(b[0]+nb.nx*2*bedShift,b[1]+nb.ny*2*bedShift,0);
        paths[1].moveTo(p.x,p.y);paths[1].lineTo(q.x,q.y);
      }
      for(let i=0;i<3;i++){
        const off=(i-1)*RailGeometry.GAUGE,p=this.worldToScreen(a[0]+na.nx*off,a[1]+na.ny*off,0),q=this.worldToScreen(b[0]+nb.nx*off,b[1]+nb.ny*off,0);
        paths[i].moveTo(p.x,p.y);paths[i].lineTo(q.x,q.y);
      }
    }
    c.strokeStyle='#50545a';c.lineWidth=HW*z*RailGeometry.HALF_BED*2;c.stroke(paths[1]);
    c.strokeStyle='#8d969e';c.lineWidth=Math.max(.65,z*.8);c.stroke(paths[0]);c.stroke(paths[2]);
    c.restore();
  }

  drawNetworkTram(t) {
    const c=this.ctx,z=this.z,p=this.worldToScreen(t.x,t.y,0);
    // Reset inherited canvas state so service actors always remain opaque.
    c.save();c.globalAlpha=1;
    const opacity=1;
    const rearLamps=()=>{
      if(z<=.65)return;
      const dim=VehicleGeometry.size('tram');
      c.fillStyle=t.braking?'#ff2820':'#963b36';
      for(const side of [-1,1]){
        const v=side*dim.w*.62;
        const lamp=this.worldToScreen(t.x-t.dx*dim.l-t.dy*v,t.y-t.dy*dim.l+t.dx*v,.13*64);
        c.beginPath();c.arc(lamp.x,lamp.y,Math.max(.8,.45*z),0,Math.PI*2);c.fill();
      }
    };
    const profile=SofiaVehicles.transitProfile('tram',t.id??t.num??t.route??'');
    if(opacity>=.999&&z>=.9&&SofiaActorSprites.draw(c,SofiaActorSprites.vehicle('tram',profile,null,Math.atan2(t.dx*(t.bodySign||1),t.dy*(t.bodySign||1)),this.pitch,this.nf>.4),p.x,p.y,z)){
      c.fillStyle='#fff4dc';c.font='bold '+Math.max(6,7*z)+'px sans-serif';c.textAlign='center';c.fillText(String(t.num),p.x,p.y-12*z);rearLamps();c.restore();return;
    }
    const a=Math.atan2((t.dx+t.dy)*this.hh,(t.dx-t.dy)*HW),L=HW*z*.65,W=HW*z*.17;
    c.globalAlpha=1;c.translate(p.x,p.y);c.rotate(a);
    c.fillStyle=t.color||'#e4a247';c.fillRect(-L,-W,L*2,W*2);
    c.fillStyle='#374955';c.fillRect(-L*.78,-W*.72,L*1.56,W*.65);
    c.fillStyle='#f0e2c6';c.fillRect(-L*.82,W*.28,L*1.64,W*.42);
    c.fillStyle='#262b2f';c.fillRect(-L*.12,-W*.14,L*.24,W*.28);
    if(z>.65){c.fillStyle='#fff';c.font='bold '+Math.max(7,8*z)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(t.num),0,0);}
    if(z>.65){
      c.fillStyle=t.braking?'#ff2820':'#963b36';
      for(const side of [-1,1])c.fillRect(-L,side*W*.62-z,2*z,2*z);
    }
    c.restore();
  }

  drawCustomStreets(r) {
    const c=this.ctx,g=this.g;
    const connections=StreetGeometry.paintedConnections(g);
    for(let y=Math.max(0,r.y0);y<=Math.min(GRID-1,r.y1);y++)for(let x=Math.max(0,r.x0);x<=Math.min(GRID-1,r.x1);x++){
      const v=StreetGeometry.custom(g,x,y);
      if(v){
        c.beginPath();
        for(const [i,j] of [[x,y],[x+1,y],[x+1,y+1],[x,y+1]]){const p=this.worldToScreen(i,j,0);c.lineTo(p.x,p.y);}
        c.closePath();c.fillStyle=v===2?'#c4a765':'#54565a';c.fill();
      }
      for(const {points} of connections.tiles.get(g.idx(x,y))||[]){
        c.beginPath();
        for(const [px,py] of points){const p=this.worldToScreen(px,py,0);c.lineTo(p.x,p.y);}
        c.closePath();c.fillStyle='#54565a';c.fill();
      }
    }
  }

  drawGround(r) {
    const c = this.ctx, g = this.g, z = this.z;
    const tw = TW * z, th = this.th * z;
    const bl = Math.max(1, 1.4 * z);
    const bw = tw + bl * 2, bh = th + bl * 2;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        const sx = (x - y) * HW * z + this.cam.x;
        const sy = (x + y) * this.hh * z + this.cam.y;
        const k = g.idx(x, y);
        if (g.blocked[k]) {
          c.drawImage(tileCanvas('water'), sx - HW * z - bl, sy - bl, bw, bh);
          if (z > .5) {
            const ph = this.g.vt * 1.3 + hash2(x, y) * 9;
            c.globalAlpha = .1 + .1 * (Math.sin(ph) * .5 + .5);
            c.strokeStyle = '#eaf8ff'; c.lineWidth = 1.1 * z;
            c.beginPath();
            c.moveTo(sx - HW * z * .55, sy + this.hh * z * 1.15);
            c.lineTo(sx + HW * z * .15, sy + this.hh * z * 1.3);
            c.stroke();
            c.globalAlpha = 1;
          }
          continue;
        }
        const v = (hash2(x, y) * 4) | 0;
        c.drawImage(tileCanvas('grass' + v), sx - HW * z - bl, sy - bl, bw, bh);
        // meadow patches: 3x3 blocks of tone, softened by the tile texture
        const bn = hash2(Math.floor(x / 3) * 7 + 3, Math.floor(y / 3) * 5 + 11);
        if (bn > .66 || bn < .2) {
          c.fillStyle = bn > .66 ? 'rgba(48,80,38,.1)' : 'rgba(158,186,104,.09)';
          c.beginPath();
          c.moveTo(sx, sy); c.lineTo(sx + HW * z, sy + this.hh * z);
          c.lineTo(sx, sy + this.th * z); c.lineTo(sx - HW * z, sy + this.hh * z);
          c.closePath(); c.fill();
        }
        if (z > .85) {
          const h = hash2(x * 3 + 1, y * 5 + 2);
          if (h > .55) {
            const fx = sx + (h - .5) * HW * z * 1.1, fy = sy + this.hh * z * (0.4 + h * .7);
            c.fillStyle = h > .8 ? '#f3e7a8' : (h > .68 ? '#e8a8c6' : '#f6f2e2');
            c.fillRect(fx, fy, 1.5 * z, 1.5 * z);
            c.fillRect(fx + 2.4 * z, fy + 1.2 * z, 1.4 * z, 1.4 * z);
          }
        }
      }
    }
    if (g.rival) this.drawRivalLand(r);
  }

  /* Mist marks land the player has not unlocked; the physical transport
     network remains visible over it throughout the board. */
  drawMist(r) {
    const c = this.ctx, g = this.g, z = this.z;
    const bl = Math.max(1, 1.4 * z);
    const bw = TW * z + bl * 2, bh = this.th * z + bl * 2;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        if (x < 0 || y < 0 || x >= GRID || y >= GRID || g.unlocked(x, y)) continue;
        const sx = (x - y) * HW * z + this.cam.x;
        const sy = (x + y) * this.hh * z + this.cam.y;
        c.drawImage(tileCanvas('mist'), sx - HW * z - bl, sy - bl, bw, bh);
        const h = hash2(x * 13 + 5, y * 7 + 3);
        if (h > .6) {
          const s2 = (1.5 + h * 1.4) * TW * z;
          c.globalAlpha = .35 + h * .35;
          c.drawImage(tileCanvas('cloud'), sx - s2 * .5, sy + this.hh * z - s2 * .3, s2, s2 * .6);
          c.globalAlpha = 1;
        }
      }
    }
  }

  drawRivalLand(r) {
    const g = this.g, z = this.z;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        if (!g.rival.has(x, y)) continue;
        this.drawRivalTile(x, y, (x - y) * HW * z + this.cam.x, (x + y) * this.hh * z + this.cam.y, z);
      }
    }
  }

  drawIslandEdge() {
    const c = this.ctx, g = this.g, z = this.z;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    const L = this.worldToScreen(o, o + s);
    const B = this.worldToScreen(o + s, o + s);
    const R = this.worldToScreen(o + s, o);
    if (B.y < -60 || L.y > this.h + 80) return;
    const D = 40 * z;
    const face = (p, q, top, bot) => {
      const grd = c.createLinearGradient(0, p.y, 0, p.y + D);
      grd.addColorStop(0, top); grd.addColorStop(.45, bot); grd.addColorStop(1, '#2b2118');
      c.fillStyle = grd;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y);
      c.lineTo(q.x, q.y + D); c.lineTo(p.x, p.y + D); c.closePath(); c.fill();
    };
    // soft contact shadow hugging the base of the slab
    c.save();
    const sg = c.createLinearGradient(0, B.y + D * .8, 0, B.y + D * 1.9);
    sg.addColorStop(0, 'rgba(24,18,38,.34)');
    sg.addColorStop(1, 'rgba(24,18,38,0)');
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(L.x, L.y + D * .82); c.lineTo(B.x, B.y + D * .82); c.lineTo(R.x, R.y + D * .82);
    c.lineTo(R.x + 6 * z, R.y + D * 1.6); c.lineTo(B.x, B.y + D * 1.95); c.lineTo(L.x - 6 * z, L.y + D * 1.6);
    c.closePath(); c.fill();
    c.restore();
    face(L, B, '#8a7255', '#5c4a36');
    face(B, R, '#9b8163', '#6a5540');
    // strata lines
    c.save();
    c.globalAlpha = .16; c.strokeStyle = '#2a2018'; c.lineWidth = Math.max(.8, 1.1 * z);
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      c.beginPath();
      c.moveTo(lerp(L.x, B.x, 0) , lerp(L.y, B.y, 0) + D * f);
      c.lineTo(B.x, B.y + D * f);
      c.lineTo(R.x, R.y + D * f);
      c.stroke();
    }
    c.restore();
    // grass lip + rim light
    c.strokeStyle = '#83ad63'; c.lineWidth = 3 * z; c.lineCap = 'round';
    c.beginPath(); c.moveTo(L.x, L.y); c.lineTo(B.x, B.y); c.lineTo(R.x, R.y); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.2 * z;
    c.beginPath(); c.moveTo(L.x, L.y + 1.5 * z); c.lineTo(B.x, B.y + 1.5 * z); c.stroke();
  }

  drawAerial() {
    const c = this.ctx;
    const [c1] = this.skyColors();
    const a = (1 - this.nf * .45) * (this.w > this.h ? .34 : 1);
    const g = c.createLinearGradient(0, 0, 0, this.h * .46);
    g.addColorStop(0, hexA(c1, .95 * a));
    g.addColorStop(.42, hexA(c1, .55 * a));
    g.addColorStop(1, hexA(c1, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, this.h * .46);
  }

  drawRivalTile(x, y, sx, sy, z) {
    const c = this.ctx, g = this.g;
    const N = [sx, sy], E = [sx + HW * z, sy + this.hh * z], S = [sx, sy + this.th * z], W = [sx - HW * z, sy + this.hh * z];
    const contested = g.unlocked(x, y);
    c.beginPath();
    c.moveTo(N[0], N[1]); c.lineTo(E[0], E[1]); c.lineTo(S[0], S[1]); c.lineTo(W[0], W[1]);
    c.closePath();
    c.fillStyle = contested ? 'rgba(198,56,72,.4)' : 'rgba(180,48,66,.3)';
    c.fill();
    if (z < .45) return;
    c.strokeStyle = contested ? 'rgba(255,186,186,.95)' : 'rgba(246,132,140,.92)';
    c.lineWidth = 2.4 * z;
    const edge = (a, b) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); };
    const rv = g.rival;
    if (!rv.has(x + 1, y)) edge(N, E);
    if (!rv.has(x, y + 1)) edge(E, S);
    if (!rv.has(x - 1, y)) edge(S, W);
    if (!rv.has(x, y - 1)) edge(W, N);
  }

  drawRivalBuilding(b) {
    const c = this.ctx, z = this.z;
    const d = BUILDINGS[b.type];
    if (!d) return;
    const sx = (b.x - b.y) * HW * z + this.cam.x;
    const sy = (b.x + b.y) * this.hh * z + this.cam.y;
    const sp = getSprite(b.type, 1, 1, b.level, false, 'rgba(170,46,66,.18)');
    c.globalAlpha = .98;
    c.drawImage(sp.cv, sx - sp.ax * z, sy - sp.ay * z, sp.w * z, sp.h * z);
    c.globalAlpha = 1;
    const px = sx + 3 * z, py = sy - (18 + (d.h || 0)) * z;
    c.strokeStyle = 'rgba(40,26,34,.85)'; c.lineWidth = 1.1 * z;
    c.beginPath(); c.moveTo(px, py); c.lineTo(px, py - 12 * z); c.stroke();
    c.fillStyle = '#d8434f';
    c.beginPath();
    c.moveTo(px, py - 12 * z); c.lineTo(px + 8 * z, py - 9.4 * z); c.lineTo(px, py - 6.8 * z);
    c.closePath(); c.fill();
  }

  drawBuilding(b) {
    const c = this.ctx, g = this.g, z = this.z;
    const d = BUILDINGS[b.type];
    if (!d) return;
    const sx = (b.x - b.y) * HW * z + this.cam.x;
    const sy = (b.x + b.y) * this.hh * z + this.cam.y;
    const appearance=buildingAppearance(b,this.pitch,this.g?.season?.()??1);
    const sp = getSprite(b.type, b.w, b.h, b.level, false,null,appearance);
    const dx = sx - sp.ax * z, dy = sy - sp.ay * z;
    if (b.state === 'build') {
      c.globalAlpha = .5;
      c.drawImage(sp.cv, dx, dy, sp.w * z, sp.h * z);
      c.globalAlpha = 1;
      // footprint outline + progress ring
      const p = 1 - clamp((b.buildEnd - g.turn) / Math.max(1, (b.buildEnd - (b.builtTurn || 0))), 0, 1);
      const pts = [
        this.worldToScreen(b.x, b.y), this.worldToScreen(b.x + b.w, b.y),
        this.worldToScreen(b.x + b.w, b.y + b.h), this.worldToScreen(b.x, b.y + b.h)
      ];
      c.save();
      c.setLineDash([5 * z, 4 * z]);
      c.strokeStyle = 'rgba(244,201,106,.75)'; c.lineWidth = 1.4 * z;
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k++) c.lineTo(pts[k].x, pts[k].y);
      c.closePath(); c.stroke();
      c.restore();
      const cx = (pts[0].x + pts[2].x) / 2, cy = (pts[0].y + pts[2].y) / 2 - 18 * z;
      c.beginPath(); c.arc(cx, cy, 8 * z, 0, 7);
      c.fillStyle = 'rgba(20,12,30,.55)'; c.fill();
      c.beginPath(); c.arc(cx, cy, 8 * z, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      c.strokeStyle = '#f4c96a'; c.lineWidth = 2.6 * z; c.stroke();
      return;
    }
    c.drawImage(sp.cv, dx, dy, sp.w * z, sp.h * z);
    if (this.nf > .02) {
      const ns = getSprite(b.type, b.w, b.h, b.level, true,null,appearance);
      if (ns !== sp) {
        c.globalAlpha = this.nf;
        c.drawImage(ns.cv, sx - ns.ax * z, sy - ns.ay * z, ns.w * z, ns.h * z);
        c.globalAlpha = 1;
      }
    }
    if (this.snow > .02) {
      const sn = getSnowSprite(b.type, b.w, b.h, b.level,appearance);
      c.globalAlpha = Math.min(1, this.snow * .95);
      c.drawImage(sn.cv, sx - sn.ax * z, sy - sn.ay * z, sn.w * z, sn.h * z);
      c.globalAlpha = 1;
    }
  }

  drawProp(p) {
    const c=this.ctx,z=this.z,sc=p.s||1;
    const season=SofiaEnvironment.siteSeason(p.kind,p.x,p.y,this.g?.season?.()??1,this.g?.t);
    const appearance={variant:SofiaEnvironment.seed(p.x,p.y),pitch:this.pitch,angle:0,prop:true,season};
    const sp=getSprite(p.kind,1,1,1,false,null,appearance);
    const center=this.worldToScreen(p.x+.5,p.y+.5,0),dy=HH*sp.pitch;
    const sway=typeof SofiaWalk!=='undefined'&&SofiaWalk.pose.reducedMotion ? 0 :
      SofiaEnvironment.canopySway(p.x+.5,p.y+.5,this.g?.environment,this.g?.vt||0);
    if(sway){
      // Anchor both colour and snow at the trunk. The projected shear is
      // proportional to the distance above it, including on short shrubs.
      c.save();
      const shear=-sway*HW/64;
      c.transform(1,0,shear,1,-shear*center.y,0);
    }
    c.drawImage(sp.cv,center.x-sp.ax*z*sc,center.y-(sp.ay+dy)*z*sc,sp.w*z*sc,sp.h*z*sc);
    if(this.snow>.02){
      const sn=getSnowSprite(p.kind,1,1,1,appearance);
      c.globalAlpha=Math.min(1,this.snow*.9);
      c.drawImage(sn.cv,center.x-sn.ax*z*sc,center.y-(sn.ay+dy)*z*sc,sn.w*z*sc,sn.h*z*sc);
      c.globalAlpha=1;
    }
    if(sway)c.restore();
  }

  /* the tram only runs where the boulevard is actually paved */
  tramSpan() {
    const g = this.g, row = 48;
    let a = 48, b = 48;
    if (g.road[g.idx(a, row)] !== 1) return [0, 0];
    while (a > 0 && g.road[g.idx(a - 1, row)] === 1) a--;
    while (b < GRID - 1 && g.road[g.idx(b + 1, row)] === 1) b++;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    const lo = Math.max(a + .5, o + 1.4), hi = Math.min(b + .5, o + s - 1.4);
    return hi - lo > 2 ? [lo, hi] : [0, 0];
  }

  /* ---------- where buildings are entered, and who waits outside ---------- */
  walkable(x, y) {
    const g = this.g;
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= GRID || iy >= GRID) return false;
    const k = g.idx(ix, iy);
    return !g.occ[k] && !g.blocked[k];
  }

  // Default crowd clearance keeps the whole projected prop. The first-person
  // capsule instead uses the actual broadleaf geometry intersecting body height.
  walkPropDisc(x,y,r,bodyOnly=false){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||r<0)return false;
    const props=this.g&&this.g.props;if(!Array.isArray(props))return false;
    let cache=this._walkPropIndex;
    // Props are usually regenerated as a new array, but compare scalars too so
    // a future in-place edit cannot leave a stale collision footprint.
    const signs=StreetGeometry.signSites();
    const signals=typeof Drivers!=='undefined'?Drivers.signals:[];
    let signalCount=0;for(const signal of signals)for(const p of signal.heads||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))signalCount++;
    let unchanged=!!cache&&cache.source===props&&cache.snapshot.length===props.length&&cache.signSource===signs&&cache.signSnapshot.length===signs.length&&cache.signalSource===signals&&cache.signalSnapshot.length===signalCount;
    if(unchanged)for(let i=0;i<props.length;i++){
      const p=props[i],s=cache.snapshot[i];
      if(!p){if(s!==null){unchanged=false;break;}continue;}
      if(!s||p.x!==s[0]||p.y!==s[1]||p.kind!==s[2]||p.s!==s[3]){unchanged=false;break;}
    }
    if(unchanged)for(let i=0;i<signs.length;i++){
      const p=signs[i],s=cache.signSnapshot[i];
      if(!p||p.x!==s[0]||p.y!==s[1]){unchanged=false;break;}
    }
    if(unchanged){let i=0;for(const signal of signals){for(const p of signal.heads||[]){if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;const s=cache.signalSnapshot[i++];if(!s||p.x!==s[0]||p.y!==s[1]){unchanged=false;break;}}if(!unchanged)break;}}
    if(!unchanged){
      const byTile=new Map();let maxRadius=0;
      for(const p of props){
        if(!p||!Number.isInteger(p.x)||!Number.isInteger(p.y))continue;
        const variants=SofiaEnvironment.plants[p.kind];if(!variants||!variants.length)continue;
        const n=SofiaEnvironment.seed(p.x,p.y),row=variants[((n%variants.length)+variants.length)%variants.length];
        const scale=Number.isFinite(p.s)&&p.s>0?p.s:1;
        // Generated meshes are centered on p.x+.5,p.y+.5. Tree recipes
        // include an offset leaf lobe reaching 1.08 recipe radii.
        const radius=p.kind==='tree'||p.kind==='chestnut'?row[3]*1.08*scale:p.kind==='bush'?row[3]*1.05*scale:p.kind==='pine'?row[3]*scale:0;
        if(!(radius>0))continue;
        // Compute exact body projection only for broadleaf props actually
        // approached by the camera. The complete mesh lies within radius,
        // checked by the asset regression; keep the shared broadphase.
        const bodyPlant=p.kind==='tree'||p.kind==='chestnut'?{kind:p.kind,n,scale}:null;
        maxRadius=Math.max(maxRadius,radius);
        const key=p.x+','+p.y;if(!byTile.has(key))byTile.set(key,[]);byTile.get(key).push({x:p.x+.5,y:p.y+.5,radius,bodyPlant});
      }
      for(const s of signs){
        const radius=.013,key=Math.floor(s.x)+','+Math.floor(s.y);
        maxRadius=Math.max(maxRadius,radius);
        if(!byTile.has(key))byTile.set(key,[]);byTile.get(key).push({x:s.x,y:s.y,radius,kind:'streetSign'});
      }
      const signalSnapshot=[];
      for(const signal of signals)for(const p of signal.heads||[]){
        if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
        const radius=.014,key=Math.floor(p.x)+','+Math.floor(p.y);
        maxRadius=Math.max(maxRadius,radius);
        if(!byTile.has(key))byTile.set(key,[]);byTile.get(key).push({x:p.x,y:p.y,radius,kind:'signalPole'});
        signalSnapshot.push([p.x,p.y]);
      }
      cache=this._walkPropIndex={source:props,snapshot:props.map(p=>p?[p.x,p.y,p.kind,p.s]:null),signSource:signs,signSnapshot:signs.map(s=>[s.x,s.y]),signalSource:signals,signalSnapshot,byTile,maxRadius};
    }
    const span=r+cache.maxRadius;
    const x0=Math.floor(x-span-.5),x1=Math.ceil(x+span-.5),y0=Math.floor(y-span-.5),y1=Math.ceil(y+span-.5);
    for(let ix=x0;ix<=x1;ix++)for(let iy=y0;iy<=y1;iy++)for(const p of cache.byTile.get(ix+','+iy)||[]){
      const distance=Math.hypot(x-p.x,y-p.y);
      if(distance>=r+p.radius-1e-9)continue;
      if(!bodyOnly||!p.bodyPlant)return false;
      const {kind,n,scale}=p.bodyPlant;
      const bodyRadius=p.bodyRadius??(p.bodyRadius=SofiaEnvironment.plantBodyRadius(kind,n,scale,WorldScale.pedestrianMeshScale+.012));
      if(distance<r+bodyRadius-1e-9)return false;
    }
    return true;
  }

  // Check all intersecting occupied cells against the actual walking disc.
  walkableDisc(x,y,r,exterior=null,firstPerson=false){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||r<0)return false;
    const edge=x-r<0||y-r<0||x+r>=GRID||y+r>=GRID;
    if(edge&&(!exterior||!exterior.clearDisc(x,y,r)))return false;
    const g=this.g;
    let checkedPlaza=null;
    for(let iy=Math.floor(y-r);iy<=Math.floor(y+r);iy++)for(let ix=Math.floor(x-r);ix<=Math.floor(x+r);ix++){
      if(ix<0||iy<0||ix>=GRID||iy>=GRID)continue;
      const dx=Math.max(ix-x,0,x-ix-1),dy=Math.max(iy-y,0,y-iy-1);
      if(dx*dx+dy*dy>r*r)continue;
      // Rival ownership limits construction, not physical access. Camera
      // collision is against occupied/blocked geometry; building footprints
      // are supplied by the first-person world adapter.
      if(!this.walkable(ix+.5,iy+.5)){
        // The small garden's rendered gravel path is open at both ends.
        // Permit only a whole body inside that strip, never blocked terrain,
        // construction sites, flower beds or unrelated occupied plots.
        const b=firstPerson&&!g.blocked[g.idx(ix,iy)]&&g.buildingAt(ix,iy);
        if(PlazaWalk.matches(b)){
          // Check actual furniture rather than treating open pavement as a wall.
          if(checkedPlaza!==b){
            checkedPlaza=b;
            const cache=this._plazaWalkBounds??(this._plazaWalkBounds=new WeakMap());
            let layout=cache.get(b);
            if(!layout||layout.x!==b.x||layout.y!==b.y||layout.variant!==b.variant){
              const boxes=[];
              for(const p of PlazaWalk.layout(b)){
                const q=SofiaEnvironment.furnitureBounds(p.kind,p.n);
                if(!q)return false;
                boxes.push([p.x+q.minX*p.scale,p.z+q.minZ*p.scale,p.x+q.maxX*p.scale,p.z+q.maxZ*p.scale]);
              }
              layout={x:b.x,y:b.y,variant:b.variant,boxes};cache.set(b,layout);
            }
            for(const q of layout.boxes){
              const dx=Math.max(q[0]-x,0,x-q[2]),dy=Math.max(q[1]-y,0,y-q[3]);
              if(dx*dx+dy*dy<r*r-1e-9||r===0&&dx===0&&dy===0)return false;
            }
          }
        }else if(!GardenWalk.matches(b)||Math.abs(y-(b.y+.5))+r>GardenWalk.halfWidth+1e-9)return false;
      }
    }
    return true;
  }

  // Match the exact local axes and doorway offsets used by the shared meshes.
  entranceOf(b) {
    if(!b||b.state==='build'||typeof SofiaAssets==='undefined'||typeof SofiaHomes==='undefined')return null;
    const cx=b.x+b.w/2,cy=b.y+b.h/2,home=SofiaHomes.profile(b.type,b.variant);
    const kind=BUILDINGS[b.type]?.art||b.type;
    const venue=kind==='nationaltheatre'?'theatre':kind;
    if(typeof Venues!=='undefined'&&Venues.has(venue)){
      const a=SofiaAssets.streetFacing(cx,cy,StreetGeometry.frontage);
      const ux=Math.round(Math.sin(a)),uy=Math.round(Math.cos(a)),depth=(ux?b.w:b.h)/2;
      return {b,ux,uy,x:cx+ux*depth,y:cy+uy*depth,ax:cx+ux*(depth+.18),ay:cy+uy*(depth+.18),style:venue};
    }
    if(!home&&!SofiaAssets.shop(kind,b.variant))return null;
    const facing=SofiaAssets.streetFacing(cx,cy,StreetGeometry.frontage);
    const a=home?SofiaHomes.orientation(b.w,b.h,facing):facing;
    const ux=Math.round(Math.sin(a)),uy=Math.round(Math.cos(a));
    const q=home||SofiaAssets.shopLayout(kind,b.variant,b.level,b.w,b.h,a);
    const lateral=home?0:q.w/2-.16,depth=q.d/2+(home?.016:-.038);
    const x=cx+uy*lateral,y=cy-ux*lateral;
    const reach=(ux?b.w:b.h)/2+.18;
    return {b,x:x+ux*depth,y:y+uy*depth,ux,uy,ax:x+ux*reach,ay:y+uy*reach,
      style:['bakery','kiosk','cafe','grocery'].includes(b.type)?b.type:home&&q.floors>=4?'security':'notice'};
  }

  visitNearbyBakery(p){
    if(p.citizenSlot!==undefined||p.tourist||p.boarding||p.stationTrip||p.crossingJunction||
       p.state!=='walk'||p.dest||p.off>0||p.gone)return false;
    for(const b of this.g.buildings){
      if(b.type!=='bakery'||b.state==='build'||(this._nextBakery?.get(b)||0)>this.g.vt)continue;
      const e=this.entranceOf(b);
      if(!e||Math.hypot(p.x-e.ax,p.y-e.ay)>5||!this.walkableDisc(e.ax,e.ay,.10)||
         this.onTrack(e.ax,e.ay)||this.onCarriageway(e.ax,e.ay)||
         this.peds.some(q=>!q.gone&&q.dest===b&&q.state!=='inside'))continue;
      const slot=this.queuePoint(b,0);
      if(!slot)continue;
      p.dest=b;p.photoSpot=false;p.tx=slot.x;p.ty=slot.y;p.path=null;p.prog=Infinity;p.stuck=0;p.replan=0;
      (this._nextBakery??=new WeakMap()).set(b,this.g.vt+18);
      return true;
    }
    return false;
  }

  enterDoor(p,b){
    const e=this.entranceOf(b);
    if(!e||Math.hypot(e.ax-p.x,e.ay-p.y)>.30)return;
    const now=this.g.vt;
    p.doorTrip={e,x:p.x,y:p.y,start:now,duration:.32+Math.hypot(p.x-e.x,p.y-e.y)/Math.max(.4,p.sp||.5)};
  }

  doorOf(b) {
    const entry=this.entranceOf(b);
    if(entry&&this.walkableDisc(entry.ax,entry.ay,.10)&&!this.onTrack(entry.ax,entry.ay)&&!this.onCarriageway(entry.ax,entry.ay)){
      return {x:entry.ax,y:entry.ay,ox:entry.ux,oy:entry.uy};
    }
    if(this._doorRevision!==this.g.citizenRevision||this._doorRoadRevision!==this.g.roadRevision){
      this._doors={};this._doorRevision=this.g.citizenRevision;this._doorRoadRevision=this.g.roadRevision;
    }
    const cache = this._doors || (this._doors = {});
    const key = b.x + ',' + b.y + ',' + b.w + ',' + b.h;
    if(cache[key]&&this.walkable(cache[key].x,cache[key].y))return cache[key];
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const cands = [[cx, b.y + b.h + .45], [b.x + b.w + .45, cy], [b.x - .45, cy], [cx, b.y - .45]];
    for (const [x, y] of cands) {
      if (this.walkable(x, y)) { cache[key] = { x, y, ox: x - cx, oy: y - cy }; return cache[key]; }
    }
    cache[key] = { x: cx, y: b.y + b.h + .45, ox: 0, oy: 1 };
    return cache[key];
  }

  // Extend a single line from the actual counter. Turn along the pavement
  // when the next place would be in a wall or out in traffic. A narrow
  // frontage can support fewer than MAX_QUEUE people.
  queuePoint(b, i) {
    if(!b||b.state==='build'||i<0||i>=MAX_QUEUE)return null;
    const g=this.g,lines=this._shopLines??=new WeakMap();
    let line=lines.get(b);
    if(!line||line.x!==b.x||line.y!==b.y||line.level!==b.level||
       line.roads!==g.roadRevision||line.buildings!==g.citizenRevision||line.props!==g.props){
      const d=this.doorOf(b);
      line={x:b.x,y:b.y,level:b.level,roads:g.roadRevision,buildings:g.citizenRevision,props:g.props,
        points:[{x:d.x,y:d.y}],heading:Math.atan2(d.oy,d.ox),
        counter:this.entranceOf(b),
        closed:!this.citizenPoseStaticSafe(d.x,d.y)};
      if(line.closed)line.points.length=0;
      lines.set(b,line);
    }
    while(!line.closed&&line.points.length<=i){
      const prev=line.points[line.points.length-1];
      let next=null;
      for(const delta of [0,1,-1,2,-2,3,-3,4,-4]){
        const angle=line.heading+delta*Math.PI/8,dx=Math.cos(angle)*.49,dy=Math.sin(angle)*.49;
        const x=prev.x+dx,y=prev.y+dy;
        if(line.points.some(q=>Math.hypot(q.x-x,q.y-y)<.43))continue;
        if(!this.citizenPoseStaticSafe(x,y)||!this.citizenPoseStaticSafe(prev.x+dx*.5,prev.y+dy*.5)||
           !this.pedLineClear(prev.x,prev.y,x,y))continue;
        if(typeof SofiaEnvironment!=='undefined'&&!this.walkPropDisc(x,y,.10))continue;
        next={x,y};
        line.heading=angle;
        break;
      }
      if(next)line.points.push(next);
      else line.closed=true;
    }
    return line.points[i]||null;
  }

  queueTail(b) {
    return (b.queue ? b.queue.length : 0);
  }

  // Only shopping errands use the line. An employee going to work at the
  // very same bakery and a resident returning home use their usual entrance.
  citizenShopping(p){
    return p.citizenSlot!==undefined&&p.routineActivity==='errand'&&
      p.dest===p.routineBuilding&&QUEUE_SHOPS.has(p.dest?.type);
  }

  joinShopLine(p){
    const b=p.dest,index=this.queueTail(b);
    if(!this.g.buildings.includes(b)||index>=MAX_QUEUE||!this.queuePoint(b,index)||
       p.queueBuilding||b.queue?.includes(p))return false;
    (b.queue??=[]).push(p);
    p.state='queue';p.qSlot=index;p.queueBuilding=b;p.queueX=b.x;p.queueY=b.y;
    p.prog=Infinity;p.qStuck=0;p.queueElapsed=0;p.path=null;p.accessGoal=null;
    p.timer=p.citizenSlot===undefined?2.6+this.pedRandom()*2.6:
      2.6+Citizens.seed(p.citizenSlot+53)*2.6;
    return true;
  }

  leaveShopLine(p){
    const b=p.queueBuilding||p.dest,i=b?.queue?.indexOf(p)??-1;
    if(i>=0){
      b.queue.splice(i,1);
      for(let k=i;k<b.queue.length;k++){
        const q=b.queue[k];
        q.qSlot=k;q.qStuck=0;q.prog=Infinity;q.path=null;
      }
    }
    p.qSlot=-1;p.queueBuilding=null;p.qStuck=0;p.queueElapsed=0;
  }

  cancelShopLine(p,reason){
    this.leaveShopLine(p);
    if(p.citizenSlot!==undefined)this.deferCitizenTrip(p,reason);
    else this.pedNewWalk(p);
  }

  faceShopCounter(p,b,dt){
    if(p.chatBlend>.1)return;
    const next=p.qSlot>0?this.queuePoint(b,p.qSlot-1):this._shopLines?.get(b)?.counter;
    const x=next?.x??b.x+b.w/2,y=next?.y??b.y+b.h/2;
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    const angle=Math.atan2(p.fy??1,p.fx||0),turn=Math.atan2(y-p.y,x-p.x)-angle;
    const heading=angle+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*6));
    p.fx=Math.cos(heading);p.fy=Math.sin(heading);
  }

  serviceBuildings() {
    const g = this.g;
    return g.buildings.filter(b => b.state !== 'build' &&
      (QUEUE_SHOPS.has(b.type) || DOOR_ONLY.has(b.type)));
  }

  photoSpots() {
    return this.g.buildings.filter(b => b.state !== 'build' &&
      (b.cat === 'landmark' || b.type === 'theater' || b.type === 'stadium' || b.type === 'museum'));
  }

  /* a spot in front of a landmark to stand and photograph from */
  photoPoint(b,side=0) {
    const d = this.doorOf(b);
    const n = Math.hypot(d.ox, d.oy) || 1;
    const x=d.x+d.ox/n*1.1,y=d.y+d.oy/n*1.1;
    if(side){
      const px=x-side*d.oy/n*.19,py=y+side*d.ox/n*.19;
      if(this.walkable(px,py)&&!this.onCarriageway(px,py)&&!this.onTrack(px,py))return {x:px,y:py};
    }
    return {x,y};
  }

  /* Route around actual building footprints. Replan only when the target
     changes or the next waypoint is obstructed, rather than every frame. */
  pedLineClear(x,y,tx,ty){
    const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/.22));
    for(let i=1;i<=n;i++)if(!this.walkable(x+(tx-x)*i/n,y+(ty-y)*i/n))return false;
    return true;
  }
  pedRoute(p,tx,ty,canOccupy=null){
    const legal=(x,y)=>this.walkable(x,y)&&(!canOccupy||canOccupy(x,y));
    const clear=(x,y,tx,ty)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/.22));
      for(let i=1;i<=n;i++)if(!legal(x+(tx-x)*i/n,y+(ty-y)*i/n))return false;
      return true;
    };
    if(clear(p.x,p.y,tx,ty))return [{x:tx,y:ty}];
    const sx=Math.floor(p.x),sy=Math.floor(p.y),gx=Math.floor(tx),gy=Math.floor(ty);
    if(sx<0||sy<0||gx<0||gy<0||sx>=GRID||sy>=GRID||gx>=GRID||gy>=GRID)return [];
    const key=(x,y)=>y*GRID+x,start=key(sx,sy),goal=key(gx,gy);
    const dist=new Map([[start,0]]),prev=new Map(),closed=new Set();
    // Stable min-heap. Equal scores retain the old first-in order so
    // changing the queue does not change preferred streets or crossings.
    const open=[{x:sx,y:sy,k:start,f:0,order:0}];
    let order=0;
    const before=(a,b)=>a.f<b.f||(a.f===b.f&&a.order<b.order);
    const enqueue=node=>{
      let i=open.length;
      while(i>0){
        const parent=(i-1)>>1;
        if(!before(node,open[parent]))break;
        open[i]=open[parent];i=parent;
      }
      open[i]=node;
    };
    const dequeue=()=>{
      const first=open[0],last=open.pop();
      if(open.length){
        let i=0;
        while(2*i+1<open.length){
          let child=2*i+1;
          if(child+1<open.length&&before(open[child+1],open[child]))child++;
          if(!before(open[child],last))break;
          open[i]=open[child];i=child;
        }
        open[i]=last;
      }
      return first;
    };
    let reached=false;
    for(let iter=0;open.length&&iter<1800;iter++){
      const cur=dequeue();if(closed.has(cur.k))continue;
      closed.add(cur.k);
      if(cur.k===goal){reached=true;break;}
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
        const x=cur.x+dx,y=cur.y+dy;
        if(!legal(x+.5,y+.5))continue;
        if(dx&&dy&&(!legal(cur.x+dx+.5,cur.y+.5)||!legal(cur.x+.5,cur.y+dy+.5)))continue;
        const k=key(x,y),g=dist.get(cur.k)+Math.hypot(dx,dy)+(this.onCarriageway(x+.5,y+.5)?.85:0);
        if(g>=(dist.get(k)??Infinity))continue;
        dist.set(k,g);prev.set(k,cur.k);enqueue({x,y,k,f:g+Math.hypot(x-gx,y-gy),order:++order});
      }
    }
    if(!reached)return [];
    const rev=[{x:tx,y:ty}];let k=goal;
    while(k!==start){rev.push({x:k%GRID+.5,y:Math.floor(k/GRID)+.5});k=prev.get(k);}
    const path=rev.reverse(),result=[];let x=p.x,y=p.y;
    for(let i=0;i<path.length;){
      let j=path.length-1;while(j>i&&!clear(x,y,path[j].x,path[j].y))j--;
      const q=path[j];
      if(!clear(x,y,q.x,q.y))return [];
      result.push(q);x=q.x;y=q.y;i=j+1;
    }
    return result;
  }
  crossingCurbGoal(p,tx,ty,maxDistance){
    // An errand may target the carriageway after a map change. Pick a legal
    // reachable point within the existing arrival tolerance; retain the
    // original destination and let ordinary movement/vehicle checks apply.
    let best=null,score=Infinity;
    for(let d=.025;d<=maxDistance+1e-8;d+=.025){
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,x=tx+Math.cos(a)*d,y=ty+Math.sin(a)*d;
        if(this.onCarriageway(x,y)||this.onTrack(x,y)||!this.walkable(x,y)||!this.pedLineClear(p.x,p.y,x,y))continue;
        const q=d+Math.hypot(x-p.x,y-p.y)*.04;
        if(q<score){score=q;best={x,y};}
      }
      if(best)break;
    }
    return best;
  }
  crossingEmergencyGoal(p){
    for(let d=.10;d<=2.000001;d+=.10)for(let i=0;i<32;i++){
      const a=i*Math.PI/16,x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d;
      if(p.clearanceVehicle&&!Drivers.passengerMovingOutward(p,p.x+Math.cos(a)*.01,p.y+Math.sin(a)*.01,p.clearanceVehicle))continue;
      if(this.walkable(x,y)&&!this.onCarriageway(x,y)&&!this.onTrack(x,y)&&this.pedLineClear(p.x,p.y,x,y))return {x,y};
    }
    return null;
  }
  crossingStepIntersects(p,x,y,railProbe=null,clearance=0){
    const a={x:p.x,y:p.y},b={x,y},step=Math.hypot(x-p.x,y-p.y);
    if(step<1e-12)return false;
    const dist=(a,b,c,d)=>{
      const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,den=rx*sy-ry*sx;
      if(den!==0){const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/den,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/den;if(t>=0&&t<=1&&u>=0&&u<=1)return 0;}
      const point=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
      return Math.min(point(a,c,d),point(b,c,d),point(c,a,b),point(d,a,b));
    };
    const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
    for(const s of StreetGeometry.nearby(x0-.6,y0-.6,x1+.6,y1+.6)){
      if(StreetGeometry.motorRoad(s.r)&&dist(a,b,{x:s.a[0],y:s.a[1]},{x:s.b[0],y:s.b[1]})<=s.w/2+clearance+1e-8)return true;
    }
    const links=new Set(),tiles=StreetGeometry.paintedConnections(this.g).tiles;
    for(let ix=Math.max(0,Math.floor(x0));ix<=Math.min(GRID-1,Math.floor(x1));ix++)for(let iy=Math.max(0,Math.floor(y0));iy<=Math.min(GRID-1,Math.floor(y1));iy++){
      if(StreetGeometry.custom(this.g,ix,iy)===1&&StreetGeometry.clip([a.x,a.y],[b.x,b.y],ix-clearance,iy-clearance,ix+1+clearance,iy+1+clearance))return true;
      for(const entry of tiles.get(this.g.idx(ix,iy))||[])links.add(entry.link);
    }
    for(const link of links)if(dist(a,b,{x:link.a[0],y:link.a[1]},{x:link.b[0],y:link.b[1]})<=StreetGeometry.paintedLinkRadius+clearance+1e-8)return true;
    // Distance to a set is 1-Lipschitz. If the nearest rail is farther than
    // the entire step plus its half-width, this step cannot touch any rail.
    const nearest=railProbe&&railProbe.x===a.x&&railProbe.y===a.y?railProbe.near:RailGeometry.nearest(a.x,a.y);
    if(nearest&&nearest.d<=RailGeometry.HALF_BED+clearance+step+1e-8)for(const e of RailGeometry.edges()){
      if(dist(a,b,{x:e.a[0],y:e.a[1]},{x:e.b[0],y:e.b[1]})<=RailGeometry.HALF_BED+clearance+1e-8)return true;
    }
    return false;
  }
  walkCrossingIntersects(x,y,nx,ny,r=WorldScale.walkingRadius){
    return this.crossingStepIntersects({x,y},nx,ny,null,r);
  }
  walkCrossingPlan(x,y,dx,dy,r=WorldScale.walkingRadius,maxDistance=3.2,canOccupy=null,exterior=null){
    if(![x,y,dx,dy,r,maxDistance].every(Number.isFinite)||r<=0||maxDistance<=0)return null;
    const length=Math.hypot(dx,dy);if(length<1e-8)return null;dx/=length;dy/=length;
    const hazard=(a,b)=>this.onCarriageway(a,b)||this.onTrack(a,b)||
      !!(exterior&&exterior.onRoad(a,b,0));
    if(hazard(x,y))return null;
    const step=.025,clearance=Math.max(.20,r*2+.05),limit=Math.min(4,Math.max(.25,maxDistance));
    let entered=false,clear=0,target=null;
    for(let d=step;d<=limit+1e-8;d+=step){
      const px=x+dx*d,py=y+dy*d,onHazard=hazard(px,py);
      if(!entered){if(onHazard)entered=true;}
      else if(onHazard)clear=0;
      else if((clear+=step)>=clearance){target={x:px,y:py};break;}
    }
    if(!entered||!target)return null;
    const occupy=canOccupy||((px,py)=>this.walkableDisc(px,py,r)&&this.walkPropDisc(px,py,r));
    const count=Math.ceil(Math.hypot(target.x-x,target.y-y)/.025);
    for(let i=0;i<=count;i++){
      const t=count?i/count:1,px=x+(target.x-x)*t,py=y+(target.y-y)*t;
      if(!occupy(px,py))return null;
    }
    const points=[{x,y},target],movement={radius:Math.max(.14,r+.06),points,segments:[[points[0],points[1]]]};
    return {x,y,dx,dy,target,distance:Math.hypot(target.x-x,target.y-y),movement,revision:this.g?.roadRevision};
  }
  crossingMovement(p,tx,ty){
    // Build an immutable route slice only when entering a road, using the
    // same indexed continuous and painted carriageway query as motion.
    const remaining=p.path?.length?p.path:[{x:tx,y:ty}];
    const key=remaining.map(v=>v.x+','+v.y).join(';'),rev=this.g.roadRevision;
    // Recovery can start less than one sample inside the road. Include
    // the starting pose so an immediate step to the kerb still reserves it.
    const cached=p.crossingCache;
    const reusable=cached&&cached.key===key&&cached.rev===rev&&Math.hypot(p.x-cached.x,p.y-cached.y)<.025;
    if(reusable&&p.x===cached.x&&p.y===cached.y)return cached.movement;
    const enteredAtStart=this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y);
    if(reusable&&cached.enteredAtStart===enteredAtStart)return cached.movement;
    const path=[{x:p.x,y:p.y},...remaining];
    const remember=movement=>(p.crossingCache={key,rev,enteredAtStart,x:p.x,y:p.y,movement},movement);
    const points=enteredAtStart?[path[0]]:[];let entered=enteredAtStart,previous=path[0];
    const add=q=>{
      const n=points.length;
      if(n>1){const a=points[n-2],b=points[n-1],ux=b.x-a.x,uy=b.y-a.y,vx=q.x-b.x,vy=q.y-b.y;
        if(Math.abs(ux*vy-uy*vx)<1e-8&&ux*vx+uy*vy>=0){points[n-1]=q;return;}}
      points.push(q);
    };
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],len=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.max(1,Math.ceil(len/.025));
      for(let j=1;j<=steps;j++){
        const t=j/steps,q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},road=this.onCarriageway(q.x,q.y)||this.onTrack(q.x,q.y);
        if(!entered&&road){entered=true;add(previous);add(q);}
        else if(entered){add(q);if(!road)return remember({radius:.14,points,segments:points.slice(1).map((v,k)=>[points[k],v])});}
        previous=q;
      }
    }
    return remember(null);
  }
  moveTo(p,tx,ty,dt,tol) {
    if(p.boardingVehicle&&!this.boardingOpen(p.boardingVehicle)){
      this.cancelBoarding(p);tx=p.tx;ty=p.ty;
    }
    if(p.accessGoal&&(Math.hypot(p.accessGoal.tx-tx,p.accessGoal.ty-ty)>1e-6||p.accessGoal.rev!==this.g.roadRevision||this.onCarriageway(p.accessGoal.x,p.accessGoal.y)||this.onTrack(p.accessGoal.x,p.accessGoal.y)||!this.walkable(p.accessGoal.x,p.accessGoal.y))){p.accessGoal=null;p.path=null;}
    if(!p.crossingJunction&&!p.boarding&&(this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y))){
      const exit=this.crossingEmergencyGoal(p),movement=exit?this.crossingMovement({...p,path:[exit]},exit.x,exit.y):null;
      const point={x:p.x,y:p.y};
      Drivers.recoverPedestrianCrossing(p,movement||{radius:.14,points:[point,point],segments:[[point,point]]});
      p.emergencyExit=movement?exit:null;p.emergencyStationary=!movement;p.emergencyRetry=.7;
      if(movement){p.path=[exit];p.pathTX=tx;p.pathTY=ty;}
    }
    if(p.emergencyStationary&&p.crossingEmergencyId){
      p.emergencyRetry=(p.emergencyRetry||0)-dt;
      if(p.emergencyRetry<=0){
        p.emergencyRetry=.7;const exit=this.crossingEmergencyGoal(p),point={x:p.x,y:p.y};
        const movement=exit?(this.crossingMovement({...p,path:[exit]},exit.x,exit.y)||(p.clearanceVehicle&&!this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)?{radius:.14,points:[point,exit],segments:[[point,exit]]}:null)):null;
        if(movement){Drivers.recoverPedestrianCrossing(p,movement);p.emergencyStationary=false;p.emergencyExit=exit;p.path=[exit];p.pathTX=tx;p.pathTY=ty;}
      }
      if(p.emergencyStationary){Drivers.updatePedestrianCrossing(p,true);p.vx=p.vy=0;p.waitFor='traffic';return Math.max(.30,Math.hypot(tx-p.x,ty-p.y));}
    }
    const goal=p.emergencyExit||p.accessGoal||{x:tx,y:ty};
    const targetDist=Math.hypot(tx-p.x,ty-p.y),goalDist=Math.hypot(goal.x-p.x,goal.y-p.y);
    // Always report physical distance to the original target: queue and bus
    // boarding transitions have their own distinct arrival tolerances.
    const finalDist=p.crossingMovement?Math.max(.30,targetDist):targetDist;
    const arrival=p.state==='queue'?.14:p.boarding?.10:.28;
    const proxyOffset=p.accessGoal?Math.hypot(goal.x-tx,goal.y-ty):0;
    const goalTolerance=p.accessGoal?Math.min(tol||.1,Math.max(.005,arrival-proxyOffset-.005)):(tol||.1);
    if(!p.crossingMovement&&goalDist<goalTolerance&&this.pedLineClear(p.x,p.y,goal.x,goal.y)){p.vx=p.vy=0;return finalDist;}
    p.replan=Math.max(0,(p.replan||0)-dt);
    const changed=p.pathTX===undefined||Math.hypot(tx-p.pathTX,ty-p.pathTY)>.15;
    if(changed||!p.path||(!p.path.length&&p.replan<=0)){
      p.path=this.pedRoute(p,goal.x,goal.y);p.pathTX=tx;p.pathTY=ty;p.replan=.7;
    }
    while(p.path.length>1&&Math.hypot(p.path[0].x-p.x,p.path[0].y-p.y)<.13)p.path.shift();
    let q=p.path[0]||{x:tx,y:ty};
    // While crossing, keep following the reserved route even if a replan or
    // crowd steering proposes a different destination.
    if(p.crossingMovement?.segments?.length){
      const segments=p.crossingMovement.segments;
      let i=Math.min(p.crossingSegment||0,segments.length-1);
      while(i<segments.length-1){const [a,b]=segments[i],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
        if(!l||((p.x-a.x)*dx+(p.y-a.y)*dy)/l>=.98)i++;else break;}
      p.crossingSegment=i;q=segments[i][1];
    }
    let dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
    if(d<1e-5){
      if(p.crossingJunction)Drivers.updatePedestrianCrossing(p,this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y));
      return finalDist;
    }
    dx/=d;dy/=d;
    const onRoad=this.onCarriageway(p.x,p.y);
    const inRoad=onRoad||this.onTrack(p.x,p.y);
    const railProbe=this._railProbe;
    Drivers.updatePedestrianCrossing(p,inRoad);
    let speed=p.sp*(inRoad?1.18:1);
    const crowd=this.nearPeds(p.x+dx*.22,p.y+dy*.22,.38,p);
    let steer=0;
    for(const other of crowd){
      const ox=other.x-p.x,oy=other.y-p.y,side=-dy*ox+dx*oy;
      if(ox*dx+oy*dy>-.05){steer+=Math.abs(side)<.05?1:(side>0?-1:1);speed*=.76;}
    }
    steer=Math.max(-.7,Math.min(.7,steer*.38));
    const ux=dx-dy*steer,uy=dy+dx*steer,l=Math.hypot(ux,uy)||1;
    const alpha=1-Math.exp(-dt*6);
    p.vx=(p.vx||0)+(ux/l*speed-(p.vx||0))*alpha;
    p.vy=(p.vy||0)+(uy/l*speed-(p.vy||0))*alpha;
    const step=Math.min(d,Math.hypot(p.vx,p.vy)*dt),v=Math.hypot(p.vx,p.vy)||1;
    let nx=p.x+p.vx/v*step,ny=p.y+p.vy/v*step;
    if(!this.walkable(nx,ny)){
      if(this.walkable(nx,p.y))ny=p.y;
      else if(this.walkable(p.x,ny))nx=p.x;
      else {nx=p.x;ny=p.y;p.path=null;}
    }
    const inEnvelope=(movement,x,y)=>movement?.segments?.some(([a,b])=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l)):0;return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)<=.04;});
    if((inRoad||p.boardingVehicle||p.clearanceVehicle)&&p.crossingMovement&&!inEnvelope(p.crossingMovement,nx,ny)){
      // Lateral avoidance can otherwise pin an actor against the edge of
      // the reservation forever. Try the reserved direction with the same
      // obstacle and vehicle checks used by ordinary movement.
      const rx=p.x+dx*step,ry=p.y+dy*step;
      if(this.walkable(rx,ry)&&inEnvelope(p.crossingMovement,rx,ry)){nx=rx;ny=ry;p.vx=dx*speed;p.vy=dy*speed;}
      else {nx=p.x;ny=p.y;}
    }
    const nextRoad=this.onCarriageway(nx,ny),nextTrack=this.onTrack(nx,ny);
    const swept=!inRoad&&!nextRoad&&!nextTrack&&this.crossingStepIntersects(p,nx,ny,railProbe);
    const entering=!inRoad&&(nextRoad||nextTrack||swept);
    const enteringBlocked=entering&&!p.boardingVehicle&&this.vehicleNear(nx,ny,(p.wait||0)>2?.8:1.3);
    const usesCrossing=!p.boarding;
    let movement=usesCrossing&&entering?this.crossingMovement(p,goal.x,goal.y):null;
    // A tangent or narrow clipped fragment can begin and end between route
    // samples. Reserve the actual step, even if a separate crossing farther
    // along the same route has already been found by the sampler.
    if(usesCrossing&&swept){
      const a={x:p.x,y:p.y},b={x:nx,y:ny};movement={radius:.14,points:[a,b],segments:[[a,b]]};
    }
    if(usesCrossing&&entering&&!movement&&!p.accessGoal&&(this.onCarriageway(tx,ty)||this.onTrack(tx,ty))){
      const safe=this.crossingCurbGoal(p,tx,ty,p.state==='queue'?.10:p.boarding?.075:.25);
      if(safe){
        p.accessGoal={...safe,tx,ty,rev:this.g.roadRevision};p.path=[safe];p.pathTX=tx;p.pathTY=ty;p.crossingCache=null;
        p.vx=p.vy=0;p.waitFor='traffic';return Math.max(.30,finalDist);
      }
    }
    const clearing=p.clearanceVehicle&&Drivers.passengerMovingOutward(p,nx,ny,p.clearanceVehicle);
    const crowdBlocked=usesCrossing&&!p.clearanceVehicle&&!this.pedestrianStepOpen(p,nx,ny);
    const blocked=crowdBlocked||(p.boardingVehicle?!Drivers.pedestrianRecoveryStepClear(p,nx,ny,this,p.boardingVehicle):p.clearanceVehicle?!clearing||!Drivers.pedestrianRecoveryStepClear(p,nx,ny,this,p.clearanceVehicle):this.vehicleAt(nx,ny))||enteringBlocked||
      (usesCrossing&&!p.clearanceVehicle&&(inRoad||entering||p.crossingEmergencyId)&&!Drivers.pedestrianRecoveryStepClear(p,nx,ny,this))||
      (usesCrossing&&entering&&(!movement||!inEnvelope(movement,nx,ny)||!Drivers.reservePedestrianCrossing(p,nx,ny,movement,this)));
    if((usesCrossing||p.boardingVehicle)&&blocked){
      p.vx*=Math.exp(-dt*12);p.vy*=Math.exp(-dt*12);
      p.waitFor=crowdBlocked&&!inRoad&&!entering&&!p.crossingJunction?'crowd':'traffic';p.wait=(p.wait||0)+dt;
      return finalDist;
    }
    const mx=nx-p.x,my=ny-p.y,moved=Math.hypot(mx,my);
    if(moved>1e-6){
      const a=Math.atan2(p.fy??1,p.fx||0),b=Math.atan2(my,mx);
      const turn=a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*(1-Math.exp(-dt*10));
      p.fx=Math.cos(turn);p.fy=Math.sin(turn);
      // Keep both wrapped phases continuous through changes of outfit or LOD.
      p.coatPhase=((p.coatPhase??p.ph)+WorldScale.pedestrianWalkPhase(moved,p.hgt||1,true))%(Math.PI*2);
      p.x=nx;p.y=ny;p.ph=(p.ph+WorldScale.pedestrianWalkPhase(moved,p.hgt||1))%(Math.PI*2);
      if(p.clearanceVehicle){const bus=p.clearanceVehicle,bp=Drivers.passengerPose(bus);if(!VehicleGeometry.intersectsDisc(bus.kind,p.x,p.y,.1,bp.x,bp.y,bp.ang))p.clearanceVehicle=null;}
      if((inRoad||swept)&&!nextRoad&&!nextTrack)Drivers.updatePedestrianCrossing(p,false);
      if(p.crossingEmergencyId&&!nextRoad&&!nextTrack&&!p.clearanceVehicle&&!p.boardingVehicle)Drivers.updatePedestrianCrossing(p,false);
      p.wait=0;p.waitFor='';
    }else p.waitFor='';
    if(p.off>0)p.off=Math.max(0,p.off-dt);
    return finalDist;
  }

  /* a pavement tile is walked down its middle; the kerb is the tile edge */
  walkPoint(t) {
    const x=t.x+.5,y=t.y+.5,f=StreetGeometry.frontage(x,y);
    if(f){
      const s=f.segment,at=Math.max(0,Math.min(s.len,(x-s.a[0])*s.dx+(y-s.a[1])*s.dy));
      const a=s.a[0]+s.dx*at,b=s.a[1]+s.dy*at,side=((x-a)*-s.dy+(y-b)*s.dx)<0?-1:1;
      for(const o of [.055,.10,.17,.24]){
        const px=a-s.dy*side*(s.w/2+o),py=b+s.dx*side*(s.w/2+o);
        if(this.walkable(px,py)&&!this.onCarriageway(px,py)&&!this.onTrack(px,py))return {x:px,y:py};
      }
    }
    return {x,y};
  }

  /* the rails are as dangerous as the lanes: read the real rail grid */
  onTrack(x, y) {
    const q=RailGeometry.nearest(x,y);
    this._railProbe={x,y,near:q};
    return !!q&&q.d<RailGeometry.HALF_BED;
  }

  /* a nudge back onto the pavement, used when someone ends up in the road */
  clearOfRoad(p,dt=.016) {
    if(!this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y))return;
    this.moveTo(p,p.x,p.y,dt,.01);
  }

  onCarriageway(x,y){
    const ix=Math.floor(x),iy=Math.floor(y);
    if(ix<0||iy<0||ix>=GRID||iy>=GRID)return false;
    return StreetGeometry.carriageway(x,y)||StreetGeometry.paintedCarriageway(this.g,x,y);
  }

  pedNewWalk(p) {
    p.state = 'walk'; p.dest = null; p.qSlot = -1; p.timer = 0; p.photo = 0;
    p.prog=Infinity;p.stuck=0;p.qStuck=0;p.path=null;p.replan=0;p.wait=0;p.waitFor='';
    if(p.visitor){
      const visit=Citizens.nextVisit(this.g,p.visitor,this.photoSpots(),
        this.serviceBuildings().filter(b=>!b.queue||b.queue.length<MAX_QUEUE));
      p.photoSpot=false;
      if(visit){
        const b=visit.building;
        const point=visit.point||(visit.leg==='photo'?this.photoPoint(b,p.visitor.side):
          QUEUE_SHOPS.has(b.type)?this.queuePoint(b,this.queueTail(b)):this.doorOf(b));
        if(point&&this.walkable(point.x,point.y)&&!this.onCarriageway(point.x,point.y)&&!this.onTrack(point.x,point.y)){
          p.dest=b||null;p.photoSpot=visit.leg==='photo';p.tx=point.x;p.ty=point.y;
          // A visitor with a real destination can choose the same scheduled
          // journey as a resident. A passing walker never acquires a seat.
          if(b&&!p.crossingJunction&&!p.clearanceVehicle&&Math.hypot(p.x-point.x,p.y-point.y)>3){
            const plan=this.planCitizenTransit(p);
            if(plan){
              p.transitPlan=plan;p.transitLeg='to-stop';
              p.tx=plan.boardAccess.x;p.ty=plan.boardAccess.y;
            }
          }
          return;
        }
      }
      // Between scheduled visits stay on the ordinary pedestrian network.
      const point=this.walkPoint(this.randomWalkTile());
      p.tx=point.x;p.ty=point.y;
      return;
    }
    if (p.tourist && this.pedRandom() < .6) {
      const spots = this.photoSpots();
      if (spots.length) {
        const b = spots[(this.pedRandom() * spots.length) | 0];
        const pt = this.photoPoint(b);
        p.dest = b; p.photoSpot = true; p.tx = pt.x; p.ty = pt.y;
        return;
      }
    }
    if (this.pedRandom() < .45) {
      const shops = this.serviceBuildings().filter(b => !b.queue || b.queue.length < MAX_QUEUE);
      if (shops.length) {
        /* most people go to the shop on their own corner */
        shops.sort((a, c) => Math.hypot(a.x + a.w / 2 - p.x, a.y + a.h / 2 - p.y) -
                             Math.hypot(c.x + c.w / 2 - p.x, c.y + c.h / 2 - p.y));
        const b = this.pedRandom() < .62 ? shops[0] : shops[(this.pedRandom() * shops.length) | 0];
        const spot = QUEUE_SHOPS.has(b.type) ? this.queuePoint(b, this.queueTail(b)) : this.doorOf(b);
        if(spot){
          p.dest = b; p.photoSpot = false;
          p.tx = spot.x; p.ty = spot.y;
          return;
        }
      }
    }
    const t = this.randomWalkTile();
    const wp = this.walkPoint(t);
    p.photoSpot = false;
    p.tx = wp.x; p.ty = wp.y;
  }

  beginBoarding(p,x,y,bus){
    if(!bus||p.stationTrip||p.crossingJunction||p.boarding||p.transitLeg!=='waiting'||
       !Drivers.boardingIntentMatches(bus,p,Drivers.passengerStop(bus)))return false;
    if(bus.kind==='tram'){
      if(!this.boardingOpen(bus)||!this.pedLineClear(p.x,p.y,x,y))return false;
      const pose=Drivers.passengerPose(bus),dx=Math.cos(pose.ang),dy=Math.sin(pose.ang);
      const across=(a,b)=>(b-pose.y)*dx-(a-pose.x)*dy;
      if(across(p.x,p.y)*Math.sign(across(x,y))<VehicleGeometry.size('tram').w+.08)return false;
    }else if(bus.r.pts&&Drivers.placeBus(bus).underground)return false;
    const path=this.pedRoute(p,x,y);if(!path.length)return false;
    const points=[{x:p.x,y:p.y},...path],movement={radius:.14,points,segments:points.slice(1).map((q,i)=>[points[i],q])};
    if(!Drivers.reservePassengerPath(p,movement,bus,this))return false;
    p.boardingVehicle=bus;
    this.setBoardingTarget(p,x,y);
    return true;
  }

  setBoardingTarget(p,x,y){
    p.boardingTarget=p.transitPlan?{tx:p.transitPlan.errandTarget.x,ty:p.transitPlan.errandTarget.y,destId:p.transitPlan.errandTarget.destId}:{tx:p.tx,ty:p.ty};p.accessGoal=null;p.crossingCache=null;
    p.boarding=true;p.boardT=0;p.tx=x;p.ty=y;
    if(p.transitPlan)p.transitLeg='boarding';
    p.path=null;p.replan=0;
  }

  completeBoarding(p){
    const bus=p?.boardingVehicle;
    if(!p?.boarding)return false;
    if(!Drivers.boardingAuthorized(bus,p)||!this.boardingOpen(bus)){
      this.cancelBoarding(p);return false;
    }
    if(!(Math.hypot(p.tx-p.x,p.ty-p.y)<.1))return false;
    bus.passengers??=[];
    if(!bus.passengers.includes(p))bus.passengers.push(p);
    p.stationTrip=null;p.inTransit=true;p.state='transit';p.boarding=false;p.boardingVehicle=null;p.transitLeg='riding';p.gone=true;
    Drivers.updatePedestrianCrossing(p,false);
    return true;
  }

  cancelBoarding(p){
    if(!p.boarding)return;
    p.boarding=false;p.boardT=0;
    if(p.stationTrip){
      p.boardingVehicle=null;this.startPassage(p,p.stationTrip.passage,true);return;
    }
    const bus=p.boardingVehicle;
    if(bus){const bp=Drivers.passengerPose(bus);if(VehicleGeometry.intersectsDisc(bus.kind,p.x,p.y,.1,bp.x,bp.y,bp.ang))p.clearanceVehicle=bus;}
    p.boardingVehicle=null;
    if(p.crossingEmergencyId){
      if(this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y)||p.clearanceVehicle){
        const exit=this.crossingEmergencyGoal(p),point={x:p.x,y:p.y};
        const movement=exit?(this.crossingMovement({...p,path:[exit]},exit.x,exit.y)||(!this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)?{radius:.14,points:[point,exit],segments:[[point,exit]]}:null)):null;
        Drivers.recoverPedestrianCrossing(p,movement||{radius:.14,points:[point,point],segments:[[point,point]]});
        p.emergencyExit=movement?exit:null;p.emergencyStationary=!movement;p.emergencyRetry=.7;
      }else Drivers.updatePedestrianCrossing(p,false);
    }
    if(p.boardingTarget){
      p.tx=p.boardingTarget.tx;p.ty=p.boardingTarget.ty;
      p.boardingTarget=null;
    }
    if(p.transitPlan){p.transitPlan=null;p.transitLeg=null;p.transitWaitElapsed=0;p.state='walk';}
    p.path=null;p.replan=0;
  }

  pedArrive(p) {
    const b = p.dest;
    if (!b) { this.pedNewWalk(p); return; }
    if (p.photoSpot) {
      if(p.visitor&&(this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y)||p.crossingJunction)){
        this.pedNewWalk(p);return;
      }
      p.state = 'photo'; p.timer = 2.2 + this.pedRandom() * 2.4; p.photo = p.timer;
      this.flashes.push({ x: p.x, y: p.y, t: 0, delay: .6 + this.pedRandom() * 1.2 });
      return;
    }
    if (QUEUE_SHOPS.has(b.type)) {
      if(!this.joinShopLine(p))this.pedNewWalk(p);
      return;
    }
    /* a building with no window: in you go */
    this.enterDoor(p,b);
    p.state = 'inside'; p.timer = 2.5 + this.pedRandom() * 3.5;
    const d = this.doorOf(b);
    p.x = d.x; p.y = d.y;
  }

  pedServed(p) {
    const b = p.dest;
    this.leaveShopLine(p);
    if(p.citizenSlot!==undefined){this.enterCitizenDestination(p);return;}
    if(b)this.enterDoor(p,b);
    p.state = 'inside';
    p.timer = 2.4 + this.pedRandom() * 3.2;
    p.vx=p.vy=0;
  }

  enterCitizenDestination(p){
    this.enterDoor(p,p.dest);
    Citizens.recordEntry(this.g,p);
    p.state='inside';p.routineAtKey=p.routinePhase;p.routineTripElapsed=0;p.vx=p.vy=0;
  }

  citizenPoseSafe(p,x=p.x,y=p.y){
    if(p.stationTrip)return false;
    if(p.state==='inside')return true;
    return this.citizenPoseStaticSafe(x,y)&&!this.citizenPoseVehicleBlocked(x,y)&&!this.citizenPoseCrowdBlocked(p,x,y);
  }

  citizenPoseStaticSafe(x,y){
    return this.walkableDisc(x,y,.10)&&!this.onCarriageway(x,y)&&!this.onTrack(x,y);
  }

  citizenPoseVehicleBlocked(x,y){return this.vehicleAt(x,y,.14);}

  citizenPoseCrowdBlocked(p,x,y){
    for(const q of this.peds)if(q!==p&&q.state!=='inside'&&q.state!=='dormant'&&!q.gone&&Math.hypot(q.x-x,q.y-y)<.30)return true;
    return false;
  }

  citizenDoorConnected(p,x,y,door){
    if(!door||!this.walkable(door.x,door.y))return false;
    const distance=Math.hypot(x-door.x,y-door.y);
    if(distance<.28)return this.pedLineClear(x,y,door.x,door.y);
    return this.pedRoute({...p,x,y,path:null},door.x,door.y).length>0;
  }

  findCitizenPoseForTarget(p,target,originX=p.x,originY=p.y){
    const door=target&&this.doorOf(target),hasTarget=!!door;
    const safe=(x,y)=>this.citizenPoseSafe(p,x,y)&&(!hasTarget||this.citizenDoorConnected(p,x,y,door));
    if(Number.isFinite(originX)&&Number.isFinite(originY)&&safe(originX,originY))return {x:originX,y:originY};
    const ox=Math.floor(Number.isFinite(originX)?originX:48),oy=Math.floor(Number.isFinite(originY)?originY:48);let tried=0;
    for(let r=0;r<GRID&&tried<32;r++)for(let dy=-r;dy<=r&&tried<32;dy++)for(let dx=-r;dx<=r&&tried<32;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
      const x=ox+dx+.5,y=oy+dy+.5;
      if(x<.1||y<.1||x>=GRID-.1||y>=GRID-.1||!this.citizenPoseSafe(p,x,y))continue;
      tried++;
      if(!hasTarget||this.citizenDoorConnected(p,x,y,door))return {x,y};
    }
    return null;
  }

  findCitizenReactivationPose(p){
    const plan=Citizens.plan(this.g,p.citizenSlot);if(!plan?.target)return null;
    return this.findCitizenPoseForTarget(p,plan.target,p.x,p.y);
  }

  resolveCitizenRestores(){
    if(typeof Citizens==='undefined')return;
    const wanted=Citizens.desiredCount(this.g.pop),now=Number.isFinite(this.g.vt)?this.g.vt:0;
    for(const p of this.peds){
      const pending=p.citizenRestorePending;if(!pending)continue;
      if(pending.retryAt&&now<pending.retryAt&&pending.citizenRevision===this.g.citizenRevision&&pending.roadRevision===this.g.roadRevision)continue;
      const [slot,activity,phase,targetKey,state]=pending.record,eligible=slot<wanted;
      const retiring=!eligible&&pending.lifecycle!=='dormant';
      const savedTarget=this.g.buildings.find(b=>b.state!=='build'&&Citizens.key(b)===targetKey)||null;
      const assignment=eligible?Citizens.plan(this.g,slot):null;
      const target=retiring?savedTarget:assignment?.target||null;
      const x=Number.isFinite(pending.x)?pending.x:null,y=Number.isFinite(pending.y)?pending.y:null;
      const dynamicBlocked=x!==null&&y!==null&&this.citizenPoseStaticSafe(x,y)&&
        (this.citizenPoseVehicleBlocked(x,y)||this.citizenPoseCrowdBlocked(p,x,y));
      // A first save while crossing can precede any safe surface capture.
      // Search near the assigned entrance or spawn, using the same clearance,
      // crowd and route checks as a known pose. Keep dynamic blockers pending.
      const fallback=x===null||y===null?(target?this.doorOf(target):p):null;
      const pose=dynamicBlocked?null:this.findCitizenPoseForTarget(p,target,x??fallback.x,y??fallback.y);
      if(!pose){
        pending.retryAt=now+1;pending.citizenRevision=this.g.citizenRevision;pending.roadRevision=this.g.roadRevision;
        continue;
      }
      p.x=pose.x;p.y=pose.y;p.citizenRestorePending=null;p.routineTime=null;p.routineTripElapsed=0;p.path=null;p.vx=p.vy=0;
      if(retiring){
        p.citizenLifecycle='retiring';p.routineActivity=activity;p.routinePhase=phase;
        if(target&&state===0){const door=this.doorOf(target);p.routineBuilding=target;p.routineBuildingKey=Citizens.key(target);p.dest=target;p.tx=door.x;p.ty=door.y;p.state='walk';}
        else{p.routineBuilding=null;p.routineBuildingKey=null;p.dest=null;p.state='routineWait';}
      }else{
        p.citizenLifecycle='active';
        if(target&&assignment?.targetKey===targetKey&&state===0){const door=this.doorOf(target);p.routineActivity=assignment.activity;p.routinePhase=assignment.key;p.routineBuilding=target;p.routineBuildingKey=assignment.targetKey;p.dest=target;p.tx=door.x;p.ty=door.y;p.state='walk';}
        else if(target&&assignment?.targetKey===targetKey&&state===1&&Math.hypot(p.x-this.doorOf(target).x,p.y-this.doorOf(target).y)<.28){p.routineActivity=assignment.activity;p.routinePhase=assignment.key;p.routineBuilding=target;p.routineBuildingKey=assignment.targetKey;p.routineAtKey=assignment.key;p.dest=target;p.state='inside';p.routineTime=this.g.t;}
        else{p.routineActivity=assignment?.activity||activity;p.routinePhase=assignment?.key||phase;p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.dest=null;p.state='routineWait';}
      }
      Citizens.capture(this.g,p,this.citizenPoseSafe(p));
    }
  }

  // Allocate the same departure budget regardless of camera or quality.
  // Pending departures retain destination capacity but own no transit seat.
  // Crossing recovery, boarding and passengers leaving vehicles never queue.
  beginCitizenRoutes(){
    this.citizenRouteBudget=2;
    if(!this.citizenRoutes)this.citizenRoutes=new Map();
    for(const [slot,p] of this.citizenRoutes){
      this.citizenRoutes.delete(slot);
      p.routePending=false;
      if(p.waitFor==='route')p.waitFor='';
      if(p.gone||p.inTransit||p.boarding||p.stationTrip||p.crossingJunction||
         p.state!=='walk'||p.citizenLifecycle!=='active'||!this.peds.includes(p)||
         !this.citizenDestinationValid(p))continue;
      this.startCitizenRoute(p);
      if(!this.citizenRouteBudget)break;
    }
  }

  requestCitizenRoute(p){
    if(this.citizenRouteBudget===0&&!p.crossingEmergencyId&&!p.clearanceVehicle&&
       !this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)){
      this.citizenRoutes.set(p.citizenSlot,p);
      p.routePending=true;
      p.waitFor='route';
      p.vx=p.vy=0;
      return;
    }
    this.startCitizenRoute(p);
  }

  // Only ordinary resident departures share static walking paths. Keep
  // reserved approaches, station stairs and first-person access policies
  // separate. Traffic and crossing claims are still checked on every step.
  citizenWalkPath(p,tx,ty){
    const g=this.g;
    let cache=this._citizenPaths;
    if(!cache||cache.game!==g||cache.roads!==g.roadRevision||cache.buildings!==g.citizenRevision){
      cache=this._citizenPaths={game:g,roads:g.roadRevision,buildings:g.citizenRevision,paths:new Map()};
    }
    const key=[Math.floor(p.x*4),Math.floor(p.y*4),tx,ty].join('/');
    const path=cache.paths.get(key);
    if(path&&this.pedLineClear(p.x,p.y,path[0].x,path[0].y)){
      cache.paths.delete(key);
      cache.paths.set(key,path);
      return path.map(q=>({...q}));
    }
    const fresh=this.pedRoute(p,tx,ty);
    if(fresh.length&&fresh.length<=96){
      cache.paths.set(key,fresh.map(q=>({...q})));
      if(cache.paths.size>128)cache.paths.delete(cache.paths.keys().next().value);
    }
    return fresh;
  }

  startCitizenRoute(p){
    if(this.citizenRouteBudget>0)this.citizenRouteBudget--;
    if(p.waitFor==='route')p.waitFor='';
    const door=this.doorOf(p.dest);
    p.tx=door.x;p.ty=door.y;
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    if(!this.walkable(door.x,door.y)){
      this.deferCitizenTrip(p,'blocked-door');
      return;
    }
    const direct=this.citizenWalkPath(p,p.tx,p.ty);
    if(!direct.length&&!p.crossingEmergencyId&&!p.clearanceVehicle&&
       !this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)){
      this.deferCitizenTrip(p,'unreachable');
      return;
    }
    p.routineRoadRevision=this.g.roadRevision;p.routineRevision=this.g.citizenRevision;
    p.transitPlan=this.planCitizenTransit(p,direct);
    if(p.transitPlan){
      p.transitLeg='to-stop';
      p.tx=p.transitPlan.boardAccess.x;p.ty=p.transitPlan.boardAccess.y;
    }else if(direct.length){
      p.path=direct;p.pathTX=p.tx;p.pathTY=p.ty;
    }
  }

  deferCitizenTrip(p,reason){
    const g=this.g,schedule=Citizens.period(g.t,p.citizenSlot);
    this.releaseCitizenTrip(p);
    p.routineSkipReason=reason;p.routineSkipTargetKey=p.routineBuildingKey;
    p.routineSkipPhase=schedule.key;p.routineSkipRevision=g.citizenRevision;p.routineSkipRoadRevision=g.roadRevision;
    p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.routineDeferred=false;
    p.dest=null;p.vx=p.vy=0;p.state='routineWait';
    p.routineActivity=schedule.activity;p.routinePhase=schedule.key;p.routineTime=g.t;
    p.routineWeather=g.weather||'clear';p.routineCount=g.buildings.length;p.routineRevision=g.citizenRevision;
    p.routineRoadRevision=g.roadRevision;p.routineLockRevision=g.citizenLockRevision;
  }

  releaseCitizenTrip(p){
    if(p.routePending){
      this.citizenRoutes?.delete(p.citizenSlot);
      p.routePending=false;
      if(p.waitFor==='route')p.waitFor='';
    }
    p.transitPlan=null;p.transitLeg=null;p.transitWaitElapsed=0;
    p.path=null;p.replan=0;p.prog=Infinity;p.stuck=0;p.routineTripElapsed=0;
    p.accessGoal=null;p.crossingCache=null;
  }

  resumeCitizenWalk(p){
    const target=p.transitPlan.errandTarget;
    this.releaseCitizenTrip(p);
    p.state='walk';p.tx=target.x;p.ty=target.y;
  }

  // A station exit must use the actual stairs even after a destination
  // disappears. A surface walker can release the seat immediately.
  citizenDestinationValid(p){
    if(p.citizenSlot===undefined)return !p.dest||p.dest.state!=='build'&&this.g.buildings.includes(p.dest);
    const b=p.routineBuilding;
    return !!b&&p.dest===b&&b.state!=='build'&&Citizens.key(b)===p.routineBuildingKey&&
      this.g.buildings.includes(b);
  }

  checkCitizenDestination(p){
    if(!p.transitPlan||p.boarding||p.inTransit)return;
    if(this.citizenDestinationValid(p))return;
    p.transitPlan.cancelled=true;
    p.routineTime=null;
    if(p.stationTrip)return;
    this.releaseCitizenTrip(p);
    p.routineBuilding=null;p.routineBuildingKey=null;p.dest=null;
    p.state=p.citizenSlot===undefined?'walk':'routineWait';p.tx=p.x;p.ty=p.y;
  }

  syncCitizenRoutine(p){
    if(typeof Citizens==='undefined'||p.citizenSlot===undefined||p.citizenLifecycle==='dormant'||p.citizenRestorePending||p.boarding||p.off>0||p.crossingJunction||p.state==='queue')return false;
    const g=this.g,b=p.routineBuilding,weather=typeof g.weather==='string'?g.weather:'clear';
    const activeTrip=p.state==='walk'&&b&&g.buildings.includes(b)&&b.state!=='build'&&Citizens.key(b)===p.routineBuildingKey&&p.dest===b;
    if(activeTrip&&(p.routineTripElapsed||0)>=Citizens.MAX_TRIP_SECONDS&&!p.crossingEmergencyId&&!this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)){
      this.deferCitizenTrip(p,'timeout');return true;
    }
    const sameTurn=p.routineTime===g.t&&p.routineRevision===g.citizenRevision&&p.routineRoadRevision===g.roadRevision&&p.routineLockRevision===g.citizenLockRevision&&p.routineCount===g.buildings.length;
    if(sameTurn&&p.routineWeather!==weather&&p.state==='inside'&&p.routineAtKey===Citizens.period(g.t,p.citizenSlot).key){p.routineWeather=weather;return true;}
    if(sameTurn&&p.routineWeather===weather){if(p.state==='routineWait'&&!b)return true;if(b&&g.buildings.includes(b)&&b.state!=='build'&&Citizens.key(b)===p.routineBuildingKey&&p.dest===b)return true;}
    // Keep an already-started safe walking trip to completion across turn-clock
    // phase changes. The scheduler records the new clock but never teleports or
    // redirects the resident mid-route; the next turn after arrival replans.
    if(activeTrip){
      p.routineDeferred=Citizens.period(g.t,p.citizenSlot).key!==p.routinePhase;
      const changed=p.routineRoadRevision!==g.roadRevision||p.routineRevision!==g.citizenRevision;
      p.routineTime=g.t;p.routineWeather=weather;p.routineCount=g.buildings.length;
      p.routineLockRevision=g.citizenLockRevision;
      if(!changed||p.routePending||p.transitPlan)return true;
      // Preserve the original revision while clearing a live crossing.
      // Recheck the path as soon as the resident reaches safe ground.
      if(!p.crossingEmergencyId&&!p.clearanceVehicle&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&
         !this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y)){
        p.routineRevision=g.citizenRevision;p.routineRoadRevision=g.roadRevision;
        const door=this.doorOf(b);
        p.accessGoal=null;p.path=null;p.crossingCache=null;
        p.tx=door.x;p.ty=door.y;
        this.requestCitizenRoute(p);
      }
      return true;
    }
    const plan=Citizens.plan(g,p.citizenSlot);
    const scheduleKey=Citizens.period(g.t,p.citizenSlot).key;
    if(p.routineSkipTargetKey){
      const skip=p.routineSkipPhase===scheduleKey&&p.routineSkipRevision===g.citizenRevision&&p.routineSkipRoadRevision===g.roadRevision&&plan?.targetKey===p.routineSkipTargetKey;
      if(skip){p.routineActivity=plan.activity;p.routinePhase=plan.key;p.routineTime=g.t;p.routineWeather=weather;p.routineCount=g.buildings.length;p.routineRevision=g.citizenRevision;p.routineRoadRevision=g.roadRevision;p.routineLockRevision=g.citizenLockRevision;p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.dest=null;p.path=null;p.vx=p.vy=0;p.state='routineWait';return true;}
      if(p.routineSkipPhase!==scheduleKey||p.routineSkipRevision!==g.citizenRevision||p.routineSkipRoadRevision!==g.roadRevision)p.routineSkipTargetKey=null;
    }p.routineTime=g.t;p.routineWeather=weather;p.routineCount=g.buildings.length;p.routineRevision=g.citizenRevision;p.routineLockRevision=g.citizenLockRevision;
    p.routineRoadRevision=g.roadRevision;
    if(!plan?.target){this.releaseCitizenTrip(p);p.routineActivity=plan?.activity||'home';p.routinePhase=scheduleKey;p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.state='routineWait';p.dest=null;p.path=null;p.vx=p.vy=0;return true;}
    const same=p.routineBuildingKey===plan.targetKey&&p.dest===plan.target;
    p.routineActivity=plan.activity;p.routinePhase=plan.key;p.routineBuilding=plan.target;p.routineBuildingKey=plan.targetKey;
    if(!same){
      this.releaseCitizenTrip(p);
      p.state='walk';p.routineAtKey=null;p.routineDeferred=false;p.dest=plan.target;p.photoSpot=false;
      const door=this.doorOf(plan.target);
      p.tx=door.x;p.ty=door.y;
      this.requestCitizenRoute(p);
    }else if(p.state==='inside'&&p.routineAtKey)p.routineAtKey=plan.key;
    return true;
  }

  transitPathLength(path,from){let length=0,last=from;for(const q of path||[]){length+=Math.hypot(q.x-last.x,q.y-last.y);last=q;}return length;}

  stationEntranceClear(point){
    return this.citizenPoseStaticSafe(point.x,point.y)&&this.walkPropDisc(point.x,point.y,.10);
  }

  stationAccess(stop,origin,exiting=false){
    let best=null;
    for(const passage of StreetGeometry.platformPaths(stop)||[]){
      const entry=passage[0];
      if(!this.stationEntranceClear(entry))continue;
      const path=!origin?[]:exiting?this.pedRoute({...origin,...entry,path:null},origin.x,origin.y):
        this.pedRoute({...origin,path:null},entry.x,entry.y);
      if(origin&&!path.length&&Math.hypot(entry.x-origin.x,entry.y-origin.y)>.1)continue;
      const surface=this.transitPathLength(path,exiting?entry:origin);
      const length=this.transitPathLength(passage,entry);
      const score=surface+length;
      if(!best||score<best.score)best={...entry,path,length:surface,passage,passageLength:length,score};
    }
    return best;
  }

  startPassage(p,passage,exiting,stop=p.transitPlan.boardStop){
    p.state='inside';p.routineAtKey=null;p.vx=p.vy=0;p.path=null;
    p.transitLeg=exiting?'leaving-station':'entering-station';
    p.stationTrip={stop,phase:exiting?'out':'in',passage,points:exiting?[...passage].reverse():passage,index:0};
  }

  beginPlatformBoarding(p,bus,pose){
    if(p.stationTrip?.phase!=='platform'||!pose.underground||p.boarding||
       p.transitLeg!=='waiting'||!Drivers.boardingIntentMatches(bus,p,Drivers.passengerStop(bus))||
       Math.hypot(pose.x-p.x,pose.y-p.y)>.6)return false;
    p.boarding=true;p.boardingVehicle=bus;p.boardT=0;p.transitLeg='boarding';
    p.tx=pose.x;p.ty=pose.y;p.stationTrip.phase='door';
    p.stationTrip.points=[{x:pose.x,y:pose.y}];p.stationTrip.index=0;
    return true;
  }

  updatePassage(p,dt){
    const trip=p.stationTrip,plan=p.transitPlan;
    if(trip.phase==='in'&&(plan.cancelled||p.citizenLifecycle==='retiring')){
      // Retrace only the stairs already traversed, from the current position.
      trip.points=trip.passage.slice(0,Math.max(1,trip.index)).reverse();
      trip.index=0;trip.phase='out';p.transitLeg='leaving-station';
    }
    if(trip.phase==='platform'){
      p.transitWaitElapsed=(p.transitWaitElapsed||0)+dt;
      if(plan.cancelled||p.transitWaitElapsed>plan.waitBudget||p.citizenLifecycle==='retiring')this.startPassage(p,trip.passage,true);
      return;
    }
    const next=trip.points[trip.index];
    if(next){
      const dx=next.x-p.x,dy=next.y-p.y,d=Math.hypot(dx,dy);
      const step=Math.min(d,Math.max(.1,p.sp||.4)*dt);
      if(d>0){
        p.fx=dx/d;p.fy=dy/d;p.x+=p.fx*step;p.y+=p.fy*step;
        p.coatPhase=((p.coatPhase??p.ph)+WorldScale.pedestrianWalkPhase(step,p.hgt||1,true))%(Math.PI*2);
        p.ph=(p.ph+WorldScale.pedestrianWalkPhase(step,p.hgt||1))%(Math.PI*2);
      }
      if(step>=d)trip.index++;
      return;
    }
    if(trip.phase==='door')return;
    if(trip.phase==='in'){
      trip.phase='platform';p.transitLeg='waiting';p.transitWaitElapsed=0;return;
    }
    const entry=trip.passage[0],target=plan.errandTarget;
    if(!this.stationEntranceClear(entry)){
      trip.retry=(trip.retry||0)-dt;
      if(trip.retry>0)return;
      trip.retry=1;
      const alternate=this.stationAccess(trip.stop,this.citizenDestinationValid(p)?target:null,true);
      if(alternate&&alternate.passage!==trip.passage){
        trip.points=[...trip.passage,...alternate.passage.slice(0,-1).reverse()];
        trip.passage=alternate.passage;trip.index=0;
      }
      return;
    }
    if(this.citizenPoseVehicleBlocked(p.x,p.y)||this.citizenPoseCrowdBlocked(p,p.x,p.y))return;
    p.stationTrip=null;p.transitPlan=null;p.transitLeg=null;p.state='walk';
    if(!this.citizenDestinationValid(p)){
      p.routineTime=null;p.tx=p.x;p.ty=p.y;p.path=null;p.state=p.citizenSlot===undefined?'walk':'routineWait';p.dest=null;
      p.boardingTarget=null;p.transitWaitElapsed=0;return;
    }
    p.tx=target.x;p.ty=target.y;p.path=null;p.replan=0;p.prog=Infinity;
    p.stuck=0;p.routineTripElapsed=0;p.transitWaitElapsed=0;p.boardingTarget=null;
  }

  busStopAccess(p,stop,origin=p,coach=null,exiting=false){
    if(StreetGeometry.platformPaths(stop))return this.stationAccess(stop,origin);
    let best=null;
    for(let radius=.12;radius<=.92+1e-8;radius+=.16)for(let i=0;i<16;i++){
      const a=i*Math.PI/8,x=stop.x+Math.cos(a)*radius,y=stop.y+Math.sin(a)*radius;
      if(coach&&(y-coach.y)*coach.ux-(x-coach.x)*coach.uy<VehicleGeometry.size('bus').w+.105)continue;
      if(!this.walkableDisc(x,y,.10)||this.onCarriageway(x,y)||this.onTrack(x,y)||!this.walkPropDisc(x,y,.10))continue;
      if(exiting&&(!this.pedLineClear(origin.x,origin.y,x,y)||this.citizenPoseCrowdBlocked(null,x,y)))continue;
      const route=exiting?[{x,y}]:this.pedRoute({...origin,x:origin.x,y:origin.y,path:null},x,y);if(!route.length)continue;
      const length=this.transitPathLength(route,origin);if(!best||length<best.length)best={x,y,path:route,length};
    }
    return best;
  }

  // Plan the rail approach in the physical cab frame. Some bundled public
  // stop markers combine platforms across two tracks. Stay on the same side
  // as the actual portal and never cross the tram to reach a marker.
  tramStopAccess(tr,stop,origin,exiting=false){
    const pose=Trams.passengerPose(tr,stop.s);
    const door=Drivers.busDoorPoint(pose,stop,'tram',exiting?1:0,exiting?.145:0,tr);
    const dx=Math.cos(pose.ang),dy=Math.sin(pose.ang);
    const side=(door.y-pose.y)*dx-(door.x-pose.x)*dy<0?-1:1;
    const min=exiting?.14:.23;
    let best=null;
    for(let d=min;d<1.38;d+=.14){
      for(const f of [0,.16,-.16,.33,-.33]){
        const x=door.x-side*dy*d+dx*f,y=door.y+side*dx*d+dy*f;
        if(!this.stationEntranceClear({x,y})||!this.pedLineClear(door.x,door.y,x,y))continue;
        if(exiting&&this.citizenPoseCrowdBlocked(null,x,y))continue;
        const path=exiting?[{x,y}]:this.pedRoute(origin,x,y);
        if(!path.length)continue;
        const length=this.transitPathLength(path,origin);
        if(!best||length<best.length)best={x,y,path,length};
      }
      if(best)return best;
    }
    return null;
  }

  boardingOpen(bus){
    if(!Drivers.passengerStop(bus))return false;
    if(bus.kind==='tram')return !!bus.at&&
      this.networkTrams.some(v=>v.source==='sim'&&v.id===bus.id&&v.stopped);
    return bus.wait>0&&Drivers.visibleBuses.some(v=>v.id===bus.id&&v.source!=='live'&&v.source!=='stale');
  }

  updateTramPassengers(){
    const services=this.tramServices=Trams.passengerServices?.()||[];
    if(!services.length&&!this.peds.some(p=>p.transitPlan?.kind==='tram'))return;
    const active=new Map(services.map(tr=>[tr.id,tr]));
    for(const p of this.peds){
      const plan=p.transitPlan;
      if(plan?.kind!=='tram'||p.boarding||p.inTransit)continue;
      const tr=active.get(plan.vehicleId);
      if(!tr||tr.finishing||tr.runId!==plan.runId||tr.dir!==plan.dir||
         (plan.boardStop.s-tr.s)*tr.dir< -1e-6)plan.cancelled=true;
    }
    if(services.length)Trams.servePassengers(services,this);
  }

  planCitizenTransit(p,direct){
    const road=this.planCitizenBusTransit(p,direct);
    const rail=this.planCitizenBusTransit(p,direct,this.tramServices||[]);
    return !rail||(road&&road.estimatedSeconds<=rail.estimatedSeconds)?road:rail;
  }

  planCitizenBusTransit(p,direct=null,railServices=null){
    if(!p||(!p.visitor&&(p.citizenSlot===undefined||p.citizenLifecycle!=='active'))||p.state!=='walk'||p.boarding||p.gone||!p.dest||!Number.isFinite(p.tx)||!Number.isFinite(p.ty))return null;
    direct??=this.pedRoute(p,p.tx,p.ty);if(!direct.length)return null;
    const pedSpeed=Math.max(.1,p.sp||.4),walkSeconds=this.transitPathLength(direct,p)/pedSpeed;
    const visibleIds=railServices?null:new Set(Drivers.visibleBuses.map(b=>b.id));
    const buses=railServices||(Drivers.buses||[]).filter(b=>visibleIds.has(b.id));
    let best=null,accessCache=new Map(),destinationCache=new Map();
    for(const bus of buses){
      if(!bus||bus.source==='live'||bus.source==='stale'||bus.retired||bus.finishing||bus.layover>0||!bus.r?.stops?.length||!(bus.v>0))continue;
      const dir=bus.dir||1,tram=bus.kind==='tram';
      const limit=tram?Trams.turnback(bus):null;
      const serviceKey=bus.r.id+':'+dir+':';
      for(const board of bus.r.stops){
        const ahead=(board.s-bus.s)*dir;if(ahead<.15||ahead/bus.v>180||Math.hypot(board.x-p.x,board.y-p.y)>3.2)continue;
        if(tram&&(limit-board.s)*dir<1)continue;
        const priorStops=tram?bus.r.stops.filter(st=>(st.s-bus.s)*dir>1e-6&&(board.s-st.s)*dir>1e-6).length:0;
        const arrival=ahead/bus.v+(tram?bus.dwell+priorStops*Trams.dwellSeconds:0);
        if(arrival>180||arrival+2>walkSeconds*1.35)continue;
        const key=serviceKey+board.s;let access=accessCache.get(key);
        if(access===undefined){
          access=tram?this.tramStopAccess(bus,board,p):
            this.busStopAccess(p,board,p,Drivers.placeBus({...bus,s:board.s,bay:1}));
          accessCache.set(key,access||null);
        }
        if(!access||access.length>2.8)continue;
        const passageTime=(access.passageLength||0)/pedSpeed;
        if(access.length/pedSpeed+passageTime+(access.passage?1:0)>arrival)continue;
        for(const destination of bus.r.stops){
          const ride=(destination.s-board.s)*dir;if(ride<1||Math.hypot(destination.x-p.tx,destination.y-p.ty)>6)continue;
          if(tram&&(limit-destination.s)*dir<0)continue;
          if(!Drivers.citizenSeatAvailable(bus,board,destination,this.peds,p))continue;
          const endKey=serviceKey+destination.s;let end=destinationCache.get(endKey);
          if(end===undefined){
            if(tram){
              const pose=Trams.passengerPose(bus,destination.s);
              const door=Drivers.busDoorPoint(pose,destination,'tram',1,.145,bus);
              end=this.tramStopAccess(bus,destination,door,true);
            }else if(StreetGeometry.platformPaths(destination)){
              end=this.stationAccess(destination,{x:p.tx,y:p.ty},true);
            }else{
              const pose=Drivers.placeBus({...bus,s:destination.s,bay:1});
              const door=Drivers.busDoorPoint(pose,destination,bus.kind,1,.145,bus);
              end=this.busStopAccess(door,destination,door,pose,true);
            }
            destinationCache.set(endKey,end||null);
          }
          if(!end)continue;
          const final=this.pedRoute({...p,x:end.x,y:end.y,path:null},p.tx,p.ty);if(!final.length)continue;
          const finalLength=this.transitPathLength(final,end),intermediateStops=bus.r.stops.filter(stop=>(stop.s-board.s)*dir>.15&&(destination.s-stop.s)*dir>.15).length;
          // Walking to the stop and the bus approach happen concurrently.
          const dwell=tram?(1+intermediateStops)*Trams.dwellSeconds:2.5+intermediateStops*.7;
          const total=arrival+ride/bus.v+dwell+(finalLength+(end.passageLength||0)+(tram?end.length:0))/pedSpeed;
          if(total+2>=walkSeconds*(p.routineActivity==='leisure'&&['rain','snow','storm'].includes(this.g.weather)?1.35:1.2))continue;
          if(!best||total<best.total)best={total,bus,board,destination,access,end,arrival};
        }
      }
    }
    if(!best)return null;
    return {kind:best.bus.kind,vehicleId:best.bus.id,dir:best.bus.dir||1,runId:best.bus.r.id,routeNum:String(best.bus.num),boardStop:{s:best.board.s,x:best.board.x,y:best.board.y},destinationStop:{s:best.destination.s,x:best.destination.x,y:best.destination.y},boardAccess:{x:best.access.x,y:best.access.y},errandTarget:{x:p.tx,y:p.ty,destId:p.dest.id},errandAccess:{x:best.end.x,y:best.end.y},estimatedSeconds:best.total,walkingSeconds:walkSeconds,waitBudget:best.arrival+20,automatic:true};
  }

  networkBusDoors(bus,stop){
    if(!stop||stop!==Drivers.passengerStop(bus))return 0;
    bus.pendingAlight=false;
    if(!bus.passengers?.length)return 0;
    const pose=Drivers.passengerPose(bus);
    const door=Drivers.busDoorPoint(pose,stop,bus.kind,1,.145,bus);
    let count=0,due=0;
    for(let i=bus.passengers.length-1;i>=0;i--){
      const rider=bus.passengers[i],plan=rider.transitPlan;if(!plan||plan.vehicleId!==bus.id)continue;
      const valid=this.citizenDestinationValid(rider);
      if(valid&&!plan.cancelled&&plan.runId===bus.r.id&&(plan.dir==null||plan.dir===bus.dir)&&(stop.s-plan.destinationStop.s)*(bus.dir||1)<-1e-6)continue;
      due++;
      if(pose.underground){
        const access=this.stationAccess(stop,valid?plan.errandTarget:null,true);
        if(!access||Math.hypot(access.passage.at(-1).x-pose.x,access.passage.at(-1).y-pose.y)>.6)continue;
        bus.passengers.splice(i,1);rider.inTransit=false;rider.gone=false;
        rider.x=pose.x;rider.y=pose.y;rider.boardingVehicle=null;
        this.startPassage(rider,access.passage,true,stop);
        if(!this.peds.includes(rider))this.peds.push(rider);
        count++;continue;
      }
      if(this.citizenPoseCrowdBlocked(null,door.x,door.y))continue;
      const exit=bus.kind==='tram'?this.tramStopAccess(bus,stop,door,true):
        this.busStopAccess(door,stop,door,pose,true);
      if(!exit)continue;
      let target=valid?plan.errandTarget:exit;
      const path=valid?this.pedRoute({...rider,x:exit.x,y:exit.y,path:null},target.x,target.y):[];
      if(valid&&!path.length){
        // A changed street can cut off the last walking leg. Leave by the
        // safe platform and replan there instead of riding around forever.
        target=exit;
      }
      // Reserve only the verified route from the door to the sidewalk.
      // Later crossings belong to the normal walking controller.
      const points=[door,...exit.path],movement={radius:.14,points,segments:points.slice(1).map((q,j)=>[points[j],q])};
      const previous={x:rider.x,y:rider.y};
      rider.x=door.x;rider.y=door.y;rider.clearanceVehicle=bus;
      if(!Drivers.reservePassengerPath(rider,movement,bus,this)){
        rider.x=previous.x;rider.y=previous.y;rider.clearanceVehicle=null;continue;
      }
      if(target===exit)rider.citizenLanding={x:exit.x,y:exit.y};
      bus.passengers.splice(i,1);rider.inTransit=false;rider.state='walk';rider.gone=false;rider.transitLeg=null;rider.transitPlan=null;rider.routineTripElapsed=0;
      rider.boardingTarget=null;rider.transitWaitElapsed=0;
      rider.tx=target.x;rider.ty=target.y;rider.path=[...exit.path,...path];rider.pathTX=target.x;rider.pathTY=target.y;rider.replan=0;rider.prog=Infinity;rider.stuck=0;
      if(!this.peds.includes(rider))this.peds.push(rider);count++;
    }
    // The following rider can try the same portal once the previous
    // person has walked clear. Never stack multiple bodies at one anchor.
    bus.pendingAlight=count<due;
    return count;
  }

  updatePed(p,dt){
    try{return this.updatePedCore(p,dt);}
    finally{if(typeof Citizens!=='undefined'&&p.citizenSlot!==undefined&&!p.boarding&&!p.gone&&(p.citizenLifecycle==='dormant'||p.routineActivity&&(p.state==='walk'||p.state==='queue'||p.state==='routineWait'||p.state==='inside'&&p.routineAtKey))){const safe=this.walkableDisc(p.x,p.y,.10)&&!this.onCarriageway(p.x,p.y)&&!this.onTrack(p.x,p.y);Citizens.capture(this.g,p,safe);}}
  }

  updatePedCore(p, dt) {
    if(p.citizenLifecycle==='dormant')return;
    if(p.citizenLanding){
      const {x,y}=p.citizenLanding;
      this.moveTo(p,x,y,dt,.1);
      if(p.clearanceVehicle||p.crossingEmergencyId||p.crossingJunction||
         this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y)||!this.walkableDisc(p.x,p.y,.1))return;
      p.citizenLanding=null;p.routineTime=null;p.state=p.citizenSlot===undefined?'walk':'routineWait';
      p.routineBuilding=null;p.routineBuildingKey=null;p.dest=null;p.path=null;
    }
    this.checkCitizenDestination(p);
    if(p.stationTrip){this.updatePassage(p,dt);return;}
    if(p.boarding){
      p.idle=false;this.moveTo(p,p.tx,p.ty,dt,.024);return;
    }
    if(p.citizenSlot!==undefined&&p.state==='walk'&&p.routineBuilding&&p.dest===p.routineBuilding)p.routineTripElapsed=(p.routineTripElapsed||0)+dt;
    if(p.transitPlan?.cancelled&&(p.transitLeg==='to-stop'||p.transitLeg==='waiting'))
      this.resumeCitizenWalk(p);
    const routine=this.syncCitizenRoutine(p);
    if(p.routePending)return;
    if(p.state==='routineWait'){
      if(p.transitLeg==='waiting'&&p.transitPlan){
        p.transitWaitElapsed=(p.transitWaitElapsed||0)+dt;
        if(p.transitWaitElapsed>p.transitPlan.waitBudget)this.resumeCitizenWalk(p);
      }
      if(this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y)||p.crossingJunction)this.moveTo(p,p.x,p.y,dt,.01);return;
    }
    if (p.state === 'inside') {
      if(routine&&p.routineAtKey)return;
      p.timer -= dt;
      if (p.timer <= 0) this.pedNewWalk(p);
      return;
    }
    if (p.state === 'queue') {
      const b = p.dest;
      if (!b||b.queue?.[p.qSlot]!==p||b.state==='build'||
          (p.queueBuilding&&(b!==p.queueBuilding||p.queueX!==b.x||p.queueY!==b.y||!this.g.buildings.includes(b)))||
          (p.citizenSlot!==undefined&&!this.citizenDestinationValid(p))){
        this.cancelShopLine(p,'shop-closed');return;
      }
      const slot = this.queuePoint(b, p.qSlot);
      if(!slot){this.cancelShopLine(p,'queue-blocked');return;}
      p.tx=slot.x;p.ty=slot.y;
      p.queueElapsed=(p.queueElapsed||0)+dt;
      if(p.queueElapsed>MAX_QUEUE*10&&!p.crossingJunction&&!p.crossingEmergencyId){
        this.cancelShopLine(p,'queue-timeout');return;
      }
      const d=this.moveTo(p,slot.x,slot.y,dt,.12);
      p.idle=d<.14&&!p.crossingJunction&&!p.crossingEmergencyId&&!p.clearanceVehicle&&
        !this.onTrack(p.x,p.y)&&!this.onCarriageway(p.x,p.y)&&this.pedLineClear(p.x,p.y,slot.x,slot.y);
      if (p.idle) {
        p.qStuck = 0;
        this.faceShopCounter(p,b,dt);
        if (p.qSlot===0&&(p.timer-=dt)<=0)this.pedServed(p);
      } else if(p.waitFor==='traffic') { p.qStuck=0;
      } else if (d < p.prog - .02) { p.prog = d; p.qStuck = 0; }
      else if ((p.qStuck += dt)>6&&!p.crossingJunction&&!p.crossingEmergencyId) {
        this.cancelShopLine(p,'queue-blocked');
      }
      return;
    }
    if (p.state === 'photo') {
      if(this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y)||p.crossingEmergencyId){
        this.clearOfRoad(p,dt);p.idle=false;return;
      }
      p.idle = true;
      p.timer -= dt;
      p.photo = Math.max(0, p.timer);
      if (p.timer <= 0) this.pedNewWalk(p);
      return;
    }
    p.idle = false;
    // Reserve only upon reaching the back of the line. A new customer can
    // move that point while the resident is on the bus or approaching on foot.
    const shopping=routine&&!p.transitPlan&&this.citizenShopping(p);
    if(shopping&&!p.crossingEmergencyId&&!p.clearanceVehicle){
      const b=p.dest;
      if(Math.hypot(p.x-b.x-b.w/2,p.y-b.y-b.h/2)<MAX_QUEUE*.5+2){
        const tail=this.queuePoint(b,this.queueTail(b));
        if(!tail){this.deferCitizenTrip(p,'queue-full');return;}
        p.tx=tail.x;p.ty=tail.y;
      }
    }
    const d=this.moveTo(p,p.tx,p.ty,dt,.1);
    /* someone standing where you are heading counts as arrived: a crowd in
       front of a door must not keep everybody circling for ever */
    if (d < .28) {
      if(p.citizenSlot!==undefined&&!routine)return;
      if(p.transitLeg==='to-stop'&&p.transitPlan){
        const passages=p.transitPlan.kind==='tram'?null:StreetGeometry.platformPaths(p.transitPlan.boardStop);
        if(passages){
          const entry=p.transitPlan.boardAccess;
          const path=passages.find(q=>q[0].x===entry.x&&q[0].y===entry.y);
          if(p.crossingJunction)return;
          if(path&&this.stationEntranceClear(entry)){
            if(Math.hypot(p.x-entry.x,p.y-entry.y)>.11)return;
            this.startPassage(p,path,false);return;
          }
          this.resumeCitizenWalk(p);return;
        }
        p.state='routineWait';p.transitLeg='waiting';p.transitWaitElapsed=0;p.path=null;p.vx=p.vy=0;return;}
      if(routine&&p.dest===p.routineBuilding){
        // The small arrival radius is not a wall-crossing shortcut. Keep
        // following a verified route, or let the bounded stuck-trip policy
        // defer an entrance that cannot be reached from this side.
        if(!this.pedLineClear(p.x,p.y,p.tx,p.ty)){p.waitFor='access';return;}
        if(shopping){
          if(p.crossingEmergencyId||p.clearanceVehicle||this.onCarriageway(p.x,p.y)||this.onTrack(p.x,p.y))return;
          if(!this.joinShopLine(p))this.deferCitizenTrip(p,'queue-full');
        }else this.enterCitizenDestination(p);
        return;
      }
      if (p.dest) this.pedArrive(p);
      else this.pedNewWalk(p);
      return;
    }
    // Keep the errand during a red signal, occupied crossing or rail wait.
    // Elapsed wait time never gives a walker permission to enter traffic.
    if (p.waitFor === 'traffic') p.stuck = 0;
    else if (d < p.prog - .02) { p.prog = d; p.stuck = 0; }
    else if((p.stuck+=dt)>5){if(p.transitPlan)this.resumeCitizenWalk(p);else this.pedNewWalk(p);}
  }

  /* step out of the knot: a short push at right angles to where it was going,
     which is what actually breaks a ring of people leaning on each other */
  pedShove(p) {
    const a = p.ph * 1.7;
    for (const sgn of [1, -1]) {
      const nx = p.x + Math.cos(a) * sgn * .12, ny = p.y + Math.sin(a) * sgn * .12;
      if (this.walkable(nx, ny) && !this.onCarriageway(nx, ny) && !this.onTrack(nx, ny)) {
        p.x = nx; p.y = ny;
        return;
      }
    }
  }

  tramStopT() {
    const [a, b] = this.tramSpan();
    if (b - a < 2) return 0;
    const t = (TRAM_STOP_X - a) / (b - a);
    return t > .05 && t < .95 ? t : 0;
  }

  tramPedAhead() {
    const x = this.tramX(), step = .052 * 1.6 + .7;
    for (const p of this.peds) {
      if (p.citizenSlot!==undefined && p.citizenLifecycle!=='active' || p.boarding || p.off > 0 || p.state === 'inside' || p.state==='dormant') continue;
      if (Math.abs(p.y - TRAM_V) > .34) continue;
      const d = (p.x - x) * this.tram.dir;
      if (d > -.4 && d < step) return p;
    }
    return null;
  }

  tramX() {
    const [a, b] = this.tramSpan();
    return lerp(a, b, this.tram.t);
  }

  tramPoleXs() {
    const [a, b] = this.tramSpan(), out = [];
    for (let x = Math.ceil(a) + 1; x <= b; x += 4) out.push(x);
    return out;
  }

  /* Sofia tram: cream body, yellow skirt, red waistline, steel roof gear */
  drawTram() {
    const [spanA, spanB] = this.tramSpan();
    if (spanB <= spanA) return;
    const c = this.ctx, z = this.z, nf = this.nf;
    const V = TRAM_V, W = .18, L = 1.12;
    const x = this.tramX(), f = this.tram.dir > 0 ? 1 : -1;
    const h0 = 1.0, h1 = 13.0, h2 = 13.7;
    const P = (u, v, h) => this.worldToScreen(u, v, h);
    const poly = (pts, fill) => {
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.closePath(); c.fillStyle = fill; c.fill();
    };
    const side = (u0, u1, v, ha, hb, fill) => poly([P(u0, v, ha), P(u1, v, ha), P(u1, v, hb), P(u0, v, hb)], fill);
    const end = (u, v0, v1, ha, hb, fill) => poly([P(u, v0, ha), P(u, v1, ha), P(u, v1, hb), P(u, v0, hb)], fill);
    const deck = (u0, u1, v0, v1, h, fill) => poly([P(u0, v0, h), P(u1, v0, h), P(u1, v1, h), P(u0, v1, h)], fill);

    const x0 = x - L, x1 = x + L, vO = V + W, vI = V - W;
    const cream = '#f6efdd', creamD = '#ddd2b8', skirt = '#f0b52e', skirtD = '#d29a1c';
    const red = '#c0392b', glass = nf > .45 ? '#f7d9a0' : '#2f4257';

    // shadow on the rails
    c.save();
    c.translate(P(x, V, 0).x, P(x, V, 0).y);
    c.scale(1, .34);
    const sh = c.createRadialGradient(0, 0, 0, 0, 0, L * HW * z * 1.25);
    sh.addColorStop(0, 'rgba(14,8,20,.42)');
    sh.addColorStop(.7, 'rgba(14,8,20,.2)');
    sh.addColorStop(1, 'rgba(14,8,20,0)');
    c.fillStyle = sh;
    c.beginPath(); c.arc(0, 0, L * HW * z * 1.25, 0, 7); c.fill();
    c.restore();

    // bogies + wheels
    for (const bu of [x - .82, x + .82]) {
      for (const bv of [vI + .03, vO - .03]) {
        const w = P(bu, bv, .28);
        c.fillStyle = 'rgba(24,22,26,.95)';
        c.beginPath(); c.ellipse(w.x, w.y, 2.6 * z, 1.5 * z, 0, 0, 7); c.fill();
        c.fillStyle = 'rgba(126,126,134,.85)';
        c.beginPath(); c.ellipse(w.x, w.y, .95 * z, .55 * z, 0, 0, 7); c.fill();
      }
    }

    // body side (camera-facing) and end face
    side(x0, x1, vO, h0, h1, cream);
    end(x1, vI, vO, h0, h1, creamD);
    // yellow lower body, red waistline, cream upper
    side(x0, x1, vO, h0, h0 + 4.0, skirt);
    end(x1, vI, vO, h0, h0 + 4.0, skirtD);
    side(x0, x1, vO, h0 + 4.0, h0 + 4.8, red);
    end(x1, vI, vO, h0 + 4.0, h0 + 4.8, '#a83024');
    // window band
    const wb0 = h0 + 5.1, wb1 = h1 - .95;
    side(x0 + .1, x1 - .1, vO, wb0, wb1, glass);
    end(x1, vI + .04, vO - .04, wb0, wb1, nf > .45 ? 'rgba(247,217,160,.9)' : 'rgba(38,54,72,.94)');

    if (z > .5) {
      // window pillars + doors
      const pil = 'rgba(246,239,221,.95)';
      for (const u of [x - .88, x - .5, x - .12, x + .26, x + .64, x + 1.0]) {
        side(u - .018, u + .018, vO, wb0, wb1, pil);
      }
      // doors (two leaves per side, slightly recessed)
      for (const u of [x - .78, x + .44]) {
        side(u, u + .16, vO, h0 + .3, wb1, 'rgba(232,220,196,.95)');
        side(u + .012, u + .148, vO, h0 + .3, wb1, 'rgba(40,56,74,.5)');
      }
      // articulation seams
      for (const u of [x - .36, x + .36]) {
        side(u - .03, u + .03, vO, h0 + .1, h1, 'rgba(58,50,40,.55)');
      }
      // roof edge shadow, then the deck
      side(x0, x1, vO, h1 - .45, h1, 'rgba(96,90,80,.35)');
      deck(x0, x1, vI, vO, h1, '#767d87');
      deck(x0 + .04, x1 - .04, vI + .015, vO - .015, h1 + .01, '#8b939d');
      // roof equipment
      deck(x - .42, x + .16, V - .1, V + .1, h2 - .5, '#5f666f');
      deck(x - .4, x + .14, V - .08, V + .08, h2 - .46, '#7e8791');
      // pantograph
      const pTop = TRAM_WIRE_H - .05;
      const a0 = P(x - .17, V, h2 - .45), a1 = P(x + .05, V, pTop);
      const b0 = P(x + .17, V, h2 - .45), b1 = P(x - .05, V, pTop);
      c.strokeStyle = '#4e535b'; c.lineWidth = Math.max(.7, 1.05 * z);
      c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(a1.x, a1.y);
      c.moveTo(b0.x, b0.y); c.lineTo(b1.x, b1.y); c.stroke();
      const barA = P(x - .13, V, pTop), barB = P(x + .13, V, pTop);
      c.strokeStyle = '#d8dde4'; c.lineWidth = Math.max(1, 1.5 * z);
      c.beginPath(); c.moveTo(barA.x, barA.y); c.lineTo(barB.x, barB.y); c.stroke();
      // destination sign + windscreen on the cab
      end(x1 - .01, V - .11, V + .11, h1 - .75, h1 - .2, 'rgba(24,22,28,.92)');
      end(x1 - .01, V - .08, V + .08, h1 - .62, h1 - .33, `rgba(255,196,84,${nf > .3 ? .95 : .6})`);
    }

    // lamps
    const front = f > 0 ? x1 : x0, back = f > 0 ? x0 : x1;
    const n = Math.min(1, Math.max(0, nf));
    c.fillStyle = `rgba(255,246,214,${.55 + .45 * n})`;
    for (const v of [V - .13, V + .13]) {
      const hp = P(front, v, h0 + 1.1);
      c.beginPath(); c.arc(hp.x, hp.y, 1.1 * z, 0, 7); c.fill();
    }
    c.fillStyle = `rgba(232,72,64,${.5 + .45 * n})`;
    for (const v of [V - .13, V + .13]) {
      const tp = P(back, v, h0 + 1.1);
      c.beginPath(); c.arc(tp.x, tp.y, .95 * z, 0, 7); c.fill();
    }
    if (nf > .3) {
      // interior spill along the window band
      c.save();
      c.globalCompositeOperation = 'lighter';
      const gl = c.createLinearGradient(0, P(x, vO, wb1).y, 0, P(x, vO, wb0).y);
      gl.addColorStop(0, `rgba(255,206,132,${.22 * n})`);
      gl.addColorStop(1, 'rgba(255,206,132,0)');
      c.fillStyle = gl;
      side(x0, x1, vO, h0 - 1.6, wb0, gl);
      // headlight beam
      const fp = P(front, V, h0 + 1.1), bp = P(front + f * 1.5, V, 0);
      const bg = c.createRadialGradient(fp.x, fp.y, 0, fp.x, fp.y, 26 * z);
      bg.addColorStop(0, `rgba(255,240,190,${.3 * n})`);
      bg.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = bg;
      c.beginPath(); c.arc(fp.x, fp.y, 26 * z, 0, 7); c.fill();
      c.restore();
    }
  }

  /* a tourist's flash going off */
  drawFlash(f) {
    const t = f.t - f.delay;
    if (t < 0 || t > .5) return;
    const k = 1 - t / .5;
    const c = this.ctx, z = this.z;
    const s = this.worldToScreen(f.x, f.y, 7);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const R = (4 + 16 * (1 - k)) * z;
    const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    g.addColorStop(0, `rgba(255,255,255,${.9 * k})`);
    g.addColorStop(.35, `rgba(255,246,214,${.5 * k})`);
    g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(s.x, s.y, R, 0, 7); c.fill();
    c.strokeStyle = `rgba(255,255,255,${.75 * k})`;
    c.lineWidth = 1.6 * z;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .4;
      c.beginPath();
      c.moveTo(s.x + Math.cos(a) * R * .55, s.y + Math.sin(a) * R * .55);
      c.lineTo(s.x + Math.cos(a) * R * 1.5, s.y + Math.sin(a) * R * 1.5);
      c.stroke();
    }
    c.restore();
  }

  /* zebra crossings + stop lines on the four approaches to the crossroads.
     Stripes run across the carriageway and repeat along the road axis. */
  drawCrosswalks() {
    const g = this.g;
    if (g.road[g.idx(47, 47)] !== 1) return;
    const c = this.ctx;
    const bar = (u0, u1, v0, v1) => {
      const a = this.worldToScreen(u0, v0), b = this.worldToScreen(u1, v0),
            d = this.worldToScreen(u1, v1), e = this.worldToScreen(u0, v1);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y);
      c.closePath(); c.fill();
    };
    const stripes = (from, to, across) => {
      const n = 3, step = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const o = from + i * step;
        if (across === 'v') bar(47.1, 48.9, o, o + step * .52);
        else bar(o, o + step * .52, 47.1, 48.9);
      }
    };
    c.save();
    c.fillStyle = 'rgba(232,234,229,.42)';
    stripes(46.05, 46.72, 'v');
    stripes(49.28, 49.95, 'v');
    stripes(46.05, 46.72, 'u');
    stripes(49.28, 49.95, 'u');
    c.fillStyle = 'rgba(232,234,229,.34)';
    bar(45.84, 45.94, 47.1, 48.9);
    bar(50.06, 50.16, 47.1, 48.9);
    bar(47.1, 48.9, 45.84, 45.94);
    bar(47.1, 48.9, 50.06, 50.16);
    c.restore();
  }

  drawTrafficLight(i) {
    const c = this.ctx, z = this.z;
    const [x,y]=typeof i==='number'?TL_CORNERS[i]:[i.head.x,i.head.y];
    const base = this.worldToScreen(x, y, 0);
    const top = this.worldToScreen(x, y, TL_H);
    const head = this.worldToScreen(x, y, TL_H - 4.2);
    // pole + shadow
    c.fillStyle = 'rgba(16,10,22,.34)';
    c.beginPath(); c.ellipse(base.x, base.y + .6 * z, 3 * z, 1.3 * z, 0, 0, 7); c.fill();
    c.strokeStyle = '#33383f'; c.lineWidth = 1.9 * z; c.lineCap = 'round';
    c.beginPath(); c.moveTo(base.x, base.y); c.lineTo(top.x, top.y); c.stroke();
    c.strokeStyle = 'rgba(200,212,226,.28)'; c.lineWidth = .7 * z;
    c.beginPath(); c.moveTo(base.x - .6 * z, base.y); c.lineTo(top.x - .6 * z, top.y); c.stroke();
    // head
    const hw = 3.2 * z, hh = 8.2 * z;
    c.fillStyle = '#23272d';
    c.beginPath();
    c.roundRect ? c.roundRect(head.x - hw, head.y - hh * .18, hw * 2, hh, 2.2 * z)
                : c.rect(head.x - hw, head.y - hh * .18, hw * 2, hh);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = .8 * z; c.stroke();
    const ph=typeof i==='number'?trafficPhase(this.g.vt,i%2===0?0:.5):Drivers.phase(i.signal,i.head.dx,i.head.dy,this.g.vt||0);
    const lamps = [
      { on: ph.red, col: '#ff4b46', glow: 'rgba(255,75,70,.55)', y: .06 },
      { on: ph.amber, col: '#ffc247', glow: 'rgba(255,194,71,.5)', y: .40 },
      { on: ph.green, col: '#63e07a', glow: 'rgba(99,224,122,.5)', y: .74 }
    ];
    for (const L of lamps) {
      const ly = head.y - hh * .18 + hh * L.y;
      c.beginPath(); c.arc(head.x, ly, 2.1 * z, 0, 7);
      c.fillStyle = L.on ? L.col : 'rgba(255,255,255,.10)';
      c.fill();
      if (L.on) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const gr = c.createRadialGradient(head.x, ly, 0, head.x, ly, 7 * z);
        gr.addColorStop(0, L.glow);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr;
        c.beginPath(); c.arc(head.x, ly, 7 * z, 0, 7); c.fill();
        c.restore();
      }
    }
  }

  drawTramPole(x) {
    const c = this.ctx, z = this.z;
    const base = this.worldToScreen(x, TRAM_POLE_V, 0);
    const top = this.worldToScreen(x, TRAM_POLE_V, TRAM_POLE_H);
    const arm = this.worldToScreen(x, TRAM_V, TRAM_WIRE_H + .1);
    c.fillStyle = 'rgba(16,10,22,.32)';
    c.beginPath(); c.ellipse(base.x, base.y + .6 * z, 3.2 * z, 1.4 * z, 0, 0, 7); c.fill();
    c.strokeStyle = '#454b54'; c.lineWidth = 2.3 * z; c.lineCap = 'round';
    c.beginPath(); c.moveTo(base.x, base.y); c.lineTo(top.x, top.y); c.stroke();
    c.strokeStyle = 'rgba(206,216,230,.32)'; c.lineWidth = .9 * z;
    c.beginPath(); c.moveTo(base.x - .7 * z, base.y); c.lineTo(top.x - .7 * z, top.y); c.stroke();
    c.strokeStyle = '#4d545d'; c.lineWidth = 1.5 * z;
    c.beginPath();
    c.moveTo(top.x, top.y);
    c.quadraticCurveTo((top.x + arm.x) / 2, top.y - 4 * z, arm.x, arm.y);
    c.stroke();
    c.fillStyle = '#cfd6df';
    c.beginPath(); c.arc(arm.x, arm.y, 1.1 * z, 0, 7); c.fill();
  }

  drawTramWire(r) {
    const c = this.ctx, z = this.z;
    const [a, b] = this.tramSpan();
    const xs = this.tramPoleXs();
    if (xs.length < 2) return;
    const x0 = Math.max(xs[0], r.x0 - 2), x1 = Math.min(xs[xs.length - 1], r.x1 + 2);
    if (x1 <= x0) return;
    c.strokeStyle = 'rgba(198,208,222,.62)';
    c.lineWidth = Math.max(.8, 1.25 * z);
    c.beginPath();
    let started = false;
    for (let x = x0; x <= x1; x += .5) {
      const seg = (x - xs[0]) / 4;
      const sag = Math.abs(Math.sin(seg * Math.PI)) * .55;
      const p = this.worldToScreen(x, TRAM_V, TRAM_WIRE_H - sag);
      if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
    }
    c.stroke();
  }

  drawCar(car) {
    const c = this.ctx, z = this.z;
    let x, y;
    if (car.axis === 'h') { x = lerp(39, 56, car.p); y = car.dir > 0 ? 47.72 : 48.28; }
    else { x = car.dir > 0 ? 47.72 : 48.28; y = lerp(39, 56, car.p); }
    const alongX = car.axis === 'h';
    const L = .31, W = .145, BH = 2.4, CH = 1.8, IN = .93;
    const f = car.dir > 0 ? 1 : -1;
    const pt = (u, v, h) => this.worldToScreen(alongX ? x + u : x + v, alongX ? y + v : y + u, h);
    const face = (pts, fill) => {
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) c.lineTo(pts[k].x, pts[k].y);
      c.closePath(); c.fillStyle = fill; c.fill();
    };
    const vgrad = (pts, c0, c1) => {
      const g = c.createLinearGradient(0, pts[0].y, 0, pts[2].y);
      g.addColorStop(0, c0); g.addColorStop(1, c1);
      return g;
    };
    const body = car.col;
    const top = shadeHex(body, .26), lit = shadeHex(body, .12), mid = shadeHex(body, -.18), dark = shadeHex(body, -.5);
    c.save();
    c.shadowColor = 'rgba(18,8,26,.42)'; c.shadowBlur = 6 * z; c.shadowOffsetX = 1.5 * z; c.shadowOffsetY = 2.5 * z;
    face([pt(-L, -W, 0), pt(L, -W, 0), pt(L, W, 0), pt(-L, W, 0)], 'rgba(24,12,34,.4)');
    c.restore();
    c.fillStyle = 'rgba(22,16,22,.95)';
    for (const [u, v] of [[-L * .6, -W], [L * .6, -W], [-L * .6, W], [L * .6, W]]) {
      const w = pt(u, v, .7);
      c.beginPath(); c.ellipse(w.x, w.y, 2.0 * z, 1.15 * z, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(120,118,124,.9)';
      c.beginPath(); c.ellipse(w.x, w.y, .75 * z, .45 * z, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(22,16,22,.95)';
    }
    const sideW = [pt(-L, W, 0), pt(L, W, 0), pt(L * IN, W * IN, BH), pt(-L * IN, W * IN, BH)];
    const sideL = [pt(L, -W, 0), pt(L, W, 0), pt(L * IN, W * IN, BH), pt(L * IN, -W * IN, BH)];
    face(sideW, vgrad(sideW, lit, dark));
    face(sideL, vgrad(sideL, mid, shadeHex(body, -.6)));
    face([pt(-L * IN, -W * IN, BH), pt(L * IN, -W * IN, BH), pt(L * IN, W * IN, BH), pt(-L * IN, W * IN, BH)], top);
    face([pt(-L * IN, W * IN * .98, BH - .5), pt(L * IN, W * IN * .98, BH - .5), pt(L * IN, W * IN, BH), pt(-L * IN, W * IN, BH)], shadeHex(body, .45));
    const u0 = -L * .62 * f, u1 = L * .08 * f, cw = W * .67;
    const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
    const gTop = BH + CH * .58, cabTop = BH + CH;
    const front = f > 0 ? a1 : a0, back = f > 0 ? a0 : a1;
    const glassF = (p0, p1) => vgrad([p0, p1, p1, p0], '#d2e9f5', '#86aec4');
    const gSide = [pt(a0, cw, BH), pt(a1, cw, BH), pt(a1, cw, gTop), pt(a0, cw, gTop)];
    face(gSide, vgrad(gSide, '#c4e0ef', '#7ba3ba'));
    face([pt(a0, cw, gTop), pt(a1, cw, gTop), pt(a1 * .97, cw * .97, cabTop), pt(a0 * .97, cw * .97, cabTop)], vgrad(gSide, 'rgba(62,66,80,.96)', 'rgba(34,36,46,.96)'));
    const gFront = [pt(front, -cw, BH), pt(front, cw, BH), pt(front, cw, gTop), pt(front, -cw, gTop)];
    face(gFront, vgrad(gFront, '#dcefF8', '#8fb6cb'));
    face([pt(front, -cw, gTop), pt(front, cw, gTop), pt(front * .97, cw * .97, cabTop), pt(front * .97, -cw * .97, cabTop)], vgrad(gFront, 'rgba(74,78,92,.96)', 'rgba(40,42,54,.96)'));
    const gBack = [pt(back, -cw, BH), pt(back, cw, BH), pt(back, cw, gTop), pt(back, -cw, gTop)];
    face(gBack, vgrad(gBack, '#a9c9db', '#6f95ae'));
    face([pt(back, -cw, gTop), pt(back, cw, gTop), pt(back * .97, cw * .97, cabTop), pt(back * .97, -cw * .97, cabTop)], vgrad(gBack, 'rgba(52,56,70,.96)', 'rgba(28,30,40,.96)'));
    face([pt(a0 * .97, -cw * .97, cabTop), pt(a1 * .97, -cw * .97, cabTop), pt(a1 * .97, cw * .97, cabTop), pt(a0 * .97, cw * .97, cabTop)], 'rgba(58,62,76,.97)');
    const sh0 = pt(front, -cw * .4, BH + CH * .1), sh1 = pt(front, cw * .1, BH + CH * .5);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.1 * z;
    c.beginPath(); c.moveTo(sh0.x, sh0.y); c.lineTo(sh1.x, sh1.y); c.stroke();
    face([pt(-L, W, 0), pt(L, W, 0), pt(L, W, .55), pt(-L, W, .55)], 'rgba(18,14,20,.5)');
    if (this.nf > .3) {
      const n = Math.min(1, this.nf);
      c.fillStyle = `rgba(255,242,204,${.95 * n})`;
      for (const v of [-W * .48, W * .48]) {
        const hp = pt(L * .99 * f, v, BH * .45);
        c.beginPath(); c.arc(hp.x, hp.y, 1.2 * z, 0, 7); c.fill();
      }
      c.fillStyle = `rgba(255,86,74,${.9 * n})`;
      for (const v of [-W * .48, W * .48]) {
        const tp = pt(-L * .99 * f, v, BH * .45);
        c.beginPath(); c.arc(tp.x, tp.y, .95 * z, 0, 7); c.fill();
      }
    }
  }

  drawPed(p) {
    const c = this.ctx, z = this.z;
    const s = this.worldToScreen(p.x, p.y, 0);
    if(z>=.9&&s.x>-32&&s.x<this.w+32&&s.y>-32&&s.y<this.h+32&&SofiaActorSprites.draw(c,SofiaActorSprites.pedestrian(p,this.g,this.pitch,this.nf>.4),s.x,s.y,z*(p.hgt||1)))return;
    const dress=SofiaActorAssets.appearance(p,this.g);
    const umbrella=dress.umbrella&&!(p.photo>0||p.state==='photo');
    const shirt=dress.coat?shadeHex(p.sh,-.16):p.sh;
    const K = 1.32, u = z * K;
    const bob = Math.abs(Math.sin(p.ph)) * .7 * u * (p.idle ? .25 : 1);
    const sw = Math.sin(p.ph) * 1.6 * u * (p.idle ? .22 : 1);
    const base = s.y - bob;
    c.save();
    c.translate(s.x + 1.3 * u, s.y + .5 * u); c.scale(1, .5);
    const gs = c.createRadialGradient(0, 0, 0, 0, 0, 3.6 * u);
    gs.addColorStop(0, 'rgba(18,10,26,.34)'); gs.addColorStop(.65, 'rgba(18,10,26,.14)'); gs.addColorStop(1, 'rgba(18,10,26,0)');
    c.beginPath(); c.arc(0, 0, 3.6 * u, 0, 7); c.fillStyle = gs; c.fill();
    c.restore();
    c.lineCap = 'round';
    c.strokeStyle = p.tr; c.lineWidth = 1.35 * u;
    c.beginPath(); c.moveTo(s.x - .45 * u, base - 2.6 * u); c.lineTo(s.x - .6 * u + sw, s.y - .15 * u); c.stroke();
    c.beginPath(); c.moveTo(s.x + .45 * u, base - 2.6 * u); c.lineTo(s.x + .6 * u - sw, s.y - .15 * u); c.stroke();
    c.strokeStyle = shadeHex(p.tr, -.45); c.lineWidth = .9 * u;
    c.beginPath(); c.moveTo(s.x - .45 * u, base - 1.1 * u); c.lineTo(s.x - .6 * u + sw * .5, s.y - .15 * u); c.stroke();
    c.strokeStyle = shirt; c.lineWidth = (dress.coat?1.32:1.15) * u;
    c.beginPath(); c.moveTo(s.x - 1.5 * u, base - 5.4 * u); c.lineTo(s.x - 2.0 * u, base - 3.0 * u + sw * .35); c.stroke();
    c.beginPath(); c.moveTo(s.x + 1.5 * u, base - 5.4 * u);
    if(umbrella){
      c.lineTo(s.x+2.25*u,base-3.85*u);c.lineTo(s.x+1.9*u,base-5.0*u);
    }else c.lineTo(s.x + 2.0 * u, base - 3.0 * u - sw * .35);
    c.stroke();
    c.strokeStyle = shadeHex(shirt, -.35); c.lineWidth = .85 * u;
    c.beginPath(); c.moveTo(s.x - 1.9 * u, base - 3.2 * u + sw * .3); c.lineTo(s.x - 2.0 * u, base - 3.0 * u + sw * .35); c.stroke();
    const tg = c.createLinearGradient(0, base - 6.0 * u, 0, base - 2.2 * u);
    tg.addColorStop(0, shadeHex(shirt, .16)); tg.addColorStop(1, shadeHex(shirt, -.28));
    c.fillStyle = tg;
    c.beginPath();
    c.moveTo(s.x - 1.55 * u, base - 5.9 * u);
    c.lineTo(s.x + 1.55 * u, base - 5.9 * u);
    const hem=(dress.coat?1.68:1.2)*u,bottom=base-(dress.coat?1.55:2.2)*u;
    c.lineTo(s.x + hem,bottom);
    c.lineTo(s.x - hem,bottom);
    c.closePath(); c.fill();
    c.fillStyle = p.sk;
    c.beginPath(); c.arc(s.x, base - 6.85 * u, 1.45 * u, 0, 7); c.fill();
    c.fillStyle = shadeHex(p.sk, -.22);
    c.beginPath(); c.arc(s.x, base - 6.85 * u, 1.45 * u, Math.PI * .35, Math.PI * .8); c.fill();
    c.fillStyle = p.hr;
    c.beginPath(); c.arc(s.x, base - 7.0 * u, 1.45 * u, Math.PI * 1.02, Math.PI * 1.98); c.fill();
    c.fillStyle = shadeHex(p.hr, .3);
    c.beginPath(); c.arc(s.x - .45 * u, base - 7.5 * u, .55 * u, 0, 7); c.fill();
    if(dress.scarf){
      c.strokeStyle=dress.wool;c.lineWidth=.85*u;
      c.beginPath();c.moveTo(s.x-1.28*u,base-5.9*u);c.lineTo(s.x+.55*u,base-5.54*u);
      c.lineTo(s.x+1.22*u,base-5.96*u);c.moveTo(s.x+.55*u,base-5.54*u);
      c.lineTo(s.x+.78*u,base-4.1*u);c.stroke();
    }
    if(dress.hat&&!umbrella){
      const hat=dress.hat==='beanie'?dress.wool:'#2f2a26';
      c.fillStyle=hat;c.beginPath();c.arc(s.x,base-7.12*u,1.52*u,Math.PI,2*Math.PI);c.fill();
      c.fillStyle=shadeHex(hat,.18);c.fillRect(s.x-1.62*u,base-7.67*u,3.24*u,.62*u);
    }
    if(umbrella){
      // The angled canopy pivots about the raised hand in the same wind
      // as the street-level accessory. Its ribs are visible from above.
      const env=this.g.environment;
      const crosswind=((env?.windEast??.951)-(env?.windSouth??-.309))*Math.SQRT1_2;
      c.save();c.translate(s.x+1.9*u,base-5*u);c.scale(u,u);
      c.rotate(-Math.min(.205,(env?.windMps||0)*.014)*crosswind);
      c.strokeStyle='#59606c';c.lineWidth=.3;c.beginPath();c.moveTo(0,.35);c.lineTo(0,-5.75);c.stroke();
      c.fillStyle=p.sk;c.beginPath();c.arc(0,0,.47,0,7);c.fill();
      c.translate(0,-4.5);
      c.fillStyle=dress.canopy;c.beginPath();c.ellipse(0,0,3.95,2.1,0,0,2*Math.PI);c.fill();
      c.fillStyle=shadeHex(dress.canopy,.2);
      for(let i=0;i<8;i+=2){
        const a=i*Math.PI/4;
        c.beginPath();c.moveTo(0,-1.17);c.ellipse(0,0,3.95,2.1,0,a,a+Math.PI/4);c.closePath();c.fill();
      }
      c.fillStyle='#414853';c.beginPath();c.arc(0,-1.17,.23,0,7);c.fill();
      c.restore();
    }
    if (p.photo > 0) {
      /* camera held up to the face */
      c.fillStyle = '#2b2f38';
      c.fillRect(s.x - 1.5 * u, base - 6.5 * u, 3.0 * u, 2.0 * u);
      c.fillStyle = '#141821';
      c.beginPath(); c.arc(s.x, base - 5.5 * u, .62 * u, 0, 7); c.fill();
      c.fillStyle = 'rgba(190,225,255,.75)';
      c.beginPath(); c.arc(s.x - .2 * u, base - 5.7 * u, .2 * u, 0, 7); c.fill();
      c.strokeStyle = p.sk; c.lineWidth = .95 * u;
      c.beginPath(); c.moveTo(s.x - 1.3 * u, base - 4.6 * u); c.lineTo(s.x - 1.5 * u, base - 6.4 * u); c.stroke();
      c.beginPath(); c.moveTo(s.x + 1.3 * u, base - 4.6 * u); c.lineTo(s.x + 1.5 * u, base - 6.4 * u); c.stroke();
    }
  }

  drawObjects(r) {
    const c = this.ctx, g = this.g, z = this.z;
    this.drawCrosswalks();
    this.drawTramWire(r);
    const list = [];
    for (const b of g.buildings) {
      if (b.x + b.w < r.x0 - 3 || b.x > r.x1 + 3 || b.y + b.h < r.y0 - 3 || b.y > r.y1 + 3) continue;
      list.push({ k: (b.x + b.w - 1) + (b.y + b.h - 1), t: 'b', o: b });
    }
    if (g.rival) {
      for (const b of g.rival.buildings) {
        if (b.x < r.x0 - 3 || b.x > r.x1 + 3 || b.y < r.y0 - 3 || b.y > r.y1 + 3) continue;
        list.push({ k: b.x + b.y, t: 'rb', o: b });
      }
    }
    for (const p of g.props) {
      if (p.x < r.x0 - 1 || p.x > r.x1 + 1 || p.y < r.y0 - 1 || p.y > r.y1 + 1) continue;
      list.push({ k: p.x + p.y, t: 'p', o: p });
    }
    for (const p of this.peds) if (p.state !== 'inside' && p.state !== 'dormant') list.push({ k: p.x + p.y, t: 'ped', o: p });
    for (const f of this.flashes) list.push({ k: f.x + f.y + .01, t: 'flash', o: f });
    for(const signal of Drivers.signals)for(const head of signal.heads){
      const x=head.x,y=head.y;
      if(x<r.x0-2||x>r.x1+2||y<r.y0-2||y>r.y1+2)continue;
      list.push({k:x+y,t:'light',o:{signal,head}});
    }
    for(const t of Trams.list()){
      if(t.x<r.x0-2||t.x>r.x1+2||t.y<r.y0-2||t.y>r.y1+2)continue;
      list.push({k:t.x+t.y,t:'networkTram',o:t});
    }
    list.sort((a, b) => a.k - b.k);
    for (const it of list) {
      if (it.t === 'b') this.drawBuilding(it.o);
      else if (it.t === 'p') this.drawProp(it.o);
      else if (it.t === 'ped') this.drawPed(it.o);
      else if (it.t === 'flash') this.drawFlash(it.o);
      else if (it.t === 'rb') this.drawRivalBuilding(it.o);
      else if (it.t === 'light') this.drawTrafficLight(it.o);
      else if (it.t === 'networkTram') this.drawNetworkTram(it.o);
    }
  }

  /* ---------- overlays ---------- */
  drawBuildBounds() {
    const g = this.g, c = this.ctx, z = this.z;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    const p0 = this.worldToScreen(o, o), p1 = this.worldToScreen(o + s, o);
    const p2 = this.worldToScreen(o + s, o + s), p3 = this.worldToScreen(o, o + s);
    c.save();
    c.setLineDash([9 * z, 7 * z]);
    c.lineDashOffset = -(g.vt * 22) % 1000;
    c.lineWidth = Math.max(1.6, 2.6 * z);
    c.strokeStyle = 'rgba(244,201,106,.9)';
    c.shadowColor = 'rgba(244,201,106,.55)'; c.shadowBlur = 10;
    c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y);
    c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.closePath(); c.stroke();
    c.restore();
  }

  drawSelection() {
    const c = this.ctx, z = this.z;
    if (this.selected) {
      const b = this.selected;
      const pulse = .5 + .5 * Math.sin(this.g.vt * 4);
      c.save();
      c.strokeStyle = `rgba(244,201,106,${.5 + pulse * .45})`;
      c.lineWidth = 2 * z;
      c.shadowColor = 'rgba(244,201,106,.8)'; c.shadowBlur = 10;
      const pts = [
        this.worldToScreen(b.x, b.y), this.worldToScreen(b.x + b.w, b.y),
        this.worldToScreen(b.x + b.w, b.y + b.h), this.worldToScreen(b.x, b.y + b.h)
      ];
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k++) c.lineTo(pts[k].x, pts[k].y);
      c.closePath(); c.stroke();
      c.restore();
    }
    if (this.ghost) {
      const gh = this.ghost;
      const d = BUILDINGS[gh.type];
      const ok = gh.valid;
      const z0 = .25;
      c.save();
      c.fillStyle = ok ? 'rgba(120,220,140,.32)' : 'rgba(255,110,110,.32)';
      const pts = [
        this.worldToScreen(gh.x, gh.y), this.worldToScreen(gh.x + d.size[0], gh.y),
        this.worldToScreen(gh.x + d.size[0], gh.y + d.size[1]), this.worldToScreen(gh.x, gh.y + d.size[1])
      ];
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k++) c.lineTo(pts[k].x, pts[k].y);
      c.closePath(); c.fill();
      c.strokeStyle = ok ? 'rgba(160,240,170,.95)' : 'rgba(255,130,130,.95)';
      c.lineWidth = 2 * z; c.stroke();
      const appearance=buildingAppearance({type:gh.type,x:gh.x,y:gh.y,w:d.size[0],h:d.size[1],variant:0},this.pitch,this.g?.season?.()??1);
      const sp = getSprite(gh.type, d.size[0], d.size[1], 1, false,null,appearance);
      const sx = (gh.x - gh.y) * HW * z + this.cam.x;
      const sy = (gh.x + gh.y) * this.hh * z + this.cam.y;
      c.globalAlpha = .72;
      c.drawImage(sp.cv, sx - sp.ax * z, sy - sp.ay * z, sp.w * z, sp.h * z);
      c.restore();
    }
  }

  /* ---------------- the real city: places, you, your target ---------------- */
  isoRing(cx, cy, rTiles, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI * 2;
      pts.push(this.worldToScreen(cx + Math.cos(a) * rTiles, cy + Math.sin(a) * rTiles, .05));
    }
    return pts;
  }

  drawGeo() {
    const geo = window.SofiaGeo;
    if (!geo || !geo.on || typeof PLACES === 'undefined') return;
    const c = this.ctx;
    const t = performance.now() / 1000;
    const mid = this.screenToWorld(this.w / 2, this.h / 2);
    const reach = 34 / this.z + 6;
    c.save();
    c.lineJoin = 'round';

    for (const p of PLACES) {
      if (Math.abs(p.tile.x - mid.x) > reach || Math.abs(p.tile.y - mid.y) > reach) continue;
      const rT = Math.max(.45, p.r / GEO.mPerTile);
      const pts = this.isoRing(p.tile.x, p.tile.y, rT, 26);
      const isTarget = geo.target === p.id || (!geo.target && geo.targetPlace() === p);
      const can = geo.canVisit(p.id);
      const col = isTarget ? '255,206,110' : (can.ok ? '150,220,180' : '170,170,190');
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.closePath();
      c.fillStyle = `rgba(${col},${isTarget ? .14 : .07})`;
      c.fill();
      c.setLineDash(isTarget ? [7, 5] : [4, 6]);
      c.lineWidth = isTarget ? 2.2 : 1.4;
      c.strokeStyle = `rgba(${col},${isTarget ? .95 : .55})`;
      c.stroke();
      c.setLineDash([]);

      const head = this.worldToScreen(p.tile.x, p.tile.y, .05);
      c.beginPath();
      c.arc(head.x, head.y, isTarget ? 5 : 3.4, 0, Math.PI * 2);
      c.fillStyle = `rgba(${col},.95)`;
      c.fill();
      if (isTarget) {
        c.font = '700 11px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = 'rgba(20,13,28,.85)';
        const label = pick(p.name);
        const wd = c.measureText(label).width;
        c.fillRect(head.x - wd / 2 - 6, head.y - 30, wd + 12, 17);
        c.fillStyle = '#ffd98a';
        c.fillText(label, head.x, head.y - 18);
      }
    }

    /* a dashed line from you to your target */
    const target = geo.targetPlace();
    if (geo.fix && target) {
      const a = this.worldToScreen(geo.fix.tile.x, geo.fix.tile.y, .08);
      const b = this.worldToScreen(target.tile.x, target.tile.y, .08);
      c.setLineDash([9, 8]);
      c.lineWidth = 1.8;
      c.strokeStyle = 'rgba(255,206,110,.45)';
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.setLineDash([]);
    }

    /* you */
    if (geo.fix) {
      const s = this.worldToScreen(geo.fix.tile.x, geo.fix.tile.y, .1);
      const pulse = (Math.sin(t * 2.4) + 1) / 2;
      c.beginPath();
      c.arc(s.x, s.y, 9 + pulse * 9, 0, Math.PI * 2);
      c.fillStyle = `rgba(120,200,255,${.18 - pulse * .1})`;
      c.fill();
      c.beginPath();
      c.arc(s.x, s.y, 5.2, 0, Math.PI * 2);
      c.fillStyle = '#eaf6ff';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(70,150,230,.95)';
      c.stroke();
    }
    c.restore();
  }

  drawBubbles() {
    const c = this.ctx, g = this.g, z = this.z;
    const t = g.vt;
    for (const b of g.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      let res = null, txt = '', state = null;
      if (b.state === 'build') { state = 'build'; }
      else if (d.cat === 'home') {
        if (b.taxAcc >= 1) { res = 'coins'; txt = fmt(Math.floor(b.taxAcc)); state = 'ready'; }
      } else if (d.prod) {
        if (b.state === 'done') { res = d.prod.res; txt = fmt(this.g.prodAmount(b)); state = 'ready'; }
        else if (b.state === 'prod') { state = 'timer'; txt = fmtTurns(this.g.turnsLeft(b.prodEnd)); }
        else { state = 'idle'; }
      }
      if (!state) continue;
      if (state === 'idle') continue;
      const sx = (b.x + b.w / 2 - (b.y + b.h / 2)) * HW * z + this.cam.x;
      const sy = (b.x + b.w / 2 + b.y + b.h / 2) * this.hh * z + this.cam.y;
      const bob = Math.sin(t * 2.4 + b.id) * 2.4 * z;
      const top = sy - (28 + (b.w + b.h) * 9) * z + bob;
      // check on screen
      if (sx < -60 || sx > this.w + 60 || top < -60 || top > this.h + 60) continue;
      const rr = 11 * z;
      const ww = (state === 'timer' || state === 'build') ? 38 * z : 34 * z;
      c.save();
      c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
      c.fillStyle = state === 'ready' ? 'rgba(38,24,48,.94)' : 'rgba(28,18,36,.86)';
      c.beginPath();
      const x0 = sx - ww / 2, y0 = top - rr, w2 = ww, h2 = rr * 2;
      const rad = rr;
      c.moveTo(x0 + rad, y0); c.arcTo(x0 + w2, y0, x0 + w2, y0 + h2, rad);
      c.arcTo(x0 + w2, y0 + h2, x0, y0 + h2, rad); c.arcTo(x0, y0 + h2, x0, y0, rad);
      c.arcTo(x0, y0, x0 + w2, y0, rad); c.closePath();
      c.fill();
      c.strokeStyle = state === 'ready' ? 'rgba(244,201,106,.8)' : 'rgba(255,255,255,.22)';
      c.lineWidth = 1.4 * z; c.stroke();
      c.shadowColor = 'transparent';
      if (res) resGlyph(c, res, x0 + rr * .95, top, 5.4 * z);
      c.fillStyle = state === 'ready' ? '#ffe9b0' : '#e8e0f0';
      c.font = `800 ${7.6 * z}px Nunito`; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(txt, x0 + rr * 1.75, top + .5 * z);
      if (state === 'build') {
        resGlyph(c, 'build', x0 + rr * .95, top, 5.4 * z);
      } else if (state === 'timer') {
        resGlyph(c, 'clock', x0 + rr * .95, top, 5.2 * z);
      }
      c.restore();
    }
  }

  drawFloats() {
    const c = this.ctx, z = this.z;
    for (const f of this.floats) {
      const s = this.worldToScreen(f.x, f.y, 0);
      const p = f.t / (f.spark ? .7 : 1.4);
      c.save();
      c.globalAlpha = 1 - p;
      if (f.spark) {
        c.fillStyle = f.color;
        c.beginPath();
        c.arc(s.x + f.vx * f.t, s.y - f.z * z - f.vy * f.t + 40 * f.t * f.t, 2.2 * z, 0, 7);
        c.fill();
      } else {
        const y = s.y - f.z * z - easeOut(p) * 46 * z;
        c.font = `900 ${13 * z}px Nunito`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 3 * z; c.strokeStyle = 'rgba(20,10,30,.75)';
        c.strokeText(f.text, s.x, y);
        c.fillStyle = f.color;
        c.fillText(f.text, s.x, y);
      }
      c.restore();
    }
  }

  drawWeather() {
    const c = this.ctx;
    if (!this.weatherParts.length) return;
    const atmosphere=this.g.environment?.atmosphere||{};
    const snow=Number.isFinite(atmosphere.snowfall)?atmosphere.snowfall:(this.g.weather==='snow'?1:0);
    const rain=Number.isFinite(atmosphere.rain)?atmosphere.rain:(this.g.weather==='rain'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?atmosphere.storm:(this.g.weather==='storm'?1:0);
    const windMps=Number.isFinite(this.g.environment?.windMps)?Math.max(0,this.g.environment.windMps):2;
    const across=((this.g.environment?.windEast??.951)-(this.g.environment?.windSouth??-.309))*Math.SQRT1_2;
    c.save();
    for (const p of this.weatherParts) {
      if(snow>.005){
        c.globalAlpha=.85*snow;c.fillStyle='rgba(255,255,255,.85)';
        c.beginPath();c.arc(p.x,p.y,1.4*p.s,0,7);c.fill();
      }
      const rainAlpha=.55*rain+.62*storm;
      if(rainAlpha>.005){
        c.globalAlpha=rainAlpha;c.strokeStyle=storm>.5?'rgba(196,222,248,.62)':'rgba(180,215,240,.55)';
        c.lineWidth=1.2+.3*storm;const dx=across*windMps*.29;
        c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x+dx,p.y+(8+5*storm)*p.s);c.stroke();
      }
    }
    c.restore();
  }

  makeBolt() {
    const boltRandom=this._weatherBoltRandom||(this._weatherBoltRandom=rng(0xb017aa));
    const w = this.w, h = this.h;
    const x0 = w * (.15 + boltRandom() * .7);
    const pts = [{ x: x0, y: -10 }];
    let x = x0, y = -10;
    const steps = 7 + ((boltRandom() * 4) | 0);
    const dy = h * (.3 + boltRandom() * .25) / steps;
    for (let i = 0; i < steps; i++) {
      x += (boltRandom() - .5) * w * .12;
      y += dy;
      pts.push({ x, y });
    }
    return pts;
  }

  drawLightning() {
    if ((typeof SofiaWalk !== 'undefined' && SofiaWalk.pose.reducedMotion) || this.flash <= .01 || !this.bolt) return;
    const c = this.ctx, f = this.flash;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(214,226,255,${.26 * f * f})`;
    c.fillRect(0, 0, this.w, this.h);
    if (f > .35) {
      c.strokeStyle = `rgba(236,244,255,${.85 * (f - .35) / .65})`;
      c.lineWidth = 2.2;
      c.lineJoin = 'round';
      c.shadowColor = 'rgba(180,210,255,.9)';
      c.shadowBlur = 16;
      c.beginPath();
      c.moveTo(this.bolt[0].x, this.bolt[0].y);
      for (let i = 1; i < this.bolt.length; i++) c.lineTo(this.bolt[i].x, this.bolt[i].y);
      c.stroke();
    }
    c.restore();
  }

  drawTint() {
    const c = this.ctx;
    const wx = this.g.weather,atmosphere=this.g.environment?.atmosphere||{};
    if (this.snow > .02) {
      c.fillStyle = `rgba(208,228,255,${.09 * this.snow})`;
      c.fillRect(0, 0, this.w, this.h);
    }
    const fog=Number.isFinite(atmosphere.fog)?atmosphere.fog:(wx==='fog'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?atmosphere.storm:(wx==='storm'?1:0);
    if (fog>.005) {
      const fg = c.createLinearGradient(0, 0, 0, this.h);
      fg.addColorStop(0, `rgba(206,212,220,${.30*fog})`);
      fg.addColorStop(.55, `rgba(198,206,214,${.17*fog})`);
      fg.addColorStop(1, `rgba(190,198,208,${.09*fog})`);
      c.fillStyle = fg;
      c.fillRect(0, 0, this.w, this.h);
    }
    if(storm>.005){
      c.fillStyle = `rgba(18,20,38,${.22*storm})`;
      c.fillRect(0, 0, this.w, this.h);
    }
    if (this.nf > .02) {
      c.fillStyle = `rgba(14,10,46,${this.nf * .48})`;
      c.fillRect(0, 0, this.w, this.h);
    }
    const vg = c.createRadialGradient(this.w * .5, this.h * .46, Math.min(this.w, this.h) * .28,
                                      this.w * .5, this.h * .46, Math.max(this.w, this.h) * .78);
    vg.addColorStop(0, 'rgba(8,5,20,0)');
    vg.addColorStop(1, `rgba(8,5,20,${.16 + this.nf * .26})`);
    c.fillStyle = vg;
    c.fillRect(0, 0, this.w, this.h);
    const d = this.g.dayTime();
    if (d > .62 && d < .84) {
      const k = Math.sin(inv(.62, .84, d) * Math.PI);
      const g = c.createLinearGradient(0, 0, 0, this.h);
      g.addColorStop(0, `rgba(255,150,90,${.1 * k})`);
      g.addColorStop(.7, `rgba(255,110,70,0)`);
      c.fillStyle = g; c.fillRect(0, 0, this.w, this.h);
    }
  }

  /* rain leaves the paving glassy */
  drawWet() {
    const wet = Math.max(0, Math.min(1, this.wet || 0));
    if (wet < .002) return;
    const c = this.ctx;
    const storm=this.g.environment?.atmosphere?.storm||0;
    const k = (.11+.05*storm) * wet;
    c.save();
    c.globalCompositeOperation = 'screen';
    const g = c.createLinearGradient(0, this.h * .25, 0, this.h);
    g.addColorStop(0, 'rgba(120,150,190,0)');
    g.addColorStop(.55, `rgba(126,158,196,${k * .7})`);
    g.addColorStop(1, `rgba(150,180,214,${k})`);
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, this.h);
    c.restore();
  }

  /* a soft edge so the eye stays on the city */
  drawVignette() {
    const c = this.ctx;
    if (!this._vig || this._vigW !== this.w || this._vigH !== this.h) {
      const g = c.createRadialGradient(this.w * .5, this.h * .48, Math.min(this.w, this.h) * .28,
                                       this.w * .5, this.h * .48, Math.max(this.w, this.h) * .78);
      g.addColorStop(0, 'rgba(10,6,18,0)');
      g.addColorStop(.7, 'rgba(10,6,18,.10)');
      g.addColorStop(1, 'rgba(10,6,18,.30)');
      this._vig = g; this._vigW = this.w; this._vigH = this.h;
    }
    c.fillStyle = this._vig;
    c.fillRect(0, 0, this.w, this.h);
  }

  draw() {
    SofiaActorAssets.registry.begin();
    const c = this.ctx;
    this.drawSky();
    const r = this.visibleRange();
    this.drawGround(r);
    this.drawMist(r);
    this.drawRealRoads(r);
    this.drawCustomStreets(r);
    this.drawParkingBays(r);
    this.drawRailNetwork(r);
    this.drawRealTraffic();
    this.drawSnow(r);
    this.drawIslandEdge();
    this.drawObjects(r);
    this.drawAerial();
    if (this.showBounds) this.drawBuildBounds();
    this.drawSelection();
    this.drawGeo();
    this.drawBubbles();
    this.drawFloats();
    this.drawWeather();
    this.drawTint();
    this.drawWet();
    this.drawVignette();
    this.drawLightning();
  }
}
