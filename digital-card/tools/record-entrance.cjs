const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const url = (process.env.CARD_ORIGIN || 'http://127.0.0.1:3050') + '/card/antonio';
const viewport = { width: 420, height: 820 };
const phone = { ...devices['Pixel 7'], viewport, screen: viewport };
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const rest = ms => new Promise(resolve => setTimeout(resolve, ms));

async function verifyAngles(browser, profile, name) {
  const page = await browser.newPage(profile);
  await page.addInitScript(() => {
    document.addEventListener('animationstart', event => {
      if (event.animationName === 'poc-card-arrival') event.target.getAnimations()[0]?.pause();
    });
  });
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('.poc-card__surface').getAnimations().some(a => a.playState === 'paused'));
  await page.locator('.poc-card__logo').evaluate(img => img.decode());
  const result = [];
  for (const time of [0, 160, 380, 720, 1120, 1650]) {
    const state = await page.locator('.poc-card__surface').evaluate((surface, ms) => {
      surface.getAnimations()[0].currentTime = ms;
      const targets = [...surface.querySelectorAll('.poc-card__control')].map(control => {
        const bounds = control.getBoundingClientRect();
        const x = (bounds.left + bounds.right) / 2;
        const y = (bounds.top + bounds.bottom) / 2;
        return {
          label: control.textContent.trim(), width: bounds.width, height: bounds.height,
          inView: bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight,
          hit: document.elementFromPoint(x, y)?.closest('.poc-card__control') === control,
        };
      });
      return { time: ms, transform: getComputedStyle(surface).transform, targets };
    }, time);
    assert(state.targets.length === 6 && state.targets.every(target => target.inView && target.hit && target.width >= 44 && target.height >= 44), JSON.stringify(state));
    result.push(state);
    if (name === 'android') await page.screenshot({ path: `evidence/entrance-${time}.png` });
  }
  await page.close();
  return result;
}

async function record(browser) {
  const context = await browser.newContext({ ...phone, recordVideo: { dir: 'evidence/raw-video', size: viewport } });
  const page = await context.newPage();
  const video = page.video();
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const caption = document.createElement('div');
      caption.id = 'entrance-review-caption';
      caption.textContent = sessionStorage.getItem('review-replay') ? 'REPLAY  /  TAP DURING THE TURN' : 'OPENING ANGLE  /  NORMAL SPEED';
      Object.assign(caption.style, {
        position: 'fixed', inset: '12px 0 auto', marginInline: 'auto', width: 'max-content',
        padding: '6px 12px', borderRadius: '20px', background: '#302920', color: '#fff8e9',
        font: '600 10px/1.3 Arial,sans-serif', letterSpacing: '.06em', zIndex: 99, pointerEvents: 'none',
      });
      const point = document.createElement('div');
      Object.assign(point.style, {
        position: 'fixed', width: '23px', height: '23px', opacity: 0, zIndex: 98,
        border: '1px solid #ffdc99', borderRadius: '50%', background: '#e6bc6e8a',
        transform: 'translate(-50%,-50%)', pointerEvents: 'none',
      });
      document.body.append(caption, point);
      document.addEventListener('pointerdown', event => {
        if (!event.target.closest('.poc-card__save')) return;
        const animation = document.querySelector('.poc-card__surface').getAnimations()
          .find(a => a.animationName === 'poc-card-arrival');
        window.reviewPressTime = animation?.currentTime ?? null;
        Object.assign(point.style, { opacity: 1, left: event.clientX + 'px', top: event.clientY + 'px' });
        setTimeout(() => { point.style.opacity = 0; }, 530);
      }, { passive: true });
    }, { once: true });
  });
  const setCaption = text => page.locator('#entrance-review-caption').evaluate((node,value)=>{node.textContent=value;},text);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.poc-card__surface').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await setCaption('SETTLED  /  CURRENT CARD LAYOUT');
  await rest(1150);
  await page.evaluate(() => sessionStorage.setItem('review-replay', 'yes'));
  const download = page.waitForEvent('download', { timeout: 7000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const animation = document.querySelector('.poc-card__surface')?.getAnimations()[0];
    return animation?.currentTime >= 100;
  });
  const target = await page.getByRole('link', { name: 'Save Contact' }).evaluate(el => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return { x: (left + right)/2, y: (top + bottom)/2 };
  });
  await page.touchscreen.tap(target.x, target.y);
  const file = await download;
  const tapMs = await page.evaluate(() => window.reviewPressTime);
  assert(tapMs >= 100 && tapMs < 600, `Tap at ${tapMs}ms did not land in the opening.`);
  assert.equal(file.suggestedFilename(), 'antonio.vcf');
  await setCaption(`VCARD DOWNLOAD STARTED  /  TAP AT ${Math.round(tapMs)} MS`);
  await rest(1650);
  await context.close();
  await video.saveAs('evidence/angled-entrance.webm');
  return { tapMs, downloaded: file.suggestedFilename() };
}

(async () => {
  const chrome = await chromium.launch({ executablePath: chromePath });
  const safari = await webkit.launch();
  try {
    const report = {
      android: await verifyAngles(chrome, phone, 'android'),
      ios: await verifyAngles(safari, devices['iPhone 13'], 'ios'),
      small: await verifyAngles(chrome, { ...phone, viewport: {width: 320,height: 640} }, 'small'),
      recording: await record(chrome),
    };
    const reduced = await chrome.newPage({ ...phone, reducedMotion:'reduce' });
    await reduced.goto(url);
    assert.equal(await reduced.locator('.poc-card__surface').evaluate(el=>getComputedStyle(el).animationName), 'none');
    report.reducedMotionIsStatic = true;
    await fs.writeFile('evidence/entrance-review.json', JSON.stringify(report,null,2));
    console.log(JSON.stringify(report.recording));
  } finally {
    await Promise.all([chrome.close(), safari.close()]);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
