/* Interaction audit: click through every major function on the live/test site. */
const { chromium } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'https://minor-project-8i9f.netlify.app';

const results = [];
async function step(name, fn) {
  try {
    const detail = await fn();
    results.push(['PASS', name, detail || '']);
    console.log(`PASS  ${name}  ${detail || ''}`);
  } catch (e) {
    const msg = String((e && e.message) || e).split('\n')[0].slice(0, 220);
    results.push(['FAIL', name, msg]);
    console.log(`FAIL  ${name}  ::  ${msg}`);
  }
}
const fail = (m) => { throw new Error(m); };

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept()); // window.confirm (API key delete)
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)); });
  const badResponses = [];
  page.on('response', (r) => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`); });

  const goto = async (p) => { await page.goto(BASE + p, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(800); };
  const bodyText = () => page.evaluate(() => document.body.innerText);

  // ---------- 1. login (cookie banner visible on purpose — must NOT block) ----------
  await step('login with cookie banner overlay visible (must not block Sign In)', async () => {
    await goto('/login');
    const banner = (await bodyText()).includes('We use cookies to improve your experience');
    await page.fill('input[placeholder="Enter your username or email"]', 'admin');
    await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
    await page.click('button[type=submit]'); // banner must not swallow this click
    await page.waitForURL((u) => /dashboard/.test(u.toString()), { timeout: 45000 })
      .catch(() => fail('did not reach dashboard — cookie banner is blocking the button'));
    return `banner=${banner ? 'visible' : 'absent'} -> /dashboard`;
  });

  // ---------- 1b. cookie banner: real settings ----------
  await step('cookie banner: Manage settings -> Save preferences', async () => {
    const t0 = await bodyText();
    if (!t0.includes('We use cookies')) fail('banner not visible on dashboard');
    await page.click('button:has-text("Manage settings")');
    await page.waitForTimeout(500);
    const t1 = await bodyText();
    if (!/always on/i.test(t1)) fail('settings view missing essential-cookies row');
    if (!/Analytics/i.test(t1)) fail('settings view missing analytics toggle');
    await page.locator('label:has-text("Analytics") input').check();
    await page.click('button:has-text("Save preferences")');
    await page.waitForTimeout(600);
    if ((await bodyText()).includes('We use cookies')) fail('banner still visible after save');
    const stored = await page.evaluate(() => ({
      consent: localStorage.getItem('evidencefusion-cookie-consent'),
      analytics: localStorage.getItem('evidencefusion-cookie-analytics'),
    }));
    if (stored.consent !== 'true') fail('consent not persisted');
    return `consent saved, analytics=${stored.analytics}`;
  });

  // ---------- 2. dashboard ----------
  await step('dashboard quick action -> cases', async () => {
    await page.click('text=Open Cases');
    await page.waitForURL(/\/cases/, { timeout: 15000 });
    return 'navigated';
  });

  // ---------- 3. create case ----------
  const newCaseNo = 'VERIFY-' + Date.now().toString().slice(-8);
  await step('cases: create new case (+ validation)', async () => {
    await goto('/cases');
    await page.click('button:has-text("New Case")');
    await page.waitForSelector('input[placeholder="CASE-2026-001"]', { timeout: 10000 });
    const submit = page.locator('div.fixed button[type=submit]').first();
    await submit.click().catch(() => {}); // empty submit must be blocked
    await page.waitForTimeout(800);
    if (!(await page.locator('input[placeholder="CASE-2026-001"]').count())) fail('empty form closed modal (validation missing)');
    await page.fill('input[placeholder="CASE-2026-001"]', newCaseNo);
    await page.fill('input[placeholder="Ransomware incident — HQ servers"]', 'Workflow Verification Run');
    await submit.click();
    await page.waitForSelector('input[placeholder="CASE-2026-001"]', { state: 'detached', timeout: 20000 })
      .catch(() => fail('modal never closed'));
    await page.waitForTimeout(1200);
    if (!(await bodyText()).includes(newCaseNo)) fail('new case not in list');
    return 'created ' + newCaseNo;
  });

  // ---------- 4. open case detail (now a route page at /cases/:id) ----------
  await step('cases: open detail page', async () => {
    await goto('/cases');
    await page.locator(`tr:has-text("${newCaseNo}") button:has-text("Open")`).first().click();
    await page.waitForURL(/\/cases\/\d+/, { timeout: 15000 });
    // The detail page fetches its aggregate — poll for the case number.
    let t = '';
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(1000);
      t = await bodyText();
      if (t.includes(newCaseNo)) break;
    }
    if (!t.includes(newCaseNo)) fail('detail page missing case number (url=' + page.url() + ')');
    return 'detail shown at ' + page.url();
  });

  // ---------- 5. evidence view ----------
  await step('evidence: View -> DocumentViewer', async () => {
    await goto('/evidence');
    // pick the seeded 10-document case explicitly (defaults may point elsewhere)
    const sel = page.locator('select').first();
    const opts = await sel.locator('option').allInnerTexts();
    const idx = opts.findIndex((o) => o.includes('FC-LIVE'));
    if (idx >= 0) await sel.selectOption({ index: idx });
    await page.waitForTimeout(1500);
    await page.locator('button:has-text("View")').first().click();
    await page.waitForTimeout(1500);
    const t = await bodyText();
    if (!/FC-2026-001|Document|SHA-256|Evidence/i.test(t)) fail('viewer content missing');
    if (await page.locator('button:has-text("Close")').count()) await page.locator('button:has-text("Close")').first().click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    return 'viewer opened with content';
  });

  // ---------- 6. evidence upload ----------
  await step('evidence: ingest working copy (upload)', async () => {
    const tmp = path.join(os.tmpdir(), 'evidencefusion-verify.txt');
    fs.writeFileSync(tmp, 'EvidenceFusion workflow verification file.\nIntegrity: SHA-256 checked on ingest.\n');
    await goto('/evidence');
    const sel = page.locator('select').first();
    const opts = await sel.locator('option').allInnerTexts();
    const idx = opts.findIndex((o) => o.includes(newCaseNo));
    if (idx < 0) fail('case not in selector: ' + JSON.stringify(opts.slice(0, 5)));
    await sel.selectOption({ index: idx });
    await page.waitForTimeout(1200);
    await page.setInputFiles('input[type=file]', tmp);
    await page.waitForTimeout(500);
    await page.click('button:has-text("Ingest as Working Copy")');
    await page.waitForTimeout(6000);
    if (!(await bodyText()).includes('evidencefusion-verify.txt')) fail('uploaded file not in list');
    return 'uploaded + listed';
  });

  // ---------- 7. anti-trace ----------
  await step('anti-trace: Re-verify All', async () => {
    await goto('/anti-trace');
    await page.click('button:has-text("Re-verify All")');
    await page.waitForTimeout(5000);
    const t = await bodyText();
    if (!/verified|match|✓|VALID|OK/i.test(t)) fail('no verification results rendered');
    return 'results rendered';
  });

  // ---------- 8. threat replay (regression for the 422 + React #31 crash) ----------
  await step('threat-replay: add timeline event', async () => {
    await goto('/threat-replay');
    const sel = page.locator('select').first();
    const opts = await sel.locator('option').allInnerTexts();
    const idx = opts.findIndex((o) => o.includes(newCaseNo));
    if (idx >= 0) await sel.selectOption({ index: idx });
    await page.waitForTimeout(1000);
    await page.fill('input[placeholder="2026-11-20T10:00:00Z"]', '2026-12-01T09:30:00Z');
    await page.fill('input[placeholder="network"]', 'verification');
    await page.fill('input[placeholder="192.168.1.50"]', 'audit-runner');
    await page.fill('input[placeholder="C2 beaconing"]', 'Automated workflow verification event');
    await page.fill('input[placeholder="T1071"]', 'T1071');
    await page.fill('input[placeholder="Command and Control"]', 'Command and Control');
    await page.click('form button[type=submit]');
    await page.waitForTimeout(3500);
    const t = await bodyText();
    if (/Objects are not valid as a React child|Minified React error/i.test(t)) fail('React crash rendering error object');
    if (/No timeline events yet/i.test(t)) fail('event not in timeline (empty state still shown)');
    if (!t.includes('T1071')) fail('MITRE mapping for the new event missing');
    return 'event added + MITRE mapped';
  });

  // ---------- 9. evidence fusion ----------
  await step('evidence-fusion: Re-correlate + graph', async () => {
    await goto('/evidence-fusion');
    await page.waitForTimeout(2500);
    let canvases = await page.locator('canvas').count();
    if (!canvases) fail('no graph canvas before recorrelate');
    const btn = page.locator('button:has-text("Re-correlate")');
    if (await btn.count()) { await btn.first().click(); await page.waitForTimeout(4000); }
    canvases = await page.locator('canvas').count();
    if (!canvases) fail('graph canvas gone after recorrelate');
    return `canvas x${canvases}`;
  });

  // ---------- 10. investigation ----------
  await step('investigation: AI summary rendered', async () => {
    await goto('/investigation');
    // pick the seeded 10-document case for a representative summary
    const sel = page.locator('select').first();
    const opts = await sel.locator('option').allInnerTexts();
    const idx = opts.findIndex((o) => o.includes('FC-LIVE'));
    if (idx >= 0) await sel.selectOption({ index: idx });
    // The summary is generated live by Gemini (verified findings + timeline);
    // a cold call can take well over the old fixed 3.5 s wait, so poll until
    // the narrative lands instead of measuring the loading state.
    let t = '';
    for (let i = 0; i < 30; i++) {
      await page.waitForTimeout(1000);
      t = await bodyText();
      if (t.length >= 2000) break;
    }
    if (t.length < 2000) fail('summary too short: ' + t.length);
    if (/error|failed/i.test(t.slice(0, 500))) fail('error visible in summary');
    return 'summary ' + t.length + ' chars';
  });

  // ---------- 11. audit ----------
  await step('audit: Refresh', async () => {
    await goto('/audit');
    await page.click('button:has-text("Refresh")');
    await page.waitForTimeout(2500);
    const rows = await page.locator('tbody tr').count();
    if (!rows) fail('no audit rows');
    return rows + ' rows';
  });

  // ---------- 12. settings tabs ----------
  await step('settings: all tabs load', async () => {
    await goto('/settings');
    for (const tb of ['Profile', 'API Keys', 'Preferences', 'Data & Privacy']) {
      await page.click(`button:has-text("${tb}")`);
      await page.waitForTimeout(1200);
      if ((await bodyText()).length < 400) fail(`tab "${tb}" rendered empty`);
    }
    return '4 tabs ok';
  });

  await step('settings: profile save', async () => {
    await page.click('button:has-text("Profile")');
    await page.waitForTimeout(800);
    await page.fill('input[name=companyName]', 'EvidenceFusion Verification Lab');
    await page.click('button:has-text("Save Changes")');
    await page.waitForTimeout(2500);
    const t = await bodyText();
    if (!/Profile updated successfully/i.test(t)) fail('no success message: ' + (t.match(/Failed[^]*/i) || [''])[0].slice(0, 100));
    return 'saved';
  });

  // ---------- 12b. preferences (regression for camelCase payload bug) ----------
  await step('settings: preferences save + persists after reload', async () => {
    await goto('/settings');
    await page.click('button:has-text("Preferences")');
    await page.waitForTimeout(1500);
    const toggle = page.locator('label:has-text("Email notifications") input');
    if (!(await toggle.count())) fail('email toggle missing');
    const before = await toggle.isChecked();
    await toggle.click();
    await page.click('button:has-text("Save Preferences")');
    await page.waitForTimeout(2500);
    const t = await bodyText();
    if (!/Preferences saved successfully/i.test(t)) fail('no success message: ' + (t.match(/Failed[^\n]*/) || [''])[0].slice(0, 120));
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.click('button:has-text("Preferences")');
    await page.waitForTimeout(1800);
    const after = await page.locator('label:has-text("Email notifications") input').isChecked();
    if (after === before) fail(`toggle did not persist (before=${before}, after=${after})`);
    // restore
    await page.locator('label:has-text("Email notifications") input').click();
    await page.click('button:has-text("Save Preferences")');
    await page.waitForTimeout(1500);
    return `toggled ${before} -> ${after}, persisted, restored`;
  });

  // ---------- 12c. API keys ----------
  await step('settings: API key create + delete', async () => {
    const kname = 'audit-' + Date.now().toString().slice(-6);
    await goto('/settings');
    await page.click('button:has-text("API Keys")');
    await page.waitForTimeout(1200);
    await page.fill('input[placeholder="e.g. Production API"]', kname);
    await page.click('button:has-text("Create API Key")');
    // Poll instead of a fixed sleep: a live Render roundtrip for the
    // create call can exceed 2.5 s on its own.
    await page.waitForFunction(
      () => document.body.innerText.includes('Copy this key now'),
      { timeout: 30000 },
    ).catch(() => fail('key not shown after create'));
    await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
    await page.waitForFunction(
      (n) => !document.body.innerText.includes(n),
      kname, { timeout: 30000 },
    ).catch(() => fail('key still listed after delete'));
    return 'created + deleted ' + kname;
  });

  // ---------- 13. theme switch ----------
  await step('theme: switch to ocean-deep and back', async () => {
    await page.click('button:has-text("Forensic Dark")');
    await page.waitForTimeout(600);
    await page.click('button:has-text("Ocean Deep")');
    await page.waitForTimeout(800);
    const th = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    if (th !== 'ocean-deep') fail('data-theme=' + th);
    await page.click('button:has-text("Ocean Deep")');
    await page.waitForTimeout(500);
    await page.click('button:has-text("Forensic Dark")');
    await page.waitForTimeout(600);
    return 'switched + restored';
  });

  // ---------- 14. logout ----------
  await step('logout', async () => {
    await page.click('button:has-text("Logout")');
    await page.waitForURL(/login/, { timeout: 15000 });
    return 'logged out';
  });

  // ---------- 15. register ----------
  await step('register: create a new account', async () => {
    await goto('/register');
    const uname = 'verifier' + Date.now().toString().slice(-6);
    await page.fill('input[placeholder="jane@example.com"]', uname + '@example.com');
    await page.fill('input[placeholder="janedoe"]', uname);
    await page.fill('input[placeholder="At least 8 characters"]', 'Verifier@2026');
    await page.click('button[type=submit]');
    await page.waitForTimeout(3500);
    const t = await bodyText();
    if (!/Account created successfully/i.test(t)) fail('no success message: ' + t.replace(/\s+/g, ' ').slice(0, 220));
    return 'registered ' + uname;
  });

  // ---------- 16. password reset request ----------
  await step('password reset: request', async () => {
    await goto('/reset-password');
    await page.fill('input[placeholder="admin@evidencefusion.local"]', 'admin@evidencefusion.local');
    await page.click('button[type=submit]');
    await page.waitForTimeout(3000);
    const t = await bodyText();
    if (/Failed to send reset/i.test(t)) fail('reset request failed: ' + t.replace(/\s+/g, ' ').slice(0, 200));
    if (!/reset link has been sent/i.test(t)) fail('no confirmation shown: ' + t.replace(/\s+/g, ' ').slice(0, 200));
    return 'confirmation shown';
  });

  // ---------- 17. contact ----------
  await step('contact: submit form', async () => {
    await goto('/contact');
    await page.fill('input[name=name]', 'Audit Bot');
    await page.fill('input[name=email]', 'audit@example.com');
    await page.fill('input[name=subject]', 'Workflow verification');
    await page.fill('textarea', 'Automated end-to-end verification of the contact form.');
    await page.click('button[type=submit]');
    await page.waitForTimeout(3500);
    const t = await bodyText();
    if (!/Message sent successfully/i.test(t)) fail('no success message: ' + t.replace(/\s+/g, ' ').slice(0, 200));
    return 'sent';
  });

  // ---------- 18. public pages ----------
  await step('public pages render (privacy/terms/refund/team/404)', async () => {
    const checks = [
      ['/privacy', 'Privacy'],
      ['/terms', 'Terms'],
      ['/refund', 'Refund'],
      ['/team', 'Team'],
      ['/definitely-not-a-page', 'Page Not Found'],
    ];
    for (const [p, needle] of checks) {
      await goto(p);
      if (!new RegExp(needle, 'i').test(await bodyText())) fail(`${p} missing "${needle}"`);
    }
    return checks.length + ' pages ok';
  });

  // ---------- report ----------
  console.log('\n================ SUMMARY ================');
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`${results.length - fails.length}/${results.length} interaction flows PASS`);
  for (const [, n, d] of fails) console.log(`  FAIL ${n} :: ${d}`);
  const uniqBad = [...new Set(badResponses)];
  if (uniqBad.length) console.log('HTTP>=400 seen:', JSON.stringify(uniqBad.slice(0, 15)));
  const uniqErr = [...new Set(pageErrors)];
  if (uniqErr.length) console.log('page/console errors:', JSON.stringify(uniqErr.slice(0, 10)));
  if (!uniqBad.length && !uniqErr.length) console.log('0 failed requests, 0 console errors across all flows');

  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
