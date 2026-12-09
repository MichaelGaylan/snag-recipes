// Hands-free in cook mode with fake speech services: never spins, never listens while talking, gives up cleanly. Web dist on 8766.
const { chromium, devices } = require('playwright');
const R = { id: 'r1', title: 'Test', ingredients: ['1 egg'], steps: ['One. Say next.', 'Two.', 'Three.'].map(t => ({ text: t, section: '' })), url: 'https://example.com/a', addedAt: new Date().toISOString(), cooked: 0, tags: [], autoTagged: 3 };
const fakes = (mode) => {
  window.__log = [];
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => ({ cancel() {}, speak(u) { window.__log.push('speak'); setTimeout(() => u.onend && u.onend(), 150); } }) });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  window.SpeechRecognition = function () {
    const me = this; window.__last = me;
    me.start = () => { window.__log.push('start'); if (mode === 'dies') setTimeout(() => me.onend && me.onend(), 50); };
    me.abort = () => { window.__log.push('abort'); };
  };
};
(async () => {
  const browser = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok - ' : 'FAIL: ') + m); if (!c) fails++; };
  for (const mode of ['dies', 'hears', 'homescreen']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(fakes, mode);
    if (mode === 'homescreen') await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8766/'); await page.evaluate((r) => chrome.storage.local.set({ recipes: [r] }), R);
    await page.goto('http://localhost:8766/#r=r1'); await page.reload(); await page.waitForTimeout(500);
    await page.click('#cookmode'); await page.waitForTimeout(300);
    await page.click('[data-c="voice"]'); await page.waitForTimeout(mode === 'dies' ? 3500 : 800);
    const log = await page.evaluate(() => window.__log);
    if (mode === 'dies') {
      ok(log.filter(x => x === 'start').length <= 4, 'dies: restarts are limited (' + log.filter(x => x === 'start').length + ')');
      ok(!(await page.locator('.cpill.mic.on').count()), 'dies: Hands-free turns itself off');
    }
    if (mode === 'hears') {
      ok(log.indexOf('start') > log.indexOf('speak'), 'hears: listens only after talking');
      // A "next" heard while talking is ignored; after talking, one "next" moves one step.
      await page.evaluate(() => { const r = window.__last; r.onresult({ results: [[{ transcript: 'next' }]] }); });
      await page.waitForTimeout(100);
      ok((await page.locator('.ctitle span').innerText()) === 'Step 2 of 3', 'hears: one next = one step');
      await page.evaluate(() => { const r = window.__last; r.onresult({ results: [[{ transcript: 'next' }]] }); });
      ok((await page.locator('.ctitle span').innerText()) === 'Step 2 of 3', 'hears: ignores what it hears while talking');
    }
    if (mode === 'homescreen') {
      ok(!log.length, 'home screen: does not try to listen');
      ok((await page.locator('.cook .toast').innerText()).includes('home-screen'), 'home screen: explains why');
    }
    await page.click('[data-c="next"]'); await page.waitForTimeout(200);
    ok(/Step [23] of 3/.test(await page.locator('.ctitle span').innerText()), mode + ': Next button still works');
    ok(!errs.length, mode + ': no errors ' + errs.join(' | '));
    await ctx.close();
  }
  await browser.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
