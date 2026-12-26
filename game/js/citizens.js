'use strict';
/* Deterministic representative schedule. Time is the turn-owned Game.t.
   Spatial keys invalidate paths after moves, persisted IDs identify buildings. */
const Citizens = (()=>{
  const LIMIT=16,DAY_SECONDS=420,MAX_TRIP_SECONDS=Math.ceil(GRID*Math.SQRT2/.4+120),ACTIVITY_SAMPLE_LIMIT=512;
  const cache=new WeakMap();
  function seed(slot){let x=(Math.imul(slot+1,0x9e3779b1)^0x85ebca6b)>>>0;x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;return (x>>>0)/4294967296;}
  function key(b){return [b.type,b.x,b.y,b.w,b.h].join(':');}
  function desiredCount(pop){return Math.min(LIMIT,Math.ceil(Math.max(0,Number.isFinite(pop)?pop:0)));}
  function period(t,slot){
    const elapsed=Math.max(0,Number.isFinite(t)?t:0)/DAY_SECONDS+.665;
    const day=Math.floor(elapsed),time=elapsed-day,jitter=(seed(slot)-.5)*.05,weekend=day%7>=5;
    let activity=time<.29+jitter?'home':time<.48+jitter?(weekend?'leisure':'work'):time<.58+jitter?'errand':time<.72+jitter?(weekend?'leisure':'work'):time<.83+jitter?'home':time<.92+jitter?'leisure':'home';
    return {day,weekend,activity,key:day+':'+activity+':'+(time<.29+jitter?0:time<.48+jitter?1:time<.58+jitter?2:time<.72+jitter?3:time<.83+jitter?4:time<.92+jitter?5:6)};
  }
  // Keep the full abstract population visible in summaries without creating
  // one actor or route per resident. Larger cities use a fixed, evenly spread
  // deterministic sample; integer buckets are apportioned to sum to pop.
  function populationActivity(pop,t){
    const population=Math.max(0,Math.floor(Number.isFinite(pop)?pop:0));
    const sampleSize=Math.min(population,ACTIVITY_SAMPLE_LIMIT),keys=['home','work','errand','leisure'];
    const sampled={home:0,work:0,errand:0,leisure:0};
    for(let i=0;i<sampleSize;i++){
      const slot=population<=ACTIVITY_SAMPLE_LIMIT?i:Math.floor((i+.5)*population/sampleSize);
      sampled[period(t,slot).activity]++;
    }
    const counts={home:0,work:0,errand:0,leisure:0};
    if(sampleSize){
      let assigned=0;
      const fractions=keys.map((key,index)=>{const exact=sampled[key]*population/sampleSize,base=Math.floor(exact);counts[key]=base;assigned+=base;return {key,index,remainder:exact-base};});
      fractions.sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
      for(let i=0;i<population-assigned;i++)counts[fractions[i%fractions.length].key]++;
    }
    const schedule=period(t,0);
    return {population,sampleSize,estimated:population>sampleSize,day:schedule.day,weekend:schedule.weekend,counts};
  }
  // This is a bounded *representative* allocation, not real occupancy or a
  // claim about job/service capacity. Housing cannot exceed its game-defined
  // population capacity; other destinations use a small footprint budget.
  // Roles describe simulated routines only. They are derived from the
  // representative slot and do not depend on clothing, age or sex.
  const roles=['commuter','student','service','commuter','flexible','service','student','commuter'];
  function role(slot){return roles[slot%roles.length];}
  function activityProfile(b){
    const type=b.type,cat=BUILDINGS[type]?.cat;
    if(cat==='home')return 'home';
    if(['school','university'].includes(type))return 'study';
    if(['metro','tramstop'].includes(type))return 'stop';
    if(['library','theater','theatre','ndk'].includes(type))return 'culture';
    if(['grocery','kiosk','cafe','bakery'].includes(type))return 'food';
    if(cat==='park'||cat==='landmark')return 'leisure';
    if(cat==='prod')return 'work';
    return cat==='service'?'service':null;
  }
  // Ambient visitors have a separate, bounded daily itinerary. Each
  // invitation is consumed once, including a failed or cancelled visit.
  function visitorTrip(serial,x,y,party=serial,side=0){
    return {id:'visitor:'+serial,serial,party,side,origin:{x,y},day:-1,index:0,legs:[],returning:false};
  }
  function nextVisit(g,trip,spots,shops){
    const schedule=period(g.t,trip.serial);
    const hour=24*((g.t/DAY_SECONDS+.665)%1);
    if(schedule.day!==trip.day){
      trip.day=schedule.day;trip.index=0;trip.returning=false;
      trip.legs=seed(trip.party+schedule.day)<.5?['photo','food']:['food','photo'];
    }
    const opens=8+seed(trip.party+81)*3;
    if(hour<opens)return null;
    const wet=['rain','storm','snow'].includes(g.weather);
    while(hour<20&&trip.index<trip.legs.length){
      const leg=trip.legs[trip.index++];
      if(leg==='photo'&&wet)continue;
      const candidates=(leg==='photo'?spots:shops.filter(b=>activityProfile(b)==='food'))
        .filter(b=>b.state!=='build'&&g.buildings.includes(b))
        .sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
      if(!candidates.length)continue;
      const index=Math.floor(seed(trip.party*37+trip.day*5+trip.index)*candidates.length);
      return {leg,building:candidates[index]};
    }
    if(!trip.returning){
      trip.returning=true;
      return {leg:'return',point:trip.origin};
    }
    return null;
  }
  function capacity(b){
    const def=BUILDINGS[b.type];if(!def||b.state==='build')return 0;
    if(def.cat==='home')return Math.min(LIMIT,Math.max(0,Math.floor((def.pop||0)*(1+.38*((b.level||1)-1)))));
    return Math.min(LIMIT,Math.max(1,Math.floor((b.w||1)*(b.h||1))));
  }
  // Count actual entries only. Restoring an indoor pose is not a new visit.
  const visits=new WeakMap();
  function recordEntry(g,p){
    if(!Number.isInteger(p.citizenSlot)||p.citizenSlot<0||p.citizenSlot>=LIMIT||
       !p.routineBuilding||!g.buildings.includes(p.routineBuilding))return;
    const day=period(g.t,0).day;
    let record=visits.get(g);
    if(!record||record.day!==day){
      record={day,count:0,byBuilding:new WeakMap()};
      visits.set(g,record);
    }
    if(record.count===Number.MAX_SAFE_INTEGER)return;
    record.count++;
    const b=p.routineBuilding;
    record.byBuilding.set(b,(record.byBuilding.get(b)||0)+1);
  }

  // Only the current turn-day is retained. The city total also includes
  // visits to demolished buildings. Their replacements start at zero.
  function readEntries(g,raw,byId){
    const seen=new Set(),byBuilding=new WeakMap();
    let remaining=raw?.count;
    const valid=raw&&raw.v===1&&Object.keys(raw).every(k=>['v','day','count','r'].includes(k))&&
      Number.isSafeInteger(raw.day)&&raw.day>=0&&Number.isSafeInteger(raw.count)&&raw.count>=0&&
      Array.isArray(raw.r)&&raw.r.length<=GRID*GRID&&raw.r.every(row=>{
        if(!Array.isArray(row)||row.length!==2)return false;
        const [id,n]=row;
        if(!Number.isInteger(id)||id<1||id>0x7fffffff||seen.has(id)||
           !Number.isSafeInteger(n)||n<1||n>remaining)return false;
        seen.add(id);
        remaining-=n;
        const b=byId.get(id);
        if(b)byBuilding.set(b,n);
        return true;
      });
    if(!valid){g._citizenEntriesOpaque=raw;return;}
    if(raw.day===period(g.t,0).day)visits.set(g,{day:raw.day,count:raw.count,byBuilding});
  }
  function writeEntries(g,data){
    if('_citizenEntriesOpaque' in g){data.citizenEntries=g._citizenEntriesOpaque;return;}
    const record=visits.get(g);
    if(!record||record.day!==period(g.t,0).day)return;
    const r=[];
    for(const b of g.buildings){
      const count=record.byBuilding.get(b);
      if(count)r.push([b.id,count]);
    }
    data.citizenEntries={v:1,day:record.day,count:record.count,r};
  }
  // While riding, ownership moves from the walking list to the vehicle.
  // Read both at the same instant and show each representative once.
  function representatives(peds,vehicles){
    const slots=new Map();
    function include(p,riding){
      if(!Number.isInteger(p?.citizenSlot)||p.citizenSlot<0||p.citizenSlot>=LIMIT||
         p.citizenRestorePending||p.citizenLifecycle==='dormant'||p.citizenLifecycle==='retiring')return;
      if(riding?!p.inTransit:p.gone||p.inTransit)return;
      slots.set(p.citizenSlot,p);
    }
    for(const p of peds)include(p,false);
    for(const v of vehicles)for(const p of v.passengers||[])include(p,true);
    return [...slots.values()].sort((a,b)=>a.citizenSlot-b.citizenSlot);
  }
  function journey(g,p,services){
    const b=p.routineBuilding;
    const target=b&&g.buildings.includes(b)&&b.state!=='build'&&key(b)===p.routineBuildingKey?b:null;
    const state=p.inTransit?'riding':p.boarding?'boarding':p.stationTrip?'passage':
      p.transitLeg==='waiting'?'waiting':p.transitLeg==='to-stop'?'approach':
      p.state==='inside'&&p.routineAtKey&&target&&p.dest===target?'inside':
      p.state==='queue'?'queue':p.crossingJunction?'crossing':
      p.state==='walk'&&!p.waitFor?'walking':'paused';
    const plan=p.transitPlan,bus=plan&&services?.get(plan.vehicleId);
    const dir=bus?.dir||1,end=plan?.destinationStop?.s;
    const trip={state,target};
    if(!bus||bus.retired||plan.cancelled||bus.r?.id!==plan.runId||
       (plan.dir||1)!==dir||!Number.isFinite(end)||!Number.isFinite(bus.s)||
       !['approach','waiting','boarding','riding','passage'].includes(state)||
       p.transitLeg==='leaving-station'||!Array.isArray(bus.r?.stops))return trip;
    const start=p.inTransit?bus.s:plan.boardStop?.s;
    if(!Number.isFinite(start)||(end-start)*dir<0||
       !bus.r.stops.some(q=>q.s===end)||!p.inTransit&&(start-bus.s)*dir<-.15)return trip;
    const line=String(bus.num??'');
    if(!/^[A-Za-zА-Яа-я0-9-]{1,12}$/.test(line))return trip;
    trip.line=line;
    trip.stops=new Set(bus.r.stops.filter(q=>(q.s-start)*dir>0&&(end-q.s)*dir>=0).map(q=>q.s)).size;
    return trip;
  }
  function buildingActivity(g,b,agents){
    if(!b||!g.buildings.includes(b)||b.state==='build'||!activityProfile(b))return null;
    const record=visits.get(g);
    const entries=record?.day===period(g.t,0).day?record.byBuilding.get(b)||0:0;
    const counts={inside:0,queue:0,travelling:0,entries};
    for(const p of agents){
      if(p.routineBuilding!==b||p.routineBuildingKey!==key(b))continue;
      const {state}=journey(g,p);
      if(state==='inside')counts.inside++;
      else if(state==='queue')counts.queue++;
      else if(state!=='paused')counts.travelling++;
    }
    return counts;
  }
  function attendance(g,agents){
    const record=visits.get(g),occupied=new Set();
    let inside=0;
    for(const p of agents){
      const b=p.routineBuilding;
      if(p.state!=='inside'||!p.routineAtKey||!b||p.dest!==b||b.state==='build'||
         !g.buildings.includes(b)||key(b)!==p.routineBuildingKey)continue;
      inside++;
      occupied.add(b);
    }
    return {inside,places:occupied.size,entries:record?.day===period(g.t,0).day?record.count:0};
  }
  function snapshotLocks(g,peds,vehicles=[]){
    const locks=new Map();
    const riders=(vehicles||[]).flatMap(v=>Array.isArray(v?.passengers)?v.passengers:[]);
    for(const p of [...(peds||[]),...riders]){
      if(p.gone&&!p.inTransit||p.citizenRestorePending||p.citizenLifecycle==='dormant'||!Number.isInteger(p.citizenSlot)||p.citizenSlot<0||p.citizenSlot>=LIMIT)continue;
      const b=p.routineBuilding,valid=b&&g.buildings.includes(b)&&b.state!=='build'&&p.dest===b&&key(b)===p.routineBuildingKey;
      const activeTrip=valid&&p.state==='walk'&&!p.boarding&&!p.off;
      const activeStay=valid&&p.state==='inside'&&p.routineAtKey===period(g.t,p.citizenSlot).key;
      if(valid&&(p.transitPlan||p.boarding||p.inTransit||p.crossingJunction||p.state==='queue'||activeTrip||activeStay))locks.set(p.citizenSlot,b);
    }
    const signature=[...locks].sort((a,b)=>a[0]-b[0]).map(([slot,b])=>slot+'='+key(b)).join('|');
    if(signature!==g._citizenLockSignature){g._citizenLockSignature=signature;g.citizenLockRevision=(g.citizenLockRevision||0)+1;}
    g.citizenLocks=locks;
  }
  function reconcile(g,peds,isSafe,findSafe){
    const wanted=desiredCount(g.pop),changes=[];
    for(const p of peds||[]){
      const slot=p.citizenSlot;if(!Number.isInteger(slot)||slot<0||slot>=LIMIT||p.gone||p.citizenRestorePending)continue;
      if(slot>=wanted&&p.citizenLifecycle==='dormant'){capture(g,p,!!(isSafe&&isSafe(p)));continue;}
      if(slot<wanted){
        if(p.citizenLifecycle==='dormant'){
          const safeHere=!isSafe||isSafe(p);let pose=null;
          const now=Number.isFinite(g.vt)?g.vt:0,retryUnchanged=p.citizenRetryCitizenRevision===g.citizenRevision&&p.citizenRetryRoadRevision===g.roadRevision;
          if(!pose&&retryUnchanged&&now<(p.citizenRetryAt||0))continue;
          if(findSafe)pose=findSafe(p);
          if(pose&&isSafe&&!isSafe({...p,x:pose.x,y:pose.y,state:'dormant'}))pose=null;
          if(!pose){p.citizenRetryAt=now+1;p.citizenRetryCitizenRevision=g.citizenRevision;p.citizenRetryRoadRevision=g.roadRevision;continue;}
          p.x=pose.x;p.y=pose.y;p.citizenRetryAt=0;p.citizenRetryCitizenRevision=null;p.citizenRetryRoadRevision=null;
          p.citizenLifecycle='active';p.state='routineWait';p.dest=null;p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.routineTime=null;p.routineTripElapsed=0;p.path=null;p.vx=p.vy=0;
          capture(g,p,!!(isSafe&&isSafe(p)));changes.push({slot,from:'dormant',to:'active',relocated:!safeHere});
        }else if(p.citizenLifecycle==='retiring'){p.citizenLifecycle='active';changes.push({slot,from:'retiring',to:'active'});}
        else if(!p.citizenLifecycle)p.citizenLifecycle='active';
        continue;
      }
      if(!p.citizenLifecycle||p.citizenLifecycle==='active'){p.citizenLifecycle='retiring';changes.push({slot,from:'active',to:'retiring'});}
      if(p.citizenLifecycle!=='retiring')continue;
      const settled=p.state==='inside'||p.state==='routineWait';
      const safe=settled&&!p.stationTrip&&!p.boarding&&!p.boardingVehicle&&!p.clearanceVehicle&&!(p.off>0)&&!p.crossingJunction&&!p.crossingEmergencyId&&!(p.junctions&&p.junctions.size)&&p.state!=='queue'&&(!isSafe||isSafe(p));
      if(!safe)continue;
      p.transitPlan=null;p.transitLeg=null;p.transitWaitElapsed=0;
      p.citizenLifecycle='dormant';p.state='dormant';p.dest=null;p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.routineDeferred=false;p.routineTripElapsed=0;p.path=null;p.vx=p.vy=0;
      capture(g,p,!!(isSafe&&isSafe(p)));changes.push({slot,from:'retiring',to:'dormant'});
    }
    return {wanted,changes};
  }
  // Relationships are long-term preferences. They do not occupy a building,
  // claim a seat or bypass daily admission priority at a scarce destination.
  // Keep the building objects while playing (a move preserves the object).
  // A retired slot may keep a preference, never a reservation.
  const ties=new WeakMap();
  function resetTies(g){
    ties.delete(g);
    cache.delete(g);
    visits.delete(g);
    delete g._citizenRefsOpaque;
    delete g._citizenEntriesOpaque;
  }
  function adoptTies(g,draft){
    ties.delete(g);
    cache.delete(g);
    visits.delete(g);
    if(ties.has(draft))ties.set(g,ties.get(draft));
    if(visits.has(draft))visits.set(g,visits.get(draft));
    if(!('_citizenRefsOpaque' in draft))delete g._citizenRefsOpaque;
    if(!('_citizenEntriesOpaque' in draft))delete g._citizenEntriesOpaque;
  }
  function loadTies(g,raw,byKey=new Map(g.buildings.map(b=>[key(b),b]))){
    resetTies(g);
    const rows=[];
    const valid=k=>k===null||typeof k==='string'&&k.length>0&&k.length<=120;
    const validRows=raw&&raw.v===1&&Object.keys(raw).every(k=>k==='v'||k==='r')&&
      Array.isArray(raw.r)&&raw.r.length<=LIMIT&&raw.r.every(row=>{
        if(!Array.isArray(row)||row.length!==3)return false;
        const [slot,home,primary]=row;
        if(!Number.isInteger(slot)||slot<0||slot>=LIMIT||rows[slot]||!valid(home)||!valid(primary))return false;
        rows[slot]={home:byKey.get(home)||null,primary:byKey.get(primary)||null};
        return true;
      });
    // Preserve unrecognized extensions, including explicit null, verbatim.
    ties.set(g,validRows?{rows}:{rows:[],opaque:raw});
  }
  function saveTies(g){
    const memo=ties.get(g);
    if(!memo)return undefined;
    if('opaque' in memo)return memo.opaque;
    const available=new Set(g.buildings),saved=b=>available.has(b)?key(b):null;
    const r=[];
    memo.rows.forEach(({home,primary},slot)=>r.push([slot,saved(home),saved(primary)]));
    return {v:1,r};
  }

  // Preserve v1 ties and v3 snapshots for older clients. This small index
  // binds their spatial keys to the original buildings, even on a reused lot.
  // Resolve only the three possible references per representative.
  function readSave(g,data,duplicates){
    const has=k=>Object.prototype.hasOwnProperty.call(data,k);
    if(!has('citizenTies')&&!has('citizens')&&!has('citizenRefs')&&!has('citizenEntries'))return;
    const byKey=new Map(g.buildings.map(b=>[key(b),b]));
    const raw=data.citizenRefs,refs=new Map();
    const known=raw&&raw.v===1&&Object.keys(raw).every(k=>k==='v'||k==='r')&&
      Array.isArray(raw.r)&&raw.r.length<=3*LIMIT&&raw.r.every(row=>{
        if(!Array.isArray(row)||row.length!==2)return false;
        const [address,id]=row;
        if(typeof address!=='string'||!address||address.length>120||refs.has(address)||
           !Number.isInteger(id)||id<1||id>0x7fffffff)return false;
        refs.set(address,id);
        return true;
      });
    const byId=new Map();
    if(data.buildingIdsVersion===1){
      // Only trust unambiguous original IDs. Fresh repair IDs cannot prove
      // ownership of an old address. Duplicate IDs use the legacy address.
      data.buildings.forEach((b,i)=>{
        if(b.id===g.buildings[i].id&&!duplicates.has(b.id))byId.set(b.id,g.buildings[i]);
      });
    }
    if(known&&data.buildingIdsVersion===1){
      for(const [address,id] of refs){
        if(duplicates.has(id))continue;
        const b=byId.get(id);
        byKey.set(address,b&&address.startsWith(b.type+':')?b:null);
      }
    }
    if(has('citizenTies'))loadTies(g,data.citizenTies,byKey);
    if(has('citizenEntries'))readEntries(g,data.citizenEntries,byId);
    if(has('citizenRefs')&&!known)g._citizenRefsOpaque=raw;
    if(!has('citizens'))return;
    const records=decode(data.citizens);
    if(!records){
      g._citizenOpaqueSet=true;
      g._citizenOpaque=data.citizens;
      return;
    }
    g.citizenRecords=records;
    for(const row of records)if(row[3]&&!byKey.has(row[3]))byKey.set(row[3],null);
    retarget(g,byKey);
    g._citizenLastValid={v:3,r:records.map(row=>row.slice())};
  }

  function retarget(g,changes){
    // Update the fallback copy as well. A later invalid in-memory pose must
    // not bring back a demolished destination or an old indoor reservation.
    for(const records of [g.citizenRecords,g._citizenLastValid?.r]){
      if(!Array.isArray(records))continue;
      for(const row of records){
        if(!Array.isArray(row)||!row[3]||!changes.has(row[3]))continue;
        const b=changes.get(row[3]);
        if(!b){row[3]=null;row[4]=2;}
        else if(key(b)!==row[3]||b.state==='build'){row[3]=key(b);row[4]=0;}
      }
    }
  }

  function writeSave(g,data){
    writeEntries(g,data);
    const links=saveTies(g);
    if(links!==undefined)data.citizenTies=links;
    if(g._citizenOpaqueSet)data.citizens=g._citizenOpaque;
    else{
      const records=g.citizenRecords.length&&decode({v:3,r:g.citizenRecords});
      if(records)g._citizenLastValid={v:3,r:records};
      if(g._citizenLastValid)data.citizens=g._citizenLastValid;
    }
    if('_citizenRefsOpaque' in g){data.citizenRefs=g._citizenRefsOpaque;return;}
    const addresses=new Set();
    if(!g._citizenOpaqueSet)for(const row of data.citizens?.r||[])if(row[3])addresses.add(row[3]);
    if(!('opaque' in (ties.get(g)||{})))for(const [,home,primary] of links?.r||[]){
      if(home)addresses.add(home);
      if(primary)addresses.add(primary);
    }
    if(!addresses.size)return;
    const r=[];
    for(const b of g.buildings){
      const address=key(b);
      if(addresses.has(address)&&Number.isInteger(b.id))r.push([address,b.id]);
    }
    data.citizenRefs={v:1,r};
  }
  function relationships(g,slot){
    if(!Number.isInteger(slot)||slot<0||slot>=desiredCount(g.pop))return null;
    plan(g,slot);
    return cache.get(g).relationships[slot];
  }
  // Existing homes and workplaces take priority before any newcomers
  // choose. A newly built office must not reshuffle an established street.
  function allocateTies(g,count,homes,jobs,schools){
    let memo=ties.get(g);
    if(!memo)ties.set(g,memo={rows:[]});
    const result=Array.from({length:count},(_,slot)=>({home:null,primary:null,role:role(slot),householdId:null}));
    const seats=new Map(),residents=new Map();
    const available=b=>b&&(seats.get(b)||0)<capacity(b);
    const take=(slot,field,b)=>{
      result[slot][field]=b;
      seats.set(b,(seats.get(b)||0)+1);
    };
    for(let i=0;i<count;i++){
      const home=memo.rows[i]?.home;
      if(homes.includes(home)&&available(home))take(i,'home',home);
    }
    for(let i=0;i<count;i++){
      const link=result[i];
      if(!link.home){
        const start=Math.floor(seed(i)*homes.length);
        for(let j=0;j<homes.length;j++){
          const b=homes[(start+j)%homes.length];
          if(available(b)){take(i,'home',b);break;}
        }
      }
      if(!link.home)continue;
      let group=residents.get(link.home);
      if(!group)residents.set(link.home,group=[]);
      link.householdId='household:'+(group.length%2?group[group.length-1]:i);
      group.push(i);
    }
    for(let i=0;i<count;i++){
      const primary=memo.rows[i]?.primary;
      if((role(i)==='student'?schools:jobs).includes(primary)&&available(primary))take(i,'primary',primary);
    }
    for(let i=0;i<count;i++){
      const link=result[i],school=link.role==='student';
      if(!link.primary){
        const list=school?schools:jobs,start=Math.floor(seed(i)*list.length);
        let best=null,score=Infinity;
        for(let j=0;j<list.length;j++){
          const b=list[(start+j)%list.length];
          if(!available(b))continue;
          const distance=link.home?Math.hypot(b.x-link.home.x,b.y-link.home.y):0;
          const production=activityProfile(b)==='work';
          const mismatch=link.role==='service'&&production||link.role==='commuter'&&!production;
          // Prefer the usual kind of workplace when the extra commute
          // fits within a neighbourhood (24 tiles, about 600 metres).
          const penalty=mismatch?24:0;
          if(distance+penalty<score){best=b;score=distance+penalty;}
        }
        if(best)take(i,'primary',best);
      }
      // An upgrade closes its building for a turn. Do not lose the old
      // address if the resident makes a temporary visit elsewhere.
      const prev=memo.rows[i];
      const remember=field=>{
        const old=prev?.[field];
        return old?.state==='build'&&g.buildings.includes(old)?old:link[field];
      };
      memo.rows[i]={home:remember('home'),primary:remember('primary')};
      Object.freeze(link);
    }
    return result;
  }
  function plan(g,slot){
    const signature=(g.buildings||[]).map(b=>b?[key(b),b.state,b.level].join('/'):'-').join('|');
    const weather=typeof g.weather==='string'?g.weather:'clear';
    const prior=cache.get(g);
    const populationCount=desiredCount(g.pop);
    if(prior&&prior.t===g.t&&prior.signature===signature&&prior.buildings===g.buildings&&prior.revision===g.citizenRevision&&prior.lockRevision===g.citizenLockRevision&&prior.populationCount===populationCount&&prior.weather===weather)return prior.assignments[slot]||null;
    const buildings=(g.buildings||[]).filter(b=>b&&b.state!=='build'&&BUILDINGS[b.type]&&Number.isFinite(b.x)&&Number.isFinite(b.y));
    const ranked=cat=>buildings.filter(b=>cat.includes(BUILDINGS[b.type].cat)).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
    const pools={home:ranked(['home']),work:ranked(['prod','service']),errand:ranked(['service','prod']),leisure:ranked(['park','landmark','service'])};
    // Keep a stable primary destination across the two weekday work
    // windows. Reuse existing occupancy locks and capacity accounting.
    const education=ranked(['service','landmark']).filter(b=>activityProfile(b)==='study');
    const jobs=ranked(['prod','service','landmark']).filter(b=>
      b.type!=='fountain'&&['work','food','service','culture'].includes(activityProfile(b)));
    const links=allocateTies(g,populationCount,pools.home,jobs,education);
    const service=jobs.filter(b=>['food','service','culture'].includes(activityProfile(b)));
    const otherJobs=jobs.filter(b=>activityProfile(b)==='work');
    const food=pools.errand.filter(b=>activityProfile(b)==='food');
    const otherErrands=pools.errand.filter(b=>['service','culture'].includes(activityProfile(b)));
    const preferences=new Map();
    function preferred(slot,list){
      const home=links[slot].home;
      let ranks=preferences.get(home);
      if(!ranks)preferences.set(home,ranks=new Map());
      if(ranks.has(list))return ranks.get(list);
      const cost=b=>home?Math.hypot(b.x-home.x,b.y-home.y):0;
      const result=list.slice().sort((a,b)=>cost(a)-cost(b));
      ranks.set(list,result);
      return result;
    }
    const used=new Map(),assignments=new Array(LIMIT),day=period(g.t,0).day;
    for(const [locked,b] of g.citizenLocks||[]){
      if(!Number.isInteger(locked)||locked<0||locked>=LIMIT||!buildings.includes(b))continue;
      used.set(b,(used.get(b)||0)+1);assignments[locked]={...period(g.t,locked),target:b,targetKey:key(b),locked:true};
    }
    // Pair representatives by a stable home preference. On weekends
    // housemates try the same outing during overlapping leisure windows.
    // A seat is never reserved on a companion's behalf.
    const companions=new Map();
    const firstMember=new Map();
    for(let i=0;day%7>=5&&i<populationCount;i++){
      const household=links[i].householdId;
      if(!household)continue;
      if(!firstMember.has(household))firstMember.set(household,i);
      else{
        const partner=firstMember.get(household);
        companions.set(i,partner);companions.set(partner,i);
      }
    }
    // Rotate priority once per simulated day so persistent scarcity does not
    // permanently favor the same representative slot.
    for(let i=0;i<LIMIT;i++){
      const current=(day+i)%LIMIT;if(current>=populationCount)continue;const phase=period(g.t,current);
      if(assignments[current])continue;
      const badOutdoorWeather=weather==='rain'||weather==='snow'||weather==='storm';
      const order=phase.activity==='home'?['home']:phase.activity==='work'?['work','home']:phase.activity==='errand'?['errand','home']:
        badOutdoorWeather?['home','leisure']:['leisure','home'];
      let target=null;
      for(const kind of order){
        let list=pools[kind],rankedJob=false;
        if(kind==='home'){
          const home=links[current].home;
          if(home&&(used.get(home)||0)<capacity(home)){target=home;break;}
          continue;
        }
        if(kind==='work'){
          const primary=links[current].primary;
          if(primary&&(used.get(primary)||0)<capacity(primary)){target=primary;break;}
          const routine=role(current);
          if(routine==='flexible'&&phase.key.endsWith(':3')&&service.length){
            list=preferred(current,service).concat(otherJobs);rankedJob=true;
          }else if(routine==='student'&&education.length){
            list=preferred(current,education);
            rankedJob=true;
          }else if(routine==='service'){
            if(service.length){
              list=preferred(current,service).concat(otherJobs);
              rankedJob=true;
            }else list=jobs;
          }else list=jobs;
        }else if(kind==='errand'){
          if(food.length){
            list=preferred(current,food).concat(otherErrands);
            rankedJob=true;
          }
        }
        let preference=current;
        const companion=companions.get(current);
        if(kind==='leisure'&&phase.weekend&&phase.activity==='leisure'&&companion!==undefined&&
           period(g.t,companion).key===phase.key)preference=Math.min(current,companion);
        const start=!rankedJob&&list.length?Math.floor(seed(preference)*list.length)%list.length:0;
        for(let j=0;j<list.length;j++){const b=list[(start+j)%list.length];if((used.get(b)||0)<capacity(b)){target=b;break;}}
        if(target)break;
      }
      if(target)used.set(target,(used.get(target)||0)+1);
      assignments[current]={...phase,target,targetKey:target?key(target):null};
    }
    cache.set(g,{t:g.t,signature,buildings:g.buildings,revision:g.citizenRevision,lockRevision:g.citizenLockRevision,populationCount,weather,assignments,relationships:links});
    return assignments[slot]||null;
  }
  // v1/v2 rows are [slot, activity, phase, buildingKey, state, x, y]; v3
  // appends lifecycle ('active'|'retiring'|'dormant'). State 3 is dormant.
  // Null coordinates mean no safe off-road pose was captured.
  function decode(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>k!=='v'&&k!=='r'))return null;
    if(![1,2,3].includes(raw.v)||!Array.isArray(raw.r)||raw.r.length>LIMIT)return null;
    const seen=new Set(),out=[];
    for(const row of raw.r){
      if(!Array.isArray(row)||(raw.v===3?row.length!==8:row.length!==7))return null;
      const [slot,activity,phase,target,state,x,y,lifecycle='active']=row;
      if(!Number.isInteger(slot)||slot<0||slot>=LIMIT||seen.has(slot)||!['home','work','errand','leisure'].includes(activity)||typeof phase!=='string'||phase.length>80||![0,1,2,...(raw.v===3?[3]:[])].includes(state))return null;
      if(!['active','retiring','dormant'].includes(lifecycle)||(raw.v!==3&&lifecycle!=='active'))return null;
      if(state===2){if(raw.v<2||target!==null)return null;}
      else if(state===3){if(raw.v!==3||target!==null||lifecycle!=='dormant')return null;}
      else if(typeof target!=='string'||target.length>120||!target)return null;
      if(lifecycle==='dormant'&&state!==3)return null;
      const absent=x===null&&y===null;
      if(!absent&&(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=GRID||y>=GRID))return null;
      seen.add(slot);out.push([slot,activity,phase,target,state,x,y,lifecycle]);
    }
    return out.sort((a,b)=>a[0]-b[0]);
  }
  function capture(g,p,safe){
    if(g._citizenOpaqueSet||!Array.isArray(g.citizenRecords)||!Number.isInteger(p.citizenSlot)||
       p.citizenSlot<0||p.citizenSlot>=LIMIT||p.boarding||p.gone||p.inTransit||p.stationTrip||p.citizenRestorePending)return;
    const dormant=p.citizenLifecycle==='dormant';
    // A stop wait still has a destination. Resume on foot at the last
    // checked surface anchor, without restoring vehicle or queue ownership.
    const stopWait=p.state==='routineWait'&&p.transitLeg==='waiting'&&p.transitPlan&&!p.transitPlan.cancelled;
    const waiting=p.state==='routineWait'&&!stopWait;
    if(!dormant&&!p.routineActivity)return;
    if(!dormant&&!p.routinePhase)return;
    if(!dormant&&!waiting&&(!p.routineBuilding||!g.buildings.includes(p.routineBuilding)||p.routineBuilding.state==='build'))return;
    // A shop queue is live shared state. Restore its customer as a walker
    // at the last safe place and reacquire a slot with the current line.
    if(!dormant&&!waiting&&!stopWait&&p.state!=='walk'&&p.state!=='queue'&&!(p.state==='inside'&&p.routineAtKey))return;
    safe=safe&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<GRID&&p.y>=0&&p.y<GRID;
    const previous=g.citizenRecords.find(r=>r[0]===p.citizenSlot);
    const x=safe?Math.min(GRID-.0001,Math.round(p.x*10000)/10000):previous?.[5]??null;
    const y=safe?Math.min(GRID-.0001,Math.round(p.y*10000)/10000):previous?.[6]??null;
    const target=dormant||waiting?null:key(p.routineBuilding),state=dormant?3:waiting?2:p.state==='inside'?1:0,lifecycle=p.citizenLifecycle==='retiring'?'retiring':dormant?'dormant':'active';
    if(previous&&previous[1]===p.routineActivity&&previous[2]===p.routinePhase&&previous[3]===target&&previous[4]===state&&previous[5]===x&&previous[6]===y&&previous[7]===lifecycle)return;
    const row=[p.citizenSlot,p.routineActivity||'home',p.routinePhase||period(g.t,p.citizenSlot).key,target,state,x,y,lifecycle];
    const existing=g.citizenRecords.findIndex(r=>r[0]===p.citizenSlot);
    if(existing<0)g.citizenRecords.push(row);else g.citizenRecords[existing]=row;
  }
  // Brief exchanges during an existing wait. Pairing never reserves a place,
  // delays a departure or changes a route. Reconstruct from the active roster.
  function conversations(peds,time,dt,near,clear){
    const waiting=[];
    for(const p of peds){
      p.chatTarget=0;
      if(p.idle&&!p.gone&&!p.boarding&&!p.crossingJunction&&!p.stationTrip&&
         !p.clearanceVehicle&&(p.umbrellaBlend||0)<.1&&
         (p.state==='routineWait'||(p.state==='queue'&&p.qSlot>0)))
        waiting.push(p);
    }
    const order=p=>p.citizenSlot??(LIMIT+(p.seed||0));
    waiting.sort((a,b)=>order(a)-order(b));
    const available=new Set(waiting);
    for(let i=0;i<waiting.length;i++){
      const a=waiting[i];
      if(!available.delete(a))continue;
      let b=null,nearest=.85;
      for(const q of near(a,.85)){
        if(!available.has(q)||a.state!==q.state||a.dest!==q.dest)continue;
        const d=Math.hypot(a.x-q.x,a.y-q.y);
        if(d>=.36&&(d<nearest||(d===nearest&&b&&order(q)<order(b)))&&clear(a,q)){nearest=d;b=q;}
      }
      if(!b)continue;
      available.delete(b);
      const phase=(time+seed(Math.floor(997*order(a)+31*order(b)))*11)%11;
      if(phase>=6)continue;
      const face=(p,q,speaking)=>{
        const angle=Math.atan2(p.fy??1,p.fx||0);
        const delta=Math.atan2(q.y-p.y,q.x-p.x)-angle;
        const yaw=angle+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*5));
        p.fx=Math.cos(yaw);p.fy=Math.sin(yaw);
        if(speaking)p.chatTarget=.67+.21*Math.sin(phase*5)+.1*Math.sin(phase*9);
      };
      face(a,b,phase<2.8);face(b,a,phase>3.1);
    }
    for(const p of peds){
      const blend=p.chatBlend||0;
      if(blend||p.chatTarget){
        p.chatBlend=blend+(p.chatTarget-blend)*(1-Math.exp(-dt*8));
        if(p.chatBlend<.001)p.chatBlend=0;
      }
    }
  }
  return {resetTies,adoptTies,loadTies,saveTies,readSave,writeSave,retarget,relationships,visitorTrip,nextVisit,role,activityProfile,buildingActivity,conversations,LIMIT,DAY_SECONDS,MAX_TRIP_SECONDS,ACTIVITY_SAMPLE_LIMIT,seed,key,period,populationActivity,capacity,desiredCount,reconcile,recordEntry,representatives,journey,attendance,snapshotLocks,plan,decode,capture};
})();
