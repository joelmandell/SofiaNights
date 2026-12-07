'use strict';
/* ============================================================
   SofiaNights · 3D preview
   A WebGL look at the same city the isometric renderer draws.
   It is deliberately a prototype: buildings are extruded boxes
   standing in for the sprites, so the data pipeline, the camera
   and the lighting can be proved before real meshes replace
   them.  Everything below reads from the same `game` and
   `renderer` objects the 2D city uses, which is the point.
   ============================================================ */

const Sofia3D = (() => {
  /* ---------- tiny matrix helpers ---------- */
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
      o[i * 4 + j] = s;
    }
    return o;
  };
  const perspective = (fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  };
  const lookAt = (eye, at, up) => {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
    ]);
  };

  const VERT = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol;
    uniform mat4 uMVP; uniform vec3 uLight; uniform vec3 uEye;
    varying vec3 vCol; varying float vFog;
    void main() {
      float d = max(dot(normalize(aNrm), uLight), 0.0);
      vCol = aCol * (0.55 + 0.45 * d);
      vec4 p = uMVP * vec4(aPos, 1.0);
      vFog = clamp((length(aPos - uEye) - 30.0) / 60.0, 0.0, 1.0);
      gl_Position = p;
    }`;
  const FRAG = `
    precision mediump float;
    uniform vec3 uSky;
    varying vec3 vCol; varying float vFog;
    void main() { gl_FragColor = vec4(mix(vCol, uSky, vFog * 0.8), 1.0); }`;

  const PALETTE = {
    home: { wall: [.93, .87, .76], roof: [.62, .29, .22] },
    prod: { wall: [.78, .75, .70], roof: [.44, .46, .48] },
    service: { wall: [.90, .87, .79], roof: [.36, .44, .50] },
    park: { wall: [.42, .62, .35], roof: [.36, .55, .30] },
    deco: { wall: [.80, .77, .71], roof: [.55, .52, .47] },
    landmark: { wall: [.95, .90, .78], roof: [.85, .66, .30] }
  };
  const GROUND = { grass: [.46, .60, .34], road: [.34, .34, .36], kerb: [.62, .60, .55] };

  let gl, prog, buf, dbuf, loc, canvas, game, renderer, raf = 0;
  const cam = { yaw: .78, pitch: .52, dist: 34, tx: 48, ty: 1.2, tz: 48 };
  const staticV = [], dynV = [];
  let dynArr = new Float32Array(0);
  let out = staticV;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  /* ---------- geometry ---------- */
  function tri(a, b, c, n, col) {
    for (const p of [a, b, c]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  }
  function quad(a, b, c, d, n, col) { tri(a, b, c, n, col); tri(a, c, d, n, col); }

  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  function box(x0, z0, x1, z1, y0, y1, col, roofCol, win) {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], shade(col, 1.06));
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], col);
    quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], shade(col, .92));
    quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], shade(col, .84));
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], shade(col, .78));
    if (roofCol) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = y1 + Math.max(.5, (x1 - x0 + z1 - z0) * .22);
      tri([x0, y1, z0], [x1, y1, z0], [cx, ry, cz], [0, .6, -.8], shade(roofCol, 1.05));
      tri([x1, y1, z1], [x0, y1, z1], [cx, ry, cz], [0, .6, .8], roofCol);
      tri([x0, y1, z1], [x0, y1, z0], [cx, ry, cz], [-.8, .6, 0], shade(roofCol, .9));
      tri([x1, y1, z0], [x1, y1, z1], [cx, ry, cz], [.8, .6, 0], shade(roofCol, .82));
    }
    if (win) windows(x0, z0, x1, z1, y0, y1);
  }

  /* glass, one small pane at a time, so a box reads as a building */
  function windows(x0, z0, x1, z1, y0, y1) {
    const glass = [.20, .26, .33];
    const floors = Math.min(4, Math.max(1, Math.round((y1 - y0) / .55)));
    const fh = (y1 - y0) / floors;
    const face = (u0, u1, at, along, n) => {
      const cols = Math.min(3, Math.max(1, Math.round(Math.abs(u1 - u0) / .5)));
      const w = (u1 - u0) / cols;
      for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        const a = u0 + w * (c + .5) - w * .22, b = u0 + w * (c + .5) + w * .22;
        const yb = y0 + fh * f + fh * .3, yt = yb + fh * .42;
        if (along === 'x') quad([a, yb, at], [b, yb, at], [b, yt, at], [a, yt, at], n, glass);
        else quad([at, yb, a], [at, yb, b], [at, yt, b], [at, yt, a], n, glass);
      }
    };
    face(x0 + .06, x1 - .06, z0 - .012, 'x', [0, 0, -1]);
    face(x0 + .06, x1 - .06, z1 + .012, 'x', [0, 0, 1]);
    face(z0 + .06, z1 - .06, x0 - .012, 'z', [-1, 0, 0]);
    face(z0 + .06, z1 - .06, x1 + .012, 'z', [1, 0, 0]);
  }

  const heightOf = b => {
    const base = { home: 1.5, prod: 1.9, service: 1.6, park: .35, deco: 1.0, landmark: 2.4 }[b.cat] || 1.4;
    return base * (0.75 + (b.level || 1) * 0.2);
  };

  function build() {
    staticV.length = 0;
    out = staticV;
    const g = game, N = GRID;
    const flat = (x, y, c, h) => quad([x, h, y], [x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [0, 1, 0], c);
    quad([0, 0, 0], [0, 0, N], [N, 0, N], [N, 0, 0], [0, 1, 0], GROUND.grass);
    const roadAt = (x, y) => x >= 0 && y >= 0 && x < N && y < N && g.road[g.idx(x, y)] === 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (roadAt(x, y)) { flat(x, y, GROUND.road, .01); continue; }
      const near = roadAt(x - 1, y) || roadAt(x + 1, y) || roadAt(x, y - 1) || roadAt(x, y + 1);
      if (near) flat(x, y, GROUND.kerb, .012);
    }
    /* the sun leans south-west, so shadows fall north-east */
    const SX = -.42, SZ = -.36;
    for (const b of g.buildings) {
      if (b.state === 'build' && b.buildEnd > 0 && (b.buildEnd - (b.buildStart || 0)) > 0) continue;
      const p = PALETTE[b.cat] || PALETTE.home;
      const h = heightOf(b);
      const tint = .94 + ((b.x * 7 + b.y * 13) % 5) * .03;   // neighbouring houses are never identical
      const x0 = b.x + .08, z0 = b.y + .08, x1 = b.x + b.w - .08, z1 = b.y + b.h - .08;
      if (b.cat === 'park') {
        for (let k = 0; k < 3; k++) {
          const tx = b.x + .3 + ((k * 1.7) % Math.max(.2, b.w - .6));
          const ty = b.y + .3 + ((k * 2.3) % Math.max(.2, b.h - .6));
          const t = 1.6 + (k % 2) * .5;
          quad([tx - .1, 0, ty], [tx - .1, 0, ty + .2], [tx - .1, t, ty + .2], [tx - .1, t, ty], [-1, 0, 0], [.30, .42, .24]);
          quad([tx + .1, 0, ty], [tx + .1, 0, ty + .2], [tx + .1, t, ty + .2], [tx + .1, t, ty], [1, 0, 0], [.36, .50, .28]);
          tri([tx - .8, t, ty - .8], [tx + .8, t, ty - .8], [tx, t + .9, ty + .1], [0, .8, -.4], [.34, .50, .26]);
          tri([tx + .8, t, ty + .8], [tx - .8, t, ty + .8], [tx, t + .9, ty + .1], [0, .8, .4], [.26, .40, .20]);
        }
        continue;
      }
      const gx = Math.floor(b.x + b.w / 2), gy = Math.floor(b.y + b.h / 2);
      const paved = roadAt(gx - 1, gy) || roadAt(gx + 1, gy) || roadAt(gx, gy - 1) || roadAt(gx, gy + 1);
      const floorCol = roadAt(gx, gy) ? GROUND.road : (paved ? GROUND.kerb : GROUND.grass);
      quad([x0, .02, z0], [x1, .02, z0], [x1 + SX * h, .02, z1 + SZ * h], [x0 + SX * h, .02, z0 + SZ * h], [0, 1, 0], shade(floorCol, .62));
      box(x0, z0, x1, z1, 0, h, shade(p.wall, tint), p.roof, true);
    }
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(staticV), gl.STATIC_DRAW);
  }

  /* ---------- who is on the street right now ---------- */
  const hex = c => {
    const s = String(c || '#888888').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s, 16) || 0x888888;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  };

  function actors() {
    dynV.length = 0;
    if (!renderer) return;
    out = dynV;
    for (const p of renderer.peds) {
      if (p.state === 'inside' || p.gone || p.boarding) continue;
      box(p.x - .07, p.y - .07, p.x + .07, p.y + .07, 0, .38, hex(p.sh), null, false);
      box(p.x - .05, p.y - .05, p.x + .05, p.y + .05, .40, .52, hex(p.sk), null, false);
    }
    for (const c of renderer.cars) {
      const col = hex(c.col), h = c.axis === 'h';
      const px = h ? lerp(CAR_LO, CAR_HI, c.p) : (c.dir > 0 ? 47.72 : 48.28);
      const pz = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, c.p);
      box(px - .26, pz - .13, px + .26, pz + .13, .03, .28, col, null, false);
      quad([px - .14, .30, pz - .09], [px + .14, .30, pz - .09], [px + .14, .30, pz + .09], [px - .14, .30, pz + .09], [0, 1, 0], [.55, .68, .78]);
    }
    const [a, b] = renderer.tramSpan();
    if (b - a > 2) {
      const x = renderer.tramX();
      box(x - 1.05, TRAM_V - .15, x + 1.05, TRAM_V + .15, .05, .58, [.94, .90, .79], null, false);
      quad([x - 1.0, .60, TRAM_V - .16], [x + 1.0, .60, TRAM_V - .16], [x + 1.0, .60, TRAM_V + .16], [x - 1.0, .60, TRAM_V + .16], [0, 1, 0], [.82, .84, .86]);
    }
    out = staticV;
    if (!dbuf) dbuf = gl.createBuffer();
    if (dynArr.length < dynV.length) dynArr = new Float32Array(dynV.length * 2);
    for (let i = 0; i < dynV.length; i++) dynArr[i] = dynV[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, dbuf);
    gl.bufferData(gl.ARRAY_BUFFER, dynArr.subarray(0, dynV.length), gl.DYNAMIC_DRAW);
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    return canvas.width / canvas.height;
  }

  function bind(b, n) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.nrm); gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.col); gl.vertexAttribPointer(loc.col, 3, gl.FLOAT, false, stride, 24);
    gl.drawArrays(gl.TRIANGLES, 0, n / 9);
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const aspect = resize();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const cp = Math.cos(cam.pitch), eye = [
      cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
      cam.ty + Math.sin(cam.pitch) * cam.dist,
      cam.tz + Math.cos(cam.yaw) * cp * cam.dist
    ];
    const mvp = mul(perspective(.72, aspect, .5, 400), lookAt(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]));
    gl.useProgram(prog);
    gl.uniformMatrix4fv(loc.mvp, false, mvp);
    gl.uniform3f(loc.light, .38, .86, .34);
    gl.uniform3f(loc.eye, eye[0], eye[1], eye[2]);
    gl.uniform3f(loc.sky, .68, .78, .88);
    bind(buf, staticV.length);
    actors();
    bind(dbuf, dynV.length);
  }

  function orbit() {
    let drag = null;
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      cam.yaw -= (e.clientX - drag.x) * .008;
      cam.pitch = Math.max(.18, Math.min(1.35, cam.pitch + (e.clientY - drag.y) * .006));
      drag = { x: e.clientX, y: e.clientY };
    });
    const stop = () => { drag = null; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      cam.dist = Math.max(14, Math.min(150, cam.dist + Math.sign(e.deltaY) * 6));
    }, { passive: false });
  }

  function start(g, r) {
    game = g;
    renderer = r;
    if (!canvas) {
      canvas = document.getElementById('gl3d');
      gl = canvas.getContext('webgl', { antialias: true, alpha: true });
      if (!gl) return false;
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      loc = {
        mvp: gl.getUniformLocation(prog, 'uMVP'), light: gl.getUniformLocation(prog, 'uLight'),
        eye: gl.getUniformLocation(prog, 'uEye'), sky: gl.getUniformLocation(prog, 'uSky'),
        pos: gl.getAttribLocation(prog, 'aPos'), nrm: gl.getAttribLocation(prog, 'aNrm'),
        col: gl.getAttribLocation(prog, 'aCol')
      };
      orbit();
    }
    build();
    resize();
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  return {
    start, stop,
    get running() { return !!raf; },
    setTarget(x, y) { cam.tx = x; cam.tz = y; cam.ty = 1.2; },
    get cam() { return cam; },
    get counts() { return { city: staticV.length / 9, street: dynV.length / 9 }; }
  };
})();
