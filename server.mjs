import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createCase,snapshot,act,policyStamp} from './domain.mjs';
import {accessWorkspace,createWorkspace,joinWorkspace,pruneWorkspaces,scopedCase,workspaceAction,workspaceView,exportWorkspace,workspaces,workspaceSessions} from './workspace.mjs';
import {openStateStore} from './state-store.mjs';
const sessions=new Map();
const store=openStateStore(process.env.HAQDAAR_STATE_FILE,process.env.HAQDAAR_STATE_KEY);
const previous=store?.read();
let migrated=false;
if(previous){
  if(!(previous.workspaces instanceof Map) || !(previous.sessions instanceof Map)) throw new Error('Local state shape invalid');
  for(const [id,state] of previous.workspaces) {
    for(const [key,entry] of state.operations) if(entry.pending) state.operations.delete(key);
    if(state.policyStamp!==policyStamp){
      state.policyStamp=policyStamp;
      state.version++;
      migrated=true;
    }
    workspaces.set(id,state);
  }
  for(const [token,session] of previous.sessions) workspaceSessions.set(token,session);
}
let storageFault=false;
function save(){
  try { store?.write({workspaces,sessions:workspaceSessions}); }
  catch {
    storageFault=true;
    throw Object.assign(new Error('Local state unavailable. Check storage and restart.'),{status:503});
  }
}
function prune(){
  const size=workspaces.size+workspaceSessions.size;
  pruneWorkspaces();
  if(workspaces.size+workspaceSessions.size!==size) save();
}
if(previous) prune();
if(migrated) save();
const sessionLifetime=60*60*1000;
const files={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
const server=http.createServer(async(req,res)=>{
  const send=(code,data,type='application/json')=>{
    res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(type==='application/json'?JSON.stringify(data):data);
  };
  try{
    const path=req.url.split('?')[0];
    if(storageFault && path.startsWith('/api/')) return send(503,{error:'Local state unavailable. Check storage and restart.'});
    if(req.headers.host!=='127.0.0.1:'+server.address().port) return send(403,{error:'Loopback host required'});
    if(req.method==='GET' && Object.hasOwn(files,path)){
      const [file,type]=files[path];
      return send(200,await readFile(new URL('./public/'+file,import.meta.url)),type);
    }
    const claimPath=path.match(/^\/api\/claims\/(sbi|california)$/);
    if(!claimPath && !['/api/start','/api/case','/api/source/death-v1','/api/reply','/api/record','/api/ack','/api/workspace','/api/workspace/export'].includes(path)) return send(404,{error:'Unknown path'});
    for(const [id,state] of sessions) if(state.expires<=Date.now()) sessions.delete(id);
    prune();
    let token=(req.headers.cookie??'').match(/(?:^|; )hq=([a-f0-9-]+)/)?.[1];
    let scope=accessWorkspace(token);
    const setToken=(value)=>res.setHeader('Set-Cookie','hq='+value+'; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/');
    if (req.method==='GET' && (path==='/api/workspace' || path==='/api/workspace/export')) {
      if(!scope) return send(sessions.has(token)?403:401,{error:'Synthetic workspace access required'});
      if(path==='/api/workspace') return send(200,workspaceView(scope.state,scope.session));
      if(scope.session.role!=='owner') return send(403,{error:'Owner export required'});
      res.setHeader('Content-Disposition','attachment; filename="haqdaar-synthetic-workspace.json"');
      return send(200,exportWorkspace(scope.state));
    }
    if(path==='/api/source/death-v1'){
      if(req.method!=='GET') return send(405,{error:'Read only'});
      if(!scope && !sessions.has(token)) return send(401,{error:'Start a demo session'});
      if(scope && scope.session.role!=='owner') return send(403,{error:'Evidence original unavailable for this role'});
      return send(200,await readFile(new URL('./fixtures/death-v1.png',import.meta.url)),'image/png');
    }
    if(claimPath) {
      if(req.method!=='GET') return send(405,{error:'Read only'});
      if(scope && !['owner','helper'].includes(scope.session.role)) return send(403,{error:'Claim view unavailable for this role'});
      const view=scope?scopedCase(scope.state,scope.session):sessions.has(token)?snapshot(sessions.get(token)):null;
      if(!view) return send(401,{error:'Start a demo session'});
      const claim=view.claims.find(entry=>entry.id===claimPath[1]);
      return claim?send(200,{synthetic:true,version:view.version,claim}):send(404,{error:'Claim unavailable'});
    }
    if(req.method==='GET' && path==='/api/case') {
      if(scope) {
        if(!['owner','helper'].includes(scope.session.role)) return send(403,{error:'Case view unavailable for this role'});
        return send(200,scopedCase(scope.state,scope.session));
      }
      return sessions.has(token)?send(200,snapshot(sessions.get(token))):send(401,{error:'Start a demo session'});
    }
    if(req.method!=='POST'||path==='/api/case'||path==='/api/workspace/export') return send(405,{error:'Unsupported method'});
    if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host) return send(403,{error:'Origin mismatch'});
    if(!req.headers['content-type']?.startsWith('application/json')) return send(415,{error:'JSON required'});
    let bytes=0;const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)return send(413,{error:'Body too large'});chunks.push(chunk);}
    const input=JSON.parse(Buffer.concat(chunks).toString()||'{}');
    if(!input||Array.isArray(input)||typeof input!=='object') return send(400,{error:'Object required'});
    prune();
    scope=accessWorkspace(token);
    if(path==='/api/workspace'){
      if(input.action==='join'){
        if(scope) return send(409,{error:'Use a separate browser session to join'});
        const joined=joinWorkspace(input.code);
        sessions.delete(token);
        save();
        setToken(joined.token);
        return send(200,joined.view);
      }
      if(!scope) return send(sessions.has(token)?403:401,{error:'Synthetic workspace access required'});
      const result=await workspaceAction(scope.state,scope.session,input);
      save();
      return send(200,result);
    }
    if(path==='/api/start'){
      if(input.mode==='workspace' && Object.keys(input).length===1){
        if(scope) return send(409,{error:'Delete the existing workspace before starting another'});
        const workspace=createWorkspace();
        sessions.delete(token);
        save();
        setToken(workspace.token);
        return send(200,snapshot(workspace.state));
      }
      if(scope) return send(409,{error:'Delete the workspace before restarting'});
      if(Object.keys(input).length) return send(400,{error:'Start takes no personal fields'});
      sessions.delete(token);
      if(sessions.size>=128) return send(429,{error:'Session capacity reached'});
      token=randomUUID();sessions.set(token,{...createCase(),expires:Date.now()+sessionLifetime});
      res.setHeader('Set-Cookie','hq='+token+'; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/');
      return send(200,snapshot(sessions.get(token)));
    }
    if(!scope && !sessions.has(token)) return send(401,{error:'Start a demo session'});
    if(scope && scope.session.role!=='owner') return send(403,{error:'Claim mutation scope denied'});
    const result=act(scope?.state??sessions.get(token),path.slice(5),input);
    if(path==='/api/reply') {res.setHeader('Content-Disposition','attachment; filename="haqdaar-reply.txt"');return send(200,result,'text/plain');}
    if(scope) save();
    send(200,result);
  }catch(error){send(error.status??(error instanceof SyntaxError?400:500),{error:error.status?error.message:'Unable to process request'});}
});
server.listen(Number(process.env.PORT??4173),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
