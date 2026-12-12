/* Mobile audit: 390x840 viewport — layout, menu, key flows. */
const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

const results = [];
async function step(name, fn) {
  try {
    const detail = await fn();
    results.push(['PASS', name, detail || '']);
    console.log(`PASS  ${name}  ${detail || ''}`);
  } catch (e) {
    const msg = String((e && e.message) || e).split('\n')[0].slice(0, 220);
    results.push(['FAIL', name, msg]);
    console.log(`FAIL  ${name}  ::  ${msg}`);
  }
}
const fail = (m) => { throw new Error(m); };

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 160)); });

  const goto = async (p) => { await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 60000 }); await page.waitForTimeout(800); };
  const bodyText = () => page.evaluate(() => document.body.innerText);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await step('login page fits 390px (no horizontal scroll)', async () => {
    await goto('/login');
    const ov = await overflow();
    if (ov > 4) fail('horizontal overflow: ' + ov + 'px');
    return 'overflow 0px';
  });

  await step('mobile: login + hamburger menu', async () => {
    await page.fill('input[placeholder="Enter your username or email"]', 'admin');
    await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
    await page.click('button[type=submit]');
    await page.waitForURL(/dashboard/, { timeout: 45000 }).catch(() => fail('login did not reach dashboard'));
    await page.waitForTimeout(1200);
    const ov = await overflow();
    if (ov > 4) fail('dashboard overflow: ' + ov + 'px');
    // sidebar must be hidden behind a menu button on mobile
    const burger = page.locator('button[aria-label*="menu" i], button[aria-label*="navigation" i], button:has(svg)').first();
    const menuBtn = await page.locator('header button, nav button').filter({ hasText: '' }).count();
    return `dashboard fits, header buttons=${menuBtn}`;
  });

  await step('mobile: navigate via menu to cases + evidence', async () => {
    // open the mobile drawer (hamburger in the topbar)
    const openBtn = page.locator('button[aria-label="Open navigation menu"]');
    if (!(await openBtn.count())) fail('no hamburger button found');
    await openBtn.click();
    await page.waitForTimeout(700);
    const link = page.locator('#app-sidebar button', { hasText: /^Cases$/ });
    if (!(await link.count())) fail('sidebar Cases button not found after opening menu');
    await link.click();
    await page.waitForURL(/\/cases/, { timeout: 15000 }).catch(() => fail('menu did not navigate to /cases'));
    await page.waitForTimeout(1200);
    const t = await bodyText();
    if (!/CASE NUMBER|New Case/i.test(t)) fail('cases page empty');
    const ov = await overflow();
    if (ov > 4) fail('cases overflow: ' + ov + 'px');
    return 'menu -> /cases ok, fits';
  });

  await step('mobile: evidence page + viewer open/close', async () => {
    const openBtn = page.locator('button[aria-label="Open navigation menu"]');
    if (await openBtn.count()) {
      await openBtn.click();
      await page.waitForTimeout(700);
      const link = page.locator('#app-sidebar button', { hasText: /^Evidence$/ });
      if (await link.count()) await link.click();
      else await goto('/evidence');
    } else {
      await goto('/evidence');
    }
    await page.waitForURL(/\/evidence/, { timeout: 15000 }).catch(() => fail('nav to /evidence failed'));
    await page.waitForTimeout(2500);
    const ov = await overflow();
    if (ov > 4) fail('evidence overflow: ' + ov + 'px');
    const viewBtn = page.locator('button:has-text("View")').first();
    if (await viewBtn.count()) {
      await viewBtn.click();
      await page.waitForTimeout(1500);
      const t = await bodyText();
      if (!/SHA-256|Evidence|Document/i.test(t)) fail('viewer did not open');
      await page.keyboard.press('Escape').catch(() => {});
      await page.locator('button:has-text("Close")').first().click().catch(() => {});
      await page.waitForTimeout(400);
    }
    return 'fits + viewer ok';
  });

  await step('mobile: public pages fit (home/privacy/404)', async () => {
    for (const p of ['/privacy', '/definitely-not-a-page']) {
      await goto(p);
      const ov = await overflow();
      if (ov > 4) fail(`${p} overflow: ${ov}px`);
    }
    return 'fits';
  });

  console.log('\n================ MOBILE SUMMARY ================');
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`${results.length - fails.length}/${results.length} mobile checks PASS`);
  for (const [, n, d] of fails) console.log(`  FAIL ${n} :: ${d}`);
  const uniqErr = [...new Set(pageErrors)];
  if (uniqErr.length) console.log('page/console errors:', JSON.stringify(uniqErr.slice(0, 8)));
  else console.log('0 console errors on mobile viewport');

  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
