'use strict';
// Original lofts in local coordinates (forward, up, right), in game tiles.
// Each row in the dimensions table identifies a representative generation.
// The profile curves and trim are artistic approximations.
const StreetCars=(()=>{
 const cars=StreetCarDimensions.map(([make,name,style,generation,year,length,width,height,wheelbase])=>
  Object.freeze({make,name,style,generation,year,length,width,height,wheelbase}));
 const choices={hatch:cars.filter(c=>'bhcmj'.includes(c.style)),sedan:cars.filter(c=>'dfsrwp'.includes(c.style))};
 // Distinct immutable identities keep service liveries out of the
 // ordinary civilian mesh cache even when a donor nameplate is shared.
 const serviceCars={
  taxi:['Corolla','V60','Octavia','V50'],
  police:['3 Series','V70','A4','V60']
 };
 for(const [kind,names] of Object.entries(serviceCars)){
  serviceCars[kind]=names.map(name=>Object.freeze({...cars.find(c=>c.name===name),kind}));
 }
 function choose(kind,id){
  // Driver variants increment by ten for each recurring kind. Selecting
  // on the actor id avoids confining every taxi to the two estate bodies.
  const pool=serviceCars[kind]||choices[kind];if(!pool)return null;
  let hash=2166136261;
  for(const ch of String(id))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return pool[(hash>>>0)%pool.length];
 }
 // Glasshouse measurements in hundredths of the half body length. Each tuple
 // runs from the foot of the rear glass to the header, brow and cowl. These
 // are hand-shaped silhouettes, not surveyed or manufacturer CAD data.
 const cabin={
  Yaris:[-92,-69,14,57], 'Yaris Cross':[-94,-70,16,50], Corolla:[-68,-39,8,47], Auris:[-94,-72,17,56],
  Avensis:[-67,-44,14,47], Aygo:[-95,-65,11,57], RAV4:[-95,-77,14,44], 'C-HR':[-88,-51,9,47],
  Prius:[-82,-39,-4,52], 'Land Cruiser':[-97,-91,24,38],
  Golf:[-96,-79,19,51], Polo:[-95,-76,17,53], Passat:[-68,-44,12,43], Tiguan:[-95,-81,19,50],
  'T-Roc':[-93,-63,16,47], 'T-Cross':[-96,-80,21,52], Touran:[-96,-86,29,60], Touareg:[-94,-73,14,43],
  'A-Class':[-93,-65,10,49], 'B-Class':[-95,-77,20,59], 'C-Class':[-70,-41,6,40],
  'E-Class':[-67,-41,7,40], 'S-Class':[-70,-46,6,39], 'G-Class':[-98,-95,20,28],
  GLC:[-94,-72,12,42], GLE:[-95,-73,13,44], 'M-Class':[-96,-79,20,48],
  '1 Series':[-93,-67,12,46], '2 Series':[-65,-35,-5,32], '3 Series':[-66,-38,4,36],
  '4 Series':[-74,-34,-6,33], '5 Series':[-68,-41,5,37], '7 Series':[-71,-49,7,37],
  X1:[-94,-75,16,46], X3:[-94,-71,11,41], X5:[-94,-73,9,40], X7:[-96,-85,11,41],
  Corsa:[-93,-65,16,52], Astra:[-93,-70,15,54], Vectra:[-66,-44,14,46], Insignia:[-76,-43,6,42],
  Zafira:[-96,-81,29,63], Meriva:[-96,-81,26,59], Mokka:[-92,-68,15,48], Grandland:[-94,-73,17,49],
  A3:[-94,-74,15,47], A4:[-67,-43,10,40], A5:[-73,-42,6,41], A6:[-77,-44,4,42], A8:[-71,-48,9,40],
  Q3:[-93,-68,15,45], Q5:[-95,-73,11,42], Q7:[-95,-82,14,42], Q8:[-92,-62,9,40],
  Octavia:[-72,-44,11,45], Fabia:[-95,-79,17,51], Superb:[-72,-48,11,43], Kamiq:[-94,-75,19,50],
  Karoq:[-95,-78,18,49], Kodiaq:[-95,-81,16,49], Scala:[-95,-74,19,53], Yeti:[-97,-88,23,48],
  206:[-93,-66,12,61], 207:[-93,-68,11,60], 208:[-94,-70,14,54], 307:[-93,-70,20,62],
  308:[-93,-69,8,44], 508:[-72,-41,5,40], 2008:[-94,-71,15,49], 3008:[-90,-55,13,48], 5008:[-96,-84,18,51],
  Clio:[-92,-66,10,51], 'Mégane':[-93,-67,12,51], 'Scénic':[-94,-74,16,53], Laguna:[-76,-45,10,45],
  Captur:[-93,-69,15,54], Kadjar:[-94,-72,16,53], Austral:[-94,-73,16,50], Zoe:[-93,-69,16,61],
  i10:[-94,-76,22,56], i20:[-93,-69,15,52], i30:[-94,-71,16,52], Tucson:[-94,-68,14,46],
  'Santa Fe':[-98,-91,21,44], Kona:[-93,-72,14,49], 'Ioniq 5':[-93,-61,10,55], 'Ioniq 6':[-83,-38,0,49],
  Focus:[-93,-70,10,46], Fiesta:[-92,-64,14,58], Mondeo:[-73,-44,8,43], Kuga:[-94,-71,12,50],
  Puma:[-90,-61,12,51], 'C-Max':[-95,-76,20,61], 'S-Max':[-94,-71,19,60], Galaxy:[-97,-85,25,61],
  Mustang:[-78,-34,-9,29], Ceed:[-93,-70,12,50], XCeed:[-91,-61,11,47], Sportage:[-94,-72,13,46],
  Sorento:[-96,-81,14,43], Picanto:[-96,-76,20,56], Rio:[-93,-74,16,54], Stonic:[-94,-72,14,50], Niro:[-94,-74,16,51],
  C3:[-96,-77,17,52], C4:[-87,-51,9,51], C5:[-70,-43,10,44], 'C3 Aircross':[-96,-82,22,53],
  'C5 Aircross':[-95,-78,18,50], 'C4 Picasso':[-94,-76,28,69], Berlingo:[-98,-92,32,63],
  Duster:[-96,-77,17,47], Sandero:[-94,-73,17,53], Logan:[-66,-45,14,49], Jogger:[-97,-87,19,53],
  Bigster:[-96,-79,16,46], Lodgy:[-97,-87,25,60], Dokker:[-98,-92,31,62], Spring:[-94,-74,15,51],
  Civic:[-77,-43,4,46], Accord:[-73,-43,6,40], Jazz:[-96,-77,22,68], 'CR-V':[-95,-79,15,48],
  'HR-V':[-90,-62,10,47], 'ZR-V':[-92,-67,11,47]
 };
 const detailedCache=new Map(),distantCache=new Map();
 function build(c,kind,distant){
  const service=kind==='taxi'||kind==='police';
  const {style:s,make,name,year}=c,box=s==='j',sport='pr'.includes(s),long='wsjm'.includes(s);
  const old=year<2000,round=s==='b'||make==='Porsche'||name==='Wrangler'||name==='Jimny'||name==='Niva'||name==='G-Class';
  const dim=VehicleGeometry.size(kind),scale=Math.min(dim.l*2/(1.04*c.length),dim.w*2/(1.09*c.width));
  const L=c.length*scale/2,W=c.width*scale/2,H=c.height*scale;
  const axle=c.wheelbase*scale/2,r=Math.min(H*.247,scale*(box?385:sport?330:long?356:318));
  const shift=Math.min(L-axle-r*1.12,L*(sport?.015:long?.049:.036));
  const axles=[shift-axle,shift+axle];
  const body=[],tyres=[],tau=Math.PI*2;
  const black=[.023,.025,.029],grille=[.044,.05,.058],chrome=[.58,.62,.65],glass=[.035,.045,.055];
  const red=[.62,.023,.016],led=[.86,.94,1],amber=[1,.39,.032],plate=[.86,.86,.82];
  // Paint is a sentinel replaced per actor without rebuilding the mesh.
  const paint=[-1,-1,-1],shadow=[-.68,-.68,-.68];
  let out=body;
  function vertex(p,n,col,tag){out.push(...p,...n,...col,tag);}
  function normal(a,b,c){
   const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
   const i=v*z-w*y,j=w*x-u*z,k=u*y-v*x,n=Math.hypot(i,j,k)||1;
   return [i/n,j/n,k/n];
  }
  function quad(a,b,c,d,col,tag=0,n=null){
   const f=n||normal(a,b,c);
   for(const p of [a,b,c,a,c,d])vertex(p,f,col,tag);
  }
  function block(x,y,z,l,h,w,col,tag=0){
   const p=(a,b,d)=>[x+a*l/2,y+b*h/2,z+d*w/2];
   for(const k of [-1,1]){
    quad(p(k,-1,-1),p(k,1,-1),p(k,1,1),p(k,-1,1),col,tag,[k,0,0]);
    quad(p(-1,k,-1),p(1,k,-1),p(1,k,1),p(-1,k,1),col,tag,[0,k,0]);
    quad(p(-1,-1,k),p(1,-1,k),p(1,1,k),p(-1,1,k),col,tag,[0,0,k]);
   }
  }

  const belt=box?.596:sport?.64:s==='m'?.59:.624;
  const cabRear=name==='911'||name==='Corvette',roadster=s==='r',compact=s==='b';
  const back=cabin[name]?cabin[name][0]/100:roadster?-.53:long?-.965:s==='d'?-.69:sport?-.78:s==='f'?-.85:-.93;
  const front=cabin[name]?cabin[name][3]/100:cabRear?.54:box?.32:s==='m'?.65:sport?.25:s==='d'?.43:compact?.59:.53;
  const tail=cabin[name]?cabin[name][1]/100:roadster?-.405:box?-.91:long?-.846:s==='d'?-.445:sport?-.435:s==='f'?-.48:compact?-.605:-.71;
  const brow=cabin[name]?cabin[name][2]/100:cabRear?.16:box?.249:s==='m'?.38:sport?-.076:s==='d'?.12:.208;
  const curve=box||name==='Santa Fe'?.19:old?.24:sport?.46:c.length<4100?.38:.31;
  const darkRoof=['Yaris','Yaris Cross','Aygo','C-HR','T-Roc','Mokka','208','2008','Captur','i20','Kona','Stonic','C3','C3 Aircross'].includes(name);
  const twoDoors=sport||compact||name==='207';
  // Half-length, longitudinal centre, width, height, corner exponent.
  const ring=(a,b,w,h,e)=>[(b-a)*.5,(a+b)*.5,w,h,e];
  const rows=[
   ring(-.92,.91,.838,.112,curve),ring(-.966,.969,.921,.14,curve),
   ring(-.989,.986,.96,.20,curve),ring(-1,1,.985,.30,curve),
   ring(-.996,.997,.975,.38,curve),ring(-.99,.99,.986,.46,curve),
   ring(-.977,.975,1,.514,curve),ring(-.96,.944,.983,.544,curve),
   ring(-.945,.851,.943,Math.min(.572,belt-.031),curve),ring(Math.min(-.935,back),Math.max(.68,front+.015),.921,belt-.018,curve),
   ring(back,front,.9,belt,.31),ring(back+.012,front-.012,.89,belt+.024,.31),
   ring(back*.55+tail*.45,front*.55+brow*.45,.822,belt+(1-belt)*.51,.34),
   ring(tail-.035,brow+.05,.752,.924,.37),ring(tail,brow,.733,.955,.39),
   ring(tail+.045,brow-.035,.667,.976,.43),ring(tail+.12,brow-.091,.54,.993,.51),
   ring((tail+brow)*.5-.001,(tail+brow)*.5+.001,.001,1,.6)
  ];
  const N=distant?24:128;
  // Even sampling along the flat sides prevents a single broad quad
  // from swallowing the pillars, door shut lines and wheel arches.
  function section(a,e){
   const x=Math.cos(a),z=Math.sin(a),f=(Math.abs(x)**(2/e)+Math.abs(z)**(2/e))**(-e/2);
   return [x*f,z*f];
  }
  const rings=rows.map(([l,m,w,h,e],j)=>Array.from({length:N},(_,i)=>{
   const [u,v]=section(tau*i/N,e),x=L*(m+l*u),z=W*w*v;
   const dx=Math.min(Math.abs(x-axles[0]),Math.abs(x-axles[1]));
   // Ease the fender into the well. A sudden per-vertex depth step
   // produces sawtooth shadows even when the lip itself is circular.
   const radial=Math.hypot(dx,Math.max(0,h*H-r))/r;
   const inset=Math.min(1,Math.max(0,(1.098-radial)*4.8))*Math.min(1,Math.max(0,(Math.abs(z)/W-.58)*4));
   return [x,H*h,z*(1-.094*inset)];
  }));
  const normals=rings.map((row,j)=>row.map((p,i)=>{
   const f=normal(p,rings[Math.min(rows.length-1,j+1)][i],row[(i+1)%N]);
   const g=normal(p,rings[Math.max(0,j-1)][i],row[(i+N-1)%N]);
   const n=Math.hypot(...f.map((v,k)=>v+g[k]))||1;
   return f.map((v,k)=>(v+g[k])/n);
  }));
  const layers=distant?[0,2,4,6,9,11,14,16,17]:rows.map((_,i)=>i);
  for(let layer=0;layer<layers.length-1;layer++)for(let i=0;i<N;i++){
   const j=layers[layer],next=layers[layer+1];
   const k=(i+1)%N;
   const side=Math.abs(Math.sin(tau*(i+.5)/N)),pillar=distant?side>.76&&side<.81:side>.675&&side<.789;
   const center=Math.abs(Math.cos(tau*(i+.5)/N))<(distant?.14:.055);
   const rearQuarter=long&&Math.cos(tau*(i+.5)/N)<0&&side>.858&&side<.905;
   const trim=darkRoof||make==='MINI'||roadster;
   const col=j>=14&&trim?black:j>=14&&make==='Tesla'?glass:j===0?black:j===1?shadow:j===10?(trim||box?black:chrome):j>=11&&j<14?
    (pillar?(trim?black:paint):(center&&!twoDoors||rearQuarter)?black:glass):paint;
   for(const [a,b] of [[j,i],[next,i],[next,k],[j,i],[next,k],[j,k]])vertex(rings[a][b],normals[a][b],col,0);
  }
  // Project lamp lenses onto the same loft as the sheet metal. The front
  // and rear corners have different curvature on every type of body.
  function panel(end,y,z,offset){
   let j=0;
   while(j<rows.length-2&&rows[j+1][3]<y)j++;
   function at(row){
    const [l,m,w,,e]=row,t=Math.min(.999,Math.abs(z/w));
    return m+end*l*Math.pow(1-Math.pow(t,2/e),e/2);
   }
   const t=(y-rows[j][3])/(rows[j+1][3]-rows[j][3]);
   return [(at(rows[j])*(1-t)+at(rows[j+1])*t+end*offset)*L,y*H,z*W];
  }
  function strip(end,z1,z2,y1,y2,h,col,tag=0,push=.006){
   const point=(t,k)=>panel(end,y1+(y2-y1)*t+h*k,z1+(z2-z1)*t,push);
   const ncols=distant?2:Math.max(1,Math.ceil(Math.abs(z2-z1)*24)),nrows=distant?1:Math.ceil(h/.025);
   for(let j=0;j<nrows;j++)for(let i=0;i<ncols;i++){
    const lo=j/nrows-.5,hi=(j+1)/nrows-.5;
    const a=point(i/ncols,lo),b=point(i/ncols,hi),c=point((i+1)/ncols,hi),d=point((i+1)/ncols,lo);
    const n=normal(a,b,c);
    if(n[0]*end<0)for(let k=0;k<3;k++)n[k]*=-1;
    quad(a,b,c,d,col,tag,n);
   }
  }
  function lens(z,y,rx,ry,col,tag,offset){
   const p=i=>panel(1,y+ry*Math.sin(i*tau/24),z+rx*Math.cos(i*tau/24),offset);
   for(let i=0;i<24;i++)for(const q of [panel(1,y,z,offset),p(i),p(i+1)])vertex(q,[1,0,0],col,tag);
  }
  // Rings of constant projected depth follow the curvature of the nose.
  function roundLamp(z,y,rx,ry){
   const circle=(i,r)=>panel(1,y+ry*r*Math.sin(i*tau/32),z+rx*r*Math.cos(i*tau/32),.019);
   for(let i=0;i<32;i++){
    for(const [a,b,col,tag] of [[1,.86,chrome,0],[.86,.76,led,1],[.76,.46,black,0],[.46,.32,chrome,0],[.32,0,led,1]])
     quad(circle(i,a),circle(i+1,a),circle(i+1,b),circle(i,b),col,tag,[1,0,0]);
   }
  }
  // Follow the swept panel surface for fine shut lines, tailgate trim and
  // aero features. Normalized coordinates have x along the car, z across.
  function flank(x,y,side,offset=.003){
   let i=0;
   while(i<rows.length-2&&rows[i+1][3]<y)i++;
   function at(row){
    const [l,m,w,,e]=row,t=Math.min(.999,Math.abs((x-m)/l));
    return w*Math.pow(1-Math.pow(t,2/e),e/2);
   }
   const t=(y-rows[i][3])/(rows[i+1][3]-rows[i][3]);
   return [x*L,y*H,side*W*(at(rows[i])*(1-t)+at(rows[i+1])*t+offset)];
  }
  // Livery patches follow the curvature of the doors. The sign face and
  // both sides read left to right when viewed from outside the car.
  if(service){
   const taxi=kind==='taxi',blue=[.017,.107,.415],white=[.914,.941,.96],reflective=[.88,.944,.176];
   const barX=(tail+brow)*.42*L;
   const glyphs={
    T:[31,4,4,4,4,4,4],A:[14,17,17,31,17,17,17],X:[17,17,10,4,10,17,17],I:[31,4,4,4,4,4,31],
    П:[31,17,17,17,17,17,17],О:[14,17,17,17,17,17,14],Л:[15,9,9,9,9,9,17],И:[17,17,19,21,25,17,17],
    Ц:[18,18,18,18,18,31,1],Я:[15,17,17,15,5,9,17]
   };
   function label(text,width,height,map,normal,col){
    const step=width/(text.length*6-1),rise=height/7;
    for(let i=0;i<text.length;i++)for(let row=0;row<7;row++){
     const bits=glyphs[text[i]][row];
     for(let j=0;j<5;j++)if(bits&(16>>j)){
      const x=(6*i+j)*step-width*.5,y=height*.5-row*rise;
      let end=j+1;while(end<5&&(bits&(16>>end)))end++;
      const x1=x+(end-j)*step;
      quad(map(x,y),map(x1,y),map(x1,y-rise),map(x,y-rise),col,0,normal);
      j=end-1;
     }
    }
   }
   for(const side of [-1,1]){
    const n=[0,0,side];
    function patch(a,b,y,h,col,offset=.012){
     const point=(x,d)=>flank(x,y+d,side,offset);
     quad(point(a,0),point(b,0),point(b,h),point(a,h),col,0,n);
    }
    const count=distant?12:28;
    for(let i=0;i<count;i++){
     const a=i/count,b=(i+1)/count;
     if(taxi){
      const x=a*.86-.43,x1=b*.86-.43;
      if(distant)patch(x,x1,.408,.061,i%2?black:white);
      else for(let j=0;j<2;j++)patch(x,x1,.405+.039*j,.039,(i+j)%2?black:white);
     }else{
      const x=a*1.12-.56,x1=b*1.12-.56;
      patch(x,x1,.394,.105,blue);
      patch(x,x1,.368,.019,reflective);
     }
    }
    if(!distant){
     if(taxi)label('TAXI',.231,.073,(x,y)=>flank(.145+side*x,.321+y,side,.016),n,black);
     else label('ПОЛИЦИЯ',.468,.072,(x,y)=>flank(.004+side*x,.446+y,side,.022),n,white);
    }
   }
   if(taxi){
    block(barX,H*.997,0,.112*L,.022*H,.57*W,black);
    block(barX,H*1.043,0,.086*L,.081*H,.521*W,[1,.85,.39],5);
    if(!distant)for(const d of [-1,1])label('TAXI',.412,.056,
      (x,y)=>[barX+d*.046*L,(1.043+y)*H,-d*x*W],[d,0,0],black);
   }else{
    block(barX,H*.994,0,.076*L,.038*H,1.08*W,black);
    block(barX,H*1.027,0,.092*L,.028*H,1.224*W,chrome);
    for(const side of [-1,1]){
     block(barX,H*1.059,side*.388*W,.088*L,.038*H,.448*W,side>0?[.8,.032,.019]:[.017,.25,.91]);
     if(!distant)for(const d of [-1,1])for(let i=0;i<4;i++){
      block(barX+d*.045*L,H*1.059,side*(.21+.11*i)*W,.005*L,.014*H,.04*W,white);
     }
    }
    block(barX,H*1.059,0,.089*L,.038*H,.321*W,glass);
   }
  }
  // The far mesh uses the same glass line, wheelbase, service identity
  // and body proportions. Omit small details below the surface pixel size.
  if(distant){
   for(const side of [-1,1]){
    strip(1,.51*side,.873*side,.441,.48,.068,led,1,.022);
    strip(-1,.51*side,.873*side,.451,.469,.074,red,2,.022);
    strip(1,.69*side,.85*side,.384,.395,.035,amber,side===1?3:4,.024);
    strip(-1,.69*side,.85*side,.394,.405,.035,amber,side===1?3:4,.024);
   }
   out=tyres;
   const wheel=(a,k,w)=>[Math.cos(a)*r*k,Math.sin(a)*r*k,w*W];
   for(let i=0;i<10;i++){
    const a=i*tau/10,b=(i+1)*tau/10;
    quad(wheel(a,1,.769),wheel(b,1,.769),wheel(b,1,1.015),wheel(a,1,1.015),black,0,[Math.cos((a+b)/2),Math.sin((a+b)/2),0]);
    quad(wheel(a,1,1.015),wheel(b,1,1.015),wheel(b,.61,1.015),wheel(a,.61,1.015),black,0,[0,0,1]);
    for(const p of [wheel(a,.61,1.015),wheel(b,.61,1.015),wheel(0,0,1.015)])vertex(p,[0,0,1],chrome,0);
   }
   return {body:Float32Array.from(body),tyres:Float32Array.from(tyres),axles,r,hubOffset:.89*W};
  }
  function seam(side,x0,x1,y0,y1,w,col){
   const f=(t,d)=>flank(x0+(x1-x0)*t+d,y0+(y1-y0)*t,side,.006);
   for(let j=0;j<20;j++){
    const a=j/20,b=(j+1)/20;
    quad(f(a,0),f(a,w),f(b,w),f(b,0),col,0,[0,0,side]);
   }
  }
  const gutter=box||make==='BMW'||make==='Audi'?chrome:grille;
  // Twin blades sit just above the lower windscreen seal.
  for(const z of [-.61,-.033]){
   const wiper=(t,d)=>panel(1,belt+.055+.014*t+d,z+.57*t,.006);
   for(let j=0;j<6;j++){
    const a=j/6,b=(j+1)/6;
    quad(wiper(a,0),wiper(a,.009),wiper(b,.009),wiper(b,0),black,0,[.58,.815,0]);
   }
  }
  // Overhanging tailgate lip with integrated third brake light.
  if((long||s==='h'||s==='c')&&!box){
   const edge=(t,h,d)=>[(tail+.073-d*(.143-.047*t*t))*L,H*(.964-.029*t*t+.017*h-.013*d),t*.65*W];
   for(let i=0;i<16;i++){
    const a=i/8-1,b=(i+1)/8-1;
    quad(edge(a,0,1),edge(a,1,1),edge(b,1,1),edge(b,0,1),i>=5&&i<11?red:black,i>=5&&i<11?2:0,[-1,0,0]);
    quad(edge(a,1,1),edge(b,1,1),edge(b,1,0),edge(a,1,0),darkRoof?black:paint,0,[0,1,0]);
    quad(edge(a,0,1),edge(b,0,1),edge(b,0,0),edge(a,0,0),black,0,[0,-1,0]);
   }
   for(const t of [-1,1])quad(edge(t,0,0),edge(t,1,0),edge(t,1,1),edge(t,0,1),darkRoof?black:paint,0,[0,0,t]);
  }else if(!box){
   strip(-1,-.208,.208,.546,.546,.012,red,2,.008);
  }
  // Grille profiles. Shape each horizontal course against the nose, then
  // overlay the brightwork, cooling fins and lenses at increasing depths.
  const clean=make==='Tesla'||['Leaf','Taycan','Ioniq 5','Ioniq 6','Spring','Zoe','Prius'].includes(name);
  const slots=make==='Jeep',shield=make==='Alfa Romeo',spindle=make==='Lexus';
  const twin=make==='BMW',wideTwin=['4 Series','7 Series','X7'].includes(name);
  const city=name==='Yaris'||name==='Yaris Cross',sportGrille=name==='Mustang';
  const mesh=make==='Audi'||make==='Peugeot'&&year>=2020||make==='Ford'||make==='Kia';
  const mask=['Opel','Volkswagen','Dacia','Honda','Citroën'].includes(make)&&year>=2019;
  const tall=slots||box||make==='Land Rover'||make==='Volvo'||make==='Audi'||make==='Škoda';
  const intake=tall?.51:clean?.45:city?.59:mask?.56:sportGrille?.55:.465;
  const gy=clean?.217:mask?.453:twin?.412:city?.296:mesh?.383:tall?.393:.347;
  const gh=clean?.083:mask?.094:twin?(wideTwin?.247:.169):city?.252:tall?.232:.19;
  const edge=t=>intake*(shield?.15+t*.53:spindle?.72+Math.abs(t-.62)*.56:city?.98-.49*t:
    mesh?1-.36*Math.max(0,Math.abs(2*t-1)-.49):mask?1:1-.14*(2*t-1)**2);
  if(twin){
   // Two independent apertures with radiused ends and vertical slats.
   for(const side of [-1,1]){
    const center=side*(wideTwin?.204:.229),radius=Math.abs(center)-.017;
    for(let i=0;i<13;i++){
     const w=radius*Math.sqrt(1-((i-6)/6.7)**4),y=gy+gh*(i-6)/13;
     strip(1,center-w,center+w,y,y,gh/13,chrome);
     if(i&&i<12)strip(1,center-w+.015,center+w-.015,y,y,gh/13,black,0,.009);
    }
    for(let i=-4;i<=4;i++)strip(1,center+.038*i-.006,center+.038*i+.006,gy,gy,gh*(.83-.16*(i/4)**4),[.21,.23,.25],0,.012);
   }
  }else if(slots){
   for(let i=-3;i<=3;i++){
    strip(1,i*.133-.054,i*.133+.054,gy,gy,gh,chrome);
    strip(1,i*.133-.041,i*.133+.041,gy,gy,gh*.91,black,0,.011);
   }
  }else{
   for(let i=0;i<9;i++){
    const t=i/8,w=edge(t),y=gy+gh*(t-.5);
    const rim=!mask&&!clean&&!city&&(i===0||i===8);
    strip(1,-w,w,y,y,gh*.126,rim?chrome:mesh||mask?black:i%2?grille:black);
    if(mesh&&i>0&&i<8)for(let k=-6;k<=6;k++){
     const x=k*.076+(i%2?.038:0);
     if(Math.abs(x)<w-.03)strip(1,x-.024,x+.024,y,y+.003,.007,[.14,.16,.17],0,.009);
    }
   }
   if(make==='Škoda'||name==='G-Class'){
    for(let k=-8;k<=8;k++)strip(1,.05*k-.007,.05*k+.007,gy,gy,gh*.865,[.2,.22,.23],0,.012);
   }
   if(make==='Mercedes-Benz'||make==='Volkswagen'||make==='Honda'){
    for(const dy of [-1,1])strip(1,-intake*.928,intake*.928,gy+dy*gh*.22,gy+dy*gh*.22,.013,chrome,0,.013);
   }
   if(!clean){
    const y=city?.452:gy+.012,radius=make==='Mercedes-Benz'?.105:.069;
    lens(0,y,radius,radius*W/H,chrome,0,.016);
    lens(0,y,radius*.79,radius*.79*W/H,grille,0,.019);
   }
  }
  const pixels=name==='Ioniq 5',pixelTail=pixels||name==='Ioniq 6';
  const split=['Santa Fe','Kona','Sportage','X7','7 Series','C4 Picasso','C3 Aircross','C5 Aircross','Spring','Kamiq'].includes(name);
  const claw=make==='Peugeot'&&year>=2020;
  if(mask||split||pixels)strip(1,-.85,.85,.47,.47,.076,black,0,.004);
  for(const side of [-1,1]){
   const z=side*W;
   if(round){
    roundLamp(side*.67,.427,.167,.089);
   }else if(pixels){
    for(let i=0;i<2;i++){
     const x=.6+i*.147;
     strip(1,(x-.058)*side,(x+.058)*side,.47,.47,.063,led,1,.012);
     strip(1,(x-.039)*side,(x+.039)*side,.47,.47,.043,glass,0,.016);
    }
   }else if(split){
    strip(1,side*.37,side*.896,.484,.485,.016,led,1,.013);
    strip(1,side*.592,side*.837,.367,.377,.113,black,0,.009);
    for(const k of [.659,.771])lens(side*k,.374,.043,.023,led,1,.019);
    if(name==='Sportage')strip(1,side*.6,side*.757,.416,.47,.022,led,1,.017);
   }else{
    const from=side*(city?.376:.504),to=side*.909;
    const rise=city||name==='206'||name==='207'||name==='307'?.082:sportGrille?.009:mask?.015:.048;
    strip(1,from,to,.425,.425+rise,.09,grille,0,.011);
    strip(1,from,to,.459,.459+rise,.014,led,1,.017);
    for(const k of [.614,.743]){
     const y=.42+(k-Math.abs(from))*rise/(.909-Math.abs(from));
     lens(side*k,y,.054,.03,chrome,0,.017);
     lens(side*k,y,.038,.021,led,1,.019);
     if(twin)strip(1,(k-.052)*side,(k+.052)*side,y-.029,y-.029,.009,led,1,.021);
    }
    if(claw)for(let i=0;i<3;i++)strip(1,side*(.759+i*.047),side*(.781+i*.047),.395,.412,.153,led,1,.019);
    if(make==='Volvo'||make==='Dacia')strip(1,.795*side,.834*side,.474,.477,.086,led,1,.018);
    if(make==='Renault')strip(1,side*.738,side*.884,.38,.443,.022,led,1,.018);
   }
   const vertical=make==='Volvo'&&long||box||name==='CR-V'||name==='Jogger';
   if(pixelTail){
    strip(-1,side*.454,side*.89,.451,.469,.083,black);
    for(let i=0;i<9;i++)strip(-1,side*(.467+.046*i),side*(.505+.046*i),.452+.002*i,.452+.002*i,.029,red,2,.014);
   }else if(sportGrille||claw){
    strip(-1,side*.427,side*.902,.45,.46,.119,black);
    for(let i=0;i<3;i++)strip(-1,side*(.476+.134*i),side*(.551+.134*i),.445,.465,.092,red,2,.013);
   }else{
    strip(-1,side*.5,side*.909,.451,.469,vertical?.176:.101,red,2);
    strip(-1,side*.531,side*.888,.475,.49,.017,[1,.09,.04],2,.012);
    strip(-1,side*.564,side*.684,.429,.435,.022,chrome,0,.014);
   }
   strip(1,side*.75,side*.87,split?.284:.364,split?.296:.379,.02,amber,side===1?3:4,.022);
   strip(-1,side*.73,side*.88,.431,.436,.017,amber,side===1?3:4,.017);
   const mirrorX=front-.146;
   block(mirrorX*L,H*(belt+.034),.893*z,.078*L,.023*H,.226*W,black);
   // Rounded mirror housing with an inset glass back.
   for(let i=0;i<16;i++){
    const p=(j,d,k)=>[L*(mirrorX+d),H*(belt+.068+.036*k*Math.sin(j*tau/16)),z*(.994+.092*k*Math.cos(j*tau/16))];
    for(const [a,b,k,h,col] of [[-.047,-.033,.88,1,black],[-.033,.014,1,.97,paint],[.014,.042,.97,.67,paint],[.042,.05,.67,0,paint],[-.048,-.048,.86,0,glass]])
     quad(p(i,a,k),p(i+1,a,k),p(i+1,b,h),p(i,b,h),col,0,[-1,0,0]);
   }

   // Slender shut lines curve around the wheel openings. Align the
   // central line to the painted B-pillar and both pull handles to it.
   const middle=(back+front)*.5;
   const rear=Math.max(-.51,(axles[0]+r*.42)/L),frontEdge=Math.min(front-.033,(axles[1]-r*1.21)/L);
   const handle=(x)=>{
    const y=.516;
    const inset=flank(x,y,side,.006)[2];
    block(x*L,y*H,inset,.101*L,.026*H,.011*W,shadow);
    block(x*L,(y+.008)*H,inset+side*.009*W,.087*L,.011*H,.014*W,twin||tall?chrome:paint);
   };
   seam(side,frontEdge,frontEdge+.012,.174,belt-.018,.007,grille);
   if(twoDoors){
    seam(side,-.32,-.35,.174,belt-.018,.007,grille);
    handle(-.249);
   }else{
    seam(side,middle+.032,middle,.174,belt-.018,.007,grille);
    seam(side,rear+.105,rear,.365,belt-.018,.007,grille);
    handle(middle+.069);handle(rear+.091);
   }
   const lower=box||s==='c'||name==='Duster'||name==='Bigster';
   if(lower){
    block(shift,.186*H,.969*z,axle*1.255,.049*H,.043*W,grille);
    block(shift,.187*H,.995*z,axle*1.18,.009*H,.012*W,gutter);
   }
   if(name==='G-Class'){
    block(0,.481*H,1.001*z,1.74*L,.027*H,.021*W,black);
    for(const x of [frontEdge,middle])for(const y of [.352,.55])block(x*L,y*H,z,.037*L,.037*H,.031*W,paint);
   }
   if(name==='C3'||name==='C3 Aircross'||name==='C5 Aircross'){
    for(let i=0;i<5;i++)block((i-2)*.145*L,.322*H,.986*z,.137*L,.106*H,.026*W,grille);
   }
   if(long&&!box){
    const from=tail+.094,to=brow-.049;
    block((from+to)*L/2,H*.992,z*.578,(to-from)*L,.023*H,.036*W,chrome);
    for(const x of [from,to])block(x*L,.976*H,z*.578,.048*L,.044*H,.041*W,black);
   }
   for(const axleX of axles)for(let i=0;i<24;i++){
    const p=(j,k,w)=>[axleX+Math.cos(j*Math.PI/24)*r*k,r*(1+Math.sin(j*Math.PI/24)*k),z*w];
    for(const [a,b,u,v,tone] of [[1.009,1.025,.914,1.021,black],[1.025,1.105,1.021,.975,lower?black:paint]])
     quad(p(i,a,u),p(i+1,a,u),p(i+1,b,v),p(i,b,v),tone,0,[0,0,side]);
   }
   block(shift,.152*H,.966*z,axle*1.35,.052*H,.041*W,shadow);
  }
  if(make==='Porsche'||make==='Tesla'||name==='Range Rover Velar'||pixelTail||city||name==='Golf'||name==='Kona'||name==='Prius')strip(-1,-.54,.54,.465,.465,.025,red,2);
  // Lower grille, sill trim and a contrasting diffuser underneath the rear.
  if(!clean&&!city)strip(1,-.55,.55,.189,.189,.063,black);
  strip(-1,-.69,.69,.172,.172,.058,grille);
  for(const side of [-1,1]){
   strip(1,.58*side,.816*side,.235,.258,.099,black,0,.008);
   strip(1,.595*side,.796*side,.206,.229,.012,chrome,0,.011);
   if(!clean)strip(-1,.582*side,.73*side,.179,.179,.034,chrome,0,.012);
  }
  for(const end of [-1,1]){
   strip(end,-.254,.254,.286,.286,.078,plate,0,.019);
   strip(end,-end*.251,-end*.202,.286,.286,.076,[.012,.084,.37],0,.024);
   for(let i=0;i<7;i++)strip(end,(i-3)*.052-.011,(i-3)*.052+.011,.286,.286,.039,black,0,.024);
  }
  // Rear-mounted spare in a metallic shell. Outside face stays inside
  // the traffic footprint even at a ninety degree turn.
  if(name==='G-Class'){
   const spare=(i,r,x)=>[x*L,.516*H+r*.162*H*Math.cos(i*tau/32),r*.162*H*Math.sin(i*tau/32)];
   for(let i=0;i<32;i++){
    for(const [a,b,x,z,col] of [[1,1,-.93,-1.017,chrome],[1,.93,-1.017,-1.032,black],[.93,.89,-1.032,-1.032,chrome],[.89,0,-1.032,-1.032,paint]])
     quad(spare(i,a,x),spare(i+1,a,x),spare(i+1,b,z),spare(i,b,z),col,0,
       a===b?[0,Math.cos((i+.5)*tau/32),Math.sin((i+.5)*tau/32)]:[-1,0,0]);
   }
  }
  // One rotating rim and tyre mesh shared between all four wheels.
  out=tyres;
  const point=(a,k,w)=>[Math.cos(a)*r*k,Math.sin(a)*r*k,w*W];
  for(let i=0;i<32;i++){
   const a=i*tau/32,b=(i+1)*tau/32;
   for(const [k,l,u,v,col] of [[1,1,.77,.945,black],[1,.93,.945,.998,grille],[.93,.7,.998,1,black],
     [.7,.62,1,1.002,chrome],[.62,0,.999,.999,grille],[.22,0,1.008,1.008,chrome]]){
    quad(point(a,k,u),point(b,k,u),point(b,l,v),point(a,l,v),col,0,k===1&&l===1?[Math.cos(a),Math.sin(a),0]:[0,0,1]);
   }
  }
  // Machined alloy faces with darker recesses, rim step, centre caps and
  // bolt heads. The inboard brake rotor remains visible between the spokes.
  const paired=twin||make==='Audi'||make==='Mercedes-Benz'||sport;
  const spokes=paired||old||city?5:box?6:year>=2020?8:7;
  const metal=(box||claw||darkRoof?[.38,.4,.42]:chrome),hub=[.103,.109,.114];

  for(let i=0;i<32;i++){
   const a=i*tau/32,b=(i+1)*tau/32;
   for(const [k,l,z,col] of [[.53,.29,1,hub],[.19,0,1.023,grille],[.11,0,1.024,metal]]){
    quad(point(a,k,z),point(b,k,z),point(b,l,z),point(a,l,z),col,0,[0,0,1]);
   }
  }
  for(let i=0;i<spokes;i++){
   const a=i*tau/spokes;
   for(const offset of paired?[-.116,.116]:[0]){
    const b=a+offset,c=b+(paired?offset*.53:clean?.17:.12),w=paired?.045:clean?.23:.094;
    quad(point(b-.122,.176,1.018),point(c-w,.665,1.009),point(c+w,.665,1.009),point(b+.122,.176,1.018),metal,0,[0,0,1]);
    quad(point(b+.06,.199,1.019),point(c+w*.56,.665,1.01),point(c+w,.665,1.01),point(b+.122,.199,1.019),chrome,0,[0,0,1]);
   }
  }
  for(let i=0;i<5;i++){
   const a=i*tau/5;
   quad(point(a-.11,.134,1.025),point(a+.11,.134,1.025),point(a+.11,.177,1.025),point(a-.11,.177,1.025),chrome,0,[0,0,1]);
  }
  return {body:Float32Array.from(body),tyres:Float32Array.from(tyres),axles,r,hubOffset:.89*W};
 }
 function geometry(car,kind,distant=false){
  const cache=distant?distantCache:detailedCache;
  if(cache.has(car)){
   const existing=cache.get(car);
   cache.delete(car);cache.set(car,existing);
   return existing;
  }
  if(cache.size>=(distant?cars.length+8:20))cache.delete(cache.keys().next().value);
  const model=build(car,kind,distant);cache.set(car,model);return model;
 }
 return Object.freeze({cars,choose,geometry});
})();
