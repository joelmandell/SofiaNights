'use strict';
// Indoor coordinates use the same local space as the entrance hall.
const Apartment=(()=>{
  const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  function time(now){return clock.format(now).replace(',','').split(' ');}
  function daily(g,now){
    const day=time(now)[0];
    if(g.homeDay?.day!==day)g.homeDay={day,steps:0,bakery:false,ride:false,record:false};
    return g.homeDay;
  }
  function restore(d){
    if(!d||typeof d.day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d.day))return null;
    return {day:d.day,steps:Number.isFinite(d.steps)?Math.min(100,Math.max(0,d.steps)):0,
      bakery:d.bakery===true,ride:d.ride===true,record:d.record===true};
  }
  function home(g,r){
    let best=null,rank=-1;
    for(const b of g.buildings){
      const floors=SofiaHomes.profile(b.type,b.variant)?.floors;
      if(!(floors>=2)||b.state==='build')continue;
      const score=floors>=4?4:floors;
      if(score<=rank)continue;
      const e=r.entranceOf(b);
      if(!e||!r.walkableDisc(e.ax,e.ay,WorldScale.walkingRadius)||!r.walkPropDisc(e.ax,e.ay,WorldScale.walkingRadius)||r.onTrack(e.ax,e.ay)||r.onCarriageway(e.ax,e.ay))continue;
      best={b,e,floors};rank=score;
      if(rank===4)break;
    }
    return best;
  }
  const rise=.48,run=1.2,landing=.56;
  function elevation(room){
    if(room.area!=='stairs')return 0;
    const u=Math.max(0,(.58-room.y)/(run+landing));
    return Math.min(room.top,Math.floor(u)+Math.min(1,(u%1)*(run+landing)/run))*rise;
  }
  function landingAt(room){
    const h=elevation(room)/rise;
    return Math.abs(h-Math.round(h))<.001?Math.round(h):-1;
  }
  function clear(room,x,z,r){
    if(room.area==='stairs')return Math.abs(x)<.31-r&&z<.99-r&&z>.58-room.top*(run+landing)+.11+r;
    return Math.abs(x)<1.4-r&&Math.abs(z)<1.35-r&&!ApartmentArt.obstacles.some(
      ([cx,cz,w,d])=>Math.abs(x-cx)<w/2+r&&Math.abs(z-cz)<d/2+r);
  }
  function stairs(room,block,panel,surface){
    const cream='#eee6d9',dark='#293238',oak='#ac7748';
    for(let i=0;i<=room.top;i++){
      const z=.58-i*(run+landing),h=i*rise;
      block(0,z+.28,.72,landing,h-.045,.045,'#c7bbb0');
      block(0,z+.28,.68,.007,h,.002,'#937f6e');
      panel(0,z+.26,.25,.07,h+.45,'#ffecd3',1.5);
      for(const s of [-1,1]){
        block(s*.34,z+.28,.04,landing,h-.05,.65,cream);
        block(s*.312,z+.28,.02,landing,h,.028,dark);
      }
      if(i){
        block(.31,z+.28,.024,.37,h,.383,dark);
        block(.292,z+.28,.018,.32,h,.36,oak);
        for(let j=0;j<8;j++)block(.281,z+.143+j*.04,.005,.004,h,.36,'#885638');
        block(.273,z+.38,.014,.055,h+.167,.009,'#e7bb76');
        block(.276,z+.28,.009,.121,h+.273,.056,i===room.floor?'#366c60':dark);
        for(let k=0;k<i;k++)block(.27,z+.28+(k-(i-1)/2)*.012,.006,.007,h+.288,.024,'#ffdb8d',.5);
      }
      panel(0,z+.28,.72,landing,h+.53,cream);
      if(i===room.top){
        block(0,z+.07,.72,.035,h,.59,cream);
        block(0,z+.1,.44,.017,h+.105,.26,dark);
        block(0,z+.11,.41,.01,h+.118,.234,'#96bbc5',.55);
        for(const x of [-.14,0,.14])block(x,z+.12,.01,.01,h+.11,.26,dark);
        break;
      }
      for(let j=0;j<16;j++){
        const y=h+rise*(j+1)/16,b=z-run*(j+.5)/16;
        block(0,b,.67,.075,y-.055,.055,j%2?'#bcb3a6':'#c3baae');
        block(0,b+.034,.65,.008,y,.002,dark);
        for(const s of [-1,1]){
          block(s*.34,b,.04,.076,y-.07,.68,cream);

          if(!(j%4))block(s*.31,b,.045,.009,y+.153,.014,dark);
        }

      }
      const slope=(x,y)=>[[x,y,z],[x,y+rise,z-run]];
      const [a,b]=slope(-.36,h+.53),[c,d]=slope(.36,h+.53);
      surface(a,b,d,c,[0,-1,-rise/run],cream);
      for(const s of [-1,1]){
        const edge=k=>slope(s*.294+.014*Math.cos(k*Math.PI/6),h+.194+.014*Math.sin(k*Math.PI/6));
        for(let k=0;k<12;k++){
          const [a,b]=edge(k),[c,d]=edge(k+1),t=(k+.5)*Math.PI/6;
          surface(a,b,d,c,[Math.cos(t),Math.sin(t),Math.sin(t)*rise/run],oak);
        }
      }
    }
    block(0,1.02,.7,.04,0,.56,cream);
  }
  function transition(room,area){
    if(!room.home)return null;
    if(area==='stairs'){
      if(!room.area&&room.y<-.31)return {x:0,y:.84,direction:0};
      if(room.area==='flat')return {x:0,y:.86-room.floor*(run+landing),direction:Math.PI};
    }
    if(room.area==='stairs'){
      if(area==='flat'&&landingAt(room)===room.floor)return {x:0,y:1.09,direction:0};
      if(!area&&landingAt(room)===0)return {x:.21,y:-.54,direction:Math.PI};
    }
    return null;
  }
  return {transition,home,time,daily,restore,clear,elevation,landingAt,stairs};
})();
