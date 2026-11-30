import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

test('workspace enforces case/role scope, immutable corrections and revocation',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',TESSERACT_BIN:'missing-haqdaar-ocr-test'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const base=(await once(child.stdout,'data'))[0].toString().trim();
  async function call(path,body,cookie){
    const response=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(cookie?{cookie}:{}),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],data:response.headers.get('content-type').includes('json')?await response.json():null};
  }
  const owner=await call('start',{mode:'workspace'});
  assert.equal(owner.status,200);
  const guest=await call('start',{});
  const op=(cookie,action,version,key,args={})=>call('workspace',{action,version,key,...args},cookie);
  assert.equal((await call('workspace',undefined,guest.cookie)).status,403);
  const initial=await call('workspace',undefined,owner.cookie);
  assert.equal(initial.data.role,'owner');
  let version=initial.data.version;
  const invite=await op(owner.cookie,'invite',version,'i',{role:'helper',claim:'sbi'});
  assert.equal(invite.status,200);
  version=invite.data.version;
  const helper=await call('workspace',{action:'join',code:invite.data.code});
  assert.equal(helper.status,200);
  assert.equal((await call('claims/sbi',undefined,helper.cookie)).status,200);
  assert.equal((await call('claims/california',undefined,helper.cookie)).status,404);
  assert.equal((await call('workspace',{action:'join',code:invite.data.code})).status,404);
  assert.equal((await call('source/death-v1',undefined,helper.cookie)).status,403);
  assert.equal((await call('workspace/export',undefined,helper.cookie)).status,403);
  assert.equal((await call('record',{version,claim:'sbi',items:['death'],key:'blocked'},helper.cookie)).status,403);
  const death=(await call('case',undefined,owner.cookie)).data.claims[0].events[0];
  const extracted=await op(owner.cookie,'extract',version,'e',{fixture:'death-v1'});
  assert.equal(extracted.data.observation.state,'manual');
  version=extracted.data.version;
  const correction=await op(owner.cookie,'correct',version,'c',{fixture:'death-v1',subject:'person-tara'});
  assert.equal(correction.status,200);
  let current=(await call('case',undefined,owner.cookie)).data;
  assert.deepEqual(current.claims[0].events[0],death);
  assert.equal(current.claims[0].items[0].status,'clarify');
  assert.equal((await call('reply',{version,claim:'sbi',items:['death']},owner.cookie)).status,409);
  version=current.version;
  assert.equal((await op(owner.cookie,'revoke',version,'r',{member:invite.data.member})).status,200);
  assert.equal((await call('workspace',undefined,helper.cookie)).status,401);
  assert.equal((await call('workspace/export',undefined,owner.cookie)).status,200);
  assert.equal((await op(owner.cookie,'delete',version+1,'d')).status,200);
  assert.equal((await call('case',undefined,owner.cookie)).status,401);
});

test('encrypted local state survives restart and deletion survives restore of service',async t=>{
  const {mkdtemp,readFile,copyFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {randomBytes}=await import('node:crypto');
  const folder=await mkdtemp(join(tmpdir(),'haqdaar-state-'));
  const env={...process.env,PORT:'0',HAQDAAR_STATE_FILE:join(folder,'state.hqd'),HAQDAAR_STATE_KEY:randomBytes(32).toString('hex')};
  let child;
  t.after(async()=>{if(child?.exitCode===null){child.kill();await once(child,'exit');}await rm(folder,{recursive:true,force:true});});
  async function start(){
    child=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','pipe','inherit']});
    return (await once(child.stdout,'data'))[0].toString().trim();
  }
  async function stop(){child.kill();await once(child,'exit');}
  let base=await start();
  const response=await fetch(base+'/api/start',{method:'POST',headers:{'content-type':'application/json'},body:'{"mode":"workspace"}'});
  const cookie=response.headers.get('set-cookie').split(';')[0];
  async function op(action,version,args={}){
    return fetch(base+'/api/workspace',{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({action,version,key:action,...args})});
  }
  assert.equal((await op('lead',1,{route:'california'})).status,200);
  const bytes=await readFile(env.HAQDAAR_STATE_FILE);
  assert.equal(bytes.includes(Buffer.from(cookie.slice(3))),false);
  assert.equal(bytes.includes(Buffer.from('Rao')),false);
  await stop();
  const copied=join(folder,'restored.hqd');
  await copyFile(env.HAQDAAR_STATE_FILE,copied);
  env.HAQDAAR_STATE_FILE=copied;
  const {openStateStore}=await import('./state-store.mjs');
  const backup=openStateStore(copied,env.HAQDAAR_STATE_KEY);
  assert.throws(()=>openStateStore(copied,'a'.repeat(64)).read());
  const records=backup.read();
  records.workspaces.values().next().value.policyStamp='earlier-policy-versions';
  backup.write(records);
  base=await start();
  const replay=await fetch(base+'/api/workspace',{headers:{cookie}});
  assert.equal(replay.status,200);
  const recovered=await replay.json();
  assert.deepEqual(recovered.leads,[{route:'california',provenance:'synthetic manual lead',status:'unconfirmed'}]);
  assert.equal(recovered.version,3);
  const stale=await fetch(base+'/api/reply',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({claim:'sbi',items:['death'],version:2})});
  assert.equal(stale.status,409);
  assert.equal((await op('delete',3)).status,200);
  await stop();
  base=await start();
  assert.equal((await fetch(base+'/api/case',{headers:{cookie}})).status,401);
});

test('sandbox disclosure preserves recipient scope and a restore cannot reactivate consent',async()=>{
 const {createWorkspace,workspaceAction,accessWorkspace,joinWorkspace,workspaceView,pruneWorkspaces}=await import('./workspace.mjs');
 const {act}=await import('./domain.mjs');
 const {state,token}=createWorkspace();
 const owner=accessWorkspace(token).session;
 const command=(action,args={},session=owner,key=action)=>workspaceAction(state,session,{action,version:state.version,key,...args});
 const initial=await command('invite',{role:'partner',claim:'sbi'});
 const reviewer=accessWorkspace(joinWorkspace(initial.code).token).session;
 const adminInvite=await command('invite',{role:'admin'},owner,'admin');
 const administrator=accessWorkspace(joinWorkspace(adminInvite.code).token).session;
 assert.deepEqual(workspaceView(state,reviewer).disclosures,[]);
 const submission=state.history.sbi[0].reference;
 await command('disclose',{claim:'sbi',submission});
 const checkpoint=await command('checkpoint');
 assert.equal(checkpoint.checkpoint,true);
 assert.equal(workspaceView(state,reviewer).disclosures[0].reference,submission);
 await assert.rejects(command('review',{claim:'california',submission,outcome:'reviewed'},reviewer),{status:403});
 await command('review',{claim:'sbi',submission,outcome:'reviewed'},reviewer);
 assert.equal(state.history.sbi.length,1);
 await command('lead',{route:'unknown'});
 await command('withdraw',{claim:'sbi',submission});
 const recovered=await command('restore');
 assert.match(recovered.checkpointSha256,/^[0-9a-f]{64}$/);
 assert.deepEqual(state.leads,[]);
 assert.deepEqual(workspaceView(state,reviewer).disclosures,[]);
 await command('retire',{claim:'sbi'},administrator);
 assert.throws(()=>act(state,'reply',{claim:'sbi',version:state.version,items:['death']}),{status:409});
 assert.equal(state.history.sbi[0].reference,submission);
 const other=createWorkspace();
 await assert.rejects(workspaceAction(other.state,accessWorkspace(other.token).session,{action:'disclose',version:1,key:'foreign',claim:'california',submission}),{status:404});
 pruneWorkspaces(Date.now()+2*60*60*1000);
 assert.equal(accessWorkspace(token),null);
 assert.equal(accessWorkspace(other.token),null);
});

test('source workflow rejects unsupported and repeated fixtures and preserves the first notice',async()=>{
 const {createWorkspace,workspaceAction,accessWorkspace}=await import('./workspace.mjs');
 const {snapshot,act}=await import('./domain.mjs');
 const {state,token}=createWorkspace();
 const session=accessWorkspace(token).session;
 const op=(action,args,key)=>workspaceAction(state,session,{action,version:state.version,key,...args});
 await assert.rejects(op('extract',{fixture:'unknown'},'invalid'),{status:400});
 await op('extract',{fixture:'death-v1'},'read');
 await assert.rejects(op('extract',{fixture:'death-v1'},'repeat'),{status:409});
 await op('correct',{fixture:'death-v1',subject:'person-mira'},'review');
 const before=snapshot(state);
 assert.equal(before.claims[0].items.find(item=>item.id==='death').revision,'death-v2');
 assert.equal(before.claims[0].items.find(item=>item.id==='death').status,'ready');
 assert.deepEqual(before.claims[0].events[0].revisions,['death-v1']);
 const original=before.claims[0].items.find(item=>item.id==='authority').wording;
 await op('amend',{claim:'sbi',item:'authority'},'amend');
 const updated=snapshot(state).claims[0].items.find(item=>item.id==='authority');
 assert.equal(updated.originalWording,original);
 assert.notEqual(updated.wording,original);
 assert.equal(updated.status,'clarify');
 assert.throws(()=>act(state,'reply',{claim:'sbi',items:['authority'],version:before.version}),{status:409});
});

test('notice-derived leads retain their origin and flag a possible duplicate without resolving it',async()=>{
 const {createWorkspace,workspaceAction,accessWorkspace}=await import('./workspace.mjs');
 const {state,token}=createWorkspace();
 const session=accessWorkspace(token).session;
 const lead=(route,origin,key)=>workspaceAction(state,session,{action:'lead',route,origin,key,version:state.version});
 await lead('sbi',undefined,'manual');
 const view=await lead('sbi','notice','notice');
 assert.equal(view.leads.length,2);
 const found=view.leads[1];
 assert.equal(found.status,'unconfirmed');
 assert.equal(found.possibleDuplicate,true);
 assert.equal(found.sourceNotice.claim,'sbi');
 assert.equal(found.sourceNotice.id,'SYN-SBI-FOLLOWUP-001');
 await assert.rejects(lead('california','notice','wrong'),{status:400});
});
