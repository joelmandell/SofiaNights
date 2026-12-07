'use strict';
/* ============================================================
   SofiaNights · isometric drawing primitives
   Everything is drawn in "base units" (1 tile = 64x32) and the
   sprite canvas is scaled by S for crispness.
   ============================================================ */

class Pen {
  constructor(ctx, S) {
    this.c = ctx;
    this.S = S;
    this.HW = HW;
    this.HH = HH;
    this.night = false;
  }
  P(i, j, z) { return [(i - j) * HW, (i + j) * HH - (z || 0)]; }
  poly(pts, fill, stroke, lw) {
    const c = this.c;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); }
  }
  grad(x0, y0, x1, y1, stops) {
    const g = this.c.createLinearGradient(x0, y0, x1, y1);
    for (const [p, col] of stops) g.addColorStop(p, col);
    return g;
  }
  /* soft footprint shadow */
  shadow(i, j, w, d, a) {
    const c = this.c;
    const pts = [this.P(i - .12, j - .12), this.P(i + w + .12, j - .12), this.P(i + w + .12, j + d + .12), this.P(i - .12, j + d + .12)];
    c.save();
    c.shadowColor = `rgba(18,8,26,${a == null ? .42 : a})`;
    c.shadowBlur = 10;
    c.shadowOffsetX = 4; c.shadowOffsetY = 7;
    c.fillStyle = 'rgba(24,12,34,.5)';
    this.poly(pts, 'rgba(24,12,34,.5)');
    c.restore();
  }
  /* vertical wall face between two ground points (in tile units), from z0 to z1 */
  wall(A, B, z0, z1, fill, stroke) {
    const p = [this.P(A[0], A[1], z0), this.P(B[0], B[1], z0), this.P(B[0], B[1], z1), this.P(A[0], A[1], z1)];
    this.poly(p, fill, stroke, .8);
    return p;
  }
  /* a box: footprint at (i,j) w x d, height h, colours for top/right/left */
  box(i, j, w, d, h, col, opts) {
    opts = opts || {};
    const c = this.c;
    const A = this.P(i, j, h), B = this.P(i + w, j, h), C = this.P(i + w, j + d, h), D = this.P(i, j + d, h);
    // right face (B-C) and left face (D-C)
    const right = [B, C, this.P(i + w, j + d, 0), this.P(i + w, j, 0)];
    const left = [D, C, this.P(i + w, j + d, 0), this.P(i, j + d, 0)];
    this.poly(right, col.right, opts.stroke, .8);
    this.poly(left, col.left, opts.stroke, .8);
    this.poly([A, B, C, D], col.top, opts.stroke, .8);
    return { A, B, C, D, right, left };
  }
  /* windows on a wall running A->B (tile coords), between z0..z1 */
  windows(A, B, z0, z1, cols, rows, o) {
    o = o || {};
    const c = this.c;
    const padU = o.padU == null ? .18 : o.padU;
    const padZ = o.padZ == null ? .25 : o.padZ;
    const ww = o.ww == null ? .62 : o.ww;
    const wh = o.wh == null ? .58 : o.wh;
    const lit = this.night ? (o.litColor || '#ffd88a') : (o.glass || '#5d7590');
    const frame = o.frame || 'rgba(40,26,30,.45)';
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const u0 = (k + padU) / cols, u1 = u0 + (ww / cols);
        const zz0 = z0 + (z1 - z0) * ((r + padZ) / rows);
        const zz1 = zz0 + (z1 - z0) * (wh / rows);
        const ax = A[0] + (B[0] - A[0]) * u0, ay = A[1] + (B[1] - A[1]) * u0;
        const bx = A[0] + (B[0] - A[0]) * u1, by = A[1] + (B[1] - A[1]) * u1;
        const pts = [this.P(ax, ay, zz0), this.P(bx, by, zz0), this.P(bx, by, zz1), this.P(ax, ay, zz1)];
        if (this.night) {
          const h = (Math.sin((k + 1) * 12.9898 + (r + 1) * 78.233) * 43758.5453) % 1;
          if (Math.abs(h) < .22) { this.poly(pts, 'rgba(40,40,60,.55)'); continue; }
          c.save();
          c.shadowColor = lit; c.shadowBlur = 9;
          this.poly(pts, h > .6 ? '#ffe6b0' : lit);
          c.restore();
        } else {
          this.poly(pts, lit, frame, .6);
          // sill highlight
          this.poly([this.P(ax, ay, zz0), this.P(bx, by, zz0), this.P(bx, by, zz0 + 1.4), this.P(ax, ay, zz0 + 1.4)], 'rgba(255,255,255,.18)');
        }
      }
    }
  }
  /* text on a wall, rotated along the iso axis */
  isoText(x, y, txt, size, color, angle, align, font) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.rotate(angle || 0);
    c.fillStyle = color;
    c.font = `${size || 6}px ${font || 'Nunito, sans-serif'}`;
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    c.fillText(txt, 0, 0);
    c.restore();
  }
  /* gable roof: ridge along the x axis */
  gable(i, j, w, d, z, rh, col, o) {
    o = o || {};
    const c = this.c;
    const e = o.overhang == null ? .12 : o.overhang;
    const i0 = i - e, i1 = i + w + e, j0 = j - e, j1 = j + d + e;
    const ridgeJ = (j0 + j1) / 2;
    const RL = this.P(i0, ridgeJ, z + rh), RR = this.P(i1, ridgeJ, z + rh);
    const FL = this.P(i0, j1, z), FR = this.P(i1, j1, z);
    const BL = this.P(i0, j0, z), BR = this.P(i1, j0, z);
    // front slope
    this.poly([RL, RR, FR, FL], col.front || col.top, col.stroke, .8);
    // ridge shading
    this.poly([RL, RR, this.P(i1, ridgeJ, z + rh - 2), this.P(i0, ridgeJ, z + rh - 2)], col.ridge || shade(col.top, -.15));
    // gable end (right side, visible)
    this.poly([RR, BR, FR], col.side || shade(col.top, -.12), col.stroke, .7);
    // left gable (mostly hidden, still draw for silhouette)
    this.poly([RL, BL, FL], col.side2 || shade(col.top, -.22), col.stroke, .7);
    // eave line
    this.poly([FL, FR, this.P(i1, j1, z - 2), this.P(i0, j1, z - 2)], col.eave || 'rgba(30,16,20,.35)');
    return { ridgeL: RL, ridgeR: RR, fl: FL, fr: FR };
  }
  /* hip roof */
  hip(i, j, w, d, z, rh, col, o) {
    o = o || {};
    const e = o.overhang == null ? .12 : o.overhang;
    const i0 = i - e, i1 = i + w + e, j0 = j - e, j1 = j + d + e;
    const cx = (i0 + i1) / 2, cy = (j0 + j1) / 2;
    const apex = this.P(cx, cy, z + rh);
    const A = this.P(i0, j0, z), B = this.P(i1, j0, z), C = this.P(i1, j1, z), D = this.P(i0, j1, z);
    this.poly([A, B, apex], col.top, col.stroke, .8);
    this.poly([B, C, apex], col.side || shade(col.top, -.1), col.stroke, .8);
    this.poly([D, C, apex], col.front || shade(col.top, -.04), col.stroke, .8);
    this.poly([A, D, apex], col.side2 || shade(col.top, -.2), col.stroke, .8);
    return { apex, A, B, C, D };
  }
  /* flat roof with parapet */
  flatRoof(i, j, w, d, z, col, o) {
    o = o || {};
    const t = o.parapet == null ? 3 : o.parapet;
    this.poly([this.P(i, j, z), this.P(i + w, j, z), this.P(i + w, j + d, z), this.P(i, j + d, z)], col.top, col.stroke, .8);
    if (t > 0) {
      this.wall([i, j], [i + w, j], z, z + t, col.left, col.stroke);
      this.wall([i, j + d], [i + w, j + d], z, z + t, col.right, col.stroke);
      this.wall([i, j], [i, j + d], z, z + t, shade(col.left, -.12), col.stroke);
      this.wall([i + w, j], [i + w, j + d], z, z + t, shade(col.right, -.12), col.stroke);
      this.poly([this.P(i, j, z + t), this.P(i + w, j, z + t), this.P(i + w, j + d, z + t), this.P(i, j + d, z + t)],
        o.inner || shade(col.top, -.05));
    }
  }
  /* golden onion dome */
  dome(cx, cy, z, r, h, o) {
    o = o || {};
    const c = this.c;
    const gold1 = o.gold || '#f7d074', gold2 = o.gold2 || '#b9802a';
    // drum
    this.poly([[cx - r * .82, cy - z], [cx + r * .82, cy - z], [cx + r * .82, cy - z - h * .18], [cx - r * .82, cy - z - h * .18]], shade(gold2, .1));
    this.poly([[cx - r * .82, cy - z - h * .18], [cx + r * .82, cy - z - h * .18], [cx + r * .82, cy - z - h * .2], [cx - r * .82, cy - z - h * .2]], gold1);
    const base = cy - z - h * .2;
    const g = c.createLinearGradient(cx - r, base - h, cx + r, base);
    g.addColorStop(0, shade(gold1, .28));
    g.addColorStop(.42, gold1);
    g.addColorStop(.72, gold2);
    g.addColorStop(1, shade(gold2, -.25));
    c.beginPath();
    c.moveTo(cx - r, base);
    c.bezierCurveTo(cx - r * 1.04, base - h * .42, cx - r * .62, base - h * .68, cx - r * .16, base - h * .84);
    c.bezierCurveTo(cx - r * .02, base - h * .9, cx - r * .02, base - h * .94, cx, base - h);
    c.bezierCurveTo(cx + r * .02, base - h * .94, cx + r * .02, base - h * .9, cx + r * .16, base - h * .84);
    c.bezierCurveTo(cx + r * .62, base - h * .68, cx + r * 1.04, base - h * .42, cx + r, base);
    c.closePath();
    c.fillStyle = g; c.fill();
    c.strokeStyle = alpha(shade(gold2, -.35), .55); c.lineWidth = .7; c.stroke();
    // highlight
    c.beginPath();
    c.ellipse(cx - r * .34, base - h * .5, r * .16, h * .26, -.32, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,250,224,.45)'; c.fill();
    // ribs
    for (const k of [-.55, .55]) {
      c.beginPath();
      c.moveTo(cx + r * k, base);
      c.quadraticCurveTo(cx + r * k * .82, base - h * .55, cx, base - h * .98);
      c.strokeStyle = 'rgba(120,74,10,.25)'; c.lineWidth = .8; c.stroke();
    }
    // cross
    const top = base - h;
    c.strokeStyle = o.cross || '#ffe9a8'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(cx, top); c.lineTo(cx, top - h * .22); c.moveTo(cx - r * .18, top - h * .14); c.lineTo(cx + r * .18, top - h * .14); c.stroke();
    c.fillStyle = o.cross || '#ffe9a8';
    c.beginPath(); c.arc(cx, top, 1.3, 0, 7); c.fill();
  }
  /* cylinder-ish tower body */
  tower(cx, cy, z, r, h, col, o) {
    o = o || {};
    const c = this.c;
    const g = c.createLinearGradient(cx - r, 0, cx + r, 0);
    g.addColorStop(0, shade(col, .18));
    g.addColorStop(.45, col);
    g.addColorStop(1, shade(col, -.22));
    c.beginPath();
    c.rect(cx - r, cy - z - h, r * 2, h);
    c.fillStyle = g; c.fill();
    c.beginPath();
    c.ellipse(cx, cy - z - h, r, r * .42, 0, 0, Math.PI * 2);
    c.fillStyle = shade(col, .1); c.fill();
    c.strokeStyle = alpha(shade(col, -.35), .5); c.lineWidth = .7; c.stroke();
    if (o.bands) {
      for (let k = 1; k <= o.bands; k++) {
        const yy = cy - z - h * (k / (o.bands + 1));
        c.beginPath(); c.ellipse(cx, yy, r, r * .42, 0, 0, Math.PI); c.strokeStyle = 'rgba(255,255,255,.16)'; c.stroke();
      }
    }
  }
  tree(x, y, s, o) {
    o = o || {};
    const c = this.c;
    const trunk = o.trunk || '#6b4a34';
    const g1 = o.c1 || '#4f8a3f', g2 = o.c2 || '#2f5f2a', g3 = o.c3 || '#79b45c';
    c.fillStyle = trunk;
    c.fillRect(x - 1.6 * s, y - 10 * s, 3.2 * s, 10 * s);
    const blobs = o.blobs || [[0, -20, 10], [-6, -15, 7.5], [6, -16, 7]];
    for (const [dx, dy, r] of blobs) {
      const rr = r * s;
      const g = c.createRadialGradient(x + dx * s - rr * .35, y + dy * s - rr * .4, rr * .12, x + dx * s, y + dy * s, rr);
      g.addColorStop(0, g3); g.addColorStop(.55, g1); g.addColorStop(1, g2);
      c.beginPath(); c.arc(x + dx * s, y + dy * s, rr, 0, Math.PI * 2); c.fillStyle = g; c.fill();
    }
    if (o.blossom) {
      c.fillStyle = o.blossom;
      for (let k = 0; k < 12; k++) {
        const a = k * 2.4, rr = 8 * s;
        c.beginPath(); c.arc(x + Math.cos(a) * rr, y - 18 * s + Math.sin(a) * rr * .8, 1.4 * s, 0, 7); c.fill();
      }
    }
  }
  softShadow(x, y, rx, ry, a) {
    const c = this.c;
    c.save();
    c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(22,12,30,${a})`);
    g.addColorStop(.6, `rgba(22,12,30,${a * .5})`);
    g.addColorStop(1, 'rgba(22,12,30,0)');
    c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fillStyle = g; c.fill();
    c.restore();
  }
  lampGlow(x, y, r, col) {
    const c = this.c;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(col || '#ffd98a', .55));
    g.addColorStop(.5, alpha(col || '#ffd98a', .18));
    g.addColorStop(1, alpha(col || '#ffd98a', 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  signLater(x, y, txt, o) {
    if (!this._signs) this._signs = [];
    this._signs.push([x, y, txt, o]);
  }
  sign(x, y, txt, o) {
    o = o || {};
    const c = this.c;
    const fs = o.size || 6;
    c.font = `800 ${fs}px Nunito, sans-serif`;
    const tw = c.measureText(txt).width;
    const pad = o.pad || 3;
    const h = fs + pad * 1.6;
    const bx = x - tw / 2 - pad, by = y - h / 2;
    c.fillStyle = o.bg || '#2b1a22';
    c.fillRect(bx, by, tw + pad * 2, h);
    if (o.border) { c.strokeStyle = o.border; c.lineWidth = .8; c.strokeRect(bx, by, tw + pad * 2, h); }
    c.fillStyle = o.fg || '#ffd98a';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(txt, x, y + .3);
  }
  ellipse(x, y, rx, ry, fill, rot) {
    const c = this.c;
    c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
  }
  roundRect(x, y, w, h, r, fill, stroke) {
    const c = this.c;
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = .8; c.stroke(); }
  }
  smoke(x, y, t) {
    const c = this.c;
    for (let k = 0; k < 3; k++) {
      const p = (t + k * .33) % 1;
      c.beginPath();
      c.arc(x + Math.sin(p * 6 + k) * 3, y - p * 26, 2 + p * 5, 0, 7);
      c.fillStyle = `rgba(230,224,235,${.22 * (1 - p)})`;
      c.fill();
    }
  }
}
