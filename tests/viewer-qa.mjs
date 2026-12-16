import{chromium,webkit}from'@playwright/test';import assert from'node:assert/strict';import fs from'node:fs/promises';
const base='http://127.0.0.1:4181',storage='.local/test-session.json',results=[];
for(const [name,engine]of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch(),context=await browser.newContext({storageState:storage,viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 try{const state=await(await context.request.get(base+'/api/state')).json(),original=state.documents.find(p=>p.slug==='portfolio-2026');await page.goto(base+'/MAKMAN-publications/?draft='+original.id);await page.locator('.reader[data-page="1"]').waitFor();
  for(let n=2;n<=22;n++){await page.getByRole('button',{name:'Next page',exact:true}).click();await page.locator('.reader[data-page="'+n+'"]').waitFor();}
  assert.equal(await page.getByRole('button',{name:'Next page',exact:true}).isDisabled(),true);await page.keyboard.press('Home');await page.locator('.reader[data-page="1"]').waitFor();
  await page.locator('.paper-space').dispatchEvent('pointerdown',{pointerType:'touch',clientX:300,clientY:400});await page.locator('.paper-space').dispatchEvent('pointerup',{pointerType:'touch',clientX:100,clientY:405});await page.locator('.reader[data-page="2"]').waitFor();
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();await page.getByText('125%',{exact:true}).waitFor();await page.getByRole('combobox',{name:'Page fit',exact:true}).selectOption('width');await page.getByText('100%',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Open publications',exact:true}).click();assert.equal(await page.getByRole('complementary',{name:'Publications',exact:true}).isVisible(),true);await page.getByRole('button',{name:'Close publications',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);results.push({engine:name,pages:22,keyboard:true,swipe:true,fit:true,zoom:true,errors});
 }finally{await browser.close();}
}
const browser=await chromium.launch(),context=await browser.newContext({storageState:storage,reducedMotion:'reduce'}),page=await context.newPage();
try{let state=await(await context.request.get(base+'/api/state')).json();const original=state.documents.find(p=>p.slug==='portfolio-2026');const put=async settings=>{state=await(await context.request.get(base+'/api/state')).json();const response=await context.request.put(base+'/api/state',{headers:{Origin:base},data:{revision:state.revision,id:original.id,patch:{settings}}});assert.equal(response.status(),200);};
 await put({autoplay:true,interval:3,spread:true});await page.goto(base+'/MAKMAN-publications/?draft='+original.id);await page.locator('.reader[data-page="1"]').waitFor();await page.waitForTimeout(3500);assert.equal(await page.locator('.reader').getAttribute('data-page'),'1');assert.equal(await page.locator('.page-frame > canvas').count(),2);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.reload();await page.locator('.reader[data-page="2"]').waitFor({timeout:10000});await page.getByRole('button',{name:'Next page',exact:true}).click();await page.locator('.reader[data-page="3"]').waitFor();await page.waitForTimeout(3500);assert.equal(await page.locator('.reader').getAttribute('data-page'),'3');
 await put({});
 await page.route('**/api/blob/**',route=>route.fulfill({status:404,body:'Missing PDF'}));await page.goto(base+'/MAKMAN-publications/?draft='+original.id);await page.getByText('This PDF could not be opened.',{exact:true}).waitFor();
 results.push({reducedMotion:true,autoplay:true,manualPause:true,spreads:true,errorFallback:true});
}finally{await browser.close();}
await fs.writeFile('.local/viewer-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));console.log(results);
