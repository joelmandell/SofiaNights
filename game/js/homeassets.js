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
     front(cx-ww*.44,cx+ww*.44,y0,y0+wh,z1+.005,glass,((j+fl)%3===0)?.28:.03);
     if(detail){
      front(cx-.006,cx+.006,y0,y0+wh,z1+.007,trim);
      if(p.facade==='shutters')for(const s of [-1,1])front(cx+s*ww*.68-.016,cx+s*ww*.68+.016,y0,y0+wh,z1+.008,roof);
     }
     if(fl>0&&['balcony','glass','bay','panel'].includes(p.facade)&&(p.facade!=='panel'||j%2===0)){
      const dep=p.facade==='bay'?.045:.060;
      if(detail){box(cx-ww*.75,z1,cx+ww*.75,z1+dep,y0-.036,y0-.013,trim);front(cx-ww*.72,cx+ww*.72,y0-.013,y0+.065,z1+dep,p.facade==='glass'?glass:metal);}
      else front(cx-ww*.65,cx+ww*.65,y0-.024,y0+.030,z1+.009,metal);
     }
    }
    back(cx-ww*.44,cx+ww*.44,y0,y0+wh,z0-.005,glass,.12);
   }
   for(const side of [-1,1])for(let j=0;j<Math.max(1,Math.round(d/(detail?.30:.45)));j++){
    const n=Math.max(1,Math.round(d/(detail?.30:.45))),cz=z0+(j+.5)*d/n,ww=Math.min(d/n*.50,.13),x=side*(w/2+.005);
    const aa=[x,y0,cz+side*ww/2],bb=[x,y0,cz-side*ww/2],cc=[x,y0+wh,cz-side*ww/2],dd=[x,y0+wh,cz+side*ww/2];
    quad(aa,bb,cc,dd,glass,.10);
   }
  }
  if(detail&&p.roof!=='flat')box(x1-w*.28,z0+d*.15,x1-w*.15,z0+d*.29,h,h+rise+.09,dark);
  if(detail&&p.facade==='veranda'){
   box(x0+.03,z1,x1-.03,z1+.085,base,base+.025,stone);
   box(x0+.03,z1,x1-.03,z1+.085,base+groundFloor*.85,base+groundFloor*.92,roof);
   for(const x of [x0+.055,x1-.055])box(x-.012,z1+.065,x+.012,z1+.085,base,base+groundFloor*.85,door);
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
   const em=night?Math.max(0,v[i+9]):0;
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
