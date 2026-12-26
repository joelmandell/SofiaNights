'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game/js/render3d.js'),'utf8');
const need=(ok,msg)=>{if(!ok)throw new Error(msg);};
const frag=source.match(/const FRAG = `([\s\S]*?)`;/)?.[1];
const shadowFrag=source.match(/const DEPTH_FRAG = `([\s\S]*?)`;/)?.[1];
need(frag&&shadowFrag,'main or shadow fragment shader not found');

// Exercise the exact sort helper used by the render pass, including stable ties
// and the guarantee that arranging transparent actors does not mutate sources.
const sortSource=source.match(/function sortFadeActors\(items\)\{[^}]+\}/)?.[0];
need(sortSource,'fade sort helper missing');
const sort=vm.runInNewContext(`(${sortSource})`);
const input=[{id:'near',distance:2},{id:'far',distance:9},{id:'tie-a',distance:5},{id:'tie-b',distance:5}];
const ordered=sort(input);
need(ordered.map(x=>x.id).join(',')==='far,tie-a,tie-b,near','fading actors are not stable back-to-front');
need(input[0].id==='near'&&ordered!==input,'fade sort mutated its input');

// Alpha is a uniform, not a screen-space discard pattern. All emitted vertex
// attributes remain WebGL 1 compatible and existing opaque actors get alpha 1.
need(/uniform float uActor; uniform float uAlpha;/.test(frag),'alpha uniform missing');
need(/gl_FragColor = vec4\(mix\(c, uFogCol, fog\), uActor > 0\.5 \? uAlpha : 1\.0\)/.test(frag),'fragment output does not preserve opaque alpha');
need(!/if \(hash\(floor\(gl_FragCoord\.xy\)\) >= coverage\) discard/.test(frag),'dither discard remains active in the actor fragment shader');
need(/precision highp float;/.test(frag)&&/gl_FragColor/.test(frag)&&/texture2D/.test(frag),'shader no longer follows the WebGL 1 path');

// Only fading road actors are moved into the blend buffer. Opaque traffic and
// the normal actor batch retain the ordinary depth-writing draw.
need(/const faded=q\.opacity<\.999,target=faded\?fadeV:dynV/.test(source),'opaque and fading traffic are not separated');
need(/for\(let i=start\+9;i<target\.length;i\+=10\)target\[i\]=packFadeEmission\(target\[i\],q\.opacity\)/.test(source),'fading emission coverage is not packed');
const packSource=source.match(/function packFadeEmission\(emission,opacity\)\{[^}]+\}/)?.[0];need(packSource,'fade shadow pack helper missing');
const pack=vm.runInNewContext(`(${packSource})`,{clamp:(v,a,b)=>Math.max(a,Math.min(b,v))});
const packed=pack(0,.5);need(Math.floor(packed)===20&&Math.abs((Math.floor(packed)-4)/32-.5)<1e-12&&Math.abs((packed-Math.floor(packed))*5-1)<1e-12,'packed coverage does not preserve half-opacity/emission');
need(/for\(const item of sortFadeActors\(fadeItems\)\)/.test(source),'fading pass skips back-to-front ordering');
need(/gl\.blendFunc\(gl\.SRC_ALPHA,gl\.ONE_MINUS_SRC_ALPHA\)/.test(source),'standard alpha blending is missing');
need(/gl\.colorMask\(false,false,false,false\)[\s\S]*?bindRange\(fb,item\.start,item\.n\)[\s\S]*?gl\.depthFunc\(gl\.LEQUAL\);gl\.depthMask\(false\)/.test(source),'fading actor depth prepass/color pass contract missing');
need(/if\(fadeV\.length&&fb\)[\s\S]*?depthLoc\.dynamic,1/.test(source),'fading road actors no longer cast shadows');
need(/if \(uDynamic > 0\.5 && vEmission >= 4\.0\)[\s\S]*?coverage = \(floor\(vEmission\) - 4\.0\) \/ 32\.0[\s\S]*?discard/.test(shadowFrag),'shadow shader no longer applies packed dither coverage');
need(/gl\.colorMask\(true,true,true,true\);gl\.depthFunc\(gl\.LESS\);gl\.depthMask\(true\);[\s\S]*?gl\.disable\(gl\.BLEND\)/.test(source),'blend/depth state is not restored after fades');
const frameStart=source.indexOf('/* the city, then the people in it */');
const frameEnd=source.indexOf('/* grade it and hand it to the screen */',frameStart);
const frame=source.slice(frameStart,frameEnd);
const passOrder=['drawCity(eye)','bind(dbuf, dynV.length)','drawGpuPeds(setActorUniforms)','drawGpuSkins(setActorUniforms)','drawInstanced(mvp, sk)','shopSigns();','drawDecals(mvp)','drawPedSprites(mvp)','drawVehicleSprites(mvp)'];
const passPositions=passOrder.map(x=>frame.indexOf(x));
need(passPositions.every((x,i)=>x>=0&&(!i||x>passPositions[i-1])),'faded traffic runs before a later opaque/sprite/decal pass');
const postStart=source.indexOf('/* grade it and hand it to the screen */');
const post=source.slice(postStart,source.indexOf('probe(now);',postStart));
need(post.indexOf('aoPass()')>=0&&post.indexOf('aoPass()')<post.indexOf('drawFadedTraffic(setActorUniforms)')&&post.indexOf('drawFadedTraffic(setActorUniforms)')<post.indexOf('bloomPass(')&&post.indexOf('bloomPass(')<post.indexOf('composite('),'AO must use opaque depth, then faded actors must reach scene color before bloom/composite');
const ao=source.slice(source.indexOf('function aoPass()'),source.indexOf('function composite('));
need(/gl\.bindFramebuffer\(gl\.FRAMEBUFFER, sceneTarget\);\s*gl\.viewport\(0, 0, canvas\.width, canvas\.height\)/.test(ao),'AO pass does not restore scene target and viewport for later blended actors');
need(/function drawFadedTraffic\(setActorUniforms\)[\s\S]*?gl\.useProgram\(prog\);setActorUniforms\(loc\)/.test(source),'fade pass does not restore the main shader after overlay passes');
need(/dynamicVertices:\(dynV\.length\+fadeV\.length\)\/10/.test(source)&&/fadingRoad:fadeV\.length\/10/.test(source)&&/fadeVertices:0/.test(source),'fade geometry is omitted from traffic/performance telemetry');

// Simulate context loss/restore: invalid handles are lazily recreated, and stop
// disposes a valid buffer without issuing GL deletes against a lost context.
const lifecycleSource=source.match(/function makeFadeBufferLifecycle\(glProvider\)\{[\s\S]*?\n  \}/)?.[0];
need(lifecycleSource,'fade buffer lifecycle helper missing');
const makeLifecycle=vm.runInNewContext(`(${lifecycleSource})`);
let generation=1,lost=false,nextId=0;const deleted=[];
const fakeGL={isContextLost:()=>lost,isBuffer:b=>!!b&&b.generation===generation&&!lost,createBuffer:()=>({id:++nextId,generation}),deleteBuffer:b=>deleted.push(b.id)};
const lifecycle=makeLifecycle(()=>fakeGL),first=lifecycle.ensure();
need(first&&first.id===1,'lazy fade buffer creation failed');
lost=true;need(lifecycle.ensure()===null,'lost context unexpectedly allocated a fade buffer');
generation++;lost=false;const restored=lifecycle.ensure();
need(restored&&restored.id===2&&restored!==first,'invalid context handle was not recreated after restore');
lifecycle.dispose();need(deleted.join(',')==='2'&&lifecycle.current===null,'teardown did not delete the live buffer');
const third=lifecycle.ensure();lost=true;lifecycle.dispose();
need(third.id===3&&deleted.join(',')==='2'&&lifecycle.current===null,'teardown attempted GL deletion after context loss');
need(/releaseFadeBuffer\(\);/.test(source.slice(source.indexOf('function stop()'))),'renderer stop does not release the fade buffer');

// Transit source selection is single-owner, so buses and trams remain opaque
// during the handoff. No transit model or route plate enters the fade pass.
const tramStart=source.indexOf('function tramCar('),tramEnd=source.indexOf('/* the line numbers',tramStart);
const tram=source.slice(tramStart,tramEnd);
need(/if\(allowImport&&importedActor\('tram',tramProfile\.id/.test(tram),'faded tram path bypasses imported geometry');
need(/const opacity=1;/.test(tram),'tram body inherits a transient handoff alpha');
const trafficStart=source.indexOf('function graphTraffic()'),trafficEnd=source.indexOf('function streetSigns()',trafficStart);
const traffic=source.slice(trafficStart,trafficEnd);
need(/tramCar\(q\.actor,q\.distance>near,selected\.has\(q\)\)/.test(traffic),'selected imported tram is filtered out');
const tramListStart=source.indexOf('function visibleTrams()'),tramListEnd=source.indexOf('/* ---------- traffic lights',tramListStart);
const selectTrams=new Function('Trams','cam','GRID','renderer','tramQueue',
  source.slice(tramListStart,tramListEnd)+'\nreturn visibleTrams();');
for(const [x,y] of [[0,48],[48,0],[96,48],[48,96]]){
  const actor={x,y};
  const rows=selectTrams({list:()=>[actor,{x:-1,y},{x,y:97}]},{tx:x,tz:y,dist:4},96,true,[]);
  need(rows.length===1&&rows[0].actor===actor&&rows[0].opacity===1,'tram vanished at turnback '+x+','+y);
}
need(/kind:'tram',opacity:1/.test(source.slice(tramListStart,tramListEnd)),'tram actor entered a translucent draw pass');
need(/const opacity=1;/.test(fs.readFileSync(require('node:path').join(__dirname,'../game/js/render.js'),'utf8').match(/drawNetworkTram\(t\)\s*\{[\s\S]*?\n  \}/)?.[0]||''),'Canvas trams inherit a transient handoff alpha');
need(/uniform sampler2D uTex; uniform float uNight; uniform float uAlpha;/.test(source)&&/gl_FragColor = vec4\(c\.rgb \* \(1\.0 \+ uNight \* \.3\), uAlpha\)/.test(source),'decal shader does not apply smooth alpha');
need(/function drawDecals\(mvp\)[\s\S]*?uniform1f\(decalLoc\.alpha, 1\)/.test(source),'opaque decals do not restore alpha one');
const fadeDecalStart=source.indexOf('function drawFadeDecals('),fadeDecalEnd=source.indexOf('/* ---------- trams',fadeDecalStart);
const fadeDecalPass=source.slice(fadeDecalStart,fadeDecalEnd);
need(/uniform1f\(decalLoc\.alpha,item\.opacity\)/.test(fadeDecalPass)&&/gl\.depthFunc\(gl\.LEQUAL\);gl\.depthMask\(false\)/.test(fadeDecalPass)&&/gl\.depthMask\(true\);gl\.depthFunc\(gl\.LESS\);gl\.disable\(gl\.BLEND\)/.test(fadeDecalPass),'fading decals lack alpha, depth protection or state restoration');
const renderStart=source.indexOf('/* grade it and hand it to the screen */');
const renderPost=source.slice(renderStart,source.indexOf('probe(now);',renderStart));
need(/drawFadedTraffic\(setActorUniforms\);\s*drawFadeDecals\(mvp\)/.test(renderPost),'faded decals do not follow the fading tram body');
need(/alpha:gl\.getUniformLocation\(decalProg,'uAlpha'\)/.test(source),'decal alpha uniform is not linked');

console.log('WebGL fade contracts passed: stable sort, opaque separation, smooth WebGL1 color alpha, packed dithered shadow fade, AO-before-fade ordering, scene target restoration, depth prepass, GL state restore, context lifecycle.');
