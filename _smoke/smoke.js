/* Headless smoke test: logo rendering, demo-cred removal, login, evidence View. */
const { chromium } = require('playwright-core');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = 'http://127.0.0.1:9001';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

  // 1. login page loads with favicon + logo
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
  const favicon = await page.getAttribute('link[rel="icon"]', 'href');
  check('favicon link points to logo-mark.png', (favicon || '').includes('logo-mark.png'), favicon);

  await page.waitForSelector('input[name="username"]', { timeout: 30000 });
  const logoOk = await page.evaluate(() => {
    const img = document.querySelector('img[src="/logo-mark.png"]');
    return !!img && img.complete && img.naturalWidth > 0;
  });
  check('login logo-mark img renders', logoOk);

  const bodyText = (await page.evaluate(() => document.body.innerText)).toLowerCase();
  check('demo credentials NOT on login screen', !bodyText.includes('admin@123') && !bodyText.includes('investigator@123'));

  // 2. cookie banner accept (if present)
  const acceptBtn = page.locator('button:has-text("Accept")');
  if (await acceptBtn.count()) {
    await acceptBtn.first().click();
    console.log('  cookie banner accepted');
  }

  // 3. login
  await page.fill('input[name="username"]', 'admin');
  await page.fill('input[name="password"]', 'Admin@123');
  await page.click('button[type="submit"]');
  try {
    await page.waitForURL((u) => !/\/login/.test(u.toString()), { timeout: 60000 });
    check('login redirects off /login', true, page.url());
  } catch {
    check('login redirects off /login', false, 'still on ' + page.url());
  }

  // 4. sidebar logo after login
  await page.waitForTimeout(1500);
  const sidebarLogo = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img[src="/logo-mark.png"]')];
    return imgs.filter((i) => i.complete && i.naturalWidth > 0).length;
  });
  check('app logo rendered after login (sidebar/topbar)', sidebarLogo >= 1, `${sidebarLogo} img(s)`);

  // 5. evidence page + View -> DocumentViewer
  await page.goto(BASE + '/evidence', { waitUntil: 'networkidle', timeout: 60000 });
  const viewBtn = page.locator('button[aria-label^="Open contents"]');
  try {
    await viewBtn.first().waitFor({ timeout: 30000 });
    await viewBtn.first().click();
    await page.waitForTimeout(2000);
    const modalText = (await page.evaluate(() => document.body.innerText)).toLowerCase();
    const opened = modalText.includes('full document') || modalText.includes('relationship graph');
    check('DocumentViewer opens from View button', opened);
    // relationship graph tab
    const graphTab = page.locator('button:has-text("Relationship Graph"), [role="tab"]:has-text("Relationship Graph")');
    if (await graphTab.count()) {
      await graphTab.first().click();
      await page.waitForTimeout(2500);
      const hasCanvas = await page.evaluate(() => !!document.querySelector('canvas'));
      check('relationship graph tab renders canvas', hasCanvas);
    } else {
      check('relationship graph tab present', false, 'tab not found');
    }
  } catch (e) {
    check('DocumentViewer opens from View button', false, e.message.split('\n')[0]);
  }

  // 6. console errors
  check('zero console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
