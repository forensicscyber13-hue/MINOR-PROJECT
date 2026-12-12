/* Screenshot the LOF/LOT section and a chapter transition. */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const HTML = 'file:///' + path.resolve(__dirname, 'preview.htm').replace(/\\/g, '/');
const OUT = path.resolve(__dirname, 'preview_shots');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.goto(HTML, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1500);

  // LOF section
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('h1,h2,p,div')];
    const t = els.find((e) => e.textContent.trim().startsWith('LIST OF FIGURES'));
    if (t) t.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'fix_lof.png') });
  console.log('shot: LOF');

  // chapter 4 transition (previously blank page)
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('h1,h2,p,div')];
    const t = els.find((e) => e.textContent.trim() === 'CHAPTER 4: LITERATURE REVIEW');
    if (t) t.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollBy(0, -400));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'fix_ch4.png') });
  console.log('shot: ch4 transition');

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
