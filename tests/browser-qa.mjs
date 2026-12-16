import {chromium,webkit}from'@playwright/test';import assert from'node:assert/strict';import fs from'node:fs/promises';
const root=process.cwd(),base='http://127.0.0.1:4181/MAKMAN-publications/',browser=await chromium.launch(),session=await fs.access('.local/test-session.json').then(()=>'.local/test-session.json').catch(()=>undefined),context=await browser.newContext({acceptDownloads:true,storageState:session}),page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 const link=(await fs.readFile('.local/admin-link.txt','utf8')).trim();await page.goto(session?base+'admin/':link);await page.getByRole('heading',{name:'Manage publications',exact:true}).waitFor();await page.getByRole('button',{name:'Preview Portfolio 2026',exact:true}).waitFor();await context.storageState({path:'.local/test-session.json'});
 let clean=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();for(const p of clean.documents.filter(p=>!p.deleted&&['portrait.pdf','square.pdf','mixed.pdf','Replacement.pdf'].includes(p.filename))){await context.request.post('http://127.0.0.1:4181/api/delete',{headers:{Origin:'http://127.0.0.1:4181'},data:{id:p.id,revision:clean.revision,confirm:true}});clean=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();}
 await page.reload();
 const initial=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();const original=initial.documents[0];
 // Real UI multi-upload with automatic naming and immutable server storage.
 await page.locator('#upload-file').setInputFiles(['portrait','square','mixed'].map(name=>root+'/.local/fixtures/'+name+'.pdf'));
 await page.getByRole('button',{name:'Preview mixed',exact:true}).waitFor();
 let state=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();assert.equal(state.documents.filter(p=>!p.deleted).length,initial.documents.filter(p=>!p.deleted).length+3);assert.equal(state.published.publications.length,initial.published.publications.length);
 const reader=await context.newPage();reader.on('pageerror',e=>errors.push(e.message));
 const results=[];
 for(const [width,height]of [[1920,1080],[1366,768],[768,1024],[390,844]]){
  await reader.setViewportSize({width,height});await reader.goto(base+'?draft='+original.id);await reader.locator('.reader[data-page="1"]').waitFor();await reader.getByRole('button',{name:'Next page',exact:true}).click();await reader.locator('.reader[data-page="2"]').waitFor();assert.equal(await reader.locator('.count').first().innerText(),'/ 22');
  assert.equal(await reader.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await reader.screenshot({path:'.local/portfolio-'+width+'.png'});results.push({width,height,original:true,navigation:true});
 }
 for(const animation of ['fade','slide','flip','none']){
  state=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();const response=await context.request.put('http://127.0.0.1:4181/api/state',{headers:{Origin:'http://127.0.0.1:4181'},data:{revision:state.revision,id:original.id,patch:{settings:{animation}}}});assert.equal(response.status(),200);
  await reader.goto(base+'?draft='+original.id);await reader.locator('.reader[data-page="1"]').waitFor();await reader.getByRole('button',{name:'Next page',exact:true}).click();await reader.locator('.reader[data-page="2"]').waitFor();assert.equal(await reader.locator('.reader').getAttribute('data-animation'),animation);await reader.screenshot({path:'.local/animation-'+animation+'.png'});
 }
 await reader.goto(base+'?draft='+original.id);await reader.locator('.reader[data-page="1"]').waitFor();await reader.getByRole('button',{name:'Open publications',exact:true}).click();await reader.getByRole('link',{name:'mixed',exact:true}).click();await reader.locator('.reader[data-page="1"]').waitFor();assert.equal(await reader.locator('.count').first().innerText(),'/ 6');
 // Different page proportions, direct selection, fit/zoom, thumbnails and fullscreen.
 for(const document of state.documents.filter(p=>p.id!==original.id&&!p.deleted)){
  console.log('Checking fixture:',document.title);await reader.goto(base+'?draft='+document.id);await reader.locator('.reader[data-page="1"]').waitFor();await reader.getByLabel('Page number',{exact:true}).fill('2');await reader.setViewportSize({width:391,height:844});await reader.waitForTimeout(250);assert.equal(await reader.getByLabel('Page number',{exact:true}).inputValue(),'2','Resize must preserve a page number being typed');await reader.getByLabel('Page number',{exact:true}).press('Enter');await reader.locator('.reader[data-page="2"]').waitFor();
  await reader.getByRole('button',{name:'Zoom in',exact:true}).click();await reader.getByRole('button',{name:'Toggle page thumbnails',exact:true}).click();await reader.locator('.thumbnails canvas').first().waitFor();
  await reader.getByRole('button',{name:'Fullscreen',exact:true}).click();await reader.waitForFunction(()=>!!document.fullscreenElement);await reader.getByRole('button',{name:'Fullscreen',exact:true}).click();await reader.waitForFunction(()=>!document.fullscreenElement);
 }
 // Preview the mixed-size continuous reading mode.
 state=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();const mixed=state.documents.find(p=>p.title==='mixed'&&!p.deleted);await context.request.put('http://127.0.0.1:4181/api/state',{headers:{Origin:'http://127.0.0.1:4181'},data:{revision:state.revision,id:mixed.id,patch:{settings:{mode:'scroll'}}}});
 await reader.goto(base+'?draft='+mixed.id);await reader.locator('.scroll-page canvas').first().waitFor();assert.equal(await reader.locator('.scroll-page').count(),6);await reader.waitForFunction(()=>{const el=document.querySelector('.scroll-page:nth-child(2)');return el?.querySelector('canvas')&&el.getBoundingClientRect().height>300;});await reader.waitForTimeout(200);const height=await reader.locator('.scroll-page').nth(1).evaluate(el=>el.getBoundingClientRect().height);await reader.locator('.paper-space').evaluate(el=>{el.scrollTop=el.scrollHeight;});await reader.locator('.scroll-page').last().locator('canvas').waitFor();await reader.locator('.paper-space').evaluate(el=>{el.scrollTop=el.scrollHeight;});await reader.waitForFunction(()=>!document.querySelector('.scroll-page:nth-child(2) canvas'));assert.equal(await reader.locator('.scroll-page').nth(1).evaluate(el=>el.getBoundingClientRect().height),height,'Virtualized mixed-size pages must preserve their measured height');
 // A replacement must keep the same URL and preserve the first blob.
 state=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();const portrait=state.documents.find(p=>p.title==='portrait'&&!p.deleted);const oldBlob=portrait.blob;
 const replacement=await context.request.post('http://127.0.0.1:4181/api/replace/'+portrait.id+'?name=Replacement.pdf',{headers:{Origin:'http://127.0.0.1:4181','Content-Type':'application/pdf'},data:await fs.readFile('.local/fixtures/square.pdf')});assert.equal(replacement.status(),200);const changed=await replacement.json();assert.equal(changed.slug,portrait.slug);assert.notEqual(changed.blob,oldBlob);await fs.access('.local/blobs/'+oldBlob);
 // Restore the actual initial publication to the refined default before release.
 state=await(await context.request.get('http://127.0.0.1:4181/api/state')).json();await context.request.put('http://127.0.0.1:4181/api/state',{headers:{Origin:'http://127.0.0.1:4181'},data:{revision:state.revision,id:original.id,patch:{settings:{}}}});
 assert.deepEqual(errors,[]);await fs.writeFile('.local/browser-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),viewports:results,styles:4,fixtures:3,replacement:true,fullscreen:true,thumbnails:true,scroll:true,errors},null,2));
 // Persist authenticated state only locally for follow-up restart/deploy checks.
 await context.storageState({path:'.local/test-session.json'});console.log('Browser checks passed:',results.length,'viewports, 4 styles, 3 fixture shapes.');
}finally{await browser.close();}
