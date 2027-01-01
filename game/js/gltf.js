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

  // Supported rig subset: a small acyclic single-parent hierarchy with finite
  // affine transforms and normalized quaternions. Reject unsupported inputs
  // before the CPU/GPU animation evaluator sees them.
  function validateNodes(nodes){
    if(!Array.isArray(nodes)||!nodes.length||nodes.length>64)throw Error('invalid skin node count');
    const parent=new Int16Array(nodes.length).fill(-1),state=new Uint8Array(nodes.length);
    const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i];if(!n||typeof n!=='object')throw Error('invalid skin node');
      if(n.matrix!==undefined){
        if(!vector(n.matrix,16)||n.translation!==undefined||n.rotation!==undefined||n.scale!==undefined)throw Error('invalid node matrix');
        const m=n.matrix,d=m[0]*(m[5]*m[10]-m[9]*m[6])-m[4]*(m[1]*m[10]-m[9]*m[2])+m[8]*(m[1]*m[6]-m[5]*m[2]);
        if(Math.abs(d)<1e-10||Math.abs(m[3])+Math.abs(m[7])+Math.abs(m[11])+Math.abs(m[15]-1)>1e-5)throw Error('singular or nonaffine node matrix');
      }
      if(n.translation!==undefined&&!vector(n.translation,3))throw Error('invalid node translation');
      if(n.rotation!==undefined&&(!vector(n.rotation,4)||Math.abs(Math.hypot(...n.rotation)-1)>1e-3))throw Error('invalid node rotation');
      if(n.scale!==undefined&&(!vector(n.scale,3)||n.scale.some(x=>x<=1e-6)||Math.max(...n.scale)-Math.min(...n.scale)>1e-3))throw Error('unsupported nonuniform node scale');
      if(n.children!==undefined&&!Array.isArray(n.children))throw Error('invalid node children');
      for(const child of n.children||[]){
        if(!Number.isSafeInteger(child)||child<0||child>=nodes.length||parent[child]!==-1)throw Error('invalid skin parent');
        parent[child]=i;
      }
    }
    function visit(i){if(state[i]===1)throw Error('cyclic skin hierarchy');if(state[i]===2)return;state[i]=1;if(parent[i]>=0)visit(parent[i]);state[i]=2;}
    for(let i=0;i<nodes.length;i++)visit(i);
    return parent;
  }
  // Deliberately narrow rigid subset emitted by the reviewed Smålänning
  // translation exporter. Keep author-space geometry in metres.
  function readRigidTranslation(doc,bin,prim,out){
    const fail=()=>{throw Error('unsupported rigid translation GLB');};
    const keys=(o,...names)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===names.length&&names.every(k=>Object.prototype.hasOwnProperty.call(o,k));
    const one=a=>Array.isArray(a)&&a.length===1;
    const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000000);
    if(!keys(doc,'asset','scene','scenes','nodes','meshes','buffers','bufferViews','accessors','animations')||
       !keys(doc.asset,'version','generator')||doc.scene!==0||!one(doc.scenes)||!keys(doc.scenes[0],'nodes')||
       !one(doc.scenes[0].nodes)||doc.scenes[0].nodes[0]!==0||
       !one(doc.nodes)||!keys(doc.nodes[0],'mesh','translation')||doc.nodes[0].mesh!==0||!vec(doc.nodes[0].translation,3)||
       !one(doc.meshes)||!keys(doc.meshes[0],'primitives')||!keys(prim,'attributes','mode')||prim.mode!==4||
       !keys(prim.attributes,'POSITION','NORMAL','COLOR_0')||prim.attributes.POSITION!==0||prim.attributes.NORMAL!==1||prim.attributes.COLOR_0!==2||
       !one(doc.buffers)||!keys(doc.buffers[0],'byteLength')||doc.buffers[0].byteLength!==bin.byteLength||
       !Array.isArray(doc.accessors)||doc.accessors.length!==5||!Array.isArray(doc.bufferViews)||doc.bufferViews.length!==5||
       out.tris>3000||!out.nrm||!out.col||out.idx||out.skin||out.targets||out.joints||out.weights||out.em)fail();
    const num=doc.accessors[3]?.count,part=out.count*12;
    if(!Number.isSafeInteger(num)||num<2||num>8||bin.byteLength!==part*3+num*16)fail();
    for(let i=0;i<5;i++){
      const a=doc.accessors[i],v=doc.bufferViews[i],bounds=i===0||i===3;
      if(!(bounds?keys(a,'bufferView','componentType','count','type','min','max'):keys(a,'bufferView','componentType','count','type'))||
         !keys(v,'buffer','byteOffset','byteLength')||a.bufferView!==i||a.componentType!==5126||
         a.count!==(i<3?out.count:num)||a.type!==(i===3?'SCALAR':'VEC3')||v.buffer!==0||
         v.byteOffset!==(i<4?i*part:3*part+4*num)||v.byteLength!==(i<3?part:i===3?4*num:12*num))fail();
    }
    const a=doc.animations?.[0],s=a?.samplers?.[0],c=a?.channels?.[0];
    if(!one(doc.animations)||!keys(a,'samplers','channels')||!one(a.samplers)||!one(a.channels)||
       !keys(s,'input','output','interpolation')||s.input!==3||s.output!==4||s.interpolation!=='LINEAR'||
       !keys(c,'sampler','target')||c.sampler!==0||!keys(c.target,'node','path')||c.target.node!==0||c.target.path!=='translation')fail();
    const times=Array.from(read(doc,bin,3).data),values=Array.from(read(doc,bin,4).data);
    if(times[0]!==0||times.some((v,i)=>!Number.isFinite(v)||v>200000||(i&&v<=times[i-1]))||
       !vec(values,num*3)||!doc.nodes[0].translation.every((v,i)=>Math.fround(v)===values[i])||
       !vec(doc.accessors[3].min,1)||!vec(doc.accessors[3].max,1)||doc.accessors[3].min[0]!==0||Math.fround(doc.accessors[3].max[0])!==times[num-1])fail();
    const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<out.pos.data.length;i++){const v=out.pos.data[i];if(!Number.isFinite(v)||Math.abs(v)>1000000)fail();low[i%3]=Math.min(low[i%3],v);high[i%3]=Math.max(high[i%3],v);}
    if(!vec(doc.accessors[0].min,3)||!vec(doc.accessors[0].max,3)||low.some((v,i)=>v!==Math.fround(doc.accessors[0].min[i])||high[i]!==Math.fround(doc.accessors[0].max[i]))||
       !out.nrm.data.every(v=>Number.isFinite(v)&&Math.abs(v)<=1.00001)||!out.col.data.every(v=>Number.isFinite(v)&&v>=0&&v<=1))fail();
    return Object.freeze({times:Object.freeze(times),translations:Object.freeze(values)});
  }
  function parse(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20) throw new Error('truncated glb');
    const dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4,true)!==2) throw new Error('not glb 2.0');
    const total = dv.getUint32(8, true);
    if(total!==buffer.byteLength) throw new Error('glb length mismatch');
    let pos = 12, doc = null, bin = null, chunkCount=0, jsonBytes=0, rigidMarker=false;
    while (pos < total) {
      if(pos+8>total) throw new Error('truncated chunk header');
      const len = dv.getUint32(pos, true), kind = dv.getUint32(pos + 4, true);
      if(len%4 || pos+8+len>total) throw new Error('invalid chunk length');
      chunkCount++;
      if (kind === 0x4e4f534a) {
        if(doc||pos!==12)throw new Error('invalid JSON chunk');
        jsonBytes=len;
        doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,pos+8,len)));
        rigidMarker=doc.asset?.generator==='Smålänning fixed translation exporter';
        if(rigidMarker&&jsonBytes>65536)throw Error('unsupported rigid translation GLB');
      }else if(kind===0x004e4942){
        if(!doc||bin)throw new Error('invalid BIN chunk');
        // Check before allocating the private BIN copy.
        if(rigidMarker&&(chunkCount!==2||len>3000*3*36+8*16||pos+8+len!==total))throw Error('unsupported rigid translation GLB');
        bin=buffer.slice(pos+8,pos+8+len);
      }else if(rigidMarker)throw Error('unsupported rigid translation GLB');
      pos += 8 + len;
      pos += (4 - (pos % 4)) % 4;   /* chunks are four-byte aligned */
    }
    if (!doc || !bin) throw new Error('glb without json or bin');
    if(rigidMarker&&chunkCount!==2)throw Error('unsupported rigid translation GLB');
    if(!rigidMarker&&doc.skins===undefined&&doc.animations!==undefined)throw Error('unsupported unskinned animation');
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
    if(rigidMarker)out.rigidTranslation=readRigidTranslation(doc,bin,prim,out);
    if(doc.skins){
      if(!Array.isArray(doc.skins)||doc.skins.length!==1||!Array.isArray(doc.nodes))throw new Error('unsupported skin layout');
      validateNodes(doc.nodes);
      const sk=doc.skins[0],ibm=read(doc,bin,sk.inverseBindMatrices);
      if(!Array.isArray(sk.joints)||sk.joints.length<1||sk.joints.length>32||ibm.n!==16||ibm.data.length!==sk.joints.length*16)throw new Error('invalid skin');
      const seen=new Set();
      for(const n of sk.joints){if(!Number.isSafeInteger(n)||n<0||n>=doc.nodes.length||seen.has(n))throw new Error('invalid skin joint');seen.add(n);}
      if(!out.joints||!out.weights||out.tris>16500||out.count>49500)throw new Error('unsupported skin geometry');
      if(!(ibm.data instanceof Float32Array)||!ibm.data.every(Number.isFinite))throw Error('invalid inverse bind matrices');
      for(const j of out.joints.data)if(j>=sk.joints.length)throw Error('joint index outside skin');
      for(let i=0;i<ibm.data.length;i+=16){
        const m=ibm.data.subarray(i,i+16),d=m[0]*(m[5]*m[10]-m[9]*m[6])-m[4]*(m[1]*m[10]-m[9]*m[2])+m[8]*(m[1]*m[6]-m[5]*m[2]);
        if(Math.abs(d)<1e-10||Math.abs(m[3])+Math.abs(m[7])+Math.abs(m[11])+Math.abs(m[15]-1)>1e-5)throw Error('invalid inverse bind transform');
      }
      if(!Array.isArray(doc.animations)||doc.animations.length<1||doc.animations.length>8)throw Error('invalid animation count');
      out.skin={joints:sk.joints.slice(),inverseBind:ibm.data,nodes:doc.nodes,skeleton:sk.skeleton};
      out.animations=(doc.animations||[]).map(a=>{
        if(!a||!Array.isArray(a.samplers)||!Array.isArray(a.channels)||!a.samplers.length||!a.channels.length)throw new Error('invalid animation');
        if(a.samplers.length>192||a.channels.length>192)throw Error('animation channel limit');
        const samplers=a.samplers.map(s=>{
          const input=read(doc,bin,s.input),output=read(doc,bin,s.output);
          if(!(input.data instanceof Float32Array)||!(output.data instanceof Float32Array)||!['LINEAR','STEP'].includes(s.interpolation||'LINEAR')||input.n!==1||input.data.length<1||input.data.length>240||!input.data.every(Number.isFinite))throw new Error('invalid animation times');
          if(input.data[0]<0||input.data[input.data.length-1]>60)throw Error('animation duration limit');
          for(let i=1;i<input.data.length;i++)if(input.data[i]<=input.data[i-1])throw new Error('animation times must increase');
          if(![3,4].includes(output.n)||output.data.length!==input.data.length*output.n||!output.data.every(Number.isFinite))throw new Error('invalid animation values');
          return {input:input.data,output:output.data,n:output.n,interpolation:s.interpolation||'LINEAR'};
        });
        const targets=new Set();
        const channels=a.channels.map(c=>{
          if(!c||!c.target||!Number.isSafeInteger(c.target.node)||c.target.node<0||c.target.node>=doc.nodes.length||!Number.isSafeInteger(c.sampler)||c.sampler<0||c.sampler>=samplers.length)throw new Error('invalid animation channel');
          if(!['translation','rotation','scale'].includes(c.target.path))throw new Error('unsupported animation path');
          const key=c.target.node+':'+c.target.path,sm=samplers[c.sampler];
          if(targets.has(key)||doc.nodes[c.target.node].matrix!==undefined||sm.n!==(c.target.path==='rotation'?4:3))throw Error('invalid animation target');
          targets.add(key);
          if(c.target.path==='rotation')for(let i=0;i<sm.output.length;i+=4)if(Math.abs(Math.hypot(...sm.output.subarray(i,i+4))-1)>1e-3)throw Error('invalid animation rotation');
          if(c.target.path==='scale')for(let i=0;i<sm.output.length;i+=3){const q=sm.output.subarray(i,i+3);if(q.some(x=>x<=1e-6)||Math.max(...q)-Math.min(...q)>1e-3)throw Error('unsupported animation scale');}
          return {node:c.target.node,path:c.target.path,sampler:c.sampler};
        });
        return {name:a.name||'clip',samplers,channels};
      });
    }
    if((out.joints||out.weights)&&!out.skin)throw Error('skin attributes without skin');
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
    parse,validateNodes,
    load(url,retain=true) {
      if (cache.has(url)) return cache.get(url);
      if ((retryAfter.get(url)||0)>Date.now()) return Promise.resolve(null);
      retryAfter.delete(url);
      const p = request(url)
        .catch(() => fetch(url).then(r => {
          if (!r.ok) throw new Error('glb ' + r.status + ' ' + url);
          return r.arrayBuffer();
        }))
        .then(body=>{
          const model=parse(body);
          if(model.rigidTranslation)throw Error('rigid translation requires explicit actor playback');
          return typeof SofiaVerifiedWheelRanges==='undefined'?model:SofiaVerifiedWheelRanges.attach(body,model,url);
        })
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
