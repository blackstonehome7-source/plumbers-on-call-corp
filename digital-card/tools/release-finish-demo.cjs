const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,devices}=require(process.env.PLAYWRIGHT_PATH||'playwright');

const origin=process.env.CARD_ORIGIN||'http://127.0.0.1:3054';
const route='/card/antonio';
const canonical='https://plumbersoncallcorp.com'+route;
const emailAddress='contact@plumbersoncallcorp.com';
const viewport={width:390,height:740};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const chromePath=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';

(async()=>{
 const browser=await chromium.launch({executablePath:chromePath});
 try {
  const context=await browser.newContext({...devices['Pixel 7'],viewport,screen:viewport,
   permissions:['clipboard-read','clipboard-write'],recordVideo:{dir:'evidence/raw-video',size:viewport}});
  const page=await context.newPage();
  const video=page.video();
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'share',{configurable:true,value:undefined});
   document.addEventListener('click',event=>{
    const href=event.target.closest?.('a')?.getAttribute('href');
    if(!href||! /^(tel:|sms:|mailto:|https:\/\/mail\.google\.com\/)/.test(href))return;
    event.preventDefault();window.reviewIntent=href;
   },true);
   document.addEventListener('DOMContentLoaded',()=>{
    if(!document.querySelector('.poc-card'))return;
    const label=document.createElement('div');
    label.id='demo-label';label.textContent='MOBILE BROWSER REVIEW · REVEAL';
    Object.assign(label.style,{position:'fixed',inset:'8px 0 auto',marginInline:'auto',width:'max-content',maxWidth:'96vw',
     padding:'5px 10px',zIndex:99,borderRadius:'15px',background:'#302a23',color:'#fff8ee',
     font:'600 10px/1.3 Arial,sans-serif',letterSpacing:'.04em',pointerEvents:'none'});
    document.body.append(label);
   },{once:true});
  });
  const caption=text=>page.locator('#demo-label').evaluate((node,value)=>{node.textContent=value;},text);
  const sheet=()=>page.getByRole('dialog',{name:'Email Antonio Abdallah'});
  const email=()=>page.getByRole('link',{name:'Email Antonio Abdallah'});
  const openEmail=async()=>{await email().tap();await sheet().waitFor();};
  const card=page.locator('.poc-card__surface');
  if (process.env.PRINT_QR_PATH) {
   const qr = (await fs.readFile(process.env.PRINT_QR_PATH)).toString('base64');
   await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
    <body style="margin:0; height:100vh; display:grid; place-items:center; text-align:center; background:#f5efe4; color:#28231d">
    <main style="max-width:320px; padding:20px; font:16px/1.4 system-ui">
    <div style="font:700 11px system-ui; letter-spacing:.14em; color:#775725">PLUMBERS ON CALL CORP</div>
    <h1 style="font:36px Georgia; margin:14px 0 20px">Printed QR</h1>
    <img src="data:image/png;base64,${qr}" alt="Verified printed QR" width="156" height="156">
    <p>Verified permanent destination</p>
    <p style="font-size:14px; overflow-wrap:anywhere">${canonical}</p>
    <p style="font-size:12px; color:#675647; margin-top:26px">The walkthrough opens the temporary HTTPS preview.</p>
    </main></body>`);
   await wait(2700);
  }
  await page.goto(origin+route,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Antonio Abdallah'}).waitFor();
  await card.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(animation=>animation.finished)));
  await page.locator('.poc-card__surface[data-reveal-settled]').waitFor({state:'attached'});
  await page.locator('.poc-card__logo').evaluate(image=>image.decode());
  await caption('AT REST · SWIPE CHECK');
  const before=await card.boundingBox();
  const cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:350,y:300,id:1}]});
  for(const y of [280,250,220,190,160]) {
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:350,y,id:1}]});
   await wait(35);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait(650);
  assert.deepEqual(await card.boundingBox(),before);
  const overlay=async(title,lines,photo)=>{
   await page.evaluate(({title,lines,photo})=>{
    const box=document.createElement('aside');box.id='demo-data';
    Object.assign(box.style,{position:'fixed',inset:'auto 10px 15px',zIndex:101,pointerEvents:'none',padding:'13px 14px',
     border:'1px solid #c7b79c',borderRadius:'12px',background:'#fffaf0',color:'#2a241d',font:'13px/1.48 Arial,sans-serif',
     boxShadow:'0 6px 23px #29241f30',overflowWrap:'anywhere'});
    const top=document.createElement('strong');top.textContent=title;box.append(top);
    if(photo){
     const img=document.createElement('img');img.src='data:image/jpeg;base64,'+photo;
     img.alt='Actual photo extracted from the vCard';img.width=100;img.height=100;
     Object.assign(img.style,{display:'block',borderRadius:'50%',margin:'9px auto',border:'1px solid #d9c6a1'});
     box.append(img);
    }
    for(const line of lines){const item=document.createElement('div');item.textContent=line;box.append(item);}
    document.body.append(box);
   },{title,lines,photo});
  };
  const dismiss=()=>page.locator('#demo-data').evaluate(el=>el.remove());
  await caption('SAVE CONTACT · ACTUAL VCARD DOWNLOAD');
  const download=page.waitForEvent('download');
  await page.getByRole('link',{name:'Save Contact'}).tap();
  const file=await download;
  assert.equal(file.suggestedFilename(),'antonio.vcf');
  const vcard=(await fs.readFile(await file.path(),'utf8')).replaceAll(/\r\n[ \t]/g,'');
  const photo=vcard.split('\r\n').find(line=>/^PHOTO;.*JPEG:/i.test(line)).split(':')[1];
  const expected=await fs.readFile('public/card-assets/poc-contact-photo.jpg');
  assert(Buffer.from(photo,'base64').equals(expected));
  await overlay('Embedded vCard photo · circular crop preview',
   ['Antonio Abdallah · President / Owner','Plumbers on Call CORP','+1 781 299 5011',emailAddress,'Website field omitted while site is unfinished.'],photo);
  await wait(3100);await dismiss();
  for(const [label,target] of [['Call','tel:+17812995011'],['Text','sms:+17812995011']]){
   await caption(label.toUpperCase()+' · DESTINATION CHECK');
   await page.getByRole('link',{name:new RegExp('^'+label)}).tap();
   assert.equal(await page.evaluate(()=>window.reviewIntent),target);
   await overlay('Browser handoff · intercepted for review',[target]);await wait(1400);await dismiss();
  }
  await caption('EMAIL · CHOOSE HOW TO CONNECT');
  await openEmail();await wait(1050);
  await sheet().getByRole('button',{name:'Copy email address'}).tap();
  await sheet().getByRole('status').filter({hasText:/copied/i}).waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),emailAddress);
  await wait(1300);await sheet().getByRole('button',{name:'Close email sheet'}).tap();
  await openEmail();
  await sheet().getByRole('link',{name:'Email',exact:true}).tap();
  const mailto=await page.evaluate(()=>window.reviewIntent);
  assert.equal(mailto,'mailto:'+emailAddress);
  await overlay('Default mail app · recipient verified',[mailto]);await wait(1400);await dismiss();
  await openEmail();
  await sheet().getByRole('link',{name:'Gmail',exact:true}).tap();
  const gmail=new URL(await page.evaluate(()=>window.reviewIntent));
  assert.equal(gmail.hostname,'mail.google.com');
  assert.equal(gmail.searchParams.get('to'),emailAddress);
  await overlay('Gmail compose · recipient verified',[emailAddress,'Google web compose is available when the app does not open.']);await wait(1600);await dismiss();
  await caption('WEBSITE COMING SOON · NO NAVIGATION');
  const disabled=page.getByRole('button',{name:'Website Coming Soon'});
  assert(await disabled.isDisabled());
  const box=await disabled.boundingBox();
  await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  assert.equal(page.url(),origin+route);
  await wait(1100);
  await caption('SHARE · COPY THE PERMANENT LINK');
  await page.getByRole('button',{name:'Share',exact:true}).tap();
  const share=page.getByRole('dialog',{name:'Share Contact'});
  await share.getByRole('button',{name:'Copy Link',exact:true}).tap();
  await share.getByRole('status').filter({hasText:'Link copied.'}).waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),canonical);
  await wait(1550);
  await share.getByRole('button',{name:'Close share sheet'}).tap();
  await page.goto('about:blank');
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Antonio Abdallah'}).waitFor();
  await page.locator('.poc-card__surface[data-reveal-settled]').waitFor({state:'attached'});
  assert(await card.evaluate(el=>el.getAnimations().every(a=>a.animationName!=='poc-card-arrival')));
  await caption('BACK TO CARD · NO SECOND REVEAL');
  await wait(1250);
  await context.close();
  await video.saveAs('evidence/release-finish-demo.webm');
  console.log('Recorded actual browser actions and vCard. Native handoffs were intercepted for review.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
