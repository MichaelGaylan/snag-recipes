// Settings page (RCP-027): folds start closed, open one at a time, theme choice is kept. Serve web/dist (or docs/) on 8766 first.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };
(async () => {
  const browser = await chromium.launch();
  for (const [name, opts] of [['phone', { ...devices['iPhone 13'] }], ['laptop', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:8766/'); await page.waitForTimeout(600);
    ok(await page.locator('a.gear').isVisible(), name + ': gear on Sticker Book');
    await page.screenshot({ path: `${OUT}/${name}-1-gear.png` });
    await page.click('a.gear'); await page.waitForTimeout(300);
    const open = () => page.$$eval('.folds.top > .fold', s => s.filter(x => !x.querySelector(':scope > .foldbody').hidden).map(x => x.dataset.fold));
    ok((await open()).length === 0, name + ': all sections closed to start');
    await page.screenshot({ path: `${OUT}/${name}-2-settings.png` });
    await page.click('#foldbtn-themes'); await page.waitForTimeout(300);
    ok(JSON.stringify(await open()) === '["themes"]', name + ': Themes opens');
    await page.screenshot({ path: `${OUT}/${name}-3-themes.png` });
    await page.click('#foldbtn-help'); await page.waitForTimeout(300);
    ok(JSON.stringify(await open()) === '["help"]', name + ': opening Help closes Themes');
    const topics = await page.locator('[data-fold="help"] .fold.sub').count();
    ok(topics >= 8, name + ': Help has ' + topics + ' guide topics');
    await page.click('#foldbtn-help3'); await page.waitForTimeout(300);
    await page.click('#foldbtn-help4'); await page.waitForTimeout(400);
    const subOpen = await page.$$eval('[data-fold="help"] .fold.sub', s => s.filter(x => !x.querySelector('.foldbody').hidden).map(x => x.dataset.fold));
    ok(JSON.stringify(subOpen) === '["help4"]', name + ': Help topics also open one at a time');
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-4-help.png` });
    await page.click('#foldbtn-about'); await page.waitForTimeout(300);
    ok(JSON.stringify(await open()) === '["about"]', name + ': About opens, Help closes');
    ok((await page.textContent('[data-fold="about"]')).includes('0.8.0'), name + ': About shows the version');
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-5-about.png` });
    await page.click('#foldbtn-about'); await page.waitForTimeout(200);
    ok((await open()).length === 0, name + ': tapping an open section closes it');
    await page.click('#foldbtn-problem'); await page.click('#st-report'); await page.waitForTimeout(300);
    ok(page.url().endsWith('#report'), name + ': Report a problem opens the report form');
    // Theme choice is kept: pick a test theme, reload, still applied.
    await page.goto('http://localhost:8766/#settings'); await page.waitForTimeout(300);
    await page.evaluate(() => { window.SnagSettings.THEMES.push({ id: 'test', name: 'Test', vars: { '--sun': 'rgb(1, 2, 3)' } }); });
    await page.evaluate(() => window.SnagSettings.choose('test'));
    ok(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(1, 2, 3)', name + ': choosing a theme recolours the app');
    await page.reload(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => localStorage.getItem('snag.theme')) === 'test', name + ': theme choice saved on this install');
    ok(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(255, 210, 63)', name + ': an unknown saved theme falls back to Snag Classic');
    ok(!errors.length, name + ': no page errors ' + errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
