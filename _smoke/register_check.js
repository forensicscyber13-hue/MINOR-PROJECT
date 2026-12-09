const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:9001/register', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('img[src="/logo-mark.png"]', { timeout: 30000 });
  const logoOk = await page.evaluate(() => {
    const img = document.querySelector('img[src="/logo-mark.png"]');
    return !!img && img.complete && img.naturalWidth > 0;
  });
  const text = (await page.evaluate(() => document.body.innerText)).toLowerCase();
  const noCreds = !text.includes('admin@123');
  console.log('register logo:', logoOk ? 'PASS' : 'FAIL');
  console.log('register no demo creds:', noCreds ? 'PASS' : 'FAIL');
  console.log('page errors:', errors.length === 0 ? 'PASS (0)' : 'FAIL ' + errors.join('|'));
  await browser.close();
  process.exit(logoOk && noCreds && errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
