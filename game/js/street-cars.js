'use strict';
// Original lofts in local coordinates (forward, up, right), in game tiles.
// Each row in the dimensions table identifies a representative generation.
// The profile curves and trim are artistic approximations.
const StreetCars=(()=>{
 const cars=StreetCarDimensions.map(([make,name,style,generation,year,length,width,height,wheelbase])=>
  Object.freeze({make,name,style,generation,year,length,width,height,wheelbase}));
 const choices={hatch:cars.filter(c=>'bhcmj'.includes(c.style)),sedan:cars.filter(c=>'dfsrwp'.includes(c.style))};
 function choose(kind,id){
  const pool=choices[kind];if(!pool)return null;
  let hash=2166136261;
  for(const ch of String(id))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return pool[(hash>>>0)%pool.length];
 }
 const cache=new Map();
 function build(c,kind){
  const {style:s,make,name,year}=c,box=s==='j',sport='pr'.includes(s),long='wsjm'.includes(s);
  const old=year<2000,round=s==='b'||make==='Porsche'||name==='Wrangler'||name==='Jimny'||name==='Niva';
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
  const back=roadster?-.53:long?-.965:s==='d'?-.69:sport?-.78:s==='f'?-.85:-.93;
  const front=cabRear?.54:box?.32:s==='m'?.65:sport?.25:s==='d'?.43:compact?.59:.53;
  const tail=roadster?-.405:box?-.91:long?-.846:s==='d'?-.445:sport?-.435:s==='f'?-.48:compact?-.605:-.71;
  const brow=cabRear?.16:box?.249:s==='m'?.38:sport?-.076:s==='d'?.12:.208;
  const curve=box?.19:old?.24:sport?.46:.31;
  // Half-length, longitudinal centre, width, height, corner exponent.
  const ring=(a,b,w,h,e)=>[(b-a)*.5,(a+b)*.5,w,h,e];
  const rows=[
   ring(-.92,.91,.838,.112,curve),ring(-.966,.969,.921,.14,curve),
   ring(-.989,.986,.96,.20,curve),ring(-1,1,.985,.30,curve),
   ring(-.996,.997,.975,.38,curve),ring(-.99,.99,.986,.46,curve),
   ring(-.977,.975,1,.514,curve),ring(-.96,.944,.983,.544,curve),
   ring(-.945,.851,.943,Math.min(.572,belt-.031),curve),ring(-.935,.68,.921,belt-.018,curve),
   ring(back,front,.9,belt,.31),ring(back+.012,front-.012,.89,belt+.024,.31),
   ring(back*.55+tail*.45,front*.55+brow*.45,.822,belt+(1-belt)*.51,.34),
   ring(tail-.035,brow+.05,.752,.924,.37),ring(tail,brow,.733,.955,.39),
   ring(tail+.045,brow-.035,.667,.976,.43),ring(tail+.12,brow-.091,.54,.993,.51),
   ring((tail+brow)*.5-.001,(tail+brow)*.5+.001,.001,1,.6)
  ];
  const N=128;
  // Even sampling along the flat sides prevents a single broad quad
  // from swallowing the pillars, door shut lines and wheel arches.
  function section(a,e){
   const x=Math.cos(a),z=Math.sin(a),f=(Math.abs(x)**(2/e)+Math.abs(z)**(2/e))**(-e/2);
   return [x*f,z*f];
  }
  const rings=rows.map(([l,m,w,h,e],j)=>Array.from({length:N},(_,i)=>{
   const [u,v]=section(tau*i/N,e),x=L*(m+l*u),z=W*w*v;
   const dx=Math.min(Math.abs(x-axles[0]),Math.abs(x-axles[1]));
   const arch=j<8&&dx<r*1.064&&Math.abs(z)>.64*W&&h*H<r+Math.sqrt((1.064*r)**2-dx**2);
   return [x,H*h,z*(arch?.785:1)];
  }));
  const normals=rings.map((row,j)=>row.map((p,i)=>{
   const f=normal(p,rings[Math.min(rows.length-1,j+1)][i],row[(i+1)%N]);
   const g=normal(p,rings[Math.max(0,j-1)][i],row[(i+N-1)%N]);
   const n=Math.hypot(...f.map((v,k)=>v+g[k]))||1;
   return f.map((v,k)=>(v+g[k])/n);
  }));
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<N;i++){
   const k=(i+1)%N;
   const side=Math.abs(Math.sin(tau*(i+.5)/N)),pillar=side>.675&&side<.789;
   const center=Math.abs(Math.cos(tau*(i+.5)/N))<.055;
   const col=j>=14&&(roadster||make==='MINI')?black:j>=14&&make==='Tesla'?glass:j===0?black:j===1?shadow:j===10?chrome:j>=11&&j<14?
    (pillar?paint:center&&!sport?black:glass):paint;
   for(const [a,b] of [[j,i],[j+1,i],[j+1,k],[j,i],[j+1,k],[j,k]])vertex(rings[a][b],normals[a][b],col,0);
  }
  // Project lamp lenses onto the same loft as the sheet metal. The front
  // and rear corners have different curvature on every type of body.
  function panel(end,y,z,offset){
   let j=0;
   while(j<9&&rows[j+1][3]<y)j++;
   function at(row){
    const [l,m,w,,e]=row,t=Math.min(.999,Math.abs(z/w));
    return m+end*l*Math.pow(1-Math.pow(t,2/e),e/2);
   }
   const t=(y-rows[j][3])/(rows[j+1][3]-rows[j][3]);
   return [(at(rows[j])*(1-t)+at(rows[j+1])*t+end*offset)*L,y*H,z*W];
  }
  function strip(end,z1,z2,y1,y2,h,col,tag=0,push=.006){
   const point=(t,k)=>panel(end,y1+(y2-y1)*t+h*k,z1+(z2-z1)*t,push);
   const ncols=Math.max(1,Math.ceil(Math.abs(z2-z1)*24)),nrows=Math.ceil(h/.025);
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
  const clean=make==='Tesla'||name==='Leaf'||name==='Taycan';
  const slots=make==='Jeep',shield=make==='Alfa Romeo',spindle=make==='Lexus';
  const tall=slots||box||make==='Land Rover'||make==='Volvo';
  const intake=tall?.51:clean?.45:.465;
  const gy=clean?.217:tall?.393:.347,gh=clean?.083:tall?.232:.19;
  for(let i=0;i<9;i++){
   const t=i/8,w=intake*(shield?.15+t*.53:spindle?.72+Math.abs(t-.62)*.56:1-.14*(2*t-1)**2);
   strip(1,-w,w,gy+gh*(t-.5),gy+gh*(t-.5),gh*.126,i===0||i===8?chrome:i%2?grille:black);
  }
  if(slots)for(let i=-3;i<=3;i++)strip(1,i*.14-.036,i*.14+.036,gy,gy,gh*.96,black,0,.014);
  if(!clean)lens(0,gy+.016,.074,.038,chrome,0,.016);
  for(const side of [-1,1]){
   const z=side*W;
   if(round){
    roundLamp(side*.67,.427,.167,.089);
   }else{
    const from=side*.51,to=side*.909;
    strip(1,from,to,.437,.49,.098,grille,0,.011);
    strip(1,from,to,.464,.515,.018,led,1,.017);
    for(const k of [.614,.743])lens(side*k,.436+(k-.6)*.12,.049,.026,led,1,.019);
    if(make==='Volvo')strip(1,.795*side,.834*side,.474,.477,.086,led,1,.018);
   }
   const vertical=make==='Volvo'&&long||box;
   strip(-1,side*.5,side*.909,.451,.469,vertical?.176:.101,red,2);
   strip(-1,side*.531,side*.888,.475,.49,.017,[1,.09,.04],2,.012);
   strip(1,side*.75,side*.87,.364,.379,.02,amber,side===1?3:4);
   strip(-1,side*.73,side*.88,.431,.436,.017,amber,side===1?3:4,.013);
   const mirrorX=front-.146;
   block(mirrorX*L,H*(belt+.034),.893*z,.078*L,.023*H,.226*W,black);
   // Rounded mirror housing with an inset glass back.
   for(let i=0;i<16;i++){
    const p=(j,d,k)=>[L*(mirrorX+d),H*(belt+.068+.036*k*Math.sin(j*tau/16)),z*(.994+.092*k*Math.cos(j*tau/16))];
    for(const [a,b,k,h,col] of [[-.047,-.033,.88,1,black],[-.033,.014,1,.97,paint],[.014,.042,.97,.67,paint],[.042,.05,.67,0,paint],[-.048,-.048,.86,0,glass]])
     quad(p(i,a,k),p(i+1,a,k),p(i+1,b,h),p(i,b,h),col,0,[-1,0,0]);
   }

   for(const d of sport||s==='b'?[-.198]:[-.41,.03]){
    block(d*L,H*.532,z*.999,.104*L,.014*H,.018*W,chrome);
    block(d*L,H*.519,z*.994,.09*L,.009*H,.015*W,black);
    block((d-.087)*L,H*.39,z*.986,.004*L,.303*H,.008*W,grille);
   }
   if(long&&!box){
    const from=tail+.094,to=brow-.049;
    block((from+to)*L/2,H*.992,z*.578,(to-from)*L,.023*H,.036*W,chrome);
    for(const x of [from,to])block(x*L,.976*H,z*.578,.048*L,.044*H,.041*W,black);
   }
   for(const axleX of axles)for(let i=0;i<24;i++){
    const p=(j,k)=>[axleX+Math.cos(j*Math.PI/24)*r*k,r*(1+Math.sin(j*Math.PI/24)*k),z*(k>1.1?.977:1.003)];
    quad(p(i,1.015),p(i+1,1.015),p(i+1,1.112),p(i,1.112),box||s==='c'?black:paint,0,[0,0,side]);
   }
   block(shift,.152*H,.966*z,axle*1.35,.052*H,.041*W,shadow);
  }
  if(make==='Porsche'||make==='Tesla'||name==='Range Rover Velar')strip(-1,-.54,.54,.465,.465,.025,red,2);
  // Lower grille, sill trim and a contrasting diffuser underneath the rear.
  if(!clean)strip(1,-.55,.55,.189,.189,.063,black);
  strip(-1,-.69,.69,.172,.172,.058,grille);
  for(const side of [-1,1]){
   strip(1,.58*side,.816*side,.235,.258,.099,black);
   strip(1,.595*side,.796*side,.206,.229,.012,chrome,0,.011);
   if(!clean)strip(-1,.582*side,.73*side,.179,.179,.034,chrome,0,.012);
  }
  for(const end of [-1,1]){
   strip(end,-.254,.254,.286,.286,.078,plate,0,.019);
   strip(end,-end*.251,-end*.202,.286,.286,.076,[.012,.084,.37],0,.024);
   for(let i=0;i<7;i++)strip(end,(i-3)*.052-.011,(i-3)*.052+.011,.286,.286,.039,black,0,.024);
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
  const spokes=sport?10:old?5:7;
  for(let i=0;i<spokes;i++){
   const a=i*tau/spokes;
   quad(point(a-.22,.17,1.018),point(a+.046,.68,1.018),point(a+.21,.68,1.018),point(a+.22,.17,1.018),chrome,0,[0,0,1]);
  }
  return {body:Float32Array.from(body),tyres:Float32Array.from(tyres),axles,r};
 }
 function geometry(car,kind){
  if(cache.has(car)){
   const existing=cache.get(car);
   cache.delete(car);cache.set(car,existing);
   return existing;
  }
  if(cache.size>=20)cache.delete(cache.keys().next().value);
  const model=build(car,kind);cache.set(car,model);return model;
 }
 return Object.freeze({cars,choose,geometry});
})();
