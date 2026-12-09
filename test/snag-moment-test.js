// RCP-005: the hand reaches for the recipe on the page. Needs test/ext-test (ext + localhost host permission) and the site on 8765.
const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, 'ext-test'), OUT = path.resolve(__dirname, 'shots');
(async () => {
  const ctx = await chromium.launchPersistentContext('', { headless: true, channel: 'chromium', args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  // A long page: the recipe card sits far below the life story.
  await page.goto('http://localhost:8765/jsonld.html');
  await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<h2>My life story</h2>' + '<p>It was a crisp autumn morning when I first thought about this recipe. '.repeat(1) + 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(160) + '</p>'; document.body.prepend(d); const e = document.createElement('div'); e.style.height = '1200px'; document.body.append(e); });
  const before = await page.evaluate(() => scrollY);
  sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); await self.snag(t, {}); });
  await page.waitForTimeout(1700); await page.screenshot({ path: `${OUT}/computer-snag-reach.png` });
  await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/computer-snag-grab.png` });
  await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/computer-snag-done.png` });
  const after = await page.evaluate(() => scrollY);
  const card = await page.evaluate(() => document.querySelector('.recipe-card').getBoundingClientRect().top);
  const n = await sw.evaluate(async () => ((await chrome.storage.local.get('recipes')).recipes || []).length);
  console.log('scrolled', before, '->', after, '| recipe card top now', Math.round(card), '| recipes', n, '| errors', JSON.stringify(errors));
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
