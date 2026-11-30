const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const site = process.env.CARD_ORIGIN || 'http://127.0.0.1:3054';
const route = '/card/antonio';
const canonical = 'https://plumbersoncallcorp.com' + route;
const companyEmail = 'contact@plumbersoncallcorp.com';
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const tests = [];
const check = (label, value) => { assert(value,label); tests.push(label); };
const settle = page => page.locator('.poc-card__surface').evaluate(async el => {
  await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));
  await document.fonts.ready;
});
const cardGeometry = page => page.evaluate(() => {
  const rect = selector => {
    const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
    return {x,y,width,height};
  };
  return {card:rect('.poc-card__surface'), logo:rect('.poc-card__logo'), x:scrollX, y:scrollY};
});
const twoFrames = () => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));

async function emailCheck(page, name) {
  const state = await cardGeometry(page);
  const opener=page.getByRole('link',{name:'Email Antonio Abdallah'});
  await opener.tap();
  const dialog=page.getByRole('dialog',{name:/email/i});
  await dialog.waitFor();
  check(name+' email sheet preserves card and logo positions',JSON.stringify(await cardGeometry(page))===JSON.stringify(state));
  check(name+' email sheet uses native modal', await dialog.evaluate(el=>el.matches(':modal')));
  const email=dialog.getByRole('link',{name:'Email',exact:true});
  check(name+' default email URI',(await email.getAttribute('href'))==='mailto:'+companyEmail);
  const gmail=dialog.getByRole('link',{name:'Gmail',exact:true});
  const compose=new URL(await gmail.getAttribute('href'));
  check(name+' Gmail compose destination',compose.protocol==='https:'&&compose.hostname==='mail.google.com'&&compose.searchParams.get('to')===companyEmail);
  await page.evaluate(() => {
    window.copiedEmail = '';
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copiedEmail=value;}}});
  });
  await dialog.getByRole('button',{name:/copy email address/i}).tap();
  await dialog.getByRole('status').filter({hasText:/copied/i}).waitFor();
  check(name+' copy email uses exact address',await page.evaluate(()=>window.copiedEmail)===companyEmail);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  check(name+' email sheet closes and restores focus',await opener.evaluate(el=>el===document.activeElement));
  check(name+' email dismissal preserves geometry',JSON.stringify(await cardGeometry(page))===JSON.stringify(state));
}

async function pageChecks(browser, profile, width, height, name) {
  const ctx=await browser.newContext({...profile,viewport:{width,height},screen:{width,height}});
  const page=await ctx.newPage();
  try {
    await page.addInitScript(()=>{
      window.reveals=0;
      document.addEventListener('animationstart',event=>{if(event.animationName==='poc-card-arrival')window.reveals++;});
    });
    const response=await page.goto(site+route);
    check(name+' route 200',response?.status()===200);
    await page.locator('.poc-card__logo').evaluate(img=>img.decode());
    await settle(page);
    await page.locator('.poc-card[data-viewport-fit]').waitFor({state:'attached',timeout:7000});
    check(name+' fitted page locks overflow and supported overscroll behavior',await page.evaluate(()=>{
      const style=getComputedStyle(document.documentElement);
      return style.overflowY==='hidden'&&(!CSS.supports('overscroll-behavior-y','none')||style.overscrollBehaviorY==='none');
    }));
    const before=await cardGeometry(page);
    check(name+' fits mobile viewport',before.card.y>=0&&before.card.y+before.card.height<=height+.5);
    check(name+' no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(async()=>{scrollTo(0,500);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    check(name+' programmatic scrolling cannot move fitted card', JSON.stringify(await cardGeometry(page))===JSON.stringify(before));
    check(name+' original mobile reveal played once',await page.evaluate(()=>window.reveals)===1);
    check(name+' Call target exact',(await page.getByRole('link',{name:'Call Antonio Abdallah'}).getAttribute('href'))==='tel:+17812995011');
    check(name+' Text target exact',(await page.getByRole('link',{name:'Text Antonio Abdallah'}).getAttribute('href'))==='sms:+17812995011');
    const website=page.getByRole('button',{name:'Website Coming Soon'});
    check(name+' website placeholder disabled',await website.isDisabled()&&(await website.getAttribute('href'))===null);
    await website.evaluate(el=>el.click());
    check(name+' website placeholder stays on card',page.url()===site+route);
    await emailCheck(page,name);
    const beforeShare=await cardGeometry(page);
    await page.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
    const share=page.getByRole('button',{name:'Share',exact:true});
    await share.tap();
    const modal=page.getByRole('dialog',{name:'Share Contact',exact:true});
    await modal.waitFor();
    check(name+' share sheet preserves geometry',JSON.stringify(await cardGeometry(page))===JSON.stringify(beforeShare));
    check(name+' share fallback keeps canonical URL',await modal.getByLabel('Card link').inputValue()===canonical);
    await modal.getByRole('button',{name:'Close share sheet'}).tap();
    await modal.waitFor({state:'hidden'});
    check(name+' share close preserves geometry',JSON.stringify(await cardGeometry(page))===JSON.stringify(beforeShare));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    check(name+' media change does not replay settled reveal',await page.evaluate(()=>window.reveals)===1);
    await page.goto('about:blank');
    await page.goBack({waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'Antonio Abdallah'}).waitFor();
    await page.locator('.poc-card__surface[data-reveal-settled]').waitFor({state:'attached'});
    await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    check(name+' back navigation keeps reveal settled',await page.locator('.poc-card__surface').evaluate(el=>el.getAnimations().every(a=>a.animationName!=='poc-card-arrival'||a.playState==='finished')));
    await page.screenshot({path:path.join('evidence',`release-${name}.png`),fullPage:true});
  } finally {await ctx.close();}
}

async function fallback(browser) {
  const page=await browser.newPage({...devices['Pixel 7'],viewport:{width:320,height:418}});
  try {
    await page.goto(site+route);
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    await page.evaluate(twoFrames);
    await page.getByRole('button',{name:'Website Coming Soon'}).scrollIntoViewIfNeeded();
    check('short enlarged-text viewport can scroll',await page.evaluate(()=>scrollY>0));
    check('short enlarged-text viewport retains complete action label',await page.getByRole('button',{name:'Website Coming Soon'}).isVisible());
  }finally{await page.close();}
}

async function vCardAndMetadata(page) {
  const response=await page.request.get(site+route+'/contact.vcf');
  check('download serves correctly typed attachment',response.ok()&&response.headers()['content-type'].startsWith('text/vcard')&&response.headers()['content-disposition'].includes('antonio.vcf'));
  const bytes=await response.body();
  const text=bytes.toString();
  check('contact lines fit 75 octets with CRLF',!text.replaceAll('\r\n','').includes('\n')&&text.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  const unfolded=text.replaceAll(/\r\n[ \t]/g,'').split('\r\n');
  for(const line of ['FN:Antonio Abdallah','ORG:Plumbers on Call CORP','TITLE:President / Owner','TEL;TYPE=WORK,VOICE,CELL:+17812995011','EMAIL;TYPE=INTERNET,WORK:'+companyEmail,'UID:'+canonical]){
    check('verified vCard field '+line,unfolded.includes(line));
  }
  check('vCard website omitted',unfolded.every(s=>!/^URL[:;]/i.test(s)));
  const photo=unfolded.find(line=>/^PHOTO;.*JPEG:/i.test(line));
  check('embedded vCard photo is JPEG',!!photo);
  const decoded=Buffer.from(photo.split(':')[1],'base64');
  const source=await fs.readFile('public/card-assets/poc-contact-photo.jpg');
  check('downloaded vCard photo bytes match approved contact asset',decoded.equals(source));
  await fs.writeFile('evidence/antonio-release.vcf',bytes);
  await fs.writeFile('evidence/contact-photo-from-vcard.jpg',decoded);
  await page.goto(site+route);
  const meta=property=>page.locator(`meta[property="${property}"]`).getAttribute('content');
  check('og:url permanent canonical route',await meta('og:url')===canonical);
  check('social image uses company origin',await meta('og:image')==='https://plumbersoncallcorp.com/card-assets/poc-social-card.png');
  check('social image dimensions included',(await meta('og:image:width'))==='1200'&&(await meta('og:image:height'))==='630');
  check('social image has alt and accessible HTTPS origin',!!await meta('og:image:alt'));
  check('social preview asset served by candidate',(await page.request.get(site+'/card-assets/poc-social-card.png')).ok());
}

(async()=>{
  const chrome=await chromium.launch({executablePath:chromePath});
  const safari=await webkit.launch();
  try {
    const generic=await chrome.newPage();
    await vCardAndMetadata(generic);
    await generic.close();
    await pageChecks(safari,devices['iPhone 13'],390,740,'iphone-standard');
    await pageChecks(safari,devices['iPhone 13'],320,568,'iphone-short');
    await pageChecks(chrome,devices['Pixel 7'],412,892,'android-tall');
    await fallback(chrome);
    const noJs=await chrome.newPage({javaScriptEnabled:false});
    await noJs.goto(site+route);
    check('no-script email retains an exact mailto link',(await noJs.getByRole('link',{name:'Email Antonio Abdallah'}).getAttribute('href'))==='mailto:'+companyEmail);
    await noJs.close();
    await fs.writeFile('evidence/release-finish-qa.json',JSON.stringify({tests,physicalDeviceChecks:'pending',mode:'browser emulation'},null,2));
    console.log(`Passed ${tests.length} targeted checks.`);
  } catch(err) {
    console.error(err);
    process.exitCode=1;
  } finally {await Promise.all([chrome.close(),safari.close()]);}
})();
