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
  const cache = new Map(), retryAfter = new Map();

  const TYPES = {
    5126: [Float32Array, 4], 5125: [Uint32Array, 4],
    5123: [Uint16Array, 2], 5122: [Int16Array, 2], 5121: [Uint8Array, 1]
  };
  const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

  function read(doc, bin, index) {
    const a = doc.accessors?.[index], view = a && doc.bufferViews?.[a.bufferView];
    const type = a && TYPES[a.componentType], n = a && SIZES[a.type];
    if (!a || !view || !type || !n || a.sparse || view.byteStride || view.buffer !== 0 || !Number.isSafeInteger(a.count) || a.count < 1) throw new Error('unsupported accessor ' + index);
    const [Arr, bytes] = type;
    const start = view.byteOffset ?? 0, relative = a.byteOffset ?? 0, length = view.byteLength;
    const offset = start + relative, required = a.count * n * bytes;
    if (![start,relative,length,required,offset].every(v=>Number.isSafeInteger(v)&&v>=0) || offset % bytes || relative+required>length || start+length>bin.byteLength) throw new Error('invalid accessor bounds ' + index);
    return { data: new Arr(bin, offset, a.count * n), n, normalized: !!a.normalized, bytes };
  }

  function parse(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20) throw new Error('truncated glb');
    const dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4,true)!==2) throw new Error('not glb 2.0');
    const total = dv.getUint32(8, true);
    if(total!==buffer.byteLength) throw new Error('glb length mismatch');
    let pos = 12, doc = null, bin = null;
    while (pos < total) {
      if(pos+8>total) throw new Error('truncated chunk header');
      const len = dv.getUint32(pos, true), kind = dv.getUint32(pos + 4, true);
      if(len%4 || pos+8+len>total) throw new Error('invalid chunk length');
      const body = buffer.slice(pos + 8, pos + 8 + len);
      if (kind === 0x4e4f534a) {if(doc || pos!==12) throw new Error('invalid JSON chunk');doc=JSON.parse(new TextDecoder().decode(body));}
      else if (kind === 0x004e4942) {if(!doc||bin) throw new Error('invalid BIN chunk');bin=body;}
      pos += 8 + len;
      pos += (4 - (pos % 4)) % 4;   /* chunks are four-byte aligned */
    }
    if (!doc || !bin) throw new Error('glb without json or bin');
    if(doc.asset?.version!=='2.0'||doc.meshes?.length!==1||doc.meshes[0].primitives?.length!==1||doc.buffers?.length!==1||doc.buffers[0].uri||doc.buffers[0].byteLength>bin.byteLength) throw new Error('unsupported SofiaNights mesh layout');
    const prim = doc.meshes[0].primitives[0];
    if((prim.mode??4)!==4 || !prim.attributes) throw new Error('only triangle meshes are supported');
    const attrs = prim.attributes;
    const out = {
      name: (doc.meshes[0].name || ''),
      pos: read(doc, bin, attrs.POSITION),
      nrm: attrs.NORMAL === undefined ? null : read(doc, bin, attrs.NORMAL),
      col: attrs.COLOR_0 === undefined ? null : read(doc, bin, attrs.COLOR_0),
      em: attrs._EMISSIVE === undefined ? null : read(doc, bin, attrs._EMISSIVE),
      idx: prim.indices === undefined ? null : read(doc, bin, prim.indices),
      joints: attrs.JOINTS_0 === undefined ? null : read(doc, bin, attrs.JOINTS_0),
      weights: attrs.WEIGHTS_0 === undefined ? null : read(doc, bin, attrs.WEIGHTS_0)
    };
    if(out.pos.n!==3||!(out.pos.data instanceof Float32Array)) throw new Error('invalid POSITION');
    out.count = out.pos.data.length / 3;
    for(const [a,n] of [[out.nrm,3],[out.col,3],[out.em,1]]) if(a&&(a.n!==n||a.data.length!==out.count*n)) throw new Error('attribute count mismatch');
    if(out.nrm&&!(out.nrm.data instanceof Float32Array)&&!(out.nrm.normalized&&out.nrm.data instanceof Int16Array)) throw new Error('unsupported NORMAL format');
    for(const a of [out.col,out.em]) if(a&&!(a.data instanceof Float32Array)&&!(a.normalized&&a.data instanceof Uint8Array)) throw new Error('unsupported colour/emissive format');
    if(out.idx&&(out.idx.n!==1||out.idx.normalized||!(out.idx.data instanceof Uint32Array||out.idx.data instanceof Uint16Array||out.idx.data instanceof Uint8Array))) throw new Error('invalid indices');
    if(out.idx) for(const i of out.idx.data) if(i>=out.count) throw new Error('index outside vertex range');
    out.tris = out.idx ? out.idx.data.length / 3 : out.count / 3;
    if(!Number.isInteger(out.tris)||out.tris<1) throw new Error('invalid triangle count');
    if(out.joints||out.weights){
      if(!out.joints||!out.weights||out.joints.n!==4||out.weights.n!==4) throw new Error('skinned attributes must be JOINTS_0/WEIGHTS_0 vec4');
      if(out.joints.data.length!==out.count*4||out.weights.data.length!==out.count*4) throw new Error('skinned attribute count mismatch');
      if(!(out.joints.data instanceof Uint16Array||out.joints.data instanceof Uint8Array)) throw new Error('unsupported joint index format');
      if(!(out.weights.data instanceof Float32Array)) throw new Error('unsupported weight format');
      for(let i=0;i<out.count;i++){
        let sum=0;for(let k=0;k<4;k++){const w=out.weights.data[i*4+k];if(!Number.isFinite(w)||w<0||w>1)throw new Error('invalid skin weight');sum+=w;}
        if(Math.abs(sum-1)>1e-4)throw new Error('skin weights must sum to one');
      }
    }
    if(doc.skins){
      if(!Array.isArray(doc.skins)||doc.skins.length!==1||!Array.isArray(doc.nodes))throw new Error('unsupported skin layout');
      const sk=doc.skins[0],ibm=read(doc,bin,sk.inverseBindMatrices);
      if(!Array.isArray(sk.joints)||sk.joints.length<1||sk.joints.length>32||ibm.n!==16||ibm.data.length!==sk.joints.length*16)throw new Error('invalid skin');
      const seen=new Set();
      for(const n of sk.joints){if(!Number.isSafeInteger(n)||n<0||n>=doc.nodes.length||seen.has(n))throw new Error('invalid skin joint');seen.add(n);}
      if(!out.joints||!out.weights)throw new Error('skin without skin attributes');
      out.skin={joints:sk.joints.slice(),inverseBind:ibm.data,nodes:doc.nodes,skeleton:sk.skeleton};
      out.animations=(doc.animations||[]).map(a=>{
        if(!a||!Array.isArray(a.samplers)||!Array.isArray(a.channels)||!a.samplers.length||!a.channels.length)throw new Error('invalid animation');
        const samplers=a.samplers.map(s=>{
          const input=read(doc,bin,s.input),output=read(doc,bin,s.output);
          if(input.n!==1||input.data.length<1||input.data.length>240||!input.data.every(Number.isFinite))throw new Error('invalid animation times');
          for(let i=1;i<input.data.length;i++)if(input.data[i]<=input.data[i-1])throw new Error('animation times must increase');
          if(![3,4].includes(output.n)||output.data.length!==input.data.length*output.n||!output.data.every(Number.isFinite))throw new Error('invalid animation values');
          return {input:input.data,output:output.data,n:output.n,interpolation:s.interpolation||'LINEAR'};
        });
        const channels=a.channels.map(c=>{
          if(!c||!c.target||!Number.isSafeInteger(c.target.node)||c.target.node<0||c.target.node>=doc.nodes.length||!Number.isSafeInteger(c.sampler)||c.sampler<0||c.sampler>=samplers.length)throw new Error('invalid animation channel');
          if(!['translation','rotation','scale'].includes(c.target.path))throw new Error('unsupported animation path');
          return {node:c.target.node,path:c.target.path,sampler:c.sampler};
        });
        return {name:a.name||'clip',samplers,channels};
      });
    }
    // Bounded single-primitive morph targets for baked actor poses.
    if(prim.targets!==undefined){
      if(!Array.isArray(prim.targets)||prim.targets.length<1||prim.targets.length>12||out.tris>3000||!out.nrm)throw Error('unsupported actor morph pack');
      out.targets=prim.targets.map(t=>{
        if(!t||Object.keys(t).some(k=>k!=='POSITION'&&k!=='NORMAL'))throw Error('unsupported morph attribute');
        const p=read(doc,bin,t.POSITION),n=read(doc,bin,t.NORMAL);
        for(const a of [p,n])if(a.n!==3||a.data.length!==out.count*3||!(a.data instanceof Float32Array)||a.normalized||!a.data.every(Number.isFinite))throw Error('invalid actor morph delta');
        return {pos:p.data,nrm:n.data};
      });
    }
    /* the model's own size, so it can be fitted to a plot without guessing */
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < out.pos.data.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = out.pos.data[i + k];
        if (!Number.isFinite(v)) throw new Error('nonfinite position');
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
    }
    out.min=lo;out.max=hi;
    out.size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    if(out.size[0]<=0||out.size[2]<=0) throw new Error('empty horizontal model bounds');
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
    load(url,retain=true) {
      if (cache.has(url)) return cache.get(url);
      if ((retryAfter.get(url)||0)>Date.now()) return Promise.resolve(null);
      retryAfter.delete(url);
      const p = request(url)
        .catch(() => fetch(url).then(r => {
          if (!r.ok) throw new Error('glb ' + r.status + ' ' + url);
          return r.arrayBuffer();
        }))
        .then(parse)
        .catch(e => {
          console.warn('landmark model unavailable', url, e && e.message);
          cache.delete(url);
          retryAfter.set(url,Date.now()+60000);
          return null;
        });
      if(retain)cache.set(url, p);
      return p;
    }
  };
})();
