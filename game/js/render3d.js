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
  const CAM_NEAR = .5, CAM_FAR = 420;
  const ISO_PITCH = Math.PI / 6, ISO_YAW = Math.PI / 4;

  const firstPerson=()=>typeof SofiaWalk!=='undefined'&&SofiaWalk.active;
  const cameraFov=()=>firstPerson()?1.02:FOV;
  const cameraNear=()=>firstPerson()?.035:CAM_NEAR;
  const cameraFar=()=>firstPerson()?110:CAM_FAR;
  let overview=null;
  const camEye = () => {
    if(indoor())return [SofiaWalk.room.x,SofiaWalk.pose.height,SofiaWalk.room.y];
    if(firstPerson()){const p=SofiaWalk.pose;return [p.x,p.height,p.y];}
    const cp = Math.cos(cam.pitch);
    return [cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
            cam.ty + Math.sin(cam.pitch) * cam.dist,
            cam.tz + Math.cos(cam.yaw) * cp * cam.dist];
  };
  function camMatrix(w, h) {
    const eye = camEye();
    const view = lookAt(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]);
    const halfH = Math.tan(cameraFov() / 2) * cam.dist;
    const proj = cam.persp
      ? perspective(cameraFov(), w / h, cameraNear(), cameraFar())
      : ortho(-halfH * w / h, halfH * w / h, -halfH, halfH, CAM_NEAR, CAM_FAR);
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
  const LOCAL_NIGHT_LAMP_COUNT = 4;

  // -8 marks vegetation only in packed city buffers. Restore ordinary diffuse
  // material semantics before fragment shading, including snow accumulation.
  const CANOPY = `
    uniform vec4 uCanopyWind;
    vec3 canopyPosition(vec3 p, float material) {
      if (material == -8.0) {
        float phase = dot(p.xz,vec2(.91,.67));
        float t = uCanopyWind.z;
        float bend = smoothstep(.06,1.12,p.y)*uCanopyWind.w;
        vec2 wind = uCanopyWind.xy;
        p.xz += bend*(wind*(.52+.32*sin(phase+t)+.16*sin(phase*2.7+t*2.3))
                      +vec2(-wind.y,wind.x)*.14*sin(phase-t*1.6));
      }
      return p;
    }`;
  const VERT = `
    ${CANOPY}
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol; attribute float aEm;
    uniform mat4 uMVP; uniform mat4 uLightVP;
    uniform vec3 uSun; uniform vec3 uSunCol;
    uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uEye; uniform float uFlat;
    varying vec3 vCol; varying float vEm; varying vec3 vPos; varying float vFlat; varying float vPane; varying vec2 vWindow;
    varying vec4 vLight; varying vec3 vNrm;
    void main() {
      vec3 n = normalize(aNrm);
      float d = max(dot(n, uSun), 0.0);
      vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
      vCol = mix(aCol * (amb + uSunCol * d), aCol, uFlat);
      // Classify cool glazing before the sun and night tints change its hue.
      vPane = step(.045, aCol.b-aCol.r) * step(aCol.r,aCol.g) *
              step(aCol.b,.52) * (1.0-step(.08,abs(n.y)));
      // Exact glass swatches from the vehicle builder, including raked windscreens.
      if (distance(aCol,vec3(.035,.045,.055)) < .001 ||
          distance(aCol,vec3(.10,.145,.17)) < .001) vPane = -1.0;
      vEm = aEm; vPos = aPos; vFlat = uFlat; vNrm = n;
      vPos = canopyPosition(vPos,aEm);
      if (aEm == -8.0) vEm = 0.0;
      vWindow=vec2(0.);
      if(aEm<=-32. && aEm>-40.){
        float packedPane=-aEm-32.;
        float corner=floor(packedPane*.5);
        vWindow=vec2(mod(corner,2.),floor(corner*.5));
        vEm=packedPane-2.*corner;
        vPane=2.;
      }
      vLight = uLightVP * vec4(vPos, 1.0);
      gl_Position = uMVP * vec4(vPos, 1.0);
    }`;
  // Same lighting and fog as the city, with three canonical pose buffers.
  const PED_GPU_VERT=VERT.replace('attribute vec3 aNrm;', 'attribute vec3 aNrm; attribute vec3 aNextPos; attribute vec3 aNextNrm; attribute vec3 aIdlePos; attribute vec3 aIdleNrm; uniform vec2 uPoseBlend; uniform vec3 uPoseOrigin; uniform vec2 uPoseYaw; uniform float uPoseScale;')
    .replace('vec3 n = normalize(aNrm);', `vec3 p = mix(aIdlePos,mix(aPos,aNextPos,uPoseBlend.x),uPoseBlend.y);
      vec3 q = mix(aIdleNrm,mix(aNrm,aNextNrm,uPoseBlend.x),uPoseBlend.y);
      vec3 wp = uPoseOrigin + uPoseScale*vec3(p.x*uPoseYaw.x+p.z*uPoseYaw.y,p.y,-p.x*uPoseYaw.y+p.z*uPoseYaw.x);
      vec3 n = normalize(vec3(q.x*uPoseYaw.x+q.z*uPoseYaw.y,q.y,-q.x*uPoseYaw.y+q.z*uPoseYaw.x));`)
    .replace('vPos = aPos;', 'vPos = wp;').replaceAll('vec4(aPos, 1.0)', 'vec4(wp, 1.0)');
  // Weighted deformation of a single static mesh, using 96 vec4 palette rows.
  // Reserve room for all existing lighting and camera vertex uniforms.
  const PED_SKIN_VERT=VERT.replace('attribute vec3 aNrm;', 'attribute vec3 aNrm; attribute vec4 aJoints; attribute vec4 aWeights; uniform vec4 uBones[96]; uniform vec3 uPoseOrigin; uniform vec2 uPoseYaw; uniform float uPoseScale;')
    .replace('vec3 n = normalize(aNrm);', `vec4 src=vec4(aPos,1.0);vec4 ns=vec4(aNrm,0.0);
      vec3 p=vec3(0.0),q=vec3(0.0);
      for(int j=0;j<4;j++){
        int k=int(aJoints[j])*3;
        vec4 r0=uBones[k],r1=uBones[k+1],r2=uBones[k+2];
        p+=aWeights[j]*vec3(dot(r0,src),dot(r1,src),dot(r2,src));
        q+=aWeights[j]*vec3(dot(r0,ns),dot(r1,ns),dot(r2,ns));
      }
      vec3 wp=uPoseOrigin+uPoseScale*vec3(p.x*uPoseYaw.x+p.z*uPoseYaw.y,p.y,-p.x*uPoseYaw.y+p.z*uPoseYaw.x);
      vec3 n=normalize(vec3(q.x*uPoseYaw.x+q.z*uPoseYaw.y,q.y,-q.x*uPoseYaw.y+q.z*uPoseYaw.x));`)
    .replace('vPos = aPos;', 'vPos = wp;').replaceAll('vec4(aPos, 1.0)', 'vec4(wp, 1.0)');
  const FRAG = `
    /* highp, not mediump: every uniform shared with VERT must carry the same
       precision there, and a vertex shader's default is highp. Adreno treats a
       mismatch as a link error and draws nothing at all. */
    precision highp float;
    uniform vec3 uFogCol; uniform float uNight; uniform vec3 uEye;
    uniform sampler2D uShadow; uniform float uShadowOn; uniform vec2 uShadowTexel; uniform float uFogK;
    uniform float uActor; uniform float uAlpha;
    uniform vec3 uSun;
    uniform vec3 uSunCol;
    /* LOCAL_NIGHT_LAMPS_UNIFORMS_BEGIN */
    uniform vec4 uNightLamps[4];
    /* LOCAL_NIGHT_LAMPS_UNIFORMS_END */
    /* weather lying on the surfaces: snow whitens what faces the sky, rain
       darkens and slicks the same faces. Both are fragment-only, so they do
       not join the shared-uniform precision rule. */
    uniform float uSnow; uniform float uSnowfall; uniform float uWet;
    uniform vec2 uRainImpact;
    /* the normal maps — brick, limestone, roof tile — and a switch, because a
       phone that cannot afford the taps can turn the relief off without
       losing anything else */
    uniform sampler2D uBrick; uniform sampler2D uStone; uniform sampler2D uTile;
    uniform float uBump;
    varying vec3 vCol; varying float vEm; varying vec3 vPos; varying float vFlat; varying float vPane; varying vec2 vWindow;
    varying vec4 vLight; varying vec3 vNrm;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float unpack(vec4 c) {
      return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
    }
    /* LOCAL_NIGHT_LAMPS_FUNCTION_BEGIN */
    vec3 localLamp(vec4 lamp, vec3 worldPos, vec3 normal) {
      if (lamp.w<=0.) return vec3(0.);
      vec2 offset=lamp.xy-worldPos.xz;
      float d2=dot(offset,offset);
      // z carries the post radius, or a signed facade axis (1 = x, 2 = z)
      // for a short-throw sconce. Block spill through the wall behind it.
      bool porch=abs(lamp.z)<=2.;
      float reach=porch?1.12:lamp.z;
      if (d2>=reach*reach) return vec3(0.);
      float height=porch?.25:.445;
      float dy=height-worldPos.y;
      vec3 lampRay=vec3(offset.x,dy,offset.y)*inversesqrt(max(.0001,d2+dy*dy));
      float fade=1.-d2/(reach*reach);
      float falloff=fade*fade/(1.+(porch?6.5:.85)*d2);
      if(porch)falloff*=1.-smoothstep(.07,.14,sign(lamp.z)*(abs(lamp.z)<1.5?offset.x:offset.y));
      falloff*=1.-smoothstep(height,1.75*height,worldPos.y);
      float surface=.24+.76*max(dot(normal,lampRay),0.);
      // The pole's warm reflection elongates towards the eye on wet paving.
      // The light pool is diffuse on walls, grass, and the low quality tier.
      float glint=0.;
      if (uBump>.5 && uWet>.01 && normal.y>.98 &&
          (abs(worldPos.y-.030)<.002 || abs(worldPos.y-.014)<.001)) {
        float facing=max(0.,dot(reflect(-lampRay,normal),normalize(uEye-worldPos)));
        glint=uWet*(.55*pow(facing,14.)+1.25*pow(facing,96.));
      }
      return vec3(1.,.73,.46)*lamp.w*falloff*(surface+glint);
    }
    /* LOCAL_NIGHT_LAMPS_FUNCTION_END */
    float lit(vec3 p, float slope) {
      if (uShadowOn < 0.5) return 1.0;
      /* a walker and a car are drawn into the shadow map so the street keeps
         their shadows, but they must not read that map back: their own panes
         and panels sit a few millimetres apart, and the map tears the surface
         into slivers */
      if (uActor > 0.5) return 1.0;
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
      // Fade to ambient visibility before the PCF taps reach the edge.
      vec2 margin = min(p.xy, vec2(1.0)-p.xy);
      float coverage = smoothstep(2.0*uShadowTexel.x, .06, min(margin.x,margin.y));
      return mix(1.0, smoothstep(.30, .92, sum / 9.0), coverage);
    }
    /* the tangent frame of a box face. Walls take a vertical tangent so a
       course stays level on every facade; roofs and the ground take the x
       axis. Nothing here branches on a varying, so the sampler keeps the
       derivatives it needs to pick a mip. */
    void frame(vec3 n, vec3 pos, out vec3 t, out vec3 b, out vec2 uv) {
      if (abs(n.y) > 0.42) {
        // A horizontal soffit has no azimuth. Project east into its plane
        // instead of normalizing a zero cross product on its underside.
        t = normalize(vec3(1.,0.,0.)-n*n.x);
        b = cross(t,n);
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
      float emission = vEm;
      // Fading road actors retain emissive data packed beside their shadow
      // coverage. Decode it for smooth color blending; only the shadow pass
      // uses the coverage threshold as a dither mask.
      if (uActor > 0.5 && emission >= 4.0) emission = fract(emission) * 5.0 - 1.0;
      bool passenger = uActor > 2.5 && abs(emission - 3.08) < .01;
      if(passenger) emission=0.;
      float em = max(emission, 0.0);
      // A static road ribbon stores the transverse coordinate in the
      // snow-shedding channel. Never interpret a fading actor as pavement.
      bool ploughed=uActor<.5 && emission<=-1.99;
      float shed = ploughed ? .72 : max(-emission, 0.0);
      vec3 c = vCol * sh + vec3(1.0, 0.78, 0.42) * (em * uNight * 1.15);
      // Brake and indicator lenses retain their hue under night lighting.
      // Keep neutral headlamps and the separate signal marker unchanged.
      if (uActor > .5 && uActor < 1.5 && em > .45 && em < 2. && vCol.r > 2. * vCol.b) {
        vec3 lens = vCol / max(.001,vCol.r);
        c = vCol * sh + lens * em * (.32 + .39 * uNight);
      }
      /* Only the unique active traffic-signal marker replaces the warm glow. */
      if (uActor > 0.5 && emission >= 3.4 && emission < 3.6) {
        vec3 signalColor = vCol / max(max(vCol.r, vCol.g), max(vCol.b, 0.001));
        c = vCol * sh + signalColor * (uNight * 0.65);
      }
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
      float rangeToEye = length(vPos-uEye);
      float street=(1.-smoothstep(1.,5.,uEye.y))*(1.-vFlat);
      bool pane = vPane > .99 && uActor < .5 && vFlat < .5;
      // The authored RGB is already display-referred. Lift only near, dim
      // diffuse surfaces before relief, wetness, snow and fog. Preserve the
      // moonlit roofline, traffic lenses, black glass and emissive lettering.
      if (uNight>.01 && em<.01 && vFlat<.5 && uActor<2.5 && !pane && vPane>-.99) {
        float nearby=street*(1.-smoothstep(3.,11.,rangeToEye));
        float dark=1.-smoothstep(.075,.32,dot(c,vec3(.21,.72,.07)));
        float low=1.-smoothstep(.45,1.45,vPos.y);
        float facing=clamp(dot(n,V),0.,1.);
        vec3 bounce=min(vec3(.175),vCol*.91+vec3(.046))*vec3(.83,.91,1.);
        if(uActor>1.5){
          // Keep clothing, eyes and the unlit cheek distinct while facing
          // away from the moon. Never relight a cabin or lobby occupant.
          bounce=min(vec3(.19),vCol*1.55+vec3(.033))*vec3(1.,.975,.95)*(.74+.26*facing);
        }
        c+=bounce*(nearby*dark*low*uNight);
        // The ungraded path has no contrast curve. Preserve a little of
        // the reflective road paint above rain-darkened asphalt on both
        // paths, including when a lane stripe lies in a building shadow.
        if(up>.98 && abs(vPos.y-.038)<.002 && abs(emission+.2)<.01)
          c+=nearby*uNight*vec3(.116,.115,.104);
        /* LOCAL_NIGHT_LAMPS_APPLY_BEGIN */
        if (vPos.y<.79 && (uActor<.5 || street>.01)) {
          vec3 pool=localLamp(uNightLamps[0],vPos,n)+localLamp(uNightLamps[1],vPos,n)
                   +localLamp(uNightLamps[2],vPos,n)+localLamp(uNightLamps[3],vPos,n);
          vec3 surface=clamp(vec3(.22)+3.6*vCol,.24,1.);
          c+=uNight*surface*pool/(1.+pool*.85);
        }
        /* LOCAL_NIGHT_LAMPS_APPLY_END */
      }
      // Indirect skylight reaches vertical surfaces even inside the shadow map.
      if (uActor < .5 && vFlat < .5 && !pane) {
        float wall = 1.0-smoothstep(.02,.25,abs(n.y));
        c += vCol * wall * (vec3(.39,.45,.53) + vec3(.90,.96,1.05)*(1.0-sh)) * (1.0-uNight);
      }
      float axial = max(max(abs(n.x), abs(n.z)), abs(n.y));
      // Align tile courses with the eaves on pitched terracotta roofs.
      bool pitched = up > .55 && up < .995 && vCol.r > vCol.b * 1.25 && vPos.y > .12;
      if (uBump > 0.5 && vFlat < 0.5 && uActor < .5 && !pane && (up < .96 || pitched)) {
        float relief = (1.0-smoothstep(15.0,46.0,rangeToEye)) * (pitched ? 1.0 : max(smoothstep(.97,.995, axial), 1.0-smoothstep(.02,.08,abs(n.y))));
        if (relief > .01) {
          vec3 t, b; vec2 uv;
          if (pitched) {
            t = normalize(cross(vec3(0.,1.,0.),n));
            b = cross(n,t);
            uv = vec2(dot(vPos,t),vPos.y/length(n.xz))*4.;
          } else frame(n, vPos, t, b, uv);
          vec3 nmv; float k;
          /* the branch is uniform across a face — every triangle of this city
             carries one normal — so the sampler keeps its derivatives and one
             tap is enough */
          if (up > .55) {
            vec4 clay = texture2D(uTile, uv);
            nmv = clay.xyz * 2.0 - 1.0; k = .6;
            // Variation between fired clay courses, anchored to roof space.
            vec2 course = floor(uv*vec2(4.0,5.0));
            float firing = hash(course)-.5;
            c *= 1.0+vec3(.30,.19,.12)*firing*relief*(1.0-smoothstep(3.0,12.0,rangeToEye));
            // Keep the baked joint shadows legible under diffuse light.
            c *= 1.0 + (clay.a - .68) * relief;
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
      // View-dependent highlights. The normal is used for the dot product,
      // not as a substitute for the eye vector in the half direction.
      vec3 H = normalize(uSun + V);
      float spec = pow(max(dot(nn, H), 0.0), 42.0) * (0.22 + em * 0.55);
      c += vec3(1.0, .95, .86) * spec * sh * (1.0 - vFlat) * (1.0 - uNight * .7);
      float rim = pow(1.0 - max(dot(nn, V), 0.0), 3.0);
      if(uActor>.5 && abs(emission+.72)<.01){
        vec3 ray=reflect(-V,nn);
        float skyBand=smoothstep(-.05,.11,ray.y);
        vec3 reflected=mix(vec3(.051,.055,.061),uFogCol,skyBand);
        float coat=pow(max(dot(nn,H),0.),118.);
        c=mix(c,reflected*(1.-.78*uNight),.07+.33*rim);
        c+=vec3(.69,.65,.59)*coat*sh*(1.-uNight);
      }
      c += uFogCol * rim * 0.12 * (1.0 - vFlat);
      if (pane || (uActor > .5 && vPane < -.99)) {
        vec3 ray = reflect(-V,n);
        float sky = smoothstep(-.19,.24,ray.y);
        vec3 horizon = mix(vec3(.12,.16,.19),uFogCol,sky);
        vec3 reflection = mix(horizon,vec3(.27,.53,.78),smoothstep(.05,.8,ray.y));
        // Approximate distant rooflines in reflected direction space. The
        // horizontal coordinate is continuous across the camera yaw seam.
        float az = dot(ray.xz,vec2(12.0,9.0));
        float block = floor(az);
        float height = -.035 + .105 * fract(block * .618 + .37);
        float silhouette = 1.0-smoothstep(height-.012,height+.012,ray.y);
        float nearGlass = 1.0-smoothstep(4.0,14.0,rangeToEye);
        reflection = mix(reflection,vec3(.21,.30,.39),silhouette*nearGlass*.82);
        // Broken bands of reflected sky above the neighbouring roofline.
        float veil = smoothstep(.015,.16,ray.y)*(1.0-smoothstep(.22,.6,ray.y));
        reflection += vec3(.14,.125,.095)*veil*nearGlass;
        // Break the reflected skyline into narrow, warm window bands.
        // Soften the reflected panes in both axes. Backlit display glass
        // shows much less of the opposite building than a dark window.
        vec2 roomGrid=vec2(az*5.,ray.y*97.);
        vec2 paneEdge=abs(fract(roomGrid)-.5);
        float slit=1.-smoothstep(.10,.48,max(paneEdge.x,paneEdge.y));
        float light=step(.68,hash(floor(roomGrid)))*slit*(1.-.85*smoothstep(.05,.46,em));
        reflection *= 1.0-.82*uNight;
        reflection += vec3(.40,.25,.12)*light*silhouette*nearGlass*uNight
                    * (1.0-smoothstep(.22,.55,abs(ray.y)));
        if(vPane>1.99 && pane && rangeToEye<10.){
          // Intersect a view ray with a shallow room behind this opening.
          // Curtains hang just behind the sash, furniture against the far wall.
          vec2 dir=vec2(dot(V,cross(vec3(0.,1.,0.),n)),V.y)/max(.18,dot(V,n));
          vec2 farUV=vWindow-dir*vec2(.65,.39);
          vec2 fabric=vWindow-dir*vec2(.055,.033);
          float lamp=smoothstep(.07,.27,emission);
          vec3 warm=vec3(1.,.66,.32)*lamp*uNight;
          float inset=min(min(farUV.x,1.-farUV.x),min(farUV.y,1.-farUV.y));
          vec3 room=(vec3(.095,.076,.056)*(1.-.86*uNight)+warm*.74)
                    *(.52+.48*smoothstep(-.02,.08,inset));
          float cabinet=(1.-smoothstep(.24,.27,farUV.y))*smoothstep(.36,.39,farUV.x);
          room*=1.-.68*cabinet;
          float fold=.76+.24*cos(fabric.x*92.);
          float edge=min(fabric.x,1.-fabric.x);
          float curtain=1.-smoothstep(.12,.15,edge-.16*pow(abs(fabric.y-.38),2.));
          vec3 cloth=mix(vec3(.59,.51,.405),vec3(.38,.47,.44),step(.03,emission));
          room=mix(room,fold*(cloth*(.62-.57*uNight)+warm*.35),curtain);
          float frame=min(min(vWindow.x,1.-vWindow.x),min(vWindow.y,1.-vWindow.y));
          room*=.47+.53*smoothstep(.0,.08,frame);
          c=mix(c,room,(1.-smoothstep(4.,10.,rangeToEye))*.92);
        }
        c = mix(c,reflection,(.24+.52*rim+.17*nearGlass)*(1.0-.75*min(em,1.0)*uNight));
        c += uSunCol * pow(max(dot(ray,uSun),0.0),96.0)*sh*.65;
      }
      if (uActor < .5 && vFlat < .5 && !pane) {
        // Soft contact shading at the foot of walls. Keep lamps luminous.
        c *= 1.0-.24*(1.0-smoothstep(.03,.24,vPos.y))*(1.0-abs(n.y))*(1.0-min(em,1.0));
        if (uBump > .5 && up > .98 && vPos.y < .05 && rangeToEye < 26.0) {
          // Independent scales in the stone normal map's spare alpha channel.
          vec2 uv = vPos.xz;
          float grit = texture2D(uStone,uv*.84).a-.625;
          float patch = texture2D(uStone,mat2(.14,.08,-.08,.14)*uv).a-.625;
          float grass = smoothstep(.015,.065,vCol.g-max(vCol.r,vCol.b));
          float closeGround = 1.0-smoothstep(8.0,26.0,rangeToEye);
          c *= 1.0 + (.45*grit+.30*patch)*closeGround;
          // Fragmented road aggregate fades before individual grains alias.
          if (abs(vPos.y-.030)<.002 && grass<.01) {
            float chips = texture2D(uStone,uv*6.4).a-.625;
            c *= 1.0+(.82*chips+.42*patch)*(1.0-smoothstep(2.0,9.0,rangeToEye));
          }
          // Interlocking paving joints with a sunward bevel, fading to
          // the district material before the grout becomes subpixel.
          if (abs(vPos.y-.014)<.001 && grass<.01) {
            vec2 tile = uv*vec2(16.0,24.0);
            tile.x += .5*mod(floor(tile.y),2.0);
            vec2 f = fract(tile);
            float joint = min(min(f.x,1.0-f.x),min(f.y,1.0-f.y));
            float edge = 1.0-smoothstep(.015,.073,joint);
            float light = smoothstep(.0,.065,min(f.x,f.y))*(1.0-smoothstep(.065,.14,joint));
            float nearPaving = 1.0-smoothstep(2.0,6.0,rangeToEye);
            c *= 1.0+nearPaving*(.095*(hash(floor(tile))-.5)-.28*edge+.09*light);
          }
          // Sun-bleached patches break up the repeating turf at walking height.
          if (grass > .01) {
            float turf = texture2D(uStone,uv*2.7).a-.625;
            // Broad lawn colour variation follows a different axis
            // from the fine grain so repeats do not form a checkerboard.
            float meadow = texture2D(uStone,mat2(.055,.032,-.032,.055)*uv).a;
            float cool = smoothstep(.49,.74,meadow+.4*turf);
            c *= mix(vec3(1.13,1.04,.85),vec3(.61,.79,.83),cool);
            // Ochre tips and deep green hollows share one stationary field.
            float straw = smoothstep(.02,.17,turf+patch*.65);
            c *= mix(vec3(.86,.95,.89),vec3(1.44,1.09,.73),straw)*grass*closeGround
               + vec3(1.0-grass*closeGround);
            c *= 1.0 + grass*closeGround*(.78*turf + vec3(.82,.48,.19)*patch);
          }
        }
      }
      /* weather on the surfaces: a wet street is darker and slicker, snow lies
         on whatever faces the sky, and roofs hold it long after the flakes
         stop. uSnow follows the board's own snow depth, so the two views agree
         about how much has fallen. */
      float flat2 = up * up;
      if (uWet > 0.002 && vFlat < .5 && em < .01) {
        bool roadPaint=uActor>.5 && abs(emission+.72)<.01;
        bool glass=pane || (uActor>.5 && vPane<-.99);
        bool hard=ploughed || roadPaint || glass ||
                  (uActor<.5 && (abs(vPos.y-.030)<.002 || abs(vPos.y-.014)<.001));
        // Cloth, foliage and masonry absorb rain. Only smooth surfaces
        // acquire a distinct reflected lobe. Keep signs and lamps legible.
        float absorb=glass ? 0. : (roadPaint ? .06 : (uActor>.5 ? .055 : .24));
        c *= 1.0-absorb*uWet*(.24+.76*flat2);
        if(hard){
          c += uSunCol * spec * sh * uWet * 1.72;
          c += uFogCol * flat2 * uWet * .05;
        }
        // Fresnel sky sheen concentrates in shallow depressions on wet asphalt.
        if (uActor < .5 && vFlat < .5 && up>.98 && abs(vPos.y-.030)<.002 && uBump>.5) {
          float pool = smoothstep(.54,.71,texture2D(uStone,vPos.xz*.41).a);
          float angle = 1.0-clamp(V.y,0.0,1.0);
          float sheen = angle*angle*angle*(.09+.37*pool)*uWet;
          c = mix(c,uFogCol,sheen*(1.0-smoothstep(12.0,30.0,rangeToEye)));
          // Each depression has a fixed impact phase in street coordinates.
          // Keep the entire ring within its cell to avoid clipped crests.
          if(uRainImpact.y>.001 && rangeToEye<4.0 && pool>.01){
            vec2 grid=vPos.xz*7.0;
            vec2 id=floor(grid);
            vec3 rnd=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973));
            rnd+=dot(rnd,rnd.yzx+33.33);
            vec2 offset=fract((rnd.xx+rnd.yz)*rnd.zy);
            float age=fract(uRainImpact.x+fract(rnd.x*rnd.z));
            float radius=length(fract(grid)-.5-(offset-.5)*.32);
            float crest=1.0-smoothstep(.008,.045,abs(radius-.29*age));
            float fade=(1.0-smoothstep(1.0,4.0,rangeToEye))*smoothstep(.0,.08,age)*(1.0-age);
            c+=vec3(.15,.19,.23)*crest*fade*pool*uRainImpact.y*uWet;
          }
        }
      }
      if (uSnow>.002 && up>.2 && uActor<.5 && !pane && em<.01 && shed<.999) {
        // Drift and melt follow the same world-anchored ridges. Ploughed
        // streets shed snow, while turf and shaded roof courses retain it.
        vec2 uv=mat2(.72,.34,-.34,.72)*vPos.xz + vPos.y*.22;
        float drift=0.,grain=0.;
        if(uBump>.5){
          drift=texture2D(uStone,uv*.084).a-.625;
          grain=texture2D(uStone,uv*1.31).a-.625;
        }
        float slopeMask=smoothstep(.20,.93,up);
        float retention=clamp(1.-shed,0.,1.);
        // Low windrows build up along paving, with dirty slush on asphalt.
        float slush=smoothstep(.55,.7,shed);
        float slushGrain=smoothstep(-.075,.095,drift+.4*grain);
        retention*=mix(1.,.32+.99*slushGrain,slush);
        if(ploughed){
          float verge=abs(emission+2.5)*2.;
          float bank=smoothstep(.72,.99,verge+drift*.48+grain*.14);
          // Wheel paths clear two strips per lane. Break up the compacted
          // strip between them and fade the pattern before it aliases.
          float path=abs(abs(verge-.5+drift*.055)-.185);
          float tracks=1.-smoothstep(.032,.096,path+grain*.035);
          float compact=mix(.24+.27*slushGrain,.045,tracks*(.83+.14*slushGrain));
          retention=mix(retention,compact,1.-smoothstep(2.,6.,rangeToEye));
          retention=mix(retention,.94,bank);
        }
        float powder=clamp(uSnow+drift*.86+grain*.42+(1.-sh)*.22,0.,1.);
        float cover=mix(uSnow,smoothstep(.1,.82,powder),.73)*smoothstep(0.,.26,uSnow);
        cover=mix(cover,1.,smoothstep(.72,.96,uSnow));
        cover*=slopeMask*retention*.995;
        float facing=max(0.,dot(nn,uSun));
        vec3 snowC=mix(vec3(.785,.825,.875),vec3(.21,.26,.38),uNight);
        snowC*=.57+.20*sh+.23*sh*facing+.26*drift+.14*grain;
        if(uBump>.5 && rangeToEye<6. && cover>.01){
          // Powder breaks into fine ridges around paving and compressed
          // tracks. Retain the cool diffuse colour in shadow and make
          // only a few sun-facing grains sparkle as the eye moves.
          float crystals=texture2D(uStone,uv*5.7).a;
          float detail=1.-smoothstep(1.1,6.,rangeToEye);
          float sparkle=smoothstep(.78,.93,crystals)*pow(max(0.,dot(H,n)),8.);
          snowC+=detail*(.19*(crystals-.625)*vec3(.84,.9,1.)
                 +.42*sparkle*sh*uSunCol*(1.-slush));
        }
        snowC+=vec3(.04,.023,.004)*slush;
        snowC+=uNight*min(vec3(.21),.55*c);
        c=mix(c,snowC,cover);
      }
      // Indoor material response is independent of outdoor light and rain.
      if(uActor>2.5 && !passenger){
        float wallGap=uActor>3.5?min(1.4-abs(vPos.x),1.35-abs(vPos.z)):min(.685-abs(vPos.x),.945-abs(vPos.z));
        float corner=1.0-smoothstep(.0,.13,max(0.,wallGap));
        float low=1.0-smoothstep(.0,.12,vPos.y);
        vec2 uv=vec2(dot(vPos.xz,vec2(.74,.67)),vPos.y+vPos.z*.27);
        float grain=texture2D(uStone,uv*3.1).a-.625;
        float timber=texture2D(uStone,uv*vec2(4.,.23)).a-.625;
        float pool=1.-smoothstep(.0,.65,length(vec2(vPos.x,mod(vPos.z+.305,.61)-.305)));
        if(uActor>3.5)pool=1.-smoothstep(.0,.68,length(mod(vPos.xz+vec2(.48,.45),vec2(.96,.90))-vec2(.48,.45)));
        c=vCol*(.79+.41*pool+.29*grain+.31*timber)*(1.-.48*corner*low);
        if(uActor>4.5){
          // Recessed aisle lamps and spill from the proscenium. Keep the
          // audience dim and model the folds of the front curtain.
          float stage=1.-smoothstep(-1.17,-.78,vPos.z);
          float lamp=1.-smoothstep(.0,.24,length(vec2(abs(vPos.x)-.17,mod(vPos.z+.142,.18)-.09)));
          float key=max(0.,dot(n,normalize(vec3(-.44,.76,.53))));
          float velvet=smoothstep(.04,.21,vCol.r-vCol.g);
          float sheen=pow(1.-clamp(abs(dot(n,V)),0.,1.),3.);
          vec3 warm=vec3(1.,.81,.61);
          vec3 light=mix(vec3(.48,.44,.49),vec3(.83,.71,.64),stage);
          light+=warm*(key*.37+lamp*.46*low+.13*pool);
          c=vCol*light*(1.+.27*grain+.17*timber)+velvet*sheen*vec3(.11,.044,.026);
          c*=1.-.33*low*(1.-lamp);
          vec2 offset=(vPos.xz-vec2(0.,-1.108))*vec2(7.,13.);
          if(uActor>5.5&&abs(vPos.y-.14)<.002)c*=.46+.54*smoothstep(.1,1.,dot(offset,offset));
        }
        c+=vec3(1.,.89,.68)*em*.84;
      }else if(uActor>1.5){
        // Soft wrap at the light terminator and a warm bounce on exposed skin.
        float skin=smoothstep(.025,.105,vCol.r-vCol.b)*step(vCol.g,vCol.r);
        float wrap=clamp(.45-.55*dot(n,uSun),0.,1.);
        c+=vCol*wrap*vec3(.39,.30,.24)*(1.-uNight);
        c+=skin*vec3(.106,.044,.024)*(wrap+.18)*(1.-uNight*.85);
        c+=vec3(.095,.106,.12)*rim*(1.-skin*.57);
      }
      float fog=clamp((rangeToEye-46.)*uFogK/130.,0.,1.);
      // Keep the crossing in front of the player clear. The denser part
      // of the mist settles below the roofline without tinting flat UI.
      float mist=clamp((uFogK-1.-1.1*uSnowfall)/2.2,0.,1.);
      float layer=1.-.56*smoothstep(.4,3.8,vPos.y);
      fog+=(1.-fog)*street*(.19*smoothstep(7.,41.,rangeToEye)+
            .72*mist*layer*smoothstep(2.8,23.,rangeToEye));
      fog+=(1.-fog)*street*uSnowfall*.72*smoothstep(2.4,26.,rangeToEye);
      fog=clamp(fog*(1.-vFlat),0.,1.);
      gl_FragColor = vec4(mix(c, uFogCol, fog), uActor > 0.5 ? uAlpha : 1.0);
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
        img.data[o + 3] = kind==='stone' ?
          64+96*hash(x,y)+60*vnoise(x/S,y/S,32)+35*vnoise(x/S,y/S,7) :
          kind==='tile' ? 77 + 130*at(0,0) + 52*hash(Math.floor(x*8/S),Math.floor(y*7/S)) : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* depth only, packed into an RGBA8 target so it runs on every WebGL1 device */
  const DEPTH_VERT = `
    ${CANOPY}
    attribute vec3 aPos; attribute float aEm;
    uniform mat4 uLightVP;
    varying float vDepth; varying float vEmission;
    void main() {
      vec4 p = uLightVP * vec4(canopyPosition(aPos,aEm), 1.0);
      vDepth = p.z / p.w * 0.5 + 0.5;
      vEmission = aEm == -8.0 ? 0.0 : aEm;
      gl_Position = p;
    }`;
  const DEPTH_FRAG = `
    precision highp float;
    uniform float uDynamic;
    varying float vDepth; varying float vEmission;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec4 pack(float d) {
      vec4 e = vec4(1.0, 255.0, 65025.0, 16581375.0) * d;
      e = fract(e);
      e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
      return e;
    }
    void main() {
      if (uDynamic > 0.5 && vEmission >= 4.0) {
        float coverage = (floor(vEmission) - 4.0) / 32.0;
        if (hash(floor(gl_FragCoord.xy)) >= coverage) discard;
      }
      gl_FragColor = pack(clamp(vDepth, 0.0, 1.0));
    }`;

  /* one unit box drawn many times: the crowd, the rain, the snow */
  const INST_VERT = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol;
    attribute vec3 aOff; attribute vec3 aSize; attribute vec3 aTint;
    attribute float aYaw;
    uniform mat4 uMVP; uniform vec3 uSun; uniform vec3 uSunCol;
    uniform vec3 uSky; uniform vec3 uGround; uniform float uFlat;
    varying vec3 vCol;
    vec3 turn(vec3 v) {
      float c = cos(aYaw), s = sin(aYaw);
      return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
    }
    void main() {
      /* each part is a box on its own, turned to the heading of whoever it
         belongs to: a walker facing north and one facing east used to be the
         same seven axis-aligned blocks */
      vec3 w = turn(aPos) * aSize + aOff;
      vec3 n = turn(aNrm);
      float d = max(dot(normalize(n), uSun), 0.0);
      vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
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
    uniform float uNight; uniform float uTime; uniform float uCloud; uniform vec2 uCloudDrift; uniform float uFlash; uniform float uStars;
    uniform float uMist;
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
      vec3 c = mix(uLow, uTop, pow(h, .62));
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
          c += vec3(.88, .92, 1.0) * (1.-smoothstep(.0,.17,length(f))) * uNight * tw * 1.7 * uStars;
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
        vec2 p = dir.xz / dir.y * .85 - uCloudDrift*.12;
        float n = fbm(p * 1.1);
        float m = smoothstep(.47, .76, n) * smoothstep(.004, .10, dir.y) * uCloud;
        // Dense cloud cores absorb more light than their scattering edges.
        float core = smoothstep(.55,.84,n);
        float lit = .67 + .33*sd*sd - .55*core;
        lit += .25*pow(sd,8.0)*(1.0-core);
        vec3 cc = mix(vec3(.62, .67, .74), vec3(1.0, .96, .89), lit) * (1.0 - uNight * .70);
        c = mix(c, cc, clamp(m, 0.0, .95));
      }
      // Distant cloud banks retain a shaded underside at street level.
      if (dir.y>.006 && uCloud>.01) {
        vec2 drift = -uCloudDrift*.048;
        float bank = fbm(dir.xz*4.8 + vec2(dir.y*6.0,dir.y*3.0) + drift);
        float crest = .025 + .24*smoothstep(.39,.79,bank);
        float body = smoothstep(.008,.045,dir.y)*(1.0-smoothstep(crest-.04,crest,dir.y));
        vec3 tone = mix(vec3(.39,.47,.59),vec3(.98,.92,.82),smoothstep(.0,.13,dir.y)+.16*sd);
        c = mix(c,tone*(1.0-.84*uNight),body*uCloud*.67);
      }
      // Low sun colours the horizon most strongly towards the light.
      float dusk = above*(1.0-smoothstep(.04,.40,uSunDir.y));
      c += vec3(.32,.115,.028)*dusk*(.25+.75*sd*sd)*(1.0-smoothstep(.0,.4,abs(dir.y)));
      /* Sofia lights its own cloud base: a warm band over the roofs */
      float band = (1.0 - smoothstep(0.0, .34, abs(dir.y))) * uNight;
      c += vec3(1.0, .70, .38) * band * .16;
      // Layered horizon haze. Distant ridge silhouettes stay fixed to
      // the southern azimuth as the player turns toward Vitosha.
      float south = smoothstep(.24,.91,dir.z);
      if (south>.0 && dir.y<.24) {
        float a = dir.x*6.0;
        float ridge = .032+.084*noise(vec2(a,1.3))+.026*noise(vec2(a*4.0,1.1));
        float bank = 1.0-smoothstep(ridge-.003,ridge+.003,dir.y);
        float foot = 1.0-smoothstep(.015,.095,dir.y);
        c = mix(c,mix(vec3(.28,.39,.51),uLow,.38+.39*foot)*(1.0-.77*uNight),bank*south*.8);
      }
      // Fade the distant ridgeline and the lower cloud deck into street fog.
      c=mix(c,uLow,uMist*(1.-.68*smoothstep(.035,.65,dir.y)));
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
    uniform float uAOradius, uAOk, uNear, uFar, uTan, uAspect, uOrtho, uHalfH;
    uniform vec2 uPx;
    varying vec2 vUV;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 viewPos(vec2 uv, float d) {
      float z = (2.0 * uNear * uFar) / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear));
      vec2 n = uv * 2.0 - 1.0;
      if (uOrtho > .5) return vec3(n.x * uHalfH * uAspect, n.y * uHalfH, -mix(uNear,uFar,d));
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
      float rad = uAOradius / (2.0 * (uOrtho > .5 ? uHalfH : uTan * z));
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
  let contextLossListenerInstalled = false;
  /* the offscreen chain: scene texture -> bright pass -> blur -> composite */
  let skyProg = null, brightProg = null, blurProg = null, postProg = null;
  let skyLoc = null, brightLoc = null, blurLoc = null, postLoc = null;
  let quadBuf = null, sceneTex = null, sceneFBO = null, sceneRB = null;
  let sceneDepthTex = null, depthTexOK = false, ssaoOK = false, ssao = true;
  const aoTex = [null, null], aoFBO = [null, null];
  let aoW = 0, aoH = 0, aoProg = null, aoLoc = null;
  let bloomTex = [null, null], bloomFBO = [null, null];
  const qualityKey='sofianights.graphics.v1';
  const tiers=['auto','low','high'];
  let quality='auto',resolutionCap=1.5,slowResolution=0,fastResolution=0;
  try{
    const saved=localStorage.getItem(qualityKey);
    if(tiers.includes(saved))quality=saved;
  }catch(e){/* storage unavailable */}
  function setQuality(value){
    if(!tiers.includes(value)||value===quality)return;
    quality=value;
    resetQualityWindow();
    resolutionCap=1.5;
    // Only undo performance reductions. A failed framebuffer or blank-scene
    // fallback remains disabled regardless of the user's detail preference.
    if(autoPostOff&&rung<2&&postProg)postOK=true;
    if(autoBumpOff)bump=true;
    autoPostOff=autoBumpOff=false;
    try{localStorage.setItem(qualityKey,value);}catch(e){}
  }
  let autoPostOff=false,autoBumpOff=false;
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
    // A real street-level or close-up camera can legitimately face an empty
    // sky, a wall or a vehicle. Judge only the overview, where a flat frame
    // means the graded path failed to draw the city.
    if(firstPerson()||cam.dist<12)return;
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
  /* Landmark meshes, from game/assets/models (tools/make-landmarks.py). They
     are fetched the first time a landmark of that type is actually built, so a
     player who never raises a cathedral never downloads one. */
  const MODELS = {}, modelPending = {};
  const MODEL_FILES = SofiaAssets.landmarkFiles;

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
  let boxV = null, instOff = null, instSize = null, instTint = null, instYaw = null, instN = 0;
  const instOffA = [], instSizeA = [], instTintA = [], instYawA = [];
  let wxBuf = null, wxV = [], wxN = 0, flash = 0, onTap = null;
  const lightVP = new Float32Array(16);
  const cam = { yaw: Math.PI / 4, pitch: Math.PI / 6, dist: 52, tx: 48, ty: 1.2, tz: 48, persp: false };
  function updateWalkCamera(dt){
    if(!firstPerson())return;
    if(typeof document!=='undefined'&&document.hidden)SofiaWalk.suspend();
    else SofiaWalk.update(dt);
    const p=SofiaWalk.pose,cp=Math.cos(p.pitch);
    cam.tx=p.x+Math.sin(p.heading)*cp;cam.tz=p.y-Math.cos(p.heading)*cp;
    if(indoor()){cam.tx=SofiaWalk.room.x+Math.sin(p.heading)*cp;cam.tz=SofiaWalk.room.y-Math.cos(p.heading)*cp;}
    cam.ty=p.height-Math.sin(p.pitch);cam.yaw=-p.heading;cam.pitch=p.pitch;
    cam.dist=28;cam.persp=true;
  }
  const pedestrianBodyRadius=.4228793029416457*WorldScale.pedestrianMeshScale*.96;
  function pedestrianCameraBlocked(renderer,x,y,r){
    if(!renderer||typeof renderer.nearPeds!=='function')return false;
    const maxActorRadius=pedestrianBodyRadius*1.1+.01;
    for(const p of renderer.nearPeds(x,y,r+maxActorRadius)){
      if(!p||p.state==='inside'||p.state==='dormant'||p.gone||p.boarding)continue;
      const actorRadius=pedestrianBodyRadius*(p.hgt||1);
      if(Math.hypot(p.x-x,p.y-y)<r+actorRadius+.01)return true;
    }
    return false;
  }
  function enterFirstPerson(){
    if(!game||!renderer||firstPerson())return false;
    const x=outerNetwork?cam.tx:Math.max(.15,Math.min(GRID-.15,cam.tx));
    const y=outerNetwork?cam.tz:Math.max(.15,Math.min(GRID-.15,cam.tz));
    const clearDisc=(a,b,r)=>renderer.walkableDisc(a,b,r,outerNetwork,true)&&!(outerNetwork&&OuterTransit.poleAt(a,b,r));
    const nearBoard=(a,b)=>a>=-2&&b>=-2&&a<=GRID+2&&b<=GRID+2;
    const spawnStructures=[...(game.buildings||[]),...((game.rival&&game.rival.buildings)||[])].filter(q=>{
      const def=BUILDINGS[q.type]||{};return q.cat!=='park'&&q.cat!=='deco'&&def.art!=='tree';
    });
    const routeClear=(a,b)=>{
      if(outerNetwork&&!nearBoard(a,b))return clearDisc(a,b,WorldScale.walkingRadius);
      if(!clearDisc(a,b,WorldScale.walkingRadius)||!renderer.walkPropDisc(a,b,WorldScale.walkingRadius,true))return false;
      return !(game.rival&&game.rival.buildings&&game.rival.buildings.some(q=>WalkCamera.discHitsRect(a,b,WorldScale.walkingRadius,q)));
    };
    const world={
      walkable(a,b){
        if(!renderer.walkable(a,b))return false;
        return !(game.rival&&game.rival.buildings.some(q=>a>=q.x&&a<q.x+(q.w||1)&&b>=q.y&&b<q.y+(q.h||1)));
      },
      boardable:(x,y,id)=>SofiaRide.near(x,y,id,routeClear),
      footSurface(x,y){
        const env=game.environment;
        const outside=outerNetwork&&!OuterStreets.central(x,y);
        const edge=outside?null:StreetGeometry.frontage(x,y);
        const hard=outside?outerNetwork.onRoad(x,y,.065):
          StreetGeometry.custom(game,Math.floor(x),Math.floor(y))||
          (edge&&edge.gap<=StreetGeometry.sidewalk(edge.segment.r))||renderer.onTrack(x,y);
        if(env?.snow>(hard ? .68 : .22))return 'snow';
        if(hard&&env?.wet>.32)return 'wet';
        return hard?'paving':'grass';
      },
      rideVehicle:SofiaRide.vehicle,
      ridePathClear(from,to){
        // GTFS shapes can differ from the physical streets. Sweep the
        // camera against both central placement and exterior footprints.
        const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/.06));
        for(let i=1;i<=count;i++){
          const x=lerp(from.x,to.x,i/count),y=lerp(from.y,to.y,i/count);
          const r=WorldScale.walkingRadius;
          if(outerNetwork&&!nearBoard(x,y)){
            // The rendered road/rail deck may cross a water polygon.
            // This exception is for seated passengers only, never exits.
            if(Math.min(x,y)<OuterStreets.min+r||Math.max(x,y)>OuterStreets.max-r||
               outerNetwork.wallAt(x,y,r)||OuterTransit.poleAt(x,y,r)||
               (outerNetwork.waterAt(x,y,r)&&!outerNetwork.onRoad(x,y,0)))return false;
          }else if(!clearDisc(x,y,r)||world.blockedDisc(x,y,r))return false;
        }
        return true;
      },
      exitPoint:(car,clear)=>SofiaRide.exitPoint(car,clear,routeClear),
      roomClear:typeof Apartment==='undefined'?null:Apartment.clear,
      roomHeight:room=>room.area==='stairs'?Apartment.elevation(room):0,
      roomTransition:(room,area)=>Apartment.transition(room,area),
      entranceValid(e){
        const q=game.buildings.includes(e.b)&&renderer.entranceOf(e.b);
        return q&&q.x===e.x&&q.y===e.y;
      },
      entranceAt(x,y){
        for(const b of game.buildings){
          if(x<b.x-.75||y<b.y-.75||x>b.x+b.w+.75||y>b.y+b.h+.75)continue;
          const e=renderer.entranceOf(b);
          if(!e||Math.hypot(x-e.ax,y-e.ay)>.55||(x-e.x)*e.ux+(y-e.y)*e.uy<=0)continue;
          let valid=true;
          for(let i=1;i<=8;i++){
            const a=lerp(x,e.ax,i/8),z=lerp(y,e.ay,i/8);
            if(!routeClear(a,z)||renderer.onCarriageway(a,z)||renderer.onTrack(a,z)||renderer.vehicleAt(a,z,WorldScale.walkingRadius)){valid=false;break;}
          }
          if(valid)return e;
        }
        return null;
      },
      walkableDisc:clearDisc,
      spawnClearance(a,b){
        let nearest=Infinity;
        for(const q of spawnStructures){
          const x=Math.max(q.x,Math.min(a,q.x+(q.w||1))),y=Math.max(q.y,Math.min(b,q.y+(q.h||1)));
          nearest=Math.min(nearest,Math.hypot(a-x,b-y));
        }
        return nearest;
      },
      openHeading(a,b,preferred){
        if(!nearBoard(a,b))return preferred;
        const radius=WorldScale.walkingRadius;
        const canOccupy=(x,y)=>clearDisc(x,y,radius)&&renderer.walkPropDisc(x,y,radius,true)&&
          !(game.rival&&game.rival.buildings&&game.rival.buildings.some(q=>WalkCamera.discHitsRect(x,y,radius,q)));
        const planAt=heading=>renderer.walkCrossingPlan(a,b,Math.sin(heading),-Math.cos(heading),radius,3.2,canOccupy,outerNetwork);
        let roadDistance=Infinity;
        for(let d=.06;d<=1.2;d+=.06){const x=a+Math.sin(preferred)*d,y=b-Math.cos(preferred)*d;if(renderer.walkCrossingIntersects(a,b,x,y,radius)){roadDistance=d;break;}}
        if(roadDistance>1.2||planAt(preferred))return preferred;
        // A legal spawn can face diagonally into a wide corridor where the
        // straight crossing has no safe far-side point. Try the nearest
        // directions with a complete swept crossing route before leaving it
        // aimed at a dead end; movement still requires the live reservation.
        const increment=Math.PI/32;
        for(let i=1;i<=8;i++)for(const sign of [-1,1]){
          const heading=preferred+sign*i*increment;
          if(planAt(heading))return heading;
        }
        return preferred;
      },
      walkPropDisc:(a,b,r)=>renderer.walkPropDisc(a,b,r,true),
      blockedDisc:(a,b,r)=>!!(game.rival&&game.rival.buildings&&game.rival.buildings.some(q=>WalkCamera.discHitsRect(a,b,r,q))),
      vehicleAt:(a,b,r)=>(nearBoard(a,b)&&renderer.vehicleAt(a,b,r))||!!(outerNetwork&&OuterTransit.vehicleAt(a,b,r)),
      onCarriageway:(a,b)=>outerNetwork&&!OuterStreets.central(a,b)?outerNetwork.onRoad(a,b):renderer.onCarriageway(a,b),
      onTrack:(a,b)=>nearBoard(a,b)&&renderer.onTrack(a,b),
      frontage:(a,b)=>StreetGeometry.frontage(a,b),
      pedestrianAt:(a,b,r)=>pedestrianCameraBlocked(renderer,a,b,r),
      walkRouteRevision:()=>`${game.roadRevision}:${game.citizenRevision||0}:${!!outerNetwork}`,
      walkRoute(from,target){
        const avoid=target.avoidCrossings===true;
        const hazard=(x,y)=>(nearBoard(x,y)&&(renderer.onCarriageway(x,y)||renderer.onTrack(x,y)))||
          !!outerNetwork&&outerNetwork.onRoad(x,y,WorldScale.walkingRadius);
        let anchors=[],reach=4;
        if(target.id==='player-home'){
          const home=Apartment.home(game,renderer);
          if(!home)return null;
          target={x:home.e.ax,y:home.e.ay};
          reach=.25;
        }else if(target.id?.startsWith('building:')){
          const b=game.buildings.find(b=>'building:'+b.id===target.id);
          if(!b||b.state==='build')return null;
          const e=renderer.entranceOf(b);
          target=e?{x:e.ax,y:e.ay}:renderer.doorOf(b);
          reach=e ? .25 : .75;
        }else if(target.id?.startsWith('platform:')){
          const stairs=StreetGeometry.platformPaths(target);
          if(stairs){
            anchors=stairs.map(path=>path[0]).filter(p=>routeClear(p.x,p.y)&&
              !renderer.onCarriageway(p.x,p.y)&&!renderer.onTrack(p.x,p.y));
            anchors.sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y));
            if(!anchors.length)return null;
          }
          reach=1;
        }
        for(let radius=0;radius<=reach&&!anchors.length;radius+=.25){
          const count=radius===0?1:16,candidates=[];
          for(let i=0;i<count;i++){
            const angle=i*2*Math.PI/count,x=target.x+Math.sin(angle)*radius,y=target.y+Math.cos(angle)*radius;
            if(!routeClear(x,y)||hazard(x,y))continue;
            candidates.push({x,y});
          }
          if(candidates.length){
            candidates.sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y));
            anchors=candidates;
          }
        }
        for(const anchor of anchors){
          if(avoid){
            // Use the time-sliced lattice even in the centre. Reject a swept
            // edge before it enters the search, not just its end points.
            const allowed=(a,b)=>!(nearBoard(a.x,a.y)||nearBoard(b.x,b.y))||
              !renderer.walkCrossingIntersects(a.x,a.y,b.x,b.y,WorldScale.walkingRadius);
            const clear=(x,y)=>routeClear(x,y)&&!hazard(x,y);
            return {search:OuterStreets.walkingPath(from,anchor,clear,()=>false,allowed),anchor};
          }
          if(outerNetwork&&(!OuterStreets.central(from.x,from.y)||!OuterStreets.central(anchor.x,anchor.y)))
            return {search:OuterStreets.walkingPath(from,anchor,routeClear,hazard),anchor};
          const path=renderer.pedRoute(from,anchor.x,anchor.y,routeClear);
          if(path.length)return {path,anchor,revision:world.walkRouteRevision()};
        }
        return null;
      },
      walkRouteClear(a,b,avoid=false){
        if(avoid&&(nearBoard(a.x,a.y)||nearBoard(b.x,b.y))&&
           renderer.walkCrossingIntersects(a.x,a.y,b.x,b.y,WorldScale.walkingRadius))return false;
        const distance=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.max(1,Math.ceil(distance/(avoid?.09:.12)));
        for(let i=1;i<=steps;i++){
          const t=i/steps,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
          if(!routeClear(x,y)||avoid&&outerNetwork?.onRoad(x,y,WorldScale.walkingRadius))return false;
        }
        return true;
      },
      walkCrossingIntersects:(a,b,c,d,r)=>(nearBoard(a,b)&&renderer.walkCrossingIntersects(a,b,c,d,r))||
        !!(outerNetwork&&outerNetwork.onRoad(c,d,r)),
      walkCrossingPlan:(a,b,dx,dy,r)=>renderer.walkCrossingPlan(a,b,dx,dy,r,3.2,(px,py)=>{
        // Moving pedestrians can briefly occupy the route, but the camera
        // checks its next physical step against them. Do not mistake a
        // temporary actor for the absence of a legal sidewalk crossing.
        if(!clearDisc(px,py,r)||!renderer.walkPropDisc(px,py,r,true))return false;
        return !(game.rival&&game.rival.buildings&&game.rival.buildings.some(q=>WalkCamera.discHitsRect(px,py,r,q)));
      },outerNetwork),
      createWalkCrossingActor:()=>({junctions:new Set(),walkCamera:true,state:'walk'}),
      reserveWalkCrossing(actor,a,b,movement){
        if(outerNetwork&&!OuterTransit.reserve(actor,movement))return false;
        if(Drivers.reservePedestrianCrossing(actor,a,b,movement,renderer))return true;
        if(outerNetwork)OuterTransit.release(actor);
        return false;
      },
      updateWalkCrossing(actor,occupied){
        Drivers.updatePedestrianCrossing(actor,!!occupied);
        if(!occupied&&outerNetwork)OuterTransit.release(actor);
      },
      releaseWalkCrossing(actor){
        Drivers.updatePedestrianCrossing(actor,false);
        if(outerNetwork)OuterTransit.release(actor);
      }
    };
    if(!SofiaWalk.start(world,x,y,-cam.yaw))return false;
    overview={...cam};gPts.clear();gPinch=gDrag=null;
    updateWalkCamera(0);
    return true;
  }
  function exitFirstPerson(){
    if(streetFrame)streetFrame.finish(null);
    if(!firstPerson())return;
    SofiaWalk.stop();if(overview)Object.assign(cam,overview);overview=null;
    gPts.clear();gPinch=gDrag=null;
  }
  function pedestrianRenderCoverage(p,x,z,cameraRadius=WorldScale.walkingRadius){
    const bodyRadius=pedestrianBodyRadius*(p.hgt||1);
    const fullyHidden=cameraRadius+bodyRadius+.01,fadeFrom=.48;
    const d=Math.hypot(p.x-x,p.y-z);
    const t=clamp((d-fullyHidden)/(fadeFrom-fullyHidden),0,1);
    return t*t*(3-2*t);
  }
  const dynV = [];
  const fadeV = [], fadeItems = [];
  let out = null, dynArr = new Float32Array(0);
  let fadeArr = new Float32Array(0), fadeBufferResource = null;
  function makeFadeBufferLifecycle(glProvider){
    let buffer=null;
    return {
      ensure(){
        const ctx=glProvider();
        if(!ctx||ctx.isContextLost())return null;
        let valid=false;try{valid=!!buffer&&ctx.isBuffer(buffer);}catch(e){}
        if(!valid)buffer=ctx.createBuffer();
        return buffer;
      },
      invalidate(){buffer=null;},
      dispose(){
        const ctx=glProvider();
        if(buffer&&ctx&&!ctx.isContextLost())try{if(ctx.isBuffer(buffer))ctx.deleteBuffer(buffer);}catch(e){}
        buffer=null;
      },
      get current(){return buffer;}
    };
  }
  function fadeBuffer(){
    if(!fadeBufferResource)fadeBufferResource=makeFadeBufferLifecycle(()=>gl);
    return fadeBufferResource.ensure();
  }
  function currentFadeBuffer(){return fadeBufferResource&&fadeBufferResource.current;}
  function releaseFadeBuffer(){if(fadeBufferResource){fadeBufferResource.dispose();fadeBufferResource=null;}}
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
  const nightLampUniforms = new Float32Array(LOCAL_NIGHT_LAMP_COUNT * 4);
  let nightLampRevision = '', nightLampSources = [], activeNightLampCount = 0;
  const lampBuckets=new Map(),lampCandidates=[],lampSlots=[];
  const lampCell=6;
  let lampCity=null,activePorchCount=0;
  let localNightLightingSupported = false, fragmentUniformLimit = 0;
  function fragmentWithoutNightLamps(source){
    return source
      .replace(/\/\* LOCAL_NIGHT_LAMPS_UNIFORMS_BEGIN \*\/[\s\S]*?\/\* LOCAL_NIGHT_LAMPS_UNIFORMS_END \*\//,'')
      .replace(/\/\* LOCAL_NIGHT_LAMPS_FUNCTION_BEGIN \*\/[\s\S]*?\/\* LOCAL_NIGHT_LAMPS_FUNCTION_END \*\//,'')
      .replace(/\/\* LOCAL_NIGHT_LAMPS_APPLY_BEGIN \*\/[\s\S]*?\/\* LOCAL_NIGHT_LAMPS_APPLY_END \*\//,'');
  }
  function indexNightLights() {
    const revision=game.citizenRevision+'/'+game.roadRevision+'/'+game.buildings.length;
    if(lampCity===game.buildings&&revision===nightLampRevision)return;
    lampCity=game.buildings;
    nightLampRevision=revision;
    lampBuckets.clear();nightLampSources.length=0;
    const source=(x,z,axis,power)=>{
      if(!Number.isFinite(x)||!Number.isFinite(z))return;
      const key=Math.floor(z/lampCell)*GRID+Math.floor(x/lampCell);
      let bucket=lampBuckets.get(key);
      if(!bucket){bucket=[];lampBuckets.set(key,bucket);}
      const light={x,z,axis,power,score:0,active:false};
      bucket.push(light);nightLampSources.push(light);
    };
    for(const b of game.buildings){
      if(b.rival||b.state==='build')continue;
      const kind=BUILDINGS[b.type]?.art||b.type,cx=b.x+b.w/2,cz=b.y+b.h/2;
      if(kind==='lamp'){source(cx,cz,4.2,.43);continue;}
      // Match the park and square furniture emitted by groundProps.
      if(kind==='park'&&b.w-.14>1.3&&b.h-.14>1.3){
        source(cx-.22,cz-.32,3.2,.34);continue;
      }
      if(kind==='square'){
        for(const side of [-1,1])source(cx+side*(b.w-.14)*.36,cz-(b.h-.14)*.30,3.2,.34);
        continue;
      }
      const home=SofiaHomes.has(b.type);
      if(!home&&!SofiaAssets.shop(kind,b.variant))continue;
      const e=renderer?.entranceOf?.(b);
      if(!e)continue;
      // Offset the source from the jamb into the porch so its light reaches
      // both the door panels and the pavement. Share the actual door frame.
      const side=home ? .117 : .139,axis=e.ux||e.uy*2;
      source(e.x+side*e.uy+.056*e.ux,e.y-side*e.ux+.056*e.uy,axis,home ? .40 : .53);
    }
    // Keep an unrelated construction edit from blinking every lit porch.
    for(let i=lampSlots.length-1;i>=0;i--){
      const old=lampSlots[i].light;
      const lamp=nightLampSources.find(q=>q.x===old.x&&q.z===old.z&&q.axis===old.axis);
      if(!lamp)lampSlots.splice(i,1);
      else {lampSlots[i].light=lamp;lamp.active=true;}
    }
  }
  function prepareNightLampUniforms(night,dt) {
    nightLampUniforms.fill(0);
    activeNightLampCount=activePorchCount=0;
    if(!localNightLightingSupported||!game||night<.015||!Array.isArray(game.buildings)||indoor())return;
    indexNightLights();
    const walk=firstPerson(),cx=walk?SofiaWalk.pose.x:cam.tx,cz=walk?SofiaWalk.pose.y:cam.tz;
    const reach=walk?10:Math.min(64,cam.dist*.72+6),reach2=reach*reach,best=lampCandidates;
    best.length=0;
    for(let z=Math.floor((cz-reach)/lampCell);z<=Math.floor((cz+reach)/lampCell);z++){
      for(let x=Math.floor((cx-reach)/lampCell);x<=Math.floor((cx+reach)/lampCell);x++){
        const bucket=lampBuckets.get(z*GRID+x);
        if(!bucket)continue;
        for(const p of bucket){
          const dx=p.x-cx,dz=p.z-cz,d2=dx*dx+dz*dz,porch=p.axis<=2;
          if(d2>reach2||porch&&d2>36)continue;
          // Prefer the broader public pools in overview. Weight incumbents
          // slightly higher to avoid swapping two fixtures on every step.
          const priority=walk?(porch?1.7:1):1;
          const penalty=walk?0:p.axis===4.2?0:porch?2*reach2:reach2;
          p.score=d2*priority*(p.active ? .80 : 1)+penalty;
          let at=best.length;
          while(at>0&&best[at-1].score>p.score)at--;
          if(at>=LOCAL_NIGHT_LAMP_COUNT)continue;
          for(let j=Math.min(best.length,LOCAL_NIGHT_LAMP_COUNT-1);j>at;j--)best[j]=best[j-1];
          best[at]=p;
        }
      }
    }
    const fade=Math.min(1,dt*4.5);
    for(let i=lampSlots.length-1;i>=0;i--){
      const slot=lampSlots[i];
      slot.level=Math.min(1,slot.level+(best.includes(slot.light)?fade:-fade));
      if(slot.level<=0){slot.light.active=false;lampSlots.splice(i,1);}
    }
    for(const p of best){
      if(lampSlots.length>=LOCAL_NIGHT_LAMP_COUNT)break;
      if(!p.active){lampSlots.push({light:p,level:fade});p.active=true;}
    }
    for(let i=0;i<lampSlots.length;i++){
      const o=i*4,p=lampSlots[i].light;
      nightLampUniforms[o]=p.x;nightLampUniforms[o+1]=p.z;
      nightLampUniforms[o+2]=p.axis;nightLampUniforms[o+3]=p.power*lampSlots[i].level;
      if(p.axis<=2)activePorchCount++;
    }
    activeNightLampCount=lampSlots.length;
  }

  let shaderLogs = [];
  function shader(type, src) {
    const s = gl.createShader(type);
    try {
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || 'compile failed';
        shaderLogs.push((type === gl.VERTEX_SHADER ? 'vs: ' : 'fs: ') + log.slice(0, 300));
        throw new Error(log);
      }
      return s;
    } catch(e) { if(s)gl.deleteShader(s);throw e; }
  }

  function shaderProgram(vs, fs) {
    const pr = gl.createProgram();let vert=null,frag=null,linked=false,vertAttached=false,fragAttached=false;
    try {
      vert=shader(gl.VERTEX_SHADER,vs);frag=shader(gl.FRAGMENT_SHADER,fs);
      gl.attachShader(pr,vert);vertAttached=true;gl.attachShader(pr,frag);fragAttached=true;gl.linkProgram(pr);
      if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));
      linked=true;return pr;
    } finally {
      if(vertAttached)gl.detachShader(pr,vert);if(fragAttached)gl.detachShader(pr,frag);
      if(vert)gl.deleteShader(vert);if(frag)gl.deleteShader(frag);
      if(!linked&&pr)gl.deleteProgram(pr);
    }
  }

  /* ---------- geometry primitives ---------- */
  function tri(a, b, c, n, col, em) {
    /* one push of thirty, not a loop of three: the city is fifty thousand
       triangles and the loop was most of the cost of building it */
    const n0 = n[0], n1 = n[1], n2 = n[2], c0 = col[0], c1 = col[1], c2 = col[2], e = em || 0;
    out.push(a[0], a[1], a[2], n0, n1, n2, c0, c1, c2, e,
             b[0], b[1], b[2], n0, n1, n2, c0, c1, c2, e,
             c[0], c[1], c[2], n0, n1, n2, c0, c1, c2, e);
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
    lamp: { roof: 'none' }, tramstop: { roof: 'none' },
    garden: { roof: 'none' }, flowerbed: { roof: 'none' },
    pond: { roof: 'none' }, square: { roof: 'none' },
    playground: { roof: 'none' }, rosealley: { roof: 'none' },
    borisovagarden: { roof: 'none' },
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
    const angle=b.type==='theatre'||b.type==='ndk'?buildingFacing(b):0;
    const co=Math.cos(angle),si=Math.sin(angle),swap=Math.abs(si)>.5;
    const s = Math.min((w - .12) / model.size[swap?2:0], (dep - .12) / model.size[swap?0:2]);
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
      const dx=(x-model.centre[0])*s,dz=(z-model.centre[1])*s;
      v[o] = cx + dx*co+dz*si; v[o + 1] = y * s; v[o + 2] = cz-dx*si+dz*co;
      v[o + 3] = (nx*co+nz*si)/l; v[o + 4] = ny/l; v[o + 5] = (-nx*si+nz*co)/l;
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
      /* Open small plots have a shared clear gravel strip for walking. */
      const small=GardenWalk.matches(b),halfPath=small?GardenWalk.halfWidth:.11;
      quad([x0, .025, cz - halfPath], [x1, .025, cz - halfPath], [x1, .025, cz + halfPath], [x0, .025, cz + halfPath], [0, 1, 0], gravel);
      const rows = w > 1.3 ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const zz = small?cz+(r===0?-1:1)*GardenWalk.bedOffset:z0 + .1 + (r + .5) * ((d - .2) / rows);
        if (Math.abs(zz - cz) < .16) continue;
        const hue = rgb([PROP.rose, PROP.rose2, '#e8c96a', '#e8e2d6'][r % 4]);
        const halfBed=small?GardenWalk.bedHalfDepth:.075;
        bed(x0 + .1, zz - halfBed, x1 - .1, zz + halfBed, hue);
      }
      /* a hedge along the back, a pergola over the walk when there is room */
      box(x0, z0, x1, z0 + .07, .02, .34, rgb(PROP.leaf), false);
      if (near && w > 1.15 && d > 1.15) {
        pergola(cx, z0 + d * .22, Math.min(w * .5, 1.1), Math.min(d * .22, .5), rgb(PROP.rose2));
      }
      environmentMesh(SofiaEnvironment.vegetation('tree',b.variant,!!detail,renderSeason),x0+.22,z1-(small?GardenWalk.treeBack:.22),.48);
      if (w > 1.5) environmentMesh(SofiaEnvironment.vegetation('chestnut',(b.variant||0)+1,!!detail,renderSeason),x1-.22,z1-.22,.45);
      if(kind==='garden'&&w>.7){parkAsset('bench',b.variant,cx,z1-(small?GardenWalk.benchBack:.16),.9);parkAsset('bin',(b.variant||0)+2,x1-.13,z1-.13);}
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
      quad([x0 + .12, .03, z0 + .12], [x1 - .12, .03, z0 + .12], [x1 - .12, .03, z1 - .12], [x0 + .12, .03, z1 - .12], [0, 1, 0], water,-1);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3, r = .22 + (i % 3) * .07;
        box(cx + Math.cos(a) * r - .05, cz + Math.sin(a) * r - .05, cx + Math.cos(a) * r + .05, cz + Math.sin(a) * r + .05, .02, .09, rgb('#9a9689'), false);
      }
      return;
    }
    if(kind==='square'){
      lawnQuad(rgb('#c5ad70'));parkAsset('fountain',b.variant,cx,cz,1.4);
      for(const side of [-1,1]){parkAsset('bench',(b.variant||0)+side,cx+side*w*.29,cz+d*.28);parkAsset('lamp',(b.variant||0)+side,cx+side*w*.36,cz-d*.30);parkAsset('planter',(b.variant||0)+side,cx+side*w*.36,cz+d*.30);}
      for(const side of [-1,1])parkAsset('bollard',(b.variant||0)+side,cx+side*w*.12,z1-.10);
      return;
    }
    if (kind === 'zoo' || kind === 'stadium' || kind === 'serdica') {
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
    if(kind==='park'&&w>1.3&&d>1.3){
      quad([cx-.10,.025,z0],[cx+.10,.025,z0],[cx+.10,.025,z1],[cx-.10,.025,z1],[0,1,0],gravel);
      parkAsset('bench',b.variant,cx-.29,cz+.32);parkAsset('bench',(b.variant||0)+3,cx+.29,cz-.32);
      parkAsset('bin',b.variant,cx+.23,cz+.32);parkAsset('lamp',b.variant,cx-.22,cz-.32);
    }
    const n = w > 1.4 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      environmentMesh(SofiaEnvironment.vegetation(k%2?'chestnut':'tree',(b.variant||0)+k,!!detail,renderSeason),x0+.3+((k*1.7)%Math.max(.2,w-.6)),z0+.3+((k*2.3)%Math.max(.2,d-.6)),.65+(k%2)*.12);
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

  // Shop silhouettes follow the build-menu illustrations, not the house template.
  const SHOP_STYLE = SofiaAssets.shopStyles;
  function shopFacing(b){
    return SofiaAssets.streetFacing(b.x+b.w/2,b.y+b.h/2,StreetGeometry.frontage);
  }
  const clampShop=(v,a,b)=>Math.max(a,Math.min(b,v));
  function buildingFacing(b){
    // Both landmark meshes have their authored main entrance on local +Z.
    // Use the same street-facing direction as Renderer.entranceOf.
    if(b.type==='theatre'||b.type==='ndk')return shopFacing(b);
    if(SofiaHomes.has(b.type))return SofiaHomes.orientation(b.w,b.h,shopFacing(b));
    return SofiaAssets.shop((BUILDINGS[b.type]||{}).art||b.type,b.variant)?shopFacing(b):0;
  }
  function shopLayout(b){
    const kind=(BUILDINGS[b.type]||{}).art||b.type;
    const q=SofiaAssets.shopLayout(kind,b.variant,b.level,b.w,b.h,buildingFacing(b));
    return q?{...q,cx:b.x+b.w/2,cz:b.y+b.h/2}:null;
  }
  function shopMesh(b,q){
    const mesh=SofiaAssets.shopMesh(q.kind,b.variant,b.level,b.w,b.h,q.angle);
    const a=mesh.vertices,co=Math.cos(q.angle),si=Math.sin(q.angle);
    for(let i=0;i<a.length;i+=10)out.push(q.cx+a[i]*co+a[i+2]*si,a[i+1],q.cz-a[i]*si+a[i+2]*co,
      a[i+3]*co+a[i+5]*si,a[i+4],-a[i+3]*si+a[i+5]*co,a[i+6],a[i+7],a[i+8],a[i+9]);
  }
  function shopSigns(){
    if(!renderer||!renderer.g)return;
    for(const b of renderer.g.buildings){
      if(b.state==='build'||!trafficVisible(b.x+b.w/2,b.y+b.h/2))continue;
      const q=shopLayout(b);if(!q)continue;
      const co=Math.cos(q.angle),si=Math.sin(q.angle),z=q.d/2-.08+.047;
      const m=SofiaAssets.facadeMetrics(q.h);
      decalQuad(q.cx+si*z,q.cz+co*z,co,-si,q.w*.46,m.signHalfHeight,m.signY,decalCell('shop:'+q.kind),DECAL.shopSpan);
    }
  }

  function placeHomeVertices(prefix,a,co,si,cx,cz,rival){
    // Allocate the cached layer once. Keep the optional hull shadow
    // prefix and transform the shared local mesh directly into floats.
    const offset=prefix.length,placed=rival?new Float64Array(offset+a.length):new Float32Array(offset+a.length);
    placed.set(prefix);
    for(let i=0,j=offset;i<a.length;i+=10,j+=10){
      placed[j]=cx+a[i]*co+a[i+2]*si;
      placed[j+1]=a[i+1];
      placed[j+2]=cz-a[i]*si+a[i+2]*co;
      placed[j+3]=a[i+3]*co+a[i+5]*si;
      placed[j+4]=a[i+4];
      placed[j+5]=-a[i+3]*si+a[i+5]*co;
      placed[j+6]=a[i+6];placed[j+7]=a[i+7];placed[j+8]=a[i+8];placed[j+9]=a[i+9];
    }
    return placed;
  }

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
    if (b.state === 'build') { emitSite(b); return; }
    if (MODELS[b.type]) return;
    const shop=shopLayout(b);if(shop){shopMesh(b,shop);return;}
    const home=SofiaHomes.mesh(b.type,b.variant,b.level,!!detail);
    if(home){
      if(!shadowOK)castShadow(x0,z0,x1,z1,home.height,shade(GROUND.grass,.62));
      const a=home.vertices,angle=buildingFacing(b),co=Math.cos(angle),si=Math.sin(angle);
      out=placeHomeVertices(out,a,co,si,cx,cz,b.rival);
      return;
    }

    if (art.roof === 'none') {
      /* gardens, benches, statues: what the 2D sprite shows, roughly */
      if (b.type === 'tree' || kind === 'tree' || kind==='chestnut') {const q=SofiaEnvironment.decoration(kind,b.variant,!!detail,renderSeason);environmentMesh(q.asset,cx,cz,q.scale);return;}
      if (kind === 'lamp' || kind === 'bench' || kind === 'tramstop') {
        parkAsset(kind==='tramstop'?'shelter':kind,b.variant,cx,cz);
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
      } else if (b.art === 'fountain' || defn.art === 'fountain' || kind === 'mineralfountain') {
        parkAsset('fountain',b.variant,cx,cz);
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
  let detail = 1, renderSeason = 1;
  const SEASONAL_GROUND_TYPES=new Set(['rosegarden','rosealley','borisovagarden','garden','flowerbed','park','vitoshapark']);
  function hasSeasonalPlants(b){
    const art=(BUILDINGS[b.type]||{}).art||b.type;
    return b.type==='tree'||b.type==='chestnut'||b.cat==='park'||SEASONAL_GROUND_TYPES.has(art);
  }
  const chunks = new Map();
  let farChunk = null, totalV = 0, lastBuild = { chunks: 0, ms: 0, verts: 0 };
  // Road cells only change through Game mutations, which increment this
  // revision. Reuse per-chunk hashes on ordinary building placements.
  let roadHashRevision = -1;
  const roadHashes = new Map();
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

  function groundTiles(x0,z0,x1,z1,roadAt,paved,blocked) {
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
      const near=(blocked(x-1,z)?1:0)+(blocked(x+1,z)?1:0)+(blocked(x,z-1)?1:0)+(blocked(x,z+1)?1:0);
      const tone=.98+(hash2(Math.floor(x/4),Math.floor(z/4))-.5)*.045;
      // One ground surface, including underneath building footprints.
      quad([x,0,z],[x,0,z+1],[x+1,0,z+1],[x+1,0,z],[0,1,0],shade(GROUND.grass,tone*(1-near*.055)),0);
      const custom=StreetGeometry.custom(game,x,z);
      if(custom){
        const col=custom===2?rgb('#c4a765'):GROUND.road;
        quad([x,.030,z],[x,.030,z+1],[x+1,.030,z+1],[x+1,.030,z],[0,1,0],col,-.4);
      }
    }
  }

  /* Asphalt and pavement follow the same centreline. Round caps join bends.
     Assign each segment to exactly one chunk to avoid overlapping meshes. */
  function snowRoad(a,b,c,d,col,em){
    const first=out.length;
    quad(a,b,c,d,[0,1,0],col,em);
    if(em!==-.72)return;
    // a,d lie on one verge, b,c on the opposite verge. Interpolate
    // between them without emitting additional coplanar snow geometry.
    out[first+9]=out[first+39]=out[first+59]=-2;
    out[first+19]=out[first+29]=out[first+49]=-3;
  }
  function streetRibbons(x0,z0,x1,z1) {
    function ribbon(a,b,w,y,col,em){
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<.001)return;
      const nx=-dz/len*w/2,nz=dx/len*w/2;
      snowRoad([a[0]-nx,y,a[1]-nz],[a[0]+nx,y,a[1]+nz],[b[0]+nx,y,b[1]+nz],[b[0]-nx,y,b[1]-nz],col,em);
      for(const p of [a,b])for(let i=0;i<10;i++){
        const t=i*Math.PI/5,u=(i+1)*Math.PI/5;
        tri([p[0],y,p[1]],[p[0]+Math.cos(u)*w/2,y,p[1]+Math.sin(u)*w/2],
          [p[0]+Math.cos(t)*w/2,y,p[1]+Math.sin(t)*w/2],[0,1,0],col,em);
      }
    }
    for(const s of StreetGeometry.nearby(x0,z0,x1,z1)){
      if(StreetGeometry.underground(s.r)){
        for(const [point,dir] of [[s.a,1],[s.b,-1]]){
          const [x,z]=point;
          if(x<x0||x>=x1||z<z0||z>=z1||!StreetGeometry.tunnelPortal(point))continue;
          const frame=carFrame(x,z,s.dx*dir,s.dy*dir),w=s.w/2;
          // A recessed opening and low retaining edges leave adjacent
          // surface lanes clear even at tightly spaced split carriageways.
          const colPortal=rgb('#484e54');
          for(let i=0;i<6;i++){
            const start=-.27+i*.05;
            carBox(frame,start,start+.05,-w+.036,w-.036,.031,.034,shade(colPortal,1-i*.14));
          }
          for(const side of [-1,1]){
            const v=side*(w-.027);
            carBox(frame,-.29,.04,v-.023,v+.023,.03,.095,rgb('#9a9a94'));
            for(let i=0;i<3;i++){
              const u=-.27+i*.11;
              carBox(frame,u,u+.047,v-.022,v+.022,.095,.102,rgb('#ffbe51'),.3);
            }
          }
        }
        continue;
      }
      // Clip to this chunk, so long roads and construction invalidation never
      // depend on a different chunk's midpoint.
      const clipped=StreetGeometry.clip(s.a,s.b,x0,z0,x1,z1);
      if(!clipped)continue;
      const [sa,sb]=clipped,len=Math.hypot(sb[0]-sa[0],sb[1]-sa[1]);
      if(len<.001)continue;
      // A single asphalt material at joins avoids coplanar colour flicker.
      const col=GROUND.road,walk=StreetGeometry.sidewalk(s.r);
      const pieces=[];
      if(StreetGeometry.gameplay(s.r))pieces.push([sa,sb]);
      else {
        const steps=Math.max(1,Math.ceil(len/.20));let start=null;
        const at=t=>[sa[0]+(sb[0]-sa[0])*t,sa[1]+(sb[1]-sa[1])*t];
        for(let i=0;i<steps;i++){
          const [x,z]=at((i+.5)/steps);
          const free=x>=0&&z>=0&&x<GRID&&z<GRID&&!game.occ[game.idx(Math.floor(x),Math.floor(z))];
          if(free&&start===null)start=i;
          if(start!==null&&(!free||i===steps-1)){pieces.push([at(start/steps),at((free?i+1:i)/steps)]);start=null;}
        }
      }
      for(const [a,b] of pieces){
        if(walk)ribbon(a,b,s.w+walk*2,.014,GROUND.kerb,-.35);
        if(StreetGeometry.motorRoad(s.r))ribbon(a,b,s.w,.030,col,-.72);
        else ribbon(a,b,s.w,.018,rgb('#9d9587'),-.35);
      }
      if(StreetGeometry.motorRoad(s.r))for(const m of StreetGeometry.laneMarks(s)){
        const line=StreetGeometry.clip(m.a,m.b,x0,z0,x1,z1);if(!line)continue;
        const [a,b]=line,nx=-s.dy*m.w*.5,nz=s.dx*m.w*.5;
        quad([a[0]-nx,.039,a[1]-nz],[a[0]+nx,.039,a[1]+nz],[b[0]+nx,.039,b[1]+nz],[b[0]-nx,.039,b[1]-nz],[0,1,0],rgb('#d7d4c6'),-.2);
      }
    }
  }

  function markings(x0, z0, x1, z1, roadAt) {
    const white = rgb('#e8e6de');
    for (let x = x0; x < x1; x++) {
      if (!roadAt(x, 47) || !roadAt(x, 48)) continue;
      if (x % 2 === 0) quad([x + .3, .02, 47.94], [x + .85, .02, 47.94], [x + .85, .02, 48.06], [x + .3, .02, 48.06], [0, 1, 0], white);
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

  /* ---------- the tramway ----------
     TRAM_RAILS is every distinct piece of track in Sofia that crosses the
     board, already merged, so the eight lines that share Vitosha boulevard
     draw one track instead of eight on top of each other. The bed is a
     strip of asphalt, the rails are two bright lines either side of a
     paving band, and it all sits just above the road surface. */
  /* a track is only worth laying where there is a city to run it through:
     two tiles past the last street, which is where the lines themselves are
     cut (js/main.js fits the network to the unlocked board) */
  function inCity(x,z) {
    return x>=0 && z>=0 && x<GRID && z<GRID;
  }

  /* the cross-section of the line, in tiles: a strip of asphalt a tile wide,
     the paving between the rails, and the two rails proud of both. The gauge
     is wider than life so the rails read from the camera's height. */
  const TRAM = { bed: RailGeometry.HALF_BED, gauge: RailGeometry.GAUGE, rail: RailGeometry.RAIL, band: .07, y: .048 };
  const TRAM_COL = {
    bed: rgb('#50545a'), rail: rgb('#8d969e'), band: rgb('#7f7768'),
    pole: rgb('#4c5359'), wire: rgb('#3a3f44'),
    platform: rgb('#b9b3a6'), tactile: rgb('#d8b23c'),
    steel: rgb('#6c7378'), glass: rgb('#9fb6c4'), roof: rgb('#e9e5da'),
    sign: rgb('#1f4f8f'), signTop: rgb('#f2b53c')
  };

  /* The track comes as short segments, so drawing each one as its own
     rectangle leaves a seam at every joint. Each joint gets one normal,
     averaged from the segments that meet there, and both neighbours use it:
     the ribbon then runs through the bend without a join. */
  let TRAM_NET = null;
  function tramNet() {
    if (TRAM_NET) return TRAM_NET;
    const out=RailGeometry.edges().map(e=>({...e,l:e.len}));
    /* the lines are drawn a square at a time, and there are three hundred
       segments: bucket them so a rebuild looks at a handful and not all */
    const cells = new Map();
    out.forEach((sg, i) => {
      const ax = Math.floor(Math.min(sg.a[0], sg.b[0]) / 4), bx = Math.floor(Math.max(sg.a[0], sg.b[0]) / 4);
      const az = Math.floor(Math.min(sg.a[1], sg.b[1]) / 4), bz = Math.floor(Math.max(sg.a[1], sg.b[1]) / 4);
      for (let cx = ax; cx <= bx; cx++) for (let cz = az; cz <= bz; cz++) {
        const k = cx + ',' + cz;
        const list = cells.get(k);
        if (list) list.push(i); else cells.set(k, [i]);
      }
    });
    TRAM_NET = { segs: out, cells };
    return TRAM_NET;
  }

  /* the strip of ground a track lies on, for one chunk */
  function tramTracks(x0, z0, x1, z1) {
    const net = tramNet();
    const seen = new Set();
    const cx0 = Math.floor((x0 - 2) / 4), cx1 = Math.floor((x1 + 2) / 4);
    const cz0 = Math.floor((z0 - 2) / 4), cz1 = Math.floor((z1 + 2) / 4);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const bucket = net.cells.get(cx + ',' + cz);
      if (!bucket) continue;
      for (const i of bucket) {
        if (seen.has(i)) continue;
        seen.add(i);
        const sg = net.segs[i];
      const [a, b] = [sg.a, sg.b];
      if (Math.max(a[0], b[0]) < x0 - 1.2 || Math.min(a[0], b[0]) > x1 + 1.2) continue;
      if (Math.max(a[1], b[1]) < z0 - 1.2 || Math.min(a[1], b[1]) > z1 + 1.2) continue;
      const mx=(a[0]+b[0])*.5,mz=(a[1]+b[1])*.5;
      if(mx<x0||mx>=x1||mz<z0||mz>=z1)continue;
      /* a band of the ribbon at offset o from the centre line, width w */
      const band = (o, w, y, col, em) => quad(
        [a[0] + sg.na.nx * (o - w), y, a[1] + sg.na.ny * (o - w)],
        [b[0] + sg.nb.nx * (o - w), y, b[1] + sg.nb.ny * (o - w)],
        [b[0] + sg.nb.nx * (o + w), y, b[1] + sg.nb.ny * (o + w)],
        [a[0] + sg.na.nx * (o + w), y, a[1] + sg.na.ny * (o + w)],
        [0, 1, 0], col, em);
      const shift=sg.bedShift||0;
      band(shift, TRAM.bed+Math.abs(shift), TRAM.y, TRAM_COL.bed, -.35);
      band(-TRAM.gauge, TRAM.rail * .5, TRAM.y + .013, TRAM_COL.rail, -.2);
      band(TRAM.gauge, TRAM.rail * .5, TRAM.y + .013, TRAM_COL.rail, -.2);
      }
    }
  }

  // Rendered world dimensions. The street exaggerates vertical scale.
  // Wire sites are inferred from the same clipped service lanes as coaches.
  const CONTACT_HEIGHT=.54,CONTACT_SPACING=.043;
  let trolleyNetwork=null;
  function trolleyLines(){
    if(typeof Drivers==='undefined'||!Drivers.routes)return null;
    const fleet=Drivers.buses;
    if(trolleyNetwork?.fleet===fleet)return trolleyNetwork;
    const chunks=new Map(),paths=new Map(),segments=new Set();
    function index(r){
      if(!r||paths.has(r)||r.kind!=='trolleybus')return;
      const line=[];
      paths.set(r,line);
      const n=Math.ceil(r.len/.38);
      for(let i=0;i<=n;i++){
        const s=i*r.len/n,p=Drivers.placeBus({r,kind:r.kind,s,bay:0,dir:1});
        const point={s,x:p.x,z:p.y,px:-p.uy,pz:p.ux,hidden:p.underground||p.portalDepth>0};
        const a=line.at(-1);line.push(point);
        if(!a||a.hidden||point.hidden||Math.hypot(a.x-point.x,a.z-point.z)>.65)continue;
        const hash=[a.x,a.z,point.x,point.z].map(x=>Math.round(x*100)).join(',');
        if(segments.has(hash))continue;
        segments.add(hash);
        const key=Math.floor((a.x+point.x)/(2*CHUNK))+','+Math.floor((a.z+point.z)/(2*CHUNK));
        if(!chunks.has(key))chunks.set(key,[]);
        chunks.get(key).push([a,point]);
      }
    }
    Drivers.forEachTrolleyPath(index);
    return trolleyNetwork={fleet,paths,chunks};
  }
  function trolleyContact(b,x,z,ux,uz,tail){
    if(!b.r||b.turning||b.source==='live'||b.source==='stale')return null;
    const line=trolleyLines()?.paths.get(b.r);
    if(!line?.length)return null;
    // The pair of poles can lean over the lane while the coach pulls in.
    // Slide both shoes together along the closest wire behind the roof.
    const index=Math.floor(b.s/b.r.len*(line.length-1)),tx=x-ux*tail,tz=z-uz*tail;
    let best=null,dist=.24;
    for(let i=Math.max(1,index-2);i<Math.min(line.length,index+3);i++){
      const a=line[i-1],c=line[i];
      if(a.hidden||c.hidden)continue;
      const dx=c.x-a.x,dz=c.z-a.z,l=dx*dx+dz*dz;
      if(l<1e-10||l>.65*.65)continue;
      const t=Math.max(0,Math.min(1,((tx-a.x)*dx+(tz-a.z)*dz)/l));
      const u=a.x+t*dx-tx,v=a.z+t*dz-tz,d=Math.hypot(u,v);
      const forward=u*ux+v*uz;
      if(d<dist&&forward<tail-.05){best={forward,lateral:u*uz-v*ux};dist=d;}
    }
    return best;
  }
  function trolleyWires(x0,z0){
    const pairs=trolleyLines()?.chunks.get(Math.floor(x0/CHUNK)+','+Math.floor(z0/CHUNK));
    if(!pairs)return;
    for(const [a,b] of pairs)for(const d of [-CONTACT_SPACING,CONTACT_SPACING]){
      const x=a.x+a.px*d,z=a.z+a.pz*d,u=b.x+b.px*d,v=b.z+b.pz*d;
      // Crossed ribbons keep the wire visible from street level as well.
      const y=CONTACT_HEIGHT,w=.0028;
      quad([x+a.px*w,y,z+a.pz*w],[u+b.px*w,y,v+b.pz*w],[u-b.px*w,y,v-b.pz*w],[x-a.px*w,y,z-a.pz*w],
        [0,1,0],TRAM_COL.wire,-.2);
      quad([x,y-w,z],[u,y-w,v],[u,y+w,v],[x,y+w,z],[a.px,0,a.pz],TRAM_COL.wire,-.2);
    }
  }

  /* poles, catenary and the odd litter bin along the track: only worth
     drawing where the eye can see them */
  function tramFurniture(x0, z0, x1, z1) {
    const wireY=CONTACT_HEIGHT;
    trolleyWires(x0,z0);
    // Contact wires follow the running rails, including turnouts.
    // Keep pole spacing on the original long source segments.
    for(const {a,b,nx:px,ny:py} of RailGeometry.edges()){
      const mx=(a[0]+b[0])*.5,mz=(a[1]+b[1])*.5;
      if(mx<x0||mx>=x1||mz<z0||mz>=z1)continue;
      quad([a[0]+px*.004,wireY,a[1]+py*.004],[b[0]+px*.004,wireY,b[1]+py*.004],
           [b[0]-px*.004,wireY,b[1]-py*.004],[a[0]-px*.004,wireY,a[1]-py*.004],
           [0,1,0],TRAM_COL.wire,-.2);
      quad([a[0],wireY-.003,a[1]],[b[0],wireY-.003,b[1]],
           [b[0],wireY+.003,b[1]],[a[0],wireY+.003,a[1]],[px,0,py],TRAM_COL.wire,-.2);
    }
    for (const edge of TRAM_RAILS) {
      const [a, b] = edge;
      if (Math.max(a[0], b[0]) < x0 - 1 || Math.min(a[0], b[0]) > x1 + 1) continue;
      if (Math.max(a[1], b[1]) < z0 - 1 || Math.min(a[1], b[1]) > z1 + 1) continue;
      const mx=(a[0]+b[0])*.5,mz=(a[1]+b[1])*.5;
      if(mx<x0||mx>=x1||mz<z0||mz>=z1)continue;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      /* a pole every six tiles, alternating sides, with a bracket reaching
         over the track the way Sofia's do */
      const step = 6;
      for (let s = step * .5; s < len; s += step) {
        const wx = a[0] + ux * s + px * .60, wz = a[1] + uy * s + py * .60;
        if (wx < x0 - 1 || wx > x1 + 1 || wz < z0 - 1 || wz > z1 + 1) continue;
        cylinder(wx, wz, 0, wireY + .03, .022, 4, TRAM_COL.pole);
        quad([wx, wireY, wz], [wx - px * .60, wireY, wz - py * .60],
             [wx - px * .60, wireY + .022, wz - py * .60], [wx, wireY + .022, wz], [0, 1, 0], TRAM_COL.pole);
      }
    }
  }

  /* A Sofia tram stop, standing beside the rails and not on them: a raised
     platform with the yellow tactile edge on the track side, a steel and
     glass shelter with a flat canopy and its yellow band, a bench under it,
     the blue sign with the name of the stop and the numbers that call there,
     and a timetable case. */
  const STOP = { in: .29, w: .27, roof: .31 };
  let stopSites=null,stopSiteWorld=null;
  function stationSites(){
    if(stopSites&&stopSiteWorld===game)return stopSites;
    stopSiteWorld=game;stopSites=[];
    const occupied=[],tile={l:.5,w:.5};
    const platform={l:.48,w:STOP.w/2+.015},plate={l:.095,w:.027};
    const centre=STOP.in+STOP.w/2;
    stops:for(const s of TRAM_STOPS){
      if(!inCity(s.x,s.y))continue;
      const n=RailGeometry.nearest(s.x,s.y);
      if(!n||n.d>1.8)continue;
      const name=s.n.toLowerCase().replace(/\s+/g,'');
      const duplicate=stopSites.find(q=>q.name===name&&Math.hypot(q.x-n.x,q.y-n.y)<.85&&q.side===n.side);
      if(duplicate){duplicate.nums=[...new Set([...duplicate.nums,...(s.nums||[])])];continue;}
      // Check the whole raised slab, canopy overhang and sign faces.
      // Each disk covers its entire subrectangle, including corners.
      const place=(side,t,o,marker)=>{
        const px=-n.uy*side,py=n.ux*side;
        const x=n.x+n.ux*t+px*o,y=n.y+n.uy*t+py*o;
        const box={x,y,ang:Math.atan2(n.uy,n.ux)},size=marker?plate:platform;
        // Stay wholly within reserved street or rail parcels, so a
        // later construction or custom road cannot occupy this site.
        const r=Math.hypot(size.l,size.w);
        for(let i=Math.floor(x-r);i<=x+r;i++)for(let j=Math.floor(y-r);j<=y+r;j++){
          const k=j*GRID+i;
          if((!inCity(i,j)||!game.track[k]&&!game.realRoad[k]||game.occ[k])&&
             VehicleGeometry.boxesOverlap(size,box,tile,{x:i+.5,y:j+.5,ang:0}))return false;
        }
        const a=marker?1:6,b=marker?1:2;
        const radius=Math.hypot(size.l/a,size.w/b)/2;
        for(let i=0;i<2*a;i++)for(let j=0;j<2*b;j++){
          const along=size.l*((i+.5)/a-1),across=size.w*((j+.5)/b-1);
          const u=x+n.ux*along+px*across,v=y+n.uy*along+py*across;
          if(StreetGeometry.carriageway(u,v,radius))return false;
          const rail=RailGeometry.nearest(u,v);
          if(!rail||rail.d<(marker ? .38 : .23)+radius)return false;
        }
        if(occupied.some(q=>VehicleGeometry.boxesOverlap(size,box,q.size,q.box,.02)))return false;
        occupied.push({size,box});
        // The slab and its decals share an origin offset from the face.
        const back=marker?0:centre;
        stopSites.push({...s,name,x:x-px*back,y:y-py*back,ux:n.ux,uy:n.uy,side,marker,nums:[...(s.nums||[])]});
        return true;
      };
      // A cab swings beyond the rail at a sharp bend. Check both
      // approaches before fitting a platform alongside the straight.
      const reach=platform.l+VehicleGeometry.size('tram').l+.2;
      for(const t of [0,.16,-.16,.32,-.32,.48,-.48]){
        if(![-reach,reach].every(d=>{
          const q=RailGeometry.nearest(n.x+n.ux*(t+d),n.y+n.uy*(t+d));
          return q&&q.d<=.11&&Math.abs(q.ux*n.ux+q.uy*n.uy)>=.96;
        }))continue;
        for(const side of [n.side,-n.side])for(const shift of [0,.06,.11]){
          if(place(side,t,centre+shift,false))continue stops;
        }
      }
      // Crossings and curved approaches need a compact sign set back
      // from the moving carriages, sometimes further along the verge.
      for(const t of [0,.12,-.12,.24,-.24,.36,-.36,.48,-.48,.60,-.60])
        for(const o of [.44,.50,.56,.64,.72,.80,.90,1,1.10])for(const side of [n.side,-n.side])
          if(place(side,t,o,true))continue stops;
    }
    return stopSites;
  }

  function tramStops(x0, z0, x1, z1) {
    for (const s of stationSites()) {
      if (s.x < x0 || s.x >= x1 || s.y < z0 || s.y >= z1) continue;
      const ux=s.ux,uy=s.uy,px=-uy*s.side,py=ux*s.side;
      if(s.marker){
        cylinder(s.x,s.y,.02,.36,.013,6,TRAM_COL.steel);
        obox(s.x,s.y,ux,uy,.095,.023,.34,.43,TRAM_COL.sign);
        obox(s.x,s.y,ux,uy,.095,.024,.43,.45,TRAM_COL.signTop);continue;
      }
      const L=.48;
      const cx = s.x, cz = s.y;
      const at = (t, o) => [cx + ux * t + px * o, cz + uy * t + py * o];
      const slab = (t0, t1, o0, o1, y0, y1, col, em) => {
        const p0 = at(t0, o0), p1 = at(t1, o0), p2 = at(t1, o1), p3 = at(t0, o1);
        quad([p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y1, p3[1]], [0, 1, 0], col, em);
        quad([p0[0], y0, p0[1]], [p3[0], y0, p3[1]], [p3[0], y1, p3[1]], [p0[0], y1, p0[1]], [px, 0, py], shade(col, .9), em);
        quad([p1[0], y0, p1[1]], [p2[0], y0, p2[1]], [p2[0], y1, p2[1]], [p1[0], y1, p1[1]], [-px, 0, -py], shade(col, .9), em);
        quad([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], [ux, 0, uy], shade(col, .95), em);
        quad([p3[0], y0, p3[1]], [p2[0], y0, p2[1]], [p2[0], y1, p2[1]], [p3[0], y1, p3[1]], [-ux, 0, -uy], shade(col, .95), em);
      };
      const o0 = STOP.in, o1 = STOP.in + STOP.w;
      /* platform, with the yellow line you must not step over */
      slab(-L, L, o0, o1, 0, .045, TRAM_COL.platform, -.3);
      slab(-L, L, o0, o0 + .09, .045, .052, TRAM_COL.tactile, -.15);
      /* the shelter: four posts, a flat canopy, a glass back and one end */
      const sL=.25,so0=o0+.055,so1=o1-.035;
      for (const t of [-sL, sL]) for (const o of [so0, so1]) {
        const q = at(t, o);
        cylinder(q[0], q[1], .045, .40, .016, 4, TRAM_COL.steel);
      }
      slab(-sL - .06, sL + .06, so0 - .05, so1 + .05, .40, .425, TRAM_COL.roof, -.1);
      /* the yellow band along the track-side edge of the canopy */
      slab(-sL - .06, sL + .06, so0 - .05, so0 + .02, .425, .442, TRAM_COL.signTop, -.05);
      slab(-sL,sL,so1-.022,so1,.045,.095,TRAM_COL.steel,0); // open shelter, not opaque glass
      /* the blue sign at the end of the platform, turned with the track. The
         numbers are drawn on it every frame, in stopDecals. */
      slab(-L + .09, -L + .16, o1 - .10, o1 - .06, .045, .48, TRAM_COL.steel, 0);
      slab(-.27,.27,o1-.10,o1-.07,.42,.51,TRAM_COL.sign,.06);
    }
  }

  /* the direction of the track nearest a point, so a platform lines up with
     the rails it serves */
  function nearestEdge(x, y) {
    let best = null, bd = 9;
    for (const [a, b] of TRAM_RAILS) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy || 1e-9;
      let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + dx * t, py = a[1] + dy * t;
      const d = Math.hypot(px - x, py - y);
      if (d < bd) {
        bd = d;
        const l = Math.sqrt(l2);
        const ux = dx / l, uy = dy / l;
        /* which side of the rails the stop itself stands on: the platform
           goes there, so the two directions of a line do not share one */
        best = { ux, uy, side: ((x - px) * -uy + (y - py) * ux) < 0 ? -1 : 1 };
      }
    }
    return best;
  }

  /* trees along the pavement, cached per tile so a placement copies foliage
     instead of re-lathing it */
  function buildStreet(c, k, roadAt, paved, blocked) {
    c.g.length = 0;
    out = c.g;
    const x0 = (k % 16) * CHUNK, z0 = ((k / 16) | 0) * CHUNK;
    const x1 = Math.min(GRID, x0 + CHUNK), z1 = Math.min(GRID, z0 + CHUNK);
    groundTiles(x0, z0, x1, z1, roadAt, paved, blocked);
    streetRibbons(x0, z0, x1, z1);
    for(const path of StreetGeometry.stationApproaches){
      const a=path[0];
      if(a.x<x0||a.x>=x1||a.y<z0||a.y>=z1)continue;
      for(let i=1;i<path.length;i++){
        const u=path[i-1],v=path[i],dx=v.x-u.x,dz=v.y-u.y,len=Math.hypot(dx,dz);
        const frame=carFrame(u.x,u.y,dx/len,dz/len);
        const n=Math.ceil(len/.12);
        for(let j=0;j<n;j++){
          const t=(j+.5)/n;
          if(blocked(Math.floor(u.x+t*dx),Math.floor(u.y+t*dz)))continue;
          carBox(frame,len*j/n,len*(j+1)/n,-.105,.105,.001,.012,rgb('#aaa69c'));
        }
      }
    }
    for(const [a,b] of StreetGeometry.stationPaths){
      if(a.x<x0||a.x>=x1||a.y<z0||a.y>=z1)continue;
      const len=Math.hypot(b.x-a.x,b.y-a.y);
      const frame=carFrame(a.x,a.y,(b.x-a.x)/len,(b.y-a.y)/len);
      for(let i=0;i<7;i++){
        const u=len*i/7;
        carBox(frame,u,u+len/7,-.105,.105,.004,.038-i*.004,shade(rgb('#979c9f'),1-i*.11));
      }
      for(const side of [-1,1]){
        const v=side*.12;
        carBox(frame,0,len,v-.014,v+.014,0,.065,rgb('#9d9a95'));
        for(const u of [.015,len-.015])carBox(frame,u-.008,u+.008,v-.008,v+.008,.065,.132,rgb('#414950'));
        carBox(frame,0,len,v-.009,v+.009,.132,.148,rgb('#e6ad3b'));
      }
      carBox(frame,0,.015,.11,.13,.14,.275,rgb('#394452'));
      carBox(frame,-.032,.045,.099,.141,.233,.31,rgb('#2464a2'));
      carBox(frame,-.019,.032,.097,.143,.264,.28,rgb('#edf5ff'));
    }
    const connections=StreetGeometry.paintedConnections(game);
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++)for(const {points} of connections.tiles.get(game.idx(x,z))||[]){
      const vertex=([px,pz])=>[px,.030,pz];
      for(let i=1;i<points.length-1;i++){
        tri(vertex(points[0]),vertex(points[i+1]),vertex(points[i]),[0,1,0],GROUND.road,-.72);
      }
    }
    tramTracks(x0, z0, x1, z1);
    uploadLayer(c.g, c, 'g');
    out = null;
  }

  function buildCity(c, k, roadAt, paved, list, blocked, lod, props) {
    const t0 = performance.now();
    detail = lod === undefined ? 1 : lod;
    const pieces = [];
    out = [];
    const x0 = (k % 16) * CHUNK, z0 = ((k / 16) | 0) * CHUNK;
    const x1 = Math.min(GRID, x0 + CHUNK), z1 = Math.min(GRID, z0 + CHUNK);
    c.buildingKeys = []; c.propKeys = [];
    if (props && props.length) scatterProps(props, roadAt, blocked, !detail, pieces, c.propKeys);
    if (detail) { tramFurniture(x0, z0, x1, z1); tramStops(x0, z0, x1, z1); }
    for (const b of list) {
      const key = (b.rival ? 'rival|' : '') + b.type + '|' + b.id + '|' + b.level + '|' + (b.variant||0) + '|' + b.x + ',' + b.y + ',' + b.w + ',' + b.h +
        '|' + b.state + '|' + (shadowOK ? 'map' : 'hull') + '|' + detail + '|f' + buildingFacing(b) +
        (b.state === 'build' ? '|p' + Math.round(progressOf(b) * 6) : '')+(hasSeasonalPlants(b)?'|s'+renderSeason:'');
      let ent = bCache.get(key);
      if (ent === undefined) {
        if (MODELS[b.type] && b.state !== 'build') {
          ent = { v: null, f32: emitModel(b, MODELS[b.type]), s: 0 };
        } else {
          const keep = out, before = shadowTris;
          out = [];
          emitBuilding(b, roadAt, paved);
          if (b.rival && SofiaHomes.has(b.type)) {
            const family = SofiaHomes.families[b.type];
            const sx = b.w / family.size[0], sz = b.h / family.size[1];
            const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
            for (let i = 0; i < out.length; i += 10) {
              out[i] = cx + (out[i] - cx) * sx;
              out[i + 2] = cz + (out[i + 2] - cz) * sz;
              const nx = out[i + 3] / sx, ny = out[i + 4], nz = out[i + 5] / sz;
              const nl = Math.hypot(nx, ny, nz) || 1;
              out[i + 3] = nx / nl; out[i + 4] = ny / nl; out[i + 5] = nz / nl;
            }
          }
          ent = { f32: out instanceof Float32Array ? out : new Float32Array(out), s: shadowTris - before };
          out = keep;
        }
        bCache.set(key, ent);
      }
      c.buildingKeys.push(key);
      shadowTris += ent.s;
      pieces.push(ent.f32);
    }
    let total = out.length;
    for (const f of pieces) total += f.length;
    const buf = c.f?.length===total ? c.f : new Float32Array(total);
    buf.set(out, 0);
    let at = out.length;
    for (const f of pieces) { buf.set(f, at); at += f.length; }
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
    quad([-far, -.10, -far], [-far, -.10, N + far], [N + far, -.10, N + far], [N + far, -.10, -far], [0, 1, 0], GROUND.grass);

    /* The city does not stop at the edge of the board, but it must not look
       like more of the same board either: three low rows far out, hazed to
       the colour of the air, so the horizon reads as Sofia and not as a field
       of buildings somebody forgot to paint in the 2D view. */
    const FAR = ['#b9b6ae', '#c3bfb4', '#b0aea8', '#c8c3b6', '#b5b0a4', '#bdb8ac'];
    const rows = [[-6, -1.6], [-11, -1.9], [-17, -2.1]];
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

  /* ---------- the streets of the real city ----------
     roads.js carries every street of the 2.4 km the board covers, with its
     lane count; each one is a flat ribbon of asphalt as wide as its lanes.
     It is one static layer, laid under the city, so the streets are there
     whether or not the player has reached that part of the map. */
  const NET_COL = {
    trunk: rgb('#33363b'), primary: rgb('#383b41'), secondary: rgb('#3f4248'),
    tertiary: rgb('#464950'), residential: rgb('#5b6069'), unclassified: rgb('#5b6069'),
    living_street: rgb('#62666e'), pedestrian: rgb('#9a917e')
  };
  /* the minor streets are drawn in the ground layer (minorStreets); this
     one-off count is the diagnostic the tests and the debug overlay read */
  let netVerts = 0;
  function countNetwork() {
    if (typeof SOFIA_ROADS === 'undefined') return 0;
    let n = 0;
    for (const r of SOFIA_ROADS) {
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= .03) n += 6;
      }
    }
    return n;
  }

  function build() {
    shadowTris = 0;
    const g = game, N = GRID;
    renderSeason=typeof g.season==='function'?((g.season()%4)+4)%4:1;
    const roadAt = (x, y) => x >= 0 && y >= 0 && x < N && y < N && g.road[g.idx(x, y)] === 1;
    const paved = (x, y) => roadAt(x - 1, y) || roadAt(x + 1, y) || roadAt(x, y - 1) || roadAt(x, y + 1);

    if (!farChunk) farScenery();
    if (!netVerts) netVerts = countNetwork();

    /* which square each building stands in, and which squares it touches.
       Numbers, not strings: this runs on every placement and a tag string per
       building per tile was most of what was left of the cost. */
    const groups = new Map(), extra = new Map(), blockedAt = new Map(), blockTiles = new Set();
    /* the trees and bushes of the open ground, sorted into the square that
       will draw them; the 2D board shows them, so the 3D city has to as well */
    const propGroups = new Map(), propSig = new Map();
    for (const p of g.props) {
      const ck = chunkKey(p.x + .5, p.y + .5);
      let arr = propGroups.get(ck);
      if (!arr) propGroups.set(ck, arr = []);
      arr.push(p);
      const localSeason=SofiaEnvironment.siteSeason(p.kind,p.x,p.y,renderSeason,g.t);
      const plantState=(localSeason+1)*0x9e3779b9;
      propSig.set(ck, Math.imul((propSig.get(ck) || 2166136261) ^ (p.x * 131 + p.y * 7 + typeId(p.kind)) ^ plantState, 16777619));
    }
    const blocked = (x, y) => x >= 0 && y >= 0 && x < N && y < N && blockTiles.has(x * 128 + y);
    /* A building footprint invalidates nearby street chunks too, because
       contact shadows can cross a chunk edge. Accumulate those dependencies
       while scanning footprints instead of rescanning every board cell for
       every chunk on each placement. */
    const blockedHashes = new Map();
    const addBlockedTile = (x, z) => {
      const cell = x * 128 + z;
      blockTiles.add(cell);
      const cx = (x / CHUNK) | 0, cz = (z / CHUNK) | 0;
      const xs = [cx], zs = [cz];
      if (x % CHUNK === 0 && cx > 0) xs.push(cx - 1);
      if (x % CHUNK === CHUNK - 1 && cx < 3) xs.push(cx + 1);
      if (z % CHUNK === 0 && cz > 0) zs.push(cz - 1);
      if (z % CHUNK === CHUNK - 1 && cz < 3) zs.push(cz + 1);
      const value = Math.imul(x * 131 + z * 7 + 1, 16777619);
      for (const bz of zs) for (const bx of xs) {
        const k = bz * 16 + bx, q = blockedHashes.get(k) || { sum: 0, xor: 0, count: 0 };
        q.sum = (q.sum + value) >>> 0; q.xor ^= value; q.count++;
        blockedHashes.set(k, q);
      }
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
      h = Math.imul(h ^ (b.variant | 0), 16777619);
      h = Math.imul(h ^ (b.x * 131 + b.y * 7), 16777619);
      h = Math.imul(h ^ (b.w * 17 + b.h * 5), 16777619);
      h = Math.imul(h ^ typeId(b.type), 16777619);
      h = Math.imul(h ^ stateId(b.state), 16777619);
      h = Math.imul(h ^ Math.round(buildingFacing(b)*2/Math.PI),16777619);
      if(hasSeasonalPlants(b))h=Math.imul(h^((renderSeason+1)*0x9e3779b9),16777619);
      /* only the tiles the building stands on: a halo made every house on a
         border repaint its neighbour as well */
      for (let z = b.y; z < b.y + b.h; z += 1) {
        for (let x = b.x; x < b.x + b.w; x += 1) {
          addBlockedTile(x, z);
          const k = chunkKey(Math.max(0, Math.min(N - 1, x)), Math.max(0, Math.min(N - 1, z)));
          extra.set(k, Math.imul((extra.get(k) || 2166136261) ^ h, 16777619));
          let set = blockedAt.get(k);
          if (!set) { set = new Set(); blockedAt.set(k, set); }
          set.add(x * 128 + z);
        }
      }
    }

    /* Rival lots use the same domain records and chunk meshes as player lots.
       They are static until Rival.build/release changes, so fold each record
       into the touched chunk signature and reuse the ordinary building cache. */
    const rivalBuildings = g.rival && Array.isArray(g.rival.buildings) ? g.rival.buildings : [];
    for (const source of rivalBuildings) {
      const defn = BUILDINGS[source.type];
      if (!defn || !Number.isInteger(source.x) || !Number.isInteger(source.y) ||
          source.x < 0 || source.y < 0 || source.x >= N || source.y >= N) continue;
      // Rival lots occupy one tile in the shared world, matching Canvas 2D.
      const b = { ...source, id: source.y * N + source.x + 1, w: 1, h: 1,
        variant: source.variant || 0, cat: defn.cat || 'home', state: 'idle', rival: true };
      const ck = chunkKey(b.x + .5, b.y + .5);
      (groups.get(ck) || groups.set(ck, []).get(ck)).push(b);
      let h = 2166136261;
      h = Math.imul(h ^ b.id, 16777619);
      h = Math.imul(h ^ (b.level | 0), 16777619);
      h = Math.imul(h ^ (b.variant | 0), 16777619);
      h = Math.imul(h ^ (b.x * 131 + b.y * 7), 16777619);
      h = Math.imul(h ^ typeId(b.type), 16777619);
      h = Math.imul(h ^ stateId(b.state), 16777619);
      h = Math.imul(h ^ 0x52495641, 16777619);
      const cell = b.x * 128 + b.y;
      addBlockedTile(b.x, b.y);
      const k = chunkKey(b.x, b.y);
      extra.set(k, Math.imul((extra.get(k) || 2166136261) ^ h, 16777619));
      let set = blockedAt.get(k);
      if (!set) { set = new Set(); blockedAt.set(k, set); }
      set.add(cell);
    }

    totalV = 0;
    let nearSquares = 0, farSquares = 0;
    const wireChunks=trolleyLines()?.chunks;
    const t0 = performance.now();
    let built = 0, builtParts = null;
    for (let cz = 0; cz < N; cz += CHUNK) for (let cx = 0; cx < N; cx += CHUNK) {
      const k = chunkKey(cx, cz);
      const list = groups.get(k) || [];
      /* a square is stale when a road under it moved or a building on it
         changed; the signature is what the square was built from */
      if (roadHashRevision !== g.roadRevision) { roadHashes.clear(); roadHashRevision = g.roadRevision; }
      let h = roadHashes.get(k);
      if (h === undefined) {
        h = 2166136261;
        for (let z = cz - 2; z <= cz + CHUNK + 1; z++) for (let x = cx - 2; x <= cx + CHUNK + 1; x++) {
          const v = x >= 0 && z >= 0 && x < N && z < N ? g.road[g.idx(x, z)] : 0;
          h = Math.imul(h ^ v, 16777619);
        }
        roadHashes.set(k, h);
      }
      const c = chunkRec(k);
      /* the street layer carries the contact shadows, so it is stale when a
         wall appears beside it as well as when a road moves */
      const blockedHash = blockedHashes.get(k);
      const old = blockedHash ? Math.imul(blockedHash.sum ^ blockedHash.xor ^ blockedHash.count, 16777619) : 0;
      // Ground depends on road cells and building footprint occupancy. Building
      // art, level and state changes belong to the city-layer signature above;
      // they must not force a full street-layer rebuild.
      const gsig = Math.imul(h ^ old, 16777619);
      if (c.gsig !== gsig) {
        buildStreet(c, k, roadAt, paved, blocked);
        c.gsig = gsig;
      }
      /* a square keeps its fine detail while it is near the eye and loses it
         when it is far: same city, fewer triangles where nobody can see them */
      c.k = k;
      const lod = lodWanted(c, cam.tx, cam.tz);
      const wired=lod&&wireChunks?.has(cx/CHUNK+','+cz/CHUNK);
      const sig = Math.imul(h ^ (extra.get(k) || 0) ^ (shadowOK ? 1 : 2) ^ (meshRev * 0x9e37) ^ (wired?0x4821:0) ^
                             (lod ? 0x51 : 0x9d) ^ (propSig.get(k) || 0), 16777619);
      if (c.sig !== sig) {
        const mine = blockedAt.get(k);
        buildCity(c, k, roadAt, paved, list, mine ? ((x, y) => mine.has(x * 128 + y)) : null, lod,
                  propGroups.get(k));
        c.sig = sig;
        built++;
        builtParts = { k, n: list.length, ...c.parts };
        if (lod) nearSquares++; else farSquares++;
      } else if (c.lod === 0) farSquares++;
      else nearSquares++;
      // Unchanged chunks still own their meshes until their next rebuild.
      for (const key of c.buildingKeys) used.add(key);
      for (const key of c.propKeys) propUsed.add(key);
      totalV += c.n + c.gn;
    }
    lastBuild = { chunks: built, ms: +(performance.now() - t0).toFixed(2), verts: totalV / 10, parts: builtParts,
      near: nearSquares, far: farSquares };
    lastBuildMs = lastBuild.ms;
    for (const k of bCache.keys()) if (!used.has(k)) bCache.delete(k);
    used.clear();
    for (const k of propCache.keys()) if (!propUsed.has(k)) propCache.delete(k);
    propUsed.clear();
  }

  /* the squares in front of the camera, nearest first */
  let outerDestinations=null,outerNetwork=null,loadingOuter=false,retryOuterAt=0;
  function connectOuter(data){
    if(outerNetwork)return;
    const network=OuterTransit.prepare(data);
    outerDestinations={places:data.places||[],stops:data.stops||[]};
    outerNetwork=network;
  }
  function prepareOuter(now){
    if(outerNetwork||loadingOuter||now<retryOuterAt||typeof CityMap==='undefined')return;
    if(Math.min(cam.tx,cam.tz,GRID-cam.tx,GRID-cam.tz)>6)return;
    loadingOuter=true;
    CityMap.loadWorld().then(connectOuter).catch(error=>{
      retryOuterAt=performance.now()+15000;
      console.warn('Exterior map unavailable',error);
    }).finally(()=>{loadingOuter=false;});
  }
  const outerBuffers=new Map();
  // Near-field trim is batched separately from the 24-tile terrain.
  // Keep the source polygon and floor count authoritative for every LOD.
  const outerTrim=new Map();
  // Short ground cover has no collision volume. Generate it once per
  // nearby four-tile group, independently of camera angle and game RNG.
  function outerMeadow(x,z,network){
    let state=(Math.imul(x,73856093)^Math.imul(z,19349663))>>>0;
    const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    const colors=['#627d32','#35572b','#78943c','#95a352','#537337'].map(c=>rgb(c));
    // Prefilter the neighboring chunks once for the complete group.
    const roads=[];
    network.nearby(x,z,2.6,(_key,_x,_z,list)=>{
      for(let i=0;i<list.length;i+=5){
        const ax=list[i+1],az=list[i+2],bx=list[i+3],bz=list[i+4];
        if(Math.min(ax,bx)>x+2.6||Math.max(ax,bx)<x-2.6||
           Math.min(az,bz)>z+2.6||Math.max(az,bz)<z-2.6)continue;
        roads.push({ax,az,dx:bx-ax,dz:bz-az,r:OuterStreets.width(list[i])+.16});
      }
    });
    for(let i=0;i<96;i++){
      const a=x-1.9+random()*3.8,b=z-1.9+random()*3.8;
      if(roads.some(({ax,az,dx,dz,r})=>{
        const u=a-ax,v=b-az,t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)));
        return (u-t*dx)**2+(v-t*dz)**2<r*r;
      })||!network.clearDisc(a,b,.09))continue;
      const h=.013+.021*random();
      for(let j=0;j<14;j++){
        const angle=j*2.4+i,dx=Math.cos(angle),dz=Math.sin(angle);
        const r=random()*.046,u=a+dx*r,v=b+dz*r,w=.002+.003*random();
        const y=h*(.55+.45*random()),col=colors[(i+j)%colors.length];
        // Darker upright bases and a brighter sun-facing tip.
        triN([u+dz*w,0,v-dx*w],[-dx*.8,.6,-dz*.8],
          [u+dx*.017,y,v+dz*.017],[0,1,0],
          [u-dz*w,0,v+dx*w],[-dx*.8,.6,-dz*.8],col);
      }
    }
  }
  function outerBuilding(p,detail,trimOnly=false){
    const floors=p[0],h=floors*.125,points=[],seed=Math.abs(p[1]*31+p[2]);
    const paint=rgb(['#ecd6aa','#d9c7bc','#b8cbd0','#e3dfcc','#c6b7a3','#e6b39a','#c5cabb'][seed%7]);
    const accent=rgb(['#a95f44','#537d80','#817166','#ba8740','#6c808e'][seed%5]);
    const roof=rgb(h<.5?['#a75740','#894439','#b56847'][seed%3]:'#80888e');
    const skyGlass=rgb('#607f94'),blueGlass=rgb('#405b85'),trim=mix(paint,[1,.98,.91],.59),base=shade(paint,.62),iron=rgb('#414b51');
    const turn=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
    let longest=0,entry=0;
    for(let i=1;i<p.length;i+=2){
      const j=i+2<p.length?i+2:1;
      const len=Math.hypot(p[j]-p[i],p[j+1]-p[i+1]);
      if(len>longest){longest=len;entry=i;}
    }
    for(let i=1;i<p.length;i+=2){
      const x=48+p[i]/25,z=48+p[i+1]/25;
      const j=i+2<p.length?i+2:1,dx=(p[j]-p[i])/25,dz=(p[j+1]-p[i+1])/25;
      const len=Math.hypot(dx,dz);
      if(!len)continue;
      points.push([x,h,z]);
      const nx=dz/len,nz=-dx/len,normal=[nx,0,nz];
      const at=(u,y,d)=>[x+dx*u+nx*d,y,z+dz*u+nz*d];
      function face(lo,hi,y0,y1,d,col,em){
        quad(at(lo,y0,d),at(lo,y1,d),at(hi,y1,d),at(hi,y0,d),normal,col,em);
      }
      function ledge(l,r,y,d,col){
        quad(at(l,y,0),at(r,y,0),at(r,y,d),at(l,y,d),[0,1,0],col);
        face(l,r,y-.006,y,d,shade(col,.76));
      }
      if(!trimOnly){
        if(!detail)face(0,1,0,h,0,paint);
        else{
          face(0,1,0,.026,0,base);
          face(0,1,.026,h-.012,0,paint);
          face(0,1,h-.012,h,0,floors<4?shade(roof,.64):trim);
        }
      }else if(len>.13){
        ledge(0,1,h,.012,trim);
        // Rolled metal gutter, lip and a folded downpipe at the return.
        if(floors<=3&&len>.30){
          face(0,1,h-.014,h-.006,.011,iron);
          face(0,1,h-.009,h-.006,.013,shade(iron,1.52));
          const u=.021/len,w=.006/len;
          face(u-w,u,.012,h-.009,.009,shade(iron,.74));
          face(u,u+w,.012,h-.009,.009,shade(iron,1.37));
          for(const y of [.032,h-.036])face(u-w*1.3,u+w*1.3,y,y+.004,.011,base);
        }
        if(floors>2)ledge(0,1,.124,.009,base);
      }
      if(!detail||len<=.13)continue;
      const count=Math.ceil(len/.21);
      for(let floor=0;floor<floors;floor++)for(let n=0;n<count;n++){
        const key=seed+i*17+floor*13+n*7,lit=key%9<2;
        const door=floor===0&&i===entry&&n===Math.floor(count/2)&&len>.22;
        const l=(n+.23)/count,r=(n+.77)/count,c=(l+r)/2;
        const y=floor*.125,b=y+(door?.004:.038),t=y+.097;
        if(!trimOnly){
          // Warm apartments, cooler stairwells and unlit windows.
          // Keep the coarse mesh and close trim on the same lighting seed.
          const glass=key%3===0?skyGlass:blueGlass;
          face(l,r,b,t,.004,door?iron:lit?mix(glass,GLASS_LIT,.38):glass,lit&&!door?(key%2?.83:.54):0);
          continue;
        }
        if(floor>=12)continue;
        if(door){
          face(l+.004/len,r-.004/len,.038,.074,.007,rgb('#576260'),.28);
          const jamb=.006/len;
          face(l-jamb,l,.004,.103,.011,trim);
          face(r,r+jamb,.004,.103,.011,trim);
          face(l-jamb,r+jamb,.094,.103,.011,trim);
          ledge(l-jamb,r+jamb,.009,.024,base);
          ledge(l-jamb,r+jamb,.105,.032,accent);
          // A shallow porch, backlit fanlight and paired timber panels.
          face(l+.004/len,r-.004/len,.078,.088,.008,rgb('#f6d69d'),.78);
          face(l,r,.074,.078,.008,iron);
          for(const u of [l,c]){
            face(u+.003/len,u+(r-l)/2-.003/len,.012,.034,.008,rgb('#795139'));
          }
          face(l-jamb,r+jamb,.098,.101,.033,iron);
          face(c-.009/len,c+.009/len,.089,.104,.034,iron);
          face(c-.006/len,c+.006/len,.091,.101,.035,rgb('#ffe0a2'),1.25);
          // Brass pull on the right leaf, below the transom.
          face(r-.012/len,r-.009/len,.036,.053,.012,rgb('#d5b275'));
        }else{
          // Return faces close the reveal between the glass and the
          // front trim, catching light on one jamb and shading the other.
          if(floors<=3){
            for(const u of [l,r]){
              const side=u===l?1:-1;
              quad(at(u,b,.004),at(u,t,.004),at(u,t,.008),at(u,b,.008),
                [side*dx/len,0,side*dz/len],shade(paint,.66));
            }
            face(l,r,t-.004,t,.0085,shade(trim,.62));
            if(floor>0&&key%3===0&&len/count>.13){
              // Louvered timber shutters, clear of the sill and downpipe.
              for(const u of [l-.147/count,r+.045/count]){
                face(u,u+.102/count,b,t,.006,shade(accent,.68));
                for(let j=0;j<4;j++){
                  const y0=b+.004+j*.013;
                  face(u,u+.102/count,y0,y0+.007,.008,accent);
                }
              }
            }
            const w=Math.min(.005/len,.06/count);
            face(l-w,l,b,t,.008,trim);
            face(r,r+w,b,t,.008,trim);
            face(l-w,r+w,t,t+.005,.008,trim);
            // Split the transom around the central mullion to avoid depth ties.
            face(l,c-.002/len,t-.015,t-.012,.009,trim);
            face(c+.002/len,r,t-.015,t-.012,.009,trim);
            face(l,r,t-.012,t,.008,skyGlass);
            if(key%4!==0){
              const curtain=key%2?l:r-.13/count;
              face(curtain,curtain+.13/count,b,t-.015,.006,shade(paint,.82));
              const fold=curtain+.04/count;
              face(fold,fold+.024/count,b,t-.015,.007,shade(paint,.51));
            }else{
              const drop=.021+.005*(key%3);
              face(l,r,t-drop,t-.015,.006,trim);
              face(l,r,t-drop-.002,t-drop,.006,base);
            }
          }
          if(key%4===0&&floors>3)face(l,r,t-.021,t,.007,shade(trim,.76));
          ledge(l-.035/count,r+.035/count,b,.012,trim);
          if(floors<=3&&key%3===1&&len/count>.14){
            // A terracotta trough on the sill, with overlapping clusters
            // of geraniums. All variation is fixed to the building bay.
            const clay=rgb('#a45637'),leaf=rgb('#386032');
            face(l,r,b,b+.012,.018,clay);
            face(l,r,b+.009,b+.013,.019,shade(clay,1.34));
            quad(at(l,b+.013,.008),at(r,b+.013,.008),at(r,b+.013,.018),at(l,b+.013,.018),[0,1,0],leaf);
            for(let j=0;j<5;j++){
              const u=l+(r-l)*(j+.5)/5,dy=b+.018+.003*((key+j)%3);
              tri(at(u-.066/count,b+.01,.020),at(u,dy+.005,.015),at(u+.066/count,b+.01,.020),normal,shade(leaf,1+j%2*.48));
              if(j%2===0)face(u-.025/count,u+.025/count,dy-.003,dy+.003,.021,key%2?rgb('#df4555'):rgb('#ffd3b8'));
            }
          }
        }
        face(c-.002/len,c+.002/len,b,t,.009,door?iron:trim);
        if(floor>0&&floors>=3&&n%3===seed%3&&count>=3){
          const a=(n+.1)/count,bx=(n+.9)/count;
          face(a,bx,y+.006,y+.108,.002,accent);
          ledge(a,bx,y+.018,.038,trim);
          face(a,bx,y+.018,y+.046,.038,key%2?base:accent);
          face(a,bx,y+.046,y+.051,.038,iron);
          for(const u of [a,bx]){
            const s=u===a?-1:1;
            quad(at(u,y+.012,0),at(u,y+.051,0),at(u,y+.051,.038),at(u,y+.012,.038),
              [s*dx/len,0,s*dz/len],shade(accent,.76));
          }
        }
      }
    }
    // A low hipped roof fits entirely inside a convex four-sided house.
    // The ridge follows the long axis. Never bridge a concave courtyard.
    if(floors<=3&&points.length===4&&longest<=32&&
       points.every((a,i)=>turn(a,points[(i+1)%4],points[(i+2)%4])>.008)){
      const length=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
      if(length(points[0],points[1])<length(points[1],points[2]))points.push(points.shift());
      const [a,b,c,d]=points,span=Math.min(length(a,d),length(b,c));
      const mid=(p,q)=>[(p[0]+q[0])/2,h+Math.min(.11,span*.24),(p[2]+q[2])/2];
      const left=mid(a,d),right=mid(b,c),inset=Math.min(.38,span*.36/length(left,right));
      const u=mix(left,right,inset),v=mix(right,left,inset);
      if(trimOnly){
        // Ridge caps have a narrow lit crest and two pitched flanks.
        // Keep the cap narrow enough to sit over the two hips.
        const axis=length(u,v);
        if(axis>.08&&span>.17){
          const dx=(v[0]-u[0])/axis,dz=(v[2]-u[2])/axis;
          const ridge=(p,w,y)=>[p[0]-dz*w,p[1]+y,p[2]+dx*w];
          for(const side of [-1,1]){
            const a0=ridge(u,0,.009),b0=ridge(v,0,.009);
            const a1=ridge(u,.012*side,.001),b1=ridge(v,.012*side,.001);
            quad(a0,b0,b1,a1,[-dz*side*.6,.8,dx*side*.6],shade(roof,1.25));
          }
        }
        // Keep the entire stack inside the convex roof, including its cap.
        const center=mix(u,v,seed%2?.28:.72);
        const ring=(r,y)=>[[r,r],[-r,r],[-r,-r],[r,-r]].map(([x,z])=>[center[0]+x,y,center[2]+z]);
        if(span>.24&&points.every((a,i)=>ring(.023,h).every(q=>turn(a,points[(i+1)%4],q)>0))){
          const top=center[1]+.065;
          function stack(r,y,t,col){
            const lo=ring(r,y),hi=ring(r,t);
            for(let i=0;i<4;i++){
              const j=(i+1)%4;
              quad(lo[i],hi[i],hi[j],lo[j],[[0,0,1],[-1,0,0],[0,0,-1],[1,0,0]][i],col);
            }
            return hi;
          }
          stack(.017,h,top,shade(roof,1.24));
          const cap=stack(.023,top,top+.011,base);
          quad(cap[3],cap[2],cap[1],cap[0],[0,1,0],iron);
        }
        return;
      }
      function slope(a,b,c,col){
        const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],i=c[0]-a[0],j=c[1]-a[1],k=c[2]-a[2];
        const n=[y*k-z*j,z*i-x*k,x*j-y*i];
        tri(a,b,c,shade(n,1/Math.hypot(...n)),col);
      }
      slope(a,u,b,roof);slope(u,v,b,roof);slope(b,v,c,shade(roof,.89));
      slope(c,v,d,roof);slope(v,u,d,roof);slope(d,u,a,shade(roof,.89));
      return;
    }
    if(trimOnly)return;
    // Clip convex ears so concave courtyards stay open.
    while(points.length>=3){
      let cut=false;
      for(let i=0;i<points.length;i++){
        const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length];
        if(turn(a,b,c)<0)continue;
        if(turn(a,b,c)>0){
          if(points.some(q=>q!==a&&q!==b&&q!==c&&turn(a,b,q)>=0&&turn(b,c,q)>=0&&turn(c,a,q)>=0))continue;
          tri(a,c,b,[0,1,0],roof);
        }
        points.splice(i,1);cut=true;break;
      }
      if(!cut)break;
    }
  }
  function drawOuter(){
    const keep=new Set(),trimKeys=new Set();
    outerNetwork.nearby(cam.tx,cam.tz,firstPerson()?110:cam.dist*1.25+12,(key,x,z,segments)=>{
      const near=Math.hypot(x+12-cam.tx,z+12-cam.tz)<32;
      keep.add(key);
      let c=outerBuffers.get(key);
      if(!c||near!==c.near){
        c=c||{};c.near=near;
        const saved=out;
        out=[];
        const x0=Math.max(OuterStreets.min,x),z0=Math.max(OuterStreets.min,z);
        const x1=Math.min(OuterStreets.max,x+OuterStreets.side),z1=Math.min(OuterStreets.max,z+OuterStreets.side);
        quad([x0,0,z0],[x0,0,z1],[x1,0,z1],[x1,0,z0],[0,1,0],GROUND.grass);
        const water=outerNetwork.water[key];
        if(water){
          const color=rgb('#4188a2'),scale=WorldScale.metresPerTile;
          const point=i=>[48+water[i]/scale,.008,48+water[i+1]/scale];
          for(let n=0;n<water.length;n+=6)tri(point(n),point(n+2),point(n+4),[0,1,0],color,-1);
        }
        const asphalt=rgb('#555862'),paving=rgb('#b9b7ac'),mark=rgb('#e5dfce'),rail=rgb('#646572');
        for(let i=0;i<segments.length;i+=5){
          const kind=segments[i],a=segments[i+1],b=segments[i+2],dx=segments[i+3]-a,dz=segments[i+4]-b;
          const len=Math.hypot(dx,dz),F=carFrame(a,b,dx/len,dz/len);
          function strip(lo,hi,h,col,start=0,end=len){
            const pt=(s,t)=>[a+F.ux*s+F.vx*t,h,b+F.uz*s+F.vz*t];
            snowRoad(pt(start,lo),pt(start,hi),pt(end,hi),pt(end,lo),col,col===asphalt?-.72:col===paving?-.35:-.2);
          }
          if(kind===3){
            strip(-.08,.08,.048,rail);
            for(const sign of [-1,1])strip(sign*.045-.006,sign*.045+.006,.055,mark);
          }else{
            const w=OuterStreets.width(kind);
            strip(-w-.065,w+.065,.014,paving,-.025,len+.025);
            strip(-w,w,.030,asphalt,-.02,len+.02);
            if(kind)for(let s=0;s<len;s+=.44)strip(-.009,.009,.036,mark,s,Math.min(len,s+.22));
          }
        }
        for(const p of outerNetwork.buildings[key]||[])outerBuilding(p,near);
        uploadLayer(out,c,'v');out=saved;c.f=null;
        outerBuffers.set(key,c);
      }
      bind(c.buf,c.n);
      if(!near||(!firstPerson()&&cam.dist>24))return;
      // Four-tile groups avoid rebuilding an entire district as the
      // walker moves. Hysteresis keeps trim stable near a group boundary.
      if(!c.groups){
        c.groups=new Map();
        for(const p of outerNetwork.buildings[key]||[]){
          const x=4*Math.floor((48+p[1]/25)/4)+2,z=4*Math.floor((48+p[2]/25)/4)+2;
          const id=key+'|'+x+','+z;
          if(!c.groups.has(id))c.groups.set(id,{x,z,rows:[]});
          c.groups.get(id).rows.push(p);
        }
      }
      for(const [id,g] of c.groups){
        let t=outerTrim.get(id);
        if(Math.hypot(g.x-cam.tx,g.z-cam.tz)>(t?11:9))continue;
        trimKeys.add(id);
        if(!t){
          const saved=out;out=[];t={};
          for(const row of g.rows)outerBuilding(row,true,true);
          uploadLayer(out,t,'v');out=saved;t.f=null;
          outerTrim.set(id,t);
        }
        if(t.n)bind(t.buf,t.n);
      }
    });
    // Bound the meadow workload to nine cached groups at walking height.
    // Open lots need grass even in groups without any house meshes.
    if(firstPerson()){
      const cx=4*Math.floor(cam.tx/4)+2,cz=4*Math.floor(cam.tz/4)+2;
      for(let x=cx-4;x<=cx+4;x+=4)for(let z=cz-4;z<=cz+4;z+=4){
        if(OuterStreets.central(x,z))continue;
        const id='grass|'+x+','+z;
        trimKeys.add(id);
        let t=outerTrim.get(id);
        if(!t){
          const saved=out;out=[];t={};
          outerMeadow(x,z,outerNetwork);
          if(out.length)uploadLayer(out,t,'v');else t.buf=null;
          out=saved;outerTrim.set(id,t);
        }
        if(t.n)bind(t.buf,t.n);
      }
    }
    for(const [id,t] of outerTrim)if(!trimKeys.has(id)){
      gl.deleteBuffer(t.buf);outerTrim.delete(id);
    }
    for(const [key,c] of outerBuffers)if(!keep.has(key)){
      gl.deleteBuffer(c.buf);outerBuffers.delete(key);
    }
  }

  function drawCity(eye) {
    const reach = cam.dist + 55;
    for (const c of chunks.values()) {
      if (!c.n && !c.gn) continue;
      if (Math.hypot(c.cx - eye[0], c.cz - eye[2]) > c.r + reach) continue;
      if (c.gn) bind(c.gbuf, c.gn);
      if (c.n) bind(c.buf, c.n);
    }
    if(outerNetwork)drawOuter();
    else if (farChunk && farChunk.n) bind(farChunk.buf, farChunk.n);
  }


  /* a smooth-shaded ball: the foliage on a tree, the head of a fountain */
  function sphere(cx, cy, cz, r, col, seg, rings) {
    seg = seg || 8; rings = rings || 5;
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
    cylinder(x, z, .008, .62 * s, .055 * s, 3, rgb('#6f5237'));
    sphere(x, 1.02 * s, z, .40 * s, rgb('#4e7a3e'), 4, 3);
  }

  /* a chestnut: taller, wider, and the paler green of a tree in flower */
  function chestnut(x, z, s) {
    cylinder(x, z, .008, .78 * s, .07 * s, 3, rgb('#6b4f35'));
    sphere(x, 1.24 * s, z, .48 * s, rgb('#5c8a42'), 4, 3);
    sphere(x - .18 * s, 1.06 * s, z + .11 * s, .30 * s, rgb('#6f9c50'), 4, 2);
    sphere(x + .02 * s, 1.44 * s, z + .04 * s, .25 * s, rgb('#77a556'), 4, 2);
  }

  /* a spruce: stacked skirts, dark, the tree of the Vitosha foothills */
  function pine(x, z, s) {
    const h = 2.15 * s;
    cylinder(x, z, 0, h * .4, .05 * s, 4, rgb('#5b4531'));
    for (let i = 0; i < 3; i++) {
      const y = h * (.2 + i * .24), r = (.33 - i * .08) * s;
      cone(x, z, y, r, h * .40, 6, rgb(['#2c4c31', '#335838', '#3a613d'][i]));
    }
  }

  /* a bush: three low balls, the size of a hedge clump */
  function bushProp(x, z, s) {
    sphere(x, .17 * s, z, .19 * s, rgb('#4d7a3b'), 4, 3);
  }

  /* ---------- the trees and bushes of the empty city ----------
     The 2D board scatters a tree or a bush on the open ground and draws it at
     the middle of its tile; the 3D city draws the same thing at the same place
     and the same size, so a park looks like the same park in both views. */
  const propCache = new Map(), propUsed = new Set();
  function environmentMesh(asset,x,z,scale=1){
    const model=SofiaEnvironment.mesh(asset);if(!model)return;
    const a=model.vertices;
    for(let i=0;i<a.length;i+=10)out.push(x+a[i]*scale,a[i+1]*scale,z+a[i+2]*scale,a[i+3],a[i+4],a[i+5],a[i+6],a[i+7],a[i+8],asset.season!=null&&a[i+9]===0?-8:a[i+9]);
  }
  function parkAsset(kind,n,x,z,s=1){environmentMesh(SofiaEnvironment.street(kind,n,!!detail),x,z,s);}
  /* far away a tree is a trunk and a cone: a hundred triangles of foliage on
     a square that small is spent where nobody can see it */
  function propMesh(p, cheap, localSeason) {
    const keep = out;
    out = [];
    const s = p.s || 1, x = p.x + .5, z = p.y + .5;
    environmentMesh(SofiaEnvironment.vegetation(p.kind,SofiaEnvironment.seed(p.x,p.y),!cheap,localSeason),x,z,s);
    const v = out;
    out = keep;
    return v;
  }

  function scatterProps(props, roadAt, blocked, cheap, pieces, keys) {
    for (const p of props) {
      if (roadAt(p.x, p.y)) continue;
      if (blocked && blocked(p.x, p.y)) continue;
      const localSeason=SofiaEnvironment.siteSeason(p.kind,p.x,p.y,renderSeason,game.t);
      const key = p.x * 128 + p.y + (cheap ? 999999 : 0)+localSeason*10000000;
      let ent = propCache.get(key);
      if (!ent || ent.kind !== p.kind || ent.s !== p.s) {
        ent = { kind: p.kind, s: p.s, v: new Float32Array(propMesh(p, cheap, localSeason)) };
        propCache.set(key, ent);
      }
      keys.push(key);
      pieces.push(ent.v);
    }
  }

  /* ---------- the street ---------- */
  /* one unit is about eight metres, so a walker is a quarter of a tile tall */
  const PED_S = WorldScale.pedestrianMeshScale;
  let pedDetail='near';
  const pedLods=new WeakMap();
  let pedStats={detailedActors:0,detailedTriangles:0,closePeople:0,near:0,mid:0,far:0,cacheBuilds:0,meshVertices:0};

  /* A tapered tube between two points. Four faces, shaded by the face normal
     against the sun: a leg is a cylinder, and a cylinder is what a person is
     made of. `flat` squashes the section across the axis, which is how a chest
     is wider than it is deep. */
  function limb(a, b, w0, w1, col, flat, ax, az, sides) {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const L = Math.hypot(ux, uy, uz) || 1;
    ux /= L; uy /= L; uz /= L;
    /* the section's own axes: the caller's, when it has one (a chest is wide
       across the shoulders and thin through them), otherwise any pair that is
       not parallel to the limb */
    let rx, rz;
    if (ax !== undefined) { rx = ax; rz = az; }
    else if (Math.abs(uz) > .9) { rx = 1; rz = 0; }
    else { rx = 0; rz = 1; }
    let cx = uy * rz - uz * 0, cy = uz * rx - ux * rz, cz = ux * 0 - uy * rx;
    const cl = Math.hypot(cx, cy, cz) || 1;
    cx /= cl; cy /= cl; cz /= cl;
    const dx = cy * uz - cz * uy, dy = cz * ux - cx * uz, dz = cx * uy - cy * ux;
    const f = flat || 1, sd = sun.dir;
    const n = pedDetail==='near'?Math.max(10,sides||10):pedDetail==='mid'?6:4;
    /* a square section is a box on end; six or eight read as a limb. The
       radius is stretched by 1/cos so a six-sided shin is as thick as the
       four-sided one it replaces, corner to corner */
    const A=[],B=[],N=[];
    for(let i=0;i<n;i++){
      const t=i*Math.PI*2/n,sx=Math.cos(t),sz=Math.sin(t);
      const px=cx*sx*f+dx*sz,py=cy*sx*f+dy*sz,pz=cz*sx*f+dz*sz;
      A.push([a[0]+px*w0,a[1]+py*w0,a[2]+pz*w0]);
      B.push([b[0]+px*w1,b[1]+py*w1,b[2]+pz*w1]);
      let nx=cx*sx/f+dx*sz,ny=cy*sx/f+dy*sz,nz=cz*sx/f+dz*sz;
      const nl=Math.hypot(nx,ny,nz)||1;
      N.push([nx/nl,ny/nl,nz/nl]);
    }
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      triN(A[i],N[i],A[j],N[j],B[j],N[j],col);
      triN(A[i],N[i],B[j],N[j],B[i],N[i],col);
    }
  }

  // Rounded head/face volumes with smooth vertex normals, not faceted cubes.
  function pedEllipsoid(x,y,z,rx,ry,rz,col,segments=12,rings=8){
    if(pedDetail==='mid'){segments=Math.min(segments,8);rings=Math.min(rings,5);}
    if(pedDetail==='far'){segments=Math.min(segments,5);rings=Math.min(rings,3);}
    const sample=(i,j)=>{
      const t=-Math.PI/2+i*Math.PI/rings,a=j*Math.PI*2/segments,c=Math.cos(t);
      const u=c*Math.cos(a),v=Math.sin(t),w=c*Math.sin(a),l=Math.hypot(u/rx,v/ry,w/rz)||1;
      return [[x+u*rx,y+v*ry,z+w*rz],[u/rx/l,v/ry/l,w/rz/l]];
    };
    for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){
      const a=sample(i,j),b=sample(i,j+1),c=sample(i+1,j+1),d=sample(i+1,j);
      triN(a[0],a[1],b[0],b[1],c[0],c[1],col);
      triN(a[0],a[1],c[0],c[1],d[0],d[1],col);
    }
  }

  /* The same clothing choices apply to skinned walkers, procedural fallbacks
     and the baked atlas when the camera moves away. */
  const DRESS = ['#5a4a6a', '#7a3a4a', '#3f5a72', '#6a5a3a'];
  function dressFor(p) {return SofiaActorAssets.appearance(p,game);}

  /* the walker's body is built once per pose, not once per frame: the frame
     only copies it to where the walker stands */
  const pedMeshes = new WeakMap();
  let pedScratch = [];
  function walkerMesh(p,lod,allowImport=false,opacity=1,distance=0) {
    const d=dressFor(p),phase=SofiaPedRig.frames(p.ph);
    const gait=SofiaPedRig.gait(p.gait??(p.idle?0:1));
    // Imported frames share geometry across people; actions retain the jointed fallback.
    if(allowImport&&lod==='near'){
      const close=firstPerson()&&distance<1.6&&pedStats.closePeople<2;
      if(close)pedStats.closePeople++;
      const model=SofiaActorAssets.person(p.seed,d.season,close);
      if(model&&pedStats.importedTriangles+model.triangles<=SofiaPedRig.importBudget.triangles){
        pedStats.importedActors++;pedStats.importedTriangles+=model.triangles;
        if(model.triangles>3000){
          pedStats.detailedActors++;
          pedStats.detailedTriangles+=model.triangles;
        }
        if(model.skinned)pedStats.skinnedActors++;else pedStats.morphFallbackActors++;
        const scale=PED_S*.96*(p.hgt||1);
        if(model.skinned){
          const short=d.coat&&WorldScale.shortStride(SofiaActorAssets.registry.pedestrianEntry(p.seed,'winter')?.id);
          const cycle=short?(p.coatPhase??p.ph):p.ph;
          const span=(short?WorldScale.coatGaitCycleModelUnits:WorldScale.pedestrianGaitCycleModelUnits)/2;
          const basePose=SofiaActorAssets.skinPalette(model,short?SofiaPedRig.frames(cycle):phase,gait);
          const palette=SofiaActorAssets.lifePose(model,basePose,game.vt+13*d.seed,gait,false,cycle,d.seed,span,short);
          const photo=p.photoBlend??(p.photo>0?1:0),umbrella=p.umbrellaBlend??(d.umbrella?1:0);
          const action=p.reach>.03?'door':photo>.03?'photo':umbrella>.03?'umbrella':p.chatBlend>.03?'chat':null;
          const amount=action==='door'?p.reach:action==='photo'?photo:action==='chat'?p.chatBlend:umbrella;
          const pose=action?SofiaActorAssets.actionPose(model,palette,action,amount):{palette,grip:null};
          if(action&&pose.grip){pedStats.actionSkinnedActors=(pedStats.actionSkinnedActors||0)+1;
            if((action==='photo'||action==='umbrella')&&amount>.55)importedAccessory(p,scale,action,pose.grip,d,opacity,distance);}
          if(distance<2&&pedStats.importedTriangles+(model.triangles>3000?204:68)<=SofiaPedRig.importBudget.triangles){
            const face=SofiaActorAssets.faceFrame(model,pose.palette,game.vt+7*d.seed);
            pedStats.importedTriangles+=face.length/30;
            if(model.triangles>3000)pedStats.detailedTriangles+=face.length/30;
            const previous=out,start=fadeV.length;
            if(opacity<.999)out=fadeV;
            emitFace(face,p.x,walkerBase(p),p.y,scale,Math.atan2(p.fx||0,p.fy??1),0);
            out=previous;
            if(opacity<.999){
              for(let i=start+9;i<fadeV.length;i+=10)fadeV[i]=packFadeEmission(0,opacity);
              fadeItems.push({kind:'cpuPed',start,n:fadeV.length-start,distance,opacity});
            }
          }
          return {skinModel:model,palette:pose.palette,scale};
        }
        if(gait<.001)return {a:model.idle,b:model.idle,idle:model.idle,t:0,gait:0,scale};
        return {a:model.frames[phase.a],b:model.frames[phase.b],idle:model.idle,t:phase.t,gait,scale};
      }
    }
    const base=d.key+'|'+(p.photo>0?'p':'-')+'|'+lod;
    let cache=pedMeshes.get(p);
    if(!cache||cache.base!==base){cache={base,frames:new Map(),idle:null};pedMeshes.set(p,cache);}
    function frame(i){
      if(cache.frames.has(i)){
        const v=cache.frames.get(i);cache.frames.delete(i);cache.frames.set(i,v);return v;
      }
      const keep=out,keepDetail=pedDetail;pedScratch.length=0;out=pedScratch;pedDetail=lod;
      try{person({...p,fx:0,fy:1,ph:i<0?0:i*2*Math.PI/12,gait:i<0?0:1,idle:i<0});}
      finally{out=keep;pedDetail=keepDetail;}
      const v=new Float32Array(pedScratch);pedStats.cacheBuilds++;
      if(i<0){cache.idle=v;return v;}
      cache.frames.set(i,v);
      // Bound resident memory: current/next and two recently used gait poses.
      while(cache.frames.size>4)cache.frames.delete(cache.frames.keys().next().value);
      return v;
    }
    const idle=cache.idle||frame(-1);
    if(gait<.001)return {a:idle,b:idle,idle,t:0,gait:0};
    return {a:frame(phase.a),b:frame(phase.b),idle,t:phase.t,gait};
  }

  /* one walker's worth of vertices, moved to where it is standing */
  let pedBuf = new Float32Array(1 << 16), pedN = 0, pedVBO = null;
  let pedGpuProg=null,pedGpuLoc=null,pedGpuCache=null;
  const gpuPeds=[],gpuSkins=[];
  let pedSkinProg=null,pedSkinLoc=null;
  function stairDepth(p){
    const trip=p.stationTrip;
    if(!trip)return 0;
    const [a,b]=trip.passage;
    if(Math.hypot(p.x-a.x,p.y-a.y)>Math.hypot(b.x-a.x,b.y-a.y)+.02)return 1;
    const dx=b.x-a.x,dz=b.y-a.y;
    return Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dz)/(dx*dx+dz*dz)));
  }
  function walkerBase(p){
    if(p.stationTrip)return .038-.70*stairDepth(p);
    return StreetGeometry.carriageway(p.x,p.y)?.033:.014;
  }
  function gpuWalker(mesh,p,opacity=1,distance=0){
    if(!pedGpuCache||!pedGpuProg||gpuPeds.length+gpuSkins.length>=6)return false;
    if(mesh.a.length!==mesh.b.length||mesh.a.length!==mesh.idle.length)return false;
    const buffers=pedGpuCache.acquire([mesh.a,mesh.b,mesh.idle]);if(!buffers)return false;
    const yaw=Math.atan2(p.fx||0,p.fy??1);
    gpuPeds.push({buffers,n:mesh.a.length/10,t:mesh.t,gait:mesh.gait,scale:mesh.scale||1,opacity,distance,
      origin:[p.x,walkerBase(p),p.y],yaw:[Math.cos(yaw),Math.sin(yaw)]});
    return true;
  }
  function emitFace(v,x,y,z,scale,yaw,material=3.08){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(let i=0;i<v.length;i+=10){
      out.push(x+scale*(v[i]*c+v[i+2]*s),y+scale*v[i+1],z+scale*(v[i+2]*c-v[i]*s),
        v[i+3]*c+v[i+5]*s,v[i+4],v[i+5]*c-v[i+3]*s,v[i+6],v[i+7],v[i+8],material);
    }
  }

  // Keep the handle pinned to the animated grip. Rotate the shaft,
  // fabric and their normals together into the oncoming wind.
  function umbrellaMesh(x,y,z,top,r,dress,dynamic){
    const first=out.length,cloth=rgb(dress.canopy);
    const metal=rgb('#595e64'),h=r*.33;
    cylinder(x,z,y-r*.11,top+h+r*.04,r*.026,6,metal);
    const at=(a,t)=>{
      const radial=r*t*(1-.043*t*t*Math.sin(4*a)**2);
      return [x+radial*Math.cos(a),top+h*(1-t*t)-r*.04*t*Math.sin(4*a)**2,z+radial*Math.sin(a)];
    };
    const normal=(a,t)=>{
      const slope=2*t*h/r,l=Math.hypot(slope,1);
      return [slope*Math.cos(a)/l,1/l,slope*Math.sin(a)/l];
    };
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      const col=shade(cloth,i%2 ? .91 : 1.04);
      for(let j=0;j<3;j++){
        const t=j/3,u=(j+1)/3;
        const A=at(a,t),B=at(b,t),C=at(b,u),D=at(a,u);
        if(j)triN(A,normal(a,t),B,normal(b,t),C,normal(b,u),col);
        triN(A,normal(a,t),C,normal(b,u),D,normal(a,u),col);
        if(dynamic&&i%2===0)cabinBar(A,D,r*.008,'#45464b',4);
        if(j===2){
          const E=[C[0],C[1]-r*.027,C[2]],F=[D[0],D[1]-r*.027,D[2]];
          quad(C,E,F,D,[Math.cos((a+b)/2),0,Math.sin((a+b)/2)],shade(col,.63));
        }
      }
    }
    const env=dynamic&&game?.environment;
    if(!env?.windMps)return;
    const gust=SofiaWalk.pose.reducedMotion?1:1+.08*Math.sin(game.vt*2.7+dress.seed*19);
    const angle=Math.min(.205,env.windMps*.014)*gust,c=Math.cos(angle),s=Math.sin(angle);
    const dx=-(env.windEast??.951),dz=-(env.windSouth??-.309);
    for(let i=first;i<out.length;i+=10)for(const k of [i,i+3]){
      const px=out[k]-(i===k?x:0),py=out[k+1]-(i===k?y:0),pz=out[k+2]-(i===k?z:0);
      const along=px*dx+pz*dz,shift=along*(c-1)+py*s;
      out[k]+=shift*dx;out[k+1]+=py*(c-1)-along*s;out[k+2]+=shift*dz;
    }
  }

  function importedAccessory(p,scale,action,grip,dress,opacity=1,distance=0){
    const previousOut=out;if(opacity<.999)out=fadeV;
    const target=out,fadeStart=target.length;
    const yaw=Math.atan2(p.fx||0,p.fy??1),co=Math.cos(yaw),si=Math.sin(yaw),x=p.x+scale*(grip[0]*co+grip[2]*si),z=p.y+scale*(-grip[0]*si+grip[2]*co);
    const y0=walkerBase(p),y=y0+scale*grip[1];
    if(action==='umbrella'){
      const top=Math.max(y+.20*scale,y0+1.12*scale);
      umbrellaMesh(x,y,z,top,.23*scale,dress,true);
    }else{
      const ux=Math.sin(yaw),uz=Math.cos(yaw);
      obox(x,z,ux,uz,.025*scale,.055*scale,y-.035*scale,y+.035*scale,rgb('#292e36'));
      cylinder(x+ux*.028*scale,z+uz*.028*scale,y-.013*scale,y+.013*scale,.019*scale,6,rgb('#465560'));
    }
    if(opacity<.999){
      for(let i=fadeStart+9;i<target.length;i+=10)target[i]=packFadeEmission(target[i],opacity);
      fadeItems.push({kind:'cpuPed',start:fadeStart,n:target.length-fadeStart,distance,opacity});
    }
    out=previousOut;
  }
  function gpuSkinWalker(mesh,p,opacity=1,distance=0){
    if(!pedSkinProg||!pedGpuCache||gpuPeds.length+gpuSkins.length>=6)return false;
    const m=mesh.skinModel,buffers=pedGpuCache.acquire([m.rest,m.joints.data,m.weights.data]);if(!buffers)return false;
    const yaw=Math.atan2(p.fx||0,p.fy??1);
    gpuSkins.push({buffers,n:m.count,jointType:m.joints.data instanceof Uint8Array?gl.UNSIGNED_BYTE:gl.UNSIGNED_SHORT,
      palette:mesh.palette,scale:mesh.scale,opacity,distance,origin:[p.x,walkerBase(p),p.y],yaw:[Math.cos(yaw),Math.sin(yaw)]});
    pedStats.gpuSkinnedActors++;return true;
  }
  function drawGpuSkins(setUniforms,only=null,alpha=1){
    if(!pedSkinProg||(!only&&!gpuSkins.length))return;
    const l=pedSkinLoc;gl.useProgram(pedSkinProg);setUniforms(l);gl.uniform1f(l.bump,0);gl.uniform1f(l.actor,2);if(l.alpha)gl.uniform1f(l.alpha,alpha);
    const attr=(buffer,loc,n,type,stride,offset)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,type,false,stride,offset);};
    for(const p of (only?[only]:gpuSkins)){
      if(!only&&p.opacity<.999)continue;
      const [a,j,w]=p.buffers;
      attr(a,l.pos,3,gl.FLOAT,40,0);attr(a,l.nrm,3,gl.FLOAT,40,12);attr(a,l.col,3,gl.FLOAT,40,24);attr(a,l.em,1,gl.FLOAT,40,36);
      attr(j,l.joints,4,p.jointType,0,0);attr(w,l.weights,4,gl.FLOAT,0,0);
      gl.uniform4fv(l.bones,p.palette);gl.uniform3fv(l.origin,p.origin);gl.uniform2fv(l.yaw,p.yaw);gl.uniform1f(l.scale,p.scale);
      gl.drawArrays(gl.TRIANGLES,0,p.n);drawCalls++;
    }
    for(const k of ['pos','nrm','col','em','joints','weights'])gl.disableVertexAttribArray(l[k]);
  }
  function drawGpuPeds(setUniforms,only=null,alpha=1){
    if(!pedGpuProg||!gpuPeds.length)return;
    const l=pedGpuLoc;gl.useProgram(pedGpuProg);setUniforms(l);
    gl.uniform1f(l.bump,0);gl.uniform1f(l.actor,2);if(l.alpha)gl.uniform1f(l.alpha,alpha);
    const attr=(buffer,loc,n,offset)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,40,offset);};
    for(const p of (only?[only]:gpuPeds)){
      if(!only&&p.opacity<.999)continue;
      const [a,b,c]=p.buffers;
      attr(a,l.pos,3,0);attr(a,l.nrm,3,12);attr(a,l.col,3,24);attr(a,l.em,1,36);
      attr(b,l.nextPos,3,0);attr(b,l.nextNrm,3,12);attr(c,l.idlePos,3,0);attr(c,l.idleNrm,3,12);
      gl.uniform2f(l.blend,p.t,p.gait);gl.uniform3fv(l.origin,p.origin);gl.uniform2fv(l.yaw,p.yaw);gl.uniform1f(l.scale,p.scale);
      gl.drawArrays(gl.TRIANGLES,0,p.n);drawCalls++;
    }
    for(const k of ['pos','nrm','col','em','nextPos','nextNrm','idlePos','idleNrm'])gl.disableVertexAttribArray(l[k]);
  }
  function emitWalker(mesh,x,z,p,opacity=1) {
    const keepPedN=pedN;
    const v=mesh.a,w=v.length===mesh.b.length?mesh.b:v,t=mesh.t;
    const idle=v.length===mesh.idle.length?mesh.idle:v,gait=mesh.gait,scale=mesh.scale||1;
    const yaw=Math.atan2(p.fx||0,p.fy??1),co=Math.cos(yaw),si=Math.sin(yaw);
    const y0=walkerBase(p);
    const need=pedN+v.length;
    if (need > pedBuf.length) {
      let n = pedBuf.length * 2;
      while (n < need) n *= 2;
      const b = new Float32Array(n);
      b.set(pedBuf.subarray(0, pedN));
      pedBuf = b;
    }
    const b = pedBuf;
    let j = pedN;
    for (let i = 0; i < v.length; i += 10) {
      const px=lerp(idle[i],lerp(v[i],w[i],t),gait),py=lerp(idle[i+1],lerp(v[i+1],w[i+1],t),gait),pz=lerp(idle[i+2],lerp(v[i+2],w[i+2],t),gait);
      const nx=lerp(idle[i+3],lerp(v[i+3],w[i+3],t),gait),ny=lerp(idle[i+4],lerp(v[i+4],w[i+4],t),gait),nz=lerp(idle[i+5],lerp(v[i+5],w[i+5],t),gait),len=Math.hypot(nx,ny,nz)||1;
      b[j]=x+scale*(px*co+pz*si);b[j+1]=y0+scale*py;b[j+2]=z+scale*(-px*si+pz*co);
      b[j+3]=(nx*co+nz*si)/len;b[j+4]=ny/len;b[j+5]=(-nx*si+nz*co)/len;
      b[j + 6] = v[i + 6]; b[j + 7] = v[i + 7]; b[j + 8] = v[i + 8]; b[j + 9] = v[i + 9];
      j += 10;
    }
    pedN = j;
    if(opacity<.999){
      const start=fadeV.length;
      for(let i=keepPedN;i<j;i+=10){
        for(let k=0;k<9;k++)fadeV.push(pedBuf[i+k]);
        fadeV.push(packFadeEmission(pedBuf[i+9],opacity));
      }
      const eye=SofiaWalk.pose;fadeItems.push({kind:'cpuPed',start,n:j-keepPedN,
        distance:Math.hypot(x-eye.x,z-eye.y),opacity});
      pedN=keepPedN;
    }
  }

  /* One walker, built at the origin, facing the way the sim says it walks.
     Hips, a chest that narrows at the waist, shoulders, legs with knees that
     bend, arms swinging against them, a neck, a head with a face, hair or a
     hat, a scarf when it is cold, an umbrella when it is wet, and whatever it
     is carrying. */
  function person(p) {
    const x = 0, z = 0;
    const k = PED_S * (p.hgt || 1);
    const shirt = rgb(p.sh), skin = rgb(p.sk), trouser = rgb(p.tr);
    const hair = rgb(p.hr || '#3a2f2b'), shoe = rgb('#2a2830');
    const d = dressFor(p);
    const sd = d.seed;
    const wool = rgb(d.wool);
    const body = d.coat ? shade(shirt, .84) : shirt;
    const sleeveCol = shade(body, .78);
    const fx=p.fx||0,fz=p.fy??1;
    const rx=-fz,rz=fx;
    const amp=p.gait??(p.idle?0:1),moving=amp>.01;
    const joints=SofiaPedRig.joints(p.ph,amp);
    const hipY=joints.hip*k,shY=joints.shoulder*k;
    const hipW = .080 * k, shW = .102 * k;

    /* hips and chest: one tapered tube each, so the waist is narrower than the
       shoulders and the coat is not a crate, with a belt where they meet */
    limb([x, hipY + .045 * k, z], [x, hipY - .01 * k, z], hipW * 1.02, hipW * .92, trouser, .74, rx, rz, 8);
    limb([x, hipY, z], [x, hipY + .115 * k, z], hipW * .95, hipW * .90, body, .70, rx, rz, 8);
    limb([x, hipY + .110 * k, z], [x, shY, z], hipW * .90, shW, body, .70, rx, rz, 8);
    /* the top of the chest is a dome, not the flat lid a tapered tube would
       leave: that lid is what read as a shelf with a head standing on it */
    dome(x, z, shY - .004 * k, shW * .995, .030 * k, 9, shade(body, 1.04));
    if (!d.coat) {
      limb([x, hipY + .052 * k, z], [x, hipY + .020 * k, z], hipW * 1.04, hipW * 1.0,
           rgb('#2b2b33'), .74, rx, rz, 8);
    }
    /* a coat hangs past the hips; a dress flares from them */
    if (d.coat) {
      limb([x, hipY - .155 * k, z], [x, hipY + .03 * k, z], hipW * 1.06, hipW * .96, body, .74, rx, rz, 8);
    } else if (d.skirt) {
      const dress = rgb(DRESS[(sd * 43 | 0) % DRESS.length]);
      limb([x, hipY - .135 * k, z], [x, hipY + .035 * k, z], hipW * 1.20, hipW * .96, dress, .74, rx, rz, 8);
    }

    /* Canonical two-bone poses; all mesh variants use the same joints. */
    const scaled=a=>a.map(v=>v*k);
    for(const s of [-1,1]){
      const leg=SofiaPedRig.leg(p.ph,amp,s),[ax,ay,az]=scaled(leg.end),lift=leg.lift*k;
      limb(scaled(leg.root),scaled(leg.joint),.049*k,.039*k,trouser,.90,undefined,undefined,10);
      limb(scaled(leg.joint),scaled(leg.end),.039*k,.028*k,trouser,.90,undefined,undefined,10);
      pedEllipsoid(ax,.022*k+lift,az+.025*k,.031*k,.022*k,.064*k,shoe,10,5);
      if(pedDetail==='near')pedEllipsoid(ax,.008*k+lift,az+.025*k,.032*k,.008*k,.065*k,rgb('#565358'),10,4);
    }
    const bare=d.hot||sd>.72;
    const action=p.photo>0?'photo':d.umbrella?'umbrella':'walk';
    let umbrellaGrip=null;
    for(const s of [-1,1]){
      const arm=SofiaPedRig.arm(p.ph,amp,s,action),[sx,sy,sz]=scaled(arm.root),[hx2,hy2,hz2]=scaled(arm.end);
      sphere(sx,sy-.012*k,sz,.035*k,sleeveCol,6,4);
      limb(scaled(arm.root),scaled(arm.joint),.029*k,.023*k,sleeveCol,.9,undefined,undefined,6);
      limb(scaled(arm.joint),scaled(arm.end),.022*k,.018*k,bare?skin:sleeveCol,.9,undefined,undefined,6);
      sphere(hx2,hy2,hz2,.017*k,skin,5,3);
      if(s===1)umbrellaGrip=[hx2,hy2,hz2];
    }

    /* neck and head: a short neck and a head that is a head, not a column */
    limb([x, shY - .004 * k, z], [x, shY + .042 * k, z], .030 * k, .027 * k, skin, 1, undefined, undefined, 6);
    const hy = shY + .100 * k;
    pedEllipsoid(x,hy,z,.052*k,.067*k,.055*k,skin,16,10);
    if(pedDetail!=='far')pedEllipsoid(x,hy-.030*k,z+.012*k,.042*k,.037*k,.045*k,skin,12,7);
    if(pedDetail==='near')for(const side of [-1,1])pedEllipsoid(side*.052*k,hy-.005*k,0,.011*k,.019*k,.013*k,shade(skin,.94),8,5);
    if(pedDetail!=='far')pedEllipsoid(0,hy-.002*k,.053*k,.013*k,.016*k,.012*k,shade(skin,1.04),10,6);
    /* a face on the front of it: two eyes and a mouth. Small enough that a
       head forty pixels tall reads as a face and not as a mask */
    const eyx=x+fx*.048*k,eyz=z+fz*.048*k;
    const ink = rgb('#3a3129');
    for (const s of [-1, 1]) {
      pedEllipsoid(eyx+rx*.018*k*s,hy+.014*k,eyz+rz*.018*k*s,.008*k,.004*k,.005*k,ink,8,4);
    }
    box(x + fx * .050 * k - .011 * k, z + fz * .050 * k - .011 * k,
        x + fx * .050 * k + .011 * k, z + fz * .050 * k + .011 * k,
        hy - .030 * k, hy - .026 * k, shade(skin, .84), false);

    /* hair, a hat, or a cap over it */
    if (d.hat === 'beanie') {
      dome(x, z, hy + .027 * k, .052 * k, .038 * k, 9, wool);
      cylinder(x, z, hy + .016 * k, hy + .029 * k, .054 * k, 9, shade(wool, .88));
    } else if (d.hat === 'cap') {
      dome(x, z, hy + .029 * k, .050 * k, .029 * k, 9, wool);
      limb([x + fx * .032 * k, hy + .032 * k, z + fz * .032 * k],
           [x + fx * .104 * k, hy + .028 * k, z + fz * .104 * k], .046 * k, .038 * k, shade(wool, .92), .40);
    } else if (sd < .18) {
      cylinder(x, z, hy + .018 * k, hy + .027 * k, .066 * k, 8, rgb('#2f2a26'));
      dome(x, z, hy + .026 * k, .048 * k, .038 * k, 8, rgb('#2f2a26'));
    } else {
      dome(x, z, hy + .013 * k, .052 * k, .035 * k, 7, hair);
      if (sd > .52) {
        /* the hair falls to the collar: a shell at the back, not a crate */
        const bx = x - fx * .020 * k, bz = z - fz * .020 * k;
        sphere(bx, hy - .005 * k, bz, .041 * k, hair, 7, 4);
      }
    }

    /* the scarf: a ring at the collar and an end down the chest */
    if (d.scarf) {
      cylinder(x, z, hy - .082 * k, hy - .056 * k, .041 * k, 9, wool);
      const sx2 = x + fx * .012 * k + rx * .016 * k, sz2 = z + fz * .012 * k + rz * .016 * k;
      limb([sx2, hy - .07 * k, sz2], [sx2 + fx * .008 * k, hy - .20 * k, sz2 + fz * .008 * k],
           .020 * k, .017 * k, shade(wool, .96), .55);
    }

    // Collar/lapels and a central jacket seam, modelled as small raised details.
    if(d.coat){
      const seam=shade(body,.65);
      limb([0,shY-.045*k,.061*k],[0,hipY-.12*k,.063*k],.006*k,.006*k,seam,.6,undefined,undefined,10);
      for(const s of [-1,1])limb([s*.034*k,shY-.014*k,.046*k],[s*.014*k,shY-.12*k,.066*k],.017*k,.009*k,shade(body,1.15),.42,undefined,undefined,10);
    }
    /* what the walker carries: a shoulder bag on one side, a shopping bag on
       the other, and a camera up to the face when it is taking the picture */
    if (d.bag) {
      const bx = x + rx * .075 * k, bz = z + rz * .075 * k;
      box(bx - .026 * k, bz - .022 * k, bx + .026 * k, bz + .022 * k, hipY - .10 * k, hipY + .03 * k, rgb('#6b5a44'), false);
    } else if (sd < .14) {
      const bx = x + rx * .075 * k, bz = z + rz * .075 * k;
      box(bx - .030 * k, bz - .026 * k, bx + .030 * k, bz + .026 * k, hipY - .13 * k, hipY + .01 * k, rgb('#c8c2b0'), false);
    }
    if (p.photo > 0) {
      const cx2 = x + fx * .045 * k, cz2 = z + fz * .045 * k;
      box(cx2 - .030 * k, cz2 - .030 * k, cx2 + .030 * k, cz2 + .030 * k, hy - .03 * k, hy + .03 * k, rgb('#2b2f38'), false);
    }
    if (d.umbrella && action==='umbrella' && umbrellaGrip) {
      const [hx3,gy,hz3]=umbrellaGrip;
      umbrellaMesh(hx3,gy,hz3,hy+.28*k,.21*k,d,false);
    }
  }

  /* A car body is not a crate with a lid: the cabin is narrower than the
     body, it starts behind the bonnet and ends before the boot, and the
     windscreen rakes back. Built in the car's own frame — `u` along the road,
     `v` across it — so a car heading east and a car heading north are the same
     code. */
  function carFrame(px, pz, ux, uz) {
    const vx = -uz, vz = ux;
    const at = (u, v) => [px + ux * u + vx * v, pz + uz * u + vz * v];
    return { px, pz, ux, uz, vx, vz, at };
  }

  function carBox(F, u0, u1, v0, v1, y0, y1, col, em) {
    if(u1<u0)[u0,u1]=[u1,u0];
    if(v1<v0)[v0,v1]=[v1,v0];
    if(y1<y0)[y0,y1]=[y1,y0];
    const [a0, a1] = F.at(u0, v0), [b0, b1] = F.at(u0, v1);
    const [c0, c1] = F.at(u1, v1), [d0, d1] = F.at(u1, v0);
    quad([a0, y1, a1], [b0, y1, b1], [c0, y1, c1], [d0, y1, d1], [0, 1, 0], shade(col, 1.06), em);
    quad([a0, y1, a1], [d0, y1, d1], [d0, y0, d1], [a0, y0, a1], [-F.vx, 0, -F.vz], shade(col, .97), em);
    quad([c0, y1, c1], [b0, y1, b1], [b0, y0, b1], [c0, y0, c1], [F.vx, 0, F.vz], shade(col, .9), em);
    quad([b0, y1, b1], [a0, y1, a1], [a0, y0, a1], [b0, y0, b1], [-F.ux, 0, -F.uz], shade(col, .87), em);
    quad([d0, y1, d1], [c0, y1, c1], [c0, y0, c1], [d0, y0, d1], [F.ux, 0, F.uz], shade(col, .82), em);
  }

  /* a pane of glass standing in a face of the car, a hair proud of it */
  function carGlass(F, u0, u1, v, y0, y1, col, em) {
    const [a0, a1] = F.at(u0, v), [b0, b1] = F.at(u1, v);


    quad([a0, y0, a1], [b0, y0, b1], [b0, y1, b1], [a0, y1, a1], [F.vx, 0, F.vz], col, em);
  }

  function car(c) {
    const h = c.axis === 'h';
    const px = h ? lerp(CAR_LO, CAR_HI, c.p) : (c.dir > 0 ? 47.72 : 48.28);
    const pz = h ? (c.dir > 0 ? 47.72 : 48.28) : lerp(CAR_LO, CAR_HI, c.p);
    const ux = h ? c.dir : 0, uz = h ? 0 : c.dir;
    carBody(px, pz, ux, uz, c.kind || 'sedan', c.col, c);
  }

  /* the same body, for a car placed anywhere on the street graph */
  /* Bevelled shells, tapered cabins and round wheels at arbitrary heading.
     The same geometry is used in the overview and first-person camera. */
  function vehicleRing(F,L,W,y,bevel=.18,center=0){
    const u=L*(1-bevel),v=W*(1-bevel);
    return [[-L,-v],[-u,-W],[u,-W],[L,-v],[L,v],[u,W],[-u,W],[-L,v]]
      .map(([a,b])=>{const p=F.at(a+center,b);return [p[0],y,p[1]];});
  }
  function vehicleSkin(a,b,colors,em=0){
    for(let i=0;i<8;i++){
      const j=(i+1)%8,p=a[i],q=a[j],s=b[i];
      const u=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],v=[s[0]-p[0],s[1]-p[1],s[2]-p[2]];
      let n=[v[1]*u[2]-v[2]*u[1],v[2]*u[0]-v[0]*u[2],v[0]*u[1]-v[1]*u[0]];
      const l=Math.hypot(...n)||1;n=n.map(x=>x/l);
      quad(a[i],a[j],b[j],b[i],n,Array.isArray(colors[0])?colors[i]:colors,em);
    }
  }
  function vehicleCap(a,col){
    const p=a.reduce((s,q)=>s.map((v,i)=>v+q[i]/a.length),[0,0,0]);
    for(let i=0;i<a.length;i++)tri(p,a[(i+1)%a.length],a[i],[0,1,0],col);
  }
  function tyreMesh(F,u,v,y,r,w,col,hub,spin=0){
    const ring=(side,k,rr)=>{const a=k*Math.PI/6,p=F.at(u+Math.cos(a)*rr,v+side*w);return [p[0],y+Math.sin(a)*rr,p[1]];};
    for(let i=0;i<12;i++){
      const j=(i+1)%12,a=ring(-1,i,r),b=ring(-1,j,r),c=ring(1,j,r),d=ring(1,i,r);
      const n=[F.ux*Math.cos((i+.5)*Math.PI/6),Math.sin((i+.5)*Math.PI/6),F.uz*Math.cos((i+.5)*Math.PI/6)];
      quad(a,b,c,d,n,col);
      for(const side of [-1,1]){
        const p=F.at(u,v+side*w),nn=[F.vx*side,0,F.vz*side];
        tri([p[0],y,p[1]],ring(side,i,r),ring(side,j,r),nn,col);
        const hp=F.at(u,v+side*(w+.002));
        const hi=k=>{const a=k*Math.PI/6,q=F.at(u+Math.cos(a)*r*.55,v+side*(w+.002));return [q[0],y+Math.sin(a)*r*.55,q[1]];};
        tri([hp[0],y,hp[1]],hi(i),hi(j),nn,hub);
      }
    }
    /* A small five-spoke hub turns from travelled distance, so a stopped
       wheel stays still and camera mode cannot change the animation. */
    for(const side of [-1,1]){
      const center=F.at(u,v+side*(w+.003)),normal=[F.vx*side,0,F.vz*side];
      for(let i=0;i<5;i++){
        const a=spin+i*Math.PI*2/5,half=.13;
        const point=t=>{const q=F.at(u+Math.cos(t)*r*.53,v+side*(w+.003));return [q[0],y+Math.sin(t)*r*.53,q[1]];};
        tri([center[0],y,center[1]],point(a-half),point(a+half),normal,shade(hub,1.22));
      }
    }
  }
  function elevateVehicle(start,decalStart,scale,base){
    for(let i=start;i<out.length;i+=10){
      out[i+1]=base+(out[i+1]-base)*scale;
      const ny=out[i+4]/scale,len=Math.hypot(out[i+3],ny,out[i+5])||1;
      out[i+3]/=len;out[i+4]=ny/len;out[i+5]/=len;
    }
    for(let i=decalStart;i<decalV.length;i+=5)decalV[i+1]=base+(decalV[i+1]-base)*scale;
  }
  function noteImported(kind,model){
    lastTraffic.imported++;
    lastTraffic.importedTriangles+=model.triangles;
    lastTraffic.importedByKind[kind]=(lastTraffic.importedByKind[kind]||0)+1;
  }
  function canImport(model){
    const limit=SofiaVehicles.importBudget;
    return !!model&&lastTraffic.imported<limit.actors&&lastTraffic.importedTriangles+model.triangles<=limit.triangles;
  }
  const wheelPoseScratch=new Map(),WHEEL_POSE_CACHE_MAX=16,EMPTY_WHEEL_POSES=Object.freeze([]);
  function liveWheelDistance(actor){
    return (actor.source==='live'||actor.source==='stale')&&Number.isFinite(actor.wheelDistance)
      ?actor.wheelDistance:0;
  }
  function wheelPoseFor(kind,profile,actorId,model,distance,height,length){
    if(!model?.wheelRuns?.length)return EMPTY_WHEEL_POSES;
    const key=actorId||model;let slot=wheelPoseScratch.get(key);
    if(!slot||slot.model!==model||slot.kind!==kind||slot.profile!==profile){
      slot={model,kind,profile,poses:model.wheelRuns.map(r=>({startVertex:r.startVertex,endVertex:r.endVertex,group:r.group,center:model.wheelGroups[r.group].center,co:1,si:0,zComp:1}))};
    }
    SofiaActorAssets.wheelPose(model,distance,height,length,slot.poses);
    wheelPoseScratch.delete(key);wheelPoseScratch.set(key,slot);
    if(wheelPoseScratch.size>WHEEL_POSE_CACHE_MAX)wheelPoseScratch.delete(wheelPoseScratch.keys().next().value);
    return slot.poses;
  }
  // The Blender catalogue exports each sliding leaf as four flat panels
  // (glass, seal, step and frame). Match their metre dimensions once per
  // mesh. A different export stays static unless complete pairs match.
  const coachLeafCache=new WeakMap();
  function coachLeaves(model){
    if(coachLeafCache.has(model))return coachLeafCache.get(model);
    const a=model.vertices,half=model.authoredSize[2]/2,groups=new Map();
    for(let i=0;i<a.length;i+=30){
      if(a[i]>-.8||Math.abs(a[i+3])<.999||a[i]!==a[i+10]||a[i]!==a[i+20])continue;
      const lo=Math.min(a[i+2],a[i+12],a[i+22]),hi=Math.max(a[i+2],a[i+12],a[i+22]);
      const width=Math.round((hi-lo)*half*1000);
      if(width!==400&&width!==500&&width!==516)continue;
      const key=Math.round((hi+lo)*half*500);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(i);
    }
    const keys=[...groups.keys()].filter(k=>groups.get(k).length===8).sort((a,b)=>a-b);
    let leaves=null;
    if((keys.length===4||keys.length===6)&&keys.every((k,j)=>j%2===0||Math.abs(k-keys[j-1]-580)<=1)){
      leaves=new Int8Array(a.length/10);
      keys.forEach((k,j)=>{for(const i of groups.get(k))leaves.fill(j%2?1:-1,i/10,i/10+3);});
    }
    coachLeafCache.set(model,leaves);
    return leaves;
  }
  // In the reviewed Blender coaches, arches are fixed dark cylinders at
  // 1.05 tyre radii. Match only whole triangles in those four rings once
  // per verified model. The slight range allows for simplified GLBs.
  const coachWellCache=new WeakMap();
  function coachWells(model){
    if(coachWellCache.has(model))return coachWellCache.get(model);
    const a=model.vertices,mask=new Uint8Array(a.length/10);
    for(let i=0;i<a.length;i+=30){
      if(Math.abs(a[i+6]-.055)>.001||Math.abs(a[i+7]-.06)>.001||Math.abs(a[i+8]-.07)>.001)continue;
      for(let j=0;j<model.wheelGroups.length;j++){
        const g=model.wheelGroups[j],c=g.center;
        let k=i;
        for(;k<i+30;k+=10){
          if(Math.abs(a[k]-c[0])>.08)break;
          const d=Math.hypot((a[k+1]-c[1])/g.radiusNormY,(a[k+2]-c[2])/g.radiusNormZ);
          if(Math.abs(d-1.05)>.012)break;
        }
        if(k===i+30){mask.fill(j+1,i/10,i/10+3);break;}
      }
    }
    coachWellCache.set(model,mask);
    return mask;
  }
  function importedActor(kind, profile, x, z, ux, uz, base=.038, travelled=0, actorId='', opening=0,coach=null) {
    const model=SofiaActorAssets.registry.vehicle(kind,profile);
    if(!canImport(model))return false;
    travelled=Number.isFinite(travelled)?travelled:0;
    const dim=VehicleGeometry.size(kind),W=dim.w,L=dim.l;
    const h=dim.h*WorldScale.vehicleHeightFactor(kind),lit=sun.night>.25,a=model.vertices;
    // The coach height exaggeration stretches round tyres into ovals. Fit
    // both wheel axes to the longitudinal scale. It also sets the rolling
    // radius so the door gaps and distance per revolution stay consistent.
    const wheelHeight=model.authoredSize[1]*(2*L/model.authoredSize[2]);
    // The exported 18-sided tram tyre has a flat across Y and vertex
    // extrema along Z. All axles share a profile. Use the actual radius
    // for the rolling phase without stretching those flat faces.
    const tyre=model.wheelGroups?.[0];
    const spinHeight=tyre?tyre.radiusNormZ*L/tyre.radiusNormY:wheelHeight;
    const runs=wheelPoseFor(kind,profile,actorId,model,travelled,spinHeight,L);
    const rail=kind==='tram',surface=rail?TRAM.y+.013:.030;
    const well=!rail&&runs.length?coachWells(model):null;
    // The exported upper bounds include the collector, not just the roof.
    // Raise only its articulated arms above the last roof equipment.
    // Blender checks all nine GLBs. Preserve wheels, cab and door geometry.
    const knee=kind==='tram' ? .865 : kind==='trolleybus' ? .75 : Infinity;
    const extension=Number.isFinite(knee)?CONTACT_HEIGHT-base-h:0;
    const shift=coach&&kind==='trolleybus'?trolleyContact(coach,x,z,ux,uz,8.2*L/model.authoredSize[2]):null;
    const leaves=opening>0?coachLeaves(model):null;
    const slide=leaves?opening*.82*L/model.authoredSize[2]:0;
    const vertexCount=a.length/10;let v=0,ri=0,run=runs[0];
    while(v<vertexCount){
      if(run&&v===run.startVertex){
        for(;v<run.endVertex;v++){
          const i=v*10;let lx=a[i],ly=a[i+1],lz=a[i+2],nx=a[i+3],ny=a[i+4],nz=a[i+5];
          const c=run.center,dy=(ly-c[1])*wheelHeight,dz=(lz-c[2])*L;
          const radius=model.wheelGroups[run.group].radiusNormZ*L;
          // Some decimated tyres retain an outer vertex slightly beyond
          // their authored radius. Keep it on the circle as the wheel rolls.
          const rr=dy*dy+dz*dz,fit=rr>radius*radius?radius/Math.sqrt(rr):1;
          ly=surface-base+radius+fit*(dy*run.co-dz*run.si);
          lz=c[2]*L+fit*(dy*run.si+dz*run.co);
          const ddy=ny/wheelHeight,ddz=nz/L;
          const nxw=nx/W,nyw=ddy*run.co-ddz*run.si,nzw=ddy*run.si+ddz*run.co;
          lx=rail?(lx-c[0])*W+Math.sign(c[0])*TRAM.gauge:lx*W;
          const n=Math.hypot(nxw,nyw,nzw)||1;
          out.push(x+lx*uz+lz*ux,base+ly,z-lx*ux+lz*uz,(nxw*uz+nzw*ux)/n,nyw/n,(-nxw*ux+nzw*uz)/n,
            a[i+6],a[i+7],a[i+8],a[i+9]*(lit?1:0));
        }
        run=runs[++ri];
      }else{
        const stop=run?run.startVertex:vertexCount;
        for(;v<stop;v++){
          const i=v*10,leaf=leaves?leaves[v]:0;
          let lx=a[i]*W-(leaf ? .003*opening : 0),ly=a[i+1]*h,lz=a[i+2]*L+leaf*slide;
          const nx=a[i+3]/W,nz=a[i+5]/L;
          let ny=a[i+4]/h;
          if(well&&well[v]){
            const g=model.wheelGroups[well[v]-1];
            ly=surface-base+Math.max(0,(a[i+1]-g.center[1]+g.radiusNormY)*wheelHeight);
            ny=a[i+4]/wheelHeight;
          }
          if(a[i+1]>knee){
            const u=(a[i+1]-knee)/(1-knee);
            ly+=extension*u;
            if(shift){lx+=shift.lateral*u;lz+=shift.forward*u;}
            ny=(a[i+4]-(shift?(shift.lateral*nx+shift.forward*nz)/(1-knee):0))/(h+extension/(1-knee));
          }
          const n=Math.hypot(nx,ny,nz)||1;
          out.push(x+lx*uz+lz*ux,base+ly,z-lx*ux+lz*uz,(nx*uz+nz*ux)/n,ny/n,(-nx*ux+nz*uz)/n,
            a[i+6],a[i+7],a[i+8],a[i+9]*(lit?1:0));
        }
      }
    }
    noteImported(kind,model);
    return true;
  }

  // Tractor deck and air deflectors bridge the chassis between the
  // sleeper cab and the cargo box, including the procedural fallback.
  function tractorDeck(F,L,W,H,base,paint,start,end){
    const deck=rgb('#525b63'),steel=rgb('#9aa5ac');
    const box=(u,v,a,b,h,k,c)=>carBox(F,L*u,L*v,W*a,W*b,base+H*h,base+H*k,c);
    const rear=end-(end-start)*.46;
    box(start,end,-.78,.78,.18,.30,deck);
    box(rear,end,-.81,.81,.30,.87,paint);
    for(const side of [-1,1]){
      const x=side*.77;
      box(start+.018,rear,x-.115,x+.115,.21,.42,steel);
      box(rear-.04,end,x-.045,x+.045,.43,.915,paint);
    }
    box(rear+.012,end,-.69,.69,.87,.94,paint);
  }

  // Fit small coachwork pieces to the authored box van and truck meshes.
  // Nominal lengths are the lengths in the Blender vehicle catalogue.
  function freightTrim(F,kind,profile,L,W,H,base,lit){
    const truck=kind==='semi';
    const steel=rgb('#979da2'),black=rgb('#191f24'),glass=[.10,.145,.17],lens=rgb('#eff9ff'),amber=rgb('#e79a31');
    const box=(u0,u1,v0,v1,y0,y1,c,em=0)=>carBox(F,u0*L,u1*L,v0*W,v1*W,base+y0*H,base+y1*H,c,em);
    const grille=truck?.391:.416;
    box(.987,1.005,-.51,.51,grille-.101,grille+.075,black);
    for(let i=0;i<4;i++){
      const y=grille-.085+.042*i;
      box(1.005,1.01,-.475,.475,y,y+.009,steel);
    }
    const cargoEnd=truck?({'box-truck':.363,'regional-truck':.29,'high-cab-truck':.35,'compact-cab-truck':.305}[profile]??.30):.215;
    const windows=profile==='minibus'||profile==='crew-van';
    const side=truck?.895:.921;
    const mirror=truck?.938:.785;
    for(const s of [-1,1]){
      const flank=(x,z,a,b,h,k,c,em)=>box(x,z,s*a,s*b,h,k,c,em);
      flank(.984,1.007,.542,.827,grille-.076,grille+.015,black);
      flank(1.007,1.01,.57,.79,grille-.045,grille+.005,lens,lit?1:.04);
      flank(mirror-.013,mirror+.014,side-.067,side+.067,.651,.68,black);
      flank(mirror-.021,mirror+.018,side+.035,.998,.638,.772,black);
      flank(mirror-.026,mirror-.021,side+.043,.987,.651,.759,glass);
      // Cab shut line, door pull and sill step.
      const door=truck?.658:.406;
      flank(door,door+.009,side-.011,side+.011,.36,.867,black);
      flank(door+.026,door+.097,side-.011,side+.022,.534,.551,black);
      flank(door,truck?.861:.67,side-.05,side+.021,.293,.311,steel);
      // Sliding door runner, rear hinges, marker lights and upper seam.
      const rail=truck?.31:.404;
      flank(-.952,cargoEnd,side-.018,side+.017,rail,rail+.019,steel);
      flank(-.941,cargoEnd,side-.02,side+.014,.917,.927,steel);
      for(let i=0;i<3;i++){
        const x=-.854+(cargoEnd+.78)*i/2;
        flank(x,x+.05,side+.016,side+.022,rail,rail+.021,amber,lit?.55:0);
      }
      for(let i=0;i<4;i++){
        const x=cargoEnd-(cargoEnd+.92)*i/4;
        if(!truck&&windows&&(i===0||profile==='minibus'))flank(x-.259,x-.012,side-.009,side+.021,.591,.876,glass);
        else flank(x-.007,x,side-.009,side+.012,rail+.019,.913,steel);
      }
      flank(-1.005,-.99,.64,.785,.328,truck?.423:.751,black);
      flank(-1.008,-1.005,.667,.759,.343,truck?.41:.732,rgb('#9d2125'),lit?.51:0);
    }
    box(-1.001,-.991,-.009,.009,.331,.909,black);
  }
  // Match complete triangles on the fixed dark caps from vehicle.py.
  // Saloon and hatch exports have different radii but the same .105 m
  // cap width, centred .032 m outboard of each hub. The caps reach the
  // GLB origin before the tyres do. Measure the rotating tread once per
  // verified model to put the actual wheels on the road.
  const carFitCache=new WeakMap();
  function carWheelFit(model){
    if(carFitCache.has(model))return carFitCache.get(model);
    const a=model.vertices,[width,height,length]=model.authoredSize;
    const well=new Uint8Array(a.length/10);
    const axle=model.wheelGroups.map(g=>{
      const c=g.center;
      let radius=0;
      for(const r of g.ranges)for(let v=r.startVertex;v<r.startVertex+r.vertexCount;v++){
        const i=v*10;
        radius=Math.max(radius,Math.hypot(a[i+1]-c[1],(a[i+2]-c[2])*g.radiusNormY/g.radiusNormZ));
      }
      for(let i=0;i<a.length;i+=30){
        if(Math.abs(a[i+6]-.055)>.001||Math.abs(a[i+7]-.06)>.001||Math.abs(a[i+8]-.07)>.001)continue;
        let k=i;
        for(;k<i+30;k+=10){
          const dx=Math.sign(c[0])*(a[k]-c[0])*width*.5;
          if(Math.abs(Math.abs(dx-.032)-.0525)>.002)break;
          const r=Math.hypot((a[k+1]-c[1])*height,(a[k+2]-c[2])*length*.5);
          if(r<.300||r>.353)break;
        }
        if(k===i+30)well.fill(1,i/10,i/10+3);
      }
      return radius;
    });
    const fit={well,axle};
    carFitCache.set(model,fit);
    return fit;
  }
  function carWheelDistance(actor){
    return actor?.wheelDistance??actor?.distance??0;
  }
  function streetCar(car,kind,px,pz,ux,uz,base,tint,actor,lit,distant){
    const model=StreetCars.geometry(car,kind,distant),angle=-carWheelDistance(actor)/model.r;
    const co=Math.cos(angle),si=Math.sin(angle);
    const steer=actor.steer||0,cs=Math.cos(steer),sn=Math.sin(steer);
    function draw(a,axle=0,side=0){
      const front=steer&&side&&axle===model.axles[1];
      for(let i=0;i<a.length;i+=10){
        let x=a[i],y=a[i+1],z=a[i+2],nx=a[i+3],ny=a[i+4],nz=a[i+5];
        if(side){
          const u=x,n=nx;
          x=axle+co*u-si*y;y=model.r+si*u+co*y;z*=side;
          nx=co*n-si*ny;ny=si*n+co*ny;nz*=side;
          if(front){
            const hub=side*model.hubOffset,dx=x-axle,dz=z-hub,normal=nx;
            x=axle+cs*dx-sn*dz;z=hub+sn*dx+cs*dz;
            nx=cs*normal-sn*nz;nz=sn*normal+cs*nz;
          }
        }
        const paint=a[i+6]<0,k=-a[i+6],tag=a[i+9];
        const em=tag===1?(lit?1:.08):tag===2?(actor.braking?1.8:lit?.69:0):tag===5?(lit?.57:0):
          tag>=3&&actor.blink>.5&&actor.turn&&(actor.turn>0?3:4)===tag?1.5:paint?-.72:0;
        out.push(px+ux*x-uz*z,base+y,pz+uz*x+ux*z,ux*nx-uz*nz,ny,uz*nx+ux*nz,
          paint?k*tint[0]:a[i+6],paint?k*tint[1]:a[i+7],paint?k*tint[2]:a[i+8],em);
      }
    }
    draw(model.body);
    for(const axle of model.axles)for(const side of [-1,1])draw(model.tyres,axle,side);
    if(distant)lastTraffic.distantCars=(lastTraffic.distantCars||0)+1;
    else lastTraffic.streetCars=(lastTraffic.streetCars||0)+1;
    lastTraffic.streetCarTriangles=(lastTraffic.streetCarTriangles||0)+(model.body.length+4*model.tyres.length)/30;
  }
  function carBody(px,pz,ux,uz,kind,paint,travel,allowImport=false){
    const F=carFrame(px,pz,ux,uz),dim=VehicleGeometry.size(kind),base=.030;
    const col=rgb(paint||'#b9bfc4');
    const commercial=kind==='van'||kind==='semi',lit=sun.night>.25;
    const service=kind==='taxi'||kind==='police';
    const passenger=service||kind==='sedan'||kind==='hatch';
    const drawPassenger=distant=>{
      const actor=travel||{};
      const tint=kind==='taxi'?rgb('#f6b917'):kind==='police'?rgb('#eef1f3'):col;
      streetCar(StreetCars.choose(kind,actor.id),kind,px,pz,ux,uz,base,tint,actor,lit,distant);
    };
    if(passenger&&(service||firstPerson()||!allowImport)){
      drawPassenger(!allowImport);
      return;
    }
    const profile=SofiaVehicles.variant(kind,travel?.variant);
    let imported=allowImport?SofiaActorAssets.registry.vehicle(kind,profile.id):null;
    if(!imported&&allowImport){
      const first=SofiaVehicles.profiles[kind]?.[0]?.id;
      if(first&&first!==profile.id)imported=SofiaActorAssets.registry.vehicle(kind,first);
    }
    if(canImport(imported)){
      const actorId=travel?.id||'',travelled=carWheelDistance(travel);
      // Normalized GLBs lose the original aspect ratio. Fit all three
      // dimensions together to avoid tall cabins and elliptical wheels.
      const [width,height,length]=imported.authoredSize;
      const scale=Math.min(dim.l*2/(length*1.026),dim.w*2/(width*1.022));
      const a=imported.vertices,h=height*scale,L=length*scale*.5,W=width*scale*.5,
        runs=wheelPoseFor(kind,profile.id,actorId,imported,travelled,h,L);
      const fit=passenger&&runs.length?carWheelFit(imported):null;
      const tint=rgb(paint||'#b9bfc4');
      const steer=travel?.steer||0,cs=Math.cos(steer),sn=Math.sin(steer);
      // Some trucks have a non-steering middle axle slightly ahead of centre.
      let front=-Infinity;
      if(steer&&runs.length)for(const g of imported.wheelGroups)front=Math.max(front,g.center[2]);
      const vertexCount=a.length/10;let v=0,ri=0,run=runs[0];
      while(v<vertexCount){
        if(run&&v===run.startVertex){
          for(;v<run.endVertex;v++){
            const i=v*10;let lx=a[i],ly=a[i+1],lz=a[i+2],nx=a[i+3],ny=a[i+4],nz=a[i+5];
            const c=run.center,dy=(ly-c[1])*h,dz=(lz-c[2])*L*run.zComp,ry=dy*run.co-dz*run.si,rz=dy*run.si+dz*run.co;
            ly=(fit?fit.axle[run.group]:c[1])*h+ry;lz=c[2]*L+rz/run.zComp;
            const ddy=ny/h,ddz=nz/(L*run.zComp);
            const nxw=nx/W,nyw=ddy*run.co-ddz*run.si,
              nzw=(ddy*run.si+ddz*run.co)*run.zComp;
            // Imported +Z is forward and +X is left. Pivot each front
            // wheel about its own hub after applying the rolling rotation.
            let x=lx*W,z=lz,right=-nxw,forward=nzw;
            if(steer&&c[2]>=front-.001){
              const dx=x-c[0]*W,dz=z-c[2]*L;
              x=c[0]*W+cs*dx-sn*dz;z=c[2]*L+sn*dx+cs*dz;
              right=-cs*nxw+sn*nzw;forward=sn*nxw+cs*nzw;
            }
            const y=ly,n=Math.hypot(nxw,nyw,nzw)||1;
            let cr=a[i+6],cg=a[i+7],cb=a[i+8];
            out.push(px+x*uz+z*ux,base+y,pz-x*ux+z*uz,(forward*ux-right*uz)/n,nyw/n,(forward*uz+right*ux)/n,cr,cg,cb,a[i+9]*(lit?1:0));
          }
          run=runs[++ri];
        }else{
          const stop=run?run.startVertex:vertexCount;
          for(;v<stop;v++){
            const i=v*10,y=a[i+1]*h,z=a[i+2]*L,nx=a[i+3]/W,ny=a[i+4]/h,nz=a[i+5]/L,n=Math.hypot(nx,ny,nz)||1;
            // Keep the fixed cap behind the rim even at full steering lock.
            const x=a[i]*W-(fit&&fit.well[v]?Math.sign(a[i])*.09*scale:0);
            let cr=a[i+6],cg=a[i+7],cb=a[i+8];
            // Preserve chrome, number plates, lamps and alloy wheels.
            const panel=Math.abs(cr-.80)<.001&&Math.abs(cg-.81)<.001&&Math.abs(cb-.83)<.001;
            if(panel){
              cr=lerp(cr,tint[0],.92);cg=lerp(cg,tint[1],.92);cb=lerp(cb,tint[2],.92);
            }
            // The catalogue bakes the LAMP and TAIL colours from
            // tools/cars/vehicle.py but some exports omit emission.
            let emission=panel?-.72:a[i+9]*(lit?1:0);
            if(lit&&a[i+2]>.75&&cr>.999&&Math.abs(cg-.97)<.001&&Math.abs(cb-.90)<.001)
              emission=Math.max(1,emission);
            if(a[i+2]<-.75&&Math.abs(cr-.62)<.001&&Math.abs(cg-.04)<.001&&Math.abs(cb-.04)<.001)
              emission=travel?.braking?1.8:lit?.69:0;
            out.push(px+x*uz+z*ux,base+y,pz-x*ux+z*uz,(nx*uz+nz*ux)/n,ny/n,(-nx*ux+nz*uz)/n,cr,cg,cb,emission);
          }
        }
      }
      noteImported(kind,imported);
      if(commercial)freightTrim(F,kind,profile.id,L,W,h,base,lit);
      if(kind==='semi')tractorDeck(F,L,W,h,base,tint,.31,.64);
      vehicleSignals(F,L,W,passenger?base:base+h*(commercial?.42:.61),travel,lit,passenger?scale:0);
      return;
    }
    if(passenger){
      drawPassenger(false);
      return;
    }
    // Freight fallback. Keep a separate trailer, cab, wheel wells and
    // short nose rather than stretching one glass cabin along the van.
    const truck=kind==='semi',L=dim.l*.972,W=dim.w*(truck?.827:.934);
    const H=dim.h*profile.height*(truck?.785:.857);
    const glass=[.035,.045,.055],dark=rgb('#22272b'),hub=rgb('#acb2b6');
    const belt=base+H*(truck?.435:.562);
    const ring=(a,b,w,y,e=.096)=>vehicleRing(F,(b-a)*.5*L,w*W,base+y*H,e,(a+b)*.5*L);
    const rear=truck?.598:-.984,nose=truck?.985:.931;
    const low=ring(rear,1,.95,.191),waist=ring(rear,1,.982,truck?.488:.545),seal=ring(rear,nose,.975,.585);
    const upper=ring(rear+.018,truck?.945:.756,.942,.889),cap=ring(rear+.028,truck?.891:.73,.9,.962);
    vehicleSkin(low,waist,col);vehicleSkin(waist,seal,shade(col,1.08));
    vehicleSkin(seal,upper,[col,col,col,glass,col,col,col,col]);
    vehicleSkin(upper,cap,col);vehicleCap(cap,shade(col,1.08));
    if(truck){
      tractorDeck(F,L,W,H,base,col,.369,rear);
      const cargo=ring(-1,.369,.98,.277,.034),top=ring(-1,.369,.98,.974,.034);
      vehicleSkin(cargo,top,rgb('#d4d7da'));vehicleCap(top,rgb('#e0e2e4'));
      carBox(F,-L*.965,L*.77,-W*.70,W*.70,base+.029,base+.051,dark);
    }
    const wr=H*(truck?.142:.146);
    for(const side of [-1,1]){
      const a=side*W*.665;
      carBox(F,L*.977,L*1.005,a-W*.15,a+W*.15,belt-.023,belt-.009,rgb('#f1eddb'),lit?1:0);
      carBox(F,-L*1.005,-L*.95,a-W*.112,a+W*.112,belt-.016,belt+.002,rgb('#b62421'),lit?.72:0);
      const glazing=(x,y,v)=>{
        const p=F.at(x*L,side*W*v);return [p[0],base+y*H,p[1]];
      };
      const normal=[side*F.vx,0,side*F.vz];
      const from=truck?.645:.393;
      quad(glazing(from,.61,.981),glazing(truck?.93:.79,.61,.981),glazing(truck?.892:.664,.864,.955),glazing(from,.864,.955),normal,glass);
      if(profile.id==='minibus'||profile.id==='crew-van'){
        for(let i=0;i<(profile.id==='minibus'?4:1);i++){
          const x=.296-i*.304;
          quad(glazing(x-.275,.61,.981),glazing(x,.61,.981),glazing(x,.864,.955),glazing(x-.275,.864,.955),normal,glass);
        }
      }
      const span=truck?.337:.27;
      carBox(F,-L*.95,L*span,side*W*.95,side*W*.997,base+H*.336,base+H*.357,hub);
      for(const axle of truck?[-.866,-.436,.033,.801]:[-.568,.583]){
        const u=L*axle,v=side*W*.88;
        if(axle>0.5&&travel?.steer){
          const [x,z]=F.at(u,v),cs=Math.cos(travel.steer),sn=Math.sin(travel.steer);
          const wheel=carFrame(x,z,ux*cs-uz*sn,uz*cs+ux*sn);
          tyreMesh(wheel,0,0,base+wr,wr,W*.157,dark,hub,-carWheelDistance(travel)/wr);
        }else tyreMesh(F,u,v,base+wr,wr,W*.157,dark,hub,-carWheelDistance(travel)/wr);
      }
    }
    carBox(F,L*.982,L*1.008,-W*.448,W*.448,belt-.028,belt,dark);
    vehicleSignals(F,L,W,belt,travel,lit);
  }

  function vehicleSignals(F,L,W,belt,travel,lit,scale=0){
    if(!travel)return;
    // Imported saloons and hatchbacks already light their tail meshes
    // under braking. Place the amber inserts in the authored clusters
    // and a short side repeater on the wing, scaled in model metres.
    if(scale){
      if(travel.blink>.5&&travel.turn){
        const amber=rgb('#ffad32'),side=travel.turn>0?1:-1;
        const v=side*(W-.19*scale),r=.053*scale;
        carBox(F,L-.028*scale,L+.005*scale,v-r,v+r,belt+.735*scale,belt+.782*scale,amber,1.25);
        carBox(F,-L+.012*scale,-L+.056*scale,v-r,v+r,belt+.749*scale,belt+.799*scale,amber,1.25);
        carBox(F,L-.53*scale,L-.413*scale,side*(W-.112*scale),side*(W-.061*scale),belt+.745*scale,belt+.784*scale,amber,1.2);
      }
      return;
    }
    if(travel.braking){
      const brake=rgb('#ff2820');
      for(const side of [-1,1]){
        const v=side*W*.64;
        carBox(F,-L*1.009,-L*.965,v-W*.13,v+W*.13,belt-.019,belt-.010,brake,1.8);
      }
    }
    if(travel.blink>.5&&travel.turn){
      const amber=rgb('#ffad32');
      // Simulation y points south, so a positive cross product is a right
      // turn and the frame's positive lateral axis is the right side.
      const side=travel.turn>0?1:-1;
      const v=side*W*.76,lo=v-W*.105,hi=v+W*.105;
      carBox(F,L*.98,L*1.025,lo,hi,belt-.031,belt-.022,amber,1.25);
      carBox(F,-L*1.025,-L*.98,lo,hi,belt-.031,belt-.022,amber,1.25);
      carBox(F,L*.70,L*.84,side*W*.98,side*W*1.02,belt-.038,belt-.018,amber,1.2);
    }
  }

  const DECAL = { cols: 32, rows: 32, cell: 64, shopSpan:1, map: new Map(), tex: null };
  /* ---------- the crowd, as baked sprites ---------- */
  /* Each sheet is eight rows of directions by nine columns: eight frames of a
     walk and one standing pose. The figures were modelled, dressed and walked
     in Blender (tools/peds), then rendered through the same orthographic eye
     the game looks through, so a sprite is the picture the geometry would
     have made — with a face, shoulders and a coat that folds. */
  const PED_SHEET = {
    n: 6, cols: 8, rows: 8,
    /* the last two sheets are the same people dressed for the cold: a coat,
       a scarf and a beanie, drawn when the hour says winter */
    winter: [4, 5], summer: 4,
    /* the sheet is 1024x2048: 128 px of frame in a 256 px cell, eight cells
       across and down, so one sprite spans 1/8 of the sheet either way */
    cellU: 128 / 1024, cellV: 192 / 2048,
    /* the figure fills 139 of the frame's 192 rows, so a frame .682 deep in
       world units stands a person .494 tall — the walker person() built —
       with the ground 13 rows up from the bottom edge */
    tall: .682 * (PED_S/.52), foot: .0462 * (PED_S/.52),
    tex: [], ready: 0, asked: false
  };
  let pedSpriteProg = null, pedSpriteLoc = null, pedSpriteBuf = null;
  let lastCrowd = { sprites: 0, verts: 0, batches: 0, sheets: 0 };
  let pedSpriteV = [], pedSpriteArr = new Float32Array(0);

  const PED_SPRITE_VERT = [
    'attribute vec3 aPos; attribute vec2 aUv;',
    'uniform mat4 uMVP; varying vec2 vUv;',
    'void main() { vUv = aUv; gl_Position = uMVP * vec4(aPos, 1.0); }'
  ].join('\n');

  const PED_SPRITE_FRAG = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform vec3 uTint; uniform bool uShade;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 c = texture2D(uTex, vUv);',
    '  if (!uShade && c.a < .4) discard;',
    '  gl_FragColor = vec4(c.rgb * uTint, c.a);',
    '}'
  ].join('\n');

  function pedSheetTexture(i, src) {
    try {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      PED_SHEET.tex[i] = tex;
      PED_SHEET.ready++;
    } catch (e) {
      PED_SHEET.tex[i] = null;
    }
  }

  /* the sheets come in as bytes and are decoded from a blob: an <img> loaded
     from the file scheme is marked cross-origin and a browser that will not
     hand that to the GPU leaves the crowd undrawn */
  function sheetBytes(url, done) {
    const viaImage = () => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = url;
    };
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        if (!xhr.response || (xhr.status !== 200 && xhr.status !== 0)) return viaImage();
        const blob = new Blob([xhr.response], { type: 'image/png' });
        if (!window.createImageBitmap) return viaImage();
        createImageBitmap(blob).then(bmp => {
          done(bmp);
          if (bmp.close) bmp.close();
        }).catch(viaImage);
      };
      xhr.onerror = viaImage;
      xhr.send();
    } catch (e) {
      viaImage();
    }
  }

  function loadPedSheets() {
    if (PED_SHEET.asked) return;
    PED_SHEET.asked = true;
    for (let i = 0; i < PED_SHEET.n; i++) {
      sheetBytes('assets/sprites/ped' + i + '.png',
        src => { if (src) pedSheetTexture(i, src); else PED_SHEET.tex[i] = null; });
    }
  }

  /* which of the eight rows shows a walker heading this way: the bake turned
     the figure 45° a step from a camera on the same bearing as this one, and
     row 0 is the figure walking straight at the glass */
  function pedRow(yaw) {
    const deg = yaw * 180 / Math.PI;
    const row = Math.round((deg - 45) / 45);
    return ((row % PED_SHEET.rows) + PED_SHEET.rows) % PED_SHEET.rows;
  }

  /* Diagnostic for cold conditions. Report the start of snow immediately,
     while the individual walkers respond to the growing flurry. */
  function coldOut() {
    const g = renderer && renderer.g;
    return !!g&&(g.weather==='snow'||SofiaActorAssets.clothingTemperature(g)<=9);
  }

  /* one walker's sheet, kept on the walker so it does not change its clothes
     when it turns a corner or the hour turns */
  function pedSheet(p) {
    const seed=Number.isFinite(p.seed)?p.seed:0;
    const spr=Number.isFinite(p.spr)?p.spr:Math.floor((seed-Math.floor(seed))*PED_SHEET.n);
    if (dressFor(p).coat) return PED_SHEET.winter[spr % PED_SHEET.winter.length];
    return spr % PED_SHEET.summer;
  }

  /* The bake's stride frames 2, 3, 6 and 7 lift the swing knee almost to the
     waist, and from the front that reads as a kick. The walk keeps the four
     contact frames: feet together, one foot back, together, the other back. */
  const PED_WALK = [0, 1, 4, 5];

  function pedColumn(p) {
    /* the first frame of the cycle is the one with the feet together, which
       is also the pose of somebody waiting at a stop */
    if (p.idle || p.state === 'photo' || p.wait > .4) return 0;
    const cycle = ((p.ph / (Math.PI * 2)) % 1 + 1) % 1;
    return PED_WALK[Math.min(PED_WALK.length - 1, (cycle * PED_WALK.length) | 0)];
  }

  /* the four corners of a billboard that stands on the ground and faces the
     camera: for a fixed orthographic eye this is one shared frame */
  function pedQuad(p, x, z, col, row) {
    const k = p.hgt || 1;
    const h = PED_SHEET.tall * k, w = h * 128 / 192;
    const y0 = -(PED_SHEET.foot * k * Math.cos(cam.pitch));
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    /* camera right, and camera up, in world space */
    const rx = cy, ry = 0, rz = -sy;
    const ux = -sy * sp, uy = cp, uz = -cy * sp;
    const hw = w / 2;
    const P = (a, b) => [x + rx * a + ux * b, y0 + uy * b, z + rz * a + uz * b];
    const A = P(-hw, 0), B = P(hw, 0), C = P(hw, h), D = P(-hw, h);
    const u0 = col * PED_SHEET.cellU, du = PED_SHEET.cellU;
    const v0 = row * (1 / PED_SHEET.rows), dv = PED_SHEET.cellV;
    pedSpriteV.push(A[0], A[1], A[2], u0, v0 + dv);
    pedSpriteV.push(B[0], B[1], B[2], u0 + du, v0 + dv);
    pedSpriteV.push(C[0], C[1], C[2], u0 + du, v0);
    pedSpriteV.push(A[0], A[1], A[2], u0, v0 + dv);
    pedSpriteV.push(C[0], C[1], C[2], u0 + du, v0);
    pedSpriteV.push(D[0], D[1], D[2], u0, v0);
  }

  /* the sprites are lit by the bake's sun, so the whole crowd is tinted to
     the hour: warm at dusk, blue and dim at night */
  function pedTint() {
    const n = sun.night || 0;
    return [1.08 - .70 * n, 1.07 - .67 * n, 1.02 - .52 * n];
  }

  /* a soft blob of shade under each walker: the sprites are painted, so they
     cast no shadow of their own, and a figure with nothing under it floats */
  let pedShadowTex = null;

  function pedShadowTexture() {
    if (pedShadowTex) return pedShadowTex;
    const S = 64, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(0,0,0,.55)');
    g.addColorStop(.55, 'rgba(0,0,0,.30)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    pedShadowTex = tex;
    return tex;
  }

  function pedShadowQuad(p, x, z) {
    const k = (p.hgt || 1)*(PED_S/.52), hw = .085 * k, hh = .060 * k, y = .012;
    /* shade falls away from the sun, so the blob sits a little to its back */
    const dx = -sun.dir[0] * .05, dz = -sun.dir[2] * .05;
    const ax = x + dx, az = z + dz;
    const A = [ax - hw, y, az - hh], B = [ax + hw, y, az - hh];
    const C = [ax + hw, y, az + hh], D = [ax - hw, y, az + hh];
    pedSpriteV.push(A[0], A[1], A[2], 0, 1);
    pedSpriteV.push(B[0], B[1], B[2], 1, 1);
    pedSpriteV.push(C[0], C[1], C[2], 1, 0);
    pedSpriteV.push(A[0], A[1], A[2], 0, 1);
    pedSpriteV.push(C[0], C[1], C[2], 1, 0);
    pedSpriteV.push(D[0], D[1], D[2], 0, 0);
  }

  // Reuse the soft, depth-tested shadow batch for nearby traffic and feet.
  const trafficShade=[];
  const shadeCorners=[0,1,2,0,2,3];
  function contactPatch(x,z,ux,uz,h,a,b){
    for(const i of shadeCorners){
      const u=i===1||i===2?1:0,v=i>1?1:0;
      const along=(u*2-1)*a,across=(v*2-1)*b;
      trafficShade.push(x+along*ux-across*uz,h,z+along*uz+across*ux,u,v);
    }
  }
  function contactShade(x,z,ux,uz,kind){
    const {l,w}=VehicleGeometry.size(kind),h=kind==='tram'?.050:.032;
    contactPatch(x,z,ux,uz,h,1.36*l,1.69*w);
  }
  function walkerContact(p){
    const fx=p.fx||0,fz=p.fy??1,mag=Math.hypot(fx,fz)||1;
    const ux=fx/mag,uz=fx||fz?fz/mag:1,k=PED_S*(p.hgt||1);
    // Keep this halo just above the same support plane as the soles. Fade
    // the stride's extra reach when a pedestrian stops walking.
    const h=walkerBase(p)+.0007;
    const stride=.11*Math.abs(Math.cos(p.ph))*(p.gait??(p.idle?0:1));
    contactPatch(p.x,p.y,ux,uz,h,k*(.18+stride),k*.168);
  }

  // The reserved walk to a surface bus is still a street movement.
  // completeBoarding removes the actor only after reaching the door.
  const hiddenBoarder=p=>p.boarding&&(!p.boardingVehicle||p.stationTrip);
  const meshPed=p=>firstPerson()||(cam.dist<18&&Math.hypot(p.x-cam.tx,p.y-cam.tz)<Math.max(3,cam.dist*.5));
  function drawPedSprites(mvp) {
    const sprites=!firstPerson() && PED_SHEET.ready >= PED_SHEET.n && renderer;
    if (!pedSpriteProg || (!sprites && !trafficShade.length)) { pedSpriteV.length = 0; return; }
    pedSpriteV.length = 0;
    const bySheet = [];
    if(sprites)for (const p of renderer.peds) {
      if (p.state === 'inside' || p.state === 'dormant' || p.gone || hiddenBoarder(p)) continue;
      if(meshPed(p))continue;
      const sheet = pedSheet(p);
      const yaw = Math.atan2(p.fx || 0, p.fy === undefined ? 1 : p.fy);
      const col = pedColumn(p);
      const row = pedRow(yaw);
      (bySheet[sheet] || (bySheet[sheet] = [])).push([p, col, row]);
      /* every fifth walker has company: a couple, a crew, two friends */
    }
    gl.useProgram(pedSpriteProg);
    gl.uniformMatrix4fv(pedSpriteLoc.mvp, false, mvp);
    const tint = pedTint();
    gl.uniform3f(pedSpriteLoc.tint, tint[0], tint[1], tint[2]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    gl.uniform1i(pedSpriteLoc.tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    if (!pedSpriteBuf) pedSpriteBuf = gl.createBuffer();
    /* the shade under them first, with the depth buffer read but not written */
    gl.bindTexture(gl.TEXTURE_2D, pedShadowTexture());
    gl.uniform3f(pedSpriteLoc.tint, 1, 1, 1);
    gl.uniform1i(pedSpriteLoc.shade,1);
    for(const value of trafficShade)pedSpriteV.push(value);
    if(sprites)for (const p of renderer.peds) {
      if (p.state === 'inside' || p.state === 'dormant' || p.gone || hiddenBoarder(p)) continue;
      pedShadowQuad(p, p.x, p.y);
    }
    if (pedSpriteV.length) {
      if (pedSpriteArr.length < pedSpriteV.length) pedSpriteArr = new Float32Array(pedSpriteV.length * 2);
      for (let k = 0; k < pedSpriteV.length; k++) pedSpriteArr[k] = pedSpriteV[k];
      gl.bindBuffer(gl.ARRAY_BUFFER, pedSpriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, pedSpriteArr.subarray(0, pedSpriteV.length), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(pedSpriteLoc.pos);
      gl.vertexAttribPointer(pedSpriteLoc.pos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(pedSpriteLoc.uv);
      gl.vertexAttribPointer(pedSpriteLoc.uv, 2, gl.FLOAT, false, 20, 12);
      gl.depthMask(false);
      drawCalls++;
      gl.drawArrays(gl.TRIANGLES, 0, pedSpriteV.length / 5);
      gl.depthMask(true);
    }
    gl.uniform3f(pedSpriteLoc.tint, tint[0], tint[1], tint[2]);
    gl.uniform1i(pedSpriteLoc.shade,0);
    let i = 0, drawn = 0, batches = 0;
    for (let s = 0; s < bySheet.length; s++) {
      const list = bySheet[s];
      if (!list || !PED_SHEET.tex[s]) continue;
      pedSpriteV.length = 0;
      for (const [p, col, row] of list) pedQuad(p, p.x, p.y, col, row);
      if (pedSpriteArr.length < pedSpriteV.length) pedSpriteArr = new Float32Array(pedSpriteV.length * 2);
      for (let k = 0; k < pedSpriteV.length; k++) pedSpriteArr[k] = pedSpriteV[k];
      gl.bindTexture(gl.TEXTURE_2D, PED_SHEET.tex[s]);
      gl.bindBuffer(gl.ARRAY_BUFFER, pedSpriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, pedSpriteArr.subarray(0, pedSpriteV.length), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(pedSpriteLoc.pos);
      gl.vertexAttribPointer(pedSpriteLoc.pos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(pedSpriteLoc.uv);
      gl.vertexAttribPointer(pedSpriteLoc.uv, 2, gl.FLOAT, false, 20, 12);
      drawCalls++;
      gl.drawArrays(gl.TRIANGLES, 0, pedSpriteV.length / 5);
      i += pedSpriteV.length / 5;
      drawn += list.length;
      batches++;
    }
    gl.disableVertexAttribArray(pedSpriteLoc.uv);
    gl.disable(gl.BLEND);
    pedSpriteV.length = 0;
    lastCrowd = { sprites: drawn, verts: i, batches: batches, sheets: PED_SHEET.ready, meshVerts:pedN/10 };
    return i;
  }

  /* ---------- the traffic, as baked sprites ---------- */
  /* A car is a shoulder line, a raked screen and four wheels standing proud of
     the sill, and at the size the city is drawn a body made of code-built
     boxes reads as a crate. These were modelled in Blender (tools/cars) and
     rendered from the eight bearings a car can take on the grid, through the
     same orthographic eye the game looks through. The saloon, the hatchback
     and the van come out of the bake white and are tinted to the paint colour
     the traffic model picked; the taxi, the patrol car and the lorry wear
     their livery in the bake and are drawn as they came. */
  const VEH = {
    models: {
      sedan:  { f: 'veh_sedan.png',  cell: 128, sw: 512,  sh: 256, foot: .2109, w: 0.794 },
      hatch:  { f: 'veh_hatch.png',  cell: 128, sw: 512,  sh: 256, foot: .1953, w: 0.73 },
      van:    { f: 'veh_van.png',    cell: 128, sw: 512,  sh: 256, foot: .1641, w: 0.962 },
      taxi:   { f: 'veh_taxi.png',   cell: 128, sw: 512,  sh: 256, foot: .2031, w: 0.8, livery: 1 },
      police: { f: 'veh_police.png', cell: 128, sw: 512,  sh: 256, foot: .2031, w: 0.8, livery: 1 },
      semi:   { f: 'veh_semi.png',   cell: 256, sw: 1024, sh: 512, foot: .1367, w: 1.862 },
      /* the coach is 12.2 m of a 13.5 m frame, and the track was laid out
         for a 1.28-unit car, so the frame comes out at 1.42 */
      tram:   { f: 'veh_tram.png',   cell: 256, sw: 1024, sh: 512, foot: .1836, w: 1.42, livery: 1 }
    },
    cols: 4, rows: 2,
    tex: {}, asked: {}, ready: 0
  };

  function vehTexture(name, src) {
    const m = VEH.models[name];
    try {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      VEH.tex[name] = tex;
      VEH.ready++;
    } catch (e) {
      VEH.tex[name] = null;
    }
  }

  function loadVehicleSheets() {
    for (const name in VEH.models) {
      if (VEH.asked[name]) continue;
      VEH.asked[name] = true;
      const m = VEH.models[name];
      sheetBytes('assets/sprites/' + m.f,
        src => { if (src) vehTexture(name, src); else VEH.tex[name] = null; });
    }
  }

  /* the paint the fleet picked, lifted to a tint: the bake's body is a light
     grey, so a colour divided by it lands on the paint the traffic wanted */
  function vehTint(c, night) {
    const m = VEH.models[c.kind || 'sedan'];
    let t = [1, 1, 1];
    if (!m || !m.livery) {
      const p = rgb(c.col || '#c8ccd0');
      t = [p[0] / .80, p[1] / .81, p[2] / .83];
    }
    return [t[0] * (1.08 - .70 * night), t[1] * (1.07 - .67 * night), t[2] * (1.02 - .52 * night)];
  }

  /* one quad, facing the glass, holding the cell of the sheet that shows this
     car from where the camera stands */
  function vehQuad(m, x, z, yaw) {
    const w = m.w, h = m.w;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    /* the wheels touch the ground: the cell's ground line is `foot` up the
       quad, and that point has to land on the road, not below it */
    const y0 = -(m.foot * h * cp);
    const rx = cy, rz = -sy;
    const ux = -sy * sp, uy = cp, uz = -cy * sp;
    const hw = w / 2;
    const P = (a, b) => [x + rx * a + ux * b, y0 + uy * b, z + rz * a + uz * b];
    const A = P(-hw, 0), B = P(hw, 0), C = P(hw, h), D = P(-hw, h);
    const row = pedRow(yaw);
    const du = m.cell / m.sw, dv = m.cell / m.sh;
    const u0 = (row % VEH.cols) * du, v0 = ((row / VEH.cols) | 0) * dv;
    pedSpriteV.push(A[0], A[1], A[2], u0, v0 + dv);
    pedSpriteV.push(B[0], B[1], B[2], u0 + du, v0 + dv);
    pedSpriteV.push(C[0], C[1], C[2], u0 + du, v0);
    pedSpriteV.push(A[0], A[1], A[2], u0, v0 + dv);
    pedSpriteV.push(C[0], C[1], C[2], u0 + du, v0);
    pedSpriteV.push(D[0], D[1], D[2], u0, v0);
  }

  let lastTraffic = { sprites: 0, sheets: 0 };
  /* the coaches the city pass worked out, waiting for the sprite pass */
  const tramQueue = [];

  function drawVehicleSprites(mvp) {
    // All vehicles are rendered by the shared dynamic geometry pass.
    return 0;
  }

  let decalProg = null, decalLoc = null, decalBuf = null;
  let decalV = [], fadeDecalV = [], fadeDecalItems = [], decalAlpha = 1;
  let lastSignalFadeInfo = [], lastSignalLensStats = {total:0,lit:0,markers:0}, signalSelfDepthPrepass = true;
  let decalArr = new Float32Array(0);
  /* what the last frame drew, for the suite and for the settings sheet */
  let lastDecalVerts = 0, lastFadeDecalVerts = 0, lastSignals = 0;

  const DECAL_VERT = [
    'attribute vec3 aPos; attribute vec2 aUv;',
    'uniform mat4 uMVP; varying vec2 vUv;',
    'void main() { vUv = aUv; gl_Position = uMVP * vec4(aPos, 1.0); }'
  ].join('\n');

  const DECAL_FRAG = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform float uNight; uniform float uAlpha;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 c = texture2D(uTex, vUv);',
    '  if (c.a < .4) discard;',
    // Keep bright sign inks below clipping after the night gain. Leave dark
    // lettering untouched so it stays legible on backlit route displays.
    '  c.rgb *= 1.0 - .29 * uNight * smoothstep(.34, .94, max(c.r, max(c.g,c.b)));',
    '  gl_FragColor = vec4(c.rgb * (1.0 + uNight * .3), uAlpha);',
    '}'
  ].join('\n');

  function decalAtlas() {
    const S = DECAL.cell, W = S * DECAL.cols, H = S * DECAL.rows;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const shops=Object.keys(SHOP_STYLE);
    const nums=[...new Set([...TRAM_ROUTES.map(r=>String(r.num)),...Object.values(typeof SOFIA_TRANSIT_ROUTES==='undefined'?{}:SOFIA_TRANSIT_ROUTES||{}).map(r=>String(r.num)),...(typeof SOFIA_BUS==='undefined'?[]:SOFIA_BUS.map(r=>String(r.n)))])].slice(0,256-shops.length);
    // Reuse spare display cells for crisp Cyrillic on a long fascia. A
    // future expanded route list retains its original atlas capacity.
    DECAL.shopSpan=[4,2,1].find(span=>span*shops.length+nums.length<=256);
    DECAL.map.clear();
    shops.forEach((kind,i)=>{
      const cell=i*DECAL.shopSpan,w=DECAL.shopSpan*S;
      const cx=cell%DECAL.cols*S,cy=Math.floor(cell/DECAL.cols)*S;
      DECAL.map.set('shop:'+kind,cell);
      const style=SHOP_STYLE[kind];c.fillStyle=style.trim;c.fillRect(cx+2,cy+2,w-4,S-4);
      c.fillStyle='rgba(20,12,10,.37)';c.fillRect(cx+6,cy+6,w-12,S-12);
      c.fillStyle='#fff4db';c.font='bold 39px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText(style.label,cx+w/2,cy+S/2+1,w-18);
    });
    nums.forEach((n, i) => {
      const cell=i+shops.length*DECAL.shopSpan;
      const cx = (cell % DECAL.cols) * S, cy = ((cell / DECAL.cols) | 0) * S;
      DECAL.map.set(n, cell);
      /* the plate: amber, rounded, with the number in near-black */
      c.fillStyle = '#f2b53c';
      const r=8,x=cx+4,y=cy+4,w=S-8,h=S-8;
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
      c.fill();
      c.fillStyle = '#1a1a1a';
      c.font='700 '+Math.min(44,Math.floor(82/Math.max(1,n.length)))+'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(n,cx+S/2,cy+S/2+1,S-9);
    });
    // Reserve route-number cells. Street plaques span two cells (128x64).
    const names=[...new Set(StreetGeometry.signSites().map(s=>s.name))].sort();
    names.slice(0,(DECAL.cols*DECAL.rows-256)/2).forEach((name,i)=>{
      const cell=256+i*2,cx=(cell%DECAL.cols)*S,cy=Math.floor(cell/DECAL.cols)*S;
      DECAL.map.set('street:'+name,cell);
      c.fillStyle='#174f75';c.fillRect(cx+2,cy+2,2*S-4,S-4);
      c.strokeStyle='#e3edf2';c.lineWidth=2;c.strokeRect(cx+4,cy+4,2*S-8,S-8);
      c.fillStyle='#ffffff';c.font='700 18px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
      const words=name.split(' ');let lines=[name];
      if(c.measureText(name).width>2*S-12&&words.length>1){
        let first='',second='';for(const w of words){if(first.length<name.length*.48)first+=(first?' ':'')+w;else second+=(second?' ':'')+w;}
        if(second)lines=[first,second];
      }
      lines.forEach((line,j)=>c.fillText(line,cx+S,cy+S/2+(j-(lines.length-1)/2)*21,2*S-13));
    });
    // Use spare cells after the street names. Each sign remains within
    // one texture row. No per-frame canvas, texture or destination lookup
    // by line number (opposite directions can share a number).
    const buses=typeof SOFIA_BUS==='undefined'?[]:SOFIA_BUS;
    const terminals=[...new Set([...buses.map(r=>r.t),...TRAM_ROUTES.flatMap(r=>(r.stops||[]).map(st=>st.n)),
      ...buses.flatMap(r=>(r.s||[]).map(st=>st.n))].filter(Boolean).map(s=>s.toUpperCase()))];
    const start=Math.ceil((256+names.length*2)/4)*4,capacity=DECAL.cols*DECAL.rows-start;
    const span=DECAL.destinationSpan=terminals.length*4<=capacity?4:2;
    terminals.slice(0,Math.max(0,Math.floor(capacity/span))).forEach((name,i)=>{
      const cell=start+i*span,x=cell%DECAL.cols*S,y=Math.floor(cell/DECAL.cols)*S,w=S*span;
      DECAL.map.set('to:'+name,cell);
      c.fillStyle='#11191b';c.fillRect(x+1,y+1,w-2,S-2);
      c.textBaseline='middle';c.textAlign='center';c.fillStyle='#ffcb54';c.font='bold 34px sans-serif';
      let lines=[name];
      if(c.measureText(name).width>w*1.25){
        let split=-1;
        for(let j=1;j<name.length-1;j++)if(name[j]===' '&&(split<0||Math.abs(j-name.length/2)<Math.abs(split-name.length/2)))split=j;
        if(split>0){lines=[name.slice(0,split),name.slice(split+1)];c.font='bold 25px sans-serif';}
      }
      lines.forEach((line,j)=>c.fillText(line,x+w/2,y+S/2+(j-(lines.length-1)/2)*27,w-10));
    });
    return cv;
  }

  function decalCell(num) {
    const i = DECAL.map.get(String(num));
    return i === undefined ? -1 : i;
  }

  // A feed's colour identifies its line, not the physical paint job.
  // Keep the authored profile and show the colour only on its fascia.
  function lineFascia(actor,frame,width,height,half){
    if(actor.source!=='live'&&actor.source!=='stale'||!/^#[0-9a-f]{6}$/i.test(actor.color))return;
    const paint=rgb(actor.color);
    for(const side of [-1,1]){
      const v=side*width;
      carBox(frame,-half,half,v-.001,v+.001,height-.004,height+.004,paint,.12);
    }
  }

  // Keep the side number legible when no direction has been established.
  // Never borrow a simulated destination for an incoming live observation.
  function sideDisplay(x,z,rx,rz,y,plate,hw,hh,actor,tram=false){
    const label=tram?(actor.source==='sim'&&actor.destination):
      (!actor.source||actor.source==='sim')&&actor.dir===1&&actor.r?.destination;
    const cell=label?decalCell('to:'+label.toUpperCase()):-1;
    if(cell<0){decalQuad(x,z,rx,rz,hw,hh,y,plate);return;}
    const half=tram ? .177 : .142, number=tram ? .033 : .029;
    decalQuad(x-rx*half,z-rz*half,rx,rz,number,hh,y,plate);
    decalQuad(x+rx*number,z+rz*number,rx,rz,half,hh,y,cell,DECAL.destinationSpan);
    lastTraffic.destinationSides++;
  }

  /* one plate: centred at (x, z), `r` is its right-hand direction, `y` the
     height of its middle */
  function decalQuad(x, z, rx, rz, hw, hh, y, cell, span=1) {
    if (cell < 0 || !decalProg) return;
    const u0 = (cell % DECAL.cols) / DECAL.cols, v0 = ((cell / DECAL.cols) | 0) / DECAL.rows;
    const du = span / DECAL.cols, dv = 1 / DECAL.rows;
    const p = (a, b) => [x + rx * a, y + b, z + rz * a];
    const A = p(-hw, -hh), B = p(hw, -hh), C = p(hw, hh), D = p(-hw, hh);
    const dst=decalAlpha<.999?fadeDecalV:decalV,start=dst.length;
    dst.push(A[0], A[1], A[2], u0, v0 + dv);
    dst.push(B[0], B[1], B[2], u0 + du, v0 + dv);
    dst.push(C[0], C[1], C[2], u0 + du, v0);
    dst.push(A[0], A[1], A[2], u0, v0 + dv);
    dst.push(C[0], C[1], C[2], u0 + du, v0);
    dst.push(D[0], D[1], D[2], u0, v0);
    if(decalAlpha<.999)fadeDecalItems.push({start,n:dst.length-start,opacity:decalAlpha});
  }

  function drawDecals(mvp) {
    if (!decalProg || !decalV.length) { decalV.length = 0; return; }
    gl.useProgram(decalProg);
    gl.uniformMatrix4fv(decalLoc.mvp, false, mvp);
    gl.uniform1f(decalLoc.night, sun.night);
    gl.uniform1f(decalLoc.alpha, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, DECAL.tex);
    gl.uniform1i(decalLoc.tex, 0);
    if (decalArr.length < decalV.length) decalArr = new Float32Array(decalV.length * 2);
    for (let i = 0; i < decalV.length; i++) decalArr[i] = decalV[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, decalBuf);
    gl.bufferData(gl.ARRAY_BUFFER, decalArr.subarray(0, decalV.length), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(decalLoc.pos);
    gl.vertexAttribPointer(decalLoc.pos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(decalLoc.uv);
    gl.vertexAttribPointer(decalLoc.uv, 2, gl.FLOAT, false, 20, 12);
    drawCalls++;
    gl.drawArrays(gl.TRIANGLES, 0, decalV.length / 5);
    lastDecalVerts = decalV.length / 5;
    gl.disableVertexAttribArray(decalLoc.uv);
    decalV.length = 0;
  }

  function drawFadeDecals(mvp) {
    if(!decalProg||!fadeDecalV.length){lastFadeDecalVerts=0;fadeDecalV.length=0;fadeDecalItems.length=0;return;}
    lastFadeDecalVerts=fadeDecalV.length/5;
    gl.useProgram(decalProg);
    gl.uniformMatrix4fv(decalLoc.mvp,false,mvp);gl.uniform1f(decalLoc.night,sun.night);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,DECAL.tex);gl.uniform1i(decalLoc.tex,0);
    if(decalArr.length<fadeDecalV.length)decalArr=new Float32Array(fadeDecalV.length*2);
    for(let i=0;i<fadeDecalV.length;i++)decalArr[i]=fadeDecalV[i];
    gl.bindBuffer(gl.ARRAY_BUFFER,decalBuf);gl.bufferData(gl.ARRAY_BUFFER,decalArr.subarray(0,fadeDecalV.length),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(decalLoc.pos);gl.vertexAttribPointer(decalLoc.pos,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(decalLoc.uv);gl.vertexAttribPointer(decalLoc.uv,2,gl.FLOAT,false,20,12);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
    for(const item of fadeDecalItems){gl.uniform1f(decalLoc.alpha,item.opacity);gl.drawArrays(gl.TRIANGLES,item.start/5,item.n/5);drawCalls++;}
    gl.depthMask(true);gl.depthFunc(gl.LESS);gl.disable(gl.BLEND);gl.uniform1f(decalLoc.alpha,1);
    gl.disableVertexAttribArray(decalLoc.uv);fadeDecalV.length=0;fadeDecalItems.length=0;
  }

  /* ---------- trams ---------- */
  /* a box that can point anywhere: a tram on a curve is not axis aligned */
  function obox(cx, cz, ux, uz, hl, hw, y0, y1, col, em) {
    const px = -uz, pz = ux;
    const P = (t, o) => [cx + ux * t + px * o, cz + uz * t + pz * o];
    const a = P(-hl, -hw), b = P(hl, -hw), c = P(hl, hw), d = P(-hl, hw);
    quad([a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], [0, 1, 0], shade(col, 1.05), em);
    quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [-px, 0, -pz], shade(col, .93), em);
    quad([d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], [px, 0, pz], shade(col, .93), em);
    quad([b[0], y0, b[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [b[0], y1, b[1]], [ux, 0, uz], shade(col, .98), em);
    quad([a[0], y0, a[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [a[0], y1, a[1]], [-ux, 0, -uz], shade(col, .88), em);
    return { a, b, c, d, px, pz };
  }

  /* A Sofia tram: cream body, yellow skirt, red waistline, steel roof gear,
     a lit window band after dark and its number on the front. */
  const TRAM_BODY = rgb('#f2ecdb'), TRAM_SKIRT = rgb('#e0b04a'), TRAM_BAND = rgb('#a8322a');
  const TRAM_WIN = rgb('#26333d'), TRAM_ROOF = rgb('#9aa1a6'), TRAM_GEAR = rgb('#5d6469');
  const TRAM_DOOR = rgb('#2f3a44');
  /* the fleet is not one livery: the Tatras are cream with a red band, the
     newer cars come in blue, and a row of identical coaches reads as a train */
  const TRAM_LIVERY = [
    { band: TRAM_SKIRT, body: TRAM_BODY, skirt: TRAM_SKIRT },
    { band: TRAM_SKIRT, body: rgb('#1f4f8f'), skirt: rgb('#d9dee2') },
    { band: rgb('#8f2020'), body: rgb('#efe4cf'), skirt: TRAM_BAND }
  ];

  /* the rails under the city tram: two bright lines and the asphalt between
     them, laid down the boulevard for as far as it runs */
  function cityTrack(a, b) {
    const y = TRAM.y + .022;
    quad([a, TRAM.y, TRAM_V - TRAM.bed], [b, TRAM.y, TRAM_V - TRAM.bed],
         [b, TRAM.y, TRAM_V + TRAM.bed], [a, TRAM.y, TRAM_V + TRAM.bed], [0, 1, 0], TRAM_COL.bed, -.35);
    for (const o of [-TRAM.gauge, TRAM.gauge]) {
      quad([a, y, TRAM_V + o - .022], [b, y, TRAM_V + o - .022],
           [b, y, TRAM_V + o + .022], [a, y, TRAM_V + o + .022], [0, 1, 0], TRAM_COL.rail, -.2);
    }
  }

  /* the paved stretch of one street, in tiles: the cross line runs down the
     column through the same crossroads the boulevard runs across */
  function streetSpan(col) {
    const g = renderer && renderer.g;
    if (!g) return null;
    let a = 48, b = 48;
    if (g.road[g.idx(col, a)] !== 1) return null;
    while (a > 0 && g.road[g.idx(col, a - 1)] === 1) a--;
    while (b < GRID - 1 && g.road[g.idx(col, b + 1)] === 1) b++;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    const lo = Math.max(a + .5, o + 1.4), hi = Math.min(b + .5, o + s - 1.4);
    return hi - lo > 3 ? [lo, hi] : null;
  }

  /* is there a street under this point? the real lines cross ground the
     player has not built on, and a car standing in a field reads as a bug */
  function onStreet(x, z) {
    const g = renderer && renderer.g;
    if (!g) return true;
    const ix = Math.round(x), iz = Math.round(z);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const px = ix + dx, pz = iz + dz;
        if (px < 0 || pz < 0 || px >= GRID || pz >= GRID) continue;
        if (g.road[g.idx(px, pz)]) return true;
      }
    }
    return false;
  }

  function crossTrack(a, b) {
    const x = TRAM_V, y = TRAM.y + .022;
    quad([x - TRAM.bed, TRAM.y, a], [x + TRAM.bed, TRAM.y, a],
         [x + TRAM.bed, TRAM.y, b], [x - TRAM.bed, TRAM.y, b], [0, 1, 0], TRAM_COL.bed, -.35);
    for (const o of [-TRAM.gauge, TRAM.gauge]) {
      quad([x + o - .022, y, a], [x + o + .022, y, a],
           [x + o + .022, y, b], [x + o - .022, y, b], [0, 1, 0], TRAM_COL.rail, -.2);
    }
  }

  function tramCar(t, far, allowImport=false) {
    // Transport source selection admits one representation at a time. Keep
    // that actor solid through source changes; handoff alpha made live trams
    // blink translucent for a few frames on mobile GPUs.
    const opacity=1;
    // True 3D coaches keep their orientation through arbitrary curves.
    const len = Math.hypot(t.dx, t.dy) || 1;
    const ux = t.dx / len, uz = t.dy / len;
    /* half extents: a coach about thirty metres long, which is long for a
       tram and right for a city seen from above */
    const L=VehicleGeometry.size('tram').l,W=VehicleGeometry.size('tram').w,H=VehicleGeometry.size('tram').h;
    const lit = sun.night > .3;
    if(!far){
      contactShade(t.x,t.y,ux,uz,'tram');
      const frame=carFrame(t.x,t.y,ux,uz);
      for(const side of [-1,1]){
        const v=side*W*.62;
        carBox(frame,-L-.008,-L+.012,v-.016,v+.016,.116,.144,
          rgb(t.braking?'#ff2820':'#963b36'),t.braking?1.8:lit?.65:0);
      }
    }
    const tramProfile=SofiaVehicles.transitProfile('tram',t.id??t.num??t.route??'');
    if(allowImport&&importedActor('tram',tramProfile.id,t.x,t.y,ux*(t.bodySign||1),uz*(t.bodySign||1),.04,
      t.source==='sim'&&Number.isFinite(t.distance)?(t.wheelDistance??t.distance):liveWheelDistance(t),t.id??t.num??t.route??'')){
      const plate=decalCell(t.num);
      const priorAlpha=decalAlpha;decalAlpha=opacity;
      if(plate>=0){
        // The imported roof includes the pantograph. Mount signs below
        // the roofline, with a solid housing against the window band.
        const frame=carFrame(t.x,t.y,ux,uz),panel=rgb('#252a30');
        lineFascia(t,frame,W+.006,.314,.10);
        carBox(frame,L-.035,L+.004,-.092,.092,.257,.330,panel,0);
        decalQuad(t.x+ux*(L+.007),t.y+uz*(L+.007),uz,-ux,.086,.031,.294,plate);
        for(const side of [-1,1]){
          carBox(frame,-.10,.10,side*W-.004,side*W+.004,.319,.365,panel,0);
          sideDisplay(t.x-uz*side*(W+.007),t.y+ux*side*(W+.007),ux*side,uz*side,.343,plate,.094,.022,t,true);
        }
      }
      decalAlpha=priorAlpha;
      if(t.stopped&&t.at){
        const frame=carFrame(t.x,t.y,ux,uz),side=t.bodySign||1;
        for(const y of [-L+.10,L-.10])carBox(frame,y-.027,y+.027,side*W-.006,side*W+.006,.301,.313,rgb('#ffcf87'),.7);
      }
      return;
    }
    const lv=TRAM_LIVERY[tramProfile.id==='city-tram'?0:
      ['older-bogie','multi-section-a'].includes(tramProfile.id)?2:1];
    obox(t.x, t.y, ux, uz, L, W, .075, .15, lv.skirt);
    obox(t.x, t.y, ux, uz, L, W, .15, .235, lv.band);
    /* The window band is built out of runs that share one width, so the glass
       is the wall of the coach and the pillars are the wall too: two surfaces
       on the same plane never fight over it. A pane laid a centimetre off the
       body would, because a phone's depth buffer cannot tell them apart. */
    const runs = far ? [[-L, L, lv.body]] : [
      [-L, -L + .06, lv.body], [-L + .06, -L + .30, TRAM_WIN],
      [-L + .30, -L + .34, lv.body], [-L + .34, -L + .48, TRAM_WIN],
      [-L + .48, -L + .52, TRAM_DOOR], [-L + .52, L - .52, TRAM_WIN],
      [L - .52, L - .48, TRAM_DOOR], [L - .48, L - .34, TRAM_WIN],
      [L - .34, L - .30, lv.body], [L - .30, L - .06, TRAM_WIN], [L - .06, L, lv.body]
    ];
    for (const [t0, t1, col] of runs) {
      const mid = (t0 + t1) / 2;
      obox(t.x + ux * mid, t.y + uz * mid, ux, uz, (t1 - t0) / 2, W, .235, .40,
           col === TRAM_WIN && lit ? shade(col, 1.6) : col, col === TRAM_WIN && lit ? .55 : 0);
    }
    obox(t.x, t.y, ux, uz, L, W, .40, H, lv.body);
    /* the windscreen at each end, standing proud of the end wall */
    for (const d of far ? [] : [-1, 1]) {
      const fx = t.x + ux * d * (L + .03), fz = t.y + uz * d * (L + .03);
      const rx = -uz * d, rz = ux * d;
      const hw = W - .03;
      quad([fx - rx * hw, .25, fz - rz * hw], [fx + rx * hw, .25, fz + rz * hw],
           [fx + rx * hw, .40, fz + rz * hw], [fx - rx * hw, .40, fz - rz * hw],
           [ux * d, 0, uz * d], lit ? shade(TRAM_WIN, 1.5) : TRAM_WIN, lit ? .5 : 0);
    }
    obox(t.x, t.y, ux, uz, L, W, H, H + .028, TRAM_ROOF);
    /* the driver's end, the pantograph and the roof boxes */
    obox(t.x, t.y, ux, uz, L - .18, W - .03, H + .028, H + .05, TRAM_GEAR);
    obox(t.x,t.y,ux,uz,.014,.012,H+.028,CONTACT_HEIGHT-.006,TRAM_GEAR);
    obox(t.x,t.y,ux,uz,.012,.10,CONTACT_HEIGHT-.009,CONTACT_HEIGHT,TRAM_GEAR);
    /* headlights */
    for (const o of far ? [] : [-.09, .09]) {
      const hx = t.x + ux * (L + .014) + (-uz) * o, hz = t.y + uz * (L + .014) + ux * o;
      box(hx - .016, hz - .016, hx + .016, hz + .016, .12, .16, rgb('#fff6d8'), false, lit ? 1 : .25);
    }
    /* the number, front and both sides, from the decal atlas */
    const plate = decalCell(t.num),priorAlpha=decalAlpha;decalAlpha=opacity;
    if (plate >= 0) {
      lineFascia(t,carFrame(t.x,t.y,ux,uz),W+.029,.285,.10);
      const fx = t.x + ux * (L + .03), fz = t.y + uz * (L + .03);
      decalQuad(fx, fz, uz, -ux, .105, .048, .335, plate);
      for (const s of [-1, 1]) {
        const sx = t.x + (-uz) * s * (W + .03), sz = t.y + ux * s * (W + .03);
        sideDisplay(sx,sz,ux*s,uz*s,.335,plate,.10,.045,t,true);
      }
    }
    decalAlpha=priorAlpha;
    if (t.stopped && t.at) {
      const frame=carFrame(t.x,t.y,ux,uz),side=t.bodySign||1;
      for(const y of [-L+.50,L-.50])carBox(frame,y-.02,y+.02,side*W-.004,side*W+.004,.24,.39,rgb('#ffcf87'),.5);
    }
  }

  /* the line numbers on the blue sign at each platform, from the atlas:
     drawn on both faces of the plate, so the number reads right from either
     side of the street */
  function stopDecals() {
    const reach = cam.dist * .8 + 10;
    for (const st of stationSites()) {
      const dx = st.x - cam.tx, dz = st.y - cam.tz;
      if (dx * dx + dz * dz > reach * reach) continue;
      const n=st;
      const px=-n.uy*n.side,py=n.ux*n.side;
      if(st.marker){
        const cell=decalCell((st.nums||[])[0]);
        if(cell>=0)for(const sd of [-1,1])decalQuad(st.x+px*sd*.027,st.y+py*sd*.027,n.ux*sd,n.uy*sd,.065,.037,.385,cell);
        continue;
      }
      const nums = (st.nums || []).slice(0, 4);
      for (let i = 0; i < nums.length; i++) {
        const cell = decalCell(nums[i]);
        if (cell < 0) continue;
        const t = -.20 + i * .135;
        for (const sd of [-1, 1]) {
          /* just proud of each face of the plate */
          const o = STOP.in + STOP.w - .085 + sd * .017;
          decalQuad(st.x + n.ux * t + px * o, st.y + n.uy * t + py * o,
                    n.ux * sd, n.uy * sd, .052, .036, .465, cell);
        }
      }
    }
  }

  function visibleTrams() {
    tramQueue.length=0;
    if(!renderer||typeof Trams==='undefined')return [];
    const reach=cam.dist*.95+14;
    // Clipped routes reverse on the boundary itself. Unlike tile indices,
    // vehicle centres can reach GRID while the body is still in view.
    return Trams.list().filter(t=>t.x>=0&&t.y>=0&&t.x<=GRID&&t.y<=GRID).map(t=>({actor:t,kind:'tram',opacity:1,distance:Math.hypot(t.x-cam.tx,t.y-cam.tz)}))
      .filter(q=>q.distance<reach).sort((a,b)=>a.distance-b.distance).slice(0,28);
  }

  /* ---------- traffic lights ----------
     The city has a crossroads wherever a road crosses another; each one gets
     a signal on the corner with two heads, one for each axis, on the same
     clock the people and the cars obey (trafficPhase in render.js). */
  const SIG = {
    pole: rgb('#3f4549'), body: rgb('#262b2f'),
    red: rgb('#e2402f'), amber: rgb('#e8a13c'), green: rgb('#4fae5a'),
    off: rgb('#1d2327'), hood: rgb('#22272b')
  };

  function signalHousing(x,z,nx,nz,y0){
    const depth=.032,half=.027,height=.136;
    obox(x,z,nx,nz,.008,half+.010,y0-.010,y0+height+.010,SIG.pole);
    obox(x+nx*.019,z+nz*.019,nx,nz,depth*.5,half,y0,y0+height,SIG.body);
  }
  function signalLenses(x,z,nx,nz,phase,y0){
    const height=.136,cols=[SIG.red,SIG.amber,SIG.green],lit=[phase.red,phase.amber,phase.green];
    for(let i=0;i<3;i++){
      const y=y0+height-.024-i*.042,px=x+nx*.039,pz=z+nz*.039,r=.016;
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
        tri([px,y,pz],[px-nz*r*Math.cos(a),y+r*Math.sin(a),pz+nx*r*Math.cos(a)],
          [px-nz*r*Math.cos(b),y+r*Math.sin(b),pz+nx*r*Math.cos(b)],[nx,0,nz],lit[i]?cols[i]:shade(cols[i],.22),lit[i]?3.5:0);
      }
      lastSignalLensStats.total+=36;
      if(lit[i]){lastSignalLensStats.lit+=36;lastSignalLensStats.markers+=36;}
    }
  }
  function signalHead(x,z,nx,nz,phase,y0){signalHousing(x,z,nx,nz,y0);signalLenses(x,z,nx,nz,phase,y0);}

  function signals() {
    const g=renderer&&renderer.g;
    lastSignals=0;lastSignalFadeInfo.length=0;lastSignalLensStats.total=0;lastSignalLensStats.lit=0;lastSignalLensStats.markers=0;if(!g||typeof Drivers==='undefined')return;
    const reach=cam.dist*.95+10;
    for(const signal of outerNetwork?Drivers.signals.concat(OuterTransit.signals):Drivers.signals){
      if(Math.hypot(signal.x-cam.tx,signal.y-cam.tz)>reach)continue;
      for(const h of signal.heads){
        const nx=-h.dx,nz=-h.dy,phase=Drivers.phase(signal,h.dx,h.dy,g.vt||0);
        const pose=firstPerson()?SofiaWalk.pose:null;
        const eyeDistance=pose?Math.hypot(h.x-pose.x,h.y-pose.y):Infinity;
        const sortDistance=Math.hypot(h.x-cam.tx,h.y-cam.tz);
        if(pose&&eyeDistance<.60){
          const start=fadeV.length,previous=out;out=fadeV;
          cylinder(h.x,h.y,.014,.40,.014,6,SIG.pole);signalHousing(h.x,h.y,nx,nz,.245);
          out=previous;
          const opacity=.30+.70*clamp((eyeDistance-.10)/.50,0,1)**2*(3-2*clamp((eyeDistance-.10)/.50,0,1));
          for(let i=start+9;i<fadeV.length;i+=10)fadeV[i]=packFadeEmission(fadeV[i],opacity);
          const coverage=Math.floor(opacity*32)/32;
          fadeItems.push({start,n:fadeV.length-start,distance:sortDistance,opacity,depthWrite:signalSelfDepthPrepass?undefined:false,kind:'signal'});
          lastSignalFadeInfo.push({x:h.x,y:h.y,nx,nz,distance:eyeDistance,sortDistance,opacity,shadowCoverage:coverage,start,n:(fadeV.length-start),vertices:(fadeV.length-start)/10});
          signalLenses(h.x,h.y,nx,nz,phase,.245);
        }else{
          cylinder(h.x,h.y,.014,.40,.014,6,SIG.pole);signalHead(h.x,h.y,nx,nz,phase,.245);
        }
        lastSignals++;
      }
    }
  }

  /* ---------- buses ----------
     The board's buses are coaches on the OSM lines, so 3D draws the same
     objects from the same state. There is no bus bake, so the coach is a
     green-banded box with a lit window strip, built in the bus's own frame. */
  const BUS_BODY = rgb('#e9e6dc'), BUS_BAND = rgb('#2f7a4f'), BUS_GLASS = rgb('#22303a'), BUS_TYRE = rgb('#1d1d20');

  function busWheelDistance(b){
    const simulatedBus=typeof b.id==='string'&&b.id.startsWith('sim:');
    return simulatedBus&&Number.isFinite(b.distance)?b.distance:liveWheelDistance(b);
  }

  function busBody(x, z, ux, uz, b, allowImport=false, opacity=1) {
    const start=out.length,ds=decalV.length;
    const dim=VehicleGeometry.size('bus'),L=dim.l,W=dim.w,lit=sun.night>.3;
    const kind=b.kind==='trolleybus'?'trolleybus':'bus';
    const busProfile=SofiaVehicles.transitProfile(kind,b.id??b.num??b.route??b.trip??'');
    const band=rgb(kind==='trolleybus'?'#2474ac':busProfile.id==='suburban-body'?'#deded6':'#ed821a'),body=band;
    const travelled=busWheelDistance(b);
    if(allowImport&&importedActor(kind,busProfile.id,x,z,ux,uz,.038,
      travelled,b.id??String(b.num??b.route??''),b.doorOpen||0,b)){
      const signalStart=out.length,signalDecalStart=decalV.length,F=carFrame(x,z,ux,uz);
      busSignals(F,L,W,.075,b,lit);
      elevateVehicle(signalStart,signalDecalStart,WorldScale.vehicleHeightFactor('bus'),.038);
      if(b.doorOpen>0&&Math.hypot(x-cam.tx,z-cam.tz)<5){
        // The GLB has a dark opaque door recess. Expose a lit threshold
        // and warm stairwell as the two sliding leaves part.
        const h=dim.h*WorldScale.vehicleHeightFactor(kind),open=b.doorOpen;
        const amber=rgb('#ffd28a'),rubber=rgb('#29323b'),floor=rgb('#d5c7a6');
        for(const portal of busProfile.doors){
          const c=portal*L,half=.074*L*open,at=W+.002;
          carGlass(F,c-half,c+half,at,.038+h*.10,.038+h*.70,rubber,.065);
          carGlass(F,c-half,c+half,at+.0006,.038+h*.10,.038+h*.18,floor,.48*open);
          carGlass(F,c-half,c+half,at+.0006,.038+h*.65,.038+h*.68,amber,.95*open);
          for(const d of [-1,1]){
            const u=c+d*half*.74;
            carGlass(F,u-.0013,u+.0013,at+.0008,.038+h*.17,.038+h*.65,amber,.35*open);
          }
          carBox(F,c-half,c+half,at,at+.006*open,.038+h*.09,.038+h*.105,amber,.75*open);
        }
      }
      const cell=opacity>=.98?decalCell(b.num):-1;
      if(cell>=0){
        const header=.038+dim.h*WorldScale.vehicleHeightFactor(kind)*(kind==='trolleybus'?.61:.86);
        lineFascia(b,F,W+.004,header-.022,.049);
        decalQuad(x+ux*(L+.005),z+uz*(L+.005),uz,-ux,W*.52,.019,header,cell);
        for(const side of [-1,1])sideDisplay(x-uz*side*(W+.005),z+ux*side*(W+.005),ux*side,uz*side,header,cell,.046,.017,b);
      }
      return;
    }
    const F=carFrame(x,z,ux,uz);
    if(Math.hypot(x-cam.tx,z-cam.tz)>cam.dist*.45+8){
      obox(x,z,ux,uz,L,W,.04,.11,band);
      obox(x,z,ux,uz,L,W,.11,.16,BUS_GLASS);
      obox(x,z,ux,uz,L,W,.16,.205,body);busSignals(F,L,W,.075,b,lit);elevateVehicle(start,ds,WorldScale.vehicleHeightFactor('bus'),.038);return;
    }
    for(const s of [-1,1])for(const o of [-1,1])tyreMesh(F,s*L*.62,o*W*.90,.077,.039,.018,BUS_TYRE,rgb('#a6adb0'),-travelled/.039);
    obox(x, z, ux, uz, L, W, .045, .085, body);
    obox(x, z, ux, uz, L, W, .085, .108, band);
    /* the glass is the wall, cut into runs that share one width */
    for (const [a,c2,col] of [[-L,-L+.04,body],[-L+.04,-L+.15,BUS_GLASS],[-L+.15,-L+.17,body],[-L+.17,-.015,BUS_GLASS],[-.015,.005,body],[.005,L-.15,BUS_GLASS],[L-.15,L-.13,body],[L-.13,L-.04,BUS_GLASS],[L-.04,L,body]]) {
      const mid = (a + c2) / 2;
      obox(x + ux * mid, z + uz * mid, ux, uz, (c2 - a) / 2, W, .108, .158,
           col === BUS_GLASS && lit ? shade(col, 1.45) : col, col === BUS_GLASS && lit ? .5 : 0);
    }
    const brim=vehicleRing(F,L,W,.158),roof=vehicleRing(F,L*.94,W*.90,.205);
    vehicleSkin(brim,roof,body);vehicleCap(roof,body);
    for (const d of [-1, 1]) {
      const fx = x + ux * d * (L + .005), fz = z + uz * d * (L + .005);
      const rx = -uz * d, rz = ux * d, hw = W - .012;
      quad([fx - rx * hw, .110, fz - rz * hw], [fx + rx * hw, .110, fz + rz * hw],
           [fx + rx * hw, .156, fz + rz * hw], [fx - rx * hw, .156, fz - rz * hw],
           [ux * d, 0, uz * d], lit ? shade(BUS_GLASS, 1.4) : BUS_GLASS, lit ? .5 : 0);
    }
    // Side panels live just outside the shell. Doors face the kerb
    // (positive lateral axis in the east/south road frame).
    if(Math.hypot(x-cam.tx,z-cam.tz)<4){
      const trim=rgb('#202b36'),stripe=kind==='trolleybus'?rgb('#dce5eb'):rgb('#ffe6ba');
      for(const side of [-1,1]){
        const v=side*(W+.002);
        const panel=(a,b,y,h,c,em=0)=>carBox(F,a*L,b*L,v-.001,v+.001,y,h,c,em);
        panel(-.99,.99,.096,.105,stripe);
        panel(-.46,.46,.046,.054,trim);
        for(const u of [-.51,-.26,.26,.51])panel(u-.009,u+.009,.108,.158,trim);
        for(const u of [-.93,-.42,.42,.93])panel(u-.021,u+.021,.06,.067,rgb('#ffad32'),lit?.65:0);
        if(side>0)for(const u of busProfile.doors){
          carBox(F,(u-.098)*L,(u+.098)*L,W+.0035,W+.005,.046,.158,trim);
          for(const d of [-1,1]){
            const m=u+d*(.046+.083*(b.doorOpen||0));
            carBox(F,(m-.036)*L,(m+.036)*L,W+.0055,W+.0065,.063,.149,BUS_GLASS,lit?.35:0);
          }
          carBox(F,(u-.09)*L,(u+.09)*L,W+.0055,W+.0065,.05,.056,stripe);
        }
      }
      carBox(F,-L*.42,L*.23,-W*.62,W*.62,.205,.22,shade(stripe,.8));
      for(let i=0;i<6;i++)carBox(F,L*(-.37+i*.055),L*(-.35+i*.055),-W*.48,W*.48,.22,.222,trim);
    }
    /* Public line number from static GTFS, not the internal route ID. */
    const cell=opacity>=.98?decalCell(b.num):-1;
    if(cell>=0){
      lineFascia(b,F,W+.008,.142,.057);
      decalQuad(x+ux*(L+.009),z+uz*(L+.009),uz,-ux,W*.52,.032,.18,cell);
      for(const side of [-1,1])sideDisplay(x-uz*side*(W+.009),z+ux*side*(W+.009),ux*side,uz*side,.175,cell,.055,.028,b);
    }
    busSignals(F,L,W,.075,b,lit);
    elevateVehicle(start,ds,WorldScale.vehicleHeightFactor('bus'),.038);
    if(kind==='trolleybus'){
      const shift=trolleyContact(b,x,z,ux,uz,.21);
      for(const side of [-1,1]){
        const v=side*CONTACT_SPACING,tip=F.at(-.21+(shift?.forward||0),v-(shift?.lateral||0)),root=F.at(-.08,v*.75);
        limb([root[0],.226,root[1]],[tip[0],CONTACT_HEIGHT,tip[1]],.004,.003,TRAM_GEAR);
      }
    }
  }

  function busSignals(F,L,W,belt,b,lit){
    const front=lit?rgb('#fff0c6'):rgb('#c4d2d7'),tail=b.braking?rgb('#ff2820'):rgb('#9d3436');
    for(const side of [-1,1]){
      const v=side*W*.70;
      carBox(F,L*.91,L*1.0,v-W*.09,v+W*.09,belt-.010,belt+.003,front,lit?1.15:0);
      carBox(F,-L*1.0,-L*.91,v-W*.09,v+W*.09,belt-.010,belt+.003,tail,b.braking?1.8:0);
    }
    if(b.blink>.5&&b.turn){
      const amber=rgb('#ffad32'),v=(b.turn>0?1:-1)*W*.74;
      for(const [a0,a1] of [[L*.91,L*1.0],[-L*1.0,-L*.91]])
        carBox(F,a0,a1,v-W*.08,v+W*.08,belt-.010,belt+.003,amber,1.65);
    }
  }

  /* the graph fleet the board drives: both views read the same objects */
  function trafficVisible(x,z){return Math.hypot(x-cam.tx,z-cam.tz)<cam.dist*1.25+15;}
  const previousTrafficDetail=new Set();
  function graphTraffic() {
    lastTraffic={sprites:0,sheets:0,destinationSides:0,coaches:0,meshes:0,buses:0,fadeVertices:0,imported:0,importedTriangles:0,importedByKind:{},importCandidates:0};
    const road=[],rail=visibleTrams();
    if(outerNetwork)for(const a of OuterTransit.cars){
      if(trafficVisible(a.x,a.y))road.push({actor:a,p:a,opacity:1,kind:a.kind,distance:Math.hypot(a.x-cam.tx,a.y-cam.tz)});
    }
    if(outerNetwork)for(const a of OuterTransit.fleet){
      if(!trafficVisible(a.x,a.y))continue;
      const target=a.kind==='tram'?rail:road;
      target.push({actor:a,p:a,opacity:1,kind:a.kind,distance:Math.hypot(a.x-cam.tx,a.y-cam.tz)});
    }
    if(typeof Drivers!=='undefined'){
      for(const c of Drivers.fleet){
        const p=Drivers.place(c);if(!trafficVisible(p.x,p.y))continue;
        if(p.underground){
          const reach=VehicleGeometry.size(c.kind).l+.02;
          const atEntry=c.s<reach&&c.prev&&!StreetGeometry.underground(c.prev.road);
          const atExit=c.e.len-c.s<reach&&c.next&&!StreetGeometry.underground(c.next.road);
          if(!atEntry&&!atExit)continue;
        }
        const opacity=Drivers.carOpacity(c);
        if(opacity>0)road.push({actor:c,p,opacity,kind:c.kind||'sedan',distance:Math.hypot(p.x-cam.tx,p.y-cam.tz)});
      }
      for(const b of Drivers.visibleBuses){
        const p=Drivers.placeBus(b);if(p.portalDepth>=.36||!trafficVisible(p.x,p.y))continue;
        const opacity=Drivers.busOpacity(b);if(opacity>0)road.push({actor:b,p,opacity,kind:b.kind==='trolleybus'?'trolleybus':'bus',distance:Math.hypot(p.x-cam.tx,p.y-cam.tz)});
      }
    }
    const ridden=firstPerson()&&SofiaWalk.ride;
    if(ridden){
      const list=ridden.kind==='tram'?rail:road;
      const i=list.findIndex(q=>q.actor.id===ridden.id);
      if(i>=0)list.splice(i,1);
    }
    const selected=SofiaVehicles.selectImports([...road,...rail],cam.dist,firstPerson(),previousTrafficDetail);
    // Request selected models in camera-priority order. Draw order puts
    // cars before coaches and can consume both asynchronous loader slots.
    for(const {actor,kind} of selected){
      if(kind==='taxi'||kind==='police'||(firstPerson()&&(kind==='sedan'||kind==='hatch')))continue;
      const transit=kind==='bus'||kind==='trolleybus'||kind==='tram';
      const profile=transit?SofiaVehicles.transitProfile(kind,actor.id??actor.num??actor.route??''):
        SofiaVehicles.variant(kind,actor.variant);
      SofiaActorAssets.registry.vehicle(kind,profile.id);
    }
    previousTrafficDetail.clear();
    for(const q of selected)if(q.actor.id!=null)previousTrafficDetail.add(q.actor.id);
    lastTraffic.importCandidates=selected.size;
    for(const q of road){
      const {actor:a,p,kind}=q;
      const faded=q.opacity<.999,target=faded?fadeV:dynV,start=target.length;
      out=target;
      const decals=decalV.length;
      let depth=p.portalDepth;
      if(kind==='bus'||kind==='trolleybus'){
        busBody(p.x,p.y,p.ux??Math.cos(p.ang),p.uy??Math.sin(p.ang),a,selected.has(q),q.opacity);lastTraffic.buses++;
      }else{
        carBody(p.x,p.y,Math.cos(p.ang),Math.sin(p.ang),kind,a.col,a,selected.has(q));lastTraffic.meshes++;
        // Let the ground occlude the car progressively under the portal.
        // Match the incoming and outgoing pose at the shared edge endpoint.
        const reach=VehicleGeometry.size(kind).l+.02;
        const entry=a.e&&(p.underground?a.s<reach&&a.prev&&!StreetGeometry.underground(a.prev.road):
          a.e.len-a.s<reach&&StreetGeometry.underground(a.next?.road));
        const exit=a.e&&(p.underground?a.e.len-a.s<reach&&a.next&&!StreetGeometry.underground(a.next.road):
          a.s<reach&&StreetGeometry.underground(a.prev?.road));
        if(entry||exit)depth=entry?(p.underground?a.s:a.s-a.e.len):(p.underground?a.e.len-a.s:-a.s);
      }
      if(!faded&&depth==null&&!p.underground&&q.distance<12)
        contactShade(p.x,p.y,p.ux??Math.cos(p.ang),p.uy??Math.sin(p.ang),kind);
      if(depth!=null){
        const reach=VehicleGeometry.size(kind).l+.02;
        const drop=.55*Math.max(0,Math.min(1,.5+.5*depth/reach));
        for(let i=start+1;i<target.length;i+=10)target[i]-=drop;
        for(let i=decals+1;i<decalV.length;i+=5)decalV[i]-=drop;
      }
      if(faded&&target.length>start){
        lastTraffic.fadeVertices+=(target.length-start)/10;
        for(let i=start+9;i<target.length;i+=10)target[i]=packFadeEmission(target[i],q.opacity);
        fadeItems.push({start,n:target.length-start,distance:q.distance,opacity:q.opacity,kind:q.kind});
      }
      out=dynV;
    }
    const near=cam.dist*.40+3;
    for(const q of rail){
      const faded=q.opacity<.999,target=faded?fadeV:dynV,start=target.length;out=target;
      tramCar(q.actor,q.distance>near,selected.has(q));lastTraffic.coaches++;
      if(faded&&target.length>start){
        lastTraffic.fadeVertices+=(target.length-start)/10;
        for(let i=start+9;i<target.length;i+=10)target[i]=packFadeEmission(target[i],q.opacity);
        fadeItems.push({start,n:target.length-start,distance:q.distance,opacity:q.opacity,kind:'tram'});
      }
      out=dynV;
    }
    if(renderer&&typeof Trams!=='undefined')stopDecals();
  }

  function streetSigns(){
    const g=renderer&&renderer.g;if(!g||cam.dist>50&&!firstPerson())return;
    const eye=firstPerson()?SofiaWalk.pose:{x:cam.tx,y:cam.tz};
    const reach=firstPerson()?16:Math.min(20,cam.dist*.6+3);
    const visible=StreetGeometry.signSites().filter(s=>Math.hypot(s.x-eye.x,s.y-eye.y)<reach)
      .sort((a,b)=>Math.hypot(a.x-eye.x,a.y-eye.y)-Math.hypot(b.x-eye.x,b.y-eye.y)).slice(0,48);
    const pole=rgb('#65727a'),blue=rgb('#174f75');
    for(const s of visible){
      const cell=decalCell('street:'+s.name);if(cell<0)continue;
      const ix=Math.floor(s.x),iy=Math.floor(s.y);
      if(g.occ[g.idx(ix,iy)])continue;
      const hh=SofiaAssets.streetScale.streetSignHalfHeight,y=SofiaAssets.streetScale.streetSignY;
      cylinder(s.x,s.y,.015,y+.015,.013,8,pole);
      obox(s.x,s.y,s.dx,s.dy,s.hw,.014,y-hh,y+hh,blue);
      for(const side of [-1,1])decalQuad(s.x-s.dy*side*.021,s.y+s.dx*side*.021,s.dx*side,s.dy*side,s.hw,hh,y,cell,2);
    }
  }

  function parkingMarks(){
    const color=rgb('#e3dbc6'),y=.037;
    for(const bay of Drivers.parkingBays){
      if(Math.hypot(bay.x-cam.tx,bay.y-cam.tz)>cam.dist+5)continue;
      for(const [a,b] of bay.marks){
        const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const x=-(b[1]-a[1])*.007/len,z=(b[0]-a[0])*.007/len;
        quad([a[0]-x,y,a[1]-z],[a[0]+x,y,a[1]+z],[b[0]+x,y,b[1]+z],[b[0]-x,y,b[1]-z],[0,1,0],color,-.2);
      }
    }
  }

  function indoor(){return firstPerson()&&SofiaWalk.room?.age>=.42;}
  function entranceMotion(){
    const doors=new Map(),people=new Map();
    function opening(e,v){doors.set(e.b,{e,v:Math.max(v,doors.get(e.b)?.v||0)});}
    for(const guest of renderer.peds){
      const trip=guest.doorTrip;
      if(!trip||guest.state!=='inside'||guest.gone||guest.dest!==trip.e.b)continue;
      const {e,x,y,duration}=trip,elapsed=game.vt-trip.start;
      if(elapsed<0||elapsed>duration+.38||!game.buildings.includes(e.b)||Math.hypot(x-guest.x,y-guest.y)>.35)continue;
      const length=Math.hypot(e.x-x,e.y-y);
      const touch=clamp(1-.12/length,0,.94),walk=duration-.32;
      const atHandle=walk*touch;
      const progress=clamp((elapsed-clamp(elapsed-atHandle,0,.32))/walk,0,1);
      const distance=length*progress;
      if(elapsed>=atHandle)opening(e,Math.min(1,(elapsed-atHandle)/.32,(duration+.38-elapsed)/.38));
      if(progress<1){
        const ph=WorldScale.pedestrianWalkPhase(distance,guest.hgt||1);
        people.set(guest,{...guest,state:'walk',x:lerp(x,e.x,progress),y:lerp(y,e.y,progress),
          fx:-e.ux,fy:-e.uy,ph:guest.ph+ph,
          coatPhase:(guest.coatPhase??guest.ph)+WorldScale.pedestrianWalkPhase(distance,guest.hgt||1,true),
          gait:clamp((Math.abs(elapsed-atHandle-.16)-.10)*8,0,1),
          reach:Math.max(0,1-Math.abs(elapsed-atHandle-.08)/.25),doorOpacity:Math.min(1,(1-progress)*5)});
      }
    }
    const room=firstPerson()&&SofiaWalk.room;
    if(room)opening(room.entry,Math.min(1,room.age/.36));
    for(const {e,v} of doors.values()){
      const {x,y,ux,uy}=e,a=v*v*(3-2*v)*1.48;
      const dx=uy*Math.cos(a)-ux*Math.sin(a),dz=-ux*Math.cos(a)-uy*Math.sin(a);
      const hx=x+.075*uy,hy=y-.075*ux;
      obox(x,y,uy,-ux,.076,.003,.025,.298,rgb('#241c19'));
      obox(x+.005*ux,y+.005*uy,uy,-ux,.064,.002,.033,.279,rgb('#704a2b'),.22);
      const leaf=(t,w,b,h,c,offset=0)=>obox(hx-t*dx-offset*dz,hy-t*dz+offset*dx,dx,dz,w,.005,b,h,rgb(c));
      leaf(.075,.075,.028,.298,'#49362d');
      leaf(.075,.061,.118,.282,'#294356',.006);
      leaf(.132,.006,.132,.178,'#d7ad64',.014);
    }
    return people;
  }

  // A local passenger compartment overlays the already rendered street. Window
  // openings are real gaps, so turns, lighting and passing vehicles remain live.
  const cabinVertices=[],cabinSkins=[];
  // Circular cross sections for grab loops, rail joints and seat handles.
  function cabinBar(a,b,r,c,segments=8){
    const u=b[0]-a[0],v=b[1]-a[1],t=b[2]-a[2],len=Math.hypot(u,v,t);
    if(len<.00001)return;
    const axis=Math.hypot(u,v),p=axis?[-v/axis,u/axis,0]:[1,0,0];
    const q=[-t*p[1]/len,t*p[0]/len,(u*p[1]-v*p[0])/len];
    const colour=rgb(c);
    function sample(i){
      const theta=2*Math.PI*i/segments;
      const n=p.map((x,k)=>x*Math.cos(theta)+q[k]*Math.sin(theta));
      const offset=h=>h.map((x,k)=>x+r*n[k]);
      return [offset(a),offset(b),n];
    }
    let prev=sample(0);
    for(let i=1;i<=segments;i++){
      const next=sample(i);
      const tone=shade(colour,.88+.15*prev[2][1]+.06*prev[2][0]);
      triN(prev[0],prev[2],next[0],next[2],next[1],next[2],tone);
      triN(prev[0],prev[2],next[1],next[2],prev[1],prev[2],tone);
      prev=next;
    }
  }
  const cabinPassengers=[0,.31,.52,.73,.11,.44].map(seed=>Object.freeze({seed}));
  function rideCabin(r,shell){
    const tram=r.kind==='tram',vintage=tram&&['older-bogie','city-tram','multi-section-a'].includes(SofiaVehicles.transitProfile('tram',r.id).id);
    const length=tram?.97:.72,w=.204,ceiling=.353;
    const steel='#777f83',rubber='#20262b',cream=vintage?'#e1c995':'#d6dcda';
    const rail=vintage?'#9a8159':'#ffb817',seat=vintage?'#903f2e':tram?'#32699c':'#194a7c';
    const block=(x,z,a,b,y,h,c,em=0)=>box(x-a/2,z-b/2,x+a/2,z+b/2,y,y+h,rgb(c),false,em);
    const under=(x,z,a,b,y,c,em=0)=>quad([x-a/2,y,z-b/2],[x+a/2,y,z-b/2],[x+a/2,y,z+b/2],[x-a/2,y,z+b/2],[0,-1,0],rgb(c),em);
    if(shell){
      block(0,0,w*2,length*2,-.01,.01,vintage?'#514c47':'#434951');
      for(const side of [-1,1]){
        block(side*.126,0,.116,2*length,0,.0007,vintage?'#574931':'#353c44');
        block(side*.066,0,.003,2*length,.0001,.001,rail);
        block(side*.063,0,.001,2*length,.0001,.001,steel);
      }
      for(let z=-length+.126;z<length;z+=.347){
        block(0,z,.124,.002,.0001,.0006,rubber);
        for(const x of [-.051,.051])block(x,z,.002,.002,.0007,.0004,steel);
      }
      for(let i=0;i<96;i++){
        const x=.056*Math.sin(i*5.79),z=length*Math.cos(i*31.21);
        block(x,z,.0014,.002,0,.00025,i%2?'#606871':'#31343b');
      }
      under(0,0,w*2,length*2,ceiling,cream);
      for(let i=0,n=tram?6:5;i<n;i++){
        const span=2*length/n,z=-length+(i+.5)*span;
        under(0,z,.123,span-.005,.35,vintage?'#beaf8e':'#c4c9c7');
        under(0,z,.119,span-.01,.349,cream);
        for(const s of [-1,1]){
          under(s*.143,z,.057,span-.012,.348,'#9b9f9e');
          under(s*.143,z,.053,span-.016,.347,cream);
          for(let k=0;k<6;k++)under(s*(.126+k*.006),z,.0024,span*.7,.346,steel);
          under(s*.088,z,.032,span-.004,.346,steel);
          under(s*.088,z,.026,span-.01,.345,rubber);
          under(s*.088,z,.023,span-.015,.343,vintage?'#ffcd8b':'#f6ffff',.74);
        }
      }
      for(const s of [-1,1]){
        const x=w*s;
        block(x,0,.022,length*2,.286,.07,cream);
        block(x,0,.031,length*2,.28,.009,rubber);
        for(const [a,b] of s>0?[[-length,-.27],[-.05,length]]:[[-length,length]]){
          block(x,(a+b)/2,.023,b-a,0,.127,cream);
          block(x,(a+b)/2,.033,b-a,.123,.009,rubber);
          block(x,(a+b)/2,.031,b-a,.132,.003,steel);
        }
        for(const z of [-.61,-.275,-.047,.33,.655]){
          block(x,z,.034,.022,.126,.157,rubber);
          block(x-s*.015,z,.009,.012,.128,.152,steel);
        }
        // A rubber gasket and a sliding top pane, with a latch in each bay.
        for(const [a,b] of [[-.61,-.275],[-.275,-.047],[-.047,.33],[.33,.655]]){
          if(s>0&&a===-.275)continue;
          const z=(a+b)*.5;
          block(x-s*.015,z,.007,b-a,.246,.005,rubber);
          block(x-s*.02,z,.004,b-a,.248,.002,steel);
          block(x-s*.021,z,.01,.036,.25,.006,rubber);
          block(x-s*.024,z,.008,.022,.255,.004,steel);
          block(x-s*.019,z,.007,b-a-.021,.113,.008,steel);
          block(x-s*.021,z,.004,b-a-.021,.019,.018,rubber);
        }
        const rx=s*.057;
        for(const [a,b] of [[-length,-.27],[.026,length]]){
          cabinBar([rx,.31,a],[rx,.31,b],.0038,rail);
        }
        cylinder(rx,.026,.306,.351,.004,9,rgb(rail));
        for(let z=-length+.11;z<length;z+=.151){
          // Keep the doorway and suspended information panel clear.
          if(z>-.305&&z<.22)continue;
          cylinder(rx,z,.31,.351,.0036,8,rgb(steel));
          block(rx,z,.013,.014,.301,.016,rubber);
          block(rx,z,.008,.004,.279,.023,rubber);
          for(let i=0;i<16;i++){
            const loop=j=>{
              const a=j*Math.PI/8;
              return [rx+Math.cos(a)*(.015-.004*Math.sin(a)),.262+.018*Math.sin(a),z];
            };
            cabinBar(loop(i),loop(i+1),.0025,rail,6);
          }
        }
        block(0,s*length,w*2,.022,0,.128,cream);
        block(0,s*length,w*2,.022,.273,.08,cream);
        block(0,s*length,.016,.026,.128,.145,rubber);
        for(const z of [-.54,.32,.61]){
          cylinder(.072*s,z,0,.35,.0035,9,rgb(rail));
          cylinder(.072*s,z,0,.013,.007,10,rgb(rubber));
          cabinBar([rx,.31,z],[s*.072,.31,z],.005,steel);
          for(const y of [.013,.28])cylinder(.072*s,z,y,y+.009,.005,9,rgb(steel));
        }
      }
      // The operator's partition has a low equipment locker and an open
      // glazed upper section. Keep the windshield clear for the street view.
      const cab=-length+.081;
      block(0,cab,.396,.012,.003,.117,vintage?'#704832':'#46545c');
      block(0,cab,.395,.016,.119,.01,rubber);
      block(0,cab,.397,.018,.254,.045,steel);
      for(const x of [-.176,-.04,.057,.176]){
        block(x,cab,.007,.014,.116,.147,rubber);
        block(x,cab+.006,.003,.005,.117,.143,steel);
      }
      block(.01,cab+.01,.095,.005,.008,.102,cream);
      block(.033,cab+.017,.032,.009,.092,.004,steel);
      for(let i=0;i<8;i++)block(.01,cab+.015,.067,.002,.023+i*.007,.003,rubber);
      block(-.104,cab-.024,.122,.042,.127,.014,rubber);
      for(let i=0;i<4;i++)block(-.144+i*.026,cab-.024,.019,.016,.141,.009,i%2?steel:rubber);
      for(const x of [-.135,.121]){
        block(x,cab+.011,.061,.008,.261,.029,rubber);
        for(let j=0;j<4;j++)block(x,cab+.016,.046,.004,.264+j*.006,.002,steel);
      }
      block(.172,-.16,.05,.22,.278,.047,cream);
      block(.145,-.16,.006,.217,.28,.022,rubber);
      block(.157,-.16,.09,.221,0,.004,'#7b8282');
      for(let i=0;i<14;i++)
        block(.18,-.26+i*.015,.022,.006,.004,.001,rubber);
      for(const z of [-.271,-.049]){
        cylinder(.147,z,.012,.281,.0035,10,rgb(rail));
        block(.154,z,.018,.012,.087,.038,rubber);
        block(.144,z,.005,.009,.094,.023,'#e45831',.09);
      }
      for(let i=0;i<5;i++)block(.137+i*.013,-.16,.004,.22,.004,.001,rail);
      // Suspended passenger panel, isolated from the swing of the door leaves.
      block(-.02,-.258,.298,.024,.27,.079,rubber);
      for(const x of [-.128,.097])block(x,-.258,.018,.014,.349,.004,steel);
      block(-.02,-.245,.294,.004,.271,.077,steel);
      block(-.02,-.243,.29,.002,.272,.075,'#0a1e2b');
      // Relocate the reader onto the door-side post, off the sight line to the aisle.
      const vx=.168,vz=.015;
      cylinder(vx,vz,0,.346,.0047,12,rgb(rail));
      cylinder(vx,vz,.001,.015,.007,12,rgb(steel));
      block(vx,vz,.044,.024,.121,.078,'#14689b');
      block(vx,vz+.012,.042,.007,.123,.074,rubber);
      block(vx,vz+.016,.033,.002,.164,.025,'#8de1dd',.14);
      block(vx,vz+.016,.036,.003,.126,.034,'#142d40');
      for(let i=0;i<24;i++){
        const point=j=>[vx+.013*Math.cos(j*Math.PI/12),.143+.013*Math.sin(j*Math.PI/12),vz+.018];
        cabinBar(point(i),point(i+1),.00062,'#d7f3ff',5);
      }
      for(let k=0;k<3;k++)for(let j=0;j<7;j++){
        const point=i=>{
          const angle=(i/7-.5)*1.32;
          return [vx-.008+(.006+k*.0034)*Math.cos(angle),.143+(.006+k*.0034)*Math.sin(angle),vz+.018];
        };
        cabinBar(point(j),point(j+1),.0007,'#ebfafe',5);
      }
      for(let j=0;j<3;j++)block(vx,vz+.018,.025-.005*j,.001,.181-.005*j,.0015,'#114764');
      block(vx,vz+.016,.015,.003,.192,.002,'#64f48c',.38);
      for(const side of [-1,1])block(vx+side*.019,vz+.012,.003,.006,.132,.051,steel);
      for(const side of [-1,1]){
        for(let z=-length+.14;z<length-.04;z+=.19){
          if(side>0&&z>-.344&&z<.38||side<0&&z>-.12&&z<.34)continue;
          cabinSeat(side*.138,z);
        }
      }
      cabinSeat(.138,.285);
      cabinSeat(-.138,.022,true);
      // Reserved seating has a contrasting inset and a wheelchair pictogram.
      block(-.192,-.169,.006,.007,.127,.121,steel);
      block(-.185,-.169,.007,.062,.157,.062,'#205d9a');
      const badge=(a,b)=>cabinBar([-.18,...a],[-.18,...b],.0017,'#f3f5e9',7);
      for(let i=0;i<14;i++){
        const point=j=>[.18+.012*Math.sin(j*Math.PI/7),-.174+.012*Math.cos(j*Math.PI/7)];
        badge(point(i),point(i+1));
      }
      badge([.203,-.175],[.184,-.172]);badge([.184,-.172],[.184,-.157]);
      badge([.184,-.157],[.172,-.152]);badge([.172,-.152],[.172,-.147]);
      sphere(-.18,.207,-.175,.004,rgb('#f3f5e9'),8,5);
      function cabinSeat(x,z,reverse=false){
        const d=reverse?-1:1,side=Math.sign(x),fabric=reverse?(vintage?'#a4562d':'#297273'):seat;
        const g=SofiaActorAssets.cabinSeatGeometry;
        // Seat and passenger share one cabin-local envelope. A wall-side
        // cantilever leaves the entire shoe area open at floor height.
        const part=(f0,f1,width,y,h,c)=>block(x,z-d*(f0+f1)/2,width,f1-f0,y,h,c);
        block(x+side*.022,z+d*.016,.035,.028,.004,g.bottom-.004,rubber);
        block(x+side*.022,z+d*.016,.043,.033,.001,.005,steel);
        part(g.rear,g.front,g.halfWidth*2,g.bottom,.015,cream);
        part(g.rear+.002,g.front-.001,.080,g.top-.009,.009,fabric);
        cabinBar([x-.039,g.top-.010,z-d*(g.front-.003)],
          [x+.039,g.top-.010,z-d*(g.front-.003)],.0025,cream);
        // Separate backrest: no concave side triangles across the lap.
        part(-.043,-.026,.086,g.top-.008,g.backTop-g.top+.008,cream);
        part(-.026,g.backFront,.077,g.top,.070,fabric);
        for(const k of [-1,1]){
          block(x+k*.040,z+d*.033,.003,.012,g.top,.068,rubber);
          cylinder(x+k*.029,z+d*.033,g.backTop,g.backTop+.018,.003,8,rgb(rail));
        }
        cabinBar([x-.029,g.backTop+.018,z+d*.033],
          [x+.029,g.backTop+.018,z+d*.033],.003,rail);
        // Decorative piping stays on the rear surface, clear of the body.
        const highlight=vintage?'#cb754f':tram?'#68a7cc':'#6b98b7';
        for(let j=0;j<7;j++){
          const dx=x+(j-3)*.009;
          block(dx,z+d*.043,.003,.0015,g.top+.016,.043,highlight);
        }
      }
      return;
    }
    for(const s of [-1,1]){
      const z=-.16+s*(.054+.102*r.opening);
      block(.19,z,.015,.107,0,.12,rubber);
      block(.181,z,.006,.088,.012,.08,vintage?'#bca17d':'#89999c');
      for(const k of [-1,1])block(.178,z+k*.037,.002,.003,.022,.054,steel);
      block(.19,z,.015,.107,.253,.03,rubber);
      for(const k of [-1,1])block(.19,z+k*.05,.015,.008,.12,.134,rubber);
      cabinBar([.174,.132,z-.043],[.174,.132,z+.043],.0032,rail);
      cabinBar([.174,.132,z-.043],[.174,.221,z-.043],.0032,rail);
      for(const k of [-1,1])block(.18,z+k*.043,.013,.008,.127,.009,steel);
      block(.18,z,.006,.097,.097,.008,rail);
      block(.182,z,.003,.097,.235,.005,'#d6a049');
      block(.183,z,.004,.093,.259,.006,r.stop?'#60e39d':'#d74332',.18);
    }
    block(.139,-.16,.009,.15,.284,.01,r.stop?'#5ad897':'#c36e41',.18);
    block(-.02,-.248,.242,.012,.266,.004,r.requested?'#fa4c28':r.stop?'#70c28f':'#384955',r.requested ? .42 : r.stop ? .16 : 0);
    // Local occupants are presentation details, separate from commuters in
    // the city simulation. Keep each person's seat and appearance stable.
    const seats=[[-.138,.14-length+.38],[-.138,.14-length+.19],[.138,.14-length],[-.138,.022],
      [.138,.14-length+.19],[-.138,.14-length]];
    // Keep the clothes worn at boarding even if the weather changes outside.
    for(let i=0;i<seats.length;i++){
      const passenger=cabinPassengers[i],seed=passenger.seed;
      const season=rideShell?.outfits[i]||dressFor(passenger).season;
      const model=SofiaActorAssets.person(seed,season,i===3||i===0);
      if(!model?.skinned)continue;
      let [x,z]=seats[i],yaw=i===3?0:Math.PI,stand=0,dist=0,aisle=0;
      if(i<2&&i<r.visits){
        if(i+1<r.visits||!r.stop||r.stationAge>2.65)continue;
        const t=r.stationAge;
        const smooth=u=>{const f=clamp(u,0,1);return f*f*(3-2*f);};
        // Stand, sidestep fully into the aisle, then turn towards the open
        // door. A straight diagonal here used to cut through the row ahead.
        stand=smooth(t/.48);
        const first=clamp((t-.42)/.55,0,1),middle=clamp((t-.97)/.81,0,1);
        const last=clamp((t-1.78)/.87,0,1),dz=-.16-z;
        dist=-x*first+Math.abs(dz)*middle+.29*last;
        aisle=first;x*=1-first;x+=.29*last;z+=dz*middle;
        yaw=lerp(Math.PI,Math.PI/2,smooth((t-.48)/.35));
        const heading=Math.atan2(.035,dz);
        yaw=lerp(yaw,heading,smooth((t-.83)/.26));
        yaw=lerp(yaw,Math.PI/2,smooth((t-1.61)/.3));
      }
      const gait=clamp(dist/.048,0,1),step=WorldScale.pedestrianWalkPhase(dist,1);
      const fitted=SofiaActorAssets.cabinPassenger(model,game.vt+i*7,SofiaPedRig.frames(step),gait,stand,seed,step);
      if(!fitted)continue;
      const {palette:pose,scale,y,forward}=fitted;
      // The passenger moves forward off the seat before turning into the
      // aisle. Do not rotate the seat-fit offset with the moving body.
      z+=(i===3?1:-1)*forward*(1-aisle);
      // Reuse static vertex buffers. Only the bone palette changes each frame.
      const buffers=pedSkinProg&&pedGpuCache?.acquire([model.rest,model.joints.data,model.weights.data]);
      if(buffers)cabinSkins.push({buffers,n:model.count,jointType:model.joints.data instanceof Uint8Array?gl.UNSIGNED_BYTE:gl.UNSIGNED_SHORT,
        palette:pose,scale,origin:[x,y,z],yaw:[Math.cos(yaw),Math.sin(yaw)]});
      else emitFace(SofiaActorAssets.skinWithPalette(model,pose),x,y,z,scale,yaw);
      emitFace(SofiaActorAssets.faceFrame(model,pose,game.vt+i),x,y,z,scale,yaw);
    }
  }

  // Reuse the decal program and its scratch buffer. Canvas rasterisation is
  // needed only when a label changes. The display is depth-tested in cabin space.
  let ridePanel=null,rideShell=null;
  function clearRidePanel(){
    if(ridePanel&&gl&&!gl.isContextLost())gl.deleteTexture(ridePanel.texture);
    if(rideShell&&gl&&!gl.isContextLost())gl.deleteBuffer(rideShell.buffer);
    ridePanel=rideShell=null;
  }
  function drawRidePanel(r,matrix){
    if(!decalProg)return;
    const bg=LANG==='bg',next=bg?r.nextStop:r.nextStopEn||r.nextStop;
    const title=bg?'СЛЕДВАЩА СПИРКА':'NEXT STOP';
    const alt=bg?r.nextStopEn:r.nextStop;
    const name=next||(bg?'Няма данни':'Unavailable');
    const status=r.requested?T('ride_requested'):r.stop?(r.currentStop||(bg?'На спирка':'At stop')):'';
    const key=JSON.stringify([r.kind,r.num,title,name,alt,status,r.requested]);
    if(!ridePanel){
      const canvas=document.createElement('canvas');
      canvas.width=1024;canvas.height=256;
      const ctx=canvas.getContext('2d');
      if(!ctx)return;
      const texture=gl.createTexture();
      if(!texture)return;
      ridePanel={texture,ctx,key:null,vertices:new Float32Array([
        -.16,.274,-.241,0,1, .12,.274,-.241,1,1, .12,.344,-.241,1,0,
        -.16,.274,-.241,0,1, .12,.344,-.241,1,0,-.16,.344,-.241,0,0
      ])};
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    }
    const {ctx,texture,vertices}=ridePanel;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    if(ridePanel.key!==key){
      ctx.fillStyle='#061725';ctx.fillRect(0,0,1024,256);
      ctx.fillStyle=r.kind==='tram'?'#f29a32':'#29bdd0';ctx.fillRect(0,0,200,256);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#071327';
      ctx.font='bold 114px sans-serif';ctx.fillText(r.num||'–',100,132,174);
      ctx.textAlign='left';ctx.fillStyle='#8de9ec';
      ctx.font='bold 44px sans-serif';ctx.fillText(title,227,49,status?418:765);
      if(status){
        ctx.fillStyle=r.requested?'#c73d26':'#1f755a';ctx.fillRect(665,15,344,61);
        ctx.fillStyle='#fff';ctx.font='bold 36px sans-serif';ctx.fillText(status,677,49,317);
      }
      ctx.fillStyle='#fff9ea';ctx.font='bold 76px sans-serif';
      if(name.includes(' ')&&ctx.measureText(name).width>1090){
        const words=name.split(' ');
        let best=1;
        for(let i=2;i<words.length;i++){
          const length=words.slice(0,i).join(' ').length;
          if(Math.abs(length-name.length*.5)<Math.abs(words.slice(0,best).join(' ').length-name.length*.5))best=i;
        }
        ctx.font='bold 66px sans-serif';
        ctx.fillText(words.slice(0,best).join(' '),227,124,765);
        ctx.fillText(words.slice(best).join(' '),227,202,765);
      }else{
        ctx.fillText(name,227,alt?133:152,765);
        if(alt&&alt!==name){
          ctx.fillStyle='#bfd7df';ctx.font='bold 50px sans-serif';ctx.fillText(alt,227,212,765);
        }
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ctx.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);ridePanel.key=key;
      ridePanel.info={name,title,status,route:r.num,uploads:(ridePanel.info?.uploads||0)+1};
    }
    gl.useProgram(decalProg);
    gl.uniformMatrix4fv(decalLoc.mvp,false,matrix);
    gl.uniform1f(decalLoc.night,0);gl.uniform1f(decalLoc.alpha,1);
    gl.uniform1i(decalLoc.tex,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,decalBuf);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(decalLoc.pos);gl.vertexAttribPointer(decalLoc.pos,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(decalLoc.uv);gl.vertexAttribPointer(decalLoc.uv,2,gl.FLOAT,false,20,12);
    gl.drawArrays(gl.TRIANGLES,0,6);drawCalls++;
    gl.disableVertexAttribArray(decalLoc.uv);
  }
  function drawRideCabin(setUniforms){
    cabinSkins.length=0;
    const r=firstPerson()&&SofiaWalk.ride;
    if(!r){clearRidePanel();return;}
    const p=SofiaWalk.pose,a=p.heading-r.base,cp=Math.cos(p.pitch);
    const eye=[.135,.181,.274],view=lookAt(eye,[eye[0]+Math.sin(a)*cp,eye[1]-Math.sin(p.pitch),eye[2]-Math.cos(a)*cp],[0,1,0]);
    const old=out;out=cabinVertices;out.length=0;
    try{
      // One immutable GPU shell per trip. Leave only doors, status lights,
      // passenger faces and the CPU skin fallback in the dynamic upload.
      if(rideShell&&rideShell.id!==r.id)clearRidePanel();
      if(!rideShell){
        rideCabin(r,true);
        const buffer=gl.createBuffer();
        if(buffer){
          gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(out),gl.STATIC_DRAW);
          rideShell={buffer,id:r.id,count:out.length,outfits:cabinPassengers.map(p=>dressFor(p).season)};
          out.length=0;
        }
      }
      rideCabin(r,false);
    }finally{out=old;}
    const matrix=mul(perspective(cameraFov(),canvas.width/canvas.height,.008,3),view);
    function lighting(l){
      setUniforms(l);
      gl.uniformMatrix4fv(l.mvp,false,matrix);
      gl.uniform3fv(l.eye,eye);
      gl.uniform3f(l.sky,.81,.82,.85);gl.uniform3f(l.ground,.44,.42,.41);
      gl.uniform3f(l.sunCol,.24,.21,.17);gl.uniform3f(l.sun,-.4,.8,.44);
      gl.uniform1f(l.actor,3);gl.uniform1f(l.bump,0);gl.uniform1f(l.night,0);
      gl.uniform1f(l.snow,0);gl.uniform1f(l.snowfall,0);gl.uniform1f(l.wet,0);
    }
    gl.useProgram(prog);lighting(loc);
    // Reuse the dynamic buffer after its last exterior draw. Preserve the
    // world colour through the glazing and give the cabin its own depth.
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);
    if(rideShell)bind(rideShell.buffer,rideShell.count);
    gl.bindBuffer(gl.ARRAY_BUFFER,dbuf);
    if(dynArr.length<cabinVertices.length)dynArr=new Float32Array(cabinVertices.length*2);
    dynArr.set(cabinVertices);
    gl.bufferData(gl.ARRAY_BUFFER,dynArr.subarray(0,cabinVertices.length),gl.DYNAMIC_DRAW);
    bind(dbuf,cabinVertices.length);
    for(const person of cabinSkins)drawGpuSkins(lighting,person);
    drawRidePanel(r,matrix);
    cabinSkins.length=0;
  }

  // Only keep the current shop's display furniture resident.
  let shopDisplay=null;
  function shopCounter(room,block){
    const type=room.entry.style,wood='#743f2a',brass='#ce9752',paper='#fff1d2',ink='#213337';
    function bun(x,y,z,r,c,h){
      const start=out.length;
      sphere(x,y,z,r,rgb(c),12,7);
      for(let k=start+1;k<out.length;k+=10)out[k]=y+(out[k]-y)*h;
    }
    function goods(x,z,y,item){
      if(type==='grocery'){
        const c=item?'#aac341':'#b82f26';
        bun(x,y+.012,z,.012,c,.96);
        if(item)bun(x,y+.022,z,.008,c,.98);
        cabinBar([x,y+.022,z],[x+.002,y+.033,z],.001,wood,5);
        bun(x-.003,y+.029,z,.004,'#355730',.27);
      }else if(type==='kiosk'){
        block(x,z,.103,.119,y,.012,paper);
        for(let i=0;i<5;i++){
          block(x,z-.046+i*.019,.104,.001,y+.002,.008,ink);
          block(x,z-.044+i*.018,.082,i?.003:.009,y+.012,.001,i?ink:'#a23028');
        }
      }else if(type==='bakery'&&!item){
        bun(x,y+.01,z,.032,'#b85c20',.4);
        let last;
        for(let i=0;i<=36;i++){
          const a=i*.46,r=.002+i*.00069;
          const p=[x+r*Math.cos(a),y+.019-.00013*i,z+r*Math.sin(a)];
          if(last)cabinBar(last,p,.0056,i%5?'#eda440':'#ffce67',6);
          last=p;
        }
      }else{
        const cup=type==='bakery'?'#638ccc':item?'#187475':paper;
        const cafe=type==='cafe',h=cafe?(item?.023:.017):.036,r=cafe?(item?.012:.010):.015;
        if(cafe)bun(x,y+.001,z,r*1.72,paper,.08);
        cylinder(x,z,y+.001,y+h,r,16,rgb(cup));
        bun(x,y+h,z,r*1.04,paper,.11);
        bun(x,y+h+.001,z,r*.84,!cafe?paper:item?'#b56825':'#4c2918',.065);
        if(cafe)for(let i=0;i<7;i++){
          const point=j=>[x+r*(.9+.68*Math.sin(j)),y+h*(.55+.28*Math.cos(j)),z];
          cabinBar(point(i*.45),point((i+1)*.45),.0014,cup,6);
        }
      }
    }
    if(shopDisplay?.type!==type){
      const previous=out;
      try{
        out=[];
        for(const s of [-1,1]){
          const x=s*.367;
          block(x,-.44,.464,.185,.168,.008,wood);
          for(const d of [-1,1]){
            block(x+d*.227,-.354,.008,.009,.176,.091,brass);
            block(x+d*.227,-.88,.018,.1,.095,.318,wood);
          }
          block(x,-.354,.47,.012,.265,.01,wood);
          block(x,-.358,.445,.012,.261,.004,'#ffdea6',.7);
          for(let row=0;row<3;row++){
            const h=.126+row*.09;
            block(x,-.88,.454,.095,h,.012,wood);
            block(x,-.832,.46,.008,h,.005,brass);
            for(let i=-2;i<=2;i++){
              const a=x+i*.083;
              if(type==='bakery'){
                bun(a,h+.03,-.87,.036,i%2?'#b7622f':'#e69b4a',.54);
                for(let f=-1;f<=1;f++)block(a+f*.012,-.85,.003,.014,h+.042,.003,'#ffe0a2');
              }else{
                const c=['#ba4d30','#345d5f','#c78743','#e4c378','#3d495b'][(i+2+row)%5];
                block(a,-.88,.064,.045,h+.012,.065,c);
                block(a,-.856,.047,.005,h+.041,.019,paper);
                block(a,-.852,.034,.004,h+.05,.003,ink);
              }
            }
          }
          for(let i=-1;i<=1;i++){
            const px=x+i*.144;
            block(px,-.442,.139,.161,.176,.005,'#c7b49e');
            if(type==='kiosk')goods(px,-.44,.181,0);
            else for(const j of [-1,1])for(const k of [-1,1])goods(px+j*.034,-.44+k*.036,.181,s<0?0:1);
          }
          cabinBar([x,.462,-.57],[x,.386,-.57],.003,ink);
          bun(x,.375,-.57,.045,brass,.55);
          bun(x,.361,-.57,.036,'#fff5c3',.44);
        }
        block(0,-.441,.246,.199,.168,.004,'#a88764');
        shopDisplay={type,mesh:Float32Array.from(out)};
      }finally{out=previous;}
    }
    for(let i=0;i<shopDisplay.mesh.length;i++)out.push(shopDisplay.mesh[i]);
    const seed=room.workerSeed??0,worker=SofiaActorAssets.person(seed,'summer',true);
    const order=room.order,t=order?room.age-order.start:-1;
    const ease=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
    const slide=ease((t-.52)/.79),reach=ease(t/.85)-ease((t-1.08)/.65);
    if(worker?.skinned){
      const beat=game.vt+seed*900;
      const idle=SofiaActorAssets.lifePose(worker,worker.palettes.idle,beat,0,false,0,seed);
      const {palette}=SofiaActorAssets.actionPose(worker,idle,'desk',.62+.38*reach,
        [1,-1].map(sign=>({sign,stroke:0,target:[sign*.127,.578,.133+.148*reach]})));
      const scale=.325+seed*.94,yaw=clamp(room.x*.39,-.18,.18)*(1-reach);
      const base=[0,.003,-.62,scale,yaw];
      const role=type==='bakery'?'baker':type==='cafe'?'barista':'clerk';
      const mesh=SofiaActorAssets.skinWithPalette(worker,palette);
      Uniforms.dress(mesh,role,seed);
      emitFace(mesh,...base);
      Uniforms.details(role,seed,0,-.62,yaw,scale,block,cabinBar,venueOval,mesh);
      emitFace(SofiaActorAssets.faceFrame(worker,palette,beat),...base);
    }
    if(order&&!order.taken&&t>.37){
      const z=-.528+.136*slide;
      block(0,z,.141,.129,.172,.003,paper);
      goods(0,z,.175,order.item);
    }
  }

  function venueOval(x,y,z,rx,ry,rz,c,em=0){
    const start=out.length;
    pedEllipsoid(x,y,z,rx,ry,rz,rgb(c),10,6);
    if(em)for(let i=start+9;i<out.length;i+=10)out[i]=em;
  }
  // Retain only the most recently visited venue. People, gestures and
  // lighting cues stay dynamic while seating and wall panels are reused.
  let venueCache=null;
  function rehearsal(room,block){
    const type=room.entry.style;
    if(!room.order||!Venues.performance(type))return;
    const t=room.age-room.order.start;
    const seed=((type==='ndk'?4:type==='theatre'?7:2)+.5)/997;
    const model=SofiaActorAssets.person(seed,'summer',true);
    if(!model?.skinned||t<.42)return;
    const beat=t*3.35,phrase=.5+.5*Math.sin(beat*.25);
    const y=.141,z=-1.108,scale=.35,yaw=.23*Math.sin(beat*.32);
    const rest=SofiaActorAssets.lifePose(model,model.palettes.idle,t,0,false,0,seed);
    const hands=[1,-1].map(sign=>({sign,stroke:0,target:sign<0?
      [-.167-.089*Math.sin(beat),.728+.123*Math.cos(beat),.211]:
      [.155+.138*phrase,.613+.153*phrase,.174]}));
    const {palette}=SofiaActorAssets.actionPose(model,rest,'desk',clamp((t-.42)/.92,0,1),hands);
    const skin=SofiaActorAssets.skinWithPalette(model,palette);
    Uniforms.dress(skin,'usher',seed);
    emitFace(skin,0,y,z,scale,yaw);
    emitFace(SofiaActorAssets.faceFrame(model,palette,t),0,y,z,scale,yaw);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const world=(a,b,d)=>[scale*(c*a+s*d),y+scale*b,z+scale*(c*d-s*a)];
    const wrist=model.arms.R.wrist*12,v=model.arms.R.origins[2];
    const [a,b,d]=[0,4,8].map(row=>{
      const k=wrist+row;
      return palette[k]*v[0]+palette[k+1]*v[1]+palette[k+2]*v[2]+palette[k+3];
    });
    cabinBar(world(a,b,d+.042),world(a-.145,b+.15+.13*Math.cos(beat-.4),d+.20),.0017,'#fff2cd');
    block(.082,-.987,.075,.05,.141,.007,'#392c27');
    cabinBar([.082,.145,-.987],[.082,.314,-.987],.004,'#d7ad6e');
    block(.082,-.987,.118,.043,.31,.007,'#3b2820');
    for(const side of [-1,1])block(.082+side*.027,-.987,.052,.04,.317,.002,'#f8e5be');
  }
  function releaseVenue(){
    if(venueCache?.buffer&&gl&&!gl.isContextLost())gl.deleteBuffer(venueCache.buffer);
    venueCache=null;
  }
  function venueRoom(room,block,panel){
    const type=room.entry.style,scene=Venues.scene(type);
    if(venueCache?.type!==type){
      const previous=out;
      try{
        out=[];scene.draw(type,block,panel,cabinBar,venueOval);
        releaseVenue();
        const buffer=gl.createBuffer();
        if(buffer){
          gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from(out),gl.STATIC_DRAW);
        }
        venueCache={type,buffer,length:out.length,mesh:buffer?null:Float32Array.from(out),staff:Venues.roster(type)};
      }finally{out=previous;}
    }
    const {mesh,staff}=venueCache;
    if(mesh)for(let i=0;i<mesh.length;i++)out.push(mesh[i]);
    scene.dynamic(type,room,block,panel,cabinBar,venueOval);
    rehearsal(room,block);
    for(const {x,z,role,seed,yaw=0} of staff){
      const model=SofiaActorAssets.person(seed,'summer',true);
      if(!model?.skinned)continue;
      const t=room.age+seed*270;
      const idle=SofiaActorAssets.lifePose(model,model.palettes.idle,t,0,false,0,seed);
      const {palette}=Venues.staffPose(type,room,model,idle,{x,z,role,seed,yaw},t,cabinBar);
      const body=SofiaActorAssets.skinWithPalette(model,palette);
      const scale=.328+seed*.65;
      Uniforms.dress(body,role,seed);
      emitFace(body,x,.003,z,scale,yaw);
      emitFace(SofiaActorAssets.faceFrame(model,palette,t),x,.003,z,scale,yaw);
      Uniforms.details(role,seed,x,z,yaw,scale,block,cabinBar,venueOval,body);
    }
  }

  let flatMesh=null;
  function hallway(room){
    const type=room.entry.style,shop=['bakery','kiosk','cafe','grocery'].includes(type),guard=type==='security';
    const wood=shop?'#884927':'#654331',metal='#263339',brass='#cd9951';
    const block=(x,z,w,d,y,h,c,em=0)=>box(x-w/2,z-d/2,x+w/2,z+d/2,y,y+h,rgb(c),false,em);
    const panel=(x,z,w,d,h,c,em=0)=>quad([x-w/2,h,z-d/2],[x+w/2,h,z-d/2],[x+w/2,h,z+d/2],[x-w/2,h,z+d/2],[0,-1,0],rgb(c),em);
    if(room.venue){venueRoom(room,block,panel);return;}
    if(room.area==='stairs'){Apartment.stairs(room,block,panel,(a,b,c,d,n,col)=>quad(a,b,c,d,n,rgb(col)));return;}
    if(room.area==='flat'){
      const triangle=(a,na,b,nb,c,nc,hex,em)=>triN(a,na,b,nb,c,nc,rgb(hex),em);
      if(!flatMesh){
        const previous=out;
        try{out=[];ApartmentArt.draw(room,block,panel,game,triangle);flatMesh=Float32Array.from(out);}
        finally{out=previous;}
      }
      for(let j=0;j<flatMesh.length;j++)out.push(flatMesh[j]);
      ApartmentArt.dynamic(room,block,panel,game,triangle);
      return;
    }
    const wall=shop?'#f4d5a5':'#e4d9c6',lower=shop?SofiaAssets.shop(type,room.entry.b.variant).trim:'#42605e';
    block(0,0,1.44,2,-.035,.035,'#595651');
    for(let i=-4;i<=4;i++)for(let j=-6;j<=6;j++)
      block(i*.16,j*.16,.158,.158,0,.002,(i+j)%2?'#bdb3a3':'#d6cdbb');
    for(const s of [-1,1]){
      for(const [y,h,c] of [[0,.176,lower],[.176,.31,wall],[0,.028,wood],[.171,.014,wood],[.44,.036,'#faf0db']]){
        const trim=h<.05?.019:0;
        block(s*(.71-trim),0,.05,1.96,y,h,c);
        block(0,s*(.97-trim),1.39,.05,y,h,c);
      }
      for(let i=-5;i<=5;i++)block(s*.681,i*.16,.012,.008,.03,.14,wood);
      for(let i=-4;i<=4;i++)block(i*.16,s*.94,.008,.012,.03,.14,wood);
    }
    panel(0,0,1.5,2,.47,'#d6ccba');
    for(let i=-1;i<=1;i++){
      panel(0,i*.61,.41,.122,.465,metal);
      panel(0,i*.61,.386,.106,.461,'#ffefcc',1.25);
      panel(0,i*.61,.007,.11,.46,metal);
    }
    function door(x,z){
      const s=Math.sign(z);
      block(x,z,.264,.04,0,.349,wood);
      block(x,z-s*.022,.224,.016,0,.33,'#955f3d');
      for(const y of [.037,.18]){
        block(x,z-s*.035,.18,.012,y,.113,'#633b26');
        block(x,z-s*.043,.164,.009,y+.009,.095,'#ae7750');
      }
      block(x+.077,z-s*.054,.048,.019,.153,.008,brass);
      block(x,z-s*.04,.085,.009,.305,.017,brass);
    }
    door(0,.914);
    if(!shop)door(.23,-.914);
    // Cork, folded notices, pins and typeset lines.
    const bx=guard?-.35:.36,bz=guard?-.905:-.88;
    function board(x,z){
      block(x,z,.47,.03,.14,.245,wood);
      block(x,z+.019,.446,.01,.151,.222,'#af7647');
      for(let i=0;i<5;i++){
        const px=x-.166+i*.081,py=.18+(i*7%5)*.014;
        block(px,z+.027,.073,.004,py,.117,i%2?'#ffebae':'#f5f0e2');
        for(let j=0;j<7;j++)block(px,z+.030,.054-(j*i%4)*.005,.002,py+.089-j*.011,j?.002:.005,j?metal:'#973a2b');
        sphere(px,py+.108,z+.034,.004,rgb('#a82620'),6,4);
      }
    }
    if(!shop)board(guard?bx:-.244,bz);
    if(type==='notice'){
      block(.595,0,.134,.94,.11,.032,wood);
      for(const z of [-.4,.4])block(.595,z,.105,.045,.002,.108,metal);
      for(let i=0;i<3;i++)block(.58+i*.04,0,.003,.94,.142,.002,metal);
    }
    if(guard||shop){
      const x=guard?-.38:0,z=guard?-.22:-.44,w=guard?.544:1.24;
      block(x,z+.06,w,.10,.004,.145,wood);
      for(let i=0;i<Math.floor(w/.041);i++)block(x-w/2+.022+i*.041,z+.114,.032,.009,.014,.126,'#a16a42');
      block(x,z,w+.016,.24,.149,.019,'#393536');
      block(x,z+.122,w,.006,.151,.006,brass);
      if(guard){
        block(x,-.446,.155,.105,.092,.017,metal);
        block(x,-.50,.16,.025,.09,.15,metal);
        block(x,-.363,.143,.06,.003,.03,metal);
        cylinder(x,-.43,.002,.096,.019,10,rgb(metal));
        const person=SofiaActorAssets.person(0,'summer',true);
        const guardPose=person?.skinned?SofiaActorAssets.deskPose(person,game.vt):null;
        block(x,-.321,.142,.052,.168,.008,metal);
        for(let i=0;i<11;i++)for(let j=0;j<4;j++){
          const stroke=guardPose?.keys.find(k=>k.col===i&&k.row===j)?.stroke||0;
          block(x-.06+i*.012,-.340+j*.012,.01,.01,.176,.003-.002*stroke,'#a8b7b2');
        }
        if(guardPose){
          emitFace(SofiaActorAssets.faceFrame(person,guardPose.palette,game.vt),x,-.061,-.429,.35,0);
          const v=guardPose.mesh;
          for(let i=0;i<v.length;i+=10){
            const joint=person.joints.data[i/10*4];
            const hand=joint===person.arms.L.wrist||joint===person.arms.R.wrist;
            const uniform=!hand&&joint!==person.arms.head.id&&v[i+1]>.32&&v[i+1]<.831;
            out.push(x+v[i]*.35,-.061+v[i+1]*.35,-.429+v[i+2]*.34,v[i+3],v[i+4],v[i+5],
              uniform?.091:v[i+6],uniform?.16:v[i+7],uniform?.254:v[i+8],3.08);
          }
        }
        for(const s of [-1,1]){
          const mx=x+s*.187;
          block(mx,z,.028,.044,.168,.042,metal);
          block(mx,z,.137,.018,.193,.085,metal);
          // Internal sign-in display. The camera mosaic faces visitors.
          block(mx,z-.011,.123,.007,.201,.07,'#1b3544',.045);
          for(let i=0;i<6;i++)block(mx-.01,z-.016,.077+.012*Math.sin(i),.004,.21+.009*i,.003,
            i===Math.floor(game.vt%6)?'#71d8cc':'#48869b',.025);
          block(mx,z+.011,.123,.007,.201,.07,'#234859',.06);
          for(let j=0;j<4;j++){
            const cx=mx+(j%2-.5)*.058,cy=.205+Math.floor(j/2)*.032;
            block(cx,z+.016,.054,.004,cy,.028,j%2?'#537488':'#386457',.15);
            block(cx,z+.019,.018,.003,cy+.003,.021,metal);
            block(cx+.016,z+.019,.007,.003,cy+.003,.021,'#a8b7b2');
            block(cx-.015,z+.019,.011,.003,cy+.023,.002,'#b3fbef',.34);
          }
          block(mx+.042,z+.02,.006,.003,.196,.003,'#69ff99',.7);
        }
      }else shopCounter(room,block);
    }
  }

  function actors() {
    dynV.length = 0;
    trafficShade.length=0;
    fadeV.length=0;fadeItems.length=0;
    pedN = 0;gpuPeds.length=0;gpuSkins.length=0;if(pedGpuCache)pedGpuCache.begin();SofiaActorAssets.registry.begin();SofiaActorAssets.closeRegistry.begin();
    pedStats={detailedActors:0,detailedTriangles:0,closePeople:0,near:0,mid:0,far:0,cacheBuilds:0,meshVertices:0,gpuActors:0,gpuVertices:0,gpuBytes:0,gpuUploads:0,importedActors:0,importedTriangles:0,skinnedActors:0,cpuSkinnedActors:0,gpuSkinnedActors:0,morphFallbackActors:0};
    if (!renderer) return;
    out = dynV;
    if(venueCache&&!(indoor()&&SofiaWalk.room.venue))releaseVenue();
    if(indoor()){
      decalV.length=0;
      hallway(SofiaWalk.room);
    }else{
      const entering=entranceMotion();
      /* Every walker in reach is the jointed body, cached per pose; past that
         the same figure is drawn in instanced boxes, which is the same
         silhouette at the size it is drawn. */
      const nearR = Math.max(15, Math.min(30, cam.dist * .7));
      const sprites = !firstPerson() && PED_SHEET.ready >= PED_SHEET.n;
      const visible=[];
      for (const p of renderer.peds) {
        const stairs=p.stationTrip&&meshPed(p)&&stairDepth(p)<1;
        if ((p.state === 'inside'&&!stairs&&!entering.has(p)) || p.state === 'dormant' || p.gone || hiddenBoarder(p)) continue;
        collect(entering.get(p)||p);
      }
      function collect(p){
        if(sprites&&!meshPed(p)&&!p.doorOpacity)return;
        const distance=Math.hypot(p.x-cam.tx,p.y-cam.tz);
        if(firstPerson()){
          const q=SofiaWalk.pose,dx=p.x-q.x,dy=p.y-q.y;
          if(distance>32||(distance>2&&dx*Math.sin(q.heading)-dy*Math.cos(q.heading)<-.8))return;
        }
        const opacity=firstPerson()?pedestrianRenderCoverage(p,SofiaWalk.pose.x,SofiaWalk.pose.y):1;
        if(opacity<=0)return;
        const lod=SofiaPedRig.detail(distance,pedLods.get(p));pedLods.set(p,lod);
        pedStats[lod]++;
        visible.push({p,distance,lod,opacity:opacity*(p.doorOpacity??1)});
      }
      const selected=SofiaPedRig.selectImports(visible);
      visible.sort((a,b)=>a.distance-b.distance);
      for(const q of visible){
        const {p,distance,lod,opacity}=q;
        // The dynamic shadow map has no skinned geometry. A single contact
        // patch per nearby opaque walker shares the traffic shadow upload.
        if(firstPerson()&&distance<6&&opacity>=.999&&!p.stationTrip)walkerContact(p);
        if(ext&&distance>nearR)pushPerson(p,0,0);
        else {
          let mesh=walkerMesh(p,lod,selected.has(q),opacity,distance);
          if(mesh.skinModel){
            if(gpuSkinWalker(mesh,p,opacity,distance)){
              if(opacity<.999)fadeItems.push({kind:'gpuSkinPed',actor:gpuSkins[gpuSkins.length-1],distance,opacity});
              continue;
            }
            const pose=SofiaActorAssets.skinWithPalette(mesh.skinModel,mesh.palette);pedStats.cpuSkinnedActors++;mesh={a:pose,b:pose,idle:pose,t:0,gait:0,scale:mesh.scale};
          } else if(lod==='near'&&gpuWalker(mesh,p,opacity,distance)){
            if(opacity<.999)fadeItems.push({kind:'gpuPed',actor:gpuPeds[gpuPeds.length-1],distance,opacity});
            continue;
          }
          emitWalker(mesh,p.x,p.y,p,opacity);
        }
      }
    }
    pedStats.meshVertices=pedN/10;pedStats.gpuActors=gpuPeds.length+gpuSkins.length;pedStats.gpuVertices=gpuPeds.reduce((n,p)=>n+p.n,0)+gpuSkins.reduce((n,p)=>n+p.n,0);
    if(pedGpuCache){const s=pedGpuCache.stats();pedStats.gpuBytes=s.bytes;pedStats.gpuUploads=s.uploads;}
    if(!indoor()){
      graphTraffic();
      signals();
      parkingMarks();
      streetSigns();
    }
    out = null;
    if (!dbuf) dbuf = gl.createBuffer();
    if (pedN) {
      if (!pedVBO) pedVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pedVBO);
      gl.bufferData(gl.ARRAY_BUFFER, pedBuf.subarray(0, pedN), gl.DYNAMIC_DRAW);
    }
    if (dynArr.length < dynV.length) dynArr = new Float32Array(dynV.length * 2);
    for (let i = 0; i < dynV.length; i++) dynArr[i] = dynV[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, dbuf);
    gl.bufferData(gl.ARRAY_BUFFER, dynArr.subarray(0, dynV.length), gl.DYNAMIC_DRAW);
    if(fadeV.length){
      const fb=fadeBuffer();
      if(fb){
        if(fadeArr.length<fadeV.length)fadeArr=new Float32Array(fadeV.length*2);
        for(let i=0;i<fadeV.length;i++)fadeArr[i]=fadeV[i];
        gl.bindBuffer(gl.ARRAY_BUFFER,fb);
        gl.bufferData(gl.ARRAY_BUFFER,fadeArr.subarray(0,fadeV.length),gl.DYNAMIC_DRAW);
      }
    }
  }

  function resize() {
    const dpr = Math.min(quality==='low'?1:resolutionCap, window.devicePixelRatio || 1);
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
    drawCalls++;
    gl.drawArrays(gl.TRIANGLES, 0, n / 10);
  }
  function bindRange(b,start,n){
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    const stride=40;
    gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(loc.nrm);gl.vertexAttribPointer(loc.nrm,3,gl.FLOAT,false,stride,12);
    gl.enableVertexAttribArray(loc.col);gl.vertexAttribPointer(loc.col,3,gl.FLOAT,false,stride,24);
    gl.enableVertexAttribArray(loc.em);gl.vertexAttribPointer(loc.em,1,gl.FLOAT,false,stride,36);
    drawCalls++;gl.drawArrays(gl.TRIANGLES,start/10,n/10);
  }
  function sortFadeActors(items){return items.slice().sort((a,b)=>b.distance-a.distance);}
  function packFadeEmission(emission,opacity){
    return 4+Math.floor(clamp(opacity,0,1)*32)+(clamp(emission,-1,3)+1)/5;
  }
  function drawFadedActor(draw,opacity){
    gl.colorMask(false,false,false,false);gl.depthFunc(gl.LESS);gl.depthMask(true);
    try{
      draw(1);
      gl.colorMask(true,true,true,true);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
      draw(opacity);
    }finally{
      gl.colorMask(true,true,true,true);gl.depthFunc(gl.LESS);gl.depthMask(true);
    }
  }
  function drawFadedTraffic(setActorUniforms){
    const fb=currentFadeBuffer();
    if(!fadeItems.length)return;
    // Restore the city shader after the sprite/decal passes and ensure all
    // opaque actors have populated depth before this transparent overlay.
    gl.useProgram(prog);setActorUniforms(loc);setCanopyWind(loc.canopy);
    if(loc.bump)gl.uniform1f(loc.bump,0);
    if(loc.actor)gl.uniform1f(loc.actor,1);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LESS);gl.depthMask(true);
    for(const item of sortFadeActors(fadeItems)){
      if(item.kind==='gpuPed'||item.kind==='gpuSkinPed'){
        const draw=alpha=>item.kind==='gpuPed'
          ?drawGpuPeds(setActorUniforms,item.actor,alpha)
          :drawGpuSkins(setActorUniforms,item.actor,alpha);
        drawFadedActor(draw,item.opacity);
        // A fading face or accessory may follow a GPU-skinned body.
        gl.useProgram(prog);
        continue;
      }
      if(!fb)continue;
      if(loc.actor)gl.uniform1f(loc.actor,item.kind==='cpuPed'?2:1);
      if(item.depthWrite===false){
        gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
        if(loc.alpha)gl.uniform1f(loc.alpha,item.opacity);
        bindRange(fb,item.start,item.n);
        gl.depthFunc(gl.LESS);gl.depthMask(true);
        continue;
      }
      // The color-masked depth prepass keeps a fading actor opaque to its own
      // hidden triangles while allowing later opaque passes to render first.
      gl.colorMask(false,false,false,false);
      bindRange(fb,item.start,item.n);
      gl.colorMask(true,true,true,true);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
      if(loc.alpha)gl.uniform1f(loc.alpha,item.opacity);
      bindRange(fb,item.start,item.n);
      gl.depthFunc(gl.LESS);gl.depthMask(true);
    }
    gl.colorMask(true,true,true,true);gl.depthFunc(gl.LESS);gl.depthMask(true);
    gl.disable(gl.BLEND);if(loc.alpha)gl.uniform1f(loc.alpha,1);
    if(loc.actor)gl.uniform1f(loc.actor,0);
  }

  // Stylized game calendar. Seasons span 1,200 seconds each. Keep dawn
  // and dusk aligned with Game.nightFactor and vary noon height continuously.
  function sky() {
    const d = game && game.dayTime ? game.dayTime() : .45;
    const a = (d - .5) * Math.PI * 2;
    const summer=Math.cos(((game?.t||0)/1200-1.5)*Math.PI*.5);
    const east=-Math.sin(a),high=Math.cos(a);
    const altitude=high*(.82+.19*summer);
    const south=.08+(.54-.10*summer)*high;
    const unit=(x,y,z)=>{const len=Math.hypot(x,y,z);return [x/len,y/len,z/len];};
    const celestial=unit(east,altitude,south);
    const night = game && game.nightFactor ? game.nightFactor() : 0;
    // The sky disc actually sets. Keep the shadow camera above the ground
    // while the low sunlight gives way to the moon on the opposite side.
    const up=Math.max(.34,Math.abs(altitude));
    sun.dir=unit(east*(1-2*night),up,.22+Math.abs(south)*.72);
    sun.night = night;
    const warm = Math.max(0,1-Math.abs(high)*2);
    const dayCol = mix([1, .93, .78], [1, .99, .95], Math.min(1, up * 1.3));
    sun.col = mix(mix(dayCol, [1, .72, .45], warm * .8), [.34, .42, .62], night).map(v => v * .86 * (1 - night * .55));
    const skyTop = mix(mix([.36, .55, .82], [.5, .62, .82], warm * .5), [.05, .08, .16], night);
    const skyLow = mix(mix([.72, .82, .9], [.96, .78, .6], warm * .7), [.12, .16, .28], night);
    const atmosphere=game?.environment?.atmosphere;
    const snow=clamp(atmosphere?.snowfall||0,0,1);
    const rain=clamp(atmosphere?.rain||0,0,1);
    const storm=clamp(atmosphere?.storm||0,0,1);
    const fog=clamp(atmosphere?.fog||0,0,1);
    const haze=clamp(fog+.46*rain+.65*storm+.70*snow,0,1);
    const overcast=clamp(snow+.76*rain+storm+.86*fog,0,1);
    const cloudTop=mix([.39,.46,.54],[.08,.105,.17],night);
    const cloudLow=mix([.65,.71,.77],[.17,.20,.29],night);
    sun.col=sun.col.map(v=>v*(1-.38*overcast-.12*storm));
    return {top:mix(skyTop,cloudTop,overcast),low:mix(skyLow,cloudLow,overcast),
            celestial,night,haze,disc:(1-night)*(1-.91*overcast)};
  }

  /* how much cloud the sky pass paints for each kind of weather */
  function cloudCover(kind) {
    const value=game&&game.environment&&game.environment.atmosphere?.cloud;
    if(Number.isFinite(value))return clamp(value,0,1);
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
    // Quantize only translations in the light's image plane. The world
    // camera and depth remain continuous when walking or panning.
    const view=lookAt(eye,c,[0,1,0]),pitch=2*R/Math.max(1,shadowSize);
    view[12]=Math.round(view[12]/pitch)*pitch;
    view[13]=Math.round(view[13]/pitch)*pitch;
    lightVP.set(mul(ortho(-R, R, -R, R, 1, 200),view));
  }

  function setCanopyWind(location) {
    const env=game.environment||{};
    const reduced=typeof SofiaWalk!=='undefined'&&SofiaWalk.pose.reducedMotion;
    gl.uniform4f(location,env.windEast??.951,env.windSouth??-.309,
      (game.vt||0)*1.8,reduced?0:Math.min(.045,(env.windMps||0)*.003));
  }
  function shadowPass() {
    if (!shadowOK) return;
    lightMatrix();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depthProg);
    setCanopyWind(depthLoc.canopy);
    gl.enableVertexAttribArray(depthLoc.em);
    gl.uniformMatrix4fv(depthLoc.lightVP, false, lightVP);
    gl.enableVertexAttribArray(depthLoc.pos);
    gl.uniform1f(depthLoc.dynamic, 0);
    /* only the squares the sun can reach: the map covers 32 tiles around the
       camera, so the far half of the city is wasted work */
    for (const c of chunks.values()) {
      if (!c.n) continue;
      if (Math.hypot(c.cx - cam.tx, c.cz - cam.tz) > c.r + 40) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
      gl.vertexAttribPointer(depthLoc.pos, 3, gl.FLOAT, false, 40, 0);
      gl.vertexAttribPointer(depthLoc.em, 1, gl.FLOAT, false, 40, 36);
      drawCalls++;
      gl.drawArrays(gl.TRIANGLES, 0, c.n / 10);
    }
    gl.disableVertexAttribArray(depthLoc.em);
    if (dynV.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dbuf);
      gl.uniform1f(depthLoc.dynamic, 1);
      gl.enableVertexAttribArray(depthLoc.em);
      gl.vertexAttribPointer(depthLoc.pos, 3, gl.FLOAT, false, 40, 0);
      gl.vertexAttribPointer(depthLoc.em, 1, gl.FLOAT, false, 40, 36);
      drawCalls++;
      gl.drawArrays(gl.TRIANGLES, 0, dynV.length / 10);
      gl.disableVertexAttribArray(depthLoc.em);
    }
    const fb=currentFadeBuffer();
    if(fadeV.length&&fb){
      gl.bindBuffer(gl.ARRAY_BUFFER,fb);
      gl.uniform1f(depthLoc.dynamic,1);
      gl.enableVertexAttribArray(depthLoc.em);
      gl.vertexAttribPointer(depthLoc.pos,3,gl.FLOAT,false,40,0);
      gl.vertexAttribPointer(depthLoc.em,1,gl.FLOAT,false,40,36);
      drawCalls++;gl.drawArrays(gl.TRIANGLES,0,fadeV.length/10);
      gl.disableVertexAttribArray(depthLoc.em);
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
    instYawA.push(0);
    instN++;
  }

  /* a box given by its middle and its full size, turned to an angle */
  function instPart(cx, cy, cz, w, h, d, col, yaw) {
    instOffA.push(cx, cy, cz);
    instSizeA.push(w, h, d);
    instTintA.push(col[0], col[1], col[2]);
    instYawA.push(yaw || 0);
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
    instYaw = gl.createBuffer();
  }

  /* The crowd on the instanced path: the same figure the detailed walker
     draws, in boxes, turned to the heading the sim gave it. Seven
     axis-aligned blocks used to be the whole of it, which is why everyone
     faced north and nobody had shoulders. */
  function pushPerson(p, dx, dz) {
    const x = p.x + (dx || 0), z = p.y + (dz || 0), k = PED_S * (p.hgt || 1);
    const shirt = rgb(p.sh), skin = rgb(p.sk), trouser = rgb(p.tr), hair = rgb(p.hr || '#3a2f2b');
    const sleeve = shade(shirt, .74), shoe = rgb('#2a2830');
    const fx = p.fx || 0, fz = p.fy === undefined ? 1 : p.fy;
    const yaw = Math.atan2(fx, fz), c = Math.cos(yaw), sn = Math.sin(yaw);
    /* local space: x is across the shoulders, z is the way the walker faces */
    const put = (lx, ly, lz, w, h, d, col) =>
      instPart(x + lx * c + lz * sn, ly, z - lx * sn + lz * c, w, h, d, col, yaw);
    const swing = p.idle ? 0 : Math.sin(p.ph);
    const step = swing * .05 * k, arm = swing * .055 * k;
    for (const sd of [-1, 1]) {
      const s2 = sd * (sd > 0 ? step : -step);
      put(sd * .027 * k, .15 * k, s2, .044 * k, .30 * k, .058 * k, trouser);
      put(sd * .027 * k, .018 * k, s2 + .012 * k, .048 * k, .036 * k, .088 * k, shoe);
      /* the arm swings against the leg on its own side */
      const az = -sd * arm;
      put(sd * .066 * k, .655 * k, 0, .052 * k, .052 * k, .072 * k, sleeve);
      put(sd * .071 * k, .555 * k, az * .5, .038 * k, .15 * k, .046 * k, sleeve);
      put(sd * .073 * k, .425 * k, az, .033 * k, .13 * k, .041 * k, sleeve);
      put(sd * .074 * k, .352 * k, az, .035 * k, .042 * k, .043 * k, skin);
    }
    put(0, .315 * k, 0, .106 * k, .06 * k, .074 * k, trouser);
    put(0, .35 * k, 0, .108 * k, .022 * k, .076 * k, rgb('#2b2b33'));
    put(0, .46 * k, 0, .098 * k, .20 * k, .070 * k, shirt);
    put(0, .615 * k, 0, .114 * k, .11 * k, .076 * k, shirt);
    put(0, .700 * k, 0, .028 * k, .040 * k, .028 * k, skin);
    put(0, .792 * k, 0, .062 * k, .076 * k, .064 * k, skin);
    put(0, .838 * k, -.004 * k, .066 * k, .042 * k, .068 * k, hair);
    /* one in three carries something: a bag, a paper, the shopping */
    const seed = Math.abs((p.ph * 1000) | 0) % 3;
    if (seed === 0) put(-.064 * k, .40 * k, .015 * k, .036 * k, .13 * k, .062 * k, rgb('#6b5a44'));
    else if (seed === 1) put(.062 * k, .47 * k, .02 * k, .028 * k, .09 * k, .05 * k, rgb('#8c3b3b'));
  }

  /* Soft world-space ribbons stay depth-tested and use the same path with or
     without ANGLE instancing. Rain should not look like unlit poles. */
  let rainRibbonProg=null,rainRibbonBuf=null,rainRibbonLoc=null,rainRibbonFailed=false;
  let rainRibbonLastCount=0;
  const RAIN_RIBBON_LIMIT=1100;
  const rainRibbonData=new Float32Array(RAIN_RIBBON_LIMIT*18);
  const rainRibbonSeeds=new Float32Array(RAIN_RIBBON_LIMIT*3);
  for(let i=0;i<RAIN_RIBBON_LIMIT;i++){
    // Low discrepancy order keeps the entire volume occupied in light rain.
    const j=i*3;
    rainRibbonSeeds[j]=((i+.5)*.754877666)%1;
    rainRibbonSeeds[j+1]=((i+.5)*.569840296)%1;
    rainRibbonSeeds[j+2]=i*1.713;
  }
  function wrappedRainAxis(seed,origin,radius){
    const span=2*radius;
    return seed+span*Math.floor((origin+radius-seed)/span);
  }
  function ensureRainRibbons(){
    if(rainRibbonProg&&rainRibbonBuf)return true;
    if(rainRibbonFailed)return false;
    let pr=null,buf=null;
    try{
      pr=shaderProgram(`
        attribute vec3 p;
        uniform mat4 m;
        varying mediump float fade;
        void main(){
          gl_Position=m*vec4(p,1.);
          fade=smoothstep(.04,.18,p.y)*(1.-smoothstep(5.5,6.2,p.y));
          // The orthographic projection has w=1. In perspective fade out
          // the closest streaks before their width covers a window or face.
          fade*=smoothstep(.12,.75,gl_Position.w);
        }`,`
        precision mediump float;
        uniform vec4 c;
        varying mediump float fade;
        void main(){gl_FragColor=vec4(c.rgb,c.a*fade);}`);
      buf=gl.createBuffer();if(!buf)throw Error('rain ribbon buffer allocation failed');
      const pos=gl.getAttribLocation(pr,'p'),mvp=gl.getUniformLocation(pr,'m'),color=gl.getUniformLocation(pr,'c');
      if(pos<0||mvp===null||color===null)throw Error('rain ribbon shader interface unavailable');
      rainRibbonProg=pr;rainRibbonBuf=buf;rainRibbonLoc={pos,mvp,color};return true;
    }catch(e){if(buf)gl.deleteBuffer(buf);if(pr)gl.deleteProgram(pr);rainRibbonFailed=true;return false;}
  }
  function drawRainRibbons(mvp){
    if(indoor())return;
    const kind=(game&&game.weather)||'clear';
    const atmosphere=game&&game.environment&&game.environment.atmosphere||{};
    const rain=Number.isFinite(atmosphere.rain)?clamp(atmosphere.rain,0,1):(kind==='rain'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?clamp(atmosphere.storm,0,1):(kind==='storm'?1:0);
    if(rain+storm<.005)return;
    if(!ensureRainRibbons())return;
    const n=Math.min(RAIN_RIBBON_LIMIT,Math.round(620*rain+800*storm));
    if(!n)return;
    rainRibbonLastCount=n;
    const walking=firstPerson();
    const origin=walking?SofiaWalk.pose:{x:cam.tx,y:cam.tz};
    const eye=camEye(),vx=cam.tx-eye[0],vz=cam.tz-eye[2],vl=Math.hypot(vx,vz)||1;
    const rightX=-vz/vl,rightZ=vx/vl;
    const reduced=typeof SofiaWalk!=='undefined'&&SofiaWalk.pose.reducedMotion;
    const time=game.vt||0,height=6.2,fall=reduced ? 4.6 : 7.4;
    const windMps=Number.isFinite(game?.environment?.windMps)?Math.max(0,game.environment.windMps):2;
    const strength=.058*Math.min(2,windMps/8);
    const windX=-(game.environment?.windEast??.951)*strength;
    const windZ=-(game.environment?.windSouth??-.309)*strength;
    for(let i=0;i<n;i++){
      const j=i*18,seed=i*3;
      // Recycle individual streaks at the perimeter instead of dragging
      // the entire storm with the camera. Narrower nearby drops give a
      // second layer of parallax without growing the fixed vertex buffer.
      const close=walking&&i%4===0,radius=close?3.5:10;
      const scale=(reduced ? .65 : 1)*(.64+.36*rainRibbonSeeds[seed]);
      const y=height-((time*fall*(.87+.23*rainRibbonSeeds[seed+1])+rainRibbonSeeds[seed+2])%height);
      const bottom=Math.max(.035,y-.19*scale);
      const travel=(height-y)/.19;
      const topX=wrappedRainAxis(rainRibbonSeeds[seed]*2*radius-travel*windX,origin.x,radius);
      const topZ=wrappedRainAxis(rainRibbonSeeds[seed+1]*2*radius-travel*windZ,origin.y,radius);
      const boundary=Math.max(Math.abs(topX-origin.x),Math.abs(topZ-origin.y))/radius;
      const halfWidth=(close ? .0034 : .008)*scale*clamp((1-boundary)*6,0,1);
      const botX=topX-windX*scale,botZ=topZ-windZ*scale;
      const lx=topX-rightX*halfWidth,lz=topZ-rightZ*halfWidth;
      const rx=topX+rightX*halfWidth,rz=topZ+rightZ*halfWidth;
      const blx=botX-rightX*halfWidth,blz=botZ-rightZ*halfWidth;
      const brx=botX+rightX*halfWidth,brz=botZ+rightZ*halfWidth;
      rainRibbonData[j]=lx;rainRibbonData[j+1]=y;rainRibbonData[j+2]=lz;
      rainRibbonData[j+3]=rx;rainRibbonData[j+4]=y;rainRibbonData[j+5]=rz;
      rainRibbonData[j+6]=brx;rainRibbonData[j+7]=bottom;rainRibbonData[j+8]=brz;
      rainRibbonData[j+9]=lx;rainRibbonData[j+10]=y;rainRibbonData[j+11]=lz;
      rainRibbonData[j+12]=brx;rainRibbonData[j+13]=bottom;rainRibbonData[j+14]=brz;
      rainRibbonData[j+15]=blx;rainRibbonData[j+16]=bottom;rainRibbonData[j+17]=blz;
    }
    const priorBlend=gl.isEnabled(gl.BLEND),priorDepth=gl.isEnabled(gl.DEPTH_TEST),priorDepthMask=gl.getParameter(gl.DEPTH_WRITEMASK);
    const srcRgb=gl.getParameter(gl.BLEND_SRC_RGB),dstRgb=gl.getParameter(gl.BLEND_DST_RGB);
    const srcAlpha=gl.getParameter(gl.BLEND_SRC_ALPHA),dstAlpha=gl.getParameter(gl.BLEND_DST_ALPHA);
    gl.useProgram(rainRibbonProg);gl.uniformMatrix4fv(rainRibbonLoc.mvp,false,mvp);
    const alpha=.27*rain+.34*storm;
    gl.uniform4f(rainRibbonLoc.color,.76,.83,.9,alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER,rainRibbonBuf);gl.bufferData(gl.ARRAY_BUFFER,rainRibbonData.subarray(0,n*18),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(rainRibbonLoc.pos);gl.vertexAttribPointer(rainRibbonLoc.pos,3,gl.FLOAT,false,0,0);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,0,n*6);drawCalls++;
    gl.depthMask(priorDepthMask);gl.blendFuncSeparate(srcRgb,dstRgb,srcAlpha,dstAlpha);
    if(!priorBlend)gl.disable(gl.BLEND);
    if(!priorDepth)gl.disable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(rainRibbonLoc.pos);
  }
  function releaseRainRibbons(){
    if(gl&&!gl.isContextLost()){if(rainRibbonBuf)gl.deleteBuffer(rainRibbonBuf);if(rainRibbonProg)gl.deleteProgram(rainRibbonProg);}
    rainRibbonProg=rainRibbonBuf=rainRibbonLoc=null;rainRibbonFailed=false;
  }

  // A static seed buffer feeds one depth-tested point draw. The volume wraps
  // around the viewer but the flake positions stay in world space while walking.
  const SNOW_LIMIT=3200;
  let snowPass=null,snowFailed=false,snowDrawn=0;
  const SNOW_VERT=`
    precision highp float;
    attribute vec4 seed;
    uniform mat4 viewProjection;
    uniform vec3 center;
    uniform vec4 volume; // half span, height, focal scale, walking
    uniform vec4 weather; // animation seconds, drift scale, intensity, reduced motion
    uniform vec2 snowDrift;
    varying mediump vec3 fleck;
    void main(){
      float t=weather.x;
      float radius=volume.x;
      float height=volume.y;
      // A closer layer gives parallax even on streets with little sightline.
      if(volume.w>.5 && seed.w>.72){radius*=.34;height*=.55;}
      float phase=seed.x*71.0+seed.y*139.;
      float size=fract(seed.z*97.42);
      float spin=t*(1.55+seed.y*1.6)+phase;
      float rise=fract(seed.z-t*(.19+.23*size+.045*seed.x)/height);
      float flutter=1.-.7*weather.w;
      vec2 sway=vec2(sin(spin*.76)+.32*sin(spin*1.3),cos(spin*.58));
      vec2 offset=seed.xy*(2.*radius)+weather.y*snowDrift*(1.+.26*size);
      offset+=flutter*(.042+.071*size)*sway;
      vec2 local=mod(offset-center.xz+radius,2.*radius)-radius;
      vec3 pos=vec3(center.x+local.x,.025+rise*height,center.z+local.y);
      gl_Position=viewProjection*vec4(pos,1.);
      float range=length(local)/radius;
      float fade=1.-smoothstep(.76,1.,range);
      fade*=smoothstep(.0,.045,rise)*(1.-smoothstep(.89,1.,rise));
      if(volume.w>.5)fade*=smoothstep(.13,.72,gl_Position.w);
      float turn=sin(spin);
      float diameter=(.008+.021*size)*volume.z/max(.1,gl_Position.w);
      gl_PointSize=clamp(diameter*(.92+.08*turn),2.45,13.-6.*weather.w);
      fleck=vec3(fade*weather.z*(.58+.33*size),.67+.28*turn,cos(spin*.83));
    }`;
  const SNOW_FRAG=`
    precision mediump float;
    varying mediump vec3 fleck;
    uniform vec3 snowLight;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      // Flakes tip in the air. Soft crystal edges avoid square cut-outs.
      p.y=(p.y+p.x*.26*fleck.z)/(.68+.32*fleck.y);
      float edge=1.-smoothstep(.04,1.,dot(p,p));
      gl_FragColor=vec4(snowLight,fleck.x*edge);
    }`;
  function ensureSnow(){
    if(snowPass)return true;
    if(snowFailed)return false;
    let pr,buf;
    try{
      pr=shaderProgram(SNOW_VERT,SNOW_FRAG);
      buf=gl.createBuffer();
      if(!buf)throw Error('snow seed buffer allocation failed');
      const seeds=new Float32Array(SNOW_LIMIT*4),random=rng(0x5b010a);
      for(let j=0;j<seeds.length;j++)seeds[j]=random();
      gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,seeds,gl.STATIC_DRAW);
      const seed=gl.getAttribLocation(pr,'seed');
      if(seed<0)throw Error('snow shader missing seeds');
      snowPass={pr,buf,seed};
      for(const name of ['viewProjection','center','volume','weather','snowDrift','snowLight'])
        snowPass[name]=gl.getUniformLocation(pr,name);
      return true;
    }catch(error){
      if(buf)gl.deleteBuffer(buf);
      if(pr)gl.deleteProgram(pr);
      snowPass=null;snowFailed=true;
      console.warn('Snow point shader unavailable',error);
      return false;
    }
  }
  function releaseSnow(){
    if(snowPass&&gl&&!gl.isContextLost()){
      gl.deleteBuffer(snowPass.buf);
      gl.deleteProgram(snowPass.pr);
    }
    snowPass=null;snowFailed=false;snowDrawn=0;
  }
  function drawSnow(mvp,dt,night){
    snowDrawn=0;
    const intensity=clamp(game.environment?.atmosphere?.snowfall??(game.weather==='snow'?1:0),0,1);
    if(indoor()||!(intensity>.004)||!ensureSnow())return;
    const walking=firstPerson(),reduced=typeof SofiaWalk!=='undefined'&&SofiaWalk.pose.reducedMotion;
    const count=Math.ceil(SNOW_LIMIT*(reduced ? .45 : 1)*(.18+.82*intensity));
    const s=snowPass,span=walking?8:clamp(cam.dist*1.13,5,85);
    const center=walking?camEye():[cam.tx,cam.ty,cam.tz];
    const focal=canvas.height/(2*Math.tan(cameraFov()*.5)*(cam.persp?1:cam.dist));

    gl.useProgram(s.pr);
    gl.uniformMatrix4fv(s.viewProjection,false,mvp);
    gl.uniform3f(s.center,center[0],center[1],center[2]);
    gl.uniform4f(s.volume,span,walking?4.1:Math.min(7,span*.52),focal,walking?1:0);
    gl.uniform2f(s.snowDrift,game.environment?.driftX||0,game.environment?.driftZ||0);
    gl.uniform4f(s.weather,game.vt||0,reduced ? .24 : 1,Math.min(1,intensity*3.4),reduced?1:0);
    gl.uniform3f(s.snowLight,.98-.38*night,.99-.32*night,1.-.21*night);
    gl.bindBuffer(gl.ARRAY_BUFFER,s.buf);
    gl.enableVertexAttribArray(s.seed);
    gl.vertexAttribPointer(s.seed,4,gl.FLOAT,false,0,0);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS,0,count);
    snowDrawn=count;drawCalls++;
    gl.depthMask(true);gl.disable(gl.BLEND);gl.disableVertexAttribArray(s.seed);
  }

  function pushWeather(dt, night) {
    const kind = (game && game.weather) || 'clear';
    const atmosphere=game&&game.environment&&game.environment.atmosphere||{};
    const rain=Number.isFinite(atmosphere.rain)?clamp(atmosphere.rain,0,1):(kind==='rain'?1:0);
    const snowfall=Number.isFinite(atmosphere.snowfall)?clamp(atmosphere.snowfall,0,1):(kind==='snow'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?clamp(atmosphere.storm,0,1):(kind==='storm'?1:0);
    const hasRibbons=rain+storm>.005&&ensureRainRibbons();
    const rainCount=hasRibbons?0:Math.round(460*(rain+storm));
    const snowCount=snowfall>.004&&!ensureSnow()?Math.round(520*snowfall):0;
    if(!rainCount&&!snowCount)return;
    const n=rainCount+snowCount;
    const R = 30;
    const t = performance.now() / 1000;
    const windMps=Number.isFinite(game?.environment?.windMps)?Math.max(0,game.environment.windMps):2;
    const windScale=Math.max(.15,Math.min(2,windMps/8));
    const dropCol = mix([.62, .72, .82], [.5, .6, .75], night);
    for (let i = 0; i < rainCount+snowCount; i++) {
      const a = i * 2.399963, rr = Math.sqrt((i + .5) / n) * R;
      const bx = cam.tx + Math.cos(a) * rr, bz = cam.tz + Math.sin(a) * rr;
      const snowParticle=i>=rainCount,fall=snowParticle?2.2:17,h=snowParticle?16:22;
      const y = h - ((t * fall + i * 1.37) % h);
      const sway = snowParticle ? Math.sin(t * 1.3 + i) * (.12+windScale*.18) : 0;
      if(snowParticle)instBox(bx+sway-.035,y-.035,bz-.035,bx+sway+.035,y+.035,bz+.035,[.95,.97,1]);
      else instBox(bx+sway-.012,y-.5,bz-.012,bx+sway+.012,y+.1,bz+.012,dropCol);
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
    const trio = [[instOff, instLoc.off, instOffA, 3], [instSize, instLoc.size, instSizeA, 3],
                  [instTint, instLoc.tint, instTintA, 3], [instYaw, instLoc.yaw, instYawA, 1]];
    for (const [b, l, arr, n] of trio) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0);
      ext.vertexAttribDivisorANGLE(l, 1);
    }
    drawCalls++;
    ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 36, instN);
    for (const l of [instLoc.off, instLoc.size, instLoc.tint, instLoc.yaw]) {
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
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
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
    let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (!ok && depth && depthTexOK) {
      gl.bindTexture(gl.TEXTURE_2D, sceneDepthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
      ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    }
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
        drift: gl.getUniformLocation(skyProg,'uCloudDrift'),mist:gl.getUniformLocation(skyProg,'uMist'),
        night: gl.getUniformLocation(skyProg, 'uNight'), time: gl.getUniformLocation(skyProg, 'uTime'),
        stars: gl.getUniformLocation(skyProg, 'uStars'), cloud: gl.getUniformLocation(skyProg, 'uCloud'), flash: gl.getUniformLocation(skyProg, 'uFlash'),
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
          ortho: gl.getUniformLocation(aoProg, 'uOrtho'), halfH: gl.getUniformLocation(aoProg, 'uHalfH'),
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
    drawCalls++;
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
    const tanH = Math.tan(cameraFov() / 2);
    gl.useProgram(skyProg);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform3f(skyLoc.top, sk.top[0], sk.top[1], sk.top[2]);
    gl.uniform3f(skyLoc.low, sk.low[0], sk.low[1], sk.low[2]);
    gl.uniform3f(skyLoc.sunDir, sk.celestial[0], sk.celestial[1], sk.celestial[2]);
    gl.uniform3f(skyLoc.sunCol, sun.col[0]*1.4*sk.disc,sun.col[1]*1.4*sk.disc,sun.col[2]*1.4*sk.disc);
    gl.uniform1f(skyLoc.mist,sk.haze);
    gl.uniform3f(skyLoc.fwd, fwd[0], fwd[1], fwd[2]);
    gl.uniform3f(skyLoc.right, rx, ry, rz);
    gl.uniform3f(skyLoc.up, ux, uy, uz);
    gl.uniform2f(skyLoc.tan, tanH * aspect, tanH);
    gl.uniform1f(skyLoc.night, sk.night);
    gl.uniform1f(skyLoc.time, time);
    gl.uniform2f(skyLoc.drift,game.environment?.driftX||0,game.environment?.driftZ||0);
    gl.uniform1f(skyLoc.cloud, cloud);
    const kind=(game&&game.weather)||'clear',atmosphere=game&&game.environment&&game.environment.atmosphere||{};
    const rain=Number.isFinite(atmosphere.rain)?atmosphere.rain:(kind==='rain'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?atmosphere.storm:(kind==='storm'?1:0);
    gl.uniform1f(skyLoc.stars,1-Math.max(0,Math.min(1,Math.max(rain,storm))));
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
    gl.uniform1f(aoLoc.near, cameraNear());
    gl.uniform1f(aoLoc.far, cameraFar());
    gl.uniform1f(aoLoc.tan, Math.tan(cameraFov() / 2));
    gl.uniform1f(aoLoc.ortho, cam.persp ? 0 : 1);
    gl.uniform1f(aoLoc.halfH, Math.tan(cameraFov() / 2) * cam.dist);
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
    // AO samples only opaque scene depth. Restore the scene target so later
    // translucent actors blend into sceneTex before bloom/composite.
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget);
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
    // Limit light bleed from wide, bright snow fields in daytime.
    const frost=indoor()?0:clamp(game.environment?.snow||0,0,1);
    gl.uniform1f(postLoc.bloomK, .55 + night * .75-.36*frost*(1-night));
    gl.uniform1f(postLoc.time, time);
    gl.uniform1f(postLoc.vig, .30);
    gl.uniform1f(postLoc.expose, 1.0);
    fullscreen(postProg, postLoc.pos);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  }

  // Compare complete windows so an isolated shader compile or frame
  // spike cannot switch tiers. Recovery needs four times the evidence.
  let qualityIntervals=null,qualityCpu=null,qualitySamples=0,lastSubmitMs=0;
  let qualityWindow=null;
  function resetQualityWindow(){
    qualityIntervals?.clear();qualityCpu?.clear();
    qualitySamples=lastSubmitMs=slowResolution=fastResolution=slowFrames=slowBump=0;
    qualityWindow=null;
  }
  function noteFrame(ms) {
    if(!Number.isFinite(ms)||ms<=0||ms>=1000)return frameMs;
    frameMs = frameMs * .92 + ms * .08;
    if(performance.now()-bootT<2500||quality!=='auto')return frameMs;
    qualityIntervals??=SofiaPerf.series(45);
    qualityCpu??=SofiaPerf.series(45);
    qualityIntervals.add(ms);
    qualityCpu.add(lastSubmitMs);
    if(++qualitySamples===45){
      const interval=qualityIntervals.summary().p95,cpu=qualityCpu.summary().p95;
      qualityWindow={intervalP95Ms:interval,submitP95Ms:cpu};
      qualityIntervals.clear();qualityCpu.clear();qualitySamples=0;
      slowResolution=interval>40||cpu>32||frameMs>34?slowResolution+1:0;
      fastResolution=interval<25&&cpu<18&&frameMs<21?fastResolution+1:0;
      if(slowResolution>=2){
        resolutionCap=Math.max(1,resolutionCap-.25);
        slowResolution=0;
      }else if(fastResolution>=8){
        // Restore only effects removed by the performance watchdog.
        // Leave failed hardware paths and explicit overrides alone.
        if(autoBumpOff){bump=true;autoBumpOff=false;}
        else if(autoPostOff&&rung<2&&postProg){postOK=true;autoPostOff=false;}
        else resolutionCap=Math.min(1.5,resolutionCap+.25);
        fastResolution=0;
      }
    }
    if (postOK && frameMs > 32) { if (++slowFrames > 120) { autoPostOff=true;postOK = false; slowFrames = 0; } }
    else slowFrames = 0;
    /* the relief is the last thing to go on a phone that cannot hold the
       frame rate: a flat wall costs nothing and beats a stuttering one */
    if (bump && frameMs > 40) { if (++slowBump > 180) { autoBumpOff=true;bump = false; slowBump = 0; } }
    else slowBump = 0;
    return frameMs;
  }

  // The default WebGL drawing buffer is transient. Copy the completed
  // composite synchronously on request, before the browser presents it.
  // Keep the normal frame path free of readbacks and extra render passes.
  let streetFrame=null;
  function captureStreetFrame(signal){
    if(streetFrame||!raf||!firstPerson()||SofiaWalk.room||SofiaWalk.ride||
       document.hidden||signal?.aborted||!gl||gl.isContextLost())return Promise.resolve(null);
    return new Promise(resolve=>{
      const cancel=()=>finish(null);
      function finish(image){
        if(streetFrame?.finish!==finish)return;
        streetFrame=null;clearTimeout(timer);
        document.removeEventListener('visibilitychange',cancel);
        signal?.removeEventListener('abort',cancel);
        resolve(image);
      }
      const timer=setTimeout(cancel,6000);
      streetFrame={finish};
      document.addEventListener('visibilitychange',cancel);
      signal?.addEventListener('abort',cancel,{once:true});
    });
  }
  function copyStreetFrame(request){
    let image=null;
    try{
      if(firstPerson()&&!SofiaWalk.room&&!SofiaWalk.ride&&!gl.isContextLost()&&canvas.width&&canvas.height){
        const copy=document.createElement('canvas');
        const scale=Math.min(1,2560/Math.max(canvas.width,canvas.height));
        copy.width=Math.max(1,Math.round(canvas.width*scale));
        copy.height=Math.max(1,Math.round(canvas.height*scale));
        copy.getContext('2d',{alpha:false}).drawImage(canvas,0,0,copy.width,copy.height);
        image=copy;
      }
    }catch(e){/* An allocation failure must not stop the actual game. */}
    request.finish(image);
  }
  let drawCalls=0,perfView=null;
  function frame() {
    raf=0;
    // Do not schedule an orphaned RAF when the context failed.
    if(!prog||!loc)return;
    raf=requestAnimationFrame(frame);
    if(document.hidden){lastFrameT=0;resetQualityWindow();return;}
    const now=performance.now(),view=firstPerson()?'walking':'overview';
    if(perfView!==view){resetQualityWindow();lastFrameT=0;if(perfView)SofiaPerf.pause(perfView);perfView=view;}
    const delta=lastFrameT?now-lastFrameT:1000/60;
    if(delta>=1000)resetQualityWindow();
    else if(lastFrameT)noteFrame(delta);
    lastFrameT=now;drawCalls=0;rainRibbonLastCount=0;
    // The first static build can precede timetable initialization.
    // Once the paths arrive, refresh only the affected near chunks.
    if(!trolleyNetwork&&typeof Drivers!=='undefined'&&Drivers.routes)rebuildQueued=true;
    prepareOuter(now);
    try{paintFrame(now,Math.min(.1,Math.max(0,delta/1000)));}
    catch(e){report('frame',e);stop();if(onFallback)onFallback('frame failed');}
    finally{lastSubmitMs=performance.now()-now;SofiaPerf.record(view,now,lastSubmitMs,{
      qualityWindow,resolutionCap:quality==='low'?1:resolutionCap,
      drawCalls,staticVertices:indoor()?(venueCache?.buffer?venueCache.length/10:0):cityVerts(),dynamicVertices:(dynV.length+fadeV.length)/10+pedN/10+(pedStats.gpuVertices||0),
      rebuildMs:lastBuildMs,canvas:[canvas.width,canvas.height],pedestrians:{...pedStats}});}
  }
  function paintFrame(now,dt){
    if (!rebuildQueued && gl && chunks.size) {
      for (const c of chunks.values()) {
        if (c.lod !== undefined && c.lod !== lodWanted(c, cam.tx, cam.tz)) { rebuildQueued = true; break; }
      }
    }
    if (rebuildQueued) { rebuildQueued = false; if (gl) { try { build(); } catch (e) { report('build', e); } } }
    const aspect = resize();
    const sk = sky();
    prepareNightLampUniforms(sk.night,dt);
    const kind = (game && game.weather) || 'clear';

    /* a storm now and then lights the whole sky for a moment */
    flash = renderer && Number.isFinite(renderer.flash) ? renderer.flash : 0;
    const lift = (typeof SofiaWalk !== 'undefined' && SofiaWalk.pose.reducedMotion) ? 0 : flash * .85;
    /* a little blue moonlight keeps the night readable without lifting the fog */
    const moon = sk.night * .11;
    const sunC = [sun.col[0] * 1.12 + lift + moon, sun.col[1] * 1.12 + lift + moon, sun.col[2] * 1.12 + lift + moon * 1.5];

    /* draw the city into a texture, then grade it: the sky pass, the bloom and
       the filmic curve all live in that composite. If the device cannot make
       the targets, fall back to drawing straight to the canvas. */
    const target = quality!=='low' && postOK && ensurePost(canvas.width, canvas.height) ? sceneFBO : null;
    sceneTarget = target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(sk.low[0] + lift * .5, sk.low[1] + lift * .5, sk.low[2] + lift * .5, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const eye = camEye();
    const mvp = camMatrix(canvas.width, canvas.height);

    /* the street first: the shadow pass draws it too */
    instN = 0; instOffA.length = 0; instSizeA.length = 0; instTintA.length = 0; instYawA.length = 0;
    actors();
    if (ext&&!indoor()) {
      let i = 0;
      for (const p of renderer.peds) {
        if (p.state === 'inside' || p.state === 'dormant' || p.gone || hiddenBoarder(p)) continue;
        // actors() already emitted procedural walkers in street-level mode.
        if (firstPerson() || PED_SHEET.ready >= PED_SHEET.n) continue;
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
    if (!indoor()&&(shadowFrame++ & 1) === 0) shadowPass();

    /* the sky: a shader that paints the gradient, the sun, the clouds and the
       stars from the same clock the city is lit by */
    const tsec = performance.now() * .001;
    if (skyProg) drawSky(sk, eye, lift, cloudCover(kind), game.vt||0);

    /* the city, then the people in it */
    gl.enable(gl.DEPTH_TEST);
    const wetAmt = Math.max(0, Math.min(1, (game && game.environment && game.environment.wet) || 0));
    const setActorUniforms=l=>{
    gl.uniform1f(l.flat, 0);
    gl.uniformMatrix4fv(l.mvp, false, mvp);
    gl.uniformMatrix4fv(l.lightVP, false, lightVP);
    gl.uniform3f(l.sun, sun.dir[0], sun.dir[1], sun.dir[2]);
    gl.uniform3f(l.sunCol, sunC[0], sunC[1], sunC[2]);
    /* less bounce than before: a strong key and a soft fill are what make a
       low-poly city read as modelled rather than painted */
    /* a wall in shadow still catches a lot of sky in a city; at .17 it went
       grey and every facade read as the same muddy colour */
    const amb = .17 * (1 - sk.night * .62);
    gl.uniform3f(l.sky, sk.top[0] * .52 + amb, sk.top[1] * .52 + amb, sk.top[2] * .52 + amb);
    gl.uniform3f(l.ground, .26 - sk.night * .12, .26 - sk.night * .12, .21 - sk.night * .1);
    gl.uniform3f(l.eye, eye[0], eye[1], eye[2]);
    const atmosphere=game&&game.environment&&game.environment.atmosphere||{};
    const fog=Number.isFinite(atmosphere.fog)?atmosphere.fog:(kind==='fog'?1:0);
    const snowfall=Number.isFinite(atmosphere.snowfall)?atmosphere.snowfall:(kind==='snow'?1:0);
    const rain=Number.isFinite(atmosphere.rain)?atmosphere.rain:(kind==='rain'?1:0);
    const storm=Number.isFinite(atmosphere.storm)?atmosphere.storm:(kind==='storm'?1:0);
    const fogTint=sk.low;
    gl.uniform3f(l.fogCol,fogTint[0]+lift*.3,fogTint[1]+lift*.3,fogTint[2]+lift*.3);
    gl.uniform1f(l.fogK,1+2.2*fog+1.1*snowfall+.7*Math.max(rain,storm));
    const snowAmt = clamp((game && game.environment && game.environment.snow) || 0,0,1);
    if (l.snow) gl.uniform1f(l.snow, snowAmt);
    if (l.snowfall) gl.uniform1f(l.snowfall, indoor()?0:snowfall);
    if (l.wet) gl.uniform1f(l.wet, wetAmt);
    if(l.rainImpact){
      const impacts=quality!=='low'&&firstPerson()&&!indoor()&&!SofiaWalk.pose.reducedMotion;
      gl.uniform2f(l.rainImpact,((game.vt||0)*1.6)%1,impacts?Math.max(rain*.72,storm):0);
    }
    gl.uniform1f(l.night, sk.night);
    if(l.alpha)gl.uniform1f(l.alpha,1);
    if(l.localNightLamps)gl.uniform4fv(l.localNightLamps,nightLampUniforms);
    gl.uniform1f(l.shadowOn, shadowOK ? 1 : 0);
    gl.uniform2f(l.shadowTexel, 1 / shadowSize, 1 / shadowSize);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.uniform1i(l.shadow, 0);
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, bumpTex ? bumpTex[i] : null);
    }
    gl.uniform1i(l.brick, 1);
    gl.uniform1i(l.stone, 2);
    gl.uniform1i(l.tile, 3);
    gl.uniform1f(l.bump, quality!=='low' && bump ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    };
    gl.useProgram(prog);setActorUniforms(loc);setCanopyWind(loc.canopy);
    if(!indoor())drawCity(eye);
    else{
      gl.uniform3f(loc.sky,.79,.68,.57);
      gl.uniform3f(loc.ground,.41,.38,.35);
      gl.uniform3f(loc.sunCol,.36,.33,.31);
      gl.uniform3f(loc.sun,-.4,.8,.44);
      gl.uniform1f(loc.snow,0);gl.uniform1f(loc.snowfall,0);gl.uniform1f(loc.wet,0);gl.uniform1f(loc.night,0);
    }
    /* the people and the cars of the street are painted, not built: a brick
       course wrapped round a coat reads as stripes */
    if (loc.bump) gl.uniform1f(loc.bump, 0);
    if (loc.actor) gl.uniform1f(loc.actor, indoor()?(SofiaWalk.room.area==="flat"?4:SofiaWalk.room.venue&&Venues.performance(SofiaWalk.room.entry.style)?(SofiaWalk.room.order?6:5):3):1);
    if(indoor()&&SofiaWalk.room.venue&&venueCache?.buffer)bind(venueCache.buffer,venueCache.length);
    bind(dbuf, dynV.length);
    if (pedN){gl.uniform1f(loc.actor,2);bind(pedVBO, pedN);}
    if (loc.actor) gl.uniform1f(loc.actor, 0);
    drawGpuPeds(setActorUniforms);
    drawGpuSkins(setActorUniforms);
    drawInstanced(mvp, sk);
    if(!indoor())shopSigns();
    drawDecals(mvp);
    drawPedSprites(mvp);
    drawVehicleSprites(mvp);

    /* grade it and hand it to the screen */
    if (target) {
      if (rung === 0) aoPass();
      drawFadedTraffic(setActorUniforms);
      drawFadeDecals(mvp);
      drawRainRibbons(mvp);
      drawSnow(mvp,dt,sk.night);
      drawRideCabin(setActorUniforms);
      bloomPass(sk.night);
      composite(sk.night, tsec);
    } else {drawFadedTraffic(setActorUniforms);drawFadeDecals(mvp);drawRainRibbons(mvp);drawSnow(mvp,dt,sk.night);drawRideCabin(setActorUniforms);}
    probe(now);
    if(streetFrame)copyStreetFrame(streetFrame);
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
    const halfH = Math.tan(cameraFov() / 2) * cam.dist, halfW = halfH * (w / h);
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
    cam.tx = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tx));
    cam.tz = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tz));
    return cam;
  }

  /* pinch and wheel: the ground point under the fingers stays under them */
  function zoomAt(f, px, py) {
    const before = groundAt(px, py);
    cam.dist = Math.max(10, Math.min(96, cam.dist / Math.max(.05, f)));
    const after = groundAt(px, py);
    if (before && after) {
      cam.tx = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tx - (after.x - before.x)));
      cam.tz = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tz - (after.z - before.z)));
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
      cam.tx = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tx));
      cam.tz = Math.max(outerNetwork?OuterStreets.min:-24, Math.min(outerNetwork?OuterStreets.max:GRID + 24, cam.tz));
    };

    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(firstPerson())return;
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
      if(firstPerson()){
        if(pts.size===1)SofiaWalk.look(e.clientX-p.x,e.clientY-p.y);
        p.x=e.clientX;p.y=e.clientY;return;
      }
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
      if(firstPerson())return;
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
      if(firstPerson())return;
      const r = box();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  function start(g, r) {
    game = g;
    renderer = r;
    startedAt = performance.now();
    probeAt = 0;
    canvas = canvas || document.getElementById('gl3d');
    if (!canvas) return false;
    if (!contextLossListenerInstalled) {
      canvas.addEventListener('webglcontextlost', () => {
        fault = 'WebGL context lost';
        try { if (onFallback && raf) onFallback(fault); }
        finally { if (raf) stop(); }
      });
      contextLossListenerInstalled = true;
    }
    // A lost context cannot reuse its old GPU resources. Stay on the 2D board.
    if (gl && gl.isContextLost()) { fault = 'WebGL context lost'; return false; }
    if (!canvas || !prog) {
      canvas = canvas || document.getElementById('gl3d');
      gl = gl || canvas.getContext('webgl', { antialias: true, alpha: false });
      if (!gl) return false;
      shaderLogs = [];
      depthTexOK = !!gl.getExtension('WEBGL_depth_texture');
      fragmentUniformLimit=gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS)||0;
      // Four local light vectors need headroom beyond the ES 2.0 minimum.
      // Low-uniform GPUs keep the existing night shader and all other effects.
      localNightLightingSupported=fragmentUniformLimit>=22;
      const frameFragmentSource=localNightLightingSupported?FRAG:fragmentWithoutNightLamps(FRAG);
      prog = gl.createProgram();let cityVert=null,cityFrag=null,cityVertAttached=false,cityFragAttached=false;
      try {
        cityVert=shader(gl.VERTEX_SHADER,VERT);cityFrag=shader(gl.FRAGMENT_SHADER,frameFragmentSource);
        gl.attachShader(prog,cityVert);cityVertAttached=true;gl.attachShader(prog,cityFrag);cityFragAttached=true;gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          const log = gl.getProgramInfoLog(prog) || 'link failed';
          shaderLogs.push('city: ' + log.slice(0, 300));
          console.error('3D shader link failed', log);
          gl.deleteProgram(prog);prog=null;return false;
        }
      } catch(e) { if(prog){if(cityVertAttached)gl.detachShader(prog,cityVert);if(cityFragAttached)gl.detachShader(prog,cityFrag);cityVertAttached=cityFragAttached=false;gl.deleteProgram(prog);prog=null;}throw e; }
      finally {if(cityVertAttached&&prog)gl.detachShader(prog,cityVert);if(cityFragAttached&&prog)gl.detachShader(prog,cityFrag);if(cityVert)gl.deleteShader(cityVert);if(cityFrag)gl.deleteShader(cityFrag);}
      loc = {
        mvp: gl.getUniformLocation(prog, 'uMVP'), sun: gl.getUniformLocation(prog, 'uSun'),
        sunCol: gl.getUniformLocation(prog, 'uSunCol'), sky: gl.getUniformLocation(prog, 'uSky'),
        ground: gl.getUniformLocation(prog, 'uGround'), eye: gl.getUniformLocation(prog, 'uEye'),
        flat: gl.getUniformLocation(prog, 'uFlat'), fogCol: gl.getUniformLocation(prog, 'uFogCol'),
        night: gl.getUniformLocation(prog, 'uNight'),
        localNightLamps: gl.getUniformLocation(prog, 'uNightLamps[0]'),
        lightVP: gl.getUniformLocation(prog, 'uLightVP'),
        canopy: gl.getUniformLocation(prog,'uCanopyWind'),
        shadow: gl.getUniformLocation(prog, 'uShadow'),
        shadowOn: gl.getUniformLocation(prog, 'uShadowOn'),
        shadowTexel: gl.getUniformLocation(prog, 'uShadowTexel'),
        fogK: gl.getUniformLocation(prog, 'uFogK'),
        snow: gl.getUniformLocation(prog, 'uSnow'), snowfall: gl.getUniformLocation(prog,'uSnowfall'), wet: gl.getUniformLocation(prog, 'uWet'),rainImpact:gl.getUniformLocation(prog,'uRainImpact'),
        brick: gl.getUniformLocation(prog, 'uBrick'), stone: gl.getUniformLocation(prog, 'uStone'),
        tile: gl.getUniformLocation(prog, 'uTile'), bump: gl.getUniformLocation(prog, 'uBump'),
        actor: gl.getUniformLocation(prog, 'uActor'),
        alpha: gl.getUniformLocation(prog, 'uAlpha'),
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
        const pr=gl.createProgram();let vert=null,frag=null,linked=false,vertAttached=false,fragAttached=false;
        try {
          vert=shader(gl.VERTEX_SHADER,vs);frag=shader(gl.FRAGMENT_SHADER,fs);
          gl.attachShader(pr,vert);vertAttached=true;gl.attachShader(pr,frag);fragAttached=true;gl.linkProgram(pr);
          if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
            const log = gl.getProgramInfoLog(pr) || 'link failed';
            shaderLogs.push('link: ' + log.slice(0, 300));
            throw new Error(log);
          }
          linked=true;return pr;
        } finally {
          if(vertAttached)gl.detachShader(pr,vert);if(fragAttached)gl.detachShader(pr,frag);
          if(vert)gl.deleteShader(vert);if(frag)gl.deleteShader(frag);
          if(!linked&&pr)gl.deleteProgram(pr);
        }
      };
      try {
        depthProg = link(DEPTH_VERT, DEPTH_FRAG);
        depthLoc = {
          canopy: gl.getUniformLocation(depthProg,'uCanopyWind'),
          lightVP: gl.getUniformLocation(depthProg, 'uLightVP'),
          pos: gl.getAttribLocation(depthProg, 'aPos'),
          em: gl.getAttribLocation(depthProg, 'aEm'),
          dynamic: gl.getUniformLocation(depthProg, 'uDynamic')
        };
        instProg = link(INST_VERT, INST_FRAG);
        instLoc = {
          mvp: gl.getUniformLocation(instProg, 'uMVP'), sun: gl.getUniformLocation(instProg, 'uSun'),
          sunCol: gl.getUniformLocation(instProg, 'uSunCol'), sky: gl.getUniformLocation(instProg, 'uSky'),
          ground: gl.getUniformLocation(instProg, 'uGround'), flat: gl.getUniformLocation(instProg, 'uFlat'),
          pos: gl.getAttribLocation(instProg, 'aPos'), nrm: gl.getAttribLocation(instProg, 'aNrm'),
          off: gl.getAttribLocation(instProg, 'aOff'), size: gl.getAttribLocation(instProg, 'aSize'),
          tint: gl.getAttribLocation(instProg, 'aTint'), yaw: gl.getAttribLocation(instProg, 'aYaw')
        };
        setupPost();
        pedSpriteProg = link(PED_SPRITE_VERT, PED_SPRITE_FRAG);
        pedSpriteLoc = {
          mvp: gl.getUniformLocation(pedSpriteProg, 'uMVP'),
          tex: gl.getUniformLocation(pedSpriteProg, 'uTex'),
          tint: gl.getUniformLocation(pedSpriteProg, 'uTint'),
          shade: gl.getUniformLocation(pedSpriteProg, 'uShade'),
          pos: gl.getAttribLocation(pedSpriteProg, 'aPos'),
          uv: gl.getAttribLocation(pedSpriteProg, 'aUv')
        };
        decalProg = link(DECAL_VERT, DECAL_FRAG);
        decalLoc = {
          mvp: gl.getUniformLocation(decalProg, 'uMVP'),
          tex: gl.getUniformLocation(decalProg, 'uTex'), alpha:gl.getUniformLocation(decalProg,'uAlpha'),
          night: gl.getUniformLocation(decalProg, 'uNight'),
          pos: gl.getAttribLocation(decalProg, 'aPos'),
          uv: gl.getAttribLocation(decalProg, 'aUv')
        };
        decalBuf = gl.createBuffer();
        DECAL.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, DECAL.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, decalAtlas());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        shadowOK = setupShadow();
        ext = gl.getExtension('ANGLE_instanced_arrays');
        if (ext) unitBox(); else ext = null;
      } catch (e) {
        console.warn('3D extras unavailable', e);
        depthProg = null; instProg = null; ext = null; shadowOK = false;
      }
      // Optional shader: failure must not disable the CPU city or actor path.
      try{
        if(gl.getParameter(gl.MAX_VERTEX_ATTRIBS)>=8){
          pedGpuProg=link(PED_GPU_VERT,frameFragmentSource);pedGpuLoc={};
          const uniformKeys={mvp:'uMVP',sun:'uSun',sunCol:'uSunCol',sky:'uSky',ground:'uGround',eye:'uEye',flat:'uFlat',fogCol:'uFogCol',night:'uNight',lightVP:'uLightVP',shadow:'uShadow',shadowOn:'uShadowOn',shadowTexel:'uShadowTexel',fogK:'uFogK',snow:'uSnow',snowfall:'uSnowfall',wet:'uWet',brick:'uBrick',stone:'uStone',tile:'uTile',bump:'uBump',actor:'uActor',alpha:'uAlpha',blend:'uPoseBlend',origin:'uPoseOrigin',yaw:'uPoseYaw',scale:'uPoseScale'};
          for(const [k,n] of Object.entries(uniformKeys))pedGpuLoc[k]=gl.getUniformLocation(pedGpuProg,n);
          pedGpuLoc.localNightLamps=gl.getUniformLocation(pedGpuProg,'uNightLamps[0]');
          const attrs={pos:'aPos',nrm:'aNrm',col:'aCol',em:'aEm',nextPos:'aNextPos',nextNrm:'aNextNrm',idlePos:'aIdlePos',idleNrm:'aIdleNrm'};
          for(const [k,n] of Object.entries(attrs)){pedGpuLoc[k]=gl.getAttribLocation(pedGpuProg,n);if(pedGpuLoc[k]<0)throw Error('missing pose attribute '+n);}
          pedGpuCache=SofiaPoseCache.create(a=>{const b=gl.createBuffer();if(!b)return null;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);return b;},b=>gl.deleteBuffer(b));
        }
      }catch(e){if(pedGpuProg)gl.deleteProgram(pedGpuProg);pedGpuProg=null;pedGpuLoc=null;pedGpuCache=null;console.warn('GPU pose blending unavailable; CPU fallback',e);}
      // Uniform-limited WebGL1 implementations keep the identical CPU path.
      try{
        if(gl.getParameter(gl.MAX_VERTEX_ATTRIBS)>=6&&gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)>=128){
          pedSkinProg=link(PED_SKIN_VERT,frameFragmentSource);pedSkinLoc={};
          const uniformKeys={mvp:'uMVP',sun:'uSun',sunCol:'uSunCol',sky:'uSky',ground:'uGround',eye:'uEye',flat:'uFlat',fogCol:'uFogCol',night:'uNight',lightVP:'uLightVP',shadow:'uShadow',shadowOn:'uShadowOn',shadowTexel:'uShadowTexel',fogK:'uFogK',snow:'uSnow',snowfall:'uSnowfall',wet:'uWet',brick:'uBrick',stone:'uStone',tile:'uTile',bump:'uBump',actor:'uActor',alpha:'uAlpha',origin:'uPoseOrigin',yaw:'uPoseYaw',scale:'uPoseScale',bones:'uBones[0]'};
          for(const [k,n] of Object.entries(uniformKeys))pedSkinLoc[k]=gl.getUniformLocation(pedSkinProg,n);
          pedSkinLoc.localNightLamps=gl.getUniformLocation(pedSkinProg,'uNightLamps[0]');
          if(pedSkinLoc.bones===null)throw Error('missing skeletal palette');
          const attrs={pos:'aPos',nrm:'aNrm',col:'aCol',em:'aEm',joints:'aJoints',weights:'aWeights'};
          for(const [k,n] of Object.entries(attrs)){pedSkinLoc[k]=gl.getAttribLocation(pedSkinProg,n);if(pedSkinLoc[k]<0)throw Error('missing skin attribute '+n);}
          if(!pedGpuCache)pedGpuCache=SofiaPoseCache.create(a=>{const b=gl.createBuffer();if(!b)return null;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);return b;},b=>gl.deleteBuffer(b));
        }
      }catch(e){if(pedSkinProg)gl.deleteProgram(pedSkinProg);pedSkinProg=null;pedSkinLoc=null;console.warn('GPU bone skinning unavailable; CPU fallback',e);}
      if (!orbitDone) { gestures(); orbitDone = true; }
      loadPedSheets();
      // Vehicle meshes do not require baked textures.
    }
    if (!prog) return false;
    build();
    resize();
    bootT = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    releaseVenue();
    clearRidePanel();
    if(gl&&!gl.isContextLost())for(const c of outerBuffers.values())gl.deleteBuffer(c.buf);
    outerBuffers.clear();
    if(gl&&!gl.isContextLost())for(const t of outerTrim.values())gl.deleteBuffer(t.buf);
    outerTrim.clear();
    exitFirstPerson();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;lastFrameT=0;
    wheelPoseScratch.clear();
    if(perfView)SofiaPerf.pause(perfView);perfView=null;
    gpuPeds.length=0;gpuSkins.length=0;if(pedGpuCache)pedGpuCache.clear();SofiaActorAssets.registry.clear();SofiaActorAssets.closeRegistry.clear();
    releaseFadeBuffer();
    releaseRainRibbons();
    releaseSnow();
  }

  return {
    start, stop, enterFirstPerson, exitFirstPerson, captureStreetFrame,
    updateFirstPerson:updateWalkCamera,
    get firstPerson(){return firstPerson();},
    get signalSelfDepthPrepass(){return signalSelfDepthPrepass;},
    set signalSelfDepthPrepass(value){signalSelfDepthPrepass=!!value;},
    get walkPose(){return firstPerson()?SofiaWalk.pose:null;},
    rebuild(force) {
      if (!gl) return;
      if (force) { roadHashRevision = -1; roadHashes.clear(); for (const c of chunks.values()) { c.sig = null; c.gsig = null; } }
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
    setTarget(x, y) { if(firstPerson())return;cam.tx = x; cam.tz = y; cam.ty = 1.2; },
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
    get outerDestinations(){return outerDestinations;},
    nearbyOuterStreets(x,y,r,visit){outerNetwork?.nearby(x,y,r,visit);},
    async loadWalkingMap(){
      if(!outerNetwork)connectOuter(await CityMap.loadWorld());
    },
    exploreCity(data,east,south){
      if(!raf||firstPerson()||!Number.isFinite(east)||!Number.isFinite(south))return false;
      connectOuter(data);
      cam.tx=48+east/WorldScale.metresPerTile;
      cam.tz=48+south/WorldScale.metresPerTile;
      cam.dist=36;
      return true;
    },
    focusCity() {
      if(firstPerson()){SofiaWalk.recenter();return;}
      /* a brand-new player should open on the plot the game is pointing at,
         not on a fit of the whole district: the boulevards and the free
         plots around the start are what the first build needs */
      if (game && game.startPlot && game.tutorial < 2) {
        cam.tx = game.startPlot.x + game.startPlot.w / 2;
        cam.tz = game.startPlot.y + game.startPlot.h / 2;
        cam.ty = 1.2;
        cam.pitch = ISO_PITCH;
        cam.yaw = ISO_YAW;
        cam.dist = 24;
        return;
      }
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
      if(firstPerson())return cam.pitch;
      const steps = [.82, 1, 1.18].map(v => Math.asin(Math.min(.95, .5 * v)));
      const i = steps.findIndex(v => Math.abs(v - cam.pitch) < .03);
      cam.pitch = steps[(i + 1) % steps.length];
      return cam.pitch;
    },
    /* the +/- buttons and a pinch both end up here */
    zoom(f) {
      if(firstPerson())return cam.dist;
      cam.dist = Math.max(10, Math.min(96, cam.dist * f));
      return cam.dist;
    },
    panScreen, zoomAt, groundAt,
    /* what the fingers are doing, for the tests */
    gesture() { return { pointers: gPts.size, pinch: !!gPinch, drag: !!gDrag, dist: cam.dist }; },
    /* fetch one landmark mesh; resolves with the model, or null if it has none */
    loadModel(type) { return wantModel(type); },
    /* the graded path can be turned off, for a slow device or an A/B look */
    get quality(){return quality;},
    set quality(value){setQuality(value);},
    get post() { return quality!=='low'&&postOK; },
    set post(on) { autoPostOff=false;postOK = !!on && !!postProg; slowFrames = 0; },
    /* screen-space ambient occlusion, and whether this device can do it */
    get ssao() { return ssao; },
    set ssao(v) { ssao = !!v; },
    get ssaoSupported() { return ssaoOK; },
    /* the wall relief (brick, plaster, roof tiles): off costs no tap at all */
    get bump() { return bump; },
    set bump(v) { autoBumpOff=false;bump = !!v; },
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
        renderer, vendor, glver,rideDisplay:ridePanel?.info?{...ridePanel.info}:null,
        rung, probeDone, probeSpreads, fault, logs: shaderLogs.slice(0, 6),
        ok: !!loc, quality, resolutionCap:quality==='low'?1:resolutionCap, postOK:quality!=='low'&&postOK, ssaoOK, depthTexOK, shadowOK: !!shadowOK, instanced: !!ext,
        chunks: chunks.size, verts: cityVerts(),
        canvas: canvas ? [canvas.width, canvas.height] : null,
        dpr: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1,
        lastBuild: lastBuildMs,
        performance:SofiaPerf.report(),importedAssets:SofiaActorAssets.registry.stats(),closePeople:SofiaActorAssets.closeRegistry.stats(),gpuPose:{ready:!!pedGpuCache,skinReady:!!pedSkinProg,...(pedGpuCache?pedGpuCache.stats():{})},
        traffic:{...lastTraffic},crowd:{...lastCrowd,rig:{...pedStats}},
        snow:{flakes:snowDrawn,limit:SNOW_LIMIT,ready:!!snowPass,failed:snowFailed},
        localNightLighting:{available:localNightLightingSupported,fragmentUniforms:fragmentUniformLimit,sources:nightLampSources.length,active:activeNightLampCount,porches:activePorchCount,limit:LOCAL_NIGHT_LAMP_COUNT},
        scale:{metresPerTile:WorldScale.metresPerTile,eyeHeight:WorldScale.eyeHeight,walkingRadius:WorldScale.walkingRadius,pedestrianMeshScale:WorldScale.pedestrianMeshScale,profile:'street-actor-v2'},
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
        city: totalV / 10, street: (dynV.length+fadeV.length) / 10, fadingRoad:fadeV.length/10, shadows: shadowTris, chunks: chunks.size,
        lastBuild, models: Object.keys(MODELS),
        rainRibbons:rainRibbonLastCount,
        triangles: totalV / 10 / 3,
        shadowMap: shadowOK, shadowSize, instanced: instN, instancing: !!ext,
        crowd: {...lastCrowd,rig:{...pedStats}}, traffic: lastTraffic,
        network: netVerts
      };
    },
    /* the traffic as the sprite pass sees it, for the suite */
    get fleet() {
      const list = typeof Drivers !== 'undefined' ? Drivers.fleet : (renderer ? renderer.cars : []);
      return list.map(c => ({
        kind: c.kind || 'sedan',
        size: VehicleGeometry.size(c.kind).l*2,
        baked: false, representation:'mesh',variant:SofiaVehicles.variant(c.kind,c.variant).id
      }));
    },
    /* the buses on the OSM lines, from the same state the board draws */
    get buses() {
      return (typeof Drivers !== 'undefined' ? Drivers.visibleBuses : []).map(b => ({
        num:b.num, kind:b.kind||'bus', source:b.source||'sim', atStop:b.wait>0, bay: +(b.bay || 0).toFixed(2)
      }));
    },
    /* whether the crowd is in coats, for the suite */
    get cold() { return coldOut(); },
    /* what the tramway put on the glass this frame, for the suite */
    get tramway() {
      return {
        trams: typeof Trams === 'undefined' ? 0 : Trams.list().length,
        signals: lastSignals, signalSource:Drivers.signalSource, signalFade:lastSignalFadeInfo.slice(), signalLensStats:{...lastSignalLensStats}, plates: lastDecalVerts,
        atlas: DECAL.map.size, rails: typeof TRAM_RAILS === 'undefined' ? 0 : TRAM_RAILS.length,fadeDecals:lastFadeDecalVerts
      };
    },
    get ready() { return !!(gl && totalV); }
  };
})();
