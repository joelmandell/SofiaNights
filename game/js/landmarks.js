'use strict';
/* ============================================================
   SofiaNights · landmarks of Sofia, painted in isometric
   ============================================================ */

function archOpen(p, A, B, z0, z1, col, stroke) {
  const a0 = p.P(A[0], A[1], z0), a1 = p.P(B[0], B[1], z0);
  const b0 = p.P(A[0], A[1], z1), b1 = p.P(B[0], B[1], z1);
  const c = p.c;
  c.beginPath();
  c.moveTo(a0[0], a0[1]); c.lineTo(a1[0], a1[1]); c.lineTo(b1[0], b1[1]);
  c.quadraticCurveTo((b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2 - (z1 - z0) * .32, b0[0], b0[1]);
  c.closePath();
  if (col) { c.fillStyle = col; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = .8; c.stroke(); }
}
function pine(p, x, y, s, col) {
  const c = p.c;
  c.fillStyle = '#5b4232';
  c.fillRect(x - 1.2 * s, y - 4 * s, 2.4 * s, 4 * s);
  for (let k = 0; k < 3; k++) {
    const yy = y - 4 * s - k * 6 * s;
    const ww = (10 - k * 2.4) * s;
    c.beginPath(); c.moveTo(x, yy - 10 * s); c.lineTo(x + ww, yy); c.lineTo(x - ww, yy); c.closePath();
    c.fillStyle = k === 2 ? shade(col, .12) : col; c.fill();
  }
}
function statueFig(p, x, y, h, col, faceCol) {
  const c = p.c;
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - h * .16, y); c.lineTo(x - h * .1, y - h * .72);
  c.lineTo(x + h * .1, y - h * .72); c.lineTo(x + h * .16, y);
  c.closePath(); c.fill();
  c.beginPath(); c.arc(x, y - h * .82, h * .11, 0, 7); c.fillStyle = faceCol || col; c.fill();
  c.strokeStyle = col; c.lineWidth = h * .07;
  c.beginPath(); c.moveTo(x - h * .1, y - h * .62); c.lineTo(x - h * .26, y - h * .5); c.stroke();
  c.beginPath(); c.moveTo(x + h * .1, y - h * .62); c.lineTo(x + h * .26, y - h * .78); c.stroke();
}

/* ---------------- Alexander Nevsky ---------------- */
sprite('nevsky', 200, (p, w, h) => {
  const cream = '#f2e2c2', creamD = '#d8c5a2';
  p.shadow(0, 0, 3, 3, .55);
  diamond(p, 0, 0, 3, 3, 0, '#b9b09a');
  p.box(.12, .12, 2.76, 2.76, 5, { top: '#e8dcc2', left: '#d3c4a6', right: '#b3a488' });
  p.box(.6, .6, 1.8, 1.8, 44, { top: sh(cream, .1), left: cream, right: creamD });
  p.wall([.6, 2.4], [2.4, 2.4], 6, 9, 'rgba(160,80,60,.5)');
  p.wall([.6, 2.4], [2.4, 2.4], 17, 19, 'rgba(160,80,60,.4)');
  for (let k = 0; k < 5; k++) archOpen(p, [.72 + k * .36, 2.4], [1.0 + k * .36, 2.4], 25, 39, '#5c7a92', 'rgba(80,60,40,.35)');
  for (let k = 0; k < 5; k++) archOpen(p, [.72 + k * .36, 2.4], [1.0 + k * .36, 2.4], 11, 20, '#5c7a92');
  for (let k = 0; k < 4; k++) archOpen(p, [2.4, .74 + k * .4], [2.4, 1.02 + k * .4], 25, 39, '#4f6d86');
  // main drum + dome
  const c = p.P(1.5, 1.5, 44);
  p.tower(c[0], c[1], 0, 27, 9, '#f0dcb6', { bands: 2 });
  p.dome(c[0], c[1], 9, 27, 50, { gold: '#f9d67f', gold2: '#ab7624' });
  // corner domes
  for (const [i, j] of [[.62, .62], [2.38, .62], [.62, 2.38], [2.38, 2.38]]) {
    const q = p.P(i, j, 44);
    p.tower(q[0], q[1], 0, 11, 12, '#f0dcb6');
    p.dome(q[0], q[1], 12, 11, 22, { gold: '#f6cf74', gold2: '#a97224' });
  }
  // bell tower at the west end
  p.box(.02, 1.35, .66, .66, 82, { top: sh(cream, .12), left: cream, right: creamD });
  p.wall([.02, 2.01], [.68, 2.01], 68, 80, '#5c7a92');
  archOpen(p, [.12, 2.01], [.3, 2.01], 70, 79, '#4f6d86');
  archOpen(p, [.4, 2.01], [.58, 2.01], 70, 79, '#4f6d86');
  p.dome(p.P(.35, 1.68, 82)[0], p.P(.35, 1.68, 82)[1], 0, 12, 24, {});
  // triple portal under a stone frame, lamps burning inside
  p.wall([1.08, 2.4], [1.92, 2.4], 0, 27, '#e4d0aa');
  p.wall([1.08, 2.4], [1.92, 2.4], 27, 30, '#f6e6c2');
  for (const [a0, b0] of [[1.13, 1.38], [1.39, 1.64], [1.65, 1.90]]) {
    archOpen(p, [a0, 2.4], [b0, 2.4], 0, 21, '#3d2619', 'rgba(255,214,150,.5)');
    p.wall([a0 + .02, 2.4], [b0 - .02, 2.4], 0, 2, 'rgba(255,220,170,.35)');
  }
  p.signLater(p.P(1.5, 2.42, 30)[0], p.P(1.5, 2.42, 30)[1], 'АЛЕКСАНДЪР НЕВСКИ', { size: 3.4, bg: 'rgba(60,40,30,.55)', fg: '#ffe3a8', pad: .9 });
  if (p.night) {
    const g = p.P(1.5, 2.42, 12);
    p.lampGlow(g[0], g[1], 30, '#ffce7a');
  }
}, true);

/* ---------------- NDK ---------------- */
sprite('ndk', 150, (p, w, h) => {
  p.shadow(0, 0, 3, 2, .5);
  diamond(p, 0, 0, 3, 2, 0, '#b4ab98');
  p.box(.1, .15, 2.8, 1.7, 7, { top: '#dcd6c8', left: '#c8c2b4', right: '#a8a294' });
  p.box(.3, .3, 2.4, 1.15, 46, { top: '#f2f0e8', left: '#e8e6de', right: '#c9c7bf' });
  p.wall([.3, 1.45], [2.7, 1.45], 8, 44, 'rgba(86,116,136,.55)');
  for (let f = 1; f < 4; f++) p.wall([.3, 1.45], [2.7, 1.45], 8 + f * 9, 9.4 + f * 9, 'rgba(190,190,182,.85)');
  for (let k = 0; k < 10; k++) {
    p.wall([.42 + k * .23, 1.45], [.5 + k * .23, 1.45], 7, 46, 'rgba(238,236,228,.98)');
    p.wall([.52 + k * .23, 1.45], [.545 + k * .23, 1.45], 7, 46, 'rgba(120,120,116,.35)');
  }
  // entrance canopy
  p.poly([p.P(.9, 1.45, 10), p.P(2.1, 1.45, 10), p.P(2.1, 1.7, 10), p.P(.9, 1.7, 10)], '#7d7f80');
  p.wall([.9, 1.7], [2.1, 1.7], 10, 12, '#5f6163');
  // roof edge
  p.flatRoof(.3, .3, 2.4, 1.15, 46, { top: '#cfcdc5', left: '#e8e6de', right: '#c9c7bf', parapet: 2 });
  // steps
  for (let k = 0; k < 4; k++) p.box(.55 + k * .07, 1.5 + k * .1, 1.9 - k * .14, .12, 2 + k * 2.4, { top: '#e4e0d6', left: '#d2cec4', right: '#b6b2a8' });
  // fountains
  waterTile(p, .55, 1.82, 1.9, .14, 1.2);
  for (let k = 0; k < 7; k++) {
    const a = p.P(.65 + k * .26, 1.89, 1.2);
    p.c.strokeStyle = 'rgba(200,240,250,.75)'; p.c.lineWidth = 1.2;
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.quadraticCurveTo(a[0] + 1, a[1] - 10, a[0] + 2, a[1] - 14); p.c.stroke();
    p.c.fillStyle = 'rgba(220,245,255,.5)'; p.c.beginPath(); p.c.arc(a[0] + 2, a[1] - 15, 1.6, 0, 7); p.c.fill();
  }
  flag(p.P(2.55, .4, 46)[0], p.P(2.55, .4, 46)[1], 18, '#f7f3e8');
  p.signLater(p.P(1.5, 1.47, 22)[0], p.P(1.5, 1.47, 22)[1], 'НДК', { size: 7, bg: 'rgba(40,32,36,.7)', fg: '#ffe2a0', pad: 2 });
}, true);

/* ---------------- National Theatre ---------------- */
sprite('nationaltheatre', 150, (p, w, h) => {
  const cream = '#f4e7cc';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b8af9c');
  p.box(.1, .2, 1.8, 1.3, 4, { top: '#ded3bb', left: '#c9bea5', right: '#a99e86' });
  p.box(.25, .35, 1.5, .95, 32, { top: sh(cream, .1), left: cream, right: sh(cream, -.14) });
  p.box(.08, .5, .3, .8, 26, { top: sh(cream, .1), left: cream, right: sh(cream, -.14) });
  p.box(1.62, .5, .3, .8, 26, { top: sh(cream, .1), left: cream, right: sh(cream, -.14) });
  // columns
  for (let k = 0; k < 6; k++) {
    const u = .35 + k * .24;
    const a = p.P(u, 1.3, 0);
    p.c.fillStyle = '#fcf6e8'; p.c.fillRect(a[0] - 2.2, a[1] - 25, 4.4, 25);
    p.c.fillStyle = 'rgba(130,110,85,.2)'; p.c.fillRect(a[0] + 1.2, a[1] - 25, 1.4, 25);
    p.c.fillStyle = '#fcf6e8'; p.c.fillRect(a[0] - 3, a[1] - 26, 6, 1.6);
  }
  p.poly([p.P(.2, 1.3, 26), p.P(1.8, 1.3, 26), p.P(1.8, 1.3, 33), p.P(.2, 1.3, 33)], '#f0e2c4');
  p.poly([p.P(.2, 1.3, 33), p.P(1.8, 1.3, 33), p.P(1.0, 1.3, 43)], '#e2d2b0', 'rgba(110,90,60,.3)');
  for (const u of [.4, 1.0, 1.6]) statueFig(p, p.P(u, 1.32, 34)[0], p.P(u, 1.32, 34)[1], 8, '#d9cdb5');
  p.signLater(p.P(1.0, 1.33, 20)[0], p.P(1.0, 1.33, 20)[1], 'НАРОДЕН ТЕАТЪР', { size: 3.6, bg: 'rgba(70,40,30,.75)', fg: '#ffd98a', pad: .9 });
  p.flatRoof(.25, .35, 1.5, .95, 32, { top: '#a89b83', left: cream, right: sh(cream, -.14) });
  // garden fountain
  const f = p.P(1.0, 1.78, 0);
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 14, 6, 0, 0, 7); p.c.fillStyle = '#b8b0a0'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 11, 4.4, 0, 0, 7); p.c.fillStyle = '#7fb0c4'; p.c.fill();
  p.c.fillStyle = '#a8d8e8'; p.c.beginPath(); p.c.arc(f[0], f[1] - 8, 2, 0, 7); p.c.fill();
  p.tree(p.P(.2, 1.7, 0)[0], p.P(.2, 1.7, 0)[1], .5, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
}, true);

/* ---------------- Central Market Hall ---------------- */
sprite('halite', 130, (p, w, h) => {
  const cream = '#f0e0be';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b6ad9a');
  p.box(.1, .25, 1.8, 1.5, 24, { top: sh(cream, .1), left: cream, right: sh(cream, -.15) });
  for (let k = 0; k < 5; k++) archOpen(p, [.22 + k * .33, 1.75], [.47 + k * .33, 1.75], 0, 14, '#6d5334', 'rgba(60,40,25,.35)');
  p.wall([.1, 1.75], [1.9, 1.75], 15, 18, 'rgba(160,80,60,.4)');
  // glass barrel roof
  for (let k = 0; k < 8; k++) {
    const i0 = .15 + k * .22, i1 = i0 + .22;
    p.poly([p.P(i0, 1.7, 24), p.P(i1, 1.7, 24), p.P(i1, .9, 38), p.P(i0, .9, 38)], k % 2 ? 'rgba(126,186,182,.92)' : 'rgba(158,212,204,.92)');
    p.poly([p.P(i0, .9, 38), p.P(i1, .9, 38), p.P(i1, .2, 24), p.P(i0, .2, 24)], 'rgba(104,164,160,.85)');
    p.poly([p.P(i0, 1.7, 24), p.P(i1, 1.7, 24), p.P(i1, 1.62, 24), p.P(i0, 1.62, 24)], '#5f7f6a');
    p.poly([p.P(i0, 1.7, 24), p.P(i0, .9, 38)], null, 'rgba(60,100,90,.5)');
    p.poly([p.P(i0, .9, 38), p.P(i0, .2, 24)], null, 'rgba(60,100,90,.4)');
  }
  // clock tower
  p.box(.82, .75, .36, .36, 52, { top: '#e6d6b6', left: '#f0e0be', right: '#d2c1a0' });
  p.c.fillStyle = '#f7f0dc'; p.c.beginPath(); p.c.arc(p.P(1.0, .93, 46)[0], p.P(1.0, .93, 46)[1], 5.5, 0, 7); p.c.fill();
  p.c.strokeStyle = '#5a4432'; p.c.lineWidth = .8; p.c.stroke();
  p.c.beginPath(); p.c.moveTo(p.P(1.0, .93, 46)[0], p.P(1.0, .93, 46)[1]); p.c.lineTo(p.P(1.0, .93, 46)[0] + 3, p.P(1.0, .93, 46)[1] - 2); p.c.stroke();
  p.dome(p.P(1.0, .93, 52)[0], p.P(1.0, .93, 52)[1], 0, 8, 12, {});
  p.signLater(p.P(1.0, 1.77, 20)[0], p.P(1.0, 1.77, 20)[1], 'ЦЕНТРАЛНИ ХАЛИ', { size: 3.8, bg: 'rgba(60,40,30,.75)', fg: '#ffe0a0', pad: 1 });
  // crates
  produceCrate(p, p.P(.3, 1.88, 0)[0], p.P(.3, 1.88, 0)[1], '#e2553c');
  produceCrate(p, p.P(1.7, 1.9, 0)[0], p.P(1.7, 1.9, 0)[1], '#f0b53f');
}, true);

/* ---------------- Banya Bashi Mosque ---------------- */
sprite('mosque', 150, (p, w, h) => {
  const cream = '#efe0c0';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b4ab98');
  p.box(.2, .35, 1.6, 1.3, 20, { top: sh(cream, .1), left: cream, right: sh(cream, -.16) });
  for (let k = 0; k < 3; k++) archOpen(p, [.35 + k * .45, 1.65], [.65 + k * .45, 1.65], 2, 14, '#5c7a92', 'rgba(80,60,40,.3)');
  // main dome
  const c = p.P(1.0, 1.0, 20);
  p.tower(c[0], c[1], 0, 22, 10, cream);
  p.dome(c[0], c[1], 10, 22, 34, { gold: '#d9d2c2', gold2: '#9a9488', cross: '#e8dfc8' });
  // half domes
  for (const [i, j] of [[.4, .55], [1.6, .55]]) {
    const q = p.P(i, j, 20);
    p.dome(q[0], q[1], 0, 9, 14, { gold: '#ded7c8', gold2: '#9c968a', cross: '#e8dfc8' });
  }
  // minaret
  const m = p.P(1.72, .3, 0);
  p.tower(m[0], m[1], 0, 4, 86, '#f0e4c8', { bands: 3 });
  p.c.beginPath(); p.c.ellipse(m[0], m[1] - 62, 6, 3, 0, 0, 7); p.c.fillStyle = '#e2d4b4'; p.c.fill();
  p.c.beginPath(); p.c.moveTo(m[0], m[1] - 90); p.c.lineTo(m[0] + 5, m[1] - 78); p.c.lineTo(m[0] - 5, m[1] - 78); p.c.closePath();
  p.c.fillStyle = '#8f9a90'; p.c.fill();
  p.c.strokeStyle = '#d9c98f'; p.c.lineWidth = 1.4;
  p.c.beginPath(); p.c.arc(m[0], m[1] - 94, 3, 0, 7); p.c.stroke();
  p.signLater(p.P(.95, 1.66, 15)[0], p.P(.95, 1.66, 15)[1], 'БАНЯ БАШИ', { size: 3.6, bg: 'rgba(50,55,50,.7)', fg: '#f2e8cc', pad: 1 });
}, true);

/* ---------------- Sofia Synagogue ---------------- */
sprite('synagogue', 140, (p, w, h) => {
  const cream = '#f1e3c4';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b5ac99');
  p.box(.2, .35, 1.6, 1.3, 32, { top: sh(cream, .1), left: cream, right: sh(cream, -.16) });
  for (let k = 0; k < 3; k++) p.wall([.2, 1.65], [1.8, 1.65], 6 + k * 8, 7.5 + k * 8, 'rgba(150,70,55,.45)');
  for (let k = 0; k < 3; k++) archOpen(p, [.4 + k * .45, 1.65], [.7 + k * .45, 1.65], 10, 26, '#c9a05a', 'rgba(90,60,40,.4)');
  // dome
  const c = p.P(1.0, 1.0, 32);
  p.tower(c[0], c[1], 0, 19, 8, cream);
  p.dome(c[0], c[1], 8, 19, 30, { gold: '#d8c9a8', gold2: '#8f8064', cross: '#e8dcc0' });
  // moorish facade arches
  for (let k = 0; k < 5; k++) archOpen(p, [.28 + k * .3, 1.66], [.46 + k * .3, 1.66], 0, 6, '#8a5a3a');
  p.signLater(p.P(1.0, 1.67, 24)[0], p.P(1.0, 1.67, 24)[1], 'СИНАГОГА', { size: 3.8, bg: 'rgba(50,40,45,.72)', fg: '#f4dfae', pad: 1 });
}, true);

/* ---------------- Saint Sofia statue ---------------- */
sprite('svetasofia', 150, (p, w, h) => {
  p.shadow(.2, .2, .6, .6, .35);
  diamond(p, 0, 0, 1, 1, 0, '#b8b09c');
  const a = p.P(.5, .5, 0);
  // stepped pedestal
  p.c.fillStyle = '#c9c0ad'; p.c.fillRect(a[0] - 10, a[1] - 6, 20, 6);
  p.c.fillStyle = '#b0a691'; p.c.fillRect(a[0] - 8, a[1] - 10, 16, 4);
  p.c.fillStyle = '#d3cab7'; p.c.fillRect(a[0] - 6, a[1] - 14, 12, 4);
  // column
  p.c.fillStyle = '#c2b8a2'; p.c.fillRect(a[0] - 3.2, a[1] - 52, 6.4, 38);
  p.c.fillStyle = 'rgba(255,255,255,.22)'; p.c.fillRect(a[0] - 2.4, a[1] - 52, 1.6, 38);
  p.c.fillStyle = '#cfc5ae'; p.c.fillRect(a[0] - 5, a[1] - 54, 10, 3);
  // figure
  statueFig(p, a[0], a[1] - 54, 34, '#5f7a68', '#e0b95c');
  // laurel + owl
  p.c.strokeStyle = '#e0b95c'; p.c.lineWidth = 1.2;
  p.c.beginPath(); p.c.arc(a[0], a[1] - 82, 4.2, 3.4, 6.1); p.c.stroke();
  p.c.fillStyle = '#d8b25a'; p.c.beginPath(); p.c.arc(a[0] + 8, a[1] - 72, 1.8, 0, 7); p.c.fill();
  if (p.night) p.lampGlow(a[0], a[1] - 76, 20, '#ffd98a');
}, true);

/* ---------------- The Largo ---------------- */
sprite('largo', 140, (p, w, h) => {
  const cream = '#f0e3c6';
  p.shadow(0, 0, 3, 2, .5);
  diamond(p, 0, 0, 3, 2, 0, '#b7ae9b');
  p.box(.2, .3, 2.6, 1.2, 38, { top: sh(cream, .1), left: cream, right: sh(cream, -.16) });
  p.box(.2, .3, 2.6, 1.2, 3, { top: '#cfc4ae', left: '#b5aa94', right: '#9a907b' });
  // colonnade
  for (let k = 0; k < 10; k++) {
    const u = .28 + k * .25;
    const a = p.P(u, 1.5, 0);
    p.c.fillStyle = '#fbf4e2'; p.c.fillRect(a[0] - 1.8, a[1] - 30, 3.6, 30);
    p.c.fillStyle = 'rgba(130,110,85,.18)'; p.c.fillRect(a[0] + 1, a[1] - 30, 1.1, 30);
  }
  p.wall([.2, 1.5], [2.8, 1.5], 30, 38, '#e8d9b8');
  // flags
  for (const u of [.5, 1.5, 2.5]) flag(p.P(u, .4, 38)[0], p.P(u, .4, 38)[1], 16, u === 1.5 ? '#f2e8d8' : '#d9b25a');
  p.signLater(p.P(1.5, 1.52, 24)[0], p.P(1.5, 1.52, 24)[1], 'ЛАРГО', { size: 5.4, bg: 'rgba(50,40,35,.7)', fg: '#ffe2a0', pad: 1.4 });
  // roman ruins in front
  for (let k = 0; k < 3; k++) {
    p.box(.35 + k * .3, 1.68, .18, .18, 10 + k * 3, { top: '#d9cdb4', left: '#bfb39a', right: '#a3977f' });
  }
  p.poly([p.P(.3, 1.62, 0), p.P(1.4, 1.62, 0), p.P(1.4, 1.9, 0), p.P(.3, 1.9, 0)], 'rgba(200,180,150,.5)', 'rgba(120,100,70,.3)');
  p.c.fillStyle = 'rgba(190,110,90,.5)'; p.c.fillRect(p.P(.6, 1.72, 0)[0], p.P(.6, 1.72, 0)[1], 6, 4);
  p.c.fillStyle = 'rgba(90,130,150,.5)'; p.c.fillRect(p.P(.85, 1.78, 0)[0], p.P(.85, 1.78, 0)[1], 5, 3);
}, true);

/* ---------------- Sofia University ---------------- */
sprite('university', 160, (p, w, h) => {
  const cream = '#f4e8cd';
  p.shadow(0, 0, 3, 2, .5);
  diamond(p, 0, 0, 3, 2, 0, '#b7ae9b');
  p.box(.2, .3, 2.6, 1.2, 4, { top: '#ded3bb', left: '#c9bea5', right: '#a99e86' });
  p.box(.35, .4, 2.3, 1.0, 38, { top: sh(cream, .1), left: cream, right: sh(cream, -.15) });
  winL(p, .35, .4, 2.3, 1.0, 10, 34, 8, 2, { glass: '#5f7f9a', ww: .58 });
  winR(p, .35, .4, 2.3, 1.0, 10, 34, 3, 2, { glass: '#5f7f9a' });
  p.flatRoof(.35, .4, 2.3, 1.0, 38, { top: '#b4a98f', left: cream, right: sh(cream, -.15), parapet: 3 });
  // central portico
  p.box(1.0, .45, 1.0, 1.0, 48, { top: sh(cream, .12), left: cream, right: sh(cream, -.15) });
  for (let k = 0; k < 4; k++) {
    const a = p.P(1.1 + k * .22, 1.45, 0);
    p.c.fillStyle = '#fcf6e8'; p.c.fillRect(a[0] - 2.4, a[1] - 30, 4.8, 30);
    p.c.fillStyle = 'rgba(130,110,85,.2)'; p.c.fillRect(a[0] + 1.4, a[1] - 30, 1.4, 30);
  }
  p.poly([p.P(1.02, 1.45, 30), p.P(1.98, 1.45, 30), p.P(1.98, 1.45, 36), p.P(1.02, 1.45, 36)], '#f0e2c4');
  p.poly([p.P(1.02, 1.45, 36), p.P(1.98, 1.45, 36), p.P(1.5, 1.45, 46)], '#e2d2b0', 'rgba(110,90,60,.3)');
  p.dome(p.P(1.5, .95, 48)[0], p.P(1.5, .95, 48)[1], 0, 12, 16, { gold: '#d9c9a4', gold2: '#94835f', cross: '#e8dcc0' });
  flag(p.P(2.6, .45, 38)[0], p.P(2.6, .45, 38)[1], 18, '#f7f3e8');
  p.signLater(p.P(1.5, 1.47, 22)[0], p.P(1.5, 1.47, 22)[1], 'СОФИЙСКИ УНИВЕРСИТЕТ', { size: 3.4, bg: 'rgba(50,45,40,.72)', fg: '#ffe6b0', pad: .9 });
}, true);

/* ---------------- National Library ---------------- */
sprite('nationallibrary', 150, (p, w, h) => {
  const white = '#f7f2e6';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b6ad9a');
  p.box(.12, .3, 1.76, 1.2, 4, { top: '#e2d9c8', left: '#cdc4b2', right: '#ada492' });
  p.box(.25, .4, 1.5, 1.0, 36, { top: sh(white, .08), left: white, right: sh(white, -.13) });
  for (let k = 0; k < 7; k++) {
    const a = p.P(.33 + k * .22, 1.4, 0);
    p.c.fillStyle = '#fffaf0'; p.c.fillRect(a[0] - 2, a[1] - 26, 4, 26);
    p.c.fillStyle = 'rgba(130,115,90,.18)'; p.c.fillRect(a[0] + 1.2, a[1] - 26, 1.2, 26);
  }
  p.poly([p.P(.2, 1.4, 26), p.P(1.8, 1.4, 26), p.P(1.8, 1.4, 34), p.P(.2, 1.4, 34)], '#f2ecdd');
  p.poly([p.P(.2, 1.4, 34), p.P(1.8, 1.4, 34), p.P(1.0, 1.4, 46)], '#e8e0cd', 'rgba(110,100,80,.3)');
  p.flatRoof(.25, .4, 1.5, 1.0, 36, { top: '#b9b0a0', left: white, right: sh(white, -.13), parapet: 2 });
  // steps
  for (let k = 0; k < 3; k++) p.box(.4 + k * .05, 1.45 + k * .12, 1.2 - k * .1, .12, 2 + k * 2, { top: '#eee7d7', left: '#d8d0be', right: '#bab2a0' });
  p.signLater(p.P(1.0, 1.41, 20)[0], p.P(1.0, 1.41, 20)[1], 'НАРОДНА БИБЛИОТЕКА', { size: 3.2, bg: 'rgba(60,55,45,.72)', fg: '#ffe9b8', pad: .8 });
}, true);

/* ---------------- Ancient Serdica ---------------- */
sprite('serdica', 96, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .35);
  diamond(p, 0, 0, 2, 2, 0, '#c3b79e');
  // mosaic floor
  p.poly([p.P(.35, .5, 0), p.P(1.6, .5, 0), p.P(1.6, 1.5, 0), p.P(.35, 1.5, 0)], '#d9c9a6', 'rgba(120,100,70,.3)');
  for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) {
    p.poly([p.P(.45 + k * .22, .6 + r * .22, .2), p.P(.55 + k * .22, .6 + r * .22, .2),
      p.P(.55 + k * .22, .7 + r * .22, .2), p.P(.45 + k * .22, .7 + r * .22, .2)],
      ['#b8644e', '#7f8f6a', '#c9a86a', '#6f7f96'][(k + r) % 4]);
  }
  // walls
  p.box(.2, .3, .3, 1.4, 12, { top: '#d3c7ae', left: '#bcb098', right: '#a1967f' });
  p.box(.2, 1.55, 1.5, .25, 9, { top: '#d3c7ae', left: '#bcb098', right: '#a1967f' });
  p.box(1.45, .55, .25, 1.2, 11, { top: '#d3c7ae', left: '#bcb098', right: '#a1967f' });
  // columns
  for (const [i, j] of [[.55, .62], [.9, .62], [1.2, .62], [.55, 1.15]]) {
    const a = p.P(i, j, 0);
    p.c.fillStyle = '#e6ddc8'; p.c.fillRect(a[0] - 2.4, a[1] - 26, 4.8, 26);
    p.c.fillStyle = 'rgba(255,255,255,.3)'; p.c.fillRect(a[0] - 2, a[1] - 26, 1.4, 26);
    p.c.fillStyle = '#d8cfb8'; p.c.fillRect(a[0] - 3.4, a[1] - 28, 6.8, 2.4);
    p.c.fillRect(a[0] - 3.4, a[1] - 3, 6.8, 3);
  }
  // glass canopy
  p.poly([p.P(.45, .5, 34), p.P(1.35, .5, 34), p.P(1.35, 1.3, 34), p.P(.45, 1.3, 34)], 'rgba(180,215,230,.35)', 'rgba(100,130,145,.45)');
  for (const [i, j] of [[.45, .5], [1.35, .5], [.45, 1.3], [1.35, 1.3]]) {
    p.poly([p.P(i, j, 0), p.P(i + .04, j, 0), p.P(i + .04, j, 34), p.P(i, j, 34)], 'rgba(120,130,135,.55)');
  }
  p.signLater(p.P(.9, 1.68, 0)[0], p.P(.9, 1.68, 0)[1] - 4, 'АНТИЧНА СЕРДИКА', { size: 3, bg: 'rgba(60,50,40,.7)', fg: '#ffe9b8', pad: .7 });
}, true);

/* ---------------- Sveta Nedelya ---------------- */
sprite('nedelya', 150, (p, w, h) => {
  const cream = '#f1e2c2';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b5ac99');
  p.box(.25, .4, 1.5, 1.2, 26, { top: sh(cream, .1), left: cream, right: sh(cream, -.16) });
  for (let k = 0; k < 3; k++) archOpen(p, [.4 + k * .42, 1.6], [.68 + k * .42, 1.6], 6, 20, '#5c7a92', 'rgba(80,60,40,.35)');
  for (let k = 0; k < 2; k++) archOpen(p, [1.75, .55 + k * .4], [1.75, .8 + k * .4], 6, 20, '#4f6d86');
  const c = p.P(1.0, 1.0, 26);
  p.tower(c[0], c[1], 0, 17, 9, cream);
  p.dome(c[0], c[1], 9, 17, 26, { gold: '#e0c884', gold2: '#9a7a30' });
  // bell tower
  p.box(.15, .2, .55, .55, 56, { top: sh(cream, .1), left: cream, right: sh(cream, -.16) });
  archOpen(p, [.25, .75], [.6, .75], 44, 54, '#4f6d86');
  p.dome(p.P(.42, .47, 56)[0], p.P(.42, .47, 56)[1], 0, 9, 18, { gold: '#e0c884', gold2: '#9a7a30' });
  p.signLater(p.P(1.0, 1.62, 15)[0], p.P(1.0, 1.62, 15)[1], 'СВЕТА НЕДЕЛЯ', { size: 3.4, bg: 'rgba(55,42,35,.72)', fg: '#ffe4ae', pad: .9 });
}, true);

/* ---------------- Boyana Church ---------------- */
sprite('boyana', 110, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .4);
  diamond(p, 0, 0, 2, 2, 0, '#6f9a52');
  // stone church
  p.box(.45, .55, 1.0, .8, 20, { top: '#d8cdb4', left: '#c4b99e', right: '#a79c82' });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
    p.poly([p.P(.5 + k * .18, 1.35, 2 + r * 6), p.P(.62 + k * .18, 1.35, 2 + r * 6),
      p.P(.62 + k * .18, 1.35, 5 + r * 6), p.P(.5 + k * .18, 1.35, 5 + r * 6)], 'rgba(255,255,255,.07)');
  }
  // apse
  const ap = p.P(1.5, .9, 0);
  p.tank(ap[0], ap[1], 0, 10, 18, '#cfc4a9');
  // roof + cross dome
  p.gable(.42, .52, 1.06, .86, 20, 9, { top: '#a3543c', front: '#b4624a', side: '#8a4330' });
  const c = p.P(1.0, .95, 28);
  p.tower(c[0], c[1], 0, 8, 6, '#d8cdb4');
  p.dome(c[0], c[1], 6, 8, 13, { gold: '#c9a45c', gold2: '#8a6a2a', cross: '#e8dcc0' });
  archOpen(p, [.85, 1.35], [1.15, 1.35], 0, 12, '#5a4432');
  // trees + wall
  p.tree(p.P(.2, 1.75, 0)[0], p.P(.2, 1.75, 0)[1], .7, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  p.tree(p.P(1.75, .25, 0)[0], p.P(1.75, .25, 0)[1], .55, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
  for (let k = 0; k < 5; k++) p.box(.3 + k * .3, 1.78, .24, .12, 7, { top: '#bfb39a', left: '#a89c84', right: '#8f846d' });
}, true);

/* ---------------- Kopitoto TV tower ---------------- */
sprite('kopitoto', 210, (p, w, h) => {
  p.shadow(.15, .15, .7, .7, .3);
  // rocky base
  p.c.fillStyle = '#8f8a7c';
  p.c.beginPath(); p.c.moveTo(-20, 6); p.c.lineTo(-12, -6); p.c.lineTo(0, -12); p.c.lineTo(14, -6); p.c.lineTo(22, 6); p.c.closePath(); p.c.fill();
  p.c.fillStyle = '#a8a294';
  p.c.beginPath(); p.c.moveTo(-14, -2); p.c.lineTo(-6, -10); p.c.lineTo(4, -8); p.c.lineTo(10, -1); p.c.closePath(); p.c.fill();
  pine(p, -14, 4, .45, '#3f6a3a'); pine(p, 14, 4, .4, '#3f6a3a');
  const a = p.P(.5, .5, 4);
  // lattice tower
  for (let k = 0; k < 8; k++) {
    const t0 = k / 8, t1 = (k + 1) / 8;
    const y0 = a[1] - t0 * 120, y1 = a[1] - t1 * 120;
    const w0 = lerp(9, 2.4, t0), w1 = lerp(9, 2.4, t1);
    p.c.strokeStyle = k % 2 ? '#e8e4dc' : '#c9483c'; p.c.lineWidth = 2.2;
    p.c.beginPath(); p.c.moveTo(a[0] - w0, y0); p.c.lineTo(a[0] - w1, y1); p.c.stroke();
    p.c.beginPath(); p.c.moveTo(a[0] + w0, y0); p.c.lineTo(a[0] + w1, y1); p.c.stroke();
    p.c.lineWidth = .8; p.c.strokeStyle = 'rgba(230,226,218,.7)';
    p.c.beginPath(); p.c.moveTo(a[0] - w0, y0); p.c.lineTo(a[0] + w1, y1); p.c.moveTo(a[0] + w0, y0); p.c.lineTo(a[0] - w1, y1); p.c.stroke();
  }
  // dishes
  for (const [dx, dy] of [[-7, 84], [7, 70], [-6, 56]]) {
    p.c.fillStyle = '#d8d4cc'; p.c.beginPath(); p.c.ellipse(a[0] + dx, a[1] - dy, 5, 3.4, .4, 0, 7); p.c.fill();
    p.c.strokeStyle = '#9a958c'; p.c.lineWidth = .8; p.c.stroke();
  }
  // beacon
  p.c.fillStyle = '#ff6a5a'; p.c.beginPath(); p.c.arc(a[0], a[1] - 124, 2.4, 0, 7); p.c.fill();
  if (p.night) p.lampGlow(a[0], a[1] - 124, 14, '#ff6a5a');
}, true);

/* ---------------- Vitosha cable car ---------------- */
sprite('lift', 190, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .4);
  diamond(p, 0, 0, 2, 2, 0, '#6f8a58');
  // mountain
  p.c.fillStyle = '#7d8a76';
  p.c.beginPath(); p.c.moveTo(-26, 26); p.c.lineTo(20, -84); p.c.lineTo(58, -40); p.c.lineTo(86, 26); p.c.closePath(); p.c.fill();
  p.c.fillStyle = '#8f9a88';
  p.c.beginPath(); p.c.moveTo(10, -50); p.c.lineTo(20, -84); p.c.lineTo(32, -64); p.c.closePath(); p.c.fill();
  p.c.fillStyle = '#e8eef0';
  p.c.beginPath(); p.c.moveTo(12, -62); p.c.lineTo(20, -84); p.c.lineTo(29, -66); p.c.lineTo(22, -70); p.c.lineTo(17, -64); p.c.closePath(); p.c.fill();
  // pines
  pine(p, 6, 18, .5, '#3d6a3a'); pine(p, 40, 22, .6, '#376236'); pine(p, 66, 12, .45, '#3d6a3a');
  // pylons
  const A = p.P(.3, 1.65, 0), B = p.P(1.6, .35, 0);
  p.c.strokeStyle = '#8a949c'; p.c.lineWidth = 2.4;
  p.c.beginPath(); p.c.moveTo(A[0], A[1]); p.c.lineTo(A[0], A[1] - 56); p.c.stroke();
  p.c.beginPath(); p.c.moveTo(B[0], B[1]); p.c.lineTo(B[0], B[1] - 66); p.c.stroke();
  // cable
  p.c.strokeStyle = '#4a4f55'; p.c.lineWidth = 1;
  p.c.beginPath(); p.c.moveTo(A[0], A[1] - 56); p.c.quadraticCurveTo((A[0] + B[0]) / 2, A[1] - 48, B[0], B[1] - 66); p.c.stroke();
  // cabins
  for (const t of [.3, .68]) {
    const x = lerp(A[0], B[0], t), y = lerp(A[1] - 56, B[1] - 66, t) - Math.sin(t * Math.PI) * 6;
    p.c.strokeStyle = '#3a3f45'; p.c.lineWidth = 1; p.c.beginPath(); p.c.moveTo(x, y); p.c.lineTo(x, y + 5); p.c.stroke();
    p.c.fillStyle = '#c9d2d8'; p.c.fillRect(x - 5, y + 5, 10, 8);
    p.c.fillStyle = '#7fa3bd'; p.c.fillRect(x - 4, y + 6, 8, 4);
    p.c.strokeStyle = '#8a949c'; p.c.lineWidth = .8; p.c.strokeRect(x - 5, y + 5, 10, 8);
  }
  p.signLater(p.P(.55, 1.9, 0)[0], p.P(.55, 1.9, 0)[1] - 2, 'ВИТОША', { size: 3.4, bg: 'rgba(50,60,50,.7)', fg: '#e8f5dc', pad: .8 });
}, true);

/* ---------------- Borisova Garden ---------------- */
sprite('borisovagarden', 140, (p, w, h) => {
  p.shadow(0, 0, 3, 3, .3);
  diamond(p, 0, 0, 3, 3, 0, '#6f9a52');
  // lake
  waterTile(p, .9, 1.7, 1.3, .8, .3);
  // paths
  const c = p.c;
  c.strokeStyle = '#cbb894'; c.lineWidth = 12; c.lineCap = 'round';
  const q0 = p.P(.2, 2.6, 0), q1 = p.P(1.1, 1.6, 0), q2 = p.P(2.0, 1.2, 0), q3 = p.P(2.8, .4, 0);
  c.beginPath(); c.moveTo(q0[0], q0[1]); c.quadraticCurveTo(q1[0], q1[1], q2[0], q2[1]); c.quadraticCurveTo(q2[0] + 30, q2[1] - 10, q3[0], q3[1]); c.stroke();
  c.lineWidth = 7; c.strokeStyle = '#dccbaa'; c.stroke();
  const trees = [[.35, .45, 1.0], [1.2, .35, .85], [2.4, .6, .95], [2.5, 1.7, .8], [.4, 1.2, .75], [1.6, 2.3, .7], [2.2, 2.6, .85]];
  for (const [i, j, s] of trees) p.tree(p.P(i, j, 0)[0], p.P(i, j, 0)[1], s, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  // pavilion
  p.box(1.35, .55, .5, .4, 18, { top: '#e8dcc4', left: '#d4c8ae', right: '#b6aa90' });
  p.dome(p.P(1.6, .75, 18)[0], p.P(1.6, .75, 18)[1], 0, 11, 12, { gold: '#c9a45c', gold2: '#8a6a2a', cross: '#e8dcc0' });
  for (let k = 0; k < 4; k++) {
    const a = p.P(1.42 + (k % 2) * .34, .6 + Math.floor(k / 2) * .28, 0);
    p.c.fillStyle = '#fbf4e4'; p.c.fillRect(a[0] - 1.4, a[1] - 18, 2.8, 18);
  }
  // fountain
  const f = p.P(.65, 1.25, 0);
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 12, 5.5, 0, 0, 7); p.c.fillStyle = '#b8b0a0'; p.c.fill();
  p.c.beginPath(); p.c.ellipse(f[0], f[1], 9, 4, 0, 0, 7); p.c.fillStyle = '#7fb0c4'; p.c.fill();
  p.c.fillStyle = '#a8d8e8'; p.c.beginPath(); p.c.arc(f[0], f[1] - 6, 2, 0, 7); p.c.fill();
}, true);

/* ---------------- Central Mineral Baths ---------------- */
sprite('mineralbath', 150, (p, w, h) => {
  const ochre = '#e0a94a';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b6ad9a');
  p.box(.15, .35, 1.7, 1.3, 30, { top: sh(ochre, .16), left: ochre, right: sh(ochre, -.2) });
  // stripes
  for (let k = 0; k < 4; k++) p.wall([.15, 1.65], [1.85, 1.65], 5 + k * 6, 6.4 + k * 6, 'rgba(150,70,50,.4)');
  for (let k = 0; k < 4; k++) archOpen(p, [.3 + k * .4, 1.65], [.55 + k * .4, 1.65], 12, 26, '#7a4a2a', 'rgba(255,220,160,.4)');
  // dome
  p.dome(p.P(1.0, 1.0, 30)[0], p.P(1.0, 1.0, 30)[1], 0, 20, 30, { gold: '#d8c39a', gold2: '#94794a', cross: '#e8dcc0' });
  // roof trim
  p.flatRoof(.15, .35, 1.7, 1.3, 30, { top: '#b07a3a', left: ochre, right: sh(ochre, -.2), parapet: 2 });
  p.signLater(p.P(1.0, 1.67, 20)[0], p.P(1.0, 1.67, 20)[1], 'МИНЕРАЛНА БАНЯ', { size: 3.4, bg: 'rgba(70,45,30,.75)', fg: '#ffe2a0', pad: .9 });
  // steam
  for (let k = 0; k < 3; k++) {
    const a = p.P(.6 + k * .4, 1.9, 0);
    p.c.beginPath(); p.c.arc(a[0], a[1] - 10 - k * 4, 3 + k, 0, 7);
    p.c.fillStyle = `rgba(255,255,255,${.14 + k * .03})`; p.c.fill();
  }
}, true);

/* ---------------- Lions' Bridge ---------------- */
sprite('lionsbridge', 120, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .4);
  diamond(p, 0, 0, 2, 2, 0, '#8a9a70');
  waterTile(p, 0, .7, 2, 1.3, .2);
  // bridge deck
  p.box(.05, .55, 1.9, 1.0, 10, { top: '#b8b0a0', left: '#a49c8c', right: '#8a8274' });
  p.wall([.05, 1.55], [1.95, 1.55], 10, 13, '#cfc6b4');
  p.wall([1.95, .55], [1.95, 1.55], 10, 13, '#b8af9d');
  // arches
  for (let k = 0; k < 3; k++) {
    const x = p.P(.35 + k * .55, 1.05, 0);
    p.c.beginPath(); p.c.moveTo(x[0] - 11, x[1] + 6); p.c.lineTo(x[0] - 11, x[1]);
    p.c.quadraticCurveTo(x[0], x[1] - 14, x[0] + 11, x[1]); p.c.lineTo(x[0] + 11, x[1] + 6);
    p.c.closePath(); p.c.fillStyle = 'rgba(60,60,58,.55)'; p.c.fill();
  }
  // lions
  for (const [i, j] of [[.2, 1.4], [1.7, 1.4], [.2, .62], [1.7, .62]]) {
    const a = p.P(i, j, 10);
    p.c.fillStyle = '#c9a45c';
    p.c.fillRect(a[0] - 4, a[1] - 7, 8, 4);
    p.c.beginPath(); p.c.arc(a[0] + 3, a[1] - 9, 3, 0, 7); p.c.fill();
    p.c.beginPath(); p.c.arc(a[0] + 2.4, a[1] - 10.4, 1.2, 0, 7); p.c.fillStyle = '#a8793a'; p.c.fill();
    p.c.fillStyle = '#c9a45c'; p.c.fillRect(a[0] - 4, a[1] - 3, 8, 2);
  }
  p.signLater(p.P(1.0, 1.56, 16)[0], p.P(1.0, 1.56, 16)[1], 'ЛЪВОВ МОСТ', { size: 3.4, bg: 'rgba(50,45,40,.7)', fg: '#ffe2a0', pad: .8 });
}, true);

/* ---------------- Eagles' Bridge ---------------- */
sprite('eaglesbridge', 120, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .4);
  diamond(p, 0, 0, 2, 2, 0, '#8a9a70');
  waterTile(p, 0, .75, 2, 1.2, .2);
  p.box(.05, .6, 1.9, .95, 9, { top: '#b8b0a0', left: '#a49c8c', right: '#8a8274' });
  p.wall([.05, 1.55], [1.95, 1.55], 9, 12, '#cfc6b4');
  for (let k = 0; k < 3; k++) {
    const x = p.P(.35 + k * .55, 1.05, 0);
    p.c.beginPath(); p.c.moveTo(x[0] - 11, x[1] + 6); p.c.lineTo(x[0] - 11, x[1]);
    p.c.quadraticCurveTo(x[0], x[1] - 13, x[0] + 11, x[1]); p.c.lineTo(x[0] + 11, x[1] + 6);
    p.c.closePath(); p.c.fillStyle = 'rgba(60,60,58,.55)'; p.c.fill();
  }
  // eagle pillars
  for (const [i, j] of [[.15, 1.42], [1.75, 1.42], [.15, .58], [1.75, .58]]) {
    const a = p.P(i, j, 9);
    p.c.fillStyle = '#c9c0ad'; p.c.fillRect(a[0] - 3.4, a[1] - 12, 6.8, 12);
    p.c.fillStyle = '#8a7a5c';
    p.c.beginPath(); p.c.moveTo(a[0], a[1] - 14); p.c.lineTo(a[0] - 7, a[1] - 20); p.c.lineTo(a[0] - 2, a[1] - 18);
    p.c.lineTo(a[0], a[1] - 24); p.c.lineTo(a[0] + 2, a[1] - 18); p.c.lineTo(a[0] + 7, a[1] - 20); p.c.closePath(); p.c.fill();
  }
  p.signLater(p.P(1.0, 1.56, 15)[0], p.P(1.0, 1.56, 15)[1], 'ОРЛОВ МОСТ', { size: 3.4, bg: 'rgba(50,45,40,.7)', fg: '#ffe2a0', pad: .8 });
}, true);

/* ---------------- Women's Market ---------------- */
sprite('womensmarket', 120, (p, w, h) => {
  p.shadow(0, 0, 2, 2, .45);
  diamond(p, 0, 0, 2, 2, 0, '#bdb39c');
  // back building
  p.box(.15, .2, 1.7, .5, 24, { top: '#e8d9b8', left: '#d4c5a2', right: '#b5a686' });
  p.wall([.15, .7], [1.85, .7], 6, 8, 'rgba(150,70,55,.4)');
  p.flatRoof(.15, .2, 1.7, .5, 24, { top: '#a89b83', left: '#e8d9b8', right: '#b5a686', parapet: 2 });
  // tents
  const tentCols = [['#c94f45', '#f5ead6'], ['#3f7a6a', '#f5ead6'], ['#c98a3a', '#f5ead6'], ['#5a6aa8', '#f5ead6']];
  for (let k = 0; k < 4; k++) {
    const i = .25 + k * .4, j = .95 + (k % 2) * .25;
    const a = p.P(i, j, 0);
    p.c.strokeStyle = '#7d6a54'; p.c.lineWidth = 1.4;
    p.c.beginPath(); p.c.moveTo(a[0], a[1]); p.c.lineTo(a[0], a[1] - 18); p.c.stroke();
    for (let s = 0; s < 3; s++) {
      p.c.beginPath(); p.c.moveTo(a[0], a[1] - 24);
      p.c.arc(a[0], a[1] - 24, 12 - s * 3, Math.PI, 0);
      p.c.lineTo(a[0] + 12 - s * 3, a[1] - 24);
      p.c.closePath(); p.c.fillStyle = tentCols[k][s % 2]; p.c.fill();
    }
    produceCrate(p, a[0] - 5, a[1] + 1, k % 2 ? '#e2553c' : '#f0b53f');
    produceCrate(p, a[0] + 6, a[1] + 1, k % 2 ? '#6aa84f' : '#c46ac0');
  }
  p.signLater(p.P(1.0, .72, 26)[0], p.P(1.0, .72, 26)[1], 'ЖЕНСКИ ПАЗАР', { size: 3.6, bg: 'rgba(70,40,35,.8)', fg: '#ffe0a0', pad: .9 });
}, true);

/* ---------------- Royal Palace ---------------- */
sprite('palace', 130, (p, w, h) => {
  const ochre = '#e8c98a';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b6ad9a');
  p.box(.2, .35, 1.6, 1.15, 34, { top: sh(ochre, .14), left: ochre, right: sh(ochre, -.18) });
  winL(p, .2, .35, 1.6, 1.15, 8, 30, 5, 2, { glass: '#5f7f9a', ww: .58 });
  winR(p, .2, .35, 1.6, 1.15, 8, 30, 3, 2, { glass: '#5f7f9a' });
  p.wall([.2, 1.5], [1.8, 1.5], 12, 14, 'rgba(255,255,255,.2)');
  p.flatRoof(.2, .35, 1.6, 1.15, 34, { top: '#a89b83', left: ochre, right: sh(ochre, -.18), parapet: 3 });
  // central portico
  p.box(.85, .4, .35, .3, 42, { top: sh(ochre, .16), left: ochre, right: sh(ochre, -.18) });
  p.poly([p.P(.82, .72, 42), p.P(1.22, .72, 42), p.P(1.02, .72, 48)], '#c9b48a', 'rgba(110,90,60,.3)');
  flag(p.P(1.02, .42, 48)[0], p.P(1.02, .42, 48)[1], 16, '#f7f3e8');
  // garden
  p.tree(p.P(.35, 1.72, 0)[0], p.P(.35, 1.72, 0)[1], .55, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
  p.tree(p.P(1.7, 1.75, 0)[0], p.P(1.7, 1.75, 0)[1], .5, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  statueFig(p, p.P(1.0, 1.8, 0)[0], p.P(1.0, 1.8, 0)[1], 14, '#d9cdb5');
  p.signLater(p.P(1.0, 1.52, 22)[0], p.P(1.0, 1.52, 22)[1], 'ЦАРСКИ ДВОРЕЦ', { size: 3.4, bg: 'rgba(60,45,35,.75)', fg: '#ffe2a0', pad: .9 });
}, true);

/* ---------------- National Assembly ---------------- */
sprite('parliament', 140, (p, w, h) => {
  const cream = '#f2e6c9';
  p.shadow(0, 0, 2, 2, .5);
  diamond(p, 0, 0, 2, 2, 0, '#b6ad9a');
  p.box(.12, .3, 1.76, 1.2, 5, { top: '#ded3bb', left: '#c9bea5', right: '#a99e86' });
  p.box(.25, .4, 1.5, 1.0, 38, { top: sh(cream, .1), left: cream, right: sh(cream, -.15) });
  // columns
  for (let k = 0; k < 7; k++) {
    const a = p.P(.33 + k * .23, 1.4, 0);
    p.c.fillStyle = '#fdf7e8'; p.c.fillRect(a[0] - 2.2, a[1] - 27, 4.4, 27);
    p.c.fillStyle = 'rgba(130,110,85,.18)'; p.c.fillRect(a[0] + 1.2, a[1] - 27, 1.3, 27);
  }
  p.poly([p.P(.22, 1.4, 27), p.P(1.78, 1.4, 27), p.P(1.78, 1.4, 35), p.P(.22, 1.4, 35)], '#f0e2c4');
  p.poly([p.P(.22, 1.4, 35), p.P(1.78, 1.4, 35), p.P(1.0, 1.4, 46)], '#e2d2b0', 'rgba(110,90,60,.3)');
  // gold motto
  p.signLater(p.P(1.0, 1.41, 30.5)[0], p.P(1.0, 1.41, 30.5)[1], 'СЪЕДИНЕНИЕТО ПРАВИ СИЛАТА', { size: 2.5, bg: 'rgba(90,70,40,0)', fg: '#b98a2a', pad: .4 });
  p.flatRoof(.25, .4, 1.5, 1.0, 38, { top: '#b9b0a0', left: cream, right: sh(cream, -.15), parapet: 2 });
  p.dome(p.P(1.0, .95, 38)[0], p.P(1.0, .95, 38)[1], 0, 10, 14, { gold: '#c9a45c', gold2: '#8a6a2a', cross: '#e8dcc0' });
  flag(p.P(1.65, .45, 38)[0], p.P(1.65, .45, 38)[1], 16, '#f7f3e8');
  for (let k = 0; k < 3; k++) p.box(.5 + k * .05, 1.45 + k * .12, 1.0 - k * .1, .12, 2 + k * 2, { top: '#eee7d7', left: '#d8d0be', right: '#bab2a0' });
}, true);

/* ---------------- Sofia Zoo ---------------- */
sprite('zoo', 160, (p, w, h) => {
  p.shadow(0, 0, 3, 3, .35);
  diamond(p, 0, 0, 3, 3, 0, '#6f9a52');
  // entrance arch
  p.box(.15, 2.4, .4, .3, 30, { top: '#d8c9a8', left: '#c4b593', right: '#a39577' });
  p.box(1.45, 2.4, .4, .3, 30, { top: '#d8c9a8', left: '#c4b593', right: '#a39577' });
  p.poly([p.P(.15, 2.4, 30), p.P(1.85, 2.4, 30), p.P(1.85, 2.4, 40), p.P(.15, 2.4, 40)], '#e2d3b2');
  p.signLater(p.P(1.0, 2.42, 34)[0], p.P(1.0, 2.42, 34)[1], 'ЗООПАРК', { size: 4.2, bg: 'rgba(40,60,40,.8)', fg: '#ffe0a0', pad: 1 });
  archOpen(p, [.65, 2.55], [1.35, 2.55], 0, 24, '#3a4a34');
  // giraffe
  const g = p.P(2.3, 1.3, 0);
  p.c.fillStyle = '#d9a95a';
  p.c.beginPath(); p.c.ellipse(g[0], g[1] - 16, 11, 7, 0, 0, 7); p.c.fill();
  p.c.fillRect(g[0] + 6, g[1] - 44, 4, 30);
  p.c.beginPath(); p.c.ellipse(g[0] + 9, g[1] - 46, 5, 3.4, .2, 0, 7); p.c.fill();
  for (const [dx, dy] of [[-6, -20], [2, -18], [8, -34], [8, -24], [-2, -13]]) {
    p.c.fillStyle = '#a9722f'; p.c.beginPath(); p.c.arc(g[0] + dx, g[1] + dy, 2, 0, 7); p.c.fill();
  }
  for (const dx of [-8, -3, 5, 9]) { p.c.fillStyle = '#c9964a'; p.c.fillRect(g[0] + dx, g[1] - 12, 2.4, 12); }
  // elephant
  const e = p.P(1.9, 2.0, 0);
  p.c.fillStyle = '#9a9a9a';
  p.c.beginPath(); p.c.ellipse(e[0], e[1] - 10, 12, 8, 0, 0, 7); p.c.fill();
  p.c.beginPath(); p.c.arc(e[0] + 10, e[1] - 14, 5.5, 0, 7); p.c.fill();
  p.c.strokeStyle = '#9a9a9a'; p.c.lineWidth = 2.4;
  p.c.beginPath(); p.c.moveTo(e[0] + 13, e[1] - 11); p.c.quadraticCurveTo(e[0] + 16, e[1] - 4, e[0] + 13, e[1] - 1); p.c.stroke();
  // trees + pond
  p.tree(p.P(.4, 1.2, 0)[0], p.P(.4, 1.2, 0)[1], .9, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  p.tree(p.P(1.2, .5, 0)[0], p.P(1.2, .5, 0)[1], .75, { c1: '#5b9448', c2: '#33662c', c3: '#8cc46a' });
  p.tree(p.P(.6, 2.1, 0)[0], p.P(.6, 2.1, 0)[1], .6, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  waterTile(p, 2.15, .4, .7, .6, .2);
  for (let k = 0; k < 6; k++) p.box(.25 + k * .35, 1.55, .05, .4, 8, { top: '#b8b0a0', left: '#9a9488', right: '#827c70' });
}, true);

/* ---------------- Vitosha Nature Park ---------------- */
sprite('vitoshapark', 200, (p, w, h) => {
  p.shadow(0, 0, 3, 3, .35);
  diamond(p, 0, 0, 3, 3, 0, '#5f8a4a');
  // mountain
  p.c.fillStyle = '#6f7a6c';
  p.c.beginPath(); p.c.moveTo(-20, 30); p.c.lineTo(40, -96); p.c.lineTo(74, -44); p.c.lineTo(110, 30); p.c.closePath(); p.c.fill();
  p.c.fillStyle = '#7f8a7c';
  p.c.beginPath(); p.c.moveTo(28, -60); p.c.lineTo(40, -96); p.c.lineTo(52, -70); p.c.closePath(); p.c.fill();
  p.c.fillStyle = '#eef2f4';
  p.c.beginPath(); p.c.moveTo(30, -72); p.c.lineTo(40, -96); p.c.lineTo(50, -74); p.c.lineTo(42, -80); p.c.lineTo(35, -74); p.c.closePath(); p.c.fill();
  // stone river
  p.c.fillStyle = '#c9c6bc';
  p.c.beginPath(); p.c.moveTo(10, 28); p.c.quadraticCurveTo(30, 6, 24, -20); p.c.quadraticCurveTo(20, -4, 2, 28); p.c.closePath(); p.c.fill();
  for (let k = 0; k < 10; k++) {
    const a = p.P(.2 + (k % 5) * .18, 2.4 - Math.floor(k / 5) * .3, 0);
    p.c.fillStyle = '#b8b5aa'; p.c.beginPath(); p.c.ellipse(a[0], a[1], 4, 2.4, .4, 0, 7); p.c.fill();
  }
  // pines
  for (const [i, j, s] of [[.3, 2.2, .8], [.9, 2.4, .7], [2.4, 2.2, .85], [2.7, 1.2, .7], [.5, 1.3, .6], [1.9, 2.6, .6]]) {
    pine(p, p.P(i, j, 0)[0], p.P(i, j, 0)[1], s, '#356334');
  }
  p.tree(p.P(1.6, .5, 0)[0], p.P(1.6, .5, 0)[1], .65, { c1: '#4f8a41', c2: '#2f5f2a', c3: '#7fb45c' });
  // trail
  p.c.strokeStyle = '#d8c9a8'; p.c.lineWidth = 4; p.c.lineCap = 'round';
  const t0 = p.P(.3, 2.7, 0), t1 = p.P(1.2, 1.7, 0), t2 = p.P(2.2, 1.0, 0);
  p.c.beginPath(); p.c.moveTo(t0[0], t0[1]); p.c.quadraticCurveTo(t1[0], t1[1], t2[0], t2[1]); p.c.stroke();
  // hut
  p.box(2.2, 2.4, .4, .32, 14, { top: '#d8c9a8', left: '#c4b593', right: '#a39577' });
  p.gable(2.18, 2.38, .44, .36, 14, 6, { top: '#8a5a3e', front: '#9c6a48', side: '#744a32' });
}, true);

