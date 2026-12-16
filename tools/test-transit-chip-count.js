'use strict';const fs=require('fs'),path=require('path'),h=require('./traffic-fixture-harness');const live=fs.readFileSync(path.join(__dirname,'../game/js/live.js'),'utf8'),ui=fs.readFileSync(path.join(__dirname,'../game/js/ui.js'),'utf8'),i18n=fs.readFileSync(path.join(__dirname,'../game/js/i18n.js'),'utf8'),m=ui.match(/  refreshLiveTrams\(\) \{([\s\S]*?)\n  \},/);if(!m)throw Error('real UI method missing');const prefix=h.prefix.replace("let SofiaLive={covered:()=>false,list:()=>[]};",'');const f=`let fixtureTime=Date.now();Date.now=()=>fixtureTime;const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[]};Drivers.update(.05,R);const chip={hidden:true,innerHTML:'',classList:{toggle(){}},setAttribute(k,v){if(k==='aria-label')this.label=v;}};document.querySelector=()=>chip;const refresh=()=>{${m[1]}};const snap=()=>JSON.stringify({turn:g.turn,res:g.res,cars:Drivers.fleet.map(c=>[c.id,c.s]),buses:Drivers.buses.map(b=>[b.id,b.s]),trams:Trams.fleet});const results=[];function check(expected){let before=snap();for(const lang of ['en','bg']){LANG=lang;refresh();const status=SofiaLive.status(),fleet=Trams.list().length+Drivers.visibleBuses.length,shown=Number(chip.innerHTML.match(/<b class="wx-temp">(\\d+)<\\/b>/)?.[1]);if(status.source!==expected)throw Error('wrong source '+JSON.stringify(status));if(shown!==fleet)throw Error('chip count does not equal presented fleet '+JSON.stringify({expected,lang,shown,fleet}));const key=expected==='mixed'?'transit_mixed':expected==='stale'?'trams_stale':'trams_sim';if(!chip.label.includes(String(shown))||!chip.label.includes(T(key)))throw Error('accessibility label lacks displayed count or source');results.push({mode:expected,lang,shown,observed:status.count});}if(before!==snap())throw Error('chip refresh mutated simulation/economy');}check('sim');SofiaLive.HANDOFF_MS=0;SofiaLive.apply({rows:[{id:'tram:test',kind:'tram',num:'1',routeId:'TM1',lineKnown:true,x:10,y:10,bearing:0,observedAt:fixtureTime,speed:5,stopped:false,source:'live'}],coverage:new Set(['tram']),feedAt:fixtureTime},fixtureTime);check('mixed');SofiaLive.HANDOFF_MS=650;fixtureTime+=SofiaLive.MAX_AGE+1;check('stale');fixtureTime+=651;check('sim');return results;`;console.log(JSON.stringify(new Function(prefix+i18n+'\n'+live+'\n'+h.code+f)(),null,2));

// An empty board must not promise a simulated vehicle. A populated
// board exposes modal totals and observation age without widening the chip.
new Function('assert',i18n+`
const I={tram:''},chip={classList:{toggle(){}},setAttribute(k,v){this[k]=v;}};
const $=()=>chip,Trams={list:()=>[]},Drivers={visibleBuses:[]};
let st={source:'sim'};
const SofiaLive={status:()=>st};
const refresh=()=>{${m[1]}};
for(const lang of ['en','bg']){
 LANG=lang;
 Drivers.visibleBuses=[];st={source:'sim'};refresh();
 assert(chip.innerHTML.includes(T('transit_empty')));
 assert(!chip.innerHTML.includes(T('trams_sim')));
 Drivers.visibleBuses=[{kind:'bus'},{kind:'trolleybus'},{kind:'bus'}];
 st={source:'mixed',feedAt:Date.now()-10000};refresh();
 assert(chip.title.includes(T('transit_fleet',{trams:0,buses:2,trolley:1})));
 assert(chip['aria-label'].includes(T('transit_age',{n:10})));
}
`)(require('node:assert/strict'));
