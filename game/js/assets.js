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
  const streetScale=Object.freeze({doorBottom:.025,doorTop:.300,doorHalfWidth:.075,canopyClearance:.315,streetSignY:.36,streetSignHalfHeight:.054});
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
  function modelFile(type) { return own(landmarkFiles,type)?landmarkFiles[type]:null; }
  return Object.freeze({landmarkFiles,shopStyles,bakeryVariants,shop,modelFile,streetScale,facadeMetrics,streetFacing});
})();
