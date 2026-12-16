import test from 'node:test';
import assert from 'node:assert/strict';
import { authorized,kioskCookie,saveRecording,parseId,RETENTION_MS,MAX_BYTES,byteRange } from '../server/recordings.mjs';
const now=1800000000000, secret='test-secret-which-never-goes-to-browser';
test('kiosk access expires, rejects forgery and requires server secret',()=>{
 const cookie='swing_kiosk='+kioskCookie(secret,now);
 assert.equal(authorized(cookie,secret,now),true);
 assert.equal(authorized(cookie,secret,now+3*86400_000+1),false);
 assert.equal(authorized(cookie+'x',secret,now),false);
 assert.equal(authorized(cookie,'',now),false);
 assert.equal(authorized('',secret,now),false);
});
test('each performance gets a distinct private three-day recording',async()=>{
 const calls=[];const store={put:async(...args)=>calls.push(args)};
 const bytes=Buffer.from([0x1a,0x45,0xdf,0xa3,0,1,2,3]);
 const a=await saveRecording(store,bytes,'audio/webm;codecs=opus',now);
 const b=await saveRecording(store,bytes,'audio/webm;codecs=opus',now);
 assert.equal(RETENTION_MS,3*86400_000);assert.notEqual(a.id,b.id);assert.equal(a.expires,now+RETENTION_MS);
 assert.equal(calls[0][2].access,'private');assert.equal(calls[0][2].ttlDays,3);
 assert.equal(parseId(a.id,now).expired,false);assert.equal(parseId(a.id,a.expires).expired,true);
 assert.equal(parseId('../secrets'),null);assert.equal(parseId(a.id+'?foo'),null);
});
test('reject oversized, empty, or disguised non-audio uploads',async()=>{
 const store={put:()=>assert.fail('must not persist invalid input')};
 await assert.rejects(()=>saveRecording(store,Buffer.alloc(MAX_BYTES+1),'audio/webm',now),/size/);
 await assert.rejects(()=>saveRecording(store,Buffer.alloc(0),'audio/webm',now),/size/);
 await assert.rejects(()=>saveRecording(store,Buffer.from('<html>'),'audio/webm',now),/format/);
});

test('MP3 recordings retain audio/mpeg and a compatible download extension',async()=>{
 const calls=[];
 const bytes=Buffer.from([0xff,0xfb,0x74,0xc4,0,0,0,0]);
 const saved=await saveRecording({put:async(...args)=>calls.push(args)},bytes,'audio/mpeg',now);
 assert.equal(parseId(saved.id,now).ext,'mp3');
 assert.equal(calls[0][2].contentType,'audio/mpeg');
});
test('Safari byte ranges support probes, seeking, suffixes and reject invalid ranges',()=>{
 assert.equal(byteRange(undefined,100),null);
 assert.deepEqual(byteRange('bytes=0-1',100),{start:0,end:1});
 assert.deepEqual(byteRange('bytes=40-',100),{start:40,end:99});
 assert.deepEqual(byteRange('bytes=-20',100),{start:80,end:99});
 assert.deepEqual(byteRange('bytes=0-999',100),{start:0,end:99});
 for(const header of ['bytes=100-','bytes=20-10','bytes=-0','bytes=-','bytes=0-1,3-4','bytes=wat'])assert.equal(byteRange(header,100),false);
});
