const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,devices}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const origin='http://127.0.0.1:3050';
const chromePath=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:chromePath});
 const results=[];
 try {
  for(const condition of [
   {name:'throttled mobile',downKbps:1600,latencyMs:150,cpu:4},
   {name:'slow connection and CPU',downKbps:400,latencyMs:235,cpu:6},
  ]){
   const ctx=await browser.newContext({...devices['Pixel 7'],viewport:{width:390,height:740}});
   const page=await ctx.newPage();
   const cdp=await ctx.newCDPSession(page);
   await cdp.send('Network.enable');
   await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
   await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:condition.latencyMs,downloadThroughput:condition.downKbps*125,uploadThroughput:6250});
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:condition.cpu});
   await page.addInitScript(()=>{
    window.metrics={lcp:0,cls:0,entranceMs:null,frames:[]};
    new PerformanceObserver(list=>{for(const entry of list.getEntries()) window.metrics.lcp=entry.startTime;})
      .observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(list=>{for(const entry of list.getEntries()) if(!entry.hadRecentInput)window.metrics.cls+=entry.value;})
      .observe({type:'layout-shift',buffered:true});
    document.addEventListener('animationstart',event=>{
     if(event.animationName!=='poc-card-arrival')return;
     let last;
     const until=performance.now()+1650;
     const frame=now=>{
      if(last!==undefined)window.metrics.frames.push(now-last);
      last=now;if(now<until)requestAnimationFrame(frame);
     };
     requestAnimationFrame(frame);
    });
    document.addEventListener('animationend', event=>{
     if(event.animationName==='poc-card-arrival')window.metrics.entranceMs=event.elapsedTime*1000;
    });
   });
   assert.equal((await page.goto(origin+'/card/antonio',{waitUntil:'domcontentloaded'})).status(),200);
   const first=page.getByRole('link',{name:'Save Contact'});
   await first.waitFor();
   const firstReachableMs=await page.evaluate(()=>performance.now());
   await page.waitForLoadState('networkidle');
   await page.locator('.poc-card__logo').evaluate(img=>img.decode());
   await page.waitForFunction(()=>window.metrics.entranceMs!==null);
   const sample=await page.evaluate(()=>{
    const {frames, ...detail}=window.metrics;
    return {...detail,sampledFrames:frames.length,
     medianFrameMs:[...frames].sort((a,b)=>a-b)[Math.floor(frames.length/2)] ?? null,
     framesOver50ms:frames.filter(n=>n>50).length,
     resourceTransferBytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)};
   });
   const saved=page.waitForEvent('download');
   await first.tap();
   assert.equal((await saved).suggestedFilename(),'antonio.vcf');
   results.push({...condition,...sample,firstReachableMs,saveContactWorked:true});
   await ctx.close();
  }
 } finally {await browser.close();}
 await fs.writeFile('evidence/approval-performance.json', JSON.stringify(results,null,2));
 console.log(JSON.stringify(results));
})().catch(err=>{console.error(err);process.exitCode=1});
