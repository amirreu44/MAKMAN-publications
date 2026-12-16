import fs from'node:fs/promises';import path from'node:path';import{spawn}from'node:child_process';import{github}from'./github.mjs';import{atomic,sha}from'./store.mjs';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const publicationRun=(runs,revision)=>runs.workflow_runs.find(r=>r.head_sha===revision&&r.path==='.github/workflows/pages.yml');
export async function publish(store,config,request,update){
 const root=store.root,{git,api}=github(config,root),repo='/repos/'+config.owner+'/'+config.repository;
 const account=await api('/user');if(account.login!==config.owner)throw Error('Sign in as '+config.owner+' to publish.');
 const remote='https://github.com/'+config.owner+'/'+config.repository+'.git';if(git(['remote','get-url','origin'])!==remote)throw Error('Unexpected publication repository.');
 const state=await store.read(),previous=await store.published(),selected=new Set(request.ids??[]);
 if(!selected.size||[...selected].some(id=>!state.documents.some(p=>p.id===id&&!p.deleted)))throw Error('Select existing publications first.');
 let publications=previous.publications.filter(p=>!selected.has(p.id));
 if(request.action!=='unpublish')publications.push(...state.documents.filter(p=>selected.has(p.id)&&!p.deleted).map(p=>({...p,file:'media/'+p.blob})));
 const order=new Map(state.documents.map((p,i)=>[p.id,i]));publications.sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
 const catalog={version:Date.now(),defaults:state.defaults,publications};
 const bytes=publications.reduce((sum,p)=>sum+p.bytes,0);if(bytes>850*1024*1024)throw Error('The library exceeds the conservative free-hosting size limit (850 MiB). Nothing was compressed.');
 await update({state:'building',message:'Building the selected publications. Drafts stay on this computer.'});
 // Only confirmed public snapshots enter the static asset directory.
 const directory=path.join(root,'public/media');await fs.mkdir(directory,{recursive:true});const allowed=new Set(publications.map(p=>p.blob));
 for(const name of await fs.readdir(directory))if(/^[a-f0-9]{64}\.pdf$/.test(name)&&!allowed.has(name))await fs.unlink(path.join(directory,name));
 for(const p of publications){if(!/^[a-f0-9]{64}\.pdf$/.test(p.blob))throw Error('Unsafe publication file.');await fs.copyFile(path.join(store.local,'blobs',p.blob),path.join(directory,p.blob));}
 await atomic(path.join(root,'public/catalog.json'),catalog);
 await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['scripts/build.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',c=>{output=(output+c).slice(-8000);});child.stderr.on('data',c=>{output=(output+c).slice(-8000);});child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error('Build failed: '+output)));});
 const expected=JSON.parse(await fs.readFile(path.join(root,'dist/receipt.json'),'utf8'));
 // Never push a divergent history or silently overwrite another computer.
 try{git(['fetch','origin','main']);git(['merge-base','--is-ancestor','origin/main','HEAD']);}catch(error){if(git(['ls-remote','--heads','origin','main']))throw Error('New GitHub changes need to be reconciled before publishing.');}
 git(['add','--','public/catalog.json','public/media']);if(git(['diff','--cached','--name-only']))git(['-c','user.name='+config.owner,'-c','user.email='+config.owner+'@users.noreply.github.com','commit','-m','Publish selected MAKMAN publications']);
 const revision=git(['rev-parse','HEAD']);git(['push','-u','origin','main']);await update({state:'deploying',message:'GitHub is deploying. Success is only confirmed after live verification.',revision});
 const deadline=Date.now()+12*60_000;let run;
 while(Date.now()<deadline){let runs;try{runs=await api(repo+'/actions/runs?per_page=30');}catch(error){if(error.status!==404)throw error;await delay(5000);continue;}run=publicationRun(runs,revision);if(run?.status==='completed'){if(run.conclusion!=='success')throw Error('Deployment '+run.conclusion+'. '+run.html_url);break;}await delay(5000);}
 if(run?.conclusion!=='success')throw Error('Deployment is still pending. Files and backups are safe; inspect GitHub Actions.');
 let receipt;for(let i=0;i<20;i++){try{const response=await fetch(config.url+'receipt.json?verify='+revision,{cache:'no-store',signal:AbortSignal.timeout(15000)});const value=await response.json();if(response.ok&&value.sourceRevision===revision&&Array.isArray(value.files)&&sha(Buffer.from(JSON.stringify(value.files)))===value.digest){receipt=value;break;}}catch{}await delay(3000);}
 if(!receipt)throw Error('The latest deployment could not be verified live.');
 const actual=new Map(receipt.files);for(const [name,hash]of expected.files)if((name==='catalog.json'||name.endsWith('.pdf'))&&actual.get(name)!==hash)throw Error('Live publication differs from the selected originals: '+name);
 const failures=[],files=[...receipt.files];let checked=0;
 await Promise.all(Array.from({length:4},async()=>{while(files.length){const [name,hash]=files.pop();if(typeof name!=='string'||name.includes('..')||name.startsWith('/')||!/^[a-f0-9]{64}$/.test(hash)){failures.push('Invalid manifest');continue;}let ok=false;for(let attempt=0;attempt<3&&!ok;attempt++){try{const response=await fetch(config.url+name.split('/').map(encodeURIComponent).join('/')+'?verify='+receipt.digest,{signal:AbortSignal.timeout(20000),cache:'no-store'});ok=(response.ok||name==='404.html'&&response.status===404)&&sha(Buffer.from(await response.arrayBuffer()))===hash;}catch{}if(!ok)await delay(300*(attempt+1));}checked++;if(!ok)failures.push(name);}}));
 if(failures.length)throw Error('Live verification failed for '+failures.slice(0,3).join(', ')+'. Publication is not confirmed.');
 await atomic(path.join(store.local,'published.json'),catalog);const latest=await store.read();for(const record of latest.documents)if(selected.has(record.id)&&request.action!=='unpublish')record.everPublished=true;await store.save(latest,latest.revision);await update({state:'published',message:'Published and verified live.',revision,url:config.url,deployment:run.html_url,checked,verifiedAt:new Date().toISOString()});
}
