'use strict';
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(__dirname+'/../game/js/live.js','utf8');
const {live,pb}=new Function('window','document',src+';return {live:SofiaLive,pb:PB}')({},{});
async function check(){
 const cap=live.MAX_BYTES;
 const header=[10,5,10,3,50,46,48];
 const envelope=(...fields)=>Uint8Array.from([...header,...fields]);
 assert.throws(()=>live.parse(new Uint8Array(cap+1)),/oversize/);
 assert.throws(()=>live.unbase64('A'.repeat(Math.ceil(cap/3)*4+4)),/oversize/);
 assert.throws(()=>live.parse(envelope(18,129,128,4,...new Uint8Array(65537))),/oversize field/);
 assert.throws(()=>live.parse(envelope(...Array(10001).fill([18,0]).flat())),/entities/);
 assert.throws(()=>live.parse(envelope(...header)),/ambiguous/);
 assert.throws(()=>live.parse(Uint8Array.of(10,5,10,3,57,46,48)),/unsupported GTFS version/);
 assert.throws(()=>live.parse(Uint8Array.of(10,7,10,3,50,46,48,16,2)),/unknown snapshot/);
 assert.throws(()=>live.parse(Uint8Array.of(10,7,10,3,50,46,48,26,0)),/invalid feed timestamp/);
 assert.throws(()=>live.parse(envelope(16,0)),/entities/);
 assert.throws(()=>pb.decode(Uint8Array.from(Array(257).fill([8,1]).flat())),/field count/);
 assert.throws(()=>pb.decode(Uint8Array.of(136,128,128,128,16,1)),/invalid key/);
 assert.throws(()=>pb.str({1:[new Uint8Array(1025)]},1),/text field/);
 assert.throws(()=>pb.str({1:[Uint8Array.of(255)]},1),/UTF-8/);
 for(const [tag,n] of [[13,4],[9,8]]){
  // A truncated child must never read the following sibling's bytes.
  const data=new Uint8Array(n+3);data[0]=tag;
  assert.throws(()=>pb.decode(data.subarray(0,n)),/truncated/);
 }
 live.pending='active';
 let reads=0,cancels=0,releases=0;
 function response(chunks,length){
  const reader={read(){reads++;return chunks.length?{value:chunks.shift()}:{done:true}},
   cancel(){cancels++},releaseLock(){releases++}};
  return {ok:true,headers:{get:()=>length},body:{getReader:()=>reader}};
 }
 await assert.rejects(live.readFeed(response([],cap+1),'active'),/oversize/);
 assert.equal(reads,0);
 const chunk=new Uint8Array(65536);
 await assert.rejects(live.readFeed(response([...Array(64).fill(chunk),Uint8Array.of(0)],20),'active'),/oversize/);
 assert.equal(reads,65);
 await assert.rejects(live.readFeed(response([]),'old'),/superseded/);
 assert.equal(cancels,3);
 assert.equal((await live.readFeed(response(Array(64).fill(chunk)),'active')).length,cap);
 assert.equal(releases,4);
 const body=await live.readFeed(new Response(envelope(18,0)),'active');
 assert.deepEqual(body,envelope(18,0));
 const good={observedAt:123};
 live.tracks.set('bus:1',good);
 live.deliver('active',envelope(18,1,13));
 assert.equal(live.tracks.get('bus:1'),good);
 assert.equal(live.failures,1);
 assert.equal(live.pending,null);
 assert.match(live.error,/truncated fixed32/);
 console.log('Live stream, wire limits and snapshot preservation passed');
}
check().catch(e=>{console.error(e);process.exitCode=1;});
