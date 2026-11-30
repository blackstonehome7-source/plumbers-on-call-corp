const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const origin = process.env.CARD_ORIGIN || 'http://127.0.0.1:3054';
const url = origin + '/card/antonio';
const email = 'contact@plumbersoncallcorp.com';
const mailto = 'mailto:' + email;
const chromiumOptions = {
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
};

async function review(browser, profile, viewport, physicalClipboard) {
  const context = await browser.newContext({ ...profile, viewport, screen: viewport });
  if (physicalClipboard) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage();
  const trigger = page.getByRole('link', { name: 'Email Antonio Abdallah', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Email Antonio Abdallah', exact: true });
  const copy = dialog.getByRole('button', { name: 'Copy email address' });
  const close = dialog.getByRole('button', { name: 'Close email sheet' });
  const field = dialog.getByLabel('Email address');
  const status = dialog.getByRole('status');
  const geo = async () => ({
    card: await page.locator('.poc-card__surface').boundingBox(),
    logo: await page.locator('.poc-card__logo').boundingBox(),
  });
  const afterClose = () => page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Email Antonio Abdallah');
  try {
    assert.equal((await page.goto(url)).status(), 200);
    await page.locator('.poc-card__surface').evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
    await page.locator('.poc-card__logo').evaluate(el => el.decode());
    const baseline = await geo();
    const store = page.getByRole('button', { name: 'Website Coming Soon' });
    assert(await store.isDisabled());
    assert.equal(await store.getAttribute('href'), null);
    assert.equal(await trigger.getAttribute('href'), mailto);
    await trigger.tap();
    await dialog.waitFor();
    assert.deepEqual(await geo(), baseline);
    assert(await close.evaluate(el => document.activeElement === el));
    assert.equal(await field.inputValue(), email);
    assert.equal(await dialog.getByRole('link', { name: 'Email', exact: true }).getAttribute('href'), mailto);
    const gmail = new URL(await dialog.getByRole('link', { name: 'Gmail', exact: true }).getAttribute('href'));
    assert.equal(gmail.origin, 'https://mail.google.com');
    assert.equal(gmail.pathname, '/mail/');
    assert.equal(gmail.searchParams.get('view'), 'cm');
    assert.equal(gmail.searchParams.get('to'), email);

    if (!physicalClipboard) {
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async value => { window.emailReviewCopied = value; } },
      }));
    }
    await copy.tap();
    await status.filter({ hasText: 'Email address copied.' }).waitFor();
    assert.equal(await page.evaluate(physical => physical ? navigator.clipboard.readText() : window.emailReviewCopied, physicalClipboard), email);
    assert.deepEqual(await geo(), baseline);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    await afterClose();

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = () => false;
    });
    await trigger.tap();
    await copy.tap();
    await status.filter({ hasText: 'Address selected.' }).waitFor();
    assert(await field.evaluate(el => document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length));
    await close.tap();
    await dialog.waitFor({state: 'hidden'});
    await afterClose();

    await page.evaluate(() => document.addEventListener('click', event => {
      const target = event.target.closest('a');
      if (!target?.classList.contains('poc-email-sheet__option')) return;
      event.preventDefault();
      window.emailReviewDestination = target.href;
    }, { capture: true }));
    for (const [label, destination] of [['Email', mailto], ['Gmail', gmail.href]]) {
      await trigger.tap();
      await dialog.getByRole('link', { name: label, exact: true }).tap();
      await dialog.waitFor({state: 'hidden'});
      await afterClose();
      assert.equal(await page.evaluate(() => window.emailReviewDestination), destination);
      assert.deepEqual(await geo(), baseline);
    }

    await trigger.tap();
    await page.touchscreen.tap(12, 38);
    await dialog.waitFor({state: 'hidden'});
    await afterClose();
    assert.deepEqual(await geo(), baseline);
    return { viewport, baseline, noCardOrLogoMovement: true, copy: physicalClipboard ? 'read browser clipboard' : 'Clipboard API stub', selectedOnDenial: true, dismissFocus: true, nativeAndWebDestinationsIntercepted: true, websiteDisabled: true };
  } finally {
    await context.close();
  }
}

(async () => {
  const chrome = await chromium.launch(chromiumOptions);
  const safari = await webkit.launch();
  try {
    const result = [
      await review(chrome, devices['Pixel 7'], {width: 390, height: 740}, true),
      await review(safari, devices['iPhone 13'], {width: 320, height: 568}, false),
    ];
    const staticPage = await safari.newPage({ ...devices['iPhone 13'], javaScriptEnabled: false });
    assert.equal((await staticPage.goto(url)).status(), 200);
    assert.equal(await staticPage.getByRole('link', { name: 'Email Antonio Abdallah', exact: true }).getAttribute('href'), mailto);
    await fs.writeFile('evidence/email-review.json', JSON.stringify({ result, noScriptMailto: true }, null, 2));
    console.log(JSON.stringify(result));
  } finally {
    await Promise.all([chrome.close(), safari.close()]);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
