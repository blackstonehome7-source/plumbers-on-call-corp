const fs = require('node:fs/promises');
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const endpoints = {
  baseline: process.env.BASELINE_ORIGIN || 'http://127.0.0.1:3049',
  candidate: process.env.CARD_ORIGIN || 'http://127.0.0.1:3050',
};
const profile = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const median = list => [...list].sort((a,b) => a-b)[Math.floor(list.length/2)];

(async () => {
  const browser = await chromium.launch({
    headless:true, executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  });
  const results = {
    conditions: { viewport:profile.viewport, engine:browser.version(), downMbps:1.6, latencyMs:150, cpuSlowdown:4, samplesPerVersion:3, cache:'cold browser cache. The local server warmed up before measurement.' },
    baseline: [], candidate: [],
  };
  try {
    for (let run = 0; run < 3; run++) {
      for (const [name, origin] of Object.entries(endpoints)) {
        const ctx = await browser.newContext(profile);
        const page = await ctx.newPage();
        const session = await ctx.newCDPSession(page);
        await session.send('Network.enable');
        await session.send('Network.setCacheDisabled', { cacheDisabled:true });
        await session.send('Network.emulateNetworkConditions', { offline:false, latency:150, downloadThroughput:200000, uploadThroughput:90000 });
        await session.send('Emulation.setCPUThrottlingRate', { rate:4 });
        await page.addInitScript(() => {
          window.lab = { lcpMs:0, cls:0, entranceMs:null };
          new PerformanceObserver(list => {
            for (const e of list.getEntries()) window.lab.lcpMs = e.startTime;
          }).observe({ type:'largest-contentful-paint', buffered:true });
          new PerformanceObserver(list => {
            for (const e of list.getEntries()) if (!e.hadRecentInput) window.lab.cls += e.value;
          }).observe({ type:'layout-shift', buffered:true });
          document.addEventListener('animationend', e => {
            if (e.animationName === 'poc-card-arrival') window.lab.entranceMs = e.elapsedTime * 1000;
          });
        });
        await page.goto(origin + '/card/antonio', { waitUntil:'networkidle' });
        await page.waitForTimeout(1800);
        results[name].push(await page.evaluate(() => {
          const resources = performance.getEntriesByType('resource');
          const nav = performance.getEntriesByType('navigation')[0];
          return {
            ...window.lab, transferBytes: nav.transferSize + resources.reduce((sum, e) => sum + e.transferSize, 0),
            jsTransferBytes: resources.filter(e => new URL(e.name).pathname.endsWith('.js')).reduce((sum, e) => sum + e.transferSize, 0),
          };
        }));
        await ctx.close();
      }
    }
    results.medians = Object.fromEntries(Object.keys(endpoints).map(name => [
      name, Object.fromEntries(['lcpMs', 'cls', 'transferBytes', 'jsTransferBytes'].map(metric => [
        metric, median(results[name].map(sample => sample[metric])),
      ])),
    ]));
    await fs.writeFile('evidence/performance-comparison.json', JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results.medians));
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
