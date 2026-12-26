'use strict';
const fs=require('node:fs'),path=require('node:path'),h=require('./traffic-fixture-harness');
const code=h.code;
const checks=`
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
let giftNow=2_000_000_000_000;Date.now=()=>giftNow;
const g=new Game(),start=g.res.mats;g.materialGiftAt=giftNow;
g.tick(.1);giftNow+=599999;g.tick(.1);assert(g.res.mats===start,'materials arrived before ten minutes');
giftNow++;g.tick(.1);assert(g.res.mats===start+50,'ten-minute gift did not grant 50 materials');assert(g.stats.giftMats===50,'gift ledger missing first grant');
const saved=JSON.parse(localStorage.getItem(SAVE_KEY));assert(saved.materialGiftAt===giftNow,'gift schedule was not saved');
giftNow+=30*60*1000;const loaded=new Game();assert(loaded.load(),'could not reload city with gift schedule');const before=loaded.res.mats;loaded.tick(.1);
assert(loaded.res.mats===before+150,'offline elapsed intervals did not pay three gifts');assert(loaded.stats.giftMats===200,'cumulative gift ledger was not preserved');
const after=JSON.parse(localStorage.getItem(SAVE_KEY));assert(after.materialGiftAt===giftNow,'offline catch-up did not advance schedule by whole intervals');
const legacy=JSON.parse(JSON.stringify(after));delete legacy.materialGiftAt;localStorage.setItem(SAVE_KEY,JSON.stringify(legacy));
const old=new Game();assert(old.load(),'legacy save failed');const legacyMats=old.res.mats;old.tick(.1);assert(old.res.mats===legacyMats,'legacy save received an immediate duplicate gift');
return {firstGift:50,offlineCatchup:150,ledger:loaded.stats.giftMats,legacyDelay:true};
`;
console.log('Timed building-material giveaway contract passed:',new Function(h.prefix+code+checks)());
