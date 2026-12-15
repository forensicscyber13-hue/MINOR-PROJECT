/* Reproduce/verify the dual-session bug:
   One browser profile shares localStorage between tabs. Logging in as a second
   account in tab B used to overwrite the token tab A's API calls read →
   permission-denied 403 while the sidebar still showed the old role.

   Run:  node dual_session_test.js            (against local proxy :9001)
         TARGET=https://minor-project-8i9f.netlify.app node dual_session_test.js  (live, read-only logins) */
const { chromium } = require('playwright-core');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'http://127.0.0.1:9001';

const results = [];
async function step(n, name, fn) {
  try {
    const detail = await fn();
    results.push(['PASS', name]);
    console.log(`${String(n).padStart(2, '.')}. PASS  ${name}${detail ? '  ::  ' + detail : ''}`);
  } catch (e) {
    const msg = String((e && e.message) || e).split('\n')[0].slice(0, 240);
    results.push(['FAIL', name]);
    console.log(`${String(n).padStart(2, '.')}. FAIL  ${name}  ::  ${msg}`);
  }
}
const fail = (m) => { throw new Error(m); };
const bodyText = (p) => p.evaluate(() => document.body.innerText);

async function login(page, u, p) {
  await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 60000 });
  const accept = page.locator('button:has-text("Accept")');
  if (await accept.count()) await accept.first().click({ timeout: 4000 }).catch(() => {});
  await page.fill('input[placeholder="Enter your username or email"]', u);
  await page.fill('input[placeholder="Enter your password"]', p);
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 45000 })
    .catch(() => fail(`login as ${u} did not reach /dashboard`));
  await page.waitForTimeout(700);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); // ONE profile = shared storage
  const adminTab = await ctx.newPage();
  const invTab = await ctx.newPage();
  const bad = [];
  for (const [p, tag] of [[adminTab, 'admin'], [invTab, 'inv']]) {
    p.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')} [${tag}]`); });
  }

  /* 1. admin logs in tab A — Investigators must list both accounts, and the
     Reports page (the two screenshot pages) must render with no error banner
     and no retired-role info */
  await step(1, 'admin tab: investigators + reports clean', async () => {
    await login(adminTab, 'admin', 'Admin@123');
    await adminTab.goto(BASE + '/investigators', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await adminTab.waitForTimeout(1000);
      t = await bodyText(adminTab);
      if (/investigator/.test(t)) break;
    }
    if (await adminTab.locator('[role=alert]').count()) fail('admin tab shows an error banner on /investigators');
    if (!/investigator/.test(t)) fail('accounts not listed');
    if (/viewer/i.test(t)) fail('retired role info still shown on /investigators');
    await adminTab.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    let rt = '';
    for (let i = 0; i < 15; i++) {
      await adminTab.waitForTimeout(1000);
      rt = await bodyText(adminTab);
      if (/Investigation Reports/i.test(rt)) break;
    }
    if (!/Investigation Reports/i.test(rt)) fail('reports page did not render');
    if (await adminTab.locator('[role=alert]').count()) fail('reports page shows an error banner');
    return 'accounts listed; reports page clean';
  });

  /* 2. SAME browser: second tab logs out the shared session, then logs in as
     investigator (this is the real-world flow — /login redirects to the
     dashboard while a session exists in shared localStorage). */
  await step(2, 'second tab logs out admin, logs in as investigator (same browser)', async () => {
    await invTab.goto(BASE + '/dashboard', { waitUntil: 'load', timeout: 60000 });
    await invTab.waitForTimeout(1200);
    const out = invTab.locator('button:has-text("Logout")');
    if (!(await out.count())) fail('logout button not found');
    await out.first().click();
    await invTab.waitForURL(/login/, { timeout: 20000 }).catch(() => fail('logout did not reach /login'));
    await login(invTab, 'investigator', 'Investigator@123');
    const t = lower(await bodyText(invTab));
    if (!t.includes('welcome back, investigator')) fail('investigator dashboard not shown: ' + t.slice(0, 160));
    return 'investigator session active in tab B';
  });

  /* 3. tab A — client-side navigation, NO reload: exactly the screenshot
     scenario (React state still shows "admin", shared token is now
     investigator's → API answers 403). */
  await step(3, 'admin tab still works after investigator login in tab B', async () => {
    const navBtn = adminTab.locator('nav button:has-text("Investigators")');
    if (await navBtn.count()) await navBtn.first().click();
    else await adminTab.goto(BASE + '/investigators', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await adminTab.waitForTimeout(1000);
      t = await bodyText(adminTab);
      if (/administrators/i.test(t)) break;
    }
    if (!adminTab.url().includes('/investigators')) fail('not on /investigators: ' + adminTab.url());
    if (await adminTab.locator('[role=alert]').count()) fail('BUG reproduced: admin tab shows an error banner (session hijacked by tab B)');
    if (!/administrators/i.test(t)) fail('admin accounts not listed');
    return 'no error banner, admin session intact';
  });

  /* 4. both dashboards correct simultaneously (client-side nav, no reload) */
  await step(4, 'both roles usable at the same time', async () => {
    await adminTab.goto(BASE + '/dashboard', { waitUntil: 'load', timeout: 60000 });
    await adminTab.waitForTimeout(2000);
    const a = lower(await bodyText(adminTab));
    const i = lower(await bodyText(invTab));
    if (!a.includes('welcome back, admin')) fail('admin tab lost its role: ' + a.slice(0, 120));
    if (!i.includes('welcome back, investigator')) fail('investigator tab lost its role: ' + i.slice(0, 120));
    const aNav = await adminTab.evaluate(() => [...document.querySelectorAll('nav button')].map((b) => b.textContent.toLowerCase()));
    const iNav = await invTab.evaluate(() => [...document.querySelectorAll('nav button')].map((b) => b.textContent.toLowerCase()));
    if (!aNav.includes('investigators') || !aNav.includes('submissions')) fail('admin nav incomplete: ' + aNav.join(','));
    if (iNav.includes('investigators') || iNav.includes('audit log')) fail('investigator nav leaked admin items: ' + iNav.join(','));
    return 'admin=full workspace, investigator=workflow-only, same browser';
  });

  /* 5. reload both tabs — sessions must persist independently */
  await step(5, 'sessions persist across reloads (no cross-talk)', async () => {
    await adminTab.reload({ waitUntil: 'load', timeout: 60000 });
    await invTab.reload({ waitUntil: 'load', timeout: 60000 });
    await adminTab.waitForTimeout(1800);
    await invTab.waitForTimeout(1800);
    const a = lower(await bodyText(adminTab));
    const i = lower(await bodyText(invTab));
    if (!a.includes('welcome back, admin')) fail('after reload admin tab became: ' + a.slice(0, 120));
    if (!i.includes('welcome back, investigator')) fail('after reload investigator tab became: ' + i.slice(0, 120));
    return 'both retained';
  });

  console.log('\n=========== DUAL-SESSION SUMMARY ===========');
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`${results.length - fails.length}/${results.length} dual-session checks PASS`);
  const unexpected = [...new Set(bad)].filter((b) => !b.startsWith('400 POST /auth/login'));
  if (unexpected.length) console.log('HTTP>=400:', JSON.stringify(unexpected));
  else console.log('0 unexpected HTTP>=400');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });

function lower(t) { return t.toLowerCase(); }
