/* pages_qa_shot.js — QA visual situs dhaher-labs.codeberg.page
   Scroll bertahap (picu reveal-on-scroll), buka chat widget, screenshot. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('https://dhaher-labs.codeberg.page/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);

  // scroll bertahap sampai bawah supaya IntersectionObserver reveal jalan
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y <= h; y += 500) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 220));
    }
    window.scrollTo(0, h);
  });
  await page.waitForTimeout(1200);

  // screenshot bagian graph setelah scroll
  await page.evaluate(() => document.getElementById('ekosistem').scrollIntoView());
  await page.waitForTimeout(1800);
  await page.screenshot({ path: '/tmp/render/qa_graph.png' });

  // screenshot bagian repositori
  await page.evaluate(() => document.getElementById('repositori').scrollIntoView());
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/render/qa_repos.png' });

  // buka chat widget dan kirim pertanyaan uji
  await page.evaluate(() => document.getElementById('agent').scrollIntoView());
  await page.waitForTimeout(800);
  await page.click('[data-open-chat]');
  await page.waitForTimeout(700);
  await page.fill('.chat-input', 'Apa itu BlackHornet?');
  await page.click('.chat-send');
  await page.waitForTimeout(20000); // tunggu balasan LLM remote
  await page.screenshot({ path: '/tmp/render/qa_chat.png' });

  // full page setelah semua reveal
  await page.screenshot({ path: '/tmp/render/qa_full.png', fullPage: true });

  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  console.log('QA_DONE', errors.length ? 'JS_ERRORS:' + errors.join('|') : 'no-js-errors');
  await browser.close();
})().catch(e => { console.error('QA_FAIL', e.message); process.exit(1); });
