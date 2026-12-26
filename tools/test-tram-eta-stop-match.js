{
'use strict';const h=require('./traffic-fixture-harness');const f=`const fleet=Trams.__fleet(),trams=fleet.filter(t=>['13','27'].includes(t.route.num)&&t.path.stops.some(s=>s.n==='БУЛ. ВИТОША'));const original=[...trams],stop=TRAM_STOPS.find(s=>s.n==='БУЛ. ВИТОША'&&s.nums.includes('13'));let rows=[];for(const tr of original){const actual=tr.path.stops.find(s=>s.n===stop.n);for(const dir of [1,-1]){fleet.splice(0,fleet.length,tr);tr.s=actual.s-dir*.1;tr.dir=dir;tr.dwell=0;tr.at=null;tr.clearanceBlocked=false;const before=JSON.stringify(tr),eta=Trams.nextAt(stop.x,stop.y,.01).eta.find(x=>x.num===tr.route.num);if(!eta||eta.seconds!==1)throw Error('wrong approaching ETA '+JSON.stringify({route:tr.route.num,dir,actual,eta}));if(before!==JSON.stringify(tr))throw Error('ETA mutated actor');for(let i=0;i<15&&!tr.dwell;i++)Trams.update(.05);if(!tr.dwell||tr.at?.n!==stop.n||Math.abs(tr.s-actual.s)>1e-8)throw Error('actual stop event missing '+JSON.stringify({route:tr.route.num,dir,s:tr.s,dwell:tr.dwell}));const arrived=Trams.nextAt(stop.x,stop.y,.01).eta.find(x=>x.num===tr.route.num);if(!arrived||arrived.seconds!==0)throw Error('current stop not immediate');rows.push({route:tr.route.num,dir,eta:eta.seconds,arrived:arrived.seconds});}}if(rows.length<4)throw Error('insufficient real route variants');return rows;`;console.log(JSON.stringify(new Function(h.prefix+h.code+f)(),null,2));

}
{
'use strict';const h=require('./traffic-fixture-harness');const f=`const fleet=Trams.__fleet(),tr=fleet.find(t=>t.route.num==='13'&&t.path.stops.some(s=>s.n==='БУЛ. ВИТОША'));const st=TRAM_STOPS.find(s=>s.n==='БУЛ. ВИТОША'&&s.nums.includes('13')),actual=tr.path.stops.find(s=>s.n===st.n);fleet.splice(0,fleet.length,tr);tr.s=actual.s-.1;tr.dir=1;tr.dwell=0;const get=()=>Trams.nextAt(st.x,st.y,.01).eta.find(x=>x.num==='13');let duplicate={...actual,s:actual.s+3};tr.path.stops.push(duplicate);let dup=get();if(dup?.seconds!==null)throw Error('duplicate not unavailable');tr.path.stops.pop();let bad={...actual,x:undefined};tr.path.stops.push(bad);let missing=get();if(missing?.seconds!==null)throw Error('missing coordinates not unavailable');tr.path.stops.pop();const original=st.nums;st.nums=['27'];let wrong=Trams.nextAt(st.x,st.y,.01).eta;st.nums=original;if(wrong.some(x=>x.num==='13'))throw Error('wrong-line ETA');tr.s=actual.s;tr.dwell=5;tr.at=actual;let current=get();if(current?.seconds!==0)throw Error('current stop dwell not immediate');return {dup,missing,wrong,current};`;console.log(JSON.stringify(new Function(h.prefix+h.code+f)(),null,2));

}

{
  const h=require('./traffic-fixture-harness');
  new Function('assert',h.prefix+h.code+`
    const fleet=Trams.__fleet(),station=TRAM_STOPS.find(s=>s.n==='БУЛ. ВИТОША'&&s.nums.includes('13'));
    const tram=fleet.find(t=>t.route.num==='13'&&t.path.stops.some(s=>s.n===station.n));
    const platform=tram.path.stops.find(s=>s.n===station.n);
    fleet.splice(0,fleet.length,tram);
    const arrival=()=>Trams.nextAt(station.x,station.y,.01).eta[0];
    for(const dir of [-1,1]){
      Object.assign(tram,{s:platform.s-dir*.005,dir,dwell:0,at:null,clearanceBlocked:true,clearanceReason:'rail-junction'});
      assert.equal(arrival().seconds,null,'blocked short of berth');
      assert.equal(arrival().waitReason,'rail-junction');
      tram.clearanceBlocked=false;
      assert.equal(arrival().seconds,1,'approaching berth');
    }
    tram.path.stops=tram.path.stops.filter(s=>s!==platform);
    assert.equal(arrival(),undefined,'run passing a platform without a stop event');
  `)(require('node:assert/strict'));
}

{
  const {prefix,code}=require('./traffic-fixture-harness');
  new Function('assert',prefix+code+`
    const fleet=Trams.__fleet(),station=TRAM_STOPS.find(s=>s.n==='БУЛ. ВИТОША'&&s.nums.includes('13'));
    const tram=fleet.find(t=>t.route.num==='13'&&t.path.stops.some(s=>s.n===station.n));
    const platform=tram.path.stops.find(s=>s.n===station.n);
    fleet.splice(0,fleet.length,tram);
    const original=tram.path;
    const arrival=()=>Trams.nextAt(station.x,station.y,.01).eta[0];
    for(const dir of [-1,1]){
      const outside=platform.s-dir*.05;
      tram.path={...original, ...(dir>0?{endS:outside}:{serviceStart:outside})};
      Object.assign(tram,{s:platform.s-dir*.1,dir,dwell:0,at:null,clearanceBlocked:false});
      assert.equal(arrival(),undefined,'ETA advertised a stop beyond the actual turnback');
      tram.path={...original,...(dir>0?{endS:platform.s}:{serviceStart:platform.s})};
      assert.equal(arrival()?.seconds,1,'terminal platform lost its approaching ETA');
      assert.equal(arrival()?.nextStop,null,'ETA advertised a next stop beyond the terminal');
      Object.assign(tram,{s:platform.s,dwell:5,at:platform});
      assert.equal(arrival()?.seconds,0,'terminal dwell must remain immediate');
    }
    // A public marker absent from the source stop inventory may be projected,
    // but that fallback must obey the same service bounds.
    const markerName=station.n;
    try {
      station.n='Unmapped fixture platform';
      tram.path={...original,endS:platform.s-.4};
      Object.assign(tram,{s:platform.s-.5,dir:1,dwell:0,at:null,clearanceBlocked:false});
      assert.equal(arrival(),undefined,'projected marker escaped the active service bounds');
    } finally {station.n=markerName;}
  `)(require('node:assert/strict'));
  console.log('Tram ETA service limits and terminal next-stop checks passed');
}
