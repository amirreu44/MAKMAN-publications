import './style.css';
import {node,button,base,copy,type Catalog,type Publication} from './shared';
import {Viewer} from './viewer';
const app=document.querySelector<HTMLDivElement>('#app')!;
let viewer:Viewer|undefined;
async function start(){
 try{
  const draft=new URLSearchParams(location.search).get('draft');
  const response=await fetch(draft?'/api/preview/'+encodeURIComponent(draft):base+'catalog.json',{cache:'no-cache'});if(!response.ok)throw Error('Publication library unavailable.');
  const catalog:Catalog=await response.json();const slug=decodeURIComponent(location.pathname.slice(base.length).replace(/^\/+|\/+$/g,''));
  let current=draft?catalog.publications[0]:catalog.publications.find(p=>p.slug===slug)||(!slug?catalog.publications.find(p=>({...catalog.defaults,...p.settings}).listed):undefined);
  if(!current){app.append(node('main',{class:'empty'},node('h1',{},'MAKMAN© PUBLICATIONS'),node('p',{},slug?'This publication is not available.':'No publications are published yet.'),node('a',{href:base},'Open the library')));return;}
  const shell=node('div',{class:'shell'}),library=node('aside',{class:'library',hidden:true,'aria-label':'Publications'}),thumbnails=node('aside',{class:'thumbnails',hidden:true,'aria-label':'Page thumbnails'}),workspace=node('main',{class:'workspace'});
  const title=node('span',{class:'title'}),toggle=button('Open publications','☰',()=>{library.hidden=!library.hidden;toggle.setAttribute('aria-expanded',String(!library.hidden));toggle.setAttribute('aria-label',library.hidden?'Open publications':'Close publications');});toggle.setAttribute('aria-expanded','false');
  const thumbs=button('Toggle page thumbnails','▤',()=>{thumbnails.hidden=!thumbnails.hidden;if(!thumbnails.hidden)void viewer?.thumbnails(thumbnails);});
  shell.append(node('header',{},toggle,node('a',{class:'brand',href:base},'MAKMAN© PUBLICATIONS'),title,thumbs,button('Copy publication link','↗',()=>{void copy(new URL(current!.slug+'/',new URL(base,location.origin)).href);})));
  library.append(node('h2',{},'Publications'));workspace.append(library,thumbnails);shell.append(workspace);app.append(shell);
  const links=new Map<string,HTMLAnchorElement>();
  const choose=(publication:Publication,push=true)=>{current=publication;viewer?.destroy();thumbnails.replaceChildren();thumbnails.hidden=true;title.textContent=publication.title;document.title=publication.title+' · MAKMAN© PUBLICATIONS';
   for(const [id,link]of links)if(id===publication.id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
   if(!draft&&push)history.pushState({},'',base+publication.slug+'/');
   const settings={...catalog.defaults,...publication.settings},file=publication.file?.startsWith('/api/')?publication.file:base+publication.file;
   viewer=new Viewer({...publication,file},settings);workspace.append(viewer.root);void viewer.load();if(innerWidth<=700){library.hidden=true;toggle.setAttribute('aria-expanded','false');}};
  for(const publication of catalog.publications.filter(p=>({...catalog.defaults,...p.settings}).listed||p.id===current!.id)){const link=node('a',{href:base+publication.slug+'/',onclick:(event:Event)=>{event.preventDefault();choose(publication);}},publication.title);links.set(publication.id,link);library.append(link);}
  library.append(node('a',{class:'manage',href:base+'admin/'},'Manage PDFs ↗'));choose(current,false);
  window.addEventListener('popstate',()=>{const slug=location.pathname.slice(base.length).replace(/\/$/,'');const publication=catalog.publications.find(p=>p.slug===slug);if(publication)choose(publication,false);});
 }catch(error){app.append(node('main',{class:'empty',role:'alert'},node('h1',{},'The publication could not be loaded.'),node('p',{},(error as Error).message),node('a',{href:base},'Try the library again')));}
}
void start();
