'use strict';
/* ============================================================
   SofiaNights · procedural building art
   Each sprite is painted once into an offscreen canvas, then
   blitted every frame. Everything is vector, so it stays crisp.
   ============================================================ */

const SPRITES = {};
function sprite(id, maxH, fn, single) { SPRITES[id] = { maxH, draw: fn, single: !!single }; }

const PAL = {
  wall: '#f3e2c3', wallL: '#e6d3ae', wallD: '#cdb58e', trim: '#fbf4e6',
  roof: '#b4553c', roofD: '#8c3e2e', roofL: '#cb6b4b',
  panel: '#cec7ba', panelL: '#b7af9f', panelD: '#9c9383',
  glass: '#6e8ea8', glassD: '#47606f', glassL: '#a9c4d8',
  wood: '#8a5f3f', woodD: '#66432c', woodL: '#a97c56',
  stone: '#cfc4b0', stoneD: '#a99c86', stoneL: '#e2d8c6',
  metal: '#9aa3ab', metalD: '#6f777e', metalL: '#c2cad0',
  leaf: '#4e8a41', leafD: '#2f5f2c', leafL: '#79b45c',
  gold: '#f6cf74', goldD: '#b9802a',
  dark: '#33232c', water: '#5b8fa8', waterD: '#3d6b82', waterL: '#8fc4d6'
};

const sh = shade;
function L2(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
Pen.prototype.tank = function (cx, cy, z, r, h, col) { return tank(this, cx, cy, z, r, h, col); };

/* ---------- shared pieces ---------- */
function base(p, i, j, w, d, h, wall, o) {
  o = o || {};
  p.box(i - .035, j - .035, w + .07, d + .07, o.plinthH || 2.6, {
    top: o.plinth || '#bdb09a', left: sh(wall, -.34), right: sh(wall, -.42)
  });
  p.box(i, j, w, d, h, { top: sh(wall, .1), left: sh(wall, -.02), right: sh(wall, -.22) }, { stroke: o.stroke });
}
function winR(p, i, j, w, d, z0, z1, cols, rows, o) { p.windows([i + w, j], [i + w, j + d], z0, z1, cols, rows, o); }
function winL(p, i, j, w, d, z0, z1, cols, rows, o) { p.windows([i, j + d], [i + w, j + d], z0, z1, cols, rows, o); }
function roofLines(p, r, n, col) {
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1);
    const a = L2(r.ridgeL, r.fl, t), b = L2(r.ridgeR, r.fr, t);
    p.poly([a, b], null, col, .5);
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(b[0], b[1]); p.c.strokeStyle = col; p.c.lineWidth = .5; p.c.stroke();
  }
}
function balconyR(p, i, j, w, z, u0, u1, col) {
  p.box(i + w, j + u0, .2, u1 - u0, 1.4, { top: sh(col, .2), left: sh(col, -.05), right: sh(col, -.22) });
  p.wall([i + w + .2, j + u0], [i + w + .2, j + u1], 1.4, 5.4, 'rgba(196,226,238,.42)', 'rgba(90,120,135,.35)');
  p.wall([i + w, j + u0], [i + w + .2, j + u0], 1.4, 5.4, 'rgba(196,226,238,.3)');
  p.wall([i + w, j + u1], [i + w + .2, j + u1], 1.4, 5.4, 'rgba(196,226,238,.3)');
}
function awning(p, i, j, w, z, c1, c2, out) {
  out = out || .45;
  const n = 5;
  for (let k = 0; k < n; k++) {
    const u0 = i + (w * k) / n, u1 = i + (w * (k + 1)) / n;
    p.poly([p.P(u0, j, z), p.P(u1, j, z), p.P(u1, j + out, z - 7), p.P(u0, j + out, z - 7)], k % 2 ? c1 : c2);
  }
  p.poly([p.P(i, j + out, z - 7), p.P(i + w, j + out, z - 7), p.P(i + w, j + out, z - 9.5), p.P(i, j + out, z - 9.5)], sh(c1, -.25));
}
function chimney(p, i, j, s, z, col) {
  p.box(i, j, s, s, z, { top: sh(col, .16), left: sh(col, -.02), right: sh(col, -.24) });
  p.box(i - .02, j - .02, s + .04, s + .04, 2, { top: '#3c2d33', left: '#4a3840', right: '#372831' });
}
function tank(p, cx, cy, z, r, h, col) {
  const c = p.c;
  const g = c.createLinearGradient(cx - r, 0, cx + r, 0);
  g.addColorStop(0, sh(col, .3)); g.addColorStop(.4, col); g.addColorStop(1, sh(col, -.3));
  c.fillStyle = g; c.fillRect(cx - r, cy - z - h, r * 2, h);
  c.beginPath(); c.ellipse(cx, cy - z - h, r, r * .34, 0, 0, 7); c.fillStyle = sh(col, .18); c.fill();
  c.strokeStyle = 'rgba(60,45,40,.35)'; c.lineWidth = .6; c.stroke();
  c.beginPath(); c.ellipse(cx, cy - z, r, r * .34, 0, 0, 7); c.strokeStyle = 'rgba(0,0,0,.15)'; c.stroke();
}
function fence(p, i, j, w, d, h, col) {
  const n = Math.max(2, Math.round(w * 4));
  for (let k = 0; k <= n; k++) {
    const u = i + (w * k) / n;
    p.poly([p.P(u, j + d, 0), p.P(u + .05, j + d, 0), p.P(u + .05, j + d, h), p.P(u, j + d, h)], col);
  }
  p.wall([i, j + d], [i + w, j + d], h * .6, h * .72, col);
  p.wall([i, j + d], [i + w, j + d], h * .28, h * .4, col);
}
let CURRENT_PEN = null;
function flag(x, y, h, col) {
  const c = CURRENT_PEN.c;
  c.strokeStyle = '#7b6a58'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke();
  c.beginPath();
  c.moveTo(x, y - h); c.quadraticCurveTo(x + 7, y - h + 2, x + 12, y - h + 1);
  c.lineTo(x + 11, y - h + 8); c.quadraticCurveTo(x + 6, y - h + 9, x, y - h + 7);
  c.closePath();
  c.fillStyle = col || '#f6f1e6'; c.fill();
}
function diamond(p, i, j, w, d, z, fill, stroke) {
  const pts = [p.P(i, j, z), p.P(i + w, j, z), p.P(i + w, j + d, z), p.P(i, j + d, z)];
  p.poly(pts, fill, stroke, .8);
  return pts;
}
function waterTile(p, i, j, w, d, z) {
  const c = p.c;
  const pts = [p.P(i, j, z), p.P(i + w, j, z), p.P(i + w, j + d, z), p.P(i, j + d, z)];
  const top = Math.min(pts[0][1], pts[1][1]), bot = Math.max(pts[2][1], pts[3][1]);
  const g = c.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, PAL.waterL); g.addColorStop(.45, PAL.water); g.addColorStop(1, PAL.waterD);
  p.poly(pts, g, 'rgba(30,60,80,.35)');
  c.save(); c.globalAlpha = .5;
  for (let k = 0; k < 4; k++) {
    const u = .2 + k * .22, v = .3 + (k % 2) * .3;
    const a = p.P(i + w * u, j + d * v, z), b = p.P(i + w * (u + .18), j + d * v, z);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    c.strokeStyle = 'rgba(230,250,255,.5)'; c.lineWidth = 1; c.stroke();
  }
  c.restore();
}
function produceCrate(p, x, y, col) {
  const c = p.c;
  c.fillStyle = PAL.wood; c.fillRect(x - 5, y - 4, 10, 5);
  c.fillStyle = sh(PAL.wood, -.3); c.fillRect(x - 5, y - 1, 10, 1);
  for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x - 3 + k * 2, y - 5.5, 1.8, 0, 7); c.fillStyle = col; c.fill(); }
}

/* ==================== HOMES ==================== */
sprite('oldhouse', 68, (p, w, h, lvl) => {
  const wall = PAL.wall;
  const H = 33 + Math.min(lvl, 3) * 5;
  p.shadow(0, 0, 1, 1, .45);
  base(p, .08, .08, .84, .84, H, wall);
  winL(p, .08, .08, .84, .84, 12, H - 3, 2, 1, { glass: '#5d7a92' });
  winR(p, .08, .08, .84, .84, 12, H - 3, 1, 1, { glass: '#5d7a92' });
  // door
  p.wall([.14, .92], [.36, .92], 0, 12, '#6d4a33', 'rgba(40,24,18,.5)');
  p.wall([.16, .92], [.34, .92], 1.6, 11, '#8a6544');
  p.c.beginPath(); p.c.arc(p.P(.25, .92, 5)[0], p.P(.25, .92, 5)[1], .9, 0, 7); p.c.fillStyle = PAL.gold; p.c.fill();
  // windowsills + flower boxes
  p.poly([p.P(.14, .93, 11), p.P(.36, .93, 11), p.P(.36, .93, 9.5), p.P(.14, .93, 9.5)], '#7d5a3f');
  for (let k = 0; k < 4; k++) { p.c.beginPath(); p.c.arc(p.P(.17 + k * .05, .93, 11)[0], p.P(.17 + k * .05, .93, 11)[1], 1.1, 0, 7); p.c.fillStyle = k % 2 ? '#e8748f' : '#f0b14a'; p.c.fill(); }
  const r = p.gable(.08, .08, .84, .84, H, 11 + Math.min(lvl, 3) * 1.4, {
    top: PAL.roof, front: sh(PAL.roof, .05), side: sh(PAL.roof, -.16), ridge: '#d3785a', eave: 'rgba(40,20,16,.3)'
  });
  roofLines(p, r, 5, 'rgba(120,50,36,.28)');
  chimney(p, .63, .2, .13, 20, '#c4b09a');
  if (lvl >= 2) {
    p.box(.14, .14, .16, .16, 6, { top: PAL.glassL, left: PAL.glass, right: PAL.glassD });
    p.poly([p.P(.14, .14, 6), p.P(.3, .14, 6), p.P(.3, .3, 6), p.P(.14, .3, 6)], PAL.glassL);
  }
  if (lvl >= 3) {
    p.ellipse(p.P(.86, .86, 0)[0], p.P(.86, .86, 0)[1], 5, 2.4, 'rgba(60,40,30,.25)');
    p.tree(p.P(.84, .88, 0)[0], p.P(.84, .88, 0)[1], .8, { c1: '#5b9448', c2: '#356b2e', c3: '#8cc46a' });
  }
});

sprite('townhouse', 86, (p, w, h, lvl) => {
  const wall = '#f6e8cd';
  const H = 46 + Math.min(lvl, 3) * 7;
  p.shadow(0, 0, 1, 1, .5);
  base(p, .06, .06, .88, .88, H, wall);
  // pilasters
  for (const u of [.06, .88]) p.wall([u, .94], [u + .06, .94], 0, H, sh(wall, -.09));
  p.wall([.06, .06], [.06, .94], 0, H, sh(wall, -.2));
  winL(p, .06, .06, .88, .88, 10, H - 4, 2, 2, { glass: '#587491', ww: .6 });
  winR(p, .06, .06, .88, .88, 10, H - 4, 1, 2, { glass: '#587491' });
  // cornice
  p.box(.02, .02, .96, .96, 3, { top: PAL.trim, left: sh(wall, -.16), right: sh(wall, -.3) });
  p.gable(.06, .06, .88, .88, H + 3, 9, { top: sh(PAL.roof, -.06), front: PAL.roof, side: sh(PAL.roof, -.2), ridge: '#d3785a' });
  // balcony on first floor
  balconyR(p, .06, .06, .88, H * .52, .12, .5, '#efe3cd');
  // door
  p.wall([.2, .94], [.42, .94], 0, 13, '#5a3b2a');
  p.wall([.22, .94], [.4, .94], 1.5, 12, '#7d5539');
  p.poly([p.P(.18, .94, 13.6), p.P(.44, .94, 13.6), p.P(.44, .94, 14.6), p.P(.18, .94, 14.6)], PAL.trim);
  p.signLater(p.P(.3, .95, H - 8)[0], p.P(.3, .95, H - 8)[1], '1904', { size: 4.2, bg: 'rgba(60,40,30,.15)', fg: '#6d5136', pad: 1.2 });
  if (lvl >= 3) p.box(.12, .12, .2, .2, 10, { top: PAL.glassL, left: PAL.glass, right: PAL.glassD });
});

sprite('panel', 120, (p, w, h, lvl) => {
  const wall = lvl % 2 ? '#cdc6b9' : '#c7c9c2';
  const floors = 3 + Math.min(lvl, 3);
  const H = 20 + floors * 11;
  p.shadow(0, 0, 2, 2, .55);
  p.box(-.02, -.02, 2.04, 2.04, 4, { top: '#a9a396', left: sh(wall, -.4), right: sh(wall, -.46) });
  base(p, .08, .08, 1.84, 1.84, H, wall);
  winR(p, .08, .08, 1.84, 1.84, 8, H - 4, 5, floors, { glass: '#4f6c86', ww: .62 });
  winL(p, .08, .08, 1.84, 1.84, 8, H - 4, 5, floors, { glass: '#4f6c86', ww: .62 });
  for (let f = 1; f < floors; f += 2) balconyR(p, .08, .08, 1.84, 9 + f * 11, .3, .9, '#b9b2a5');
  p.flatRoof(.08, .08, 1.84, 1.84, H, { top: '#9c9486', left: sh(wall, -.06), right: sh(wall, -.26) });
  // elevator box
  p.box(1.35, .35, .45, .45, 14, { top: '#b3aca0', left: '#9a9387', right: '#857e72' });
  // antenna
  p.c.strokeStyle = '#7d7568'; p.c.lineWidth = 1;
  p.c.beginPath(); p.c.moveTo(p.P(1.6, .6, H + 14)[0], p.P(1.6, .6, H + 14)[1]); p.c.lineTo(p.P(1.6, .6, H + 34)[0], p.P(1.6, .6, H + 34)[1]); p.c.stroke();
  // graffiti / AC units
  for (let k = 0; k < 3; k++) {
    const a = p.P(.3 + k * .5, 1.93, 6 + (k % 2) * 12);
    p.c.fillStyle = '#d8d4c9'; p.c.fillRect(a[0] - 4, a[1] - 3, 8, 6);
    p.c.strokeStyle = 'rgba(80,80,80,.4)'; p.c.strokeRect(a[0] - 4, a[1] - 3, 8, 6);
  }
});

sprite('villa', 76, (p, w, h, lvl) => {
  const wall = '#f7ead0';
  const H = 36 + Math.min(lvl, 3) * 5;
  p.shadow(0, 0, 2, 1, .5);
  // garden
  diamond(p, 0, 0, 2, 1, 0, '#6a9a52');
  p.box(1.05, .1, .85, .8, H, { top: sh(wall, .1), left: sh(wall, -.02), right: sh(wall, -.2) });
  p.box(1.05, .1, .85, .8, 3, { top: PAL.stone, left: sh(wall, -.3), right: sh(wall, -.4) });
  winL(p, 1.05, .1, .85, .8, 9, H - 4, 2, 1, { glass: '#5f7f9a' });
  winR(p, 1.05, .1, .85, .8, 9, H - 4, 1, 1, { glass: '#5f7f9a' });
  p.gable(1.05, .1, .85, .8, H, 10, { top: PAL.roof, front: sh(PAL.roof, .06), side: sh(PAL.roof, -.16) });
  // garage
  p.box(1.15, .55, .35, .28, 12, { top: '#ded5c5', left: '#c9bfae', right: '#b3a897' });
  p.wall([1.15, .83], [1.5, .83], 0, 10, '#8d8378');
  // hedge + tree + pool
  for (let k = 0; k < 4; k++) p.ellipse(p.P(.2 + k * .18, .82, 0)[0], p.P(.2 + k * .18, .82, 0)[1], 5, 3.4, '#3f7a38');
  p.tree(p.P(.35, .3, 0)[0], p.P(.35, .3, 0)[1], .62, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
  waterTile(p, .2, .55, .5, .25, 1.2);
  p.poly([p.P(.2, .8, 0), p.P(.7, .8, 0), p.P(.7, .8, 1.2), p.P(.2, .8, 1.2)], '#d9cdb8');
  if (lvl >= 2) p.box(1.62, .18, .12, .12, H + 14, { top: '#c9b7a2', left: '#ac9782', right: '#8f7a66' });
});

sprite('modern', 130, (p, w, h, lvl) => {
  const floors = 3 + Math.min(lvl, 3);
  const H = 24 + floors * 12;
  p.shadow(0, 0, 2, 2, .55);
  p.box(.02, .02, 1.96, 1.96, 5, { top: '#b7b1a5', left: '#9d978b', right: '#878175' });
  // glass core
  p.box(.18, .18, 1.64, 1.64, H, { top: '#e8e2d8', left: '#dfd8cb', right: '#c3bcae' });
  winR(p, .18, .18, 1.64, 1.64, 8, H - 6, 5, floors, { glass: '#7fa3bd', frame: 'rgba(255,255,255,.5)', ww: .7, wh: .66 });
  winL(p, .18, .18, 1.64, 1.64, 8, H - 6, 5, floors, { glass: '#6d92ad', frame: 'rgba(255,255,255,.4)', ww: .7, wh: .66 });
  // balcony bands
  for (let f = 1; f < floors; f++) {
    const z = 8 + f * ((H - 10) / floors);
    p.wall([.18, 1.82], [1.82, 1.82], z, z + 3, 'rgba(190,215,225,.55)', 'rgba(120,150,165,.3)');
    p.wall([1.82, .18], [1.82, 1.82], z, z + 3, 'rgba(170,200,215,.45)');
  }
  // roof garden
  p.flatRoof(.18, .18, 1.64, 1.64, H, { top: '#8fa06a', left: '#e0d9cc', right: '#c5beb0', parapet: 4 }, { inner: '#6f8f52' });
  for (let k = 0; k < 5; k++) p.tree(p.P(.5 + k * .25, .6 + (k % 2) * .5, H + 4)[0], p.P(.5 + k * .25, .6 + (k % 2) * .5, H + 4)[1], .3, { c1: '#6aa050', c2: '#3d7233', c3: '#96cc74' });
  // wood slats
  p.wall([1.82, .3], [1.82, 1.1], 10, H - 8, 'rgba(160,110,70,.55)');
});

sprite('tower', 168, (p, w, h, lvl) => {
  const floors = 7 + Math.min(lvl, 3) * 2;
  const H = 26 + floors * 10;
  p.shadow(0, 0, 2, 2, .6);
  p.box(.04, .04, 1.92, 1.92, 7, { top: '#a9a397', left: '#938d81', right: '#7e786c' });
  p.box(.2, .2, 1.6, 1.6, H, { top: '#dcd6ca', left: '#d3ccbf', right: '#b6afa1' });
  winR(p, .2, .2, 1.6, 1.6, 10, H - 8, 4, floors, { glass: '#6c90ab', ww: .72, wh: .68 });
  winL(p, .2, .2, 1.6, 1.6, 10, H - 8, 4, floors, { glass: '#5d819c', ww: .72, wh: .68 });
  // vertical accent
  p.wall([1.8, .2], [1.8, .5], 8, H - 4, 'rgba(120,150,168,.5)');
  p.flatRoof(.2, .2, 1.6, 1.6, H, { top: '#c9c2b4', left: '#d7d0c3', right: '#b9b2a4', parapet: 4 });
  p.box(1.15, .5, .35, .35, 12, { top: '#b0a99c', left: '#948d80', right: '#7d766a' });
  p.c.strokeStyle = '#8a8275'; p.c.lineWidth = 1;
  const a = p.P(1.3, .7, H + 12), b = p.P(1.3, .7, H + 34);
  p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(b[0], b[1]); p.c.stroke();
  p.c.fillStyle = '#ff8b6a'; p.c.beginPath(); p.c.arc(b[0], b[1], 1.5, 0, 7); p.c.fill();
});

sprite('dorm', 120, (p, w, h, lvl) => {
  const floors = 4 + Math.min(lvl, 3);
  const H = 22 + floors * 10;
  p.shadow(0, 0, 2, 1, .5);
  base(p, .06, .08, 1.88, .84, H, '#ded6c6');
  winR(p, .06, .08, 1.88, .84, 8, H - 4, 6, floors, { glass: '#5a7a94', ww: .64 });
  winL(p, .06, .08, 1.88, .84, 8, H - 4, 2, floors, { glass: '#5a7a94' });
  p.flatRoof(.06, .08, 1.88, .84, H, { top: '#a8a294', left: '#d6cfc1', right: '#b8b1a3' });
  // painted mural stripe
  p.wall([.06, .92], [1.94, .92], H * .5, H * .5 + 5, 'rgba(214,90,70,.5)');
  p.signLater(p.P(1, .93, H * .5 + 2.5)[0], p.P(1, .93, H * .5 + 2.5)[1], 'СТУДЕНТИ', { size: 4.6, bg: 'rgba(214,90,70,.0)', fg: '#fff4e0', pad: 1 });
  p.box(1.5, .2, .3, .25, 8, { top: '#b3aca0', left: '#968f83', right: '#7f786c' });
});

/* ==================== PRODUCTION ==================== */
sprite('sawmill', 78, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .5);
  diamond(p, 0, 0, 2, 1, 0, '#7f9a5c');
  // open shed
  p.box(.1, .15, 1.1, .7, 24, { top: '#d9cbb0', left: '#c6b695', right: '#a99778' });
  p.wall([.1, .85], [.62, .85], 0, 22, '#8a7357');
  p.wall([.1, .85], [.62, .85], 12, 13, 'rgba(60,40,25,.4)');
  // posts
  for (const u of [.1, .6, 1.1]) p.poly([p.P(u, .86, 0), p.P(u + .06, .86, 0), p.P(u + .06, .86, 24), p.P(u, .86, 24)], '#6d5138');
  p.gable(.06, .1, 1.18, .8, 24, 8, { top: '#7a5a3f', front: '#8d6a4a', side: '#6a4c35' });
  // log pile
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) {
    const x = p.P(1.35 + k * .12, .55, 4 + r * 7);
    p.ellipse(x[0], x[1], 5.5, 3.6, r % 2 ? '#a8794f' : '#96683f');
    p.ellipse(x[0] - 1, x[1] - .6, 2.6, 1.6, '#d2ab7c');
  }
  // saw blade
  const s = p.P(1.55, .2, 16);
  p.c.beginPath(); p.c.arc(s[0], s[1], 9, 0, 7); p.c.fillStyle = '#c3cbd1'; p.c.fill();
  p.c.strokeStyle = '#7d868d'; p.c.lineWidth = 1; p.c.stroke();
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2;
    p.c.beginPath(); p.c.moveTo(s[0] + Math.cos(a) * 9, s[1] + Math.sin(a) * 9);
    p.c.lineTo(s[0] + Math.cos(a) * 11.5, s[1] + Math.sin(a) * 11.5); p.c.stroke();
  }
  p.ellipse(s[0], s[1], 2, 2, '#5f6a72');
  // plank stack
  for (let k = 0; k < 3; k++) {
    const y = p.P(.55 + k * .05, .5, 2 + k * 2.5);
    p.poly([p.P(.5, .45, 2 + k * 2.5), p.P(1.05, .45, 2 + k * 2.5), p.P(1.05, .6, 2 + k * 2.5), p.P(.5, .6, 2 + k * 2.5)], k % 2 ? '#c9a578' : '#bb9465');
  }
});

sprite('quarry', 90, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .4);
  diamond(p, 0, 0, 2, 2, 0, '#a99a83');
  // stepped pit
  const steps = [['#8f8069', .18], ['#7c6e59', .36], ['#6a5c49', .52], ['#584b3b', .66]];
  for (const [col, ins] of steps) diamond(p, ins, ins, 2 - ins * 2, 2 - ins * 2, -.6, col, 'rgba(60,48,36,.25)');
  diamond(p, .72, .72, .56, .56, -.8, '#4d4032');
  // stone blocks
  for (let k = 0; k < 4; k++) {
    const i = .15 + (k % 2) * .22, j = 1.45 + Math.floor(k / 2) * .22;
    p.box(i, j, .2, .2, 9 + (k % 3) * 3, { top: '#cbbfa8', left: '#a99c84', right: '#8d8169' });
  }
  // crane
  const c = p.P(1.55, .3, 0);
  p.c.strokeStyle = '#d9a63e'; p.c.lineWidth = 2.4;
  p.c.beginPath(); p.c.moveTo(c[0], c[1]); p.c.lineTo(c[0], c[1] - 46); p.c.stroke();
  p.c.beginPath(); p.c.moveTo(c[0], c[1] - 44); p.c.lineTo(c[0] - 30, c[1] - 44); p.c.stroke();
  p.c.lineWidth = .9;
  p.c.beginPath(); p.c.moveTo(c[0] - 24, c[1] - 44); p.c.lineTo(c[0] - 24, c[1] - 26); p.c.stroke();
  p.c.fillStyle = '#8d8169'; p.c.fillRect(c[0] - 29, c[1] - 26, 10, 7);
  p.c.strokeStyle = 'rgba(80,60,40,.5)';
  for (let k = 0; k < 5; k++) { p.c.beginPath(); p.c.moveTo(c[0], c[1] - 10 - k * 7); p.c.lineTo(c[0] - 4, c[1] - 14 - k * 7); p.c.stroke(); }
  // gravel pile
  for (let k = 0; k < 5; k++) p.ellipse(p.P(.3 + k * .12, .4 + (k % 2) * .1, 0)[0], p.P(.3 + k * .12, .4 + (k % 2) * .1, 0)[1], 7, 4, '#b9ac95');
});

sprite('brick', 116, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#8b9a6b');
  p.box(.1, .5, 1.8, 1.2, 30, { top: '#b8694f', left: '#a85b43', right: '#8c4634' });
  p.gable(.06, .45, 1.88, 1.3, 30, 12, { top: '#7d4a3a', front: '#8f5540', side: '#6c3e30' });
  // kiln arches
  for (let k = 0; k < 3; k++) {
    const x = p.P(.35 + k * .45, 1.7, 0);
    p.c.beginPath(); p.c.moveTo(x[0] - 7, x[1]); p.c.lineTo(x[0] - 7, x[1] - 9);
    p.c.quadraticCurveTo(x[0], x[1] - 16, x[0] + 7, x[1] - 9); p.c.lineTo(x[0] + 7, x[1]);
    p.c.closePath(); p.c.fillStyle = '#3c2118'; p.c.fill();
    p.c.save(); p.c.globalAlpha = .55; p.c.fillStyle = '#ff9a4a';
    p.c.beginPath(); p.c.arc(x[0], x[1] - 5, 4, 0, 7); p.c.fill(); p.c.restore();
  }
  // brick stacks
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
    p.poly([p.P(1.45 + k * .1, .12 + r * .05, 3 + r * 3), p.P(1.55 + k * .1, .12 + r * .05, 3 + r * 3),
      p.P(1.55 + k * .1, .22 + r * .05, 3 + r * 3), p.P(1.45 + k * .1, .22 + r * .05, 3 + r * 3)], k % 2 ? '#b25f45' : '#a2503a');
  }
  chimney(p, .25, .2, .3, 58, '#a85b43');
  p.c.save(); p.c.globalAlpha = .5; p.smoke(p.P(.4, .35, 58)[0], p.P(.4, .35, 58)[1], .2); p.c.restore();
});

sprite('bakery', 74, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .45);
  base(p, .07, .07, .86, .86, 29, '#f0dcb6');
  awning(p, .07, .93, .86, 21, '#d9613f', '#f6ecd8', .4);
  winL(p, .07, .07, .86, .86, 5, 13, 1, 1, { glass: '#f7cf7a', frame: 'rgba(70,40,20,.5)' });
  // bread in window
  for (let k = 0; k < 3; k++) p.ellipse(p.P(.16 + k * .14, .93, 8.5)[0], p.P(.16 + k * .14, .93, 8.5)[1], 2.6, 1.5, '#e0a94f');
  p.wall([.6, .93], [.78, .93], 0, 12, '#5c3b26');
  p.signLater(p.P(.45, .94, 25)[0], p.P(.45, .94, 25)[1], 'БАНИЦА', { size: 5.4, bg: '#5b2a1c', fg: '#ffd98a', border: 'rgba(255,217,138,.4)' });
  const r = p.gable(.07, .07, .86, .86, 29, 11, { top: PAL.roof, front: sh(PAL.roof, .06), side: sh(PAL.roof, -.18) });
  roofLines(p, r, 4, 'rgba(120,50,36,.3)');
  chimney(p, .66, .2, .14, 20, '#cbb7a0');
  p.c.save(); p.c.globalAlpha = .55; p.smoke(p.P(.73, .27, 40)[0], p.P(.73, .27, 40)[1], .1); p.c.restore();
});

sprite('farm', 70, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .35);
  diamond(p, 0, 0, 2, 2, 0, '#7d9a55');
  // tilled rows
  for (let r = 0; r < 6; r++) {
    const j = .2 + r * .3;
    p.poly([p.P(.12, j, 0), p.P(1.72, j, 0), p.P(1.72, j + .16, 0), p.P(.12, j + .16, 0)], r % 2 ? '#8a6647' : '#7d5b3e');
    for (let k = 0; k < 9; k++) {
      const x = p.P(.2 + k * .17, j + .08, 1);
      p.c.beginPath(); p.c.arc(x[0], x[1], 2.4, 0, 7); p.c.fillStyle = r % 3 === 0 ? '#4f8a3e' : r % 3 === 1 ? '#5d9a45' : '#6aa84f'; p.c.fill();
      if (r % 2 === 0) { p.c.beginPath(); p.c.arc(x[0] + 1.5, x[1] - 1.4, 1.3, 0, 7); p.c.fillStyle = r % 4 === 0 ? '#e2553c' : '#f0b53f'; p.c.fill(); }
    }
  }
  // shed
  p.box(1.42, .1, .5, .42, 18, { top: '#e0cfae', left: '#cdbb98', right: '#b09d7c' });
  p.gable(1.4, .08, .54, .46, 18, 7, { top: '#8a5a3e', front: '#9c6a48', side: '#744a32' });
  p.wall([1.48, .52], [1.68, .52], 0, 10, '#6b4a30');
  // water barrel
  tank(p, p.P(1.2, 1.55, 0)[0], p.P(1.2, 1.55, 0)[1], 0, 5, 10, '#7d6244');
  p.tree(p.P(.28, 1.55, 0)[0], p.P(.28, 1.55, 0)[1], .5, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
});

sprite('dairy', 88, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .45);
  diamond(p, 0, 0, 2, 2, 0, '#82a05c');
  p.box(.15, .35, 1.35, 1.1, 30, { top: '#c96a52', left: '#b95c46', right: '#964634' });
  p.gable(.12, .32, 1.42, 1.16, 30, 14, { top: '#6f4636', front: '#7f5240', side: '#5e3a2c' });
  // white trim
  p.wall([.15, 1.45], [1.5, 1.45], 0, 3, '#f3ead6');
  p.wall([.15, 1.45], [1.5, 1.45], 12, 14, '#f3ead6');
  p.wall([.7, 1.45], [1.0, 1.45], 0, 22, '#f3ead6');
  p.wall([.72, 1.45], [.98, 1.45], 1, 20, '#7d4a36');
  // silo
  tank(p, p.P(1.7, .55, 0)[0], p.P(1.7, .55, 0)[1], 0, 10, 34, '#c3cbd1');
  p.c.beginPath(); p.c.arc(p.P(1.7, .55, 34)[0], p.P(1.7, .55, 34)[1], 10, Math.PI, 0); p.c.fillStyle = '#aeb7be'; p.c.fill();
  // hay bales + cows
  for (let k = 0; k < 3; k++) p.ellipse(p.P(1.2 + k * .18, 1.75, 3)[0], p.P(1.2 + k * .18, 1.75, 3)[1], 5.5, 3, '#d9bb6a');
  p.ellipse(p.P(.55, 1.8, 0)[0], p.P(.55, 1.8, 0)[1], 5, 3, '#f0ece4');
  p.ellipse(p.P(.55, 1.72, 0)[0], p.P(.55, 1.72, 0)[1], 3, 2, '#3a3336');
});

sprite('rosegarden', 66, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .35);
  diamond(p, 0, 0, 2, 2, 0, '#6f9a52');
  for (let r = 0; r < 5; r++) {
    const j = .22 + r * .34;
    p.poly([p.P(.15, j, 0), p.P(1.8, j, 0), p.P(1.8, j + .1, 0), p.P(.15, j + .1, 0)], 'rgba(120,90,60,.35)');
    for (let k = 0; k < 7; k++) {
      const x = p.P(.28 + k * .22, j + .16, 2);
      p.c.beginPath(); p.c.arc(x[0], x[1], 3.6, 0, 7); p.c.fillStyle = k % 2 ? '#4f8a3e' : '#5d9a45'; p.c.fill();
      for (let b = 0; b < 3; b++) {
        p.c.beginPath(); p.c.arc(x[0] - 2 + b * 2, x[1] - 2.6 + (b % 2) * 1.4, 1.5, 0, 7);
        p.c.fillStyle = b % 2 ? '#f7a8bf' : '#ef7fa0'; p.c.fill();
      }
    }
  }
  p.box(1.5, 1.45, .35, .3, 14, { top: '#e4d3b3', left: '#cdbb99', right: '#ad9a79' });
  p.gable(1.48, 1.43, .39, .34, 14, 5, { top: '#a8563f', front: '#b9664c', side: '#8d4331' });
  p.signLater(p.P(.95, 1.1, 0)[0], p.P(.95, 1.1, 0)[1] - 6, 'РОЗИ', { size: 4.2, bg: 'rgba(90,40,50,.55)', fg: '#ffd6e2', pad: 1 });
});

sprite('distillery', 104, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .5);
  diamond(p, 0, 0, 2, 1, 0, '#8a9a6c');
  p.box(.1, .15, 1.1, .7, 30, { top: '#dccdaf', left: '#c9b995', right: '#a9977a' });
  p.gable(.07, .12, 1.16, .76, 30, 9, { top: '#8d5b43', front: '#9d684c', side: '#7a4a36' });
  // copper stills
  for (let k = 0; k < 2; k++) {
    const x = p.P(1.35 + k * .3, .3, 0);
    p.tank(x[0], x[1], 0, 8, 22, '#b87333');
    p.c.beginPath(); p.c.arc(x[0], x[1] - 22, 8, Math.PI, 0); p.c.fillStyle = '#c98342'; p.c.fill();
    p.c.strokeStyle = '#8d5a2a'; p.c.lineWidth = 1;
    p.c.beginPath(); p.c.moveTo(x[0], x[1] - 30); p.c.lineTo(x[0], x[1] - 40); p.c.stroke();
    p.c.save(); p.c.globalAlpha = .5; p.smoke(x[0], x[1] - 40, .2 + k * .3); p.c.restore();
  }
  // barrels
  for (let k = 0; k < 3; k++) {
    const x = p.P(.25 + k * .22, .78, 0);
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 4, 5, 6, 0, 0, 7); p.c.fillStyle = '#8a5f3f'; p.c.fill();
    p.c.strokeStyle = '#5e4029'; p.c.lineWidth = 1; p.c.stroke();
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 4, 5, 2, 0, 0, 7); p.c.fillStyle = '#a97c56'; p.c.fill();
  }
  p.signLater(p.P(.6, .86, 20)[0], p.P(.6, .86, 20)[1], 'РОЗОВАРНА', { size: 4.4, bg: '#4a2b3a', fg: '#ffd98a', pad: 1.2 });
});

sprite('vineyard', 62, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .35);
  diamond(p, 0, 0, 2, 2, 0, '#849a58');
  for (let r = 0; r < 5; r++) {
    const j = .2 + r * .34;
    p.poly([p.P(.15, j, 0), p.P(1.85, j, 0), p.P(1.85, j + .08, 0), p.P(.15, j + .08, 0)], 'rgba(110,80,50,.3)');
    for (let k = 0; k < 7; k++) {
      const u = .25 + k * .23;
      const a = p.P(u, j, 0), b = p.P(u, j, 20);
      p.c.strokeStyle = '#6b4a30'; p.c.lineWidth = 1.4;
      p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(b[0], b[1]); p.c.stroke();
      p.c.beginPath(); p.c.ellipse(b[0], b[1] + 2, 6, 4.5, 0, 0, 7); p.c.fillStyle = k % 2 ? '#3f7a36' : '#4d8a40'; p.c.fill();
      for (let g = 0; g < 3; g++) { p.c.beginPath(); p.c.arc(b[0] - 3 + g * 2.6, b[1] + 4, 1.4, 0, 7); p.c.fillStyle = '#6b3f6b'; p.c.fill(); }
    }
  }
  p.box(1.55, 1.5, .3, .25, 10, { top: '#cbb896', left: '#b09d7c', right: '#8f7d5f' });
});

sprite('winery', 88, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .5);
  diamond(p, 0, 0, 2, 1, 0, '#8b9a68');
  p.box(.1, .15, 1.6, .72, 26, { top: '#c9b48f', left: '#b5a07c', right: '#93805f' });
  p.gable(.07, .12, 1.66, .78, 26, 10, { top: '#8a5236', front: '#9a5f40', side: '#74422c' });
  // stone texture
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) {
    p.poly([p.P(.16 + k * .25, .87, 2 + r * 7), p.P(.36 + k * .25, .87, 2 + r * 7),
      p.P(.36 + k * .25, .87, 6 + r * 7), p.P(.16 + k * .25, .87, 6 + r * 7)], 'rgba(255,255,255,.06)');
  }
  // arch door
  const d = p.P(.5, .88, 0);
  p.c.beginPath(); p.c.moveTo(d[0] - 8, d[1]); p.c.lineTo(d[0] - 8, d[1] - 12);
  p.c.quadraticCurveTo(d[0], d[1] - 22, d[0] + 8, d[1] - 12); p.c.lineTo(d[0] + 8, d[1]);
  p.c.closePath(); p.c.fillStyle = '#4a2f22'; p.c.fill();
  p.c.save(); p.c.globalAlpha = .5; p.c.fillStyle = '#ffbe6a'; p.c.beginPath(); p.c.arc(d[0], d[1] - 6, 4, 0, 7); p.c.fill(); p.c.restore();
  p.signLater(p.P(1.1, .88, 20)[0], p.P(1.1, .88, 20)[1], 'МАВРУД', { size: 4.6, bg: '#3f2433', fg: '#ffd98a', pad: 1.2 });
  // barrels
  for (let k = 0; k < 2; k++) {
    const x = p.P(1.2 + k * .25, .45, 0);
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 5, 6, 7, 0, 0, 7); p.c.fillStyle = '#7d5436'; p.c.fill();
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 5, 6, 2.2, 0, 0, 7); p.c.fillStyle = '#a97c56'; p.c.fill();
  }
});

sprite('mineral', 96, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .5);
  diamond(p, 0, 0, 2, 1, 0, '#93a08a');
  p.box(.1, .15, 1.2, .7, 26, { top: '#dfe3e6', left: '#c6ccd1', right: '#a6aeb4' });
  p.flatRoof(.1, .15, 1.2, .7, 26, { top: '#9fb0bd', left: '#cdd4d9', right: '#aeb6bc', parapet: 2 });
  // tanks
  for (let k = 0; k < 2; k++) tank(p, p.P(1.45 + k * .28, .28, 0)[0], p.P(1.45 + k * .28, .28, 0)[1], 0, 8, 30, '#aebfc9');
  // pipes
  p.c.strokeStyle = '#6b93ad'; p.c.lineWidth = 2.2;
  const a = p.P(1.4, .5, 8), b = p.P(1.05, .5, 8);
  p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(b[0], b[1]); p.c.stroke();
  // bottle crates
  for (let k = 0; k < 3; k++) {
    const x = p.P(.3 + k * .22, .82, 0);
    p.c.fillStyle = '#cfe4ef'; p.c.fillRect(x[0] - 3, x[1] - 8, 6, 8);
    p.c.fillStyle = '#5b8fa8'; p.c.fillRect(x[0] - 3, x[1] - 4, 6, 4);
  }
  p.signLater(p.P(.7, .86, 20)[0], p.P(.7, .86, 20)[1], 'МИНЕРАЛНА', { size: 3.8, bg: '#22455a', fg: '#d7f2ff', pad: 1 });
});

sprite('rakia', 92, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .45);
  diamond(p, 0, 0, 1, 1, 0, '#8d9a70');
  // copper pot
  const x = p.P(.45, .45, 0);
  p.c.beginPath(); p.c.ellipse(x[0], x[1] - 8, 12, 14, 0, 0, 7); p.c.fillStyle = '#b87333'; p.c.fill();
  p.c.strokeStyle = '#8a5424'; p.c.lineWidth = 1; p.c.stroke();
  p.c.beginPath(); p.c.ellipse(x[0], x[1] - 20, 9, 3.4, 0, 0, 7); p.c.fillStyle = '#c98a45'; p.c.fill();
  p.c.strokeStyle = '#a06a2c'; p.c.lineWidth = 1.6;
  p.c.beginPath(); p.c.moveTo(x[0] + 9, x[1] - 22); p.c.lineTo(x[0] + 18, x[1] - 26); p.c.lineTo(x[0] + 18, x[1] - 12); p.c.stroke();
  // fire
  for (let k = 0; k < 3; k++) {
    p.c.beginPath(); p.c.moveTo(x[0] - 7 + k * 5, x[1] + 2);
    p.c.quadraticCurveTo(x[0] - 4 + k * 5, x[1] - 8, x[0] - 2 + k * 5, x[1] + 2);
    p.c.fillStyle = k % 2 ? '#ff9a3c' : '#ffc65c'; p.c.fill();
  }
  p.c.save(); p.c.globalAlpha = .5; p.smoke(x[0], x[1] - 30, .2); p.c.restore();
  // barrels
  const b = p.P(.82, .8, 0);
  p.c.beginPath(); p.c.ellipse(b[0], b[1] - 5, 6, 7, 0, 0, 7); p.c.fillStyle = '#8a5f3f'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(b[0], b[1] - 5, 6, 2.2, 0, 0, 7); p.c.fillStyle = '#a97c56'; p.c.fill();
});

sprite('brewery', 112, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#8a9a72');
  p.box(.12, .4, 1.5, 1.2, 40, { top: '#b46a4c', left: '#a25a40', right: '#824630' });
  p.flatRoof(.12, .4, 1.5, 1.2, 40, { top: '#8a6a52', left: '#c07a58', right: '#9a5438', parapet: 3 });
  winL(p, .12, .4, 1.5, 1.2, 12, 30, 4, 2, { glass: '#f0b968', ww: .55 });
  winR(p, .12, .4, 1.5, 1.2, 12, 30, 3, 2, { glass: '#e0a85c' });
  // copper tanks on roof
  for (let k = 0; k < 2; k++) tank(p, p.P(.5 + k * .5, .75, 43)[0], p.P(.5 + k * .5, .75, 43)[1], 0, 9, 20, '#c08040');
  p.signLater(p.P(.85, 1.61, 26)[0], p.P(.85, 1.61, 26)[1], 'БИРА', { size: 6, bg: '#3a2418', fg: '#ffd98a', border: 'rgba(255,217,138,.4)', pad: 2 });
  // barrels
  for (let k = 0; k < 3; k++) {
    const x = p.P(1.75 + (k % 2) * .1, .2 + k * .22, 0);
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 5, 5, 6, 0, 0, 7); p.c.fillStyle = '#7d5436'; p.c.fill();
    p.c.beginPath(); p.c.ellipse(x[0], x[1] - 5, 5, 2, 0, 0, 7); p.c.fillStyle = '#a97c56'; p.c.fill();
  }
});

sprite('breadfactory', 128, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .55);
  diamond(p, 0, 0, 2, 2, 0, '#8d9a74');
  p.box(.1, .35, 1.55, 1.3, 34, { top: '#d8c8ab', left: '#c4b393', right: '#a39273' });
  p.flatRoof(.1, .35, 1.55, 1.3, 34, { top: '#a8a292', left: '#d8cbb2', right: '#b6a98f', parapet: 3 });
  winL(p, .1, .35, 1.55, 1.3, 10, 28, 5, 2, { glass: '#f2bd6a', ww: .5 });
  winR(p, .1, .35, 1.55, 1.3, 10, 28, 4, 2, { glass: '#e0a85c' });
  // silos
  for (let k = 0; k < 2; k++) {
    const x = p.P(1.65 + k * .2, .2 + k * .1, 0);
    tank(p, x[0], x[1], 0, 8, 44, '#c9d0d5');
    p.c.beginPath(); p.c.arc(x[0], x[1] - 44, 8, Math.PI, 0); p.c.fillStyle = '#aeb7be'; p.c.fill();
  }
  chimney(p, .3, .2, .26, 56, '#c4b393');
  p.c.save(); p.c.globalAlpha = .5; p.smoke(p.P(.43, .33, 56)[0], p.P(.43, .33, 56)[1], .15); p.c.restore();
  p.signLater(p.P(.9, 1.66, 20)[0], p.P(.9, 1.66, 20)[1], 'ХЛЯБ', { size: 5.6, bg: '#5b3a22', fg: '#ffe0a0', pad: 1.6 });
});

/* ==================== SERVICES ==================== */
sprite('kiosk', 58, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .4);
  diamond(p, 0, 0, 1, 1, 0, '#c8b79c');
  base(p, .16, .16, .68, .68, 22, '#eadcbb');
  p.wall([.16, .84], [.84, .84], 0, 10, '#7d5a3f');
  winL(p, .16, .16, .68, .68, 12, 18, 1, 1, { glass: '#f2d79a', frame: 'rgba(70,45,25,.6)' });
  awning(p, .16, .84, .68, 22, '#c94f45', '#f5ead6', .28);
  p.signLater(p.P(.5, .86, 26)[0], p.P(.5, .86, 26)[1], 'ВЕСТНИЦИ', { size: 3.4, bg: '#3c2a22', fg: '#ffd98a', pad: .8 });
  p.gable(.16, .16, .68, .68, 22, 8, { top: '#7d5b45', front: '#8d6a50', side: '#6a4a36' });
});

sprite('grocery', 64, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .42);
  base(p, .08, .08, .84, .84, 28, '#f0e0c0');
  awning(p, .08, .92, .84, 21, '#3f7a45', '#f2e7cf', .38);
  winL(p, .08, .08, .84, .84, 7, 17, 2, 1, { glass: '#f6d68f' });
  p.wall([.62, .92], [.8, .92], 0, 15, '#5c4a35');
  p.signLater(p.P(.42, .93, 25)[0], p.P(.42, .93, 25)[1], 'МАГАЗИН', { size: 3.8, bg: '#2e4a2c', fg: '#e8f5c8', pad: .9 });
  produceCrate(p, p.P(.3, .93, 0)[0], p.P(.3, .93, 0)[1], '#e2553c');
  produceCrate(p, p.P(.18, .9, 0)[0], p.P(.18, .9, 0)[1], '#f0b53f');
  p.flatRoof(.08, .08, .84, .84, 28, { top: '#a8a08c', left: sh('#f0e0c0', -.02), right: sh('#f0e0c0', -.24), parapet: 2 });
});

sprite('cafe', 72, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .35);
  diamond(p, 0, 0, 1, 1, 0, '#cbb894');
  // terrace paving
  diamond(p, .05, .35, .9, .6, .5, '#dccbaa', 'rgba(120,95,70,.25)');
  p.box(.06, .06, .4, .34, 22, { top: '#e8d7b5', left: '#d4c29e', right: '#b5a37f' });
  p.gable(.04, .04, .44, .38, 22, 7, { top: '#9a5a42', front: '#aa674b', side: '#844834' });
  winL(p, .06, .06, .4, .34, 8, 18, 1, 1, { glass: '#f7d78e' });
  // parasols
  for (const [i, j, c1, c2] of [[.55, .6, '#d9584a', '#f6ecdb'], [.78, .38, '#3f7a6a', '#f6ecdb']]) {
    const a = p.P(i, j, 0);
    p.c.strokeStyle = '#7d6a54'; p.c.lineWidth = 1.2;
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 18); p.c.stroke();
    for (let k = 0; k < 4; k++) {
      p.c.beginPath(); p.c.moveTo(a[0], a[1] - 18);
      p.c.arc(a[0], a[1] - 18, 10, Math.PI + k * .78, Math.PI + (k + 1) * .78);
      p.c.closePath(); p.c.fillStyle = k % 2 ? c1 : c2; p.c.fill();
    }
    p.ellipse(a[0], a[1] - 2, 4.5, 2.4, '#a98a63');
  }
  p.signLater(p.P(.28, .42, 26)[0], p.P(.28, .42, 26)[1], 'КАФЕ', { size: 4.4, bg: '#3d2a1e', fg: '#ffd98a', pad: 1.1 });
});

sprite('pharmacy', 72, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .42);
  base(p, .08, .08, .84, .84, 29, '#f4f1e8');
  awning(p, .08, .92, .84, 21, '#2f7a4f', '#f4f1e8', .3);
  winL(p, .08, .08, .84, .84, 7, 17, 2, 1, { glass: '#cfe8dc' });
  p.wall([.6, .92], [.78, .92], 0, 15, '#5b6a60');
  p.signLater(p.P(.4, .93, 25.5)[0], p.P(.4, .93, 25.5)[1], 'АПТЕКА', { size: 3.8, bg: '#1f4a34', fg: '#c8f5d8', pad: .9 });
  // glowing green cross
  const cx = p.P(.5, .16, 27), c = p.c;
  c.save(); c.shadowColor = '#5ef0a0'; c.shadowBlur = 8; c.fillStyle = '#39d97a';
  c.fillRect(cx[0] - 1.6, cx[1] - 6, 3.2, 12); c.fillRect(cx[0] - 6, cx[1] - 1.6, 12, 3.2); c.restore();
  p.flatRoof(.08, .08, .84, .84, 29, { top: '#b8b4a8', left: sh('#f4f1e8', -.02), right: sh('#f4f1e8', -.22), parapet: 2 });
});

sprite('mineralfountain', 76, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .35);
  diamond(p, 0, 0, 1, 1, 0, '#bdb39c');
  // stone arch
  p.box(.14, .3, .16, .3, 26, { top: PAL.stoneL, left: PAL.stone, right: PAL.stoneD });
  p.box(.7, .3, .16, .3, 26, { top: PAL.stoneL, left: PAL.stone, right: PAL.stoneD });
  p.poly([p.P(.14, .3, 26), p.P(.86, .3, 26), p.P(.86, .6, 26), p.P(.14, .6, 26)], PAL.stoneL);
  p.poly([p.P(.14, .6, 26), p.P(.86, .6, 26), p.P(.86, .6, 30), p.P(.14, .6, 30)], PAL.stone);
  // basin
  p.c.beginPath(); p.c.ellipse(p.P(.5, .72, 4)[0], p.P(.5, .72, 4)[1], 14, 7, 0, 0, 7);
  p.c.fillStyle = '#8fb6c4'; p.c.fill(); p.c.strokeStyle = PAL.stoneD; p.c.lineWidth = 2; p.c.stroke();
  // water
  const a = p.P(.5, .6, 20), b = p.P(.5, .72, 6);
  p.c.strokeStyle = 'rgba(180,230,245,.85)'; p.c.lineWidth = 2.4;
  p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.quadraticCurveTo(a[0] + 2, a[1] + 6, b[0], b[1]); p.c.stroke();
  for (let k = 0; k < 3; k++) { p.c.beginPath(); p.c.arc(a[0] - 3 + k * 3, a[1] - 3 - k * 2, 2.5, 0, 7); p.c.fillStyle = `rgba(255,255,255,${.18 + k * .05})`; p.c.fill(); }
  p.signLater(p.P(.5, .28, 22)[0], p.P(.5, .28, 22)[1], 'МИНЕРАЛНА', { size: 3.2, bg: '#33566b', fg: '#d7f2ff', pad: .7 });
});

sprite('tramstop', 68, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .35);
  diamond(p, 0, 0, 1, 1, 0, '#b9b1a4');
  p.poly([p.P(.1, .45, 0), p.P(.9, .45, 0), p.P(.9, .55, 0), p.P(.1, .55, 0)], '#8d8578');
  // shelter
  for (const [i, j] of [[.14, .25], [.86, .25], [.14, .8], [.86, .8]]) {
    p.poly([p.P(i, j, 0), p.P(i + .04, j, 0), p.P(i + .04, j, 20), p.P(i, j, 20)], '#5f6a72');
  }
  p.poly([p.P(.1, .2, 20), p.P(.9, .2, 20), p.P(.9, .85, 20), p.P(.1, .85, 20)], 'rgba(190,220,235,.5)', 'rgba(80,110,125,.6)');
  p.poly([p.P(.1, .2, 21.5), p.P(.9, .2, 21.5), p.P(.9, .85, 21.5), p.P(.1, .85, 21.5)], 'rgba(220,240,250,.25)');
  // bench
  p.box(.24, .58, .5, .12, 4, { top: '#a97c56', left: '#8a5f3f', right: '#6d4a32' });
  // sign
  const s = p.P(.9, .12, 0);
  p.c.strokeStyle = '#6b7278'; p.c.lineWidth = 1.6; p.c.beginPath(); p.c.moveTo(s[0], s[1]); p.c.lineTo(s[0], s[1] - 28); p.c.stroke();
  p.c.fillStyle = '#f0c24a'; p.c.fillRect(s[0] - 5, s[1] - 34, 10, 9);
  p.c.fillStyle = '#3a2a14'; p.c.font = '800 6px Nunito'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('Т', s[0], s[1] - 29.3);
});

sprite('school', 96, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .45);
  diamond(p, 0, 0, 2, 2, 0, '#8fa06a');
  p.box(.08, .12, 1.84, 1.0, 36, { top: sh('#f2e3c4', .1), left: sh('#f2e3c4', -.02), right: sh('#f2e3c4', -.22) });
  p.box(.04, .08, 1.92, 1.08, 3, { top: PAL.stone, left: sh('#f2e3c4', -.3), right: sh('#f2e3c4', -.38) });
  winL(p, .08, .12, 1.84, 1.0, 8, 32, 7, 3, { glass: '#5f7f9a', ww: .6 });
  winR(p, .08, .12, 1.84, 1.0, 8, 32, 2, 3, { glass: '#5f7f9a' });
  p.flatRoof(.08, .12, 1.84, 1.0, 36, { top: '#b4a98f', left: sh('#f2e3c4', -.02), right: sh('#f2e3c4', -.24), parapet: 3 });
  // entrance
  p.wall([.82, 1.12], [1.16, 1.12], 0, 16, '#6b4a33');
  p.poly([p.P(.82, 1.12, 16), p.P(1.16, 1.12, 16), p.P(1.16, 1.12, 18), p.P(.82, 1.12, 18)], PAL.trim);
  p.signLater(p.P(.99, 1.13, 24)[0], p.P(.99, 1.13, 24)[1], 'УЧИЛИЩЕ', { size: 4.2, bg: '#3c4a5a', fg: '#f7f0dc', pad: 1 });
  flag(p.P(.3, .12, 36)[0], p.P(.3, .12, 36)[1], 20, '#f7f3e8');
  // yard
  p.poly([p.P(.25, 1.35, 0), p.P(1.6, 1.35, 0), p.P(1.6, 1.8, 0), p.P(.25, 1.8, 0)], 'rgba(160,130,100,.55)');
  p.poly([p.P(.5, 1.4, 0), p.P(1.4, 1.4, 0), p.P(1.4, 1.75, 0), p.P(.5, 1.75, 0)], null, 'rgba(240,235,220,.5)');
  p.tree(p.P(1.72, 1.55, 0)[0], p.P(1.72, 1.55, 0)[1], .55, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
});

sprite('library', 92, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .45);
  diamond(p, 0, 0, 2, 1, 0, '#b9b09c');
  p.box(.1, .15, 1.8, .7, 30, { top: sh('#f6ecd8', .1), left: sh('#f6ecd8', -.02), right: sh('#f6ecd8', -.2) });
  p.box(.06, .11, 1.88, .78, 3, { top: PAL.stone, left: sh('#f6ecd8', -.3), right: sh('#f6ecd8', -.4) });
  // columns
  for (let k = 0; k < 5; k++) {
    const u = .24 + k * .36;
    p.c.fillStyle = '#fbf5e7'; p.c.fillRect(p.P(u, .86, 0)[0] - 2, p.P(u, .86, 0)[1] - 24, 4, 24);
    p.c.fillStyle = 'rgba(120,100,80,.2)'; p.c.fillRect(p.P(u, .86, 0)[0] + 1, p.P(u, .86, 0)[1] - 24, 1.2, 24);
  }
  p.poly([p.P(.12, .86, 24), p.P(1.88, .86, 24), p.P(1.88, .86, 30), p.P(.12, .86, 30)], '#efe2c6');
  p.poly([p.P(.12, .86, 30), p.P(1.88, .86, 30), p.P(1.0, .86, 38)], '#e3d3b2', 'rgba(110,90,60,.3)');
  p.flatRoof(.1, .15, 1.8, .7, 30, { top: '#9c8f7a', left: sh('#f6ecd8', -.02), right: sh('#f6ecd8', -.2) });
  p.signLater(p.P(1.0, .88, 20)[0], p.P(1.0, .88, 20)[1], 'ЧИТАЛИЩЕ', { size: 4.6, bg: '#4a3a2a', fg: '#ffe2a8', pad: 1.2 });
});

sprite('clinic', 88, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .45);
  diamond(p, 0, 0, 2, 1, 0, '#a9b09c');
  p.box(.1, .15, 1.6, .7, 26, { top: sh('#eef1f1', .1), left: sh('#eef1f1', -.02), right: sh('#eef1f1', -.2) });
  winL(p, .1, .15, 1.6, .7, 7, 21, 5, 2, { glass: '#7fa3b8', ww: .62 });
  winR(p, .1, .15, 1.6, .7, 7, 21, 2, 2, { glass: '#7fa3b8' });
  p.flatRoof(.1, .15, 1.6, .7, 26, { top: '#b8c0c2', left: sh('#eef1f1', -.02), right: sh('#eef1f1', -.2), parapet: 3 });
  // red cross
  const cx = p.P(.55, .18, 32), c = p.c;
  c.save(); c.shadowColor = '#ff7a6a'; c.shadowBlur = 6; c.fillStyle = '#e0554a';
  c.fillRect(cx[0] - 2, cx[1] - 7, 4, 14); c.fillRect(cx[0] - 7, cx[1] - 2, 14, 4); c.restore();
  // ambulance
  p.box(1.55, .55, .35, .2, 9, { top: '#f7f7f2', left: '#ecece4', right: '#d2d2c8' });
  p.wall([1.55, .75], [1.9, .75], 3, 6, 'rgba(220,70,60,.7)');
  p.signLater(p.P(1.25, .86, 18)[0], p.P(1.25, .86, 18)[1], 'ПОЛИКЛИНИКА', { size: 3.8, bg: '#374a52', fg: '#e8f4f8', pad: 1 });
});

sprite('metro', 80, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .4);
  diamond(p, 0, 0, 1, 1, 0, '#b4aca0');
  // stairs
  for (let k = 0; k < 4; k++) p.poly([p.P(.3, .55 + k * .1, 0), p.P(.75, .55 + k * .1, 0), p.P(.75, .65 + k * .1, 0), p.P(.3, .65 + k * .1, 0)], k % 2 ? '#7d756a' : '#8d8578');
  // canopy
  for (const [i, j] of [[.18, .25], [.82, .25], [.18, .85], [.82, .85]]) {
    p.poly([p.P(i, j, 0), p.P(i + .05, j, 0), p.P(i + .05, j, 24), p.P(i, j, 24)], '#8a949c');
  }
  p.poly([p.P(.14, .2, 24), p.P(.88, .2, 24), p.P(.88, .9, 24), p.P(.14, .9, 24)], 'rgba(180,215,235,.55)', 'rgba(90,120,140,.6)');
  // M sign
  const s = p.P(.86, .16, 0);
  p.c.fillStyle = '#d13a3a'; p.c.beginPath(); p.c.arc(s[0], s[1] - 30, 7, 0, 7); p.c.fill();
  p.c.fillStyle = '#fff'; p.c.font = '800 9px Nunito'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('M', s[0], s[1] - 29.5);
  p.c.strokeStyle = '#6b7278'; p.c.lineWidth = 1.4; p.c.beginPath(); p.c.moveTo(s[0], s[1] - 23); p.c.lineTo(s[0], s[1]); p.c.stroke();
});

sprite('watertower', 108, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .4);
  diamond(p, 0, 0, 1, 1, 0, '#9aa48c');
  const c = p.P(.5, .5, 0);
  p.c.strokeStyle = '#b9c0c4'; p.c.lineWidth = 3;
  for (const dx of [-9, 9]) { p.c.beginPath(); p.c.moveTo(c[0] + dx, c[1]); p.c.lineTo(c[0] + dx * .55, c[1] - 40); p.c.stroke(); }
  p.c.lineWidth = 1.2;
  for (let k = 1; k < 4; k++) { p.c.beginPath(); p.c.moveTo(c[0] - 9 + k * 1.2, c[1] - k * 10); p.c.lineTo(c[0] + 9 - k * 1.2, c[1] - k * 10); p.c.stroke(); }
  tank(p, c[0], c[1], 40, 13, 18, '#c3cbd1');
  p.c.beginPath(); p.c.arc(c[0], c[1] - 58, 13, Math.PI, 0); p.c.fillStyle = '#aeb7be'; p.c.fill();
  p.c.strokeStyle = '#7d868d'; p.c.lineWidth = 1.2;
  p.c.beginPath(); p.c.moveTo(c[0], c[1] - 58); p.c.lineTo(c[0], c[1] - 72); p.c.stroke();
  p.c.fillStyle = '#ff8b6a'; p.c.beginPath(); p.c.arc(c[0], c[1] - 72, 1.6, 0, 7); p.c.fill();
});

sprite('firestation', 96, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .45);
  diamond(p, 0, 0, 2, 1, 0, '#b0a696');
  p.box(.08, .15, 1.4, .7, 26, { top: sh('#e8dcc4', .1), left: sh('#e8dcc4', -.02), right: sh('#e8dcc4', -.2) });
  p.flatRoof(.08, .15, 1.4, .7, 26, { top: '#a99f8c', left: sh('#e8dcc4', -.02), right: sh('#e8dcc4', -.2), parapet: 3 });
  // garage doors
  for (let k = 0; k < 2; k++) {
    p.wall([.2 + k * .45, .86], [.56 + k * .45, .86], 0, 16, '#b03a32');
    for (let r = 0; r < 3; r++) p.wall([.2 + k * .45, .86], [.56 + k * .45, .86], 3 + r * 5, 4 + r * 5, 'rgba(255,255,255,.18)');
  }
  // hose tower
  p.box(1.55, .2, .35, .35, 46, { top: '#d8ccb4', left: '#c4b79c', right: '#a2957c' });
  p.flatRoof(1.55, .2, .35, .35, 46, { top: '#8d8474', left: '#d8ccb4', right: '#a2957c', parapet: 2 });
  p.c.fillStyle = '#3a3238'; p.c.beginPath(); p.c.arc(p.P(1.72, .37, 40)[0], p.P(1.72, .37, 40)[1], 3, 0, 7); p.c.fill();
  // truck
  p.box(1.2, .55, .4, .22, 11, { top: '#d0453a', left: '#c03a30', right: '#9a2a24' });
  p.wall([1.2, .77], [1.6, .77], 4, 7, 'rgba(255,255,255,.6)');
  p.signLater(p.P(.4, .87, 20)[0], p.P(.4, .87, 20)[1], 'ПОЖАРНА', { size: 4, bg: '#8c2a22', fg: '#ffe0c8', pad: 1 });
});

sprite('police', 92, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 1, .45);
  diamond(p, 0, 0, 2, 1, 0, '#a8b09c');
  p.box(.08, .15, 1.5, .7, 28, { top: sh('#e6e8e2', .1), left: sh('#e6e8e2', -.02), right: sh('#e6e8e2', -.2) });
  winL(p, .08, .15, 1.5, .7, 8, 22, 4, 2, { glass: '#6f8fa8' });
  p.wall([.08, .85], [1.58, .85], 12, 15, 'rgba(50,90,150,.75)');
  p.flatRoof(.08, .15, 1.5, .7, 28, { top: '#a9b0ac', left: sh('#e6e8e2', -.02), right: sh('#e6e8e2', -.2), parapet: 3 });
  p.signLater(p.P(.7, .86, 22)[0], p.P(.7, .86, 22)[1], 'ПОЛИЦИЯ', { size: 4.4, bg: '#1f3a5f', fg: '#dcecff', pad: 1.1 });
  // police car
  p.box(1.55, .55, .35, .2, 9, { top: '#f4f6f7', left: '#e6eaec', right: '#c8ced2' });
  p.wall([1.55, .75], [1.9, .75], 3, 6, 'rgba(50,90,150,.8)');
  p.c.fillStyle = '#4aa3ff'; p.c.fillRect(p.P(1.7, .75, 9)[0] - 2, p.P(1.7, .75, 9)[1] - 2, 4, 2.5);
});

sprite('theater', 106, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b5ab98');
  p.box(.12, .2, 1.76, 1.2, 34, { top: sh('#f3e6cc', .1), left: sh('#f3e6cc', -.02), right: sh('#f3e6cc', -.2) });
  p.box(.08, .16, 1.84, 1.28, 3, { top: PAL.stone, left: sh('#f3e6cc', -.3), right: sh('#f3e6cc', -.4) });
  // columns
  for (let k = 0; k < 6; k++) {
    const u = .2 + k * .31;
    p.c.fillStyle = '#fbf5e7'; p.c.fillRect(p.P(u, 1.4, 0)[0] - 2.2, p.P(u, 1.4, 0)[1] - 26, 4.4, 26);
    p.c.fillStyle = 'rgba(120,100,80,.18)'; p.c.fillRect(p.P(u, 1.4, 0)[0] + 1.4, p.P(u, 1.4, 0)[1] - 26, 1.4, 26);
  }
  p.poly([p.P(.1, 1.4, 26), p.P(1.9, 1.4, 26), p.P(1.9, 1.4, 34), p.P(.1, 1.4, 34)], '#efe2c6');
  p.poly([p.P(.1, 1.4, 34), p.P(1.9, 1.4, 34), p.P(1.0, 1.4, 44)], '#e3d3b2', 'rgba(110,90,60,.3)');
  // statues on pediment
  for (const u of [.35, 1.0, 1.65]) {
    const a = p.P(u, 1.42, 36);
    p.c.fillStyle = '#d9cdb5'; p.c.fillRect(a[0] - 1.4, a[1] - 6, 2.8, 6);
    p.c.beginPath(); p.c.arc(a[0], a[1] - 7, 1.6, 0, 7); p.c.fill();
  }
  // marquee
  p.poly([p.P(.3, 1.55, 18), p.P(1.7, 1.55, 18), p.P(1.7, 1.62, 18), p.P(.3, 1.62, 18)], '#4a2c3a');
  for (let k = 0; k < 9; k++) {
    const a = p.P(.36 + k * .15, 1.62, 18.4);
    p.c.fillStyle = '#ffd98a'; p.c.beginPath(); p.c.arc(a[0], a[1], 1.1, 0, 7); p.c.fill();
  }
  p.signLater(p.P(1.0, 1.63, 22)[0], p.P(1.0, 1.63, 22)[1], 'ТЕАТЪР', { size: 5.4, bg: 'rgba(74,44,58,.9)', fg: '#ffd98a', border: 'rgba(255,217,138,.35)', pad: 1.4 });
  p.flatRoof(.12, .2, 1.76, 1.2, 34, { top: '#a99c84', left: sh('#f3e6cc', -.02), right: sh('#f3e6cc', -.2) });
});

sprite('hospital', 128, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .55);
  diamond(p, 0, 0, 2, 2, 0, '#a8b0a0');
  p.box(.1, .12, 1.8, 1.4, 46, { top: sh('#eef1f1', .1), left: sh('#eef1f1', -.02), right: sh('#eef1f1', -.2) });
  winL(p, .1, .12, 1.8, 1.4, 8, 40, 6, 4, { glass: '#7fa3b8', ww: .6 });
  winR(p, .1, .12, 1.8, 1.4, 8, 40, 4, 4, { glass: '#7fa3b8', ww: .6 });
  p.flatRoof(.1, .12, 1.8, 1.4, 46, { top: '#c2c9cb', left: sh('#eef1f1', -.02), right: sh('#eef1f1', -.2), parapet: 3 });
  // helipad
  const hp = p.P(.9, .55, 46);
  p.c.beginPath(); p.c.ellipse(hp[0], hp[1], 16, 8, 0, 0, 7); p.c.fillStyle = '#8d9496'; p.c.fill();
  p.c.strokeStyle = '#f2f2ee'; p.c.lineWidth = 2; p.c.beginPath(); p.c.ellipse(hp[0], hp[1], 12, 6, 0, 0, 7); p.c.stroke();
  p.c.fillStyle = '#f2f2ee'; p.c.font = '800 9px Nunito'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('H', hp[0], hp[1]);
  // cross
  const cx = p.P(.5, .15, 52), c = p.c;
  c.save(); c.shadowColor = '#ff7a6a'; c.shadowBlur = 7; c.fillStyle = '#e0554a';
  c.fillRect(cx[0] - 2.4, cx[1] - 8, 4.8, 16); c.fillRect(cx[0] - 8, cx[1] - 2.4, 16, 4.8); c.restore();
  p.signLater(p.P(1.0, 1.53, 20)[0], p.P(1.0, 1.53, 20)[1], 'БОЛНИЦА', { size: 4.6, bg: '#374a52', fg: '#e8f4f8', pad: 1.2 });
  // ambulance
  p.box(.3, 1.62, .4, .2, 9, { top: '#f7f7f2', left: '#ecece4', right: '#d2d2c8' });
  p.wall([.3, 1.82], [.7, 1.82], 3, 6, 'rgba(220,70,60,.7)');
});

sprite('stadium', 118, (p, w, h, lvl) => {
  p.shadow(0, 0, 3, 3, .5);
  diamond(p, 0, 0, 3, 3, 0, '#8a9a70');
  const c = p.P(1.5, 1.5, 0);
  p.c.beginPath(); p.c.ellipse(c[0], c[1] - 6, 62, 31, 0, 0, 7); p.c.fillStyle = '#cfc8ba'; p.c.fill();
  p.c.strokeStyle = '#a9a294'; p.c.lineWidth = 2; p.c.stroke();
  p.c.beginPath(); p.c.ellipse(c[0], c[1] - 6, 54, 26, 0, 0, 7); p.c.fillStyle = '#b8b2a4'; p.c.fill();
  // stands
  for (let k = 0; k < 3; k++) {
    p.c.beginPath(); p.c.ellipse(c[0], c[1] - 6 - k * 4, 54 - k * 5, 26 - k * 2.4, 0, 0, 7);
    p.c.fillStyle = k % 2 ? '#9c9688' : '#a8a294'; p.c.fill();
  }
  p.c.beginPath(); p.c.ellipse(c[0], c[1] - 16, 38, 18, 0, 0, 7); p.c.fillStyle = '#5d9a4a'; p.c.fill();
  p.c.strokeStyle = 'rgba(255,255,255,.6)'; p.c.lineWidth = 1;
  p.c.beginPath(); p.c.ellipse(c[0], c[1] - 16, 24, 11, 0, 0, 7); p.c.stroke();
  p.c.beginPath(); p.c.moveTo(c[0], c[1] - 27); p.c.lineTo(c[0], c[1] - 5); p.c.stroke();
  // crowd dots
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4, rr = 40 + (k % 5) * 3;
    p.c.fillStyle = ['#e8b04a', '#d05a4a', '#f2e8d8', '#5a8ac0'][k % 4];
    p.c.beginPath(); p.c.arc(c[0] + Math.cos(a) * rr, c[1] - 12 + Math.sin(a) * rr * .48, 1.5, 0, 7); p.c.fill();
  }
  // floodlights
  for (const [i, j] of [[.35, .35], [2.65, .35], [.35, 2.65], [2.65, 2.65]]) {
    const a = p.P(i, j, 0);
    p.c.strokeStyle = '#6f777e'; p.c.lineWidth = 1.6;
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 34); p.c.stroke();
    p.c.fillStyle = '#dfe6ea'; p.c.fillRect(a[0] - 4, a[1] - 38, 8, 4);
    p.c.fillStyle = '#ffe9a8'; p.c.fillRect(a[0] - 3, a[1] - 37.4, 6, 2.4);
  }
});

/* ==================== GREENERY ==================== */
sprite('garden', 64, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .3);
  diamond(p, 0, 0, 1, 1, 0, '#78a155');
  diamond(p, .08, .08, .84, .84, .4, '#83ab5f');
  p.poly([p.P(.15, .7, 0), p.P(.85, .7, 0), p.P(.85, .85, 0), p.P(.15, .85, 0)], '#cbb894');
  p.tree(p.P(.3, .35, 0)[0], p.P(.3, .35, 0)[1], .55, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
  // bench
  const b = p.P(.72, .45, 0);
  p.c.fillStyle = '#8a5f3f'; p.c.fillRect(b[0] - 6, b[1] - 5, 12, 2.4);
  p.c.fillRect(b[0] - 6, b[1] - 2, 12, 1.4);
  p.c.fillStyle = '#5f4029'; p.c.fillRect(b[0] - 5, b[1] - 2, 1.4, 3); p.c.fillRect(b[0] + 4, b[1] - 2, 1.4, 3);
  for (let k = 0; k < 7; k++) {
    const a = p.P(.2 + k * .09, .78, 0);
    p.c.beginPath(); p.c.arc(a[0], a[1] - 2, 1.6, 0, 7);
    p.c.fillStyle = ['#f0b14a', '#e8748f', '#f2e8d8'][k % 3]; p.c.fill();
  }
});

sprite('playground', 62, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .28);
  diamond(p, 0, 0, 1, 1, 0, '#c9b184');
  diamond(p, .05, .05, .9, .9, .3, '#d8c39a');
  // swing
  const a = p.P(.25, .3, 0), b = p.P(.55, .3, 0);
  p.c.strokeStyle = '#c05a44'; p.c.lineWidth = 2;
  p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0] + 4, a[1] - 18); p.c.lineTo(b[0] + 4, b[1] - 18); p.c.lineTo(b[0], b[1]); p.c.stroke();
  p.c.beginPath(); p.c.moveTo(a[0] + 4, a[1] - 18); p.c.lineTo(b[0] + 4, b[1] - 18); p.c.stroke();
  p.c.strokeStyle = '#7d868d'; p.c.lineWidth = .7;
  p.c.beginPath(); p.c.moveTo(a[0] + 9, a[1] - 18); p.c.lineTo(a[0] + 9, a[1] - 6); p.c.moveTo(b[0] + 1, b[1] - 18); p.c.lineTo(b[0] + 1, b[1] - 6); p.c.stroke();
  p.c.fillStyle = '#f0b14a'; p.c.fillRect(a[0] + 7, a[1] - 6, 6, 2);
  // slide
  const s = p.P(.62, .55, 0);
  p.c.fillStyle = '#4a90b8'; p.c.fillRect(s[0], s[1] - 18, 3, 18);
  p.c.fillStyle = '#5fa8cc';
  p.c.beginPath(); p.c.moveTo(s[0] + 3, s[1] - 18); p.c.lineTo(s[0] + 15, s[1] - 3); p.c.lineTo(s[0] + 12, s[1]); p.c.lineTo(s[0] + 1, s[1] - 14); p.c.closePath(); p.c.fill();
  p.ellipse(p.P(.45, .8, 0)[0], p.P(.45, .8, 0)[1], 5, 2.6, '#c05a44');
});

sprite('park', 96, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .3);
  diamond(p, 0, 0, 2, 2, 0, '#6f9a52');
  // winding path
  const c = p.c;
  c.strokeStyle = '#cbb894'; c.lineWidth = 10; c.lineCap = 'round';
  c.beginPath();
  const p0 = p.P(.15, 1.8, 0), p1 = p.P(.9, 1.2, 0), p2 = p.P(1.2, .55, 0), p3 = p.P(1.85, .3, 0);
  c.moveTo(p0[0], p0[1]); c.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); c.quadraticCurveTo(p2[0] + 20, p2[1] - 8, p3[0], p3[1]); c.stroke();
  c.lineWidth = 6; c.strokeStyle = '#dccbaa'; c.stroke();
  const trees = [[.4, .4, .8], [1.4, .5, .95], [1.65, 1.2, .85], [.55, 1.35, .7], [1.05, 1.6, .6]];
  for (const [i, j, s] of trees) p.tree(p.P(i, j, 0)[0], p.P(i, j, 0)[1], s, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  // fountain
  const f = p.P(.95, .95, 0);
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 13, 6.5, 0, 0, 7); p.c.fillStyle = '#b8b0a0'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 10, 5, 0, 0, 7); p.c.fillStyle = '#7fb0c4'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(f[0], f[1] - 1, 2.5, 1.4, 0, 0, 7); p.c.fillStyle = '#a8d8e8'; p.c.fill();
  // bench
  p.box(1.35, 1.7, .4, .1, 3, { top: '#8a5f3f', left: '#6d4a32', right: '#573a26' });
});

sprite('square', 96, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .3);
  diamond(p, 0, 0, 2, 2, 0, '#d9bc63');
  const c = p.c;
  // paving grid
  c.strokeStyle = 'rgba(150,120,50,.35)'; c.lineWidth = .7;
  for (let k = 1; k < 8; k++) {
    const t = k / 8;
    c.beginPath(); c.moveTo(...p.P(2 * t, 0, 0)); c.lineTo(...p.P(2 * t, 2, 0)); c.stroke();
    c.beginPath(); c.moveTo(...p.P(0, 2 * t, 0)); c.lineTo(...p.P(2, 2 * t, 0)); c.stroke();
  }
  // fountain
  const f = p.P(1, 1, 0);
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 24, 12, 0, 0, 7); p.c.fillStyle = '#cbb894'; p.c.fill();
  p.c.strokeStyle = '#a99c86'; p.c.lineWidth = 2; p.c.stroke();
  p.c.beginPath(); p.c.ellipse(f[0], f[1] - 1, 20, 10, 0, 0, 7); p.c.fillStyle = '#6fa4bc'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(f[0], f[1] - 2, 6, 3, 0, 0, 7); p.c.fillStyle = '#cbb894'; p.c.fill();
  p.c.fillStyle = '#8fb6c4'; p.c.fillRect(f[0] - 1.5, f[1] - 16, 3, 14);
  p.c.beginPath(); p.c.arc(f[0], f[1] - 18, 3.4, 0, 7); p.c.fillStyle = '#b9dfe9'; p.c.fill();
  // lamps + benches
  for (const [i, j] of [[.35, .35], [1.65, .35], [.35, 1.65], [1.65, 1.65]]) {
    const a = p.P(i, j, 0);
    p.c.strokeStyle = '#4a4a52'; p.c.lineWidth = 1.4; p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 20); p.c.stroke();
    p.c.fillStyle = '#f2cf7a'; p.c.beginPath(); p.c.arc(a[0], a[1] - 21, 2.6, 0, 7); p.c.fill();
    if (p.night) p.lampGlow(a[0], a[1] - 21, 18, '#ffd98a');
  }
  p.box(1.55, 1.15, .28, .1, 3, { top: '#8a5f3f', left: '#6d4a32', right: '#573a26' });
  p.box(.3, 1.1, .28, .1, 3, { top: '#8a5f3f', left: '#6d4a32', right: '#573a26' });
});

sprite('pond', 76, (p, w, h, lvl) => {
  p.shadow(0, 0, 2, 2, .25);
  diamond(p, 0, 0, 2, 2, 0, '#6f9a52');
  diamond(p, .12, .12, 1.76, 1.76, 0, '#cbb894');
  waterTile(p, .22, .22, 1.56, 1.56, .4);
  // reeds
  for (let k = 0; k < 8; k++) {
    const a = p.P(.25 + k * .05, .3 + (k % 3) * .1, 0);
    p.c.strokeStyle = '#4f7a3a'; p.c.lineWidth = 1;
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.quadraticCurveTo(a[0] + 2, a[1] - 6, a[0] + 4, a[1] - 10); p.c.stroke();
  }
  // ducks
  for (const [i, j] of [[.7, .9], [1.15, 1.3]]) {
    const a = p.P(i, j, 1);
    p.ellipse(a[0], a[1] - 1.5, 2.4, 1.5, '#f2ece0');
    p.c.beginPath(); p.c.arc(a[0] + 2, a[1] - 3, 1.2, 0, 7); p.c.fillStyle = '#3a6a4a'; p.c.fill();
  }
  // bridge
  p.poly([p.P(.3, .85, 4), p.P(1.6, .85, 4), p.P(1.6, 1.0, 4), p.P(.3, 1.0, 4)], '#a97c56', 'rgba(70,45,25,.4)');
  p.wall([.3, .85], [1.6, .85], 4, 7, '#c08f62');
  p.tree(p.P(1.8, 1.75, 0)[0], p.P(1.8, 1.75, 0)[1], .7, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
});

sprite('rosealley', 82, (p, w, h, lvl) => {
  p.shadow(0, 0, 1, 1, .3);
  diamond(p, 0, 0, 1, 1, 0, '#cbb894');
  // arch
  p.c.strokeStyle = '#6d5138'; p.c.lineWidth = 2.2;
  for (const [i, j] of [[.22, .75], [.78, .75]]) {
    const a = p.P(i, j, 0);
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 34); p.c.stroke();
  }
  p.c.beginPath();
  const l = p.P(.22, .75, 34), r = p.P(.78, .75, 34);
  p.c.moveTo(l[0], l[1]); p.c.quadraticCurveTo((l[0] + r[0]) / 2, l[1] - 14, r[0], r[1]); p.c.stroke();
  for (let k = 0; k < 26; k++) {
    const t = k / 25;
    const x = lerp(l[0], r[0], t), y = lerp(l[1], r[1], t) - Math.sin(t * Math.PI) * 12;
    p.c.beginPath(); p.c.arc(x + (k % 3) * 2 - 2, y + (k % 4) * 2 - 2, 2.6, 0, 7);
    p.c.fillStyle = k % 2 ? '#3f7a36' : '#4d8a40'; p.c.fill();
    p.c.beginPath(); p.c.arc(x + (k % 3) * 2 - 1, y + (k % 4) * 2 - 2, 1.5, 0, 7);
    p.c.fillStyle = k % 2 ? '#ef7fa0' : '#f7a8bf'; p.c.fill();
  }
});

/* ==================== DECO ==================== */
sprite('tree', 96, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 2, 21, 10, .34);
  diamond(p, .26, .26, .48, .48, 0, 'rgba(96,126,64,.22)');
  p.tree(p.P(.5, .5, 0)[0], p.P(.5, .5, 0)[1], 1.25, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c', blobs: [[0, -24, 12], [-7, -17, 8.5], [7, -18, 8], [0, -13, 7]] });
});

sprite('chestnut', 104, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 2, 23, 11, .34);
  diamond(p, .26, .26, .48, .48, 0, 'rgba(96,126,64,.22)');
  p.tree(p.P(.5, .5, 0)[0], p.P(.5, .5, 0)[1], 1.4, { c1: '#3f7a3a', c2: '#245024', c3: '#6aa84f', blobs: [[0, -28, 13], [-8, -19, 9], [8, -20, 9], [0, -14, 8]] });
  // white blossom candles
  const c = p.c;
  for (let k = 0; k < 7; k++) {
    const a = p.P(.5, .5, 0);
    const x = a[0] - 12 + k * 4, y = a[1] - 30 + (k % 3) * 5;
    c.strokeStyle = '#e8f0d8'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 5); c.stroke();
    c.fillStyle = '#f7fbe8'; c.beginPath(); c.arc(x, y - 5.5, 1.3, 0, 7); c.fill();
  }
});

sprite('bench', 36, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 1, 11, 4.5, .28);
  const a = p.P(.5, .5, 0);
  p.c.fillStyle = '#6d4a32';
  p.c.fillRect(a[0] - 9, a[1] - 3, 2, 4); p.c.fillRect(a[0] + 7, a[1] - 3, 2, 4);
  p.c.fillStyle = '#8a5f3f'; p.c.fillRect(a[0] - 10, a[1] - 5, 20, 2.6);
  p.c.fillStyle = '#a97c56'; p.c.fillRect(a[0] - 10, a[1] - 11, 20, 2.2);
  p.c.fillStyle = '#8a5f3f'; p.c.fillRect(a[0] - 9, a[1] - 9, 1.8, 4); p.c.fillRect(a[0] + 7.2, a[1] - 9, 1.8, 4);
});

sprite('lamp', 78, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 0, 6, 3, .3);
  const a = p.P(.5, .5, 0);
  p.c.strokeStyle = '#4a4a52'; p.c.lineWidth = 2;
  p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 34); p.c.stroke();
  p.c.lineWidth = 1.4;
  p.c.beginPath(); p.c.moveTo(a[0], a[1] - 34); p.c.quadraticCurveTo(a[0] + 7, a[1] - 36, a[0] + 7, a[1] - 30); p.c.stroke();
  p.c.fillStyle = '#3a3a42'; p.c.fillRect(a[0] + 3.5, a[1] - 32, 7, 2);
  p.c.fillStyle = '#f7d98a'; p.c.beginPath(); p.c.ellipse(a[0] + 7, a[1] - 28, 3, 4, 0, 0, 7); p.c.fill();
  if (p.night) p.lampGlow(a[0] + 7, a[1] - 28, 24, '#ffd98a');
  p.c.fillStyle = '#3a3a42'; p.c.fillRect(a[0] - 3, a[1] - 2, 6, 2);
});

sprite('flowerbed', 34, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 1, 14, 6, .24);
  diamond(p, .12, .12, .76, .76, 0, '#8a6647');
  diamond(p, .16, .16, .68, .68, .4, '#6d4e35');
  for (let k = 0; k < 12; k++) {
    const a = p.P(.22 + (k % 4) * .18, .22 + Math.floor(k / 4) * .18, .6);
    p.c.strokeStyle = '#4f8a3e'; p.c.lineWidth = .8;
    p.c.beginPath(); p.c.moveTo(a[0], a[1] + 3); p.c.lineTo(a[0], a[1]); p.c.stroke();
    p.c.beginPath(); p.c.arc(a[0], a[1] - 1, 2.2, 0, 7);
    p.c.fillStyle = ['#e8556e', '#f0b14a', '#f2e8d8', '#c46ac0'][k % 4]; p.c.fill();
  }
});

sprite('drinkingfountain', 56, (p, w, h, lvl) => {
  p.shadow(.3, .3, .4, .4, .25);
  const a = p.P(.5, .5, 0);
  p.c.fillStyle = '#c9c0ad'; p.c.fillRect(a[0] - 5, a[1] - 14, 10, 14);
  p.c.fillStyle = '#b0a691'; p.c.fillRect(a[0] - 5, a[1] - 14, 3, 14);
  p.c.fillStyle = '#8fb6c4'; p.c.fillRect(a[0] - 3, a[1] - 16, 6, 3);
  p.c.strokeStyle = '#a9793e'; p.c.lineWidth = 1.2;
  p.c.beginPath(); p.c.moveTo(a[0], a[1] - 13); p.c.lineTo(a[0] + 6, a[1] - 11); p.c.stroke();
  p.c.strokeStyle = 'rgba(180,230,245,.85)'; p.c.lineWidth = 1.4;
  p.c.beginPath(); p.c.moveTo(a[0] + 6, a[1] - 11); p.c.lineTo(a[0] + 6, a[1] - 2); p.c.stroke();
  p.ellipse(a[0] + 6, a[1] - 1, 3, 1.4, 'rgba(150,200,220,.6)');
});

sprite('statue', 80, (p, w, h, lvl) => {
  p.shadow(.25, .25, .5, .5, .28);
  const a = p.P(.5, .5, 0);
  p.c.fillStyle = '#c9c0ad'; p.c.fillRect(a[0] - 7, a[1] - 10, 14, 10);
  p.c.fillStyle = '#b0a691'; p.c.fillRect(a[0] - 7, a[1] - 10, 4, 10);
  p.c.fillStyle = '#c9c0ad'; p.c.fillRect(a[0] - 5, a[1] - 13, 10, 3);
  // bronze figure
  p.c.fillStyle = '#5f7a68';
  p.c.beginPath(); p.c.moveTo(a[0] - 4, a[1] - 13); p.c.lineTo(a[0] - 2, a[1] - 28); p.c.lineTo(a[0] + 2, a[1] - 28); p.c.lineTo(a[0] + 4, a[1] - 13); p.c.closePath(); p.c.fill();
  p.c.beginPath(); p.c.arc(a[0], a[1] - 31, 3, 0, 7); p.c.fill();
  p.c.strokeStyle = '#5f7a68'; p.c.lineWidth = 1.6;
  p.c.beginPath(); p.c.moveTo(a[0] + 2, a[1] - 26); p.c.lineTo(a[0] + 8, a[1] - 33); p.c.stroke();
});

/* ==================== STREETS ==================== */
sprite('pine', 96, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 1, 18, 8.5, .32);
  diamond(p, .26, .26, .48, .48, 0, 'rgba(86,112,62,.2)');
  const a = p.P(.5, .5, 0);
  p.c.fillStyle = '#5b4232'; p.c.fillRect(a[0] - 2, a[1] - 12, 4, 12);
  for (let k = 0; k < 4; k++) {
    const yy = a[1] - 10 - k * 11, ww = 17 - k * 3.4;
    p.c.beginPath(); p.c.moveTo(a[0], yy - 19); p.c.lineTo(a[0] + ww, yy); p.c.lineTo(a[0] - ww, yy); p.c.closePath();
    p.c.fillStyle = k % 2 ? '#2f5f2c' : '#3a7034'; p.c.fill();
  }
});

sprite('bush', 44, (p, w, h, lvl) => {
  p.softShadow(0, 32 + 1, 12, 5.5, .3);
  const a = p.P(.5, .5, 0);
  for (let k = 0; k < 3; k++) {
    p.c.beginPath(); p.c.arc(a[0] - 5 + k * 5, a[1] - 4 - (k % 2) * 2, 5.5, 0, 7);
    p.c.fillStyle = k % 2 ? '#4f8a41' : '#3d7233'; p.c.fill();
  }
  for (let k = 0; k < 4; k++) {
    p.c.beginPath(); p.c.arc(a[0] - 6 + k * 4, a[1] - 8, 1.2, 0, 7);
    p.c.fillStyle = k % 2 ? '#f0b14a' : '#e8748f'; p.c.fill();
  }
});

sprite('road', 26, (p, w, h, lvl) => {
  diamond(p, 0, 0, 1, 1, 0, '#8d8579');
  const c = p.c;
  c.strokeStyle = 'rgba(60,55,50,.35)'; c.lineWidth = .6;
  for (let k = 1; k < 4; k++) {
    c.beginPath(); c.moveTo(...p.P(k / 4, 0, 0)); c.lineTo(...p.P(k / 4, 1, 0)); c.stroke();
    c.beginPath(); c.moveTo(...p.P(0, k / 4, 0)); c.lineTo(...p.P(1, k / 4, 0)); c.stroke();
  }
  c.strokeStyle = 'rgba(240,232,214,.5)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(...p.P(0, .5, 0)); c.lineTo(...p.P(1, .5, 0)); c.stroke();
});

sprite('yellow', 26, (p, w, h, lvl) => {
  diamond(p, 0, 0, 1, 1, 0, '#d9bc63');
  const c = p.c;
  c.strokeStyle = 'rgba(150,120,50,.4)'; c.lineWidth = .6;
  for (let k = 1; k < 4; k++) {
    c.beginPath(); c.moveTo(...p.P(k / 4, 0, 0)); c.lineTo(...p.P(k / 4, 1, 0)); c.stroke();
    c.beginPath(); c.moveTo(...p.P(0, k / 4, 0)); c.lineTo(...p.P(1, k / 4, 0)); c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,.14)';
  c.fillRect(...p.P(.2, .3, 0), 2, 2);
});

/* ==================== sprite cache ==================== */
const SPRITE_CACHE = new Map();
const SPRITE_BUDGET = 58e6;
let _spritePx = 0;

/* Snow on roofs, tree crowns and awnings. Project actual foliage normals
   for trees. The legacy hand-painted assets retain a silhouette mask. */
const SNOW_CACHE = new Map();
const SNOW_BUDGET=10e6;let snowPx=0;

function getSnowSprite(artId, w, h, level, appearance) {
  const base = getSprite(artId,w,h,level,false,null,appearance);
  const key=base.key;
  let s = SNOW_CACHE.get(key);
  if(s){SNOW_CACHE.delete(key);SNOW_CACHE.set(key,s);return s;}
  const cv = document.createElement('canvas');
  cv.width = base.cv.width; cv.height = base.cv.height;
  const ctx = cv.getContext('2d');
  const S = base.cv.width / base.w;
  const art=BUILDINGS[artId]?.art||artId;
  const plant=SofiaEnvironment.vegetation(art,appearance?.variant,true,appearance?.season);
  if(plant){
    const scale=appearance?.prop?1:SofiaEnvironment.decoration(art,appearance?.variant,true,appearance?.season).scale;
    const model=SofiaEnvironment.mesh(plant),vertices=new Float32Array(model.vertices);
    for(let i=0;i<vertices.length;i+=10){
      for(let j=0;j<3;j++)vertices[i+j]*=scale;
      const up=Math.min(1,Math.max(0,(vertices[i+4]-.20)/.73));
      const cover=up*up*(3-2*up);
      for(let j=6;j<9;j++)vertices[i+j]+=(.94+.03*(j-6)-vertices[i+j])*cover;
    }
    const projection=SofiaHomes.projected({...model,vertices},{halfWidth:HW,halfHeight:HH*base.pitch,heightScale:64});
    SofiaHomes.paint(ctx,projection,S,base.ax*S,base.ay*S);
  }else{
    ctx.drawImage(base.cv, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, base.ay * S * 1.15));
    g.addColorStop(0, 'rgba(252,254,255,.98)');
    g.addColorStop(.55, 'rgba(248,252,255,.92)');
    g.addColorStop(.85, 'rgba(240,248,255,.5)');
    g.addColorStop(1, 'rgba(240,248,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cv.width, cv.height);
  }
  s = { cv, w: base.w, h: base.h, ax: base.ax, ay: base.ay, px: base.px };
  SNOW_CACHE.set(key,s);snowPx+=s.px;
  while(snowPx>SNOW_BUDGET&&SNOW_CACHE.size>1){const k=SNOW_CACHE.keys().next().value;snowPx-=SNOW_CACHE.get(k).px;SNOW_CACHE.delete(k);}
  return s;
}

function buildingAppearance(b,pitch=1,season=1){
  const home=SofiaHomes.has(b.type),kind=(BUILDINGS[b.type]||{}).art||b.type;
  if(!home&&!SofiaAssets.shop(kind,b.variant)&&!SofiaEnvironment.decoration(kind,b.variant,true,season))return null;
  const facing=SofiaAssets.streetFacing(b.x+b.w/2,b.y+b.h/2,StreetGeometry.frontage);
  const angle=home?SofiaHomes.orientation(b.w,b.h,facing):SofiaAssets.shop(kind,b.variant)?facing:0;
  return {variant:b.variant||0,angle,pitch,season};
}
function getSprite(artId, w, h, level, night, tint, appearance) {
  const bd = BUILDINGS[artId];
  const art = (bd && bd.art) || artId;
  const def = SPRITES[art] || SPRITES.tree;
  const lv = def.single ? 1 : Math.min(level || 1, 3);
  const family=SofiaHomes.families[artId];
  const home=SofiaHomes.has(artId)&&family.size[0]===w&&family.size[1]===h;
  const shop=SofiaAssets.shop(art,appearance?.variant),env=appearance?.prop?{asset:SofiaEnvironment.vegetation(art,appearance.variant,true,appearance?.season),scale:1}:SofiaEnvironment.decoration(art,appearance?.variant,true,appearance?.season),shared=home||!!shop||!!env;
  const variant=home?SofiaHomes.variantIndex(appearance?.variant):shop?(shop.id||art):env?env.asset.id+(appearance?.prop?'|prop':'|deco')+'|s'+(env.asset.season??1):0;
  const angle=home?SofiaHomes.orientation(w,h,appearance?.angle):shop?(((Math.round((appearance?.angle||0)/(Math.PI/2))%4)+4)%4)*Math.PI/2:0;
  const pitch=shared?Math.round(Math.max(.78,Math.min(1.22,appearance?.pitch||1))*20)/20:1;
  const key = art + '|' + w + '|' + h + '|' + lv + '|' + (night ? 1 : 0) + '|' + (tint || '')+(shared?'|mesh|'+variant+'|'+angle+'|'+pitch:'');
  let s = SPRITE_CACHE.get(key);
  if (s) { SPRITE_CACHE.delete(key); SPRITE_CACHE.set(key, s); return s; }
  const S = 2, pad = 12;
  if(shared){
    let model=home?SofiaHomes.mesh(artId,variant,lv,true):shop?SofiaAssets.shopMesh(art,appearance?.variant,lv,w,h,angle):SofiaEnvironment.mesh(env.asset);
    if(env&&!home&&!shop){const vertices=new Float32Array(model.vertices);for(let i=0;i<vertices.length;i+=10){vertices[i]*=env.scale;vertices[i+1]*=env.scale;vertices[i+2]*=env.scale;}model={...model,vertices,footprint:[w,h]};}
    const projection=SofiaHomes.projected(model,{angle,halfWidth:HW,halfHeight:HH*pitch,heightScale:64,night});
    const [lx,ly,hx,hy]=projection.bounds,ax=pad-Math.floor(lx),ay=pad-Math.floor(ly);
    const W=Math.ceil(hx)+ax+pad,H=Math.ceil(hy)+ay+pad;
    const cv=document.createElement('canvas');cv.width=W*S;cv.height=H*S;
    const ctx=cv.getContext('2d');SofiaHomes.paint(ctx,projection,S,ax*S,ay*S);
    // Draw the same Cyrillic label at the shared sign location on visible fronts.
    if(shop&&model.sign){
      const si=Math.sin(angle),co=Math.cos(angle),sign=model.sign;
      if(si+co>1e-8){
        const x=w/2+si*sign.z,z=h/2+co*sign.z;
        ctx.save();ctx.translate(S*(ax+(x-z)*HW),S*(ay+(x+z)*HH*pitch-sign.y*64));
        ctx.transform((co+si)*HW*S,(co-si)*HH*pitch*S,0,64*S,0,0);
        ctx.fillStyle=night?'#ffeac9':'#fff6e2';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold '+Math.min(.065,sign.halfHeight*1.5)+'px sans-serif';
        ctx.fillText(model.label,0,0,sign.halfWidth*1.85);ctx.restore();
      }
    }
    if(tint){ctx.globalCompositeOperation='source-atop';ctx.fillStyle=tint;ctx.fillRect(0,0,cv.width,cv.height);ctx.globalCompositeOperation='source-over';}
    s={cv,w:W,h:H,ax,ay,px:cv.width*cv.height,key,mesh:true,variant,angle,pitch};
    return cacheSprite(key,s);
  }
  const W = (w + h) * HW + pad * 2;
  const H = (w + h) * HH + def.maxH + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W * S); cv.height = Math.ceil(H * S);
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);
  ctx.translate(pad + h * HW, pad + def.maxH);
  const p = new Pen(ctx, S);
  p.night = !!night;
  CURRENT_PEN = p;
  try { def.draw(p, w, h, lv, 0, !!night); } catch (e) { console.warn('sprite error', art, e); }
  if (p._signs) for (const a of p._signs) { try { p.sign.apply(p, a); } catch (e) { } }
  if (tint) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.restore();
  }
  s = { cv, w: W, h: H, ax: pad + h * HW, ay: pad + def.maxH, px: cv.width * cv.height,key };
  return cacheSprite(key,s);
}
function cacheSprite(key,s){
  SPRITE_CACHE.set(key, s);
  _spritePx += s.px;
  while (_spritePx > SPRITE_BUDGET && SPRITE_CACHE.size > 8) {
    const k = SPRITE_CACHE.keys().next().value;
    const old = SPRITE_CACHE.get(k);
    _spritePx -= old.px;
    SPRITE_CACHE.delete(k);
  }
  return s;
}

const THUMBS = new Map();
function spriteBounds(s) {
  const ctx = s.cv.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, s.cv.width, s.cv.height).data; } catch (e) { return { x0: 0, y0: 0, x1: s.cv.width, y1: s.cv.height }; }
  let x0 = s.cv.width, y0 = s.cv.height, x1 = 0, y1 = 0;
  for (let y = 0; y < s.cv.height; y += 2) {
    for (let x = 0; x < s.cv.width; x += 2) {
      if (d[(y * s.cv.width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 <= x0) return { x0: 0, y0: 0, x1: s.cv.width, y1: s.cv.height };
  return { x0: Math.max(0, x0 - 3), y0: Math.max(0, y0 - 3), x1: Math.min(s.cv.width, x1 + 3), y1: Math.min(s.cv.height, y1 + 3) };
}
function thumb(artId, size, variant=0, level=2) {
  size = size || 96;
  const home=typeof SofiaHomes!=='undefined'&&SofiaHomes.has(artId);
  const b=BUILDINGS[artId],art=(b&&b.art)||artId,shop=SofiaAssets.shop(art,variant),env=SofiaEnvironment.decoration(art,variant);
  const key = artId + '@' + size+(home?'|'+SofiaHomes.variantIndex(variant)+'|'+level:shop?'|'+(shop.id||art)+'|'+level:env?'|'+env.asset.id:'');
  if (THUMBS.has(key)) return THUMBS.get(key);
  if(home){
    const url=SofiaHomes.preview(artId,variant,level,size);
    THUMBS.set(key,url);
    return url;
  }
  const w = b ? b.size[0] : 1, h = b ? b.size[1] : 1;
  const s = getSprite(artId,w,h,shop?level:2,false,null,shop||env?{variant,angle:0,pitch:1}:null);
  const bb = spriteBounds(s);
  const R = 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size * R;
  const ctx = cv.getContext('2d');
  const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
  const sc = Math.min((size * R * .96) / bw, (size * R * .96) / bh);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(s.cv, bb.x0, bb.y0, bw, bh,
    (size * R - bw * sc) / 2, (size * R - bh * sc) / 2, bw * sc, bh * sc);
  const url = cv.toDataURL('image/png');
  THUMBS.set(key, url);
  return url;
}

async function preloadSprites(progress) {
  const ids = Object.keys(BUILDINGS);
  const total = ids.length * 2;
  let n = 0;
  for (const id of ids) {
    const b = BUILDINGS[id];
    for (let lv = 1; lv <= 2; lv++) {
      getSprite(id, b.size[0], b.size[1], lv, false);
      n++;
      if (n % 5 === 0) {
        if (progress) progress(n / total);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    thumb(id, 96);
  }
  if (progress) progress(1);
}



/* On the close 2D board, project the actual imported actor geometry using the
   same identity/profile and presentation bounds as WebGL. Bound raster work
   to one cache miss per 120 ms and cap the sprite store by pixels. */
const SofiaActorSprites=(()=>{
 const cache=new Map(),budget=2e6;let pixels=0,nextBake=0,builds=0,hits=0;
 function get(key,make,angle,pitch,night){
  const yaw=Math.round(angle/(Math.PI/4)),q=((yaw%8)+8)%8,pp=Math.round(pitch*10)/10;
  const k=[key,q,pp,night?1:0].join('|');
  if(cache.has(k)){const s=cache.get(k);cache.delete(k);cache.set(k,s);hits++;return s;}
  const at=performance.now();if(at<nextBake)return null;
  const vertices=make();if(!vertices)return null;nextBake=at+120;
  const p=SofiaHomes.projected({vertices,footprint:[0,0]},{center:false,angle:q*Math.PI/4,halfWidth:HW,halfHeight:HH*pp,heightScale:64,night});
  const [x,y,X,Y]=p.bounds;if(!p.faces.length||![x,y,X,Y].every(Number.isFinite))return null;
  const ax=3-Math.floor(x),ay=3-Math.floor(y),w=Math.ceil(X)+ax+3,h=Math.ceil(Y)+ay+3;
  if(w<=0||h<=0||w>256||h>256)return null;
  const cv=document.createElement('canvas'),S=2;cv.width=w*S;cv.height=h*S;
  SofiaHomes.paint(cv.getContext('2d'),p,S,ax*S,ay*S);
  const s={cv,ax,ay,w,h,px:cv.width*cv.height};
  cache.set(k,s);pixels+=s.px;builds++;
  while(pixels>budget&&cache.size>1){const first=cache.keys().next().value;pixels-=cache.get(first).px;cache.delete(first);}
  return s;
 }
 function pedestrian(p,game,pitch,night){
  const d=SofiaActorAssets.appearance(p,game);if(d.umbrella||p.photo>0||p.state==='photo')return null;
  const registry=SofiaActorAssets.registry,entry=registry.pedestrianEntry(p.seed,d.season);if(!entry)return null;
  const phase=SofiaPedRig.frames(p.ph,4),index=phase.a*3,gait=p.idle?0:Math.round(SofiaPedRig.gait(p.gait??1)*2)/2;
  return get('ped|'+entry.id+'|'+index+'|'+gait,()=>{
   const m=registry.pedestrian(p.seed,d.season);if(!m)return null;
   let a;
   if(m.skinned)a=SofiaActorAssets.skinWithPalette(m,SofiaActorAssets.skinPalette(m,{a:index,b:(index+1)%12,t:0},gait));
   else a=new Float32Array(gait===0?m.idle:m.frames[index]);
   const scale=WorldScale.pedestrianMeshScale*.96;
   for(let i=0;i<a.length;i+=10){a[i]*=scale;a[i+1]*=scale;a[i+2]*=scale;}
   return a;
  },Math.atan2(p.fx||0,p.fy??1),pitch,night);
 }
 function vehicle(kind,profile,paint,angle,pitch,night){
  const registry=SofiaActorAssets.registry,entry=registry.vehicleEntry(kind,profile.id);if(!entry)return null;
  return get('veh|'+entry.id+'|'+(paint||''),()=>{
   const m=registry.vehicle(kind,profile.id);if(!m)return null;
   const a=new Float32Array(m.vertices),dim=VehicleGeometry.size(kind),h=dim.h*WorldScale.vehicleHeightFactor(kind)*(['bus','trolleybus','tram'].includes(kind)?1:profile.height);
   const tint=paint&&/^#[a-f0-9]{6}$/i.test(paint)&&['sedan','hatch','van'].includes(kind)?[1,3,5].map(i=>parseInt(paint.slice(i,i+2),16)/255):null;
   for(let i=0;i<a.length;i+=10){
    a[i]*=dim.w;a[i+1]*=h;a[i+2]*=dim.l;
    const nx=a[i+3]/dim.w,ny=a[i+4]/h,nz=a[i+5]/dim.l,n=Math.hypot(nx,ny,nz)||1;
    a[i+3]=nx/n;a[i+4]=ny/n;a[i+5]=nz/n;
    if(tint&&Math.abs(a[i+6]-.80)<.001&&Math.abs(a[i+7]-.81)<.001&&Math.abs(a[i+8]-.83)<.001){
     for(let k=0;k<3;k++)a[i+6+k]=a[i+6+k]*.08+tint[k]*.92;
    }
   }
   return a;
  },angle,pitch,night);
 }
 function draw(ctx,s,x,y,z){if(!s)return false;ctx.drawImage(s.cv,x-s.ax*z,y-s.ay*z,s.w*z,s.h*z);return true;}
 return Object.freeze({pedestrian,vehicle,draw,stats:()=>({pixels,budget,builds,hits,entries:cache.size})});
})();
