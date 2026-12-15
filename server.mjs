import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createCase,snapshot,act,policyStamp,originalEvidenceId} from './domain.mjs';
import {accessWorkspace,createWorkspace,joinWorkspace,pruneWorkspaces,scopedCase,workspaceAction,workspaceView,exportWorkspace,workspaces,workspaceSessions} from './workspace.mjs';
import {openStateStore} from './state-store.mjs';
const sessions=new Map();
const configuredOrigin=process.env.HAQDAAR_PUBLIC_ORIGIN;
const publicOrigin=configuredOrigin?new URL(configuredOrigin):null;
if(publicOrigin && (publicOrigin.protocol!=='https:' || publicOrigin.origin!==configuredOrigin)){
  throw new Error('HAQDAAR_PUBLIC_ORIGIN must be an exact HTTPS origin');
}
const publicPath=process.env.HAQDAAR_PUBLIC_PATH??'/';
if (publicPath!=='/' && (!publicOrigin || !/^\/[a-z0-9-]+\/$/.test(publicPath))) {
  throw new Error('HAQDAAR_PUBLIC_PATH must be a single HTTPS path prefix ending in /');
}
const cookieName=publicOrigin?'__Secure-haqdaar':'hq';
const cookiePattern=new RegExp('(?:^|; )'+cookieName+'=([a-f0-9-]+)');
const releaseSha=process.env.HAQDAAR_RELEASE_SHA;
if(releaseSha && !/^[a-f0-9]{40}$/.test(releaseSha)){
  throw new Error('HAQDAAR_RELEASE_SHA must be a full Git SHA');
}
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
// Landing at the root; the claims workspace keeps its page at /workspace and the legacy /index.html.
// The workspace page has no trailing slash so its relative app.js and API paths resolve to the root.
const files={
  '/':['landing.html','text/html'],
  '/landing.css':['landing.css','text/css'],
  '/landing.js':['landing.js','text/javascript'],
  '/grainient.js':['grainient.js','text/javascript'],
  '/assets/REACT-BITS-LICENSE.md':['assets/REACT-BITS-LICENSE.md','text/plain'],
  '/workspace':['index.html','text/html'],
  '/index.html':['index.html','text/html'],
  '/app.js':['app.js','text/javascript'],
  '/style.css':['style.css','text/css'],
  '/assets/geist.woff2':['assets/geist.woff2','font/woff2'],
  '/assets/geist-mono.woff2':['assets/geist-mono.woff2','font/woff2'],
  '/assets/GEIST-OFL.txt':['assets/GEIST-OFL.txt','text/plain']
};
const textType=(type)=>type.startsWith('text/') || type==='application/json';
const server=http.createServer(async(req,res)=>{
  const send=(code,data,type='application/json')=>{
    if(releaseSha) res.setHeader('X-Haqdaar-Release',releaseSha);
    res.writeHead(code,{'Content-Type':type+(textType(type)?'; charset=utf-8':''),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(type==='application/json'?JSON.stringify(data):data);
  };
  try{
    const path=req.url.split('?')[0];
    if(storageFault && path.startsWith('/api/')) return send(503,{error:'Local state unavailable. Check storage and restart.'});
    const forwardedHost=req.headers['x-forwarded-host'];
    const expectedHost=publicOrigin?.host??(process.env.VERCEL==='1' && typeof forwardedHost==='string'?forwardedHost:'127.0.0.1:'+server.address().port);
    if(req.headers.host!==expectedHost) return send(403,{error:'Host mismatch'});
    if(req.method==='GET' && Object.hasOwn(files,path)){
      const [file,type]=files[path];
      return send(200,await readFile(new URL('./public/'+file,import.meta.url)),type);
    }
    const claimPath=path.match(/^\/api\/claims\/(sbi|lic|california)$/);
    const sourcePath=path.match(/^\/api\/source\/(death-v1|death-india-v1)$/);
    if(!claimPath && !sourcePath && !['/api/start','/api/case','/api/reply','/api/record','/api/ack','/api/workspace','/api/workspace/export'].includes(path)) return send(404,{error:'Unknown path'});
    for(const [id,state] of sessions) if(state.expires<=Date.now()) sessions.delete(id);
    prune();
    let token=(req.headers.cookie??'').match(cookiePattern)?.[1];
    let scope=accessWorkspace(token);
    const setToken=(value)=>res.setHeader('Set-Cookie',cookieName+'='+value+'; HttpOnly; SameSite=Strict; Max-Age=3600; Path='+publicPath+(publicOrigin?'; Secure':''));
    if (req.method==='GET' && (path==='/api/workspace' || path==='/api/workspace/export')) {
      if(!scope) return send(sessions.has(token)?403:401,{error:'Synthetic workspace access required'});
      if(path==='/api/workspace') return send(200,workspaceView(scope.state,scope.session));
      if(scope.session.role!=='owner') return send(403,{error:'Owner export required'});
      res.setHeader('Content-Disposition','attachment; filename="haqdaar-synthetic-workspace.json"');
      return send(200,exportWorkspace(scope.state));
    }
    if(sourcePath){
      if(req.method!=='GET') return send(405,{error:'Read only'});
      if(!scope && !sessions.has(token)) return send(401,{error:'Start a demo session'});
      if(scope && scope.session.role!=='owner') return send(403,{error:'Evidence original unavailable for this role'});
      const state=scope?.state??sessions.get(token);
      if(sourcePath[1]!==originalEvidenceId(state)) return send(404,{error:'Evidence original unavailable for this case'});
      return send(200,await readFile(new URL('./fixtures/'+sourcePath[1]+'.png',import.meta.url)),'image/png');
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
    const origin=req.headers.origin;
    const allowedOrigin=configuredOrigin??'http://'+expectedHost;
    if((publicOrigin || origin!==undefined) && origin!==allowedOrigin) return send(403,{error:'Origin mismatch'});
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
      setToken(token);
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
server.listen(Number(process.env.PORT??4173),process.env.VERCEL==='1'?'0.0.0.0':'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
