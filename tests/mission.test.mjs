import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSession,advance,accept,format,checkCode,availableSignals,beginDecode,revealLink} from '../src/mission.ts';
import {config,allMail} from '../src/config.ts';
const ids=(s,t)=>availableSignals(s,t).map(x=>x.id).sort();
test('boot and absolute deadline',()=>{
 const s=createSession(4500); assert.equal(s.end,604500);assert.equal(format(s.end-s.start),'10:00');
 assert.equal(advance(s,4499),s);assert.equal(accept(s,0,4499),s);
 assert.equal(advance(s,604499).status,'active');const done=advance(s,604500);
 assert.equal(done.status,'failure');assert.equal(advance(done,999999),done);assert.equal(accept(s,0,604500).status,'failure');
});
test('independent codes, idempotency and success',()=>{
 const s=createSession(1000),one=accept(s,1,2000);assert.deepEqual(one.solved,[false,true]);
 assert.equal(accept(one,1,3000),one);const done=accept(one,0,4000);assert.equal(done.status,'success');assert.equal(done.finish,4000);assert.equal(advance(done,999999),done);
});
test('five ordered initial letters, ambient timing',()=>{
 let s=createSession(0);assert.deepEqual(s.deliveredMailIds,['F01','F02','F03','F04','F05']);
 assert.equal(config.initialMail[0].hiddenWord,'профилей');
 s=advance(s,44999);assert.equal(s.deliveredMailIds.length,5);
 s=advance(s,45000);assert.equal(s.deliveredMailIds.at(-1),'F06');
 s=advance(s,135000);assert.equal(s.deliveredMailIds.at(-1),'F07');
 s=advance(s,315000);assert.equal(s.deliveredMailIds.at(-1),'F08');
 assert.equal(advance(s,315001),s);assert.equal(new Set(allMail.map(m=>m.id)).size,allMail.length);
});
test('signal thresholds, supersession, independent signals and catch-up',()=>{
 let s=createSession(0);s=advance(s,7999);assert.deepEqual(ids(s,7999),[]);
 s=advance(s,8000);assert.deepEqual(ids(s,8000),['S04']);
 s=advance(s,60000);assert.deepEqual(ids(s,60000),['S01','S04']);
 s=advance(s,120000);assert.deepEqual(ids(s,120000),['S02','S04']);
 s=advance(s,180000);assert.deepEqual(ids(s,180000),['S02','S03','S04','S05']);
 s=advance(s,360000);assert.deepEqual(ids(s,360000),['S03','S04','S06','S07']);
 s=advance(s,480000);assert.deepEqual(ids(s,480000),['S03','S04','S08','S09']);
 assert.deepEqual(ids(advance(createSession(0),480000),480000),ids(s,480000));
 assert.equal(advance(s,480001),s);
});
test('reveal suppresses navigation signals and persists after reload',()=>{
 let s=advance(createSession(0),60000);s=revealLink(s,60001);assert.equal(s.revealedLink,true);
 assert.deepEqual(ids(s,60001),['S04']);s=advance(JSON.parse(JSON.stringify(s)),120000);assert.deepEqual(ids(s,120000),['S04']);
 s=advance(s,180000);assert.deepEqual(ids(s,180000),['S03','S04','S05']);
});
test('decode exclusively delivers unread mail once after delay, even without window',()=>{
 let s=advance(createSession(0),8000);assert.ok(!s.deliveredMailIds.includes('mail-S04'));
 assert.ok(s.notices.every(n=>!n.body.includes('репозиторий')));
 s=beginDecode(s,'S04',8000);assert.equal(s.decodingSignals.S04,8900);
 assert.equal(beginDecode(s,'S04',8001),s);s=advance(s,8899);assert.ok(!s.deliveredMailIds.includes('mail-S04'));
 s=advance(JSON.parse(JSON.stringify(s)),8900);assert.ok(s.decodedSignals.includes('S04'));assert.ok(s.deliveredMailIds.includes('mail-S04'));assert.ok(!s.readMail.includes('mail-S04'));
 assert.equal(s.deliveredMailIds.filter(x=>x==='mail-S04').length,1);assert.equal(beginDecode(s,'S04',9000),s);assert.deepEqual(ids(s,9000),[]);
});
test('solved tasks cancel pending/decoding signals; end stops delivery',()=>{
 let s=advance(createSession(0),180000);s=beginDecode(s,'S03',180000);s=accept(s,0,180100);
 assert.deepEqual(ids(s,180100),['S04','S05']);assert.ok(!s.decodingSignals.S03);
 s=advance(s,480000);assert.deepEqual(ids(s,480000),['S04','S09']);
 s=beginDecode(s,'S09',599800);s=advance(s,600000);assert.equal(s.status,'failure');assert.ok(!s.deliveredMailIds.includes('mail-S09'));
});
test('configured hashes and case-sensitive verification',async()=>{
 assert.ok(config.tasks.every(t=>/^[a-f0-9]{64}$/.test(t.sha256)));
 assert.equal(await checkCode('wrong',config.tasks[0].sha256),'wrong');
 const hash=createHash('sha256').update('TEST123').digest('hex');
 assert.equal(await checkCode('TEST123',hash),'correct');assert.equal(await checkCode('test123',hash),'wrong');assert.equal(await checkCode('  TEST123  ',hash),'correct');assert.equal(await checkCode('',hash),'empty');assert.equal(await checkCode('123',null),'unconfigured');
});
