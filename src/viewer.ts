import type {PDFDocumentProxy,RenderTask} from 'pdfjs-dist';
import {base,node,button,type Publication,type Settings} from './shared';
import {createPageTurn,type PageTurn} from './page-turn';

export class Viewer{
 root=node('section',{class:'reader','aria-label':'PDF viewer'}); space=node('div',{class:'paper-space'}); frame=node('div',{class:'page-frame'}); message=node('div',{class:'reading-status',role:'status'});
 controls=node('nav',{class:'viewer-controls','aria-label':'Document controls'});pageInput=node('input',{type:'number',min:1,value:'1','aria-label':'Page number'});count=node('span',{class:'count'},'/ —');
 previous=button('Previous page','←',()=>this.go(this.page-1));next=button('Next page','→',()=>this.go(this.page+1));zoomLabel=node('span',{class:'count'},'100%');
 pdf?:PDFDocumentProxy;page=1;zoom=1;fit='page';generation=0;disposed=false;tasks=new Set<RenderTask>();listeners:(()=>void)[]=[];observer?:ResizeObserver;intersection?:IntersectionObserver;thumbObserver?:IntersectionObserver;timer?:number;paused=false;rendering=false;thumbHost?:HTMLElement;
 settings:Settings;publication:Publication;outgoing?:HTMLElement;turn?:PageTurn;displayedPage=0;pageSizes=new Map<number,{width:number;height:number}>();
 constructor(publication:Publication,settings:Settings){
  this.publication=publication;this.settings=settings;this.root.style.setProperty('--paper-space',settings.background);this.root.style.setProperty('--controls',settings.navigation);
  this.space.append(this.frame,this.message);this.root.append(this.space,this.controls);
  const fit=node('select',{'aria-label':'Page fit'},node('option',{value:'page'},'Fit page'),node('option',{value:'width'},'Fit width'));
  fit.onchange=()=>{this.fit=fit.value;this.zoom=1;void this.render();};this.pageInput.onchange=()=>this.go(Number(this.pageInput.value));
  this.pageInput.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();this.go(Number(this.pageInput.value));this.pageInput.blur();}};
  this.controls.append(this.previous,this.pageInput,this.count,this.next,node('span',{class:'divider'}),button('Zoom out','−',()=>this.setZoom(this.zoom/1.25)),this.zoomLabel,button('Zoom in','+',()=>this.setZoom(this.zoom*1.25)),fit);
  const full=button('Fullscreen','⛶',()=>{void(document.fullscreenElement?document.exitFullscreen():this.root.requestFullscreen()).catch(()=>{this.message.textContent='Fullscreen is unavailable in this browser.';});});
  this.controls.append(full);
  if(settings.download)this.controls.append(node('a',{href:publication.file,download:publication.filename,'aria-label':'Download original PDF',title:'Download original PDF',class:'download'},'↓'));
  this.previous.disabled=true;this.next.disabled=true;this.message.textContent='Loading publication…';
  const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement).matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowRight'){e.preventDefault();this.go(this.page+1);}if(e.key==='ArrowLeft'){e.preventDefault();this.go(this.page-1);}if(e.key==='Home'){e.preventDefault();this.go(1);}if(e.key==='End'){e.preventDefault();this.go(this.pdf?.numPages??1);}};
  document.addEventListener('keydown',key);this.listeners.push(()=>document.removeEventListener('keydown',key));
  let touch:{x:number;y:number}|undefined;
  this.space.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&this.zoom<=1&&settings.mode==='paged')touch={x:e.clientX,y:e.clientY};});
  this.space.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch.x,dy=e.clientY-touch.y;touch=undefined;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.4)this.go(this.page+(dx<0?1:-1));});this.space.addEventListener('pointercancel',()=>{touch=undefined;});
  let lastSize:{width:number;height:number}|undefined;this.observer=new ResizeObserver(()=>{const size={width:this.space.clientWidth,height:this.space.clientHeight};if(!lastSize){lastSize=size;return;}if(size.width===lastSize.width&&size.height===lastSize.height)return;lastSize=size;clearTimeout(resize);resize=window.setTimeout(()=>{if(this.pdf)void this.render();},100);});let resize=0;this.observer.observe(this.space);this.listeners.push(()=>clearTimeout(resize));
 }
 async load(){
  try{const engine=await import('pdfjs-dist');if(this.disposed)return;const assets=base+'pdfjs/';engine.GlobalWorkerOptions.workerSrc=assets+'pdf.worker.min.mjs';
   const task=engine.getDocument({url:this.publication.file!,cMapUrl:assets+'cmaps/',cMapPacked:true,standardFontDataUrl:assets+'standard_fonts/',wasmUrl:assets+'wasm/',iccUrl:assets+'iccs/',enableXfa:false});this.listeners.push(()=>{void task.destroy().catch(()=>{});});
   const pdf=await task.promise;if(this.disposed){await task.destroy();return;}this.pdf=pdf;this.count.textContent='/ '+pdf.numPages;this.pageInput.max=String(pdf.numPages);await this.render();
   if(this.settings.autoplay&&!matchMedia('(prefers-reduced-motion: reduce)').matches)this.timer=window.setInterval(()=>{if(!this.paused&&!document.hidden&&!this.rendering&&this.page<pdf.numPages)this.go(this.page+1,false);},this.settings.interval*1000);
  }catch(error){if(this.disposed)return;this.message.classList.add('error');this.message.replaceChildren(node('div',{},node('p',{},'This PDF could not be opened.'),this.settings.download?node('a',{href:this.publication.file},'Open the original PDF'):undefined));console.error(error);}
 }
 go(value:number,manual=true){if(!this.pdf||!Number.isFinite(value))return;if(manual)this.paused=true;this.page=Math.max(1,Math.min(this.pdf.numPages,Math.round(value)));this.pageInput.value=String(this.page);if(this.settings.mode==='scroll'){this.frame.querySelector(`[data-page="${this.page}"]`)?.scrollIntoView({block:'start'});this.updateControls();}else void this.render();}
 setZoom(value:number){this.paused=true;this.zoom=Math.min(4,Math.max(.5,value));void this.render();}
 updateControls(){this.previous.disabled=!this.pdf||this.page<=1;this.next.disabled=!this.pdf||this.page>=this.pdf.numPages;if(document.activeElement!==this.pageInput)this.pageInput.value=String(this.page);this.zoomLabel.textContent=Math.round(this.zoom*100)+'%';this.root.dataset.page=String(this.page);}
 async canvas(pageNumber:number,width:number,height:number,fit=this.fit){
  const pdfPage=await this.pdf!.getPage(pageNumber),natural=pdfPage.getViewport({scale:1});this.pageSizes.set(pageNumber,{width:natural.width,height:natural.height});
  const cssScale=Math.max(.05,(fit==='width'?width/natural.width:Math.min(width/natural.width,height/natural.height))*this.zoom);
  const outputScale=Math.min(cssScale*(devicePixelRatio||1),Math.sqrt(12_000_000/(natural.width*natural.height)));
  const viewport=pdfPage.getViewport({scale:outputScale}),canvas=node('canvas',{'aria-label':`Page ${pageNumber}`,role:'img'});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.style.width=natural.width*cssScale+'px';canvas.style.height=natural.height*cssScale+'px';
  const task=pdfPage.render({canvas,viewport});this.tasks.add(task);try{await task.promise;}finally{this.tasks.delete(task);}return canvas;
 }
 async render(){
  if(!this.pdf||this.disposed)return;if(this.settings.mode==='scroll'){await this.renderScroll();return;}
  const generation=++this.generation;this.rendering=true;for(const task of this.tasks)task.cancel();
  const spread=this.settings.spread&&this.space.clientWidth>=900&&this.page<this.pdf.numPages,amount=spread?2:1;
  const padding=this.space.clientWidth<=700?24:56,width=Math.max(120,(this.space.clientWidth-padding)/amount),height=Math.max(100,this.space.clientHeight-padding);
  try{const canvases=[];for(let i=0;i<amount;i++)canvases.push(await this.canvas(this.page+i,width,height));if(generation!==this.generation||this.disposed){canvases.forEach(c=>{c.width=0;c.height=0;});return;}
   this.clearOutgoing();const old=Array.from(this.frame.querySelectorAll('canvas')),changed=this.displayedPage!==0&&this.displayedPage!==this.page,direction=this.page>this.displayedPage?1:-1;this.frame.className='page-frame';this.frame.replaceChildren(...canvases);this.message.textContent='';this.updateControls();
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches||!changed?0:this.settings.speed;
   if(duration&&this.settings.animation==='flip'&&old.length){this.turn=createPageTurn(old,canvases,direction,duration,this.settings.background);this.frame.append(this.turn.element);for(const canvas of old){canvas.width=0;canvas.height=0;}}
   else{
    if(duration&&this.settings.animation!=='none')for(const canvas of canvases){const keyframes=this.settings.animation==='slide'?[{opacity:0,transform:`translateX(${direction*24}px)`},{opacity:1,transform:'translateX(0)'}]:[{opacity:0},{opacity:1}];canvas.animate(keyframes,{duration,easing:'cubic-bezier(.2,.6,.3,1)'});}
    if(duration&&this.settings.animation!=='none'&&old.length){const outgoing=node('div',{class:'transition-out'},...old);this.outgoing=outgoing;this.frame.append(outgoing);outgoing.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-out'}).onfinish=()=>{for(const canvas of old){canvas.width=0;canvas.height=0;}outgoing.remove();if(this.outgoing===outgoing)this.outgoing=undefined;};}else for(const canvas of old){canvas.width=0;canvas.height=0;}
   }this.displayedPage=this.page;this.root.dataset.animation=this.settings.animation;
   this.space.scrollTo({left:0,top:0});
  }catch(error){if((error as Error).name!=='RenderingCancelledException'&&generation===this.generation)this.message.textContent='Could not render this page. Try another page or the original PDF.';}
  finally{if(generation===this.generation)this.rendering=false;}
 }
 async renderScroll(){
  if(!this.pdf)return;const generation=++this.generation;this.intersection?.disconnect();for(const task of this.tasks)task.cancel();this.frame.replaceChildren();this.frame.className='scroll-stack';
  const first=await this.pdf.getPage(1);if(generation!==this.generation)return;const ratio=first.getViewport({scale:1});const width=Math.max(100,this.space.clientWidth-48);const active=new Set<number>();
  this.intersection=new IntersectionObserver(entries=>{for(const entry of entries){const target=entry.target as HTMLElement,n=Number(target.dataset.page);if(entry.isIntersecting){if(active.has(n))continue;active.add(n);void this.canvas(n,width,Infinity,'width').then(canvas=>{if(generation===this.generation&&active.has(n)&&!this.disposed){target.dataset.renderedHeight=canvas.style.height;target.style.height=canvas.style.height;target.replaceChildren(canvas);}else{canvas.width=0;canvas.height=0;}}).catch(()=>{});}else{active.delete(n);for(const c of target.querySelectorAll('canvas')){c.width=0;c.height=0;}target.replaceChildren();target.style.height=target.dataset.renderedHeight??Math.round(width*ratio.height/ratio.width*this.zoom)+'px';}}},{root:this.space,rootMargin:'600px'});
  for(let n=1;n<=this.pdf.numPages;n++){const item=node('section',{class:'scroll-page','aria-label':`Page ${n}`}),size=this.pageSizes.get(n)??ratio;item.dataset.page=String(n);item.style.width=width*this.zoom+'px';item.style.height=Math.round(width*size.height/size.width*this.zoom)+'px';item.dataset.renderedHeight=item.style.height;this.frame.append(item);this.intersection.observe(item);}
  this.message.textContent='';this.updateControls();
 }
 async thumbnails(host:HTMLElement){
  if(!this.pdf)return;this.thumbObserver?.disconnect();host.replaceChildren();this.thumbHost=host;
  this.thumbObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){this.thumbObserver!.unobserve(entry.target);const target=entry.target as HTMLElement,n=Number(target.dataset.page);void(async()=>{try{const page=await this.pdf!.getPage(n),v=page.getViewport({scale:1}),canvas=node('canvas');const viewport=page.getViewport({scale:90/v.width});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const task=page.render({canvas,viewport});this.tasks.add(task);try{await task.promise;}finally{this.tasks.delete(task);}if(!this.disposed&&host.isConnected)target.prepend(canvas);}catch{/* Thumbnail failure does not interrupt reading. */}})();}},{root:host,rootMargin:'60px'});
  for(let n=1;n<=this.pdf.numPages;n++){const item=button(`Go to page ${n}`,String(n),()=>this.go(n));item.dataset.page=String(n);host.append(item);this.thumbObserver.observe(item);}
 }
 clearOutgoing(){this.turn?.destroy();this.turn=undefined;if(this.outgoing){for(const canvas of this.outgoing.querySelectorAll('canvas')){canvas.width=0;canvas.height=0;}this.outgoing.remove();this.outgoing=undefined;}}
 destroy(){this.disposed=true;this.generation++;this.clearOutgoing();this.observer?.disconnect();this.intersection?.disconnect();this.thumbObserver?.disconnect();clearInterval(this.timer);for(const task of this.tasks)task.cancel();for(const cleanup of this.listeners)cleanup();for(const canvas of this.root.querySelectorAll('canvas')){canvas.width=0;canvas.height=0;}this.root.remove();}
}
