/* Debug: API key create + delete with full network/dialog logging. */
const { chromium } = require('playwright-core');
const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'http://127.0.0.1:9001';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();

  page.on('dialog', (d) => { console.log('DIALOG', d.type(), JSON.stringify(d.message())); d.accept(); });
  page.on('request', (r) => { if (r.url().includes('api-keys')) console.log('REQ ', r.method(), r.url().replace(BASE, '')); });
  page.on('response', (r) => { if (r.url().includes('api-keys')) console.log('RES ', r.status(), r.request().method(), r.url().replace(BASE, '')); });
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });

  await page.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.fill('input[placeholder="Enter your username or email"]', 'admin');
  await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  console.log('logged in');

  await page.goto(BASE + '/settings', { waitUntil: 'networkidle', timeout: 60000 });
  await page.click('button:has-text("API Keys")');
  await page.waitForTimeout(1500);

  // existing keys?
  const before = await page.evaluate(() => document.body.innerText.match(/Existing Keys[\s\S]{0,400}/)?.[0] || '');
  console.log('EXISTING SECTION:', JSON.stringify(before.slice(0, 300)));

  const name = 'debug' + Date.now().toString().slice(-5);
  await page.fill('input[placeholder="e.g. Production API"]', name);
  await page.click('button:has-text("Create API Key")');
  await page.waitForTimeout(3000);
  const afterCreate = await page.evaluate(() => document.body.innerText);
  console.log('created box shown:', afterCreate.includes('Copy this key now'));

  const btns = await page.getByRole('button', { name: 'Delete', exact: true }).count();
  console.log('exact Delete buttons:', btns);

  if (btns) {
    await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
    await page.waitForTimeout(3000);
  }
  const afterDelete = await page.evaluate(() => document.body.innerText);
  console.log('name still present after delete:', afterDelete.includes(name));
  const err = afterDelete.match(/Failed to delete[^\n]*/);
  if (err) console.log('ERROR SHOWN:', err[0]);

  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
