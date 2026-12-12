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
  const simulated=make({num:'12',seconds:12,live:false});
  assert(simulated.includes(T('transit_sim_estimate'))&&simulated.includes(T('transit_about',{time:'15 s'})),`${lang} simulated ETA is unlabeled or falsely precise: ${simulated}`);
  assert(simulated.includes('role="group"')&&simulated.includes('aria-label='),`${lang} simulated row lacks accessible group label`);
  const live=make({num:'18',seconds:20,live:true});
  assert(live.includes(T('transit_live_estimate'))&&live.includes(T('transit_about',{time:'20 s'})),`${lang} live-derived ETA is unlabeled: ${live}`);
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
