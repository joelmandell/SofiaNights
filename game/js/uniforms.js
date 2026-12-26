'use strict';
// Finishes for private copies of standing staff poses. The street mesh is
// shared by other actors and must never be passed directly to dress().
const Uniforms=(()=>{
  // Shirt, trousers, facing and embroidery.
  const colours={
    usher:['#702334','#212137','#391829','#e7b864'],
    technician:['#294f6b','#253141','#192638','#ffae43'],
    librarian:['#526348','#503934','#ecdec7','#9d5234'],
    clinician:['#e1efef','#36898e','#29848a','#135466'],
    baker:['#eee6d4','#47403b','#e2c99e','#824625'],
    barista:['#282933','#36303a','#82432d','#dfa653'],
    clerk:['#206557','#193c40','#153e38','#f5de88']
  };
  const decode=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const fabrics=Object.fromEntries(Object.entries(colours).map(([k,row])=>[k,row.map(decode)]));
  const fits=new WeakMap();
  const cell=(x,y)=>Math.max(0,Math.min(16,Math.round(x*100)+8))
    +17*Math.max(0,Math.min(32,Math.round((y-.51)*100)));

  function dress(mesh,role,seed){
    const palette=fabrics[role];
    if(!palette||!mesh)return mesh;
    const profile=new Float32Array(17*33).fill(-1);
    const apron=role==='baker'||role==='barista';
    // Summer catalogue IDs follow the same stable index as the actor
    // registry. Exclude exposed legs and forearms on the shorter cuts.
    const id=1+Math.abs(Math.floor(seed*997))%24;
    const shortSleeve=[3,4,6,8,10,12,14,15,16,17,18,20,22,23,24].includes(id);
    const bareLeg=[4,12,14,16,18].includes(id);
    const variation=.98+.055*Math.sin(seed*1387);
    // Smooth panel edges in body space. Identical positions in adjacent
    // triangles must receive the same finish even at a folded garment hem.
    const blend=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
    for(let j=0;j<mesh.length;j+=10){
      const x=mesh[j],y=mesh[j+1],z=mesh[j+2],ax=Math.abs(x);
      if(y>.847||y<.075||ax>.206||z>.092)continue;
      if(bareLeg&&y<.465||shortSleeve&&ax>.093&&y<.74&&y>.485)continue;
      if(ax>.069&&y>.47&&y<.63&&z>.036)continue;
      const r=mesh[j+6],g=mesh[j+7],b=mesh[j+8];
      const warm=r>g*1.065&&g>b*.94&&r>.39;
      if(warm&&(ax>.075&&shortSleeve||y>.769&&ax<.052||z>.064||y<.51))continue;
      if(y>.804&&ax<.036||y>.68&&z<-.065)continue;
      const front=z>-.012;
      const bib=apron&&front&&y>.44&&y<.749&&ax<.063+Math.max(0,.68-y)*.16;
      const collar=front&&y>.717&&ax<.014+(y-.717)*.56;
      let fabric=0;
      if(bib||collar||apron&&y>.538&&y<.565)fabric=2;
      if(role==='technician'&&y>.696&&y<.714)fabric=3;
      if(role==='clerk'&&ax>.102&&y>.682&&y<.7)fabric=3;
      const base=palette[fabric];
      const lower=blend(y,bib?.494:.557,bib?.44:.528);
      // Keep baked seam highlights, with less contrast on light cotton.
      const lum=r*.3+g*.59+b*.11;
      const weave=.016*Math.cos(y*490+x*73);
      const shade=variation*(.79+Math.min(.44,lum*.64)+weave);
      for(let c=0;c<3;c++)mesh[j+6+c]=Math.min(1,(base[c]+lower*(palette[1][c]-base[c]))*shade);
      if(front&&ax<.087&&y>.505){
        const slot=cell(x,y);
        profile[slot]=Math.max(profile[slot],z);
      }
    }
    fits.set(mesh,profile);
    return mesh;
  }

  function details(role,seed,x,z,yaw,scale,block,bar,oval,mesh){
    if(!colours[role])return;
    const [,pants,trim,thread]=colours[role],fit=fits.get(mesh);
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    const paper='#f9f0dd',ink='#19242c',metal='#adbec1';
    // Follow chest curvature using a small neighbourhood of garment
    // samples from this pose. The path never samples a reaching hand.
    function front(u,h){
      if(!fit)return .054;
      let depth=-1;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
        depth=Math.max(depth,fit[cell(u+i*.01,h+j*.01)]);
      return depth<-.1?.054:depth+.005;
    }
    const at=(u,h,d=front(u,h))=>[x+scale*(u*cs+d*sn),.003+h*scale,z+scale*(d*cs-u*sn)];
    const bead=(u,h,d,w,t,l,c)=>{
      const p=at(u,h,d);
      oval(...p,scale*(w*Math.abs(cs)+l*Math.abs(sn)),scale*t,
        scale*(l*Math.abs(cs)+w*Math.abs(sn)),c);
    };
    const seam=(u,h,v,k,width,c,offset=0)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(u-v,h-k)/.031));
      let p=at(u,h,front(u,h)+offset);
      for(let i=1;i<=n;i++){
        const a=u+(v-u)*i/n,b=h+(k-h)*i/n,q=at(a,b,front(a,b)+offset);
        bar(p,q,width*scale,c);p=q;
      }
    };
    function badge(u,h){
      const d=Math.max(front(u-.014,h),front(u+.014,h),front(u,h))+.006;
      const line=(left,right,dy,r,c,layer)=>bar(at(u+left,h+dy,d+layer),at(u+right,h+dy,d+layer),r*scale,c);
      line(-.016,.016,0,.011,trim,0);
      line(-.015,.015,0,.0085,paper,.004);
      line(-.005,.013,.002,.0017,ink,.013);
      line(-.005,.009,-.002,.001,ink,.013);
      bead(u-.011,h,d+.013,.0035,.004,.002,thread);
    }
    if(role==='baker'||role==='barista'){
      for(const s of [-1,1]){
        seam(s*.049,.797,s*.045,.729,.006,trim);
        bead(s*.045,.731,front(s*.045,.731)+.006,.0044,.0044,.003,thread);
      }
      seam(-.046,.734,.046,.734,.002,thread,.003);
      seam(-.044,.602,.044,.602,.003,thread);
      for(const s of [-1,1])seam(s*.044,.602,s*.043,.56,.0017,thread);
      if(role==='baker'){
        // Soft pleated crown over a fitted pastry cap.
        bead(0,.979,-.023,.065,.028,.072,paper);
        for(let i=0;i<7;i++){
          const a=i*2*Math.PI/7;
          bead(.037*Math.cos(a),1.006,-.023+.038*Math.sin(a),.038,.034,.038,i%2?'#fff9ec':'#ede7d7');
        }
      }else{
        const d=front(0,.681)+.009;
        bead(0,.681,d,.014,.019,.004,thread);
        bar(at(-.004,.666,d+.005),at(.004,.696,d+.005),.002*scale,trim);
      }
    }else if(role==='clinician'){
      for(const s of [-1,1])seam(s*.043,.805,s*.026,.715,.0035,trim);
      seam(-.026,.715,.004,.692,.0035,trim);
      seam(.026,.715,.004,.692,.0035,trim);
      seam(.004,.692,-.027,.639,.004,ink);
      const d=front(-.027,.639);
      bead(-.027,.639,d+.008,.014,.014,.005,metal);
      bead(-.027,.639,d+.013,.009,.009,.003,ink);
      badge(.05,.695);
    }else if(role==='usher'){
      const d=front(0,.769)+.011;
      for(const s of [-1,1]){
        bead(s*.016,.769,d,.015,.011,.006,trim);
        seam(s*.053,.796,s*.007,.677,.002,thread);
      }
      bead(0,.769,d+.006,.008,.008,.005,thread);
      for(const y of [.663,.625,.587])bead(0,y,front(0,y)+.003,.004,.004,.003,thread);
      badge(.049,.719);
    }else if(role==='technician'){
      // Radio case, antenna, speaker grille and status light.
      const d=front(-.047,.72)+.014;
      bar(at(-.047,.696,d),at(-.047,.742,d),.017*scale,ink);
      bar(at(-.057,.742,d),at(-.057,.783,d),.003*scale,pants);
      for(let i=0;i<3;i++){
        const h=.718+i*.006;
        bar(at(-.058,h,d+.017),at(-.036,h,d+.017),.0014*scale,metal);
      }
      bead(-.04,.741,d+.017,.003,.003,.002,'#92de69');
      badge(.045,.725);
    }else{
      for(const s of [-1,1])seam(s*.043,.804,0,.658,.0038,thread);
      badge(0,.651);
      if(role==='librarian'){
        seam(.027,.703,.069,.703,.0035,trim);
        seam(.051,.703,.055,.733,.003,thread,.005);
      }else seam(-.066,.715,-.032,.715,.003,thread);
    }
  }
  return Object.freeze({dress,details});
})();
