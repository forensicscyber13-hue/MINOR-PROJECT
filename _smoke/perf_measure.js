/* Page-load performance measurement: first paint + per-route navigation timing. */
const { chromium } = require('playwright-core');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

const fmt = (n) => Math.round(n) + 'ms';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  // ---- cold first load of /login (fresh cache) ----
  const t0 = Date.now();
  await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 90000 });
  const loadMs = Date.now() - t0;
  await page.waitForSelector('input[type=password]', { timeout: 30000 });
  const readyMs = Date.now() - t0;
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const res = performance.getEntriesByType('resource');
    const js = res.filter((r) => r.name.endsWith('.js'));
    const total = res.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
    return {
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
      loadEvent: Math.round(nav.loadEventEnd || 0),
      jsCount: js.length,
      jsTransferKB: Math.round(js.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) / 1024),
      totalTransferKB: Math.round(total / 1024),
    };
  });
  console.log(`FIRST /login: wall=${fmt(loadMs)} interactive=${fmt(readyMs)} dcl=${fmt(timing.domContentLoaded)} load=${fmt(timing.loadEvent)} js=${timing.jsCount} files/${timing.jsTransferKB}KB total=${timing.totalTransferKB}KB`);

  // ---- login ----
  await page.fill('input[placeholder="Enter your username or email"]', 'admin');
  await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
  const t1 = Date.now();
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 60000 });
  await page.waitForSelector('h1', { timeout: 30000 });
  console.log(`LOGIN -> dashboard: ${fmt(Date.now() - t1)}`);
  const accept = page.locator('button:has-text("Accept")');
  if (await accept.count()) await accept.first().click();

  // ---- per-route navigation timing (sidebar clicks) ----
  const routes = [
    ['Cases', '/cases'],
    ['Evidence', '/evidence'],
    ['AntiTrace', '/anti-trace'],
    ['ThreatReplay', '/threat-replay'],
    ['EvidenceFusion', '/evidence-fusion'],
    ['Investigation', '/investigation'],
    ['Audit Log', '/audit'],
    ['Dashboard', '/dashboard'],
  ];
  for (const [label, path] of routes) {
    const t = Date.now();
    await page.click(`nav button:has-text("${label}")`);
    await page.waitForFunction((p) => location.pathname === p, path, { timeout: 30000 });
    // wait until the page's h1 appears (content actually rendered)
    await page.waitForSelector('main h1', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(300);
    console.log(`NAV ${label}: ${fmt(Date.now() - t)}`);
  }

  // ---- did the heavy chunks actually stay lazy? ----
  const heavy = await page.evaluate(() =>
    performance.getEntriesByType('resource')
      .filter((r) => /plotly|cytoscape/.test(r.name))
      .map((r) => r.name.split('/').pop() + '@' + Math.round(r.startTime) + 'ms')
  );
  console.log('heavy chunks fetched: ' + (heavy.length ? heavy.join(', ') : 'NONE'));

  const jsAll = await page.evaluate(() => {
    const res = performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js'));
    return { count: res.length, kb: Math.round(res.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) / 1024) };
  });
  console.log(`session JS total: ${jsAll.count} files / ${jsAll.kb}KB`);

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
