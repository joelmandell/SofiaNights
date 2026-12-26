'use strict';
const ApartmentUI=(()=>{
  const el=id=>document.getElementById(id),text=(en,bg)=>LANG==='bg'?bg:en;
  const name=()=>text('My apartment','Моят апартамент');
  const dialog=el('home-pc'),pin=el('home-pin'),actions=el('home-actions');
  let last=-Infinity,home=null,screen=null,sound=null,signature='',prior=null,lastSecond='',day=null;
  function play(mode){
    if(mode===sound)return;
    sound=mode;ApartmentMusic.play(mode);
  }
  function close(){
    if(!screen)return false;
    screen.screen=false;screen=null;deskGame=null;dialog.close();SofiaWalk.suspend();
    play(SofiaWalk.room?.record||null);
    return true;
  }
  el('home-close').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  let production=false,deskGame=null;
  function showOrders(g,started=0,forecast=''){
    const rows=g.productionSchedule(),idle=rows.filter(q=>q.state==='idle');
    const start=el('desk-start'),list=el('desk-orders');
    const turn=n=>text('Turn ','Ход ')+n;
    const amount=(n,res)=>'+'+fmt(n)+' '+T(res);
    const totals=new Map();
    for(const row of idle){
      totals.set(row.resource,(totals.get(row.resource)||0)+row.amount);
      if(row.bonus)totals.set('coins',(totals.get('coins')||0)+row.bonus);
    }
    start.disabled=!idle.length;
    start.textContent=idle.length?text('Produce all','Произведи всичко')+' · '+idle.length:
      text('No idle producers','Няма свободни производители');
    el('desk-result').textContent=started?text('Started on turn ','Стартирани на ход ')+g.turn+' — '+forecast:
      idle.length?Array.from(totals,([res,n])=>amount(n,res)).join('  ·  '):
      rows.length&&!rows.some(q=>q.state==='done')?text('Production in progress.','Производството е в ход.'):
      rows.length?text('Collect finished goods to produce again.','Събери готовата продукция за нов цикъл.'):
      text('Build a bakery or workshop to get started.','Построй баничарница или работилница.');
    list.replaceChildren();
    for(const q of rows){
      const li=document.createElement('li'),title=document.createElement('strong');
      const output=document.createElement('b'),status=document.createElement('small');
      title.textContent=pick(BUILDINGS[q.type].name)+' · '+q.x+', '+q.y;
      output.textContent=amount(q.amount,q.resource)+(q.bonus?' / '+amount(q.bonus,'coins'):'');
      status.textContent=q.state==='done'?text('Ready to collect','Готово за събиране'):
        (q.state==='idle'?text('Start now → ready','При старт сега → готово'):text('Ready on','Готово на'))+' · '+turn(q.end);
      li.className=q.state;li.append(title,output,status);list.append(li);
    }
    dialog.querySelector('footer').textContent=text('Estimated at current levels. Advance turns to finish.','Прогноза при текущите нива. Премини към следващ ход за завършване.');
  }
  function selectApp(g,orders){
    production=orders;
    el('home-close').textContent=text('Leave desk ×','Стани от бюрото ×');
    el('desk-daily').textContent=text('Daily tasks','Дневни задачи');
    el('desk-production').textContent=text('Production','Производство');
    el('desk-daily').setAttribute('aria-pressed',String(!orders));
    el('desk-production').setAttribute('aria-pressed',String(orders));
    el('home-jobs').hidden=orders;el('desk-output').hidden=!orders;
    dialog.querySelector('h2').textContent=orders?text('City production','Градско производство'):text('Today in Sofia','Днес в София');
    lastSecond='';desktop(g,Date.now());
    if(orders)showOrders(g);
  }
  el('desk-daily').onclick=()=>{if(screen)selectApp(deskGame,false);};
  el('desk-production').onclick=()=>{if(screen)selectApp(deskGame,true);};
  el('desk-start').onclick=()=>{
    if(!screen||screen!==SofiaWalk.room||!production)return;
    const forecast=el('desk-result').textContent;
    showOrders(deskGame,deskGame.startAllProduction(),forecast);
  };
  function desktop(g,now){
    const d=Apartment.daily(g,now),[date,hour]=Apartment.time(now);
    if(lastSecond===hour&&date===day)return;
    lastSecond=hour;day=date;
    dialog.querySelector('time').textContent='SOFIA   /   '+date+'   '+hour;
    if(production)return;
    const jobs=el('home-jobs');
    jobs.replaceChildren();
    const tasks=[
      [text('Walk 100 m outside','Измини 100 м навън'),Math.floor(d.steps),100],
      [text('Visit a bakery','Посети пекарна'),+d.bakery,1],
      [text('Board a bus or tram','Качи се на автобус или трамвай'),+d.ride,1],
      [text('Play a vinyl record','Пусни грамофонна плоча'),+d.record,1]
    ];
    for(const [label,n,total] of tasks){
      const row=document.createElement('div'),count=document.createElement('b');
      count.textContent=n===total?'✓':n+' / '+total;row.className=n===total?'complete':'';
      row.append(label,count);jobs.append(row);
    }
    dialog.querySelector('footer').textContent=text('New tasks at midnight in Sofia','Нови задачи в полунощ в София')+'   ·   00:00 – 23:59:59';
  }
  function open(g,room){
    if(screen||room!==SofiaWalk.room||room.area!=='flat'||Math.hypot(room.x+.55,room.y+1.17)>.72)return;
    screen=room;room.screen=true;SofiaWalk.suspend();
    deskGame=g;selectApp(g,false);
    dialog.showModal();play('desk');
  }
  // Intersect a tap with the actual projected centre display, without
  // covering the walking canvas with a transparent drag target.
  document.addEventListener('click',e=>{
    if(e.target.id!=='gl3d'||screen||SofiaWalk.room?.area!=='flat')return;
    const points=[[-.70,.206],[-.40,.206],[-.40,.374],[-.70,.374]].map(([x,y])=>Sofia3D.project(x,y,-1.167));
    if(points.some(p=>!p))return;
    const sides=points.map((a,i)=>{
      const b=points[(i+1)%4];
      return (b.x-a.x)*(e.clientY-a.y)-(b.y-a.y)*(e.clientX-a.x);
    });
    if(sides.every(x=>x>=0)||sides.every(x=>x<=0))open(UI.g,SofiaWalk.room);
  },true);
  const route=(g,r)=>{
    const h=Apartment.home(g,r);
    if(!h){UI.toast(text('No accessible home yet','Все още няма достъпно жилище'),'info');return false;}
    return SofiaWalk.navigateTo({id:'player-home',name:name(),x:h.e.ax,y:h.e.ay});
  };
  pin.onclick=()=>{
    if(!home)return;
    if(!SofiaWalk.active){
      if(!Sofia3D.running)UI.open3D(true);
      Sofia3D.setTarget(home.e.ax,home.e.ay);
      UI.enterFirstPerson();
    }
    if(SofiaWalk.active)route(UI.g,UI.r);
  };
  function backLabel(r){
    return r.area==='flat'?text('Hallway','Коридор'):Apartment.landingAt(r)===0?
      text('Lobby','Фоайе'):text('Return to street','Към улицата');
  }
  function back(){
    const r=SofiaWalk.room;
    if(!r)return;
    close();play(null);
    if(r.area==='flat')SofiaWalk.changeRoom('stairs');
    else if(Apartment.landingAt(r)===0)SofiaWalk.changeRoom(null);
    else SofiaWalk.leaveRoom();
  }
  function controls(g,r){
    const floor=roomFloor(r),num=n=>text('Floor ','Етаж ')+(n+1);
    const desk=r?.area==='flat'&&Math.hypot(r.x+.55,r.y+1.17)<.72;
    const records=r?.area==='flat'&&Math.hypot(r.x-.83,r.y+1.12)<.73;
    const key=[LANG,r?.home,r?.area,floor,r?.floor,r?.y<-.31,desk,records,r?.record,!!screen].join('/');
    if(key===signature)return;
    el('walk-view').classList.toggle('at-home',!!r?.home);
    signature=key;actions.replaceChildren();actions.hidden=true;
    if(!r?.home||screen)return;
    function add(label,fn){
      const a=document.createElement(fn?'button':'span');a.textContent=label;
      if(fn)a.onclick=()=>{if(SofiaWalk.room===r){fn();UI.refreshFirstPerson();signature='';}};
      actions.append(a);actions.hidden=false;
    }
    if(!r.area){
      if(r.y<-.31)add('↗ '+text('Stairs','Стълби')+' · '+num(r.floor),()=>SofiaWalk.changeRoom('stairs'));
      else add('⌂  '+text('Walk to the stairs ahead','Върви до стълбите напред'));
    }else if(r.area==='stairs'){
      if(floor===r.floor)add('⌂ '+num(floor)+' · '+name(),()=>SofiaWalk.changeRoom('flat'));
      else add((floor>=0?num(floor)+'   ':'')+'⌂  '+num(r.floor));
    }else if(desk)add('▣  '+text('Open computer','Отвори компютъра'),()=>open(g,r));
    else if(records){
      for(const [mode,label] of [['jazz',text('Jazz','Джаз')],['guitar',text('Guitar','Китара')]])
        add(r.record===mode?'■ '+text('Stop','Спри'):'▶ '+label,()=>{
          r.record=r.record===mode?null:mode;play(r.record);
          if(r.record){Apartment.daily(g,Date.now()).record=true;g.save();}
        });
    }else add(text('← Desk     •     Vinyl →','← Бюро     •     Грамофон →'));
  }
  function roomFloor(r){return r?.area==='stairs'?Apartment.landingAt(r):null;}
  function update(g,r,now){
    const room=SofiaWalk.room,walk=SofiaWalk.active,ride=SofiaWalk.ride;
    if(screen&&room!==screen)close();
    if(room?.venue&&room.order&&Venues.performance(room.entry.style)){
      play(room.entry.style==='ndk'?'jazz':'guitar');
    }else if(!screen&&sound&&!room?.record)play(null);
    if(now-last>900||(home&&!g.buildings.includes(home.b))){
      home=Apartment.home(g,r);last=now;
    }
    if(room&&room.home===undefined){
      room.home=home?.b===room.entry.b;
      if(room.home){
        room.top=Math.max(1,home.floors-1);room.floor=Math.min(2,room.top);
      }
    }
    if(walk){
      const stamp=Date.now(),p=SofiaWalk.pose;
      if(Math.floor(stamp/1000)!==update.second||!g.homeDay){
        update.second=Math.floor(stamp/1000);Apartment.daily(g,stamp);
      }
      const d=g.homeDay;
      if(ride)d.ride=true;
      if(room?.entry.style==='bakery')d.bakery=true;
      if(!room&&!ride&&prior){
        const dist=Math.hypot(p.x-prior.x,p.y-prior.y);
        if(dist<=.161)d.steps=Math.min(100,d.steps+dist*WorldScale.metresPerTile);
      }
      prior=room||ride?null:p;
      if(screen)desktop(g,stamp);
    }else prior=null;
    controls(g,room);
    if(!home||room||ride||UI.buildType||UI.modals){pin.hidden=true;return;}
    const b=home.b,x=b.x+b.w/2,z=b.y+b.h/2,h=.44+home.floors*.29;
    const p=Sofia3D.running?Sofia3D.project(x,h,z):r.worldToScreen(x,z,h);
    pin.hidden=!p||p.x<12||p.x>innerWidth-12||p.y<45||p.y>innerHeight-35;
    if(!pin.hidden){
      pin.style.left=p.x+'px';pin.style.top=p.y+'px';
      pin.title=name();pin.setAttribute('aria-label',name());
    }
  }
  return {update,name,route,close,back,backLabel,busy:()=>!!screen};
})();
