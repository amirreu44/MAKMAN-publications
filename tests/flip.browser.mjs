import{chromium,webkit}from'@playwright/test';
import assert from'node:assert/strict';
import fs from'node:fs/promises';

const base=process.env.FLIP_TEST_URL??'http://127.0.0.1:4181/MAKMAN-publications/';
const results=[];
for(const[name,engine]of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch();
 try{
  const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'no-preference'}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const response=await context.request.get(base+'catalog.json'),catalog=await response.json();
  // Override only the browser's test response. Never change the owner's drafts.
  for(const document of catalog.publications)document.settings={...document.settings,animation:'flip',speed:1600,mode:'paged',spread:false,autoplay:false};
  await page.route('**/catalog.json',route=>route.fulfill({json:catalog}));
  await page.goto(base+catalog.publications[0].slug+'/');
  await page.locator('.reader[data-page="1"]').waitFor();assert.equal(await page.locator('.page-turn').count(),0);
  await page.getByRole('button',{name:'Next page',exact:true}).click();
  await page.locator('.page-turn[data-direction="next"]').waitFor();
  const next=await page.locator('.turn-sheet').evaluate(sheet=>{const animation=sheet.getAnimations()[0];animation.pause();animation.currentTime=500;return{frames:animation.effect.getKeyframes().map(frame=>frame.transform),origin:sheet.style.transformOrigin,opacity:getComputedStyle(sheet).opacity,faces:sheet.querySelectorAll('.turn-face').length};});
  assert.deepEqual(next.frames,['rotateY(0deg)','rotateY(-180deg)']);assert.equal(next.origin,'left center');assert.equal(next.opacity,'1');assert.equal(next.faces,2);
  await fs.mkdir('.local',{recursive:true});await page.screenshot({path:'.local/flip-'+name.toLowerCase()+'-mid.png'});
  await page.locator('.turn-sheet').evaluate(sheet=>sheet.getAnimations()[0].finish());await page.waitForFunction(()=>!document.querySelector('.page-turn'));
  assert.equal(await page.locator('.reader').getAttribute('data-page'),'2');
  await page.getByRole('button',{name:'Previous page',exact:true}).click();await page.locator('.page-turn[data-direction="previous"]').waitFor();
  const previous=await page.locator('.turn-sheet').evaluate(sheet=>{const animation=sheet.getAnimations()[0];animation.pause();return{frames:animation.effect.getKeyframes().map(frame=>frame.transform),origin:sheet.style.transformOrigin};});
  assert.deepEqual(previous.frames,['rotateY(0deg)','rotateY(180deg)']);assert.equal(previous.origin,'right center');
  // Navigating during a turn cancels and releases the old sheet.
  await page.getByRole('button',{name:'Next page',exact:true}).click();await page.locator('.reader[data-page="2"]').waitFor();assert.equal(await page.locator('.page-turn').count(),1);
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>!document.querySelector('.page-turn'));assert.equal(await page.locator('.reader').getAttribute('data-page'),'2');
  await page.locator('.paper-space').dispatchEvent('pointerdown',{pointerType:'touch',clientX:300,clientY:400});await page.locator('.paper-space').dispatchEvent('pointerup',{pointerType:'touch',clientX:100,clientY:405});await page.locator('.page-turn[data-direction="next"]').waitFor();
  await page.locator('.turn-sheet').evaluate(sheet=>sheet.getAnimations()[0].finish());await page.waitForFunction(()=>!document.querySelector('.page-turn'));assert.equal(await page.locator('.reader').getAttribute('data-page'),'3');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();await page.getByText('125%',{exact:true}).waitFor();assert.equal(await page.locator('.page-turn').count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'Next page',exact:true}).click();await page.locator('.reader[data-page="4"]').waitFor();assert.equal(await page.locator('.page-turn').count(),0);
  assert.deepEqual(errors,[]);results.push({engine:name,forward180:true,reverse180:true,rapidNavigation:true,resize:true,mobileSwipe:true,reducedMotion:true,errors});await context.close();
 }finally{await browser.close();}
}
await fs.writeFile('.local/flip-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),base,results},null,2));console.log(results);
