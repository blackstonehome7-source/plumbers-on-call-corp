const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const origin = process.env.CARD_ORIGIN || 'http://127.0.0.1:3050';
const baseline = process.env.BASELINE_ORIGIN || 'http://127.0.0.1:3049';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const viewport = { width: 420, height: 820 };
const profile = { ...devices['Pixel 7'], viewport, screen: viewport };
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function capture() {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const stills = await browser.newContext(profile);
    const still = await stills.newPage();
    for (const [name, host] of [['baseline', baseline], ['sculpted', origin]]) {
      await still.goto(host + '/card/antonio', { waitUntil: 'networkidle' });
      await still.locator('.poc-card__logo').evaluate(el => el.decode());
      await still.locator('.poc-card__surface').evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
      await still.screenshot({ path: `evidence/${name}-same-viewport.png` });
    }
    await stills.close();

    const context = await browser.newContext({
      ...profile,
      permissions: ['clipboard-read', 'clipboard-write'],
      recordVideo: { dir: path.resolve('evidence/raw-video'), size: viewport },
    });
    const page = await context.newPage();
    const video = page.video();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      document.addEventListener('DOMContentLoaded', () => {
        const label = document.createElement('div');
        label.id = 'review-caption';
        label.textContent = 'ENTRANCE  /  CONTACT ACTIONS ARE LIVE';
        Object.assign(label.style, {
          position: 'fixed', inset: '11px 0 auto', marginInline: 'auto', width: 'max-content',
          padding: '6px 12px', borderRadius: '20px', background: '#302920', color: '#fff8e9',
          font: '600 10px/1.3 Arial,sans-serif', letterSpacing: '.06em', zIndex: 99,
          pointerEvents: 'none', boxShadow: '0 2px 6px #39241224',
        });
        const point = document.createElement('div');
        point.id = 'review-touch';
        Object.assign(point.style, {
          position: 'fixed', width: '21px', height: '21px', opacity: 0, zIndex: 98,
          border: '1.5px solid #765020', borderRadius: '50%', background: '#e6bc6e5e',
          transform: 'translate(-50%,-50%)', pointerEvents: 'none',
        });
        document.body.append(label, point);
      }, { once: true });
    });
    await page.goto(origin + '/card/antonio', { waitUntil: 'domcontentloaded' });
    await page.locator('.poc-card__surface[data-scene-ready]').waitFor();
    const cdp = await context.newCDPSession(page);
    const annotate = text => page.locator('#review-caption').evaluate((el, value) => { el.textContent = value; }, text);
    const finish = page.locator('.poc-card__finish');
    const axis = () => finish.evaluate(el => Number(el.style.getPropertyValue('--depth-x')));
    const run = {};

    await page.locator('.poc-card__surface').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    await annotate('AT REST  /  MARBLE, BEVEL, RAISED CONTROLS');
    await pause(1250);
    await annotate('SIMULATED PHONE TILT  /  WATCH THE ENAMEL');
    const orientation = ({ beta, gamma }) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma }));
    await page.evaluate(orientation, { beta: 25, gamma: 0 });
    await pause(350);
    for (let step = 0; step <= 70; step++) {
      const phase = step / 70 * 2 * Math.PI;
      const value = Math.sin(phase);
      await page.evaluate(orientation, { beta: 25 + 15 * value, gamma: 25 * value });
      if (step === 18) run.right = await axis();
      if (step === 55) run.left = await axis();
      await pause(44);
    }
    assert(run.right > .5 && run.left < -.5, JSON.stringify(run));
    await pause(450);

    async function press(target) {
      const box = await target.boundingBox();
      const x = box.x + box.width * .78;
      const y = box.y + box.height * .55;
      const marker = page.locator('#review-touch');
      await marker.evaluate((el, point) => {
        Object.assign(el.style, { opacity: 1, left: point.x + 'px', top: point.y + 'px' });
      }, { x, y });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y }] });
      await pause(240);
      const travel = await target.locator('.poc-card__face').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await marker.evaluate(el => { el.style.opacity = '0'; });
      return travel;
    }
    await annotate('TOUCH  /  SAVE CONTACT');
    await pause(360);
    const download = page.waitForEvent('download');
    run.enamelTravel = await press(page.getByRole('link', { name: 'Save Contact' }));
    run.download = (await download).suggestedFilename();
    assert(run.enamelTravel >= 2.9 && run.download === 'antonio.vcf');
    await annotate('RELEASE  /  VCARD DOWNLOAD STARTED');
    await pause(940);
    await annotate('TOUCH  /  SHARE WITH CLIPBOARD FALLBACK');
    await pause(420);
    const surface = page.locator('.poc-card__surface');
    const geometry = await surface.boundingBox();
    run.shareTravel = await press(page.getByRole('button', { name: 'Share', exact: true }));
    const sheet = page.getByRole('dialog', { name: 'Share Contact' });
    await sheet.getByRole('button', { name: 'Copy Link', exact: true }).tap();
    await sheet.getByRole('status').filter({ hasText: 'Link copied' }).waitFor();
    run.clipboard = await page.evaluate(() => navigator.clipboard.readText());
    assert(run.shareTravel >= 1.9 && run.clipboard === 'https://plumbersoncallcorp.com/card/antonio');
    run.shareFeedbackKeepsCardInPlace = JSON.stringify(await surface.boundingBox()) === JSON.stringify(geometry);
    assert(run.shareFeedbackKeepsCardInPlace);
    await pause(1350);
    await context.close();
    await video.saveAs(path.resolve('evidence/sculpted-review.webm'));
    await fs.writeFile('evidence/sculpted-recording-checks.json', JSON.stringify(run, null, 2));
    console.log(JSON.stringify(run));
  } finally {
    await browser.close();
  }
}

capture().catch(error => { console.error(error); process.exitCode = 1; });
