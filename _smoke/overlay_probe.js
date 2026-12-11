const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const fixed = [...document.querySelectorAll('div')].filter((d) => {
      const s = getComputedStyle(d);
      return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden';
    });
    return fixed.map((d) => ({
      cls: (d.className || '').toString().slice(0, 140),
      z: getComputedStyle(d).zIndex,
      text: (d.innerText || '').replace(/\s+/g, ' ').slice(0, 220),
      buttons: [...d.querySelectorAll('button,a')].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 8),
    }));
  });
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
