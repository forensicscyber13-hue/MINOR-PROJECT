/* Debug: what is at the Sign In button's click point on 390x844? */
const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1200);

  const info = await page.evaluate(() => {
    const btn = document.querySelector('button[type=submit]');
    const r = btn.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const at = document.elementFromPoint(cx, cy);
    const banner = document.querySelector('[class*="pointer-events-auto"]');
    const br = banner ? banner.getBoundingClientRect() : null;
    return {
      btn: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      atPoint: at ? (at.tagName + '.' + String(at.className).slice(0, 80)) : null,
      isBtn: at === btn,
      banner: br ? { x: Math.round(br.left), y: Math.round(br.top), w: Math.round(br.width), h: Math.round(br.height) } : null,
      overlaps: br ? !(r.right < br.left || r.left > br.right || r.bottom < br.top || r.top > br.bottom) : false,
    };
  });
  console.log(JSON.stringify(info, null, 2));

  // try the actual click with full error
  try {
    await page.click('button[type=submit]', { timeout: 5000 });
    console.log('CLICK OK');
  } catch (e) {
    console.log('CLICK FAIL:', String(e.message).split('\n').slice(0, 6).join(' | '));
  }

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
