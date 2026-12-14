'use strict';
// A tasting belongs to this visit only. No turn resources or inventory change.
const ShopVisits=(()=>{
  const offers={
    bakery:[['Banitsa','Баница'],['Ayran','Айрян']],
    cafe:[['Espresso','Еспресо'],['Tea','Чай']],
    grocery:[['Apple','Ябълка'],['Pear','Круша']],
    kiosk:[['Local paper','Местен вестник']]
  };
  let current=null,last='';
  function stage(room){
    if(room.y>.35||Math.abs(room.x)>.4)return 'approach';
    if(!room.order)return 'choose';
    if(room.order.taken)return 'enjoy';
    return room.age-room.order.start<1.6?'wait':'take';
  }
  function update(room,game){
    const type=room?.entry.style,menu=offers[type];
    if(room?.venue){
      const key=LANG+!!room.order+Venues.close(room);
      if(current===room&&last===key)return;
      current=room;last=key;
      document.body.classList.add('in-shop');
      const bar=document.getElementById('shop-visit');
      bar.hidden=false;bar.replaceChildren();
      Venues.controls(room,bar);
      return;
    }
    if(!menu&&!current)return;
    const bar=document.getElementById('shop-visit');
    if(!menu){document.body.classList.remove('in-shop');bar.hidden=true;bar.replaceChildren();current=null;return;}
    if(current!==room){
      document.body.classList.add('in-shop');
      // Dispatch the roster in construction order (preserved by save/load).
      const n=game.buildings.filter(b=>b.type===type).indexOf(room.entry.b);
      room.workerSeed=((Math.max(n,0)*7+Object.keys(offers).indexOf(type)*5)%24+.5)/997;
      current=room;last='';
    }
    const state=stage(room),key=state+LANG;
    if(last===key)return;
    last=key;bar.hidden=false;bar.replaceChildren();
    const text=(en,bg)=>LANG==='bg'?bg:en;
    function button(label,act){
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.onclick=()=>{if(SofiaWalk.room===room&&stage(room)===state)act();};
      bar.append(b);
    }
    if(state==='approach')bar.textContent=text('Walk up to the counter','Приближете се до щанда');
    if(state==='choose'){
      if(type!=='kiosk')bar.append(text('Taste','Опитайте'));
      menu.forEach((labels,item)=>button(text(...labels),()=>room.order={item,start:room.age}));
    }
    if(state==='wait')bar.textContent=text('One moment…','Един момент…');
    if(state==='take')button(type==='kiosk'?text('Read','Прочетете'):text('Take','Вземете')+' · '+text(...menu[room.order.item]),()=>room.order.taken=true);
    if(state==='enjoy'){
      bar.append(type==='kiosk'?text('Sofia today · Residents ','София днес · Жители ')+Math.floor(game.pop):text('Enjoy!','Да ви е сладко!'));
      button(text('Back','Назад'),()=>room.order=null);
    }
  }
  return {update,stage};
})();
