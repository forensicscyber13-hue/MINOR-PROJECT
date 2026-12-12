/* Render FINAL_REPORT.html -> A4 PDF (headless Chromium print). */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const EXE = 'C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';

(async () => {
  const root = path.resolve(__dirname, '..');
  const src = path.join(root, 'FINAL_REPORT.html');
  const outs = [
    path.join(root, 'EvidenceFusion_Final_Report.pdf'),
    'C:\\Users\\ABHISHEK\\Desktop\\EvidenceFusion_Final_Report.pdf',
  ];

  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage();
  await page.goto('file:///' + src.replace(/\\/g, '/'), { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800); // let the logo decode
  await page.pdf({ path: outs[0], format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();

  fs.copyFileSync(outs[0], outs[1]);
  const kb = Math.round(fs.statSync(outs[0]).size / 1024);
  console.log('PDF written:');
  console.log('  ' + outs[0] + '  (' + kb + ' KB)');
  console.log('  ' + outs[1] + '  (copy)');
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
