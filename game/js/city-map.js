'use strict';
// Static, offline network overview. Coordinates are metres from City Garden.
const CityMap=(()=>{
  let loading,exteriors,timetable,shorelines,traffic;
  function loadTraffic(){
    if(!traffic)traffic=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/outer-traffic-data.js';
      script.onload=()=>resolve(SofiaOuterRoutes);
      script.onerror=()=>{traffic=null;reject(new Error('outer-traffic-data'));};
      document.head.appendChild(script);
    });
    return traffic;
  }
  function loadWater(){
    if(!shorelines)shorelines=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/outer-water-data.js';
      script.onload=()=>resolve(SofiaOuterWater);
      script.onerror=()=>{shorelines=null;reject(new Error('outer-water-data'));};
      document.head.appendChild(script);
    });
    return shorelines;
  }
  function loadTimetable(){
    if(!timetable)timetable=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/outer-transit-data.js';
      script.onload=()=>resolve(SofiaOuterTimetable);
      script.onerror=()=>{timetable=null;reject(new Error('outer-transit-data'));};
      document.head.appendChild(script);
    });
    return timetable;
  }
  function loadExteriors(){
    if(!exteriors)exteriors=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/outer-data.js';
      script.onload=()=>resolve(SofiaOuterBuildings);
      script.onerror=()=>{exteriors=null;reject(new Error('outer-data'));};
      document.head.appendChild(script);
    });
    return exteriors;
  }
  const modes=['','3','0','11','1'],colors=['','#ffbb63','#f88097','#42dcce','#949aff'];
  function load(){
    if(!loading)loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/city-data.js';
      script.onload=()=>resolve(SofiaCityData);
      script.onerror=()=>{loading=null;reject(new Error('city-data'));};
      document.head.appendChild(script);
    });
    return loading;
  }
  async function loadWorld(){
    const [data,buildings,table,water,routes]=await Promise.all([load(),loadExteriors(),loadTimetable(),loadWater(),loadTraffic()]);
    data.carRoutes=routes;
    data.water=water;
    data.buildings=buildings;
    data.timetable=table;
    return data;
  }
  async function open(ui,closeTransit){
    const closeMap=ui.modal({title:T('city_map'),sub:T('city_hint'),body:
      `<div class="city-tools" style="display:flex;flex-wrap:wrap;gap:4px">
       <button class="act">${T('city_center')}</button><button class="act">${T('city_obelya')}</button>
       <button class="act">−</button><button class="act">+</button>
       <select aria-label="${T('city_map')}">${T('city_modes').map((name,i)=>`<option value="${i}">${name}</option>`).join('')}<option value="5">${T('city_ring')}</option></select>
       </div><canvas class="city-view" style="width:100%;height:43vh;touch-action:none;background:#142236"></canvas>
       <div class="tram-attr">© OpenStreetMap contributors · ODbL<br>Sofia Urban Mobility Centre · GTFS · CC BY 4.0<br>Vehicle dimensions adapted from <a href="https://github.com/gor3a/vehicle-makes-models">vehicle-makes-models</a> · autoevolution.com · ODbL 1.0</div>`});
    const canvas=document.querySelector('#modal-root .modal-back:last-child .city-view');
    const bar=canvas.previousElementSibling,select=bar.querySelector('select');
    let data;
    try{[data]=await Promise.all([load(),loadWater()]);}catch{bar.textContent=T('city_failed');return;}
    if(!canvas.isConnected)return;
    const g=canvas.getContext('2d');
    let x=0,y=0,span=20000,drag,frame;
    function draw(){
      frame=0;
      const w=canvas.clientWidth,h=canvas.clientHeight,k=w/span,d=Math.min(devicePixelRatio,1.5);
      if(!w||!h)return;
      canvas.width=w*d;canvas.height=h*d;
      g.scale(d,d);
      const X=a=>w/2+(a-x)*k,Y=b=>h/2+(b-y)*k;
      function path(p,i){
        g.moveTo(X(p[i]),Y(p[i+1]));
        for(i+=2;i<p.length;i+=2)g.lineTo(X(p[i]),Y(p[i+1]));
      }
      g.beginPath();
      const halfHeight=h/(2*k);
      for(let i=Math.floor((x-span/2)/600);i<=Math.floor((x+span/2)/600);i++)
        for(let j=Math.floor((y-halfHeight)/600);j<=Math.floor((y+halfHeight)/600);j++){
          const cell=SofiaOuterWater[(i+2)+','+(j+2)];
          if(!cell)continue;
          for(let n=0;n<cell.length;n+=6){
            g.moveTo(X(cell[n]),Y(cell[n+1]));
            g.lineTo(X(cell[n+2]),Y(cell[n+3]));
            g.lineTo(X(cell[n+4]),Y(cell[n+5]));
            g.closePath();
          }
        }
      g.fillStyle='#267493';g.fill();
      g.beginPath();
      for(const p of data.roads){
        if(!p[0]&&span>6500)continue;
        path(p,1);
      }
      g.lineWidth=span<3000?2:1;g.strokeStyle='#425670';g.stroke();
      if(+select.value===5){
        g.beginPath();
        for(const p of data.roads)if(p[0]===2)path(p,1);
        g.strokeStyle='#ffcb66';g.lineWidth=3;g.stroke();
      }
      for(let m=1;m<modes.length;m++){
        if(+select.value&&+select.value!==m)continue;
        g.beginPath();
        for(const p of data.routes)if(p[0]===modes[m])path(p,2);
        g.strokeStyle=colors[m];g.lineWidth=span>9000?1:2;g.stroke();
      }
      g.strokeStyle='#fff';g.setLineDash([5,4]);g.strokeRect(X(-1200),Y(-1200),2400*k,2400*k);g.setLineDash([]);
      if(span<4000){
        g.fillStyle='#fff';
        for(const [a,b,,types] of data.stops)if(!+select.value||types.includes(modes[+select.value]))g.fillRect(X(a)-2,Y(b)-2,4,4);
      }
      g.font='bold 12px sans-serif';g.textAlign='center';g.fillStyle='white';g.strokeStyle='#142236';g.lineWidth=4;
      const used=[];
      for(const [a,b,bg,en] of data.places){
        const label=LANG==='en'&&en?en:bg,u=X(a),v=Y(b),r=g.measureText(label).width/2;
        if(+select.value===5&&used.some(([i,j,t])=>Math.abs(i-u)<t+r+10&&Math.abs(j-v)<33))continue;
        if(u<r||u>w-r||v<14||v>h-3||used.some(([i,j,t])=>Math.abs(i-u)<t+r+5&&Math.abs(j-v)<17))continue;
        used.push([u,v,r]);g.strokeText(label,u,v);g.fillText(label,u,v);
      }
    }
    function refresh(){
      if(!frame)frame=requestAnimationFrame(draw);
    }
    const buttons=bar.querySelectorAll('button');
    if(Sofia3D.running&&!Sofia3D.firstPerson){
      const jump=document.createElement('button');
      jump.className='act primary city-jump';jump.textContent=T('city_jump');
      jump.onclick=async()=>{
        jump.disabled=true;
        try{await loadWorld();}
        catch{jump.textContent=T('city_failed');jump.disabled=false;return;}
        if(!jump.isConnected)return;
        jump.disabled=false;
        if(Sofia3D.exploreCity(data,x,y)){closeMap();closeTransit?.();}
      };
      canvas.after(jump);
    }
    buttons[0].onclick=()=>{x=y=0;span=3000;refresh();};
    buttons[1].onclick=()=>{[x,y]=data.places.find(p=>p[3]==='Obelya 1');span=2800;refresh();};
    buttons[2].onclick=()=>{span=Math.min(52000,span*1.6);refresh();};
    buttons[3].onclick=()=>{span=Math.max(500,span/1.6);refresh();};
    select.onchange=()=>{
      if(+select.value===5){x=y=0;span=30000;}
      refresh();
    };
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x,y,u:e.clientX,v:e.clientY};
    };
    canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
    canvas.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const k=span/canvas.clientWidth;
      x=Math.max(-26000,Math.min(26000,drag.x+(drag.u-e.clientX)*k));
      y=Math.max(-26000,Math.min(26000,drag.y+(drag.v-e.clientY)*k));
      refresh();
    };
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(refresh).observe(canvas);
    refresh();
  }
  return {open,loadWorld};
})();
