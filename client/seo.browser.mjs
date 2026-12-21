import { chromium, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const express = createRequire(import.meta.url)('../server/node_modules/express');
const app = express();
const dir = process.argv[2] || 'dist';
const baseline = dir.endsWith('/before');
app.get('/sports', (req,res)=>res.sendFile('sports.html',{root:dir}));
app.use(express.static(dir,{extensions:['html']}));
app.use((req,res)=>res.status(404).sendFile('404.html',{root:dir}));
const server = app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const baseURL = 'http://127.0.0.1:'+server.address().port;
const browser = await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
try {
  if (!baseline) {
    const urls = [...readFileSync(dir+'/sitemap.xml','utf8').matchAll(/<loc>(.*?)<\/loc>/g)];
    const page = await browser.newPage({baseURL,javaScriptEnabled:false});
    for (const width of [320,390,768,1366]) {
      await page.setViewportSize({width,height:800});
      for(const [,url] of urls){
        const response = await page.goto(new URL(url).pathname);
        expect(response.status()).toBe(200);
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',url);
        expect(await page.evaluate(async()=>{
          await document.fonts.ready;
          return document.documentElement.scrollWidth-window.innerWidth;
        }),url+' at '+width).toBeLessThanOrEqual(1);
      }
    }
    expect((await page.goto('/unknown-route')).status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('Page not found');
    await page.close();
  }
  const page = await browser.newPage({baseURL,viewport:{width:390,height:844}});
  await page.route('https://**/*',r=>r.abort());
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    window.events=[];
    new PerformanceObserver(list=>{
      for(const e of list.getEntries()) if(e.interactionId) window.events.push(e.duration);
    }).observe({type:'event',durationThreshold:16});
  });
  await page.goto('/');
  for(const name of ['Register','Login','Register','Login']){
    await page.getByRole('button',{name,exact:true}).first().click();
    await expect(page.locator('.acard h2')).toHaveText(name==='Login'?'Welcome back':'Create your account');
  }
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  console.log(dir,await page.evaluate(()=>({load:performance.getEntriesByType('navigation')[0].loadEventEnd,events:window.events})));
  if (!baseline) {
    await page.goto('/sports/tennis');
    await page.locator('a[href="/#register"]').click();
    await expect(page.locator('.acard h2')).toHaveText('Create your account');
    await page.goto('/about');
    await page.locator('a[href="/#login"]').click();
    await expect(page.locator('.acard h2')).toHaveText('Welcome back');
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
  server.close();
}
