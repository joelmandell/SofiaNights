'use strict';
// The world owns load, backup and save. This panel never imports, repairs
// or deletes storage. Only an explicit retry asks the world to save again.
const SaveStatus=(()=>{
  const text=(en,bg)=>LANG==='bg'?bg:en;
  const state=g=>g._saveProtected?'protected':g._pendingBackups?.length?'backup':g.lastSaveFailed?'failed':'';
  const label=mode=>mode==='protected'?text('Temporary city','Временен град'):
    mode==='backup'?text('Backup pending','Резервното копие чака'):text('Changes unsaved','Незаписани промени');
  function explanation(mode){
    if(mode==='protected')return text(
      'Your saved city could not be loaded. This city is temporary. Progress here will be lost when you leave. The game will not overwrite the original save. Check storage access and reopen the game with a compatible version.',
      'Запазеният град не се зареди. Този град е временен и при излизане ще загубите напредъка си в него. Играта няма да презапише оригиналния запис. Проверете достъпа до паметта и отворете играта със съвместима версия.');
    if(mode==='backup')return text(
      'Your city loaded, but the game could not make a local backup before updating the save. New progress is at risk until saving succeeds. Free some space without clearing game data, then retry.',
      'Градът се зареди, но играта не успя да създаде местно резервно копие преди обновяването на записа. Новият напредък може да се загуби. Освободете място, без да изтривате данните на играта, и опитайте отново.');
    return text(
      'The latest changes could not be saved. Check storage access and free space without clearing game data. Retry before leaving.',
      'Последните промени не се записаха. Проверете достъпа до паметта и освободете място, без да изтривате данните на играта. Опитайте отново преди излизане.');
  }
  function original(g){
    // Use the exact input from the pending migration, even when the
    // storage API has become inaccessible since the initial load.
    try{return g._pendingBackups?.[0]?.raw??localStorage.getItem(SAVE_KEY);}
    catch(e){return null;}
  }
  function refresh(g){
    const button=document.getElementById('save-status');
    const mode=state(g);
    if(button.hidden===!!mode)button.hidden=!mode;
    if(mode){
      const title='⚠ '+label(mode);
      if(button.textContent!==title)button.textContent=title;
    }
    const panel=document.getElementById('save-recovery');
    if(!panel||panel.dataset.mode===mode)return;
    panel.dataset.mode=mode;
    panel.querySelector('[data-summary]').textContent=mode?explanation(mode):T('saved');
    panel.querySelector('[data-retry]').hidden=!mode||mode==='protected';
    panel.closest('.modal').querySelector('h2').textContent=mode?label(mode):T('saved');
    panel.querySelector('[data-result]').textContent='';
  }
  function open(g){
    if(g.resetting||document.getElementById('save-recovery'))return;
    if(!state(g))return;
    if(Sofia3D.firstPerson){UI._walkManualInputs?.clear();SofiaWalk.suspend();}
    UI.modal({body:
      '<div id="save-recovery">'+
      '<p data-summary role="alert"></p>'+
      '<button class="act primary" type="button" data-retry>'+text('Retry saving','Повторен запис')+'</button>'+
      '<p data-result role="status"></p>'+
      '<details><summary>'+text('Get the original save','Вземете оригиналния запис')+'</summary>'+
      '<p>'+text('Keep this copy private. It contains the earlier save, without this session’s unsaved changes.',
        'Пазете копието в тайна. То съдържа предишния запис без незапазените промени от тази сесия.')+'</p>'+
      '<button type="button" class="act" data-read hidden>'+text('Read again','Прочетете отново')+'</button>'+
      '<button type="button" class="act" data-download hidden>'+text('Download a copy','Изтеглете копие')+'</button>'+
      '<button type="button" class="act" data-copy hidden>'+text('Copy save text','Копирайте текста на записа')+'</button>'+
      '<textarea readonly hidden spellcheck="false" dir="ltr" aria-label="'+text('Saved city data','Данни за запазения град')+'"></textarea>'+
      '<p data-note role="status"></p></details></div>',actions:[{label:T('close')}]});
    const panel=document.getElementById('save-recovery'),modal=panel.closest('.modal');
    modal.classList.add('save-dialog');
    modal.setAttribute('role','alertdialog');
    modal.setAttribute('aria-modal','true');
    modal.querySelector('h2').id='save-heading';
    modal.setAttribute('aria-labelledby','save-heading');
    const close=modal.querySelector('.m-close');
    close.setAttribute('aria-label',T('close'));
    modal.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();close.click();}
    });
    const retry=panel.querySelector('[data-retry]'),read=panel.querySelector('[data-read]');
    const download=panel.querySelector('[data-download]'),copy=panel.querySelector('[data-copy]');
    const field=panel.querySelector('textarea'),note=panel.querySelector('[data-note]');
    const canDownload=!window.AndroidHeading&&!window.AndroidSteps&&!/; wv\)/i.test(navigator.userAgent)&&
      'download' in document.createElement('a')&&typeof Blob==='function'&&typeof URL.createObjectURL==='function';
    let raw;
    function readOriginal(){
      raw=original(g);
      read.hidden=raw!=null;
      copy.hidden=raw==null;
      download.hidden=!canDownload||raw==null;
      note.textContent=raw==null?text('No readable save is available. Check storage access and try again.',
        'Няма достъпен запис. Проверете достъпа до паметта и опитайте отново.'):'';
    }
    read.onclick=readOriginal;
    readOriginal();
    retry.onclick=()=>{
      if(g._saveProtected||g.resetting)return;
      const saved=g.save();
      refresh(g);
      if(!saved)panel.querySelector('[data-result]').textContent=text('Still unable to save.','Записът отново не успя.');
    };
    download.onclick=()=>{
      try{
        const link=document.createElement('a');
        const url=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}));
        link.download='SofiaNights-original-'+Date.now()+'.json';
        link.href=url;
        try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
      }catch(e){note.textContent=text('Download unavailable. Use Copy save text.','Изтеглянето е недостъпно. Копирайте текста на записа.');}
    };
    copy.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(raw);
        note.textContent=text('Copied to your clipboard.','Текстът е копиран.');
      }catch(e){
        // Native WebViews and file:// pages can lack clipboard access.
        // Never interpret the recovery input as HTML, even for broken saves.
        field.value=raw;field.hidden=false;field.focus();field.select();
        note.textContent=text('Use your device’s Copy command on the selected text.',
          'Използвайте командата за копиране на устройството върху маркирания текст.');
      }
    };
    refresh(g);
    close.focus({preventScroll:true});
  }
  function init(g){
    document.getElementById('save-status').onclick=()=>open(g);
    refresh(g);
    if(state(g))open(g);
  }
  return {init,open,refresh};
})();
