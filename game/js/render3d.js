'use strict';
/* ============================================================
   SofiaNights · 3D preview
   The same city, drawn in WebGL from a perspective camera.
   Buildings are built from real geometry — walls, gable and hip
   roofs, chimneys, balconies, domes — from the same `game`
   state the isometric renderer draws. The light follows the
   game clock, so the 3D city has dawn, noon, dusk and windows
   that come on at night.
   ============================================================ */

const Sofia3D = (() => {
  /* ---------- small matrix helpers ---------- */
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
  const ortho = (l, r, b, t, n, f) => new Float32Array([
    2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0,
    0, 0, -2 / (f - n), 0,
    -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1
  ]);
  /* The 2D board is a 2:1 isometric projection: one tile right is twice as
     many pixels across as it is down, which is a camera at 30 degrees with a
     square yaw. The 3D camera sits at that angle and projects orthographically,
     so a building lands in the same place in both views and only its depth is
     new. Perspective would make the near corner larger than the far one, and
     that is what makes a 3D city look like a different city. */
  const FOV = .72;
  const ISO_PITCH = Math.PI / 6, ISO_YAW = Math.PI / 4;

  const camEye = () => {
    const cp = Math.cos(cam.pitch);
    return [cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
            cam.ty + Math.sin(cam.pitch) * cam.dist,
            cam.tz + Math.cos(cam.yaw) * cp * cam.dist];
  };
  function camMatrix(w, h) {
    const eye = camEye();
    const view = lookAt(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]);
    const halfH = Math.tan(FOV / 2) * cam.dist;
    const proj = cam.persp
      ? perspective(FOV, w / h, .5, 900)
      : ortho(-halfH * w / h, halfH * w / h, -halfH, halfH, .5, 1400);
    return mul(proj, view);
  }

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

  /* the light, sampled from a shadow map the sun renders each other frame */
  const SHADOW_MAX = 2048;

  const VERT = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol; attribute float aEm;
    uniform mat4 uMVP; uniform mat4 uLightVP;
    uniform vec3 uSun; uniform vec3 uSunCol;
    uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uEye; uniform float uFlat;
    varying vec3 vCol; varying float vEm; varying vec3 vPos; varying float vFlat;
    varying vec4 vLight; varying vec3 vNrm;
    void main() {
      vec3 n = normalize(aNrm);
      float d = max(dot(n, uSun), 0.0);
      vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
      vCol = mix(aCol * (amb + uSunCol * d), aCol, uFlat);
      vEm = aEm; vPos = aPos; vFlat = uFlat; vNrm = n;
      vLight = uLightVP * vec4(aPos, 1.0);
      gl_Position = uMVP * vec4(aPos, 1.0);
    }`;
  const FRAG = `
    /* highp, not mediump: every uniform shared with VERT must carry the same
       precision there, and a vertex shader's default is highp. Adreno treats a
       mismatch as a link error and draws nothing at all. */
    precision highp float;
    uniform vec3 uFogCol; uniform float uNight; uniform vec3 uEye;
    uniform sampler2D uShadow; uniform float uShadowOn; uniform vec2 uShadowTexel; uniform float uFogK;
    uniform vec3 uSun;
    uniform vec3 uSunCol;
    /* weather lying on the surfaces: snow whitens what faces the sky, rain
       darkens and slicks the same faces. Both are fragment-only, so they do
       not join the shared-uniform precision rule. */
    uniform float uSnow; uniform float uWet;
    /* the normal maps — brick, limestone, roof tile — and a switch, because a
       phone that cannot afford the taps can turn the relief off without
       losing anything else */
    uniform sampler2D uBrick; uniform sampler2D uStone; uniform sampler2D uTile;
    uniform float uBump;
    varying vec3 vCol; varying float vEm; varying vec3 vPos; varying float vFlat;
    varying vec4 vLight; varying vec3 vNrm;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float unpack(vec4 c) {
      return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
    }
    float lit(vec3 p, float slope) {
      if (uShadowOn < 0.5) return 1.0;
      float bias = 0.0016 + 0.009 * slope;
      float sum = 0.0;
      for (int i = -1; i <= 1; i++) {
        for (int j = -1; j <= 1; j++) {
          vec2 uv = p.xy + vec2(float(i), float(j)) * uShadowTexel;
          float d = unpack(texture2D(uShadow, uv));
          sum += (p.z - bias > d) ? 0.0 : 1.0;
        }
      }
      /* nine taps give a stepped edge; the curve widens it into a penumbra */
      return smoothstep(.30, .92, sum / 9.0);
    }
    /* the tangent frame of a box face. Walls take a vertical tangent so a
       course stays level on every facade; roofs and the ground take the x
       axis. Nothing here branches on a varying, so the sampler keeps the
       derivatives it needs to pick a mip. */
    void frame(vec3 n, vec3 pos, out vec3 t, out vec3 b, out vec2 uv) {
      float up = clamp(n.y, 0.0, 1.0);
      if (up > 0.42) {
        t = vec3(1.0, 0.0, 0.0); b = vec3(0.0, 0.0, 1.0);
        uv = pos.xz * 2.0;
      } else {
        t = normalize(cross(vec3(0.0, 1.0, 0.0), n)); b = cross(n, t);
        uv = vec2(dot(pos, t), pos.y) * 2.0;
      }
    }
    void main() {
      vec3 p = vLight.xyz / vLight.w * 0.5 + 0.5;
      float slope = 1.0 - clamp(dot(normalize(vNrm), normalize(uSun)), 0.0, 1.0);
      float sh = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 1.0 : lit(p, slope);
      sh = mix(1.0, 0.42 + 0.58 * sh, 1.0 - vFlat);
      /* a negative emissive marks a surface that sheds snow, so it is not
         light: clamp before it reaches the lamps and the sheen */
      float em = max(vEm, 0.0);
      float shed = max(-vEm, 0.0);
      vec3 c = vCol * sh + vec3(1.0, 0.78, 0.42) * (em * uNight * 1.15);
      /* a whisper of surface grain: triad noise on the ground, none on roofs
         and walls, so a lawn reads as grass and not as a painted plane */
      float g = hash(floor(vPos.xz * 3.0) + floor(vPos.y * 3.0));
      c *= 1.0 + (g - .5) * .05;
      /* a glint off glass and a cool rim on the silhouette: without them a lit
         box is flat, and the whole street reads as one material */
      vec3 V = normalize(uEye - vPos);
      vec3 n = normalize(vNrm);
      /* the relief: brick, limestone or tile, chosen from the face and the
         paint. A wall takes the sun at a slightly different angle on every
         brick and every course, which is what stops a painted box from
         reading as a painted box. It fades out with distance, where the
         pattern would only alias. */
      vec3 nn = n;
      float up = clamp(n.y, 0.0, 1.0);
      /* only a box face takes a map: a dome, a tree or a wheel has no
         sensible tangent frame, and a pattern wrapped round one reads as
         stripes rather than as material. The ground is left alone too — it
         has its own grain, and it covers half the screen */
      float axial = max(max(abs(n.x), abs(n.z)), abs(n.y));
      if (uBump > 0.5 && vFlat < 0.5 && up < .86) {
        float relief = smoothstep(46.0, 15.0, length(vPos - uEye)) * smoothstep(.97, .995, axial);
        if (relief > .01) {
          vec3 t, b; vec2 uv;
          frame(n, vPos, t, b, uv);
          vec3 nmv; float k;
          /* the branch is uniform across a face — every triangle of this city
             carries one normal — so the sampler keeps its derivatives and one
             tap is enough */
          if (up > .55) {
            nmv = texture2D(uTile, uv).xyz * 2.0 - 1.0; k = .6;
          } else if (vCol.r - vCol.g > .10) {
            nmv = texture2D(uBrick, uv).xyz * 2.0 - 1.0; k = .72;
          } else {
            nmv = texture2D(uStone, uv).xyz * 2.0 - 1.0;
            /* plaster is smooth, so a pale wall takes only a whisper of the
               ashlar and keeps its painted face */
            k = (vCol.r > .85 && vCol.r - vCol.b > .05) ? .34 : .14;
          }
          nn = normalize(n + (t * nmv.x + b * nmv.y) * k * relief);
          float d0 = max(dot(n, uSun), 0.0), d1 = max(dot(nn, uSun), 0.0);
          c *= 1.0 + clamp((d1 - d0) * 1.8, -0.45, 0.6) * relief;
          /* mortar and pits are cavities: a face whose normal leans away from
             the wall darkens, which is what makes a joint read even where the
             sun does not reach it. The floor of .16 keeps a mip that has
             averaged the joints away from darkening the whole wall */
          float cav = clamp((1.0 - nmv.z - .16) * 1.9, 0.0, 1.0);
          c *= 1.0 - cav * .42 * relief * clamp(k * 1.4, 0.0, 1.0);
        }
      }
      vec3 H = normalize(uSun + nn);
      float spec = pow(max(dot(nn, H), 0.0), 42.0) * (0.22 + em * 0.55);
      c += vec3(1.0, .95, .86) * spec * sh * (1.0 - vFlat) * (1.0 - uNight * .7);
      float rim = pow(1.0 - max(dot(nn, V), 0.0), 3.0);
      c += uFogCol * rim * 0.12 * (1.0 - vFlat);
      /* weather on the surfaces: a wet street is darker and slicker, snow lies
         on whatever faces the sky, and roofs hold it long after the flakes
         stop. uSnow follows the board's own snow depth, so the two views agree
         about how much has fallen. */
      float flat2 = up * up;
      if (uWet > 0.002) {
        c *= 1.0 - 0.26 * uWet * flat2;
        c += vec3(.62, .72, .86) * spec * uWet * 2.2;
        c += uFogCol * flat2 * uWet * .05;
      }
      if (uSnow > 0.002) {
        /* never quite all the way: the tile courses and the grass grain have
           to show through or a snowy city reads as a white model */
        float cover = clamp(uSnow * (0.10 + 0.90 * flat2), 0.0, 0.92) * (1.0 - shed);
        vec3 snowC = mix(vec3(.94, .96, 1.0), vec3(.30, .36, .52), uNight) * (0.66 + 0.34 * sh);
        snowC *= 1.0 + (g - .5) * .07;
        c = mix(c, snowC, cover);
      }
      float fog = clamp((length(vPos - uEye) - 46.0) / 130.0, 0.0, 1.0) * uFogK * (1.0 - vFlat);
      gl_FragColor = vec4(mix(c, uFogCol, fog), 1.0);
    }`;


  /* The normal maps, drawn once at boot: brick, limestone ashlar and roof
     tile. Each one is a height field first and its normals come from that
     field's own gradient, so a brick's bevel, the mortar between the courses
     and the lip of a roof tile all agree with each other.

     They are three textures and not one atlas on purpose. An atlas has to be
     wrapped with fract(), and fract() breaks the derivative the sampler uses
     to choose a mip, which draws a bright seam along every tile edge. Three
     small textures wrap on their own, and a face needs only the one it is
     made of.

     One tile covers half a world unit — three metres — so a brick course is
     about twenty pixels and stays legible at street zoom. */
  const BUMP_SIZE = 256;
  function bumpCanvas(kind) {
    const S = BUMP_SIZE;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const h = new Float32Array(S * S);
    const hash = (x, y) => {
      let v = (x | 0) * 374761393 + (y | 0) * 668265263;
      v = (v ^ (v >> 13)) * 1274126177;
      return ((v ^ (v >> 16)) >>> 0) / 4294967296;
    };
    /* value noise on a wrapping lattice, so the tile has no seam */
    const vnoise = (u, v, f) => {
      const x = u * f, y = v * f;
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = x - x0, fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const w = (a, b) => hash(((a % f) + f) % f, ((b % f) + f) % f);
      const a = w(x0, y0) + (w(x0 + 1, y0) - w(x0, y0)) * sx;
      const b = w(x0, y0 + 1) + (w(x0 + 1, y0 + 1) - w(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };
    const frac = v => v - Math.floor(v);
    /* courses in a running bond: the face stands proud, the joint is a trench */
    const courses = (u, v, rows, cols, jointY, jointX, face) => {
      const off = (Math.floor(v * rows) & 1) * .5;
      const fy = frac(v * rows), fx = frac(u * cols + off);
      if (fy < jointY || fx < jointX) return .14 + vnoise(u, v, 64) * .1;
      const edge = Math.min(fy, 1 - fy, fx, 1 - fx);
      return face + Math.min(edge, .25) * .55 + vnoise(u, v, 44) * .09;
    };
    const fn = kind === 'brick' ? (u, v) => courses(u, v, 12, 6, .14, .06, .62)
      : kind === 'stone' ? (u, v) => courses(u, v, 5, 3, .07, .035, .78)
      : (u, v) => {
        /* roof tiles: courses of barrel tiles, each row lapping the last */
        const rows = 7, fy = frac(v * rows), fx = frac(u * 8);
        const barrel = Math.sin(fx * Math.PI);
        const lip = Math.min(fy, (1 - fy) * 1.6);
        return .22 + barrel * .55 * Math.min(1, lip * 3.4) + vnoise(u, v, 48) * .09;
      };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = fn(x / S, y / S);
    /* the gradient of the height, wrapped, becomes the normal */
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const at = (dx, dy) => h[((y + dy + S) % S) * S + ((x + dx + S) % S)];
        const nx = (at(-1, 0) - at(1, 0)) * 5.4, ny = (at(0, -1) - at(0, 1)) * 5.4, nz = 1;
        const l = Math.hypot(nx, ny, nz) || 1;
        const o = (y * S + x) * 4;
        img.data[o] = (nx / l * .5 + .5) * 255;
        img.data[o + 1] = (ny / l * .5 + .5) * 255;
        img.data[o + 2] = (nz / l * .5 + .5) * 255;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* depth only, packed into an RGBA8 target so it runs on every WebGL1 device */
  const DEPTH_VERT = `
    attribute vec3 aPos;
    uniform mat4 uLightVP;
    varying float vDepth;
    void main() {
      vec4 p = uLightVP * vec4(aPos, 1.0);
      vDepth = p.z / p.w * 0.5 + 0.5;
      gl_Position = p;
    }`;
  const DEPTH_FRAG = `
    precision highp float;
    varying float vDepth;
    vec4 pack(float d) {
      vec4 e = vec4(1.0, 255.0, 65025.0, 16581375.0) * d;
      e = fract(e);
      e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
      return e;
    }
    void main() { gl_FragColor = pack(clamp(vDepth, 0.0, 1.0)); }`;

  /* one unit box drawn many times: the crowd, the rain, the snow */
  const INST_VERT = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol;
    attribute vec3 aOff; attribute vec3 aSize; attribute vec3 aTint;
    uniform mat4 uMVP; uniform vec3 uSun; uniform vec3 uSunCol;
    uniform vec3 uSky; uniform vec3 uGround; uniform float uFlat;
    varying vec3 vCol;
    void main() {
      vec3 w = aPos * aSize + aOff;
      float d = max(dot(normalize(aNrm), uSun), 0.0);
      vec3 amb = mix(uGround, uSky, aNrm.y * 0.5 + 0.5);
      vCol = mix(aTint * (amb + uSunCol * d), aTint, uFlat);
      gl_Position = uMVP * vec4(w, 1.0);
    }`;
  const INST_FRAG = `
    precision highp float;
    varying vec3 vCol;
    void main() { gl_FragColor = vec4(vCol, 1.0); }`;

  /* ---------- the sky, as a shader rather than a painted dome ----------
     A full-screen pass that turns each pixel into a ray, then paints the
     gradient, the sun with its halo, a cloud deck that drifts with the wind,
     and stars that come out as the night comes on. */
  const POST_VERT = `
    attribute vec2 aPos;
    varying vec2 vUV;
    void main() { vUV = aPos * .5 + .5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const SKY_FRAG = `
    precision highp float;
    uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uSunDir; uniform vec3 uSunCol;
    uniform vec3 uFwd; uniform vec3 uRight; uniform vec3 uUp; uniform vec2 uTan;
    uniform float uNight; uniform float uTime; uniform float uCloud; uniform float uFlash;
    varying vec2 vUV;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      return noise(p) * .55 + noise(p * 2.13) * .28 + noise(p * 4.31) * .17;
    }
    void main() {
      vec2 s = vUV * 2.0 - 1.0;
      vec3 dir = normalize(uFwd + uRight * (s.x * uTan.x) + uUp * (s.y * uTan.y));
      float h = clamp(dir.y * 1.45, 0.0, 1.0);
      vec3 c = mix(uLow, uTop, pow(h, .75));
      /* the sun: a disc inside a halo, washed over the horizon it is near */
      float sd = max(dot(dir, uSunDir), 0.0);
      float above = smoothstep(-.10, .07, uSunDir.y);
      c += uSunCol * pow(sd, 6.0) * .26 * above;
      c += uSunCol * pow(sd, 180.0) * 1.15 * above;
      c += uSunCol * pow(sd, 2200.0) * 2.2 * above;
      /* stars, on a sparse grid that only shows once the sky is dark */
      if (uNight > .04 && dir.y > 0.02) {
        vec2 g = dir.xz / (dir.y + .38) * 26.0;
        vec2 id = floor(g);
        float r = hash(id);
        if (r > .972) {
          vec2 f = fract(g) - .5;
          float tw = .55 + .45 * sin(uTime * 1.6 + r * 61.0);
          c += vec3(.88, .92, 1.0) * smoothstep(.17, .0, length(f)) * uNight * tw * 1.7;
        }
      }
      /* the moon, opposite the sun, with the same soft halo */
      if (uNight > .05) {
        float md = max(dot(dir, -uSunDir), 0.0);
        c += vec3(.72, .78, .95) * pow(md, 90.0) * .30 * uNight;
        c += vec3(.95, .96, 1.0) * pow(md, 3000.0) * 1.5 * uNight;
      }
      /* the cloud deck: a flat plane of fbm, lit by the sun, drifting */
      if (uCloud > .01 && dir.y > .004) {
        vec2 p = dir.xz / dir.y * .85 + vec2(uTime * .013, uTime * .0045);
        float n = fbm(p * 1.1);
        float m = smoothstep(.47, .76, n) * smoothstep(.004, .10, dir.y) * uCloud;
        float lit = .55 + .45 * pow(sd, 2.0);
        vec3 cc = mix(vec3(.62, .67, .74), vec3(1.0, .96, .89), lit) * (1.0 - uNight * .70);
        c = mix(c, cc, clamp(m, 0.0, .95));
      }
      /* Sofia lights its own cloud base: a warm band over the roofs */
      float band = (1.0 - smoothstep(0.0, .34, abs(dir.y))) * uNight;
      c += vec3(1.0, .70, .38) * band * .16;
      c += vec3(uFlash);
      gl_FragColor = vec4(c, 1.0);
    }`;

  /* ---------- post: bright pass, separable blur, filmic composite ---------- */
  const BRIGHT_FRAG = `
    precision highp float;
    uniform sampler2D uTex; uniform vec2 uTexel;
    varying vec2 vUV;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
        float w = exp(-float(i * i + j * j) * .3);
        vec3 s = texture2D(uTex, vUV + vec2(float(i), float(j)) * uTexel).rgb;
        float l = dot(s, vec3(.2126, .7152, .0722));
        c += s * w * smoothstep(.58, 1.15, l);
      }
      gl_FragColor = vec4(c / 16.0, 1.0);
    }`;

  const BLUR_FRAG = `
    precision highp float;
    uniform sampler2D uTex; uniform vec2 uDir;
    varying vec2 vUV;
    void main() {
      vec3 c = vec3(0.0); float wsum = 0.0;
      for (int i = -4; i <= 4; i++) {
        float w = exp(-float(i * i) * .16);
        c += texture2D(uTex, vUV + uDir * float(i)).rgb * w;
        wsum += w;
      }
      gl_FragColor = vec4(c / wsum, 1.0);
    }`;

  const POST_FRAG = `
    precision highp float;
    uniform sampler2D uScene; uniform sampler2D uBloom;
    uniform float uBloomK; uniform float uTime; uniform float uVig; uniform float uExpose;
    varying vec2 vUV;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    /* the occlusion is computed at half resolution, blurred, and handed in */
    uniform sampler2D uAOtex; uniform float uAO, uAOon;
    void main() {
      vec3 c = texture2D(uScene, vUV).rgb;
      if (uAOon > .5) c *= mix(1.0, texture2D(uAOtex, vUV).r, uAO);
      c += texture2D(uBloom, vUV).rgb * uBloomK;
      c *= uExpose;
      /* a shoulder rather than a curve: the authored colours stay, only the
         highlights roll off, so lamps and lit windows glow instead of clipping */
      c = c / (1.0 + max(vec3(0.0), c - .86) * 1.7);
      float l = dot(c, vec3(.2126, .7152, .0722));
      /* split tone: a little warmth in the light, a little blue in the shade */
      c = mix(c, c * vec3(1.05, 1.005, .945), smoothstep(.42, 1.0, l) * .8);
      c = mix(c, c * vec3(.955, .99, 1.055), (1.0 - smoothstep(.0, .42, l)) * .45);
      c = mix(vec3(l), c, 1.15);
      c = (c - .5) * 1.05 + .5;
      vec2 q = vUV - .5;
      c *= 1.0 - dot(q, q) * uVig;
      c += (hash(vUV * 1024.0 + uTime) - .5) * .010;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`;

  /* screen-space ambient occlusion, drawn at half resolution: each pixel asks
     how much of its hemisphere its neighbours in the depth buffer block */
  const AO_FRAG = `
    precision highp float;
    uniform sampler2D uDepth;
    uniform float uAOradius, uAOk, uNear, uFar, uTan, uAspect;
    uniform vec2 uPx;
    varying vec2 vUV;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 viewPos(vec2 uv, float d) {
      float z = (2.0 * uNear * uFar) / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear));
      vec2 n = uv * 2.0 - 1.0;
      return vec3(n.x * uTan * uAspect * z, n.y * uTan * z, -z);
    }
    void main() {
      float d = texture2D(uDepth, vUV).r;
      if (d > .99995) { gl_FragColor = vec4(1.0); return; }
      vec3 vp = viewPos(vUV, d);
      /* the normal comes from two more depth reads rather than from
         derivatives: mediump noise in dFdx made the whole frame go black */
      vec3 vx = viewPos(vUV + vec2(uPx.x, 0.0), texture2D(uDepth, vUV + vec2(uPx.x, 0.0)).r);
      vec3 vy = viewPos(vUV + vec2(0.0, uPx.y), texture2D(uDepth, vUV + vec2(0.0, uPx.y)).r);
      vec3 nrm = normalize(cross(vx - vp, vy - vp));
      if (nrm.z < 0.0) nrm = -nrm;
      float z = max(1.0, -vp.z);
      float rnd = hash(vUV * 941.0) * 6.2831853;
      float ca = cos(rnd), sa = sin(rnd);
      float rad = uAOradius / z;
      float occ = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 2.3999632;
        float rr = sqrt((float(i) + 1.0) / 8.0) * rad;
        vec2 o = vec2(cos(a) * ca - sin(a) * sa, cos(a) * sa + sin(a) * ca) * rr;
        o.x /= uAspect;
        vec2 u2 = vUV + o;
        if (u2.x < 0.0 || u2.x > 1.0 || u2.y < 0.0 || u2.y > 1.0) continue;
        vec3 sp = viewPos(u2, texture2D(uDepth, u2).r);
        vec3 dv = sp - vp;
        float l = length(dv);
        if (l < 1e-4 || l > uAOradius * 1.6) continue;
        occ += max(0.0, dot(dv / l, nrm)) * (1.0 - l / (uAOradius * 1.6));
      }
      float ao = clamp(1.0 - (occ / 8.0) * uAOk, 0.0, 1.0);
      gl_FragColor = vec4(ao, ao, ao, 1.0);
    }`;

  /* ---------- colours ---------- */
  const rgb = h => {
    const n = parseInt(String(h).replace('#', ''), 16) || 0x888888;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  const PALETTE = {
    home: { wall: rgb('#efe3cb'), roof: rgb('#a8493c') },
    prod: { wall: rgb('#d9cfbc'), roof: rgb('#6d6f70') },
    service: { wall: rgb('#e8e2d2'), roof: rgb('#5a6b74') },
    park: { wall: rgb('#6b9a55'), roof: rgb('#4d7a3e') },
    deco: { wall: rgb('#cfc7b6'), roof: rgb('#8b8378') },
    landmark: { wall: rgb('#f2e6cd'), roof: rgb('#c9a24a') }
  };
  const GROUND = { grass: rgb('#75995a'), road: rgb('#54565a'), kerb: rgb('#b6b0a4'), rail: rgb('#9aa0a4') };

  /* ---------- state ---------- */
  let gl, prog, dbuf, loc, canvas, game, renderer, raf = 0, shadowTris = 0;
  /* the offscreen chain: scene texture -> bright pass -> blur -> composite */
  let skyProg = null, brightProg = null, blurProg = null, postProg = null;
  let skyLoc = null, brightLoc = null, blurLoc = null, postLoc = null;
  let quadBuf = null, sceneTex = null, sceneFBO = null, sceneRB = null;
  let sceneDepthTex = null, depthTexOK = false, ssaoOK = false, ssao = true;
  const aoTex = [null, null], aoFBO = [null, null];
  let aoW = 0, aoH = 0, aoProg = null, aoLoc = null;
  let bloomTex = [null, null], bloomFBO = [null, null];
  let postW = 0, postH = 0, bloomW = 0, bloomH = 0, postOK = false, frameMs = 16.7, slowFrames = 0;
  /* a frame that draws nothing looks exactly like a frame that draws only
     sky, so the renderer measures its own output and steps down until it
     draws something: 0 graded + occluded, 1 graded, 2 straight to the canvas */
  let rung = 0, probeAt = 0, startedAt = 0, probeSpreads = [], probeDone = false, orbitDone = false;
  let fault = null, onFallback = null, lastBuildMs = 0;
  function report(where, e) {
    fault = where + ': ' + ((e && (e.message || e)) || 'unknown');
    console.warn('3D ' + fault);
  }
  function cityVerts() {
    let n = 0;
    for (const c of chunks.values()) n += c.n;
    return n / 10;
  }
  /* the luminance spread of a few patches of the canvas we are showing */
  function frameSpread() {
    if (!canvas || !canvas.width) return 0;
    const w = canvas.width, h = canvas.height, px = new Uint8Array(4 * 12 * 12);
    let lo = 255, hi = 0;
    for (let i = 0; i < 9; i++) {
      const x = Math.max(0, Math.min(w - 12, Math.round(w * (.18 + .32 * (i % 3)))));
      const y = Math.max(0, Math.min(h - 12, Math.round(h * (.22 + .26 * ((i / 3) | 0)))));
      gl.readPixels(x, y, 12, 12, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let k = 0; k < px.length; k += 4) {
        const l = (px[k] * 299 + px[k + 1] * 587 + px[k + 2] * 114) / 1000;
        if (l < lo) lo = l;
        if (l > hi) hi = l;
      }
    }
    return hi - lo;
  }
  function probe(now) {
    if (probeDone || !gl) return;
    const verts = cityVerts();
    if (verts < 400) {
      /* a city with buildings but no geometry is a fault of its own */
      if (startedAt && now - startedAt > 8000 && game && game.buildings && game.buildings.length) {
        probeDone = true;
        if (onFallback) onFallback(fault || 'the city built no geometry');
      }
      return;
    }
    if (!probeAt) { probeAt = now + 1200; return; }
    if (now < probeAt) return;
    probeAt = now + 1800;
    const spread = Math.round(frameSpread());
    probeSpreads.push([rung, spread]);
    if (spread >= 8) { probeDone = true; return; }
    if (rung === 0) {
      /* the graded target draws nothing here: try it without the depth
         texture and without occlusion before giving up on it */
      rung = 1; ssao = false; ssaoOK = false; depthTexOK = false; postW = postH = 0;
      return;
    }
    if (rung === 1) { rung = 2; postOK = false; return; }
    probeDone = true;
    if (onFallback) onFallback(fault || 'the graded path drew a flat frame');
  }
  let sceneTarget = null, lastFrameT = 0, bootT = 0;
  /* one entry per building: its vertices, and the shadow triangles it counted */
  const bCache = new Map(), used = new Set();
  let rebuildQueued = false;
  const treeCache = new Map(), treeUsed = new Set();
  /* Landmark meshes, from game/assets/models (tools/make-landmarks.py). They
     are fetched the first time a landmark of that type is actually built, so a
     player who never raises a cathedral never downloads one. */
  const MODELS = {}, modelPending = {};
  const MODEL_FILES = {
    nevsky: 'nevsky.glb', ndk: 'ndk.glb', theatre: 'theatre.glb', halite: 'halite.glb',
    banyabashi: 'mosque.glb', synagogue: 'synagogue.glb', svetasofia: 'svetasofia.glb',
    largo: 'largo.glb', university: 'university.glb', library: 'library.glb',
    serdica: 'serdica.glb', nedelya: 'nedelya.glb', boyana: 'boyana.glb',
    kopitoto: 'kopitoto.glb', lift: 'lift.glb', borisova: 'borisova.glb',
    mineralbath: 'mineralbath.glb', lionsbridge: 'lionsbridge.glb',
    eaglesbridge: 'eaglesbridge.glb', womensmarket: 'womensmarket.glb',
    palace: 'palace.glb', parliament: 'parliament.glb', zoo: 'zoo.glb',
    vitoshapark: 'vitoshapark.glb'
  };

  function wantModel(type) {
    if (MODELS[type]) return Promise.resolve(MODELS[type]);
    if (modelPending[type]) return modelPending[type];
    const file = MODEL_FILES[type];
    if (!file || typeof SofiaGltf === 'undefined') return Promise.resolve(null);
    modelPending[type] = SofiaGltf.load('assets/models/' + file).then(m => {
      delete modelPending[type];
      if (!m) return null;
      MODELS[type] = m;
      /* only this type's buildings are stale; the rest of the city keeps its
         cached meshes. The rebuild itself waits for the next frame so that a
         street of landmarks arriving together costs one pass, not one each. */
      for (const k of bCache.keys()) if (k.startsWith(type + '|')) bCache.delete(k);
      meshRev++;
      rebuildQueued = true;
      return m;
    });
    return modelPending[type];
  }
  let depthProg = null, depthLoc = null, instProg = null, instLoc = null, ext = null;
  let fbo = null, shadowTex = null, shadowSize = 0, shadowOK = false, shadowFrame = 0;
  /* the wall relief: one atlas, and a flag a slow phone can switch off */
  let bumpTex = null, bump = true, slowBump = 0;
  let boxV = null, instOff = null, instSize = null, instTint = null, instN = 0;
  const instOffA = [], instSizeA = [], instTintA = [];
  let wxBuf = null, wxV = [], wxN = 0, flash = 0, onTap = null;
  const lightVP = new Float32Array(16);
  const cam = { yaw: Math.PI / 4, pitch: Math.PI / 6, dist: 52, tx: 48, ty: 1.2, tz: 48, persp: false };
  const dynV = [];
  let out = null, dynArr = new Float32Array(0);
  /* scratch typed buffers, reused: converting a million numbers into a fresh
     Float32Array on every rebuild was most of the cost of placing a house */
  function toGL(src, dst, glBuf) {
    const a = dst.length < src.length ? new Float32Array(src.length * 1.4 | 0) : dst;
    a.set(src, 0);
    glBuf.bufferData(gl.ARRAY_BUFFER, a.subarray(0, src.length), gl.STATIC_DRAW);
    return a;
  }
  /* raking light from the front-right: the two faces the camera can see both
     catch sun, and the shadows fall away from the viewer instead of into the
     street we are looking at */
  const sun = { dir: [0.52, 0.66, 0.54], col: [1, .96, .9], night: 0 };

  let shaderLogs = [];
  /* rain wets the streets over a second or two and dries the same way */
  let wetAmt = 0;
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || 'compile failed';
      shaderLogs.push((type === gl.VERTEX_SHADER ? 'vs: ' : 'fs: ') + log.slice(0, 300));
      throw new Error(log);
    }
    return s;
  }

  function shaderProgram(vs, fs) {
    const pr = gl.createProgram();
    gl.attachShader(pr, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  }

  /* ---------- geometry primitives ---------- */
  function tri(a, b, c, n, col, em) {
    for (const p of [a, b, c]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], em || 0);
  }
  /* one normal per corner: the difference between a barrel and a prism */
  function triN(a, na, b, nb, c, nc, col, em) {
    out.push(a[0], a[1], a[2], na[0], na[1], na[2], col[0], col[1], col[2], em || 0,
             b[0], b[1], b[2], nb[0], nb[1], nb[2], col[0], col[1], col[2], em || 0,
             c[0], c[1], c[2], nc[0], nc[1], nc[2], col[0], col[1], col[2], em || 0);
  }
  function quad(a, b, c, d, n, col, em) { tri(a, b, c, n, col, em); tri(a, c, d, n, col, em); }

  /* a rectangular block; `win` punches window panes into all four walls */
  function box(x0, z0, x1, z1, y0, y1, col, win, em) {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], shade(col, 1.05), em);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], shade(col, .96), em);
    quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], shade(col, .9), em);
    quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], shade(col, .86), em);
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], shade(col, .8), em);
    if (win) windows(x0, z0, x1, z1, y0, y1, col);
  }

  const GLASS = rgb('#2c3a4a'), GLASS_LIT = rgb('#ffd48a');

  const FRAME = rgb('#efe7d6');

  /* A window is a hole into a room, not a decal on a wall. The frame stands
     proud of the wall, four reveals step back from it, the glass sits halfway
     down, and behind the glass is a lit interior: a floor line, a curtain, a
     lamp. The camera looks down at 30 degrees, so the dark top reveal is the
     thing that reads as depth. */
  function windows(x0, z0, x1, z1, y0, y1, wall) {
    const floors = Math.min(5, Math.max(1, Math.round((y1 - y0) / .5)));
    const fh = (y1 - y0) / floors;
    const near = detail <= 1;
    /* 16-bit depth buffers on phones resolve about 2 cm at the far plane used
       here, so every step is at least that */
    const OUT = .13, GLASSY = .085, BACK = .03;
    const inner = shade(mix(wall || FRAME, [.07, .06, .09], .84), 1);
    const innerLit = rgb('#e8b877');
    const revealTop = shade(inner, .55), revealBot = shade(inner, 1.9);
    const CURTAIN = [rgb('#d8c7c0'), rgb('#c3b0a4'), rgb('#9fb3a8'), rgb('#b9a6bd')];
    const face = (u0, u1, at, along, n) => {
      const cols = Math.min(3, Math.max(1, Math.round(Math.abs(u1 - u0) / .45)));
      const w = (u1 - u0) / cols;
      const dir = along === 'x' ? (n[2] > 0 ? 1 : -1) : (n[0] > 0 ? 1 : -1);
      /* a quad in this wall plane, `d` metres along the face normal */
      const rect = (ua, ub, ya, yb, d, nn, col, em) => {
        if (along === 'x') quad([ua, ya, at + d], [ub, ya, at + d], [ub, yb, at + d], [ua, yb, at + d], nn, col, em);
        else quad([at + d, ya, ua], [at + d, ya, ub], [at + d, yb, ub], [at + d, yb, ua], nn, col, em);
      };
      /* a side of the reveal: spans the depth from the frame to the back */
      const side = (u, ya, yb, d0, d1, nn, col) => {
        if (along === 'x') quad([u, ya, at + d0], [u, yb, at + d0], [u, yb, at + d1], [u, ya, at + d1], nn, col);
        else quad([at + d0, ya, u], [at + d0, yb, u], [at + d1, yb, u], [at + d1, ya, u], nn, col);
      };
      /* the head and the sill of the reveal */
      const head = (ua, ub, y, d0, d1, nn, col) => {
        if (along === 'x') quad([ua, y, at + d0], [ub, y, at + d0], [ub, y, at + d1], [ua, y, at + d1], nn, col);
        else quad([at + d0, y, ua], [at + d0, y, ub], [at + d1, y, ub], [at + d1, y, ua], nn, col);
      };
      for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        const a = u0 + w * (c + .5) - w * .2, b = u0 + w * (c + .5) + w * .2;
        const yb = y0 + fh * f + fh * .32, yt = yb + fh * .4;
        const k = Math.abs(Math.sin((u0 * 12.9898 + at * 78.233 + f * 3.7 + c * 9.1) * 43758.5)) % 1;
        const litRoom = k > .28;
        const em = litRoom ? .35 + k * .65 : 0;
        const o = OUT * dir, gl_ = GLASSY * dir, bk = BACK * dir;
        const o2 = (OUT + .02) * dir;

        /* the room behind the glass */
        rect(a, b, yb, yt, bk, n, inner);
        /* a floor line just inside the sill, and the warm wash of a lit lamp */
        rect(a, b, yb, yb + (yt - yb) * .22, bk + .004 * dir, n, litRoom ? shade(innerLit, .34) : shade(inner, 1.35));
        if (litRoom) rect(a, b, yb + (yt - yb) * .22, yt, bk + .002 * dir, n, shade(inner, 1.25), em * .8);
        /* the four reveals, darkest at the head, brightest on the sill */
        head(a, b, yt, o, bk, [0, -1, 0], revealTop);
        head(a, b, yb, o, bk, [0, 1, 0], revealBot);
        side(a, yb, yt, o, bk, along === 'x' ? [1, 0, 0] : [0, 0, 1], shade(inner, .8));
        side(b, yb, yt, o, bk, along === 'x' ? [-1, 0, 0] : [0, 0, -1], shade(inner, 1.5));
        /* curtains pulled to the sides, only where they can be seen */
        if (near) {
          const cc = CURTAIN[(Math.floor(k * 97) + f + c) % CURTAIN.length];
          const cw = (b - a) * .19;
          rect(a, a + cw, yb, yt - (yt - yb) * .04, bk + .008 * dir, n, cc);
          rect(b - cw, b, yb, yt - (yt - yb) * .04, bk + .008 * dir, n, cc);
          /* a plant on the sill, in silhouette against the room */
          if (k > .62) {
            const p0 = a + (b - a) * .18, p1 = a + (b - a) * .34;
            if (along === 'x') box(p0, at + bk, p1, at + bk + .026 * dir, yb, yb + .022, rgb('#3f5a3a'), false);
            else box(at + bk, p0, at + bk + .026 * dir, p1, yb, yb + .022, rgb('#3f5a3a'), false);
          }
        }
        /* the glass, a touch brighter at the top where it catches the sky */
        rect(a, b, yb, yt, gl_, n, GLASS, em);
        rect(a, b, (yb + yt) / 2, yt, gl_ + .002 * dir, n, shade(GLASS, 1.35), em * .55);
        /* the frame: four strips standing proud, and the bars in the opening */
        rect(a - .022, b + .022, yt, yt + .022, o, n, FRAME);
        rect(a - .022, b + .022, yb - .022, yb, o, n, FRAME);
        rect(a - .022, a, yb, yt, o, n, FRAME);
        rect(b, b + .022, yb, yt, o, n, FRAME);
        const m = (a + b) / 2;
        rect(m - .006, m + .006, yb, yt, o2, n, FRAME);
        if (near) rect(a, b, (yb + yt) / 2 - .005, (yb + yt) / 2 + .005, o2, n, FRAME);
        /* the sill outside and the lintel above */
        if (along === 'x') box(a - .03, at, b + .03, at + (OUT + .04) * dir, yb - .032, yb - .012, FRAME, false);
        else box(at, a - .03, at + (OUT + .04) * dir, b + .03, yb - .032, yb - .012, FRAME, false);
      }
    };
    face(x0 + .06, x1 - .06, z0 - .01, 'x', [0, 0, -1]);
    face(x0 + .06, x1 - .06, z1 + .01, 'x', [0, 0, 1]);
    face(z0 + .06, z1 - .06, x0 - .01, 'z', [-1, 0, 0]);
    face(z0 + .06, z1 - .06, x1 + .01, 'z', [1, 0, 0]);
  }

  const lerp3 = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];

  /* a slope laid in courses: the tile lines are what make a roof read as a
     roof and not as a coloured triangle */
  function courses(p0, p1, q0, q1, n, col, rows) {
    for (let i = 0; i < rows; i++) {
      const t0 = i / rows, t1 = (i + 1) / rows;
      quad(lerp3(p0, q0, t0), lerp3(p1, q1, t0), lerp3(p1, q1, t1), lerp3(p0, q0, t1), n,
           shade(col, 1 - (i % 2) * .03 - t0 * .05));
    }
  }

  /* a pitched roof with two slopes; `axis` is the direction of the ridge */
  function gable(x0, z0, x1, z1, y, rise, axis, col, over) {
    const o = over === undefined ? .06 : over;
    const ax0 = x0 - o, ax1 = x1 + o, az0 = z0 - o, az1 = z1 + o;
    const rows = Math.max(2, Math.min(4, Math.round(rise / .13)));
    if (axis === 'x') {
      const zc = (az0 + az1) / 2, ry = y + rise;
      courses([ax0, y, az0], [ax1, y, az0], [ax0, ry, zc], [ax1, ry, zc], [0, .72, -.7], shade(col, 1.08), rows);
      courses([ax1, y, az1], [ax0, y, az1], [ax1, ry, zc], [ax0, ry, zc], [0, .72, .7], shade(col, .95), rows);
      tri([ax0, y, az0], [ax0, y, az1], [ax0, ry, zc], [-1, 0, 0], shade(col, .8));
      tri([ax1, y, az1], [ax1, y, az0], [ax1, ry, zc], [1, 0, 0], shade(col, .74));
      box(ax0 - .01, zc - .035, ax1 + .01, zc + .035, ry - .005, ry + .035, shade(col, 1.14), false);
    } else {
      const xc = (ax0 + ax1) / 2, ry = y + rise;
      courses([ax1, y, az0], [ax1, y, az1], [xc, ry, az1], [xc, ry, az0], [.7, .72, 0], shade(col, 1.08), rows);
      courses([ax0, y, az1], [ax0, y, az0], [xc, ry, az0], [xc, ry, az1], [-.7, .72, 0], shade(col, .95), rows);
      tri([ax0, y, az0], [ax1, y, az0], [xc, ry, az0], [0, 0, -1], shade(col, .8));
      tri([ax1, y, az1], [ax0, y, az1], [xc, ry, az1], [0, 0, 1], shade(col, .74));
      box(xc - .035, az0 - .01, xc + .035, az1 + .01, ry - .005, ry + .035, shade(col, 1.14), false);
    }
  }

  /* four slopes meeting at a short ridge: the hip roof of a villa or a church */
  function hip(x0, z0, x1, z1, y, rise, col, over) {
    const o = over === undefined ? .06 : over;
    const ax0 = x0 - o, ax1 = x1 + o, az0 = z0 - o, az1 = z1 + o;
    const long = (ax1 - ax0) >= (az1 - az0);
    const ry = y + rise;
    const rows = Math.max(2, Math.min(4, Math.round(rise / .13)));
    if (long) {
      const zc = (az0 + az1) / 2, k = Math.min((ax1 - ax0) * .3, (az1 - az0) * .5);
      courses([ax0, y, az1], [ax1, y, az1], [ax0 + k, ry, zc], [ax1 - k, ry, zc], [0, .7, .7], shade(col, 1.02), rows);
      courses([ax1, y, az0], [ax0, y, az0], [ax1 - k, ry, zc], [ax0 + k, ry, zc], [0, .7, -.7], shade(col, 1.08), rows);
      tri([ax0, y, az0], [ax0, y, az1], [ax0 + k, ry, zc], [-.7, .7, 0], shade(col, .88));
      tri([ax1, y, az1], [ax1, y, az0], [ax1 - k, ry, zc], [.7, .7, 0], shade(col, .78));
    } else {
      const xc = (ax0 + ax1) / 2, k = Math.min((az1 - az0) * .3, (ax1 - ax0) * .5);
      courses([ax1, y, az0], [ax1, y, az1], [xc, ry, az0 + k], [xc, ry, az1 - k], [.7, .7, 0], shade(col, 1.02), rows);
      courses([ax0, y, az1], [ax0, y, az0], [xc, ry, az1 - k], [xc, ry, az0 + k], [-.7, .7, 0], shade(col, 1.08), rows);
      tri([ax0, y, az0], [ax1, y, az0], [xc, ry, az0 + k], [0, .7, -.7], shade(col, .88));
      tri([ax1, y, az1], [ax0, y, az1], [xc, ry, az1 - k], [0, .7, .7], shade(col, .78));
    }
  }

  /* Round things are smooth-shaded and properly tessellated. A cone used to be
     eight flat wedges; the difference at the top of a tower is the difference
     between a hat and a hexagon. */
  function cone(cx, cz, y, r, h, seg, col) {
    const apex = [cx, y + h, cz];
    const tipN = [], l = Math.hypot(r, h) || 1;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * 6.2832;
      tipN.push([Math.cos(a) * (h / l) * .5, r / l, Math.sin(a) * (h / l) * .5]);
    }
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const p0 = [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r];
      const p1 = [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r];
      const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
      const nt = [(tipN[i][0] + tipN[i + 1][0]) / 2, tipN[i][1], (tipN[i][2] + tipN[i + 1][2]) / 2];
      triN(p0, [n0[0] * .6, .55, n0[2] * .6], p1, [n1[0] * .6, .55, n1[2] * .6], apex, nt,
           shade(col, .82 + .18 * Math.max(0, Math.sin((a0 + a1) / 2))));
    }
  }

  /* An onion dome, lathed: it swells above the drum and draws in to a point,
     which is what the real ones do and what three flat rings never did. */
  function dome(cx, cz, y, r, h, seg, col) {
    const rings = Math.max(4, Math.min(9, Math.round(h * 16)));
    const prof = [];
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const bulge = 1 + .18 * Math.sin(t * Math.PI) * (1 - t);
      prof.push([r * Math.pow(Math.cos(t * Math.PI / 2), .8) * bulge, h * t]);
    }
    prof[0][0] = r;
    const normals = prof.map((p, i) => {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)];
      const dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1;
      return [dh / l, -dr / l];
    });
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const shade0 = .9 + .1 * Math.max(0, s0);
      for (let j = 0; j < rings; j++) {
        const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
        const [nr0, ny0] = normals[j], [nr1, ny1] = normals[j + 1];
        const p00 = [cx + c0 * r0, y + y0, cz + s0 * r0], p10 = [cx + c1 * r0, y + y0, cz + s1 * r0];
        const p11 = [cx + c1 * r1, y + y1, cz + s1 * r1], p01 = [cx + c0 * r1, y + y1, cz + s0 * r1];
        const n00 = [c0 * nr0, ny0, s0 * nr0], n10 = [c1 * nr0, ny0, s1 * nr0];
        const n11 = [c1 * nr1, ny1, s1 * nr1], n01 = [c0 * nr1, ny1, s0 * nr1];
        const cA = shade(col, shade0), cB = shade(col, shade0 * .97);
        triN(p00, n00, p10, n10, p11, n11, cA);
        triN(p00, n00, p11, n11, p01, n01, cB);
      }
    }
  }

  function cylinder(cx, cz, y0, y1, r, seg, col) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p00 = [cx + c0 * r, y0, cz + s0 * r], p10 = [cx + c1 * r, y0, cz + s1 * r];
      const p11 = [cx + c1 * r, y1, cz + s1 * r], p01 = [cx + c0 * r, y1, cz + s0 * r];
      const n0 = [c0, 0, s0], n1 = [c1, 0, s1];
      const cA = shade(col, .88 + .16 * Math.max(0, s0)), cB = shade(col, .88 + .16 * Math.max(0, s1));
      triN(p00, n0, p10, n1, p11, n1, cA);
      triN(p00, n0, p11, n1, p01, n0, cB);
    }
  }

  /* ---------- shadows ---------- */
  const hull = pts => {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    for (const q of p) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
      lower.push(q);
    }
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
      upper.push(q);
    }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  };

  /* the shadow a block of height h throws on the ground: a soft outer edge and
     a darker core, both riding just above the kerb so they read on pavement too */
  function castShadow(x0, z0, x1, z1, h, col) {
    const sx = sun.dir[0] / Math.max(.25, sun.dir[1]), sz = sun.dir[2] / Math.max(.25, sun.dir[1]);
    const dx = -sx * h, dz = -sz * h;
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1],
                 [x0 + dx, z0 + dz], [x1 + dx, z0 + dz], [x1 + dx, z1 + dz], [x0 + dx, z1 + dz]];
    const poly = hull(pts);
    if (poly.length < 3) return;
    let cx = 0, cz = 0;
    for (const q of poly) { cx += q[0]; cz += q[1]; }
    cx /= poly.length; cz /= poly.length;
    const layer = (k, y, c) => {
      shadowTris += poly.length - 2;
      for (let i = 1; i < poly.length - 1; i++) {
        tri([cx + (poly[0][0] - cx) * k, y, cz + (poly[0][1] - cz) * k],
            [cx + (poly[i][0] - cx) * k, y, cz + (poly[i][1] - cz) * k],
            [cx + (poly[i + 1][0] - cx) * k, y, cz + (poly[i + 1][1] - cz) * k], [0, 1, 0], c);
      }
    };
    layer(1.12, .055, mix(col, [.34, .38, .46], .35));
    layer(1, .06, shade(col, .74));
  }

  /* ---------- facade detail ---------- */
  /* a frame of four thin boxes: cornices, floor bands, window sills */
  function band(x0, z0, x1, z1, y0, y1, col, out) {
    const o = out === undefined ? .035 : out, t = .05;
    box(x0 - o, z0 - o, x1 + o, z0 + t, y0, y1, shade(col, 1.03), false);
    box(x0 - o, z1 - t, x1 + o, z1 + o, y0, y1, shade(col, .99), false);
    box(x0 - o, z0 + t, x0 + t, z1 - t, y0, y1, shade(col, .96), false);
    box(x1 - t, z0 + t, x1 + o, z1 - t, y0, y1, shade(col, .96), false);
  }

  /* the front door, its step, and the awning a shop pulls out over it */
  function entrance(cx, z, wall, shop) {
    box(cx - .11, z - .03, cx + .11, z + .012, .11, .42, rgb('#4b3a2c'), false);
    box(cx - .13, z - .02, cx + .13, z + .02, .42, .46, shade(wall, 1.05), false);
    box(cx - .2, z - .06, cx + .2, z + .1, .02, .11, rgb('#c9c2b2'), false);
    if (shop) {
      const a = rgb(shop);
      quad([cx - .26, .56, z + .02], [cx + .26, .56, z + .02],
           [cx + .26, .42, z + .2], [cx - .26, .42, z + .2], [0, .6, .8], a);
      box(cx - .26, z + .18, cx + .26, z + .2, .4, .43, shade(a, .9), false);
    }
  }

  const WOOD = rgb('#8a6a4a'), CLOTH = [rgb('#e9e2d4'), rgb('#cfd8e2'), rgb('#e8cfc4'), rgb('#cfe0d2')];

  /* A balcony with a slab, a railing and the things people actually keep on
     one. Furniture scale is set by the sill: a chair seat is as high as the
     window sill, the table a hand above it. Only near balconies get the small
     props — at 60 metres they are sub-pixel and cost triangles for nothing. */
  function balcony(cx, z, w, y, col) {
    const near = detail >= 1;
    /* the floor is .5 units to three metres, so a metre is a sixth of a unit:
       everything below is the size of the real thing, not a doll's house */
    const M = 1 / 6;
    const D = .34;                        /* a 2 m balcony */
    const x0 = cx - w / 2, x1 = cx + w / 2, fy = y + .05, rz = z + D - .02;
    const k = Math.abs(Math.sin(cx * 12.9898 + z * 78.233 + y * 3.7)) % 1;
    const railTop = y + 1.05 * M;
    box(x0, z - .02, x1, z + D, y, fy, shade(col, 1.04), false);
    box(x0, rz - .012, x1, rz + .012, railTop - .03 * M, railTop, shade(col, .92), false);
    const posts = near ? 5 : 3;
    for (let i = 0; i < posts; i++) {
      const px = x0 + .02 + i * (w - .04) / (posts - 1);
      box(px - .011, rz - .008, px + .011, rz + .008, fy, railTop - .03 * M, shade(col, .88), false);
    }
    /* a flower box along the rail: the thing every Sofia balcony has, and the
       only prop that reads from straight above */
    box(x0 + .04, rz - .045, x1 - .04, rz + .025, railTop, railTop + .09 * M, rgb('#9a6448'), false);
    for (let i = 0; i < 5; i++) {
      const fx = x0 + .06 + i * (w - .12) / 4;
      box(fx - .012, rz - .035, fx + .012, rz + .015, railTop + .09 * M, railTop + .17 * M,
          i % 2 ? rgb('#5d8a4d') : (k > .5 ? rgb('#c4553f') : rgb('#d8a3b4')), false);
    }
    if (!near) return;
    /* three horizontal bars, the railing every Sofia block has: vertical
       balusters would hide the table, and a railing you cannot see through
       makes the furniture pointless */
    for (let i = 1; i <= 3; i++) {
      const ry = fy + (railTop - fy) * (i / 3.4);
      box(x0 + .02, rz - .005, x1 - .02, rz + .005, ry, ry + .012, shade(col, .97), false);
    }
    /* a table and two chairs, set back against the wall where the eye lands */
    const tx = cx + (w > .5 ? -w * .12 : 0), tz = z + .1;
    const th = fy + .75 * M, tw = .78 * M;
    box(tx - tw / 2, tz - tw * .34, tx + tw / 2, tz + tw * .34, th, th + .05 * M, WOOD, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      box(tx + sx * (tw * .42) - .005, tz + sz * (tw * .27) - .005, tx + sx * (tw * .42) + .005, tz + sz * (tw * .27) + .005, fy, th, shade(WOOD, .82), false);
    for (const sx of [-1, 1]) {
      const chx = tx + sx * .105, chz = tz + .04, sh = fy + .45 * M, cw = .46 * M;
      box(chx - cw / 2, chz - cw / 2, chx + cw / 2, chz + cw / 2, sh, sh + .05 * M, shade(WOOD, 1.08), false);
      box(chx - cw / 2, chz + cw / 2, chx + cw / 2, chz + cw / 2 + .012, sh + .05 * M, fy + .95 * M, shade(WOOD, .95), false);
      for (const lx of [-1, 1]) for (const lz of [-1, 1])
        box(chx + lx * (cw * .4) - .004, chz + lz * (cw * .4) - .004, chx + lx * (cw * .4) + .004, chz + lz * (cw * .4) + .004, fy, sh, shade(WOOD, .78), false);
    }
    /* a potted plant in the free corner, 1.2 m to the leaf */
    const px2 = x1 - .07, pz2 = z + .1;
    cylinder(px2, pz2, fy, fy + .4 * M, .022, 6, rgb('#a4654a'));
    box(px2 - .022, pz2 - .022, px2 + .022, pz2 + .022, fy + .4 * M, fy + 1.2 * M, rgb('#4f7a44'), false);
    box(px2 - .032, pz2 - .015, px2 + .032, pz2 + .015, fy + .55 * M, fy + .95 * M, rgb('#5d8a4d'), false);
    /* washing on a line across the front, on some balconies only */
    if (k > .45) {
      const ly = fy + 1.55 * M;
      box(x0 + .03, rz - .003, x1 - .03, rz + .003, ly, ly + .006, rgb('#8d8a84'), false);
      for (let i = 0; i < 3; i++) {
        const wx = x0 + .09 + i * (w - .18) / 3, ww = .05 - (i % 2) * .012;
        const cc = CLOTH[(Math.floor(k * 41) + i) % CLOTH.length];
        box(wx - ww / 2, rz - .004, wx + ww / 2, rz + .004, ly - .42 * M + (i % 2) * .06 * M, ly, cc, false);
      }
    }
    /* a parasol over the table, on the sunny balconies */
    if (k > .7) {
      const sy = fy + 1.9 * M;
      cylinder(tx, tz, fy, sy, .005, 5, rgb('#6f6a60'));
      cone(tx, tz, sy, .11, .07, 8, k > .85 ? rgb('#c4553f') : rgb('#5f7f9c'));
    }
  }

  function antenna(x, z, y) {
    box(x - .008, z - .008, x + .008, z + .008, y, y + .55, rgb('#6a6f72'), false);
    for (let i = 0; i < 3; i++) {
      const w = .16 - i * .04, yy = y + .38 + i * .07;
      box(x - w, z - .006, x + w, z + .006, yy, yy + .012, rgb('#7c8286'), false);
    }
  }

  function chimneyPot(x, z, y, col) {
    cylinder(x, z, y, y + .16, .045, 6, col);
  }

  /* everything that stops a block from reading as a plain box */
  function facade(b, art, x0, z0, x1, z1, h, wall, roofCol) {
    const cx = (x0 + x1) / 2, w = x1 - x0, d = z1 - z0;
    const floors = Math.max(1, Math.round(h / .5));
    if (h > .6) band(x0, z0, x1, z1, h - .07, h, shade(wall, 1.05), .045);
    if (h > 1.2) {
      for (let f = 1; f < floors; f++) {
        const y = .11 + (h - .22) * (f / floors);
        band(x0, z0, x1, z1, y - .018, y + .018, shade(wall, 1.02), .022);
      }
    }
    /* a door on the street side, with a shop awning where it makes sense */
    const shop = art.shop ? art.shop : null;
    entrance(cx, z1, wall, shop);
    /* balconies on the tall blocks and the villas */
    if (detail && art.balconies && h > 1) {
      const n = Math.min(2, Math.max(1, Math.round(w / .9)));
      for (let i = 0; i < n; i++) {
        const bx = x0 + w * ((i + .5) / n);
        balcony(bx, z1, Math.min(.6, w / n - .1), h * .52, wall);
        if (h > 1.6) balcony(bx, z1, Math.min(.6, w / n - .1), h * .8, wall);
      }
    }
    /* shutters either side of the door for the old houses */
    if (detail && art.shutters) {
      for (const sx of [-1, 1]) {
        box(cx + sx * .26 - .05, z1 - .01, cx + sx * .26 + .05, z1 + .015, .18, .46, shade(wall, .93), false);
      }
    }
    if (detail && art.roof === 'flat' && h > 1.3) {
      antenna(x0 + w * .22, z0 + d * .3, h + .12);
      if (w > 1.2) {
        /* a water tank on legs, the way every block has one */
        const tx = x1 - w * .25, tz = z0 + d * .5;
        cylinder(tx, tz, h + .18, h + .5, .13, 8, rgb('#9aa0a4'));
        cylinder(tx, tz, h + .5, h + .54, .135, 8, rgb('#7c8286'));
      }
    }
    if (detail && art.chimney && art.roof !== 'gable') {
      chimneyPot(x0 + w * .3, z0 + d * .3, h + .3, rgb('#a9776a'));
    }
  }

  /* ---------- building shapes ---------- */
  const ART = {
    oldhouse: { roof: 'gable', rise: .42, wall: '#f0e5cf', roofc: '#a8493c', chimney: true, shutters: true },
    townhouse: { roof: 'gable', rise: .5, wall: '#e9dcc4', roofc: '#8f4a3e', chimney: true, dormer: true, shutters: true },
    villa: { roof: 'hip', rise: .55, wall: '#f3e8d2', roofc: '#9d4636', balcony: true, balconies: true },
    panel: { roof: 'flat', wall: '#cfc9bd', roofc: '#8d8b86', floors: true, balconies: true },
    modern: { roof: 'flat', wall: '#dfe4e6', roofc: '#7d8489', floors: true, glassy: true, balconies: true },
    tower: { roof: 'flat', wall: '#d8dde0', roofc: '#6f767b', floors: true, tall: true },
    dorm: { roof: 'flat', wall: '#d5cec2', roofc: '#7f7c77', floors: true },
    nevsky: { roof: 'dome', wall: '#efe6d2', roofc: '#d8b34f', domes: true },
    svetasofia: { roof: 'dome', wall: '#b4644c', roofc: '#7c8a6a', domes: true },
    synagogue: { roof: 'dome', wall: '#e6dcc6', roofc: '#b9964f', domes: true },
    mosque: { roof: 'dome', wall: '#efe7d6', roofc: '#8a9a7c', domes: true, minaret: true },
    ndk: { roof: 'flat', wall: '#e4e0d6', roofc: '#9a958b', floors: true, slab: true },
    parliament: { roof: 'flat', wall: '#efe7d3', roofc: '#8d8577', columns: true },
    nationaltheatre: { roof: 'hip', rise: .4, wall: '#e8dfc9', roofc: '#7d6b58', columns: true },
    university: { roof: 'flat', wall: '#e9dfc9', roofc: '#8b7f6c', columns: true },
    palace: { roof: 'hip', rise: .5, wall: '#f0e6d1', roofc: '#8d6a52', domes: false },
    nationallibrary: { roof: 'flat', wall: '#e6ddc8', roofc: '#8f887c', columns: true },
    library: { roof: 'flat', wall: '#e6ddc8', roofc: '#8f887c', columns: true },
    theater: { roof: 'hip', rise: .35, wall: '#e8dcc4', roofc: '#7c6a58', columns: true },
    bakery: { roof: 'gable', rise: .35, wall: '#f4e7cd', roofc: '#b05a3e', shop: '#c25a3e' },
    cafe: { roof: 'gable', rise: .32, wall: '#eddfc6', roofc: '#8a5a44', shop: '#7d4a34' },
    grocery: { roof: 'gable', rise: .3, wall: '#e9e2d3', roofc: '#6f7d6a', shop: '#5d7a58' },
    kiosk: { roof: 'flat', wall: '#e7dfcd', roofc: '#7c8a6a', shop: '#8a9a6a' },
    school: { roof: 'gable', rise: .45, wall: '#e9dfc9', roofc: '#8d7f6b' },
    hospital: { roof: 'flat', wall: '#eef0ec', roofc: '#8b9096', floors: true },
    clinic: { roof: 'gable', rise: .4, wall: '#eee9dc', roofc: '#7f8a83' },
    pharmacy: { roof: 'gable', rise: .35, wall: '#eae4d5', roofc: '#6f8a72' },
    police: { roof: 'flat', wall: '#dfe2e6', roofc: '#6c7683', floors: true },
    firestation: { roof: 'flat', wall: '#e6dcd0', roofc: '#8a6a5c', floors: true },
    metro: { roof: 'flat', wall: '#dcdcd8', roofc: '#7e8286', floors: true },
    sawmill: { roof: 'gable', rise: .3, wall: '#c9b79c', roofc: '#6d6154' },
    brick: { roof: 'flat', wall: '#b96a52', roofc: '#8a5a44', chimney: true },
    brewery: { roof: 'gable', rise: .38, wall: '#d6c6a8', roofc: '#6f5f4e' },
    winery: { roof: 'gable', rise: .35, wall: '#e3d6bd', roofc: '#7a5646' },
    distillery: { roof: 'gable', rise: .4, wall: '#ded2bb', roofc: '#6f5a4a', chimney: true },
    dairy: { roof: 'gable', rise: .3, wall: '#eae3d3', roofc: '#7d8a84' },
    breadfactory: { roof: 'flat', wall: '#e5d9c4', roofc: '#8a7a66', floors: true },
    quarry: { roof: 'flat', wall: '#b9ae9c', roofc: '#8b8478' },
    farm: { roof: 'gable', rise: .28, wall: '#d8c8a8', roofc: '#7d6a52' },
    rosegarden: { roof: 'none' },
    vineyard: { roof: 'none' },
    park: { roof: 'none' },
    tree: { roof: 'none' },
    bench: { roof: 'none' },
    statue: { roof: 'none' },
    fountain: { roof: 'none' },
    mineralbath: { roof: 'flat', wall: '#e8dcc6', roofc: '#8a8071', floors: true },
    mineral: { roof: 'flat', wall: '#e0e6e4', roofc: '#8a9a96' }
  };

  /* buildings of one art are not one colour: a street of six identical creams
     reads as a texture, six creams with a shift read as six houses */
  const WALL_TINT = [[1, 1, 1], [1.03, .99, .93], [.95, 1, .97], [1.04, .97, .9], [.94, .97, 1.03], [1.02, 1, .88]];
  const tint = (c, t) => [c[0] * t[0], c[1] * t[1], c[2] * t[2]];

  const heightOf = b => {
    const base = { home: 1.15, prod: 1.25, service: 1.2, park: .25, deco: .45, landmark: 2.2 }[b.cat] || 1.1;
    const defn = BUILDINGS[b.type] || {};
    const art = ART[defn.art] || ART[b.type] || {};
    const tall = art.tall ? 1.7 : 1;
    return base * (0.82 + (b.level || 1) * 0.09) * tall;
  };

  /* A landmark from a .glb, fitted to the plot it stands on. Flat colours are
     baked per vertex by the generator, so it goes through the same shader as
     the rest of the city. */
  /* A landmark mesh is a typed array of its own: pushing eighty thousand
     vertices through the array sink cost 30 ms in the square the cathedral
     stands in, and the copy into the chunk buffer can be a memcpy instead. */
  function emitModel(b, model) {
    const d = BUILDINGS[b.type] || {};
    const w = (d.size && d.size[0]) || b.w || 1, dep = (d.size && d.size[1]) || b.h || 1;
    const s = Math.min((w - .12) / model.size[0], (dep - .12) / model.size[2]);
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    const P = model.pos.data, N = model.nrm && model.nrm.data, C = model.col && model.col.data;
    const E = model.em && model.em.data, I = model.idx && model.idx.data;
    const nrmScale = model.nrm && model.nrm.normalized ? (model.nrm.bytes === 2 ? 1 / 32767 : 1 / 255) : 1;
    const colScale = model.col && model.col.normalized ? 1 / 255 : 1;
    const emScale = model.em && model.em.normalized ? 1 / 255 : 1;
    const n = I ? I.length : model.count;
    const v = new Float32Array(n * 10);
    for (let t = 0, o = 0; t < n; t++, o += 10) {
      const i = I ? I[t] : t;
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      let nx = N ? N[i * 3] * nrmScale : 0, ny = N ? N[i * 3 + 1] * nrmScale : 1, nz = N ? N[i * 3 + 2] * nrmScale : 0;
      const l = Math.hypot(nx, ny, nz) || 1;
      v[o] = cx + (x - model.centre[0]) * s; v[o + 1] = y * s; v[o + 2] = cz + (z - model.centre[1]) * s;
      v[o + 3] = nx / l; v[o + 4] = ny / l; v[o + 5] = nz / l;
      v[o + 6] = C ? C[i * 3] * colScale : .9;
      v[o + 7] = C ? C[i * 3 + 1] * colScale : .88;
      v[o + 8] = C ? C[i * 3 + 2] * colScale : .82;
      v[o + 9] = E ? E[i] * emScale : 0;
    }
    return v;
  }

  /* One building into `out`. Kept apart from build() so its vertices can be
     cached: a placed house must not cost a redraw of every other house. */


  /* how far along a plot under construction is, from the turn it was placed */
  const progressOf = b => {
    const t = (game && game.turn) || 0;
    const from = b.builtTurn === undefined ? t : b.builtTurn;
    const span = Math.max(1, (b.buildEnd || from + 1) - from);
    return Math.max(0, Math.min(1, (t - from) / span));
  };

  /* a plot under construction: earth, a rising shell, scaffold and materials.
     It is what the 2D board draws, so the two views agree while you wait. */
  function emitSite(b) {
    const x0 = b.x + .09, z0 = b.y + .09, x1 = b.x + b.w - .09, z1 = b.y + b.h - .09;
    const h = Math.max(.6, heightOf(b)), p = progressOf(b);
    const earth = rgb('#b3a486'), shell = rgb('#d9d0c0'), timber = rgb('#c2a469');
    quad([x0, .015, z0], [x1, .015, z0], [x1, .015, z1], [x0, .015, z1], [0, 1, 0], earth);
    const up = Math.max(.1, h * p);
    box(x0 + .04, z0 + .04, x1 - .04, z1 - .04, 0, up, shell, false);
    for (const sx of [0, 1]) for (const sz of [0, 1]) {
      const px = sx ? x1 - .03 : x0 + .03, pz = sz ? z1 - .03 : z0 + .03;
      box(px - .022, pz - .022, px + .022, pz + .022, 0, h * 1.04, timber, false);
    }
    for (const f of [.34, .68]) {
      const y = h * f;
      box(x0 + .03, z0 + .015, x1 - .03, z0 + .045, y, y + .03, timber, false);
      box(x0 + .03, z1 - .045, x1 - .03, z1 - .015, y, y + .03, timber, false);
    }
    /* a sand heap and a stack of blocks by the gate */
    cone(x0 + .18, z1 - .16, .02, .11, .16, 10, rgb('#d6c69c'));
    stack(x1 - .2, z1 - .18, .24, .18, .16, rgb('#c8bda8'));
  }

  /* ---------- the plots that are not buildings ----------
     A garden is not a green rectangle with three trees on it: a rose garden is
     beds and a pergola, a vineyard is rows on posts, a playground is sand and a
     slide. Each one is drawn from the plot, so the same art works at 1x1 and
     at 3x3. */
  function groundProps(kind, b, x0, z0, x1, z1) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const near = detail <= 1;
    const lawn = rgb('#7f9f5e'), gravel = rgb('#c2b79f'), water = rgb('#6f97b5');
    const edge = Math.min(w, d) * .12;

    const lawnQuad = (col) => quad([x0, .015, z0], [x1, .015, z0], [x1, .015, z1], [x0, .015, z1], [0, 1, 0], col);

    if (kind === 'rosegarden' || kind === 'rosealley' || kind === 'borisovagarden' || kind === 'garden' || kind === 'flowerbed') {
      lawnQuad(shade(lawn, 1.04));
      /* a gravel walk down the middle, beds either side of it */
      quad([x0, .025, cz - .11], [x1, .025, cz - .11], [x1, .025, cz + .11], [x0, .025, cz + .11], [0, 1, 0], gravel);
      const rows = w > 1.3 ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const zz = z0 + .1 + (r + .5) * ((d - .2) / rows);
        if (Math.abs(zz - cz) < .16) continue;
        const hue = rgb([PROP.rose, PROP.rose2, '#e8c96a', '#e8e2d6'][r % 4]);
        bed(x0 + .1, zz - .075, x1 - .1, zz + .075, hue);
      }
      /* a hedge along the back, a pergola over the walk when there is room */
      box(x0, z0, x1, z0 + .07, .02, .34, rgb(PROP.leaf), false);
      if (near && w > 1.15 && d > 1.15) {
        pergola(cx, z0 + d * .22, Math.min(w * .5, 1.1), Math.min(d * .22, .5), rgb(PROP.rose2));
      }
      tree(x0 + .22, z1 - .22, .75);
      if (w > 1.5) tree(x1 - .22, z1 - .22, .68);
      return;
    }
    if (kind === 'vineyard') {
      lawnQuad(shade(lawn, .96));
      const rows = Math.max(2, Math.round(d / .34));
      for (let r = 0; r < rows; r++) {
        const zz = z0 + .12 + r * ((d - .24) / Math.max(1, rows - 1));
        for (let i = 0; i < 3; i++) box(x0 + .12 + i * ((w - .24) / 2) - .02, zz - .02, x0 + .12 + i * ((w - .24) / 2) + .02, zz + .02, .02, .42, rgb(PROP.dark), false);
        box(x0 + .1, zz - .06, x1 - .1, zz + .06, .42, .56, rgb(PROP.leaf), false);
      }
      if (near && w > 1.1) {
        box(x1 - .42, z0 + .1, x1 - .12, z0 + .36, .02, .5, rgb('#cdc4ae'), false);
        gable(x1 - .44, z0 + .08, x1 - .1, z0 + .38, .5, .18, 'z', rgb('#9a5b4a'), .02);
      }
      return;
    }
    if (kind === 'playground') {
      quad([x0 + .08, .02, z0 + .08], [x1 - .08, .02, z0 + .08], [x1 - .08, .02, z1 - .08], [x0 + .08, .02, z1 - .08], [0, 1, 0], rgb('#d8c9a4'));
      box(x0 + .16, z1 - .44, x0 + .3, z1 - .3, .02, .5, rgb('#c85a48'), false);
      quad([x0 + .3, .5, z1 - .44], [x0 + .52, .02, z1 - .3], [x0 + .52, .02, z1 - .2], [x0 + .3, .5, z1 - .22], [.6, .6, 0], rgb('#e0b45c'));
      for (const sx of [-1, 1]) box(cx + sx * .26 - .02, z1 - .2, cx + sx * .26 + .02, z1 - .16, .02, .72, rgb(PROP.steel), false);
      box(cx - .28, z1 - .2, cx + .28, z1 - .16, .7, .74, rgb('#c85a48'), false);
      return;
    }
    if (kind === 'pond') {
      lawnQuad(lawn);
      quad([x0 + .12, .03, z0 + .12], [x1 - .12, .03, z0 + .12], [x1 - .12, .03, z1 - .12], [x0 + .12, .03, z1 - .12], [0, 1, 0], water);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3, r = .22 + (i % 3) * .07;
        box(cx + Math.cos(a) * r - .05, cz + Math.sin(a) * r - .05, cx + Math.cos(a) * r + .05, cz + Math.sin(a) * r + .05, .02, .09, rgb('#9a9689'), false);
      }
      return;
    }
    if (kind === 'zoo' || kind === 'stadium' || kind === 'square' || kind === 'serdica') {
      lawnQuad(shade(lawn, .98));
      /* a low stone edge and a few ruins of columns, which is what Serdica is */
      for (let i = 0; i < 4; i++) {
        const px = x0 + .2 + (i % 2) * (w - .4);
        const pz = z0 + .2 + ((i / 2) | 0) * (d - .4);
        cylinder(px, pz, .02, .38 + (i % 2) * .12, .05, 10, rgb('#d9d2c2'));
      }
      if (near && w > 1.2) box(x0 + .12, z1 - .16, x1 - .12, z1 - .08, .02, .22, rgb('#c9c2b2'), false);
      return;
    }
    /* everything else keeps a lawn and a tree or two */
    lawnQuad(lawn);
    const n = w > 1.4 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      tree(x0 + .3 + ((k * 1.7) % Math.max(.2, w - .6)), z0 + .3 + ((k * 2.3) % Math.max(.2, d - .6)), .9 + (k % 2) * .25);
    }
  }

  /* ---------- props ----------
     Two boxes with the same roof are the same building at a glance, which is
     why a sawmill read as a rose garden. Every art gets a prop that says what
     happens inside it: logs and a chimney for the mill, beds and a pergola for
     the roses, a pit and blocks for the quarry. They are sized from the plot,
     so they fit a 1x1 kiosk and a 3x3 works the same way. */
  const PROP = {
    wood: '#8a6a44', dark: '#63482f', copper: '#b06a3c', steel: '#8d979c',
    stone: '#b3ada0', brick: '#a4644c', canvas: '#ded3bb', soil: '#7a5f42',
    rose: '#c8495c', rose2: '#e07a92', leaf: '#5f8046', leaf2: '#789a55',
    gold: '#d8b34f', white: '#efe9dc'
  };

  /* a bar lying along x or z: logs, planks, rails, barrels on their side */
  function barX(x0, x1, z, y, r, seg, col) {
    const n = seg || 8, cx0 = x0, cx1 = x1;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const y0 = y + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r;
      const y1 = y + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
      triN([cx0, y0, z0], [0, Math.cos(a0), Math.sin(a0)], [cx1, y0, z0], [0, Math.cos(a0), Math.sin(a0)],
           [cx1, y1, z1], [0, Math.cos(a1), Math.sin(a1)], col);
      triN([cx0, y0, z0], [0, Math.cos(a0), Math.sin(a0)], [cx1, y1, z1], [0, Math.cos(a1), Math.sin(a1)],
           [cx0, y1, z1], [0, Math.cos(a1), Math.sin(a1)], col);
    }
    for (const x of [x0, x1]) {
      const sx = x === x0 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        triN([x, y, z], [sx, 0, 0],
             [x, y + Math.cos(a0) * r, z + Math.sin(a0) * r], [sx, 0, 0],
             [x, y + Math.cos(a1) * r, z + Math.sin(a1) * r], [sx, 0, 0], shade(col, .9));
      }
    }
  }
  function barZ(x, z0, z1, y, r, seg, col) {
    const n = seg || 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const y0 = y + Math.cos(a0) * r, x0 = x + Math.sin(a0) * r;
      const y1 = y + Math.cos(a1) * r, x1 = x + Math.sin(a1) * r;
      triN([x0, y0, z0], [Math.sin(a0), Math.cos(a0), 0], [x0, y0, z1], [Math.sin(a0), Math.cos(a0), 0],
           [x1, y1, z1], [Math.sin(a1), Math.cos(a1), 0], col);
      triN([x0, y0, z0], [Math.sin(a0), Math.cos(a0), 0], [x1, y1, z1], [Math.sin(a1), Math.cos(a1), 0],
           [x1, y1, z0], [Math.sin(a1), Math.cos(a1), 0], col);
    }
  }

  /* a stack of logs, the way a mill keeps them: lying across the yard */
  function logPile(cx, cz, w, d, rows) {
    const col = rgb(PROP.wood), dark = rgb(PROP.dark);
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.round(d / .15) - (r % 2));
      for (let i = 0; i < n; i++) {
        const z = cz - d / 2 + .07 + i * .15 + (r % 2) * .07;
        barX(cx - w / 2, cx + w / 2, z, .075 + r * .14, .07, 6, i % 3 ? col : dark);
      }
    }
  }

  /* a plank or brick stack: three courses, shrinking */
  function stack(cx, cz, w, d, h, col) {
    let ww = w, dd = d;
    for (let i = 0; i < 3; i++) {
      box(cx - ww / 2, cz - dd / 2, cx + ww / 2, cz + dd / 2, i * h / 3, (i + 1) * h / 3, shade(col, 1 - i * .03));
      ww *= .86; dd *= .86;
    }
  }

  /* the works chimney, with a soot cap */
  function worksChimney(x, z, y, tall, col) {
    const r = .075;
    cylinder(x, z, y, y + tall, r, 10, col);
    cylinder(x, z, y + tall, y + tall + .05, r * 1.35, 10, shade(col, .78));
  }

  /* a sign board over the door: the cheapest way to tell two shops apart */
  function signBoard(cx, z, y, w, col) {
    box(cx - w / 2, z + .01, cx + w / 2, z + .05, y, y + .13, shade(col, .96), false);
    box(cx - w / 2 + .03, z + .05, cx + w / 2 - .03, z + .06, y + .04, y + .09, rgb(PROP.white), false, .55);
  }

  /* a flower bed: soil, a hedge of leaves and a row of blooms */
  function bed(x0, z0, x1, z1, hue) {
    box(x0, z0, x1, z1, .01, .05, rgb(PROP.soil), false);
    const n = Math.max(2, Math.round((x1 - x0) / .1));
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * ((i + .5) / n);
      box(x - .04, z0 + .03, x + .04, z1 - .03, .05, .12, rgb(PROP.leaf2), false);
      box(x - .03, z0 + .04, x + .03, z1 - .04, .12, .16, hue, false);
    }
  }

  /* an arch of roses over a path */
  function pergola(cx, cz, w, d, col) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(cx + sx * w / 2 - .03, cz + sz * d / 2 - .03, cx + sx * w / 2 + .03, cz + sz * d / 2 + .03,
          .02, 1.05, rgb(PROP.wood), false);
    }
    for (const sz of [-1, 1]) box(cx - w / 2, cz + sz * d / 2 - .04, cx + w / 2, cz + sz * d / 2 + .04, 1.02, 1.1, rgb(PROP.wood), false);
    for (let i = 0; i < 4; i++) {
      const z = cz - d / 2 + d * (i / 3);
      box(cx - w / 2, z - .02, cx + w / 2, z + .02, 1.1, 1.15, rgb(PROP.leaf), false);
    }
    box(cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2 + .06, 1.05, 1.2, col, false);
    box(cx - w / 2, cz + d / 2 - .06, cx + w / 2, cz + d / 2, 1.05, 1.2, col, false);
  }

  /* which arts pull the building back and keep a working yard in front */
  const YARD = {
    sawmill: 1, quarry: 1, farm: 1, brewery: 1, winery: 1, distillery: 1, rakia: 1,
    brick: 1, halite: 1, market: 1, womensmarket: 1, metro: 1, school: 1
  };

  /* the thing that makes a building read at a glance */
  function props(kind, x0, x1, yz0, yz1, bz, h, wall, roofCol) {
    const w = x1 - x0, d = Math.max(.14, yz1 - yz0), cx = (x0 + x1) / 2, cz = (yz0 + yz1) / 2;
    const near = detail <= 1;
    switch (kind) {
      case 'sawmill': {
        logPile(x0 + w * .27, cz, Math.min(w * .44, .95), d * .78, near ? 3 : 1);
        stack(x1 - w * .17, cz, Math.min(w * .24, .4), d * .58, .24, rgb(PROP.wood));
        worksChimney(x1 - .09, yz0 + .1, 0, h + .5, rgb(PROP.brick));
        if (near) {
          /* the blade over a bench, open to the street */
          box(x0 + .05, yz0 + .02, x0 + .34, yz0 + .12, .02, .38, shade(wall, .92), false);
          cylinder(x0 + .2, yz0 + .07, .38, .46, .1, 12, rgb(PROP.steel));
        }
        break;
      }
      case 'quarry': {
        const pit = rgb(PROP.stone);
        quad([x0 + .1, .03, yz0 + .03], [x1 - .1, .03, yz0 + .03],
             [x1 - .16, -.12, yz1 - .03], [x0 + .16, -.12, yz1 - .03], [0, 1, 0], shade(pit, .68));
        for (let i = 0; i < 3; i++) {
          const bx = x0 + .18 + (i % 2) * .34, bz = cz + ((i / 2) | 0) * .16;
          box(bx - .1, bz - .07, bx + .1, bz + .07, .02, .15, shade(pit, 1.02 + i * .02), false);
        }
        box(x1 - .22, yz0 + .04, x1 - .06, yz1 - .04, .02, .42, rgb(PROP.steel), false);
        break;
      }
      case 'farm': {
        const crop = rgb('#a8b45c');
        for (let i = 0; i < 3; i++) {
          const z = yz0 + .02 + i * (d - .04) / 3;
          box(x0 + .06, z, x1 - w * .3, z + Math.max(.06, d / 3 - .04), .02, .18, shade(crop, 1 - i * .05), false);
        }
        if (near) {
          cylinder(x1 - w * .14, cz, .02, h * .78, .14, 12, rgb(PROP.white));
          dome(x1 - w * .14, cz, h * .78, .14, .16, 12, shade(rgb(PROP.steel), 1.1));
        }
        break;
      }
      case 'brewery': case 'winery': case 'distillery': case 'rakia': {
        for (let i = 0; i < 2; i++) {
          const bx = x0 + .16 + i * .26;
          cylinder(bx, cz, .02, .34, .12, 12, rgb(PROP.copper));
          cone(bx, cz, .34, .13, .13, 12, shade(rgb(PROP.copper), 1.14));
        }
        if (near) for (let i = 0; i < 3; i++) {
          barX(x1 - .34, x1 - .12, cz - d * .22 + i * d * .22, .1, .075, 8, rgb(PROP.dark));
        }
        worksChimney(x1 - .07, yz0 + .08, 0, h + .35, rgb(PROP.brick));
        break;
      }
      case 'brick': {
        stack(x0 + .2, cz, .3, d * .6, .28, rgb(PROP.brick));
        stack(x0 + .5, cz + .04, .22, d * .45, .2, shade(rgb(PROP.brick), .9));
        worksChimney(x1 - .08, yz0 + .08, 0, h + .7, rgb(PROP.brick));
        break;
      }
      case 'halite': {
        for (let i = 0; i < 2; i++) cone(x0 + .2 + i * .3, cz, .02, .18, .28 - i * .06, 12, rgb('#e8e6df'));
        break;
      }
      case 'school': {
        box(x1 - .1, yz0 + .04, x1 - .04, yz0 + .1, 0, h + .8, rgb(PROP.steel), false);
        quad([x1 - .04, h + .8, yz0 + .07], [x1 + .3, h + .8, yz0 + .07],
             [x1 + .3, h + .58, yz0 + .07], [x1 - .04, h + .58, yz0 + .07], [0, 0, -1], rgb('#c8d8e8'), .25);
        break;
      }
      case 'metro': {
        box(x0 + .06, yz0 + .02, x1 - .06, yz1 - .02, .02, .05, rgb('#c9c2b2'), false);
        for (const sx of [.18, .82]) box(x0 + w * sx - .02, yz0 + .04, x0 + w * sx + .02, yz0 + .08, .05, .46, rgb(PROP.steel), false);
        box(x0 + .1, yz0 + .04, x1 - .1, yz0 + .12, .46, .52, rgb('#c8493f'), false, .3);
        break;
      }
      case 'market': case 'womensmarket': {
        const n = w > 1.6 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const sx = x0 + w * ((i + .5) / n), sw = Math.min(w / n - .08, .42);
          box(sx - sw / 2, cz - d * .3, sx + sw / 2, cz + d * .3, .02, .28, rgb(PROP.canvas), false);
          for (let k = 0; k < 4; k++) {
            box(sx - sw / 2 + k * sw / 4, cz + d * .3 - .02, sx - sw / 2 + (k + 1) * sw / 4, cz + d * .3 + .02,
                .28, .4, rgb(k % 2 ? '#c8493f' : PROP.white), false);
          }
        }
        break;
      }
      case 'hospital': case 'clinic': {
        const red = rgb('#c8493f');
        box(cx - .04, bz - .2, cx + .04, bz + .2, h + .14, h + .2, red, false, .3);
        box(cx - .2, bz - .04, cx + .2, bz + .04, h + .14, h + .2, red, false, .3);
        break;
      }
      case 'police': {
        box(cx - .07, bz - .07, cx + .07, bz + .07, h + .14, h + .26, rgb('#3a6fd8'), false, .8);
        break;
      }
      case 'firestation': {
        for (let i = 0; i < 2; i++) {
          const gx = x0 + w * (.22 + i * .38);
          quad([gx - .16, .02, yz0 + .005], [gx + .16, .02, yz0 + .005],
               [gx + .16, h * .62, yz0 + .005], [gx - .16, h * .62, yz0 + .005], [0, 0, -1], rgb('#5b5f63'), false);
        }
        break;
      }
      case 'pharmacy': {
        const g = rgb('#4f9d6a');
        box(cx - .035, yz0 + .01, cx + .035, yz0 + .05, .5, .78, g, false, .5);
        box(cx - .12, yz0 + .025, cx + .12, yz0 + .04, .62, .66, g, false, .5);
        break;
      }
      case 'bakery': case 'cafe': case 'grocery': case 'kiosk': {
        if (near) signBoard(cx, yz0, .74, Math.min(w * .5, .42), rgb((ART[kind] && ART[kind].shop) || '#b06a3c'));
        break;
      }
      case 'watertower': {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          box(cx + sx * .2 - .025, bz + sz * .18 - .025, cx + sx * .2 + .025, bz + sz * .18 + .025, h, h + .7, rgb(PROP.steel), false);
        }
        cylinder(cx, bz, h + .7, h + 1.25, .3, 14, rgb('#9aa4a8'));
        cone(cx, bz, h + 1.25, .32, .2, 14, rgb('#7d878b'));
        break;
      }
      default: {
        /* every other building still gets one mark of its own */
        if (near && h > .8) signBoard(cx, yz0, h * .72, Math.min(w * .45, .36), shade(rgb(art_colour(kind)), .95));
        break;
      }
    }
  }

  /* a stable colour per art, for the sign board */
  const ART_HUE = {
    bakery: '#c25a3e', cafe: '#7d4a34', grocery: '#5d7a58', kiosk: '#8a9a6a', pharmacy: '#4f9d6a',
    clinic: '#6f8a83', hospital: '#c8493f', police: '#3a6fd8', school: '#8d7f6b', metro: '#c8493f',
    library: '#8f887c', theater: '#7c6a58', firestation: '#a4503c', dairy: '#7d8a84',
    breadfactory: '#a4793e', brewery: '#b06a3c', winery: '#7a5646', distillery: '#8a6a44'
  };
  const art_colour = k => ART_HUE[k] || '#9a8f7c';

  function emitBuilding(b, roadAt, paved) {
    const defn = BUILDINGS[b.type] || {};
    const art = ART[defn.art] || ART[b.type] || {};
    const kind = defn.art || b.type;
    const pal = PALETTE[b.cat] || PALETTE.home;
    const v = ((b.id || 0) * 37) % 11;
    const wall = tint(shade(rgb(art.wall || '#e8dfc9'), .95 + v * .012), WALL_TINT[v % WALL_TINT.length]);
    const roofCol = tint(shade(rgb(art.roofc || '#8b6b52'), .95 + ((v * 7) % 5) * .02),
                         WALL_TINT[(v * 3 + 1) % WALL_TINT.length]);
    const x0 = b.x + .07, z0 = b.y + .07, x1 = b.x + b.w - .07;
    const zEnd = b.y + b.h - .07;
    /* a works needs a yard: the building pulls back from the street and the
       strip in front is where the logs, the silo or the stalls go. Without it
       the prop sits inside the walls and the plot still reads as a plain box */
    const yard = YARD[kind] ? Math.min(.55, (zEnd - z0) * .34) : 0;
    const z1 = zEnd - yard;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const h = heightOf(b);

    /* a landmark with a real model is drawn from its own buffer, in buildCity */
    if (MODELS[b.type]) return;
    if (b.state === 'build') { emitSite(b); return; }

    if (art.roof === 'none') {
      /* gardens, benches, statues: what the 2D sprite shows, roughly */
      if (b.type === 'tree' || kind === 'tree') { tree(cx, cz, 1.15); return; }
      if (kind === 'lamp') {
        cylinder(cx, cz, .11, 1.5, .035, 10, rgb('#4a4f52'));
        box(cx - .07, cz - .07, cx + .07, cz + .07, 1.5, 1.62, rgb('#e8e2c8'), false, .8);
        /* the pool the lamp throws: emissive, so it only appears after dark,
           and in steps, because a single square reads as a bright tile */
        const warm = [1, .84, .56];
        const base = paved ? (paved(b.x, b.y) ? .118 : .022) : .022;
        for (let i = 0; i < 6; i++) {
          const r = .16 + i * .17, f = base + i * .0012;
          quad([cx - r, f, cz - r], [cx + r, f, cz - r], [cx + r, f, cz + r], [cx - r, f, cz + r],
               [0, 1, 0], warm, .30 * Math.pow(.62, i));
        }
        return;
      }
      if (kind === 'bench') {
        if (!detail) { box(cx - .26, cz - .1, cx + .26, cz + .1, .14, .2, rgb('#8a6a4a'), false); return; }
        box(cx - .26, cz - .1, cx + .26, cz + .1, .14, .2, rgb('#8a6a4a'), false);
        box(cx - .26, cz - .12, cx + .26, cz - .08, .2, .34, rgb('#7d5f42'), false);
        return;
      }
      if (kind === 'tramstop') {
        box(cx - .42, cz - .16, cx + .42, cz + .16, 1.25, 1.33, rgb('#6d7f86'), false);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          cylinder(cx + sx * .38, cz + sz * .12, .11, 1.25, .022, 4, rgb('#5a6468'));
        }
        return;
      }
      if (b.cat === 'park' || kind === 'park' || kind === 'rosegarden' || kind === 'vineyard' ||
          kind === 'playground' || kind === 'pond' || kind === 'square' || kind === 'serdica' ||
          kind === 'zoo' || kind === 'stadium' || kind === 'garden' || kind === 'flowerbed' ||
          kind === 'borisovagarden' || kind === 'rosealley' || kind === 'vitoshapark') {
        groundProps(kind === 'vitoshapark' ? 'park' : kind, b, x0, z0, x1, z1);
      } else if (b.art === 'statue' || defn.art === 'statue') {
        box(cx - .16, cz - .16, cx + .16, cz + .16, 0, .3, rgb('#b9b3a6'), false);
        box(cx - .07, cz - .07, cx + .07, cz + .07, .3, .62, rgb('#6d7a6a'), false);
      } else if (b.art === 'fountain' || defn.art === 'fountain' || b.art === 'mineralfountain') {
        box(cx - .3, cz - .3, cx + .3, cz + .3, 0, .18, rgb('#cfc9bb'), false);
        quad([cx - .24, .19, cz - .24], [cx + .24, .19, cz - .24], [cx + .24, .19, cz + .24], [cx - .24, .19, cz + .24], [0, 1, 0], rgb('#6f97b5'));
      } else {
        box(cx - .3, cz - .2, cx + .3, cz + .2, 0, Math.max(.16, h * .4), pal.wall, false);
      }
      return;
    }

    const gx = Math.floor(cx), gy = Math.floor(cz);
    const floorCol = roadAt(gx, gy) ? GROUND.road : (paved(gx, gy) ? GROUND.kerb : GROUND.grass);
    if (!shadowOK) castShadow(x0, z0, x1, z1, h, shade(floorCol, .62));

    box(x0, z0, x1, z1, 0, h, wall, true);
    facade(b, art, x0, z0, x1, z1, h, wall, roofCol);

    if (art.roof === 'gable') {
      const rise = art.rise || .4;
      gable(x0, z0, x1, z1, h, rise, (x1 - x0) >= (z1 - z0) ? 'x' : 'z', roofCol);
      if (detail && art.chimney) {
        const chx = x0 + (x1 - x0) * .72, chz = z0 + (z1 - z0) * .28;
        box(chx - .09, chz - .09, chx + .09, chz + .09, h, h + rise + .35, rgb('#a9776a'));
      }
      if (detail && art.dormer) {
        const dx = cx, dz = z0 + (z1 - z0) * .22;
        box(dx - .16, dz - .16, dx + .16, dz + .16, h + .1, h + rise * .85, shade(wall, 1.02));
        gable(dx - .16, dz - .16, dx + .16, dz + .16, h + rise * .85, .2, 'x', roofCol, .02);
      }
    } else if (art.roof === 'hip') {
      hip(x0, z0, x1, z1, h, art.rise || .45, roofCol);
      if (detail && art.balcony) {
        box(x0 + .1, z0 - .12, x0 + .55, z0 + .02, h * .55, h * .55 + .06, shade(wall, 1.04));
      }
    } else if (art.roof === 'dome') {
      const r = Math.min(x1 - x0, z1 - z0) * .34;
      quad([x0, h + .02, z0], [x1, h + .02, z0], [x1, h + .02, z1], [x0, h + .02, z1], [0, 1, 0], shade(roofCol, .82));
      const drum = art.domes ? r * .5 : 0;
      if (drum) cylinder(cx, cz, h, h + drum, r * .78, 20, shade(wall, 1.03));
      dome(cx, cz, h + drum, r, r * .95, 22, roofCol);
      if (detail && art.domes) {
        /* the gold cross above the altar */
        const top = h + drum + r * .95;
        box(cx - .015, cz - .015, cx + .015, cz + .015, top, top + .38, rgb('#e6c86a'), false, .35);
        box(cx - .1, cz - .012, cx + .1, cz + .012, top + .26, top + .29, rgb('#e6c86a'), false, .35);
        const dr = r * .42;
        for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const px = cx + ox * (x1 - x0) * .3, pz = cz + oz * (z1 - z0) * .3;
          cylinder(px, pz, h, h + .34, dr * .46, 14, shade(wall, .97));
          dome(px, pz, h + .34, dr * .5, dr * .85, 16, roofCol);
        }
      }
      if (art.minaret) {
        const mx = x1 - .3, mz = z0 + .3;
        cylinder(mx, mz, 0, h + 1.1, .11, 14, shade(wall, 1.02));
        cone(mx, mz, h + 1.1, .14, .45, 14, roofCol);
      }
    } else {
      /* flat roof: a dark deck inside a light parapet, plus a lift box */
      const par = .13;
      quad([x0, h + .02, z0], [x1, h + .02, z0], [x1, h + .02, z1], [x0, h + .02, z1], [0, 1, 0], shade(roofCol, .92));
      const t = .07;
      box(x0 - .02, z0 - .02, x1 + .02, z0 + t, h, h + par, shade(wall, .99), false);
      box(x0 - .02, z1 - t, x1 + .02, z1 + .02, h, h + par, shade(wall, .99), false);
      box(x0 - .02, z0 + t, x0 + t, z1 - t, h, h + par, shade(wall, .96), false);
      box(x1 - t, z0 + t, x1 + .02, z1 - t, h, h + par, shade(wall, .96), false);
      if (art.floors) box(cx - .22, cz - .18, cx + .22, cz + .18, h, h + .42, shade(roofCol, 1.05), false);
      if (art.slab) box(cx - .5, cz - .25, cx + .5, cz + .25, h + par, h + .7, shade(wall, 1.03), false);
      if (detail && art.columns) {
        for (let i = 0; i < 4; i++) {
          const px = x0 + .18 + i * ((x1 - x0 - .36) / 3);
          cylinder(px, z0 + .1, .11, h * .85, .055, 12, shade(wall, 1.06));
        }
      }
      if (detail && art.glassy) {
        for (let f = 0; f < Math.min(4, Math.round(h / .5)); f++) {
          const yy = .3 + f * .5;
          quad([x0 - .012, yy, z0 + .05], [x0 - .012, yy, z1 - .05], [x0 - .012, yy + .3, z1 - .05], [x0 - .012, yy + .3, z0 + .05], [-1, 0, 0], GLASS, 1);
        }
      }
    }
    props(kind, x0, x1, z1, zEnd, cz, h, wall, roofCol);
  }

  /* ---------- the city, in chunks ----------
     The static mesh is cut into 24-tile squares, each with its own buffer.
     Placing a house rebuilds and re-uploads the one square it stands in and
     leaves every other square sitting on the GPU, so a district costs what a
     district costs instead of what the whole map costs. */
  const CHUNK = 24;
  /* detail level: 1 near the camera, 0 for a square far enough that a chimney
     pot and a balcony rail are a pixel wide. Set per square while it builds. */
  const LOD_FAR = 46;
  let detail = 1;
  const chunks = new Map();
  let farChunk = null, totalV = 0, lastBuild = { chunks: 0, ms: 0, verts: 0 };
  /* bumped when the landmark meshes arrive, so every square rebuilds once */
  let meshRev = 0;

  const chunkKey = (x, z) => ((z / CHUNK) | 0) * 16 + ((x / CHUNK) | 0);
  /* the level a square wants, with a band between the two thresholds so a
     camera hovering on the line does not rebuild the same square forever */
  const lodWanted = (c, tx, tz) => {
    const d = Math.hypot((c.k % 16) * CHUNK + CHUNK / 2 - tx, (((c.k / 16) | 0) * CHUNK) + CHUNK / 2 - tz);
    return c.lod === 0 ? (d > LOD_FAR * .82 ? 0 : 1) : (d > LOD_FAR ? 0 : 1);
  };

  const typeIds = new Map(), stateIds = new Map();
  const typeId = t => { let v = typeIds.get(t); if (v === undefined) typeIds.set(t, v = typeIds.size + 1); return v; };
  const stateId = t => { let v = stateIds.get(t); if (v === undefined) stateIds.set(t, v = stateIds.size + 1); return v; };

  /* a square has two layers: the street (roads, kerbs, markings, the
     patchwork of fields) and the city on top of it (buildings and the trees
     between them). Roads change once in a while, buildings change all the
     time, so a placement re-uploads the building layer alone. */
  function chunkRec(k) {
    let c = chunks.get(k);
    if (!c) {
      c = {
        f: new Float32Array(0), buf: null, n: 0, sig: null,
        g: [], gf: new Float32Array(0), gbuf: null, gn: 0, gsig: null,
        cx: 0, cz: 0, r: 0
      };
      chunks.set(k, c);
    }
    return c;
  }

  /* a square's bounds, so the frame can skip what is behind the camera */
  function measure(c, v2) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, top = 0;
    for (const v of [c.g, v2 || c.v]) {
      for (let i = 0; i < v.length; i += 10) {
        const x = v[i], y = v[i + 1], z = v[i + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
        if (y > top) top = y;
      }
    }
    if (x0 > x1) { x0 = z0 = 0; x1 = z1 = 1; }
    c.cx = (x0 + x1) / 2; c.cz = (z0 + z1) / 2;
    c.r = Math.hypot(x1 - x0, z1 - z0) / 2 + top;
  }

  function uploadLayer(arr, holder, key) {
    if (!holder[key === 'g' ? 'gbuf' : 'buf']) holder[key === 'g' ? 'gbuf' : 'buf'] = gl.createBuffer();
    const b = holder[key === 'g' ? 'gbuf' : 'buf'];
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (key === 'g') { holder.gf = toGL(arr, holder.gf, gl); holder.gn = arr.length; }
    else {
      const a = arr instanceof Float32Array ? arr : Float32Array.from(arr);
      holder.f = a;
      holder.n = a.length;
      gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW);
    }
  }

  function groundTiles(x0, z0, x1, z1, roadAt, paved, blocked) {
    for (let y = z0; y < z1; y++) for (let x = x0; x < x1; x++) {
      const t = .97 + ((x * 7 + y * 13) % 5) * .012;
      /* the ground a wall stands on is never seen, and the tiles beside it are
         darkened: a two-step contact shadow is what makes a building sit on the
         earth instead of float a centimetre above it */
      const near = blocked ? (blocked(x - 1, y) ? 1 : 0) + (blocked(x + 1, y) ? 1 : 0) +
        (blocked(x, y - 1) ? 1 : 0) + (blocked(x, y + 1) ? 1 : 0) : 0;
      if (blocked && blocked(x, y)) continue;
      if (roadAt(x, y)) {
        /* a negative emissive is not light: it is how a surface tells the
           shader it sheds snow. Roads are ploughed and salted, so they keep
           their colour while the verges go white. */
        quad([x, .012, y], [x, .012, y + 1], [x + 1, .012, y + 1], [x + 1, .012, y], [0, 1, 0],
          shade(GROUND.road, t * (1 - near * .07)), -.72);
        continue;
      }
      if (paved(x, y)) {
        /* a raised kerb, with its own little wall facing the road */
        const h = .11, c = shade(GROUND.kerb, t * (1 - near * .07));
        quad([x, h, y], [x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [0, 1, 0], c, -.4);
        if (roadAt(x, y - 1)) quad([x, 0, y], [x + 1, 0, y], [x + 1, h, y], [x, h, y], [0, 0, -1], shade(c, .78));
        if (roadAt(x, y + 1)) quad([x + 1, 0, y + 1], [x, 0, y + 1], [x, h, y + 1], [x + 1, h, y + 1], [0, 0, 1], shade(c, .78));
        if (roadAt(x - 1, y)) quad([x, 0, y + 1], [x, 0, y], [x, h, y], [x, h, y + 1], [-1, 0, 0], shade(c, .74));
        if (roadAt(x + 1, y)) quad([x + 1, 0, y], [x + 1, 0, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [1, 0, 0], shade(c, .74));
      }
      if (!near) continue;
      /* the penumbra along a wall, in two steps, on grass or on paving */
      const base = paved(x, y) ? .11 : .008;
      const dirt = paved(x, y) ? GROUND.kerb : GROUND.grass;
      const w1 = .26, c1 = shade(mix(dirt, [.26, .24, .19], .30), t * (1 - near * .045));
      const c2 = shade(mix(dirt, [.22, .21, .17], .42), t);
      if (blocked(x - 1, y)) {
        quad([x, base + .002, y], [x + w1, base + .002, y], [x + w1, base + .002, y + 1], [x, base + .002, y + 1], [0, 1, 0], c1);
        quad([x, base + .004, y], [x + .09, base + .004, y], [x + .09, base + .004, y + 1], [x, base + .004, y + 1], [0, 1, 0], c2);
      }
      if (blocked(x + 1, y)) {
        quad([x + 1 - w1, base + .002, y], [x + 1, base + .002, y], [x + 1, base + .002, y + 1], [x + 1 - w1, base + .002, y + 1], [0, 1, 0], c1);
        quad([x + 1 - .09, base + .004, y], [x + 1, base + .004, y], [x + 1, base + .004, y + 1], [x + 1 - .09, base + .004, y + 1], [0, 1, 0], c2);
      }
      if (blocked(x, y - 1)) {
        quad([x, base + .002, y], [x + 1, base + .002, y], [x + 1, base + .002, y + w1], [x, base + .002, y + w1], [0, 1, 0], c1);
        quad([x, base + .004, y], [x + 1, base + .004, y], [x + 1, base + .004, y + .09], [x, base + .004, y + .09], [0, 1, 0], c2);
      }
      if (blocked(x, y + 1)) {
        quad([x, base + .002, y + 1 - w1], [x + 1, base + .002, y + 1 - w1], [x + 1, base + .002, y + 1], [x, base + .002, y + 1], [0, 1, 0], c1);
        quad([x, base + .004, y + 1 - .09], [x + 1, base + .004, y + 1 - .09], [x + 1, base + .004, y + 1], [x, base + .004, y + 1], [0, 1, 0], c2);
      }
    }
  }

  function markings(x0, z0, x1, z1, roadAt) {
    const white = rgb('#e8e6de'), railCol = GROUND.rail;
    for (let x = x0; x < x1; x++) {
      if (!roadAt(x, 47) || !roadAt(x, 48)) continue;
      if (x % 2 === 0) quad([x + .3, .02, 47.94], [x + .85, .02, 47.94], [x + .85, .02, 48.06], [x + .3, .02, 48.06], [0, 1, 0], white);
      if (x % 4 === 0) {
        quad([x, .018, TRAM_V - .2], [x + 1, .018, TRAM_V - .2], [x + 1, .018, TRAM_V - .16], [x, .018, TRAM_V - .16], [0, 1, 0], railCol);
        quad([x, .018, TRAM_V + .16], [x + 1, .018, TRAM_V + .16], [x + 1, .018, TRAM_V + .2], [x, .018, TRAM_V + .2], [0, 1, 0], railCol);
      }
    }
    for (let y = z0; y < z1; y++) {
      if (!roadAt(47, y) || !roadAt(48, y)) continue;
      if (y % 2 === 0) quad([47.94, .02, y + .3], [47.94, .02, y + .85], [48.06, .02, y + .85], [48.06, .02, y + .3], [0, 1, 0], white);
    }
    /* zebra stripes at the crossroads */
    for (const [cx, cy] of [[47, 47], [47, 48], [48, 47], [48, 48]]) {
      if (cx < x0 || cx >= x1 || cy < z0 || cy >= z1) continue;
      if (!roadAt(cx, cy)) continue;
      for (let i = 0; i < 5; i++) {
        const z = cy + .1 + i * .18;
        quad([cx + .08, .022, z], [cx + .92, .022, z], [cx + .92, .022, z + .09], [cx + .08, .022, z + .09], [0, 1, 0], white);
      }
    }
  }

  /* the empty land: a gentle patchwork so a field is not one flat green */
  function patches(x0, z0, x1, z1, roadAt, paved) {
    for (let py = Math.ceil(z0 / 8) * 8; py < z1; py += 8) for (let px = Math.ceil(x0 / 8) * 8; px < x1; px += 8) {
      let built = false;
      for (let y = py; y < py + 8 && !built; y++) for (let x = px; x < px + 8; x++) {
        if (roadAt(x, y) || paved(x, y)) { built = true; break; }
      }
      if (built) continue;
      const k = ((px * 73856093) ^ (py * 19349663)) % 5;
      const c = shade(GROUND.grass, .975 + k * .007);
      quad([px, .006, py], [px + 8, .006, py], [px + 8, .006, py + 8], [px, .006, py + 8], [0, 1, 0], c);
    }
  }

  /* trees along the pavement, cached per tile so a placement copies foliage
     instead of re-lathing it */
  function streetTrees(x0, z0, x1, z1, roadAt, paved, blocked) {
    for (let y = z0; y < z1; y++) for (let x = x0; x < x1; x++) {
      if (roadAt(x, y) || !paved(x, y)) continue;
      if ((x * 5 + y * 3) % 11 !== 0) continue;
      if (blocked && blocked(x, y)) continue;
      const key = x * 128 + y;
      let ent = treeCache.get(key);
      if (ent === undefined) {
        const keep = out;
        out = [];
        tree(x + .5, y + .5, 1.05);
        ent = out;
        out = keep;
        treeCache.set(key, ent);
      }
      treeUsed.add(key);
      if (ent.length <= 8192) out.push.apply(out, ent);
      else for (let i = 0; i < ent.length; i += 8192) out.push.apply(out, ent.slice(i, i + 8192));
    }
  }

  function buildStreet(c, k, roadAt, paved, blocked) {
    c.g.length = 0;
    out = c.g;
    const x0 = (k % 16) * CHUNK, z0 = ((k / 16) | 0) * CHUNK;
    const x1 = Math.min(GRID, x0 + CHUNK), z1 = Math.min(GRID, z0 + CHUNK);
    groundTiles(x0, z0, x1, z1, roadAt, paved, blocked);
    markings(x0, z0, x1, z1, roadAt);
    patches(x0, z0, x1, z1, roadAt, paved);
    uploadLayer(c.g, c, 'g');
    out = null;
  }

  function buildCity(c, k, roadAt, paved, list, blocked, lod) {
    const t0 = performance.now();
    detail = lod === undefined ? 1 : lod;
    let pieces = null;
    out = [];
    const x0 = (k % 16) * CHUNK, z0 = ((k / 16) | 0) * CHUNK;
    const x1 = Math.min(GRID, x0 + CHUNK), z1 = Math.min(GRID, z0 + CHUNK);
    streetTrees(x0, z0, x1, z1, roadAt, paved, blocked);
    for (const b of list) {
      const key = b.type + '|' + b.id + '|' + b.level + '|' + b.x + ',' + b.y + ',' + b.w + ',' + b.h +
        '|' + b.state + '|' + (shadowOK ? 'map' : 'hull') + '|' + detail +
        (b.state === 'build' ? '|p' + Math.round(progressOf(b) * 6) : '');
      let ent = bCache.get(key);
      if (ent === undefined) {
        if (MODELS[b.type]) {
          ent = { v: null, f32: emitModel(b, MODELS[b.type]), s: 0 };
        } else {
          const keep = out, before = shadowTris;
          out = [];
          emitBuilding(b, roadAt, paved);
          ent = { v: out, s: shadowTris - before };
          out = keep;
        }
        bCache.set(key, ent);
      }
      used.add(key);
      shadowTris += ent.s;
      if (ent.f32) (pieces || (pieces = [])).push(ent.f32);
      else {
        /* bulk copy: per-element push was a measurable slice of a placement */
        const ev = ent.v;
        if (ev.length <= 8192) out.push.apply(out, ev);
        else for (let i = 0; i < ev.length; i += 8192) out.push.apply(out, ev.slice(i, i + 8192));
      }
    }
    let total = out.length;
    if (pieces) for (const f of pieces) total += f.length;
    const buf = new Float32Array(total);
    buf.set(out, 0);
    let at = out.length;
    if (pieces) for (const f of pieces) { buf.set(f, at); at += f.length; }
    const t1 = performance.now();
    measure(c, buf);
    const t2 = performance.now();
    uploadLayer(buf, c, 'v');
    const t3 = performance.now();
    c.parts = { emit: +(t1 - t0).toFixed(2), measure: +(t2 - t1).toFixed(2), upload: +(t3 - t2).toFixed(2), verts: c.n / 10 };
    c.lod = detail;
    detail = 1;
  }

  /* the board is not the world: the far blocks and Vitosha never change, so
     they live in one buffer that is built once */
  function farScenery() {
    const c = { v: [], f: new Float32Array(0), buf: null, n: 0, sig: 'far', cx: 0, cz: 0, r: 1e9 };
    farChunk = c;
    out = c.v;
    const N = GRID, far = 300;
    quad([-far, -.02, -far], [-far, -.02, N + far], [N + far, -.02, N + far], [N + far, -.02, -far], [0, 1, 0], GROUND.grass);

    /* the city does not stop at the edge of the board: three rows of hazy
       blocks just outside it, so the horizon reads as Sofia and not as a field */
    const FAR = ['#c9c0ae', '#d6cdb9', '#bfb8a8', '#d9d2c2', '#c2b7a4', '#cfc4ae'];
    const rows = [[-4, -2.2], [-8, -2.6], [-12, -3]];
    let fi = 0;
    for (const [gap, hgt] of rows) {
      const lo = -gap, hi = N + gap;
      for (let t = lo; t <= hi; t += 4.4) {
        for (const side of [0, 1]) {
          for (const ff of [0, 1]) {
            const w = 2.2 + ((fi * 7) % 5) * .5, d = 2.2 + ((fi * 3) % 4) * .6;
            const hh = hgt * (.7 + ((fi * 13) % 9) * .12);
            const x = ff ? (side ? N + gap : -gap - w) : (side ? hi : lo);
            const z = ff ? (side ? hi : lo) : (side ? N + gap : -gap - d);
            const wall = shade(rgb(FAR[fi % FAR.length]), .93 + (fi % 5) * .015);
            box(x, z, x + w, z + d, 0, hh, wall, false);
            quad([x, hh + .01, z], [x + w, hh + .01, z], [x + w, hh + .01, z + d], [x, hh + .01, z + d],
                 [0, 1, 0], shade(wall, .78));
            fi++;
          }
        }
      }
    }

    /* Vitosha on the southern horizon: two ridges, the far one paler and
       bluer, so the mountain reads as distance and not as a row of cones */
    const base = 120;
    const ridges = [
      { z: base + 34, half: 9.5, tint: '#8fa2ad', scale: 1.5, dark: .93 },
      { z: base + 8, half: 8.2, tint: '#5d7466', scale: 1.0, dark: .88 }
    ];
    for (let li = 0; li < ridges.length; li++) {
      const R = ridges[li];
      const flat = rgb(R.tint);
      for (let i = -16; i < 40; i++) {
        const px = i * 8.6;
        const hh = (6.2 + Math.sin(i * .47 + li * 1.7) * 3.1 + Math.sin(i * .19 + 2.4 + li) * 4.4
          + ((i * 37) % 5) * .45) * R.scale;
        const pz = R.z + ((i * 53) % 7) * 1.1;
        const col = mix(flat, [0.86, 0.9, 0.95], Math.min(1, hh / (16 * R.scale)) * .55);
        quad([px - R.half, 0, pz], [px - R.half, 0, pz + 6], [px, hh, pz + 3], [px, hh, pz + 3], [-.4, .6, 0], shade(col, R.dark));
        tri([px, hh, pz + 3], [px + R.half, 0, pz + 6], [px + R.half, 0, pz], [.4, .6, 0], shade(col, R.dark + .05));
        tri([px - R.half, 0, pz], [px + R.half, 0, pz], [px, hh, pz + 3], [0, .55, -.83], col);
        if (hh > 9 * R.scale) {
          const cap = hh * .16;
          tri([px - cap * 1.5, hh - cap, pz + 2.2], [px + cap * 1.5, hh - cap, pz + 2.2], [px, hh, pz + 3],
              [0, .6, -.8], mix(col, [0.93, 0.96, 0.99], .85));
        }
      }
    }
    /* the slope the ridge sits on, so the mountain has a foot and not a cut */
    quad([-120, -.5, base - 2], [190, -.5, base - 2], [190, -.5, base + 70], [-120, -.5, base + 70], [0, 1, 0],
      shade(GROUND.grass, .87));
    uploadLayer(c.v, c, 'v');
    out = null;
  }

  function build() {
    shadowTris = 0;
    const g = game, N = GRID;
    const roadAt = (x, y) => x >= 0 && y >= 0 && x < N && y < N && g.road[g.idx(x, y)] === 1;
    const paved = (x, y) => roadAt(x - 1, y) || roadAt(x + 1, y) || roadAt(x, y - 1) || roadAt(x, y + 1);

    if (!farChunk) farScenery();

    /* which square each building stands in, and which squares it touches.
       Numbers, not strings: this runs on every placement and a tag string per
       building per tile was most of what was left of the cost. */
    const groups = new Map(), extra = new Map(), blockedAt = new Map(), blockTiles = new Set();
    const blocked = (x, y) => x >= 0 && y >= 0 && x < N && y < N && blockTiles.has(x * 128 + y);
    /* a square must also rebuild when a wall lands just across its border */
    const blockOlder = (k, tiles, n) => {
      const cx = (k % 16) * CHUNK, cz = ((k / 16) | 0) * CHUNK;
      let hh = 0;
      for (let z = Math.max(0, cz - 1); z <= Math.min(n - 1, cz + CHUNK); z++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + CHUNK); x++) {
          if (tiles.has(x * 128 + z)) hh = Math.imul(hh ^ (x * 131 + z * 7 + 1), 16777619);
        }
      }
      return hh;
    };
    for (const b of g.buildings) {
      /* a plot under construction is drawn as a site, not skipped: the 2D board
         shows the works from the moment it is placed, and a 3D view where the
         building simply is not there reads as a building in the wrong place */
      const ck = chunkKey(b.x + b.w / 2, b.y + b.h / 2);
      (groups.get(ck) || groups.set(ck, []).get(ck)).push(b);
      if (MODEL_FILES[b.type] && !MODELS[b.type]) wantModel(b.type);
      let h = 2166136261;
      h = Math.imul(h ^ (b.id | 0), 16777619);
      h = Math.imul(h ^ (b.level | 0), 16777619);
      h = Math.imul(h ^ (b.x * 131 + b.y * 7), 16777619);
      h = Math.imul(h ^ (b.w * 17 + b.h * 5), 16777619);
      h = Math.imul(h ^ typeId(b.type), 16777619);
      h = Math.imul(h ^ stateId(b.state), 16777619);
      /* only the tiles the building stands on: a halo made every house on a
         border repaint its neighbour as well */
      for (let z = b.y; z < b.y + b.h; z += 1) {
        for (let x = b.x; x < b.x + b.w; x += 1) {
          blockTiles.add(x * 128 + z);
          const k = chunkKey(Math.max(0, Math.min(N - 1, x)), Math.max(0, Math.min(N - 1, z)));
          extra.set(k, Math.imul((extra.get(k) || 2166136261) ^ h, 16777619));
          let set = blockedAt.get(k);
          if (!set) { set = new Set(); blockedAt.set(k, set); }
          set.add(x * 128 + z);
        }
      }
    }

    totalV = 0;
    let nearSquares = 0, farSquares = 0;
    const t0 = performance.now();
    let built = 0, builtParts = null;
    for (let cz = 0; cz < N; cz += CHUNK) for (let cx = 0; cx < N; cx += CHUNK) {
      const k = chunkKey(cx, cz);
      const list = groups.get(k) || [];
      /* a square is stale when a road under it moved or a building on it
         changed; the signature is what the square was built from */
      let h = 2166136261;
      for (let z = cz - 1; z <= cz + CHUNK; z++) for (let x = cx - 1; x <= cx + CHUNK; x++) {
        const v = x >= 0 && z >= 0 && x < N && z < N ? g.road[g.idx(x, z)] : 0;
        h = Math.imul(h ^ v, 16777619);
      }
      const c = chunkRec(k);
      /* the street layer carries the contact shadows, so it is stale when a
         wall appears beside it as well as when a road moves */
      const gsig = Math.imul(h ^ (extra.get(k) || 0) ^ (blockOlder(k, blockTiles, N) | 0), 16777619);
      if (c.gsig !== gsig) {
        buildStreet(c, k, roadAt, paved, blocked);
        c.gsig = gsig;
      }
      /* a square keeps its fine detail while it is near the eye and loses it
         when it is far: same city, fewer triangles where nobody can see them */
      c.k = k;
      const lod = lodWanted(c, cam.tx, cam.tz);
      const sig = Math.imul(h ^ (extra.get(k) || 0) ^ (shadowOK ? 1 : 2) ^ (meshRev * 0x9e37) ^ (lod ? 0x51 : 0x9d), 16777619);
      if (c.sig !== sig) {
        const mine = blockedAt.get(k);
        buildCity(c, k, roadAt, paved, list, mine ? ((x, y) => mine.has(x * 128 + y)) : null, lod);
        c.sig = sig;
        built++;
        builtParts = { k, n: list.length, ...c.parts };
        if (lod) nearSquares++; else farSquares++;
      } else if (c.lod === 0) farSquares++;
      else nearSquares++;
      totalV += c.n + c.gn;
    }
    lastBuild = { chunks: built, ms: +(performance.now() - t0).toFixed(2), verts: totalV / 10, parts: builtParts,
      near: nearSquares, far: farSquares };
    lastBuildMs = lastBuild.ms;
    for (const k of bCache.keys()) if (!used.has(k)) bCache.delete(k);
    used.clear();
    for (const k of treeCache.keys()) if (!treeUsed.has(k)) treeCache.delete(k);
    treeUsed.clear();
  }

  /* the squares in front of the camera, nearest first */
  function drawCity(eye) {
    const reach = cam.dist + 55;
    for (const c of chunks.values()) {
      if (!c.n && !c.gn) continue;
      if (Math.hypot(c.cx - eye[0], c.cz - eye[2]) > c.r + reach) continue;
      if (c.gn) bind(c.gbuf, c.gn);
      if (c.n) bind(c.buf, c.n);
    }
    if (farChunk && farChunk.n) bind(farChunk.buf, farChunk.n);
  }


  /* a smooth-shaded ball: the foliage on a tree, the head of a fountain */
  function sphere(cx, cy, cz, r, col) {
    const seg = 8, rings = 5;
    const at = (t, a) => {
      const s = Math.sqrt(Math.max(0, 1 - t * t)), c = Math.cos(a);
      return [[cx + c * s * r, cy + t * r, cz + Math.sin(a) * s * r], [c * s, t, Math.sin(a) * s]];
    };
    for (let i = 0; i < rings; i++) {
      const t0 = -1 + 2 * i / rings, t1 = -1 + 2 * (i + 1) / rings;
      for (let j = 0; j < seg; j++) {
        const a0 = j / seg * 6.2832, a1 = (j + 1) / seg * 6.2832;
        const [p00, n00] = at(t0, a0), [p10, n10] = at(t0, a1);
        const [p11, n11] = at(t1, a1), [p01, n01] = at(t1, a0);
        const lit = shade(col, .9 + .16 * Math.max(0, n00[2]) + .06 * t0);
        triN(p00, n00, p10, n10, p11, n11, lit);
        triN(p00, n00, p11, n11, p01, n01, lit);
      }
    }
  }

  function tree(x, z, s) {
    cylinder(x, z, .11, .62 * s, .055 * s, 8, rgb('#6f5237'));
    sphere(x, 1.02 * s, z, .40 * s, rgb('#4e7a3e'));
    sphere(x - .16 * s, .88 * s, z + .1 * s, .28 * s, rgb('#5d8a49'));
    sphere(x + .17 * s, .92 * s, z - .12 * s, .26 * s, rgb('#46703a'));
  }

  /* ---------- the street ---------- */
  /* one unit is about eight metres, so a walker is a quarter of a tile tall */
  const PED_S = .52;
  function person(p, dx, dz) {
    const x = p.x + (dx || 0), y = p.y + (dz || 0), k = PED_S;
    const shirt = rgb(p.sh), skin = rgb(p.sk), trouser = rgb(p.tr);
    const hair = rgb(p.hr || '#3a2f2b');
    const seed = Math.abs((p.ph * 1000) | 0);
    const wet = game && (game.weather === 'rain' || game.weather === 'storm');
    const step = Math.sin(p.ph) * .05 * k;
    const hw = .055 * k, aw = .02 * k;
    box(x - hw, y - .028 * k + step, x - .014 * k, y + .028 * k + step, 0, .3 * k, trouser, false);
    box(x + .014 * k, y - .028 * k - step, x + hw, y + .028 * k - step, 0, .3 * k, trouser, false);
    box(x - .058 * k, y - .05 * k, x + .058 * k, y + .05 * k, .28 * k, .7 * k, shirt, false);
    box(x - .075 * k, y - .028 * k - step * .6, x - .058 * k, y + .028 * k - step * .6, .4 * k, .7 * k, shirt, false);
    box(x + .058 * k, y - .028 * k + step * .6, x + .075 * k, y + .028 * k + step * .6, .4 * k, .7 * k, shirt, false);
    box(x - .04 * k, y - .04 * k, x + .04 * k, y + .04 * k, .7 * k, .93 * k, skin, false);
    box(x - .043 * k, y - .043 * k, x + .043 * k, y + .043 * k, .9 * k, 1 * k, hair, false);
    if (seed % 3 === 0) box(x + .05 * k, y - .03 * k, x + .075 * k, y + .03 * k, .32 * k, .6 * k, rgb('#6b5a44'), false);
    if (wet && seed % 2 === 0) {
      box(x - .008 * k, y - .008 * k, x + .008 * k, y + .008 * k, 1 * k, 1.5 * k, rgb('#5b5b60'), false);
      dome(x, y, 1.48 * k, .42 * k, .18 * k, 8, rgb(seed % 4 === 0 ? '#2f3a4a' : '#7a3a3a'));
    }
  }

  /* how far each car has driven, in radians of wheel spin. The renderer keeps
     this beside the simulation rather than in it. */
  const spinOf = new WeakMap();
  function wheelAngle(c) {
    let s = spinOf.get(c);
    if (!s) { s = { p: c.p, a: 0 }; spinOf.set(c, s); }
    let d = c.p - s.p;
    if (d > .5) d -= 1;
    if (d < -.5) d += 1;
    s.a = (s.a + Math.abs(d) * (CAR_HI - CAR_LO) / .085) % (Math.PI * 2);
    s.p = c.p;
    return s.a;
  }

  function car(c) {
    const col = rgb(c.col), h = c.axis === 'h';
    const px = h ? lerp(CAR_LO, CAR_HI, c.p) : (c.dir > 0 ? 47.72 : 48.28);
    const pz = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, c.p);
    const L = h ? .27 : .13, W = h ? .13 : .27;
    const glass = rgb('#1d2833'), wheel = rgb('#232326'), chrome = rgb('#b9bec2');
    box(px - L, pz - W, px + L, pz + W, .05, .21, col, false);
    box(px - L * .58, pz - W * .84, px + L * .58, pz + W * .84, .21, .33, shade(col, 1.06), false);
    /* windscreen and side glass, then the roof */
    box(px - L * .5, pz - W * .74, px + L * .5, pz + W * .74, .22, .32, glass, false);
    box(px - L * .46, pz - W * .7, px + L * .46, pz + W * .7, .33, .345, shade(col, 1.02), false);
    /* wheels, and a hub marker that orbits the axle so the car reads as rolling */
    const spin = wheelAngle(c), cs = Math.cos(spin) * .034, sn = Math.sin(spin) * .034;
    const hub = rgb('#8d9296');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const wx = px + sx * L * .62, wz = pz + sz * W * .92;
      box(wx - (h ? .055 : .022), wz - (h ? .022 : .055),
          wx + (h ? .055 : .022), wz + (h ? .022 : .055), 0, .085, wheel, false);
      const mx = wx + (h ? cs : 0), mz = wz + (h ? 0 : cs), my = .0425 + sn;
      box(mx - .012, mz - .012, mx + .012, mz + .012, my - .012, my + .012, hub, false);
    }
    /* lamps: white ahead, red behind, and a pool of light on the road at night */
    const fx = h ? px + L * c.dir : px, fz = h ? pz : pz + L * c.dir;
    const lampCol = sun.night > .25 ? [1, .95, .78] : chrome;
    const backCol = sun.night > .25 ? [1, .3, .24] : rgb('#8d3b34');
    for (const s2 of [-1, 1]) {
      const ox = h ? 0 : s2 * W * .62, oz = h ? s2 * W * .62 : 0;
      box(fx + ox - .022, fz + oz - .022, fx + ox + .022, fz + oz + .022, .11, .17, lampCol, false, sun.night * .95);
      const bx = h ? px - L * c.dir : px, bz = h ? pz : pz - L * c.dir;
      box(bx + ox - .018, bz + oz - .018, bx + ox + .018, bz + oz + .018, .12, .17, backCol, false, sun.night * .7);
    }
    if (sun.night > .3) {
      const reach = 1.5;
      const q = h
        ? [[fx, fz - W * .7], [fx + c.dir * reach, fz - W * .9], [fx + c.dir * reach, fz + W * .9], [fx, fz + W * .7]]
        : [[fx - W * .7, fz], [fx - W * .9, fz + c.dir * reach], [fx + W * .9, fz + c.dir * reach], [fx + W * .7, fz]];
      quad([q[0][0], .03, q[0][1]], [q[1][0], .03, q[1][1]],
           [q[2][0], .03, q[2][1]], [q[3][0], .03, q[3][1]], [0, 1, 0], [1, .93, .72], .5 * sun.night);
    }
  }

  function tram() {
    const [a, b] = renderer.tramSpan();
    if (b - a <= 2) return;
    const x = renderer.tramX();
    box(x - 1.05, TRAM_V - .14, x + 1.05, TRAM_V + .14, .1, .62, rgb('#f2ecdb'), false);
    box(x - 1.05, TRAM_V - .14, x + 1.05, TRAM_V + .14, .1, .24, rgb('#e8b64c'), false);
    /* the window band, lit from inside after dark */
    const lit = sun.night > .3;
    box(x - .95, TRAM_V - .142, x + .95, TRAM_V - .138, .3, .52, rgb('#2a3a46'), false, lit ? .8 : 0);
    box(x - .95, TRAM_V + .138, x + .95, TRAM_V + .142, .3, .52, rgb('#2a3a46'), false, lit ? .8 : 0);
    quad([x - .95, .62, TRAM_V - .15], [x + .95, .62, TRAM_V - .15], [x + .95, .62, TRAM_V + .15], [x - .95, .62, TRAM_V + .15], [0, 1, 0], rgb('#c9ced2'));
    /* pantograph */
    box(x - .02, TRAM_V - .02, x + .02, TRAM_V + .02, .62, .86, rgb('#6c6f72'), false);
    box(x - .3, TRAM_V - .02, x + .3, TRAM_V + .02, .84, .88, rgb('#6c6f72'), false);
  }

  function actors() {
    dynV.length = 0;
    if (!renderer) return;
    out = dynV;
    if (!ext) {
      let i = 0;
      for (const p of renderer.peds) {
        if (p.state === 'inside' || p.gone || p.boarding) continue;
        person(p);
        /* every fifth walker has company: a crew, a couple, a pair of friends */
        if ((i++ % 5) === 2) person(p, .13, .13);
      }
    }
    for (const c of renderer.cars) car(c);
    tram();
    out = null;
    if (!dbuf) dbuf = gl.createBuffer();
    if (dynArr.length < dynV.length) dynArr = new Float32Array(dynV.length * 2);
    for (let i = 0; i < dynV.length; i++) dynArr[i] = dynV[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, dbuf);
    gl.bufferData(gl.ARRAY_BUFFER, dynArr.subarray(0, dynV.length), gl.DYNAMIC_DRAW);
  }

  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    return canvas.width / canvas.height;
  }

  function bind(b, n) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    const stride = 10 * 4;
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.nrm); gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.col); gl.vertexAttribPointer(loc.col, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc.em); gl.vertexAttribPointer(loc.em, 1, gl.FLOAT, false, stride, 36);
    gl.drawArrays(gl.TRIANGLES, 0, n / 10);
  }

  /* the sun goes round with the game clock */
  function sky() {
    const d = game && game.dayTime ? game.dayTime() : .45;
    const a = (d - .5) * Math.PI * 1.6;
    const up = Math.max(.34, .58 + Math.cos(a) * .22);
    sun.dir = [-Math.sin(a) * .85, up, .5];
    const l = Math.hypot(sun.dir[0], sun.dir[1], sun.dir[2]);
    sun.dir = sun.dir.map(v => v / l);
    const night = game && game.nightFactor ? game.nightFactor() : 0;
    sun.night = night;
    const warm = Math.max(0, 1 - up * 1.6);
    const dayCol = mix([1, .93, .78], [1, .99, .95], Math.min(1, up * 1.3));
    sun.col = mix(mix(dayCol, [1, .72, .45], warm * .8), [.34, .42, .62], night).map(v => v * .86 * (1 - night * .55));
    const skyTop = mix(mix([.36, .55, .82], [.5, .62, .82], warm * .5), [.05, .08, .16], night);
    const skyLow = mix(mix([.72, .82, .9], [.96, .78, .6], warm * .7), [.12, .16, .28], night);
    return { top: skyTop, low: skyLow, night };
  }

  /* how much cloud the sky pass paints for each kind of weather */
  function cloudCover(kind) {
    if (kind === 'fog') return .18;
    if (kind === 'storm') return .95;
    if (kind === 'rain') return .88;
    if (kind === 'snow') return .8;
    return .55;
  }

  /* ---------- the sun's own view of the city ---------- */
  function setupShadow() {
    const hi = gl.getShaderPrecisionFormat
      ? gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT) : null;
    if (!hi || hi.precision < 23) return false;
    shadowSize = Math.min(SHADOW_MAX, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, shadowSize, shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, shadowSize, shadowSize);
    fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return ok;
  }

  function lightMatrix() {
    const R = 32, c = [cam.tx, 1.6, cam.tz];
    const eye = [c[0] + sun.dir[0] * 90, c[1] + sun.dir[1] * 90, c[2] + sun.dir[2] * 90];
    lightVP.set(mul(ortho(-R, R, -R, R, 1, 200), lookAt(eye, c, [0, 1, 0])));
  }

  function shadowPass() {
    if (!shadowOK) return;
    lightMatrix();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depthProg);
    gl.uniformMatrix4fv(depthLoc.lightVP, false, lightVP);
    gl.enableVertexAttribArray(depthLoc.pos);
    /* only the squares the sun can reach: the map covers 32 tiles around the
       camera, so the far half of the city is wasted work */
    for (const c of chunks.values()) {
      if (!c.n) continue;
      if (Math.hypot(c.cx - cam.tx, c.cz - cam.tz) > c.r + 40) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
      gl.vertexAttribPointer(depthLoc.pos, 3, gl.FLOAT, false, 40, 0);
      gl.drawArrays(gl.TRIANGLES, 0, c.n / 10);
    }
    if (dynV.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dbuf);
      gl.vertexAttribPointer(depthLoc.pos, 3, gl.FLOAT, false, 40, 0);
      gl.drawArrays(gl.TRIANGLES, 0, dynV.length / 10);
    }
    gl.disableVertexAttribArray(depthLoc.pos);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  /* ---------- instancing: the crowd and the weather ---------- */
  function instBox(x0, y0, z0, x1, y1, z1, col) {
    instOffA.push((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    instSizeA.push(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    instTintA.push(col[0], col[1], col[2]);
    instN++;
  }

  function unitBox() {
    const v = [];
    const face = (n, a, b, c, d) => {
      for (const p of [a, b, c, a, c, d]) v.push(p[0], p[1], p[2], n[0], n[1], n[2]);
    };
    face([0, 1, 0], [-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]);
    face([0, -1, 0], [-.5, -.5, .5], [-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5]);
    face([0, 0, 1], [-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]);
    face([0, 0, -1], [.5, -.5, -.5], [-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5]);
    face([1, 0, 0], [.5, -.5, .5], [.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5]);
    face([-1, 0, 0], [-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]);
    boxV = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, boxV);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    instOff = gl.createBuffer(); instSize = gl.createBuffer(); instTint = gl.createBuffer();
  }

  function pushPerson(p, dx, dz) {
    const x = p.x + (dx || 0), y = p.y + (dz || 0), k = PED_S;
    const shirt = rgb(p.sh), skin = rgb(p.sk), trouser = rgb(p.tr), hair = rgb(p.hr || '#3a2f2b');
    const seed = Math.abs((p.ph * 1000) | 0);
    const step = Math.sin(p.ph) * .05 * k;
    instBox(x - .055 * k, 0, y - .028 * k + step, x - .014 * k, .3 * k, y + .028 * k + step, trouser);
    instBox(x + .014 * k, 0, y - .028 * k - step, x + .055 * k, .3 * k, y + .028 * k - step, trouser);
    instBox(x - .058 * k, .28 * k, y - .05 * k, x + .058 * k, .7 * k, y + .05 * k, shirt);
    instBox(x - .075 * k, .4 * k, y - .028 * k - step * .6, x - .058 * k, .7 * k, y + .028 * k - step * .6, shirt);
    instBox(x + .058 * k, .4 * k, y - .028 * k + step * .6, x + .075 * k, .7 * k, y + .028 * k + step * .6, shirt);
    instBox(x - .04 * k, .7 * k, y - .04 * k, x + .04 * k, .93 * k, y + .04 * k, skin);
    instBox(x - .043 * k, .9 * k, y - .043 * k, x + .043 * k, 1 * k, y + .043 * k, hair);
    if (seed % 3 === 0) instBox(x + .05 * k, .32 * k, y - .03 * k, x + .075 * k, .6 * k, y + .03 * k, rgb('#6b5a44'));
  }

  function pushWeather(dt, night) {
    const kind = (game && game.weather) || 'clear';
    const wet = kind === 'rain' || kind === 'storm';
    const snow = kind === 'snow';
    if (!wet && !snow) return;
    const n = wet ? 460 : 520;
    const R = 30;
    const t = performance.now() / 1000;
    const fall = wet ? 17 : 2.2;
    const dropCol = wet ? mix([.62, .72, .82], [.5, .6, .75], night) : [.95, .97, 1];
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963, rr = Math.sqrt((i + .5) / n) * R;
      const bx = cam.tx + Math.cos(a) * rr, bz = cam.tz + Math.sin(a) * rr;
      const h = wet ? 22 : 16;
      const y = h - ((t * fall + i * 1.37) % h);
      const sway = snow ? Math.sin(t * 1.3 + i) * .35 : 0;
      if (wet) instBox(bx + sway - .012, y - .5, bz - .012, bx + sway + .012, y + .1, bz + .012, dropCol);
      else instBox(bx + sway - .035, y - .035, bz - .035, bx + sway + .035, y + .035, bz + .035, dropCol);
    }
  }

  function drawInstanced(mvp, sk) {
    if (!ext || !instN) return;
    gl.useProgram(instProg);
    gl.uniformMatrix4fv(instLoc.mvp, false, mvp);
    gl.uniform3f(instLoc.sun, sun.dir[0], sun.dir[1], sun.dir[2]);
    gl.uniform3f(instLoc.sunCol, sun.col[0], sun.col[1], sun.col[2]);
    gl.uniform3f(instLoc.sky, sk.top[0] * .58 + .2, sk.top[1] * .58 + .19, sk.top[2] * .58 + .19);
    gl.uniform3f(instLoc.ground, .24, .24, .19);
    gl.uniform1f(instLoc.flat, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, boxV);
    gl.enableVertexAttribArray(instLoc.pos);
    gl.vertexAttribPointer(instLoc.pos, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(instLoc.nrm);
    gl.vertexAttribPointer(instLoc.nrm, 3, gl.FLOAT, false, 24, 12);
    const trio = [[instOff, instLoc.off, instOffA], [instSize, instLoc.size, instSizeA], [instTint, instLoc.tint, instTintA]];
    for (const [b, l, arr] of trio) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
      ext.vertexAttribDivisorANGLE(l, 1);
    }
    ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 36, instN);
    for (const l of [instLoc.off, instLoc.size, instLoc.tint]) {
      ext.vertexAttribDivisorANGLE(l, 0);
      gl.disableVertexAttribArray(l);
    }
  }

  /* ---------- the frame ---------- */
  /* ---------- the offscreen chain ---------- */
  function makeTex(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function makeFBO(tex, w, h, depth) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      if (depthTexOK) {
        gl.deleteTexture(sceneDepthTex);
        sceneDepthTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, sceneDepthTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sceneDepthTex, 0);
      } else {
        rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      }
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) {
      if (rb) gl.deleteRenderbuffer(rb);
      gl.deleteFramebuffer(f);
      return null;
    }
    f.rb = rb;
    return f;
  }

  /* the scene target follows the canvas; the bloom targets are a quarter of it */
  function ensurePost(w, h) {
    if (!postOK) return false;
    if (w === postW && h === postH) return true;
    for (const t of [sceneTex, bloomTex[0], bloomTex[1], aoTex[0], aoTex[1]]) if (t) gl.deleteTexture(t);
    if (sceneDepthTex) { gl.deleteTexture(sceneDepthTex); sceneDepthTex = null; }
    for (const f of [sceneFBO, bloomFBO[0], bloomFBO[1], aoFBO[0], aoFBO[1]]) if (f) {
      if (f.rb) gl.deleteRenderbuffer(f.rb);
      gl.deleteFramebuffer(f);
    }
    postW = w; postH = h;
    bloomW = Math.max(2, w >> 2); bloomH = Math.max(2, h >> 2);
    sceneTex = makeTex(w, h);
    sceneFBO = makeFBO(sceneTex, w, h, true);
    bloomTex[0] = makeTex(bloomW, bloomH);
    bloomTex[1] = makeTex(bloomW, bloomH);
    bloomFBO[0] = makeFBO(bloomTex[0], bloomW, bloomH, false);
    bloomFBO[1] = makeFBO(bloomTex[1], bloomW, bloomH, false);
    aoW = Math.max(2, w >> 2); aoH = Math.max(2, h >> 2);
    for (let i = 0; i < 2; i++) {
      aoTex[i] = makeTex(aoW, aoH);
      aoFBO[i] = makeFBO(aoTex[i], aoW, aoH, false);
    }
    if (!sceneFBO || !bloomFBO[0] || !bloomFBO[1]) {
      postOK = false;
      return false;
    }
    return true;
  }

  function setupPost() {
    try {
      skyProg = shaderProgram(POST_VERT, SKY_FRAG);
      skyLoc = {
        top: gl.getUniformLocation(skyProg, 'uTop'), low: gl.getUniformLocation(skyProg, 'uLow'),
        sunDir: gl.getUniformLocation(skyProg, 'uSunDir'), sunCol: gl.getUniformLocation(skyProg, 'uSunCol'),
        fwd: gl.getUniformLocation(skyProg, 'uFwd'), right: gl.getUniformLocation(skyProg, 'uRight'),
        up: gl.getUniformLocation(skyProg, 'uUp'), tan: gl.getUniformLocation(skyProg, 'uTan'),
        night: gl.getUniformLocation(skyProg, 'uNight'), time: gl.getUniformLocation(skyProg, 'uTime'),
        cloud: gl.getUniformLocation(skyProg, 'uCloud'), flash: gl.getUniformLocation(skyProg, 'uFlash'),
        pos: gl.getAttribLocation(skyProg, 'aPos')
      };
      brightProg = shaderProgram(POST_VERT, BRIGHT_FRAG);
      brightLoc = {
        tex: gl.getUniformLocation(brightProg, 'uTex'), texel: gl.getUniformLocation(brightProg, 'uTexel'),
        pos: gl.getAttribLocation(brightProg, 'aPos')
      };
      blurProg = shaderProgram(POST_VERT, BLUR_FRAG);
      blurLoc = {
        tex: gl.getUniformLocation(blurProg, 'uTex'), dir: gl.getUniformLocation(blurProg, 'uDir'),
        pos: gl.getAttribLocation(blurProg, 'aPos')
      };
      /* the screen-space occlusion needs a depth texture and derivatives; with
         either missing the composite is built without the AO block */
      ssaoOK = depthTexOK;
      postProg = shaderProgram(POST_VERT, POST_FRAG);
      if (ssaoOK && rung === 0) {
        aoProg = shaderProgram(POST_VERT, AO_FRAG);
        aoLoc = {
          depth: gl.getUniformLocation(aoProg, 'uDepth'), radius: gl.getUniformLocation(aoProg, 'uAOradius'),
          k: gl.getUniformLocation(aoProg, 'uAOk'), near: gl.getUniformLocation(aoProg, 'uNear'),
          far: gl.getUniformLocation(aoProg, 'uFar'), tan: gl.getUniformLocation(aoProg, 'uTan'),
          aspect: gl.getUniformLocation(aoProg, 'uAspect'), px: gl.getUniformLocation(aoProg, 'uPx'),
          pos: gl.getAttribLocation(aoProg, 'aPos')
        };
        if (!aoProg) ssaoOK = false;
      }

      postLoc = {
        scene: gl.getUniformLocation(postProg, 'uScene'), bloom: gl.getUniformLocation(postProg, 'uBloom'),
        bloomK: gl.getUniformLocation(postProg, 'uBloomK'), time: gl.getUniformLocation(postProg, 'uTime'),
        vig: gl.getUniformLocation(postProg, 'uVig'), expose: gl.getUniformLocation(postProg, 'uExpose'),
        aoTex: gl.getUniformLocation(postProg, 'uAOtex'), ao: gl.getUniformLocation(postProg, 'uAO'),
        aoK: gl.getUniformLocation(postProg, 'uAOk'), aoR: gl.getUniformLocation(postProg, 'uAOradius'),
        aoOn: gl.getUniformLocation(postProg, 'uAOon'), near: gl.getUniformLocation(postProg, 'uNear'),
        far: gl.getUniformLocation(postProg, 'uFar'), tan: gl.getUniformLocation(postProg, 'uTan'),
        aspect: gl.getUniformLocation(postProg, 'uAspect'),
        pos: gl.getAttribLocation(postProg, 'aPos')
      };
      quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      postOK = true;
      return true;
    } catch (e) {
      console.warn('3D post-processing unavailable', e);
      skyProg = brightProg = blurProg = postProg = null;
      postOK = false;
      return false;
    }
  }

  function fullscreen(program, posLoc) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(posLoc);
  }

  function drawSky(sk, eye, lift, cloud, time) {
    const fwd = [cam.tx - eye[0], cam.ty - eye[1], cam.tz - eye[2]];
    const fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
    fwd[0] /= fl; fwd[1] /= fl; fwd[2] /= fl;
    /* right = fwd x worldUp, up = right x fwd */
    let rx = fwd[1] * 0 - fwd[2] * 1, ry = fwd[2] * 0 - fwd[0] * 0, rz = fwd[0] * 1 - fwd[1] * 0;
    let rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * fwd[2] - rz * fwd[1], uy = rz * fwd[0] - rx * fwd[2], uz = rx * fwd[1] - ry * fwd[0];
    const aspect = canvas.width / Math.max(1, canvas.height);
    const tanH = Math.tan(.72 / 2);
    gl.useProgram(skyProg);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform3f(skyLoc.top, sk.top[0], sk.top[1], sk.top[2]);
    gl.uniform3f(skyLoc.low, sk.low[0], sk.low[1], sk.low[2]);
    gl.uniform3f(skyLoc.sunDir, sun.dir[0], sun.dir[1], sun.dir[2]);
    gl.uniform3f(skyLoc.sunCol, sun.col[0] * 1.4, sun.col[1] * 1.4, sun.col[2] * 1.4);
    gl.uniform3f(skyLoc.fwd, fwd[0], fwd[1], fwd[2]);
    gl.uniform3f(skyLoc.right, rx, ry, rz);
    gl.uniform3f(skyLoc.up, ux, uy, uz);
    gl.uniform2f(skyLoc.tan, tanH * aspect, tanH);
    gl.uniform1f(skyLoc.night, sk.night);
    gl.uniform1f(skyLoc.time, time);
    gl.uniform1f(skyLoc.cloud, cloud);
    gl.uniform1f(skyLoc.flash, lift);
    fullscreen(skyProg, skyLoc.pos);
    gl.enable(gl.DEPTH_TEST);
  }

  /* bright pass at quarter res, then a blur across and down */
  function bloomPass(night) {
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFBO[0]);
    gl.viewport(0, 0, bloomW, bloomH);
    gl.useProgram(brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(brightLoc.tex, 0);
    gl.uniform2f(brightLoc.texel, 1 / bloomW, 1 / bloomH);
    fullscreen(brightProg, brightLoc.pos);

    for (const [src, dst, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFBO[dst]);
      gl.useProgram(blurProg);
      gl.bindTexture(gl.TEXTURE_2D, bloomTex[src]);
      gl.uniform1i(blurLoc.tex, 0);
      gl.uniform2f(blurLoc.dir, dx / bloomW, dy / bloomH);
      fullscreen(blurProg, blurLoc.pos);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
  }

  /* half-resolution occlusion, then a separable blur so the eight taps per
     pixel do not show as a stipple */
  function aoPass() {
    if (!ssaoOK || !ssao || !aoProg || !aoLoc || !aoFBO[0] || !aoFBO[1] || !sceneDepthTex) return;
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, aoFBO[0]);
    gl.viewport(0, 0, aoW, aoH);
    gl.useProgram(aoProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneDepthTex);
    gl.uniform1i(aoLoc.depth, 0);
    gl.uniform1f(aoLoc.radius, .38);
    gl.uniform1f(aoLoc.k, 2.4);
    gl.uniform1f(aoLoc.near, .5);
    gl.uniform1f(aoLoc.far, 700);
    gl.uniform1f(aoLoc.tan, Math.tan(.36));
    gl.uniform1f(aoLoc.aspect, canvas.width / Math.max(1, canvas.height));
    gl.uniform2f(aoLoc.px, 1 / Math.max(1, canvas.width), 1 / Math.max(1, canvas.height));
    fullscreen(aoProg, aoLoc.pos);

    gl.useProgram(blurProg);
    for (const [src, dst, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, aoFBO[dst]);
      gl.viewport(0, 0, aoW, aoH);
      gl.bindTexture(gl.TEXTURE_2D, aoTex[src]);
      gl.uniform1i(blurLoc.tex, 0);
      gl.uniform2f(blurLoc.dir, dx / aoW, dy / aoH);
      fullscreen(blurProg, blurLoc.pos);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
  }

  function composite(night, time) {
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(postProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(postLoc.scene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloomTex[0]);
    gl.uniform1i(postLoc.bloom, 1);
    if (ssaoOK) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, aoTex[0]);
      gl.uniform1i(postLoc.aoTex, 2);
      gl.uniform1f(postLoc.ao, .9);
      gl.uniform1f(postLoc.aoOn, ssao ? 1 : 0);
    }
    gl.uniform1f(postLoc.bloomK, .55 + night * .75);
    gl.uniform1f(postLoc.time, time);
    gl.uniform1f(postLoc.vig, .30);
    gl.uniform1f(postLoc.expose, 1.0);
    fullscreen(postProg, postLoc.pos);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  }

  /* 30 fps for four seconds on a phone: give up the offscreen chain rather than
     the frame rate. Named so a test can feed it frame times directly. */
  function noteFrame(ms) {
    frameMs = frameMs * .92 + ms * .08;
    /* the first seconds are shader compiles and model arrivals, not the game */
    if (performance.now() - bootT < 2500) return frameMs;
    if (postOK && frameMs > 32) { if (++slowFrames > 120) { postOK = false; slowFrames = 0; } }
    else slowFrames = 0;
    /* the relief is the last thing to go on a phone that cannot hold the
       frame rate: a flat wall costs nothing and beats a stuttering one */
    if (bump && frameMs > 40) { if (++slowBump > 180) { bump = false; slowBump = 0; } }
    else slowBump = 0;
    return frameMs;
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    /* a half-initialised renderer must stop, not throw once per frame */
    if (!prog || !loc) { raf = 0; return; }
    const now = performance.now();
    if (lastFrameT) noteFrame(now - lastFrameT);
    lastFrameT = now;
    if (!rebuildQueued && gl && chunks.size) {
      for (const c of chunks.values()) {
        if (c.lod !== undefined && c.lod !== lodWanted(c, cam.tx, cam.tz)) { rebuildQueued = true; break; }
      }
    }
    if (rebuildQueued) { rebuildQueued = false; if (gl) { try { build(); } catch (e) { report('build', e); } } }
    const aspect = resize();
    const sk = sky();
    const dt = 1 / 60;
    const kind = (game && game.weather) || 'clear';

    /* a storm now and then lights the whole sky for a moment */
    flash = Math.max(0, flash - dt * 2.6);
    if (kind === 'storm' && Math.random() < .006) flash = 1;
    const lift = flash * .85;
    /* a little blue moonlight keeps the night readable without lifting the fog */
    const moon = sk.night * .11;
    const sunC = [sun.col[0] * 1.12 + lift + moon, sun.col[1] * 1.12 + lift + moon, sun.col[2] * 1.12 + lift + moon * 1.5];

    /* draw the city into a texture, then grade it: the sky pass, the bloom and
       the filmic curve all live in that composite. If the device cannot make
       the targets, fall back to drawing straight to the canvas. */
    const target = postOK && ensurePost(canvas.width, canvas.height) ? sceneFBO : null;
    sceneTarget = target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(sk.low[0] + lift * .5, sk.low[1] + lift * .5, sk.low[2] + lift * .5, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const eye = camEye();
    const mvp = camMatrix(canvas.width, canvas.height);

    /* the street first: the shadow pass draws it too */
    instN = 0; instOffA.length = 0; instSizeA.length = 0; instTintA.length = 0;
    actors();
    if (ext) {
      let i = 0;
      for (const p of renderer.peds) {
        if (p.state === 'inside' || p.gone || p.boarding) continue;
        pushPerson(p);
        if ((i++ % 5) === 2) pushPerson(p, .13, .13);
      }
      pushWeather(dt, sk.night);
      /* where the next building would go, when the player is placing one */
      if (typeof UI !== 'undefined' && UI.ghost) {
        const gh = UI.ghost, defn = BUILDINGS[UI.buildType] || {};
        const w = defn.w || 1, h = defn.h || 1;
        const col = gh.valid ? [.42, .86, .5] : [.92, .38, .34];
        const x0 = gh.x + .04, z0 = gh.y + .04, x1 = gh.x + w - .04, z1 = gh.y + h - .04;
        instBox(x0, .02, z0, x1, .07, z0 + .06, col);
        instBox(x0, .02, z1 - .06, x1, .07, z1, col);
        instBox(x0, .02, z0, x0 + .06, .07, z1, col);
        instBox(x1 - .06, .02, z0, x1, .07, z1, col);
        for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
          instBox(px - .04, .02, pz - .04, px + .04, 1.15, pz + .04, col);
        }
        /* the roof line of what is about to go up */
        instBox(x0, 1.12, z0, x1, 1.17, z0 + .05, col);
        instBox(x0, 1.12, z1 - .05, x1, 1.17, z1, col);
        instBox(x0, 1.12, z0, x0 + .05, 1.17, z1, col);
        instBox(x1 - .05, 1.12, z0, x1, 1.17, z1, col);
      }
    }
    if ((shadowFrame++ & 1) === 0) shadowPass();

    /* the sky: a shader that paints the gradient, the sun, the clouds and the
       stars from the same clock the city is lit by */
    const tsec = performance.now() * .001;
    if (skyProg) drawSky(sk, eye, lift, cloudCover(kind), tsec);

    /* the city, then the people in it */
    gl.useProgram(prog);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(loc.flat, 0);
    gl.uniformMatrix4fv(loc.mvp, false, mvp);
    gl.uniformMatrix4fv(loc.lightVP, false, lightVP);
    gl.uniform3f(loc.sun, sun.dir[0], sun.dir[1], sun.dir[2]);
    gl.uniform3f(loc.sunCol, sunC[0], sunC[1], sunC[2]);
    /* less bounce than before: a strong key and a soft fill are what make a
       low-poly city read as modelled rather than painted */
    /* a wall in shadow still catches a lot of sky in a city; at .17 it went
       grey and every facade read as the same muddy colour */
    const amb = .17 * (1 - sk.night * .62);
    gl.uniform3f(loc.sky, sk.top[0] * .52 + amb, sk.top[1] * .52 + amb, sk.top[2] * .52 + amb);
    gl.uniform3f(loc.ground, .26 - sk.night * .12, .26 - sk.night * .12, .21 - sk.night * .1);
    gl.uniform3f(loc.eye, eye[0], eye[1], eye[2]);
    const fogTint = kind === 'snow' ? [.86, .89, .94] : (kind === 'rain' || kind === 'storm') ? [.62, .66, .72] : sk.low;
    gl.uniform3f(loc.fogCol, fogTint[0] + lift * .3, fogTint[1] + lift * .3, fogTint[2] + lift * .3);
    gl.uniform1f(loc.fogK, kind === 'fog' ? 3.2 : kind === 'snow' ? 2.1 : (kind === 'rain' || kind === 'storm') ? 1.7 : 1);
    /* the board keeps the depth of the snow on the ground (it also settles on
       a clear cold day), so read it rather than counting flakes here */
    const snowAmt = Math.max(0, Math.min(1, (renderer && renderer.snow) || 0));
    wetAmt += (((kind === 'rain' || kind === 'storm') ? 1 : 0) - wetAmt) * .06;
    if (loc.snow) gl.uniform1f(loc.snow, snowAmt);
    if (loc.wet) gl.uniform1f(loc.wet, wetAmt);
    gl.uniform1f(loc.night, sk.night);
    gl.uniform1f(loc.shadowOn, shadowOK ? 1 : 0);
    gl.uniform2f(loc.shadowTexel, 1 / shadowSize, 1 / shadowSize);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.uniform1i(loc.shadow, 0);
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, bumpTex ? bumpTex[i] : null);
    }
    gl.uniform1i(loc.brick, 1);
    gl.uniform1i(loc.stone, 2);
    gl.uniform1i(loc.tile, 3);
    gl.uniform1f(loc.bump, bump ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    drawCity(eye);
    bind(dbuf, dynV.length);
    drawInstanced(mvp, sk);

    /* grade it and hand it to the screen */
    if (target) {
      if (rung === 0) aoPass();
      bloomPass(sk.night);
      composite(sk.night, tsec);
    }
    probe(now);
  }

  /* where a tap on the glass lands on the ground */
  function groundAt(px, py) {
    const r = canvas.getBoundingClientRect();
    const w = r.width || 1, h = r.height || 1;
    const nx = (px / w) * 2 - 1, ny = 1 - (py / h) * 2;
    const eye = camEye();
    let zx = eye[0] - cam.tx, zy = eye[1] - cam.ty, zz = eye[2] - cam.tz;
    const lz = Math.hypot(zx, zy, zz) || 1; zx /= lz; zy /= lz; zz /= lz;
    let xx = zz, xy = 0, xz = -zx;            /* cross([0,1,0], z) */
    const lx = Math.hypot(xx, xy, xz) || 1; xx /= lx; xy /= lx; xz /= lx;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const halfH = Math.tan(FOV / 2) * cam.dist, halfW = halfH * (w / h);
    let ox, oy, oz, dx, dy, dz;
    if (cam.persp) {
      /* a fan of rays from one point */
      ox = eye[0]; oy = eye[1]; oz = eye[2];
      dx = -zx + xx * nx * (halfW / cam.dist) + yx * ny * (halfH / cam.dist);
      dy = -zy + xy * nx * (halfW / cam.dist) + yy * ny * (halfH / cam.dist);
      dz = -zz + xz * nx * (halfW / cam.dist) + yz * ny * (halfH / cam.dist);
    } else {
      /* parallel rays: the camera plane slides, the direction does not */
      ox = eye[0] + xx * nx * halfW + yx * ny * halfH;
      oy = eye[1] + xy * nx * halfW + yy * ny * halfH;
      oz = eye[2] + xz * nx * halfW + yz * ny * halfH;
      dx = -zx; dy = -zy; dz = -zz;
    }
    if (Math.abs(dy) < 1e-5) return null;
    const t = -oy / dy;
    if (t <= 0) return null;
    return { x: ox + dx * t, z: oz + dz * t };
  }

  /* the fingers on the glass, kept where a test can see them */
  const gPts = new Map();
  let gPinch = null, gDrag = null;

  /* world -> CSS pixels, the same matrices the frame draws with */
  function screenOf(x, y, z) {
    const r = canvas.getBoundingClientRect();
    const w = r.width || 1, h = r.height || 1;
    const m = camMatrix(w, h);
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (!(cw > 0)) return null;
    return { x: (cx / cw * .5 + .5) * w, y: (.5 - cy / cw * .5) * h };
  }

  /* drag the city with the finger: screen pixels in, camera target out,
     through the same basis the camera projects with */
  function panScreen(sx, sy) {
    const a = screenOf(cam.tx, 0, cam.tz);
    const bx = screenOf(cam.tx + 1, 0, cam.tz);
    const bz = screenOf(cam.tx, 0, cam.tz + 1);
    if (!a || !bx || !bz) return cam;
    const ux = bx.x - a.x, uy = bx.y - a.y;
    const vx = bz.x - a.x, vy = bz.y - a.y;
    const det = ux * vy - vx * uy;
    if (Math.abs(det) < 1e-6) return cam;
    cam.tx -= (sx * vy - vx * sy) / det;
    cam.tz -= (ux * sy - sx * uy) / det;
    cam.tx = Math.max(-24, Math.min(GRID + 24, cam.tx));
    cam.tz = Math.max(-24, Math.min(GRID + 24, cam.tz));
    return cam;
  }

  /* pinch and wheel: the ground point under the fingers stays under them */
  function zoomAt(f, px, py) {
    const before = groundAt(px, py);
    cam.dist = Math.max(10, Math.min(96, cam.dist / Math.max(.05, f)));
    const after = groundAt(px, py);
    if (before && after) {
      cam.tx = Math.max(-24, Math.min(GRID + 24, cam.tx - (after.x - before.x)));
      cam.tz = Math.max(-24, Math.min(GRID + 24, cam.tz - (after.z - before.z)));
    }
    return cam.dist;
  }

  /* ---------- the glass: one finger pans, two pinch, a tap picks a tile ----------
     It used to orbit yaw and pitch, which fought the one thing the 3D view has
     to hold: the camera is the board's camera, at the board's angle. Dragging
     now moves the city under the finger, exactly like the board. */
  function gestures() {
    const pts = gPts;
    let moved = 0, downAt = 0, lastTap = 0, tapX = 0, tapY = 0;
    const box = () => canvas.getBoundingClientRect();
    const under = p => {
      const r = box();
      return groundAt(p.x - r.left, p.y - r.top);
    };
    const two = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    /* hold the ground point the fingers grabbed, not the sum of a thousand
       little steps: an incremental pan drifts as soon as the zoom changes
       under it */
    const hold = (anchor, at) => {
      const cur = under(at);
      if (!anchor || !cur) return;
      cam.tx += anchor.x - cur.x;
      cam.tz += anchor.z - cur.z;
      cam.tx = Math.max(-24, Math.min(GRID + 24, cam.tx));
      cam.tz = Math.max(-24, Math.min(GRID + 24, cam.tz));
    };

    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const t = two();
        gPinch = { d: t.d, dist: cam.dist, w: under(t.mid) };
        gDrag = null;
        moved = 99;
      } else if (pts.size === 1) {
        gDrag = { w: under({ x: e.clientX, y: e.clientY }) };
        moved = 0;
        downAt = performance.now();
      }
    });

    canvas.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      moved += Math.hypot(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size >= 2) {
        if (!gPinch || !(gPinch.d > 1)) return;
        const t = two();
        cam.dist = Math.max(10, Math.min(96, gPinch.dist * (gPinch.d / Math.max(1, t.d))));
        hold(gPinch.w, t.mid);
        return;
      }
      if (gDrag) hold(gDrag.w, { x: e.clientX, y: e.clientY });
    });

    const lift = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) gPinch = null;
      if (pts.size === 1) { gDrag = null; moved = 99; }
      if (pts.size || moved > 14 || performance.now() - downAt > 520) return;
      const r = box();
      const x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
      if (now - lastTap < 320 && Math.hypot(x - tapX, y - tapY) < 48) {
        lastTap = 0;
        zoomAt(cam.dist > 34 ? 1.6 : 1 / 1.6, x, y);
        return;
      }
      lastTap = now; tapX = x; tapY = y;
      const g = groundAt(x, y);
      if (g && onTap) onTap(Math.floor(g.x), Math.floor(g.z));
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) gPinch = null;
      gDrag = null;
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const r = box();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  function start(g, r) {
    game = g;
    renderer = r;
    startedAt = performance.now();
    probeAt = 0;
    if (!canvas || !prog) {
      canvas = canvas || document.getElementById('gl3d');
      gl = gl || canvas.getContext('webgl', { antialias: true, alpha: false });
      if (!gl) return false;
      shaderLogs = [];
      depthTexOK = !!gl.getExtension('WEBGL_depth_texture');
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(prog) || 'link failed';
        shaderLogs.push('city: ' + log.slice(0, 300));
        console.error('3D shader link failed', log);
        gl.deleteProgram(prog);
        prog = null;
        return false;
      }
      loc = {
        mvp: gl.getUniformLocation(prog, 'uMVP'), sun: gl.getUniformLocation(prog, 'uSun'),
        sunCol: gl.getUniformLocation(prog, 'uSunCol'), sky: gl.getUniformLocation(prog, 'uSky'),
        ground: gl.getUniformLocation(prog, 'uGround'), eye: gl.getUniformLocation(prog, 'uEye'),
        flat: gl.getUniformLocation(prog, 'uFlat'), fogCol: gl.getUniformLocation(prog, 'uFogCol'),
        night: gl.getUniformLocation(prog, 'uNight'),
        lightVP: gl.getUniformLocation(prog, 'uLightVP'),
        shadow: gl.getUniformLocation(prog, 'uShadow'),
        shadowOn: gl.getUniformLocation(prog, 'uShadowOn'),
        shadowTexel: gl.getUniformLocation(prog, 'uShadowTexel'),
        fogK: gl.getUniformLocation(prog, 'uFogK'),
        snow: gl.getUniformLocation(prog, 'uSnow'), wet: gl.getUniformLocation(prog, 'uWet'),
        brick: gl.getUniformLocation(prog, 'uBrick'), stone: gl.getUniformLocation(prog, 'uStone'),
        tile: gl.getUniformLocation(prog, 'uTile'), bump: gl.getUniformLocation(prog, 'uBump'),
        pos: gl.getAttribLocation(prog, 'aPos'), nrm: gl.getAttribLocation(prog, 'aNrm'),
        col: gl.getAttribLocation(prog, 'aCol'), em: gl.getAttribLocation(prog, 'aEm')
      };
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      bumpTex = ['brick', 'stone', 'tile'].map(kind => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bumpCanvas(kind));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        return tex;
      });
      const link = (vs, fs) => {
        const pr = gl.createProgram();
        gl.attachShader(pr, shader(gl.VERTEX_SHADER, vs));
        gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
          const log = gl.getProgramInfoLog(pr) || 'link failed';
          shaderLogs.push('link: ' + log.slice(0, 300));
          throw new Error(log);
        }
        return pr;
      };
      try {
        depthProg = link(DEPTH_VERT, DEPTH_FRAG);
        depthLoc = {
          lightVP: gl.getUniformLocation(depthProg, 'uLightVP'),
          pos: gl.getAttribLocation(depthProg, 'aPos')
        };
        instProg = link(INST_VERT, INST_FRAG);
        instLoc = {
          mvp: gl.getUniformLocation(instProg, 'uMVP'), sun: gl.getUniformLocation(instProg, 'uSun'),
          sunCol: gl.getUniformLocation(instProg, 'uSunCol'), sky: gl.getUniformLocation(instProg, 'uSky'),
          ground: gl.getUniformLocation(instProg, 'uGround'), flat: gl.getUniformLocation(instProg, 'uFlat'),
          pos: gl.getAttribLocation(instProg, 'aPos'), nrm: gl.getAttribLocation(instProg, 'aNrm'),
          off: gl.getAttribLocation(instProg, 'aOff'), size: gl.getAttribLocation(instProg, 'aSize'),
          tint: gl.getAttribLocation(instProg, 'aTint')
        };
        setupPost();
        shadowOK = setupShadow();
        ext = gl.getExtension('ANGLE_instanced_arrays');
        if (ext) unitBox(); else ext = null;
      } catch (e) {
        console.warn('3D extras unavailable', e);
        depthProg = null; instProg = null; ext = null; shadowOK = false;
      }
      if (!orbitDone) { gestures(); orbitDone = true; }
    }
    if (!prog) return false;
    build();
    resize();
    bootT = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  return {
    start, stop,
    rebuild(force) {
      if (!gl) return;
      if (force) for (const c of chunks.values()) { c.sig = null; c.gsig = null; }
      build();
    },
    set onTap(fn) { onTap = fn; },
    get onTap() { return onTap; },
    groundAt,
    get ok() { return !!loc; },
    /* a cheap signature of the static mesh, for tests that must tell
       "the same city" from "the same number of vertices" */
    get hash() {
      let h = 2166136261;
      const keys = [...chunks.keys()].sort((a, b) => a - b);
      for (const k of keys) {
        const c = chunks.get(k);
        for (const v of [c.g, c.f]) if (v) for (let i = 0; i < v.length; i += 3) h = Math.imul(h ^ (v[i] * 64 | 0), 16777619);
      }
      return h >>> 0;
    },
    /* how the city is split, so a test can see that placing a house touched
       one square and not sixteen */
    get chunkInfo() {
      const list = [];
      for (const [k, c] of chunks) list.push({ k, n: (c.n + c.gn) / 10, sig: c.sig });
      list.sort((a, b) => a.k - b.k);
      return list;
    },
    get running() { return !!raf; },
    setTarget(x, y) { cam.tx = x; cam.tz = y; cam.ty = 1.2; },
    /* world -> CSS pixels, through the same matrices the frame uses */
    project(x, y, z) {
      const r = canvas.getBoundingClientRect();
      const w = r.width || 1, h = r.height || 1;
      const m = camMatrix(w, h);
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (!(cw > 0)) return null;
      return { x: (cx / cw * .5 + .5) * w, y: (.5 - cy / cw * .5) * h };
    },
    /* Aim at the city and back off until it fits: the buildings a player
       actually built, not the lamps and trees around them, and never off
       screen. Called on open, from the centre button and after a jump. */
    focusCity() {
      const bs = (game && game.buildings) || [];
      const walled = bs.filter(b => b.cat !== 'park' && b.cat !== 'deco' &&
        (BUILDINGS[b.type] || {}).art !== 'tree');
      const list = walled.length ? walled : bs;
      let x0 = 48, x1 = 48, z0 = 47.5, z1 = 47.5, tall = 2, tx = 48, tz = 47.5;
      if (list.length) {
        /* the middle of the city, not the middle of its bounding box, and the
           15-85% box rather than the full one: one villa on the edge of a
           metropolis must not drag the camera off the centre, and a sprawl
           that cannot fit the screen must still be looked at from inside */
        const xs = list.map(b => b.x + (b.w || 1) / 2).sort((a, b) => a - b);
        const zs = list.map(b => b.y + (b.h || 1) / 2).sort((a, b) => a - b);
        const q = (a, f) => a[Math.max(0, Math.min(a.length - 1, Math.round(f * (a.length - 1))))];
        tx = q(xs, .5); tz = q(zs, .5);
        x0 = q(xs, .12); x1 = q(xs, .88);
        z0 = q(zs, .12); z1 = q(zs, .88);
        for (const b of list) tall = Math.max(tall, heightOf(b) + .5);
      }
      cam.tx = tx;
      cam.tz = tz;
      cam.ty = 1.2;
      cam.pitch = ISO_PITCH;
      cam.yaw = ISO_YAW;
      cam.dist = Math.max(17, Math.min(64, Math.max(x1 - x0, z1 - z0) * 1.9 + 18));
      /* open at the scale the 2D board is showing, so switching views keeps the
         city the same size on the glass instead of jumping */
      if (renderer && renderer.worldToScreen) {
        const a = renderer.worldToScreen(0, 0, 0), b2 = renderer.worldToScreen(1, 0, 0);
        const tilePx = Math.abs(b2.x - a.x), box = canvas.getBoundingClientRect();
        if (tilePx > 1 && box.height > 1) {
          /* a tile is one unit wide, and an ortho camera at 45 degrees shows
             it at (h/2)/(halfH*sqrt2) pixels: invert that for the height */
          const halfH = box.height / (2 * Math.SQRT2 * tilePx);
          cam.dist = Math.max(14, Math.min(96, halfH / Math.tan(FOV / 2)));
        }
      }
      /* the bottom quarter is the build sheet and the top the HUD */
      const r = canvas.getBoundingClientRect();
      const top = 70, bottom = (r.height || 1) * .74, left = 16, right = (r.width || 1) - 16;
      /* fit the buildings, not the corners of their bounding box: the box is a
         diamond and its four corners are empty grass, so fitting them threw
         away half the screen on a phone in portrait */
      const marks = list.map(b => this.project(b.x + (b.w || 1) / 2, 0, b.y + (b.h || 1) / 2)).filter(Boolean);
      const fits = () => {
        if (!marks.length) return true;
        for (const q of marks) if (q.x < left || q.x > right || q.y < top || q.y > bottom) return false;
        return true;
      };
      /* pull back if the city does not fit, but never so far that the fog eats
         it: at 96 tiles the far edge of Sofia is already hazy */
      for (let i = 0; i < 40 && !fits(); i++) cam.dist = Math.min(96, cam.dist * 1.08);
    },
    /* the 2D tilt button has three steps; the 3D camera takes the same three
       angles, converted from the board's slope to an elevation */
    cycleTilt() {
      const steps = [.82, 1, 1.18].map(v => Math.asin(Math.min(.95, .5 * v)));
      const i = steps.findIndex(v => Math.abs(v - cam.pitch) < .03);
      cam.pitch = steps[(i + 1) % steps.length];
      return cam.pitch;
    },
    /* the +/- buttons and a pinch both end up here */
    zoom(f) {
      cam.dist = Math.max(10, Math.min(96, cam.dist * f));
      return cam.dist;
    },
    panScreen, zoomAt, groundAt,
    /* what the fingers are doing, for the tests */
    gesture() { return { pointers: gPts.size, pinch: !!gPinch, drag: !!gDrag, dist: cam.dist }; },
    /* fetch one landmark mesh; resolves with the model, or null if it has none */
    loadModel(type) { return wantModel(type); },
    /* the graded path can be turned off, for a slow device or an A/B look */
    get post() { return postOK; },
    set post(on) { postOK = !!on && !!postProg; slowFrames = 0; },
    /* screen-space ambient occlusion, and whether this device can do it */
    get ssao() { return ssao; },
    set ssao(v) { ssao = !!v; },
    get ssaoSupported() { return ssaoOK; },
    /* the wall relief (brick, plaster, roof tiles): off costs no tap at all */
    get bump() { return bump; },
    set bump(v) { bump = !!v; },
    /* what the renderer thinks of this device, for the settings sheet */
    get diag() {
      let renderer = '', vendor = '', glver = '';
      try {
        const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
        renderer = gl ? gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no context';
        vendor = gl ? gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : gl.VENDOR) : '';
        glver = gl ? gl.getParameter(gl.VERSION) : '';
      } catch (e) { renderer = 'unreadable'; }
      return {
        version: (typeof SofiaNights !== 'undefined' && SofiaNights.version) || '',
        renderer, vendor, glver,
        rung, probeDone, probeSpreads, fault, logs: shaderLogs.slice(0, 6),
        ok: !!loc, postOK, ssaoOK, depthTexOK, shadowOK: !!shadowOK, instanced: !!ext,
        chunks: chunks.size, verts: cityVerts(),
        canvas: canvas ? [canvas.width, canvas.height] : null,
        dpr: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1,
        lastBuild: lastBuildMs,
        ua: navigator.userAgent
      };
    },
    /* the GLSL the renderer links, so the suite can check the stages agree */
    get shaderSources() {
      return { vs: VERT, fs: FRAG, instVs: INST_VERT, instFs: INST_FRAG,
               postVs: POST_VERT, postFs: POST_FRAG, depthVs: DEPTH_VERT, depthFs: DEPTH_FRAG,
               skyFs: SKY_FRAG, brightFs: BRIGHT_FRAG, blurFs: BLUR_FRAG, aoFs: AO_FRAG };
    },
    /* the first shader complaint, for the toast when start() fails */
    get lastError() { return shaderLogs.length ? shaderLogs[0] : (fault || ''); },
    /* when the ladder runs out of rungs the shell puts the 2D view back */
    set onFallback(fn) { onFallback = typeof fn === 'function' ? fn : null; },
    /* the watchdog's own view of the frame time, and its input */
    get frameMs() { return frameMs; },
    noteFrame,
    get cam() { return cam; },
    get models() { return MODELS; },
    get counts() {
      return {
        near: lastBuild.near || 0, far: lastBuild.far || 0,
        city: totalV / 10, street: dynV.length / 10, shadows: shadowTris, chunks: chunks.size,
        lastBuild, models: Object.keys(MODELS),
        triangles: totalV / 10 / 3,
        shadowMap: shadowOK, shadowSize, instanced: instN, instancing: !!ext
      };
    },
    get ready() { return !!(gl && totalV); }
  };
})();
