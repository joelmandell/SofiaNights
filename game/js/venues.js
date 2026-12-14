'use strict';
// Each visit lives only as long as the walking controller's room.
const Venues=(()=>{
  const halls=new Set(['theatre','theater','ndk']);
  const civic=new Set(['hospital','nationallibrary','library']);
  const has=t=>halls.has(t)||civic.has(t);
  const scene=t=>halls.has(t)?Auditorium:CivicInteriors;
  const roles={usher:1,technician:3,librarian:10,clinician:8};
  function roster(type){
    return scene(type).staff(type).map((person,i)=>({...person,
      seed:((roles[person.role]+(i||type==='theater'?7:0))%24+.5)/997}));
  }
  function clear(t,x,z,r){
    return scene(t).clear(t,x,z,r)&&scene(t).staff(t).every(p=>Math.hypot(x-p.x,z-p.z)>r+.082);
  }
  function close(room){
    return halls.has(room.entry.style)||Math.abs(room.x)<.26&&room.y<.33;
  }
  function controls(room,bar){
    const type=room.entry.style,hall=halls.has(type),clinic=type==='hospital';
    const text=(en,bg)=>LANG==='bg'?bg:en;
    const label=type==='ndk'?text('Hall 1 · Lighting demo','Зала 1 · Светлинно шоу'):
      hall?text('Watch rehearsal','Гледай репетиция'):clinic?text('Get visitor pass','Вземи пропуск'):text('Browse a book','Разгледай книга');
    const active=!!room.order;
    if(!active&&!close(room)){bar.textContent=text('Walk to reception','Отиди до гишето');return;}
    const b=document.createElement('button');b.type='button';
    b.textContent=!active?label:hall?text('End preview','Край на прегледа'):clinic?text('Return pass','Върни пропуска'):text('Return book','Върни книгата');
    b.onclick=()=>{
      if(SofiaWalk.room!==room||active!==!!room.order||(!active&&!close(room)))return;
      room.order=active?null:{start:room.age,item:0};
    };
    bar.append(b);
  }
  return {has,scene,roster,clear,close,controls,performance:t=>halls.has(t)};
})();
