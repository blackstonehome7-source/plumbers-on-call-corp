/* Automated browser QA. Native device apps/share sheets require physical devices. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {chromium,webkit,devices}=playwright;
const origin=process.env.CARD_ORIGIN || 'http://127.0.0.1:3048';
const out=path.resolve('evidence');fs.mkdirSync(out,{recursive:true});
const report={origin,automated:true,physicalDevicesTested:false,checks:[],layouts:[],errors:[],sharing:[]};
const check=(label,condition)=>{assert.ok(condition,label);report.checks.push(label)};
let browsers=[];
(async()=>{
 const chromePath=process.env.CHROME_PATH || (fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath());
 const chrome=await chromium.launch({headless:true,executablePath:chromePath});browsers.push(chrome);
 const safari=await webkit.launch({headless:true});browsers.push(safari);
 report.engines={chromium:await chrome.version(),webkit:await safari.version()};
 for(const [name,browser,options] of [
  ['iphone-safari-emulation',safari,devices['iPhone 13']],
  ['android-chrome-emulation',chrome,devices['Pixel 7']],
  ['small-320',chrome,{viewport:{width:320,height:640}}],
  ['small-375',chrome,{viewport:{width:375,height:667}}],
  ['large-text-200-percent',chrome,{viewport:{width:375,height:844}}],
  ['landscape',chrome,{viewport:{width:844,height:390},isMobile:true,hasTouch:true}],
  ['tablet',safari,{viewport:{width:768,height:1024}}],
  ['desktop',chrome,{viewport:{width:1440,height:1000}}],
  ['reduced-motion-dark-preference',chrome,{viewport:{width:390,height:844},reducedMotion:'reduce',colorScheme:'dark'}],
 ]){
  const context=await browser.newContext(options),page=await context.newPage();
  page.on('pageerror',e=>report.errors.push({name,message:e.message}));
  const response=await page.goto(origin+'/card/antonio');check(name+' HTTP 200',response.status()===200);
  if(name==='large-text-200-percent')await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  await page.evaluate(()=>document.fonts.ready);await page.locator('.poc-card__logo').evaluate(img=>img.decode());
  await page.locator('.poc-card__surface').evaluate(element=>Promise.allSettled(element.getAnimations().map(animation=>animation.finished)));
  const layout=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('.poc-card__actions .poc-card__control')].map(el=>({label:el.textContent,rect:{width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,bottom:el.getBoundingClientRect().bottom}}))}));
  check(name+' no horizontal overflow',layout.scrollWidth<=layout.width);
  check(name+' footer fully inside card',await page.locator('.poc-card__footer').evaluate(el=>{const parent=el.getBoundingClientRect();return [...el.children].every(child=>{const r=child.getBoundingClientRect();return r.left>=parent.left-1&&r.right<=parent.right+1})}));
  check(name+' action text fits controls',await page.locator('.poc-card__actions').evaluate(el=>[...el.querySelectorAll('.poc-card__label')].every(span=>span.scrollWidth<=span.clientWidth+1)));
  check(name+' touch targets >=44px',layout.buttons.every(b=>b.rect.width>=44&&b.rect.height>=44));
  check(name+' correct contact links',(await page.getByRole('link',{name:'Call Antonio Abdallah'}).getAttribute('href'))==='tel:+17812995011'&&(await page.getByRole('link',{name:'Text Antonio Abdallah'}).getAttribute('href'))==='sms:+17812995011'&&(await page.getByRole('link',{name:'Email Antonio Abdallah'}).getAttribute('href'))==='mailto:contact@plumbersoncallcorp.com');
  if (['iphone-safari-emulation','android-chrome-emulation','small-320','small-375','desktop'].includes(name)) {
   check(name+' all actions visible without scrolling',layout.buttons.every(button=>button.rect.bottom<=layout.height));
  }
  check(name+' canonical URL',(await page.locator('link[rel=canonical]').getAttribute('href'))==='https://plumbersoncallcorp.com/card/antonio');
  await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});
  report.layouts.push({name,...layout});
  if(name==='android-chrome-emulation'||name==='iphone-safari-emulation'){
   await page.addScriptTag({path:process.env.AXE_PATH || require.resolve('axe-core/axe.min.js')});
   const axe=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));
   report.layouts.at(-1).accessibility={violations:axe.violations};check(name+' axe WCAG A/AA',axe.violations.length===0);
  }
  if (name==='android-chrome-emulation'||name==='iphone-safari-emulation') {
   const finish=page.locator('.poc-card__finish'), headline=page.getByRole('heading',{level:1}), save=page.getByRole('link',{name:'Save Contact'});
   const before=await save.boundingBox(), titleBefore=await headline.boundingBox();
   const initial=await page.locator('.poc-card__stone').evaluate(el=>getComputedStyle(el).transform);
   await finish.evaluate(el=>{
    const card=el.parentElement;
    const {left,top,width,height}=card.getBoundingClientRect();
    card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',isPrimary:true,pointerId:71,clientX:left+width*.88,clientY:top+height*.28}));
   });
   await page.waitForFunction(()=>Number(document.querySelector('.poc-card__finish').style.getPropertyValue('--depth-x'))>.7);
   await page.waitForTimeout(310);
   const touchCapture=await page.screenshot({fullPage:true});
   check(name+' touch moves material',await page.locator('.poc-card__stone').evaluate(el=>getComputedStyle(el).transform)!==initial);
   check(name+' touch preserves text and action geometry',JSON.stringify(before)===JSON.stringify(await save.boundingBox())&&JSON.stringify(titleBefore)===JSON.stringify(await headline.boundingBox()));
   if(name==='android-chrome-emulation') fs.writeFileSync(path.join(out,'mobile-depth-touch.png'),touchCapture);
   await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:71,pointerType:'touch'})));
   await page.waitForFunction(()=>Number(document.querySelector('.poc-card__finish').style.getPropertyValue('--depth-x'))===0);
   check(name+' touch cancel settles',Number(await finish.evaluate(el=>el.style.getPropertyValue('--depth-y')))===0);
   if(name==='android-chrome-emulation'){
    const cdp=await context.newCDPSession(page);
    const saveFace=save.locator('.poc-card__face');
    const press=await save.boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:press.x+press.width/2,y:press.y+press.height/2,id:1}]});
    await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.poc-card__save .poc-card__face')).transform).m42>=2.9);
    check('real emulated touch compresses the enamel face',JSON.stringify(await save.boundingBox())===JSON.stringify(press));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.poc-card__save .poc-card__face')).transform==='none');
    check('button returns without layout shift',await saveFace.evaluate(el=>getComputedStyle(el).transform)==='none');
    await page.evaluate(()=>{
     for(const gamma of [0,-4,-8,-14,-18,-22]) window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:25+gamma/3,gamma}));
    });
    await page.waitForFunction(()=>Number(document.querySelector('.poc-card__finish').style.getPropertyValue('--depth-x'))<-.4);
    const tilt=await finish.evaluate(el=>Number(el.style.getPropertyValue('--depth-x')));
    check('synthetic phone orientation drives bounded depth',tilt<-.4&&tilt>=-1);
    await page.waitForTimeout(310);
    await page.screenshot({path:path.join(out,'mobile-depth-tilt.png'),fullPage:true});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.poc-card__stone')).transform==='none');
    check('reduced motion clears live depth',!(await finish.evaluate(el=>el.style.getPropertyValue('--depth-x'))));
   }
   await page.evaluate(()=>{
    Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{window.mobileShareUrl=payload.url;}});
   });
   await page.getByRole('button',{name:'Share',exact:true}).tap();
   check(name+' Share works by touch',await page.evaluate(()=>window.mobileShareUrl)==='https://plumbersoncallcorp.com/card/antonio');
  }
  if(name==='desktop'||name==='reduced-motion-dark-preference'){
   check(name+' material stays static',await page.locator('.poc-card__stone').evaluate(el=>getComputedStyle(el).transform)==='none');
  }
  await context.close();
 }
 const earlyContext=await chrome.newContext(devices['Pixel 7']),early=await earlyContext.newPage();
 await early.addInitScript(()=>{
  document.addEventListener('animationstart',event=>{
   if(event.animationName!=='poc-card-arrival')return;
   const animation=event.target.getAnimations()[0];
   if(animation){animation.pause();animation.currentTime=105;}
  });
 });
 await early.goto(origin+'/card/antonio');
 await early.waitForFunction(()=>document.querySelector('.poc-card__surface').getAnimations().some(a=>a.playState==='paused'));
 const opening=await early.locator('.poc-card__surface').evaluate(surface=>{
  const matrix=new DOMMatrix(getComputedStyle(surface).transform);
  const targets=[...surface.querySelectorAll('.poc-card__control')].map(control=>{
   const rect=control.getBoundingClientRect(), x=(rect.left+rect.right)/2, y=(rect.top+rect.bottom)/2;
   return document.elementFromPoint(x,y)?.closest('.poc-card__control')===control;
  });
  return {a:matrix.m13, b:matrix.m23, targets};
 });
 check('card has a pronounced diagonal opening',Math.abs(opening.a)>.43&&Math.abs(opening.b)>.2);
 check('all six projected action centers hit their own controls',opening.targets.length===6&&opening.targets.every(Boolean));
 await early.screenshot({path:path.join(out,'angled-entrance.png')});
 const earlyDownload=early.waitForEvent('download');
 await early.getByRole('link',{name:'Save Contact'}).tap();
 check('Save Contact downloads while the entrance is still active',(await earlyDownload).suggestedFilename()==='antonio.vcf');
 check('entrance was held at 105 ms during action',await early.locator('.poc-card__surface').evaluate(el=>el.getAnimations().some(a=>a.playState==='paused'&&a.currentTime===105)));
 await earlyContext.close();
 const context=await chrome.newContext({permissions:['clipboard-read','clipboard-write']}),page=await context.newPage();
 await page.goto(origin+'/card/antonio');
 // Use the actual clipboard API with Web Share absent.
 await page.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
 await page.getByRole('button',{name:'Share',exact:true}).click();
 const sheet=page.getByRole('dialog',{name:'Share Contact'});
 await sheet.getByRole('button',{name:'Copy Link',exact:true}).click();
 await sheet.getByRole('status').filter({hasText:'Link copied'}).waitFor();
 check('actual clipboard fallback',await page.evaluate(()=>navigator.clipboard.readText())==='https://plumbersoncallcorp.com/card/antonio');
 for(const mode of ['success','cancel','failure','blocked-clipboard']){
  await page.reload();await page.evaluate(mode=>{
   window.sharedPayload=null;
   Object.defineProperty(navigator,'share',{configurable:true,value:mode==='blocked-clipboard'?undefined:async payload=>{window.sharedPayload=payload;if(mode==='cancel')throw new DOMException('Cancelled','AbortError');if(mode==='failure')throw new Error('Share unavailable');}});
   if(mode==='blocked-clipboard'){
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('Denied')}}});
    document.execCommand=()=>false;
   }
  },mode);
  await page.getByRole('button',{name:'Share',exact:true}).click();
  const expected={success:'Shared successfully.',cancel:'Sharing cancelled.',failure:'Share Contact','blocked-clipboard':'Link selected.'}[mode];
  if(mode==='failure'||mode==='blocked-clipboard') await sheet.waitFor();
  if(mode==='success'||mode==='cancel') await page.getByRole('status').filter({hasText:expected}).waitFor();
  if(mode==='success')check('native-share payload canonical',(await page.evaluate(()=>window.sharedPayload.url))==='https://plumbersoncallcorp.com/card/antonio');
  if(mode==='failure') check('failed native sharing opens the fallback sheet',await sheet.isVisible());
  if(mode==='blocked-clipboard'){
   await sheet.getByRole('button',{name:'Copy Link',exact:true}).click();
   await sheet.getByRole('status').filter({hasText:expected}).waitFor();
   check('manual fallback URL',(await sheet.getByLabel('Card link').inputValue())==='https://plumbersoncallcorp.com/card/antonio');
   check('manual fallback selects the full URL',await sheet.getByLabel('Card link').evaluate(el=>document.activeElement===el&&el.selectionStart===0&&el.selectionEnd===el.value.length));
   await page.screenshot({path:path.join(out,'manual-copy-fallback.png'),fullPage:true});
  }
  report.sharing.push({mode,result:expected,method:'API stub; no native share sheet'});
 }
 await page.reload();
 const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'Save Contact'}).click();const download=await downloadPromise;
 check('vCard download filename',download.suggestedFilename()==='antonio.vcf');await download.saveAs(path.join(out,'antonio.vcf'));
 const vcard=await context.request.get(origin+'/card/antonio/contact.vcf');
 check('vCard MIME',vcard.headers()['content-type']==='text/vcard; charset=utf-8');
 const bytes=await vcard.body();check('vCard CRLF',!bytes.toString().replaceAll('\r\n','').includes('\n'));
 check('unknown card returns 404',(await context.request.get(origin+'/card/unknown')).status()===404);
 check('unknown vCard returns 404',(await context.request.get(origin+'/card/unknown/contact.vcf')).status()===404);
 check('prototype key returns 404',(await context.request.get(origin+'/card/constructor')).status()===404);
 const website=page.getByRole('button',{name:'Website Coming Soon'});
 check('website placeholder is visible and disabled',await website.isVisible()&&await website.isDisabled());
 await website.evaluate(el=>el.click());
 check('website placeholder stays on card',page.url()===origin+'/card/antonio');
 await page.goto(origin+'/card/antonio');await page.keyboard.press('Tab');
 check('keyboard first action',await page.getByRole('link',{name:'Save Contact'}).evaluate(el=>document.activeElement===el));
 check('visible keyboard focus',await page.locator(':focus').evaluate(el=>getComputedStyle(el).outlineStyle!=='none'));
 await context.close();
 const nojs=await chrome.newContext({javaScriptEnabled:false}),np=await nojs.newPage();await np.goto(origin+'/card/antonio');check('no-JS contact actions',await np.getByRole('link',{name:'Save Contact'}).isVisible());check('no-JS share instructions',await np.locator('.poc-card__noscript').isVisible());await nojs.close();
 const fallback=await chrome.newContext({...devices['Pixel 7'],javaScriptEnabled:false}),fp=await fallback.newPage();
 await fp.goto(origin+'/card/antonio');
 check('no-JS phone retains static slab and usable links',await fp.locator('.poc-card__casting').isVisible()&&await fp.getByRole('link',{name:'Save Contact'}).isVisible());
 check('no-JS phone skips the entrance',await fp.locator('.poc-card__surface').evaluate(el=>getComputedStyle(el).animationName)==='none');
 await fp.screenshot({path:path.join(out,'mobile-no-js.png'),fullPage:true});
 await fallback.close();
 const perf=await chrome.newContext({...devices['Pixel 7'],viewport:{width:390,height:844}}),pp=await perf.newPage(),cdp=await perf.newCDPSession(pp);
 await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:90000});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await pp.addInitScript(()=>{window.cardMetrics={lcp:0,cls:0};new PerformanceObserver(list=>{for(const entry of list.getEntries())window.cardMetrics.lcp=entry.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(list=>{for(const entry of list.getEntries())if(!entry.hadRecentInput)window.cardMetrics.cls+=entry.value}).observe({type:'layout-shift',buffered:true});});
 await pp.goto(origin+'/card/antonio',{waitUntil:'networkidle'});await pp.evaluate(()=>document.fonts.ready);await pp.waitForTimeout(1200);
 report.performance=await pp.evaluate(()=>({...window.cardMetrics,resources:performance.getEntriesByType('resource').map(r=>({name:r.name.split('/').pop(),bytes:r.transferSize})),navigation:performance.getEntriesByType('navigation')[0].toJSON()}));
 report.performance.conditions='Local production server; simulated 1.6 Mbps down, 150 ms latency, 4x CPU; not field Core Web Vitals';
 check('lab CLS <0.1',report.performance.cls<.1);await perf.close();
 check('no page JavaScript errors',report.errors.length===0);
})().catch(e=>{report.failure=e.stack;process.exitCode=1;}).finally(async()=>{for(const b of browsers)await b.close();fs.writeFileSync(path.join(out,'browser-qa.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,layouts:report.layouts.length,failure:report.failure,performance:report.performance&&{lcp:report.performance.lcp,cls:report.performance.cls}},null,2))});
