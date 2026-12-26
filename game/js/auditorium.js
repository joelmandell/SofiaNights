'use strict';
// Compressed walkable sets. Dimensions in local presentation units.
// The same row geometry defines the aisle clearance and the armchair banks.
const Auditorium=(()=>{
  const gold='#dda554',cream='#f8deb4',bronze='#97613c',ink='#16161f',rail='#35282a';
  const sides=[-1,1];
  function layout(type){
    const hall=type==='ndk',royal=type==='theatre';
    const cols=hall?8:royal?6:5;
    return {hall,royal,cols,wall:.66+cols*.151,edge:.184+cols*.151,
      rows:hall?9:7,height:hall?1.54:royal?1.44:1.04,
      velvet:hall?'#a5372b':royal?'#a11d36':'#287073',
      shade:hall?'#622527':royal?'#501328':'#203f4b'};
  }
  function staff(type){
    const {edge}=layout(type);
    return [{x:-edge-.16,z:.57,role:'usher',yaw:1.36},
      {x:edge+.14,z:-.64,role:'technician',yaw:0}];
  }
  // Two live channels share geometry and timing with the operator's hands.
  // Travel eases in and out instead of reversing abruptly at each end.
  function fader(type,room,sign){
    const active=!!room.order;
    const t=active?Math.max(0,room.age-room.order.start):0;
    const cycle=active?Math.sin((sign>0?1.67:2.13)*t)*Math.min(1,t*1.6):0;
    const value=.5+.46*cycle;
    return {x:layout(type).edge+.14+sign*.036,z:-.538+.039*(value-.5),y:.192,
      press:active?.6:.08,value};
  }
  function clear(type,x,z,r){
    const {wall,edge,rows}=layout(type);
    if(Math.abs(x)>wall-.12-r||z<-.89+r||z>1.16-r)return false;
    if(Math.abs(x)>.175-r&&Math.abs(x)<edge+r&&z>-.5-r&&z<-.33+.18*(rows-1)+r)return false;
    if(Math.hypot(Math.max(0,Math.abs(x-edge-.14)-.103),Math.max(0,Math.abs(z+.532)-.056))<r)return false;
    return staff(type).every(p=>Math.hypot(x-p.x,z-p.z)>r+.079);
  }
  function draw(type,block,panel,bar,oval){
    const {wall,edge,height,cols,rows,velvet,shade,royal,hall}=layout(type);
    const trim=royal?gold:hall?'#c88044':'#7a9999';
    const plaster=royal?'#d8b384':hall?'#734433':'#545565';
    const rear=1.27,depth=3.12;
    block(0,-.29,wall*2,depth,-.05,.05,'#422832');
    block(0,.15,.37,2.22,0,.002,shade);
    panel(0,-.29,wall*2+.16,depth+.08,height,royal?'#af865f':'#201d26');
    block(0,-1.85,wall*2,.07,0,height,ink);
    // Road case on lockable casters with reinforced corners, cable loops
    // and a short lighting desk at the stage end of the right aisle.
    const consoleX=edge+.14;
    block(consoleX,-.532,.194,.099,.022,.139,'#242832');
    for(const s of sides){
      for(const d of sides){
        const x=consoleX+s*.089,z=-.532+d*.042;
        oval(x,.011,z,.009,.011,.007,ink);
        block(x,z,.013,.014,.017,.155,'#85858a');
      }
      block(consoleX,-.532,.201,.106,.091+s*.068,.008,'#93989d');
      block(consoleX+s*.066,-.481,.024,.004,.094,.023,'#94989e');
      block(consoleX+s*.066,-.476,.016,.005,.103,.005,ink);
      bar([consoleX+s*.067,.14,-.48],[consoleX+s*.053,.081,-.477],.0025,ink);
      bar([consoleX+s*.053,.081,-.477],[consoleX+s*.023,.094,-.48],.0025,ink);
    }
    block(consoleX,-.532,.206,.11,.163,.018,'#202937');
    for(let i=-4;i<=4;i++){
      const x=consoleX+i*.018;
      block(x,-.538,.003,.052,.181,.001,'#0c1016');
      if(Math.abs(i)!==2)block(x,-.546+.012*Math.sin(5*i),.012,.009,.182,.008,'#929a9f');
      for(let j=0;j<2;j++)block(x,-.5+j*.012,.012,.008,.181,.004,j?bronze:'#337479',.18);
      for(let j=0;j<6;j++)block(x+.005,-.562+j*.009,.004,.001,.181,.001,cream);
    }
    block(0,rear,wall*2,.07,0,height,plaster);
    // Recessed exit doors with brass push bars and a lit lintel.
    block(0,1.209,.53,.06,0,.462,rail);
    block(0,1.181,.191,.014,.478,.052,'#18634c',.19);
    for(const s of sides){
      block(s*.12,1.166,.227,.03,0,.429,'#784031');
      block(s*.12,1.149,.169,.01,.256,.123,ink);
      block(s*.12,1.134,.197,.025,.18,.014,trim);
      block(s*wall,-.29,.072,depth,0,height,plaster);
      block(s*(wall-.051),.17,.039,2.16,0,.23,rail);
      block(s*.168,.15,.007,2.22,.002,.001,trim);
      for(let j=0;j<10;j++){
        const z=-.82+j*.205;
        block(s*(wall-.064),z,.035,.024,.185,height-.19,trim);
        if(j%2){
          block(s*(wall-.075),z,.045,.072,.297,.143,rail);
          block(s*(wall-.102),z,.014,.053,.31,.117,cream,.52);
        }
      }
      // Stepped banks, padded backs, seats, shared armrests and aisle lights.
      for(let j=0;j<rows;j++){
        const z=-.412+j*.18,h=.006*j;
        block(s*(edge+.182)/2,z,edge-.182,.18,0,.008+h,ink);
        block(s*.18,z,.008,.051,h+.004,.008,gold,.46);
        for(let i=0;i<cols;i++){
          const x=s*(.257+.151*i);
          block(x,z,.087,.066,h+.008,.064,rail);
          block(x,z-.012,.126,.112,h+.072,.028,velvet);
          block(x,z+.049,.132,.029,h+.069,.122,shade);
          block(x,z+.031,.119,.016,h+.102,.086,velvet);
          block(x,z+.048,.126,.037,h+.188,.012,velvet);
          block(x-s*.072,z,.014,.12,h+.096,.02,rail);
          block(x-s*.072,z+.02,.011,.054,h+.068,.032,rail);
        }
      }
      // Side galleries and rear cross galleries. The two tiers in the
      // national theatre leave open space between boxes and above the stalls.
      const tiers=royal?[.515,.937]:hall?[.689]:[.574];
      for(const y of tiers){
        const face=wall-(hall?.445:.389);
        block(s*(wall+face)/2,.162,wall-face,2.13,y,.046,rail);
        panel(s*(wall+face)/2,.162,wall-face,2.13,y-.001,plaster);
        for(let j=0;j<7;j++){
          const z=-.735+j*.298;
          const x=s*(face-.026*Math.cos((j-3)*.74));
          block(x,z,.084,.3,y,.16,royal?'#f3d09d':plaster);
          block(x-s*.044,z,.015,.278,y+.03,.102,shade);
          for(const h of [.014,.136])block(x-s*.052,z,.028,.3,y+h,.012,trim);
          block(x-s*.032,z,.058,.3,y+.158,.018,velvet);
          if(royal){
            oval(x-s*.062,y+.083,z,.011,.037,.052,gold);
            oval(x-s*.072,y+.083,z,.008,.022,.03,bronze);
            block(x,z-.14,.052,.022,y+.166,.254,cream);
          }
          for(const a of [-1,0,1])block(x+s*.161,z+a*.087,.036,.074,y+.074,.145,velvet);
        }
      }
    }
    for(const y of royal?[.515,.937]:hall?[.689]:[.574]){
      const w=2*wall-.68;
      block(0,1.107,w,.254,y,.041,rail);
      panel(0,1.107,w,.254,y-.001,plaster);
      block(0,.978,w,.051,y,.149,plaster);
      block(0,.949,w,.018,y+.018,.11,shade);
      for(const h of [.008,.133])block(0,.933,w,.022,y+h,.012,trim);
      for(let i=-6;i<=6;i++){
        block(i*w/14,.933,.018,.02,y+.029,.085,trim);
        block(i*w/14,1.099,.123,.033,y+.096,.12,velvet);
      }
    }
    // Stage apron and proscenium.
    block(0,-1.37,wall*2,.91,0,.132,rail);
    for(let i=-8;i<=8;i++)block(i*.148,-1.372,.147,.905,.132,.008,i%2?'#9b6749':'#8c563b');
    for(let i=-9;i<=9;i++)block(i*.111,-.909,.054,.018,.083,.012,cream,.35);
    const opening=hall?1.118:royal?.922:.861,top=hall?1.094:royal?.99:.853;
    block(0,-1.145,2*wall,.21,top,height-top,plaster);
    block(0,-1.026,opening*2+.19,.04,top,.033,trim);
    block(0,-1.083,opening*2,.061,top-.119,.118,shade);
    for(const s of sides){
      const x=s*(opening+wall)/2;
      block(x,-1.14,wall-opening,.243,.129,top-.129,plaster);
      if(royal){
        for(const offset of [.071,.208]){
          const a=s*(opening+offset);
          bar([a,.164,-1.013],[a,top,-1.013],.048,cream);
          for(const y of [.156,.218,top-.096,top-.04])
            block(a,-1.013,.126,.12,y,.035,gold);
        }
        // Three scallops of the crimson house valance.
        for(let j=0;j<3;j++){
          const a=s*(j+.5)*opening/3;
          oval(a,top-.095,-1.048,.173,.091,.044,gold);
          oval(a,top-.089,-1.035,.172,.089,.045,velvet);
        }
      }else{
        for(let j=0;j<7;j++){
          const a=s*(opening+.028+j*(wall-opening)/7);
          block(a,-1.003,.022,.063,.149,top-.15,j%2?trim:rail);
        }
        for(let j=0;j<5;j++){
          block(x,-.947,.149,.112,.385+j*.086,.079,ink);
          block(x,-.886,.112,.009,.416+j*.086,.014,'#433c42');
        }
      }
    }
    if(royal){
      oval(0,top+.128,-1.021,.151,.093,.028,gold);
      oval(0,top+.128,-1.001,.126,.075,.025,shade);
      for(let j=-3;j<=3;j++)bar([0,top+.072,-.972],[j*.021,top+.159-.002*j*j,-.971],.004,gold);
      // Suspended crystal chandelier within concentric gilt ceiling mouldings.
      for(let i=0;i<32;i++){
        const angle=i*Math.PI/16;
        const ring=(r,k,y)=>[Math.cos(k)*r,y,-.211+Math.sin(k)*r];
        for(const r of [.318,.521,.56])bar(ring(r,angle,height-.014),ring(r,angle+Math.PI/16,height-.014),.012,gold);
        if(i%2)continue;
        const p=ring(.19,angle,height-.286);
        bar([0,height-.32,-.211],p,.008,gold);
        bar([0,height-.107,-.211],p,.004,cream);
        oval(p[0],p[1]+.019,p[2],.013,.028,.013,cream,.72);
        oval(p[0],p[1]-.024,p[2],.009,.029,.009,cream,.27);
      }
      bar([0,height,-.211],[0,height-.372,-.211],.014,gold);
      oval(0,height-.35,-.211,.08,.063,.08,cream,.6);
    }else{
      // Hall 1's suspended angular acoustic reflectors and recessed downlights.
      for(let j=0;j<6;j++){
        const z=-.814+j*.324;
        for(let i=-3;i<=3;i++){
          const x=i*wall*.256,y=height-.072-.046*Math.abs(i);
          block(x,z,wall*.25,.289,y,.04,hall?'#744735':'#414051');
          panel(x,z,wall*.25,.289,y-.002,hall?'#ae7958':'#505566');
          panel(x,z-.104,.135,.022,y-.004,cream,.53);
        }
      }
    }
  }

  // A small mechanical theatre. Opening drapes reveal moving mountains,
  // a rising moon, a procession of stars and a flock crossing the horizon.
  function dynamic(type,room,block,panel,bar,oval){
    const hall=type==='ndk',royal=type==='theatre';
    const width=hall?1.118:royal?.922:.861,top=hall?1.094:royal?.99:.853;
    const t=room.order?Math.max(0,room.age-room.order.start):0;
    for(const sign of sides){
      const channel=fader(type,room,sign);
      block(channel.x,channel.z,.014,.01,.182,.01,cream);
      block(channel.x,channel.z,.015,.002,.192,.001,ink);
      for(let i=0;i<6;i++)block(channel.x+.009*sign,-.56+i*.009,.003,.006,.181,.002,
        i===5?'#ff814d':'#61d7bc',room.order&&i<6*channel.value?.62:.04);
    }
    const u=Math.min(1,t/2.6),open=u*u*(3-2*u);
    const colors=royal?['#641226','#aa253a','#d94144']:hall?
      ['#191c2e','#282940','#353549']:['#11444c','#1d6667','#37918c'];
    if(open>0&&hall){
      // A programmed wave travels through the suspended LED columns.
      // Bands change independently of frame rate. Alternate warm and cool
      // elements, with a second mirrored travelling pulse across the floor.
      const shades=['#1b4266','#25a7bd','#4be7c4','#ac59cb','#fe7186','#ffa141'];
      for(let j=-15;j<=15;j++){
        const x=j*.067,phase=t*2.7+.31*j;
        const h=.281+.13*Math.sin(phase)+.084*Math.sin(t*1.6-.61*j);
        const light=.5+.5*Math.cos(t*2.4-.31*Math.abs(j));
        const c=shades[Math.floor((j+15+t*2)/3)%6];
        block(x,-1.62,.052,.04,.173,.72,'#151326');
        block(x,-1.591,.04,.028,.173,h,c,.13*light);
        block(x,-1.595,.049,.025,.187+h,.013,cream,.21+.39*light);
        for(let i=0;i<3;i++)block(x,-1.59,.036,.03,.203+h+i*.044,.03,c,.07*light);
        block(x,-1.376,.039,.384,.141,.002,c,.075*light);
      }
    }else if(open>0){
      const phase=t*.42,day=.5+.5*Math.cos(phase);
      for(let i=0;i<9;i++){
        const c=['#ff995d','#f17258','#c04d67','#984872','#613f76','#43396a','#293460','#172b51','#121c45'][i];
        block(0,-1.782,2.38,.014,.14+i*.119,.12,c,day*.17);
      }
      oval(.436*Math.sin(.28*phase),.525+.15*Math.sin(.6*phase),-1.719,.137,.137,.023,'#ffecaa',.47);
      for(let i=0;i<22;i++){
        const x=(i*17%23-11)*.086,y=.516+Math.sin(i*18+phase)*.037+(i%5)*.084;
        const r=.004+.005*(1+Math.sin(phase*4+i));
        oval(x,y,-1.667,r,r,.006,cream,.5);
      }
      for(let j=0;j<3;j++){
        const z=-1.595+j*.112;
        for(let i=-3;i<=3;i++){
          const x=i*.413+.112*Math.sin(phase*.66+j*4);
          const h=.31-.082*j+.072*Math.sin(2*i+4*j);
          oval(x,.148,z,.331,h,.023,['#564060','#273953','#162439'][j]);
        }
      }
      for(let i=0;i<6;i++){
        const x=((.16*t+i*.133)%2.51)-1.255,y=.597+.048*Math.sin(i+phase);
        for(const s of sides)bar([x,y,-1.304],[x+s*.037,y+.024*Math.sin(4*t+i*.47),-1.304],.006,ink);
      }
    }
    const span=width*(1-.82*open);
    for(const s of sides){
      for(let i=0;i<24;i++){
        const x=s*(width-(i+.5)*span/24),z=-1.19+.016*Math.cos(i*2.094);
        block(x,z,span/23.5,.047,.142,top-.154,colors[i%3]);
        block(x,z+.024,span/23.5,.005,.158,.012,gold);
      }
      for(let i=0;i<5;i++){
        const x=s*(i+.54)*width/5,lit=.5+.5*Math.sin(1.7*t+.82*i);
        block(x,-1.093,.082,.075,top-.146,.049,ink);
        oval(x,top-.145,-1.047,.023,.019,.01,room.order?(i%2?'#ee8b63':'#73b1ed'):bronze,room.order ? .08+.44*lit : 0);
        if(room.order)oval(x+.042*Math.sin(t+i),.142,-1.026,.092,.002,.071,i%2?'#bc6b40':'#566695',lit*.21);
      }
    }
  }
  return Object.freeze({draw,dynamic,staff,clear,fader});
})();
