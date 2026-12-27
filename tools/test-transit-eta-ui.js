'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','game','js');
const ui=fs.readFileSync(path.join(root,'ui.js'),'utf8');
const i18n=fs.readFileSync(path.join(root,'i18n.js'),'utf8');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const fn=ui.match(/function transitEtaRow\(e\)\s*\{[\s\S]*?\n\}/)?.[0];
assert(fn,'transit ETA presentation helper missing');
const summary=ui.match(/function trafficSummary\(snapshot\)\s*\{[\s\S]*?\n\}/)?.[0];
assert(summary&&ui.includes('trafficSummary(Drivers.trafficSnapshot())'),'missing traffic snapshot');
const {prefix,code}=require('./traffic-fixture-harness');
const snapshot=new Function(prefix+code+`
Drivers.fleet.push(...['queue','signal','junction','roundabout','crossing','tram','live-traffic','disconnected'].map(waitReason=>({waitReason,stuck:2})),
 {waitReason:'queue',stuck:.5},{waitReason:'queue',stuck:3,parking:{}},{waitReason:'queue',stuck:2,retiring:true});
const before=JSON.stringify(Drivers.fleet),result=Drivers.trafficSnapshot();
if(JSON.stringify(Drivers.fleet)!==before)throw Error('snapshot changed traffic');
return result;
`)();
require('node:assert/strict').deepEqual(snapshot,{active:9,queued:1,signals:1,yielding:5});
for(const lang of ['en','bg']){
  const ctx=vm.createContext({navigator:{language:lang}});
  vm.runInContext(i18n+`\nLANG='${lang}'; globalThis.t = T;`,ctx);
  const T=ctx.t;
  const panel=vm.runInNewContext(`(${summary})`,{T});
  const html=panel(snapshot);
  assert(panel({active:0})===''&&html.includes('9')&&html.includes('5')&&!html.includes('{')&&!html.includes('traffic_'),'traffic counts missing');
  assert(html.includes(lang==='en'?'Simulated':'Симулиран'),'simulation source missing');
  for(const key of ['transit_sim_estimate','transit_live_estimate','transit_stale_estimate','trams_stale','trams_stale_note','transit_about','transit_eta_unavailable'])
    assert(T(key)!==key,`${lang} missing ${key}`);
  const make=vm.runInNewContext(`(${fn})`,{T});
  for(const [waitReason,key] of [['rail-junction','rail'],['queue','queue'],['signal-window','signal'],
      ['road-crossing','crossing'],['tram','tram'],['alighting','passengers'],['junction','junction']]){
    const label=T('transit_wait_'+key),row={num:'12',waitReason,seconds:null};
    const html=make(row);
    assert(label!=='transit_wait_'+key&&html.includes(label)&&html.includes(T('transit_sim_wait'))&&html.includes(T('transit_eta_unavailable')),lang+' missing '+key);
    for(const override of [{live:true},{stale:true},{uncertain:true},{seconds:0},{seconds:44}])
      assert(!make({...row,...override}).includes(label),'stale wait displayed for '+key);
  }
  assert(!make({num:'12',seconds:null,waitReason:'<bad>'}).includes('<bad>'),'unrecognized wait reason leaked');
  const waiting={num:'12',seconds:null,waitReason:'rail-queue',railSection:'uasg'};
  const section=lang==='en'?'UASG':'УАСГ';
  assert(make(waiting).includes(section),'missing section for '+lang);
  for(const override of [{live:true},{stale:true},{uncertain:true},{seconds:0},{waitReason:'queue'}])
    assert(!make({...waiting,...override}).includes(section),'obsolete rail section');
  assert(!make({...waiting,railSection:'<bad>'}).includes('<bad>'),'unknown section leaked');
  const report={num:'12',live:true,reportedStop:'A <B>',seconds:null};
  const label=T('transit_reported_stop',{name:'A &lt;B&gt;'});
  assert(label.includes('A &lt;B&gt;')&&make(report).includes(label)&&
    make(report).includes(T('transit_eta_unavailable'))&&!make(report).includes('<B>'),'unsafe reported stop');
  for(const extra of [{live:false},{stale:true},{uncertain:true},{nextStop:'Confirmed'},{terminal:true}])
    assert(!make({...report,...extra}).includes(label),'reported stop overrides status or onward direction');
  const held=make({num:'12',seconds:12,live:true,uncertain:true,nextStop:'Rejected'});
  assert(held.includes(T('transit_held'))&&held.includes(T('transit_eta_unavailable'))&&!held.includes('Rejected')&&!held.includes(T('transit_live_estimate')),'untrusted ETA or direction');
  const stationary=make({num:'12',seconds:10,live:true,stopped:true});
  assert(T('transit_stopped_live')!=='transit_stopped_live'&&stationary.includes(T('transit_stopped_live'))&&
    stationary.includes(T('transit_eta_unavailable'))&&!stationary.includes('eta-time'),'stationary ETA');
  assert(make({num:'12',live:true,stopped:true,stale:true}).includes(T('transit_stale_estimate')),'stale source masked');
  const simulated=make({num:'12',seconds:12,live:false});
  assert(simulated.includes(T('transit_sim_estimate'))&&simulated.includes(T('transit_about',{time:'15 s'})),`${lang} simulated ETA is unlabeled or falsely precise: ${simulated}`);
  assert(simulated.includes('role="group"')&&simulated.includes('aria-label='),`${lang} simulated row lacks accessible group label`);
  const live=make({num:'18',seconds:20,live:true});
  assert(live.includes(T('transit_live_estimate'))&&live.includes(T('transit_about',{time:'20 s'})),`${lang} live-derived ETA is unlabeled: ${live}`);
  const spread={num:'12',seconds:80,upperSeconds:158,live:true};
  const delayed=make({...spread,noProgress:true,scheduledVehicles:0});
  assert(delayed.includes(T('transit_no_progress'))&&delayed.includes(T('transit_eta_unavailable'))&&
    delayed.includes(T('transit_schedule_count',{n:0}))&&!delayed.includes('eta-time'),'stationary speed spike');
  const scheduled=make({...spread,scheduledVehicles:2});
  assert(scheduled.includes('<small>'+T('transit_schedule_count',{n:2})+'</small>')&&
    scheduled.includes('2–3 min')&&!scheduled.includes('transit_schedule_count'),'timetable mixed with prediction');
  for(const scheduledVehicles of [undefined,null,-1,NaN,'<img>'])
    assert(make({...spread,scheduledVehicles})===make(spread),'invalid timetable count shown');
  assert(make(spread).includes('2–3 min'),'live estimate spread missing');
  assert(make({...spread,seconds:21,upperSeconds:44}).includes('25–45 s'),'short range rounding');
  for(const extra of [{stale:true},{uncertain:true},{stopped:true},{live:false},{upperSeconds:NaN}])
    assert(!make({...spread,...extra}).includes('2–3 min'),'invalid estimate spread');
  const aged=vm.runInNewContext(`(${fn})`,{T,Date:{now:()=>61000}})({num:'18',seconds:50,live:true,observedAt:1000});
  assert(aged.includes(T('transit_fix_age',{n:60}))&&!aged.includes('transit_fix_age'),'vehicle age missing');
  const stale=make({num:'18',seconds:35,stale:true});
  assert(stale.includes(T('transit_stale_estimate'))&&!stale.includes(T('transit_sim_estimate'))&&!stale.includes(T('transit_live_estimate')),`${lang} stale-position ETA was mislabeled: ${stale}`);
  const minute=make({num:'1',seconds:61,live:false});
  assert(minute.includes(T('transit_about',{time:'2 min'})),`${lang} longer ETA formatting changed: ${minute}`);
  const invalid=make({num:'1',seconds:NaN,live:false});
  assert(invalid.includes(T('transit_eta_unavailable'))&&!invalid.includes('0 s'),'nonfinite ETA fabricated an immediate arrival');
  for(const bad of [null,NaN,Infinity,-Infinity,-1]){
    const row=make({num:'1',seconds:bad,live:true});
    assert(row.includes(T('transit_eta_unavailable'))&&!row.includes('about 0 s'),'invalid ETA was not unavailable');
  }
  const hostile=make({num:'12"><img src=x onerror=alert(1)> &',seconds:10,live:false});
  assert(hostile.includes('12&quot;&gt;&lt;img src=x onerror=alert(1)&gt; &amp;')&&!hostile.includes('<img'),'feed-provided route label was not HTML escaped');
}
assert(/here\.eta\.map\(transitEtaRow\)/.test(ui),'transit modal bypasses localized estimate presentation');
assert(ui.includes("st.source==='stale'")&&ui.includes("T('trams_stale')")&&ui.includes("T('trams_stale_note')"),'stale feed status is not shown distinctly in the transit chip and panel');
console.log('Transit ETA UI contracts passed: English/Bulgarian live, stale and simulated labels, approximate five-second display, minute formatting and accessible row names.');

const details=ui.match(/function transitStopDetails\(mode,stop,peds,buses\)\s*\{[\s\S]*?\n\}/)?.[0];
assert(details,'missing stop inspector');
for(const lang of ['en','bg']){
  const ctx=vm.createContext({navigator:{language:lang}});
  vm.runInContext(i18n+`\nLANG='${lang}';globalThis.t=T;`,ctx);
  const T=ctx.t,stop={x:7,y:8};
  const Drivers={trafficSnapshot:area=>{
    assert(area.x===7&&area.y===8&&area.radius===4,'wrong local radius');
    return {active:11,queued:3,signals:2};
  }};
  const inspect=vm.runInNewContext(`(${details})`,{T,Drivers});
  const rider={transitLeg:'waiting',transitPlan:{boardStop:stop,runId:'a'}};
  const peds=[rider,{...rider,boarding:true},{...rider,gone:true},{...rider,transitLeg:'to-stop'},
    {...rider,transitPlan:{...rider.transitPlan,cancelled:true}},
    {...rider,transitPlan:{...rider.transitPlan,boardStop:{x:7,y:9}}}];
  const buses=[{kind:'bus',r:{id:'a'}}];
  const html=inspect('bus',stop,peds,buses);
  assert(html.includes(T('transit_queue',{n:1}))&&html.includes('100')&&!html.includes('transit_'),'waiting queue or local count');
  assert(inspect('trolleybus',stop,peds,buses).includes(T('transit_queue',{n:0})),'wrong mode');
  assert(inspect('tram',stop,peds,buses).includes(T('transit_queue_unknown')),'untracked riders shown as zero');
  const rail=vm.runInNewContext(`(${details})`,{T,Drivers,Trams:{passengerServices:()=>[{kind:'tram',r:{id:'a'}}]}});
  assert(rail('tram',stop,peds,[]).includes(T('transit_queue',{n:1})),'tram passenger not counted');
  const make=vm.runInNewContext(`(${fn})`,{T});
  const held=make({num:'12',seconds:12,live:true,uncertain:true,nextStop:'Rejected'});
  assert(held.includes(T('transit_held'))&&held.includes(T('transit_eta_unavailable'))&&!held.includes('Rejected')&&!held.includes(T('transit_live_estimate')),'untrusted ETA or direction');
  const row=make({num:'20',seconds:25,nextStop:'A & B <img>'});
  assert(row.includes('A &amp; B &lt;img&gt;')&&!row.includes('<img>'),'unsafe stop label');
  assert(make({num:1,stale:true}).includes(T('transit_unknown_direction')),'missing unknown direction');
}

new Function('assert',prefix+code+`
Drivers.build();
const e=Drivers.__roundTest().edges.find(e=>e.len>10&&!StreetGeometry.underground(e.road));
const car={kind:'sedan',e,s:1,lane:0,off:.07,stuck:2,waitReason:'queue'};
Drivers.fleet.splice(0,Drivers.fleet.length,car,{...car,s:7},{...car,s:3,waitReason:'signal'},
 {...car,s:2,retiring:true},{...car,s:2,stuck:.4});
const focus=Drivers.place(car),area={x:focus.x,y:focus.y,radius:4};
const before=Drivers.fleet.map(c=>[c.s,c.waitReason,c.stuck]);
const report=Drivers.trafficSnapshot(area),points=Drivers.queueLocations();
assert(report.active===3&&report.signals===1&&report.queued===1,'local counts');
assert(points.length===2&&points[0].x===focus.x&&points[0].height===VehicleGeometry.size(car.kind).h,'overlay positions');
points[0].x+=20;
assert(Drivers.place(car).x===area.x&&JSON.stringify(before)===JSON.stringify(Drivers.fleet.map(c=>[c.s,c.waitReason,c.stuck])),'overlay mutated traffic');
`)(assert);

// An empty fleet may still have mapped routes. Never advertise
// simulated arrivals just because the station index is populated.
const open=ui.match(/  openTrams\(\) \{([\s\S]*?)\n  \},/)[1];
const streets=ui.match(/function trafficStreetSummary\(rows\)\s*\{[\s\S]*?\n\}/)[0];
for(const lang of ['en','bg']){
 const ctx=vm.createContext({navigator:{language:lang}});
 vm.runInContext(i18n+`\nLANG='${lang}';globalThis.t=T;`,ctx);
 let official=false;
 const panel=vm.runInNewContext(`(function(){${open}})`,{
  T:ctx.t,SofiaLive:{officialOnly:()=>official,status:()=>({source:'sim',attrib:'fixture',
    ...(official?{official:{admitted:0,unadmitted:0,draining:0}}:{})})},
  Trams:{routes:[],list:()=>[]},Drivers:{visibleBuses:[],trafficSnapshot:()=>({})},
  Sofia3D:{walkPose:{x:1,y:2}},trafficSummary:()=>'',trafficStreetSummary:vm.runInNewContext('('+streets+')',{T:ctx.t}),
  document:{querySelector:()=>null}
 });
 let html;
 panel.call({modal:m=>{html=m.body;}});
 assert(html.includes(ctx.t('transit_empty_note'))&&!html.includes('transit-platform')&&
   !html.includes(ctx.t('trams_sim_note')),'empty fleet advertised service');
 assert(html.includes('class="transit-policy" aria-pressed="false"')&&html.includes(ctx.t('transit_choose_official')),'offline policy control');
 official=true;
 panel.call({modal:m=>{html=m.body;}});
 assert(html.includes('class="transit-policy" aria-pressed="true"')&&html.includes(ctx.t('transit_choose_offline'))&&
   html.includes(ctx.t('transit_official_unavailable'))&&!html.includes(ctx.t('trams_sim_note')),'official unavailable advertised simulated service');
}
new Function('check',prefix+code+`
for(const [n,stuck,waitReason='queue'] of [['A',3],['B',9],['A',4],['C',2],['D',1],['D',11,'signal'],['',15]]){
 Drivers.fleet.push({e:{road:{n}},waitReason,stuck});
}
check.deepEqual(Drivers.streetQueues(),[
 {street:'A',cars:2,longest:4},{street:'B',cars:1,longest:9},{street:'C',cars:1,longest:2}
]);
`)(require('node:assert/strict'));
