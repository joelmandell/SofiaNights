'use strict';
/* Normalized pedestrian rig, +Z forward, ground at Y=0.
   Presentation scale is applied by the renderer, not to simulation distances. */
const SofiaPedRig=(()=>{
  const TAU=Math.PI*2, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const phase=p=>((Number.isFinite(p)?p:0)%TAU+TAU)%TAU;
  const gait=g=>clamp(Number.isFinite(g)?g:0,0,1);
  const lengths=Object.freeze({thigh:.235,shin:.225,upperArm:.17,forearm:.155});
  function joints(p,g){
    p=phase(p);g=gait(g);
    const bob=g*(1-Math.cos(p*2))*.006;
    return {hip:.47+bob,shoulder:.78+bob};
  }
  // Solve the elbow/knee on a plane chosen by the pole. Clamp unreachable
  // targets before calculating the joint, keeping both segment lengths fixed.
  function twoBone(root,target,a,b,pole){
    const d=target.map((v,i)=>v-root[i]),raw=Math.hypot(...d);
    const u=raw>1e-8?d.map(v=>v/raw):[0,-1,0];
    const r=clamp(raw,Math.abs(a-b)+1e-6,a+b-1e-6);
    const dot=pole.reduce((s,v,i)=>s+v*u[i],0);
    let n=pole.map((v,i)=>v-dot*u[i]),nl=Math.hypot(...n);
    if(nl<1e-8){
      const fallback=Math.abs(u[0])<.8?[1,0,0]:[0,0,1];
      const q=fallback.reduce((s,v,i)=>s+v*u[i],0);
      n=fallback.map((v,i)=>v-q*u[i]);nl=Math.hypot(...n);
    }
    const along=(a*a-b*b+r*r)/(2*r),bend=Math.sqrt(Math.max(0,a*a-along*along));
    return {root, joint:root.map((v,i)=>v+u[i]*along+n[i]/nl*bend),
      end:root.map((v,i)=>v+u[i]*r)};
  }
  function leg(p,g,side){
    const j=joints(p,g),a=phase(p+(side>0?0:Math.PI));g=gait(g);
    const stride=-Math.cos(a)*.140*g,lift=Math.max(0,Math.sin(a))**2*.070*g;
    const x=-side*.080*.55;
    const q=twoBone([x,j.hip,0],[x,.046+lift,stride],lengths.thigh,lengths.shin,[0,0,1]);
    return {...q,lift};
  }
  function arm(p,g,side,action='walk'){
    const j=joints(p,g),x=-side*.102*1.03;
    const root=[x,j.shoulder+.010,0];
    if(action==='photo')return twoBone(root,[-side*.034,j.shoulder+.080,.080],lengths.upperArm,lengths.forearm,[-side*.5,-1,0]);
    if(action==='umbrella'&&side===1)return twoBone(root,[-.075,j.shoulder-.13,.055],lengths.upperArm,lengths.forearm,[-1,-1,0]);
    // The foot is behind at zero phase. Advance the opposite
    // shoulder there, with the forearm trailing slightly.
    const swing=-.14+side*Math.cos(phase(p)-.06)*gait(g)*.33;
    const joint=[x,root[1]-Math.cos(swing)*lengths.upperArm,Math.sin(swing)*lengths.upperArm];
    const bend=.22+gait(g)*(.08+side*Math.cos(phase(p)-.31)*.39);
    return {root,joint,end:[x,joint[1]-Math.cos(bend)*lengths.forearm,joint[2]+Math.sin(bend)*lengths.forearm]};
  }
  // Hysteresis keeps a walker from repeatedly rebuilding at an LOD boundary.
  function detail(distance,previous){
    if(previous==='near'&&distance<4.5)return 'near';
    if(previous==='far'&&distance>10)return 'far';
    return distance<3.5?'near':distance>12?'far':'mid';
  }
  function frames(p, count=12){
    const q=phase(p)/TAU*count,i=Math.floor(q);
    return {a:i,b:(i+1)%count,t:q-i};
  }
  const importBudget=Object.freeze({actors:8,triangles:54000});
  function selectImports(candidates){
    return new Set(candidates.filter(q=>q.lod==='near'&&Number.isFinite(q.distance)&&q.distance>=0)
      .sort((a,b)=>a.distance-b.distance).slice(0,importBudget.actors));
  }
  return Object.freeze({lengths,joints,leg,arm,detail,frames,gait,importBudget,selectImports});
})();
