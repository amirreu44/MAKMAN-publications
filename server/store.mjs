import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
export const defaults={animation:'fade',speed:420,background:'#dfded8',navigation:'#eeeeea',download:true,listed:true,spread:false,autoplay:false,interval:8,mode:'paged'};
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function checkSettings(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid publication settings.');
 const output={};for(const [key,v]of Object.entries(value)){
  if(!Object.hasOwn(defaults,key))throw Error('Unknown setting: '+key);
  if(key==='animation'&&!['fade','slide','flip','none'].includes(v)||key==='mode'&&!['paged','scroll'].includes(v))throw Error('Choose a supported presentation style.');
  if(['background','navigation'].includes(key)&&!/^#[a-f0-9]{6}$/i.test(v))throw Error('Use a six-digit color.');
  if(['speed','interval'].includes(key)&&(!Number.isInteger(v)||v<(key==='speed'?0:3)||v>(key==='speed'?2000:120)))throw Error('Animation speed or interval is outside the supported range.');
  if(['download','listed','spread','autoplay'].includes(key)&&typeof v!=='boolean')throw Error('Invalid toggle.');output[key]=v;
 }return output;
}
export function checkSlug(slug){if(typeof slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>80||['admin','api','assets','pdfjs','media','index','404','catalog','receipt'].includes(slug))throw Error('URL name must use lowercase English letters, numbers and hyphens (not a reserved name).');return slug;}
export function suggestedSlug(filename,documents){const stem=filename.replace(/\.pdf$/i,'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,65)||'publication';let slug=stem,n=2;while(documents.some(p=>p.slug===slug))slug=stem+'-'+n++;return checkSlug(slug);}
export async function atomic(file,value){await fs.mkdir(path.dirname(file),{recursive:true});const temporary=file+'.'+randomUUID()+'.tmp';await fs.writeFile(temporary,JSON.stringify(value,null,2)+'\n',{flag:'wx'});await fs.rename(temporary,file);}
export class Store{
 constructor(root){this.root=root;this.local=path.join(root,'.local');this.tail=Promise.resolve();}
 async initialize(){await fs.mkdir(path.join(this.local,'blobs'),{recursive:true});try{await this.read();}catch(error){if(error.code!=='ENOENT')throw error;await atomic(path.join(this.local,'state.json'),{revision:0,defaults,documents:[]});}}
 async read(){return JSON.parse(await fs.readFile(path.join(this.local,'state.json'),'utf8'));}
 async published(){return JSON.parse(await fs.readFile(path.join(this.local,'published.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return JSON.stringify({version:1,defaults,publications:[]});throw e;}));}
 exclusive(action){const task=this.tail.then(action);this.tail=task.catch(()=>{});return task;}
 async save(state,expected){const before=await this.read();if(before.revision!==expected)throw Object.assign(Error('A newer edit was saved. Reload to reconcile your changes.'),{status:409});await atomic(path.join(this.local,'backups',Date.now()+'-'+randomUUID()+'.json'),before);state.revision=expected+1;await atomic(path.join(this.local,'state.json'),state);return state;}
 async upload(bytes,filename){
  if(bytes.length>95*1024*1024)throw Error('PDF exceeds the 95 MiB per-file limit. The original was not compressed.');
  if(bytes.length<12||!bytes.subarray(0,1024).includes(Buffer.from('%PDF-'))||!bytes.subarray(-4096).includes(Buffer.from('%%EOF')))throw Error('Choose a complete PDF document, not an image or renamed file.');
  filename=path.basename(filename.replaceAll('\\','/')).replace(/[\x00-\x1f]/g,'').slice(0,200);if(!/\.pdf$/i.test(filename))throw Error('Choose a .pdf file.');
  const state=await this.read();if(state.documents.filter(p=>!p.deleted).length>=250)throw Error('This lightweight library supports up to 250 documents.');
  const blob=sha(bytes)+'.pdf';await fs.writeFile(path.join(this.local,'blobs',blob),bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  const record={id:randomUUID(),slug:suggestedSlug(filename,state.documents),title:filename.replace(/\.pdf$/i,''),filename,bytes:bytes.length,blob,settings:{},createdAt:new Date().toISOString()};state.documents.push(record);await this.save(state,state.revision);return record;
 }
 async edit(body){const state=await this.read();if(!Number.isInteger(body.revision))throw Error('Missing editor revision.');
  if(body.defaults)state.defaults={...state.defaults,...checkSettings(body.defaults)};
  if(body.order){if(!Array.isArray(body.order)||body.order.length!==state.documents.length||new Set(body.order).size!==state.documents.length||body.order.some(id=>!state.documents.some(p=>p.id===id)))throw Error('Invalid document ordering.');state.documents=body.order.map(id=>state.documents.find(p=>p.id===id));}
  if(body.id){const record=state.documents.find(p=>p.id===body.id&&!p.deleted);if(!record)throw Error('Publication not found.');const patch=body.patch??{};
   if(patch.title!==undefined){if(typeof patch.title!=='string'||!patch.title.trim()||patch.title.length>200)throw Error('Title must contain 1–200 characters.');record.title=patch.title.trim();}
   if(patch.slug!==undefined){const published=await this.published();if((record.everPublished||published.publications.some(p=>p.id===record.id))&&patch.slug!==record.slug)throw Error('Published URLs are permanent. Duplicate a publication to use another URL.');checkSlug(patch.slug);if(state.documents.some(p=>p.id!==record.id&&p.slug===patch.slug))throw Error('That URL name is already in use.');record.slug=patch.slug;}
   if(patch.settings)record.settings=checkSettings(patch.settings);
  }return this.save(state,body.revision);
 }
 async replace(id,bytes,filename){const before=await this.read(),record=before.documents.find(p=>p.id===id&&!p.deleted);if(!record)throw Error('Publication not found.');
  // Validate the replacement through the same immutable upload path, then fold
  // that temporary draft into the existing permanent publication identity.
  const uploaded=await this.upload(bytes,filename);const state=await this.read(),target=state.documents.find(p=>p.id===id);Object.assign(target,{blob:uploaded.blob,filename:uploaded.filename,bytes:uploaded.bytes});state.documents=state.documents.filter(p=>p.id!==uploaded.id);await this.save(state,state.revision);return target;
 }
 async remove(body){if(body.confirm!==true)throw Error('Confirm deletion first.');const state=await this.read(),record=state.documents.find(p=>p.id===body.id&&!p.deleted);if(!record)throw Error('Publication not found.');if((await this.published()).publications.some(p=>p.id===record.id))throw Error('Unpublish this publication before deleting it.');record.deleted=true;return this.save(state,body.revision);}
}
