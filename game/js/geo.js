'use strict';
/* ============================================================
   SofiaNights · the real city
   The playable world is pinned to Sofia at a fixed scale: one
   tile is 25 m, the map is 96 tiles across (2.4 km), and tile
   (48, 48) sits on the City Garden. Every place keeps its real
   latitude, longitude and boundary, so a walk down Vitosha
   boulevard is a walk down the same street here.
   ============================================================ */

const GEO = {
  anchor: { lat: 42.6930, lon: 23.3280 },   // City Garden, Sofia
  mPerTile: WorldScale.metresPerTile,
  cx: 48, cy: 48,
  mPerDegLat: 111320
};

/* metres per degree of longitude at our latitude */
function geoMPerLon(lat) {
  return GEO.mPerDegLat * Math.cos((lat == null ? GEO.anchor.lat : lat) * Math.PI / 180);
}

/* real coordinates -> tile coordinates */
function geoToTile(lat, lon) {
  const mN = (lat - GEO.anchor.lat) * GEO.mPerDegLat;
  const mE = (lon - GEO.anchor.lon) * geoMPerLon();
  return { x: GEO.cx + mE / GEO.mPerTile, y: GEO.cy - mN / GEO.mPerTile };
}

/* tile coordinates -> real coordinates */
function tileToGeo(x, y) {
  const mE = (x - GEO.cx) * GEO.mPerTile;
  const mN = (GEO.cy - y) * GEO.mPerTile;
  return { lat: GEO.anchor.lat + mN / GEO.mPerDegLat, lon: GEO.anchor.lon + mE / geoMPerLon() };
}

/* metres between two {lat, lon} points */
function geoDistance(a, b) {
  const R = 6371000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLon = (b.lon - a.lon) * Math.PI / 180;
  const s1 = Math.sin(dLat / 2), s2 = Math.sin(dLon / 2);
  const h = s1 * s1 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* compass bearing from a to b, degrees clockwise from north */
function geoBearing(a, b) {
  const φ1 = a.lat * Math.PI / 180, φ2 = b.lat * Math.PI / 180;
  const dλ = (b.lon - a.lon) * Math.PI / 180;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function geoCompass(bearing) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(((bearing % 360) + 360) % 360 / 45) % 8];
}

/* ============================================================
   The places. `r` is the boundary radius in metres: standing
   inside it counts as being there.
   ============================================================ */
const PLACES = [
  {
    id: 'nevsky', art: 'nevsky', build: 'nevsky', lat: 42.69573, lon: 23.33287, r: 110, reward: 320, xp: 30,
    name: { en: 'Alexander Nevsky Cathedral', bg: 'Храм „Александър Невски“' },
    fact: { en: 'One of the largest Orthodox cathedrals in the world, finished in 1912.', bg: 'Една от най-големите православни катедрали в света, завършена през 1912 г.' }
  },
  {
    id: 'svetasofia', art: 'svetasofia', build: 'svetasofia', lat: 42.69642, lon: 23.33165, r: 70, reward: 260, xp: 24,
    name: { en: 'St Sofia Church', bg: 'Църква „Света София“' },
    fact: { en: 'The 4th-century church that gave the city its name.', bg: 'Църквата от IV век, дала името на града.' }
  },
  {
    id: 'parliament', art: 'parliament', build: 'parliament', lat: 42.69441, lon: 23.33270, r: 80, reward: 240, xp: 22,
    name: { en: 'National Assembly', bg: 'Народно събрание' },
    fact: { en: 'The parliament square is the official centre of Sofia — kilometre zero.', bg: 'Площадът пред парламента е официалният център на София — нулевият километър.' }
  },
  {
    id: 'ndk', art: 'ndk', build: 'ndk', lat: 42.68700, lon: 23.31960, r: 120, reward: 300, xp: 28,
    name: { en: 'NDK', bg: 'НДК' },
    fact: { en: 'The National Palace of Culture has the largest congress hall in the Balkans.', bg: 'Националният дворец на културата има най-голямата конгресна зала на Балканите.' }
  },
  {
    id: 'theatre', art: 'theatre', build: 'theatre', lat: 42.69382, lon: 23.32640, r: 70, reward: 250, xp: 22,
    name: { en: 'Ivan Vazov National Theatre', bg: 'Народен театър „Иван Вазов“' },
    fact: { en: 'The oldest theatre in Bulgaria, opened in 1907.', bg: 'Най-старият театър в България, открит през 1907 г.' }
  },
  {
    id: 'largo', art: 'largo', build: 'largo', lat: 42.69803, lon: 23.32163, r: 90, reward: 220, xp: 20,
    name: { en: 'The Largo & Serdika', bg: 'Ларгото и Сердика' },
    fact: { en: 'Roman Serdika is preserved in the metro station under the Largo.', bg: 'Римска Сердика е запазена в метростанцията под Ларгото.' }
  },
  {
    id: 'halite', art: 'halite', build: 'halite', lat: 42.70090, lon: 23.32220, r: 70, reward: 230, xp: 20,
    name: { en: 'Central Market Hall', bg: 'Централни хали' },
    fact: { en: 'Built in 1911 on the site of the old wooden market.', bg: 'Построени през 1911 г. на мястото на стария дървен пазар.' }
  },
  {
    id: 'garden', art: 'garden', build: 'garden', lat: 42.69480, lon: 23.32720, r: 80, reward: 200, xp: 18,
    name: { en: 'City Garden', bg: 'Градската градина' },
    fact: { en: 'The oldest park in Sofia, laid out in 1872 by the city gardener.', bg: 'Най-старият парк в София, оформен през 1872 г.' }
  },
  {
    id: 'university', art: 'university', build: 'university', lat: 42.69370, lon: 23.33480, r: 110, reward: 280, xp: 26,
    name: { en: 'Sofia University', bg: 'Софийски университет' },
    fact: { en: 'Founded in 1888, the oldest higher school in Bulgaria.', bg: 'Основан през 1888 г. — най-старото висше училище в България.' }
  },
  {
    id: 'borisova', art: 'borisova', build: 'borisova', lat: 42.68720, lon: 23.33900, r: 260, reward: 260, xp: 24,
    name: { en: 'Borisova gradina', bg: 'Борисовата градина' },
    fact: { en: 'Sofia\'s biggest park, with the stadium and the lily pond.', bg: 'Най-големият парк на София — със стадиона и езерото с лилии.' }
  },
  {
    id: 'vitosha', art: 'vitoshapark', build: 'vitoshapark', lat: 42.69280, lon: 23.32080, r: 150, reward: 240, xp: 22,
    name: { en: 'Vitosha Boulevard', bg: 'Витошка' },
    fact: { en: 'The pedestrian heart of the city, with Vitosha mountain at its end.', bg: 'Пешеходното сърце на града, с Витоша в края на булеварда.' }
  },
  {
    id: 'aleko', art: 'kopitoto', build: 'kopitoto', lat: 42.58200, lon: 23.27300, r: 400, reward: 900, xp: 90,
    name: { en: 'Aleko, Vitosha', bg: 'Алеко, Витоша' },
    fact: { en: '1,800 m up the mountain, a cable car ride from the city.', bg: 'На 1800 м по планината, на едно възкачване с лифта от града.' }
  }
];

const PLACE_BY_ID = {};
for (const p of PLACES) {
  PLACE_BY_ID[p.id] = p;
  const t = geoToTile(p.lat, p.lon);
  p.tile = { x: t.x, y: t.y };
  p.mPerTile = GEO.mPerTile;
}

/* ============================================================
   SofiaGeo — where you are, where you may walk, what you earn
   ============================================================ */
const SofiaGeo = {
  key: 'sofia.geo.v1',
  on: false,
  status: 'off',        // off | asking | ok | denied | unavailable | error
  err: '',
  fix: null,            // { lat, lon, acc, ts }
  target: null,         // place id
  visits: {},           // { placeId: [timestamp, ...] }
  lastArrive: null,     // { id, at } so we do not double-award
  centred: false,       // the camera has jumped to you once
  visitsPerDay: 4,
  gapMs: 2 * 3600 * 1000,
  watch: 0,
  game: null,
  onChange: null,
  onArrive: null,

  init(game) {
    this.game = game;
    this.load();
    this.on = !!(game && game.geoOn);
    if (this.on) this.start();
    return this;
  },

  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && d.visits) this.visits = d.visits;
      if (d && typeof d.target === 'string' && PLACE_BY_ID[d.target]) this.target = d.target;
    } catch (e) { /* a broken ledger just starts empty */ }
  },

  save() {
    try {
      localStorage.setItem(this.key, JSON.stringify({ visits: this.visits, target: this.target }));
    } catch (e) { /* storage may be full or blocked */ }
  },

  changed() {
    this.save();
    if (this.onChange) { try { this.onChange(); } catch (e) { } }
  },

  /* ---------------- the switch ---------------- */
  setOn(v) {
    this.on = !!v;
    this.centred = false;
    if (this.game) { this.game.geoOn = this.on; this.game.save(); }
    if (this.on) this.start(); else this.stop();
    this.changed();
  },

  start() {
    this.status = 'asking';
    const native = window.AndroidGeo;
    if (native && native.available && native.available()) {
      native.start();
      if (native.status) {
        const st = native.status();
        if (st === 'denied') { this.status = 'denied'; }
      }
      return;
    }
    if (!navigator.geolocation) { this.status = 'unavailable'; return; }
    if (this.watch) return;
    this.watch = navigator.geolocation.watchPosition(
      pos => this.update(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, Date.now()),
      err => {
        this.status = err && err.code === 1 ? 'denied' : 'error';
        this.err = err && err.message ? err.message : '';
        this.changed();
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
  },

  stop() {
    if (window.AndroidGeo && window.AndroidGeo.available && window.AndroidGeo.available()) {
      try { window.AndroidGeo.stop(); } catch (e) { }
    }
    if (this.watch && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watch);
      this.watch = 0;
    }
    this.status = this.on ? this.status : 'off';
  },

  /* a fix from the native shell, the browser, or a test */
  update(lat, lon, acc, ts) {
    if (typeof lat !== 'number' || typeof lon !== 'number' || !isFinite(lat) || !isFinite(lon)) return null;
    this.fix = { lat, lon, acc: acc || 0, ts: ts || Date.now() };
    this.status = 'ok';
    this.err = '';
    this.fix.tile = geoToTile(lat, lon);
    if (!this.centred && typeof window !== 'undefined' && window.__sn && window.__sn.renderer) {
      window.__sn.renderer.centerOn(this.fix.tile.x, this.fix.tile.y);
      if (typeof Sofia3D !== 'undefined' && Sofia3D.running) Sofia3D.setTarget(this.fix.tile.x, this.fix.tile.y);
      this.centred = true;
    }
    const hit = this.arrive();
    this.changed();
    return hit;
  },

  /* ---------------- places ---------------- */
  place(id) { return PLACE_BY_ID[id] || null; },

  /* the place whose boundary you are standing in, if any */
  placeAt(lat, lon) {
    let best = null, bestD = Infinity;
    for (const p of PLACES) {
      const d = geoDistance({ lat, lon }, p);
      if (d <= p.r && d < bestD) { best = p; bestD = d; }
    }
    return best;
  },

  distanceTo(p) {
    if (!this.fix || !p) return null;
    return geoDistance(this.fix, p);
  },

  bearingTo(p) {
    if (!this.fix || !p) return null;
    return geoBearing(this.fix, p);
  },

  /* ---------------- the visiting rules ---------------- */
  dayStart(now) {
    const d = new Date(now == null ? Date.now() : now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  },

  visitsToday(id, now) {
    const start = this.dayStart(now);
    const list = this.visits[id] || [];
    return list.filter(t => t >= start);
  },

  /* { ok, left, wait, reason } */
  canVisit(id, now) {
    const t = now == null ? Date.now() : now;
    const today = this.visitsToday(id, t);
    const left = Math.max(0, this.visitsPerDay - today.length);
    if (!left) return { ok: false, left: 0, wait: 0, reason: 'spent' };
    const last = today.length ? Math.max.apply(null, today) : 0;
    const wait = last ? Math.max(0, this.gapMs - (t - last)) : 0;
    if (wait > 0) return { ok: false, left, wait, reason: 'cooldown' };
    return { ok: true, left, wait: 0, reason: '' };
  },

  record(id, now) {
    const t = now == null ? Date.now() : now;
    const list = (this.visits[id] || []).filter(x => x >= this.dayStart(t) - 86400000);
    list.push(t);
    this.visits[id] = list.slice(-12);
  },

  /* award the place you are standing in */
  arrive(now) {
    if (!this.fix) return null;
    const p = this.placeAt(this.fix.lat, this.fix.lon);
    if (!p) return null;
    const t = now == null ? Date.now() : now;
    if (this.lastArrive && this.lastArrive.id === p.id && t - this.lastArrive.at < 60000) return null;
    const can = this.canVisit(p.id, t);
    if (!can.ok) return { place: p, granted: false, reason: can.reason, wait: can.wait, left: can.left };
    this.record(p.id, t);
    this.lastArrive = { id: p.id, at: t };
    const g = this.game;
    if (g) {
      g.res.coins += p.reward;
      if (g.stats) g.stats.coinsEarned = (g.stats.coinsEarned || 0) + p.reward;
      g.addXP(p.xp || 20);
      g.save();
    }
    const out = { place: p, granted: true, coins: p.reward, left: this.canVisit(p.id, t).left };
    if (this.onArrive) { try { this.onArrive(out); } catch (e) { } }
    return out;
  },

  /* ---------------- missions ---------------- */
  setTarget(id) {
    this.target = PLACE_BY_ID[id] ? id : null;
    this.changed();
  },

  /* the nearest place you can still visit today */
  nextMission() {
    if (!this.fix) {
      for (const p of PLACES) if (this.canVisit(p.id).ok) return p;
      return null;
    }
    let best = null, bestD = Infinity;
    for (const p of PLACES) {
      if (!this.canVisit(p.id).ok) continue;
      const d = this.distanceTo(p);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  },

  targetPlace() {
    if (this.target) return PLACE_BY_ID[this.target] || null;
    return this.nextMission();
  },

  /* walk there for real, and the landmark is yours to raise on the spot */
  buildHere(p) {
    const g = this.game;
    if (!g || !p || !p.build || !BUILDINGS[p.build]) return { ok: false, reason: 'unknown' };
    const d = BUILDINGS[p.build];
    const w = d.size[0], h = d.size[1];
    const x0 = Math.round(p.tile.x - w / 2), y0 = Math.round(p.tile.y - h / 2);
    /* the real plot may already be built on: settle for the closest free one */
    let x = x0, y = y0, res = null;
    for (let ring = 0; ring < 7 && !res; ring++) {
      for (let j = -ring; j <= ring && !res; j++) {
        for (let i = -ring; i <= ring && !res; i++) {
          if (ring && Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const cx = x0 + i, cy = y0 + j;
          if (g.canPlace(p.build, cx, cy, true) !== true) continue;
          const r = g.place(p.build, cx, cy, true, true);
          if (r.ok) { x = cx; y = cy; res = r; }
        }
      }
    }
    if (!res) return { ok: false, reason: 'occupied' };
    if (res.ok) {
      const b = res.b;
      b.buildEnd = g.turn;
      b.state = 'idle';
      g.recomputeCoverage();
      g.save();
      res.tile = { x, y };
    }
    return res;
  },

  built(p) {
    if (!p || !p.build || !this.game) return false;
    for (const b of this.game.buildings) {
      if (b.type === p.build && Math.abs(b.x - p.tile.x) < 8 && Math.abs(b.y - p.tile.y) < 8) return true;
    }
    return false;
  },

  /* how far outside the drawn map a place is, in tiles */
  inMap(p) {
    return p.tile.x >= 0 && p.tile.y >= 0 && p.tile.x <= 96 && p.tile.y <= 96;
  }
};

if (typeof window !== 'undefined') window.SofiaGeo = SofiaGeo;
