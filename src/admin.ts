import './style.css';
import {base,node,button,copy,status,type Publication,type Settings,type Catalog} from './shared';
type State={revision:number;defaults:Settings;documents:Publication[];published:Catalog;status:{state:string;message:string;deployment?:string};config:{url:string}};
const app=document.querySelector<HTMLDivElement>('#app')!;let state:State;let chosen=new Set<string>();let busy=false;let dragged='';
async function api(route:string,method='GET',body?:unknown){const response=await fetch('/api/'+route,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Error(data.error??'The request failed.');return data;}
function field(label:string,input:HTMLElement){return node('label',{class:'field'},node('span',{},label),input);}
function option(value:string,label:string){return node('option',{value},label);}
function select(items:[string,string][],value:string){const input=node('select',{},...items.map(([v,label])=>option(v,label)));input.value=value;return input;}
function locked(message:string){app.replaceChildren(node('main',{class:'lock'},node('h1',{},'Manage publications'),node('p',{},message),node('p',{},'Administration runs on your computer. Open the private sign-in link supplied by the local manager. Public visitors can only read published documents.'),node('a',{href:base},'Back to publications ↗')));}
async function load(){state=await api('state');render();}
function error(error:unknown){status((error as Error).message,true);}
async function save(body:Record<string,unknown>){await api('state','PUT',{...body,revision:state.revision});await load();}
const animationItems:[string,string][]=[['fade','Fade'],['slide','Slide'],['flip','Page Flip'],['none','None']];
function settingsForm(initial:Partial<Settings>,inherit:boolean){
 const grid=node('div',{class:'form-grid'}),inputs=new Map<keyof Settings,HTMLInputElement|HTMLSelectElement>();
 const add=(key:keyof Settings,label:string,input:HTMLInputElement|HTMLSelectElement)=>{inputs.set(key,input);grid.append(field(label,input));};
 add('animation','Animation',select(inherit?[['','Use default'],...animationItems]:animationItems,String(initial.animation??(inherit?'':state.defaults.animation))));
 add('speed','Animation speed (ms)',node('input',{type:'number',min:0,max:2000,value:initial.speed??(inherit?'':state.defaults.speed),placeholder:inherit?'Default: '+state.defaults.speed:''}));
 add('background','Background color',node('input',{type:'text',pattern:'#[a-fA-F0-9]{6}',placeholder:inherit?'Default: '+state.defaults.background:'#dfded8',value:initial.background??''}));
 const download=node('input',{type:'checkbox',checked:initial.download??state.defaults.download});add('download','Allow original PDF download',download);
 const advanced=node('details',{},node('summary',{},'Advanced appearance')),more=node('div',{class:'form-grid'});
 const old=grid.append.bind(grid);const addAdvanced=(key:keyof Settings,label:string,input:HTMLInputElement|HTMLSelectElement)=>{inputs.set(key,input);more.append(field(label,input));};void old;
 addAdvanced('listed','Show in public library',node('input',{type:'checkbox',checked:initial.listed??state.defaults.listed}));
 addAdvanced('navigation','Control color',node('input',{type:'text',value:initial.navigation??'',placeholder:'Default: '+state.defaults.navigation,pattern:'#[a-fA-F0-9]{6}'}));
 addAdvanced('mode','Reading mode',select(inherit?[['','Use default'],['paged','Animated pages'],['scroll','Continuous reading']]:[['paged','Animated pages'],['scroll','Continuous reading']],initial.mode??(inherit?'':state.defaults.mode)));
 addAdvanced('spread','Two pages on wide screens',node('input',{type:'checkbox',checked:initial.spread??state.defaults.spread}));
 addAdvanced('autoplay','Automatic page transitions',node('input',{type:'checkbox',checked:initial.autoplay??state.defaults.autoplay}));
 addAdvanced('interval','Automatic interval (seconds)',node('input',{type:'number',min:3,max:120,value:initial.interval??(inherit?'':state.defaults.interval),placeholder:'Default: '+state.defaults.interval}));
 advanced.append(more,node('p',{class:'small-note'},'Unlisted publications are public through their link. Hiding the download button does not make a PDF private.'));
 const read=()=>{const value:Partial<Settings>={};for(const [key,input]of inputs){const v=input instanceof HTMLInputElement&&input.type==='checkbox'?input.checked:input.value.trim();if(v===''||inherit&&typeof v==='boolean'&&v===state.defaults[key])continue;Object.assign(value,{[key]:['speed','interval'].includes(key)?Number(v):v});}return value;};
 return{grid,advanced,read};
}
function edit(publication:Publication){
 const dialog=node('dialog',{class:'modal'}),form=node('form',{}),title=node('input',{value:publication.title,required:true,maxLength:200}),slug=node('input',{value:publication.slug,required:true,pattern:'[a-z0-9]+(-[a-z0-9]+)*',maxLength:80});
 const published=publication.everPublished||state.published.publications.some(p=>p.id===publication.id);slug.readOnly=!!published;
 const settings=settingsForm(publication.settings,true),message=node('p',{class:'small-note'});
 form.append(node('h2',{},'Publication settings'),node('div',{class:'form-grid'},field('Title',title),field('Permanent URL name',slug)),settings.grid,settings.advanced,message);
 form.append(node('div',{class:'actions'},button('Cancel','Cancel',()=>dialog.close()),node('button',{type:'submit',class:'primary'},'Save draft')));
 form.onsubmit=event=>{event.preventDefault();void(async()=>{try{await save({id:publication.id,patch:{title:title.value,slug:slug.value,settings:settings.read()}});dialog.close();status('Settings saved as a local draft. Publish to update the public link.');}catch(e){message.textContent=(e as Error).message;message.className='error';}})();};dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
}
async function publish(ids:string[],action='publish'){
 if(!ids.length){status('Select at least one publication.',true);return;}
 if(action==='unpublish'&&!confirm('Remove this publication from the current public website? Previously shared or cached copies cannot be recalled.'))return;
 try{await api('publish','POST',{revision:state.revision,ids,action});busy=true;render();status('Preparing publications…');poll();}catch(e){error(e);}
}
let pollTimer=0;
function poll(){clearTimeout(pollTimer);pollTimer=window.setTimeout(()=>{void(async()=>{try{const value=await api('status');status(value.message,value.state==='error');if(['building','deploying'].includes(value.state))poll();else{busy=false;await load();status(value.message,value.state==='error');}}catch(e){busy=false;error(e);}})();},2000);}
async function reorder(id:string,target:string){const order=state.documents.map(p=>p.id),from=order.indexOf(id),to=order.indexOf(target);if(from<0||to<0||from===to)return;order.splice(from,1);order.splice(to,0,id);await save({order});status('Order saved. Publish the library to update its public order.');}
function upload(files:FileList|File[]|null,replace?:string){
 if(!files?.length)return;void(async()=>{const progress=document.querySelector<HTMLElement>('#progress')!;for(const file of Array.from(files)){
  const line=node('div',{},node('span',{},file.name)),bar=node('progress',{max:100,value:0});line.append(bar);progress.append(line);
  try{if(!/\.pdf$/i.test(file.name)||file.size>95*1024*1024)throw Error('Choose a PDF up to 95 MiB. Originals are never compressed.');
   await new Promise<void>((resolve,reject)=>{const request=new XMLHttpRequest();request.open('POST','/api/'+(replace?'replace/'+replace:'upload')+'?name='+encodeURIComponent(file.name));request.setRequestHeader('Content-Type','application/pdf');request.upload.onprogress=event=>{if(event.lengthComputable)bar.value=event.loaded/event.total*100;};request.onerror=()=>reject(Error('Upload connection failed. Try again.'));request.onload=()=>{try{const data=JSON.parse(request.responseText);if(request.status>=400)reject(Error(data.error));else resolve();}catch{reject(Error('Unexpected upload response.'));}};request.send(file);});
   line.firstChild!.textContent=file.name+' · Saved as draft'+(file.size>25*1024*1024?' · Above Cloudflare’s 25 MiB asset limit':'');bar.value=100;
  }catch(e){line.textContent=file.name+' · '+(e as Error).message;line.classList.add('error');}
 }await load();status('Upload finished. Review your drafts before publishing.');})();
}
function render(){
 const main=node('main',{class:'admin'}),heading=node('header',{},node('h1',{},'Manage publications'),node('a',{href:base,style:'margin-left:auto;font-size:12px'},'View library ↗'));
 // Style is applied separately to avoid putting any user-controlled HTML in the DOM.
 const intro=node('p',{class:'intro'},'Upload PDFs, choose a presentation, publish and share. Drafts stay on this computer.');
 const input=node('input',{id:'upload-file',type:'file',accept:'application/pdf,.pdf',multiple:true});input.onchange=()=>upload(input.files);
 const drop=node('div',{class:'dropzone',role:'button',tabIndex:0,'aria-label':'Upload PDF files'},node('strong',{},'Drop your PDFs here'),node('span',{},'or choose files · original quality preserved'));
 drop.onclick=()=>{if(!busy)input.click();};drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click();}};drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(!busy)upload(e.dataTransfer?.files??null);};
 const oldProgress=document.querySelector('#progress');const progress=oldProgress??node('div',{id:'progress',class:'upload-progress'});
 const list=node('section',{class:'list','aria-label':'Your publications'});
 for(const p of state.documents.filter(p=>!p.deleted)){
  const published=state.published.publications.find(item=>item.id===p.id),row=node('article',{class:'publication-row',draggable:!busy}),check=node('input',{type:'checkbox',checked:chosen.has(p.id),'aria-label':'Select '+p.title});check.onchange=()=>{if(check.checked)chosen.add(p.id);else chosen.delete(p.id);};
  row.ondragstart=()=>{dragged=p.id;row.classList.add('dragging');};row.ondragend=()=>row.classList.remove('dragging');row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();void reorder(dragged,p.id).catch(error);};
  const name=node('div',{class:'name'},node('strong',{},p.title),node('small',{},(p.bytes/1024/1024).toFixed(1)+' MiB · /'+p.slug+' · '+(published?'Published':'Local draft')));
  const replace=node('input',{type:'file',accept:'.pdf,application/pdf',hidden:true});replace.onchange=()=>upload(replace.files,p.id);
  const up=button('Move '+p.title+' up','↑',()=>{const documents=state.documents.filter(p=>!p.deleted),i=documents.findIndex(item=>item.id===p.id);if(i>0)void reorder(p.id,documents[i-1].id).catch(error);});
  row.append(check,up,name,button('Preview '+p.title,'Preview',()=>window.open(base+'?draft='+p.id,'_blank','noopener')),button('Edit '+p.title,'Edit',()=>edit(p)),button('Replace '+p.title,'Replace',()=>replace.click()),replace,button('Publish '+p.title,'Publish',()=>{void publish([p.id]);}));
  if(published)row.append(button('Copy link for '+p.title,'Copy link',()=>{void copy(new URL(p.slug+'/',state.config.url).href);status('Publication link copied.');}),button('Unpublish '+p.title,'Unpublish',()=>{void publish([p.id],'unpublish');}));
  row.append(button('Delete '+p.title,'Delete',()=>{if(!confirm('Delete “'+p.title+'” from this local library? A recovery snapshot is retained.'))return;void api('delete','POST',{id:p.id,revision:state.revision,confirm:true}).then(load).catch(error);}));
  for(const button of row.querySelectorAll('button,input'))(button as HTMLButtonElement).disabled=busy;list.append(row);
 }
 const defaults=node('details',{},node('summary',{},'Default presentation')),form=settingsForm(state.defaults,false);defaults.append(form.grid,form.advanced,button('Save default settings','Save defaults',()=>{void save({defaults:form.read()}).then(()=>status('Defaults saved. Publish to apply them to the live library.')).catch(error);}));
 const publishSelected=button('Publish selected documents','Publish selected',()=>{void publish([...chosen]);});publishSelected.className='primary';publishSelected.disabled=busy;
 const publishAll=button('Publish all documents','Publish all',()=>{void publish(state.documents.filter(p=>!p.deleted).map(p=>p.id));});publishAll.className='primary';publishAll.disabled=busy;
 const message=node('p',{id:'status',role:'status'},state.status.message);if(state.status.state==='error')message.classList.add('error');
 main.append(heading,intro,input,drop,progress,list,defaults,node('div',{class:'admin-actions'},publishSelected,publishAll),message,node('p',{class:'small-note'},'Published and unlisted PDFs are public. Local drafts are excluded from deployment. Originals are never resized or compressed. Deleting or unpublishing cannot recall copies already shared online.'));
 if(state.status.deployment)main.append(node('a',{href:state.status.deployment,target:'_blank',class:'small-note'},'Verified deployment ↗'));
 app.replaceChildren(main);
}
async function start(){if(!['localhost','127.0.0.1'].includes(location.hostname)){locked('Start the local manager on your computer to upload and publish PDFs.');return;}try{const token=new URLSearchParams(location.hash.slice(1)).get('unlock');if(token){history.replaceState(null,'',location.pathname);await api('session','POST',{token});}await load();if(['building','deploying'].includes(state.status.state)){busy=true;render();poll();}}catch(e){locked((e as Error).message);}}
void start();
