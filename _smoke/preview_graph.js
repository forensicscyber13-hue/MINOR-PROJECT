/* Visual check of the upgraded EvidenceFusion graph (local dist-test + live API). */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'http://127.0.0.1:9001';
const OUT = path.resolve(__dirname, 'graph_shots');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300));
  });
  page.on('requestfailed', (r) =>
    console.log('REQFAIL', r.failure()?.errorText, r.url().slice(0, 160))
  );
  page.on('response', (r) => {
    if (r.status() >= 400) console.log('HTTP', r.status(), r.url().slice(0, 160));
  });

  const shot = (n) => page.screenshot({ path: path.join(OUT, n) });

  await page.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.fill('input[placeholder="Enter your username or email"]', 'admin');
  await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 45000 });

  const accept = page.locator('button:has-text("Accept")');
  if (await accept.count()) await accept.first().click();

  await page.goto(BASE + '/evidence-fusion', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForSelector('canvas', { timeout: 30000 });
  await page.waitForTimeout(6000); // let the structure pass + cose settle

  const stats = await page.locator('span:has-text("nodes")').first().textContent().catch(() => '');
  console.log('STATS:', (stats || '').trim());
  const chips = await page.locator('button[aria-pressed]').allTextContents();
  console.log('CHIPS:', chips.join(' | '));
  await shot('g1_initial.png');

  // hover sweep until the detail card appears
  const box = await page.locator('canvas').first().boundingBox();
  let found = { x: 0, y: 0 };
  outer: for (let gx = 1; gx <= 7; gx++) {
    for (let gy = 1; gy <= 5; gy++) {
      const x = box.x + (box.width * gx) / 8;
      const y = box.y + (box.height * gy) / 6;
      await page.mouse.move(x, y);
      await page.waitForTimeout(200);
      if (await page.locator('text=connection').count()) {
        found = { x, y };
        break outer;
      }
    }
  }
  await page.waitForTimeout(300);
  await shot('g2_hover.png');
  console.log('hover card found:', found.x > 0);

  if (found.x > 0) {
    await page.mouse.click(found.x, found.y);
    await page.waitForTimeout(500);
    await shot('g3_pinned.png');
    const close = page.locator('[aria-label="Close details"]');
    if (await close.count()) await close.first().click();
  }

  // turn on every node type (findings + techniques are off by default)
  const chipButtons = page.locator('button[aria-pressed]');
  const n = await chipButtons.count();
  for (let i = 0; i < n; i++) {
    const b = chipButtons.nth(i);
    if ((await b.getAttribute('aria-pressed')) === 'false') {
      await b.click();
      await page.waitForTimeout(400);
    }
  }
  await page.waitForTimeout(6000);
  const allStats = await page.locator('span:has-text("nodes")').first().textContent().catch(() => '');
  console.log('ALL-TYPES STATS:', (allStats || '').trim());
  await shot('g4_all_types.png');

  // layout switcher
  await page.selectOption('#fusion-layout', 'concentric');
  await page.waitForTimeout(2500);
  await shot('g5_radial.png');
  await page.selectOption('#fusion-layout', 'breadthfirst');
  await page.waitForTimeout(2500);
  await shot('g6_hierarchy.png');
  await page.selectOption('#fusion-layout', 'cose');
  await page.waitForTimeout(3000);

  // zoom controls
  await page.click('[aria-label="Zoom in"]');
  await page.waitForTimeout(600);
  await shot('g7_zoomin.png');
  await page.click('[aria-label="Fit graph"]');
  await page.waitForTimeout(900);
  await shot('g8_fit.png');

  // re-correlate (audit contract)
  const btn = page.locator('button:has-text("Re-correlate")');
  await btn.first().click();
  await page.waitForTimeout(9000);
  const canvases = await page.locator('canvas').count();
  console.log('canvas after re-correlate:', canvases);
  if (!canvases) throw new Error('graph canvas gone after recorrelate');
  await shot('g9_recorrelate.png');

  console.log('DONE');
  await browser.close();
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
