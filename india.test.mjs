import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {act,createCase,reconcile,snapshot} from './domain.mjs';

test('India fixture shares a certified source but keeps each institution history independent',()=>{
  const state=createCase();
  const [sbi,lic]=snapshot(state).claims;
  assert.deepEqual([sbi.id,lic.id],['sbi','lic']);
  assert.equal(sbi.items.find(item=>item.id==='death').status,'supplied');
  assert.equal(lic.items.find(item=>item.id==='death').status,'ready');
  assert.equal(lic.items.find(item=>item.id==='death').revision,'death-india-v1');
  assert.equal(lic.items.find(item=>item.id==='bond').status,'missing');
  assert.equal(lic.items.find(item=>item.id==='authority').status,'clarify');
  assert.match(lic.items.find(item=>item.id==='form').wording,/3783A/);
  assert.deepEqual(lic.events,[]);
  const request={claim:'lic',items:['death','form','bond','authority'],version:1};
  const reply=act(state,'reply',request);
  assert.match(reply,/Life Insurance Corporation of India/);
  assert.match(reply,/3783A/);
  assert.doesNotMatch(reply,/California/);
  assert.deepEqual(state.history.lic,[]);
  assert.throws(()=>act(state,'ack',{claim:'lic',version:1,key:'premature'}),{status:409});
  act(state,'record',{...request,key:'submit'});
  act(state,'record',{...request,key:'submit'});
  act(state,'ack',{claim:'lic',version:2,key:'receipt'});
  assert.equal(state.history.sbi.length,1);
  assert.equal(state.history.lic[0].reply,reply);
  assert.equal(state.history.lic[1].submission,state.history.lic[0].reference);
});

test('uncertified death evidence does not satisfy the LIC extract requirement',()=>{
  const request={id:'death',wording:'Send extract',type:'death',subject:'deceased',requiredKind:'certified-death-register-extract'};
  const evidence=[{id:'generic',type:'death',subject:'deceased',review:'reviewed'}];
  assert.equal(reconcile(request,evidence,[]).status,'clarify');
});

test('existing state stays a separately identified legacy case',()=>{
  const state={version:9,history:{sbi:[],california:[{kind:'receipt',reference:'SYN-CA-RECEIPT'}]},keys:new Map()};
  const view=snapshot(state);
  assert.deepEqual(view.claims.map(claim=>claim.id),['sbi','california']);
  assert.deepEqual(view.claims[1].events,[{kind:'receipt',reference:'SYN-CA-RECEIPT'}]);
  assert.equal(Object.hasOwn(state.history,'lic'),false);
});

test('public origin requires HTTPS origin and protects the exact host and cookie',async t=>{
 const origin='https://judge.example.invalid';
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',HAQDAAR_PUBLIC_ORIGIN:origin},stdio:['ignore','pipe','inherit']});
 t.after(()=>server.kill());
 const url=String((await once(server.stdout,'data'))[0]).trim();
 const call=(host,requestOrigin)=>{
   const headers={host,'content-type':'application/json','x-forwarded-host':'judge.example.invalid'};
   if(requestOrigin!==undefined) headers.origin=requestOrigin;
   return new Promise((resolve,reject)=>{
     const req=http.request(url+'/api/start',{method:'POST',headers:{...headers,'content-length':2}},res=>{
       res.resume();
       res.on('end',()=>resolve({status:res.statusCode,headers:res.headers}));
     });
     req.on('error',reject);
     req.end('{}');
   });
 };
 assert.equal((await call('foreign.example.invalid',origin)).status,403);
 assert.equal((await call('judge.example.invalid','http://judge.example.invalid')).status,403);
 assert.equal((await call('judge.example.invalid',undefined)).status,403);
 const valid=await call('judge.example.invalid',origin);
 assert.equal(valid.status,200);
 const cookie=valid.headers['set-cookie'][0];
 for(const attribute of ['Secure','HttpOnly','SameSite=Strict','Path=/']) assert.ok(cookie.includes(attribute));
 assert.equal(valid.headers['cache-control'],'no-store');
});

test('encrypted legacy restore preserves California IDs and historical manifest while India remains default',async t=>{
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {randomBytes}=await import('node:crypto');
  const {createWorkspace,workspaces,workspaceSessions}=await import('./workspace.mjs');
  const {openStateStore}=await import('./state-store.mjs');
  const folder=await mkdtemp(join(tmpdir(),'haqdaar-legacy-'));
  const file=join(folder,'legacy.hqd');
  const key=randomBytes(32).toString('hex');
  const {state,token}=createWorkspace();
  const legacy=createCase('legacy-sbi-california-v1');
  Object.assign(state,legacy,{policyStamp:'pre-india'});
  delete state.fixture;
  act(state,'record',{claim:'california',version:1,key:'ca',items:['death']});
  act(state,'ack',{claim:'california',version:2,key:'ack-ca'});
  const prior=structuredClone(state.history.california);
  openStateStore(file,key).write({workspaces,sessions:workspaceSessions});
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',HAQDAAR_STATE_FILE:file,HAQDAAR_STATE_KEY:key},stdio:['ignore','pipe','inherit']});
  t.after(async()=>{if(child.exitCode===null){child.kill();await once(child,'exit');}await rm(folder,{recursive:true,force:true});});
  const url=String((await once(child.stdout,'data'))[0]).trim();
  const restored=await fetch(url+'/api/case',{headers:{cookie:'hq='+token}});
  const view=await restored.json();
  assert.equal(view.fixture,'legacy-sbi-california-v1');
  assert.equal(view.version,4);
  assert.deepEqual(view.claims.map(claim=>claim.id),['sbi','california']);
  assert.deepEqual(view.claims[1].events,JSON.parse(JSON.stringify(prior)));
  assert.equal((await fetch(url+'/api/source/death-india-v1',{headers:{cookie:'hq='+token}})).status,404);
  const newGuest=await fetch(url+'/api/start',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.deepEqual((await newGuest.json()).claims.map(claim=>claim.id),['sbi','lic']);
});
