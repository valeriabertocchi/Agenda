// Finto spazio dati: parla come Supabase (accesso + tabella voci), così si prova l'app con la libreria vera.
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),TIPI={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const righe=new Map();let orologio=Date.now();exports.righe=righe;exports.giu=false;exports.scadenza=3600;exports.log=[];
const jwt=(exp)=>['{"alg":"HS256"}',JSON.stringify({sub:'u1',exp}),'x'].map(s=>Buffer.from(s).toString('base64url')).join('.');
const sess=()=>{const exp=Math.floor(Date.now()/1000)+exports.scadenza;return{access_token:jwt(exp),token_type:'bearer',expires_in:exports.scadenza,expires_at:exp,refresh_token:'r'+Math.random(),user:{id:'u1',email:'prova@example.com',aud:'authenticated'}}};
exports.app=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]).replace(/^\/agenda/,''));if(f.endsWith('/'))f+='index.html';
 if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
 let c=fs.readFileSync(f);if(f.endsWith('config.js')&&!exports.senzaConfig)c='window.AGENDA_CONFIG={supabaseUrl:"http://localhost:8702",supabaseKey:"sb_publishable_prova_prova_prova"}';
 if(f.endsWith('sw.js')&&exports.versione)c=String(c).replace(/agenda-[\d-]+/,exports.versione);
 r.writeHead(200,{'content-type':TIPI[path.extname(f)]||'text/plain','cache-control':'max-age=600'});r.end(c);});
exports.db=http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{
 const H={'access-control-allow-origin':'*','access-control-allow-headers':q.headers['access-control-request-headers']||'*','access-control-allow-methods':'*','content-type':'application/json'};
 const out=(s,o)=>{r.writeHead(s,H);r.end(o===undefined?'':JSON.stringify(o));};
 if(q.method==='OPTIONS')return out(200);
 if(exports.giu)return q.socket.destroy();
 const u=new URL(q.url,'http://x');exports.log.push(q.method+' '+u.pathname);
 if(u.pathname==='/auth/v1/token'){const j=JSON.parse(b||'{}');if(u.searchParams.get('grant_type')==='password'&&j.password!=='giusta')return out(400,{code:'invalid_credentials',msg:'Invalid login credentials'});return out(200,sess());}
 if(u.pathname==='/auth/v1/logout')return out(204);
 if(u.pathname==='/auth/v1/user')return out(200,sess().user);
 if(u.pathname==='/rest/v1/voci'){
  if(!/^Bearer eyJ/.test(q.headers.authorization||''))return out(401,{message:'permission denied',code:'42501'});
  if(q.method==='GET'){const gt=Date.parse(u.searchParams.get('updated_at').slice(3)),o=+u.searchParams.get('offset')||0,l=+u.searchParams.get('limit')||1000;
   return out(200,[...righe.values()].filter(x=>Date.parse(x.updated_at)>gt).sort((a,b)=>a.updated_at<b.updated_at?-1:1).slice(o,o+l));}
  if(q.method==='POST'){const a=[].concat(JSON.parse(b));if(a.some(x=>x.user_id!=='u1'))return out(403,{message:'row-level security'});
   return out(201,a.map(x=>{orologio=Math.max(orologio+1,Date.now());const n={...x,dati:Object.fromEntries(Object.entries(x.dati).sort(([a],[b])=>a.length-b.length||(a<b?-1:1))),updated_at:new Date(orologio).toISOString()};righe.set(x.id,n);return{id:n.id,updated_at:n.updated_at};}));}}
 out(404,{message:'?'});});});
