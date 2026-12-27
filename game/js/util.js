'use strict';
/* ============================================================
   SofiaNights · utilities
   ============================================================ */
const TW = 64, TH = 32, HW = TW / 2, HH = TH / 2;
const GRID = 96;

// Geographic distance is independent of the deliberately stylised actor art.
// Centralise existing dimensions without migrating saves or changing road masks.
// Shared visual/collision layout for the open paths of small ornamental plots.
const GardenWalk = Object.freeze({
  halfWidth:.13,bedOffset:.18,bedHalfDepth:.045,treeBack:.14,benchBack:.12,
  matches:b=>!!b&&b.w===1&&b.h===1&&b.state!=='build'&&['garden','flowerbed','rosealley'].includes(b.type)
});
// The pavement of a plaza is traversable; its furniture layout is shared
// by rendering and first-person collision. Keep other plot types conservative.
const PlazaWalk = Object.freeze({
  matches:b=>!!b&&b.type==='square'&&b.w===2&&b.h===2&&b.state!=='build',
  layout(b){
    const w=b.w-.14,d=b.h-.14,cx=b.x+b.w/2,cz=b.y+b.h/2,n=b.variant||0;
    const items=[{kind:'fountain',n,x:cx,z:cz,scale:1.4}];
    for(const side of [-1,1]){
      items.push({kind:'bench',n:n+side,x:cx+side*w*.29,z:cz+d*.28,scale:1},
        {kind:'lamp',n:n+side,x:cx+side*w*.36,z:cz-d*.30,scale:1},
        {kind:'planter',n:n+side,x:cx+side*w*.36,z:cz+d*.30,scale:1},
        {kind:'bollard',n:n+side,x:cx+side*w*.12,z:b.y+b.h-.17,scale:1});
    }
    return items;
  }
});
const WorldScale = Object.freeze({
  metresPerTile:25, eyeHeight:.148, strideMetres:.75, walkingRadius:.075,
  // Manual virtual movement should respond promptly on touch screens; this is
  // presentation locomotion and does not change the real step reward ledger.
  // First-person art is deliberately much larger than geographic scale. A
  // faster presentation pace makes the held arrows visibly move on phones;
  // neither value is used by the real step reward ledger.
  manualWalkMetresPerSecond:16, manualTapMetres:4,
  manualTapWalkMetresPerSecond:16, stepWalkMetresPerSecond:3.6,
  // Shipped pedestrian meshes are normalized to unit height. Match their
  // street scale to the sedan/coach roof heights, not geographic metres.
  pedestrianMeshScale:.17,
  // The foot-center travel across each planted half-cycle averages .5336
  // normalized model units for the regular stride. Six coats use a shorter 16° swing.
  // Advancing the root by twice that span per full animation cycle keeps the
  // foot planted in world space while the gait phase advances by distance.
  pedestrianGaitCycleModelUnits:1.0672,
  coatGaitCycleModelUnits:.7435,
  shortStride(id){return /^ped-winter-(02|05|06|08|10|12)$/.test(id);},
  vehicleHeightFactors:Object.freeze({sedan:.75,hatch:.76,taxi:.80,police:.80,van:.96,semi:.91,bus:1.13,trolleybus:1.55,tram:1}),
  toTiles(m){return m/this.metresPerTile;},
  toMetres(t){return t*this.metresPerTile;},
  pedestrianGaitCycleTiles(height=1,short=false){
    const h=Number.isFinite(height)?Math.max(.5,Math.min(1.5,height)):1;
    return (short?this.coatGaitCycleModelUnits:this.pedestrianGaitCycleModelUnits)*this.pedestrianMeshScale*.96*h;
  },
  pedestrianWalkPhase(distanceTiles,height=1,short=false){
    return Number.isFinite(distanceTiles)?distanceTiles*Math.PI*2/this.pedestrianGaitCycleTiles(height,short):0;
  },
  vehicleHeightFactor(kind){return this.vehicleHeightFactors[kind]||this.vehicleHeightFactors.sedan;}
});

// Bounded, local-only frame telemetry. Separate wall frame intervals from
// synchronous JS/render submission cost (neither is a GPU execution timer).
const SofiaPerf=(()=>{
  function series(cap=240){
    const data=new Float64Array(cap);let n=0,i=0;
    return {
      add(v){if(!Number.isFinite(v)||v<0)return;data[i]=v;i=(i+1)%cap;n=Math.min(n+1,cap);},
      clear(){n=0;i=0;},
      summary(){
        if(!n)return {samples:0,mean:null,p50:null,p95:null,max:null};
        const a=Array.from(data.subarray(0,n)).sort((a,b)=>a-b);
        const round=v=>Math.round(v*100)/100;
        return {samples:n,mean:round(a.reduce((s,v)=>s+v,0)/n),p50:round(a[Math.ceil(n*.5)-1]),p95:round(a[Math.ceil(n*.95)-1]),max:round(a[n-1])};
      }
    };
  }
  const modes=new Map(),trafficStep=series();
  function get(mode){
    if(!modes.has(mode))modes.set(mode,{interval:series(),cpu:series(),last:null,frames:0,details:{}});
    return modes.get(mode);
  }
  function record(mode,at,cpu,details={}){
    const m=get(mode);
    if(m.last!==null&&at>m.last&&at-m.last<1000)m.interval.add(at-m.last);
    m.last=at;m.cpu.add(cpu);m.frames++;m.details=details;
  }
  function pause(mode){get(mode).last=null;}
  function reset(){modes.clear();trafficStep.clear();}
  function report(){
    const out={};
    for(const [k,v] of modes){
      const interval=v.interval.summary(),cpu=v.cpu.summary();
      out[k]={frames:v.frames,intervalMs:interval,cpuMs:cpu,fps:interval.mean>0?Math.round(1000/interval.mean*10)/10:null,...v.details};
    }
    const mem=typeof performance!=='undefined'&&performance.memory;
    return {modes:out,trafficStepMs:trafficStep.summary(),heapBytes:mem&&Number.isFinite(mem.usedJSHeapSize)?mem.usedJSHeapSize:null};
  }
  return {record,pause,reset,report,series,recordTrafficStep:trafficStep.add};
})();

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const now = () => performance.now();

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
/* a stable pseudo-random number for a tile. The multiply has to stay in
   int32: as a double it runs past 2^53 and the low bits — the ones that carry
   the spread — are lost, which flattened the top half of the range and left
   the scatter of trees and bushes with nothing to draw */
function hash2(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/* ---- colour helpers ---- */
function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function rgbHex(r, g, b) {
  const f = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + f(r) + f(g) + f(b);
}
function shade(hex, amt) { // amt -1..1
  const [r, g, b] = hexRgb(hex);
  if (amt >= 0) return rgbHex(lerp(r, 255, amt), lerp(g, 255, amt), lerp(b, 255, amt));
  return rgbHex(lerp(r, 0, -amt), lerp(g, 0, -amt), lerp(b, 0, -amt));
}
function mix(h1, h2, t) {
  const a = hexRgb(h1), b = hexRgb(h2);
  return rgbHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
}
function alpha(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/* ---- formatting ---- */
function fmt(n) {
  n = Math.floor(n);
  if (n >= 1e9) return (n / 1e9).toFixed(n % 1e9 === 0 ? 0 : 1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
function fmtTurns(n) {
  n = Math.max(0, Math.round(n));
  if (LANG === 'bg') return n === 1 ? '1 ход' : n + ' хода';
  return n === 1 ? '1 turn' : n + ' turns';
}

function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60), sec = s % 60;
  if (m < 60) return m + ':' + String(sec).padStart(2, '0');
  const h = Math.floor(m / 60);
  return h + 'h ' + (m % 60) + 'm';
}

/* ---- dom ---- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}
function on(node, ev, fn, opts) { node.addEventListener(ev, fn, opts); return () => node.removeEventListener(ev, fn, opts); }

/* ---- icons ---- */
const I = {
  coins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.2"/><path d="M15.4 8.3a4.3 4.3 0 1 0 0 7.4"/><path d="M7.2 10.9h5.6M7.2 13.1h5.6"/></svg>',
  mats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8.4 12 4l9 4.4-9 4.4z"/><path d="M3 8.4v7.2L12 20l9-4.4V8.4"/><path d="M12 12.8V20"/></svg>',
  food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15.5c2-2 4.5-2 6.5 0s4.5 2 6.5 0 3-1.6 3-1.6"/><path d="M4 11c2-2 4.5-2 6.5 0s4.5 2 6.5 0 3-1.6 3-1.6"/><path d="M4 19.5c2-2 4.5-2 6.5 0"/></svg>',
  rose: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12c-2.4 0-4.2-1.7-4.2-3.8S9.6 4.4 12 4.4s4.2 1.7 4.2 3.8S14.4 12 12 12z"/><path d="M12 12c1.7 0 3-1.2 3-2.7S13.7 6.6 12 6.6"/><path d="M12 12v8"/><path d="M12 16c-2.2 0-4-1.4-4-3.2"/><path d="M12 18.5c2.2 0 4-1.4 4-3.2"/></svg>',
  pop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.1"/><path d="M3.5 19.2c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.4" r="2.4"/><path d="M16.2 14.4c2.3.2 3.9 1.9 4.3 4.4"/></svg>',
  happy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.4"/><path d="M8.4 14.2c.9 1.5 2.2 2.3 3.6 2.3s2.7-.8 3.6-2.3"/><path d="M9.2 9.6h.01M14.8 9.6h.01"/></svg>',
  xp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3.6 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>',
  quest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a2 2 0 0 1 2 2v14l-7-3.5L5 20V6a2 2 0 0 1 2-2z"/><path d="M9 8.5h6M9 12h4"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m3.5 6.5 5-2 7 2.5 5-2v13l-5 2-7-2.5-5 2z"/><path d="M8.5 4.5v13M15.5 7v13"/></svg>',
  codex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5.5A2 2 0 0 1 6 3.5h6v17H6a2 2 0 0 1-2-2z"/><path d="M20 5.5a2 2 0 0 0-2-2h-6v17h6a2 2 0 0 0 2-2z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h9M17 17h3"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="15" cy="17" r="2"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 8.5a5 5 0 0 1 0 7M17.8 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
  hammer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 7 3-3 4 4-3 3"/><path d="m13 6-8.5 8.5a2.1 2.1 0 0 0 3 3L16 9"/><path d="M9.5 19.5 5 15"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.3"/><path d="M12 7.5V12l3 2"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4.8" y="10.5" width="14.4" height="9.5" rx="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20H4z"/><path d="M9.5 20v-5.5h5V20"/></svg>',
  factory: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3.5 20V10l5 3V10l5 3V8l7 4v8z"/><path d="M3.5 20h17"/><path d="M7 20v-3M11.5 20v-3M16 20v-3"/></svg>',
  service: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5 4.5 7v5.2c0 4.2 3.1 7.4 7.5 8.8 4.4-1.4 7.5-4.6 7.5-8.8V7z"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  park: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5v-6"/><path d="M12 14.5c-3.5 0-6-2.2-6-5.2 0-3.4 2.7-6.3 6-6.3s6 2.9 6 6.3c0 3-2.5 5.2-6 5.2z"/><path d="M9 20.5h6"/></svg>',
  road: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3.5 5.5 20.5M16 3.5l2.5 17M12 4.5v3M12 11v3M12 17.5v3"/></svg>',
  landmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3.5 9.5 12 4l8.5 5.5z"/><path d="M5.5 9.5v8M9.5 9.5v8M14.5 9.5v8M18.5 9.5v8"/><path d="M3.5 20.5h17"/></svg>',
  deco: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 14.2 9l5.8.4-4.5 3.8 1.4 5.6-4.9-3-4.9 3 1.4-5.6L4 9.4 9.8 9z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 13h9l1-13"/><path d="M10.5 10.5v6M13.5 10.5v6"/></svg>',
  upgrade: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5"/><path d="m6 11 6-6 6 6"/><path d="M4 20h16"/></svg>',
  move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18"/><path d="m8.5 6.5 3.5-3.5 3.5 3.5M8.5 17.5l3.5 3.5 3.5-3.5M6.5 8.5 3 12l3.5 3.5M17.5 8.5 21 12l-3.5 3.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.5M12 7.6h.01"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5 13.6 9l5.4 1.6-5.4 1.6L12 17.7l-1.6-5.5L5 10.6 10.4 9z"/><path d="M18.5 15.5 19.3 18l2.2.8-2.2.7-.8 2.5-.7-2.5-2.3-.7 2.3-.8z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
  water: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z"/></svg>',
  culture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 20V8l8-4 8 4v12"/><path d="M8.5 20v-6.5h7V20"/><path d="M3 20.5h18"/></svg>',
  health: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7.5-4.3-7.5-9.4A4.1 4.1 0 0 1 12 7.5a4.1 4.1 0 0 1 7.5 3.1C19.5 15.7 12 20 12 20z"/></svg>',
  tram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="3.5" width="13" height="14" rx="3"/><path d="M5.5 10.5h13M9 3.5V2.2h6v1.3"/><path d="M8.5 14h.01M15.5 14h.01"/><path d="M8 21l1.6-3.5M16 21l-1.6-3.5M4 21h16"/></svg>',
  transport: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14"/><circle cx="8.8" cy="19" r="1.6"/><circle cx="15.2" cy="19" r="1.6"/></svg>',
  snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.9 3.9 0 0 0 7 18z"/></svg>',
  rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.9 3.9 0 0 0 7 15z"/><path d="M9 18.5 8 21M13 18.5 12 21M17 18.5 16 21"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8.2 8.2 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.5z"/></svg>',
  fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9.5h9a3.2 3.2 0 0 0 .3-6.4 4.6 4.6 0 0 0-8.6-1"/><path d="M4.5 13.5h15M3.5 17h17M6.5 20.5h11"/></svg>',
  storm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14.5h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.9 3.9 0 0 0 7 14.5z"/><path d="m13 16-3 4.5h3.5L11 24"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5S4 15.9 4 10.4A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 3.1c0 5.5-8 10.1-8 10.1z"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 5h11l-2 3.5L17 12H6"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 8.5 4.6L12 12.2 3.5 7.6z"/><path d="m3.5 12 8.5 4.6 8.5-4.6"/><path d="m3.5 16.4 8.5 4.6 8.5-4.6"/></svg>',
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 8 4.4v9.2L12 21l-8-4.4V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21.5s7-6.2 7-11.3A7 7 0 0 0 5 10.2c0 5.1 7 11.3 7 11.3z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.4" r="1.9"/><path d="M11 21l1.8-5.2-2.4-2.4.9-4.2 3.2 2 2.5.9"/><path d="M9.6 9.6 7.2 12l.8 3.4"/><path d="M12.8 15.8 15.6 21"/></svg>',
  foot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.2c2 0 3.3 1.8 3.3 4.2 0 1.3-.3 2.3-.7 3.3-.3.9-.4 1.6-.4 2.4 0 1.5-.9 2.4-2.2 2.4S4.4 14.6 4.4 13.1c0-.8-.1-1.5-.4-2.4-.4-1-.7-2-.7-3.3 0-2.4 1.3-4.2 3.3-4.2Z"/><circle cx="16" cy="18.4" r="2.3"/><circle cx="10" cy="19.4" r="1.5"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3.5a5.5 5.5 0 0 0-3 10.1V15h6v-1.4A5.5 5.5 0 0 0 12 3.5z"/></svg>'
};
function icon(name, cls) { return `<span class="ic ${cls || ''}">${I[name] || ''}</span>`; }
