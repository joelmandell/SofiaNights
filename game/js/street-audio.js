'use strict';
// Acoustic presentation only. Metres use the map projection even though
// the meshes are exaggerated. All mix levels are artistic estimates.
const StreetAudio=(()=>{
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const propagation=343;
 function path(listener,x,y,inside=false){
  const dx=(x-listener.x)*WorldScale.metresPerTile,dy=(y-listener.y)*WorldScale.metresPerTile;
  const metres=Math.hypot(dx,dy),range=Math.max(2,metres);
  return {metres,delay:metres/propagation,
   gain:(inside?.24:1)*2/range*Math.exp(-metres/1750),
   pan:clamp((dx*Math.cos(listener.heading)+dy*Math.sin(listener.heading))/range,-1,1),
   cutoff:Math.max(180,(inside?1700:15500)/(1+metres/108))};
 }
 // Approximate solid facades with an inset rectangle on the real plot.
 // Cache by the same revision as routes so moving a block opens the sightline.
 // Trees, stops, parks and unfinished sites are acoustically open.
 const openArt=new Set(['farm','quarry','rosegarden','vineyard','tramstop','mineralfountain','metro']);
 let wallCache=null;
 function walls(game){
  if(!game?.buildings||typeof BUILDINGS==='undefined')return null;
  const rival=game.rival?.buildings,revision=game.citizenRevision;
  if(wallCache?.game===game&&wallCache.revision===revision&&wallCache.turn===game.turn&&
     wallCache.rival===rival&&wallCache.count===rival?.length)return wallCache.cells;
  const cells=new Map();
  function add(b){
   const d=BUILDINGS[b.type];
   if(!d||b.state==='build'||d.cat==='park'||d.cat==='deco'||d.cat==='road'||openArt.has(d.art))return;
   const box={x:b.x+.10,y:b.y+.10,r:b.x+(b.w||1)-.10,b:b.y+(b.h||1)-.10};
   for(let j=b.y;j<box.b;j++)for(let i=b.x;i<box.r;i++)cells.set(j*GRID+i,box);
  }
  for(const b of game.buildings)add(b);
  for(const b of rival||[])add(b);
  wallCache={game,revision,turn:game.turn,rival,count:rival?.length,cells};
  return cells;
 }
 function obstruction(cells,eye,x,y){
  if(!cells?.size)return 0;
  const dx=x-eye.x,dy=y-eye.y,dist=Math.hypot(dx,dy);
  if(dist<.4)return 0;
  // At most two distinct walls matter. Ignore the room already accounted
  // for by path(), and don't raycast across an entire outer district.
  const steps=Math.min(96,Math.ceil(dist/.32));
  let first=null;
  for(let i=1;i<steps;i++){
   const a=eye.x+dx*i/steps,b=eye.y+dy*i/steps;
   if(a<0||b<0||a>=GRID||b>=GRID)continue;
   const wall=cells.get(Math.floor(b)*GRID+Math.floor(a));
   if(!wall||wall===first||a<wall.x||a>wall.r||b<wall.y||b>wall.b)continue;
   if(eye.x>=wall.x&&eye.x<=wall.r&&eye.y>=wall.y&&eye.y<=wall.b)continue;
   if(first)return 2;
   first=wall;
  }
  return first?1:0;
 }
 function streetPath(cells,eye,x,y,inside){
  const p=path(eye,x,y,inside);
  if(p.gain<.0004)return p;
  const blocked=obstruction(cells,eye,x,y);
  if(blocked){
   p.cutoff=Math.min(p.cutoff,blocked===2?620:1380);
   p.gain*=blocked===2?.18:.41;
  }
  return p;
 }
 // Each contact has a heel strike and a quieter toe release. A separate
 // noise stream keeps material texture independent of the simulation.
 function footfall(surface,rate){
  const samples=new Float32Array(Math.ceil(.31*rate));
  const random=rng(3117+surface.charCodeAt(0));
  const soft=surface==='grass'||surface==='snow',wet=surface==='wet';
  let low=0,mid=0,crackle=0;
  for(let i=0;i<samples.length;i++){
   const t=i/rate,n=random()*2-1;
   low+=Math.min(1,1050/rate)*(n-low);
   mid+=Math.min(1,8200/rate)*(n-mid);
   crackle*=.89;
   if(random()<(wet?.008:.017))crackle=n;
   const hit=Math.min(1,t*500)*Math.exp(-t*(soft?24:41));
   const u=Math.max(0,t-.074),toe=Math.min(1,u*190)*Math.exp(-u*21);
   const body=Math.sin(6.283185*t*((surface==='floor'?142:92)+35*Math.exp(-t*67)));
   let v=(body*.26+low*.75)*(hit+.42*toe);
   if(soft)v+=(mid-low+crackle)*(hit*.29+toe*.52)*(surface==='snow'?1:.48);
   else v+=(n-mid)*(.15*hit+.055*toe);
   if(wet)v+=(crackle+.25*(n-mid))*toe*.64;
   if(surface==='floor')v+=.085*Math.sin(6.283185*327*t)*Math.exp(-t*22);
   samples[i]=clamp(v,-.95,.95)*Math.min(1,(samples.length-i)/rate*100);
  }
  return samples;
 }
 // Continuous weather uses a short overlap at each buffer seam. Keep
 // the wind and rainfall independent so showers can pass under a gust.
 function weatherNoise(kind,rate){
  const n=Math.round(rate*4),fade=Math.round(rate*.12);
  const a=new Float32Array(n+fade),random=rng(kind==='rain'?611:712);
  let low=0,mid=0,drop=0;
  for(let i=0;i<a.length;i++){
   const v=random()*2-1;
   low+=Math.min(1,760/rate)*(v-low);
   mid+=Math.min(1,6400/rate)*(v-mid);
   drop*=Math.exp(-115/rate);
   if(random()<48/rate)drop=.25+random()*.75;
   a[i]=kind==='rain'?(v-mid)*(.09+.26*drop)+.21*mid:
    (low*1.6+.07*mid)*(.67+.24*Math.sin(i*4.3/rate)+.09*Math.sin(i*8/rate));
  }
  for(let i=0;i<fade;i++){
   const t=i/fade;
   a[i]=a[i]*Math.sqrt(t)+a[i+n]*Math.sqrt(1-t);
  }
  return a.subarray(0,n);
 }
 function birdCall(rate){
  const a=new Float32Array(Math.ceil(.68*rate));
  for(const [start,length,hz,sweep] of [[0,.096,2150,1540],[.15,.082,3680,-1330],[.32,.22,2490,680]]){
   let phase=0;
   for(let i=0;i<length*rate;i++){
    const u=i/(rate*length);
    phase+=2*Math.PI*(hz+sweep*u+165*Math.sin(16*u))/rate;
    a[Math.floor(start*rate)+i]=Math.sin(Math.PI*u)**2*(.22*Math.sin(phase)+.042*Math.sin(2*phase));
   }
  }
  return a;
 }
 // Pneumatic release, a moving roller, then the latch. A request
 // sounds inside the cabin only and never reserves a phantom stop.
 function cabinEffect(kind,rate){
  const closing=kind==='close',button=kind==='request';
  const n=Math.ceil((button?.55:.72)*rate),data=new Float32Array(n);
  const random=rng(closing?4332:4379),tau=Math.PI*2;
  let bass=0,air=0;
  for(let i=0;i<n;i++){
   const t=i/rate,v=2*random()-1;
   bass+=Math.min(1,930/rate)*(v-bass);air+=Math.min(1,7200/rate)*(v-air);
   if(button){
    data[i]=(.21*Math.sin(tau*987*t)+.052*Math.sin(tau*1982*t))*Math.min(1,t*260)*Math.exp(-10*t);
    continue;
   }
   const latch=t-(closing?.435:.032),u=Math.max(0,latch);
   const roll=Math.sin(Math.PI*clamp((t-.05)/.39,0,1));
   const click=latch>0?(bass*.7+.27*Math.sin(tau*108*u))*Math.exp(-32*u):0;
   const valve=t>(closing?.29:0)?(v-air)*.21*Math.exp(-10*(t-(closing?.29:0))):0;
   data[i]=clamp(click+valve+roll*(.17*bass+.023*Math.sin(tau*(closing?157:114)*t+4*roll)),-.95,.95)*Math.min(1,t*150,(n-i)/rate*80);
  }
  return data;
 }
 // Seeded mono source recordings synthesized once per audio context.
 function waveform(kind,rate){
  if(kind==='rain'||kind==='wind')return weatherNoise(kind,rate);
  if(kind==='bird')return birdCall(rate);
  if(kind==='request'||kind==='open'||kind==='close')return cabinEffect(kind,rate);
  if(kind.startsWith('foot:'))return footfall(kind.slice(5),rate);
  const bell=kind==='bell',hiss=kind==='brake',rail=kind==='tram',electric=rail||kind==='trolleybus';
  const samples=new Float32Array(Math.round(rate*(bell?2.2:hiss?1.15:3)));
  const random=rng(71971+kind.charCodeAt(0)),tau=Math.PI*2;
  let bass=0,mid=0;
  for(let i=0;i<samples.length;i++){
   const t=i/rate,n=random()*2-1;
   bass+=.027*(n-bass);mid+=.26*(n-mid);
   const sin=f=>Math.sin(tau*f*t);
   if(bell){
    let v=0;
    for(const strike of [0,.31]){
     const u=t-strike;if(u<0)continue;
     for(const [f,a,k] of [[782,.23,3.8],[786,.17,4.2],[1606,.13,5],[2249,.09,7],[3762,.07,11]])
      v+=a*Math.sin(tau*f*u)*Math.exp(-k*u);
    }
    samples[i]=v;
   }else if(hiss){
    samples[i]=((n-mid)*.36+.18*sin(226)*Math.exp(-26*t))*Math.min(1,t*45)*Math.exp(-3.9*t);
   }else{
    const heavy=kind==='bus'||kind==='semi',f=heavy?43:67;
    const motor=electric?.062*sin(294)+.023*sin(588)+.012*sin(881):
      (.12*sin(f)+.075*sin(f*2)+.052*sin(f*3)+.021*sin(f*5))*(.84+.16*sin(4));
    const joint=rail?Math.exp(-34*(t%.375))+.67*Math.exp(-36*((t+.29)%.375)):0;
    samples[i]=(motor+.66*bass+.095*(mid-bass)+joint*(bass+.065*sin(134)))*
      Math.min(1,t*80,(samples.length-i)/rate*80);
   }
  }
  return samples;
 }
 let cabin=null,context=null,output=null,next=0,last=0,lastFoot=null,footAt=-Infinity;
 // A source moves while its sound is in flight. Locate the emission
 // between two samples using the listener position at reception. Keep
 // only the short history within audible motor range. Bells use events.
 function emission(samples,eye,now){
  let later=null,after=0;
  for(let i=samples.length-1;i>=0;i--){
   const q=samples[i];
   const age=now-q.at-Math.hypot(q.x-eye.x,q.y-eye.y)*WorldScale.metresPerTile/propagation;
   if(age>=0){
    if(!later)return q;
    const t=age/(age-after);
    return {x:q.x+(later.x-q.x)*t,y:q.y+(later.y-q.y)*t,
      speed:q.speed+(later.speed-q.speed)*t,velocity:q.velocity+(later.velocity-q.velocity)*t};
   }
   later=q;after=age;
  }
  return null;
 }
 const beds=new Map();let birdAt=0;
 const buffers=new Map(),history=new Map(),voices=new Map(),events=[],shots=new Set();
 function buffer(kind){
  if(!buffers.has(kind)){
   const a=waveform(kind,context.sampleRate),b=context.createBuffer(1,a.length,context.sampleRate);
   b.getChannelData(0).set(a);buffers.set(kind,b);
  }
  return buffers.get(kind);
 }
 function create(kind,loop){
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  const pan=context.createStereoPanner?.();
  source.buffer=buffer(kind);source.loop=loop;filter.type='lowpass';gain.gain.value=0;
  source.connect(filter);filter.connect(gain);gain.connect(pan||output);if(pan)pan.connect(output);
  const v={source,filter,gain,pan,kind};
  source.onended=()=>{shots.delete(v);source.disconnect();filter.disconnect();gain.disconnect();pan?.disconnect();};
  return v;
 }
 function mix(v,p,level,pitch,now,first){
  const set=(param,value)=>first?param.setValueAtTime(value,now):param.setTargetAtTime(value,now,.065);
  set(v.gain.gain,level*p.gain);set(v.filter.frequency,Math.min(context.sampleRate*.45,p.cutoff));
  if(v.pan)set(v.pan.pan,p.pan);
  set(v.source.playbackRate,pitch);
 }
 function stop(){
  if(typeof RideAnnouncements!=='undefined')RideAnnouncements.stop();
  if(output){output.disconnect();output=null;}
  for(const v of [...voices.values(),...beds.values(),...shots])v.source.stop();
  wallCache=cabin=null;beds.clear();birdAt=0;voices.clear();history.clear();events.length=0;shots.clear();next=last=0;lastFoot=null;footAt=-Infinity;
 }
 function ambience(game,eye,room,ride,now){
  const env=game?.environment,air=env?.atmosphere;
  if(!air)return;
  const rain=clamp(air.rain+air.storm,0,1),wind=clamp(env.windMps/18,0,1);
  const shelter=room?.area==='flat' ? .09 : room ? .18 : ride ? .38 : 1;
  const along=(env.windEast||0)*Math.cos(eye.heading)+(env.windSouth||0)*Math.sin(eye.heading);
  function bed(kind,level,cutoff,pan,pitch){
   let v=beds.get(kind);
   if(!(level>.003)){
    if(v){v.gain.gain.setTargetAtTime(0,now,.06);v.source.stop(now+.35);beds.delete(kind);}
    return;
   }
   if(!v){v=create(kind,true);beds.set(kind,v);v.source.start(now,now%4);}
   mix(v,{gain:shelter,cutoff:cutoff*(.19+.81*shelter),pan},level,pitch,now,false);
  }
  bed('rain',.38*rain,11200,-.09*along,1+.11*wind);
  bed('wind',.29*wind**1.4,650+wind*1900,-.52*along,.74+wind*.44);
  if(now<birdAt)return;
  birdAt=now+5+3*(1+Math.sin(now*1.73));
  if(room||ride||rain>.15||wind>.6||air.snowfall>.1||game.nightFactor()>.3)return;
  let perch=null,range=7;
  for(const p of game.props||[]){
   if(p.kind!=='tree'&&p.kind!=='chestnut'&&p.kind!=='pine'||game.occ?.[game.idx(p.x,p.y)])continue;
   const d=Math.hypot(p.x+.5-eye.x,p.y+.5-eye.y);
   if(d<range){perch=p;range=d;}
  }
  if(perch)events.push({x:perch.x+.5,y:perch.y+.5,kind:'bird',at:now});
 }
 const volumeKey='sofianights.preference.streetVolume.v1';
 let volume=100;
 try{
  const saved=window.localStorage.getItem(volumeKey);
  if(saved!==null&&/^([0-9]{1,2}|100)$/.test(saved))volume=Number(saved);
 }catch(e){}
 function setVolume(value){
  if(!Number.isFinite(value))return;
  volume=Math.max(0,Math.min(100,Math.round(value)));
  if(output)output.gain.setTargetAtTime(.42*volume/100,context.currentTime,.04);
  if(typeof RideAnnouncements!=='undefined')RideAnnouncements.setVolume?.(volume);
  try{window.localStorage.setItem(volumeKey,String(volume));}catch(e){}
 }
 function update(game){
  const ctx=SFX.ctx;
  if(!SofiaWalk.active||!ctx||!SFX.enabled||ctx.state!=='running'||document.hidden){
   if(output)stop();return;
  }
  if(ctx!==context){stop();context=ctx;buffers.clear();}
  const now=ctx.currentTime;
  if(now<next)return;
  if(now-last>1&&output)stop();
  next=now+.08;
  if(!output){output=ctx.createGain();output.gain.value=.42*volume/100;output.connect(SFX.master);}
  const eye=SofiaWalk.pose,ride=SofiaWalk.ride,room=SofiaWalk.room;
  ambience(game,eye,room,ride,now);
  const cells=walls(game);
  if(ride&&cabin?.id===ride.id){
   function play(kind,level,pan){
    if(shots.size>=10)return;
    const v=create(kind,false);shots.add(v);
    mix(v,{gain:1,cutoff:8600,pan},level,1,now,true);
    v.source.start(now);
   }
   if(!cabin.requested&&ride.requested)play('request',.58,0);
   if(!!ride.stop!==cabin.atStop)play(ride.stop?'open':'close',.51,.34*Math.cos(eye.heading-ride.bearing));
  }
  cabin=ride?{id:ride.id,requested:!!ride.requested,atStop:!!ride.stop}:null;
  if(typeof RideAnnouncements!=='undefined')RideAnnouncements.update(ride,typeof LANG==='undefined'?'bg':LANG,volume);
  if(!ride&&Number.isSafeInteger(eye.footfalls)&&lastFoot!==null&&eye.footfalls>lastFoot&&now-footAt>.175&&shots.size<10){
   const v=create('foot:'+SofiaWalk.footSurface(),false),side=eye.footfalls%2?1:-1;
   shots.add(v);footAt=now;
   mix(v,{gain:1,cutoff:11500,pan:side*.105},.49,1+side*.035,now,true);
   v.source.start(now);
  }
  lastFoot=eye.footfalls??null;
  const candidates=[],seen=new Set(),dt=now-last;last=now;
  function observe(a,q,kind,platform){
   if(a.retired||a.transitionBlocked||a.source==='stale'||!Number.isFinite(q.x+q.y))return;
   const id=a.id,prev=history.get(id),own=ride?.id===id;
   const tr=kind==='tram',coach=kind==='bus'||kind==='trolleybus',heavy=coach||kind==='semi';
   const distance=Math.hypot(q.x-eye.x,q.y-eye.y)*WorldScale.metresPerTile;
   const moved=prev?Math.hypot(q.x-prev.x,q.y-prev.y)*WorldScale.metresPerTile:0;
   const continuous=prev&&dt>0&&moved<dt*45;
   const sample=distance<=800?{x:q.x,y:q.y,at:now,speed:continuous?moved/dt:0,
     velocity:continuous?clamp((prev.d-distance)/dt,-38,38):0}:null;
   const samples=sample?(continuous&&prev.samples||[]):null;
   // Even the loudest motor is below the mix floor beyond 800 m.
   if(sample){
    samples.push(sample);
    if(samples.length>36)samples.shift();
   }
   seen.add(id);history.set(id,{x:q.x,y:q.y,d:distance,platform,samples});
   if(continuous&&!own&&(tr&&prev.platform&&!platform||coach&&!prev.platform&&platform)){
    events.push({x:q.x,y:q.y,at:now,kind:tr?'bell':'brake'});
   }
   if(!prev||!samples)return;
   const heard=own?sample:emission(samples,eye,now);
   if(!heard)return;
   const {speed,velocity}=heard;
   const p=own?{gain:1,cutoff:2100,pan:0,metres:0,delay:0}:streetPath(cells,eye,heard.x,heard.y,room||ride);
   const level=(tr?.56:heavy?.38:.18)*(.14+.86*Math.min(1,speed/9));
   if(level*p.gain<.001)return;
   const pitch=(.68+Math.min(1.05,speed*.046))*propagation/(propagation-velocity);
   candidates.push({id,kind:heavy||tr?kind:'car',p,level,pitch,score:level*p.gain*(voices.has(id)?1.25:1)});
  }
  for(const c of Drivers.fleet)observe(c,Drivers.place(c),c.kind,false);
  for(const a of Drivers.visibleBuses)observe(a,Drivers.placeBus(a),a.kind||'bus',!!SofiaRide.sample(a,a.kind||'bus',false,false)?.stop);
  for(const a of Trams.list())observe(a,a,'tram',!!SofiaRide.sample(a,'tram',false,false)?.stop);
  for(const a of OuterTransit.fleet)observe(a,a,a.kind,a.platformIndex!=null&&!a.waitReason);
  // Keep the cabin motor audible across the central rendering boundary.
  // Never add a second voice for a trip already in the exterior fleet.
  if(ride?.outer&&!seen.has(ride.id)){
   const a=OuterTransit.trip(ride.id);
   if(a)observe(a,a,a.kind,a.platformIndex!=null&&!a.waitReason);
  }
  for(const a of OuterTransit.cars)observe(a,a,a.kind,false);
  for(const id of history.keys())if(!seen.has(id))history.delete(id);
  const active=new Set();
  for(const c of candidates.sort((a,b)=>b.score-a.score).slice(0,12)){
   active.add(c.id);
   let v=voices.get(c.id);
   if(!v){v=create(c.kind,true);voices.set(c.id,v);v.source.start(now,now%3);}
   mix(v,c.p,c.level,c.pitch,now,false);
  }
  for(const [id,v] of voices)if(!active.has(id)){
   v.gain.gain.setTargetAtTime(0,now,.035);v.source.stop(now+.18);voices.delete(id);
  }
  for(let i=events.length-1;i>=0;i--){
   const e=events[i],age=now-e.at;
   const p=streetPath(cells,eye,e.x,e.y,room||ride);
   if(age<p.delay&&age<120)continue;
   events.splice(i,1);
   if(age<p.delay||age-p.delay>.5||p.gain<.0004||shots.size>=10)continue;
   const v=create(e.kind,false);shots.add(v);
   mix(v,p,e.kind==='bell' ? .72 : .45,e.kind==='bird' ? 1+.08*Math.sin(e.at) : 1,now,true);
   v.source.start(now,age-p.delay);
  }
 }
 return Object.freeze({path,waveform,emission,obstruction,update,stop,setVolume,get volume(){return volume;},stats:()=>({voices:voices.size,events:events.length,shots:shots.size})});
})();
