'use strict';
// Civic foyers use the same local coordinates and camera as the entrance hall.
const CivicInteriors=(()=>{
  const ink='#222e36',paper='#f7eed9',gold='#bb8a4c',walnut='#583428',oak='#ac7446',
    teal='#196762',mint='#b4dcd1',steel='#8c9ca1',white='#edf3f1';
  const bindings=['#693329','#236565','#b67436','#364666','#823e48','#345547','#745741','#322536'];
  const sides=[-1,1];
  function staff(type){
    return [{x:-.013,z:-.423,role:type==='hospital'?'clinician':'librarian',yaw:0}];
  }
  function ease(t){
    const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u);
  }
  const serviceTime=room=>room.order?Math.max(0,room.age-room.order.start):0;
  const cardZ=t=>-.309+.056*ease((t-.18)/.77)+.035*ease((t-.95)/.64);
  function page(room){
    const t=serviceTime(room),phase=(Math.max(0,t-1.6)%6);
    const turn=Math.PI*ease(phase/1.82);
    return {t,phase,turn,z:-.281+.047*ease(t/1.23)};
  }
  function contact(type,room,sign){
    const t=serviceTime(room);
    if(type==='hospital'){
      const stroke=.5+.5*Math.cos(room.age*11.4+sign*2.7);
      if(sign<0){
        // A two-row keypad with intermittent index-finger taps.
        const press=stroke**3*Math.max(0,Math.sin(room.age*2.1));
        return {x:-.088+.017*Math.sin(room.age*2.1),z:-.323+.006*Math.cos(room.age*3),y:.204-.008*press,press};
      }
      const slide=room.order?ease(t/.33)-ease((t-.85)/.48):0;
      return {x:.031-.008*slide,z:-.326+(cardZ(t)+.301)*slide,y:.218-.008*slide,press:slide};
    }
    const {turn,phase,z}=page(room);
    const present=room.order?ease(t/.82):0;
    if(sign<0)return {x:-.052-.011*present,z:-.332+.018*present,y:.201+.011*present,press:present};
    // The librarian lifts the near edge, then lets the leaf settle on
    // the opposite stack. Relax the hand before returning for a new page.
    const hold=ease((t-1.13)/.47)*(1-ease((phase-.93)/.45)+ease((phase-5.53)/.47));
    const u=Math.min(.089,.035+.056*ease(phase/.37));
    return {x:.054+hold*((phase>5.53?.035:u*Math.cos(turn))-.054),z:-.326+hold*(z+.257),
      y:.199+present*.012+hold*u*Math.sin(turn),press:hold*.55};
  }
  function clear(type,x,z,r){
    if(!(Math.abs(x)+r<=.665 && z+r<=.85 && z-r>=-.14))return false;
    function near(cx,cz,w,d){
      return Math.hypot(Math.max(0,Math.abs(x-cx)-w/2),Math.max(0,Math.abs(z-cz)-d/2))<r;
    }
    if(near(.525,.13,.3,.86)||near(-.525,.13,.3,.86))return false;
    return !near(-.55,.744,.18,.18)&&!near(.55,.744,.18,.18);
  }
  function draw(type,block,panel,bar,oval){
    const clinic=type==='hospital',national=type==='nationallibrary';
    const timber=clinic?'#c79362':national?'#643125':walnut;
    const accent=clinic?teal:national?'#6c2b36':'#274c46';
    const trim=clinic?steel:gold;
    const wall=clinic?'#dce7e6':'#ead7ad';
    const rod=(x,z,y,h,r,c)=>bar([x,y,z],[x,y+h,z],r,c);
    block(0,0,1.44,2,-.028,.028,clinic?'#899f9d':walnut);
    for(let i=-4;i<=4;i++)for(let j=-5;j<=5;j++){
      const colour=clinic?['#c4d2d3','#d0dedd','#ccd8d8']:['#945938','#9c6039','#a76d43'];
      block(i*.157,j*.175,.155,.173,0,.002,colour[Math.abs(i*11+j*7)%3]);
    }
    panel(0,0,1.45,2,.52,wall);
    for(const s of sides){
      for(const [bottom,h,c,inset] of [[0,.52,wall,0],[0,.152,clinic?mint:timber,.004],
        [.148,.011,trim,.012],[0,.024,ink,.012],[.483,.027,timber,.013],[.508,.01,trim,.019]]){
        block(.709*s-inset*s,0,.05,1.94,bottom,h,c);
        block(0,.969*s-inset*s,1.38,.05,bottom,h,c);
      }
      // Frosted clerestory with transom, sill and mullions.
      block(s*.674,.112,.018,.812,.251,.208,ink);
      block(s*.663,.112,.007,.793,.261,.187,'#abcad3',.25);
      for(let j=-2;j<=2;j++)block(s*.656,.112+j*.196,.012,.009,.256,.2,white);
      block(s*.656,.112,.012,.8,.39,.009,white);
      block(s*.648,.112,.051,.837,.24,.013,timber);
      for(let i=-1;i<=1;i++){
        const z=i*.61;
        if(clinic){
          panel(.31*s,z,.26,.115,.513,steel);
          panel(.31*s,z,.246,.105,.509,'#f3ffff',.83);
          for(let k=-2;k<=2;k++)panel(.31*s+k*.043,z,.003,.106,.506,white);
        }else{
          rod(.34*s,z,.418,.102,.003,ink);
          oval(.34*s,.416,z,.048,.025,.048,gold);
          oval(.34*s,.405,z,.043,.018,.043,'#ffe9b2',.84);
        }
      }
      // A matched pair of tall leafy planters by the entrance.
      const x=.55*s;
      block(x,.744,.139,.133,.003,.109,timber);
      block(x,.744,.146,.14,.098,.013,trim);
      block(x,.744,.128,.122,.111,.004,walnut);
      for(let k=0;k<8;k++){
        const a=k*2.4,dx=.061*Math.cos(a),dz=.057*Math.sin(a),y=.2+.049*Math.cos(3*a);
        bar([x,.11,.744],[x+dx,y,.744+dz],.003,teal);
        oval(x+dx,y,.744+dz,.023,.052,.025,k%2?'#37674a':'#5f874d');
      }
    }
    // Exit door, recessed glazing, push bar and illuminated outward arrow.
    block(0,.916,.306,.042,0,.393,ink);
    block(0,.89,.28,.016,0,.378,timber);
    block(0,.88,.238,.009,.077,.282,'#86a6ad');
    for(const s of sides)block(.098*s,.865,.012,.026,.162,.026,steel);
    bar([-.113,.176,.85],[.113,.176,.85],.008,trim);
    block(0,.919,.139,.023,.407,.057,'#138557',.36);
    for(const s of sides)bar([0,.42,.905],[.018*s,.439,.905],.004,white);
    block(0,.905,.007,.004,.42,.035,white);

    function books(x,z,y,n,seed){
      for(let i=0;i<n;i++){
        const k=(i*17+seed*3)%23,h=.051+(k%7)*.004;
        const bx=x+(i-(n-1)*.5)*.021;
        block(bx,z,.019,.064,y,h,bindings[k%8]);
        block(bx,z+.033,.016,.003,y+h-.014,.004,k%3?gold:paper);
        if(k%2)block(bx,z+.033,.016,.003,y+.01,.002,gold);
      }
    }
    for(const s of sides){
      const bx=s*.438;
      block(bx,-.889,.387,.093,.003,.458,timber);
      block(bx,-.84,.359,.009,.024,.418,clinic?'#839999':'#30241d');
      for(let row=0;row<5;row++){
        const y=.023+row*.085;
        block(bx,-.808,.384,.095,y,.009,clinic?white:oak);
        if(!clinic)books(bx,-.806,y+.009,16,6+row*s);
        else if(row<2){
          for(const j of sides){
            block(bx+j*.089,-.782,.175,.057,y+.01,.072,white);
            block(bx+j*.089,-.749,.051,.009,y+.054,.006,steel);
          }
        }else{
          for(let j=-3;j<=3;j++){
            const cx=bx+j*.046;
            block(cx,-.806,.041,.067,y+.009,.067,j%2?teal:'#4d7b91');
            block(cx,-.771,.029,.004,y+.047,.02,white);
            oval(cx,y+.029,-.77,.005,.005,.002,ink);
          }
        }
      }
      for(const j of sides)block(bx+.186*j,-.808,.014,.101,.023,.429,timber);
      block(bx,-.805,.398,.113,.449,.014,trim);
      if(clinic){
        // Three connected waiting seats, moulded backs and chrome frames.
        for(let i=-1;i<=1;i++){
          const z=.129+.236*i;
          for(const j of sides){
            bar([s*.415,.006,z+j*.079],[s*.55,.107,z+j*.079],.006,steel);
            bar([s*.575,.006,z+j*.079],[s*.452,.094,z+j*.079],.006,steel);
          }
          block(.51*s,z,.191,.209,.081,.023,accent);
          block(.599*s,z,.025,.208,.087,.134,'#347c80');
          oval(.582*s,.166,z,.015,.063,.099,'#458d90');
          for(const j of sides)bar([.434*s,.13,z+j*.103],[.59*s,.13,z+j*.103],.006,steel);
        }
      }else{
        // Writing table along the window and two upholstered stools.
        block(.578*s,.13,.163,.764,.137,.016,oak);
        for(const j of sides){
          block(.578*s,.13+j*.347,.151,.025,.003,.134,timber);
          const z=.13+j*.19;
          rod(.436*s,z,.007,.073,.013,trim);
          oval(.436*s,.01,z,.055,.006,.055,ink);
          oval(.436*s,.086,z,.059,.016,.059,accent);
          for(let k=0;k<3;k++){
            const x=.573*s+.006*k;
            block(x,z,.103,.124,.153+k*.012,.012,bindings[3+j+k]);
            block(x,z,.105,.115,.155+k*.012,.008,paper);
          }
        }
        rod(.58*s,.13,.153,.083,.004,trim);
        oval(.58*s,.23,.13,.028,.017,.066,'#226342');
        oval(.58*s,.221,.13,.024,.014,.061,'#ffecb6',.4);
      }
    }
    if(!clinic){
      block(0,.331,.61,.898,.002,.003,accent);
      for(const s of sides){
        block(.277*s,.331,.008,.856,.005,.001,gold);
        block(0,.331+.415*s,.56,.008,.005,.001,gold);
        for(let i=-9;i<=9;i++)block(.252*s,.331+i*.04,.014,.014,.005,.001,oak);
      }
    }
    // Reception front, toe kick, brass inlay and fluted reveal.
    block(0,-.254,1.23,.177,.003,.025,ink);
    block(0,-.252,1.262,.199,.028,.14,timber);
    for(let k=-27;k<=27;k++)if(Math.abs(k)>7)
      block(k*.0225,-.149,.013,.012,.031,.13,clinic?oak:'#754937');
    block(0,-.15,.332,.017,.028,.137,accent);
    block(0,-.25,1.288,.216,.162,.009,trim);
    block(0,-.25,1.304,.22,.171,.014,clinic?white:oak);
    block(0,-.909,.444,.044,.09,.39,accent);
    if(clinic){
      // Turquoise wayfinding cross and a second mark on the counter.
      for(const [y,z,w] of [[.375,-.877,.153],[.094,-.134,.096]]){
        block(0,z,w,.012,y-w/6,w/3,mint,.32);
        block(0,z+.001,w/3,.012,y-w/2,w,white,.35);
      }
      // Queue console, slots and occupancy bars alongside the visitor scanner.
      block(.249,-.278,.234,.085,.185,.008,steel);
      block(.249,-.278,.023,.021,.193,.061,ink);
      block(.249,-.274,.236,.018,.225,.143,ink);
      block(.249,-.263,.221,.005,.232,.128,'#122c40');
      block(.249,-.259,.221,.004,.337,.019,'#147d81',.4);
      for(let i=0;i<5;i++){
        const y=.244+i*.018;
        block(.166,-.259,.021,.004,y,.008,i===3?'#eda447':mint,.3);
        block(.23,-.259,.055+i%3*.013,.004,y,.005,white,.3);
        block(.315,-.259,.05-i%3*.012,.004,y,.008,'#60d4b8',.5);
      }
      block(0,-.23,.151,.129,.185,.017,ink);
      block(0,-.23,.13,.114,.202,.003,'#54878b');
      block(0,-.319,.095,.052,.185,.02,'#3f505a');
      block(-.098,-.327,.078,.061,.185,.006,'#35424a');
      for(let i=0;i<4;i++)for(let row=0;row<3;row++){
        const x=-.1235+i*.017,z=-.344+row*.017;
        block(x,z,.014,.014,.191,.005,row===2&&i===3?teal:white);
        block(x,z,.007,.002,.196,.001,ink);
      }
      block(-.263,-.246,.118,.089,.185,.096,white);
      block(-.263,-.2,.092,.008,.241,.015,ink);
      block(-.263,-.186,.071,.036,.241,.003,paper);
    }else{
      // Open folio motif in relief, with ribs and a gilt spine.
      for(const s of sides){
        for(let i=0;i<8;i++){
          const y=.337+.014*Math.sin(i*.39)+i*.002;
          block((.013+i*.015)*s,-.876,.015,.012,y,.088,paper);
        }
        bar([0,.09,-.132],[s*.101,.117,-.132],.009,gold);
        bar([0,.069,-.132],[s*.101,.096,-.132],.005,paper);
      }
      block(0,-.868,.008,.009,.329,.096,gold);
      block(0,-.243,.304,.183,.185,.003,accent);
      books(.387,-.251,.185,10,7);
      for(const s of sides)block(.387+s*.11,-.251,.01,.095,.185,.083,gold);
      rod(-.303,-.284,.185,.118,.004,gold);
      oval(-.303,.19,-.284,.049,.006,.04,gold);
      oval(-.303,.305,-.284,.078,.028,.037,'#1c5e40');
      oval(-.303,.293,-.284,.072,.022,.031,'#ffedbc',.51);
    }
  }
  function dynamic(type,room,block,panel,bar,oval){
    const active=!!room.order;
    const t=active?Math.max(0,room.age-room.order.start):0;
    if(type==='hospital'){
      block(0,-.164,.106,.005,.194,.004,active?'#51eac1':'#f0ab54',.65);
      if(!active)return;
      const z=cardZ(t);
      block(0,z,.104,.074,.206,.003,white);
      block(-.031,z,.025,.057,.209,.001,teal);
      for(let k=0;k<9;k++)block(-.008+.007*k,z,.002+k%3*.001,.034,.209,.001,ink);
      const scan=ease((t-1.33)/.92);
      if(t>1.33&&t<2.25)block(0,z-.031+.062*scan,.119,.004,.211,.001,'#63ffde',.88);
      const pulse=scan;
      block(.249,-.256,.203*pulse+.004,.002,.343,.005,mint,.6);
      if(scan===1)for(let k=0;k<2;k++){
        bar(k?[.236,.285,-.253]:[.22,.304,-.253],k?[.278,.321,-.253]:[.236,.285,-.253],.004,mint);
      }
    }else if(active){
      // The folio slides onto the blotter and opens out from the binding.
      const {z,phase,turn}=page(room),w=.012+.113*ease(t/.83);
      for(const s of sides){
        const x=s*(w/2+.003);
        block(x,z,w,.168,.188,.005,'#7f3330');
        block(x,z,w*.96,.159,.193,.012,paper);
        if(t>.4){
          block(x,z-.054,w*.47,.004,.205,.001,walnut);
          for(let i=0;i<12;i++)block(x,z-.035+i*.008,w*(i%4?.77:.51),.002,.205,.001,'#645548');
        }
      }
      block(0,z+.012,.006,.176,.206,.001,'#ab3a30');
      if(t>1.6&&phase<1.82){
        // Each strip bends progressively away from the spine. Put the
        // printed lines directly on that arc so they turn with the leaf.
        const point=(u,v,h=0)=>{
          const angle=turn-.17*Math.sin(turn)*u;
          return [.119*u*Math.cos(angle),.209+.119*u*Math.sin(angle)+h,z+v];
        };
        for(let i=0;i<=26;i++)bar(point(i/26,-.076),point(i/26,.076),.0025,paper,6);
        for(let i=0;i<10;i++){
          const v=-.048+i*.011;
          bar(point(.15,v,.0027),point(i%4?.83:.62,v,.0027),.0008,'#68574b',6);
        }
      }
    }
  }
  return {draw,dynamic,staff,clear,contact};
})();
