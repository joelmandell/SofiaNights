'use strict';
/* ============================================================
   SofiaNights · interface
   ============================================================ */

/* Arrival times are estimates in both modes. Keep the source explicit and
   round calculations to five seconds to avoid false precision. */
function transitEtaRow(e) {
  const stopped=e.live&&e.stopped&&!e.stale&&!e.uncertain;
  const delayed=e.live&&e.noProgress&&!stopped&&!e.stale&&!e.uncertain;
  const valid = !stopped && !delayed && !e.uncertain && !e.stale && Number.isFinite(e.seconds) && e.seconds >= 0;
  const rounded = valid ? (e.seconds === 0 ? 0 : Math.ceil(e.seconds / 5) * 5) : null;
  const upper=valid&&e.live&&Number.isFinite(e.upperSeconds)&&e.upperSeconds>rounded?
    Math.ceil(e.upperSeconds/5)*5:rounded;
  const unit=upper>=60?60:1;
  const low=Math.ceil(rounded/unit),high=Math.ceil(upper/unit);
  const time=valid?(high>low?low+'–'+high:low)+(unit===60?' min':' s'):T('transit_eta_unavailable');
  const age=(e.live||e.stale)&&Number.isFinite(e.observedAt)?
    ' · '+T('transit_fix_age',{n:Math.max(0,Math.floor((Date.now()-e.observedAt)/1000))}):'';
  let wait='';
  if(e.seconds===null&&!e.live&&!e.stale&&!e.uncertain){
    const reason=new Map([
      ['signal','signal'],['signal-window','signal'],['junction','junction'],
      ['queue','queue'],['downstream','queue'],['live-traffic','queue'],['opposing-car','queue'],
      ['rail-queue','rail'],['rail-junction','rail'],['crossing','crossing'],
      ['pedestrian','crossing'],['road-crossing','crossing'],['tram','tram'],
      ['rail-crossing','tram'],['alighting','passengers']
    ]).get(e.waitReason);
    if(reason)wait=' · '+T('transit_wait_'+reason);
    if(reason==='rail'&&e.railSection){
      const key='diag_section_'+e.railSection,section=T(key);
      if(section!==key)wait+=' · '+section;
    }
  }
  const source = T(stopped ? 'transit_stopped_live' : delayed ? 'transit_no_progress' : e.uncertain ? 'transit_held' : e.stale ? 'transit_stale_estimate' : e.live ? 'transit_live_estimate' : wait ? 'transit_sim_wait' : 'transit_sim_estimate')+age+wait;
  const schedule=Number.isSafeInteger(e.scheduledVehicles)&&e.scheduledVehicles>=0?
    T('transit_schedule_count',{n:e.scheduledVehicles}):'';
  const about = valid ? T('transit_about', { time }) : time;
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const reported=e.live&&!e.stale&&!e.uncertain&&e.reportedStop?
    T('transit_reported_stop',{name:escape(e.reportedStop)}):null;
  const direction=!e.uncertain&&e.terminal?T('transit_terminal'):!e.uncertain&&e.nextStop?T('transit_onward',{name:escape(e.nextStop)}):reported||T('transit_unknown_direction');
  const line = `${T('trams_line')} ${escape(e.num)}`;
  return `<div class="tram-stop" role="group" aria-label="${line}, ${direction}, ${source}, ${about}${schedule?', '+schedule:''}"><span><strong>${line}</strong> · ${direction}<small>${source}</small>${schedule?'<small>'+schedule+'</small>':''}</span><b class="${valid ? 'eta-time' : ''}">${about}</b></div>`;
}

// Count only rows the nearby platform panel can actually display.
// A missing platform differs from a platform with no approaching service.
function arrivalCoverage(result){
  if(!result)return null;
  const rows=result.eta;
  const valid=rows.filter(e=>!(e.live&&(e.stopped||e.noProgress))&&!e.uncertain&&!e.stale&&Number.isFinite(e.seconds)&&e.seconds>=0);
  return {available:valid.length,live:valid.filter(e=>e.live).length,total:rows.length};
}

function trafficSummary(snapshot){
  if(!snapshot?.active)return '';
  return `<section class="traffic-summary" aria-label="${T('traffic_sim')}">`+
    `<b>${T('traffic_sim')}</b><div>${T('traffic_queue',snapshot)}</div>`+
    `<div>${T('traffic_wait',snapshot)}</div></section>`;
}

function trafficStreetSummary(rows){
  if(!rows?.length)return '';
  const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<div class="traffic-summary"><b>'+T('traffic_streets')+'</b>'+
    rows.map(row=>'<div>'+escape(row.street)+' · '+T('traffic_street_wait',row)+'</div>').join('')+'</div>';
}

function passengerVehicles(){
  const road=typeof Drivers==='undefined'?[]:Drivers.buses||[];
  const rail=typeof Trams==='undefined'?[]:Trams.passengerServices?.()||[];
  return rail.length?[...road,...rail]:road;
}

function transitStopDetails(mode,stop,peds,buses){
  const traffic=Drivers.trafficSnapshot({x:stop.x,y:stop.y,radius:4});
  let waiting=null;
  const services=mode==='tram'?(typeof Trams!=='undefined'&&Trams.passengerServices?.()):buses;
  if(Array.isArray(services)&&Array.isArray(peds)){
    const runs=new Set(services.filter(b=>b.kind===mode&&!b.finishing&&!b.retired).map(b=>b.r.id));
    waiting=peds.filter(p=>{
      const plan=p.transitPlan,at=plan?.boardStop;
      return p.transitLeg==='waiting'&&!p.gone&&!p.boarding&&!plan?.cancelled&&
        at?.x===stop.x&&at.y===stop.y&&runs.has(plan.runId);
    }).length;
  }
  return `<details class="stop-inspector"><summary>${T('transit_inspect')}</summary>`+
    `<div>${waiting===null?T('transit_queue_unknown'):T('transit_queue',{n:waiting})}</div>`+
    `<div>${T('transit_local',traffic)}</div></details>`;
}

const UI = {
  g: null, r: null, cat: 'home', buildType: null, moving: null, ghost: null,
  sheetB: null, lastHud: 0, tutorial: 0, modals: 0,

  init(g, r) {
    this.g = g; this.r = r;
    this.initMotionPreference();
    this.tutorial = g.tutorial;
    r.onTap = (x, y) => this.tap(x, y);
    r.onDoubleTap = (x, y) => {
      if (this.buildType) return;
      SFX.tap();
      this.r.zoomTo(this.r.z > 1.15 ? .85 : 1.85, x, y, 260);
    };
    this.buildHUD();
    this.renderCats();
    this.renderCards();
    this.bindStatic();
    this.refreshHUD();
    this.r.centerOn(48, 47.5);
    if (g.view3d) setTimeout(() => { if (!Sofia3D.running) this.open3D(true); }, 90);
    if (g._saveProtected || g._pendingBackups?.length) return;
    if (this.tutorial === 0) setTimeout(() => this.welcome(), 420);
    else if (g.districtIndex === 0) setTimeout(() => this.hint('tap_landmark'), 1200);
  },

  /* ---------------- HUD ---------------- */
  buildHUD() {
    const strip = $('#res-strip');
    strip.innerHTML = ['coins', 'mats', 'food', 'rose'].map(k =>
      `<button class="res ${k}" data-res="${k}">${icon(k)}<b id="res-${k}">0</b></button>`).join('');
    strip.addEventListener('click', e => {
      const b = e.target.closest('.res');
      if (!b) return;
      SFX.click();
      this.explainRes(b.dataset.res);
    });
    $('#btn-sound').innerHTML = I.sound;
    $('#btn-settings').innerHTML = I.settings;
    $('#btn-quests').innerHTML = I.quest + '<span class="badge" id="q-badge" style="display:none">1</span>';
    $('#btn-districts').innerHTML = I.map;
    $('#btn-codex').innerHTML = I.codex;
    $('#btn-collect').innerHTML = I.coins + '<span class="badge" id="c-badge">0</span>';
    $('#end-turn .et-ico').innerHTML = I.clock;
    $('#end-turn .et-label').textContent = T('end_turn');
    const wx = $('#weather-chip');
    if (wx) wx.addEventListener('click', () => { SFX.click(); this.openWeather(); });
    const tc = $('#tram-chip');
    if (tc) {
      tc.addEventListener('click', () => { SFX.click(); this.openTrams(); });
      // Only resolve nearby services while someone is inspecting the
      // control. Touch opens the full platform panel directly.
      const inspect=()=>{
        this.inspectTransit=tc.matches(':hover,:focus');
        this.transitHint=null;
        this.refreshLiveTrams();
      };
      for(const event of ['focus','blur','pointerenter','pointerleave'])
        tc.addEventListener(event,inspect);
    }
    $('#btn-zoom-in').textContent = '+';
    $('#btn-zoom-out').textContent = '−';
    $('#btn-center').innerHTML = I.target;
    $('#city-chip').innerHTML = `<div class="row"><span class="dot"></span><span id="chip-text">СОФИЯ · SREDETS</span></div>
      <div class="city-stats"><span id="chip-pop">${I.pop}0</span><span id="chip-happy">${I.happy}0%</span></div>`;
    $('#city-chip').setAttribute('role', 'button');
    $('#city-chip').setAttribute('tabindex', '0');
    $('#city-chip').setAttribute('aria-haspopup', 'dialog');
    $('#city-chip').setAttribute('aria-label', T('citizen_activity_open'));
    $('#city-chip').title = T('citizen_activity_open');
  },

  refreshWeatherChip() {
    const chip = $('#weather-chip');
    if (!chip) return;
    const w = this.g.followSofiaWeather===false?null:this.g.liveWeather;
    const kind = this.g.weather;
    const live = !!(w && this.g.liveFresh());
    chip.classList.toggle('live', live);
    chip.classList.toggle('offline', !live);
    chip.innerHTML =
      `<span class="wx-ico">${I[SofiaWeather.iconName(kind)] || I.sun}</span>` +
      `<b class="wx-temp">${w ? w.temp + '°' : '--°'}</b>` +
      `<span class="wx-kind">${SofiaWeather.label(kind)}</span>` +
      (w && !live ? `<span class="wx-stale">${T('wx_last_known')}</span>` : '');
    chip.setAttribute('aria-label', SofiaWeather.label(kind) + ' ' + (w ? w.temp + '°' + (!live ? ' · ' + T('wx_last_known') : '') : ''));
  },

  /* the tram chip: how many trams are on the board, and whether they are the
     real ones */
  refreshLiveTrams() {
    const panel=this?.transitPanel;
    if(panel){
      if(!panel.root.isConnected)this.transitPanel=null;
      else if(Date.now()>=panel.due)panel.refresh();
    }
    const chip = $('#tram-chip');
    if (!chip) return;
    const st = SofiaLive.status();
    const live=st.source==='live'||st.source==='mixed',stale=st.source==='stale';
    chip.hidden = false;
    chip.classList.toggle('live', live);
    chip.classList.toggle('offline', !live);
    const {trams,road,trolley}=st.shown??{
      trams:Trams.list().length,road:Drivers.visibleBuses.length,
      trolley:Drivers.visibleBuses.filter(v=>v.kind==='trolleybus').length
    };
    const count=trams+road;
    const label=st.official?T(st.reported?'transit_official':'transit_official_unavailable'):
      !count?T('transit_empty'):live?(st.source==='mixed'?T('transit_mixed'):T('trams_live')):st.held?T('transit_held'):stale?T('trams_stale'):T('trams_sim');
    const modes=T('transit_fleet',{trams,buses:road-trolley,trolley});
    const ageAt=st.official?st.reported?.at:st.feedAt;
    const age=(live||stale||st.held)&&ageAt?
      ', '+T('transit_age',{n:Math.max(0,Math.floor((Date.now()-ageAt)/1000))}):'';
    const reportedCount=st.official?(st.reported?.total??'—'):count;
    const html=`<span class="wx-ico">${I.tram}</span><b class="wx-temp">${reportedCount}</b><span class="wx-kind">${label}</span>`;
    if(chip.innerHTML!==html)chip.innerHTML=html;
    const nearby=this?.inspectTransit&&count?this.nearbyTransitHint(st.source):'';
    const officialNote=st.official?T('transit_admitted',{n:st.official.admitted})+' · '+T('transit_central_display',{n:count}):modes;
    chip.title=officialNote+age+(nearby?'\n'+nearby:'');
    chip.setAttribute('aria-label',label+' '+reportedCount+', '+chip.title+(st.held?', '+T('transit_held_note',{n:st.held}):''));
  },

  nearbyTransitHint(source) {
    const focus=Sofia3D.walkPose||(Sofia3D.running?{x:Sofia3D.cam.tx,y:Sofia3D.cam.tz}:
      this.r.screenToWorld(this.r.w/2,this.r.h/2));
    const key=[LANG,source,Math.floor(focus.x*4),Math.floor(focus.y*4)].join('|');
    const now=Date.now();
    if(this.transitHint?.key===key&&now<this.transitHint.due)return this.transitHint.text;
    const rows=[];
    for(const mode of ['tram','bus','trolleybus']){
      const result=mode==='tram'?Trams.nextAt(focus.x,focus.y,60):Drivers.roadArrivals(focus.x,focus.y,mode);
      if(!result?.eta.length)continue;
      // Use the panel's own source, direction, age and uncertainty labels.
      const template=document.createElement('template');
      template.innerHTML=transitEtaRow(result.eta[0]);
      const label=template.content.firstElementChild.getAttribute('aria-label');
      rows.push(T('transit_'+mode)+' · '+result.stop.n+' · '+label);
    }
    const text=rows.join('\n');
    this.transitHint={key,due:now+1000,text};
    return text;
  },

  // An optional observation guide. Its snapshot uses the same journeys as
  // the roster, plus actual shop customers (including ambient visitors).
  residentGuideSpots(trips) {
    const active=new Set(this.g.buildings.filter(b=>b.state!=='build'));
    const tripSpot=(activity,field)=>{
      const current=trips.find(({p,state,target})=>p.routineActivity===activity&&
        active.has(target)&&p.dest===target&&!p.transitPlan?.cancelled&&
        !['inside','paused','queue'].includes(state)&&
        (activity==='home'?Citizens.activityProfile(target)==='home':
          ['study','work','service','culture','food'].includes(Citizens.activityProfile(target))));
      if(current)return {building:current.target,description:
        T('resident_guide_trip',{id:current.p.citizenSlot+1,state:T('resident_'+current.state)})};
      const address=trips.find(({ties})=>active.has(ties[field]));
      return address?{building:address.ties[field],description:T('resident_guide_usual',{id:address.p.citizenSlot+1})}:null;
    };
    const pedestrians=new Set(this.r.peds);
    let shop=null,longest=-1;
    for(const b of active){
      if(b.type!=='cafe'&&b.type!=='bakery')continue;
      const n=(b.queue||[]).filter(p=>pedestrians.has(p)&&!p.gone&&!p.inTransit&&
        p.state==='queue'&&p.dest===b).length;
      if(n>longest){shop=b;longest=n;}
    }
    return [
      tripSpot('work','primary'),
      shop&&{building:shop,description:T('resident_guide_queue',{n:longest})},
      tripSpot('home','home')
    ];
  },

  openCitizenActivity() {
    const buses=passengerVehicles();
    const services=new Map(buses.map(b=>[b.id,b]));
    const agents=Citizens.representatives(this.r?.peds||[],buses);
    const snapshot=agents.map(p=>({p,...Citizens.journey(this.g,p,services),
      ties:Citizens.relationships(this.g,p.citizenSlot)||{}}));
    const rows=snapshot.map(({p,state,target,line,stops,ties})=>{
      const route=line?' · '+T('resident_line',{line,stops}):'';
      const destination=target&&BUILDINGS[target.type];
      const name=destination?pick(destination.name):'';
      const role=T('resident_role_'+Citizens.role(p.citizenSlot));
      const address=(key,b)=>b?`<small>${T(key)} · ${pick(BUILDINGS[b.type].name)}${Number.isSafeInteger(b.id)?' #'+b.id:''}</small>`:'';
      return `<li><b>#${p.citizenSlot+1}</b> · ${role} · ${T('resident_'+state)}${route}${name?' · '+name:''}`+
        address('resident_home',ties.home)+address(ties.role==='student'?'resident_school':'resident_workplace',ties.primary)+'</li>';
    }).join('');
    const trips=rows?`<details class="resident-trips"><summary>${T('resident_trips')}</summary><ul>${rows}</ul></details>`:'';
    const spots=this.residentGuideSpots(snapshot);
    const guide=`<details class="stop-inspector resident-guide">
      <summary>${T('resident_guide_title')}</summary>
      <div class="m-sub">${T(Sofia3D.firstPerson?'resident_guide_overview':'resident_guide_help')}</div>
      ${['commute','bakery','return'].map((step,i)=>{
        const spot=spots[i],b=spot?.building;
        const name=b?pick(BUILDINGS[b.type].name)+' #'+b.id:'';
        const control=!b||Sofia3D.firstPerson?'':`<button type="button" class="traffic-toggle" data-observe="${i}">${T('resident_guide_show',{name})}</button>`;
        return `<div class="stat"><strong>${i+1} · ${T('resident_guide_'+step)}</strong>
          <div>${T('resident_guide_'+step+'_tip')}</div>
          <div class="m-sub">${spot?spot.description+(control?'':' · '+name):T('resident_guide_none')}</div>${control}</div>`;
      }).join('')}
      <div role="status"></div>
    </details>`;
    const activityLabels = { home: 'citizen_activity_home', work: 'citizen_activity_work', errand: 'citizen_activity_errand', leisure: 'citizen_activity_leisure' };
    const counts = { home: 0, work: 0, errand: 0, leisure: 0, other: 0 };
    for (const p of agents) {
      const period = typeof Citizens !== 'undefined' ? Citizens.period(this.g.t, p.citizenSlot) : null;
      const key = activityLabels[p.routineActivity] ? p.routineActivity : period?.activity;
      if (key && Object.prototype.hasOwnProperty.call(counts, key)) counts[key]++;
      else counts.other++;
    }
    const detail = Object.entries(activityLabels).map(([key, label]) =>
      `<div class="stat"><div class="k">${T(label)}</div><div class="v">${counts[key]}</div></div>`).join('');
    const population=typeof Citizens!=='undefined'?Citizens.populationActivity(this.g.pop,this.g.t):null;
    const aggregate=population?Object.entries(activityLabels).map(([key,label])=>
      `<div class="stat"><div class="k">${T(label)}</div><div class="v">${population.counts[key]}</div></div>`).join(''):'';
    const body = `<div class="m-sub">${T('citizen_activity_representatives')}</div>` +
      `<div class="m-sub">${T('citizen_activity_scope', { n: agents.length, population: Math.floor(this.g.pop) })}</div>` +
      `<div class="stat-grid">${detail}<div class="stat"><div class="k">${T('citizen_activity_other')}</div><div class="v">${counts.other}</div></div></div>`+
      (population?`<div class="m-sub">${T('citizen_attendance',Citizens.attendance(this.g,agents))}</div>${trips}${guide}
        <div class="m-sub" style="margin-top:14px">${T('citizen_activity_population')}</div>`+
        `<div class="m-sub">${T('citizen_activity_population_scope',{sample:population.sampleSize,population:population.population,active:agents.length})}</div>`+
        `<div class="stat-grid">${aggregate}</div>`:'');
    const restoreFocus=()=>$('#city-chip')?.focus({preventScroll:true});
    const close=this.modal({title:T('citizen_activity_title'),body,onClose:restoreFocus,
      actions:[{label:T('close'),cls:'primary',onClick:restoreFocus}]});
    const dialog=document.querySelector('#modal-root .modal-back:last-child .modal');
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-label',T('citizen_activity_title'));
    const exit=dialog.querySelector('.m-close');
    exit.setAttribute('aria-label',T('close'));
    exit.focus({preventScroll:true});
    dialog.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();close();restoreFocus();}
    });
    dialog.querySelector('.resident-guide')?.addEventListener('click',e=>{
      const button=e.target.closest('[data-observe]');
      if(!button)return;
      const b=spots[+button.dataset.observe]?.building;
      if(!b||b.state==='build'||!this.g.buildings.includes(b)||Sofia3D.firstPerson){
        dialog.querySelector('.resident-guide [role=status]').textContent=T('resident_guide_unavailable');
        return;
      }
      const door=this.r.doorOf(b);
      close();
      restoreFocus();
      if(Sofia3D.running){
        Sofia3D.setTarget(door.x,door.y);
        if(Sofia3D.cam.dist>14)Sofia3D.zoom(14/Sofia3D.cam.dist);
      }else this.r.centerOn(door.x,door.y);
      this.toast(pick(BUILDINGS[b.type].name)+' #'+b.id,'info','walk');
    });
  },

  refreshTrafficOverlay() {
    const layer=$('#traffic-overlay');
    if(!layer)return;
    layer.hidden=!this.showTraffic||Sofia3D.firstPerson;
    if(layer.hidden){this.queuePins=null;return;}
    const points=Drivers.queueLocations();
    this.queuePins=points.map((point,i)=>{
      let pin=layer.children[i];
      if(!pin){
        pin=el('span','queue-pin');
        pin.textContent='Ⅱ';
        layer.appendChild(pin);
      }
      return {point,pin};
    });
    while(layer.children.length>points.length)layer.lastElementChild.remove();
    this.positionTrafficOverlay();
  },
  positionTrafficOverlay() {
    if(!this.showTraffic||Sofia3D.firstPerson||!this.queuePins?.length)return;
    for(const {point:p,pin} of this.queuePins){
      const s=Sofia3D.running?Sofia3D.project(p.x,p.height+.04,p.y):this.r.worldToScreen(p.x,p.y,p.height*64);
      pin.hidden=!s||s.x<0||s.y<0||s.x>innerWidth||s.y>innerHeight;
      if(!pin.hidden)pin.style.transform=`translate(${Math.round(s.x)-9}px,${Math.round(s.y)-9}px)`;
    }
  },

  openTrams() {
    const lines = Trams.routes.map(r => {
      const stops = r.stops.length;
      return `<div class="tram-line"><span class="tram-no">${r.num}</span>` +
        `<span class="tram-name"><b>${r.name}</b>${stops} ${T('trams_stops')}</span></div>`;
    }).join('');
    const snapshot=()=>{
      const st = SofiaLive.status();
      const live=st.source==='live'||st.source==='mixed',stale=st.source==='stale';
      const focus=Sofia3D.walkPose||(Sofia3D.running?{x:Sofia3D.cam.tx,y:Sofia3D.cam.tz}:
        this.r.screenToWorld(this.r.w/2,this.r.h/2));
      const {trams,road,trolley}=st.shown??{
        trams:Trams.list().length,road:Drivers.visibleBuses.length,
        trolley:Drivers.visibleBuses.filter(v=>v.kind==='trolleybus').length
      };
      const empty=!trams&&!road;
      const totals=empty?'':`<div class="m-sub">${T('transit_fleet',{trams,buses:road-trolley,trolley})}</div>`;
      const here=empty?null:Trams.nextAt(focus.x,focus.y,60);
      const eta = here ? here.eta.map(transitEtaRow).join('') : '';
      const stopName=name=>String(name).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const platform=(mode,result,rows)=>result?
        `<section class="transit-platform"><h3>${T('transit_'+mode)} · ${stopName(result.stop.n)}</h3>${rows||T('transit_no_arrivals')}${transitStopDetails(mode,result.stop,this.r.peds,Drivers.buses)}</section>`:'';
      const arrivals=empty?'':platform('tram',here,eta)+['bus','trolleybus'].map(kind=>{
        const result=Drivers.roadArrivals(focus.x,focus.y,kind);
        return platform(kind,result,result?.eta.map(transitEtaRow).join(''));
      }).join('');
      const ageAt=st.official?st.reported?.at:st.feedAt;
      const feedAge=ageAt?T('transit_age',{n:Math.max(0,Math.floor((Date.now()-ageAt)/1000))}):T('transit_unknown_age');
      const head=(empty?`<div class="wx-status">${T('transit_empty_note')}</div>`:live?`<div class="wx-status good">${T('transit_counts',{trams:st.trams,buses:st.buses,trolley:st.trolleybuses})}</div><div class="m-sub">${feedAge}</div>${st.source==='mixed'?'<div class="m-sub">'+T('transit_mixed_note')+'</div>':''}`:stale?`<div class="wx-status">${T('trams_stale_note')}</div><div class="m-sub">${feedAge}</div>`:st.held?'':`<div class="wx-status">${T('trams_sim_note')}</div>`)+
        (st.held?`<div class="m-sub">${T('transit_held_note',{n:st.held})}</div>`:'')+
        (st.missingTimes?`<div class="m-sub">${T('transit_missing_times',{n:st.missingTimes})}</div>`:'');
      const official=st.official?(
        '<div class="wx-status">'+T(st.reported?'transit_official':'transit_official_unavailable')+'</div>'+
        (st.reported?'<div class="m-sub">'+T('transit_reported_city',{trams:st.reported.city.tram,buses:st.reported.city.bus,trolley:st.reported.city.trolleybus})+
          ' · '+feedAge+'</div><div class="m-sub">'+T('transit_admitted',{n:st.official.admitted})+' · '+T('transit_unadmitted',{n:st.official.unadmitted})+'</div>':'')+
        (st.official.draining?'<div class="m-sub">'+T('transit_draining',{n:st.official.draining})+'</div>':'')+
        '<div class="m-sub">'+T('transit_central_display',{n:trams+road})+'</div>'):'';
      return {attrib:st.attrib,head:(st.official?official:head+totals)+trafficSummary(Drivers.trafficSnapshot())+trafficStreetSummary(Drivers.streetQueues?.()),arrivals};
    };
    const initial=snapshot();
    const toggle=Sofia3D.firstPerson?'':`<button class="traffic-toggle" aria-pressed="${!!this.showTraffic}">${T(this.showTraffic?'traffic_hide':'traffic_show')}</button>`;
    const closeTransit=this.modal({
      title: T('trams_title'),
      sub: T('trams_sub'),
      body: `<button class="act primary city-open">${T("city_map")} ↗</button>` +
        `<div class="transit-status">${initial.head}</div>` +
        `<button class="traffic-toggle transit-policy" aria-pressed="${SofiaLive.officialOnly()}">${T(SofiaLive.officialOnly()?'transit_choose_offline':'transit_choose_official')}</button>` + toggle +
        `<div class="transit-arrivals">${initial.arrivals}</div>` +
        `<div style="margin-top:8px">${lines}</div>` +
        `<div class="tram-attr">${initial.attrib}</div>`,
      actions: [
        { label: T('trams_refresh'), icon: 'arrow', keepOpen:true, onClick: () => { SofiaLive.poll(true); this.transitPanel?.refresh(); } },
        { label: T('close'), cls: 'primary' }
      ]
    });
    // Use the existing HUD cadence. Keep the controls and expanded stop
    // inspectors in place while estimates, feed age and fleet counts change.
    const root=document.querySelector('#modal-root .modal-back:last-child .transit-arrivals');
    if(root){
      const status=root.parentElement.querySelector('.transit-status');
      let last=initial;
      this.transitPanel={root,due:Date.now()+1000,refresh(){
        this.due=Date.now()+1000;
        const current=snapshot();
        if(current.head!==last.head)status.innerHTML=current.head;
        if(current.arrivals!==last.arrivals){
          const fragment=document.createElement('template');
          fragment.innerHTML=current.arrivals;
          // Update text in place so a one-second age change cannot detach
          // a pressed summary, reset selection or interrupt scrolling.
          const sections=Array.from(fragment.content.children);
          const title=section=>section.querySelector('h3').textContent;
          const sameStops=sections.length===root.children.length&&sections.every((section,i)=>
            title(section)===title(root.children[i]));
          if(!sameStops)root.replaceChildren(fragment.content);
          else sections.forEach((section,i)=>{
            const old=root.children[i],details=old.querySelector('details');
            const fresh=section.querySelector('details');
            const rows=Array.from(section.childNodes).slice(1,-1);
            const prior=Array.from(old.childNodes).slice(1,-1);
            rows.forEach((row,j)=>{
              const target=prior[j];
              if(!target)old.insertBefore(row,details);
              else if(target.nodeType!==row.nodeType)target.replaceWith(row);
              else if(row.nodeType===3)target.data=row.data;
              else if(!target.isEqualNode(row)){
                target.setAttribute('aria-label',row.getAttribute('aria-label'));
                target.replaceChildren(...row.childNodes);
              }
            });
            prior.slice(rows.length).forEach(row=>row.remove());
            for(let j=1;j<fresh.children.length;j++){
              const value=fresh.children[j].textContent;
              if(details.children[j].textContent!==value)details.children[j].textContent=value;
            }
          });
        }
        last=current;
      }};
    }
    const city=document.querySelector("#modal-root .modal-back:last-child .city-open");
    if(city)city.onclick=()=>CityMap.open(this,closeTransit);
    const policy=document.querySelector('#modal-root .modal-back:last-child .transit-policy');
    if(policy)policy.onclick=()=>{
      SofiaLive.chooseFleetPolicy(SofiaLive.officialOnly()?'offline':'official');
      policy.setAttribute('aria-pressed',String(SofiaLive.officialOnly()));
      policy.textContent=T(SofiaLive.officialOnly()?'transit_choose_offline':'transit_choose_official');
      this.transitPanel?.refresh();
    };
    const button=document.querySelector('#modal-root .modal-back:last-child .traffic-toggle:not(.transit-policy)');
    if(button)button.onclick=()=>{
      this.showTraffic=!this.showTraffic;
      this.refreshTrafficOverlay();
      button.setAttribute('aria-pressed',String(this.showTraffic));
      button.textContent=T(this.showTraffic?'traffic_hide':'traffic_show');
    };
  },

  openWeather() {
    const w = this.g.followSofiaWeather===false?null:this.g.liveWeather;
    const kind = this.g.weather;
    const live = !!(w && this.g.liveFresh());
    const follow=this.g.followSofiaWeather!==false;
    const clock=ms=>new Date(ms).toISOString().slice(0,16).replace('T',' ')+' UTC';
    const local=w?.timezone==='Europe/Sofia'&&[7200,10800].includes(w.utcOffsetSeconds)
      ? ' · Europe/Sofia '+new Date(w.at+w.utcOffsetSeconds*1000).toISOString().slice(0,16).replace('T',' '):'';
    const received=w&&Number.isSafeInteger(w.receivedAt)&&w.receivedAt>=w.at&&w.receivedAt<=Date.now();
    const rows=`
      <div class="wx-big">
        <span class="wx-big-ico">${I[SofiaWeather.iconName(kind)] || I.sun}</span>
        ${live?`<span class="wx-big-temp">${w.temp}°C</span>`:''}
      </div>
      <div class="wx-cond">${SofiaWeather.label(kind)}</div>
      <div class="m-sub">${T(live?'wx_live':'wx_simulated')}</div>
      ${w?`
      ${!live ? `<div class="wx-status">${T('wx_last_known')} · ${SofiaWeather.label(w.kind)} · ${w.temp}°C</div>` : ''}
      <div class="wx-grid">
        <div><span>${T('wx_feels')}</span><b>${w.feels}°C</b></div>
        <div><span>${T('wx_wind')}</span><b>${w.wind} km/h</b></div>
        <div><span>${T('wx_observed')}</span><b>${SofiaWeather.ageText(w)}</b></div>
      </div>
      ${Number.isFinite(w.snowDepthM)?`<div class="wx-status">${T('wx_depth')} · ${Number((w.snowDepthM*100).toFixed(1))} cm</div>`:''}
      <div class="wx-status">${T('wx_source')} · ${clock(w.at)}${local}</div>
      ${received?`<div class="wx-status">${T('wx_received')} · ${clock(w.receivedAt)}</div>`:''}`:
      follow?`<div class="m-sub">${T('wx_offline_short')}</div>`:''}
      ${follow&&(SofiaWeather.error||SofiaWeather.busy)?`<div class="wx-status bad">${T(SofiaWeather.busy?'wx_loading':'wx_err')}</div>`:''}
      ${Number.isFinite(this.g.environment?.snow)&&Number.isFinite(this.g.environment?.wet)?
        `<div class="wx-status">${T('wx_surface')} · ${T('wx_cover')} ${Math.round(this.g.environment.snow*100)}% · ${T('wx_wet')} ${Math.round(this.g.environment.wet*100)}%</div>`:''}
      <label class="wx-follow"><input type="checkbox" ${follow?'checked':''}> ${T('wx_follow')}</label>`;
    const close=this.modal({
      title:T('wx_title'),body:rows,
      actions:[
        ...(follow?[{label:T('wx_refresh'),icon:'arrow',onClick:()=>SofiaWeather.refresh(true)}]:[]),
        {label:T('close'),cls:'primary'}
      ]
    });
    const checkbox=document.querySelector('#modal-root .modal-back:last-child .wx-follow input');
    checkbox.onchange=()=>{
      SofiaWeather.setFollowing(checkbox.checked);
      close();this.openWeather();
    };
  },

  refreshHUD() {
    const g = this.g;
    this.refreshWeatherChip();
    this.refreshTrafficOverlay();
    this.refreshWalk();
    const set = (id, v) => { const n = document.getElementById('res-' + id); if (n && n.textContent !== v) n.textContent = v; };
    set('coins', fmt(g.res.coins));
    set('mats', fmt(g.res.mats));
    const matsEl=document.getElementById('res-mats');
    if(matsEl){const left=Math.max(0,(g.materialGiftAt+600000-Date.now())/1000),time=Math.floor(left/60)+':'+String(Math.floor(left%60)).padStart(2,'0');matsEl.title=T('material_gift_info',{time});}
    set('food', fmt(g.res.food));
    set('rose', fmt(g.res.rose));
    const cp = document.getElementById('chip-pop');
    if (cp) cp.innerHTML = I.pop + Math.floor(g.pop) + '/' + fmt(g.capacity());
    const ch = document.getElementById('chip-happy');
    if (ch) ch.innerHTML = I.happy + Math.round(g.happiness) + '%';
    const chip = document.getElementById('chip-text');
    if (chip) chip.textContent = 'СОФИЯ · ' + pick(DISTRICTS[g.districtIndex].name).toUpperCase();
    const et = document.querySelector('#end-turn .et-turn');
    if (et) et.textContent = T('turn') + ' ' + g.turn;
    let ready = 0;
    for (const b of g.buildings) {
      const d = BUILDINGS[b.type];
      if (!d) continue;
      if (d.cat === 'home' && b.taxAcc >= 1) ready++;
      else if (d.prod && b.state === 'done') ready++;
    }
    const etBadge = document.getElementById('et-badge');
    if (etBadge) {
      etBadge.textContent = ready;
      etBadge.classList.toggle('on', ready > 0);
      const btn = document.getElementById('end-turn');
      if (btn) btn.classList.toggle('ready', ready > 0);
    }
    const rc = document.getElementById('rival-chip');
    if (rc && g.rival) {
      const mine = g.prestige(), theirs = Math.round(g.rival.prestige);
      const sc = rc.querySelector('.rc-score');
      if (sc) sc.textContent = fmt(theirs);
      rc.classList.toggle('lead', mine > theirs);
    }
    const lvl = document.querySelector('.lvl-num');
    if (lvl) lvl.textContent = g.level;
    const xp = g.xpProgress();
    const arc = document.getElementById('xp-arc');
    if (arc) {
      const p = clamp(xp.cur / xp.need, 0, 1);
      arc.style.strokeDashoffset = String(100 - p * 100);
    }
    const q = g.currentQuest();
    const badge = document.getElementById('q-badge');
    if (badge) badge.style.display = (q && g.questProgress(q) >= q.goal) ? 'grid' : 'none';
    const happyEl = document.querySelector('.res.happy');
    if (happyEl) happyEl.classList.toggle('pulse', g.happiness < 40);
    const n = g.collectibleCount();
    const cb = document.getElementById('c-badge');
    if (cb) {
      cb.textContent = n > 99 ? '99+' : n;
      cb.style.display = n ? 'grid' : 'none';
      const btn = document.getElementById('btn-collect');
      btn.classList.toggle('ready', n >= 3);
      btn.classList.toggle('show', n > 0);
    }
    this.lastHud = now();
    if(this.sheetB)this.refreshBuildingActivity();
  },

  /* ---------------- dock ---------------- */
  renderCats() {
    $('#cats').innerHTML = CATS.map(c =>
      `<button class="cat ${c.id === this.cat ? 'on' : ''}" data-cat="${c.id}">${I[c.icon]}<span>${T(c.name)}</span></button>`).join('');
  },
  renderCards() {
    const g = this.g;
    const list = buildingsOfCat(this.cat);
    const html = list.map(d => {
      const locked = g.level < d.level;
      const built = d.unique && g.countBuilt('id', d.id) > 0;
      const c = g.costOf(d);
      const afford = g.canAfford(c);
      const lockHtml = locked ? `<div class="lock"><div class="l">${I.lock}<span>${T('level')} ${d.level}</span></div></div>`
        : built ? `<div class="lock"><div class="l">${I.check}<span>${T('unique')}</span></div></div>` : '';
      return `<button class="card ${locked || built ? 'locked' : ''}" data-type="${d.id}">
        <div class="thumb"><img src="${thumb(d.id, 96)}" alt="">${lockHtml}</div>
        <div class="nm">${pick(d.name)}</div>
        <div class="cost" style="${afford ? '' : 'color:#ff9d9d'}">
          ${d.cost.coins ? `${I.coins}${fmt(c.coins)}` : ''}
          ${d.cost.mats ? `<span class="m">${I.mats}${fmt(c.mats)}</span>` : ''}
          ${!d.cost.coins && !d.cost.mats ? `<span style="color:#8fe08a">${T('free')}</span>` : ''}
        </div>
      </button>`;
    }).join('');
    $('#cards').innerHTML = html;
  },
  setCat(id) {
    if (this.cat === id) return;
    this.cat = id;
    this.renderCats(); this.renderCards();
    const c = $('#cards'); if (c) c.scrollLeft = 0;
    SFX.click();
  },

  /* ---------------- binding ---------------- */
  collectAll() {
    const g = this.g;
    const r = g.collectAll();
    if (!r.n) { SFX.error(); this.toast(T('nothing_ready'), 'bad'); return; }
    SFX.coin();
    const c = this.r.screenToWorld(this.r.w / 2, this.r.h / 2);
    this.r.addFloat(c.x, c.y, '+' + fmt(r.coins), '#ffd98a', 46);
    this.r.addBurst(c.x, c.y, '#ffd98a');
    this.toast(T('collected_all', { n: r.n }), 'good', 'coins');
    this.refreshHUD();
  },

  bindStatic() {
    $('#btn-collect').addEventListener('click', () => this.collectAll());
    $('#end-turn').addEventListener('click', () => this.endTurn());
    $('#rival-chip').addEventListener('click', () => this.rivalPanel());
    const cityChip = $('#city-chip');
    cityChip.addEventListener('click', () => { SFX.click(); this.openCitizenActivity(); });
    cityChip.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); SFX.click(); this.openCitizenActivity(); }
    });
    $('#cats').addEventListener('click', e => {
      const b = e.target.closest('.cat'); if (b) this.setCat(b.dataset.cat);
    });
    $('#cards').addEventListener('click', e => {
      const card = e.target.closest('.card'); if (!card) return;
      const d = BUILDINGS[card.dataset.type];
      if (this.g.level < d.level) { SFX.error(); this.toast(T('unlocked_at', { n: d.level }), 'bad', 'lock'); return; }
      if (d.unique && this.g.countBuilt('id', d.id) > 0) { SFX.error(); this.toast(T('unique'), 'bad', 'lock'); return; }
      this.startBuild(d.id);
    });
    $('#btn-quests').onclick = () => { SFX.click(); this.openQuests(); };
    $('#btn-districts').onclick = () => { SFX.click(); this.openDistricts(); };
    $('#btn-codex').onclick = () => { SFX.click(); this.openCodex(); };
    $('#btn-settings').onclick = () => { SFX.click(); this.openSettings(); };
    const startPin = document.querySelector('#start-pin');
    if (startPin) startPin.onclick = () => {
      const p = this.g.startPlot;
      if (!p || this.buildType) return;
      SFX.click();
      this.startBuild('oldhouse');
      this.setGhost(p.x, p.y);
    };
    $('#btn-walk').onclick = () => { SFX.click(); this.openWalk(); };
    $('#btn-view').onclick = () => this.toggleView();
    $('#btn-view').innerHTML = I.cube;
    $('#btn-first-person').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
    $('#btn-first-person').title=T('first_person');$('#btn-first-person').setAttribute('aria-label',T('first_person'));
    $('#btn-first-person').onclick=()=>this.enterFirstPerson();
    this.bindFirstPersonControls();
    $('#btn-walk').innerHTML = I.walk;
    $('#btn-sound').onclick = () => {
      this.g.soundOn = !this.g.soundOn;
      SFX.setEnabled(this.g.soundOn);
      Music.setEnabled(this.g.soundOn);
      $('#btn-sound').innerHTML = this.g.soundOn ? I.sound : I.mute;
      this.toast(T(this.g.soundOn ? 'sound_on' : 'sound_off'), 'info');
      if (this.g.soundOn) SFX.click();
      this.g.save();
    };
    $('#btn-sound').innerHTML = this.g.soundOn ? I.sound : I.mute;
    $('#btn-zoom-in').onclick = () => {
      SFX.click();
      if (this.g.view3d && Sofia3D.running) Sofia3D.zoom(1 / 1.18);
      else this.r.zoomAt(this.r.w / 2, this.r.h / 2, 1.18);
    };
    $('#btn-zoom-out').onclick = () => {
      SFX.click();
      if (this.g.view3d && Sofia3D.running) Sofia3D.zoom(1.18);
      else this.r.zoomAt(this.r.w / 2, this.r.h / 2, .85);
    };
    $('#btn-center').onclick = () => {
      SFX.click();
      if (this.g.view3d && Sofia3D.running) Sofia3D.focusCity();
      else this.r.centerOn(48, 47.5);
    };
    $('#btn-tilt').onclick = () => {
      SFX.click();
      if (this.g.view3d && Sofia3D.running) { Sofia3D.cycleTilt(); return; }
      const steps = [.82, 1, 1.18], i = steps.findIndex(v => Math.abs(v - this.r.pitchT) < .02);
      this.r.tiltTo(steps[(i + 1) % steps.length]);
    };
    $('#btn-level').onclick = () => { SFX.click(); this.openLevelInfo(); };
    $('#btn-build-ok').onclick = () => this.placeGhost();
    $('#btn-build-cancel').onclick = () => { SFX.click(); this.cancelBuild(); };
    $('#sheet').addEventListener('click', e => {
      const act = e.target.closest('[data-act]');
      if (act) this.sheetAction(act.dataset.act);
    });
    window.addEventListener('resize', () => this.r.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.g.save(); });
  },

  /* ---------------- build mode ---------------- */
  startBuild(type) {
    if(Sofia3D.firstPerson)this.exitFirstPerson();
    const d = BUILDINGS[type];
    this.buildType = type;
    this.moving = null;
    this.closeSheet();
    if (d.tile) {
      this.ghost = null;
      this.r.ghost = null;
      $('#dock').classList.add('hidden');
      $('#build-bar').classList.remove('hidden');
      document.body.classList.add('building');
      $('.bi-name').textContent = pick(d.name);
      $('.bi-cost').textContent = `${T('cost')}: ${fmt(d.cost.coins)} ${T('coins')}`;
      $('#btn-build-ok').textContent = T('done');
      $('#btn-build-ok').disabled = false;
      this.painting = true;
      return;
    }
    this.painting = false;
    const c = this.r.screenToWorld(this.r.w / 2, this.r.h / 2 - 20);
    const gx = Math.round(c.x - d.size[0] / 2), gy = Math.round(c.y - d.size[1] / 2);
    const free = this.nearestFree(type, gx, gy);
    this.setGhost(free ? free.x : gx, free ? free.y : gy);
    $('#dock').classList.add('hidden');
    $('#build-bar').classList.remove('hidden');
    this.r.showBounds = true;
    $('#btn-build-ok').textContent = T('place');
    this.updateBuildBar();
  },
  setGhost(x, y) {
    if (!this.buildType) return;
    let res = this.g.canPlace(this.buildType, x, y);
    if (res === true && this.moving) res = this.g.canMoveTo(this.moving, x, y);
    this.ghost = { type: this.buildType, x, y, valid: res === true, reason: res === true ? null : res };
    this.r.ghost = this.ghost;
    this.updateBuildBar();
  },
  nearestFree(type, x, y) {
    const g = this.g;
    if (g.canPlace(type, x, y) === true) return { x, y };
    for (let r = 1; r <= 12; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (g.canPlace(type, x + dx, y + dy) === true) return { x: x + dx, y: y + dy };
        }
      }
    }
    return null;
  },
  reasonText(r) {
    const k = { locked: 'reason_locked', water: 'reason_water', occupied: 'reason_occupied', unique: 'reason_unique', bounds: 'reason_bounds', rival: 'reason_rival' }[r];
    return k ? T(k) : T('cannot_place_here');
  },
  updateBuildBar() {
    if (!this.buildType) return;
    const d = BUILDINGS[this.buildType];
    const gh = this.ghost;
    const c = this.g.costOf(d);
    const ok = this.g.canAfford(c);
    const bi = $('.bi-name'), bc = $('.bi-cost'), btn = $('#btn-build-ok');
    if (!bi) return;
    bi.textContent = pick(d.name) + (this.moving ? ' · ' + T('move') : '');
    if (gh) {
      const valid = gh.valid;
      let msg = `${fmt(c.coins)} ${T('coins')}${c.mats ? ' · ' + fmt(c.mats) + ' ' + T('mats') : ''}`;
      if (!valid) msg = this.reasonText(gh.reason);
      else if (!ok) msg = T('not_enough');
      bc.textContent = msg;
      bc.classList.toggle('bad', !valid || !ok);
      btn.disabled = !valid || !ok;
    } else {
      bc.textContent = `${fmt(c.coins)} ${T('coins')} · ${T('done')}`;
      bc.classList.remove('bad');
      btn.disabled = false;
    }
  },
  placeGhost() {
    const g = this.g, gh = this.ghost;
    if (this.painting) { this.cancelBuild(); return; }
    if (!gh) return;
    if (!gh.valid) { SFX.error(); this.toast(this.reasonText(gh.reason), 'bad', 'lock'); return; }
    if (this.moving) {
      const res = g.moveBuilding(this.moving, gh.x, gh.y);
      if (!res.ok) { SFX.error(); this.toast(this.reasonText(res.reason), 'bad', 'lock'); return; }
      SFX.build();
      this.cancelBuild();
      this.afterChange();
      return;
    }
    const res = g.place(this.buildType, gh.x, gh.y);
    if (!res.ok) {
      SFX.error();
      this.toast(res.reason === 'cost' ? T('not_enough') : this.reasonText(res.reason), 'bad', 'lock');
      return;
    }
    this.afterChange();
    if (res.b) {
      const d = BUILDINGS[res.b.type];
      if (d.cat === 'landmark') {
        this.cancelBuild();
        setTimeout(() => this.showLandmark(res.b), 260);
      } else {
        const next = this.nearestFree(this.buildType, gh.x, gh.y);
        if (next) this.setGhost(next.x, next.y);
        else { this.setGhost(gh.x, gh.y); this.toast(T('no_room_left'), 'bad'); }
      }
    }
    this.maybeTutorial('placed', res.b);
  },
  cancelBuild() {
    this.buildType = null; this.moving = null; this.ghost = null; this.painting = false;
    this.r.ghost = null;
    this.r.showBounds = false;
    $('#build-bar').classList.add('hidden');
    $('#dock').classList.remove('hidden');
    document.body.classList.remove('building');
  },
  afterChange() {
    this.refreshHUD();
    this.renderCards();
    if (this.sheetB) this.renderSheet(this.sheetB);
    if (Sofia3D.running) Sofia3D.rebuild();
  },

  /* ---------------- taps ---------------- */
  tap(sx, sy) {
    const w = this.r.screenToWorld(sx, sy);
    this.tapTile(Math.floor(w.x), Math.floor(w.y));
  },

  tapTile(tx, ty) {
    if (this.buildType && BUILDINGS[this.buildType].tile) {
      const res = this.g.paint(this.buildType, tx, ty);
      if (res.ok) { SFX.tap(); this.refreshHUD(); }
      else if (res.reason === 'cost') { SFX.error(); this.toast(T('not_enough'), 'bad'); }
      else if (res.reason !== 'same') { SFX.error(); }
      return;
    }
    if (this.buildType) {
      if (this.ghost && this.ghost.x === tx && this.ghost.y === ty) this.placeGhost();
      else { this.setGhost(tx, ty); SFX.tap(); }
      return;
    }
    const b = this.g.buildingAt(tx, ty);
    if (b) {
      const d = BUILDINGS[b.type];
      const ready = (d.cat === 'home' && b.taxAcc >= 1) || (d.prod && b.state === 'done');
      if (ready) this.collect(b);
      else { SFX.tap(); this.openSheet(b); }
    } else {
      this.closeSheet();
      this.r.selected = null;
      const rv = this.g.rival;
      if (rv && rv.has(tx, ty)) {
        if (this.g.unlocked(tx, ty)) this.buyoutPrompt(tx, ty);
        else this.toast(T('reason_rival'), 'bad', 'lock');
        return;
      }
      if (!this.g.unlocked(tx, ty)) this.hintClosedLand();
    }
  },

  buyoutPrompt(x, y) {
    const g = this.g, rv = g.rival;
    const cost = rv.buyoutCost(g, x, y);
    SFX.click();
    this.modal({
      title: T('buyout'),
      sub: pick(rv.name) + ' · ' + pick(DISTRICTS[g.districtIndex].name),
      body: `<p>${T('buyout_ask')} <b>${fmt(cost)} ${T('coins')}</b>.</p>
        <p class="muted">${T('reason_rival')}</p>`,
      actions: [
        { label: T('cancel') },
        {
          label: T('buyout'), cls: 'primary', icon: 'coins',
          onClick: () => {
            const res = g.buyout(x, y);
            if (!res.ok) { SFX.error(); this.toast(res.reason === 'cost' ? T('not_enough') : T('cannot_place_here'), 'bad'); return; }
            SFX.coin();
            this.r.addFloat(x + .5, y + .5, '−' + fmt(res.cost), '#ffd98a', 40);
            this.toast(T('buyout') + ' · ' + fmt(res.cost) + ' ' + T('coins'), 'good', 'coins');
            this.afterChange();
          }
        }
      ]
    });
  },

  /* ---------------- turns ---------------- */
  endTurn() {
    if (this.buildType) return;
    const g = this.g;
    const rep = g.endTurn();
    SFX.tap();
    this.afterChange();
    const lines = [];
    if (rep.built.length) lines.push(rep.built.length + ' × ' + T('built_n'));
    if (rep.done.length) lines.push(rep.done.length + ' × ' + T('produced_n'));
    if (rep.taxes > 0) lines.push('+' + fmt(Math.round(rep.taxes)) + ' ' + T('coins') + ' ' + T('taxes_next').toLowerCase());
    if (rep.rival && rep.rival.expanded) lines.push(T('rival_grew'));
    if (rep.rival && rep.rival.built) lines.push(T('rival_built'));
    this.maybeTutorial('turn');
    const head = T('turn') + ' ' + rep.turn;
    this.toast(lines.length ? head + ' · ' + lines.join(' · ') : head, 'info', 'clock');
    if (rep.event) setTimeout(() => this.toast(pick(rep.event.t), 'info', rep.event.icon), 700);
    if (g.raceOver) setTimeout(() => this.raceModal(), 900);
  },

  raceModal() {
    const g = this.g, win = g.raceOver === 'win';
    this.modal({
      title: win ? T('race_win') : T('race_lose'),
      sub: T('rival_race'),
      body: `<p>${win ? T('race_win_body') : T('race_lose_body')}</p>
        <div class="race-row"><span>СОФИЯ</span><b>${fmt(g.prestige())}</b></div>
        <div class="race-row"><span>${pick(g.rival.name).toUpperCase()}</span><b>${fmt(Math.round(g.rival.prestige))}</b></div>`,
      actions: [{ label: T('ok'), cls: 'primary' }]
    });
  },

  rivalPanel() {
    const g = this.g, rv = g.rival;
    const mine = g.prestige(), theirs = Math.round(rv.prestige);
    const pct = v => clamp(v / RACE_TARGET, 0, 1) * 100;
    SFX.click();
    this.modal({
      title: T('rival_race'),
      sub: pick(rv.name) + ' · ' + T('race_target') + ' ' + fmt(RACE_TARGET),
      body: `
        <div class="race-bar"><span class="rb-fill me" style="width:${pct(mine)}%"></span></div>
        <div class="race-row"><span>СОФИЯ</span><b>${fmt(mine)}</b></div>
        <div class="race-bar"><span class="rb-fill them" style="width:${pct(theirs)}%"></span></div>
        <div class="race-row"><span>${pick(rv.name).toUpperCase()}</span><b>${fmt(theirs)}</b></div>
        <p class="muted">${LANG === 'bg'
          ? 'Пловдив расте всеки ход и заема свободната земя. Строи паметници и вдигай престижа си, за да го задминеш.'
          : 'Plovdiv grows every turn and claims the free land. Raise landmarks and grow your city to outrun it.'}</p>`,
      actions: [
        { label: T('show_map'), icon: 'map', keepOpen: false, onClick: () => {
            this.r.centerOn(rv.core.x, rv.core.y);
            this.r.zoomTo(.95, this.r.w / 2, this.r.h / 2, 320);
          } },
        { label: T('ok'), cls: 'primary' }
      ]
    });
  },
  hintClosedLand() {
    const now = Date.now();
    if (now - (this._closedHint || 0) < 6000) return;
    this._closedHint = now;
    this.toast(T('reason_locked'), 'info', 'lock');
  },
  collect(b) {
    const res = this.g.collect(b);
    if (!res) return;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const col = res.res === 'coins' ? '#ffd98a' : res.res === 'mats' ? '#e0b58c' : res.res === 'food' ? '#ffc46a' : '#ffa8c4';
    this.r.addFloat(cx, cy, '+' + fmt(res.amount), col, 44);
    this.r.addBurst(cx, cy, col);
    this.refreshHUD();
    if (this.sheetB && this.sheetB.id === b.id) this.renderSheet(b);
    this.maybeTutorial('collected', b);
  },

  /* ---------------- sheet ---------------- */
  openSheet(b) {
    this.sheetB = b;
    this.r.selected = b;
    this.renderSheet(b);
    $('#sheet').classList.remove('hidden');
  },
  closeSheet() {
    this.sheetB = null;
    this.r.selected = null;
    $('#sheet').classList.add('hidden');
  },
  renderSheet(b) {
    const g = this.g, d = BUILDINGS[b.type];
    const sh = $('#sheet');
    if (!sh) return;
    const stars = '★'.repeat(b.level) + '☆'.repeat(3 - b.level);
    let stats = '';
    const add = (k, v, gold) => { stats += `<div class="stat"><div class="k">${k}</div><div class="v ${gold ? 'gold' : ''}">${v}</div></div>`; };
    if (d.cat === 'home') {
      add(T('capacity'), Math.round(d.pop * (1 + .38 * (b.level - 1))) + ' ' + T('pop'));
      add(T('income'), Math.round(g.taxRate(b) * 60) + ' ' + T('coins') + '/min', true);
      add(T('happy'), '+' + (d.happy || 0));
      const cov = b.cov || {};
      const best = Object.keys(cov).sort((a, c) => cov[c] - cov[a])[0];
      add(T('coverage'), best ? `${T(best)} ${Math.round(cov[best])}` : '—');
    } else if (d.prod) {
      add(T('produces'), `${fmt(g.prodAmount(b))} ${T(d.prod.res)}`, true);
      add(T('every'), fmtTime(d.prod.time / g.prodSpeed(b)));
      add(T('storage'), fmt(g.prodAmount(b) * 2));
      add(T('level'), stars);
    } else if (d.service) {
      add(T('service'), T(d.service.type));
      add(T('radius'), d.service.radius + ' ' + T('size').toLowerCase());
      add(T('coverage'), d.service.value);
      add(T('happy'), '+' + (d.happy || 0));
    } else if (d.cat === 'park' || d.cat === 'deco') {
      add(T('happy'), '+' + (d.happy || 0), true);
      add(T('level'), stars);
    } else if (d.cat === 'landmark') {
      add(T('prestige'), '+' + (d.prestige || 0), true);
      add(T('happy'), '+' + (d.happy || 0));
      add(T('level'), stars);
      add(T('size'), d.size[0] + '×' + d.size[1]);
    } else {
      add(T('level'), stars);
      add(T('size'), d.size[0] + '×' + d.size[1]);
    }
    let actions = '';
    const ready = (d.cat === 'home' && b.taxAcc >= 1) || (d.prod && b.state === 'done');
    if (ready) actions += `<button class="act primary" data-act="collect">${I.check}${T('collect')}</button>`;
    else if (d.prod && b.state === 'idle') actions += `<button class="act primary" data-act="start">${I.hammer}${T('produces')}</button>`;
    else if (d.prod && b.state === 'prod') actions += `<button class="act" id="sh-timer" disabled>${I.clock}${fmtTurns(this.g.turnsLeft(b.prodEnd))}</button>`;
    const up = g.upgradeCost(b);
    if (b.level < 3) actions += `<button class="act" data-act="upgrade" ${g.canAfford(up) ? '' : 'disabled'}>${I.upgrade}${T('upgrade')} ${fmt(up.coins)}</button>`;
    const sub = pick(d.desc);
    sh.innerHTML = `<div class="handle"></div>
      <div class="sheet-head">
        <div class="s-ic"><img src="${thumb(b.type, 96, b.variant, b.level)}" alt=""></div>
        <div style="flex:1;min-width:0">
          <h3>${pick(d.name)}</h3>
          <div class="sub">${LANG === 'bg' ? pick(d.name) && d.name.en : d.name.bg} · ${T('level')} ${b.level} ${stars}</div>
        </div>
        <button class="x-btn close" data-act="close">${I.close}</button>
      </div>
      <div class="m-body" style="font-size:12px;color:#cbbfd8">${sub}</div>
      <div class="stat-grid">${stats}</div>
      <div id="building-activity" class="m-sub" hidden></div>
      ${d.cat === 'landmark' && d.fact && pick(d.fact) !== sub ? `<div class="fact">${I.bulb}<span>${pick(d.fact)}</span></div>` : ''}
      <div class="row-actions">${actions}</div>
      <div class="row-actions">
        ${b.state!=='build'&&d.cat!=='deco'&&Sofia3D.running?`<button class="act" data-act="directions">${I.walk}${T('walk_start_route')}</button>`:''}
        <button class="act" data-act="move">${I.move}${T('move')}</button>
        <button class="act danger" data-act="demolish">${I.trash}${T('demolish')}</button>
      </div>`;
    this.refreshBuildingActivity();
  },
  refreshBuildingActivity(){
    const node=$('#building-activity');
    if(!node||!this.sheetB||typeof Citizens==='undefined')return;
    const agents=Citizens.representatives(this.r?.peds||[],passengerVehicles());
    const stats=Citizens.buildingActivity(this.g,this.sheetB,agents);
    node.hidden=!stats;
    if(stats){
      const label=T('building_activity',stats);
      if(node.textContent!==label)node.textContent=label;
    }
  },
  sheetAction(act) {
    const b = this.sheetB;
    if (act === 'close') { this.closeSheet(); SFX.click(); return; }
    if (!b) return;
    const g = this.g;
    if(act==='directions'){
      this.enterFirstPerson();
      if(Sofia3D.firstPerson)this.setWalkDestination('building:'+b.id);
      return;
    }
    if (act === 'collect') { this.collect(b); return; }
    if (act === 'start') {
      if (g.startProd(b)) { SFX.click(); this.renderSheet(b); this.r.addFloat(b.x + b.w / 2, b.y + b.h / 2, T('prod_started'), '#ffd98a', 44); }
      return;
    }
    if (act === 'upgrade') {
      const res = g.upgrade(b);
      if (res.ok) {
        this.r.addBurst(b.x + b.w / 2, b.y + b.h / 2, '#ffd98a');
        this.renderSheet(b); this.afterChange();
      } else { SFX.error(); this.toast(T('not_enough'), 'bad'); }
      return;
    }
    if (act === 'move') {
      this.buildType = b.type; this.moving = b;
      this.ghost = { type: b.type, x: b.x, y: b.y, valid: true };
      this.r.ghost = this.ghost;
      this.closeSheet();
      $('#dock').classList.add('hidden');
      $('#build-bar').classList.remove('hidden');
      $('#btn-build-ok').textContent = T('move');
      this.updateBuildBar();
      this.toast(T('move_hint'), 'info', 'move');
      return;
    }
    if (act === 'demolish') {
      this.confirm(T('demolish_q'), () => {
        const refund = g.demolish(b);
        this.closeSheet();
        this.toast('+' + fmt(refund) + ' ' + T('coins'), 'good', 'coins');
        this.afterChange();
        SFX.build();
      });
      return;
    }
  },

  /* ---------------- modals ---------------- */
  modal(opts) {
    const root = $('#modal-root');
    const back = el('div', 'modal-back');
    const hero = opts.hero ? `<div class="modal-hero"><img src="${opts.hero}" alt=""></div>` : '';
    const actions = (opts.actions || []).map((a, i) =>
      `<button class="act ${a.cls || ''}" data-i="${i}">${a.icon ? I[a.icon] : ''}${a.label}</button>`).join('');
    back.innerHTML = `<div class="modal" style="position:relative">
      ${opts.closable === false ? '' : `<button class="x-btn m-close" data-x="1">${I.close}</button>`}
      ${hero}
      <h2>${opts.title || ''}</h2>
      ${opts.sub ? `<div class="m-sub">${opts.sub}</div>` : ''}
      <div class="m-body">${opts.body || ''}</div>
      ${opts.fact ? `<div class="fact">${I.bulb}<span>${opts.fact}</span></div>` : ''}
      ${actions ? `<div class="row-actions" style="margin-top:14px">${actions}</div>` : ''}
    </div>`;
    root.appendChild(back);
    this.modals++;
    const close = () => { back.remove(); this.modals = Math.max(0, this.modals - 1); };
    back.addEventListener('click', e => {
      if (e.target === back || e.target.closest('[data-x]')) { close(); if (opts.onClose) opts.onClose(); }
      const btn = e.target.closest('[data-i]');
      if (btn) {
        const a = opts.actions[+btn.dataset.i];
        SFX.click();
        if (a.keepOpen !== true) close();
        if (a.onClick) a.onClick(close);
      }
    });
    return close;
  },
  confirm(text, onYes) {
    this.modal({
      title: T('confirm'), body: `<div style="font-size:13.5px">${text}</div>`,
      actions: [
        { label: T('no'), cls: '', onClick: () => {} },
        { label: T('yes'), cls: 'primary', onClick: () => onYes() }
      ]
    });
  },
  toast(text, kind, iconName) {
    const root = $('#toast-root');
    if (!root) return;
    const t = el('div', 'toast ' + (kind || ''));
    t.innerHTML = (iconName && I[iconName] ? I[iconName] : '') + `<span>${text}</span>`;
    root.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2400);
    while (root.children.length > 3) root.firstChild.remove();
  },
  hint(key) { this.toast(T(key), 'info', 'bulb'); },

  /* keep the golden pin over the one free start plot, in whichever view is
     running; the camera moves, so this is called from the frame loop */
  updateStartPin() {
    const pin = document.querySelector('#start-pin');
    if (!pin) return;
    const g = this.g, p = g.startPlot;
    const show = !!(p && g.tutorial < 2 && !this.buildType && !Sofia3D.firstPerson && !g.buildingAt(p.x, p.y));
    if (!show) { if (!pin.hidden) pin.hidden = true; return; }
    let s = null;
    if (g.view3d && typeof Sofia3D !== 'undefined' && Sofia3D.running) {
      s = Sofia3D.project(p.x + p.w / 2, .2, p.y + p.h / 2);
    } else if (this.r && this.r.worldToScreen) {
      s = this.r.worldToScreen(p.x + p.w / 2, p.y + p.h / 2, .2);
    }
    if (!s || s.x < -40 || s.y < -40 || s.x > innerWidth + 40 || s.y > innerHeight + 40) {
      if (!pin.hidden) pin.hidden = true;
      return;
    }
    pin.style.left = s.x + 'px';
    pin.style.top = s.y + 'px';
    pin.querySelector('.sp-label').textContent = LANG === 'bg' ? 'Строи тук' : 'Build here';
    if (pin.hidden) pin.hidden = false;
  },

  /* ---------------- panels ---------------- */
  openQuests() {
    const g = this.g;
    const items = QUESTS.map((q, i) => {
      const done = i < g.questIndex;
      const cur = i === g.questIndex;
      const prog = done ? q.goal : cur ? g.questProgress(q) : 0;
      const pct = Math.round(prog / q.goal * 100);
      return `<div class="q-item ${done ? 'done' : ''}" style="${cur ? 'border-color:rgba(244,201,106,.45);background:rgba(244,201,106,.07)' : ''}">
        <div class="q-ic">${I[cur ? 'sparkle' : done ? 'check' : 'quest']}</div>
        <div class="q-main">
          <div class="q-t">${pick(q.t)}</div>
          <div class="q-d">${pick(q.d)}</div>
          <div class="progress"><i style="width:${pct}%"></i></div>
          <div class="q-reward">${T('reward')}: ${q.reward.coins ? fmt(q.reward.coins) + ' ' + T('coins') : ''}${q.reward.mats ? ' · ' + fmt(q.reward.mats) + ' ' + T('mats') : ''}${q.reward.xp ? ' · ' + q.reward.xp + ' XP' : ''}</div>
        </div>
        ${cur && prog >= q.goal ? `<button class="act primary q-btn" data-claim="1">${T('claim')}</button>` : ''}
      </div>`;
    }).join('');
    const close = this.modal({
      title: T('quests'), sub: `${Math.min(g.questIndex, QUESTS.length)} / ${QUESTS.length}`,
      body: items || `<div class="m-body">${T('quest_all_done')}</div>`
    });
    const root = $('#modal-root');
    const btn = root.querySelector('[data-claim]');
    if (btn) btn.onclick = () => {
      const q = g.claimQuest();
      if (q) {
        this.toast('+' + fmt(q.reward.coins || 0) + ' ' + T('coins') + (q.reward.mats ? ' · +' + fmt(q.reward.mats) + ' ' + T('mats') : ''), 'good', 'sparkle');
        this.r.addBurst(48, 48, '#ffd98a');
        this.afterChange();
        close();
        setTimeout(() => this.openQuests(), 240);
        this.maybeTutorial('quest');
      }
    };
  },

  openDistricts() {
    const g = this.g;
    const items = DISTRICTS.map((d, i) => {
      const on = i <= g.districtIndex;
      const next = i === g.districtIndex + 1;
      const req = g.level >= d.level && g.res.coins >= d.cost;
      return `<div class="d-item ${on ? 'on' : ''} ${next ? 'next' : ''}">
        <div class="d-num">${on ? '✓' : i + 1}</div>
        <div class="d-main">
          <div class="d-t">${pick(d.name)} <span style="color:#9a8fab;font-weight:700">· ${d.size}×${d.size}</span></div>
          <div class="d-p">${pick(d.perk)}</div>
          ${!on ? `<div class="d-req">${fmt(d.cost)} ${T('coins')} · ${T('level')} ${d.level}</div>` : ''}
        </div>
        ${next ? `<button class="act ${req ? 'primary' : ''}" data-expand="1" ${req ? '' : 'disabled'}>${T('expand')}</button>` : ''}
      </div>`;
    }).join('');
    const close = this.modal({
      title: T('districts'),
      sub: T('expand_to', { name: pick(DISTRICTS[Math.min(g.districtIndex + 1, DISTRICTS.length - 1)].name) }),
      body: items
    });
    const btn = $('#modal-root').querySelector('[data-expand]');
    if (btn) btn.onclick = () => {
      const res = g.expand();
      if (res.ok) {
        SFX.expand();
        this.r.addBurst(48, 48, '#8fe08a');
        this.toast(T('district_unlocked') + ' · ' + pick(res.district.name), 'good', 'map');
        this.afterChange();
        close();
        const held = this.contestedCount();
        if (held) setTimeout(() => this.toast(T('contested', { n: held }), 'bad', 'map'), 600);
        setTimeout(() => this.openDistricts(), 260);
      } else {
        SFX.error();
        this.toast(T(res.reason === 'level' ? 'locked' : 'not_enough'), 'bad');
      }
    };
  },

  contestedCount() {
    const g = this.g;
    if (!g.rival) return 0;
    let n = 0;
    const s = g.unlockedSize(), o = (GRID - s) / 2;
    for (let y = o; y < o + s; y++) for (let x = o; x < o + s; x++) if (g.rival.has(x, y)) n++;
    return n;
  },

  openCodex() {
    const g = this.g;
    const items = LANDMARK_LIST.map(d => {
      const built = g.countBuilt('id', d.id) > 0;
      return `<div class="q-item" style="align-items:flex-start">
        <div class="s-ic" style="width:56px;height:56px;flex:0 0 auto"><img src="${thumb(d.id, 96)}" style="width:50px;height:50px;object-fit:contain;${built ? '' : 'filter:grayscale(1) brightness(.5)'}"></div>
        <div class="q-main">
          <div class="q-t">${built ? pick(d.name) : '???'}</div>
          <div class="q-d" style="line-height:1.4">${built ? pick(d.fact) : T('codex_empty')}</div>
        </div>
      </div>`;
    }).join('');
    this.modal({
      title: T('codex'), sub: `${g.countBuilt('cat', 'landmark')} / ${LANDMARK_LIST.length} · ${T('codex_intro')}`,
      body: items
    });
  },

  openLevelInfo() {
    const g = this.g;
    const xp = g.xpProgress();
    const unlocked = Object.values(BUILDINGS).filter(d => d.level === g.level + 1);
    this.modal({
      title: T('level') + ' ' + g.level,
      sub: `${xp.cur} / ${xp.need} XP`,
      body: `<div class="progress" style="height:8px"><i style="width:${clamp(xp.cur / xp.need, 0, 1) * 100}%"></i></div>
        <div class="stat-grid" style="margin-top:12px">
          <div class="stat"><div class="k">${T('pop')}</div><div class="v">${Math.floor(g.pop)} / ${fmt(g.capacity())}</div></div>
          <div class="stat"><div class="k">${T('happy')}</div><div class="v gold">${Math.round(g.happiness)}%</div></div>
          <div class="stat"><div class="k">${T('districts')}</div><div class="v">${g.districtIndex + 1} / ${DISTRICTS.length}</div></div>
          <div class="stat"><div class="k">${T('landmark')}</div><div class="v">${g.landmarksPlaced}</div></div>
        </div>
        ${unlocked.length ? `<div class="m-sub" style="margin-top:6px">${T('new_unlocks')}</div>` + unlocked.map(d => `<div class="q-item"><div class="s-ic" style="width:44px;height:44px"><img src="${thumb(d.id, 72)}" style="width:40px;height:40px;object-fit:contain"></div><div class="q-main"><div class="q-t">${pick(d.name)}</div><div class="q-d">${pick(d.desc)}</div></div></div>`).join('') : ''}`
    });
  },

  /* ---------------- walk Sofia: the real city ---------------- */
  fmtDist(m) {
    if (m == null) return '—';
    if (m < 950) return Math.round(m / 10) * 10 + ' m';
    return (m / 1000).toFixed(m < 9500 ? 1 : 0) + ' km';
  },

  fmtWait(ms) {
    const mins = Math.ceil(ms / 60000);
    if (mins < 60) return mins + ' min';
    const h = Math.floor(mins / 60), m = mins % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  },

  walkRow(p) {
    const geo = SofiaGeo;
    const d = geo.distanceTo(p);
    const can = geo.canVisit(p.id);
    const isTarget = geo.target === p.id;
    const name = pick(p.name);
    const bits = [];
    if (d != null) bits.push(this.fmtDist(d) + (d > 25 ? ' ' + geoCompass(geo.bearingTo(p)) : ''));
    bits.push('+' + p.reward + ' €');
    bits.push(can.ok
      ? (LANG === 'bg' ? can.left + ' от 4 днес' : can.left + ' of 4 today')
      : (can.reason === 'cooldown'
        ? T('geo_wait', { t: this.fmtWait(can.wait) })
        : T('geo_spent')));
    const here = geo.fix && geo.placeAt(geo.fix.lat, geo.fix.lon) === p;
    const built = geo.built(p);
    const btn = built
      ? `<button class="act" disabled style="margin:0 0 0 6px;padding:7px 10px;font-size:11px;opacity:.5">${T('geo_built')}</button>`
      : here
        ? `<button class="act" data-build="${p.id}" style="margin:0 0 0 6px;padding:7px 10px;font-size:11px;border-color:var(--gold);color:var(--gold)">${T('geo_build_here')}</button>`
        : `<button class="act" data-go="${p.id}" style="margin:0 0 0 6px;padding:7px 10px;font-size:11px;${isTarget ? 'border-color:var(--gold);color:var(--gold)' : ''}">${isTarget ? T('geo_targeted') : T('geo_go')}</button>`;
    return `<div class="q-item" data-place="${p.id}">
      <div class="s-ic" style="width:44px;height:44px;flex:0 0 auto"><img src="${thumb(p.art, 72)}" style="width:40px;height:40px;object-fit:contain"></div>
      <div class="q-main">
        <div class="q-t">${name}</div>
        <div class="q-d">${bits.join(' · ')}</div>
      </div>
      ${btn}
    </div>`;
  },

  /* the pedometer, at the top of the walk panel: it needs no GPS */
  stepsBody() {
    const st = Steps, av = st.available(), e = st.earned();
    const state = st.on ? T('step_off') : T('step_on');
    return `<div class="q-item" style="align-items:flex-start">
      <div class="s-ic" style="width:44px;height:44px;flex:0 0 auto;display:grid;place-items:center;color:#ffce6e">${I.foot}</div>
      <div class="q-main">
        <div class="q-t">${T('step_title')}</div>
        <div class="q-d">${av ? T('step_rate') : T('step_none')}</div>
        <div class="q-d">${T('step_today', { n: st.today })} · ${T('step_earned', { c: e.coins, m: e.mats })}</div>
        ${av ? `<div class="q-d" style="opacity:.55">${T('step_src', { s: st.sourceName() })}</div>` : ''}
      </div>
      ${av ? `<button class="act" data-steps="${st.on ? 0 : 1}" style="margin:0 0 0 6px;padding:7px 10px;font-size:11px;${st.on ? 'border-color:var(--gold);color:var(--gold)' : ''}">${state}</button>` : ''}
    </div>`;
  },

  walkBody() {
    const geo = SofiaGeo;
    const fix = geo.fix;
    const head = !geo.on
      ? `<div class="m-sub" style="line-height:1.5">${T('geo_off_note')}</div>
         <div class="row-actions" style="margin-top:12px">
           <button class="act" data-geo-on="1">${I.walk}${T('geo_enable')}</button>
         </div>`
      : `<div class="m-sub" style="line-height:1.5">${fix
          ? T('geo_fix', { acc: Math.round(fix.acc || 0) }) + ' · ' + T('geo_where', { lat: fix.lat.toFixed(5), lon: fix.lon.toFixed(5) })
          : (geo.status === 'denied' ? T('geo_denied') : T('geo_waiting'))}</div>`;
    const rows = PLACES.slice().sort((a, b) => {
      const da = geo.distanceTo(a), db = geo.distanceTo(b);
      if (da == null || db == null) return b.reward - a.reward;
      return da - db;
    }).map(p => this.walkRow(p)).join('');
    return `${this.stepsBody()}
      ${head}
      <div class="m-sub" style="margin-top:14px">${T('geo_missions')}</div>
      <div style="max-height:46vh;overflow:auto;-webkit-overflow-scrolling:touch">${rows}</div>
      <div class="m-sub" style="margin-top:12px;opacity:.6;line-height:1.45">${T('geo_rules')}</div>`;
  },

  openWalk() {
    const close = this.modal({
      title: T('geo_title'),
      sub: T('geo_sub'),
      body: this.walkBody()
    });
    this.bindWalk(close);
  },

  bindWalk(close) {
    const root = $('#modal-root');
    const st = root.querySelector('[data-steps]');
    if (st) st.onclick = () => {
      SFX.click();
      const on = Steps.toggle();
      this.refreshSteps();
      this.toast(T(on ? 'step_started' : 'step_stopped'), on ? 'good' : '', 'foot');
      close();
      setTimeout(() => this.openWalk(), 120);
    };
    const on = root.querySelector('[data-geo-on]');
    if (on) on.onclick = () => {
      SFX.click();
      SofiaGeo.setOn(true);
      close();
      setTimeout(() => this.openWalk(), 120);
    };
    root.querySelectorAll('[data-build]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const p = SofiaGeo.place(b.dataset.build);
      const res = SofiaGeo.buildHere(p);
      if (!res.ok) { SFX.error(); this.toast(T('geo_build_no'), 'bad', 'lock'); return; }
      SFX.build();
      this.r.centerOn(res.tile.x + 1, res.tile.y + 1);
      this.toast(T('geo_built_ok', { n: pick(p.name) }), 'good', 'landmark');
      this.refreshHUD();
      close();
      this.openWalk();
    });
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const p = SofiaGeo.place(b.dataset.go);
      SofiaGeo.setTarget(p.id);
      SFX.click();
      if (p && SofiaGeo.inMap(p)) this.r.centerOn(p.tile.x, p.tile.y);
      this.toast(T('geo_heading', { n: pick(p.name) }), 'good', 'pin');
      close();
      this.openWalk();
    });
  },

  /* the chip under the walk chip: steps today while the counter runs */
  refreshSteps() {
    const chip = $('#steps-chip');
    if (!chip) return;
    if (!Steps.on) { chip.hidden = true; return; }
    chip.hidden = false;
    const e = Steps.earned();
    chip.innerHTML = `<span class="wk-ico">${I.foot}</span>
      <span class="wk-main"><b>${Steps.today}</b><i>${T('step_chip', { c: e.coins, m: e.mats })}</i></span>`;
    chip.onclick = () => { SFX.click(); this.openWalk(); };
  },

  /* called by the pedometer for every batch of steps it pays out */
  onSteps(payload) {
    this.refreshSteps();
    if (!payload) return;
    this._stepsPaid = (this._stepsPaid || 0) + payload.n;
    if (this._stepsPaid < 10) return;
    this._stepsPaid = 0;
    const e = Steps.earned();
    SFX.coin();
    this.toast(T('step_gain', { n: Steps.today, c: e.coins, m: e.mats }), 'good', 'foot');
    this.refreshHUD();
  },

  refreshWalk() {
    const chip = $('#walk-chip');
    if (!chip) return;
    const geo = SofiaGeo;
    if (!geo.on) { chip.hidden = true; return; }
    chip.hidden = false;
    const p = geo.targetPlace();
    const d = p ? geo.distanceTo(p) : null;
    const label = p ? pick(p.name) : T('geo_no_target');
    chip.innerHTML = `<span class="wk-ico">${I.pin}</span>
      <span class="wk-main"><b>${d == null ? label : this.fmtDist(d)}</b>
      <i>${d == null ? T('geo_waiting') : label}</i></span>`;
    chip.onclick = () => { SFX.click(); this.openWalk(); };
  },

  geoArrived(res) {
    const p = res.place;
    if (!this.r) return;
    SFX.coin();
    const c = this.r.screenToWorld(this.r.w / 2, this.r.h / 2);
    this.r.addFloat(c.x, c.y, '+' + fmt(res.coins), '#ffd98a', 52);
    this.r.addBurst(c.x, c.y, '#ffd98a');
    this.toast(T('geo_arrived', { n: pick(p.name), c: res.coins }), 'good', 'pin');
    this.refreshHUD();
  },

  /* what the 3D renderer found on this device, in one screen */
  openDiag() {
    let d;
    try { d = Sofia3D.diag; } catch (e) { d = { fault: String(e) }; }
    let traffic={};
    try { traffic=Drivers.diagnostics(); } catch (_) {}
    let sample;
    try { sample=Drivers.trafficDiagnostics(Trams.list()); } catch (_) {}
    const {cars,road,transit}=sample||{};
    const fixes=typeof SofiaLive!=='undefined'&&SofiaLive.matchDiagnostics?.();
    const focus=Sofia3D.walkPose||(Sofia3D.running?{x:Sofia3D.cam.tx,y:Sofia3D.cam.tz}:
      this.r.screenToWorld(this.r.w/2,this.r.h/2));
    const arrivals=['tram','bus','trolleybus'].map(kind=>{
      const result=kind==='tram'?Trams.nextAt(focus.x,focus.y,60):Drivers.roadArrivals(focus.x,focus.y,kind);
      const counts=arrivalCoverage(result);
      return [T('diag_eta',{mode:T('transit_'+kind)}),counts?[counts.available,counts.live,counts.total].join(' / '):'—'];
    });
    const steps=d.performance?.trafficStepMs;
    const trafficRows=[
      [T('diag_traffic_step'),steps?.samples?[steps.p50,steps.p95,steps.samples].join(' / '):'—'],
      ...arrivals,
      ...(fixes?[
        [T('diag_fix_status'),[fixes.matched,fixes.initial,fixes.local].join(' / ')],
        [T('diag_fix_hold'),[fixes.ambiguous,fixes.journeyChanged,fixes.unmatched].join(' / ')],
        [T('diag_fix_age'),[fixes.pending,fixes.expired].join(' / ')],
      ]:[]),
      ...(sample?[
        [T('diag_transit_sources'),[transit.live,transit.stale,transit.sim].join(' / ')],
        [T('diag_transit_held'),transit.held],
        [T('diag_claims'),[sample.reservations.vehicles,sample.reservations.pedestrians].join(' / ')],
        [T('diag_boarders'),sample.boarders],
        [T('diag_tram_dwell'),[sample.tramDwell,sample.tramBoarders].join(' / ')],
        [T('diag_oldest_fix'),transit.oldestSeconds==null?'—':Math.floor(transit.oldestSeconds)],
        [T('diag_playback_gap'),transit.maxPlaybackMetres==null?'—':Math.round(transit.maxPlaybackMetres)],
        [T('diag_road_clearance'),[road.checked,road.offRoad,road.invalid].join(' / ')],
        [T('diag_wait_reasons'),[cars.queued,cars.signals,cars.yielding].join(' / ')],
      ]:[]),
      [T('diag_cycle'),traffic.signalCycleSeconds??'—'],
      [LANG==='bg'?'Трафик: автомобили / цел / автобуси':'Traffic: cars / target / buses',`${traffic.cars??'—'} / ${traffic.targetCars??'—'} / ${traffic.buses??'—'}`],
      [LANG==='bg'?'Автобусни курсове: свързани / конектор / обратни / пътна мрежа / без връзка':'Bus routes: paired / linked / reverse / road path / unmatched',`${traffic.pairedBusRuns??'—'} / ${traffic.linkedBusRuns??0} / ${traffic.validatedReverseRuns??0} / ${traffic.networkReturnBusRuns??0} / ${traffic.unmatchedBusRuns??'—'}`],
      [LANG==='bg'?'Целеви автомобили / спрени автобуси':'Cars with destinations / retired buses',`${traffic.destinationCars??'—'} / ${traffic.retiredBuses??'—'}`],
      [LANG==='bg'?'Планирани маршрути / неуспешни':'Planned routes / no path found',`${traffic.routing?.plans??'—'} / ${traffic.routing?.failed??'—'}`],
      ...(traffic.carWaits?[
        [T('diag_wait_cars',{seconds:traffic.carWaits.threshold}),traffic.carWaits.stopped+' / '+traffic.carWaits.long],
        [T('diag_wait_max'),traffic.carWaits.longest.toFixed(1)]
      ]:[]),
      [LANG==='bg'?'Паркоместа / заети':'Curb bays / occupied',`${traffic.parking?.bays??'—'} / ${traffic.parking?.parked??'—'}`],
      [LANG==='bg'?'Чакащи / преминали кръстовище':'Waiting cars / junctions cleared',`${traffic.throughput?.queuedCars??'—'} / ${traffic.throughput?.junctionsCleared??'—'}`],
      [LANG==='bg'?'Общо забавяне на автомобилите (секунди)':'Total car delay (simulated seconds)',Math.round(traffic.throughput?.delaySeconds||0)],
      ...(traffic.recovery?[
        [T('diag_car_routes'),[traffic.recovery.rerouted,traffic.recovery.boundaryExit].join(' / ')],
        [T('diag_car_recovery'),[traffic.recovery.mapClosed,traffic.recovery.disconnected,
          traffic.recovery.stalled,traffic.recovery.tramBlocked].join(' / ')],
      ]:[]),
      ...(traffic.transitRecovery?[
        [T('diag_bus_recovery'),[traffic.transitRecovery.rerouted,traffic.transitRecovery.tramBlocked].join(' / ')],
      ]:[]),
      [LANG==='bg'?'Симулирани автобуси на спирка':'Simulated buses dwelling at stops',traffic.busDwell??'—'],
      [LANG==='bg'?'Сигнали зелено / жълто / червено':'Signals green / amber / red',traffic.signals?[traffic.signals.green,traffic.signals.amber,traffic.signals.red].join(' / '):'—'],
      [LANG==='bg'?'Източник на сигналите':'Signal source',traffic.signalSource||'—']
    ];
    const escapeDiag=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const poseDetails=!sample?.poses?.length?'':
      '<details class="diag-lines diag-pressure"><summary>'+T('diag_motion')+'</summary>'+
      '<div>'+T('diag_motion_thresholds')+'</div>'+sample.poses.map(r=>
        '<div><b>'+T(r.kind==='car'?'diag_motion_cars':'transit_'+r.kind)+'</b><br>'+
        T('diag_motion_flags',{pairs:r.pairs,translation:r.translationFlags,yaw:r.yawFlags,skipped:r.skipped})+
        (r.kind==='tram'?'<br>'+T('diag_cab_changes',{n:r.cabChanges}):'')+'</div>'
      ).join('')+'</details>';
    const laneDetails=!sample?.laneQueues?.length?'':
      '<details class="diag-lines diag-pressure diag-lanes"><summary>'+T('diag_lane_queues')+
      ' ('+sample.laneQueues.length+')</summary>'+sample.laneQueues.map(q=>{
        const key=q.head.reason==='signal'?'transit_wait_signal':
          q.head.reason==='disconnected'?'diag_lane_disconnected':'diag_bus_'+q.head.reason.replace(/-/g,'_');
        const reason=T(key);
        return '<div><b>'+escapeDiag([q.name,q.edge].filter(Boolean).join(' · '))+'</b><br>'+
          T('diag_lane_number')+' '+(q.lane+1)+' · '+T('diag_lane_cars')+' '+q.count+' · '+
          T('diag_lane_longest')+' '+q.oldestSeconds.toFixed(1)+' s<br>'+
          T('diag_lane_head')+' #'+escapeDiag(String(q.head.id).replace(/^car:/,''))+' · '+
          (reason===key?T('diag_lane_other'):reason)+' · '+q.head.seconds.toFixed(1)+' s</div>';
      }).join('')+'</details>';
    const pressure=Drivers.trafficPressure?.();
    const districtName=i=>DISTRICTS[i]?pick(DISTRICTS[i].name):'—';
    const pressureRows=(title,items,label)=>!items?.length?'':
      '<details class="diag-lines diag-pressure"><summary>'+T(title)+'</summary>'+
      items.map(r=>'<div><b>'+escapeDiag(label(r))+'</b><br>'+
        T('diag_queue_mean')+' '+r.meanQueue.toFixed(2)+' · '+T('diag_stops')+' '+Math.round(r.stopSeconds)+' s · '+
        T('diag_blocked')+' '+r.blockedTrips+'<br>'+T('diag_rate')+' '+r.passagesPerMinute.toFixed(1)+' · '+
        T('diag_estimate')+' '+(r.estimatedSeconds==null?'—':r.estimatedSeconds.toFixed(1)+' s')+' · '+
        T('diag_congestion')+' '+Math.round(100*r.congestion)+'%</div>').join('')+'</details>';
    const pressureDetails=pressure?pressureRows('diag_districts',
      pressure.districts.sort((a,b)=>a.districtIndex-b.districtIndex),r=>districtName(r.districtIndex))+
      pressureRows('diag_segments',pressure.segments.filter(r=>r.queueSeconds>0)
        .sort((a,b)=>b.queueSeconds-a.queueSeconds).slice(0,10),
        r=>[districtName(r.districtIndex),r.name,r.id].filter(Boolean).join(' · ')):'';
    const blockerLabel=b=>{
      if(!b)return '';
      if(b.kind==='bus'||b.kind==='trolleybus')
        return T('transit_'+b.kind)+' '+escapeDiag(b.num??'—');
      return T(b.kind==='semi'?'diag_block_truck':'diag_block_vehicle')+' #'+escapeDiag(String(b.id).replace(/^car:/,''));
    };
    const busDetails=sample?.busHolds?.length?
      '<details class="diag-lines diag-pressure"><summary>'+T('diag_bus_waits')+' · '+sample.busHolds.length+'</summary>'+
      sample.busHolds.map(r=>'<div><b>'+T('transit_'+r.kind)+' '+escapeDiag(r.num)+' · '+r.seconds.toFixed(1)+' s</b><br>'+
        T('diag_bus_'+r.reason.replace(/-/g,'_'))+
        (r.chain?' · '+r.chain.map(blockerLabel).join(' → '):'')+
        (r.cycle?' · '+T('diag_rail_cycle'):'')+'</div>').join('')+'</details>':'';
    const railReasons=new Map([['rail-junction','junction'],['rail-queue','queue'],
      ['road-crossing','road'],['opposing-car','car'],['pedestrian','pedestrian'],['live-traffic','live']]);
    const railDetails=sample?.railWaits?.length?
      '<details class="diag-lines diag-pressure"><summary>'+T('diag_rail_waits')+' · '+sample.railWaits.length+'</summary>'+
      sample.railWaits.map(r=>'<div><b>'+T('transit_tram')+' '+escapeDiag(r.num)+' · '+r.seconds.toFixed(1)+' s</b><br>'+
        T('diag_rail_'+(railReasons.get(r.reason)||'other'))+
        (r.section?' · '+escapeDiag(T('diag_section_'+r.section)):'')+
        (r.leader==null?'':' · '+T('diag_rail_leader')+' '+r.chain.map(q=>escapeDiag(q.num)).join(' → '))+
        (r.cycle?' · '+T('diag_rail_cycle'):'')+'</div>').join('')+'</details>':'';
    const lines=sample?.routes.length?
      '<details class="diag-lines"><summary>'+T('diag_routes')+'</summary><table><thead><tr>'+
      ['line','live','stale','sim'].map(k=>'<th scope="col">'+T('diag_'+k)+'</th>').join('')+
      '</tr></thead><tbody>'+sample.routes.map(r=>
        '<tr><th scope="row">'+T('transit_'+r.kind)+' '+escapeDiag(r.num)+'</th>'+
        [r.live,r.stale,r.sim].map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></details>':'';
    const rows = [
      ['renderer', d.renderer], ['vendor', d.vendor], ['webgl', d.glver],
      ['rung', d.rung + ' (0 grade+ao, 1 grade, 2 direct)'],
      ['probe', JSON.stringify(d.probeSpreads)],
      ['ok / post / ssao / depth', [d.ok, d.postOK, d.ssaoOK, d.depthTexOK].join(' / ')],
      ['shadow / instanced', [d.shadowOK, d.instanced].join(' / ')],
      ['chunks / verts', d.chunks + ' / ' + Math.round(d.verts || 0)],
      ['canvas / dpr', JSON.stringify(d.canvas) + ' / ' + d.dpr],
      ['last build ms', d.lastBuild],
      ...Object.entries(d.performance?.modes||{}).flatMap(([k,v])=>[
        [k+' FPS / p95 ms', [v.fps,v.intervalMs.p95].map(x=>x??'—').join(' / ')],
        [k+' CPU p95 / samples', [v.cpuMs.p95,v.cpuMs.samples].join(' / ')],
        ...(v.drawCalls==null?[]:[[k+' draw calls',v.drawCalls]])
      ]),
      ['JS heap MiB',d.performance?.heapBytes==null?'unavailable':(d.performance.heapBytes/1048576).toFixed(1)],
      ['fault', d.fault || '—'],
      ['shader log', (d.logs && d.logs.length) ? d.logs.join(' | ') : '—'],
      ...trafficRows,
      ['ua', d.ua]
    ].map(([k, v]) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 36%;gap:8px;font-size:12px;line-height:1.45;padding:3px 0;border-bottom:1px solid #ffffff12">
        <b style="opacity:.8;overflow-wrap:anywhere">${escapeDiag(k)}</b><span style="overflow-wrap:anywhere;font-variant-numeric:tabular-nums">${escapeDiag(v)}</span></div>`).join('');
    const close = this.modal({
      title: (LANG === 'bg' ? '3D диагностика' : '3D diagnostics'),
      sub: 'v' + (d.version || '') + ' — ' + (LANG === 'bg' ? 'направете снимка на този екран' : 'screenshot this screen'),
      body: lines+poseDetails+busDetails+railDetails+laneDetails+pressureDetails+rows
    });
    return close;
  },

  openSettings() {
    const g = this.g;
    const close = this.modal({
      title: T('settings'),
      body: `<div class="lang-row">
          <button data-lang="en" class="${LANG === 'en' ? 'on' : ''}">English</button>
          <button data-lang="bg" class="${LANG === 'bg' ? 'on' : ''}">Български</button>
        </div>
        <div class="row-actions" style="margin-top:12px">
          <button class="act" data-sound="1">${g.soundOn ? I.sound : I.mute}${T(g.soundOn ? 'sound_on' : 'sound_off')}</button>
          <button class="act" data-save="1">${I.check}${T('save_now')}</button>
        </div>
        <div class="row-actions">
          <label>${T('street_volume')} <input type="range" min="0" max="100" step="1" data-street-volume value="${StreetAudio.volume}"></label>
          <output data-street-level>${StreetAudio.volume}%</output>
        </div>
        <div class="row-actions">
          <button class="act ${g.view3d ? 'on' : ''}" data-3d="1">${I.map}${T('view_3d')} · ${g.view3d ? T('on') : T('off')}</button>
          <button class="act ${g.geoOn ? 'on' : ''}" data-geo="1">${I.pin}${T('geo_setting')} · ${g.geoOn ? T('on') : T('off')}</button>
          <button class="act" data-music="1">${I.sound}${T('music_credits')}</button>
          <button class="act danger" data-restart="1">${I.trash}${T('restart')}</button>
        </div>
        <div class="row-actions">
          <button class="act" data-quality="1"></button>
          <button class="act" data-diag="1">${I.map}${LANG === 'bg' ? '3D диагностика' : '3D diagnostics'}</button>
        </div>
        <div class="m-sub" style="margin-top:14px;text-align:center;line-height:1.5">${T('credits')}<br>
          <small style="overflow-wrap:anywhere">${T('coat_credit')}<br>https://creativecommons.org/licenses/by/3.0/</small><br><span style="opacity:.6">v${(window.SofiaNights && SofiaNights.version) || g.version || ''} · ${T('bg_note')}</span></div>`
    });
    const root = $('#modal-root');
    root.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
      LANG = b.dataset.lang;
      this.setLang();
      close();
      setTimeout(() => this.openSettings(), 100);
    });
    const graphics=root.querySelector('[data-quality]');
    if(typeof Sofia3D==='undefined'||!Sofia3D.quality)graphics.hidden=true;
    else{
      const names=LANG==='bg'?{auto:'Авто',low:'Ниско',high:'Високо'}:{auto:'Auto',low:'Low',high:'High'};
      const label=()=>graphics.textContent=(LANG==='bg'?'Графика':'Graphics')+' · '+names[Sofia3D.quality];
      graphics.onclick=()=>{
        Sofia3D.quality=({auto:'low',low:'high',high:'auto'})[Sofia3D.quality];
        label();
      };
      label();
    }
    root.querySelector('[data-street-volume]').oninput=event=>{
      StreetAudio.setVolume(event.target.valueAsNumber);
      root.querySelector('[data-street-level]').textContent=StreetAudio.volume+'%';
    };
    root.querySelector('[data-sound]').onclick = () => {
      g.soundOn = !g.soundOn; SFX.setEnabled(g.soundOn); Music.setEnabled(g.soundOn);
      $('#btn-sound').innerHTML = g.soundOn ? I.sound : I.mute;
      close(); this.openSettings();
    };
    root.querySelector('[data-save]').onclick = () => {
      const saved = g.save();
      close();
      if (saved) this.toast(T('saved'), 'good', 'check');
      else SaveStatus.open(g);
    };
    const diagBtn = root.querySelector('[data-diag]');
    if (diagBtn) diagBtn.onclick = () => { close(); this.openDiag(); };
    root.querySelector('[data-3d]').onclick = () => {
      if (Sofia3D.running) this.close3D(); else this.open3D();
      close(); this.openSettings();
    };
    root.querySelector('[data-geo]').onclick = () => {
      SofiaGeo.setOn(!SofiaGeo.on);
      close(); this.openSettings();
    };
    root.querySelector('[data-music]').onclick = () => { close(); setTimeout(() => this.openMusicCredits(), 100); };
    root.querySelector('[data-restart]').onclick = () => {
      close();
      this.confirm(T('restart_q'), () => {
        /* pagehide/beforeunload save the city; without this flag the reload
           writes the old city straight back over the save we just erased */
        this.g.resetting = true;
        localStorage.removeItem(SAVE_KEY);
        location.reload();
      });
    };
  },

  open3D(silent) {
    const cv = $('#gl3d'), back = $('#gl3d-back');
    if (!cv || !back) return false;
    cv.hidden = false;
    if (!Sofia3D.start(this.g, this.r)) {
      cv.hidden = true;
      this.g.view3d = false;
      if (!silent) {
        const why = (Sofia3D.lastError || '').slice(0, 90);
        this.toast((LANG === 'bg' ? '3D не е достъпно на това устройство' : '3D is not available on this device')
          + (why ? ' — ' + why : ''), 'bad', 'x');
      }
      return false;
    }
    // The WebGL camera survives stop/start. Only a new city needs its
    // initial framing. In particular a view toggle must not hide a stop.
    // A reset or save load can reuse the Game instance. The occupancy
    // grid is replaced only for a new city, never for a view transition.
    if(this._framedCity!==this.g||this._framedGrid!==this.g.occ){
      Sofia3D.focusCity();
      this._framedCity=this.g;
      this._framedGrid=this.g.occ;
    }
    Sofia3D.onTap = (x, y) => { if (x >= 0 && y >= 0 && x < GRID && y < GRID) { SFX.tap(); this.tapTile(x, y); } };
    /* the renderer steps itself down when the graded path draws nothing; if
       it runs out of steps, the 2D city is a better answer than a blue sky */
    Sofia3D.onFallback = why => {
      console.warn('3D fell back to 2D:', why);
      if (Sofia3D.running) this.close3D();
      this.toast(LANG === 'bg'
        ? '3D не можа да се нарисува тук — показвам 2D града'
        : '3D could not draw here — showing the 2D city', 'bad', 'x');
    };
    back.hidden = true;
    this.g.view3d = true;
    this.g.save();
    $('#btn-view').innerHTML = I.layers;
    $('#btn-view').title = LANG === 'bg' ? 'Към 2D изгледа' : 'Switch to the 2D view';
    return true;
  },

  close3D() {
    this.exitFirstPerson();
    Sofia3D.stop();
    const cv = $('#gl3d');
    if (cv) cv.hidden = true;
    this.g.view3d = false;
    this.g.save();
    $('#btn-view').innerHTML = I.cube;
    $('#btn-view').title = LANG === 'bg' ? 'Към 3D града' : 'Switch to the 3D city';
  },

  toggleView() {
    if(Sofia3D.firstPerson){this.exitFirstPerson();return;}
    if (Sofia3D.running) this.close3D();
    else this.open3D();
    SFX.click();
  },

  bindFirstPersonControls(){
    const inputs=this._walkManualInputs||(this._walkManualInputs=WalkCamera.createManualInput(SofiaWalk));
    const bind=(id,dir)=>{
      const b=$(id),source=e=>'button:'+dir+':'+e.pointerId,started=new Map();
      b.addEventListener('pointerdown',e=>{e.preventDefault();started.set(e.pointerId,performance.now());try{b.setPointerCapture(e.pointerId);}catch(err){}inputs.set(source(e),dir);});
      b.addEventListener('pointerup',e=>{const at=started.get(e.pointerId);started.delete(e.pointerId);inputs.release(source(e));if(at!==undefined&&performance.now()-at<500)SofiaWalk.manualStep(dir);});
      for(const ev of ['pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{started.delete(e.pointerId);inputs.release(source(e));});
    };
    bind('#walk-view-forward',1);bind('#walk-view-back',-1);
    $('#walk-view-forward').setAttribute('aria-label',T('walk_forward'));
    $('#walk-view-back').setAttribute('aria-label',T('walk_backward'));
    $('#walk-view-compass').setAttribute('aria-label',T('walk_compass'));
    for(const id of ['options','settings']){
      const toggle=$('#walk-view-'+id);
      toggle.onclick=()=>this.setWalkOptions(toggle.getAttribute('aria-expanded')!=='true');
    }
    $('#walk-view-compass').onclick=()=>{SofiaWalk.toggleCompass();this.refreshFirstPerson();};
    $('#walk-view-motion').setAttribute('aria-label',T('walk_motion_label'));
    $('#walk-view-sensitivity').onclick=()=>{
      const current=SofiaWalk.pose.sensitivity;
      const value=current===1?1.5:current===1.5 ? .65 : 1;
      SofiaWalk.setSensitivity(value);
      try{window.localStorage.setItem('sofianights.preference.lookSpeed.v1',String(value));}catch(e){}
      this.refreshFirstPerson();
    };
    $('#walk-view-motion').onclick=()=>{
      const value=!SofiaWalk.pose.reducedMotion;
      SofiaWalk.setReducedMotion(value);
      try{WalkCamera.saveReducedMotionPreference(window.localStorage,value);}catch(e){/* storage may be blocked */}
      this.refreshFirstPerson();
    };
    $('#walk-view-exit').textContent=T('walk_exit');
    $('#walk-door').onclick=()=>{
      const id=$('#walk-door').dataset.vehicle;
      if(SofiaWalk.ride)SofiaWalk.requestStop();
      else if(id)SofiaWalk.board(id);
      else if(SofiaWalk.room?.area)ApartmentUI.back();
      else if(SofiaWalk.room)SofiaWalk.leaveRoom();
      else SofiaWalk.enterRoom();
      this.refreshFirstPerson();
    };
    $('#walk-view-exit').onclick=()=>this.exitFirstPerson();
    $('#walk-view-hint').textContent=T(window.matchMedia?.('(pointer:fine)').matches?'walk_keyboard_hint':'walk_hint');
    this.refreshWalkDestinations();
    $('#walk-view-destination').onpointerdown=()=>{
      if(!Sofia3D.firstPerson||SofiaWalk.room||SofiaWalk.ride)return;
      const p=SofiaWalk.pose,o=this.walkMenuOrigin;
      if(o&&Math.hypot(p.x-o.x,p.y-o.y)>.25){
        delete $('#walk-view-destination').dataset.revision;
        this.refreshWalkDestinations();
      }
    };
    $('#walk-view-destination').onchange=e=>this.setWalkDestination(e.target.value);
    $('#walk-guide').onclick=()=>this.openWalkGuide();
    $('#walk-view-clear-route').onclick=()=>{
      SofiaWalk.clearNavigation();$('#walk-view-destination').value='';this.refreshFirstPerson();
    };
    $('#walk-view-steps').onclick=async()=>{
      const session=this._walkSession,subscription=Steps.session;
      const current=()=>session&&this._walkSession===session&&Sofia3D.firstPerson&&Steps.session===subscription;
      if(!current())return;
      if(Steps.on){Steps.stop();this.refreshFirstPerson();return;}
      if(!Steps.available()){this.toast(T('walk_steps_unavailable'),'bad');return;}
      try{
        if(Steps.source==='motion'&&typeof DeviceMotionEvent!=='undefined'&&typeof DeviceMotionEvent.requestPermission==='function'){
          if(await DeviceMotionEvent.requestPermission()!=='granted')return;
        }
        if(!current())return;
        Steps.start();
      }catch(e){if(!current())return;this.toast(T('walk_steps_unavailable'),'bad');}
      this.refreshFirstPerson();
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden){inputs.clear();SofiaWalk.suspend();}});
    window.addEventListener('blur',()=>{inputs.clear();SofiaWalk.suspend();});
    window.addEventListener('gamepaddisconnected',()=>this._walkSession?.pad?.reset());
    const directions=new Map([['arrowup',1],['w',1],['arrowdown',-1],['s',-1]]);
    const turns=new Map([['arrowleft',-1],['a',-1],['arrowright',1],['d',1]]);
    window.addEventListener('keydown',e=>{
      if(!Sofia3D.firstPerson||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
      if(typeof ApartmentUI!=='undefined'&&ApartmentUI.busy())return;
      if(!this.modals&&(e.target?.isContentEditable||e.target?.closest?.('input,textarea,select')))return;
      if(e.key==='Escape'){if(!e.repeat)window.SofiaNights.handleBack();e.preventDefault();return;}
      if(this.modals)return;
      const key=e.key.toLowerCase(),id='key:'+(e.code||key);
      if(!directions.has(key)&&!turns.has(key))return;
      e.preventDefault();
      if(e.repeat)return;
      if(directions.has(key))inputs.set(id,directions.get(key));
      else{
        const dir=turns.get(key);
        SofiaWalk.look(dir*18,0);
        inputs.turn(id,dir);
      }
    });
    window.addEventListener('keyup',e=>inputs.release('key:'+(e.code||e.key.toLowerCase())));
  },

  refreshWalkDestinations(){
    const select=$('#walk-view-destination');if(!select)return;
    select.setAttribute('aria-label',T('walk_destination'));
    $('#walk-guide').title=T('walk_guide');
    $('#walk-guide').setAttribute('aria-label',T('walk_guide'));
    $('#walk-view-clear-route').textContent='×';
    $('#walk-view-clear-route').setAttribute('aria-label',T('walk_clear_route'));
    const walking=Sofia3D.firstPerson;
    const pose=walking?SofiaWalk.pose:null;
    const revision=[LANG,walking,!!Sofia3D.outerDestinations,this.g?.turn,this.g?.citizenRevision,this.g?.roadRevision].join('/');
    const origin=this.walkMenuOrigin;
    const moved=pose&&origin&&Math.hypot(pose.x-origin.x,pose.y-origin.y)>4;
    if(select.dataset.revision===revision&&(!moved||document.activeElement===select||SofiaWalk.ride||SofiaWalk.room))return;
    this.walkMenuOrigin=pose&&{x:pose.x,y:pose.y};
    const current=walking?(pose.navigation?.id||this._walkSession?.restoring||''):select.value;
    this.walkMenuTargets=new Map();
    select.replaceChildren();
    const first=document.createElement('option');first.value='';first.textContent=T('walk_destination');select.append(first);
    if(typeof ApartmentUI!=='undefined')select.add(new Option(ApartmentUI.name(),'player-home'));
    if(walking){
      const origin=this._walkSession?.origin;
      if(origin){
        const q={id:'walk-origin',name:T('walk_origin'),x:origin.x,y:origin.y};
        this.walkMenuTargets.set(q.id,q);select.add(new Option(q.name,q.id));
      }
      const distance=q=>Math.hypot(q.x-pose.x,q.y-pose.y);
      const group=(label,targets,limit)=>{
        const list=document.createElement('optgroup');list.label=T(label);
        targets.sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id));
        for(const [i,target] of targets.entries()){
          if(i>=limit&&target.id!==current)continue;
          this.walkMenuTargets.set(target.id,target);
          const metres=Math.round(WorldScale.toMetres(distance(target)));
          list.append(new Option(target.name+' · ≈'+metres+' m',target.id));
        }
        if(list.children.length)select.append(list);
      };
      const buildings=[];
      for(const b of this.g.buildings){
        const def=BUILDINGS[b.type];
        if(!def||b.state==='build'||def.cat==='deco')continue;
        const entry=this.r.entranceOf(b);
        const point=entry?{x:entry.ax,y:entry.ay}:this.r.doorOf(b);
        buildings.push({id:'building:'+b.id,name:pick(def.name)+' #'+b.id,x:point.x,y:point.y,building:b});
      }
      group('walk_buildings',buildings,Infinity);
      const stops=Drivers.walkingPlatforms();
      for(const st of TRAM_STOPS)if(st.n)stops.push({...st,id:'tram:'+st.x+','+st.y,kind:'tram'});
      const platforms=[];
      for(const st of stops){
        if(st.x<0||st.y<0||st.x>=GRID||st.y>=GRID)continue;
        const stairs=StreetGeometry.platformPaths(st)?' · '+T('walk_stairs'):'';
        const name=T('ride_'+st.kind)+' '+st.n+' · '+st.nums.join(', ')+stairs;
        platforms.push({id:'platform:'+st.id,name,x:st.x,y:st.y,kind:st.kind});
      }
      const outer=Sofia3D.outerDestinations;
      if(outer){
        const tile=m=>48+m/WorldScale.metresPerTile;
        const places=[];
        for(const [a,b,bg,en] of outer.places){
          const x=tile(a),y=tile(b);
          if(x<OuterStreets.min||y<OuterStreets.min||x>=OuterStreets.max||y>=OuterStreets.max)continue;
          places.push({id:'district:'+a+','+b,name:LANG==='en'&&en?en:bg,x,y});
        }
        // Keep the full set of neighbourhoods available for cross-city trips.
        group('walk_districts',places,Infinity);
        for(const [a,b,n,types] of outer.stops){
          const x=tile(a),y=tile(b);
          if(!n||OuterStreets.central(x,y)||x<OuterStreets.min||y<OuterStreets.min||
             x>=OuterStreets.max||y>=OuterStreets.max)continue;
          const modes=types.map(t=>({'0':'ride_tram','3':'ride_bus','11':'ride_trolleybus'})[t]).filter(Boolean);
          if(modes.length)platforms.push({id:'platform:outer:'+a+','+b,name:modes.map(k=>T(k)).join(' / ')+' '+n,x,y});
        }
      }else select.add(new Option(T('walk_load_city'),'load-city'));
      group('walk_platforms',platforms,16);
    }
    for(const place of PLACES){
      const tile=geoToTile(place.lat,place.lon);
      if(!tile)continue;
      if(tile.x<1||tile.y<1||tile.x>=GRID-1||tile.y>=GRID-1){
        if(!walking||!Sofia3D.outerDestinations||tile.x<OuterStreets.min||tile.y<OuterStreets.min||
          tile.x>=OuterStreets.max||tile.y>=OuterStreets.max)continue;
      }
      const option=document.createElement('option');option.value=place.id;
      option.textContent=typeof place.name==='string'?place.name:(place.name[LANG]||place.name.en||place.id);
      this.walkMenuTargets.set(place.id,{id:place.id,name:option.textContent,x:tile.x,y:tile.y,place});
      select.append(option);
    }
    select.dataset.language=LANG;select.dataset.revision=revision;
    if(current&&[...select.options].some(o=>o.value===current))select.value=current;
    else if(walking&&current.startsWith('building:'))SofiaWalk.clearNavigation();
  },

  bindWalkGamepad(){
    const session=this._walkSession;
    if(!session)return;
    session.pad=this.walkGamepad&&typeof navigator.getGamepads==='function'?
      WalkCamera.createGamepad(()=>navigator.getGamepads(),()=>{
        const focus=document.activeElement;
        return this._walkSession===session&&Sofia3D.firstPerson&&!this.modals&&
          !document.hidden&&document.hasFocus()&&!focus?.isContentEditable&&
          !focus?.closest?.('input,textarea,select')&&!SofiaWalk.room?.screen;
      }):null;
    SofiaWalk.setController(session.pad);
  },

  // Render the optional inscription from the virtual street name and the
  // same Sofia clock used by the apartment. The unlabelled source stays
  // intact so changing the checkbox never samples a different game frame.
  paintPostcard(target,source,street,day){
    target.width=source.width;target.height=source.height;
    const c=target.getContext('2d',{alpha:false});
    c.drawImage(source,0,0);
    if(!day)return;
    const w=target.width,h=target.height,unit=Math.max(1,Math.min(w,h)/24);
    const shade=c.createLinearGradient(0,h-4.9*unit,0,h);
    shade.addColorStop(0,'rgba(12,9,24,0)');shade.addColorStop(1,'rgba(12,9,24,.92)');
    c.fillStyle=shade;c.fillRect(0,h-4.9*unit,w,4.9*unit);
    c.fillStyle='#ffcb74';c.fillRect(unit,h-3.15*unit,unit*1.9,.12*unit);
    c.font='700 '+unit+'px Nunito, sans-serif';c.fillStyle='#fff5e3';
    c.fillText(street||'София',unit,h-1.83*unit,w-2*unit);
    c.font='600 '+(.58*unit)+'px Nunito, sans-serif';c.fillStyle='#ffdb9d';
    c.fillText('SofiaNights   ·   '+day,unit,h-.78*unit,w-2*unit);
  },

  openPostcard(){
    const session=this._walkSession;
    if(!session||!Sofia3D.firstPerson||SofiaWalk.ride||SofiaWalk.room||this.modals)return;
    this._walkManualInputs?.clear();SofiaWalk.suspend();
    const close=this.modal({title:T('postcard_title'),body:
      '<div class="postcard"><canvas hidden role="img"></canvas><div role="status"></div>'+
      '<label><input type="checkbox" disabled> '+T('postcard_caption')+'</label>'+
      '<div class="row-actions"><button type="button" class="act" disabled>'+T('postcard_retake')+'</button>'+
      '<a class="act primary" hidden>'+T('postcard_save')+'</a></div></div>',
      actions:[{label:T('cancel')}]});
    const body=$('#modal-root .modal-back:last-child .postcard'),dialog=body.closest('.modal');
    dialog.classList.add('walk-guide-modal','postcard-dialog');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label',T('postcard_title'));
    const exit=dialog.querySelector('.m-close');
    exit.setAttribute('aria-label',T('cancel'));exit.focus({preventScroll:true});
    const preview=body.querySelector('canvas'),status=body.querySelector('[role=status]'),
      labels=body.querySelector('input'),retake=body.querySelector('button'),save=body.querySelector('a');
    // Android's native WebView has no blob download handler. Keep preview
    // and retakes available there without handing a blob URL to navigation.
    const downloadable=!window.AndroidHeading&&!window.AndroidSteps&&!/; wv\)/i.test(navigator.userAgent)&&
      'download' in save&&typeof preview.toBlob==='function'&&typeof URL.createObjectURL==='function';
    const current=()=>session===this._walkSession&&body.isConnected&&Sofia3D.firstPerson;
    const abort=new AbortController();
    let serial=0,source=null,street='',day='',file='',url=null;
    const release=()=>{
      if(url)URL.revokeObjectURL(url);
      url=null;save.hidden=true;save.removeAttribute('href');
    };
    // Back in the Android shell removes the modal node directly.
    const observer=new MutationObserver(()=>{
      if(body.isConnected)return;
      observer.disconnect();abort.abort();release();source=null;
      preview.width=preview.height=0;
      if(session.closePostcard===dismiss)delete session.closePostcard;
      if(session===this._walkSession)$('#walk-guide').focus({preventScroll:true});
    });
    observer.observe($('#modal-root'),{childList:true});
    const dismiss=()=>{if(body.isConnected)close();};
    session.closePostcard=dismiss;
    function failed(){
      status.textContent=T('postcard_failed');retake.disabled=false;
    }
    const show=()=>{
      const generation=++serial;
      release();
      if(!current()||!source)return;
      try{
        this.paintPostcard(preview,source,street,labels.checked?day:null);
        preview.hidden=false;preview.setAttribute('aria-label',street||T('postcard_title'));
        status.textContent=T(downloadable?'postcard_local':'postcard_preview');
        if(!downloadable)return;
        // Encode first, then expose a real link so download requires its
        // own user gesture even on browsers with short activation windows.
        preview.toBlob(blob=>{
          if(!current()||generation!==serial)return;
          if(!blob){failed();return;}
          try{
            url=URL.createObjectURL(blob);
            save.download=file;save.href=url;save.hidden=false;
          }catch(e){failed();}
        },'image/png');
      }catch(e){failed();}
    };
    const capture=async()=>{
      if(!current()||SofiaWalk.room||SofiaWalk.ride)return;
      serial++;release();source=null;preview.hidden=true;
      labels.disabled=retake.disabled=true;
      status.textContent=T('postcard_loading');
      try{
        const frame=await Sofia3D.captureStreetFrame(abort.signal);
        if(!current())return;
        if(!frame){failed();return;}
        const pose=SofiaWalk.pose,stamp=Date.now();
        source=frame;street=StreetGeometry.namedStreet(pose.x,pose.y)||'';
        day=Apartment.time(stamp)[0];file='SofiaNights-'+stamp+'.png';
        labels.disabled=retake.disabled=false;
        show();
      }catch(e){if(current())failed();}
    };
    labels.onchange=show;retake.onclick=capture;capture();
  },

  // The guide uses the same ID registry as the route picker. Only an
  // expanded platform requests a snapshot, matched by coordinates and mode.
  openWalkGuide(){
    if(!Sofia3D.firstPerson||SofiaWalk.ride||SofiaWalk.room||this.modals)return;
    const session=this._walkSession;
    this._walkManualInputs?.clear();SofiaWalk.suspend();
    delete $('#walk-view-destination').dataset.revision;
    this.refreshWalkDestinations();
    const p=SofiaWalk.pose,selected=p.navigation?.id;
    const distance=q=>Math.hypot(q.x-p.x,q.y-p.y);
    const targets=[...this.walkMenuTargets.values()].sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id));
    const close=this.modal({title:T('walk_guide'),sub:T('walk_guide_help'),
      body:'<div class="walk-guide-content"></div>',
      actions:[{label:T('close'),cls:'primary'}]});
    const body=$('#modal-root .modal-back:last-child .walk-guide-content'),dialog=body.closest('.modal');
    dialog.classList.add('walk-guide-modal');dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-label',T('walk_guide'));
    const add=(parent,tag,text)=>{
      const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
    };
    const toggle=(key,name,checked,apply)=>{
      const label=add(body,'label',T(key)),check=document.createElement('input');
      check.type='checkbox';check.checked=checked;label.prepend(check);
      check.onchange=()=>{
        apply(check.checked);
        try{window.localStorage.setItem('sofianights.preference.'+name+'.v1',check.checked?'1':'0');}catch(e){}
        this.refreshFirstPerson();
      };
    };
    const photo=add(body,'button',T('walk_photo'));
    photo.type='button';photo.className='act primary';photo.id='walk-postcard';
    photo.onclick=()=>{close();this.openPostcard();};
    toggle('walk_map','walkMap',!!this.walkMap,v=>{this.walkMap=v;this.walkMapAt=0;});
    add(body,'small',T('walk_map_help'));
    toggle('walk_avoid','avoidCrossings',SofiaWalk.avoidCrossings,v=>SofiaWalk.setAvoidCrossings(v));
    add(body,'small',T('walk_avoid_help'));
    const panel=$('#walk-view');
    toggle('walk_left_hand','moveRight',panel.classList.contains('move-right'),v=>panel.classList.toggle('move-right',v));
    if(typeof navigator.getGamepads==='function'){
      toggle('walk_gamepad','gamepad',!!this.walkGamepad,v=>{this.walkGamepad=v;this.bindWalkGamepad();});
      add(body,'small',T('walk_pad_help'));
    }
    const recenter=add(body,'button',T('walk_recenter'));
    recenter.type='button';recenter.className='act';
    recenter.onclick=()=>{close();SofiaWalk.recenter();this.refreshFirstPerson();};
    const group=(key,list)=>{
      if(!list.length)return;
      add(body,'h3',T(key));
      for(const q of list){
        const row=add(body,'details','');
        const summary=add(row,'summary',q.name);
        add(summary,'small',T('walk_direct',{n:Math.round(WorldScale.toMetres(distance(q)))}));
        if(selected===q.id&&p.navigation.reachable&&!p.navigation.arrived){
          const n=Math.ceil(WorldScale.toMetres(p.navigation.remaining));
          const seconds=Math.ceil(n/WorldScale.manualWalkMetresPerSecond);
          const time=seconds>=60?Math.ceil(seconds/60)+' min':seconds+' s';
          add(row,'p',T('walk_duration',{n,time}));
        }
        if(q.place)add(row,'p',pick(q.place.fact));
        if(q.building){
          const b=q.building,d=BUILDINGS[b.type];
          add(row,'p',T('level')+' '+b.level+' · '+pick(d.desc));
          if(d.fact&&pick(d.fact)!==pick(d.desc))add(row,'p',pick(d.fact));
        }
        if(q.id.startsWith('platform:')){
          const rows=add(row,'div','');
          row.ontoggle=()=>{
            if(!row.open||!row.isConnected)return;
            const result=q.kind==='tram'?Trams.nextAt(q.x,q.y,.01):q.kind?Drivers.roadArrivals(q.x,q.y,q.kind):null;
            // Do not attribute another stop's arrivals to an unserved stop.
            if(result?.stop?.x===q.x&&result.stop.y===q.y){
              rows.innerHTML=result.eta.map(transitEtaRow).join('')||T('transit_no_arrivals');
            }else rows.textContent=T('transit_eta_unavailable');
          };
        }
        if(q.id.startsWith('district:'))add(row,'p',T('walk_guide_district'));
        const button=add(row,'button',T(selected===q.id?'walk_clear_route':'walk_start_route'));
        button.type='button';button.className='act primary';
        button.onclick=()=>{
          close();
          if(this._walkSession!==session||!Sofia3D.firstPerson||SofiaWalk.ride||SofiaWalk.room)return;
          this.refreshWalkDestinations();
          this.setWalkDestination(selected===q.id?'':q.id);
          $('#walk-view-destination').blur();
          $('#walk-guide').focus({preventScroll:true});
        };
        if(selected===q.id)row.open=true;
      }
    };
    const current=this.walkMenuTargets.get(selected);
    if(current)group('walk_current_route',[current]);
    const remaining=targets.filter(q=>q.id!==selected);
    group('walk_buildings',remaining.filter(q=>q.building).slice(0,6));
    group('walk_platforms',remaining.filter(q=>q.id.startsWith('platform:')).slice(0,5));
    group('walk_landmarks',remaining.filter(q=>q.place).slice(0,6));
    dialog.querySelector('.m-close').setAttribute('aria-label',T('close'));
    dialog.querySelector('.m-close').focus({preventScroll:true});
  },

  setWalkDestination(id){
    if(id==='load-city'){
      const select=$('#walk-view-destination');
      select.value=SofiaWalk.pose.navigation?.id||'';
      select.disabled=true;
      Sofia3D.loadWalkingMap().then(()=>this.refreshFirstPerson()).catch(()=>this.toast(T('city_failed'),'bad'))
        .finally(()=>{select.disabled=false;});
      return true;
    }
    $('#walk-view-destination').value=id;
    if(id==='player-home')return ApartmentUI.route(this.g,this.r);
    if(!id){SofiaWalk.clearNavigation();this.refreshFirstPerson();return false;}
    const local=this.walkMenuTargets?.get(id);
    if(local){
      const reachable=SofiaWalk.navigateTo(local);
      this.refreshFirstPerson();return reachable;
    }
    return false;
  },

  initMotionPreference(){
    if(this._walkMotionInitialized)return;
    let systemDefault=false;
    try{systemDefault=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){}
    let storage=null;try{storage=window.localStorage;}catch(e){}
    try{
      SofiaWalk.setAvoidCrossings(storage?.getItem('sofianights.preference.avoidCrossings.v1')==='1');
      this.walkMap=storage?.getItem('sofianights.preference.walkMap.v1')==='1';
      this.walkGamepad=storage?.getItem('sofianights.preference.gamepad.v1')==='1';
      $('#walk-view').classList.toggle('move-right',storage?.getItem('sofianights.preference.moveRight.v1')==='1');
    }catch(e){}
    try{SofiaWalk.setSensitivity(Number(storage?.getItem('sofianights.preference.lookSpeed.v1')));}catch(e){}
    SofiaWalk.setReducedMotion(WalkCamera.loadReducedMotionPreference(storage,systemDefault));
    this._walkMotionInitialized=true;
  },

  // Landscape also folds navigation. Portrait always keeps routes visible.
  // Share the expanded state so rotating the device preserves open controls.
  setWalkOptions(open){
    $('#walk-view').classList.toggle('expanded',open);
    for(const id of ['options','settings']){
      const button=$('#walk-view-'+id);
      button.setAttribute('aria-expanded',String(open));
      const label=T(open?'walk_less':'walk_options');
      if(button.textContent!==label)button.textContent=label;
    }
    $('#walk-view-settings').setAttribute('aria-label',T(open?'walk_settings_close':'walk_settings_open'));
  },

  enterFirstPerson(){
    if(Sofia3D.firstPerson)return;
    if(this.buildType)this.cancelBuild();
    this.closeSheet();
    if(!Sofia3D.running&&!this.open3D())return;
    this.initMotionPreference();
    if(!Sofia3D.enterFirstPerson()){this.toast(T('walk_no_space'),'bad');return;}
    delete $('#walk-view-destination').dataset.revision;
    document.body.classList.add('first-person');
    this.setWalkOptions(false);
    $('#walk-view').hidden=false;
    const spawn=SofiaWalk.pose;
    const session=this._walkSession={origin:{x:spawn.x,y:spawn.y}};
    // Retain a selected destination, never a path through potentially edited
    // streets. Include distant stops outside the nearest-16 menu shortcut.
    const saved=this._walkSelection;
    this._walkSelection=null;
    if(saved?.city===this.g){
      session.restoring=saved.id;
      if(saved.id==='walk-origin')session.origin=saved.origin;
      this.refreshWalkDestinations();
      delete session.restoring;
      if(saved.id==='player-home'||this.walkMenuTargets?.has(saved.id))this.setWalkDestination(saved.id);
    }
    this.bindWalkGamepad();
    this._walkHeading=e=>{
      if(session!==this._walkSession||document.hidden||!Sofia3D.firstPerson)return;
      const deg=WalkCamera.browserHeading(e);
      if(deg!==null)SofiaWalk.heading(deg,'browser',performance.now());
    };
    this._walkStep=n=>{if(session===this._walkSession&&!document.hidden&&!this.modals&&Sofia3D.firstPerson)SofiaWalk.steps(n);};
    Steps.onStep=this._walkStep;
    window.addEventListener('deviceorientationabsolute',this._walkHeading);
    window.addEventListener('deviceorientation',this._walkHeading);
    try{
      if(window.AndroidHeading&&AndroidHeading.available())window.SofiaWalk.startNative(AndroidHeading);
      else if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function')
        DeviceOrientationEvent.requestPermission().catch(()=>{});
    }catch(e){/* drag-to-look remains available */}
    this.refreshFirstPerson();
  },

  // Back dismisses one layer. The explicit Exit button always restores
  // the overview immediately, even during navigation or a ride.
  backFirstPerson(){
    this._walkManualInputs?.clear();
    SofiaWalk.suspend();
    const options=$('#walk-view-options');
    const settings=$('#walk-view-settings');
    if(options.getAttribute('aria-expanded')==='true'&&(options.offsetWidth||settings.offsetWidth)){
      this.setWalkOptions(false);
      (options.offsetWidth?options:settings).focus({preventScroll:true});
    }else if(SofiaWalk.waiting){
      SofiaWalk.board(SofiaWalk.waiting.id);
    }else if(SofiaWalk.room?.area){
      ApartmentUI.back();
    }else if(SofiaWalk.room){
      SofiaWalk.leaveRoom();
    }else if(!SofiaWalk.ride&&SofiaWalk.pose.navigation){
      SofiaWalk.clearNavigation();
      $('#walk-view-destination').value='';
    }else{
      this.exitFirstPerson();
      return;
    }
    this.refreshFirstPerson();
  },

  exitFirstPerson(){
    if(this._walkSession){
      const id=SofiaWalk.pose.navigation?.id;
      this._walkSelection=id?{city:this.g,id,origin:this._walkSession.origin}:null;
    }
    this._walkSession?.closePostcard?.();
    this._walkSession=null;
    const map=$('#walk-map');if(map)map.hidden=true;
    this.walkMapAt=0;
    this.walkMenuTargets=null;this.walkMenuOrigin=null;this.walkAnnouncement=null;this.walkStreet=null;
    $('#walk-announcement').textContent='';
    if(this._walkManualInputs)this._walkManualInputs.clear();
    if(this._walkHeading){
      window.removeEventListener('deviceorientationabsolute',this._walkHeading);
      window.removeEventListener('deviceorientation',this._walkHeading);this._walkHeading=null;
    }
    if(Steps.onStep===this._walkStep)Steps.onStep=null;
    this._walkStep=null;
    window.SofiaWalk.stopNative();
    try{if(window.AndroidHeading)AndroidHeading.stop();}catch(e){}
    Sofia3D.exitFirstPerson();
    document.body.classList.remove('first-person');
    const panel=$('#walk-view');if(panel)panel.hidden=true;
    // Keep an explicitly enabled pedometer running; mode exit is not reward consent revocation.
  },

  refreshFirstPerson(){
    if(!Sofia3D.firstPerson)return;
    this.refreshWalkDestinations();
    $('#walk-view').setAttribute('aria-label',T('first_person'));
    this.setWalkOptions($('#walk-view').classList.contains('expanded'));
    $('#walk-view-forward').setAttribute('aria-label',T('walk_forward'));
    $('#walk-view-back').setAttribute('aria-label',T('walk_backward'));
    $('#walk-view-compass').setAttribute('aria-label',T('walk_compass'));
    $('#walk-view-exit').textContent=T('walk_exit');
    $('#walk-view-hint').textContent=T(this._walkSession?.pad?.connected?'walk_pad_active':
      window.matchMedia?.('(pointer:fine)').matches?'walk_keyboard_hint':'walk_hint');
    const p=SofiaWalk.pose;
    const deg=(Math.round(p.heading*180/Math.PI)+360)%360;
    const source=p.follow&&p.source!=='manual'&&performance.now()-p.sensorTime<3000?T('walk_heading_sensor'):T('walk_heading_manual');
    const reasonKey=(p.blockedReason||'obstacle').replace(/-/g,'_');
    const wait=reasonKey==='crossing_traffic'?T('walk_wait_crossing'):reasonKey==='vehicle'?T('walk_wait_vehicle'):'';
    const reason=p.blocked?(wait||T('walk_blocked')+' ('+T('walk_blocked_'+reasonKey)+')'):'';
    const status=source+' · '+deg+'°'+(reason?' · '+reason:'');
    const room=SofiaWalk.room,entry=room?.entry||SofiaWalk.entrance,door=$('#walk-door');
    const ride=SofiaWalk.ride,waiting=SofiaWalk.waiting,car=ride||waiting||SofiaWalk.boardable;
    const message=SofiaWalk.takeRideMessage();
    if(message)this.toast(T('ride_'+message),'info');
    door.hidden=!entry&&!car;door.disabled=!!ride?.requested;
    door.dataset.vehicle=car?.id||'';
    for(const id of ['forward','back'])$('#walk-view-'+id).disabled=!!ride;
    if(car){
      const key=ride?(ride.requested?'requested':'stop'):waiting?'cancel':car.stop?'board':'wait';
      door.textContent=T('ride_'+key)+' · '+T('ride_'+car.kind)+' '+car.num;
    }
    else if(room?.area)door.textContent=ApartmentUI.backLabel(room);
    else if(entry)door.textContent=T(room?'walk_leave':'walk_enter')+' · '+BUILDINGS[entry.b.type].name[LANG];
    const nearest=room?'':StreetGeometry.namedStreet(p.x,p.y)||'';
    // Keep the current street across small sideways corrections at a corner.
    const old=this.walkStreet;
    if(!old||!nearest||old.name===nearest||Math.hypot(p.x-old.x,p.y-old.y)>.15)
      this.walkStreet={name:nearest,x:p.x,y:p.y};
    const street=this.walkStreet.name;
    const streetEl=$('#walk-view-street');if(streetEl.textContent!==street)streetEl.textContent=street;streetEl.hidden=!street;
    const el=$('#walk-view-status');if(el.textContent!==status)el.textContent=status;
    el.classList.toggle('obstructed',!!reason);
    const routeEl=$('#walk-view-route'),nav=room||ride?null:p.navigation;
    $('#walk-guide').disabled=!!(room||ride);
    let spoken=reason||source,token=reason||source;
    if(ride){
      // Stay readable while looking out a side window, away from the onboard display.
      const here=ride.stop&&ride.currentStop;
      const name=here?(LANG==='en'&&ride.currentStopEn||here):(LANG==='en'&&ride.nextStopEn||ride.nextStop);
      const cue=name?T(here?'ride_here':'ride_next')+' · '+name:T('ride_unknown');
      routeEl.hidden=false;
      if(routeEl.textContent!==cue)routeEl.textContent=cue;
      spoken=T('ride_'+ride.kind)+' '+ride.num+' · '+cue+(ride.requested?' · '+T('ride_requested'):'');
      token=ride.id+'/'+ride.visits+'/'+spoken;
    }else if(!nav){routeEl.hidden=true;routeEl.textContent='';}
    else{
      const place=PLACES.find(q=>q.id===nav.id);
      const navName=place?(typeof place.name==='string'?place.name:(place.name[LANG]||place.name.en||place.id)):(this.walkMenuTargets?.get(nav.id)?.name||nav.name);
      routeEl.hidden=false;
      let instruction;
      if(nav.planning)instruction=T('walk_planning');
      else if(!nav.reachable)instruction=T(SofiaWalk.avoidCrossings?'walk_avoid_none':'walk_route_unavailable');
      else if(nav.arrived)instruction=T('walk_route_arrived');
      else if(p.blocked&&wait)instruction=wait;
      else{
        const turn=Math.atan2(Math.sin(nav.bearing-p.heading),Math.cos(nav.bearing-p.heading));
        const metres=d=>Math.max(1,Math.round(WorldScale.toMetres(d)));
        const cue=angle=>T(Math.abs(angle)>2.7?'walk_route_back':angle<0?'walk_route_left':'walk_route_right');
        const next=nav.maneuver;
        instruction=Math.abs(turn)>=.38?cue(turn):next&&metres(next.distance)<=100?
          T('walk_route_in',{n:metres(next.distance),turn:cue(next.angle)}):T('walk_route_straight');
        instruction+=' · '+metres(nav.remaining)+' m';
      }
      const message=navName+' · '+instruction;
      if(routeEl.textContent!==message)routeEl.textContent=message;
      if(!reason){
        spoken=message;
        // Speak a turn change once. A degree or metre update is visual only.
        token=nav.id+' · '+instruction.replace(/[0-9]+/g,'');
      }
    }
    const last=this.walkAnnouncement,now=performance.now();
    const map=$('#walk-map');
    if(map){
      const show=this.walkMap&&!room&&!ride&&!document.hidden;
      if(show&&(map.hidden||now>=(this.walkMapAt||0))){
        WalkMap.paint(map,p,SofiaWalk.mapPath(5),this.g,this.walkMenuTargets,Sofia3D.nearbyOuterStreets,LANG==='bg'?'С':'N');
        this.walkMapAt=now+150;
      }
      map.hidden=!show;
    }
    if(!this.modals&&!document.hidden&&(!last||token!==last.token&&now-last.at>=1600)){
      this.walkAnnouncement={token,at:now};
      $('#walk-announcement').textContent=spoken;
    }
    $('#walk-view-steps').textContent=T(Steps.on?'walk_steps_off':'walk_steps_on');
    $('#walk-view-compass').setAttribute('aria-pressed',String(p.follow));
    $('#walk-view-sensitivity').textContent=T('walk_sensitivity')+' '+Math.round(p.sensitivity*100)+'%';
    const motion=$('#walk-view-motion');motion.textContent=T(p.reducedMotion?'walk_motion_on':'walk_motion_off');motion.setAttribute('aria-label',T('walk_motion_label'));motion.setAttribute('aria-pressed',String(p.reducedMotion));
  },

  openMusicCredits() {
    const rows = TRACKS.map(t =>
      `<div class="m-sub" style="text-align:left;line-height:1.45;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.07)">
         <b style="opacity:.95">${t.title}</b><br>
         <span style="opacity:.62">${t.artist} · ${t.license}</span>
       </div>`).join('');
    this.modal({
      title: T('music_credits'),
      body: `<div class="m-sub" style="text-align:left;opacity:.62;line-height:1.45">${T('music_credits_note')}</div>${rows}
        <div class="m-sub" style="margin-top:10px;opacity:.45;font-size:11px">city and tram beds: USC Cinema / Sunset Editorial, CC0</div>`
    });
  },

  setLang() {
    this.renderCats();
    this.renderCards();
    this.refreshHUD();
    const cityChip = $('#city-chip');
    cityChip.setAttribute('aria-label', T('citizen_activity_open'));
    cityChip.title = T('citizen_activity_open');
    $('#btn-sound').innerHTML = this.g.soundOn ? I.sound : I.mute;
    if (this.sheetB) this.renderSheet(this.sheetB);
    $('#btn-first-person').title=T('first_person');$('#btn-first-person').setAttribute('aria-label',T('first_person'));
    $('#walk-view-forward').setAttribute('aria-label',T('walk_forward'));
    $('#walk-view-back').setAttribute('aria-label',T('walk_backward'));
    $('#walk-view-compass').setAttribute('aria-label',T('walk_compass'));
    $('#walk-view-motion').setAttribute('aria-label',T('walk_motion_label'));
    $('#walk-view-exit').textContent=T('walk_exit');$('#walk-view-hint').textContent=T(window.matchMedia?.('(pointer:fine)').matches?'walk_keyboard_hint':'walk_hint');
    if(Sofia3D.firstPerson)this.refreshFirstPerson();
  },

  /* ---------------- landmark & level ---------------- */
  showLandmark(b) {
    const d = BUILDINGS[b.type];
    this.modal({
      title: pick(d.name),
      sub: T('landmark'),
      hero: thumb(b.type, 240, b.variant, b.level),
      body: `<div style="font-size:13px;line-height:1.55">${pick(d.desc)}</div>`,
      fact: pick(d.fact),
      actions: [{ label: T('ok'), cls: 'primary' }]
    });
    SFX.level();
    this.r.addBurst(b.x + b.w / 2, b.y + b.h / 2, '#ffd98a');
    this.afterChange();
  },
  onLevelUp(lv) {
    this.refreshHUD();
    this.renderCards();
    const unlocked = Object.values(BUILDINGS).filter(d => d.level === lv);
    this.modal({
      title: T('level_up', { n: lv }),
      sub: unlocked.length ? T('new_unlocks') : '',
      body: unlocked.map(d => `<div class="q-item">
          <div class="s-ic" style="width:44px;height:44px"><img src="${thumb(d.id, 72)}" style="width:40px;height:40px;object-fit:contain"></div>
          <div class="q-main"><div class="q-t">${pick(d.name)}</div><div class="q-d">${pick(d.desc)}</div></div>
        </div>`).join('') || `<div style="font-size:13px">${T('city_grew')}</div>`,
      actions: [{ label: T('ok'), cls: 'primary' }]
    });
  },

  /* ---------------- tutorial ---------------- */
  welcome() {
    const close = this.modal({
      title: 'SofiaNights',
      sub: LANG === 'bg' ? 'София след залез' : 'Sofia after sunset',
      hero: thumb('nevsky', 240),
      body: `<div style="font-size:13px;line-height:1.55">${T('tutorial_welcome_p')}</div>`,
      actions: [{ label: LANG === 'bg' ? 'Да строим' : "Let's build", cls: 'primary', onClick: () => { this.g.tutorial = 1; this.tutorial = 1; this.g.save(); } }]
    });
  },
  maybeTutorial(kind, b) {
    const g = this.g;
    if (this.tutorial === 1 && kind === 'placed' && b && BUILDINGS[b.type].cat === 'home') {
      this.tutorial = 2; g.tutorial = 2;
      this.toast(T('tutorial_turn_p'), 'info', 'clock');
      $('#end-turn').classList.add('ready');
      setTimeout(() => $('#end-turn').classList.remove('ready'), 12000);
    } else if (this.tutorial === 2 && kind === 'turn') {
      this.tutorial = 3; g.tutorial = 3;
      this.toast(T('tutorial_collect_p'), 'info', 'coins');
    } else if (this.tutorial === 3 && kind === 'collected' && b && BUILDINGS[b.type].cat === 'home') {
      this.tutorial = 4; g.tutorial = 4;
      this.setCat('prod');
      this.toast(T('tutorial_prod_p'), 'info', 'factory');
    } else if (this.tutorial === 4 && kind === 'placed' && b && b.type === 'bakery') {
      this.tutorial = 5; g.tutorial = 5;
      this.toast(T('tutorial_quest_p'), 'info', 'quest');
      $('#btn-quests').classList.add('pulse');
      setTimeout(() => $('#btn-quests').classList.remove('pulse'), 12000);
    } else if (this.tutorial === 5 && kind === 'quest') {
      this.tutorial = 6; g.tutorial = 6;
    }
    g.save();
  },

  explainRes(k) {
    const g = this.g;
    let title = T(k), body = '';
    if (k === 'coins') body = LANG === 'bg' ? 'Данъците от домовете пълнят хазната. Събирай ги редовно.' : 'Taxes from homes fill the treasury. Collect them often.';
    if (k === 'mats') body = LANG === 'bg' ? 'Дърво и камък от дъскорезници и каменоломни. Нужни за строеж.' : 'Timber and stone from sawmills and quarries. Needed to build.';
    if (k === 'food') body = LANG === 'bg' ? 'Баница, зеленчуци и мляко. Гладните граждани не са щастливи.' : 'Banitsa, vegetables and dairy. Hungry citizens are not happy.';
    if (k === 'rose') body = LANG === 'bg' ? 'Розовото масло е най-скъпият износ на София. Продава се за монети.' : 'Rose oil is Sofia\'s most valuable export. It sells for coins.';
    if (k === 'pop') body = LANG === 'bg' ? 'Жителите растат, когато има жилища, храна и щастие.' : 'Citizens grow when there are homes, food and happiness.';
    if (k === 'happy') body = LANG === 'bg' ? 'Щастието идва от услуги, паркове и забележителности — и от чистия въздух.' : 'Happiness comes from services, parks and landmarks — and clean air.';
    this.modal({ title, body: `<div style="font-size:13px;line-height:1.55">${body}</div>` });
  }
};
