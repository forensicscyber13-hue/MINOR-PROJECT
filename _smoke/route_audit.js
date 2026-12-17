/* Audit every frontend route on the live site: console errors + failed requests. */
const { chromium } = require('playwright-core');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

const ROUTES = [
  '/dashboard', '/cases', '/evidence', '/anti-trace', '/threat-replay',
  '/evidence-fusion', '/investigation', '/audit', '/settings',
  '/access-management',
];

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const failed = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => consoleErrors.push('PAGEERROR: ' + String(e).slice(0, 300)));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`);
  });

  // ---- login ----
  await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1200);
  // dismiss cookie consent overlay if it blocks the page
  const accept = page.locator('button:has-text("Accept")');
  if (await accept.count()) { await accept.first().click().catch(() => {}); await page.waitForTimeout(500); }
  await page.fill('input[name=username], input[autocomplete=username], input[type=text]', 'admin');
  await page.fill('input[type=password]', 'Admin@123');
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !/login/.test(u.toString()), { timeout: 30000 }).catch(() => {});
  console.log('logged in ->', page.url());
  // A failed login (dead network, bad creds) would otherwise silently audit
  // the login page for every route and still exit 0 — refuse to report on it.
  if (/login/.test(page.url())) {
    console.error('FATAL: login did not complete — still on ' + page.url());
    process.exit(1);
  }

  for (const route of ROUTES) {
    consoleErrors.length = 0;
    failed.length = 0;
    let ok = true;
    try {
      await page.goto(BASE + route, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(2500);
    } catch (e) {
      ok = false;
      console.log(`\n=== ${route} NAV FAIL: ${String(e).slice(0, 150)}`);
    }
    const info = await page.evaluate(() => {
      const txt = document.body.innerText.replace(/\s+/g, ' ');
      const btns = [...document.querySelectorAll('button, a[role=button]')]
        .map((b) => b.innerText.trim()).filter(Boolean).slice(0, 30);
      const canvases = document.querySelectorAll('canvas').length;
      const emptyStates = txt.match(/no (data|cases|evidence|records|results)[^.]*/i);
      return {
        h1: (document.querySelector('h1, h2') || {}).innerText || '',
        len: txt.length,
        snippet: txt.slice(0, 260),
        btns, canvases,
        empty: emptyStates ? emptyStates[0].slice(0, 100) : null,
        hasErr: /something went wrong|failed to fetch|API base URL is not configured|cannot read|undefined/i.test(txt),
      };
    });
    console.log(`\n=== ${route} ${ok ? '' : '(nav failed)'}`);
    console.log('  h1:', JSON.stringify(info.h1), '| textLen:', info.len, '| canvases:', info.canvases);
    console.log('  buttons:', JSON.stringify(info.btns));
    if (info.empty) console.log('  empty-state:', JSON.stringify(info.empty));
    if (info.hasErr) console.log('  ** ERROR TEXT ON PAGE:', JSON.stringify(info.snippet));
    if (consoleErrors.length) console.log('  consoleErrors:', JSON.stringify(consoleErrors.slice(0, 5)));
    if (failed.length) console.log('  failedRequests:', JSON.stringify([...new Set(failed)].slice(0, 8)));
    if (!consoleErrors.length && !failed.length && !info.hasErr && info.len > 300) console.log('  -> CLEAN');
  }

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
