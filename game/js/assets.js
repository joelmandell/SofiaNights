'use strict';
/* Phase 2: shared asset metadata and stable visual variants.
   Preserve geographic scale and existing saves. */
const SofiaAssets = (() => {
  const landmarkFiles = Object.freeze({
    nevsky: 'nevsky.glb', ndk: 'ndk.glb', theatre: 'theatre.glb', halite: 'halite.glb',
    banyabashi: 'mosque.glb', synagogue: 'synagogue.glb', svetasofia: 'svetasofia.glb',
    largo: 'largo.glb', university: 'university.glb', library: 'library.glb',
    serdica: 'serdica.glb', nedelya: 'nedelya.glb', boyana: 'boyana.glb',
    kopitoto: 'kopitoto.glb', lift: 'lift.glb', borisova: 'borisova.glb',
    mineralbath: 'mineralbath.glb', lionsbridge: 'lionsbridge.glb',
    eaglesbridge: 'eaglesbridge.glb', womensmarket: 'womensmarket.glb',
    palace: 'palace.glb', parliament: 'parliament.glb', zoo: 'zoo.glb',
    vitoshapark: 'vitoshapark.glb'
  });
  const shopStyles = {
    bakery:{label:'БАНИЦА',wall:'#f0dcb6',roof:'#b05a3e',trim:'#d9613f',stripe:'#f6ecd8',h:.57,shape:'gable'},
    cafe:{label:'КАФЕНЕ',wall:'#e8d7b5',roof:'#9a5a42',trim:'#d9584a',stripe:'#f6ecdb',h:.45,shape:'gable'},
    grocery:{label:'МАГАЗИН',wall:'#f0e0c0',roof:'#a8a08c',trim:'#3f7a45',stripe:'#f2e7cf',h:.56,shape:'flat'},
    kiosk:{label:'ВЕСТНИЦИ',wall:'#eadcbb',roof:'#7d5b45',trim:'#c94f45',stripe:'#f5ead6',h:.43,shape:'gable'},
    pharmacy:{label:'АПТЕКА',wall:'#f4f1e8',roof:'#b8b4a8',trim:'#2f7a4f',stripe:'#f4f1e8',h:.58,shape:'flat'}
  };
  for (const style of Object.values(shopStyles)) Object.freeze(style);
  Object.freeze(shopStyles);
  const bakeryVariants = Object.freeze([
    Object.freeze({id:'traditional',shape:'gable',wall:'#f0dcb6',roof:'#b05a3e',h:.57,width:.84,depth:.65,awning:'striped'}),
    Object.freeze({id:'urban',shape:'flat',wall:'#d9d2c2',roof:'#75685e',h:.65,width:.86,depth:.66,awning:'solid'}),
    Object.freeze({id:'pavilion',shape:'hip',wall:'#f3e5ce',roof:'#855b43',h:.48,width:.76,depth:.59,awning:'striped'})
  ]);
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const bakeryStyles=Object.freeze(bakeryVariants.map(v=>Object.freeze({...shopStyles.bakery,...v})));
  function shop(kind,variant) {
    if (!own(shopStyles,kind)) return null;
    if(kind!=='bakery') return shopStyles[kind];
    const n=Number.isSafeInteger(variant)?variant:0;
    return bakeryStyles[((n%bakeryStyles.length)+bakeryStyles.length)%bakeryStyles.length];
  }
  // Presentation units, not geographic metres. A .235-tile adult should
  // fit below the lintel and canopy rather than walking into either.
  const streetScale=Object.freeze({doorBottom:.025,doorTop:.300,doorHalfWidth:.095,canopyClearance:.315,streetSignY:.36,streetSignHalfHeight:.054});
  function facadeMetrics(h){
    const attach=h-.115,lower=Math.max(streetScale.canopyClearance,h-.19);
    return {doorBottom:streetScale.doorBottom,doorTop:streetScale.doorTop,doorHalfWidth:streetScale.doorHalfWidth,
      windowBottom:.12,windowTop:.30,canopyAttach:Math.max(attach,lower+.015),canopyLower:lower,
      signY:h-.056,signHalfHeight:.046};
  }
  function streetFacing(x,z,frontage){
    const f=frontage(x,z);if(!f)return 0;
    const s=f.segment,t=Math.max(0,Math.min(s.len,(x-s.a[0])*s.dx+(z-s.a[1])*s.dy));
    const dx=s.a[0]+s.dx*t-x,dz=s.a[1]+s.dy*t-z;
    return Math.abs(dx)>Math.abs(dz)?(dx>0?Math.PI/2:-Math.PI/2):(dz>=0?0:Math.PI);
  }
  function shopLayout(kind,variant,level,w,d,angle=0){
    const style=shop(kind,variant);if(!style)return null;
    const quarter=((Math.round(angle/(Math.PI/2))%4)+4)%4,swap=quarter%2===1;
    return {kind,style,angle:quarter*Math.PI/2,w:(swap?d:w)*(style.width??(kind==='cafe'?.64:kind==='kiosk'?.68:.84)),
      d:(swap?w:d)*(style.depth??(kind==='cafe'?.42:.65)),h:style.h+Math.min(.10,(Math.max(1,Math.min(3,level||1))-1)*.04),footprint:[w,d]};
  }
  const shopCache=new Map();
  function shopMesh(kind,variant,level,w,d,angle=0){
    const q=shopLayout(kind,variant,level,w,d,angle);if(!q)return null;
    const key=[kind,q.style.id||kind,q.h,q.w,q.d,w,d].join('|');
    if(shopCache.has(key))return shopCache.get(key);
    const out=[],rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),shade=(c,k)=>c.map(x=>x*k);
  function tri(a, b, c, n, col, em) {
    /* one push of thirty, not a loop of three: the city is fifty thousand
       triangles and the loop was most of the cost of building it */
    const n0 = n[0], n1 = n[1], n2 = n[2], c0 = col[0], c1 = col[1], c2 = col[2], e = em || 0;
    out.push(a[0], a[1], a[2], n0, n1, n2, c0, c1, c2, e,
             b[0], b[1], b[2], n0, n1, n2, c0, c1, c2, e,
             c[0], c[1], c[2], n0, n1, n2, c0, c1, c2, e);
  }
  /* one normal per corner: the difference between a barrel and a prism */
  function triN(a, na, b, nb, c, nc, col, em) {
    out.push(a[0], a[1], a[2], na[0], na[1], na[2], col[0], col[1], col[2], em || 0,
             b[0], b[1], b[2], nb[0], nb[1], nb[2], col[0], col[1], col[2], em || 0,
             c[0], c[1], c[2], nc[0], nc[1], nc[2], col[0], col[1], col[2], em || 0);
  }
  function quad(a, b, c, d, n, col, em) { tri(a, b, c, n, col, em); tri(a, c, d, n, col, em); }

  /* a rectangular block; `win` punches window panes into all four walls */
  function box(x0, z0, x1, z1, y0, y1, col, win, em) {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], shade(col, 1.05), em);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], shade(col, .96), em);
    quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], shade(col, .9), em);
    quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], shade(col, .86), em);
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], shade(col, .8), em);

  }


  const lerp3 = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];

  /* a slope laid in courses: the tile lines are what make a roof read as a
     roof and not as a coloured triangle */
  function courses(p0, p1, q0, q1, n, col, rows) {
    for (let i = 0; i < rows; i++) {
      const t0 = i / rows, t1 = (i + 1) / rows;
      quad(lerp3(p0, q0, t0), lerp3(p1, q1, t0), lerp3(p1, q1, t1), lerp3(p0, q0, t1), n,
           shade(col, 1 - (i % 2) * .03 - t0 * .05));
    }
  }

  /* a pitched roof with two slopes; `axis` is the direction of the ridge */
  function gable(x0, z0, x1, z1, y, rise, axis, col, over) {
    const o = over === undefined ? .06 : over;
    const ax0 = x0 - o, ax1 = x1 + o, az0 = z0 - o, az1 = z1 + o;
    const rows = Math.max(2, Math.min(4, Math.round(rise / .13)));
    if (axis === 'x') {
      const zc = (az0 + az1) / 2, ry = y + rise;
      courses([ax0, y, az0], [ax1, y, az0], [ax0, ry, zc], [ax1, ry, zc], [0, .72, -.7], shade(col, 1.08), rows);
      courses([ax1, y, az1], [ax0, y, az1], [ax1, ry, zc], [ax0, ry, zc], [0, .72, .7], shade(col, .95), rows);
      tri([ax0, y, az0], [ax0, y, az1], [ax0, ry, zc], [-1, 0, 0], shade(col, .8));
      tri([ax1, y, az1], [ax1, y, az0], [ax1, ry, zc], [1, 0, 0], shade(col, .74));
      box(ax0 - .01, zc - .035, ax1 + .01, zc + .035, ry - .005, ry + .035, shade(col, 1.14), false);
    } else {
      const xc = (ax0 + ax1) / 2, ry = y + rise;
      courses([ax1, y, az0], [ax1, y, az1], [xc, ry, az1], [xc, ry, az0], [.7, .72, 0], shade(col, 1.08), rows);
      courses([ax0, y, az1], [ax0, y, az0], [xc, ry, az0], [xc, ry, az1], [-.7, .72, 0], shade(col, .95), rows);
      tri([ax0, y, az0], [ax1, y, az0], [xc, ry, az0], [0, 0, -1], shade(col, .8));
      tri([ax1, y, az1], [ax0, y, az1], [xc, ry, az1], [0, 0, 1], shade(col, .74));
      box(xc - .035, az0 - .01, xc + .035, az1 + .01, ry - .005, ry + .035, shade(col, 1.14), false);
    }
  }

  /* four slopes meeting at a short ridge: the hip roof of a villa or a church */
  function hip(x0, z0, x1, z1, y, rise, col, over) {
    const o = over === undefined ? .06 : over;
    const ax0 = x0 - o, ax1 = x1 + o, az0 = z0 - o, az1 = z1 + o;
    const long = (ax1 - ax0) >= (az1 - az0);
    const ry = y + rise;
    const rows = Math.max(2, Math.min(4, Math.round(rise / .13)));
    if (long) {
      const zc = (az0 + az1) / 2, k = Math.min((ax1 - ax0) * .3, (az1 - az0) * .5);
      courses([ax0, y, az1], [ax1, y, az1], [ax0 + k, ry, zc], [ax1 - k, ry, zc], [0, .7, .7], shade(col, 1.02), rows);
      courses([ax1, y, az0], [ax0, y, az0], [ax1 - k, ry, zc], [ax0 + k, ry, zc], [0, .7, -.7], shade(col, 1.08), rows);
      tri([ax0, y, az0], [ax0, y, az1], [ax0 + k, ry, zc], [-.7, .7, 0], shade(col, .88));
      tri([ax1, y, az1], [ax1, y, az0], [ax1 - k, ry, zc], [.7, .7, 0], shade(col, .78));
    } else {
      const xc = (ax0 + ax1) / 2, k = Math.min((az1 - az0) * .3, (ax1 - ax0) * .5);
      courses([ax1, y, az0], [ax1, y, az1], [xc, ry, az0 + k], [xc, ry, az1 - k], [.7, .7, 0], shade(col, 1.02), rows);
      courses([ax0, y, az1], [ax0, y, az0], [xc, ry, az1 - k], [xc, ry, az0 + k], [-.7, .7, 0], shade(col, 1.08), rows);
      tri([ax0, y, az0], [ax1, y, az0], [xc, ry, az0 + k], [0, .7, -.7], shade(col, .88));
      tri([ax1, y, az1], [ax0, y, az1], [xc, ry, az1 - k], [0, .7, .7], shade(col, .78));
    }
  }


  function cylinder(cx, cz, y0, y1, r, seg, col) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p00 = [cx + c0 * r, y0, cz + s0 * r], p10 = [cx + c1 * r, y0, cz + s1 * r];
      const p11 = [cx + c1 * r, y1, cz + s1 * r], p01 = [cx + c0 * r, y1, cz + s0 * r];
      const n0 = [c0, 0, s0], n1 = [c1, 0, s1];
      const cA = shade(col, .88 + .16 * Math.max(0, s0)), cB = shade(col, .88 + .16 * Math.max(0, s1));
      triN(p00, n0, p10, n1, p11, n1, cA);
      triN(p00, n0, p11, n1, p01, n0, cB);
    }
  }


    const {style,h}=q,m=facadeMetrics(h);
    const x0=-q.w/2,x1=q.w/2,z0=-q.d/2-.08,z1=q.d/2-.08;
    // The board and WebGL street share the same storefront geometry.
    {const w=q.w,d=q.d;
    const wall=rgb(style.wall),roof=rgb(style.roof),trim=rgb(style.trim),stripe=rgb(style.stripe),glass=rgb('#384956');
    box(-w*.54,-d*.61-.08,w*.54,d*.5+.15,.005,.025,rgb('#bcb7aa'),false);
    box(x0,z0,x1,z1,.025,h,wall,false);
    if(style.shape==='gable')gable(x0,z0,x1,z1,h,.23,'x',roof,.045);
    else if(style.shape==='hip')hip(x0,z0,x1,z1,h,.18,roof);
    else box(x0-.025,z0-.025,x1+.025,z1+.025,h,h+.055,roof,false);
    // Wide shop windows and a proper glazed entrance, never house windows.
    const front=(a,c,y0,y1,col,em=0,offset=.012)=>quad([a,y0,z1+offset],[c,y0,z1+offset],[c,y1,z1+offset],[a,y1,z1+offset],[0,0,1],col,em);
    front(x0+.035,x1-.035,.025,Math.max(h-.12,m.doorTop+.015),trim);
    const door=x1-.16;
    front(door-m.doorHalfWidth,door+m.doorHalfWidth,m.doorBottom,m.doorTop,glass,.35,.027);
    front(door+.035,door+.049,.14,.18,stripe,.1,.036);
    const a=x0+.055,c=door-m.doorHalfWidth-.025;
    front(a,c,m.windowBottom,m.windowTop,glass,.6,.027);
    front(a,c,m.windowBottom,.145,stripe,0,.033);
    // Display shelves and pastry trays, café counter, produce or medicine.
    const goods=kind==='bakery'?['#e6b15a','#b97832','#f3d288']:kind==='grocery'?['#9aba54','#d65d42','#e9c45d']:kind==='pharmacy'?['#e9eee4','#99c5ba','#b9d1e8']:['#e5d6bd','#b38b63','#e8e4d7'];
    for(let i=0;i<5;i++){
      const left=a+.012+(c-a-.025)*i/5,right=left+(c-a)*.13;
      front(left,right,.18,.225,rgb(goods[i%3]),.38,.038);
      if(kind!=='kiosk')front(left,right,.255,.283,rgb(goods[(i+1)%3]),.25,.038);
    }
    const mid=(a+c)/2;front(mid-.009,mid+.009,m.windowBottom,m.windowTop,trim,0,.045);
    // Full-width striped sloping canvas canopy: instantly recognizable bakery.
    const awning=kind!=='cafe';
    if(awning)for(let i=0;i<8;i++){
      const a=x0-.02+(w+.04)*i/8,c=x0-.02+(w+.04)*(i+1)/8,col=style.awning==='solid'?trim:i%2?stripe:trim;
      const slope=m.canopyAttach-m.canopyLower,len=Math.hypot(.145,slope);
      quad([a,m.canopyAttach,z1+.015],[c,m.canopyAttach,z1+.015],[c,m.canopyLower,z1+.16],[a,m.canopyLower,z1+.16],[0,.145/len,slope/len],col);
      box(a,z1+.15,c,z1+.165,m.canopyLower-.015,m.canopyLower,col,false);
    }
    // Deep side displays, window surrounds and a stone kick plate.
    const iron=rgb('#384047'),brass=rgb('#c39861'),stone=rgb('#928778');
    for(const side of [-1,1]){
      const wallX=side*w/2;
      const panel=(l,r,b,t,offset,col,em=0)=>{
        const x=wallX+side*offset;
        quad([x,b,l],[x,b,r],[x,t,r],[x,t,l],[side,0,0],col,em);
      };
      panel(z0,z1,.025,.085,.003,stone);
      const n=kind==='cafe'?1:2;
      for(let j=0;j<n;j++){
        const mid=z0+d*(j+.5)/n,l=mid-d*.31/n,r=mid+d*.31/n;
        panel(l-.013,r+.013,.105,.32,.005,trim);
        panel(l,r,.12,.305,.009,glass,.18);
        panel(l,r,.24,.25,.013,stripe);
        panel(mid-.006,mid+.006,.12,.305,.015,trim);
        box(Math.min(wallX,wallX+side*.025),l-.022,Math.max(wallX,wallX+side*.025),r+.022,.097,.113,stone);
      }
      const x=side*(w*.5-.021);
      box(x-.012,z1,x+.012,z1+.029,.025,h-.018,shade(wall,.77));
      box(x-.016,z1+.029,x+.016,z1+.053,.214,.275,iron);
      front(x-.011,x+.011,.223,.266,rgb('#f9d085'),.68,.055);
    }
    for(const y of [.17,.245])front(a,c,y,y+.008,brass,0,.041);
    const clear=m.doorHalfWidth-.008;
    front(door-clear,door+clear,.047,.09,iron,0,.03);
    front(door-clear,door+clear,.251,.26,stripe,0,.032);
    for(const x of [door-clear-.005,door+clear+.005])front(x-.005,x+.005,.025,.30,brass,0,.033);
    if(style.shape==='flat'){
      box(x0+.035,z0+.03,x1-.035,z0+.054,h+.055,h+.09,stone);
      box(x0+.035,z1-.054,x1-.035,z1-.03,h+.055,h+.09,stone);
      for(const x of [x0+.035,x1-.059])box(x,z0+.054,x+.024,z1-.054,h+.055,h+.09,stone);
      box(-.12,z0+.11,.12,z0+.24,h+.055,h+.13,iron);
      for(let i=0;i<6;i++)box(-.1,z0+.12+i*.018,.1,z0+.13+i*.018,h+.13,h+.135,stone);
    }else if(style.shape==='gable'){
      box(x0-.045,-.094,x1+.045,-.066,h+.225,h+.24,shade(roof,.77));
    }
    // Sign panel sits above awning; separate textured lettering emitted each frame.
    box(x0+.035,z1+.008,x1-.035,z1+.035,h-.105,h-.012,trim,false,.15);
    if(kind==='bakery'&&style.id!=='urban'){
      box(x0+.09,z0+.06,x0+.20,z0+.17,h,h+.30,rgb('#8f6853'),false);
      box(x0+.07,z0+.04,x0+.22,z0+.19,h+.28,h+.32,rgb('#694d40'),false);
    }
    if(kind==='cafe'){
      box(-.43,-.02,.43,.43,.005,.023,rgb('#dccbaa'),false);
      // Keep the full doorway clear. A second table fits only on
      // wider frontages, clear of the canopy and the door swing.
      const tables=[[-.23,.32,'#d9584a']];
      if(door-.16>.16+m.doorHalfWidth)tables.push([.16,.32,'#3f7a6a']);
      for(const [tx,tz,tone] of tables){
        cylinder(tx,tz,.025,.15,.013,8,rgb('#53463b'));
        cylinder(tx,tz,.13,.15,.075,12,rgb('#9d6d48'));
        cylinder(tx,tz,.15,.35,.009,8,rgb('#7d6a54'));
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
          tri([tx,.39,tz],[tx+.16*Math.cos(a),.31,tz+.16*Math.sin(a)],[tx+.16*Math.cos(b),.31,tz+.16*Math.sin(b)],[0,1,0],rgb(i%2?tone:'#f6ecdb'));
        }
        for(const side of [-1,1])box(tx+side*.11-.028,tz-.03,tx+side*.11+.028,tz+.03,.025,.085,rgb('#8d765b'),false);
      }
    }
    if(kind==='grocery'){
      for(const [x,col] of [[x0+.09,'#e2553c'],[x0+.23,'#f0b53f']]){
        box(x-.056,z1+.17,x+.056,z1+.26,.025,.075,rgb('#946f48'),false);
        for(let i=0;i<3;i++)for(let j=0;j<2;j++)box(x-.044+i*.032,z1+.177+j*.035,x-.018+i*.032,z1+.203+j*.035,.075,.103,rgb(col),false);
      }
    }
    if(kind==='pharmacy'){
      box(x1-.15,z1+.035,x1-.085,z1+.075,h+.035,h+.20,rgb('#51bd81'),false,.6);
      box(x1-.20,z1+.035,x1-.035,z1+.075,h+.085,h+.15,rgb('#51bd81'),false,.6);
    }
    if(kind==='kiosk')box(x0+.02,z1+.01,x1-.02,z1+.10,.12,.16,trim,false);

    }
    const asset={id:style.id||kind,kind,vertices:new Float32Array(out),triangles:out.length/30,footprint:[w,d],
      label:style.label,sign:{z:z1+.047,y:m.signY,halfWidth:q.w*.46,halfHeight:m.signHalfHeight}};
    shopCache.set(key,asset);
    if(shopCache.size>96)shopCache.delete(shopCache.keys().next().value);
    return asset;
  }
  function modelFile(type) { return own(landmarkFiles,type)?landmarkFiles[type]:null; }
  return Object.freeze({landmarkFiles,shopStyles,bakeryVariants,shop,modelFile,streetScale,facadeMetrics,streetFacing,shopLayout,shopMesh});
})();
