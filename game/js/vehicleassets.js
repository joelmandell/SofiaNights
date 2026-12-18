'use strict';
/* Original vehicle silhouette profiles. Variants alter appearance, never
   the shared VehicleGeometry road/collision half-extents. */
const SofiaVehicles=(()=>{
 const raw={
  sedan:[
   ['classic-saloon',.51,.73,.69,-.14,1,.084,.63,.18],
   ['executive-saloon',.56,.80,.72,-.10,.99,.088,.67,.12],
   ['compact-saloon',.49,.78,.70,-.06,1.04,.080,.61,.23],
   ['estate',.72,.90,.76,-.15,1.05,.087,.66,.15],
   ['sport-coupe',.48,.61,.65,-.13,.91,.075,.68,.26],
   ['liftback',.62,.76,.72,-.13,1.01,.082,.64,.20]],
  hatch:[
   ['city-hatch',.64,.73,.69,-.14,1,.084,.63,.18],
   ['compact-three-door',.58,.74,.66,-.08,.96,.078,.60,.25],
   ['five-door',.70,.82,.73,-.12,1.02,.083,.67,.17],
   ['crossover',.65,.83,.76,-.10,1.11,.094,.66,.13],
   ['mini-mpv',.75,.88,.78,-.08,1.12,.093,.65,.14],
   ['sport-hatch',.61,.68,.68,-.17,.92,.078,.68,.25]],
  taxi:[['city-taxi',.55,.76,.71,-.10,1,.084,.63,.18],['estate-taxi',.70,.88,.76,-.15,1.04,.086,.66,.14]],
  police:[['patrol-saloon',.51,.73,.69,-.14,1,.084,.63,.18],['patrol-estate',.70,.88,.76,-.15,1.04,.086,.66,.14]],
  van:[
   ['delivery-van',.84,.88,.82,-.04,1,.105,.63,.12],
   ['minibus',.78,.87,.78,-.05,1.03,.099,.65,.16],
   ['high-roof-van',.83,.92,.80,-.06,1.12,.110,.64,.10],
   ['compact-van',.71,.80,.76,-.08,.94,.096,.61,.21],
   ['service-van',.80,.86,.81,-.04,1.04,.103,.63,.14],
   ['crew-van',.76,.84,.78,-.06,.98,.101,.65,.17]],
  semi:[
   ['box-truck',.30,.88,.82,.60,1,.105,.63,.12],
   ['regional-truck',.33,.84,.80,.58,.96,.104,.64,.16],
   ['high-cab-truck',.29,.90,.82,.60,1.10,.110,.65,.10],
   ['compact-cab-truck',.27,.82,.78,.62,.94,.100,.62,.19]],
  // Transit profiles carry the same fields so the installer can validate
  // them; busBody and tramCar use VehicleGeometry, not these car silhouettes.
  bus:[
   ['city-bus',.92,.96,.94,0,1,.105,.63,.08],
   ['midibus',.88,.94,.92,0,1,.102,.62,.10],
   ['low-floor-rigid',.93,.97,.95,0,1,.106,.64,.07],
   ['suburban-body',.90,.95,.93,0,1,.103,.63,.09],
   ['articulated-inspired',.94,.98,.96,0,1,.107,.64,.06]],
  trolleybus:[
   ['city-trolley',.92,.96,.94,0,1,.105,.63,.08],
   ['modern-trolley',.93,.97,.95,0,1,.106,.64,.07],
   ['articulated-trolley',.94,.98,.96,0,1,.107,.64,.06]],
  tram:[
   ['city-tram',.95,.98,.96,0,1,.105,.63,.06],
   ['older-bogie',.93,.97,.95,0,1,.104,.62,.08],
   ['modern-low-floor',.95,.98,.96,0,1,.106,.64,.05],
   ['multi-section-a',.96,.99,.97,0,1,.107,.64,.04],
   ['multi-section-b',.96,.99,.97,0,1,.107,.64,.04],
   ['contemporary-body',.95,.98,.96,0,1,.106,.64,.05]]
 };
 // Portal centres, measured in half-lengths from the exported GLB origin.
 // Available offline before mesh download and verified by test-coach-leaves.
 const coachDoors={
  'city-bus':[.80136,-.08462],midibus:[.74140,-.11016],
  'low-floor-rigid':[.81370,.16914,-.82488],'suburban-body':[.79097,-.08905],
  'articulated-inspired':[.84297,.14257,-.85239],
  'city-trolley':[.80136,-.08462],'modern-trolley':[.81076,.17181,-.82212],
  'articulated-trolley':[.84088,.14446,-.85043]
 };
 const profiles={};
 for(const [kind,rows] of Object.entries(raw))profiles[kind]=Object.freeze(rows.map(r=>Object.freeze({
  ...(coachDoors[r[0]]?{doors:Object.freeze(coachDoors[r[0]])}:{}),
  id:r[0],cabin:r[1],taper:r[2],roofWidth:r[3],centre:r[4],height:r[5],belt:r[6],axle:r[7],bevel:r[8]})));
 Object.freeze(profiles);
 const list=kind=>Object.prototype.hasOwnProperty.call(profiles,kind)?profiles[kind]:profiles.sedan;
 const variant=(kind,n)=>{const a=list(kind),i=Number.isSafeInteger(n)?n:0;return a[((i%a.length)+a.length)%a.length];};
 const transit=Object.freeze([
  Object.freeze({id:'green-city',band:'#2f7a4f',roof:'#e9e6dc'}),
  Object.freeze({id:'blue-city',band:'#3275aa',roof:'#e8edf0'}),
  Object.freeze({id:'red-city',band:'#a64b45',roof:'#e9e6dc'}),
  Object.freeze({id:'white-blue',band:'#4c6c8c',roof:'#f2f3ef'}),
  Object.freeze({id:'yellow-city',band:'#c39a38',roof:'#e6e1d6'}),
  Object.freeze({id:'teal-city',band:'#3f807e',roof:'#e1e6e3'})
 ]);
 // Stable profile selection for a simulated transit body. The key is the
 // vehicle/trip/run identifier, never the current array index or wall clock.
 function transitProfile(kind,key){
  const a=list(kind),s=String(key??'');
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
  return a[h%a.length];
 }
 // Fictional simulated liveries, not asserted to match a live vehicle.
 function busStyle(b){
  if(b.source==='live'||b.kind==='trolleybus')return b.kind==='trolleybus'?transit[1]:transit[0];
  const n=String(b.num??'').split('').reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0);
  return transit[n%transit.length];
 }
 // A single imported-geometry allowance shared by all road and rail actors.
 // The existing 3,000 triangle import cap makes this a hard 24k triangle
 // per-frame bound for detailed vehicle bodies, even on crowded streets.
 const importBudget=Object.freeze({actors:8,triangles:24000,perActor:3000});
 function selectImports(candidates,zoom,walking,previous=null){
  const ranked=[];
  if(!walking&&(!Number.isFinite(zoom)||zoom>25))return new Set();
  for(let i=0;i<candidates.length;i++){
   const q=candidates[i],d=q.distance;
   if(!Number.isFinite(d)||d<0)continue;
   const transit=q.kind==='bus'||q.kind==='trolleybus'||q.kind==='tram';
   // Pinch jitter near the overview cutoff should not swap an existing
   // vehicle body back and forth. Admit new detail only at the inner limit.
   const retained=q.actor?.id!=null&&previous?.has(q.actor.id);
   if(!walking&&zoom>24&&!retained)continue;
   const radius=transit?(walking?9:8):(walking?6:5);
   // Keep the current coach model across small camera or snapshot changes.
   // A clearly closer challenger can still take its place within the cap.
   const margin=transit&&retained ? .35 : 0;
   if(d>radius+margin)continue;
   ranked.push({q,i,priority:(d-margin)/(transit?1.4:1)});
  }
  ranked.sort((a,b)=>a.priority-b.priority||a.i-b.i);
  return new Set(ranked.slice(0,importBudget.actors).map(x=>x.q));
 }
 return Object.freeze({profiles,variant,transit,transitProfile,busStyle,importBudget,selectImports});
})();
