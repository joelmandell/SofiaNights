'use strict';
/* Original Sofia park/street asset recipes. Local coordinates, +Y up, +Z front.
   No road or collision changes: use only existing decoration/park plots. */
const SofiaEnvironment=(()=>{
 const plants={
 tree:[
  ['linden-round','#60814a','#769555',.35,.90,3],
  ['linden-tall','#547b43','#80a45e',.30,1.10,3],
  ['linden-wide','#648d4b','#8da960',.40,.78,3],
  ['linden-young','#72924f','#96b36c',.24,.75,2],
  ['linden-urban','#557741','#6a8c4c',.31,.87,2],
  ['linden-autumn','#a18a45','#d1ab54',.34,.92,3]],
 chestnut:[
  ['chestnut-round','#537b40','#7ba054',.39,1.05,3],
  ['chestnut-spread','#608448','#84a260',.44,.95,4],
  ['chestnut-bloom','#6c914f','#b9c9a0',.38,1.12,3],
  ['chestnut-young','#729750','#93ad67',.28,.82,2]],
 pine:[
  ['spruce','#30563a','#436c43',.30,1.25,4],
  ['black-pine','#36583b','#52774a',.35,1.13,3],
  ['young-fir','#3d6845','#65915b',.22,.92,3],
  ['mountain-fir','#294e37','#46794b',.34,1.35,4]],
 bush:[
  ['boxwood','#507842','#76974f',.19,.25,3],
  ['rose-shrub','#4c7a42','#b65a69',.21,.27,3],
  ['privet','#6b8c44','#95ac64',.21,.31,3],
  ['barberry','#814c48','#b87866',.18,.23,2]]
 };
 const furniture={
 bench:[
  ['wood-cast-iron','#8b6845','#353b3b',1,1,'slats'],
  ['green-park','#58724c','#3d4943',1,.94,'slats'],
  ['stone-seat','#b9b2a1','#9d9787',.96,.98,'stone'],
  ['modern-seat','#9b6b48','#5e6263',.96,.9,'solid'],
  ['backless','#b18a58','#5d6463',1,.88,'backless'],
  ['historic','#805335','#303631',.92,1.05,'slats']],
 lamp:[
  ['historic-lantern','#394345','#ffe0a2',1,1,'lantern'],
  ['modern-flat','#747c80','#f1f3df',1,.92,'flat'],
  ['double-lantern','#414a48','#ffe1a3',1,1.05,'double'],
  ['globe','#59605c','#fff0c8',.9,.94,'globe'],
  ['park-lantern','#405c4c','#ffe1ae',.86,.85,'lantern'],
  ['boulevard','#737b80','#f4e8cc',1,1.12,'flat']],
 shelter:[
  ['steel-canopy','#687c85','#d6ae47',1,1,'flat'],
  ['green-canopy','#557367','#c3d6c6',1,1,'flat'],
  ['arched-canopy','#65767e','#e7e2d4',.94,1.03,'arch'],
  ['yellow-canopy','#c3a04d','#eee6d0',1,.95,'flat'],
  ['blue-canopy','#496f8a','#c8dce2',.96,1,'arch'],
  ['heritage-canopy','#725b46','#b6a48b',.94,.97,'flat']],
 bin:[
  ['green-bin','#42724f','#233f32',1,1,'round'],
  ['slatted-bin','#9b7955','#4a5453',1,1,'square'],
  ['recycle-blue','#467bab','#dce1df',1,1.06,'square'],
  ['metal-bin','#737d7d','#4e5555',.9,1,'round'],
  ['stone-bin','#b5b1a2','#5a5a54',1,.94,'square'],
  ['recycle-yellow','#c8aa43','#525b56',1,1.05,'square']],
 planter:[
  ['terracotta','#b96b4b','#779451',1,1,'round'],
  ['stone-trough','#b3ac9d','#678b47',1,1,'square'],
  ['dark-planter','#4e595a','#6a9353',.9,1.15,'square'],
  ['wood-planter','#947351','#91a65c',1,.9,'square'],
  ['white-pot','#e3dfd1','#698b50',.9,1,'round'],
  ['concrete-pot','#989b93','#728b54',1,.95,'round']],
 bollard:[
  ['cast-bollard','#3e484a','#d7d6c9',1,1,'round'],
  ['steel-bollard','#8c999b','#e2e4df',.9,1,'round'],
  ['stone-bollard','#b5b0a4','#d8d1c3',1,.85,'square'],
  ['yellow-bollard','#d9b540','#4d5250',.9,1.1,'round'],
  ['black-bollard','#404445','#d4d7d6',.8,.95,'square'],
  ['heritage-bollard','#495c50','#a9b9ac',1,1.05,'round']],
 fountain:[
  ['stone-mineral','#c8c0ab','#708f9d',1,1,'square'],
  ['round-fountain','#b0ada4','#6e98b5',1,.9,'round'],
  ['granite-fountain','#888b8c','#83a0b0',.9,1.1,'square'],
  ['white-fountain','#e3ddd0','#7295b2',1,.95,'round'],
  ['brick-fountain','#a6745c','#6e91ad',.94,1,'square'],
  ['heritage-fountain','#c5b89f','#7d9bac',1,1.08,'round']]
 };
 for(const group of [plants,furniture]){for(const a of Object.values(group)){a.forEach(Object.freeze);Object.freeze(a);}Object.freeze(group);}
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const pick=(group,k,n)=>{if(!own(group,k))return null;const a=group[k],i=Number.isSafeInteger(n)?n:0;return a[((i%a.length)+a.length)%a.length];};
 const seed=(x,y)=>Math.abs(Math.imul(x|0,73856093)^Math.imul(y|0,19349663));
 // Stagger late-season bud break, leaf change and leaf drop across seven
 // turn boundaries. The same site is always early or late, independently
 // of the camera and rendering tier. Cache keys remain four buckets.
 function siteSeason(kind,x,y,season,time){
  if(kind==='pine')return 1;
  if(!Number.isFinite(time)||time<0)return season;
  const advance=20*(seed(x,y)%7);
  return time%1200+advance>=1200?(season+1)%4:season;
 }
 // Shared geometry and sprite lookups request the same recipe many times.
 // Cache the small, finite set by recipe, season and distance tier only.
 const plantRecipes=new Map();
 function vegetation(kind,n,near=true,season=1){
  const p=pick(plants,kind,n);if(!p)return null;
  const seasonIndex=Number.isFinite(season)?((Math.trunc(season)%4)+4)%4:1;
  const [id,base1,base2,r,h,lobes]=p,shapes=[];
  const visibleSeason=kind==='pine'?1:seasonIndex;
  const recipeKey=id+'|'+!!near+'|'+visibleSeason;
  if(plantRecipes.has(recipeKey))return plantRecipes.get(recipeKey);
  const phase=plants[kind].indexOf(p)*.71;
  const seasonScale=[.79,1,.93,0][visibleSeason];
  const blend=(a,b,t)=>{
   const av=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)),bv=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));
   return '#'+av.map((v,i)=>Math.round(v+(bv[i]-v)*t).toString(16).padStart(2,'0')).join('');
  };
  // Reserve the rose colour for individual flowers, not whole foliage lobes.
  let c1=base1,c2=id==='rose-shrub'?'#78944c':base2;
  if(kind==='tree'||kind==='chestnut'){
   if(id==='linden-autumn'&&visibleSeason<2){c1='#6a8740';c2='#a1b859';}
   if(id==='chestnut-bloom'&&visibleSeason===1)c2='#8eae65';
   if(visibleSeason===0){c1=blend(c1,'#b5d77a',.28);c2=blend(c2,'#d7e99b',.18);}
   else if(visibleSeason===2){
    const chestnut=kind==='chestnut';
    c1=blend(base1,chestnut?'#aa4b28':'#bb7734',.63+.12*Math.sin(phase));
    c2=blend(base2,chestnut?'#ce7435':'#e3b940',.72+.10*Math.cos(phase));
   }
   else if(visibleSeason===3){c1='#795b43';c2='#9a7754';}
  }else if(kind==='bush'&&visibleSeason===2){
   const red=id==='barberry';
   c1=blend(c1,red?'#92262d':'#b66a3c',red ? .68 : .28);
   c2=blend(c2,red?'#db5939':'#d59a50',red ? .62 : .24);
  }else if(kind==='bush'&&visibleSeason===0){
   c1=blend(c1,'#b5d77a',.20);c2=blend(c2,'#d7e99b',.14);
  }else if(kind==='bush'&&visibleSeason===3){
   c1=blend(c1,'#84785e',.16);c2=blend(c2,'#a39470',.14);
  }
  const add=(shape,...args)=>shapes.push({shape,args});
  const crown=(x,y,z,rad,col,seg,rings)=>{
   add('sphere',x,y,z,rad,col,seg,rings);
   if(near)shapes[shapes.length-1].foliage=true;
  };
  if(kind==='bush'){
   const rose=id==='rose-shrub',berry=id==='barberry';
   if((rose||berry)&&visibleSeason===3){
    for(let i=0;i<(near?7:4);i++){
     const a=phase+i*2.39996,x=r*.70*Math.cos(a),z=r*.70*Math.sin(a),y=h*(.62+.115*(i%4));
     add('branch',.13*x,0,.13*z,x,y,z,.009,.002,'#6e5038');
     if(near){
      add('branch',.58*x,y*.58,.58*z,x-z*.32,y*.93,z+x*.32,.005,.0015,'#80543c');
      if(i%2===0)add('sphere',x,y,z,.011,'#943026',4,3);
     }
    }
   }else{
    const count=near?lobes:1;
    for(let i=0;i<count;i++){
     const a=i*6.283/count;
     crown(Math.cos(a)*r*(near ? .32 : 0),h*.55,Math.sin(a)*r*(near ? .32 : 0),
       r*(near ? .63 : .91),i%2?c2:c1,near?8:5,near?5:3);
    }
    const flowers=rose&&visibleSeason<2,fruit=(rose||berry)&&visibleSeason===2;
    if(near&&(flowers||fruit))for(let i=0;i<9;i++){
     const a=(i%lobes)*6.283/lobes,theta=i*2.39996;
     const x=(Math.cos(a)*.32+Math.cos(theta)*.38)*r,z=(Math.sin(a)*.32+Math.sin(theta)*.38)*r;
     const y=h*.55+r*.50;
     add('sphere',x,y,z,r*(flowers ? .125 : .062),flowers?(i%2?base2:'#e68f97'):'#ad382f',5,3);
     if(flowers)add('sphere',x,y+r*.091,z,r*.058,'#e6bb68',4,2);
    }
   }
  }else if(kind==='pine'){
   add('cylinder',0,0,0,h*.55,.035,near?7:4,'#65503a');
   const count=near?lobes:2;
   for(let i=0;i<count;i++){
    const step=i/(count-1),y=h*(.18+step*.42),width=r*(1-step*.48)*(near ? .86 : 1);
    add('cone',0,0,y,width,h*(.50-.10*step),near?12:6,i%2?c2:c1);
    // Stagger the horizontal boughs around the central leader. Their
    // top faces collect snow through the normal-based surface shader.
    if(near)shapes[shapes.length-1].bough=phase+i*1.41;
   }
  }else{
   add('cylinder',0,0,0,h*.63,.045,near?8:4,'#70543e');
   const shade=blend(c1,'#243828',.35);
   const count=near?lobes+2:3;
   // Same principal limbs and terminal buds in all four seasons. Winter
   // exposes the forks and fine shoots under the leafy crown.
   if(visibleSeason!==3){
    if(near)crown(0,h*.76,0,r*.69*seasonScale,shade,7,4);
    else crown(0,h*.78,0,r*(.42+.58*seasonScale),c1,6,4);
   }
   for(let i=0;i<count;i++){
    const a=i*2.39996+phase,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const level=h*.69+r*(i%3)*.10;
    if(near||visibleSeason===3)
     add('branch',0,h*(.30+i*.036),0,x*.58,level,z*.58,.023,.007,'#634934');
    if(visibleSeason===3){
     const length=.74+.08*(i%3),rise=.13+.05*(i%2);
     add('branch',x*.58,level,z*.58,x*length-z*.23,level+h*rise,z*length+x*.23,.007,.0018,c1);
     if(near)add('branch',x*.58,level,z*.58,x*.84+z*.30,level+h*.09,z*.84-x*.30,.006,.0016,c2);
    }else if(near){
     crown(x*.58,level,z*.58,r*(.38+.028*(i%3))*seasonScale,i%2?c1:shade,6,3);
     const tipLevel=level+r*.25;
     crown(x*.64,tipLevel,z*.64,r*.32*seasonScale,i%3?c2:c1,5,3);
     if(kind==='chestnut'&&visibleSeason===0)shapes[shapes.length-1].bloom=true;
    }
   }
   if(visibleSeason===3){
    add('branch',0,h*.59,0,.12*r,h*.78+r*.93,-.08*r,.024,.002,c1);
    if(near)for(const side of [-1,1])
     add('branch',.05*r,h*.76,-.04*r,r*.37*side,h*.94,r*.19,.009,.002,c2);
   }else if(near)crown(.12*r,h*.78+r*.51,-.08*r,r*.54*seasonScale,c2,7,4);
  }
  for(const part of shapes){Object.freeze(part.args);Object.freeze(part);}
  const asset=Object.freeze({id,shapes:Object.freeze(shapes),near:!!near,season:visibleSeason});
  plantRecipes.set(recipeKey,asset);
  return asset;
 }
 // A walking body does not occupy a tree's entire vertical canopy. Clip
 // the actual generated mesh triangles against a conservative head-height
 // plane, and bound their horizontal projection. Keep the ordinary crowd
 // clearance recipe unchanged. All detail levels/seasons are considered.
 const bodyRadii=new Map();
 function plantBodyRadius(kind,n,scale,bodyHeight){
  if(!(scale>0)||!(bodyHeight>0))return 0;
  const asset=vegetation(kind,n,true,1);
  if(!asset)return 0;
  // Round height up for a small, bounded cache across randomized scales.
  const limit=Math.ceil(bodyHeight/scale*50)/50,key=asset.id+'|'+limit;
  if(bodyRadii.has(key))return bodyRadii.get(key)*scale;
  let radius2=0;
  const include=(x,z)=>{radius2=Math.max(radius2,x*x+z*z);};
  for(let season=0;season<4;season++)for(const near of [true,false]){
   const v=mesh(vegetation(kind,n,near,season)).vertices;
   for(let start=0;start<v.length;start+=30){
    for(let edge=0;edge<3;edge++){
     const a=start+edge*10,b=start+((edge+1)%3)*10;
     const ay=v[a+1],by=v[b+1],inside=ay<=limit;
     if(inside)include(v[a],v[a+2]);
     if(inside!==(by<=limit)){
      const t=(limit-ay)/(by-ay);
      include(v[a]+(v[b]-v[a])*t,v[a+2]+(v[b+2]-v[a+2])*t);
     }
    }
   }
  }
  const radius=Math.sqrt(radius2);
  if(bodyRadii.size>=128)bodyRadii.clear();
  bodyRadii.set(key,radius);
  return radius*scale;
 }
 function street(kind,n,near=true){
  const p=pick(furniture,kind,n);if(!p)return null;
  const [id,c1,c2,w,h,style]=p,shapes=[];
  const add=(shape,...args)=>shapes.push({shape,args});
  const box=(x0,z0,x1,z1,y0,y1,c,em=0)=>add('box',x0*w,z0*w,x1*w,z1*w,y0*h,y1*h,c,em);
  const cyl=(x,z,y0,y1,r,c)=>add('cylinder',x*w,z*w,y0*h,y1*h,r*w,near?10:5,c);
  if(kind==='bench'){
   for(const s of [-1,1])box(s*.105-.012,-.045,s*.105+.012,.045,0,.065,c2);
   if(style==='slats'&&near){for(let i=0;i<3;i++)box(-.15,-.045+i*.03,.15,-.020+i*.03,.065,.079,c1);}
   else box(-.15,-.05,.15,.05,.065,.083,c1);
   if(style!=='backless'){
    for(const s of [-1,1])box(s*.105-.009,-.058,s*.105+.009,-.040,.072,.15,c2);
    if(near&&style==='slats')for(let i=0;i<3;i++)box(-.15,-.061,.15,-.043,.089+i*.022,.103+i*.022,c1);
    else box(-.15,-.061,.15,-.043,.085,.15,c1);
   }
   if(near&&style==='slats')for(const s of [-1,1])box(s*.132-.009,-.048,s*.132+.009,.047,.095,.107,c2);
  }else if(kind==='lamp'){
   cyl(0,0,0,.42,.012,c1);cyl(0,0,0,.042,.022,c1);
   if(style==='globe')add('sphere',0,.447*h,0,.032*w,c2,near?10:5,near?6:3,.8);
   else {
    const offsets=style==='double'?[-.07,.07]:[0];
    for(const x of offsets){
     if(x)box(Math.min(x,0)-.008,-.009,Math.max(x,0)+.008,.009,.40,.418,c1);
     box(x-.028,-.028,x+.028,.028,.42,.466,c2,.8);
     box(x-.036,-.036,x+.036,.036,.466,.481,c1);
    }
   }
  }else if(kind==='shelter'){
   box(-.35,-.12,.35,.12,0,.025,'#b7b2a7');
   for(const x of [-.30,.30])for(const z of [-.092,.092])box(x-.012,z-.012,x+.012,z+.012,.025,.32,c1);
   if(style==='arch'){
    box(-.35,-.13,.35,.13,.32,.342,c1);
    box(-.35,-.065,.35,.065,.342,.368,c2);
   }else box(-.35,-.14,.35,.14,.32,.346,c1);
   box(-.35,.116,.35,.14,.315,.345,c2);
   box(-.23,-.095,.23,-.04,.075,.09,'#947351');
   for(const x of [-.19,.19])box(x-.012,-.09,x+.012,-.045,.025,.075,c1);
   if(near)box(-.30,-.10,.30,-.086,.026,.065,c1);
  }else if(kind==='bin'){
   if(style==='round'){cyl(0,0,0,.12,.044,c1);cyl(0,0,.12,.134,.048,c2);}
   else {box(-.042,-.042,.042,.042,0,.12,c1);box(-.048,-.048,.048,.048,.12,.135,c2);}
   if(near)box(-.024,.043,.024,.048,.10,.118,'#222a29');
  }else if(kind==='planter'){
   if(style==='round')cyl(0,0,0,.10,.080,c1);
   else box(-.082,-.082,.082,.082,0,.10,c1);
   add('sphere',0,.12*h,0,.065*w,c2,near?8:5,near?4:3);
  }else if(kind==='bollard'){
   if(style==='round')cyl(0,0,0,.14,.018,c1);
   else box(-.018,-.018,.018,.018,0,.14,c1);
   if(near)cyl(0,0,.115,.128,.019,c2);
  }else if(kind==='fountain'){
   if(style==='round'){cyl(0,0,0,.05,.23,c1);cyl(0,0,.05,.056,.205,c2);}
   else {box(-.23,-.23,.23,.23,0,.05,c1);box(-.205,-.205,.205,.205,.05,.056,c2);}
   cyl(0,0,.05,.22,.036,c1);
   if(near){cyl(0,0,.18,.20,.085,c1);cyl(0,0,.22,.26,.011,c2);}
  }
  return {id,shapes,near:!!near};
 }
 // Shared original geometry compiler. Shapes are centred on the ground.
 const meshes=new Map(),rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 function mesh(asset){
  if(!asset)return null;
  const key=asset.id+'|'+asset.near+'|'+(asset.season??1);
  if(meshes.has(key))return meshes.get(key);
  const v=[];
  const point=(p,n,col,em)=>v.push(p[0],Math.max(0,p[1]),p[2],...n,...col,em||0);
  function tri(a,b,c,na,nb,nc,col,em){point(a,na,col,em);point(b,nb,col,em);point(c,nc,col,em);}
  function quad(a,b,c,d,n,col,em){tri(a,b,c,n,n,n,col,em);tri(a,c,d,n,n,n,col,em);}
  // Folded, tapered sprays. The lit upper halves provide the snow ledges
  // that were missing on the old smooth vertical evergreens.
  function spray(a,b,c,color){
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
   const X=c[0]-a[0],Y=c[1]-a[1],Z=c[2]-a[2];
   const n=[y*Z-z*Y,z*X-x*Z,x*Y-y*X];
   const len=Math.hypot(...n);
   if(len<1e-8)return;
   const unit=n.map(k=>k/len);
   tri(a,b,c,unit,unit,unit,color);
  }
  for(const part of asset.shapes){
   const a=part.args;
   if(part.shape==='branch'){
    const [x0,y0,z0,x1,y1,z1,r0,r1,c]=a,col=rgb(c),dx=x1-x0,dy=y1-y0,dz=z1-z0,len=Math.hypot(dx,dy,dz)||1;
    const d=[dx/len,dy/len,dz/len];let u=[-d[2],0,d[0]],ul=Math.hypot(...u);
    if(ul<1e-8){u=[1,0,0];ul=1;}u=u.map(v=>v/ul);
    const v=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],seg=asset.near?6:4;
    for(let i=0;i<seg;i++){
     const a0=i*2*Math.PI/seg,a1=(i+1)*2*Math.PI/seg;
     const radial=t=>[u[0]*Math.cos(t)+v[0]*Math.sin(t),u[1]*Math.cos(t)+v[1]*Math.sin(t),u[2]*Math.cos(t)+v[2]*Math.sin(t)];
     const n0=radial(a0),n1=radial(a1),p0=[x0+n0[0]*r0,y0+n0[1]*r0,z0+n0[2]*r0],p1=[x0+n1[0]*r0,y0+n1[1]*r0,z0+n1[2]*r0],
       q0=[x1+n0[0]*r1,y1+n0[1]*r1,z1+n0[2]*r1],q1=[x1+n1[0]*r1,y1+n1[1]*r1,z1+n1[2]*r1];
     tri(p0,p1,q1,n0,n1,n1,col);tri(p0,q1,q0,n0,n1,n0,col);
    }
   }else if(part.shape==='box'){
    const [x,z,X,Z,y,Y,c,em]=a,col=rgb(c);
    quad([x,Y,z],[x,Y,Z],[X,Y,Z],[X,Y,z],[0,1,0],col,em);
    quad([x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z],[0,0,1],col,em);
    quad([X,y,z],[x,y,z],[x,Y,z],[X,Y,z],[0,0,-1],col,em);
    quad([x,y,z],[x,y,Z],[x,Y,Z],[x,Y,z],[-1,0,0],col,em);
    quad([X,y,Z],[X,y,z],[X,Y,z],[X,Y,Z],[1,0,0],col,em);
   }else if(part.shape==='sphere'){
    const [x,y,z,r,c,seg,rings,em]=a,col=rgb(c);
    const at=(i,j)=>{
     const u=i*Math.PI*2/seg,t=j*Math.PI/rings,n=[Math.sin(t)*Math.cos(u),Math.cos(t),Math.sin(t)*Math.sin(u)];
     const rad=part.foliage?r*(1+.11*Math.sin(13*x+7*z+4*j+u*3)*Math.sin(t)):r;
     return [[x+rad*n[0],y+rad*n[1],z+rad*n[2]],n];
    };
    for(let i=0;i<seg;i++)for(let j=0;j<rings;j++){
     const [a,na]=at(i,j),[b,nb]=at(i+1,j),[c,nc]=at(i+1,j+1),[d,nd]=at(i,j+1);
     if(j!==0)tri(a,b,c,na,nb,nc,col,em);
     if(j!==rings-1)tri(a,c,d,na,nc,nd,col,em);
    }
    if(part.foliage)for(let i=0;i<seg;i++){
     const angle=i*2.39996+x*17+z*13,u=Math.cos(angle)*r,w=Math.sin(angle)*r;
     const y0=y+r*(i%3-1)*.35;
     const root=[x+u*.71,y0,z+w*.71],tip=[x+u*1.14,y0+r*.13,z+w*1.14];
     const light=col.map(k=>Math.min(1,k*1.16));
     spray(root,[x+u*.93-w*.18,y0+r*.17,z+w*.93+u*.18],tip,light);
     spray(root,tip,[x+u*.93+w*.18,y0-r*.07,z+w*.93-u*.18],col);
    }
    if(part.bloom)for(let i=0;i<5;i++){
     // Chestnut flowers grow in upright, cream-coloured clusters.
     const angle=i*2.39996+x*11,dx=r*.77*Math.cos(angle),dz=r*.77*Math.sin(angle);
     const X=x+dx,Z=z+dz,Y=y+r*.50,tip=[X,Y+r*.51,Z];
     for(let k=0;k<4;k++){
      const t=k*Math.PI/2,f=t+Math.PI/2,w=.15*r;
      spray([X+w*Math.cos(t),Y,Z+w*Math.sin(t)],tip,
        [X+w*Math.cos(f),Y,Z+w*Math.sin(f)],k%2?rgb('#f6edce'):rgb('#e1cb9f'));
     }
    }
   }else{
    const cone=part.shape==='cone',x=a[0],z=a[1],y=a[2],Y=cone?y+a[4]:a[3],r=cone?a[3]:a[4],seg=a[5],col=rgb(a[6]);
    for(let i=0;i<seg;i++){
     const u=i*Math.PI*2/seg,w=(i+1)*Math.PI*2/seg,co=Math.cos(u),si=Math.sin(u),cs=Math.cos(w),sn=Math.sin(w);
     const p=[x+r*co,y,z+r*si],q=[x+r*cs,y,z+r*sn],h=cone?r/(Y-y):0,L=Math.hypot(1,h);
     const n=[co/L,h/L,si/L],m=[cs/L,h/L,sn/L];
     if(cone)tri(p,q,[x,Y,z],n,m,n,col);
     else{
      const P=[p[0],Y,p[2]],Q=[q[0],Y,q[2]];
      tri(p,q,Q,n,m,m,col);tri(p,Q,P,n,m,n,col);
      tri([x,Y,z],Q,P,[0,1,0],[0,1,0],[0,1,0],col);
     }
    }
    if(part.bough!=null)for(let i=0;i<seg;i++){
     const t=part.bough+i*2*Math.PI/seg,u=Math.cos(t)*r,w=Math.sin(t)*r;
     const reach=1.04+.11*Math.sin(4*t+part.bough);
     const center=[x+u*.52,y+r*.28,z+w*.52];
     const tip=[x+u*reach,y-r*.12,z+w*reach];
     const ridge=[x+u*.81,y+r*.18,z+w*.81];
     for(const side of [-1,1]){
      const edge=[x+u*.84-w*.21*side,y-r*.055,z+w*.84+u*.21*side];
      const shade=col.map(k=>k*(side>0?1.14:.93));
      if(side>0){spray(center,edge,ridge,shade);spray(ridge,edge,tip,shade);}
      else {spray(center,ridge,edge,shade);spray(ridge,tip,edge,shade);}
     }
    }
   }
  }
 const model={id:asset.id,season:asset.season??1,vertices:new Float32Array(v),triangles:v.length/30,footprint:[1,1]};
  meshes.set(key,model);return model;
 }
 function decoration(kind,variant,near=true,season=1){
  if(own(plants,kind))return {asset:vegetation(kind,variant,near,season),scale:kind==='tree'||kind==='chestnut' ? .85 : 1};
  const k=kind==='tramstop'?'shelter':kind;
  return own(furniture,k)?{asset:street(k,variant,near),scale:1}:null;
 }
 // Bound the actual near/far furniture meshes for safe plaza clearance.
 // The recipe IDs and variant catalog are finite; no per-position cache.
 const streetBounds=new Map();
 function furnitureBounds(kind,n){
  const asset=street(kind,n,true);if(!asset)return null;
  if(streetBounds.has(asset.id))return streetBounds.get(asset.id);
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const near of [true,false]){
   const v=mesh(street(kind,n,near)).vertices;
   for(let i=0;i<v.length;i+=10){
    minX=Math.min(minX,v[i]);maxX=Math.max(maxX,v[i]);
    minZ=Math.min(minZ,v[i+2]);maxZ=Math.max(maxZ,v[i+2]);
   }
  }
  const bounds=Object.freeze({minX,minZ,maxX,maxZ});streetBounds.set(asset.id,bounds);return bounds;
 }
 // Horizontal component of the canopy shader in the isometric projection.
 // Used to sway cached sprites around the trunk without regenerating them.
 function canopySway(x,z,env,seconds){
  if(!(env?.windMps>0))return 0;
  const phase=x*.91+z*.67,t=seconds*1.8;
  const along=.52+.32*Math.sin(phase+t)+.16*Math.sin(phase*2.7+t*2.3);
  const cross=.14*Math.sin(phase-t*1.6);
  const east=env.windEast??.951,south=env.windSouth??-.309;
  return Math.min(.045,env.windMps*.003)*((east-south)*along-(east+south)*cross);
 }
 return Object.freeze({plants,furniture,vegetation,street,seed,siteSeason,mesh,decoration,canopySway,plantBodyRadius,furnitureBounds});
})();
