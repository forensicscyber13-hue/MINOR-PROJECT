/* 16-check Admin <-> Investigator workflow UI test against the local stack:
   local_serve.py (dist-test) -> uvicorn on 127.0.0.1:8005 (fresh DB).
   Accounts: admin (seeded), investigator (seeded), inv2 + inv3 (registered here).
   Never runs against the live deployment. */
const { chromium } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const BASE = process.env.TARGET || 'http://127.0.0.1:9001';

const results = [];
async function step(n, name, fn) {
  try {
    const detail = await fn();
    results.push(['PASS', name, detail || '']);
    console.log(`${String(n).padStart(2, '.')}. PASS  ${name}${detail ? '  ::  ' + detail : ''}`);
  } catch (e) {
    const msg = String((e && e.message) || e).split('\n')[0].slice(0, 240);
    results.push(['FAIL', name, msg]);
    console.log(`${String(n).padStart(2, '.')}. FAIL  ${name}  ::  ${msg}`);
  }
}
const fail = (m) => { throw new Error(m); };

const bodyText = (page) => page.evaluate(() => document.body.innerText);
const lower = (t) => t.toLowerCase();

/* The cookie-consent banner is bottom-anchored and can sit over form submit
   buttons on tall pages — dismiss it the way a user would. */
async function acceptCookies(page) {
  const btn = page.locator('button:has-text("Accept")');
  if (await btn.count()) {
    await btn.first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
}

async function login(page, u, p) {
  await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 60000 });
  await acceptCookies(page);
  await page.fill('input[placeholder="Enter your username or email"]', u);
  await page.fill('input[placeholder="Enter your password"]', p);
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 45000 })
    .catch(() => fail(`login as ${u} did not reach /dashboard`));
  await page.waitForTimeout(800);
}

async function getToken(request, u, p) {
  const r = await request.post(BASE + '/auth/login', { data: { username: u, password: p } });
  if (r.status() !== 200) fail(`token login ${u} -> ${r.status()}`);
  return (await r.json()).access_token;
}

/* Exact sidebar nav labels (buttons, not links — avoids matching dashboard prose). */
const navLinks = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('nav button')]
      .map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase())
      .filter(Boolean)
  );

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });

  const consoleErrors = [];
  const badResponses = [];
  const watch = (ctx, tag) => {
    ctx.on('page', (p) => {
      p.on('pageerror', (e) => consoleErrors.push(`[${tag}] ` + String(e).slice(0, 200)));
      p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${tag}] ` + m.text().slice(0, 200)); });
      p.on('response', (r) => {
        if (r.status() >= 400) badResponses.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')} [${tag}]`);
      });
    });
  };

  const ctxInv1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxInv2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxAdmin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  watch(ctxInv1, 'inv1'); watch(ctxInv2, 'inv2'); watch(ctxAdmin, 'admin');
  const inv1 = await ctxInv1.newPage();
  const inv2 = await ctxInv2.newPage();
  const admin = await ctxAdmin.newPage();

  // Register the second investigator through the real UI (also check 1),
  // and a third for the cross-access denial probe.
  await inv2.goto(BASE + '/register', { waitUntil: 'load', timeout: 60000 });
  await acceptCookies(inv2);
  await inv2.fill('input[placeholder="jane@example.com"]', 'inv2@example.com');
  await inv2.fill('input[placeholder="janedoe"]', 'inv2');
  await inv2.fill('input[placeholder="At least 8 characters"]', 'Investigator@123');
  await inv2.click('button[type=submit]');
  await inv2.waitForTimeout(2500);
  const regText = lower(await bodyText(inv2));
  // A re-run against an existing DB hits "username already registered" —
  // the password is fixed, so the existing account is just as usable.
  if (!regText.includes('account created successfully') && !regText.includes('already registered')) {
    fail('inv2 registration failed: ' + regText.slice(0, 200));
  }
  await login(inv2, 'inv2', 'Investigator@123');
  const inv3reg = await inv1.request.post(BASE + '/auth/register', {
    data: { email: 'inv3@example.com', username: 'inv3', password: 'Investigator@123' },
  });
  if (![200, 400].includes(inv3reg.status())) fail('inv3 register -> ' + inv3reg.status());

  const adminTok = await getToken(admin.request, 'admin', 'Admin@123');
  const inv1Tok = await getToken(inv1.request, 'investigator', 'Investigator@123');
  const inv2Tok = await getToken(inv2.request, 'inv2', 'Investigator@123');

  const caseTitle = 'UI Workflow Case ' + Date.now().toString().slice(-6);
  let submissionRef = '';
  let caseId = null;
  let caseNumber = 'FC-UI-' + Date.now().toString().slice(-8);
  let reportName = '';

  /* ---------------- 1. registration offers no role choice ---------------- */
  await step(1, 'registration has no role selector; account is investigator', async () => {
    await inv1.goto(BASE + '/register', { waitUntil: 'load', timeout: 60000 });
    await acceptCookies(inv1);
    const selects = await inv1.locator('select').count();
    if (selects > 0) fail(`register page has ${selects} role select(s)`);
    // the seeded investigator logs in below; role of a fresh account:
    const me = await inv1.request.get(BASE + '/auth/me', { headers: { Authorization: `Bearer ${inv2Tok}` } });
    const role = (await me.json()).role;
    if (role !== 'investigator') fail('new account role=' + role);
    return 'no role selector, fresh account role=investigator';
  });

  /* ---------------- 2. unknown credentials rejected ---------------- */
  await step(2, 'login rejects unknown credentials', async () => {
    await inv1.goto(BASE + '/login', { waitUntil: 'load', timeout: 60000 });
    await acceptCookies(inv1);
    await inv1.fill('input[placeholder="Enter your username or email"]', 'ghost');
    await inv1.fill('input[placeholder="Enter your password"]', 'Ghost@1234');
    await inv1.click('button[type=submit]');
    await inv1.waitForTimeout(2500);
    const t = lower(await bodyText(inv1));
    if (!/incorrect username or password/.test(t)) fail('no credential error shown: ' + t.slice(0, 160));
    if (!inv1.url().includes('/login')) fail('navigated away from /login');
    return 'rejected with credential error';
  });

  /* ---------------- 3. role-based navigation ---------------- */
  await step(3, 'role-based navigation (investigator vs admin sidebar)', async () => {
    await login(inv1, 'investigator', 'Investigator@123');
    const invNav = await navLinks(inv1);
    for (const need of ['submit new case', 'my cases', 'notifications', 'my reports']) {
      if (!invNav.includes(need)) fail('investigator nav missing "' + need + '" (got: ' + invNav.join(', ') + ')');
    }
    for (const banned of ['submissions', 'antitrace', 'threatreplay', 'evidencefusion', 'investigation', 'audit log', 'investigators', 'cases']) {
      if (invNav.includes(banned)) fail('investigator nav exposes "' + banned + '"');
    }
    await login(admin, 'admin', 'Admin@123');
    const admNav = await navLinks(admin);
    for (const need of ['cases', 'submissions', 'antitrace', 'threatreplay', 'evidencefusion', 'investigation', 'audit log', 'investigators']) {
      if (!admNav.includes(need)) fail('admin nav missing "' + need + '" (got: ' + admNav.join(', ') + ')');
    }
    return 'investigator: workflow-only; admin: full workspace';
  });

  /* ---------------- 4. submit case with evidence ---------------- */
  await step(4, 'investigator submits case with evidence -> SUB reference', async () => {
    const tmp = path.join(os.tmpdir(), 'ui-evidence.txt');
    fs.writeFileSync(tmp, 'EvidenceFusion UI workflow evidence.\nIntegrity checked on ingest.\n');
    await inv1.goto(BASE + '/submit-case', { waitUntil: 'load', timeout: 60000 });
    await inv1.fill('#sc-title', caseTitle);
    await inv1.selectOption('#sc-nature', 'Malware Analysis');
    await inv1.fill('#sc-request', 'Hash and categorise the attached sample');
    await inv1.fill('#sc-desc', 'Automated UI workflow submission.');
    await inv1.fill('#sc-details', 'Workstation WS-12, 2026-12 window.');
    await inv1.fill('#sc-remarks', 'Created by workflow_ui_test');
    await inv1.setInputFiles('input[type=file]', tmp);
    await inv1.click('button[type=submit]');
    await inv1.waitForSelector('text=Case submitted for review', { timeout: 30000 })
      .catch(async () => fail('success screen never appeared: ' + (await bodyText(inv1)).slice(0, 300)));
    const t = await bodyText(inv1);
    const m = t.match(/SUB-\d{8}-[A-F0-9]{6}/);
    if (!m) fail('no submission reference on success screen');
    submissionRef = m[0];
    if (!lower(t).includes('pending admin review')) fail('initial status not shown');
    const cnt = t.match(/Evidence files ingested:\s*(\d+)/);
    if (!cnt || Number(cnt[1]) < 1) {
      const fe = (t.match(/Some files were not ingested[\s\S]{0,300}/) || [''])[0];
      fail('evidence not ingested (count=' + (cnt && cnt[1]) + ') ' + fe);
    }
    return submissionRef + ' + 1 evidence ingested';
  });

  /* ---------------- 5. admin review queue ---------------- */
  await step(5, 'admin submission queue shows the new submission', async () => {
    await admin.goto(BASE + '/submissions', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1200);
    const t = await bodyText(admin);
    if (!t.includes(submissionRef)) fail('reference ' + submissionRef + ' not in queue');
    if (!t.includes(caseTitle)) fail('title not in queue');
    if (!/Pending Admin Review/i.test(t)) fail('pending badge missing');
    return 'queued with pending badge';
  });

  /* ---------------- 6. admin requests information ---------------- */
  await step(6, 'admin requests additional information', async () => {
    await admin.locator(`tr:has-text("${submissionRef}") button:has-text("Info")`).first().click();
    await admin.waitForSelector('div[role=dialog]', { timeout: 10000 });
    await admin.fill('#review-note', 'Provide the image source and acquisition hash.');
    await admin.click('div[role=dialog] button:has-text("Request Information")');
    await admin.waitForSelector('div[role=dialog]', { state: 'detached', timeout: 20000 })
      .catch(() => fail('review dialog never closed'));
    await admin.waitForTimeout(1200);
    const t = await bodyText(admin);
    if (!/Additional Info Required/i.test(t)) fail('queue no longer shows Additional Info Required');
    return 'status -> additional_info_required';
  });

  /* ---------------- 7. investigator responds (submission tracking view) ----
     The submitter has NO case access before assignment: they follow the
     review status and answer information requests from the tracking table
     on /submit-case (status + review dialogue only, never case data). */
  await step(7, 'investigator sees review note and responds', async () => {
    await inv1.goto(BASE + '/submit-case', { waitUntil: 'load', timeout: 60000 });
    let opened = false;
    for (let i = 0; i < 15 && !opened; i++) {
      await inv1.waitForTimeout(1000);
      const btn = inv1.locator(`tr:has-text("${submissionRef}") button:has-text("Details")`).first();
      if (await btn.count()) { await btn.click(); opened = true; }
    }
    if (!opened) fail('submission row not found in the tracking view: ' + (await bodyText(inv1)).slice(0, 300));
    await inv1.waitForTimeout(500);
    const t = await bodyText(inv1);
    if (!t.includes('Provide the image source and acquisition hash')) fail('admin review note not visible to investigator');
    await inv1.fill('#respond-note', 'Image from workstation WS-12, sha256 3f2a… (fixture).');
    await inv1.click('button:has-text("Send Response")');
    await inv1.waitForTimeout(2500);
    const t2 = await bodyText(inv1);
    if (!/Pending Admin Review/i.test(t2)) fail('case did not return to pending review: ' + t2.slice(0, 200));
    // Pre-assignment the case itself must stay closed to the submitter.
    const list = await inv1.request.get(BASE + '/cases/', { headers: { Authorization: `Bearer ${inv1Tok}` } });
    const arr = await list.json();
    if (arr.some((c) => c.submission_ref === submissionRef)) fail('submitter still sees the unassigned case in /cases');
    return 'note visible, response sent, back in queue (tracking view only)';
  });

  /* ---------------- 8. admin accepts with unique case number ---------------- */
  await step(8, 'admin accepts the submission with a unique case number', async () => {
    await admin.goto(BASE + '/submissions', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1000);
    await admin.locator(`tr:has-text("${submissionRef}") button:has-text("Accept")`).first().click();
    await admin.waitForSelector('div[role=dialog]', { timeout: 10000 });
    // duplicate number must be rejected inline (409 path)
    await admin.fill('#review-case-number', 'FC-LIVE-20261208');
    await admin.fill('#review-note', 'Accepted by UI workflow test.');
    await admin.click('div[role=dialog] button:has-text("Accept & Assign Case Number")');
    await admin.waitForTimeout(1800);
    const dupErr = await bodyText(admin);
    if (!/already exists/i.test(dupErr)) fail('duplicate case number was not rejected');
    await admin.fill('#review-case-number', caseNumber);
    await admin.click('div[role=dialog] button:has-text("Accept & Assign Case Number")');
    await admin.waitForSelector('div[role=dialog]', { state: 'detached', timeout: 20000 })
      .catch(() => fail('accept dialog never closed'));
    await admin.waitForTimeout(1200);
    // Poll: the accept commits server-side and the list re-renders; a single
    // read right after the dialog closes races that (one run observed a null
    // caseId here, which cascaded into every later step).
    let found = null;
    let shown = false;
    for (let i = 0; i < 15 && (!found || !shown); i++) {
      await admin.waitForTimeout(1000);
      if (!shown) shown = (await bodyText(admin)).includes(caseNumber);
      if (!found) {
        const list = await admin.request.get(BASE + '/cases/', { headers: { Authorization: `Bearer ${adminTok}` } });
        found = (await list.json()).find((c) => c.case_number === caseNumber) || null;
      }
    }
    if (!shown) fail('new case number not shown');
    if (!found) fail('case not found after accept');
    caseId = found.id;
    return `${caseNumber} (id ${caseId}) — duplicate blocked first`;
  });

  /* ---------------- 9. cross-investigator denial ---------------- */
  await step(9, 'other investigator cannot access the case (403 + hidden)', async () => {
    const direct = await inv2.request.get(BASE + `/cases/${caseId}`, { headers: { Authorization: `Bearer ${inv2Tok}` } });
    if (direct.status() !== 403) fail(`GET /cases/${caseId} as inv2 -> ${direct.status()} (expected 403)`);
    const ev = await inv2.request.get(BASE + `/evidence/${caseId}`, { headers: { Authorization: `Bearer ${inv2Tok}` } });
    if (ev.status() !== 403) fail(`evidence list as inv2 -> ${ev.status()} (expected 403)`);
    const rep = await inv2.request.get(BASE + `/cases/${caseId}/reports`, { headers: { Authorization: `Bearer ${inv2Tok}` } });
    if (rep.status() !== 403) fail(`case reports as inv2 -> ${rep.status()} (expected 403)`);
    await inv2.goto(BASE + '/cases', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(1000);
    const t = await bodyText(inv2);
    if (t.includes(caseNumber)) fail('case visible in inv2 list before assignment');
    return '403 on case/evidence/reports + not listed';
  });

  /* ---------------- 10. assignment ---------------- */
  await step(10, 'admin assigns the case to investigator 2', async () => {
    await admin.goto(BASE + '/cases', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1000);
    // Case detail is a real route page now — click "Open" navigates to /cases/:id
    const caseRow = admin.locator(`tr:has-text("${caseNumber}")`);
    await caseRow.locator('button:has-text("Open")').first().click();
    await admin.waitForURL(/\/cases\/\d+/, { timeout: 15000 });
    // Wait for the detail page (and its tabs) to finish loading.
    await admin.waitForSelector('button:has-text("Workflow")', { timeout: 20000 });
    // Navigate to the Workflow tab on the case detail page
    await admin.click('button:has-text("Workflow")');
    await admin.waitForSelector('select[aria-label="Assign investigator"]', { timeout: 15000 });
    const asgOpts = await admin.locator('select[aria-label="Assign investigator"] option').allInnerTexts();
    const asgIdx = asgOpts.findIndex((o) => o.includes('inv2'));
    if (asgIdx < 0) fail('inv2 not in assign selector: ' + JSON.stringify(asgOpts));
    await admin.selectOption('select[aria-label="Assign investigator"]', { index: asgIdx });
    await admin.click('button:text-is("Assign")');
    // Poll each post-action read: the assign commits server-side and both
    // pages re-fetch on their own cadence — fixed waits raced it under load.
    let t = '';
    for (let i = 0; i < 10; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      if (t.includes('inv2')) break;
    }
    if (!t.includes('inv2')) fail('assigned investigator not shown in detail');
    // On a route page, navigate back instead of pressing Escape
    await admin.goto(BASE + '/cases', { waitUntil: 'load', timeout: 60000 });
    // inv2 now sees it + has a notification
    await inv2.goto(BASE + '/cases', { waitUntil: 'load', timeout: 60000 });
    let t2 = '';
    for (let i = 0; i < 15; i++) {
      await inv2.waitForTimeout(1000);
      t2 = await bodyText(inv2);
      if (t2.includes(caseNumber)) break;
    }
    if (!t2.includes(caseNumber)) fail('assigned case not visible to inv2');
    await inv2.goto(BASE + '/notifications', { waitUntil: 'load', timeout: 60000 });
    let t3 = '';
    for (let i = 0; i < 10; i++) {
      await inv2.waitForTimeout(1000);
      t3 = lower(await bodyText(inv2));
      if (t3.includes('assigned case')) break;
    }
    if (!t3.includes('assigned case')) fail('assignment notification missing for inv2');
    return 'assigned + visible + notified';
  });

  /* ---------------- 11. evidence access when assigned ---------------- */
  await step(11, 'assigned investigator can list and upload evidence', async () => {
    await inv2.goto(BASE + '/evidence', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(1500);
    const sel = inv2.locator('select').first();
    // Poll until the assigned case appears (the case list loads async).
    let idx = -1;
    for (let i = 0; i < 12; i++) {
      const opts = await sel.locator('option').allInnerTexts();
      idx = opts.findIndex((o) => o.includes(caseNumber));
      if (idx >= 0) break;
      await inv2.waitForTimeout(1000);
    }
    if (idx < 0) {
      const opts = await sel.locator('option').allInnerTexts();
      fail('assigned case not in evidence selector: ' + JSON.stringify(opts.slice(0, 6)));
    }
    await sel.selectOption({ index: idx });
    await inv2.waitForTimeout(1500);
    let t = await bodyText(inv2);
    if (!t.includes('ui-evidence.txt')) fail('submitted evidence not listed for inv2');
    const tmp = path.join(os.tmpdir(), 'ui-evidence-inv2.txt');
    fs.writeFileSync(tmp, 'Uploaded by the assigned investigator.\n');
    await inv2.setInputFiles('input[type=file]', tmp);
    await inv2.waitForTimeout(500);
    await inv2.click('button:has-text("Ingest as Working Copy")');
    await inv2.waitForTimeout(6000);
    t = await bodyText(inv2);
    if (!t.includes('ui-evidence-inv2.txt')) fail('inv2 upload not listed');
    return 'listed submitted evidence + uploaded a new working copy';
  });

  /* ---------------- 12. engine gating ---------------- */
  await step(12, 'engines admin-only in UI; admin AntiTrace run works', async () => {
    await inv1.goto(BASE + '/anti-trace', { waitUntil: 'load', timeout: 60000 });
    await inv1.waitForTimeout(1200);
    if (!inv1.url().includes('/dashboard')) fail('investigator was not redirected from /anti-trace (url=' + inv1.url() + ')');
    await inv1.goto(BASE + '/audit', { waitUntil: 'load', timeout: 60000 });
    await inv1.waitForTimeout(1000);
    if (!inv1.url().includes('/dashboard')) fail('investigator was not redirected from /audit');
    await admin.goto(BASE + '/anti-trace', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1200);
    await admin.click('button:has-text("Re-verify All")');
    await admin.waitForTimeout(5000);
    const t = await bodyText(admin);
    if (!/verified|match|✓|VALID|OK/i.test(t)) fail('no verification results rendered for admin');
    return 'investigator redirected (anti-trace + audit); admin verify ok';
  });

  /* ---------------- 13. admin uploads final report ---------------- */
  await step(13, 'admin uploads final report -> case Report Ready', async () => {
    const tmp = path.join(os.tmpdir(), 'ui-final-report.pdf');
    fs.writeFileSync(tmp, '%PDF-1.4\n% UI workflow final report fixture\n');
    reportName = 'ui-final-report.pdf';
    await admin.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1000);
    await admin.click('button:has-text("Upload Report")');
    await admin.waitForSelector('div[role=dialog]', { timeout: 10000 });
    const dlg = admin.locator('div[role=dialog]');
    // The case list is fetched async — wait for it before reading options,
    // otherwise the dialog can render with an empty select (race on slow runs).
    // state:'attached' (NOT the default 'visible'): <option> nodes in a closed
    // <select> have a 0x0 rect, so Playwright never reports them visible.
    await dlg.locator('#rp-case option:not([value=""])').first()
      .waitFor({ state: 'attached', timeout: 15000 })
      .catch(async () => {
        const html = await dlg.innerHTML().catch(() => 'n/a');
        fail('case list never loaded in upload dialog :: dialog=' + String(html).slice(0, 400));
      });
    // Poll until THIS case appears in the selector (the list is async and a
    // single read can race it on a slow run).
    let idx = -1;
    for (let i = 0; i < 12; i++) {
      const caseOpts = await dlg.locator('#rp-case option').allInnerTexts();
      idx = caseOpts.findIndex((o) => o.includes(caseNumber));
      if (idx >= 0) break;
      await admin.waitForTimeout(1000);
    }
    if (idx < 0) {
      const caseOpts = await dlg.locator('#rp-case option').allInnerTexts();
      fail('case not in report upload selector: ' + JSON.stringify(caseOpts.slice(0, 8)));
    }
    await dlg.locator('#rp-case').selectOption({ index: idx });
    await dlg.locator('input[type=text], input:not([type])').first().fill('Final Examination Report — ' + caseNumber);
    await dlg.locator('input[type=file]').setInputFiles(tmp);
    await dlg.locator('button[type=submit]').click();
    await admin.waitForSelector('div[role=dialog]', { state: 'detached', timeout: 30000 })
      .catch(() => fail('upload dialog never closed'));
    await admin.waitForTimeout(1500);
    const t = await bodyText(admin);
    if (!t.includes(reportName)) fail('uploaded report not listed');
    const list = await admin.request.get(BASE + '/cases/', { headers: { Authorization: `Bearer ${adminTok}` } });
    const found = (await list.json()).find((c) => c.id === caseId);
    if (found.status !== 'report_ready') fail('case status=' + found.status + ' (expected report_ready)');
    return 'report v1 uploaded, status=report_ready';
  });

  /* ---------------- 14. assigned investigator downloads report ------------
     The submitting investigator was never assigned, so the released report
     must NOT reach them — only the assigned investigator can. */
  await step(14, 'assigned investigator sees and downloads the final report', async () => {
    await inv1.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    await inv1.waitForTimeout(1500);
    const denied = await bodyText(inv1);
    if (denied.includes(caseNumber)) fail('unassigned owner still sees the report for ' + caseNumber);
    await inv2.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(1500);
    const t = await bodyText(inv2);
    if (!t.includes(caseNumber)) fail('report for the case not in assigned investigator list');
    if (!t.includes('Final Examination Report')) fail('report title missing');
    const [download] = await Promise.all([
      inv2.waitForEvent('download', { timeout: 20000 }),
      // The reports table's download action is labelled "PDF"
      inv2.locator('tr:has-text("Final Examination Report") button:has-text("PDF")').first().click(),
    ]);
    const fname = download.suggestedFilename();
    if (fname !== reportName) fail('downloaded file=' + fname);
    return 'owner denied; inv2 downloaded ' + fname;
  });

  /* ---------------- 15. feedback round-trip (assigned investigator) ------- */
  await step(15, 'feedback: investigator files -> admin responds -> visible', async () => {
    await inv2.goto(BASE + '/feedback', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(1200);
    // Cases are fetched async on mount — wait for the dropdown to populate
    // so the assertion below reads a loaded list, not a racing one.
    // state:'attached' because <option> nodes are never "visible" (0x0 rect).
    await inv2.locator('#fb-case option[value]:not([value=""])').first()
      .waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
    const fbOpts = await inv2.locator('#fb-case option').allInnerTexts();
    const fbIdx = fbOpts.findIndex((o) => o.includes(caseNumber));
    if (fbIdx < 0) fail('case not offered for feedback: ' + JSON.stringify(fbOpts.slice(0, 5)));
    await inv2.selectOption('#fb-case', { index: fbIdx });
    await inv2.selectOption('#fb-category', 'Missing Information');
    await inv2.fill('#fb-desc', 'Network connection logs are missing from the report.');
    await inv2.fill('#fb-remarks', 'Priority: high');
    await inv2.click('button:has-text("Submit Feedback")');
    await inv2.waitForTimeout(2500);
    const t1 = await bodyText(inv2);
    if (!t1.includes('Network connection logs are missing')) fail('feedback not listed for investigator');

    await admin.goto(BASE + '/feedback', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1200);
    const t2 = await bodyText(admin);
    if (!t2.includes('Network connection logs are missing')) fail('feedback not visible to admin');
    await admin.click('button:has-text("Respond")');
    await admin.waitForSelector('div[role=dialog]', { timeout: 10000 });
    await admin.fill('textarea[aria-label="Response"]', 'Logs attached; revised report v2 uploaded.');
    await admin.click('div[role=dialog] button:has-text("Send Response")');
    await admin.waitForTimeout(2500);

    await inv2.goto(BASE + '/feedback', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(1200);
    const t3 = await bodyText(inv2);
    if (!t3.includes('Logs attached; revised report v2 uploaded')) fail('admin response not visible to investigator');
    // report itself untouched
    const reps = await inv2.request.get(BASE + '/reports/mine', { headers: { Authorization: `Bearer ${inv2Tok}` } });
    const rlist = await reps.json();
    const rep = rlist.find((r) => r.case_id === caseId);
    if (!rep || rep.version !== 1) fail('feedback mutated the report (version changed)');
    // the unassigned owner sees no feedback for this case
    const ownerFb = await inv1.request.get(BASE + '/feedback/mine', { headers: { Authorization: `Bearer ${inv1Tok}` } });
    const ownerList = await ownerFb.json();
    if (Array.isArray(ownerList) && ownerList.some((f) => f.case_id === caseId)) fail('unassigned owner sees case feedback');
    return 'filed -> responded -> visible; report still v1; owner sees nothing';
  });

  /* ---------------- 16. notifications + lifecycle strips ---------------- */
  await step(16, 'notifications mark-all-read + 10-status lifecycle on both dashboards', async () => {
    await inv1.goto(BASE + '/notifications', { waitUntil: 'load', timeout: 60000 });
    await inv1.waitForTimeout(1200);
    let t = lower(await bodyText(inv1));
    if (!t.includes('unread')) fail('notifications page has no unread indicator');
    await inv1.click('button:has-text("Mark all read")');
    await inv1.waitForTimeout(1800);
    t = lower(await bodyText(inv1));
    if (t.includes('unread') && !t.includes('0 unread')) fail('unread count not cleared');

    const statuses = ['submitted', 'pending admin review', 'accepted', 'rejected',
      'additional info required', 'under examination', 'report in progress',
      'report ready', 'feedback submitted', 'closed'];
    await inv1.goto(BASE + '/dashboard', { waitUntil: 'load', timeout: 60000 });
    await inv1.waitForTimeout(2500);
    const d1 = lower(await bodyText(inv1));
    if (!d1.includes('case lifecycle')) fail('investigator dashboard missing lifecycle strip');
    for (const s of statuses) if (!d1.includes(s)) fail('investigator lifecycle missing "' + s + '"');

    await admin.goto(BASE + '/dashboard', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(3000);
    const d2 = lower(await bodyText(admin));
    if (!d2.includes('case lifecycle')) fail('admin dashboard missing lifecycle strip');
    for (const s of statuses) if (!d2.includes(s)) fail('admin lifecycle missing "' + s + '"');
    return 'notifications cleared; 10/10 statuses on both dashboards';
  });

  /* ---------------- report ---------------- */
  console.log('\n================ SUMMARY ================');
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`${results.length - fails.length}/${results.length} workflow checks PASS`);
  for (const [, n, d] of fails) console.log(`  FAIL ${n} :: ${d}`);
  const uniqBad = [...new Set(badResponses)];
  const expected = uniqBad.filter((b) =>
    b.startsWith('400 POST /auth/login') || b.startsWith('409 POST /cases/') ||
    b.startsWith('400 POST /auth/register') // inv2/inv3 already on an existing DB
  );
  const unexpected = uniqBad.filter((b) => !expected.includes(b));
  if (expected.length) console.log('expected HTTP>=400 (login 400, dup case number 409, re-register 400):', JSON.stringify(expected));
  if (unexpected.length) console.log('UNEXPECTED HTTP>=400 seen:', JSON.stringify(unexpected.slice(0, 20)));
  else console.log('0 unexpected HTTP>=400 responses');
  const uniqErr = [...new Set(consoleErrors)];
  if (uniqErr.length) console.log('page/console errors:', JSON.stringify(uniqErr.slice(0, 10)));
  else console.log('0 page/console errors');

  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });

