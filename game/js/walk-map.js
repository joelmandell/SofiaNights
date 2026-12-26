'use strict';
// A north-up instrument in the walking HUD. No independent clock, input
// handling or route planner. Coordinates here are in geographic tiles.
const WalkMap=(()=>{
  const side=264,mid=side/2,radius=5,scale=mid/radius;
  function paint(canvas,pose,path,game,targets,outer,north){
    if(!canvas||!Number.isFinite(pose?.x)||!Number.isFinite(pose?.y))return;
    if(canvas.width!==side||canvas.height!==side)canvas.width=canvas.height=side;
    const c=canvas.getContext('2d',{alpha:false});
    if(!c)return;
    const x=pose.x,y=pose.y,left=x-radius,top=y-radius,right=x+radius,bottom=y+radius;
    const X=a=>mid+(a-x)*scale,Y=b=>mid+(b-y)*scale;
    c.fillStyle='#19262e';c.fillRect(0,0,side,side);
    c.lineJoin=c.lineCap='round';
    function line(a,b,i,j,w,color){
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(X(a),Y(b));c.lineTo(X(i),Y(j));c.stroke();
    }
    function marker(a,b,r,color){
      c.fillStyle=color;c.beginPath();c.arc(X(a),Y(b),r,0,Math.PI*2);c.fill();
    }
    // Clip the central street index at the seam. Adjacent outer chunks
    // use exactly the same projected coordinates as the walking camera.
    if(left<GRID&&right>0&&top<GRID&&bottom>0){
      c.save();c.beginPath();c.rect(X(0),Y(0),GRID*scale,GRID*scale);c.clip();
      for(const s of StreetGeometry.nearby(left,top,right,bottom)){
        if(StreetGeometry.underground(s.r)||StreetGeometry.distance(s,x,y)>radius+.6)continue;
        line(...s.a,...s.b,Math.max(2,s.w*scale),s.r.c==='pedestrian'?'#465450':'#505e6b');
      }
      for(let j=Math.max(0,Math.floor(top));j<Math.min(GRID,bottom);j++){
        for(let i=Math.max(0,Math.floor(left));i<Math.min(GRID,right);i++){
          if(!StreetGeometry.custom(game,i,j))continue;
          c.fillStyle='#505e6b';c.fillRect(X(i),Y(j),scale,scale);
        }
      }
      const blocks=list=>{
        for(const b of list||[]){
          const w=b.w||1,h=b.h||1;
          if(b.x>right||b.y>bottom||b.x+w<left||b.y+h<top)continue;
          c.fillStyle=b.state==='build'?'#675642':'#907d6f';
          c.fillRect(X(b.x)+2,Y(b.y)+2,w*scale-4,h*scale-4);
        }
      };
      blocks(game.buildings);blocks(game.rival?.buildings);
      c.restore();
    }
    if(left<0||top<0||right>GRID||bottom>GRID)outer?.(x,y,radius,(_key,_x,_y,segments)=>{
      for(let i=0;i<segments.length;i+=5){
        const k=segments[i],a=segments[i+1],b=segments[i+2],z=segments[i+3],w=segments[i+4];
        if(Math.max(a,z)<left||Math.min(a,z)>right||Math.max(b,w)<top||Math.min(b,w)>bottom)continue;
        line(a,b,z,w,k===3?2:Math.max(2,OuterStreets.width(k)*2*scale),k===3?'#ae9285':'#505e6b');
      }
    });
    for(const target of targets?.values()||[]){
      if(Math.hypot(target.x-x,target.y-y)>radius-.2)continue;
      if(target.id.startsWith('platform:')){
        marker(target.x,target.y,7,'#162435');marker(target.x,target.y,4.5,'#83cbfb');
      }else if(target.place)marker(target.x,target.y,5,'#f3d9af');
    }
    if(path.length){
      c.beginPath();c.moveTo(mid,mid);
      for(const q of path)c.lineTo(X(q.x),Y(q.y));
      c.strokeStyle='#13202f';c.lineWidth=12;c.stroke();
      c.strokeStyle='#ffd06d';c.lineWidth=6;c.stroke();
      const last=path.at(-1);
      if(last.end){
        marker(last.x,last.y,10,'#1a1725');marker(last.x,last.y,7,'#ffb95a');
      }
    }
    c.save();c.translate(mid,mid);c.rotate(pose.heading);
    c.beginPath();c.moveTo(0,-21);c.lineTo(13,13);c.lineTo(0,8);c.lineTo(-13,13);c.closePath();
    c.strokeStyle='#172334';c.lineWidth=6;c.stroke();c.fillStyle='#f9ffff';c.fill();c.restore();
    c.textAlign='center';c.font='bold 22px sans-serif';c.lineWidth=6;
    c.strokeText(north,mid,31);c.fillText(north,mid,31);
    // 50 metres spans two geographic tiles, independent of presentation scale.
    const half=WorldScale.toTiles(50)*scale/2;
    for(const [w,color] of [[8,'#172334'],[4,'#f9ffff']]){
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(mid-half,238);c.lineTo(mid+half,238);c.stroke();
    }
    c.font='bold 17px sans-serif';c.strokeStyle='#172334';c.lineWidth=5;
    c.strokeText('50 m',mid,230);c.fillText('50 m',mid,230);
  }
  return {paint};
})();
