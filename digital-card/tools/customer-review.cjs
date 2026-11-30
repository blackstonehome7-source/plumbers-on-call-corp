const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const lan = 'http://192.168.57.2:3051';
const local = 'http://127.0.0.1:3050';
const permanent = 'https://plumbersoncallcorp.com/card/antonio';
const website = 'https://plumbersoncallcorp.com';
const cardPath = '/card/antonio';
const approved = [
  ['Call', 'tel:+17812995011'],
  ['Text', 'sms:+17812995011'],
  ['Email', 'mailto:contact@plumbersoncallcorp.com'],
];
const wait = ms => new Promise(r => setTimeout(r, ms));
const viewport = {width:390,height:740};
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function settled(page) {
  await page.locator('.poc-card__surface').evaluate(node=>Promise.all(node.getAnimations({subtree:true}).map(a=>a.finished)));
  await page.locator('.poc-card__logo').evaluate(image=>image.decode());
}

async function mobileChecks(browser, profile, cases) {
  const rows=[];
  for(const [name,width,height] of cases) {
    const context=await browser.newContext({...profile,viewport:{width,height},screen:{width,height}});
    const page=await context.newPage();
    try {
      assert.equal((await page.goto(lan+cardPath)).status(),200);
      await settled(page);
      const geometry=async()=>({
        card:await page.locator('.poc-card__surface').boundingBox(),
        logo:await page.locator('.poc-card__logo').boundingBox(),
      });
      const before=await geometry();
      const reach=await page.locator('.poc-card__control').evaluateAll(list=>list.map(el=>{
        const box=el.getBoundingClientRect();
        const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('.poc-card__control')===el;
        return {label:el.textContent.trim(),width:box.width,height:box.height,top:box.top,bottom:box.bottom,hit};
      }));
      assert(reach.length===6 && reach.every(t=>t.hit&&t.width>=44&&t.height>=44&&t.top>=0&&t.bottom<=height),JSON.stringify({name,reach}));
      assert(before.card.y >= 0 && before.card.y + before.card.height <= height,JSON.stringify({name,before,height}));
      const asset=await page.locator('.poc-card__logo').evaluate(el=>new URL(el.currentSrc).pathname);
      assert.equal((await page.request.get(lan+asset)).status(),200);
      await page.screenshot({path:`evidence/approval-${name}.png`,fullPage:true});
      await page.getByRole('button',{name:'Share',exact:true}).tap();
      const sheet=page.getByRole('dialog',{name:'Share Contact'});
      await sheet.waitFor();
      assert.deepEqual(await geometry(),before);
      if(name==='iphone-390') await page.screenshot({path:'evidence/approval-share-sheet.png'});
      await sheet.getByRole('button',{name:'Copy Link',exact:true}).tap();
      const status=sheet.getByRole('status');
      await status.filter({hasText:/Link (copied|selected)/}).waitFor();
      const clipboardStatus=(await status.textContent()).trim();
      await sheet.getByRole('button',{name:'Close share sheet'}).tap();
      await sheet.waitFor({state:'hidden'});
      assert.deepEqual(await geometry(),before);
      assert(await page.getByRole('button',{name:'Share',exact:true}).evaluate(el=>el===document.activeElement));
      rows.push({name,viewport:{width,height},...before,heightUsed:before.card.height/height,reach,asset,clipboardStatus,stable:true});
    } finally { await context.close(); }
  }
  return rows;
}

async function movie(browser, httpsPreview, qr) {
  const ctx=await browser.newContext({...devices['Pixel 7'],viewport,screen:viewport,
    recordVideo:{dir:'evidence/raw-video',size:viewport}});
  const page=await ctx.newPage();
  const video=page.video();
  await page.addInitScript(()=>{
    // Capture the browser's actual protocol destination without opening a system app.
    document.addEventListener('click',event=>{
      const link=event.target.closest?.('a');
      const href=link?.getAttribute('href');
      if(!href||! /^(tel|sms|mailto):/.test(href)) return;
      event.preventDefault();window.demoIntent=href;
    },true);
    document.addEventListener('DOMContentLoaded',()=>{
      if(!document.querySelector('.poc-card')) return;
      const label=document.createElement('div');label.id='demo-caption';
      label.textContent=location.protocol==='https:'?'HTTPS REVIEW · MOBILE BROWSER':'PREVIEW QR · CARD OPENED';
      Object.assign(label.style,{position:'fixed',inset:'8px 0 auto',marginInline:'auto',width:'max-content',maxWidth:'96vw',padding:'5px 10px',zIndex:99,
        borderRadius:'15px',background:'#302a23',color:'#fff8ee',font:'600 10px/1.3 Arial,sans-serif',letterSpacing:'.04em',pointerEvents:'none'});
      document.body.append(label);
    },{once:true});
  });
  // The PNG is the independently decoded LAN review QR, not the printed production art.
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
  <body style="margin:0;background:#f0ece3;color:#29241f;font:17px Georgia;display:grid;place-items:center;min-height:100vh">
  <section style="padding:28px;text-align:center"><h1 style="font-size:25px;margin:0 0 16px">Preview QR</h1>
  <img src="data:image/png;base64,${qr.toString('base64')}" alt="Preview QR" width="230" height="230">
  <p style="font:14px Arial">Decoded by ZXing</p>
  <a href="${lan+cardPath}" style="display:inline-block;padding:12px 18px;background:#222d29;color:#fffaf0;border-radius:10px;text-decoration:none">Open decoded preview</a>
  <p style="font:12px/1.45 Arial">The printed QR stays on the permanent company URL.</p></section></body>`);
  await wait(2000);
  await page.getByRole('link',{name:'Open decoded preview'}).click();
  await settled(page);
  const caption=str=>page.locator('#demo-caption').evaluate((el,value)=>{el.textContent=value;},str);
  const overlay=async(title,rows)=>{
    await page.evaluate(({title,rows})=>{
      const element=document.createElement('aside');element.id='demo-data';
      Object.assign(element.style,{position:'fixed',inset:'auto 10px 15px',zIndex:101,pointerEvents:'none',
        padding:'13px 14px',border:'1px solid #c7b79c',borderRadius:'12px',background:'#fffaf0',
        color:'#2a241d',font:'13px/1.45 Arial,sans-serif',boxShadow:'0 6px 23px #29241f30',overflowWrap:'anywhere'});
      const heading=document.createElement('strong');heading.textContent=title;element.append(heading);
      for(const row of rows){const line=document.createElement('div');line.textContent=row;element.append(line);}
      document.body.append(element);
    },{title,rows});
  };
  const dismiss=()=>page.locator('#demo-data').evaluate(el=>el.remove());
  await caption('AT REST · TAP SAVE CONTACT');
  await wait(650);
  const download=page.waitForEvent('download');
  await page.getByRole('link',{name:'Save Contact'}).tap();
  const file=await download;
  assert.equal(file.suggestedFilename(),'antonio.vcf');
  const vcard=await fs.readFile(await file.path(),'utf8');
  const vCardValue=key=>vcard.split(/\r?\n/).find(line=>line.startsWith(key)).split(':').slice(1).join(':');
  assert.equal(vCardValue('FN:'),'Antonio Abdallah');
  assert.equal(vCardValue('TITLE:'),'President / Owner');
  assert.equal(vCardValue('ORG:'),'Plumbers on Call CORP');
  assert.equal(vCardValue('TEL;'),'+17812995011');
  assert.equal(vCardValue('EMAIL;'),'contact@plumbersoncallcorp.com');
  assert.equal(vCardValue('URL;'),website);
  await overlay('Actual downloaded vCard · antonio.vcf',[
    vCardValue('FN:')+' · '+vCardValue('TITLE:'),vCardValue('ORG:'),vCardValue('TEL;'),
    vCardValue('EMAIL;'),vCardValue('URL;'),
  ]);
  await wait(2700);await dismiss();
  for(const [name,destination] of approved){
    await caption(name.toUpperCase()+' · HANDOFF CHECK');
    await page.evaluate(()=>{window.demoIntent=null;});
    await page.getByRole('link',{name:new RegExp('^'+name)}).tap();
    assert.equal(await page.evaluate(()=>window.demoIntent),destination);
    await overlay('Actual link destination · OS handoff intercepted',[destination]);
    await wait(1750);await dismiss();
  }
  await caption('LOCAL HTTP · COPY LINK FALLBACK');
  await page.getByRole('button',{name:'Share',exact:true}).tap();
  const dialog=page.getByRole('dialog',{name:'Share Contact'});
  await dialog.getByRole('button',{name:'Copy Link',exact:true}).tap();
  await dialog.getByRole('status').filter({hasText:'Link copied.'}).waitFor();
  await wait(1850);
  await dialog.getByRole('button',{name:'Close share sheet'}).tap();
  await caption('RETURNED TO CARD');
  await wait(700);
  if(httpsPreview) {
    assert.equal((await page.goto(httpsPreview)).status(),200);
    await settled(page);
    assert(await page.evaluate(()=>isSecureContext));
    await caption('HTTPS · SHARE API PAYLOAD CHECK');
    await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.demoShare=data;}}));
    await page.getByRole('button',{name:'Share',exact:true}).tap();
    await page.getByRole('status').filter({hasText:'Shared successfully.'}).waitFor();
    assert.equal(await page.evaluate(()=>window.demoShare.url),permanent);
    await overlay('Share payload verified · emulated API',[permanent,'Physical iPhone share sheet requires on-device verification.']);
    await wait(2300);await dismiss();
  }
  await caption('VISIT OUR WEBSITE · ACTUAL TARGET');
  const visit=page.getByRole('link',{name:'Visit Our Website'});
  assert.equal(await visit.getAttribute('href'),website);
  await overlay('Website destination',[website]);await wait(1100);
  const requested=page.waitForRequest(r=>r.url()===website+'/');
  await visit.tap();
  await requested;
  await page.waitForLoadState('domcontentloaded',{timeout:15000}).catch(()=>{});
  await wait(1000);
  const websiteObserved=page.url();
  let usedBrowserBack=false;
  try {
    for(let i=0;i<2;i++){
      await page.goBack({waitUntil:'domcontentloaded',timeout:9000});
      if(new URL(page.url()).pathname===cardPath){usedBrowserBack=true;break;}
    }
  } catch {}
  if(!usedBrowserBack) await page.goto(httpsPreview || lan+cardPath);
  await settled(page);
  await caption(usedBrowserBack?'BACK TO THE CARD':'CARD REOPENED');
  await wait(1250);
  await ctx.close();
  await video.saveAs('evidence/customer-browser-review.webm');
  return {websiteObserved,usedBrowserBack,videoScope:'Actual browser/QR decoder walkthrough. System app handoffs were intercepted and Share was stubbed over HTTPS.'};
}

(async()=>{
  const chrome=await chromium.launch({headless:true,executablePath:chromePath});
  const safari=await webkit.launch();
  const report={nativePhysicalRuns:0,lifecycle:'local approval candidate'};
  try {
    const dir=path.resolve('..');
    let httpsPreview;
    try {
      const host=(await fs.readFile(path.join(dir,'phone-preview-host.txt'),'utf8')).trim();
      const key=(await fs.readFile(path.join(dir,'phone-preview-key.txt'),'utf8')).trim();
      httpsPreview=host+'/access/'+key;
      const req=await chrome.newContext();
      const anonymous=await req.request.get(host+cardPath);
      assert.equal(anonymous.status(),404);report.httpsProtected=true;
      await req.close();
    } catch(err) { if(err.code!=='ENOENT') throw err; }
    if(!process.argv.includes('--video-only')){
      report.layouts=[
        ...await mobileChecks(safari,devices['iPhone 13'],[['iphone-320',320,568],['iphone-375',375,667],['iphone-390',390,740],['iphone-tall',430,852]]),
        ...await mobileChecks(chrome,devices['Pixel 7'],[['android-360',360,640],['android-412',412,892]]),
      ];
      await fs.writeFile('evidence/approval-layouts.json',JSON.stringify(report,null,2));
    }
    if(!process.argv.includes('--layouts-only')){
      const qr=await fs.readFile(path.resolve('../../outputs/POC-iPhone-Local-Preview-QR.png'));
      report.movie=await movie(chrome,httpsPreview,qr);
      await fs.writeFile('evidence/customer-movie-checks.json',JSON.stringify(report,null,2));
    }
    console.log(JSON.stringify({profiles:report.layouts?.map(row=>[row.name,Math.round(row.heightUsed*100)]),movie:report.movie}));
  } finally { await Promise.all([chrome.close(),safari.close()]); }
})().catch(e=>{console.error(e);process.exitCode=1});
