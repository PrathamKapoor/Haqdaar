import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createCase,snapshot,act} from './domain.mjs';
test('fixture covers four next actions and isolates the California recipient',()=>{
 const [sbi,ca]=snapshot(createCase('legacy-sbi-california-v1')).claims;
 assert.deepEqual(sbi.items.map(i=>i.status),['supplied','missing','clarify','ready']);
 assert.equal(ca.items[0].status,'ready');
 assert.equal(ca.events.length,0);
});
test('repeated export preserves version and events',()=>{
 const s=createCase('legacy-sbi-california-v1'), p={claim:'sbi',version:1,items:['death','form','authority','identity']};
 const before=JSON.stringify(snapshot(s));
 assert.equal(act(s,'reply',p),act(s,'reply',p));
 assert.match(act(s,'reply',p),/Revision: identity-v1/);
 assert.equal(JSON.stringify(snapshot(s)),before);
});
test('handoff binds destination and revisions, replay and receipt are independent',()=>{
 const s=createCase('legacy-sbi-california-v1'),p={claim:'california',version:1,items:['death'],key:'one'};
 assert.throws(()=>act(s,'ack',p),{status:409});
 act(s,'record',p);act(s,'record',p);
 assert.equal(s.version,2);
 assert.deepEqual(s.history.california[0].revisions,['death-v1']);
 assert.equal(s.history.sbi.length,1);
 assert.throws(()=>act(s,'reply',p),{status:409});
 assert.throws(()=>act(s,'record',{...p,items:['affirmation']}),{status:409});
 const ack={claim:p.claim,version:2,key:'ack'};
 act(s,'ack',ack);act(s,'ack',ack);
 assert.deepEqual(s.history.california.map(e=>e.kind),['submission','receipt']);
 assert.throws(()=>act(s,'ack',{...ack,key:'new',version:3}),{status:409});
});
test('HTTP rejects unauthenticated access, isolates sessions and revokes reset cookie',async t=>{
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
 t.after(()=>child.kill());
 const url=String((await once(child.stdout,'data'))[0]).trim();
 const post=(name,data,cookie='')=>fetch(url+'/api/'+name,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(data)});
 const get=cookie=>fetch(url+'/api/case',{headers:{cookie}});
 const start=async()=> (await post('start',{})).headers.get('set-cookie').split(';')[0];
 assert.equal((await get('')).status,401);
 assert.equal((await post('start',{person:'sample'})).status,400);
 const foreign=await fetch(url+'/api/start',{method:'POST',headers:{'content-type':'application/json',origin:'https://example.invalid'},body:'{}'});
 assert.equal(foreign.status,403);
 assert.equal((await post('start',{extra:'x'.repeat(9000)})).status,413);
 const a=await start(), b=await start();
 assert.notEqual(a,b);
 for(const [route,body,expected] of [
   ['reply',{claim:'unknown',items:['death'],version:1},400],
   ['record',{claim:'sbi',items:['death','death'],version:1,key:'repeat'},400],
   ['ack',{claim:'lic',version:1,key:'early'},409],
   ['reply',{claim:'sbi',items:['death'],version:0},409]
 ]) assert.equal((await post(route,body,a)).status,expected);
 assert.equal((await (await get(a)).json()).version,1);
 assert.equal((await fetch(url+'/api/source/death-india-v1')).status,401);
 const source=await fetch(url+'/api/source/death-india-v1',{headers:{cookie:a}});
 assert.match(source.headers.get('content-type'),/image\/png/);
 assert.equal(Buffer.from(await source.arrayBuffer()).readUInt32BE(0),0x89504e47);
 assert.equal((await post('record',{claim:'lic',items:['death'],version:1,key:'x'},a)).status,200);
 assert.equal((await (await get(b)).json()).version,1);
 assert.equal((await post('start',{},a)).status,200);
 assert.equal((await get(a)).status,401);
 assert.equal((await get(b)).status,200);
});
test('unknown domain actions and replayed receipts remain idempotent',()=>{
 const state=createCase();
 assert.throws(()=>act(state,'preview',{claim:'sbi',version:1,items:['death'],key:'bad'}),{status:400});
 const ack={claim:'sbi',version:1,key:'receipt-1'};
 act(state,'ack',ack);
 act(state,'ack',{...ack,version:999,items:['ignored']});
 assert.equal(state.version,2);
 assert.equal(state.history.sbi.filter(event=>event.kind==='receipt').length,1);
});
