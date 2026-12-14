'use strict';
// Local apartment coordinates, facing north when entering from the landing.
// The shell and furniture are static. Only the displays, window and turntable
// sample the city each frame. All geometry goes through the shared scene pass.
const ApartmentArt=(()=>{
  // Solid footprints [x,z,width,depth], shared with the walking controller.
  const obstacles=[
    [-.55,-1.15,1.26,.38],[-.77,-.84,.216,.224], // workstation and swivel
    [.83,-1.17,.92,.38],[-1.269,-1.17,.17,.17], // hi-fi and ficus
    [-1.22,.34,.33,1.02],[-.989,.708,.16,.28], // sectional
    [-.73,.27,.29,.45],[1.257,.61,.286,1.46], // coffee table and kitchen
    [.67,.56,.29,.76],[.424,.355,.165,.168],[.424,.765,.165,.168], // island
    [1.335,-.567,.13,.556],[-.965,1.255,.72,.19],[.24,-1.254,.13,.14] // bookcase and rubber plant
  ];
  const warm='#fff0c9',bone='#eee8dc',oak='#b48157',walnut='#74452f',black='#17171c',
        brass='#ca9356',metal='#55535a',ink='#202127',slate='#34323b',teal='#4ac6c4';
  const tau=Math.PI*2;
  const front=[0,0,1],up=[0,1,0];
  const unit=(x,y,z)=>{const k=Math.hypot(x,y,z)||1;return [x/k,y/k,z/k];};
  const tone=(c,k)=>'#'+c.slice(1).match(/../g).map(s=>
    Math.max(0,Math.min(255,Math.round(parseInt(s,16)*k))).toString(16).padStart(2,'0')).join('');

  // Rounded sections for fabric, turned parts, grooved records and alloy tubes.
  function geometry(tri){
    function quad(a,b,c,d,col,em=0){
      tri(...a,...b,...c,col,em);tri(...a,...c,...d,col,em);
    }
    function tube(a,b,r,col,r2=r,n=10,em=0){
      const [x,y,z]=unit(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const U=Math.abs(y)>.95?unit(0,z,-y):unit(z,0,-x);
      const V=[y*U[2]-z*U[1],z*U[0]-x*U[2],x*U[1]-y*U[0]];
      const ring=(p,r,i)=>{
        const t=tau*i/n,normal=U.map((v,k)=>v*Math.cos(t)+V[k]*Math.sin(t));
        return [p.map((v,k)=>v+normal[k]*r),normal];
      };
      for(let i=0;i<n;i++){
        const c=ring(a,r,i),d=ring(a,r,i+1),e=ring(b,r2,i+1),f=ring(b,r2,i);
        quad(c,d,e,f,tone(col,.89+.12*c[1][1]+.09*c[1][0]),em);
        tri(b,[x,y,z],f[0],[x,y,z],e[0],[x,y,z],col,em);
        tri(a,[-x,-y,-z],d[0],[-x,-y,-z],c[0],[-x,-y,-z],col,em);
      }
    }
    function disc(x,y,z,r,h,col,vertical=false,em=0,n=24){
      tube([x,y,z],vertical?[x,y,z+h]:[x,y+h,z],r,col,r,n,em);
    }
    // Superellipsoid with variable edge radii and a small pitch about X.
    function cushion(x,y,z,w,h,d,col,e=.39,tilt=0,n=16){
      const pow=(a,p)=>Math.sign(a)*Math.pow(Math.abs(a)<1e-10?0:Math.abs(a),p);
      const ct=Math.cos(tilt),st=Math.sin(tilt);
      function sample(i,j){
        const a=tau*i/n,b=(j/8-.5)*Math.PI;
        const u=Math.cos(a)*Math.cos(b),v=Math.sin(b),t=Math.sin(a)*Math.cos(b);
        const vy=pow(v,e)*h/2,vz=pow(t,e)*d/2;
        const ny=pow(v,2-e)/h,nz=pow(t,2-e)/d;
        return [[x+w*pow(u,e)/2,y+vy*ct-vz*st,z+vy*st+vz*ct],
          unit(pow(u,2-e)/w,ny*ct-nz*st,ny*st+nz*ct)];
      }
      for(let j=0;j<8;j++)for(let i=0;i<n;i++){
        const a=sample(i,j),b=sample(i,j+1),c=sample(i+1,j+1),d=sample(i+1,j);
        const k=.95+.10*a[1][1]+.065*a[1][0]-.06*a[1][2];
        if(j)tri(...a,...b,...d,tone(col,k),0);
        if(j<7)tri(...b,...c,...d,tone(col,k),0);
      }
    }
    return {quad,tube,disc,cushion};
  }

  function draw(room,block,panel,game,tri){
    const {quad,tube,disc,cushion}=geometry(tri);
    // Warm plank floor, lapped ends, perimeter channels and plaster ceiling.
    block(0,0,2.81,2.71,-.026,.025,'#795944');
    const boards=['#c89163','#bb885e','#d1a274','#be9268','#c59869','#ba8a60'];
    for(let i=0;i<27;i++){
      const z=-1.3+i*.10;
      let a=-1.4;
      for(let j=0;a<1.4;j++){
        const b=Math.min(1.4,a+(j===0 ? .22+i*5%7*.077:.754));
        const col=boards[(i*3+j*5+i*j)%boards.length];
        block((a+b)/2,z,b-a-.001,.099,-.003,.003,col);
        a=b;
      }
    }
    for(const s of [-1,1]){
      block(s*1.417,0,.034,2.71,0,.52,bone);
      block(0,s*1.367,2.8,.034,0,.52,s<0?'#cfc7b8':'#e5ded2');
      block(s*1.392,0,.016,2.7,0,.021,'#f9f4e3');
      block(0,s*1.342,2.78,.016,0,.021,'#f9f4e3');
      block(0,s*1.296,2.8,.108,.471,.04,'#e1d4be');
      block(s*1.346,0,.108,2.49,.471,.04,'#e1d4be');
      panel(0,s*1.235,2.61,.011,.502,warm,.36);
      panel(s*1.284,0,.011,2.457,.502,warm,.36);
    }
    panel(0,0,2.8,2.7,.51,bone);
    for(const x of [-.96,0,.96])for(const z of [-.9,0,.9]){
      disc(x,.503,z,.032,.008,metal,false,0,14);
      disc(x,.501,z,.026,.003,warm,false,.86,14);
    }

    // Window recess on the west wall, with gathered flax curtains.
    block(-1.39,-.118,.021,1.94,.062,.395,'#565154');
    for(let i=0;i<=5;i++)block(-1.366,-1.06+i*.376,.02,.012,.069,.378,bone);
    for(const y of [.067,.381,.443])block(-1.364,-.12,.024,1.9,y,.009,bone);
    block(-1.335,-.12,.136,1.95,.054,.013,oak);
    tube([-1.291,.461,-1.17],[-1.291,.461,.987],.006,walnut);
    for(const side of [-1,1])for(let i=0;i<14;i++){
      const t=i*.99;
      const d=-.12+side*(.83+i*.014);
      const x=-1.297+.016*Math.cos(t);
      const col=tone('#cdb69a',.84+.16*Math.cos(t));
      block(x,d,.028,.016,.019+.003*Math.cos(t),.438,col);
    }
    // South entry with panel reveals, latch plate, lever, intercom and key tray.
    block(0,1.328,.344,.038,0,.406,walnut);
    block(0,1.304,.302,.015,0,.384,'#a46b46');
    for(let i=0;i<5;i++)block(0,1.294,.295,.006,.031+i*.073,.0023,'#69432d');
    block(.118,1.285,.016,.019,.143,.073,black);
    block(.096,1.27,.059,.013,.199,.006,brass);
    block(.278,1.331,.072,.029,.21,.103,bone);
    block(.278,1.314,.058,.007,.241,.052,ink);
    block(.29,1.309,.011,.005,.223,.005,teal,.12);

    // Media wall with fluted walnut, indirect bias light and contrasting plaster.
    block(-.55,-1.331,1.411,.038,.007,.459,'#34251f');
    for(let i=0;i<52;i++)
      block(-1.235+i*.027,-1.302,.018,.024,.011,.452,i%3?walnut:'#85553a');
    block(-.55,-1.284,1.13,.027,.175,.239,'#282528');
    for(const y of [.173,.414])block(-.55,-1.282,1.13,.013,y,.004,'#ffc177',.46);
    // Desktop with brass inlay and dark felt writing mat.
    block(-.55,-1.15,1.26,.38,.157,.016,oak);
    block(-.55,-.958,1.257,.005,.16,.002,brass);
    block(-.545,-1.066,.58,.178,.173,.002,'#302e36');
    for(const x of [-1.106,.006]){
      block(x,-1.152,.107,.319,.012,.145,ink);
      for(let i=0;i<3;i++)block(x,-.989,.104,.008,.018+i*.043,.04,slate);
    }
    // Thin bezels, monitor arms, key caps, mouse and desktop audio controls.
    for(let i=-1;i<=1;i++){
      const x=-.55+i*.316;
      block(x,-1.215,.103,.08,.173,.006,black);
      block(x,-1.214,.018,.018,.179,.116,metal);
      block(x,-1.199,.031,.04,.268,.044,black);
      block(x,-1.181,.312,.019,.198,.184,black);
      block(x,-1.17,.3,.004,.206,.168,i?'#12263d':'#204b53');
      block(x+.134,-1.17,.006,.003,.201,.002,teal,.2);
    }
    block(-.55,-1.068,.252,.088,.175,.007,metal);
    for(let j=0;j<5;j++)for(let i=0;i<15;i++){
      if(j===0&&i>3&&i<10)continue;
      const space=j===0&&i===3;
      block(-.663+(space?6:i)*.0162,-1.036-j*.016,space ? .111:.014,.013,.182,.005,
            i===0&&j===4?'#eb7150':i>=2&&i<13?'#dad1bc':slate);
    }
    cushion(-.341,.183,-1.061,.043,.025,.069,'#b3b0a7',.84);
    block(-.341,-1.08,.005,.017,.193,.004,black);
    for(let i=0;i<5;i++)disc(-.133+i*.021,.173,-1.076,.007,.014,i===4?brass:metal,false,0,8);
    // Key and fill lights. Model the aperture as an annulus, leaving the camera visible.
    for(const x of [-1.081,-.019]){
      disc(x,.173,-1.125,.037,.006,metal);
      disc(x,.179,-1.125,.004,.153,metal,false,0,8);
      for(let i=0;i<36;i++){
        const ring=(j,r,z)=>[[x+r*Math.cos(j*tau/36),.349+r*Math.sin(j*tau/36),z],front];
        quad(ring(i,.054,-1.125),ring(i,.077,-1.125),ring(i+1,.077,-1.125),ring(i+1,.054,-1.125),black);
        quad(ring(i,.059,-1.124),ring(i,.073,-1.124),ring(i+1,.073,-1.124),ring(i+1,.059,-1.124),warm,.5);
      }
      block(x,-1.117,.06,.03,.325,.043,black);
      disc(x,.347,-1.101,.021,.022,metal,true);
      disc(x,.347,-1.078,.016,.003,'#112035',true);
      disc(x-.005,.352,-1.074,.004,.001,'#adc7d9',true,.09,10);
      block(x+.022,-1.101,.005,.004,.359,.004,'#f04328',.06);
    }
    // Ergonomic chair pulled a little to the side, leaving the centre screen approachable.
    {
      const x=-.77,z=-.84;
      disc(x,.016,z,.012,.077,metal);
      for(let i=0;i<5;i++){
        const a=tau*i/5,b=x+.092*Math.cos(a),c=z+.092*Math.sin(a);
        tube([x,.036,z],[b,.017,c],.009,metal,.006,7);
        disc(b,.012,c-.009,.011,.018,black,true,0,10);
      }
      cushion(x,.097,z,.186,.054,.167,slate);
      cushion(x,.19,z+.077,.174,.198,.049,ink,.44,.144);
      cushion(x,.191,z+.088,.152,.173,.047,'#48484c',.48,.144);
      cushion(x,.15,z+.054,.141,.059,.054,'#45404a',.59);
      cushion(x,.302,z+.084,.136,.054,.067,'#272730',.56);
      for(const s of [-1,1]){
        block(x+s*.092,z,.013,.026,.076,.067,metal);
        cushion(x+s*.092,.148,z-.015,.028,.025,.112,ink,.56);
      }
    }

    // Stereo cabinet, integrated amplifier and paired two-way speakers.
    block(.83,-1.179,.912,.298,.013,.122,walnut);
    block(.83,-1.173,.92,.319,.135,.013,oak);
    block(.83,-1.022,.476,.017,.026,.099,black);
    for(const s of [-1,1]){
      const x=.83+s*.346;
      block(x,-1.021,.201,.024,.025,.099,oak);
      block(x,-1.183,.173,.189,.148,.246,black);
      block(x,-1.087,.167,.006,.152,.237,slate);
      for(const [y,r] of [[.23,.066],[.333,.027]]){
        disc(x,y,-1.083,r,.007,'#171318',true);
        disc(x,y,-1.075,r*.9,.002,brass,true);
        disc(x,y,-1.072,r*.84,.003,metal,true);
        disc(x,y,-1.068,r*.42,.009,black,true);
      }
    }
    block(.83,-1.007,.43,.042,.044,.072,ink);
    for(const s of [-1,1])disc(.83+s*.172,.081,-.986,.024,.014,metal,true);
    block(.83,-.984,.217,.007,.064,.035,'#071e21');
    // Plinth, polished platter, spindle, grooves and cue arm.
    block(.83,-1.124,.372,.25,.148,.022,'#322b29');
    block(.83,-1.124,.363,.245,.17,.006,'#9b8064');
    disc(.805,.176,-1.12,.117,.009,metal,false,0,48);
    disc(.805,.185,-1.12,.114,.004,'#0e1016',false,0,48);
    for(let i=0;i<7;i++){
      const r=.046+i*.0094;
      for(let j=0;j<48;j++){
        const arc=(k,a)=>[[.805+a*Math.cos(k*tau/48),.1895,-1.12+a*Math.sin(k*tau/48)],up];
        quad(arc(j,r),arc(j+1,r),arc(j+1,r+.001),arc(j,r+.001),i%2?'#303033':'#202535');
      }
    }
    disc(.805,.189,-1.12,.039,.001,'#d75b3b',false,0,36);
    disc(.805,.19,-1.12,.003,.007,'#e3d3bd',false,0,12);
    disc(.959,.176,-1.198,.024,.029,ink);
    disc(.968,.176,-1.039,.016,.011,metal);
    // Framed album sleeves over the record shelf.
    for(let i=0;i<3;i++){
      const x=.65+i*.18;
      block(x,-1.336,.167,.026,.266,.167,ink);
      block(x,-1.321,.152,.006,.274,.151,bone);
      block(x,-1.316,.133,.005,.288,.13,['#284c4e','#db9d5a','#a5402d'][i]);
      disc(x,.355,-1.312,.047,.003,[brass,'#ad4525','#e7b577'][i],true);
      for(let j=0;j<=4;j++)block(x,-1.308,.125,.003,.299+j*.009,.004,ink);
    }

    // A charcoal sectional by the window, with a matching chaise and woven rug.
    block(-.77,.302,.924,1.128,.001,.004,'#7c7772');
    block(-.77,.302,.89,1.09,.005,.001,'#dcd0b6');
    for(let i=0;i<31;i++){
      const z=-.213+i*.034;
      block(-.77,z,.852,.005,.006,.0006,i%5?'#c6b499':'#a39788');
    }
    block(-1.22,.34,.29,.938,.014,.049,slate);
    for(let i=0;i<3;i++){
      const z=.042+i*.297;
      cushion(-1.306,.118,z,.087,.194,.296,'#58545a');
      cushion(-1.15+(i===2 ? .059:0),.079,z,i===2 ? .44:.235,.077,.294,'#67636a');
    }
    for(const z of [-.141,.809])cushion(-1.219,.086,z,.326,.136,.064,slate);
    for(let i=0;i<3;i++)cushion(-1.207,.168,.03+i*.245,.108,.122,.151,
      ['#b96142','#d1b996','#486968'][i],.75,.28-i*.35);
    // Coffee table and art books.
    block(-.73,.27,.29,.45,.089,.014,oak);
    for(const z of [.08,.46])block(-.73,z,.239,.014,.006,.083,black);
    for(let j=0;j<3;j++){
      block(-.753,.22,.115,.161,.103+j*.015,.014,[ink,bone,walnut][j]);
      block(-.753,.218,.116,.16,.106+j*.015,.009,bone);
    }
    disc(-.67,.103,.38,.032,.04,'#547567');
    disc(-.67,.143,.38,.027,.001,'#533629');
    // Built-in bookcase on the wall beside the entrance.
    block(-.965,1.326,.72,.045,.009,.389,walnut);
    for(const x of [-1.314,-.954,-.616])block(x,1.255,.02,.19,.009,.391,oak);
    for(let j=0;j<4;j++){
      block(-.965,1.255,.72,.19,.01+.125*j,.015,oak);
      if(j===3)continue;
      for(let i=0;i<22;i++){
        const x=-1.277+i*.026+(i>10 ? .078:0),h=.067+i*j%5*.006;
        block(x,1.227,.023,.103,.025+j*.125,h,[ink,walnut,'#a94e37',bone,'#45585b'][(i*3+j)%5]);
        block(x,1.174,.018,.004,.046+j*.125,.004,brass);
      }
    }
    // Oak kitchen with stacked fronts, oven, backsplash, sink and mixer tap.
    block(1.279,.61,.233,1.458,.012,.15,'#392c25');
    block(1.279,.61,.233,1.458,.296,.16,'#392c25');
    block(1.39,.61,.02,1.458,.176,.12,'#8e7967');
    for(let i=0;i<7;i++){
      const z=-.013+.207*i;
      block(1.144,z,.046,.202,.019,.143,i===4?ink:oak);
      block(1.374,z,.024,.204,.176,.12,'#cbc2b1');
      block(1.154,z,.059,.202,.296,.149,i%2?'#ded4bf':bone);
      block(1.116,z,.009,.103,.137,.005,metal);
      block(1.128,z,.01,.198,.293,.005,warm,.45);
    }
    block(1.252,.61,.286,1.46,.162,.014,'#e5ded4');
    block(1.131,.815,.027,.157,.052,.064,'#101820');
    block(1.24,.815,.164,.142,.176,.003,black);
    for(const z of [.781,.85])disc(1.24,.179,z,.029,.001,slate);
    // Open shelves on the end wall, with contrasting glazed cups and bowls.
    for(const y of [.15,.292]){
      block(1.335,-.567,.13,.556,y,.012,oak);
      block(1.318,-.567,.074,.526,y-.005,.005,warm,.36);
      for(let i=0;i<5;i++){
        const z=-.76+i*.094;
        tube([1.327,y+.012,z],[1.327,y+.07,z],.026,
          [bone,'#52695e',walnut,slate,'#ca7044'][i],y>.2 ? .031:.044,12);
        disc(1.327,y+.07,z,y>.2 ? .028:.041,.001,black,false,0,12);
      }
    }
    block(1.23,.194,.135,.153,.176,.003,metal);
    tube([1.318,.176,.198],[1.318,.255,.198],.006,metal);
    tube([1.318,.251,.198],[1.23,.251,.198],.006,metal);
    tube([1.23,.251,.198],[1.23,.232,.198],.006,metal);
    block(1.23,.194,.114,.132,.179,.002,'#4d5157');
    disc(1.23,.181,.194,.012,.001,black);
    // Marble island, wood stools and three spun pendant fixtures.
    block(.67,.56,.235,.722,.009,.158,oak);
    for(let i=0;i<22;i++)block(.547,.215+.033*i,.011,.014,.011,.155,walnut);
    block(.67,.56,.29,.76,.167,.018,bone);
    for(const z of [.355,.765]){
      disc(.424,.007,z,.061,.01,metal);
      disc(.424,.017,z,.012,.087,black,false,0,10);
      cushion(.424,.108,z,.165,.04,.162,'#716255',.5);
    }
    for(const z of [.331,.56,.789]){
      tube([.67,.342,z],[.67,.51,z],.003,black,.003,6);
      tube([.67,.339,z],[.67,.399,z],.044,metal,.014,18);
      disc(.67,.337,z,.037,.003,warm,false,.47,18);
    }
    // Plants bracket the desk area, arranged in a spiral around each stem.
    for(const [x,z,r] of [[-1.269,-1.17,.071],[.24,-1.254,.06]]){
      tube([x,.002,z],[x,.094,z],r*.73,'#cdc2af',r,14);
      disc(x,.094,z,r*.9,.002,'#38241a',false,0,14);
      for(let i=0;i<15;i++){
        const t=i*2.4,h=.135+i*.014,dx=Math.sin(t)*r,dz=Math.cos(t)*r;
        const leaf=(f,g,y)=>[[x+dx*f+dz*g,h+y,z+dz*f-dx*g],up];
        tube([x,.095,z],[x+dx*.5,h,z+dz*.5],.0025,'#4e5935',.0015,4);
        for(const s of [-1,1])quad(leaf(.4,0,0),leaf(1.06,s*.34,.02),leaf(1.65,0,.033),
          leaf(1.1,0,.031),s<0?'#637644':'#475936');
      }
    }
  }

  // A miniature isometric map centred on the home's real footprint. Read the
  // same local occupancy and indexed poses as the city, with no simulation step.
  function city(room,game,tri,block){
    const b=room.entry.b,cx=b.x+Math.floor(b.w/2),cy=b.y+Math.floor(b.h/2);
    const map=(i,j,h)=>[-.55+(i-j)*.0126,.282-(i+j)*.0053+h,-1.166];
    function face(a,b,c,d,col,depth){
      for(const v of [a,b,c,d])v[2]+=depth;
      tri(a,front,b,front,c,front,col,.078);
      tri(a,front,c,front,d,front,col,.078);
    }
    function tile(i,j,k,h,col,depth){
      const q=(s,t,y)=>map(i+k*s,j+k*t,y?h:0);
      if(h){
        face(q(1,-1,0),q(1,1,0),q(1,1,1),q(1,-1,1),tone(col,.62),depth);
        face(q(-1,1,0),q(1,1,0),q(1,1,1),q(-1,1,1),tone(col,.76),depth);
      }
      face(q(-1,-1,1),q(1,-1,1),q(1,1,1),q(-1,1,1),col,depth+.00007);
    }
    for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
      const x=cx+i,y=cy+j;
      if(x<0||y<0||x>=GRID||y>=GRID)continue;
      const idx=game.idx(x,y),id=game.occ[idx];
      if(id)tile(i,j,.44,id===b.id ? .022 : .007+id%4*.003,
                  id===b.id?'#ffd36a':'#efaa75',.002+(i+j)*.00014);
      else tile(i,j,.492,0,game.track[idx]?'#aab0a1':game.road[idx]?'#495864':'#52996b',0);
    }
    if(typeof Drivers!=='undefined')for(const q of Drivers.nearbyVehicles(cx+.5,cy+.5,7.8)){
      const i=q.p.x-cx-.5,j=q.p.y-cy-.5;
      if(Math.abs(i)>5.47||Math.abs(j)>5.47)continue;
      const [x,y]=map(i,j,0);
      block(x,-1.165,.005,.0004,y,.003,q.kind==='bus'?'#ff8e42':'#fcf5dd',.16);
    }
  }

  function dynamic(room,block,panel,game,tri){
    const {tube}=geometry(tri);
    const dark=game.nightFactor()>.55;
    // Reflected sky and distant roof silhouettes sit behind the window mullions.
    block(-1.377,-.119,.003,1.876,.069,.378,dark?'#1e2b43':'#badff3',dark ? .01:.43);
    for(let i=0;i<22;i++){
      const z=-1.015+i*.085,h=.048+(i*7%11)*.009;
      block(-1.373,z,.003,.084,.069,h,dark?'#111822':'#8ca5ab');
      for(let j=0;j<Math.floor(h/.03);j++)
        block(-1.37,z,.002,.034,h+.045-j*.03,.011,dark&&((i+j)%3)?warm:'#5a757f',dark&&((i+j)%3) ? .3 : 0);
    }
    city(room,game,tri,block);
    // Left screen shows task rows. Right screen shows the current mix.
    const day=game.homeDay;
    const complete=[day?.steps>=100,day?.bakery,day?.ride,day?.record];
    for(let j=0;j<4;j++){
      const y=.34-j*.031;
      block(-.983,-1.167,.013,.003,y,.013,complete[j]?teal:warm,.07);
      if(!complete[j])block(-.983,-1.165,.008,.002,y+.0025,.008,'#102136');
      block(-.884,-1.167,.158,.003,y+.006,.006,'#c8d6df');
      block(-.922,-1.167,.082,.003,y-.004,.003,'#7494ac');
    }
    for(let i=0;i<22;i++){
      const level=room.record ? .5+.33*Math.sin(i*.68+game.vt*4)+.15*Math.sin(i*1.63-game.vt*6):.02;
      block(-.359+i*.012,-1.167,.008,.003,.226,.007+level*.118,i%3?teal:'#fdac67',.04);
      block(.748+i*.0077,-.978,.005,.004,.07,.002+.019*level,room.record?teal:'#1e3436',.018);
    }
    const a=room.record?game.vt*tau*5/9:0;
    block(.805+.028*Math.cos(a),-1.12+.028*Math.sin(a),.008,.007,.19,.001,bone);
    const x=room.record ? .881:.949,z=room.record?-1.068:-1.043;
    tube([.959,.205,-1.198],[x,.202,z],.003,brass,.003,7);
    block(x,z,.012,.024,.19,.013,ink);
  }

  return Object.freeze({draw,dynamic,obstacles});
})();
