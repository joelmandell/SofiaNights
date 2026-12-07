'use strict';
/* ============================================================
   SofiaNights · 3D preview
   A WebGL look at the same city the isometric renderer draws.
   It is deliberately a prototype: the buildings are extruded
   boxes standing in for the sprites, so the data pipeline, the
   camera and the lighting can be proved before real meshes
   replace them.  Everything below reads from the same `game`
   object the 2D renderer uses, which is the point.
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
      vFog = clamp((length(aPos - uEye) - 34.0) / 90.0, 0.0, 1.0);
      gl_Position = p;
    }`;
  const FRAG = `
    precision mediump float;
    uniform vec3 uSky;
    varying vec3 vCol; varying float vFog;
    void main() { gl_FragColor = vec4(mix(vCol, uSky, vFog * 0.75), 1.0); }`;

  const PALETTE = {
    home: { wall: [.93, .87, .76], roof: [.62, .29, .22] },
    prod: { wall: [.78, .75, .70], roof: [.44, .46, .48] },
    service: { wall: [.90, .87, .79], roof: [.36, .44, .50] },
    park: { wall: [.42, .62, .35], roof: [.36, .55, .30] },
    deco: { wall: [.80, .77, .71], roof: [.55, .52, .47] },
    landmark: { wall: [.95, .90, .78], roof: [.85, .66, .30] }
  };

  let gl, prog, buf, loc, mesh, canvas, game, raf = 0;
  const cam = { yaw: .78, pitch: .52, dist: 34, tx: 48, ty: 1.2, tz: 48 };

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  /* ---------- geometry ---------- */
  const verts = [];
  function tri(a, b, c, n, col) {
    for (const p of [a, b, c]) verts.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  }
  function quad(a, b, c, d, n, col) { tri(a, b, c, n, col); tri(a, c, d, n, col); }

  function box(x0, z0, x1, z1, y0, y1, col, roofCol) {
    const top = y1, bot = y0;
    quad([x0, top, z0], [x0, top, z1], [x1, top, z1], [x1, top, z0], [0, 1, 0], col.map(v => v * 1.06));
    quad([x0, bot, z0], [x1, bot, z0], [x1, top, z0], [x0, top, z0], [0, 0, -1], col);
    quad([x1, bot, z1], [x0, bot, z1], [x0, top, z1], [x1, top, z1], [0, 0, 1], col.map(v => v * .92));
    quad([x0, bot, z1], [x0, bot, z0], [x0, top, z0], [x0, top, z1], [-1, 0, 0], col.map(v => v * .84));
    quad([x1, bot, z0], [x1, bot, z1], [x1, top, z1], [x1, top, z0], [1, 0, 0], col.map(v => v * .78));
    if (roofCol) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = top + Math.max(.5, (x1 - x0 + z1 - z0) * .22);
      tri([x0, top, z0], [x1, top, z0], [cx, ry, cz], [0, .6, -.8], roofCol.map(v => v * 1.05));
      tri([x1, top, z1], [x0, top, z1], [cx, ry, cz], [0, .6, .8], roofCol);
      tri([x0, top, z1], [x0, top, z0], [cx, ry, cz], [-.8, .6, 0], roofCol.map(v => v * .9));
      tri([x1, top, z0], [x1, top, z1], [cx, ry, cz], [.8, .6, 0], roofCol.map(v => v * .82));
    }
  }

  const heightOf = b => {
    const base = { home: 1.5, prod: 1.9, service: 1.6, park: .35, deco: 1.0, landmark: 2.4 }[b.cat] || 1.4;
    return base * (0.75 + (b.level || 1) * 0.2);
  };

  function build() {
    verts.length = 0;
    const g = game, N = GRID;
    const flat = (x, y, c, h) => quad([x, h, y], [x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [0, 1, 0], c);
    flat(0, 0, [.46, .60, .34], 0);
    quad([0, 0, 0], [0, 0, N], [N, 0, N], [N, 0, 0], [0, 1, 0], [.46, .60, .34]);
    const roadAt = (x, y) => x >= 0 && y >= 0 && x < N && y < N && g.road[g.idx(x, y)] === 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (roadAt(x, y)) { flat(x, y, [.34, .34, .36], .01); continue; }
      const near = roadAt(x - 1, y) || roadAt(x + 1, y) || roadAt(x, y - 1) || roadAt(x, y + 1);
      if (near) flat(x, y, [.62, .60, .55], .012);          // pavement
    }
    for (const b of g.buildings) {
      if (b.state === 'build' && b.buildEnd > 0 && (b.buildEnd - (b.buildStart || 0)) > 0) continue;
      const p = PALETTE[b.cat] || PALETTE.home;
      const h = heightOf(b);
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
      box(b.x + .08, b.y + .08, b.x + b.w - .08, b.y + b.h - .08, 0, h, p.wall, p.roof);
    }
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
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
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.nrm); gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.col); gl.vertexAttribPointer(loc.col, 3, gl.FLOAT, false, stride, 24);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 9);
  }

  function orbit() {
    let drag = null, pinch = 0;
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY };
      if (pinch) pinch = 0;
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

  function start(g) {
    game = g;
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
    get cam() { return cam; }
  };
})();
