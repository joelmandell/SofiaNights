'use strict';
/* ============================================================
   SofiaNights · world, economy and simulation
   ============================================================ */

const SAVE_KEY = 'sofianights.save.v1';
const CITIZEN_BACKUP_KEY = SAVE_KEY+'.pre-citizens-v1';
// Occupancy uses signed Int32 entries and 0 means unoccupied. Leave room
// for repairs and new construction even when a save has a corrupt high ID.
const MAX_SAVED_BUILDING_ID = 0x7fffffff - GRID*GRID*2;
function restoreBuildingIds(buildings, nextId) {
  const valid=id=>Number.isInteger(id)&&id>0&&id<=MAX_SAVED_BUILDING_ID;
  const used=new Set(),duplicates=new Set();
  let next=valid(nextId)?nextId:1;
  // Reserve every valid saved ID before repairing any earlier missing one.
  const ids=buildings.map(b=>{
    if(!valid(b.id))return null;
    if(used.has(b.id)){duplicates.add(b.id);return null;}
    used.add(b.id);
    next=Math.max(next,b.id+1);
    return b.id;
  });
  for(let i=0;i<ids.length;i++)if(ids[i]===null)ids[i]=next++;
  return {ids,next,duplicates};
}

function preserveMigrationInput(key,raw){
  try{
    if(localStorage.getItem(key)==null)localStorage.setItem(key,raw);
    return true;
  }catch(e){console.warn('migration backup unavailable',e);return false;}
}
const TAX_SCALE = 2.2;
const TURN_SEC = 20;          // game seconds that pass in one turn
const RACE_TARGET = 700;     // prestige needed to win the race
const COV_TYPES = ['water', 'health', 'culture', 'transport', 'safety', 'food'];
const ENV_ATMOSPHERE_KEYS = ['cloud','rain','snowfall','fog','storm'];
const ENV_ATMOSPHERE_TAU = { cloud:3.2, rain:2.2, snowfall:2.2, fog:2.2, storm:1.5 };
// Reproducible offline profiles. Wind values are simulation presets in m/s,
// replaced by a smoothed live observation when that observation is fresh.
const ENV_WEATHER_TARGETS = {
  clear:{snow:0,wet:0,cloud:.55,rain:0,snowfall:0,fog:0,storm:0,windMps:2},
  cloud:{snow:0,wet:0,cloud:.72,rain:0,snowfall:0,fog:0,storm:0,windMps:3.5},
  fog:{snow:0,wet:0,cloud:.18,rain:0,snowfall:0,fog:1,storm:0,windMps:1},
  rain:{snow:0,wet:1,cloud:.88,rain:1,snowfall:0,fog:0,storm:0,windMps:7},
  snow:{snow:1,wet:0,cloud:.8,rain:0,snowfall:1,fog:0,storm:0,windMps:4},
  storm:{snow:0,wet:1,cloud:.95,rain:0,snowfall:0,fog:0,storm:1,windMps:18}
};
// Gameplay weights, not climatological observations. Match the four
// foliage seasons. Only an explicit snow roll adds offline accumulation.
const OFFLINE_WEATHER_WEIGHTS = [
  {clear:43,cloud:28,rain:21,fog:5,storm:3},         // spring
  {clear:66,cloud:18,rain:10,fog:1,storm:5},         // summer
  {clear:36,cloud:31,rain:20,fog:11,storm:2},        // autumn
  {clear:26,cloud:32,rain:9,fog:10,snow:23}          // winter
];
function offlineWeatherAt(seed,turn,season){
  let bits=seed+Math.imul(Math.floor(turn/3),0x9e3779b9);
  bits=Math.imul(bits^(bits>>>16),0x7feb352d);
  bits=Math.imul(bits^(bits>>>15),0x846ca68b);
  let roll=((bits^(bits>>>16))>>>0)*100/4294967296;
  for(const [kind,weight] of Object.entries(OFFLINE_WEATHER_WEIGHTS[season]||OFFLINE_WEATHER_WEIGHTS[0])){
    roll-=weight;
    if(roll<0)return kind;
  }
  return 'clear';
}
// Game climate, not a local forecast. Use the same calendar as dayTime()
// and season(). The daily maximum is in the afternoon and the warmest
// part of the year is in the middle of summer. Snow still needs a snow roll.
function simulatedTemperature(t,kind){
  if(kind==='snow')return -2;
  const seconds=Number.isFinite(t)?t:0;
  const summer=Math.cos((seconds/1200-1.5)*Math.PI*.5);
  const afternoon=Math.cos((seconds/420+.665-.625)*2*Math.PI);
  const base=11+12*summer;
  if(kind==='clear')return base+6*afternoon;
  if(kind==='fog')return base+2*afternoon-3;
  return base+3.5*afternoon-(kind==='rain'||kind==='storm'?3:1);
}
const LIVE_WEATHER_KINDS=new Set(Object.keys(ENV_WEATHER_TARGETS));
function validGameWeatherRecord(w,now=Date.now()){
  return !!(w&&LIVE_WEATHER_KINDS.has(w.kind)&&Number.isFinite(w.temp)&&w.temp>=-100&&w.temp<=70&&
    Number.isFinite(w.feels)&&w.feels>=-100&&w.feels<=70&&typeof w.isDay==='boolean'&&
    Number.isFinite(w.wind)&&w.wind>=0&&w.wind<=250&&Number.isSafeInteger(w.at)&&w.at>=0&&w.at<=now&&
    (w.receivedAt==null||(Number.isSafeInteger(w.receivedAt)&&w.receivedAt>=w.at&&w.receivedAt<=now)));
}

/* Which OSM ways become the streets the player builds along: the real
   arteries, the pedestrian streets, and the residential streets long enough
   to cross a block (more than six tiles, about 150 m). Short residential
   stubs, service alleys and unclassified ways stay decorative (the 2D and 3D
   views still draw them as thin lines). Including every residential way
   doubled the road coverage to ~43% and turned the board into a grey
   checkerboard; dropping them all left the starting district with one
   diagonal avenue and no city. */
function wayLen(r) {
  if (r._len != null) return r._len;
  let L = 0;
  for (let i = 0; i < r.p.length - 1; i++) {
    L += Math.hypot(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]);
  }
  return (r._len = L);
}
function isGameplayRoad(r) {
  /* every OSM street is a street: trunk, primary, secondary, tertiary,
     pedestrian, residential, unclassified. Service ways are parking aisles
     and driveways, not streets: they are drawn as faint paths and do not
     block a plot, so a block can still hold a house. */
  return StreetGeometry.gameplay(r);
}

class Game {
  constructor() { this.reset(); }

  reset() {
    this._saveProtected=false;
    this._lastSaveFailed=false;
    this._pendingBackups=[];
    this.unresolvedPlacementIds=[];
    this.roadRevision = (this.roadRevision || 0) + 1;
    this.citizenRevision=(this.citizenRevision||0)+1;this.citizenLocks=new Map();this._citizenLockSignature='';this.citizenLockRevision=(this.citizenLockRevision||0)+1;
    if(typeof Citizens!=='undefined')Citizens.resetTies(this);
    this.citizenRecords=[];this._citizenOpaqueSet=false;this._citizenOpaque=null;this._citizenLastValid=null;
    this.occ = new Int32Array(GRID * GRID);
    this.road = new Uint8Array(GRID * GRID);
    this.blocked = new Uint8Array(GRID * GRID);
    this.track = new Uint8Array(GRID * GRID);
    this.props = [];
    this.buildings = [];
    this.nextId = 1;
    this.res = { coins: 3000, mats: 240, food: 120, rose: 0 };
    this.materialGiftAt = Date.now();
    this.homeDay=null;
    this.pop = 0;
    this.happiness = 62;
    this.level = 1;
    this.xp = 0;
    this.districtIndex = 0;
    this.stats = { taxCollected: 0, matsCollected: 0, foodCollected: 0, roseCollected: 0, coinsEarned: 0, collected: 0 };
    this.questIndex = 0;
    this.t = 0;
    this.weather = 'clear';
    // Surface accumulation is world simulation state, shared by every view
    // and persisted with the offline city. Values are normalized [0, 1].
    this.environment = {
      snow: 0, wet: 0, revision: 0, temperatureC: null,
      windMps: 2,
      atmosphere: { cloud: .55, rain: 0, snowfall: 0, fog: 0, storm: 0 }
    };
    this.weatherUntil = 90;
    this.weatherSeed = Date.now() >>> 0;
    this.followSofiaWeather = true;
    this.liveWeather = null;   // {kind, temp, isDay, at} from SofiaWeather
    this.eventTimer = 55;
    this.eventHappy = 0;
    this.hunger = 0;
    this.starving = false;
    this.landmarksPlaced = 0;
    this.tutorial = 0;
    /* the pedometer: steps counted, the tenths of a material carried over,
       and whether it is running */
    this.steps = { on: false, total: 0, today: 0, day: '', carry: 0 };
    this.floats = [];
    this.soundOn = true;
    this.geoOn = false;      // real-city walking (see geo.js)
    this.view3d = true;      // the 3D city is the main view
    this.lastSave = 0;
    this.resetting = false;   // a restart suppresses the unload save
    this.turn = 1;
    this.raceOver = null;
    this.cov = {};
    for (const k of COV_TYPES) this.cov[k] = new Float32Array(GRID * GRID);
    this.markTracks();
    this.markRealRoads();
    this.generate();
    this.seedGreenery();
    this.seedCity();
    /* the trees are scattered before the streets are cut, and one standing in
       the middle of the boulevard is a tree in the wrong place */
    this.props = this.props.filter(q => !this.road[this.idx(q.x, q.y)]);
    this.rival = new Rival(this);
    this.recomputeCoverage();
    this.updateHappiness();
  }

  /* ---------------- the tramway ----------------
     The track is real ground: nothing is built on it, and the trees and the
     seeded houses keep off it. It follows the shapes in tramroutes.js, which
     come from the Sofia GTFS feed. */
  markTracks() {
    this.track.fill(0);
    if (typeof TRAM_RAILS === 'undefined') return;
    const R = .58;
    for (const [a, b] of TRAM_RAILS) {
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R));
      const x1 = Math.min(GRID - 1, Math.ceil(Math.max(a[0], b[0]) + R));
      const z0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R));
      const z1 = Math.min(GRID - 1, Math.ceil(Math.max(a[1], b[1]) + R));
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1e-9;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const k = z * GRID + x;
        if (this.track[k]) continue;
        const px = x + .5 - a[0], pz = z + .5 - a[1];
        let t = (px * dx + pz * dz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - dx * t, qz = pz - dz * t;
        if (qx * qx + qz * qz < R * R) this.track[k] = 1;
      }
    }
    if (typeof TRAM_STOPS !== 'undefined') for (const st of TRAM_STOPS) {
      for (let z = Math.max(0, Math.floor(st.y - .9)); z <= Math.min(GRID - 1, Math.ceil(st.y + .9)); z++) {
        for (let x = Math.max(0, Math.floor(st.x - .9)); x <= Math.min(GRID - 1, Math.ceil(st.x + .9)); x++) {
          if (Math.hypot(x + .5 - st.x, z + .5 - st.y) < .9) this.track[z * GRID + x] = 1;
        }
      }
    }
  }

  onTrack(x, y) {
    return x >= 0 && y >= 0 && x < GRID && y < GRID && !!this.track[this.idx(x, y)];
  }

  /* ---------------- the real streets ----------------
     roads.js carries every OSM way that crosses the board, already in tile
     coordinates. Rasterise them once into `realRoad`: the gameplay streets,
     the board and the 3D city all read that one grid, so a plot between two
     real streets is the only place a building can stand. The minor ways
     (service alleys, unnamed lanes) stay off the grid so the blocks between
     the gameplay streets can hold a building; the views still draw them as
     thin decorative lines. */
  markRealRoads() {
    this.realRoad=new Uint8Array(GRID*GRID);
    for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++)if(StreetGeometry.overlaps(x,y))this.realRoad[this.idx(x,y)]=1;
  }

  // Reconstruct the old save's mask only to distinguish painted roads from OSM.
  legacyRoadMask() {
    const mask=new Uint8Array(GRID*GRID);
    if(typeof SOFIA_ROADS==='undefined')return mask;
    /* Bresenham, not a fat brush: one tile per step keeps a diagonal street
       one tile wide, which leaves the blocks between streets buildable */
    const line = (ax, ay, bx, by) => {
      let x0 = Math.round(ax), y0 = Math.round(ay);
      const x1 = Math.round(bx), y1 = Math.round(by);
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      for (;;) {
        if (x0 >= 0 && y0 >= 0 && x0 < GRID && y0 < GRID) mask[y0*GRID+x0]=1;
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    };
    for (const r of SOFIA_ROADS) {
      if (!isGameplayRoad(r)) continue;
      const wide = r.c === 'trunk' || r.c === 'primary';
      const p = r.p;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        line(a[0], a[1], b[0], b[1]);
        /* a boulevard is two tiles wide: a parallel kerb line on one side */
        if (wide) {
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const len = Math.hypot(dx, dy) || 1;
          line(a[0] - dy / len, a[1] + dx / len, b[0] - dy / len, b[1] + dx / len);
        }
      }
    }
    return mask;
  }

  /* the old starting cross, kept only so an old save can tell it from the
     streets the player painted themselves */
  seedRoadTiles() {
    const out = [];
    for (let x = 39; x <= 56; x++) { out.push([x, 47], [x, 48]); }
    for (let y = 39; y <= 56; y++) { out.push([47, y], [48, y]); }
    for (let y = 50; y <= 53; y++) for (let x = 50; x <= 53; x++) out.push([x, y]);
    return out;
  }

  /* ---------------- terrain ---------------- */
  generate() {
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * GRID + x;
        // river Vladaya-ish, curving down the east side
        const rx = 68 + Math.sin(y * 0.085) * 5 + Math.sin(y * 0.03) * 2;
        if (Math.abs(x - rx) < 1.6) this.blocked[i] = 1;
      }
    }
  }

  /* ---------------- greenery ----------------
     The old terrain scattered a tree or bush on one tile in five, so the
     city read as a forest with a few buildings thrown into it. Trees now
     come from two deliberate places: a sparse row along the real streets,
     and parks in open blocks with no street through them. */
  seedGreenery() {
    const used = new Set();
    const isRoad = k => this.realRoad[k] || this.track[k];
    const put = (x, y, h) => {
      const k = this.idx(x, y);
      if (used.has(k) || isRoad(k) || this.blocked[k] || StreetGeometry.stationTile(x,y)) return;
      used.add(k);
      // Include evergreens on the existing tree plots. The seed belongs to
      // the site, so season changes never swap families or move a trunk.
      const kind = h > .93 ? 'chestnut' : h > .82 ? 'pine' : h > .52 ? 'tree' : 'bush';
      this.props.push({ x, y, kind, s: .55 + h * .5, seed: h });
    };
    /* street trees: one every twenty-third street tile, on a free verge */
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      if (!isRoad(this.idx(x, y))) continue;
      if ((x * 7 + y * 11) % 23) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const nk = this.idx(nx, ny);
        if (isRoad(nk) || this.blocked[nk] || used.has(nk)) continue;
        put(nx, ny, hash2(nx * 5 + 1, ny * 7 + 2));
        break;
      }
    }
    /* parks: about one open eight-by-eight block in four */
    for (let by = 0; by < GRID; by += 8) for (let bx = 0; bx < GRID; bx += 8) {
      if (hash2(bx + 11, by + 17) < .74) continue;
      let open = true;
      for (let j = 1; j < 7 && open; j++) for (let i = 1; i < 7; i++) {
        const k = this.idx(bx + i, by + j);
        if (isRoad(k) || this.blocked[k]) { open = false; break; }
      }
      if (!open) continue;
      for (let j = 1; j < 7; j++) for (let i = 1; i < 7; i++) {
        const h = hash2((bx + i) * 13 + 3, (by + j) * 7 + 5);
        if (h < .58) continue;
        put(bx + i, by + j, h);
      }
    }
  }

  /* a deliberate starter street: pick the boulevard through the middle with
     the most free frontage, put the player's first plot at the head of that
     frontage, then a row of houses behind it. The garden and fountain go in
     the block behind the row. This is what the player sees when the city
     opens, instead of a scatter of houses in every gap. */
  seedStarter() {
    const size=this.unlockedSize(),lo=(GRID-size)/2,hi=lo+size;
    const groups=new Map(),all=[];
    for(let y=lo;y<hi;y++)for(let x=lo;x<hi;x++){
      if(!this.spotFree(x,y,1,1,false)||!this.besideRoad(x,y,1,1))continue;
      const f=StreetGeometry.frontage(x+.5,y+.5);
      if(!f||f.gap>1.3)continue;
      const s=f.segment,dir=s.dx<0||Math.abs(s.dx)<1e-6&&s.dy<0?-1:1;
      const ux=s.dx*dir,uy=s.dy*dir;
      const side=Math.sign(-uy*(x+.5-s.a[0])+ux*(y+.5-s.a[1]))||1;
      const q={x,y,ux,uy,side,gap:f.gap,d:Math.hypot(x+.5-48,y+.5-48)};
      const k=(s.r.n||s.r.c)+'|'+side;
      if(!groups.has(k))groups.set(k,[]);groups.get(k).push(q);all.push(q);
    }
    // A compact row along one actual street, rather than rasterised
    // neighbours on unrelated streets. The first plot is always buildable.
    let best=null;
    for(const group of groups.values())for(const anchor of group){
      const row=group.filter(q=>Math.hypot(q.x-anchor.x,q.y-anchor.y)<5.2);
      const score=Math.min(row.length,8)*2-anchor.d*.42-anchor.gap;
      if(!best||score>best.score)best={anchor,row,score};
    }
    if(!best)return;
    const a=best.anchor;
    this.startPlot={x:a.x,y:a.y,w:1,h:1};
    this.removeProps(a.x,a.y,1,1);
    const ordered=best.row.filter(q=>q!==a).sort((p,q)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(q.x-a.x,q.y-a.y));
    for(const q of all.sort((p,q)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(q.x-a.x,q.y-a.y))){
      if(q!==a&&!ordered.includes(q))ordered.push(q);
    }
    const types=['oldhouse','oldhouse','oldhouse','townhouse','townhouse','kiosk','bakery'];
    const row=[];
    for(const type of types){
      const def=BUILDINGS[type];if(!def)continue;
      for(const q of ordered){
        if(Math.hypot(q.x-a.x,q.y-a.y)>7)continue;
        if(q.x<=a.x&&q.x+def.size[0]>a.x&&q.y<=a.y&&q.y+def.size[1]>a.y)continue;
        const placed=this.place(type,q.x,q.y,true,false);
        if(placed.ok){row.push(q);break;}
      }
    }
    // Give open-space features a real plot without sacrificing the starter tile.
    const add=(type,limit)=>{
      const def=BUILDINGS[type];if(!def)return;
      const choices=[];
      for(let y=lo;y<hi;y++)for(let x=lo;x<hi;x++){
        if(x<=a.x&&x+def.size[0]>a.x&&y<=a.y&&y+def.size[1]>a.y)continue;
        if(!this.spotFree(x,y,def.size[0],def.size[1],false))continue;
        const d=Math.hypot(x-a.x,y-a.y);if(d<=limit)choices.push({x,y,d});
      }
      choices.sort((p,q)=>p.d-q.d);
      if(choices.length)this.place(type,choices[0].x,choices[0].y,true,false);
    };
    add('garden',7);add('fountain',8);add('tree',5);add('bench',5);add('lamp',5);
  }

  /* the one plot the game points a new player at: a free two-by-two beside
     a real street, close to the middle, clear of the starter buildings */
  findStartPlot() {
    const o = (GRID - this.unlockedSize()) / 2, s = this.unlockedSize();
    for (let r = 0; r <= 12; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = 48 + dx, y = 48 + dy;
        if (x < o || y < o || x + 1 > o + s || y + 1 > o + s) continue;
        if (!this.spotFree(x, y, 1, 1, false)) continue;
        if (!this.besideRoad(x, y, 1, 1)) continue;
        this.removeProps(x, y, 1, 1);
        return { x, y, w: 1, h: 1 };
      }
    }
    return null;
  }

  seedCity() {
    /* the streets are the real ones; the tram rails are ground too, so a
       street that carries a tram is paved under the rails */
    this.road.set(this.realRoad);
    for (let i = 0; i < this.road.length; i++) if (this.track[i]) this.road[i] = 1;
    this.seedStarter();
    for (const b of this.buildings) { b.state = 'idle'; b.buildEnd = 0; b.taxAcc = 0; }
    this.pop = 18;
    if (!this.startPlot) this.startPlot = this.findStartPlot();
  }

  /* ---------------- helpers ---------------- */
  idx(x, y) { return y * GRID + x; }
  unlockedSize() { return DISTRICTS[this.districtIndex].size; }
  unlocked(x, y) {
    const s = this.unlockedSize();
    const o = (GRID - s) / 2;
    return x >= o && y >= o && x < o + s && y < o + s;
  }
  def(type) { return BUILDINGS[type]; }
  buildingAt(x, y) {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return null;
    const id = this.occ[this.idx(x, y)];
    if (!id) return null;
    for (const b of this.buildings) if (b.id === id) return b;
    return null;
  }
  costOf(d) {
    const c = 1 - this.perk('buildcost');
    return { coins: Math.round((d.cost.coins || 0) * c), mats: Math.round((d.cost.mats || 0) * c) };
  }
  canAfford(c) { return this.res.coins >= (c.coins || 0) && this.res.mats >= (c.mats || 0); }
  pay(c) { this.res.coins -= c.coins || 0; this.res.mats -= c.mats || 0; }

  perk(type) {
    let v = 0;
    const i = this.districtIndex;
    if (type === 'tax') { if (i >= 1) v += .05; if (i >= 7) v += .10; }
    if (type === 'culture' && i >= 2) v += .06;
    if (type === 'buildcost' && i >= 3) v += .08;
    if (type === 'housing' && i >= 4) v += .10;
    if (type === 'produce' && i >= 5) v += .08;
    if (type === 'rose' && i >= 6) v += .15;
    if (type === 'xp' && i >= 8) v += .12;
    if (type === 'happy' && i >= 9) v += .10;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (d && d.bonus && d.bonus.type === type) v += d.bonus.pct / 100;
    }
    return v;
  }

  countBuilt(kind, val) {
    let n = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      if (kind === 'cat' ? d.cat === val : b.type === val) n++;
    }
    return n;
  }

  /* ---------------- placement ---------------- */
  canPlace(type, x, y, anywhere) {
    const d = BUILDINGS[type];
    if (!d) return 'unknown';
    const w = d.size[0], h = d.size[1];
    if (x < 0 || y < 0 || x + w > GRID || y + h > GRID) return 'bounds';
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const k = this.idx(i, j);
        if (!anywhere && !this.unlocked(i, j)) return 'locked';
        if (this.blocked[k]) return 'water';
        if (this.track[k]) return 'tram';
        if (this.road[k] || StreetGeometry.stationTile(i,j)) return 'road';
        if (this.rival && this.rival.has(i, j)) return 'rival';
        if (this.occ[k]) return 'occupied';
      }
    }
    if (d.unique && this.countBuilt('id', type) > 0) return 'unique';
    return true;
  }

  place(type, x, y, free, anywhere) {
    const d = BUILDINGS[type];
    if (!d) return { ok: false, reason: 'unknown' };
    if (d.tile) return this.paint(type, x, y, free);
    const ok = this.canPlace(type, x, y, anywhere);
    if (ok !== true) return { ok: false, reason: ok };
    const cost = this.costOf(d);
    if (!free && !this.canAfford(cost)) return { ok: false, reason: 'cost' };
    if (!free) this.pay(cost);
    const turns = this.turnsFor(d.buildTime || 0);
    const b = {
      id: this.nextId++, type, x, y, w: d.size[0], h: d.size[1], level: 1,
      variant: (hash2(x * 3, y * 7) * (d.cat==='home'||['tree','bench','lamp','tramstop','fountain','garden','park','square'].includes(type)?6:3)) | 0,
      builtTurn: this.turn,
      buildEnd: this.turn + turns,
      state: turns > 0 ? 'build' : 'idle',
      prodEnd: 0, taxAcc: 0, cov: {}
    };
    for (let j = y; j < y + b.h; j++) for (let i = x; i < x + b.w; i++) this.occ[this.idx(i, j)] = b.id;
    this.buildings.push(b);
    this.citizenRevision++;
    if (d.cat === 'landmark') this.landmarksPlaced++;
    this.removeProps(x, y, b.w, b.h);
    if (!free) this.addXP(d.xp || 5);
    this.recomputeCoverage();
    this.updateHappiness();
    if (typeof SFX !== 'undefined') SFX.build();
    return { ok: true, b };
  }

  /* a free footprint that ignores the building itself, used when a save is
     migrated and a building has to be lifted off a street */
  spotFree(x, y, w, h, anywhere) {
    if (x < 0 || y < 0 || x + w > GRID || y + h > GRID) return false;
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const k = this.idx(i, j);
        if (!anywhere && !this.unlocked(i, j)) return false;
        if (this.blocked[k] || this.track[k] || this.road[k] || this.occ[k] || StreetGeometry.stationTile(i,j)) return false;
        if (this.rival && this.rival.has(i, j)) return false;
      }
    }
    return true;
  }

  /* does the footprint touch a street? the tax bonus and the crowd both
     want a door on a real street, so a seeded house looks for one */
  besideRoad(x, y, w, h) {
    for (let j = y - 1; j <= y + h; j++) {
      for (let i = x - 1; i <= x + w; i++) {
        if (i >= x && i < x + w && j >= y && j < y + h) continue;
        if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
        if (this.road[this.idx(i, j)]) return true;
      }
    }
    return false;
  }

  /* the nearest free footprint, preferring one that faces a street */
  findSpot(x, y, w, h, anywhere) {
    let fallback = null;
    for (let r = 0; r <= 18; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = Math.round(x) + dx, ny = Math.round(y) + dy;
          if (!this.spotFree(nx, ny, w, h, anywhere)) continue;
          if (this.besideRoad(nx, ny, w, h)) return { x: nx, y: ny };
          if (!fallback) fallback = { x: nx, y: ny };
        }
      }
      /* give the road-facing search a head start, then settle for the first
         free plot rather than leave a starter building off the map */
      if (fallback && r >= 8) break;
    }
    return fallback;
  }

  placeNear(type, x, y, free, anywhere) {
    const d = BUILDINGS[type];
    if (!d) return { ok: false, reason: 'unknown' };
    const spot = this.findSpot(x, y, d.size[0], d.size[1], anywhere);
    if (!spot) return { ok: false, reason: 'bounds' };
    return this.place(type, spot.x, spot.y, free, anywhere);
  }

  markOcc(b) {
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) {
      if (i >= 0 && j >= 0 && i < GRID && j < GRID) this.occ[this.idx(i, j)] = b.id;
    }
  }

  /* A save from before the real streets may have its city on the old cross.
     Retain the original building if there is no replacement plot. */
  migratePlacement() {
    for (const b of this.buildings) {
      for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) {
        if (i >= 0 && j >= 0 && i < GRID && j < GRID && this.occ[this.idx(i, j)] === b.id) {
          this.occ[this.idx(i, j)] = 0;
        }
      }
      if (this.spotFree(b.x, b.y, b.w, b.h, true)) {
        this.markOcc(b);
        continue;
      }
      const spot = this.findSpot(b.x, b.y, b.w, b.h, true);
      if (spot) { b.x = spot.x; b.y = spot.y; }
      else this.unresolvedPlacementIds.push(b.id);
      this.markOcc(b);
    }
    if (this.rival) this.rival.pruneRoads(this);
    this.props = this.props.filter(q => !this.road[this.idx(q.x, q.y)]);
    this.recomputeCoverage();
    this.updateHappiness();
  }

  /* Version 4 moves only buildings newly intersecting the street geometry.
     Keep all player assets even if a nearby replacement plot cannot be found. */
  reconcileStreetPlacement() {
    for(const b of this.buildings){
      let conflict=false;
      for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)
        if(x>=0&&y>=0&&x<GRID&&y<GRID&&(this.road[this.idx(x,y)]||this.track[this.idx(x,y)]))conflict=true;
      if(!conflict)continue;
      for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)
        if(x>=0&&y>=0&&x<GRID&&y<GRID&&this.occ[this.idx(x,y)]===b.id)this.occ[this.idx(x,y)]=0;
      const anywhere=!this.unlocked(b.x,b.y);
      const q=this.findSpot(b.x,b.y,b.w,b.h,anywhere);
      if(q&&Math.hypot(q.x-b.x,q.y-b.y)<=8){
        b.x=q.x;b.y=q.y;
        this.unresolvedPlacementIds=this.unresolvedPlacementIds.filter(id=>id!==b.id);
      }else if(!this.unresolvedPlacementIds.includes(b.id))this.unresolvedPlacementIds.push(b.id);
      this.markOcc(b);
    }
    if(this.rival)this.rival.pruneRoads(this);
  }

  paint(type, x, y, free) {
    const d = BUILDINGS[type];
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return { ok: false, reason: 'bounds' };
    const k = this.idx(x, y);
    if (!this.unlocked(x, y)) return { ok: false, reason: 'locked' };
    if (this.rival && this.rival.has(x, y)) return { ok: false, reason: 'rival' };
    if (this.blocked[k] || this.occ[k] || StreetGeometry.stationTile(x,y)) return { ok: false, reason: 'occupied' };
    if (this.track[k]) return { ok: false, reason: 'tram' };
    const val = type === 'yellow' ? 2 : 1;
    if (this.road[k] === val) return { ok: false, reason: 'same' };
    const cost = this.costOf(d);
    if (!free && !this.canAfford(cost)) return { ok: false, reason: 'cost' };
    if (!free) { this.pay(cost); this.addXP(1); }
    this.road[k] = val;
    this.roadRevision++;
    this.removeProps(x, y, 1, 1);
    this.updateHappiness();
    return { ok: true };
  }

  removeProps(x, y, w, h) {
    this.props = this.props.filter(p => !(p.x >= x && p.x < x + w && p.y >= y && p.y < y + h));
  }

  canMoveTo(b, x, y) {
    if (x < 0 || y < 0 || x + b.w > GRID || y + b.h > GRID) return 'bounds';
    for (let j = y; j < y + b.h; j++) {
      for (let i = x; i < x + b.w; i++) {
        const k = this.idx(i, j);
        if (!this.unlocked(i, j)) return 'locked';
        if (this.blocked[k]) return 'water';
        if (this.track[k]) return 'tram';
        if (this.road[k] || StreetGeometry.stationTile(i,j)) return 'road';
        if (this.rival && this.rival.has(i, j)) return 'rival';
        const o = this.occ[k];
        if (o && o !== b.id) return 'occupied';
      }
    }
    return true;
  }
  moveBuilding(b, x, y) {
    const can = this.canMoveTo(b, x, y);
    if (can !== true) return { ok: false, reason: can };
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) this.occ[this.idx(i, j)] = 0;
    const address=typeof Citizens!=='undefined'?Citizens.key(b):null;
    b.x = x; b.y = y;
    if(address)Citizens.retarget(this,new Map([[address,b]]));
    this.unresolvedPlacementIds=this.unresolvedPlacementIds.filter(id=>id!==b.id);
    this.citizenRevision++;
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) this.occ[this.idx(i, j)] = b.id;
    this.removeProps(x, y, b.w, b.h);
    this.recomputeCoverage();
    this.updateHappiness();
    return { ok: true };
  }

  demolish(b) {
    const d = BUILDINGS[b.type];
    const refund = Math.round((d.cost.coins || 0) * .35 * b.level);
    this.res.coins += refund;
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) this.occ[this.idx(i, j)] = 0;
    this.buildings = this.buildings.filter(o => o.id !== b.id);
    if(typeof Citizens!=='undefined')Citizens.retarget(this,new Map([[Citizens.key(b),null]]));
    this.unresolvedPlacementIds=this.unresolvedPlacementIds.filter(id=>id!==b.id);
    this.citizenRevision++;
    if (d.cat === 'landmark') this.landmarksPlaced = Math.max(0, this.landmarksPlaced - 1);
    this.recomputeCoverage();
    this.updateHappiness();
    return refund;
  }

  upgradeCost(b) {
    const d = BUILDINGS[b.type];
    const f = .85 * b.level + .2;
    return { coins: Math.round((d.cost.coins || 100) * f), mats: Math.round((d.cost.mats || 0) * f * .8) };
  }
  upgrade(b) {
    if (b.level >= 3) return { ok: false, reason: 'max' };
    const c = this.upgradeCost(b);
    if (!this.canAfford(c)) return { ok: false, reason: 'cost' };
    this.pay(c);
    b.level++;
    b.builtTurn = this.turn;
    b.buildEnd = this.turn + 1;
    b.state = 'build';
    this.citizenRevision++;
    this.recomputeCoverage();
    this.updateHappiness();
    this.addXP(6);
    if (typeof SFX !== 'undefined') SFX.upgrade();
    return { ok: true };
  }

  /* ---------------- coverage & happiness ---------------- */
  recomputeCoverage() {
    for (const k of COV_TYPES) this.cov[k].fill(0);
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d || !d.service) continue;
      const s = d.service;
      const boost = s.type === 'culture' ? this.perk('culture') : 0;
      const cx = b.x + b.w / 2 - .5, cy = b.y + b.h / 2 - .5;
      const R = s.radius;
      for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
        for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
          if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
          const dist = Math.hypot(x - cx, y - cy);
          if (dist > R) continue;
          this.cov[s.type][this.idx(x, y)] += s.value * (1 - .55 * (dist / R)) * (1 + boost);
        }
      }
    }
    // per-home coverage
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d || d.cat !== 'home') continue;
      b.cov = {};
      for (const k of COV_TYPES) {
        let sum = 0, n = 0;
        for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) { sum += this.cov[k][this.idx(i, j)]; n++; }
        b.cov[k] = n ? sum / n : 0;
      }
    }
  }

  capacity() {
    let c = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (d && d.pop) c += d.pop * (1 + .38 * (b.level - 1));
    }
    return Math.round(c * (1 + this.perk('housing')));
  }

  avgCoverage() {
    let n = 0, sum = {};
    for (const k of COV_TYPES) sum[k] = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d || d.cat !== 'home' || !b.cov) continue;
      const w = d.pop || 1;
      n += w;
      for (const k of COV_TYPES) sum[k] += b.cov[k] * w;
    }
    const out = {};
    for (const k of COV_TYPES) out[k] = n ? sum[k] / n : 0;
    return out;
  }

  amenityHappiness() {
    let h = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      if (d.cat === 'park' || d.cat === 'deco' || d.cat === 'landmark') h += (d.happy || 0) * (d.cat === 'landmark' ? 1 : 1) * (1 + .15 * (b.level - 1));
    }
    return h;
  }
  pollution() {
    let p = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (d && (d.cat === 'prod')) p += 1.1;
    }
    return p;
  }

  updateHappiness() {
    const cov = this.avgCoverage();
    const amen = Math.min(46, this.amenityHappiness());
    const pol = Math.min(20, this.pollution() * 1.1);
    const foodOk = this.res.food > 0 || this.starving === false;
    let h = 40
      + cov.culture * .42 + cov.health * .28 + cov.water * .24 + cov.transport * .2 + cov.safety * .15 + cov.food * .18
      + amen - pol
      + (this.starving ? -16 : 4)
      + this.eventHappy;
    h *= 1 + this.perk('happy');
    this.happiness = clamp(h, 5, 100);
    this.covAvg = cov;
  }

  happinessLabel() {
    return this.happiness >= 78 ? 'happy_great' : this.happiness >= 48 ? 'happy_ok' : 'happy_low';
  }

  /* ---------------- economy ---------------- */
  taxRate(b) {
    const d = BUILDINGS[b.type];
    if (!d.tax) return 0;
    const road = this.roadBonus(b);
    const base = d.tax.amount * (1 + .38 * (b.level - 1)) / d.tax.time;
    return base * TAX_SCALE * (1 + this.perk('tax')) * (1 + road) * (.55 + this.happiness / 140);
  }
  roadBonus(b) {
    let n = 0;
    for (let j = b.y - 1; j <= b.y + b.h; j++) {
      for (let i = b.x - 1; i <= b.x + b.w; i++) {
        if (i >= b.x && i < b.x + b.w && j >= b.y && j < b.y + b.h) continue;
        if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
        if (this.road[this.idx(i, j)]) n++;
      }
    }
    return Math.min(.2, n * .035);
  }
  taxCap(b) { const d = BUILDINGS[b.type]; return d.tax.amount * 5; }

  prodAmount(b) {
    const d = BUILDINGS[b.type];
    if (!d.prod) return 0;
    let a = d.prod.amount * (1 + .4 * (b.level - 1));
    if (d.prod.res === 'rose') a *= 1 + this.perk('rose');
    if (d.prod.res === 'food') a *= 1 + this.perk('food');
    return Math.round(a);
  }
  prodSpeed(b) {
    const d = BUILDINGS[b.type];
    let s = 1 + this.perk('produce');
    if (d.prod && d.prod.res === 'rose') s += this.perk('rose') * .5;
    return s;
  }

  productionEndTurn(b) {
    return this.turn + this.turnsFor(BUILDINGS[b.type].prod.time / this.prodSpeed(b));
  }

  productionSchedule() {
    const rows = [];
    for (const b of this.buildings) {
      const prod = BUILDINGS[b.type]?.prod;
      if (!prod || b.state === 'build') continue;
      const amount = this.prodAmount(b);
      rows.push({ id:b.id, type:b.type, x:b.x, y:b.y, state:b.state,
        end:b.state === 'idle' ? this.productionEndTurn(b) : b.prodEnd,
        resource:prod.res, amount, bonus:prod.res === 'rose' ? amount * 9 : 0 });
    }
    return rows.sort((a,b) => a.end - b.end || a.id - b.id);
  }

  startAllProduction() {
    let count = 0;
    for (const b of this.buildings) {
      if (BUILDINGS[b.type]?.prod && this.startProd(b, true)) count++;
    }
    if (count) {
      if (typeof SFX !== 'undefined') SFX.click();
      this.save();
    }
    return count;
  }

  startProd(b, quiet = false) {
    const d = BUILDINGS[b.type];
    if (!d.prod || b.state !== 'idle') return false;
    b.state = 'prod';
    b.prodEnd = this.productionEndTurn(b);
    if (!quiet && typeof SFX !== 'undefined') SFX.click();
    return true;
  }

  collect(b) {
    const d = BUILDINGS[b.type];
    if (!d) return null;
    if (d.cat === 'home') {
      const amt = Math.floor(b.taxAcc);
      if (amt <= 0) return null;
      b.taxAcc -= amt;
      this.res.coins += amt;
      this.stats.taxCollected++;
      this.stats.coinsEarned += amt;
      this.addXP(1);
      if (typeof SFX !== 'undefined') SFX.coin();
      return { res: 'coins', amount: amt };
    }
    if (d.prod && b.state === 'done') {
      const amt = this.prodAmount(b);
      const res = d.prod.res;
      this.res[res] += amt;
      this.stats.collected++;
      this.stats[res + 'Collected'] = (this.stats[res + 'Collected'] || 0) + amt;
      if (res === 'rose') {
        const bonus = amt * 9;
        this.res.coins += bonus;
        this.stats.coinsEarned += bonus;
      }
      b.state = 'idle'; b.prodEnd = 0;
      this.addXP(2);
      if (typeof SFX !== 'undefined') SFX.coin();
      return { res, amount: amt };
    }
    return null;
  }

  collectAll() {
    let n = 0, coins = 0, items = 0;
    for (const b of this.buildings) {
      const r = this.collect(b);
      if (!r) continue;
      n++;
      if (r.res === 'coins') coins += r.amount; else items += r.amount;
    }
    if (n >= 5) {
      const bonus = Math.round(coins * .1);
      if (bonus > 0) { this.res.coins += bonus; coins += bonus; this.stats.coinsEarned += bonus; }
    }
    return { n, coins, items };
  }

  collectibleCount() {
    let n = 0;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      if (d.cat === 'home' && Math.floor(b.taxAcc) >= 1) n++;
      else if (d.prod && b.state === 'done') n++;
    }
    return n;
  }

  addRes(res, n) { this.res[res] = Math.max(0, (this.res[res] || 0) + n); }

  addXP(n) {
    n = Math.round(n * (1 + this.perk('xp')));
    this.xp += n;
    let lv = this.level;
    while (this.xp >= xpForLevel(lv)) { this.xp -= xpForLevel(lv); lv++; }
    if (lv !== this.level) {
      this.level = lv;
      if (typeof UI !== 'undefined') UI.onLevelUp(lv);
      if (typeof SFX !== 'undefined') SFX.level();
    }
  }
  xpProgress() {
    return { cur: this.xp, need: xpForLevel(this.level) };
  }

  expandCost() {
    const d = DISTRICTS[this.districtIndex + 1];
    return d ? { coins: d.cost, level: d.level, name: d.name } : null;
  }
  expand() {
    if (this.districtIndex >= DISTRICTS.length - 1) return { ok: false, reason: 'max' };
    const d = DISTRICTS[this.districtIndex + 1];
    if (this.level < d.level) return { ok: false, reason: 'level' };
    if (this.res.coins < d.cost) return { ok: false, reason: 'cost' };
    this.res.coins -= d.cost;
    this.districtIndex++;
    this.addXP(40);
    this.updateHappiness();
    if (typeof SFX !== 'undefined') SFX.expand();
    return { ok: true, district: d };
  }

  /* ---------------- quests ---------------- */
  currentQuest() {
    return this.questIndex < QUESTS.length ? QUESTS[this.questIndex] : null;
  }
  questProgress(q) {
    return clamp(q.get(this), 0, q.goal);
  }
  claimQuest() {
    const q = this.currentQuest();
    if (!q) return null;
    if (this.questProgress(q) < q.goal) return null;
    const r = q.reward || {};
    if (r.coins) this.res.coins += r.coins;
    if (r.mats) this.res.mats += r.mats;
    if (r.food) this.res.food += r.food;
    if (r.rose) this.res.rose += r.rose;
    if (r.xp) this.addXP(r.xp);
    this.questIndex++;
    if (typeof SFX !== 'undefined') SFX.quest();
    return q;
  }

  /* ---------------- turns ---------------- */
  turnsFor(sec) { return Math.max(0, Math.round((sec || 0) / TURN_SEC)); }
  turnsLeft(endTurn) { return Math.max(0, endTurn - this.turn); }

  prestige() {
    let p = this.level * 10 + Math.floor(this.pop / 8) + Math.floor(this.res.rose / 4);
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (d && d.cat === 'landmark') p += (d.prestige || 10) * b.level;
    }
    return Math.round(p);
  }

  buyout(x, y) {
    if (!this.rival || !this.rival.has(x, y)) return { ok: false, reason: 'none' };
    if (!this.unlocked(x, y)) return { ok: false, reason: 'locked' };
    const cost = this.rival.buyoutCost(this, x, y);
    if (this.res.coins < cost) return { ok: false, reason: 'cost', cost };
    this.res.coins -= cost;
    this.rival.release(x, y);
    this.addXP(8);
    this.save();
    return { ok: true, cost };
  }

  /* one turn: construction, taxes, production, population, the rival */
  endTurn() {
    this.turn++;
    this.t += TURN_SEC;
    const rep = { turn: this.turn, taxes: 0, built: [], done: [], pop: 0, weather: null, rival: null, event: null };

    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      if (b.state === 'build' && this.turn >= b.buildEnd) {
        b.state = 'idle';
        this.citizenRevision++;
        rep.built.push(b);
        if (typeof SFX !== 'undefined') SFX.ready();
      }
      if (b.state === 'prod' && this.turn >= b.prodEnd) {
        b.state = 'done';
        rep.done.push(b);
      }
      if (d.cat === 'home' && b.state !== 'build') {
        const add = Math.max(0, Math.min(this.taxCap(b) - b.taxAcc, this.taxRate(b) * TURN_SEC));
        b.taxAcc += add;
        rep.taxes += add;
      }
    }

    const cap = this.capacity();
    if (cap > this.pop) {
      if (this.happiness > 36 && !this.starving) this.pop = Math.min(cap, this.pop + Math.max(1, cap * .04));
    } else if (this.pop > cap) {
      this.pop = Math.max(cap, this.pop - Math.max(1, cap * .03));
    }

    const need = this.pop * .06;
    if (this.res.food >= need) { this.res.food -= need; this.starving = false; }
    else { this.res.food = 0; this.starving = true; this.pop = Math.max(0, this.pop - this.pop * .02); }

    if (this.turn % 3 === 0) {
      // Keep the offline schedule current even while following Sofia.
      // Only announce a change when simulation controls the actual sky.
      this.weather = offlineWeatherAt(this.weatherSeed,this.turn,this.season());
      if(!this.liveFresh())rep.weather = this._simWeather;
    }
    if (this.turn % 4 === 0) {
      const e = EVENTS[(Math.random() * EVENTS.length) | 0];
      this.eventHappy = (this.eventHappy || 0) * .4 + (e.happy || 0) * .5;
      rep.event = e;
    } else {
      this.eventHappy *= .82;
    }

    if (this.rival) rep.rival = this.rival.endTurn(this);

    this.updateHappiness();
    this.checkRace();
    this.save();
    return rep;
  }

  checkRace() {
    if (this.raceOver) return;
    if (this.prestige() >= RACE_TARGET) this.raceOver = 'win';
    else if (this.rival && this.rival.prestige >= RACE_TARGET) this.raceOver = 'lose';
  }

  /* animation-only tick; the economy advances a turn at a time */
  tick(dt) {
    this.t2 = (this.t2 || 0) + dt;
    this.vt = (this.vt || 0) + dt;
    this.advanceEnvironment(dt);
    this.updateMaterialGift(Date.now());
    if (this.t2 - this.lastSave > 15) { this.lastSave = this.t2; this.save(); }
  }

  advanceEnvironment(dt) {
    const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0;
    if (!seconds) return this.environment;
    const env = this.environment || (this.environment = {
      snow: 0, wet: 0, revision: 0, temperatureC: null, windMps: 2,
      atmosphere: { cloud: .55, rain: 0, snowfall: 0, fog: 0, storm: 0 }
    });
    const liveWeather=this.liveFresh()?this.liveWeather:null;
    const kind=liveWeather?.kind||this._simWeather;
    const target=ENV_WEATHER_TARGETS[kind]||ENV_WEATHER_TARGETS.clear;
    // A few centimetres cover exposed grass. Keep the visual fraction
    // separate from the depth in metres and the atmospheric flake intensity.
    const depth=liveWeather?.snowDepthM;
    const hasDepth=Number.isFinite(depth)&&depth>=0&&depth<=10;
    const snowTarget=hasDepth?Math.min(1,Math.sqrt(depth/.06)):target.snow;
    const targetTemp=liveWeather?.temp??simulatedTemperature(this.t,kind);
    const oldTemp=Number.isFinite(env.temperatureC)?env.temperatureC:null;
    const temperatureC=oldTemp===null?targetTemp:oldTemp+(targetTemp-oldTemp)*(1-Math.exp(-seconds/12));
    const meltTemp=oldTemp===null?temperatureC:(oldTemp+temperatureC)*.5;
    const snowRate=snowTarget>=env.snow ? 1.4 : hasDepth ? .55 :
      meltTemp > 0 ? .025 + meltTemp * .03 : .01;
    const snow=env.snow+(snowTarget-env.snow)*(1-Math.exp(-snowRate*seconds));
    // At positive temperatures route melt into slow-draining water.
    // Integrate the decaying snow supply and drainage together, so fast
    // and slow frames retain the same water at a steady temperature.
    const drainRate=1/18,drain=Math.exp(-seconds*drainRate);
    const deltaRate=snowRate-drainRate;
    const supply=meltTemp>0 ? .85*Math.max(0,env.snow-snowTarget)*snowRate : 0;
    const thaw=supply*drain*(Math.abs(deltaRate)<1e-8?seconds:-Math.expm1(-deltaRate*seconds)/deltaRate);
    const oldMelt=Number.isFinite(env.meltwater)?env.meltwater:0;
    const meltwater=Math.min(1,oldMelt*drain+thaw);
    const wetTarget=Math.max(target.wet,meltwater);
    const wet = env.wet + (wetTarget - env.wet) * (1 - Math.exp(-3.70805020110221 * seconds));
    const current=env.atmosphere||(env.atmosphere={cloud:.55,rain:0,snowfall:0,fog:0,storm:0});
    let atmosphereChanged=false;
    for(const key of ENV_ATMOSPHERE_KEYS){
      const before=Number.isFinite(current[key])?current[key]:(key==='cloud'?.55:0);
      const value=before+(target[key]-before)*(1-Math.exp(-seconds/ENV_ATMOSPHERE_TAU[key]));
      if(Math.abs(value-before)>1e-8)atmosphereChanged=true;
      current[key]=Math.max(0,Math.min(1,value));
    }
    // Open-Meteo reports wind_speed_10m in km/h by default. Keep the shared
    // environment in m/s and ease live samples and deterministic offline
    // weather presets through the same bounded transition.
    const liveWind=liveWeather?liveWeather.wind/3.6:target.windMps;
    const hasWind=Number.isFinite(env.windMps)&&env.windMps>=0&&env.windMps<=70;
    const oldWind=hasWind?env.windMps:2;
    const windMps=oldWind+(liveWind-oldWind)*(1-Math.exp(-seconds/4.5));
    // Meteorological bearings point upwind, clockwise from north.
    // Tile axes point east and south. Ease across north by the short arc.
    const bearing=liveWeather?.windFromDeg;
    const desired=Number.isFinite(bearing)&&bearing>=0&&bearing<=360?bearing%360:252;
    const previous=Number.isFinite(env.windFromDeg)?env.windFromDeg:desired;
    const turn=(desired-previous+540)%360-180;
    const windFromDeg=(previous+turn*(1-Math.exp(-seconds/3))+360)%360;
    const radians=windFromDeg*Math.PI/180;
    const windEast=-Math.sin(radians),windSouth=Math.cos(radians);
    // Integrate in the shared bounded clock, including while indoors.
    const drift=.037*Math.min(24*seconds,liveWind*seconds+
      (oldWind-liveWind)*4.5*(-Math.expm1(-seconds/4.5)));
    const midBearing=(previous+turn*(1-Math.exp(-seconds/6)))*Math.PI/180;
    env.driftX=(env.driftX||0)-drift*Math.sin(midBearing);
    env.driftZ=(env.driftZ||0)+drift*Math.cos(midBearing);
    env.windEast=windEast;env.windSouth=windSouth;
    const tempChanged=temperatureC!==oldTemp&&(temperatureC===null||oldTemp===null||Math.abs(temperatureC-oldTemp)>1e-8);
    const changed=!Number.isFinite(env.windFromDeg)||Math.abs(turn)>1e-6||Math.abs(oldMelt-meltwater)>1e-8||
      Math.abs(snow-env.snow)>1e-8||Math.abs(wet-env.wet)>1e-8||tempChanged||
      !hasWind||Math.abs(windMps-oldWind)>1e-8||atmosphereChanged;
    if (changed) {
      env.snow = Math.max(0, Math.min(1, snow));
      env.wet = Math.max(0, Math.min(1, wet));
      env.windMps=windMps;
      env.windFromDeg=windFromDeg;
      env.meltwater=meltwater;
      env.temperatureC=temperatureC;
      env.revision = Number.isSafeInteger(env.revision) && env.revision < Number.MAX_SAFE_INTEGER ? env.revision + 1 : 1;
    }
    return env;
  }

  updateMaterialGift(now) {
    const interval=10*60*1000;
    if(!Number.isFinite(now)||!Number.isFinite(this.materialGiftAt)||now<this.materialGiftAt){this.materialGiftAt=now;return 0;}
    const count=Math.floor((now-this.materialGiftAt)/interval);
    if(count<=0)return 0;
    const amount=count*50;this.materialGiftAt+=count*interval;this.res.mats+=amount;
    this.stats.giftMats=(this.stats.giftMats||0)+amount;
    this.save();
    if(typeof UI!=='undefined'&&UI.toast&&typeof T==='function')UI.toast(T('material_gift',{n:amount}),'good','sparkle');
    return amount;
  }

  dayTime() { return ((this.t / 420) + .665) % 1; }
  nightFactor() {
    const d = this.dayTime();
    // dusk around .72, dawn around .24
    if (d < .2) return 1;
    if (d < .3) return 1 - (d - .2) / .1;
    if (d < .68) return 0;
    if (d < .8) return (d - .68) / .12;
    return 1;
  }
  season() { return Math.floor(this.t / 1200) % 4; }

  get weather() { return this.liveFresh() ? this.liveWeather.kind : (this._simWeather || 'clear'); }
  set weather(kind) { this._simWeather = LIVE_WEATHER_KINDS.has(kind)?kind:'clear'; }

  liveFresh() {
    const w=this.liveWeather, now=Date.now();
    return !!(this.followSofiaWeather!==false&&validGameWeatherRecord(w,now)&&now-w.at<3*3600*1000);
  }

  setLiveWeather(rec) {
    if(!validGameWeatherRecord(rec))return false;
    this.liveWeather = {
      kind: rec.kind, temp: rec.temp, isDay: !!rec.isDay,
      feels: rec.feels, wind: rec.wind, at: rec.at === 0 ? 0 : (rec.at || Date.now())
    };
    if(Number.isSafeInteger(rec.receivedAt)&&rec.receivedAt>=rec.at&&rec.receivedAt<=Date.now())
      this.liveWeather.receivedAt=rec.receivedAt;
    if(rec.timezone==='Europe/Sofia'&&[7200,10800].includes(rec.utcOffsetSeconds)){
      this.liveWeather.timezone=rec.timezone;
      this.liveWeather.utcOffsetSeconds=rec.utcOffsetSeconds;
    }
    if(Number.isFinite(rec.windFromDeg)&&rec.windFromDeg>=0&&rec.windFromDeg<=360)
      this.liveWeather.windFromDeg=rec.windFromDeg%360;
    if(Number.isFinite(rec.snowDepthM)&&rec.snowDepthM>=0&&rec.snowDepthM<=10)
      this.liveWeather.snowDepthM=rec.snowDepthM;
    return true;

  }

  /* ---------------- persistence ---------------- */
  // A migration backup can finish while the subsequent city write
  // still fails. Report that failure until a complete save succeeds.
  get lastSaveFailed() { return this._lastSaveFailed; }
  save() {
    if (this.resetting||this._saveProtected) return false;
    try {
      // Quota/permission failures must not destroy the only copy of a city.
      if(this._pendingBackups.length){
        this._pendingBackups=this._pendingBackups.filter(({key,raw})=>!preserveMigrationInput(key,raw));
        if(this._pendingBackups.length)return false;
      }
      const data = {
        v: 2, res: this.res, pop: this.pop, level: this.level, xp: this.xp,
        turn: this.turn, raceOver: this.raceOver, rival: this.rival ? this.rival.toJSON() : null,
        districtIndex: this.districtIndex, stats: this.stats, questIndex: this.questIndex,
        t: this.t, weather: this.weather, simWeather: this._simWeather, weatherSeed: this.weatherSeed,
        environment: {
          snow: this.environment.snow, wet: this.environment.wet, revision: this.environment.revision,
          meltwater:this.environment.meltwater,windFromDeg:this.environment.windFromDeg,
          driftX:this.environment.driftX,driftZ:this.environment.driftZ,
          temperatureC:this.environment.temperatureC,windMps: this.environment.windMps,
          atmosphere: { ...(this.environment.atmosphere||{}) }
        },
        tutorial: this.tutorial, soundOn: this.soundOn,
        geoOn: this.geoOn, view3d: this.view3d, steps: this.steps,
        liveWeather: this.liveWeather, followSofiaWeather:this.followSofiaWeather,
        road: Array.from(this.road),
        roadsVersion: 5, buildingIdsVersion: 1, nextId: this.nextId,
        buildings: this.buildings.map(b => ({
          id: b.id, type: b.type, x: b.x, y: b.y, level: b.level, variant: b.variant,
          state: b.state, buildEnd: b.buildEnd, prodEnd: b.prodEnd, taxAcc: b.taxAcc, builtTurn: b.builtTurn
        })),
        materialGiftAt:this.materialGiftAt,homeDay:this.homeDay,
        savedAt: Date.now()
      };
      if(typeof Citizens!=='undefined')Citizens.writeSave(this,data);
      else Object.assign(data,this._unreadCitizenData);
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this._lastSaveFailed=false;
      return true;
    } catch (e) { this._lastSaveFailed=true; console.warn('save failed', e); return false; }
  }

  load() {
    // A failed read or a newer schema must survive the next autosave.
    // Build the replacement world separately, including occupancy and ties.
    this._saveProtected=true;
    try {
      const raw=localStorage.getItem(SAVE_KEY);
      if(raw==null){this._saveProtected=false;return false;}
      const data=JSON.parse(raw);
      if(!data||(data.v!==1&&data.v!==2)||!Array.isArray(data.buildings)||
          data.buildings.length>GRID*GRID||
          (data.buildingIdsVersion!==undefined&&data.buildingIdsVersion!==1))return false;
      for(const b of data.buildings){
        const def=b&&Object.prototype.hasOwnProperty.call(BUILDINGS,b.type)&&BUILDINGS[b.type];
        if(!def||def.tile||!Number.isInteger(b.x)||!Number.isInteger(b.y)||
            b.x<0||b.y<0||b.x+def.size[0]>GRID||b.y+def.size[1]>GRID)return false;
      }
      const draft=Object.create(Game.prototype);
      draft.roadRevision=this.roadRevision;
      draft.citizenRevision=this.citizenRevision;
      draft.citizenLockRevision=this.citizenLockRevision;
      draft.restoreWorld(data);
      const backup=key=>{
        if(!preserveMigrationInput(key,raw))draft._pendingBackups.push({key,raw});
      };
      if((data.roadsVersion||0)<5)backup(SAVE_KEY+'.pre-road-v5');
      if(data.buildingIdsVersion!==1||data.v===1||data.nextId!==draft.nextId||
         data.citizens?.v===1||data.citizens?.v===2)backup(CITIZEN_BACKUP_KEY);
      Object.assign(this,draft);
      if(typeof Citizens!=='undefined')Citizens.adoptTies(this,draft);
      return true;
    } catch (e) {
      console.warn('load failed', e);
      return false;
    }
  }

  restoreWorld(data) {
      this.reset();
      this.buildings = [];
      this.occ.fill(0);
      this.road.fill(0);
      /* a save from before the current street grid carries roads that no
         longer exist (the old cross, or the every-residential grid of 3.20).
         Rebuild those from the real streets instead of keeping the stale
         tiles; only a current save may keep its own road grid. */
      const oldRoads = (data.roadsVersion || 0) < 3;
      if(!oldRoads&&data.road&&data.road.length===this.road.length){
        if((data.roadsVersion||0)<4){
          const old=this.legacyRoadMask();
          for(let i=0;i<this.road.length;i++)if(data.road[i]&&!old[i]&&!this.track[i])this.road[i]=data.road[i];
        }else if((data.roadsVersion||0)===4){
          for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
            const i=this.idx(x,y);if(data.road[i]&&!this.track[i]&&!StreetGeometry.overlaps(x,y,1,1,true))this.road[i]=data.road[i];
          }
        }else this.road.set(data.road);
      }
      for (let i = 0; i < this.road.length; i++) {
        if (this.realRoad[i] || this.track[i]) this.road[i] = 1;
      }
      this.res = Object.assign({ coins: 0, mats: 0, food: 0, rose: 0 }, data.res);
      this.homeDay=typeof Apartment!=='undefined'?Apartment.restore(data.homeDay):null;
      this.materialGiftAt=Number.isFinite(data.materialGiftAt)&&data.materialGiftAt>0?data.materialGiftAt:Date.now();
      this.pop = data.pop || 0;
      this.level = data.level || 1;
      this.xp = data.xp || 0;
      this.districtIndex = clamp(data.districtIndex || 0, 0, DISTRICTS.length - 1);
      this.stats = Object.assign({ taxCollected: 0, matsCollected: 0, foodCollected: 0, roseCollected: 0, coinsEarned: 0, collected: 0 }, data.stats);
      this.questIndex = data.questIndex || 0;
      this.t = data.t || 0;
      this.turn = data.turn || 1;
      this.raceOver = data.raceOver || null;
      this.weather = ['clear','cloud','fog','rain','snow','storm'].includes(data.simWeather) ? data.simWeather : (data.weather || 'clear');
      this.followSofiaWeather=data.followSofiaWeather!==false;
      this.liveWeather=null;
      if(data.liveWeather)this.setLiveWeather(data.liveWeather);
      this.weatherSeed = Number.isInteger(data.weatherSeed) && data.weatherSeed >= 0 && data.weatherSeed <= 0xffffffff
        ? data.weatherSeed : Math.imul(this.turn, 0x9e3779b9) >>> 0;
      const savedEnvironment = data.environment;
      this.environment = {
        snow: Number.isFinite(savedEnvironment?.snow) && savedEnvironment.snow >= 0 && savedEnvironment.snow <= 1 ? savedEnvironment.snow : 0,
        windFromDeg:Number.isFinite(savedEnvironment?.windFromDeg)&&savedEnvironment.windFromDeg>=0&&savedEnvironment.windFromDeg<360?savedEnvironment.windFromDeg:null,
        driftX:Number.isFinite(savedEnvironment?.driftX)&&Math.abs(savedEnvironment.driftX)<1e8?savedEnvironment.driftX:0,
        driftZ:Number.isFinite(savedEnvironment?.driftZ)&&Math.abs(savedEnvironment.driftZ)<1e8?savedEnvironment.driftZ:0,
        meltwater:Number.isFinite(savedEnvironment?.meltwater)&&savedEnvironment.meltwater>=0&&savedEnvironment.meltwater<=1?savedEnvironment.meltwater:0,
        wet: Number.isFinite(savedEnvironment?.wet) && savedEnvironment.wet >= 0 && savedEnvironment.wet <= 1 ? savedEnvironment.wet : 0,
        revision: Number.isSafeInteger(savedEnvironment?.revision) && savedEnvironment.revision >= 0 ? savedEnvironment.revision : 0,
        temperatureC:Number.isFinite(savedEnvironment?.temperatureC)&&savedEnvironment.temperatureC>=-100&&savedEnvironment.temperatureC<=70?savedEnvironment.temperatureC:null,
        windMps:Number.isFinite(savedEnvironment?.windMps)&&savedEnvironment.windMps>=0&&savedEnvironment.windMps<=70?savedEnvironment.windMps:2,
        atmosphere: Object.fromEntries(['cloud','rain','snowfall','fog','storm'].map(key=>[
          key,Number.isFinite(savedEnvironment?.atmosphere?.[key])&&savedEnvironment.atmosphere[key]>=0&&savedEnvironment.atmosphere[key]<=1
            ? savedEnvironment.atmosphere[key] : key==='cloud'?.55:0
        ]))
      };
      if(this.environment.windFromDeg!=null){
        const radians=this.environment.windFromDeg*Math.PI/180;
        this.environment.windEast=-Math.sin(radians);
        this.environment.windSouth=Math.cos(radians);
      }
      this.tutorial = data.tutorial == null ? 99 : data.tutorial;
      this.soundOn = data.soundOn !== false;
      this.geoOn = data.geoOn === true;
      this.steps = Object.assign({ on: false, total: 0, today: 0, day: '', carry: 0 }, data.steps || {});
      this.view3d = data.view3d !== false;
      this.landmarksPlaced = 0;
      const legacy = data.v === 1;
      // Rival buildings live in Rival.own, never in the player's Int32
      // occupancy map. They cannot reserve IDs or satisfy resident addresses.
      const identities=restoreBuildingIds(data.buildings,data.nextId);
      this.nextId=identities.next;
      for (const [i,sb] of data.buildings.entries()) {
        const d = BUILDINGS[sb.type];
        if (!d) continue;
        const b = {
          id: identities.ids[i], type: sb.type, x: sb.x, y: sb.y, w: d.size[0], h: d.size[1],
          level: sb.level || 1, variant: sb.variant || 0,
          builtTurn: sb.builtTurn ?? this.turn,
          buildEnd: legacy ? this.turn + 1 : (sb.buildEnd || 0),
          prodEnd: legacy ? this.turn + 1 : (sb.prodEnd || 0),
          taxAcc: sb.taxAcc || 0,
          state: ['build','prod','done'].includes(sb.state) ? sb.state : 'idle', cov: {}
        };
        if (b.state === 'build' && this.turn >= b.buildEnd) b.state = 'idle';
        if (b.state === 'prod' && this.turn >= b.prodEnd) b.state = 'done';
        for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) this.occ[this.idx(i, j)] = b.id;
        this.buildings.push(b);
        if (d.cat === 'landmark') this.landmarksPlaced++;
      }
      // Resolve old spatial references before street repairs change addresses.
      if(typeof Citizens!=='undefined')Citizens.readSave(this,data,identities.duplicates);
      else this._unreadCitizenData=Object.fromEntries(['citizens','citizenTies','citizenRefs','citizenEntries']
        .filter(k=>Object.prototype.hasOwnProperty.call(data,k)).map(k=>[k,data[k]]));
      if (data.rival) this.rival.load(data.rival, this);
      /* the old city stood on the old cross: put every building back on a
         free plot beside the real streets, and clear the trees that now
         stand in the road */
      if((data.roadsVersion||0)<5){
        const addresses=typeof Citizens!=='undefined'?new Map(this.buildings.map(b=>[Citizens.key(b),b])):null;
        if(oldRoads)this.migratePlacement();
        this.reconcileStreetPlacement();
        if(addresses)Citizens.retarget(this,addresses);
      }
      this.props=this.props.filter(q=>!this.road[this.idx(q.x,q.y)]);
      this.recomputeCoverage();
      this.updateHappiness();
      this.startPlot = this.tutorial < 2 ? this.findStartPlot() : null;
      this.roadRevision++;
  }
}
