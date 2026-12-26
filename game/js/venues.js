'use strict';
// Each visit lives only as long as the walking controller's room.
const Venues=(()=>{
  const halls=new Set(['theatre','theater','ndk']);
  const civic=new Set(['hospital','nationallibrary','library']);
  const has=t=>halls.has(t)||civic.has(t);
  const scene=t=>halls.has(t)?Auditorium:CivicInteriors;
  const roles={usher:1,technician:3,librarian:10,clinician:8};
  function roster(type){
    return scene(type).staff(type).map((person,i)=>({...person,
      seed:((roles[person.role]+(i||type==='theater'?7:0))%24+.5)/997}));
  }
  // The desk action solves the two arm chains, including palm orientation.
  // Props are in room coordinates. Convert their contact points back into
  // normalized wrist targets, allowing for the pivot up the forearm.
  function staffPose(type,room,model,idle,person,t,bar){
    const {role,x,z,yaw,seed}=person;
    const scale=.328+seed*.65,c=Math.cos(yaw),s=Math.sin(yaw);
    const usher=role==='usher',tech=role==='technician';
    const elapsed=room.order?Math.max(0,room.age-room.order.start):0;
    const greeting=Math.max(0,1-Math.hypot(room.x-x,room.y-z)/.64);
    const cue=Math.sin(Math.PI*Math.min(1,elapsed/2.5));
    const hands=[1,-1].map(sign=>{
      if(usher){
        // Keep programmes in one hand while indicating the centre aisle.
        const lift=Math.max(cue,greeting);
        const target=sign>0?[.11,.665+.011*Math.sin(t*2),.128]:
          [-.109-.121*lift,.539+.17*lift+.008*Math.cos(t*2),.108+.083*lift];
        return {sign,target,stroke:0};
      }
      const p=tech?Auditorium.fader(type,room,sign):CivicInteriors.contact(type,room,sign);
      const dx=p.x-x,dz=p.z-z;
      return {sign,stroke:p.press,target:[
        (dx*c-dz*s)/scale+sign*.029,(p.y-.003)/scale+.042,(dx*s+dz*c)/scale-.139]};
    });
    const result=SofiaActorAssets.actionPose(model,idle,'desk',1,hands);
    if(usher&&hands[0].hand){
      // Folded programmes track the solved wrist, including any IK limits.
      const {hand,forward,across}=hands[0];
      const point=(u,d,h)=>{
        const a=hand[0]+u*across[0]+d*forward[0],b=hand[1]+u*across[1]+d*forward[1]+h,
          v=hand[2]+u*across[2]+d*forward[2];
        return [x+scale*(a*c+v*s),.003+b*scale,z+scale*(v*c-a*s)];
      };
      for(let i=0;i<14;i++){
        const u=(i-6.5)*.009;
        bar(point(u,.067,-.023),point(u,.243,-.023),.0019,i===0?'#752334':'#efe1c0',6);
      }
      for(let i=0;i<4;i++){
        const d=.193+.011*i;
        bar(point(-.041,d,-.016),point(i===3?.015:.041,d,-.016),.0008,i?'#6c4830':'#b23231',6);
      }
    }
    return result;
  }
  function clear(t,x,z,r){
    return scene(t).clear(t,x,z,r)&&scene(t).staff(t).every(p=>Math.hypot(x-p.x,z-p.z)>r+.082);
  }
  function close(room){
    return halls.has(room.entry.style)||Math.abs(room.x)<.26&&room.y<.33;
  }
  function controls(room,bar){
    const type=room.entry.style,hall=halls.has(type),clinic=type==='hospital';
    const text=(en,bg)=>LANG==='bg'?bg:en;
    const label=type==='ndk'?text('Hall 1 · Lighting demo','Зала 1 · Светлинно шоу'):
      hall?text('Watch rehearsal','Гледай репетиция'):clinic?text('Get visitor pass','Вземи пропуск'):text('Browse a book','Разгледай книга');
    const active=!!room.order;
    if(!active&&!close(room)){bar.textContent=text('Walk to reception','Отиди до гишето');return;}
    const b=document.createElement('button');b.type='button';
    b.textContent=!active?label:hall?text('End preview','Край на прегледа'):clinic?text('Return pass','Върни пропуска'):text('Return book','Върни книгата');
    b.onclick=()=>{
      if(SofiaWalk.room!==room||active!==!!room.order||(!active&&!close(room)))return;
      room.order=active?null:{start:room.age,item:0};
    };
    bar.append(b);
  }
  return {has,scene,roster,staffPose,clear,close,controls,performance:t=>halls.has(t)};
})();
