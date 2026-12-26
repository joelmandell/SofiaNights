'use strict';
/* Original Sofia residential meshes. +Z front, +Y up, ground-centred.
   Shared geometry for WebGL and menu previews; presentation tiles, not metres. */
const SofiaHomes=(()=>{
 const families={
 oldhouse:{size:[1,1],floors:1,profiles:[
 ['cream-vine','#f0e5cf','#a8493c','gable','shutters',.80,.72],
 ['brick-cottage','#bc8b73','#75463c','hip','brick',.77,.67],
 ['plaster-veranda','#e5d7ba','#ab593c','gable','veranda',.72,.69],
 ['yellow-corner','#dfc480','#805447','hip','shutters',.82,.76],
 ['stone-house','#c0b9a6','#6d6962','gable','stone',.70,.72],
 ['green-villa','#b8c5a9','#9d543d','hip','veranda',.76,.66]]},
 townhouse:{size:[1,1],floors:2,profiles:[
 ['largo-classic','#e9dcc4','#8f4a3e','gable','classical',.84,.77],
 ['art-nouveau','#d1d6c5','#68574c','hip','bay',.80,.81],
 ['yellow-townhouse','#dfc589','#985543','gable','classical',.86,.74],
 ['brick-cornice','#bc8978','#6a4b41','flat','bay',.83,.77],
 ['white-courtyard','#f0e8d8','#a05b43','hip','balcony',.78,.75],
 ['stone-terrace','#c9c0ad','#6f6b62','flat','classical',.86,.80]]},
 panel:{size:[2,2],floors:5,profiles:[
 ['mladost-slab','#cfc9bd','#8d8b86','flat','panel',.87,.55],
 ['lyulin-renovated','#e3c184','#777875','flat','panel',.86,.60],
 ['blue-balconies','#bfc9cc','#818891','flat','balcony',.70,.77],
 ['concrete-tower','#b5b4ac','#787a76','flat','panel',.64,.65],
 ['red-insulated','#d5a39a','#77706c','flat','panel',.85,.64],
 ['two-wing-block','#c9c7bc','#83817a','flat','bay',.78,.69]]},
 villa:{size:[2,1],floors:2,profiles:[
 ['lozenets-hip','#f3e8d2','#9d4636','hip','balcony',.72,.73],
 ['garden-gable','#d7dbc5','#a7634c','gable','veranda',.75,.65],
 ['stone-villa','#bdb6a5','#68665f','hip','stone',.66,.72],
 ['white-modern-villa','#ece9df','#6a747a','flat','glass',.74,.70],
 ['brick-garden','#c58d78','#795042','gable','balcony',.70,.76],
 ['terraced-villa','#dfd1b3','#9a6144','flat','bay',.77,.71]]},
 modern:{size:[2,2],floors:6,profiles:[
 ['glass-coop','#dfe4e6','#7d8489','flat','glass',.80,.70],
 ['terracotta-coop','#cc9f88','#6a7377','flat','balcony',.78,.76],
 ['white-frame','#eee9df','#818a8c','flat','glass',.84,.63],
 ['dark-corner','#a7b2b7','#505b62','flat','bay',.76,.81],
 ['green-terrace','#cad4c0','#757b70','flat','balcony',.82,.75],
 ['stone-coop','#d5c7b3','#6d6c68','flat','classical',.78,.68]]},
 tower:{size:[2,2],floors:10,profiles:[
 ['boulevard-tower','#d8dde0','#6f767b','flat','glass',.62,.65],
 ['white-tower','#eeeae1','#808385','flat','balcony',.65,.68],
 ['blue-tower','#b7cbd4','#687985','flat','glass',.58,.72],
 ['stone-tower','#cbbfac','#75716c','flat','bay',.69,.61],
 ['bronze-tower','#c9ada0','#655e5a','flat','panel',.61,.64],
 ['stepped-tower','#d2d7d2','#6e7774','flat','balcony',.68,.67]]}
 };
 for(const f of Object.values(families)){Object.freeze(f.size);f.profiles.forEach(Object.freeze);Object.freeze(f.profiles);Object.freeze(f);}
 Object.freeze(families);
 const has=k=>Object.prototype.hasOwnProperty.call(families,k);
 // A rectangular home may not rotate sideways outside its persisted plot.
 const entrance=Object.freeze({height:.265,halfWidth:.075,groundFloor:.33});
 function orientation(w,d,angle){
  if(!Number.isFinite(angle))return 0;
  const n=Math.round(angle/(Math.PI/2)),quarter=((n%4)+4)%4;
  if(w===d)return quarter*Math.PI/2;
  if(quarter===0||quarter===2)return quarter*Math.PI/2;
  return Math.cos(angle)<-1e-8?Math.PI:0;
 }
 const variantIndex=v=>((Number.isSafeInteger(v)?v:0)%6+6)%6;
 function profile(type,variant=0){
  if(!has(type))return null;
  const f=families[type],p=f.profiles[variantIndex(variant)];
  return {id:p[0],wall:p[1],roofColour:p[2],roof:p[3],facade:p[4],w:f.size[0]*p[5],d:f.size[1]*p[6],floors:f.floors,size:f.size};
 }
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 const shade=(c,k)=>c.map(v=>Math.max(0,Math.min(1,v*k)));
 const cache=new Map();
 function mesh(type,variant=0,level=1,detail=true){
  const p=profile(type,variant);if(!p)return null;
  const lv=Math.max(1,Math.min(3,Math.floor(level)||1)),key=[type,variantIndex(variant),lv,!!detail].join('|');
  if(cache.has(key))return cache.get(key);
  const v=[],wall=rgb(p.wall),roof=rgb(p.roofColour),trim=shade(wall,1.14),dark=shade(wall,.72),
   glass=rgb('#354c60'),door=rgb('#674b3b'),metal=rgb('#727d82'),stone=rgb('#a6a296');
  function tri(a,b,c,col,em=0){
   const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);
   const n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n);
   if(l<1e-10)return;
   for(const q of [a,b,c])v.push(...q,...n.map(x=>x/l),...col,em);
  }
  function quad(a,b,c,d,col,em=0){tri(a,b,c,col,em);tri(a,c,d,col,em);}
  function front(x0,x1,y0,y1,z,col,em=0){quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],col,em);}
  function back(x0,x1,y0,y1,z,col,em=0){quad([x1,y0,z],[x0,y0,z],[x0,y1,z],[x1,y1,z],col,em);}
  // A corner index and the lamp brightness share the material channel.
  // Decode before interpolation so the two triangles have continuous UVs.
  function windowGlass(a,b,c,d,light){
   const start=v.length;
   quad(a,b,c,d,glass);
   let i=start+9;
   for(const corner of [0,1,3,0,3,2]){
    v[i]=-32-2*corner-light;i+=10;
   }
  }
  function box(x0,z0,x1,z1,y0,y1,col,top=col){
   quad([x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],top);
   front(x0,x1,y0,y1,z1,col);back(x0,x1,y0,y1,z0,col);
   quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],col);
   quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],col);
  }
  const w=p.w,d=p.d,x0=-w/2,x1=w/2,z0=-d/2,z1=d/2;
  const fh=type==='oldhouse'?.33:type==='townhouse'||type==='villa'?.31:.24;
  const floors=p.floors+(lv-1)*(p.floors>=5?1:0),base=.035,groundFloor=Math.max(fh,entrance.groundFloor),h=base+groundFloor+(floors-1)*fh+(lv-1)*.025;
  box(-p.size[0]*.45,-p.size[1]*.45,p.size[0]*.45,p.size[1]*.45,0,.014,rgb('#9d9c81'),rgb('#b4b1a0'));
  box(x0,z0,x1,z1,.014,base,stone);box(x0,z0,x1,z1,base,h,wall);
  const rise=p.roof==='flat'?0:Math.min(w,d)*.27,ex=.025;
  const a=[x0-ex,h,z0-ex],b=[x1+ex,h,z0-ex],c=[x1+ex,h,z1+ex],e=[x0-ex,h,z1+ex];
  if(p.roof==='gable'){
   const r0=[x0-ex,h+rise,0],r1=[x1+ex,h+rise,0];
   quad(a,r0,r1,b,roof);quad(e,c,r1,r0,shade(roof,.94));tri(a,e,r0,wall);tri(c,b,r1,wall);
  }else if(p.roof==='hip'){
   const r=[0,h+rise,0];tri(a,r,b,roof);tri(b,r,c,shade(roof,.94));tri(c,r,e,roof);tri(e,r,a,shade(roof,.94));
  }else{
   box(x0-.012,z0-.012,x1+.012,z1+.012,h,h+.045,roof);
   box(x0+.035,z0+.035,x1-.035,z0+.06,h+.045,h+.082,trim);
   box(x0+.035,z1-.06,x1-.035,z1-.035,h+.045,h+.082,trim);
   if(detail&&floors>3)box(-w*.16,-d*.13,w*.16,d*.13,h+.045,h+.15,dark);
  }
  const cols=Math.max(2,Math.round(w/(detail?.25:.37)));
  front(-entrance.halfWidth,entrance.halfWidth,base,base+entrance.height,z1+.005,door);
  if(detail){
   front(-.052,.052,base+.14,base+.23,z1+.007,glass,.18);
   front(.045,.054,base+.10,base+.125,z1+.009,metal);
  }
  for(let fl=0;fl<floors;fl++){
   const floorH=fl===0?groundFloor:fh,y=base+(fl===0?0:groundFloor+(fl-1)*fh),wh=floorH*.53,y0=y+floorH*.29;
   if(['classical','panel','brick'].includes(p.facade))front(x0,x1,y+.008,y+.028,z1+.003,p.facade==='brick'?dark:trim);
   for(let j=0;j<cols;j++){
    const cx=x0+(j+.5)*w/cols,ww=Math.min(w/cols*.55,.16);
    if(fl!==0||Math.abs(cx)-ww*.75>entrance.halfWidth+.015){
     if(detail)front(cx-ww*.58,cx+ww*.58,y0-.012,y0+wh+.012,z1+.003,trim);
     const left=cx-ww*.44,right=cx+ww*.44,z=z1+.005;
     windowGlass([left,y0,z],[right,y0,z],[right,y0+wh,z],[left,y0+wh,z],(j+fl)%3===0?.28:.03);
     if(detail){
      const k=(j*31+fl*17+variantIndex(variant)*7)%11;
      if(floors<=4){
       box(cx-ww*.61,z1,cx+ww*.61,z1+.026,y0-.017,y0-.004,dark,trim);
       front(cx-ww*.44,cx+ww*.44,y0+wh*.65,y0+wh*.65+.007,z1+.009,trim);
       if(k%3===0)front(cx-ww*.42,cx-ww*.20,y0,y0+wh,z1+.006,shade(wall,.81));
      }
      front(cx-.006,cx+.006,y0,y0+wh,z1+.007,trim);
      if(p.facade==='shutters')for(const s of [-1,1])front(cx+s*ww*.68-.016,cx+s*ww*.68+.016,y0,y0+wh,z1+.008,roof);
     }
     if(fl>0&&['balcony','glass','bay','panel'].includes(p.facade)&&(p.facade!=='panel'||j%2===0)){
      const dep=p.facade==='bay'?.045:.060;
      if(detail){box(cx-ww*.75,z1,cx+ww*.75,z1+dep,y0-.036,y0-.013,trim);front(cx-ww*.72,cx+ww*.72,y0-.013,y0+.065,z1+dep,p.facade==='glass'?glass:metal);
       front(cx-ww*.72,cx+ww*.72,y0+.065,y0+.074,z1+dep,shade(metal,.55));
       for(const side of [-1,1]){
        const x=cx+side*ww*.72;
        const a=side>0?z1:z1+dep,b=side>0?z1+dep:z1;
        quad([x,y0-.013,a],[x,y0+.074,a],[x,y0+.074,b],[x,y0-.013,b],shade(metal,.78));
       }
       if((j+fl*3+variantIndex(variant))%7===0){
        front(cx-.042,cx+.042,y0+.04,y0+.071,z1+dep+.005,rgb('#ad5942'));
        front(cx-.046,cx+.046,y0+.071,y0+.094,z1+dep+.005,rgb('#577844'));
       }
      }
      else front(cx-ww*.65,cx+ww*.65,y0-.024,y0+.030,z1+.009,metal);
     }
    }
    if(detail&&floors<=4){
     back(cx-ww*.56,cx+ww*.56,y0-.012,y0+wh+.012,z0-.002,trim);
     back(cx-.005,cx+.005,y0,y0+wh,z0-.009,trim);
     box(cx-ww*.61,z0-.023,cx+ww*.61,z0,y0-.017,y0-.004,dark,trim);
    }
    const lit=(j+fl*3+variantIndex(variant))%5===0;
    const left=cx-ww*.44,right=cx+ww*.44,z=z0-.005;
    windowGlass([right,y0,z],[left,y0,z],[left,y0+wh,z],[right,y0+wh,z],lit?.31:.04);
   }
   for(const side of [-1,1])for(let j=0;j<Math.max(1,Math.round(d/(detail?.30:.45)));j++){
    const n=Math.max(1,Math.round(d/(detail?.30:.45))),cz=z0+(j+.5)*d/n,ww=Math.min(d/n*.50,.13),x=side*(w/2+.005);
    const aa=[x,y0,cz+side*ww/2],bb=[x,y0,cz-side*ww/2],cc=[x,y0+wh,cz-side*ww/2],dd=[x,y0+wh,cz+side*ww/2];
    if(detail){
     const x=side*(w/2+.002),u=cz+side*(ww/2+.01),v=cz-side*(ww/2+.01);
     quad([x,y0-.011,u],[x,y0-.011,v],[x,y0+wh+.01,v],[x,y0+wh+.01,u],trim);
    }
    windowGlass(aa,bb,cc,dd,(fl+j+variantIndex(variant))%4===0?.34:.025);
    if(detail&&floors<=4){
     // Wrap the projecting stone sill and painted timber sash around
     // the gable wall as well. Keep both sides inside the plot.
     const face=(a,b,lo,hi,depth,col)=>{
      const x=side*(w/2+depth),u=cz-side*a,v=cz-side*b;
      quad([x,lo,u],[x,lo,v],[x,hi,v],[x,hi,u],col);
     };
     const top=y0+wh,r=ww*.5,sash=shade(trim,.94);
     const ledge=(inner,outer,extent,lo,hi,col,cap)=>box(
       side>0?x1+inner:x0-outer,cz-extent,side>0?x1+outer:x0-inner,cz+extent,lo,hi,col,cap);
     ledge(0,.026,r+.021,y0-.019,y0-.005,shade(stone,.8),trim);
     ledge(0,.014,r+.016,top+.002,top+.014,dark,trim);
     face(-.004,.004,y0,top,.010,sash);
     face(-r,r,y0+wh*.65,y0+wh*.65+.007,.012,sash);
     for(const sign of [-1,1]){
      const mid=sign*(r+.005);
      face(mid-.005,mid+.005,y0-.005,top+.002,.009,sash);
     }
     if((fl+2*j+variantIndex(variant)+(side>0?1:0))%4===1){
      ledge(.006,.034,r*.85,y0-.004,y0+.018,rgb('#9d503a'),rgb('#513a29'));
      for(let k=-2;k<=2;k++){
       const a=k*r*.31,tip=y0+.031+.012*Math.cos(k*7.5+j);
       face(a-.011,a+.011,y0+.018,tip,.023+.002*k,k%2?rgb('#52763a'):rgb('#76944c'));
       face(a-.006,a+.006,tip-.003,tip+.007,.028+.001*k,k%2?rgb('#dc594c'):rgb('#f6c193'));
      }
     }
    }
   }
  }
  if(detail&&p.roof!=='flat')box(x1-w*.28,z0+d*.15,x1-w*.15,z0+d*.29,h,h+rise+.09,dark);
  if(detail&&p.facade==='veranda'){
   box(x0+.03,z1,x1-.03,z1+.085,base,base+.025,stone);
   box(x0+.03,z1,x1-.03,z1+.085,base+groundFloor*.85,base+groundFloor*.92,roof);
   for(const x of [x0+.055,x1-.055])box(x-.012,z1+.065,x+.012,z1+.085,base,base+groundFloor*.85,door);
  }
  if(detail){
   const slate=rgb('#414c52'),brass=rgb('#d5a652');
   // Limestone jambs, transom, threshold and a sheltered porch light.
   for(const s of [-1,1]){
    const x=s*(entrance.halfWidth+.01);
    box(x-.009,z1,x+.009,z1+.022,base,base+.265,trim);
    front(s*.032-.021,s*.032+.021,base+.022,base+.105,z1+.008,shade(door,.73));
    front(s*.032-.017,s*.032+.017,base+.028,base+.098,z1+.011,shade(door,1.15));
   }
   box(-.102,z1,.102,z1+.054,.015,base,stone,trim);
   front(-.003,.003,base+.14,base+.23,z1+.011,brass);
   box(-.098,z1,.098,z1+.022,base+.26,base+.276,trim);
   if(p.facade!=='veranda'){
    box(-.12,z1,.12,z1+.064,base+.278,base+.29,slate,roof);
    for(const s of [-1,1])box(s*.088-.005,z1+.016,s*.088+.005,z1+.048,base+.251,base+.26,metal);
   }
   front(.105,.129,base+.197,base+.237,z1+.012,slate);
   front(.109,.125,base+.202,base+.23,z1+.016,rgb('#f6d79d'),.78);
   // Continuous perimeter cornice and two rainwater downpipes.
   box(x0-.009,z0-.009,x1+.009,z1+.009,h-.025,h-.006,dark,trim);
   for(const x of [x0+.012,x1-.012]){
    box(x-.005,z1+.001,x+.005,z1+.013,base,h-.025,slate,metal);
    if(floors<=3)for(let y=base+.05;y<h-.06;y+=.14)
      box(x-.008,z1,x+.008,z1+.016,y,y+.009,metal);
   }
   if(p.roof==='flat'){
    for(const x of [x0+.035,x1-.06])box(x,z0+.06,x+.025,z1-.06,h+.045,h+.082,trim);
    if(floors>3){
     box(-w*.17,-d*.14,w*.17,d*.14,h+.15,h+.17,slate,metal);
     for(const sx of [-1,1]){
      const x=sx*w*.28;
      box(x-.052,-.05,x+.052,.05,h+.045,h+.102,metal,trim);
      for(let j=-2;j<=2;j++){
       const z=j*.015;
       quad([x-.038,h+.106,z-.003],[x-.038,h+.106,z+.003],[x+.038,h+.106,z+.003],[x+.038,h+.106,z-.003],slate);
      }
     }
    }
   }else{
    // Raised overlapping tile courses follow each sloping face.
    const cap=shade(roof,1.18),courses=Math.max(6,Math.round(d*12));
    for(const s of [-1,1])for(let i=1;i<courses;i++){
     const t=i/courses,u=t+.019,hip=p.roof==='hip';
     const pt=(q,k)=>[k*(x1+ex)*(hip?1-q:1),h+rise*q+.004,s*(z1+ex)*(1-q)];
     quad(pt(t,-s),pt(t,s),pt(u,s),pt(u,-s),i%2?cap:shade(roof,.78));
     if(hip){
      const edge=(q,k)=>[s*(x1+ex)*(1-q),h+rise*q+.004,k*(z1+ex)*(1-q)];
      quad(edge(t,s),edge(t,-s),edge(u,-s),edge(u,s),cap);
     }
    }
    if(p.roof==='gable')box(x0-ex,-.016,x1+ex,.016,h+rise-.006,h+rise+.012,roof,cap);
    const l=x1-w*.28,r=x1-w*.15;
    box(l-.009,z0+d*.15-.01,r+.009,z0+d*.29+.01,h+rise+.09,h+rise+.108,stone,slate);
    for(const x of [l+.018,r-.018])box(x-.012,z0+d*.22-.012,x+.012,z0+d*.22+.012,h+rise+.108,h+rise+.14,roof,slate);
   }
  }
  const asset={id:p.id,type,variant:variantIndex(variant),level:lv,detail:!!detail,vertices:new Float32Array(v),triangles:v.length/30,
   footprint:p.size.slice(),height:h+rise,source:'SofiaNights original geometry',axis:'+Z forward / +Y up',anchor:'ground centre'};
  cache.set(key,asset);return asset;
 }
 // The board and build-menu share one face projector. Work in plot-local
 // coordinates, +X/+Z towards the viewer, with a consistent ground anchor.
 function projected(m,{angle=0,halfWidth=32,halfHeight=16,heightScale=64,night=false,center=true}={}){
  const co=Math.cos(angle),si=Math.sin(angle),v=m.vertices,faces=[];
  const depthY=2*halfHeight/heightScale;
  const offsetX=center?m.footprint[0]/2:0,offsetZ=center?m.footprint[1]/2:0;
  let lx=Infinity,ly=Infinity,hx=-Infinity,hy=-Infinity;
  for(let i=0;i<v.length;i+=30){
   const nx=v[i+3]*co+v[i+5]*si,ny=v[i+4],nz=-v[i+3]*si+v[i+5]*co;
   if(nx+nz+ny*depthY<=1e-8)continue;
   const pts=[0,10,20].map(o=>{
    const j=i+o,x=v[j]*co+v[j+2]*si+offsetX,z=-v[j]*si+v[j+2]*co+offsetZ,y=v[j+1];
    return [(x-z)*halfWidth,(x+z)*halfHeight-y*heightScale,x+z+y*depthY];
   });
   for(const q of pts){lx=Math.min(lx,q[0]);ly=Math.min(ly,q[1]);hx=Math.max(hx,q[0]);hy=Math.max(hy,q[1]);}
   const light=.64+.36*Math.max(0,nx*.35+ny*.8+nz*.48);
   const raw=v[i+9],lightValue=raw<=-32&&raw>-40?(-raw-32)%2:raw;
   const em=night?Math.max(0,lightValue):0;
   const col=[6,7,8].map((o,k)=>Math.round(Math.max(0,Math.min(1,v[i+o]*light*(night?.55:1)+em*[1.45,1.05,.48][k]))*255));
   faces.push({pts,depth:pts.reduce((n,q)=>n+q[2],0)/3,col,order:i});
  }
  faces.sort((a,b)=>a.depth-b.depth||a.order-b.order);
  return {faces,bounds:[lx,ly,hx,hy]};
 }
 function paint(ctx,projection,scale,ox,oy){
  for(const f of projection.faces){
   ctx.beginPath();f.pts.forEach((q,i)=>ctx[i?'lineTo':'moveTo'](ox+q[0]*scale,oy+q[1]*scale));ctx.closePath();
   ctx.fillStyle='rgb('+f.col.join(',')+')';ctx.fill();
  }
 }
 function preview(type,variant,level,size){
  const m=mesh(type,variant,level,true);if(!m)return null;
  const cv=document.createElement('canvas');cv.width=cv.height=size*2;
  const ctx=cv.getContext('2d'),p=projected(m),[lx,ly,hx,hy]=p.bounds;
  const scale=cv.width*.92/Math.max(hx-lx,hy-ly),ox=cv.width/2-(lx+hx)*scale/2,oy=cv.height/2-(ly+hy)*scale/2;
  paint(ctx,p,scale,ox,oy);
  return cv.toDataURL('image/png');
 }
 return Object.freeze({families,has,profile,mesh,preview,variantIndex,entrance,orientation,projected,paint});
})();
