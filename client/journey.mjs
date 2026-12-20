// Run from client. Never load project .env files or start the production entry point.
import { createServer } from 'vite';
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
  vite = await createServer({
    envDir: false,
    server: {
      host: '127.0.0.1',
      port: 5197,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:' + server.address().port },
    },
  });
  await vite.listen();
  browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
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
  expect(errors).toEqual([]);
  console.log('Browser journeys completed');
} finally {
  console.log('Browser diagnostics', errors);
  for (const p of browser?.contexts().flatMap((c) => c.pages()) || [])
    console.log(new URL(p.url()).hash, (await p.locator('body').innerText()).slice(-230));
  await browser?.close();
  await vite?.close();
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
}
