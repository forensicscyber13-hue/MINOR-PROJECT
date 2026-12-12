/* Measure auth form geometry vs cookie banner at 390x844. */
const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();

  for (const p of ['/login', '/register', '/reset-password']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(1000);
    const m = await page.evaluate(() => {
      const btn = document.querySelector('button[type=submit]');
      const card = btn ? btn.closest('div[class*="card"], form')?.parentElement : null;
      const cardEl = card || btn?.parentElement;
      const banner = document.querySelector('[class*="pointer-events-auto"]');
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), h: Math.round(b.height) }; };
      const br = r(banner);
      const fr = r(cardEl);
      const over = fr && br ? !(fr.b < br.t || fr.t > br.b) : null;
      return { form: fr, btn: r(btn), banner: br, formOverlapsBanner: over, pageScrollable: document.documentElement.scrollHeight > innerHeight + 2 };
    });
    console.log(p, JSON.stringify(m));
  }

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
