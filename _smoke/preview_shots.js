/* Render the Word HTML export and screenshot representative sections. */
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

  const total = await page.evaluate(() => document.body.scrollHeight);
  console.log('page height:', total);

  // capture evenly spaced slices so gaps are visible
  const slices = 8;
  for (let i = 0; i < slices; i++) {
    const y = Math.round((total - 1200) * (i / (slices - 1)));
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `slice_${i}_y${y}.png`) });
    console.log('shot', i, 'y=' + y);
  }
  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
