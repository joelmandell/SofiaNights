'use strict';
/* Offline imported actors. No guessed paths or blocking asset requests. */
const SofiaActorAssets=(()=>{
 const limits=Object.freeze({pedestrians:50,vehicles:64,decodedBytes:24*1024*1024,concurrent:2});
 const safeFile=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]*\.glb$/.test(s);
 function component(a,i,defaultValue){
  if(!a)return defaultValue;const v=a.data[i];
  return a.normalized?v/(a.data instanceof Int16Array?32767:255):v;
 }
 const sourceIndex=(m,i)=>m.idx?m.idx.data[i]:i;
 function frame(m,target=null){
  if(!m.nrm||!m.col||m.tris<1||m.tris>(m.skin?16500:3000)||!m.size.every(x=>Number.isFinite(x)&&x>0))throw Error('invalid imported actor geometry');
  const n=m.idx?m.idx.data.length:m.count,v=new Float32Array(n*10);
  for(let i=0;i<n;i++){
   const j=sourceIndex(m,i)*3,o=i*10;
   for(let k=0;k<3;k++){
    v[o+k]=m.pos.data[j+k]+(target?target.pos[j+k]:0);
    v[o+3+k]=component(m.nrm,j+k,0)+(target?target.nrm[j+k]:0);
    v[o+6+k]=Math.max(0,Math.min(1,component(m.col,j+k,.8)));
   }
   const len=Math.hypot(v[o+3],v[o+4],v[o+5]);
   if(!Number.isFinite(len)||len<1e-8||!v.subarray(o,o+9).every(Number.isFinite))throw Error('invalid actor vertex');
   for(let k=3;k<6;k++)v[o+k]/=len;
   v[o+9]=component(m.em,sourceIndex(m,i),0);
   if(!Number.isFinite(v[o+9]))throw Error('invalid actor emission');
  }
  return v;
 }

 /* Weighted-skin subset. Matrices are column-major glTF matrices. */
 function mat4Identity(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);}
 function mat4Mul(a,b){
  const o=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){let v=0;for(let k=0;k<4;k++)v+=a[k*4+r]*b[c*4+k];o[c*4+r]=v;}
  return o;
 }
 function mat4Point(m,x,y,z){
  return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
 }
 function mat4Dir(m,x,y,z){return [m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z];}
 function trsMatrix(t,r,s){
  const [x,y,z,w]=r||[0,0,0,1],xx=x*x,yy=y*y,zz=z*z,xy=x*y,xz=x*z,yz=y*z,xw=x*w,yw=y*w,zw=z*w;
  const sx=s?s[0]:1,sy=s?s[1]:1,sz=s?s[2]:1;
  return new Float32Array([
   (1-2*(yy+zz))*sx, 2*(xy+zw)*sx, 2*(xz-yw)*sx, 0,
   2*(xy-zw)*sy, (1-2*(xx+zz))*sy, 2*(yz+xw)*sy, 0,
   2*(xz+yw)*sz, 2*(yz-xw)*sz, (1-2*(xx+yy))*sz, 0,
   t?t[0]:0, t?t[1]:0, t?t[2]:0, 1
  ]);
 }
 function nodeRest(n){
  if(Array.isArray(n.matrix)&&n.matrix.length===16)return new Float32Array(n.matrix);
  return trsMatrix(n.translation,n.rotation,n.scale);
 }
 function nodeTRS(n){
  return {t:n.translation?n.translation.slice():[0,0,0],r:n.rotation?n.rotation.slice():[0,0,0,1],s:n.scale?n.scale.slice():[1,1,1]};
 }
 function parentIndices(nodes){
  const parent=new Int16Array(nodes.length);parent.fill(-1);
  nodes.forEach((n,i)=>{for(const c of n.children||[])if(c>=0&&c<nodes.length)parent[c]=i;});
  return parent;
 }
 function sampleAnimation(anim,index,nodes){
  if(!anim)return null;
  const trs=nodes.map(n=>nodeTRS(n));
  const touched=new Set();
  for(const c of anim.channels){
    const sm=anim.samplers[c.sampler];if(!sm)continue;
    const i=Math.min(sm.input.length-1,Math.max(0,index));
    const o=i*sm.n,node=c.node;touched.add(node);
    if(c.path==='translation')trs[node].t=[sm.output[o],sm.output[o+1],sm.output[o+2]];
    else if(c.path==='scale')trs[node].s=[sm.output[o],sm.output[o+1],sm.output[o+2]];
    else trs[node].r=[sm.output[o],sm.output[o+1],sm.output[o+2],sm.output[o+3]];
  }
  const local=nodes.map((n,i)=>touched.has(i)?trsMatrix(trs[i].t,trs[i].r,trs[i].s):nodeRest(n));
  const parent=parentIndices(nodes),global=new Array(nodes.length);
  function visit(i){
    if(global[i])return global[i];
    const p=parent[i];
    global[i]=p>=0?mat4Mul(visit(p),local[i]):local[i];
    return global[i];
  }
  for(let i=0;i<nodes.length;i++)visit(i);
  return global;
 }
 function skinMatrices(anim,index,nodes,skin){
  const global=sampleAnimation(anim,index,nodes);
  if(!global)return null;
  return skin.joints.map((node,j)=>mat4Mul(global[node],new Float32Array(skin.inverseBind.subarray(j*16,j*16+16))));
 }
 function skinnedPedestrian(m){
  const skin=m.skin;
  if(!skin||!m.joints||!m.weights)throw Error('invalid skinned pedestrian');
  if(!m.size[1]||m.size[1]<.5||m.size[1]>3)throw Error('invalid skinned bounds');
  if(!['idle','walk'].every(name=>m.animations?.some(a=>a.name===name)))throw Error('missing pedestrian clip');
  // Detailed GLBs retain shared vertices on disk. Expand influences in the
  // same order as frame() so both skinning paths see identical corners.
  const expand=a=>{
   if(!m.idx)return a;
   const data=new a.data.constructor(m.tris*12);
   for(let i=0;i<m.idx.data.length;i++){
    const j=m.idx.data[i]*4;
    for(let k=0;k<4;k++)data[i*4+k]=a.data[j+k];
   }
   return {...a,data};
  };
  const joints=m.joints.data;
  for(let i=0;i<joints.length;i++)if(joints[i]>=skin.joints.length)throw Error('joint index outside skin');
  const model={skinned:true,rest:frame(m),skin,animations:m.animations||[],triangles:m.tris,count:m.tris*3,joints:expand(m.joints),weights:expand(m.weights)};
  // Canonical samples store only 3 affine rows per joint, not full poses.
  const raw={idle:samplePalette(model,'idle',0),walk:Array.from({length:12},(_,i)=>samplePalette(model,'walk',i))};
  // Locate the lowest evaluated vertices across all canonical samples. Keep
  // a small candidate set so interpolated poses also stay on the pavement.
  const feet=new Set();
  for(const palette of [raw.idle,...raw.walk]){
   let lowest=Infinity,index=0;
   for(let i=0;i<model.count;i++){const y=vertexY(model,palette,i);if(y<lowest){lowest=y;index=i;}}
   feet.add(index);
   // Include near-contact sole vertices, distributed across both feet.
   const near=[];
   for(let i=0;i<model.count;i++){const y=vertexY(model,palette,i);if(y<=lowest+.035)near.push(i);}
   const step=Math.max(1,Math.floor(near.length/24));
   for(let i=0;i<near.length;i+=step){feet.add(near[i]);if(feet.size>=512)break;}
  }
  model.groundIndices=Uint16Array.from(feet);
  model.palettes={idle:groundPalette(model,raw.idle),walk:raw.walk.map(p=>groundPalette(model,p))};
  model.arms=armRig(model);
  model.face=faceFit(model);
  // Bake subtle complexion changes into the detailed rest mesh once.
  // Position-based variation stays continuous across split UV vertices.
  if(model.face&&model.triangles>3000){finishHead(model);relaxHands(model);}
  return model;
 }
 // The reduced skin has no phalange bones. Bend the detailed finger
 // surfaces once in palm coordinates, before either CPU or GPU skinning.
 // The thumb lies outside the knuckle fan and stays opposed to the fingers.
 function relaxHands(model){
  const v=model.rest,flat=[];
  for(const sign of [1,-1]){
   const arm=model.arms[sign>0?'L':'R'];if(!arm)continue;
   const origin=arm.origins[2],f=unit([sign*.305,-.541,.783]);
   const lateral=unit(cross([sign*.667,.709,.230],f)),back=cross(f,lateral);
   let tip=0;
   const samples=[];
   for(let j=0;j<model.count;j++){
    if(model.joints.data[4*j]!==arm.wrist)continue;
    const k=j*10,rel=[v[k]-origin[0],v[k+1]-origin[1],v[k+2]-origin[2]];
    const length=dot(rel,f),across=sign*dot(rel,lateral);
    if(length<.095||across<-.032)continue;
    samples.push({k,length,across,depth:dot(rel,back)});
    tip=Math.max(tip,length);
   }
   for(const {k,length,across,depth} of samples){
    const arc=length-tip*.72;
    if(arc<=0)continue;
    // Retain sparse flat finger geometry for desk interaction.
    flat.push(k,v[k],v[k+1],v[k+2],v[k+3],v[k+4],v[k+5]);
    // Curl increases toward the little finger. Bend the surface normal
    // through the same angle and preserve thickness around each joint.
    const radius=tip/(2.15+Math.min(.85,Math.max(-.55,across*25)));
    const theta=arc/radius,c=Math.cos(theta),s=Math.sin(theta);
    const df=(radius+depth)*s-arc,db=(radius+depth)*(c-1);
    const normal=[v[k+3],v[k+4],v[k+5]],nf=dot(normal,f),nb=dot(normal,back);
    for(let d=0;d<3;d++){
     v[k+d]+=df*f[d]+db*back[d];
     v[k+3+d]+=((c-1)*nf+s*nb)*f[d]+((c-1)*nb-s*nf)*back[d];
    }
    const crease=Math.exp(-(((arc/tip-.126)/.026)**2));
    v[k+6]*=1-.053*crease;v[k+7]*=1-.097*crease;v[k+8]*=1-.09*crease;
   }
  }
  model.flatDigits=Float32Array.from(flat);
 }
 function finishHead(model){
  const v=model.rest,eye=model.face[0].y,phase=model.count*.137;
  const variation=Math.sin(phase),warmth=Math.cos(phase);
  const spot=(u,w)=>Math.exp(-u*u-w*w);
  for(let i=0;i<v.length;i+=10){
   const x=v[i],a=Math.abs(x),y=v[i+1]-eye,z=v[i+2];
   if(y<-.085||a>.062)continue;
   const r=v[i+6],g=v[i+7],b=v[i+8];
   const grain=Math.sin(phase+x*1823+y*1409+z*227);
   if(r<.34&&y>-.01){
    const strand=Math.sin(960*x+230*z+Math.sin(y*61)*3);
    const sheen=1+.09*strand+.045*grain+.08*spot((y-.045)/.02,z/.05);
    for(let k=6;k<=8;k++)v[i+k]*=sheen;
    continue;
   }
   if(r<.34||g>r*.96||b>r*.96||z<-.018)continue;
   const cheek=spot((a-.023)/.013,(y+.019)/.014);
   const socket=spot((a-.018)/.011,(y-.002)/.007);
   const under=spot((a-.018)/.012,(y+.006)/.004);
   const tip=spot(x/.007,(y+.022)/.006);
   const nostril=spot((a-.005)/.003,(y+.026)/.0025);
   const lip=spot(x/.014,(y+.042)/.004);
   const chin=spot(x/.015,(y+.049)/.004);
   const temple=spot((a-.035)/.01,y/.023);
   const freckle=grain>.89&&variation>.15?cheek*.12:0;
   const light=1+.016*grain-.055*socket-.025*under-.21*nostril-.085*chin-.06*temple-freckle;
   v[i+6]=Math.min(1,r*light*(1+.052*cheek+.038*tip+.026*warmth));
   v[i+7]=g*light*(1-.05*cheek-.07*tip-.06*lip-.025*under);
   v[i+8]=b*light*(1-.026*cheek-.025*tip-.028*lip-.03*warmth);
  }
 }
 function samplePalette(model,clip,index){
  const anim=model.animations.find(a=>a.name===clip);
  const mats=skinMatrices(anim,index,model.skin.nodes,model.skin);
  if(!mats)throw Error('missing skeletal clip');
  const p=new Float32Array(32*12);
  for(let j=0;j<mats.length;j++)for(let row=0;row<3;row++)for(let c=0;c<4;c++)p[j*12+row*4+c]=mats[j][c*4+row];
  if(!p.every(Number.isFinite))throw Error('nonfinite bone palette');
  return p;
 }
 function vertexY(model,p,i){
  const k=i*10,x=model.rest[k],y=model.rest[k+1],z=model.rest[k+2];
  let h=0;
  for(let j=0;j<4;j++){const w=model.weights.data[i*4+j];if(!w)continue;const q=model.joints.data[i*4+j]*12+4;h+=w*(p[q]*x+p[q+1]*y+p[q+2]*z+p[q+3]);}
  return h;
 }
 function groundPalette(model,p){
  let y=Infinity;
  for(const i of model.groundIndices)y=Math.min(y,vertexY(model,p,i));
  if(!Number.isFinite(y))throw Error('invalid ground contact');
  const q=new Float32Array(p);
  for(let j=0;j<model.skin.joints.length;j++)q[j*12+7]-=y;
  return q;
 }
 function skinPalette(model,phase,gait){
  const g=Math.max(0,Math.min(1,gait)),idle=model.palettes.idle;
  if(g<=.001)return idle;
  const a=model.palettes.walk[phase.a],b=model.palettes.walk[phase.b],t=phase.t;
  const p=new Float32Array(idle.length);
  for(let i=0;i<p.length;i++)p[i]=idle[i]*(1-g)+g*(a[i]*(1-t)+b[i]*t);
  return groundPalette(model,p);
 }
 // Action IK operates on the same reduced rig and palette as walking.
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k);
 const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{const n=Math.hypot(...a);return n>1e-8?mul(a,1/n):[0,1,0];};
 const blend3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 function armRig(model){
  const skin=model.skin,nodes=skin.nodes,parent=parentIndices(nodes);
  const rest=sampleAnimation({channels:[],samplers:[]},0,nodes);
  const joints=skin.joints;
  function arm(side){
   const find=name=>joints.findIndex(i=>nodes[i].name===name+'.'+side);
   const upper=find('upperarm01'),lower=find('lowerarm01'),wrist=find('wrist');
   if(Math.min(upper,lower,wrist)<0)return null;
   const descendants=root=>joints.map((node,j)=>{while(node>=0){if(node===joints[root])return j;node=parent[node];}return -1;}).filter(j=>j>=0);
   const origins=[upper,lower,wrist].map(j=>Array.from(rest[joints[j]].subarray(12,15)));
   return {upper,lower,wrist,origins,upperChildren:descendants(upper),lowerChildren:descendants(lower)};
  }
  function joint(name){
   const id=joints.findIndex(i=>nodes[i].name===name);
   if(id<0)return null;
   const children=[];
   joints.forEach((node,j)=>{
    for(let i=node;i>=0;i=parent[i])if(i===joints[id]){children.push(j);break;}
   });
   return {id,children,origin:Array.from(rest[joints[id]].subarray(12,15))};
  }
  return {L:arm('L'),R:arm('R'),chest:joint('spine03'),head:joint('head'),
   legs:['L','R'].map(side=>({hip:joint('upperleg01.'+side),knee:joint('lowerleg01.'+side),foot:joint('foot.'+side)}))};
 }
 function palettePoint(p,j,v){const k=j*12;return [0,1,2].map(row=>{const o=k+row*4;return p[o]*v[0]+p[o+1]*v[1]+p[o+2]*v[2]+p[o+3];});}
 function rotation(a,b){
  a=unit(a);b=unit(b);let axis=cross(a,b),s=Math.hypot(...axis),c=Math.max(-1,Math.min(1,dot(a,b)));
  if(s<1e-8){if(c>0)return [1,0,0,0,1,0,0,0,1];axis=unit(cross(a,Math.abs(a[0])<.8?[1,0,0]:[0,1,0]));s=0;c=-1;}else axis=mul(axis,1/s);
  const [x,y,z]=axis,d=1-c;
  return [c+x*x*d,x*y*d-z*s,x*z*d+y*s,y*x*d+z*s,c+y*y*d,y*z*d-x*s,z*x*d-y*s,z*y*d+x*s,c+z*z*d];
 }
 const rotPoint=(R,v)=>[R[0]*v[0]+R[1]*v[1]+R[2]*v[2],R[3]*v[0]+R[4]*v[1]+R[5]*v[2],R[6]*v[0]+R[7]*v[1]+R[8]*v[2]];
 function rotateSubtree(p,children,pivot,R){
  const offset=sub(pivot,rotPoint(R,pivot));
  for(const j of children){const k=j*12,old=p.slice(k,k+12);for(let row=0;row<3;row++)for(let col=0;col<4;col++){
   p[k+row*4+col]=R[row*3]*old[col]+R[row*3+1]*old[4+col]+R[row*3+2]*old[8+col]+(col===3?offset[row]:0);
  }}
 }
 // Small rigid details follow the same head matrix on CPU and GPU.
 // Fit to each exported face by sampling its front surface at rest.
 function faceFit(model){
  if(!model.arms.head)return null;
  const a=model.rest;
  function depth(x,y){
   let best=-Infinity;
   for(let i=0;i<a.length;i+=30){
    const dx=x-a[i],dy=y-a[i+1],bx=a[i+10]-a[i],by=a[i+11]-a[i+1],
          cx=a[i+20]-a[i],cy=a[i+21]-a[i+1],den=bx*cy-cx*by;
    if(Math.abs(den)<1e-10)continue;
    const u=(dx*cy-dy*cx)/den,v=(dy*bx-dx*by)/den;
    if(u<0||v<0||u+v>1)continue;
    best=Math.max(best,(1-u-v)*a[i+2]+u*a[i+12]+v*a[i+22]);
   }
   return best;
  }
  // Detect the recess of the original MakeHuman eye socket. Hair can
  // occlude one side, so fit both eyes from the uncovered side.
  if(model.triangles>3000){
   const rows=[];
   for(let j=0;j<=41;j++){
    const y=.904+j*.001;
    rows.push(Math.min(depth(-.018,y),depth(.018,y)));
   }
   let best=.008,at=-1;
   for(let i=5;i<rows.length-5;i++){
    const drop=Math.min(rows[i-5],rows[i+5])-rows[i];
    if(Number.isFinite(drop)&&drop>best){best=drop;at=i;}
   }
   if(at>=0){
    let lo=at,hi=at;
    while(lo>0&&rows[lo-1]<rows[at]+.008)lo--;
    while(hi<rows.length-1&&rows[hi+1]<rows[at]+.008)hi++;
    const y=.904+(lo+hi)*.0005;
    const z=Math.max(rows[lo-1],rows[hi+1]);
    const brow=Math.min(depth(.018,y+.009),depth(-.018,y+.009));
    if(Number.isFinite(z+brow))return [-1,1].map(sign=>({sign,x:sign*.018,y,z,brow}));
   }
  }
  const eyes=[];
  for(const sign of [-1,1]){
   const samples=[];
   for(let i=0;i<a.length;i+=10){
    const x=sign*a[i],y=a[i+1];
    if(x>.009&&x<.028&&y>.913&&y<.93&&a[i+2]>.004)samples.push(y);
   }
   const y=samples.length?samples.sort((a,b)=>a-b)[samples.length>>1]:.921;
   const x=sign*.018;
   let z=-Infinity;
   for(const dx of [-.006,0,.006])for(const dy of [-.002,.002])
    z=Math.max(z,depth(x+dx,y+dy)+sign*dx*.24);
   const brow=Math.max(depth(x,y+.009),depth(x,y+.011),depth(x-sign*.007,y+.009)-.0017);
   if(!Number.isFinite(z+brow))return null;
   eyes.push({x,y,z,brow,sign});
  }
  if(Math.abs(eyes[0].y-eyes[1].y)>.002){
   const y=(eyes[0].y+eyes[1].y)/2;
   for(const eye of eyes)eye.y=y;
  }
  return eyes;
 }
 function faceFrame(model,palette,time){
  if(!model.face)return [];
  const v=[],id=model.arms.head.id;
  const cycle=time%4.17-2.08;
  const blink=Math.abs(cycle)/(cycle<0?.069:.129);
  const open=Math.max(.08,Math.min(1,blink));
  const close=model.triangles>3000;
  const white=[.76,.70,.60],dark=[.054,.031,.023],iris=[[.09,.135,.14],[.13,.14,.08],[.119,.064,.039],[.06,.039,.025]][Math.floor(model.count/3)%4];
  // Both eyes track the same point. Keep the iris inside the lid at full travel.
  const gaze=close ? .00145*Math.tanh(5*Math.sin(time*1.12))*Math.cos(time*.68):0;
  const lift=close ? .0017*Math.pow(Math.max(0,Math.sin(time*1.56)),6):0;
  function triangle(a,b,c,col){
   for(const q of [a,b,c])v.push(...palettePoint(palette,id,q),palette[id*12+2],palette[id*12+6],palette[id*12+10],...col,0);
  }
  for(const {x,y,z,brow,sign} of model.face){
   const point=(dx,dy,d)=>[x+dx,y+dy,d-sign*dx*.24];
   if(close){
    // Build the eye as nested bands sharing the same boundaries. Coplanar
    // stacked discs otherwise fight for depth on mobile framebuffers.
    const side=sign,shape=Math.sin(model.count*.137);
    // A brief squint and a raised outer brow accompany lateral glances.
    const focus=Math.pow(Math.max(0,Math.sin(time*1.12)),4);
    const aperture=(.00285+.00022*shape)*open*(1-.19*focus);
    const glance=.00024*Math.sin(time*.94)*open;
    const center=z+.0034;
    const ring=(w,h,depth,shift=0,dy=0,almond=false)=>Array.from({length:12},(_,i)=>{
     const a=i*Math.PI/6,u=Math.cos(a),v=Math.sin(a);
     return point(shift+w*u,dy+h*v*(almond?.64+.36*Math.abs(v):1)+(almond?side*u*.00048:0),depth);
    });
    const outer=ring(.009,.00058+aperture,center,0,.0004,true);
    const inner=ring(.0081,aperture,center+.0002,0,0,true);
    const rim=ring(.00315,aperture*.82,center+.0005,gaze,glance);
    const pupil=ring(.0014,.00142*open,center+.0008,gaze,glance);
    const core=point(gaze,glance,center+.00095);
    for(let i=0;i<12;i++){
     const j=(i+1)%12;
     function band(a,b,col){triangle(a[i],a[j],b[i],col);triangle(b[i],a[j],b[j],col);}
     band(outer,inner,i<6?[.13,.074,.054]:[.46,.32,.27]);
     band(inner,rim,i<6?[.73,.69,.65]:[.85,.81,.76]);
     band(rim,pupil,i<6?iris:iris.map(c=>c*1.65));
     triangle(core,pupil[i],pupil[j],[.022,.016,.014]);
    }
    if(open>.6){
     const x=gaze-.0009,y=glance+.00105,d=center+.00145;
     const a=point(x-.00062,y,d),b=point(x,y+.00062,d),c=point(x+.00062,y,d),e=point(x,y-.00062,d);
     triangle(a,e,b,[1,.98,.92]);triangle(b,e,c,[.9,.94,.98]);
    }
    let previous;
    for(let i=0;i<=8;i++){
     const t=i/8,u=side*(.024*t-.011);
     const h=.008+.0032*Math.sin(Math.PI*t)+lift*(1-t)*(.93+side*.15)+.0005*shape+.00088*focus*t*side;
     const width=.00014+(.00115+.00028*shape)*Math.pow(1-t,.58);
     const depth=brow+.002-.002*t*t;
     const pair=[point(u,h-width,depth),point(u,h+width,depth)];
     if(previous){
      const col=[.105+.065*t,.062+.04*t,.04+.025*t];
      // Mirroring the arch reverses its winding on the left eye.
      if(side>0){
       triangle(previous[0],pair[0],pair[1],col);
       triangle(previous[0],pair[1],previous[1],col);
      }else{
       triangle(previous[0],pair[1],pair[0],col);
       triangle(previous[0],previous[1],pair[1],col);
      }
     }
     previous=pair;
    }
    continue;
   }
   function disc(w,h,d,col,offset=0){
    const center=point(0,offset,d);
    let last=point(w,offset,d);
    const n=8;
    for(let i=1;i<=n;i++){
     const a=i*2*Math.PI/n,t=Math.cos(a);
     const next=point(t*w,offset+Math.sin(a)*h,d);
     triangle(center,last,next,col);last=next;
    }
   }
   disc(.0086,.0036*open+.00055,z+.001,dark,.00035);
   if(open>.12){
    disc(.0075,.0029*open,z+.0013,white);
    disc(.0033,.003*open,z+.0016,[.15,.095,.054]);
    disc(.0019,.0023*open,z+.0019,dark);
   }
   const left=point(-sign*.010,.008+lift,brow+.002),top=point(sign*.003,.012+lift,brow+.003);
   const mid=point(sign*.002,.009+lift,brow+.003),right=point(sign*.012,.008,brow+.002);
   triangle(left,top,mid,dark);triangle(mid,top,right,dark);
  }
  return v;
 }
 // Feet plant from front contact to toe-off. During recovery the
 // ankle lifts and accelerates forward while the knee bends. Use the
 // same distance per cycle as the simulation, including heavy coats.
 function walkingLegs(model,p,phase,gait,span){
  const rig=model.arms;
  for(let i=0;i<2;i++){
   const {hip,knee,foot}=rig.legs[i];
   if(!hip||!knee||!foot)continue;
   const point=j=>palettePoint(p,j.id,j.origin);
   const H=point(hip),K=point(knee),F=point(foot);
   const rest=palettePoint(model.palettes.idle,foot.id,foot.origin);
   const sign=i===0?1:-1,theta=phase+i*Math.PI;
   const step=Math.asin(Math.sin(theta))/Math.PI*2;
   const swing=Math.max(0,Math.cos(theta)),lift=swing*swing;
   const z=(swing>0?step*(1.5-.5*step*step):step)*span*.5*gait;
   const A=Math.hypot(...sub(H,K)),B=Math.hypot(...sub(K,F));
   // Both heels meet the ground at double support. Shorten the
   // vertical reach as the stride opens and roll the trailing heel.
   const other=point(rig.legs[1-i].hip);
   const height=(H[1]+other[1])*.5-A-B+.012;
   const drop=span*span/(8*(A+B));
   // Keep the heel rolling past toe-off into early swing. An abrupt
   // switch to a flat ankle used to straighten the knee twice per step.
   const trailing=Math.max(0,-Math.sin(theta));
   const heel=.031*trailing**4;
   const target=[rest[0]-sign*(.017+.025*gait),
    height+gait*(drop*Math.sin(theta)**2+.048*lift*(1-.23*Math.sin(theta))+heel),rest[2]+z];
   const delta=sub(target,H),D=Math.min(A+B-.0001,Math.hypot(...delta)),u=unit(delta);
   const reach=(A*A-B*B+D*D)/(2*D);
   const pole=unit(sub([0,0,1],mul(u,u[2])));
   const shin=add(H,add(mul(u,reach),mul(pole,Math.sqrt(Math.max(0,A*A-reach*reach)))));
   rotateSubtree(p,hip.children,H,rotation(sub(K,H),sub(shin,H)));
   const pivot=point(knee);
   rotateSubtree(p,knee.children,pivot,rotation(sub(point(foot),pivot),sub(add(H,mul(u,D)),pivot)));
   const ankle=point(foot);
   const idle=model.palettes.idle;
   const roll=gait*(.38*trailing**4+.23*trailing*swing-.105*Math.max(0,Math.sin(theta))**6);
   for(const id of foot.children){
    const j=id*12;
    p.set(idle.subarray(j,j+12),j);
    for(let n=0;n<3;n++)p[j+n*4+3]+=ankle[n]-rest[n];
   }
   const c=Math.cos(roll),s=Math.sin(roll);
   rotateSubtree(p,foot.children,ankle,[1,0,0,0,c,-s,0,s,c]);
  }
 }
 // Retarget the imported arm chains in body space. The source walk
 // advances the left knee at a quarter cycle. Lead with the right
 // shoulder, then let the hand follow the elbow through each reversal.
 function walkingArms(p,rig,phase,gait,time,seed,longCoat){
  const swing=.32+.055*Math.sin(seed*31),rest=1-gait;
  for(const side of ['L','R']){
   const arm=rig[side];if(!arm)continue;
   const S=palettePoint(p,arm.upper,arm.origins[0]),E=palettePoint(p,arm.lower,arm.origins[1]);
   const sign=side==='L'?1:-1;
   const beat=-sign*Math.sin(phase-.06),late=-sign*Math.sin(phase-.31);
   const idle=.026*rest*Math.sin(time*1.52+sign*.6);
   const pitch=-.145+idle+gait*(swing*beat-.045);
   const out=(longCoat?.275:.205)+.024*rest+.018*gait*beat*beat;
   const upper=[sign*Math.sin(out),-Math.cos(pitch)*Math.cos(out),Math.sin(pitch)*Math.cos(out)];
   rotateSubtree(p,arm.upperChildren,S,rotation(sub(E,S),upper));
   const elbow=palettePoint(p,arm.lower,arm.origins[1]),wrist=palettePoint(p,arm.wrist,arm.origins[2]);
   const bend=.23+idle+gait*(.08+late*(swing+.06));
   const inward=(longCoat?-.046:.008)+.082*gait*Math.max(0,late);
   const forearm=[-sign*inward,-Math.cos(bend),Math.sin(bend)];
   rotateSubtree(p,arm.lowerChildren,elbow,rotation(sub(wrist,elbow),forearm));
   const hand=palettePoint(p,arm.wrist,arm.origins[2]);
   const flex=.105*sign*gait*Math.cos(phase-.43)+idle;
   const c=Math.cos(flex),s=Math.sin(flex);
   // The reduced wrist includes part of the forearm. Keep the
   // fingertips beside the thigh even when the elbow swings inward.
   const tilt=.18*sign*(1-.4*gait*beat*beat),a=Math.cos(tilt),b=Math.sin(tilt);
   rotateSubtree(p,[arm.wrist],hand,[a,-b*c,b*s,b,a*c,-a*s,0,s,c]);
  }
 }
 // Rotate the rig around anatomical pivots. Never mutate the shared idle palette.
 function lifePose(model,base,time,gait,seated=false,phase=0,seed=0,span=0,longCoat=false){
  const rig=model.arms;
  if(!rig?.chest||!rig.head)return base;
  const p=new Float32Array(base);
  function turn(j,angle,yaw=false){
   const pivot=palettePoint(p,j.id,j.origin),c=Math.cos(angle),s=Math.sin(angle);
   rotateSubtree(p,j.children,pivot,yaw?[c,0,s,0,1,0,-s,0,c]:[1,0,0,0,c,-s,0,s,c]);
  }
  const breath=Math.sin(time*1.52),rest=1-gait;
  turn(rig.chest,.014*breath*rest+(seated?.12:.044*gait));
  turn(rig.head,.12*rest*Math.sin(time*.81)*Math.cos(time*.33),true);
  turn(rig.head,.016*Math.sin(time*1.55)-.03*gait);
  if(!seated){
   // Shift weight toward the planted leg. Counter-roll the head so
   // gaze stays nearly level while the shoulders rise alternately.
   const load=gait*Math.cos(phase-.12);
   const roll=.033*load+.008*rest*Math.sin(.93*time+seed*3);
   for(const [joint,angle] of [[rig.chest,roll],[rig.head,-.76*roll]]){
    const c=Math.cos(angle),s=Math.sin(angle);
    rotateSubtree(p,joint.children,palettePoint(p,joint.id,joint.origin),[c,-s,0,s,c,0,0,0,1]);
   }
   const twist=(.086+.012*Math.sin(17*seed))*gait*Math.sin(phase-.08);
   turn(rig.chest,twist,true);
   turn(rig.head,-twist*.82,true);
   // Long winter coats use the shorter gait cycle. Allow for the wider hem.
   walkingArms(p,rig,phase,gait,time,seed,longCoat);
   if(span>0){walkingLegs(model,p,phase,gait,span);return groundPalette(model,p);}
  }
  if(seated)for(const leg of rig.legs){
   if(!leg.hip||!leg.knee)continue;
   turn(leg.hip,-1.49);
   turn(leg.knee,1.42);
  }
  return p;
 }
 // Cabin-only seated rig. Keep the desk and street animations unchanged.
 // Anatomical directions replace fixed rotations inherited from a standing pose.
 function cabinSeated(model,time){
  const p=lifePose(model,model.palettes.idle,time,0,true);
  for(const leg of model.arms.legs){
   const {hip,knee,foot}=leg;
   if(!hip||!knee||!foot)continue;
   const point=j=>palettePoint(p,j.id,j.origin);
   const H=point(hip),sign=Math.sign(H[0])||1;
   rotateSubtree(p,hip.children,H,rotation(sub(point(knee),H),[sign*.06,-.14,1]));
   const K=point(knee);
   rotateSubtree(p,knee.children,K,rotation(sub(point(foot),K),[sign*.02,-1,.12]));
   // Flat shoes, not ankle rotation inherited from the knee.
   const ankle=point(foot),idle=model.palettes.idle,rest=palettePoint(idle,foot.id,foot.origin);
   for(const id of foot.children){
    const j=id*12;p.set(idle.subarray(j,j+12),j);
    for(let n=0;n<3;n++)p[j+n*4+3]+=ankle[n]-rest[n];
   }
  }
  return p;
 }
 // Seat dimensions in cabin-local tiles; front is +Z in passenger space.
 const cabinSeatGeometry=Object.freeze({top:.060,bottom:.037,front:.029,rear:-.028,halfWidth:.043,backFront:-.020,backTop:.137});
 const cabinFits=new WeakMap();
 function cabinSeatFit(model){
  if(cabinFits.has(model))return cabinFits.get(model);
  const p=cabinSeated(model,0),mesh=skinWithPalette(model,actionPose(model,p,'cabinLap',1).palette);
  const hips=model.arms.legs.map(l=>palettePoint(p,l.hip.id,l.hip.origin));
  const H=blend3(hips[0],hips[1],.5);
  let sole=Infinity,contact=Infinity,rear=Infinity;
  for(let i=0;i<mesh.length;i+=10){
   const x=mesh[i],y=mesh[i+1],z=mesh[i+2];
   sole=Math.min(sole,y);
   if(Math.abs(x-H[0])<.20&&y>H[1]-.18&&y<H[1]+.08&&
      z>H[2]-.16&&z<H[2]+.16)contact=Math.min(contact,y);
   if(y>H[1]-.12&&y<H[1]+.35)rear=Math.min(rear,z);
  }
  // The actual body-to-sole height determines the same scale for sitting
  // and standing; only a per-model immutable fit is cached, never a mesh.
  const seat=cabinSeatGeometry;
  const base=(seat.top+.002-.001)/(contact-sole);
  let best=null,score=Infinity;
  // Fit actual body surfaces in the seat's coordinate system. Moving a
  // passenger slightly forward clears a short shin without growing the body.
  // This bounded search happens only once for a loaded mesh.
  for(let ds=-10;ds<=9;ds++){
   const scale=base+ds*.004;
   if(!Number.isFinite(scale)||scale<.18||scale>.32)continue;
   const y=.001-sole*scale;
   for(let df=0;df<=9;df++){
    const forward=seat.backFront+.004-rear*scale+df*.003;
    let support=Infinity,blocked=false;
    for(let i=0;i<mesh.length;i+=10){
     const x=mesh[i]*scale,h=mesh[i+1]*scale+y,z=mesh[i+2]*scale+forward;
     if(Math.abs(x)>=seat.halfWidth-.001)continue;
     if(z>seat.rear+.001&&z<seat.front-.001){
      if(h>seat.bottom+.001&&h<seat.top-.001){blocked=true;break;}
      if(h>=seat.top-.001)support=Math.min(support,h);
     }
     if(z<seat.backFront-.001&&z>-.043&&h>seat.top+.001&&h<seat.backTop-.001){blocked=true;break;}
    }
    if(blocked||support>seat.top+.010)continue;
    const cost=Math.abs(ds)*.002+df*.003+Math.abs(support-seat.top);
    if(cost<score){score=cost;best={scale,y,forward,sole,contact,rear};}
   }
  }
  if(!best)return null;
  const fit=Object.freeze(best);
  cabinFits.set(model,fit);return fit;
 }
 function cabinPassenger(model,time,phase,gait,stand,seed,step=0){
  const fit=cabinSeatFit(model);
  if(!fit)return null;
  const seated=cabinSeated(model,time);
  const pose=actionPose(model,seated,'cabinLap',1).palette;
  if(stand>0){
   const base=skinPalette(model,phase,gait);
   const walking=lifePose(model,base,time,gait,false,step,seed);
   for(let k=0;k<pose.length;k++)pose[k]=pose[k]*(1-stand)+walking[k]*stand;
  }
  return {palette:pose,scale:fit.scale,y:stand>=1?0:fit.y*(1-stand),forward:fit.forward*(1-stand)+.075*stand};
 }
 // The reduced rig ends at the wrists. Roll the palms flat in bind space,
 // then add a small local flex past the knuckle of the active finger.
 // All desk dimensions below are in normalized body height units.
 const deskCycle=[0,3,7,10,14,21,24,28,31,34,41,46];
 function deskMotion(time,sign){
  const tick=(time%6)*12;
  let stroke=0,index=0;
  for(let i=sign>0?0:1;i<deskCycle.length;i+=2){
   const delta=Math.abs(tick-deskCycle[i]),f=Math.min(delta,72-delta);
   if(f<1.6){stroke=.5+.5*Math.cos(Math.PI*f/1.6);index=i;}
  }
  const pause=Math.max(0,Math.sin((tick-46)*Math.PI/26))*(tick>46?1:0);
  const x=sign*(.111+.026*Math.sin(time*Math.PI+sign*.8)*(1-.8*pause));
  const z=.155+.028*Math.sin(time*Math.PI*5/3+sign*1.6)*(1-.8*pause);
  const middle=(index>>1)%2===1;
  return {stroke,middle,sign,pause,target:[x,.708+.003*pause-.006*stroke,z]};
 }
 function deskWrist(p,arm,hand,motion){
  const s=motion.sign;
  // MPFB's wrist pivot sits part-way up the forearm. The palm direction
  // is the ray from this pivot to the middle fingertip in the rest pose.
  const forward=unit([s*.305,-.541,.783]),across=unit(cross([s*.667,.709,.230],forward));
  const normal=cross(forward,across);
  const f=unit([-s*.21,-.017-.035*motion.stroke,.97]);
  const a=unit(cross([0,1,0],f)),n=cross(f,a);
  const rot=[];
  for(let k=0;k<3;k++)for(let j=0;j<3;j++)
   rot.push(a[k]*across[j]+n[k]*normal[j]+f[k]*forward[j]);
  const q=arm.wrist*12;
  for(let i=0;i<3;i++)p.set(rot.slice(3*i,3*i+3),q+4*i);
  const offset=sub(hand,rotPoint(rot,arm.origins[2]));
  for(let i=0;i<3;i++)p[q+4*i+3]=offset[i];
  Object.assign(motion,{hand,across:a,forward:f});
 }
 function deskPose(model,time){
  const base=lifePose(model,model.palettes.idle,time,0,true);
  const phase=time%6,look=phase>4?Math.sin((phase-4)*Math.PI/2)**2:0;
  const head=model.arms.head;
  if(head){
   const at=palettePoint(base,head.id,head.origin);
   const yaw=.55*look*Math.cos(Math.PI*(time-5)/6),pitch=.245*(1-look);
   let c=Math.cos(yaw),s=Math.sin(yaw);
   rotateSubtree(base,head.children,at,[c,0,s,0,1,0,-s,0,c]);
   c=Math.cos(pitch);s=Math.sin(pitch);
   rotateSubtree(base,head.children,at,[1,0,0,0,c,-s,0,s,c]);
  }
  const motion=[deskMotion(time,1),deskMotion(time,-1)];
  const {palette}=actionPose(model,base,'desk',1,motion);
  // Straighten the relaxed digits against the keys before the active
  // fingertip stroke. Keep the shared street and transit mesh immutable.
  const mesh=skinWithPalette(model,palette,model.flatDigits),joints=model.joints.data;
  const keys=[];
  for(const [i,m] of motion.entries()){
   if(!m.hand)continue;
   const wrist=model.arms[i?'R':'L'].wrist;
   const lateral=m.middle ? .002 : -.019;
   let contact=Infinity,col=0,row=0;
   for(let j=0;j<model.count;j++){
    if(joints[j*4]!==wrist)continue;
    const k=j*10,rel=[mesh[k]-m.hand[0],mesh[k+1]-m.hand[1],mesh[k+2]-m.hand[2]];
    const along=dot(rel,m.forward),side=dot(rel,m.across)*m.sign;
    const curl=Math.min(1,Math.max(0,(along-.117)/.045));
    const flex=Math.max(0,1-Math.abs(side-lateral)/.017);
    mesh[k+1]-=curl*flex*m.stroke*(m.middle ? .0115 : .0165);
    // Drive the key directly under the lowest fingertip, including the
    // simplified mesh while the close character is still loading.
    if(along>.13&&mesh[k+1]<contact){
     contact=mesh[k+1];
     col=Math.round(mesh[k]*.35/.012)+5;
     row=Math.round((mesh[k+2]*.34-.089)/.012);
    }
   }
   keys.push({col,row,stroke:m.stroke});
  }
  return {palette,mesh,keys};
 }
 function actionPose(model,palette,action,amount,desk){
  if(!['photo','umbrella','door','desk','lap','cabinLap','chat'].includes(action)||amount<=.001||!model.arms?.L||!model.arms?.R)return {palette,grip:null};
  const p=new Float32Array(palette),hands=[];
  const sides=action==='lap'||action==='cabinLap'||action==='photo'||action==='desk'?['L','R']:['R'];
  for(const side of sides){
   const arm=model.arms[side],j=[arm.upper,arm.lower,arm.wrist];
   const points=j.map((id,i)=>palettePoint(p,id,arm.origins[i])),[S,E,W]=points;
   const a=Math.hypot(...sub(E,S)),b=Math.hypot(...sub(W,E));if(a<.03||b<.03)return {palette,grip:null};
   const sign=S[0]>=0?1:-1,desired=action==='lap'?[sign*.058,S[1]-.229,S[2]+.122]:action==='door'?[sign*.12,S[1]-.12,S[2]+.27]:action==='desk'&&desk?desk[side==='L'?0:1].target:action==='desk'?[sign*.105,S[1]-.143,S[2]+.205]:action==='photo'?[sign*.045,S[1]+.045,S[2]+.16]:[S[0]*.85,S[1]-.12,S[2]+.12];
   let aim=desired;
   if(action==='chat')aim=[sign*(.09+.055*amount),S[1]-.08,S[2]+.19];
   if(action==='cabinLap'){
    const leg=model.arms.legs[side==='L'?0:1],H=palettePoint(p,leg.hip.id,leg.hip.origin);
    aim=[H[0]+sign*.015,H[1]+.065,H[2]+.07];
   }
   const target=blend3(W,aim,amount),delta=sub(target,S),u=unit(delta);
   const len=Math.max(Math.abs(a-b)+1e-5,Math.min(a+b-1e-5,Math.hypot(...delta)));
   const oldPole=sub(sub(E,S),mul(u,dot(sub(E,S),u))),preferred=action==='lap'||action==='cabinLap'?[sign*.43,-1,-.65]:action==='desk'?[sign*.16,-1,-.40]:[sign*.65,-1,-.15];
   const pole=blend3(unit(oldPole),unit(preferred),amount);
   const v=unit(sub(pole,mul(u,dot(pole,u)))),along=(a*a-b*b+len*len)/(2*len);
   const elbow=add(S,add(mul(u,along),mul(v,Math.sqrt(Math.max(0,a*a-along*along)))));
   const wrist=add(S,mul(u,len));
   rotateSubtree(p,arm.upperChildren,S,rotation(sub(E,S),sub(elbow,S)));
   const nowE=palettePoint(p,arm.lower,arm.origins[1]),nowW=palettePoint(p,arm.wrist,arm.origins[2]);
   rotateSubtree(p,arm.lowerChildren,nowE,rotation(sub(nowW,nowE),sub(wrist,nowE)));
   const hand=palettePoint(p,arm.wrist,arm.origins[2]);
   if(desk)deskWrist(p,arm,hand,desk[side==='L'?0:1]);
   else if(action==='cabinLap')deskWrist(p,arm,hand,{sign,stroke:0});
   hands.push(add(hand,mul(unit(sub(hand,nowE)),.035)));
  }
  const grip=hands.length===2?blend3(hands[0],hands[1],.5):hands[0];
  return {palette:p,grip};
 }
 // CPU compatibility path evaluates precisely the same blended palette as GLSL.
 function skinWithPalette(model,p,flat=null){
  const joints=model.joints.data,weights=model.weights.data,v=new Float32Array(model.rest);
  // Read each corner before replacing it. The output buffer doubles as
  // scratch space for the desk pose, avoiding an extra full mesh copy.
  if(flat)for(let i=0;i<flat.length;i+=7)for(let k=0;k<6;k++)v[flat[i]+k]=flat[i+k+1];
  const base=v;
  for(let i=0;i<model.count;i++){
   const k=i*10,x=base[k],y=base[k+1],z=base[k+2],nx=base[k+3],ny=base[k+4],nz=base[k+5];
   let px=0,py=0,pz=0,a=0,b=0,c=0;
   for(let j=0;j<4;j++){const w=weights[i*4+j];if(!w)continue;const q=joints[i*4+j]*12;
    px+=w*(p[q]*x+p[q+1]*y+p[q+2]*z+p[q+3]);py+=w*(p[q+4]*x+p[q+5]*y+p[q+6]*z+p[q+7]);pz+=w*(p[q+8]*x+p[q+9]*y+p[q+10]*z+p[q+11]);
    a+=w*(p[q]*nx+p[q+1]*ny+p[q+2]*nz);b+=w*(p[q+4]*nx+p[q+5]*ny+p[q+6]*nz);c+=w*(p[q+8]*nx+p[q+9]*ny+p[q+10]*nz);
   }
   const len=Math.hypot(a,b,c)||1;
   v[k]=px;v[k+1]=py;v[k+2]=pz;v[k+3]=a/len;v[k+4]=b/len;v[k+5]=c/len;
  }
  return v;
 }
 function skinFrame(model,clipName,index){
  const base=model.rest,count=model.count,joints=model.joints.data,weights=model.weights.data,skin=model.skin;
  const anim=model.animations.find(a=>a.name===clipName)||model.animations[0];
  const mats=skinMatrices(anim,index,skin.nodes,skin);
  if(!mats)return base;
  const v=new Float32Array(count*10);v.set(base);
  for(let i=0;i<count;i++){
   let px=0,py=0,pz=0,nx=0,ny=0,nz=0;
   for(let k=0;k<4;k++){
    const w=weights[i*4+k];if(w<=0)continue;
    const sm=mats[joints[i*4+k]];
    const p=mat4Point(sm,base[i*10],base[i*10+1],base[i*10+2]);
    px+=p[0]*w;py+=p[1]*w;pz+=p[2]*w;
    const n=mat4Dir(sm,base[i*10+3],base[i*10+4],base[i*10+5]);
    nx+=n[0]*w;ny+=n[1]*w;nz+=n[2]*w;
   }
   const len=Math.hypot(nx,ny,nz)||1;
   v[i*10]=px;v[i*10+1]=py;v[i*10+2]=pz;v[i*10+3]=nx/len;v[i*10+4]=ny/len;v[i*10+5]=nz/len;
   v[i*10+6]=base[i*10+6];v[i*10+7]=base[i*10+7];v[i*10+8]=base[i*10+8];v[i*10+9]=base[i*10+9];
  }
  return v;
 }
 function rigidActor(m){
  if(!m?.rigidTranslation||m.skin||m.targets||m.wheelGroups)throw Error('expected rigid translation actor');
  const vertices=frame(m); // No per-frame recentering or scale: metres.
  return Object.freeze({vertices,triangles:m.tris,authoredSize:Object.freeze(m.size.slice()),translation:m.rigidTranslation});
 }
 function rigidTranslationAt(actor,seconds){
  const clip=actor?.translation;
  if(!clip||!Number.isFinite(seconds))throw Error('invalid rigid animation time');
  const t=clip.times,v=clip.translations;
  if(seconds<=t[0])return v.slice(0,3);
  const last=t.length-1;
  if(seconds>=t[last])return v.slice(last*3,last*3+3);
  let i=1;while(t[i]<seconds)i++;
  const w=(seconds-t[i-1])/(t[i]-t[i-1]),o=(i-1)*3;
  return [0,1,2].map(k=>v[o+k]+(v[o+3+k]-v[o+k])*w);
 }
 function pedestrian(m){
  if(m.rigidTranslation)throw Error('pedestrian cannot use rigid translation');
  if(m.skin)return skinnedPedestrian(m);
  if(m.targets?.length!==12)throw Error('expected twelve walking poses');
  if(m.size[1]<.5||m.size[1]>3||m.size[0]>2||m.size[2]>2)throw Error('pedestrian must use metre dimensions');
  const norm=a=>{
   for(let i=0;i<a.length;i+=10){
    a[i]=(a[i]-m.centre[0])/m.size[1];a[i+1]=(a[i+1]-m.min[1])/m.size[1];a[i+2]=(a[i+2]-m.centre[1])/m.size[1];
    if(Math.abs(a[i])>1.5||a[i+1]<-.15||a[i+1]>1.35||Math.abs(a[i+2])>1.5)throw Error('pose outside actor bounds');
   }
   return a;
  };
  return {idle:norm(frame(m)),frames:m.targets.map(t=>norm(frame(m,t))),triangles:m.tris};
 }
 function vehicle(m){
  if(m.skin||m.targets?.length||m.rigidTranslation)throw Error('vehicle must be static');
  const v=frame(m),s=[m.size[0]/2,m.size[1],m.size[2]/2];
  for(let i=0;i<v.length;i+=10){
   v[i]=(v[i]-m.centre[0])/s[0];v[i+1]=(v[i+1]-m.min[1])/s[1];v[i+2]=(v[i+2]-m.centre[1])/s[2];
   const n=Math.hypot(v[i+3]*s[0],v[i+4]*s[1],v[i+5]*s[2]);
   for(let k=0;k<3;k++)v[i+3+k]=v[i+3+k]*s[k]/n;
  }
  const wheelGroups=m.wheelGroups?m.wheelGroups.groups.map(g=>({
   axis:g.axis,center:[(g.center[0]-m.centre[0])/s[0],(g.center[1]-m.min[1])/s[1],(g.center[2]-m.centre[1])/s[2]],
   radiusNormY:g.radiusNormY/s[1],radiusNormZ:g.radiusNormZ/s[2],
   ranges:g.ranges.map(r=>({startVertex:r.startVertex,vertexCount:r.vertexCount}))
  })):null;
  const wheelRuns=wheelGroups?wheelGroups.flatMap((g,gi)=>g.ranges.map(r=>({startVertex:r.startVertex,endVertex:r.startVertex+r.vertexCount,group:gi}))).sort((a,b)=>a.startVertex-b.startVertex):null;
  return {vertices:v,triangles:m.tris,authoredSize:m.size.slice(),wheelGroups,wheelRuns,wheelRangeStatus:m.wheelRangeStatus||'static-profile',wheelMetadataSha256:m.wheelGroups?.metadataSha256||null};
 }
 function wheelPose(model,distanceTiles,height,length,poses=null){
  if(!model?.wheelRuns?.length)return null;
  const travelled=Number.isFinite(distanceTiles)?distanceTiles:0;
  if(!Array.isArray(poses)||poses.length!==model.wheelRuns.length)poses=model.wheelRuns.map(r=>({startVertex:r.startVertex,endVertex:r.endVertex,group:r.group,center:model.wheelGroups[r.group].center,co:1,si:0,zComp:1}));
  for(let i=0;i<model.wheelRuns.length;i++){
   const r=model.wheelRuns[i],pose=poses[i];
   const g=model.wheelGroups[r.group],radius=g.radiusNormY*height,radiusZ=g.radiusNormZ*length;
   if(!(radius>1e-8)||!(radiusZ>1e-8))throw Error('wheel radius outside actor bounds');
   const angle=travelled/radius;
   pose.co=Math.cos(angle);pose.si=Math.sin(angle);pose.zComp=radius/radiusZ;
  }
  return poses;
 }
 // One identity and weather selection shared by both renderers. Only the
 // bounded temperature bucket and discrete garment choices affect caching.
 const looks=new WeakMap();
 const woolPalette=['#a33b3b','#2f5d8a','#4a6b3a','#8a6a2f','#5a4a6a','#b0703c'];
 const canopyPalette=['#29445f','#803a43','#265b55','#654566','#b68841'];
 function clothingTemperature(game){
  if(!game)return 17;
  const env=game.environment;
  const t=env?.temperatureC,snow=env?.atmosphere?.snowfall;
  // Falling snow cools the clothing decision sooner than the thermometer.
  // A thawing snowbank alone does not force coats on a warm afternoon.
  if(Number.isFinite(t)&&t>=-100&&t<=70){
    const flakes=Number.isFinite(snow)?Math.min(1,Math.max(0,snow)):game.weather==='snow'?1:0;
    return t-Math.max(0,t-1)*flakes;
  }
  if(game.weather==='snow'||game.snow>.2)return 1;
  const live=game.liveWeather;
  return Number.isFinite(live?.temp)&&live.temp>=-100&&live.temp<=70&&game.liveFresh?.()?live.temp:17;
 }
 function appearance(p,game){
  const weather=game?.environment?.atmosphere;
  const rain=Number.isFinite(weather?.rain)&&Number.isFinite(weather?.storm)?
    Math.min(1,Math.max(0,weather.rain+weather.storm)):
    (game?.weather==='rain'||game?.weather==='storm'?1:0);
  const sd=Number.isFinite(p.seed)?p.seed-Math.floor(p.seed):0;
  const t=Math.round(clothingTemperature(game)*2)/2;
  // People raise umbrellas at different rain intensities and keep them
  // up while the last visible shower passes. Do not trigger on wet ground.
  const umbrella=sd<.5&&rain>.09+.86*sd;
  const previous=looks.get(p);
  if(previous&&previous.seed===sd&&previous.t===t&&previous.umbrella===umbrella)return previous;
  const cold=t<=9,freezing=t<=2,hot=t>=24,coat=t<=9+6*(1-sd);
  const scarf=!hot&&(freezing||(cold&&sd<.85)),hat=freezing?'beanie':cold&&sd<.55?'cap':null;
  const skirt=!coat&&sd>.74,bag=sd>.34&&sd<.56;
  const wool=woolPalette[Math.floor(sd*61)%woolPalette.length],canopy=canopyPalette[Math.floor(sd*17)%canopyPalette.length];
  const look=Object.freeze({seed:sd,t,coat,scarf,hat,umbrella,hot,skirt,bag,wool,canopy,season:coat?'winter':'summer',
   key:(coat?'C':'c')+(scarf?'S':'s')+(hat||'-')+(umbrella?'U':'u')+(hot?'H':'h')+(skirt?'K':'k')+(bag?'B':'b')});
  looks.set(p,look);
  return look;
 }
 // The shipped summer and winter catalogues have different ordering and
 // sizes. Pair the nearest available outfit by the authored body profiles
 // in tools/peds/catalogue.json. Other catalogues retain independent indexing.
 const winterLooks=[7,9,5,12,11,9,3,1,4,7,5,8,12,2,10,8,6,8,7,3,5,2,1,10];
 function create(manifest,load,now=()=>Date.now(),options={}){
  const maxBytes=options.decodedBytes??limits.decodedBytes,maxLoads=options.concurrent??limits.concurrent;
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||!Number.isSafeInteger(maxLoads)||maxLoads<1)throw Error('invalid actor cache limits');
  const byPed={summer:[],winter:[]},byVehicle=new Map(),entries=new Map(),seen=new Set(),ids=new Set();
  for(const p of (manifest.pedestrians||[]).slice(0,limits.pedestrians)){
   if(safeFile(p.file)&&['summer','winter'].includes(p.season)&&typeof p.id==='string'&&!ids.has(p.id)&&!seen.has(p.file)){
    byPed[p.season].push(p);seen.add(p.file);ids.add(p.id);
   }
  }
  for(const p of (manifest.vehicles||[]).slice(0,limits.vehicles)){
   if(safeFile(p.file)&&['sedan','hatch','taxi','police','van','semi','bus','trolleybus','tram'].includes(p.kind)&&typeof p.profile==='string'&&!seen.has(p.file)){
    const key=p.kind+'|'+p.profile;if(!byVehicle.has(key)){byVehicle.set(key,p);seen.add(p.file);}
   }
  }
  let bytes=0,active=0,epoch=0,generation=0,evictions=0,failures=0;
  // Street models and close-up people share both memory and loading slots.
  // Evict the oldest unpinned entry across the two registries. A local
  // ceiling (close-ups) can evict only its own entries to make room.
  const pool=options.pool||{entries:new Map(),bytes:0,active:0};
  function drop(k,q){
   if(q.value){pool.bytes-=q.bytes;bytes-=q.bytes;pool.entries.delete(q);}
   entries.delete(k);
  }
  function size(value){
   if(value.vertices)return value.vertices.byteLength+(value.wheelGroups||[]).reduce((n,g)=>n+96+(g.ranges?.length||0)*80,0);
   if(!value.rest)return value.idle.byteLength+value.frames.reduce((n,a)=>n+a.byteLength,0);
   const buffers=new Set([value.rest.buffer,value.joints.data.buffer,value.weights.data.buffer,value.skin.inverseBind.buffer]);
   if(value.flatDigits)buffers.add(value.flatDigits.buffer);
   for(const clip of value.animations)for(const sm of clip.samplers){buffers.add(sm.input.buffer);buffers.add(sm.output.buffer);}
   buffers.add(value.palettes.idle.buffer);for(const p of value.palettes.walk)buffers.add(p.buffer);buffers.add(value.groundIndices.buffer);
   return [...buffers].reduce((n,b)=>n+b.byteLength,0);
  }
  function touch(k,q){
   q.epoch=epoch;
   pool.entries.delete(q);pool.entries.set(q,q.owner);
  }
  function admit(k,q,value){
   const need=size(value);
   if(need>Math.min(maxBytes,limits.decodedBytes)){q.retry=now()+60000;return;}
   for(const [e,owner] of pool.entries){
    if(bytes+need<=maxBytes)break;
    if(owner===entries&&e.epoch!==epoch)e.evict();
   }
   if(bytes+need>maxBytes){q.retry=now()+1000;return;}
   for(const e of pool.entries.keys()){
    if(pool.bytes+need<=limits.decodedBytes)break;
    if(!e.pinned())e.evict();
   }
   if(pool.bytes+need>limits.decodedBytes){q.retry=now()+1000;return;}
   q.value=value;q.bytes=need;bytes+=need;pool.bytes+=need;
   q.epoch=epoch-1;q.owner=entries;
   q.pinned=()=>q.epoch===epoch;
   q.evict=()=>{drop(k,q);evictions++;};
   pool.entries.set(q,entries);
  }
  function get(entry,convert){
   if(!entry)return null;const k=entry.file;let q=entries.get(k);
   if(q?.value){touch(k,q);return q.value;}
   if(q?.pending||q?.retry>now()||active>=maxLoads||pool.active>=limits.concurrent)return null;
   q={pending:true,retry:0,value:null,bytes:0,epoch:-1};entries.set(k,q);active++;pool.active++;
   const version=generation;
   Promise.resolve().then(()=>load('assets/actors/'+k)).then(m=>{
    if(version!==generation)return;
    if(!m)throw Error('actor unavailable');
    admit(k,q,convert(m));
   }).catch(()=>{if(version===generation){q.retry=now()+60000;failures++;}}).finally(()=>{q.pending=false;active--;pool.active--;});
   return null;
  }
  const paired=byPed.summer.length===winterLooks.length&&byPed.winter.length===12&&
   ['summer','winter'].every(s=>byPed[s].every((p,index)=>p.id==='ped-'+s+'-'+String(index+1).padStart(2,'0')));
  function pedestrianEntry(seed,season){
   const a=byPed[season];if(!Array.isArray(a)||!a.length)return null;
   const index=Math.abs(Math.floor((Number.isFinite(seed)?seed:0)*997));
   return a[paired&&season==='winter'?winterLooks[index%winterLooks.length]-1:index%a.length];
  }
  function vehicleEntry(kind,profile){return byVehicle.get(kind+'|'+profile)||null;}
  return {
   pedestrianEntry,vehicleEntry,
   begin(){epoch++;},
   clear(){generation++;for(const [k,q] of entries)drop(k,q);},
   pedestrian(seed,season){return get(pedestrianEntry(seed,season),pedestrian);},
   vehicle(kind,profile){return get(vehicleEntry(kind,profile),vehicle);},
   stats(){return {configuredPedestrians:byPed.summer.length+byPed.winter.length,configuredVehicles:byVehicle.size,
    ready:[...entries.values()].filter(q=>q.value).length,pending:active,bytes,budget:maxBytes,evictions,failures,sharedBytes:pool.bytes,sharedPending:pool.active,sharedBudget:limits.decodedBytes};}
  };
 }
 const pool={entries:new Map(),bytes:0,active:0};
 const registry=create(typeof SofiaActorManifest==='undefined'?{}:SofiaActorManifest,url=>SofiaGltf.load(url,false),undefined,{pool});
 // Reserve at least six MiB for the base street fleet.
 const closeRegistry=create(typeof SofiaClosePeople==='undefined'?{}:SofiaClosePeople,
   url=>SofiaGltf.load(url,false),undefined,{pool,decodedBytes:18*1024*1024,concurrent:1});
 function person(seed,season,detailed){
  if(detailed){
   const entry=registry.pedestrianEntry(seed,season);
   if(entry&&entry.id===closeRegistry.pedestrianEntry(seed,season)?.id){
    const high=closeRegistry.pedestrian(seed,season);
    if(high)return high;
   }
  }
  return registry.pedestrian(seed,season);
 }
 return Object.freeze({person,closeRegistry,create,pedestrian,vehicle,rigidActor,rigidTranslationAt,wheelPose,skinFrame,skinPalette,skinWithPalette,faceFrame,lifePose,cabinSeatGeometry,cabinSeatFit,cabinPassenger,deskPose,actionPose,appearance,clothingTemperature,registry,limits});
})();
