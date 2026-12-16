import http from'node:http';import fs from'node:fs/promises';import path from'node:path';import{fileURLToPath}from'node:url';import{randomBytes,timingSafeEqual}from'node:crypto';import{Store,atomic}from'./store.mjs';import{publish}from'./publish.mjs';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.pdf':'application/pdf','.wasm':'application/wasm','.bcmap':'application/octet-stream','.pfb':'application/octet-stream','.ttf':'font/ttf','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2'};
export async function createServer({root=process.cwd(),port=4181,publisher=publish}={}){
 const config=JSON.parse(await fs.readFile(path.join(root,'config.json'),'utf8')),store=new Store(root);await store.initialize();
 const unlock=randomBytes(32).toString('hex'),sessions=new Map();let unlockUsed=false,busy=false;const born=Date.now();
 let publicationStatus=JSON.parse(await fs.readFile(path.join(store.local,'status.json'),'utf8').catch(()=>'{"state":"ready","message":"Drafts stay local until publication is verified."}'));
 if(['building','deploying'].includes(publicationStatus.state))publicationStatus={state:'unknown',message:'The previous publication was interrupted. Check GitHub Actions before retrying.'};
 const origins=new Set(['http://127.0.0.1:'+port,'http://localhost:'+port]);
 const send=(res,code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 async function body(req,max=1024*1024){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw Object.assign(Error('Upload is too large.'),{status:413});chunks.push(chunk);}return Buffer.concat(chunks);}
 const server=http.createServer(async(req,res)=>{
  try{
   const host=req.headers.host??'';if(!['127.0.0.1:'+port,'localhost:'+port].includes(host))return send(res,403,{error:'Administration is restricted to this computer.'});
   const url=new URL(req.url,'http://'+host),route=decodeURIComponent(url.pathname);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
   if(req.headers.origin&&!origins.has(req.headers.origin))return send(res,403,{error:'Untrusted origin.'});
   if(!['GET','HEAD'].includes(req.method)&&!origins.has(req.headers.origin))return send(res,403,{error:'Open the local administration page first.'});
   if(route==='/api/session'&&req.method==='POST'){
    const data=JSON.parse((await body(req,1024)).toString()),token=typeof data.token==='string'?data.token:'';
    if(unlockUsed||Date.now()-born>10*60_000||token.length!==unlock.length||!timingSafeEqual(Buffer.from(token),Buffer.from(unlock)))return send(res,401,{error:'The sign-in link expired or was already used. Restart the manager for a new link.'});
    unlockUsed=true;const session=randomBytes(32).toString('hex');sessions.set(session,Date.now()+8*60*60_000);res.setHeader('Set-Cookie','makman_session='+session+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');return send(res,200,{ok:true});
   }
   if(route.startsWith('/api/')){
    const token=req.headers.cookie?.split(';').map(p=>p.trim()).find(p=>p.startsWith('makman_session='))?.slice(15);
    if(!token||!(sessions.get(token)>Date.now()))return send(res,401,{error:'Open your private local sign-in link from the manager terminal.'});
    if(req.method==='GET'){
     if(route==='/api/state')return send(res,200,{...await store.read(),published:await store.published(),status:publicationStatus,config});
     if(route==='/api/status')return send(res,200,publicationStatus);
     if(route.startsWith('/api/preview/')){const state=await store.read(),p=state.documents.find(p=>p.id===route.slice(13)&&!p.deleted);if(!p)return send(res,404,{error:'Publication not found.'});return send(res,200,{version:state.revision,defaults:state.defaults,publications:[p,...state.documents.filter(other=>!other.deleted&&other.id!==p.id)].map(item=>({...item,file:'/api/blob/'+item.blob}))});}
     if(route.startsWith('/api/blob/')&&/^[a-f0-9]{64}\.pdf$/.test(route.slice(10)))return serve(path.join(store.local,'blobs',route.slice(10)),req,res,true);
     return send(res,404,{error:'Unknown action.'});
    }
    if(busy)return send(res,409,{error:'A publication is being verified. Wait until it finishes.'});
    await store.exclusive(async()=>{
     if(busy)return send(res,409,{error:'Publication in progress.'});
     if(route==='/api/upload'&&req.method==='POST'){const bytes=await body(req,95*1024*1024);return send(res,200,await store.upload(bytes,url.searchParams.get('name')??''));}
     if(route.startsWith('/api/replace/')&&req.method==='POST'){const bytes=await body(req,95*1024*1024);return send(res,200,await store.replace(route.slice(13),bytes,url.searchParams.get('name')??''));}
     const data=JSON.parse((await body(req)).toString());
     if(route==='/api/state'&&req.method==='PUT')return send(res,200,await store.edit(data));
     if(route==='/api/delete'&&req.method==='POST')return send(res,200,await store.remove(data));
     if(route==='/api/publish'&&req.method==='POST'){
      if(data.revision!==(await store.read()).revision)return send(res,409,{error:'A newer edit exists. Reload before publishing.'});busy=true;
      const update=async value=>{publicationStatus=value;await atomic(path.join(store.local,'status.json'),value);};await update({state:'building',message:'Preparing publications…'});send(res,202,publicationStatus);
      void publisher(store,config,data,update).catch(async error=>{await update({state:'error',message:error.message});}).finally(()=>{busy=false;});return;
     }return send(res,404,{error:'Unknown action.'});
    });return;
   }
   if(!['GET','HEAD'].includes(req.method))return send(res,405,{error:'Method not allowed.'});
   const relative=route.startsWith(config.base)?route.slice(config.base.length):route.replace(/^\//,'');
   if(relative.split('/').some(p=>p==='..'||p.startsWith('.'))||relative.includes('\\'))return send(res,404,{error:'Not found.'});
   let file=path.join(root,'dist',relative);const info=await fs.stat(file).catch(()=>null);if(info?.isDirectory())file=path.join(file,'index.html');
   if(!info&&!path.extname(relative))file=path.join(root,'dist/index.html');return serve(file,req,res,false);
  }catch(error){if(!res.headersSent)send(res,error.status??400,{error:error.message});else res.end();}
 });
 const link='http://127.0.0.1:'+port+config.base+'admin/#unlock='+unlock;await fs.writeFile(path.join(store.local,'admin-link.txt'),link,{mode:0o600});
 return{server,store,link};
}
async function serve(file,req,res,privateFile){
 try{const bytes=await fs.readFile(file),type=mime[path.extname(file)]??'application/octet-stream';let start=0,end=bytes.length-1,code=200;
  if(req.headers.range){const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!match||!match[1]&&!match[2]){res.writeHead(416);res.end();return;}if(match[1]){start=Number(match[1]);end=match[2]?Math.min(end,Number(match[2])):end;}else start=Math.max(0,bytes.length-Number(match[2]));if(start>end||start>=bytes.length){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return;}code=206;}
  res.writeHead(code,{'Content-Type':type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':privateFile?'no-store':'no-cache',...(code===206?{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}:{})});res.end(req.method==='HEAD'?undefined:bytes.subarray(start,end+1));
 }catch{res.writeHead(404);res.end('Not found');}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT??4181),{server,link}=await createServer({port});server.listen(port,'127.0.0.1',()=>console.log('MAKMAN Publications manager is ready. Open the private sign-in link in .local/admin-link.txt (expires after 10 minutes).\nPublic preview: http://127.0.0.1:'+port+'/MAKMAN-publications/'));}
