/* Capture live screenshots for the report (node playwright). */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
const SITE = 'https://minor-project-8i9f.netlify.app';
const FIGS = path.resolve(__dirname, 'figs');

(async () => {
  fs.mkdirSync(FIGS, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(SITE + '/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1200);
  try { await page.click('button:has-text("Accept")', { timeout: 3000 }); await page.waitForTimeout(500); } catch {}
  await page.screenshot({ path: path.join(FIGS, 'fig4_login.png') });
  console.log('shot: login');

  await page.fill('input[placeholder="Enter your username or email"]', 'admin');
  await page.fill('input[placeholder="Enter your password"]', 'Admin@123');
  await page.click('button[type=submit]');
  await page.waitForURL('**/dashboard', { timeout: 45000 });
  // The dashboard fans out to per-case verify-all; give the stats time to
  // resolve so the figure shows real numbers instead of loading skeletons.
  await page.waitForTimeout(7000);
  await page.screenshot({ path: path.join(FIGS, 'fig5_dashboard.png') });
  console.log('shot: dashboard');

  await page.goto(SITE + '/evidence-fusion', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(FIGS, 'fig6_graph.png') });
  console.log('shot: graph');

  await page.goto(SITE + '/threat-replay', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(FIGS, 'fig7_threatreplay.png') });
  console.log('shot: threat-replay');

  await page.goto(SITE + '/anti-trace', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(FIGS, 'fig8_antitrace.png') });
  console.log('shot: anti-trace');

  await browser.close();
  for (const n of fs.readdirSync(FIGS).sort()) {
    console.log(n, fs.statSync(path.join(FIGS, n)).size);
  }
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
