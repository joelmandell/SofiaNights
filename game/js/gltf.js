/* glTF 2.0 reader for the landmark models.
 *
 * The city is built from boxes in render3d.js because it has to stay inside a
 * phone's frame budget. Landmarks are different: there are a handful of them,
 * the player saves up for one, and a dome has to be round. Those are authored
 * as .glb files by tools/make-landmarks.py and read here.
 *
 * Only what the renderer needs is supported: one scene, one mesh, one
 * primitive, POSITION / NORMAL / COLOR_0 plus the optional _EMISSIVE attribute
 * the generator writes (glTF reserves the underscore prefix for exactly this).
 */
const SofiaGltf = (() => {
  const cache = new Map();

  const TYPES = {
    5126: [Float32Array, 4], 5125: [Uint32Array, 4],
    5123: [Uint16Array, 2], 5122: [Int16Array, 2], 5121: [Uint8Array, 1]
  };
  const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  function read(doc, bin, index) {
    const a = doc.accessors[index];
    const view = doc.bufferViews[a.bufferView];
    const [Arr, bytes] = TYPES[a.componentType];
    const n = SIZES[a.type];
    const offset = (view.byteOffset || 0) + (a.byteOffset || 0);
    if (offset % bytes) throw new Error('misaligned accessor ' + index);
    return { data: new Arr(bin, offset, a.count * n), n, normalized: !!a.normalized, bytes };
  }

  function parse(buffer) {
    const dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
    const total = dv.getUint32(8, true);
    let pos = 12, doc = null, bin = null;
    while (pos < total) {
      const len = dv.getUint32(pos, true), kind = dv.getUint32(pos + 4, true);
      const body = buffer.slice(pos + 8, pos + 8 + len);
      if (kind === 0x4e4f534a) doc = JSON.parse(new TextDecoder().decode(body));
      else if (kind === 0x004e4942) bin = body;
      pos += 8 + len;
      pos += (4 - (pos % 4)) % 4;   /* chunks are four-byte aligned */
    }
    if (!doc || !bin) throw new Error('glb without json or bin');
    const prim = doc.meshes[0].primitives[0];
    const attrs = prim.attributes;
    const out = {
      name: (doc.meshes[0].name || ''),
      pos: read(doc, bin, attrs.POSITION),
      nrm: attrs.NORMAL === undefined ? null : read(doc, bin, attrs.NORMAL),
      col: attrs.COLOR_0 === undefined ? null : read(doc, bin, attrs.COLOR_0),
      em: attrs._EMISSIVE === undefined ? null : read(doc, bin, attrs._EMISSIVE),
      idx: prim.indices === undefined ? null : read(doc, bin, prim.indices)
    };
    out.count = out.pos.data.length / 3;
    out.tris = out.idx ? out.idx.data.length / 3 : out.count / 3;
    /* the model's own size, so it can be fitted to a plot without guessing */
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < out.pos.data.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = out.pos.data[i + k];
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
    }
    out.size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    out.centre = [(hi[0] + lo[0]) / 2, (hi[2] + lo[2]) / 2];
    return out;
  }

  /* The game runs from file:///android_asset inside the APK, where fetch()
     refuses the file scheme. XHR still reads it, so that is the first choice and
     fetch is the fallback for the browser build. */
  function request(url) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        const body = xhr.response;
        const ok = (xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && body && body.byteLength > 12);
        if (ok) resolve(body);
        else reject(new Error('glb ' + xhr.status + ' ' + url));
      };
      xhr.onerror = () => reject(new Error('glb request failed ' + url));
      xhr.send();
    });
  }

  return {
    parse,
    load(url) {
      if (cache.has(url)) return cache.get(url);
      const p = request(url)
        .catch(() => fetch(url).then(r => {
          if (!r.ok) throw new Error('glb ' + r.status + ' ' + url);
          return r.arrayBuffer();
        }))
        .then(parse)
        .catch(e => {
          console.warn('landmark model unavailable', url, e && e.message);
          cache.delete(url);
          return null;
        });
      cache.set(url, p);
      return p;
    }
  };
})();
