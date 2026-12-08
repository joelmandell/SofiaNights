'use strict';
/* ============================================================
   SofiaNights · traffic on the real streets
   The cars of the board drive the network in roads.js: they keep to
   the right-hand lane of the street they are on, follow it to the
   junction, and pick the next street there — straight on, or a turn
   with the indicator going before the wheel does. A roundabout is a
   loop of edges like any other, so a car circles it until it leaves.
   ============================================================ */

const Drivers = (() => {
  const LANE = 3.25 / 25;          // one lane, in tiles
  const NODE = 1e5;                // endpoints are keyed to a centimetre
  const KINDS = ['sedan', 'hatch', 'sedan', 'hatch', 'van', 'taxi', 'semi', 'sedan'];
  const COLS = ['#e8e4dc', '#b9bfc4', '#2f3a4a', '#c9483c', '#d9b23e', '#7d8288', '#dfe3e6', '#8f5a3c'];

  let nodes = null, edges = null, fleet = [];
  let busRoutes = null, buses = [];
  const CAR_LEN = 4.8 / 25, GAP = 2.2 / 25;     // a car and the gap it leaves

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
      if (!n) nodes.set(k, n = { x: p[0], y: p[1], out: [] });
      return n;
    };
    if (typeof SOFIA_ROADS === 'undefined') return;
    for (const r of SOFIA_ROADS) {
      if (r.c === 'service' || !r.p || r.p.length < 2) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = add(r.p[i]), b = add(r.p[i + 1]);
        if (a === b) continue;
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len < .05) continue;
        const e = { a, b, dx: dx / len, dy: dy / len, len,
                    lanes: Math.max(1, Math.min(4, r.l || 2)),
                    round: !!r.r, one: !!r.o, name: r.n || '' };
        e.rev = { a: b, b: a, dx: -e.dx, dy: -e.dy, len, lanes: e.lanes, round: e.round,
                  one: false, name: e.name, twin: e };
        e.twin = e.rev;
        a.out.push(e);
        if (!r.o) b.out.push(e.rev);
        edges.push(e);
      }
    }
  }

  /* the lane a car sits in: the right-hand one, at the middle of it */
  function laneOffset(e) {
    const lanes = e.lanes;
    const idx = Math.min(lanes - 1, Math.floor(Math.random() * lanes));
    return { idx, off: (idx + .5) * LANE - lanes * LANE / 2 };
  }

  /* where a car is on the board, and which way it points */
  function place(c) {
    const e = c.e;
    const x = e.a.x + e.dx * c.s, y = e.a.y + e.dy * c.s;
    const nx = -e.dy, ny = e.dx;          // right of travel
    return { x: x + nx * c.off, y: y + ny * c.off, ang: Math.atan2(e.dy, e.dx) };
  }

  /* pick the next edge at the junction: straight on if there is one, else a
     turn, and never the street it came down */
  function nextEdge(c) {
    const here = c.e.b, back = c.e.twin;
    const opts = here.out.filter(e => e !== back && e.len > .3);
    if (!opts.length) return null;
    const want = Math.random();
    let best = null, bestScore = -1e9;
    for (const e of opts) {
      const dot = e.dx * c.e.dx + e.dy * c.e.dy;      // 1 straight, 0 square, -1 back
      const score = dot * (want < .55 ? 1 : want < .85 ? .3 : -1) + Math.random() * .35;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function spawn(i) {
    build();
    if (!edges || !edges.length) return null;
    const e = edges[(Math.random() * edges.length) | 0];
    const lane = laneOffset(e);
    const c = { e, s: Math.random() * e.len, off: lane.off, lane: lane.idx,
                v: 6 + Math.random() * 3, turn: 0, blink: 0,
                kind: KINDS[(Math.random() * KINDS.length) | 0],
                col: COLS[(Math.random() * COLS.length) | 0] };
    return c;
  }

  function seed(n) {
    fleet = [];
    for (let i = 0; i < n; i++) {
      const c = spawn(i);
      if (c) fleet.push(c);
    }
  }

  /* a car signals before it turns: the indicator goes on when the junction is
     within a car length and a half, and stays on through the corner */
  /* two cars in one lane keep their distance: a car may not come closer to
     the one ahead than a car and a gap, so a queue forms at a junction
     instead of a pile-up */
  function spaceOut() {
    const byLane = new Map();
    for (const c of fleet) {
      const k = c.e;
      let rec = byLane.get(k);
      if (!rec) byLane.set(k, rec = [[], [], [], []]);
      rec[Math.min(3, c.lane)].push(c);
    }
    for (const rec of byLane.values()) {
      for (const lane of rec) {
        if (lane.length < 2) continue;
        lane.sort((a, b) => b.s - a.s);
        for (let i = 1; i < lane.length; i++) {
          const ahead = lane[i - 1], me = lane[i];
          const room = ahead.s - me.s - CAR_LEN - GAP;
          if (room < 0) me.s = Math.max(0, me.s + room);
        }
      }
    }
  }

  function update(dt) {
    build();
    if (!fleet.length && edges && edges.length) seed(16);
    for (let i = 0; i < fleet.length; i++) {
      const c = fleet[i];
      const left = c.e.len - c.s;
      if (left < 2.2 && !c.chosen) {
        c.next = nextEdge(c);
        c.chosen = true;
        c.turn = c.next ? Math.sign(c.e.dx * c.next.dy - c.e.dy * c.next.dx) : 0;
        c.blink = c.turn ? 1 : 0;
      }
      c.s += c.v * dt;
      if (c.s >= c.e.len) {
        const over = c.s - c.e.len;
        if (!c.next) { const n = spawn(i); if (n) { fleet[i] = n; continue; } c.s = 0; c.chosen = false; continue; }
        c.e = c.next;
        c.s = Math.min(over, c.e.len * .6);
        c.chosen = false;
        c.turn = 0;
        c.blink = 0;
        const lane = laneOffset(c.e);
        c.off = lane.off;
        c.lane = lane.idx;
      }
      if (c.blink) c.blink = (c.blink + dt * 3) % 1;
    }
    spaceOut();
    updateBuses(dt);
  }

  /* ---------- the buses ---------- */
  function polyLen(pts) {
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) n += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    return n;
  }

  /* the bus lines that cross the middle of the board, one path each — the
     two directions of a line are two relations, and a line only needs one
     of them to be driven */
  function buildBuses() {
    if (busRoutes || typeof SOFIA_BUS === 'undefined') return;
    const byNum = new Map();
    for (const r of SOFIA_BUS) {
      if (!r.p || r.p.length < 3) continue;
      let near = false;
      for (const q of r.p) {
        if (Math.abs(q[0] - 48) < 24 && Math.abs(q[1] - 48) < 24) { near = true; break; }
      }
      if (!near) continue;
      const len = polyLen(r.p);
      const cur = byNum.get(r.n);
      if (!cur || len > cur.len) byNum.set(r.n, { num: r.n, pts: r.p, len, stops: r.s || [] });
    }
    busRoutes = [...byNum.values()].sort((a, b) => (a.num.length - b.num.length) || a.num.localeCompare(b.num)).slice(0, 8);
    buses = [];
    for (const r of busRoutes) {
      for (let i = 0; i < 2; i++) {
        buses.push({ r, s: r.len * (i ? .55 : .1), v: 7.5 + Math.random() * 1.5, wait: 0, num: r.num,
                     col: '#2f7a4f', stop: -1 });
      }
    }
  }

  /* a bus keeps to its line, and stands a few seconds at each stop */
  function updateBuses(dt) {
    buildBuses();
    for (const b of buses) {
      if (b.wait > 0) { b.wait -= dt; continue; }
      b.s += b.v * dt;
      if (b.s > b.r.len) b.s -= b.r.len;
      const p = placeBus(b);
      for (let i = 0; i < b.r.stops.length; i++) {
        const st = b.r.stops[i];
        if (i === b.stop) continue;
        if (Math.hypot(st.x - p.x, st.y - p.y) < 1.1) { b.wait = 4; b.stop = i; break; }
      }
      if (Math.hypot(b.r.stops[b.stop] ? b.r.stops[b.stop].x - p.x : 99,
                     b.r.stops[b.stop] ? b.r.stops[b.stop].y - p.y : 99) > 3) b.stop = -1;
    }
  }

  function placeBus(b) {
    const pts = b.r.pts;
    let left = b.s;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dx, dy);
      if (left <= len || i === pts.length - 2) {
        const t = len < 1e-6 ? 0 : Math.min(1, left / len);
        return { x: pts[i][0] + dx * t, y: pts[i][1] + dy * t, ang: Math.atan2(dy, dx) };
      }
      left -= len;
    }
    return { x: pts[0][0], y: pts[0][1], ang: 0 };
  }

  return {
    build, update, seed,
    get fleet() { return fleet; },
    get size() { return fleet.length; },
    get edges() { return edges ? edges.length : 0; },
    get nodes() { return nodes ? nodes.size : 0; },
    get buses() { return buses; },
    get routes() { return busRoutes ? busRoutes.length : 0; },
    get minGap() { return GAP; },
    place, placeBus
  };
})();
