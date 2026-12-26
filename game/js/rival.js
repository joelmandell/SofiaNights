'use strict';
/* ============================================================
   SofiaNights · the rival city
   Plovdiv grows on its own every turn, claiming land and
   raising blocks. It never takes land inside your districts,
   but it will race you for the rest of the map.
   ============================================================ */

const RIVAL_TYPES = ['townhouse', 'panel', 'oldhouse', 'park', 'cafe', 'modern'];

class Rival {
  constructor(game) {
    this.name = bi('Plovdiv', 'Пловдив');
    this.own = new Uint8Array(GRID * GRID);
    this.buildings = [];
    this.core = { x: 74, y: 74 };
    this.pop = 40;
    this.prestige = 50;
    this.expandAt = 120;
    this.mood = 'calm';
    this.last = null;
    if (game) this.seed(game);
  }

  idx(x, y) { return y * GRID + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < GRID && y < GRID; }
  has(x, y) { return this.inside(x, y) && this.own[this.idx(x, y)] === 1; }
  count() { let n = 0; for (let i = 0; i < this.own.length; i++) if (this.own[i]) n++; return n; }
  score() { return Math.round(this.pop + this.prestige * 1.5); }

  canClaim(game, x, y) {
    if (!this.inside(x, y)) return false;
    const k = this.idx(x, y);
    if (this.own[k] || game.blocked[k] || game.occ[k]) return false;
    if (game.road[k] || game.track[k] || StreetGeometry.stationTile(x,y)) return false;
    if (game.unlocked(x, y)) return false;
    return true;
  }

  claim(x, y) { if (this.inside(x, y)) this.own[this.idx(x, y)] = 1; }

  seed(game) {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 4) continue;
        const x = this.core.x + dx, y = this.core.y + dy;
        if (this.canClaim(game, x, y)) { this.claim(x, y); game.removeProps(x, y, 1, 1); }
      }
    }
    this.build(game, 4);
  }

  frontier(game) {
    const out = [];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (!this.own[y * GRID + x]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (this.inside(nx, ny) && !this.own[ny * GRID + nx]) out.push([nx, ny]);
        }
      }
    }
    return out;
  }

  expand(game, n) {
    let added = 0;
    for (let tries = 0; tries < n * 10 && added < n; tries++) {
      const f = this.frontier(game);
      if (!f.length) break;
      const [x, y] = f[(Math.random() * f.length) | 0];
      if (!this.canClaim(game, x, y)) continue;
      this.claim(x, y);
      game.removeProps(x, y, 1, 1);
      added++;
    }
    return added;
  }

  freeTile() {
    const used = new Set(this.buildings.map(b => b.y * GRID + b.x));
    const open = [];
    for (let i = 0; i < this.own.length; i++) {
      if (!this.own[i] || used.has(i)) continue;
      const x = i % GRID, y = (i / GRID) | 0;
      const d = Math.abs(x - this.core.x) + Math.abs(y - this.core.y);
      if (d <= 1) continue;
      open.push([x, y]);
    }
    if (!open.length) return null;
    return open[(Math.random() * open.length) | 0];
  }

  build(game, n) {
    let built = 0;
    for (let tries = 0; tries < n * 14 && built < n; tries++) {
      const t = this.freeTile();
      if (!t) break;
      const type = RIVAL_TYPES[(Math.random() * RIVAL_TYPES.length) | 0];
      this.buildings.push({ x: t[0], y: t[1], type, level: 1 + ((Math.random() * 3) | 0) });
      built++;
    }
    return built;
  }

  at(x, y) {
    for (const b of this.buildings) if (b.x === x && b.y === y) return b;
    return null;
  }

  endTurn(game) {
    const rep = { expanded: 0, built: 0, pop: 0 };
    this.prestige += 2.4 + this.buildings.length * .16;
    this.pop = Math.min(4000, this.pop + 5 + this.buildings.length * .5);
    if (this.prestige >= this.expandAt) {
      this.expandAt += 60;
      rep.expanded = this.expand(game, 5 + Math.min(10, (this.prestige / 90) | 0));
    }
    rep.built = this.build(game, this.prestige > 400 ? 2 : 1);
    rep.pop = Math.round(this.pop);
    this.last = rep;
    return rep;
  }

  /* a rival tile that fell inside your district is up for sale */
  buyoutCost(game, x, y) {
    const base = 160 + this.prestige * .22;
    const b = this.at(x, y);
    return Math.round(base * (b ? 1.6 : 1));
  }

  release(x, y) {
    if (!this.inside(x, y)) return;
    this.own[this.idx(x, y)] = 0;
    this.buildings = this.buildings.filter(b => !(b.x === x && b.y === y));
  }

  /* the streets were laid after this city grew: give back every tile that is
     now a road or a rail, and the blocks that stood on it */
  pruneRoads(game) {
    for (let i = 0; i < this.own.length; i++) {
      if (this.own[i] && (game.road[i] || game.track[i])) this.own[i] = 0;
    }
    this.buildings = this.buildings.filter(b => {
      const k = b.y * GRID + b.x;
      return !game.road[k] && !game.track[k];
    });
  }

  toJSON() {
    const tiles = [];
    for (let i = 0; i < this.own.length; i++) if (this.own[i]) tiles.push(i);
    return {
      pop: this.pop, prestige: this.prestige, expandAt: this.expandAt,
      core: this.core, tiles, buildings: this.buildings
    };
  }

  load(d, game) {
    if (!d) return;
    this.pop = d.pop || 40;
    this.prestige = d.prestige || 60;
    this.expandAt = d.expandAt || 140;
    if (d.core) this.core = d.core;
    this.own.fill(0);
    for (const i of (d.tiles || [])) if (i >= 0 && i < this.own.length) this.own[i] = 1;
    this.buildings = (d.buildings || []).filter(b => b && this.inside(b.x, b.y));
    if (!d.tiles || !d.tiles.length) this.seed(game);
  }
}
