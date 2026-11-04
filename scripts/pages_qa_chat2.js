/* pages_qa_chat2.js — verifikasi balasan chat bersih (tanpa markdown) */
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('https://dhaher-labs.codeberg.page/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.click('[data-open-chat]');
  await page.fill('.chat-input', 'Mirror apa saja yang aktif?');
  await page.click('.chat-send');
  await page.waitForTimeout(18000);
  await page.screenshot({ path: '/tmp/render/qa_chat2.png' });
  console.log('CHAT2_DONE');
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
