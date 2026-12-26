'use strict';
// Read-only adapter for public transport. A red light or a held observation
// does not open a door. The service must report an actual platform event.
const SofiaRide=(()=>{
  // English passenger labels for the bundled central OSM and GTFS platforms.
  const labels=new Map([["бул. васил левски", "Vasil Levski Boulevard"],
    ["бул. витоша", "Vitosha Boulevard"],
    ["бул. пенчо славейков", "Pencho Slaveykov Boulevard"],
    ["бул. прага", "Praga Boulevard"],
    ["бул. христо ботев", "Hristo Botev Boulevard"],
    ["женски пазар", "Women's Market"],
    ["младежки театър", "Youth Theatre"],
    ["национална опера", "National Opera"],
    ["ндк", "National Palace of Culture"],
    ["национален дворец на културата", "National Palace of Culture"],
    ["пл. възраждане", "Vazrazhdane Square"],
    ["пл. гарибалди", "Garibaldi Square"],
    ["пл. македония", "Macedonia Square"],
    ["пл. св. неделя", "Saint Nedelya Square"],
    ["пл. славейков", "Slaveykov Square"],
    ["петте кьошета", "Five Corners"],
    ["първа градска болница", "First City Hospital"],
    ["смг „паисий хилендарски“", "Paisiy Hilendarski Mathematics High School"],
    ["съдебна палата", "Palace of Justice"],
    ["сатиричен театър", "Satirical Theatre"],
    ["софийски университет \"св. климент охридски\"", "Sofia University Saint Kliment Ohridski"],
    ["уасг", "University of Architecture, Civil Engineering and Geodesy"],
    ["ул. пиротска", "Pirotska Street"],
    ["ул. сан стефано", "San Stefano Street"],
    ["централни хали", "Central Market Hall"],
    ["бул. проф. фритьоф нансен", "Professor Fridtjof Nansen Boulevard"],
    ["бул. черни връх", "Cherni Vrah Boulevard"],
    ["метростанция национален стадион \"васил левски\"", "Vasil Levski National Stadium Metro Station"],
    ["метростанция су св. климент охридски", "Sofia University Metro Station"],
    ["метростанция сердика", "Serdika Metro Station"],
    ["пл. александър невски", "Alexander Nevsky Square"],
    ["пл. васил левски", "Vasil Levski Square"],
    ["пл. княз александър i", "Knyaz Alexander the First Square"],
    ["пл. орлов мост", "Orlov Most Square"],
    ["пл. патриарх евтимий", "Patriarch Evtimiy Square"],
    ["пл. св. александър невски", "Saint Alexander Nevsky Square"],
    ["ул. 6-ти септември", "Sixth of September Street"],
    ["ул. бяло море", "Byalo More Street"],
    ["ул. ген. гурко", "General Gurko Street"],
    ["ул. георги раковски", "Georgi Rakovski Street"],
    ["ул. искър", "Iskar Street"],
    ["ул. кракра", "Krakra Street"],
    ["ул. поп богомил", "Pop Bogomil Street"]]);
  const clips=new Map(Array.from(labels.keys(),(key,index)=>[key,index]));
  const english=name=>name?labels.get(name.toLowerCase())||null:null;
  function stopInfo(a,tram,outer,stop){
    let currentStop=stop?a.at||null:null,nextStop=null;
    if(outer)nextStop=a.nextPlatform?.n||null;
    else if(a.source!=='live'){
      const path=tram?Trams.ridePath?.(a):{stops:a.r?.stops,s:a.s,dir:a.dir};
      if(!tram&&stop)currentStop=path.stops?.[a.stop]?.n||null;
      let distance=Infinity;
      for(const q of path?.stops||[]){
        const d=(q.s-path.s)*path.dir;
        if(d<=1e-6||d>=distance||(path.limit!=null&&(q.s-path.limit)*path.dir>1e-6))continue;
        distance=d;nextStop=q.n||null;
      }
    }
    return {currentStop,currentStopEn:english(currentStop),nextStop,nextStopEn:english(nextStop),
      announcement:nextStop?clips.get(nextStop.toLowerCase())??null:null};
  }
  function sample(a,kind,outer=false,details=true){
    if(!a?.id||a.retired||a.layover>0||a.transitionBlocked||a.source==='stale')return null;
    const tram=kind==='tram',p=tram||outer?a:Drivers.placeBus(a);
    const dx=p.ux??p.dx??Math.cos(p.ang),dy=p.uy??p.dy??Math.sin(p.ang);
    if(![p.x,p.y,dx,dy].every(Number.isFinite)||Math.hypot(dx,dy)<.1)return null;
    let stop=null,approach=null;
    if(outer){
      if(a.stopped&&!a.waitReason&&a.platformIndex!=null)stop='outer:'+a.platformIndex;
      else if(!a.stopped&&!a.waitReason&&a.approach)approach=a.approach;
    }else if(a.source==='live'){
      if(a.atPlatform&&a.at&&!a.estimatedPosition)stop='live:'+a.at;
    }else if(tram){
      if(a.stopped&&a.at)stop='tram:'+a.at;
    }else{
      const platform=a.r?.stops?.[a.stop];
      if(a.wait>0&&platform&&Math.abs(platform.s-a.s)<.01)stop=a.r.id+':'+a.stop;
      else if(!a.finishing){
        approach=a.r?.stops?.find(st=>(st.s-a.s)*a.dir>0&&(st.s-a.s)*a.dir<3);
      }
    }
    const bearing=Math.atan2(dx,-dy);
    return {id:a.id,kind,num:String(a.num??''),x:p.x,y:p.y,bearing,stop,approach,...(details?stopInfo(a,tram,outer,stop):null),
      terminal:outer&&!!a.terminal,underground:!!p.underground,eye:tram?.233:.182,outer};
  }
  function vehicle(ride){
    if(ride.outer){
      const actor=OuterTransit.trip(ride.id);
      if(!actor||actor.kind!==ride.kind||String(actor.num)!==ride.num)return null;
      return sample(actor,ride.kind,true);
    }
    const list=ride.kind==='tram'?Trams.list():Drivers.visibleBuses;
    return sample(list.find(a=>a.id===ride.id),ride.kind,ride.outer);
  }
  function accessible(q,x,y,clear){
    if(!clear)return true;
    const steps=Math.ceil(Math.hypot(x-q.x,y-q.y)/.07);
    for(let i=1;i<steps;i++){
      if(!clear(x+(q.x-x)*i/steps,y+(q.y-y)*i/steps))return false;
    }
    return true;
  }
  function near(x,y,id=null,clear){
    let best=null,score=Infinity;
    function consider(a,kind,outer){
      if(id&&a.id!==id)return;
      if(outer&&(a.terminal||Math.hypot(a.x-x,a.y-y)>4.5))return;
      const car=sample(a,kind,outer);
      if(!car||car.underground||(!car.stop&&!car.approach))return;
      const q=car.stop?car:car.approach,d=Math.hypot(x-q.x,y-q.y);
      if(d>1.18)return;
      const rank=d+(car.stop?0:2);
      if(rank<score&&accessible(q,x,y,clear)){best=car;score=rank;}
    }
    for(const a of Drivers.visibleBuses)consider(a,a.kind==='trolleybus'?'trolleybus':'bus',false);
    for(const a of Trams.list())consider(a,'tram',false);
    if(typeof OuterTransit!=='undefined')for(const a of OuterTransit.fleet)consider(a,a.kind,true);
    return best;
  }
  function exitPoint(car,clear,pathClear){
    if(!car.stop||car.underground)return null;
    const dx=Math.sin(car.bearing),dy=-Math.cos(car.bearing);
    // Prefer the kerb beside the door. A median platform may be on the left.
    for(const side of [1,-1])for(let d=.25;d<=1.17;d+=.08){
      for(const f of [.15,0,-.18,.32,-.34]){
        const x=car.x-dy*d*side+dx*f,y=car.y+dx*d*side+dy*f;
        if(clear(x,y)&&accessible(car,x,y,pathClear))return {x,y};
      }
    }
    return null;
  }
  return Object.freeze({sample,near,vehicle,exitPoint});
})();

// A single local PA per listener. Never let a late media event from
// the previous vehicle start a translation on the next one.
const RideAnnouncements=(()=>{
  let audio=null,key=null,level=.65;
  function stop(){
    key=null;
    if(audio){
      audio.onended=audio.onerror=null;
      audio.pause();audio=null;
    }
  }
  function setVolume(percent){
    if(!Number.isFinite(percent))return;
    level=.65*Math.min(100,Math.max(0,percent))/100;
    if(audio)audio.volume=level;
  }
  function update(ride,language,percent=100){
    setVolume(percent);
    if(!ride||ride.stop||ride.announcement==null){if(key)stop();return;}
    const id=ride.id+'/'+ride.visits+'/'+ride.announcement;
    if(key===id)return;
    stop();key=id;
    if(typeof Audio==='undefined')return;
    const play=lang=>{
      const clip=new Audio('audio/stops/'+lang+'-'+ride.announcement+'.ogg');
      audio=clip;clip.volume=level;
      clip.onended=()=>{
        if(audio!==clip)return;
        audio=null;
        if(lang==='bg'&&language==='en')play('en');
      };
      clip.onerror=()=>{if(audio===clip)audio=null;};
      clip.play().catch(clip.onerror);
    };
    play('bg');
  }
  return {update,stop,setVolume};
})();
