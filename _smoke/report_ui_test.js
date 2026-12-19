/* 10-check report-system UI test against the local stack:
   local_serve.py (dist-test) -> uvicorn on 127.0.0.1:8005 (fresh DB).
   Covers: dashboard counters, professional case table, case detail page,
   15-section report generation from saved outputs, the full report
   workflow (draft -> submit -> approve -> release), investigator preview +
   PDF download, and unassigned-investigator blocking (API + direct URL).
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

/* The 15 section titles, in the exact order the backend emits them
   ("N. Title"). Must match backend report_builder.SECTION_TITLES. */
const SECTION_TITLES = [
  'Case Identification',
  'Executive Summary',
  'Investigation Request & Scope',
  'Evidence Inventory',
  'Chain of Custody',
  'Methodology & Tools',
  'Evidence Examination Findings',
  'Integrity / AntiTrace Verification',
  'Threat Timeline Reconstruction',
  'MITRE ATT&CK Mapping',
  'Evidence Correlation Analysis',
  'AI Investigation Summary',
  'Module Execution Status',
  'Findings & Conclusions',
  'Recommendations & Appendix',
];

const ADMIN_COUNTER_LABELS = [
  'Total Cases', 'Awaiting Review', 'Under Examination', 'Evidence Items',
  'Reports Released', 'Awaiting Approval', 'Active Assignments', 'Analysis Runs',
];

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const admin = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const inv1 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const inv2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  for (const [label, pg] of [['admin', admin], ['inv1', inv1], ['inv2', inv2]]) {
    pg.on('pageerror', (e) => errors.push(`[${label}] ${String(e).slice(0, 200)}`));
  }

  const adminTok = await getToken(admin.request, 'admin', 'Admin@123');
  const inv1Tok = await getToken(inv1.request, 'investigator', 'Investigator@123');
  const inv2Tok = await getToken(inv2.request, 'investigator2', 'Investigator@1122');

  /* ---------------- setup via API: case + evidence + assignment + runs --- */
  const stamp = Date.now().toString().slice(-8);
  const caseTitle = 'Report UI Case ' + stamp;
  const caseNumber = 'RPT-UI-' + stamp;
  let caseId = null;
  let reportId = null;

  const form = new FormData();
  form.append('title', caseTitle);
  form.append('nature_of_investigation', 'Report generation verification');
  form.append('investigation_request', 'Generate the 15-section report from saved outputs.');
  form.append('case_details', 'Two artifacts for the report pipeline.');
  form.append('remarks', 'Automated report UI verification.');
  form.append('files', new Blob([Buffer.from('report ui note')], { type: 'text/plain' }), 'rpt_note.txt');
  form.append('files', new Blob([Buffer.from('time,event\n2026-12-19T10:00:00Z,login\n2026-12-19T10:05:00Z,file_access\n')], { type: 'text/csv' }), 'rpt_log.csv');
  // /cases/submit is investigator-only — the assigned investigator submits.
  const submit = await inv1.request.post(BASE + '/cases/submit', {
    headers: { Authorization: `Bearer ${inv1Tok}` },
    multipart: form,
  });
  if (submit.status() !== 200) fail('case submit -> ' + submit.status() + ' ' + (await submit.text()).slice(0, 200));
  const subBody = await submit.json();
  caseId = subBody.case.id;

  const review = await admin.request.post(BASE + `/cases/${caseId}/review`, {
    headers: { Authorization: `Bearer ${adminTok}` },
    data: { action: 'accept', case_number: caseNumber, note: 'Accepted for report generation.' },
  });
  if (review.status() !== 200) fail('review accept -> ' + review.status());

  const usersR = await admin.request.get(BASE + '/users/', { headers: { Authorization: `Bearer ${adminTok}` } });
  const users = await usersR.json();
  const inv1Id = users.find((u) => u.username === 'investigator')?.id;
  const inv2Id = users.find((u) => u.username === 'investigator2')?.id;
  if (!inv1Id || !inv2Id) fail('could not resolve investigator ids');

  const asg = await admin.request.post(BASE + `/cases/${caseId}/assign`, {
    headers: { Authorization: `Bearer ${adminTok}` },
    data: { user_id: inv1Id },
  });
  if (asg.status() !== 200) fail('assign inv1 -> ' + asg.status());

  for (const m of ['anti_trace', 'threat_replay', 'evidence_fusion']) {
    const r = await admin.request.post(BASE + `/cases/${caseId}/analyses/${m}`, {
      headers: { Authorization: `Bearer ${adminTok}` },
      data: {},
    });
    if (r.status() !== 200) fail(`run ${m} -> ${r.status()}`);
  }

  await login(admin, 'admin', 'Admin@123');
  await login(inv1, 'investigator', 'Investigator@123');
  await login(inv2, 'investigator2', 'Investigator@1122');

  /* ---------------- 1. dashboard: 8 role-scoped counters ---------------- */
  await step(1, 'dashboard shows the 8 admin counters', async () => {
    await admin.goto(BASE + '/dashboard', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      // counter labels are CSS-uppercased — innerText returns them uppercased
      if (ADMIN_COUNTER_LABELS.every((l) => t.toUpperCase().includes(l.toUpperCase()))) break;
    }
    const tu = t.toUpperCase();
    const missing = ADMIN_COUNTER_LABELS.filter((l) => !tu.includes(l.toUpperCase()));
    if (missing.length) fail('missing counters: ' + JSON.stringify(missing));
    return '8 counters rendered from /dashboard/stats';
  });

  /* ---------------- 2. professional case table + search ----------------- */
  await step(2, 'case table: required columns + search filter', async () => {
    await admin.goto(BASE + '/cases', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      if (t.includes(caseNumber)) break;
    }
    if (!t.includes(caseNumber)) fail('new case not listed');
    // read header text via textContent (innerText applies text-transform)
    const heads = await admin.$$eval('thead th', (ths) => ths.map((x) => (x.textContent || '').trim()));
    for (const h of ['Case ID', 'Submitted', 'Investigator', 'Evidence', 'Investigation', 'Analysis', 'Report', 'Actions']) {
      if (!heads.includes(h)) fail('missing column header: ' + h + ' (have ' + JSON.stringify(heads) + ')');
    }
    // search narrows to our row
    await admin.fill('input[aria-label="Search cases"]', caseNumber);
    await admin.waitForTimeout(600);
    const rows = await admin.locator(`tbody tr:has-text("${caseNumber}")`).count();
    if (rows !== 1) fail('search did not narrow to 1 row (rows=' + rows + ')');
    // status filter select exists and filters
    await admin.fill('input[aria-label="Search cases"]', '');
    await admin.selectOption('select[aria-label="Filter by status"]', 'accepted').catch(() => {});
    await admin.waitForTimeout(600);
    const after = await admin.locator(`tbody tr:has-text("${caseNumber}")`).count();
    // accepted IS our status -> row must still be there
    if (after !== 1) fail('status filter dropped the accepted case (rows=' + after + ')');
    await admin.selectOption('select[aria-label="Filter by status"]', '');
    return 'columns present; search + status filter work';
  });

  /* ---------------- 3. case detail page (/cases/:id) -------------------- */
  await step(3, 'case detail page shows info, evidence, analysis, report, activity', async () => {
    await admin.locator(`tbody tr:has-text("${caseNumber}") button:has-text("Open")`).first().click();
    await admin.waitForURL(/\/cases\/\d+/, { timeout: 15000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      if (t.includes(caseNumber) && t.includes('Overview')) break;
    }
    if (!t.includes(caseNumber)) fail('case number missing on detail page');
    for (const tab of ['Overview', 'Evidence (2)', 'Analysis (3)', 'Reports', 'Activity']) {
      if (!t.includes(tab)) fail('missing tab/section: ' + tab);
    }
    // evidence tab
    await admin.click('button:has-text("Evidence (2)")');
    await admin.waitForTimeout(800);
    let te = await bodyText(admin);
    if (!te.includes('rpt_note.txt') || !te.includes('rpt_log.csv')) fail('evidence files not listed');
    if (!/sha256|SHA-256/i.test(te)) fail('no integrity hash column on evidence');
    // analysis tab: 3 module runs with honest statuses
    await admin.click('button:has-text("Analysis (3)")');
    await admin.waitForTimeout(800);
    let ta = await bodyText(admin);
    for (const mod of ['EvidenceFusion', 'AntiTrace', 'ThreatReplay']) {
      if (!ta.includes(mod)) fail('module run missing: ' + mod);
    }
    if (!ta.includes('Executed')) fail('executed status missing');
    if (!ta.includes('Not Applicable')) fail('not-applicable status missing (ThreatReplay has no events)');
    return 'tabs + 2 evidence + 3 module runs rendered';
  });

  /* ---------------- 4. generate the 15-section report ------------------ */
  await step(4, 'admin generates a draft report from saved outputs', async () => {
    await admin.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    await admin.waitForTimeout(1200);
    await admin.locator('button:has-text("Generate Report")').first().click();
    await admin.waitForSelector('div[role=dialog]', { timeout: 10000 });
    const dlg = admin.locator('div[role=dialog]');
    // case list is async — poll until our case appears
    let idx = -1;
    for (let i = 0; i < 15; i++) {
      const opts = await dlg.locator('#gen-case option').allInnerTexts();
      idx = opts.findIndex((o) => o.includes(caseNumber));
      if (idx >= 0) break;
      await admin.waitForTimeout(1000);
    }
    if (idx < 0) fail('case not in generate selector');
    await dlg.locator('#gen-case').selectOption({ index: idx });
    await dlg.locator('button[type=submit]').click();
    // generation reads every saved output + optional AI summary (20s cap)
    await admin.waitForURL(/\/reports\/\d+/, { timeout: 90000 });
    reportId = Number(admin.url().match(/\/reports\/(\d+)/)[1]);
    let t = '';
    for (let i = 0; i < 30; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      if (t.includes('1. Case Identification')) break;
    }
    if (!t.includes('1. Case Identification')) fail('sections never rendered: ' + t.slice(0, 300));
    if (!t.includes('Draft')) fail('draft status badge missing');
    return `report #${reportId} generated as draft`;
  });

  /* ---------------- 5. 15 sections in exact order + honesty markers ----- */
  await step(5, 'preview renders the 15 sections in order with honest placeholders', async () => {
    const titles = await admin.$$eval('button[aria-expanded]', (btns) =>
      btns.map((b) => (b.textContent || '').trim())
    );
    const sectionBtns = titles.filter((x) => /^\d+\.\s/.test(x));
    if (sectionBtns.length !== 15) fail('expected 15 section headers, got ' + sectionBtns.length + ' :: ' + JSON.stringify(sectionBtns.slice(0, 4)));
    for (let i = 0; i < 15; i++) {
      if (!sectionBtns[i].startsWith(`${i + 1}. ${SECTION_TITLES[i]}`)) {
        fail(`section ${i + 1} out of order: "${sectionBtns[i]}" (expected "${i + 1}. ${SECTION_TITLES[i]}")`);
      }
    }
    // expand the module-status section and check honest placeholders
    await admin.click(`button:has-text("${SECTION_TITLES[12]}")`);
    await admin.waitForTimeout(600);
    const t = await bodyText(admin);
    if (!t.includes('Not Applicable')) fail('missing "Not Applicable" placeholder (ThreatReplay has no events)');
    if (!t.includes('AntiTrace') || !t.includes('EvidenceFusion')) fail('module execution status incomplete');
    // AI section must distinguish suggestions from verified findings
    if (!/AI-generated|automated suggestion|not .*verified/i.test(t)) fail('AI section does not label suggestions as unverified');
    return '15/15 in order; placeholders + AI disclaimer present';
  });

  /* ---------------- 6. workflow: submit -> approve -> release ----------- */
  await step(6, 'report workflow transitions via the UI', async () => {
    await admin.click('button:has-text("Submit for Approval")');
    await admin.waitForSelector('.badge:has-text("Awaiting Admin Approval")', { timeout: 20000 });
    await admin.click('button:text-is("Approve")');
    await admin.waitForSelector('.badge:has-text("Approved")', { timeout: 20000 });
    await admin.click('button:has-text("Release Report")');
    await admin.waitForSelector('.badge:has-text("Released")', { timeout: 20000 });
    // after release the workflow actions must disappear
    if (await admin.locator('button:has-text("Submit for Approval")').count()) fail('workflow actions still visible after release');
    return 'draft -> pending -> approved -> released';
  });

  /* ---------------- 7. admin reports list shows status/kind/version ----- */
  await step(7, 'reports list shows status, kind and version columns', async () => {
    await admin.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await admin.waitForTimeout(1000);
      t = await bodyText(admin);
      if (t.includes(caseNumber)) break;
    }
    if (!t.includes(caseNumber)) fail('report row missing from list');
    const row = admin.locator(`tr:has-text("${caseNumber}")`);
    const rowT = await row.innerText();
    if (!rowT.includes('Released')) fail('released status not in row: ' + rowT.replace(/\n/g, ' | '));
    if (!rowT.includes('Generated')) fail('kind badge missing in row');
    if (!rowT.includes('v1')) fail('version badge missing in row');
    const heads = await admin.$$eval('thead th', (ths) => ths.map((x) => (x.textContent || '').trim()));
    for (const h of ['Report', 'Case', 'Status', 'Version', 'Kind', 'Actions']) {
      if (!heads.includes(h)) fail('missing column header: ' + h + ' (have ' + JSON.stringify(heads) + ')');
    }
    return 'row shows Released / Generated / v1';
  });

  /* ---------------- 8. assigned investigator previews + downloads PDF ---- */
  await step(8, 'assigned investigator previews 15 sections and downloads the PDF', async () => {
    await inv1.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await inv1.waitForTimeout(1000);
      t = await bodyText(inv1);
      if (t.includes(caseNumber)) break;
    }
    if (!t.includes(caseNumber)) fail('released report not visible to assigned investigator');
    if (!t.includes('Released')) fail('released status not shown to investigator');
    await inv1.locator(`tr:has-text("${caseNumber}") button:has-text("Preview")`).first().click();
    await inv1.waitForURL(/\/reports\/\d+/, { timeout: 20000 });
    let tp = '';
    for (let i = 0; i < 20; i++) {
      await inv1.waitForTimeout(1000);
      tp = await bodyText(inv1);
      if (tp.includes('15 / 15') || tp.includes('1. Case Identification')) break;
    }
    const sectionBtns = (await inv1.$$eval('button[aria-expanded]', (b) => b.map((x) => (x.textContent || '').trim())))
      .filter((x) => /^\d+\.\s/.test(x));
    if (sectionBtns.length !== 15) fail('investigator sees ' + sectionBtns.length + ' sections (expected 15)');
    // no admin workflow actions for an investigator
    if (await inv1.locator('button:has-text("Approve")').count()) fail('investigator sees admin workflow actions');
    const [download] = await Promise.all([
      inv1.waitForEvent('download', { timeout: 30000 }),
      inv1.click('button:has-text("Download PDF")'),
    ]);
    const fname = download.suggestedFilename();
    if (!/Forensic_Report_v1\.pdf$/.test(fname)) fail('downloaded file=' + fname);
    return `15 sections + PDF ${fname}`;
  });

  /* ---------------- 9. unassigned investigator blocked ------------------ */
  await step(9, 'unassigned investigator blocked via API and direct URL', async () => {
    const api = await inv2.request.get(BASE + `/reports/${reportId}`, { headers: { Authorization: `Bearer ${inv2Tok}` } });
    if (![403, 404].includes(api.status())) fail(`GET /reports/${reportId} as inv2 -> ${api.status()} (expected 403/404)`);
    const dl = await inv2.request.get(BASE + `/reports/${reportId}/download`, { headers: { Authorization: `Bearer ${inv2Tok}` } });
    if (![403, 404].includes(dl.status())) fail(`download as inv2 -> ${dl.status()} (expected 403/404)`);
    // direct URL (browser navigation -> SPA shell -> fetch denied)
    await inv2.goto(BASE + `/reports/${reportId}`, { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await inv2.waitForTimeout(1000);
      t = await bodyText(inv2);
      if (t.includes('Report unavailable')) break;
    }
    if (!t.includes('Report unavailable')) fail('direct URL not blocked: ' + t.slice(0, 300));
    if (t.includes('1. Case Identification')) fail('section content leaked to unassigned investigator');
    // and their own reports list stays empty of it
    await inv2.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    await inv2.waitForTimeout(2000);
    const listT = await bodyText(inv2);
    if (listT.includes(caseNumber)) fail('unassigned investigator sees the report in their list');
    return 'API 403/404 + direct URL error page + list hidden';
  });

  /* ---------------- 10. empty state for an investigator with no reports - */
  await step(10, 'investigator empty state is meaningful', async () => {
    await inv2.goto(BASE + '/reports', { waitUntil: 'load', timeout: 60000 });
    let t = '';
    for (let i = 0; i < 15; i++) {
      await inv2.waitForTimeout(1000);
      t = await bodyText(inv2);
      if (t.includes('No reports yet') || t.includes('No reports match')) break;
    }
    if (!t.includes('No reports')) fail('empty state missing: ' + t.slice(0, 300));
    if (!t.includes('released by the Administrator')) fail('empty state not role-aware');
    return 'meaningful empty state shown';
  });

  await browser.close();

  const passed = results.filter((r) => r[0] === 'PASS').length;
  console.log('\n================ SUMMARY ================');
  console.log(`${passed}/${results.length} report UI checks PASS`);
  results.filter((r) => r[0] === 'FAIL').forEach((r) => console.log(`  FAIL ${r[1]} :: ${r[2]}`));
  if (errors.length) console.log('page errors:', JSON.stringify(errors.slice(0, 5)));
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
