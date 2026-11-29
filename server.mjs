import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createCase,snapshot,act} from './domain.mjs';
const sessions=new Map();
const sessionLifetime=60*60*1000;
const files={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
const server=http.createServer(async(req,res)=>{
  const send=(code,data,type='application/json')=>{
    res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(type==='application/json'?JSON.stringify(data):data);
  };
  try{
    const path=req.url.split('?')[0];
    if(req.headers.host!=='127.0.0.1:'+server.address().port) return send(403,{error:'Loopback host required'});
    if(req.method==='GET' && Object.hasOwn(files,path)){
      const [file,type]=files[path];
      return send(200,await readFile(new URL('./public/'+file,import.meta.url)),type);
    }
    if(!['/api/start','/api/case','/api/source/death-v1','/api/reply','/api/record','/api/ack'].includes(path)) return send(404,{error:'Unknown path'});
    for(const [id,state] of sessions) if(state.expires<=Date.now()) sessions.delete(id);
    let token=(req.headers.cookie??'').match(/(?:^|; )hq=([a-f0-9-]+)/)?.[1];
    if(path==='/api/source/death-v1'){
      if(req.method!=='GET') return send(405,{error:'Read only'});
      if(!sessions.has(token)) return send(401,{error:'Start a demo session'});
      return send(200,await readFile(new URL('./fixtures/death-v1.png',import.meta.url)),'image/png');
    }
    if(req.method==='GET' && path==='/api/case') return sessions.has(token)?send(200,snapshot(sessions.get(token))):send(401,{error:'Start a demo session'});
    if(req.method!=='POST'||path==='/api/case') return send(405,{error:'Unsupported method'});
    if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host) return send(403,{error:'Origin mismatch'});
    if(!req.headers['content-type']?.startsWith('application/json')) return send(415,{error:'JSON required'});
    let bytes=0;const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)return send(413,{error:'Body too large'});chunks.push(chunk);}
    const input=JSON.parse(Buffer.concat(chunks).toString()||'{}');
    if(!input||Array.isArray(input)||typeof input!=='object') return send(400,{error:'Object required'});
    if(path==='/api/start'){
      if(Object.keys(input).length) return send(400,{error:'Start takes no personal fields'});
      sessions.delete(token);
      if(sessions.size>=128) return send(429,{error:'Session capacity reached'});
      token=randomUUID();sessions.set(token,{...createCase(),expires:Date.now()+sessionLifetime});
      res.setHeader('Set-Cookie','hq='+token+'; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/');
      return send(200,snapshot(sessions.get(token)));
    }
    if(!sessions.has(token)) return send(401,{error:'Start a demo session'});
    const result=act(sessions.get(token),path.slice(5),input);
    if(path==='/api/reply') {res.setHeader('Content-Disposition','attachment; filename="haqdaar-reply.txt"');return send(200,result,'text/plain');}
    send(200,result);
  }catch(error){send(error.status??(error instanceof SyntaxError?400:500),{error:error.status?error.message:'Unable to process request'});}
});
server.listen(Number(process.env.PORT??4173),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
