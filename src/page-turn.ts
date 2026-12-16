import {node} from './shared';

type Surface={width:number;height:number};
export type PageTurn={element:HTMLDivElement;finished:Promise<void>;destroy:()=>void};

function dimensions(canvases:HTMLCanvasElement[]):Surface{
 const sizes=canvases.map(canvas=>({width:parseFloat(canvas.style.width)||canvas.width,height:parseFloat(canvas.style.height)||canvas.height}));
 return{width:sizes.reduce((sum,size)=>sum+size.width,0)+Math.max(0,sizes.length-1)*2,height:Math.max(...sizes.map(size=>size.height))};
}

function snapshot(canvases:HTMLCanvasElement[],size:Surface,scale:number,background:string){
 const result=node('canvas');result.width=Math.max(2,Math.ceil(size.width*scale));result.height=Math.max(1,Math.ceil(size.height*scale));
 const context=result.getContext('2d')!;context.scale(scale,scale);context.fillStyle=background;context.fillRect(0,0,size.width,size.height);
 let x=(size.width-dimensions(canvases).width)/2;
 for(const canvas of canvases){const width=parseFloat(canvas.style.width)||canvas.width,height=parseFloat(canvas.style.height)||canvas.height;context.drawImage(canvas,x,(size.height-height)/2,width,height);x+=width+2;}
 return result;
}

function half(source:HTMLCanvasElement,right:boolean,size:Surface){
 const canvas=node('canvas');canvas.width=Math.ceil(source.width/2);canvas.height=source.height;
 const start=right?source.width/2:0;canvas.getContext('2d')!.drawImage(source,start,0,source.width/2,source.height,0,0,canvas.width,canvas.height);
 canvas.style.width=size.width/2+'px';canvas.style.height=size.height+'px';return canvas;
}

/** Turn the old right leaf over the new left leaf, or reverse it when going back.
 * PDF canvases remain unmodified. Bounded temporary snapshots are freed on finish. */
export function createPageTurn(old:HTMLCanvasElement[],incoming:HTMLCanvasElement[],direction:1|-1,duration:number,background:string):PageTurn{
 const previousSize=dimensions(old),nextSize=dimensions(incoming),size={width:Math.max(previousSize.width,nextSize.width),height:Math.max(previousSize.height,nextSize.height)};
 const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(4_000_000/(size.width*size.height)));
 const previous=snapshot(old,size,scale,background),next=snapshot(incoming,size,scale,background),forward=direction===1;
 const fixed=half(previous,!forward,size),frontCanvas=half(previous,forward,size),backCanvas=half(next,!forward,size);
 previous.width=previous.height=next.width=next.height=0;
 const element=node('div',{class:'page-turn','aria-hidden':'true'}),stationary=node('div',{class:'turn-stationary'},fixed);
 element.dataset.direction=forward?'next':'previous';element.style.width=size.width+'px';element.style.height=size.height+'px';element.style.perspective=Math.max(1000,size.width*2)+'px';
 stationary.style.left=forward?'0':'50%';
 const front=node('div',{class:'turn-face turn-front'},frontCanvas),back=node('div',{class:'turn-face turn-back'},backCanvas);
 const sheet=node('div',{class:'turn-sheet'},front,back),shade=node('div',{class:'turn-shade'});
 sheet.style.left=forward?'50%':'0';sheet.style.transformOrigin=forward?'left center':'right center';
 front.append(node('div',{class:'turn-face-shade'}));back.append(node('div',{class:'turn-face-shade'}));sheet.append(shade);element.append(stationary,sheet);
 const animation=sheet.animate([{transform:'rotateY(0deg)'},{transform:`rotateY(${forward?-180:180}deg)`}],{duration,easing:'cubic-bezier(.35,.05,.25,1)',fill:'forwards'});
 const shadows=[...element.querySelectorAll<HTMLElement>('.turn-face-shade,.turn-shade')].map(item=>item.animate([{opacity:0},{opacity:.32,offset:.5},{opacity:0}],{duration,easing:'linear',fill:'forwards'}));
 let disposed=false;
 const destroy=()=>{if(disposed)return;disposed=true;animation.cancel();for(const shadow of shadows)shadow.cancel();for(const canvas of [fixed,frontCanvas,backCanvas]){canvas.width=0;canvas.height=0;}element.remove();};
 const finished=animation.finished.then(()=>{destroy();},()=>{destroy();});return{element,finished,destroy};
}
