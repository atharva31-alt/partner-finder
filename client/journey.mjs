// Run from client. Never load project .env files or start the production entry point.
import { build } from 'vite';
import { readFileSync } from 'node:fs';
import { deployment } from './deployment.mjs';
import { chromium, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const require = createRequire(resolve('../server/package.json'));
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
process.env.JWT_SECRET = crypto.randomUUID();
process.env.VITE_API_URL = '/api';
process.env.VITE_GOOGLE_CLIENT_ID = '';
process.env.TRUST_PROXY_HOPS = '0';
const dir = resolve('test-results');
mkdirSync(dir, { recursive: true });
let db, server, vite, browser;
let blocking = false;
const errors = [];
try {
  db = await MongoMemoryReplSet.create({
    binary: { version: '8.2.11', downloadDir: resolve('../server/node_modules/.cache/test-mongodb') },
    replSet: { count: 1, ip: '127.0.0.1' },
  });
  await mongoose.connect(db.getUri('journey'));
  const origin = 'http://127.0.0.1:5197';
  process.env.CLIENT_URL = origin;
  const app = require('./app');
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  // Exercise the built client against a separate loopback origin with the real CSP and CORS.
  const web = require('express')();
  const headers = JSON.parse(readFileSync('vercel.json','utf8')).headers[0].headers;
  web.use((req,res,next) => {
    for (const {key,value} of headers) res.set(key,value);
    next();
  });
  const output = resolve(dir,'build');
  web.use(require('express').static(output,{etag:false,lastModified:false}));
  vite = await new Promise(resolve => {
    const s = web.listen(5197,'127.0.0.1',()=>resolve(s));
  });
  process.env.PF_ISOLATED_BUILD = '1';
  const compile = () => build({envDir:false, logLevel:'error', build:{outDir:output}});
  const preview = {VERCEL_ENV:'preview',VITE_API_URL:'https://staging.example.test/api'};
  expect(deployment(preview).policy).toContain("connect-src 'self' https://accounts.google.com https://staging.example.test;");
  for (const url of ['https://*.example','http://remote.example','https://host.example/api?token=x','https://user@host.example','//example.test','/api']) {
    expect(()=>deployment({...preview,VITE_API_URL:url})).toThrow();
  }
  expect(()=>deployment({VERCEL_ENV:'production'})).toThrow();
  expect(deployment({}).baseURL).toBe('/api');
  process.env.VERCEL_ENV='preview';
  process.env.VITE_API_URL='';
  await compile();
  browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
  const setup = await browser.newPage();
  const apiRequests = [];
  setup.on('request',request=>{if(request.url().includes('/api/'))apiRequests.push(request.url());});
  await setup.route('https://**/*',r=>r.abort());
  const response = await setup.goto(origin);
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  await expect(setup.locator('meta[name=robots]')).toHaveAttribute('content','noindex');
  expect(readFileSync(resolve(output,'sports.html'),'utf8')).toContain('content="noindex"');
  expect(readFileSync(resolve(output,'robots.txt'),'utf8')).not.toContain('Sitemap:');
  await expect(setup.getByText('Preview unavailable')).toBeVisible();
  expect(apiRequests).toHaveLength(0);
  await setup.close();
  delete process.env.VERCEL_ENV;
  process.env.VITE_API_URL = 'http://127.0.0.1:'+server.address().port;
  await compile();
  const button = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
  const nav = async (p, route) => {
    await p
      .locator('a[href="#' + route + '"]:visible')
      .first()
      .click();
    await p.waitForURL('**/#' + route);
  };
  async function snap(p, name) {
    await p.locator('#toasts .t').first().waitFor({ state: 'hidden' });
    await p.waitForTimeout(400);
    await p.screenshot({ path: dir + '/' + name + '.png', fullPage: true });
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(excess, name).toBeLessThanOrEqual(0);
    const clipped = await p.locator('.side:visible, .mtop:visible, .side .brand:visible, .mtop .brand:visible')
      .evaluateAll(nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className));
    expect(clipped, name).toEqual([]);
    console.log(name);
  }
  async function register(name, width) {
    const p = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error' && !(blocking && m.text().includes('403')))
        errors.push(m.text().slice(0, 120));
    });
    p.on('response', (r) => {
      if (r.status() >= 400 && !(blocking && r.status() === 403 && r.url().endsWith('/direct')))
        errors.push([r.status(), new URL(r.url()).pathname]);
    });
    p.on('requestfailed', (r) => {
      if (r.url().includes('/api/')) errors.push(r.failure().errorText);
    });
    await p.route('https://**/*', (r) => r.fulfill({ status: 200, body: '', contentType: 'text/css' }));
    await p.goto(origin);
    const policy = await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(policy).toContain(process.env.VITE_API_URL);
    expect(policy).toContain("script-src 'self' https://accounts.google.com");
    expect(policy).not.toContain('onrender.com');
    // Landing background and floating decoration clipping must follow the viewport,
    // not the width of the centered content column.
    for (const testWidth of (width > 900 ? [1920, width] : [width])) {
      await p.setViewportSize({ width: testWidth, height: 850 });
      await expect(p.locator('.lp')).toBeVisible();
      const geometry = await p.locator('.lp').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: document.documentElement.clientWidth,
          overflow: document.documentElement.scrollWidth - innerWidth };
      });
      expect(Math.abs(geometry.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.right - geometry.viewport)).toBeLessThanOrEqual(1);
      expect(geometry.overflow).toBeLessThanOrEqual(0);
    }
    await button(p, 'Register');
    await snap(p, 'registration-' + width);
    for (const [key, value] of Object.entries({
      name,
      username: name.toLowerCase(),
      email: name + '@example.test',
      password: 'isolated-passphrase',
    }))
      await p.getByLabel(key, { exact: true }).fill(value);
    await button(p, 'Create account');
    await p.waitForURL('**/#dashboard');
    return p;
  }
  const a = await register('Riya', 1366);
  await button(a, 'Logout');
  await a.getByLabel('identifier').fill('riya');
  await a.getByLabel('password').fill('isolated-passphrase');
  await button(a, 'Login');
  await nav(a, 'create');
  await button(a, 'Publish invite');
  await expect(a.getByText('Title and venue are required.')).toBeVisible();
  await a.locator('#invite-title').fill('Evening five-a-side');
  await a.locator('#invite-venue').fill('Riverside pitch');
  await button(a, 'Publish invite');
  await expect(a.getByText('Evening five-a-side').first()).toBeVisible();
  const b = await register('Aman', 320);
  await button(b, 'Save');
  await button(b, 'Join');
  await expect(b.getByText('You joined the match')).toBeVisible();
  await b.getByText('Recent activity').click();
  await expect(b.getByText(/Riya posted/)).toBeVisible();
  await snap(b, 'dashboard-mobile');
  await button(b,'Open chat');
  await b.getByLabel('Message',{exact:true}).fill('I will bring the ball.');
  await button(b,'Send');
  await expect(b.getByText('I will bring the ball.',{exact:false})).toBeVisible();
  await nav(b, 'joined');
  await button(b, 'Leave');
  await expect(b.getByText('You left the match')).toBeVisible();
  await mongoose.model('Match').updateOne({title:'Evening five-a-side'}, {time:new Date(Date.now()-60000)});
  await a.reload();
  await nav(a, 'messages');
  await button(a, 'Game chats');
  await expect(a.getByText('I will bring the ball.',{exact:false})).toBeVisible();
  await a.getByLabel('Message',{exact:true}).fill('At the pitch');
  await button(a,'Send');
  await expect(a.getByText('At the pitch',{exact:false})).toBeVisible();
  await nav(b, 'profile');
  await b.getByLabel('Biography').fill('Looking for a weekend game');
  await button(b, 'Tennis');
  await button(b, 'Save profile');
  await expect(b.getByText('Profile saved')).toBeVisible();
  for (const path of ['partner-finder-favicon.png', 'partner-finder-og-image.png']) {
    await b.locator('input[type=file]').setInputFiles('public/' + path);
    await button(b, 'Save photo');
    await expect(b.getByText('Save photo')).toHaveCount(0);
  }
  await snap(b, 'profile-mobile');
  await nav(a, 'dashboard');
  await snap(a, 'dashboard-desktop');
  await button(a,'Sports guide');
  await a.getByLabel('Ask the sports guide').fill('Explain how to join');
  await button(a,'Ask');
  await expect(a.getByText(/Open the Dashboard/)).toBeVisible();
  await button(a,'Close');
  for (const p of [a, b]) {
    await nav(p, 'discover');
    await button(p, 'View profile');
    await button(p, 'Close');
    await button(p, 'Like');
    await p.waitForTimeout(750);
  }
  await button(b, 'View my matches');
  await nav(a, 'messages');
  await button(a,'Players');
  await a.getByRole('button', { name: /Aman/ }).click();
  await a.getByLabel('Private message').fill('Tennis on Saturday?');
  await button(a, 'Send');
  await expect(a.getByText(/· Sent/)).toBeVisible();
  await expect(b.locator('#np')).toHaveCount(0);
  await button(b, 'Notifications');
  await b.getByText(/Riya · 1 unread/).click({ timeout: 12000 });
  await b.getByRole('button', { name: /Riya/ }).click();
  await expect(b.locator('article')).toContainText('Tennis on Saturday?');
  await b.getByLabel('Private message').fill('Yes, 9 works for me.');
  await button(b, 'Send');
  await expect(a.locator('article').last()).toContainText('9 works', { timeout: 10000 });
  await snap(a, 'messages-desktop');
  await snap(b, 'messages-mobile');
  for (const width of [390, 768, 1024]) {
    await b.setViewportSize({ width, height: 850 });
    await snap(b, 'inbox-' + width);
  }
  await b.setViewportSize({ width: 320, height: 850 });
  await nav(b, 'discover');
  await button(b, 'My matches');
  blocking = true;
  b.once('dialog', (d) => d.accept());
  await button(b, 'Block');
  await expect(b.getByText('No matches yet')).toBeVisible();
  await expect(a.locator('.thread')).toHaveCount(0, { timeout: 10000 });
  await nav(b,'profile');
  await b.getByText('Blocked players',{exact:true}).click();
  await button(b,'Unblock');
  await expect(b.getByText('No blocked players.')).toBeVisible();
  await nav(b,'messages');
  await expect(b.getByText(/Mutual likes unlock/)).toBeVisible();
  await nav(b,'discover');
  await expect(b.getByRole('button',{name:'Like',exact:true})).toBeVisible();
  // Separate browser identity fixture. No external accounts or production keys.
  const audience='1234-isolated.apps.googleusercontent.com';
  process.env.VITE_GOOGLE_CLIENT_ID=audience;
  process.env.GOOGLE_CLIENT_ID=audience;
  const {publicKey, privateKey}=require('node:crypto').generateKeyPairSync('rsa',{modulusLength:2048});
  const {OAuth2Client}=require('google-auth-library');
  OAuth2Client.prototype.getFederatedSignonCertsAsync=async()=>({
    certs:{test:publicKey.export({format:'pem',type:'spki'})}
  });
  const credential=require('jsonwebtoken').sign({
    sub:'browser-fixture',iss:'https://accounts.google.com',aud:audience,name:'Taylor',
    email:'taylor@example.test',email_verified:true
  },privateKey,{algorithm:'RS256',keyid:'test',expiresIn:600});
  await compile();
  const google=await browser.newPage();
  google.setDefaultTimeout(8000);
  await google.route('https://**/*',route=>route.fulfill({body:'',contentType:'text/css'}));
  await google.route('https://accounts.google.com/gsi/client*',route=>route.fulfill({
    contentType:'application/javascript',
    body:`window.google={accounts:{id:{
      initialize(options){this.options=options},
      renderButton(container){
        if(this.options.client_id!==${JSON.stringify(audience)})throw Error('Incorrect audience');
        const button=document.createElement('button');
        button.textContent='Test Google sign-in';
        button.onclick=()=>{
          const callback=this.options.callback;
          callback({credential:${JSON.stringify(credential)}});
          callback({credential:${JSON.stringify(credential)}});
        };
        container.append(button);
      },cancel(){}
    }}};`
  }));
  let probes=0, posts=0, phase='offline';
  let releaseWake;
  const wakeGate=new Promise(resolve=>{releaseWake=resolve});
  await google.route('**/api/health',async route=>{
    probes++;
    expect(route.request().method()).toBe('GET');
    expect(route.request().postData()).toBeNull();
    expect(route.request().headers().authorization).toBeUndefined();
    if(phase==='overlap')await wakeGate;
    if(phase==='offline'||(phase==='rapid' && probes<=4))return route.abort();
    if(phase==='cold' && probes===1)return route.fulfill({
      status:503,headers:{'Access-Control-Allow-Origin':origin},json:{}
    });
    if(phase==='cold')await new Promise(resolve=>setTimeout(resolve,17000));
    await route.continue();
  });
  await google.route('**/api/auth/google',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    posts++;
    if(phase==='conflict')return route.fulfill({
      status:409,headers:{'Access-Control-Allow-Origin':origin},json:{message:'Use the original sign-in method.'}
    });
    await route.continue();
  });
  await google.goto(origin);
  await expect.poll(()=>probes).toBe(1);
  expect(posts).toBe(0);
  await google.context().setOffline(true);
  await expect.poll(()=>google.evaluate(()=>navigator.onLine)).toBe(false);
  await button(google,'Test Google sign-in');
  await expect(google.getByText(/Check your connection and try again/)).toBeVisible({timeout:14000});
  expect([probes,posts]).toEqual([1,0]);
  await google.context().setOffline(false);
  await expect.poll(()=>google.evaluate(()=>navigator.onLine)).toBe(true);
  phase='conflict';
  probes=0;
  await button(google,'Test Google sign-in');
  await expect(google.getByText('Use the original sign-in method.')).toBeVisible();
  expect([probes,posts]).toEqual([1,1]);
  phase='cold';
  probes=posts=0;
  await button(google,'Test Google sign-in');
  await expect(google.getByText(/Starting the server/)).toBeVisible();
  await expect(google.getByRole('button',{name:'Test Google sign-in'})).toHaveCount(0);
  expect(posts).toBe(0);
  await expect(google.getByRole('heading',{name:/Hey Taylor/i})).toBeVisible({timeout:30000});
  expect([probes,posts]).toEqual([2,1]);
  console.log('Cold login, bounded offline retries, conflict and duplicate callback checks passed');
  phase='warm';
  probes=posts=0;
  await google.evaluate(()=>sessionStorage.removeItem('pf_token'));
  const readyResponse=google.waitForResponse(r=>r.url().endsWith('/api/health')&&r.ok());
  await google.goto(origin);
  await readyResponse;
  expect([probes,posts]).toEqual([1,0]);
  await button(google,'Test Google sign-in');
  await expect(google.getByRole('heading',{name:/Hey Taylor/i})).toBeVisible();
  expect([probes,posts]).toEqual([1,1]);
  phase='overlap';
  probes=posts=0;
  await google.evaluate(()=>sessionStorage.removeItem('pf_token'));
  await google.goto(origin);
  await expect.poll(()=>probes).toBe(1);
  await button(google,'Test Google sign-in');
  await expect(google.getByText(/Starting the server/)).toBeVisible();
  expect([probes,posts]).toEqual([1,0]);
  releaseWake();
  await expect(google.getByRole('heading',{name:/Hey Taylor/i})).toBeVisible();
  expect([probes,posts]).toEqual([1,1]);
  await google.reload();
  await expect(google.getByRole('heading',{name:/Hey Taylor/i})).toBeVisible();
  expect([probes,posts]).toEqual([1,1]);
  console.log('Early wake-up, in-flight reuse, warm reuse and session restore passed');
  phase='rapid';
  probes=posts=0;
  await google.evaluate(()=>sessionStorage.removeItem('pf_token'));
  await google.goto(origin);
  await button(google,'Test Google sign-in');
  await expect(google.getByRole('heading',{name:/Hey Taylor/i})).toBeVisible({timeout:25000});
  expect([probes,posts]).toEqual([5,1]);
  await google.close();
  expect(errors).toEqual([]);
  console.log('Browser journeys completed');
} finally {
  console.log('Browser diagnostics', errors);

  await browser?.close();
  await vite?.close();
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
}
