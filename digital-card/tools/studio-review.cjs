const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const url = (process.env.PHONE_ORIGIN || 'http://192.168.57.2:3051') + '/card/antonio';
const canonical = 'https://plumbersoncallcorp.com/card/antonio';
const localOrigin = 'http://127.0.0.1:3050';
const viewport = { width: 390, height: 740 };
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function ready(page) {
  assert.equal((await page.goto(url, { waitUntil:'domcontentloaded' })).status(), 200);
  await page.locator('.poc-card__logo').evaluate(image => image.decode());
  await page.locator('.poc-card__surface').evaluate(el => Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
}

async function geometry(page) {
  return {
    card: await page.locator('.poc-card__surface').boundingBox(),
    logo: await page.locator('.poc-card__logo').boundingBox(),
  };
}

const share = page => page.getByRole('button', {name:'Share', exact:true});
const sheet = page => page.getByRole('dialog', {name:'Share Contact', exact:true});
const copy = page => sheet(page).getByRole('button', {name:'Copy Link', exact:true});
const close = page => sheet(page).getByRole('button', {name:'Close share sheet'});
const focusIs = loc => loc.evaluate(el => document.activeElement === el);

async function testPhone(browser, profile, name) {
  const context = await browser.newContext({ ...profile, viewport, screen:viewport });
  const page = await context.newPage();
  try {
    await ready(page);
    assert.equal(await page.evaluate(()=>isSecureContext), false);
    const before = await geometry(page);
    if (name === 'iphone-webkit') await page.screenshot({path:'evidence/studio-mobile-iphone.png'});
    await share(page).tap();
    await sheet(page).waitFor();
    assert(await focusIs(close(page)));
    assert.deepEqual(await geometry(page), before);
    const bounds = await sheet(page).boundingBox();
    assert(bounds.y > viewport.height * .5);
    assert(bounds.y + bounds.height >= viewport.height - 1);
    assert.equal(await sheet(page).getByLabel('Card link').inputValue(), canonical);
    if (name === 'iphone-webkit') await page.screenshot({path:'evidence/studio-share-sheet.png'});

    await copy(page).tap();
    const status = sheet(page).getByRole('status');
    await status.filter({hasText:/Link (copied|selected)/}).waitFor();
    const copyFeedback = (await status.textContent()).trim();
    if (copyFeedback === 'Link copied.' && name === 'android-chromium') {
      await context.grantPermissions(['clipboard-read'],{ origin:localOrigin });
      const reader = await context.newPage();
      await reader.goto(localOrigin+'/card/antonio');
      assert.equal(await reader.evaluate(()=>navigator.clipboard.readText()),canonical);
      await reader.close();
    }
    assert.deepEqual(await geometry(page), before);
    await close(page).tap();
    await sheet(page).waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Share');
    assert.deepEqual(await geometry(page), before);

    await page.evaluate(()=>{document.execCommand=()=>false;});
    await share(page).tap();
    await copy(page).tap();
    await status.filter({hasText:'Link selected.'}).waitFor();
    assert(await sheet(page).getByLabel('Card link').evaluate(field=>field.selectionStart===0&&field.selectionEnd===field.value.length));
    await page.keyboard.press('Escape');
    await sheet(page).waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Share');

    await share(page).tap();
    await sheet(page).waitFor();
    await page.touchscreen.tap(30,40);
    await sheet(page).waitFor({state:'hidden'});
    assert.deepEqual(await geometry(page), before);
    return {name, before, zeroCardOrLogoMovement:true, copyFeedback, deniedCopySelectsUrl:true, closeButton:true, escape:true, backdrop:true, restoredFocus:true};
  } finally {
    await context.close();
  }
}

async function record(browser) {
  const context = await browser.newContext({ ...devices['Pixel 7'], viewport, screen:viewport,
    recordVideo:{dir:'evidence/raw-video',size:viewport} });
  const page = await context.newPage();
  const video = page.video();
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const caption=document.createElement('div'); caption.id='studio-demo-caption'; caption.textContent='MOBILE REVEAL  /  NORMAL SPEED';
      Object.assign(caption.style,{
        position:'fixed',inset:'10px 0 auto',marginInline:'auto',width:'max-content',padding:'6px 11px',
        borderRadius:'20px',background:'#302a23',color:'#fff8ee',font:'600 10px/1.3 Arial,sans-serif',
        letterSpacing:'.06em',zIndex:99,pointerEvents:'none',
      });
      document.body.append(caption);
    },{once:true});
  });
  const title = str => page.locator('#studio-demo-caption').evaluate((el,text)=>{el.textContent=text;},str);
  await ready(page);
  await title('AT REST  /  STUDIO LIGHTING');
  await delay(1100);
  const before=await geometry(page);
  await title('TAP SHARE  /  LOCAL HTTP FALLBACK');
  await delay(400);
  await share(page).tap();
  await sheet(page).waitFor();
  assert.deepEqual(await geometry(page),before);
  await delay(1300);
  await copy(page).tap();
  const status=sheet(page).getByRole('status');
  await status.filter({hasText:/Link (copied|selected)/}).waitFor();
  await delay(1400);
  await close(page).tap();
  await sheet(page).waitFor({state:'hidden'});
  assert.deepEqual(await geometry(page),before);
  await title('DISMISSED  /  CARD STAYS IN PLACE');
  await delay(1000);
  await context.close();
  await video.saveAs('evidence/studio-demo.webm');
}

(async()=>{
  const chrome=await chromium.launch({executablePath:chromePath});
  const safari=await webkit.launch();
  try {
    const report=[
      await testPhone(safari,devices['iPhone 13'],'iphone-webkit'),
      await testPhone(chrome,devices['Pixel 7'],'android-chromium'),
    ];
    await record(chrome);
    await fs.writeFile('evidence/studio-share-results.json',JSON.stringify(report,null,2));
    console.log(JSON.stringify(report));
  } finally {
    await Promise.all([chrome.close(),safari.close()]);
  }
})().catch(err=>{console.error(err);process.exitCode=1});
