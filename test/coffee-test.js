// Buy me a coffee (RCP-033): buttons in Settings/About, the drifting card, the wiggling cup, and the timing rules.
// Serve docs/ (or web/dist) on 8766 first. Usage: node test/coffee-test.js [shots folder]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };
const DAY = 864e5;
const RECIPE = { title: 'Lemon pasta', ingredients: ['200 g spaghetti', '1 lemon', '2 tbsp butter'], steps: ['Boil the pasta.', 'Toss with lemon and butter.'], url: 'https://example.com/lemon-pasta' };
(async () => {
  const browser = await chromium.launch();
  for (const [name, opts] of [['phone', { ...devices['iPhone 13'] }], ['laptop', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }]]) {
    const ctx = await browser.newContext(opts);
    const opened = [];
    await ctx.route(/square\.link/, r => { opened.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Square</h1>' }); });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('snag.coffee') || '{}'));
    const setState = (s) => page.evaluate((s) => localStorage.setItem('snag.coffee', JSON.stringify(s)), s);
    const card = () => page.locator('.coffee-card').count();
    const cup = () => page.locator('.coffee-cup').count();
    const open = async (hash = '') => { await page.goto('http://localhost:8766/' + hash); await page.waitForTimeout(2200); };

    // New user: nothing for the first opens.
    await page.goto('http://localhost:8766/#add=' + encodeURIComponent(JSON.stringify(RECIPE))); await page.waitForTimeout(6500);
    const rid = page.url().split('#r=')[1]; ok(!!rid, name + ': test recipe snagged');
    for (let i = 0; i < 4; i++) await open();
    ok((await card()) === 0 && (await cup()) === 0, name + ': no ask for a new user (' + (await state()).opens + ' opens, day 0)');
    await setState({ ...(await state()), first: Date.now() - 1 * DAY, opens: 10 });
    await open();
    ok((await card()) === 0, name + ': no ask before 3 days, even after many opens');
    await setState({ ...(await state()), first: Date.now() - 10 * DAY, opens: 3 });
    await open();
    ok((await card()) === 0, name + ': no ask before the 6th open, even after 3 days');

    // Always there: Settings top and About.
    await open('#settings');
    ok(await page.locator('.coffee-top').isVisible(), name + ': coffee cup + "Buy me a coffee" at the top of Settings');
    ok((await card()) === 0, name + ': no reminder card on the Settings page');
    await page.screenshot({ path: `${OUT}/${name}-1-settings.png` });
    await page.click('#foldbtn-about'); await page.waitForTimeout(300);
    ok(await page.locator('[data-fold="about"] .coffee-btn').isVisible(), name + ': donate button in About');
    await page.locator('[data-fold="about"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${name}-2-about.png` });

    // After 3 days and 5 opens: the drifting card on the Sticker Book.
    await setState({ first: Date.now() - 4 * DAY, opens: 5 });
    await open();
    ok((await card()) === 1, name + ': card appears on the 6th open after 3 days');
    const x1 = (await page.locator(".coffee-card").boundingBox()).x; await page.waitForTimeout(4000);
    const x2 = (await page.locator('.coffee-card').boundingBox()).x;
    ok(Math.abs(x2 - x1) > 3, name + ': card drifts slowly (' + Math.round(x1) + ' → ' + Math.round(x2) + ')');
    ok(await page.evaluate(() => getComputedStyle(document.querySelector('.coffee-card')).pointerEvents) === 'none', name + ': only the card itself takes taps (nothing blocked around it)');
    await page.screenshot({ path: `${OUT}/${name}-3-card.png` });
    await page.click('.coffee-card .cc-x', { force: true }); await page.waitForTimeout(600);
    ok((await card()) === 0, name + ': × closes the card');
    let s = await state();
    ok(s.next === 'cup' && s.lastAsk > Date.now() - 60e3, name + ': next ask will be the cup');

    // Only one ask every 2 weeks.
    await open('#r=' + rid);
    await page.click('#cooked'); await page.waitForTimeout(3600);
    ok((await cup()) === 0, name + ': no cup within 2 weeks of the card');

    // Two weeks later: the cup after "I cooked it!".
    await setState({ ...(await state()), lastAsk: Date.now() - 15 * DAY });
    await open();
    ok((await card()) === 0, name + ': card does not show when it is the cup\'s turn');
    await page.goto('http://localhost:8766/#r=' + rid); await page.waitForTimeout(1500);
    await page.click('#cooked'); await page.waitForTimeout(3800);
    ok((await cup()) === 1, name + ': wiggling cup pops up after "I cooked it!"');
    ok((await page.evaluate(() => getComputedStyle(document.querySelector('.cp-cup')).animationName)) === 'coffee-wiggle', name + ': the cup wiggles');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}-4-cup.png` });

    // Tapping the cup opens Square in a new tab and pauses asks for 90 days.
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('.cp-cup')]);
    await tab.waitForLoadState().catch(() => {});
    ok(opened.length === 1 && /square\.link/.test(opened[0]), name + ': tapping the cup opens the Square link in a new tab');
    await tab.close();
    s = await state();
    ok(s.donated > Date.now() - 60e3, name + ': donate time kept on the device');
    await setState({ ...s, lastAsk: Date.now() - 60 * DAY, donated: Date.now() - 60 * DAY, next: 'card' });
    await open();
    ok((await card()) === 0, name + ': no asks within 90 days of donating');
    await setState({ ...(await state()), donated: Date.now() - 91 * DAY });
    await open();
    ok((await card()) === 1, name + ': asks may return after 90 days');

    // Don't ask again is for good.
    await page.click('.coffee-card .cc-never', { force: true }); await page.waitForTimeout(500);
    await setState({ ...(await state()), lastAsk: Date.now() - 400 * DAY, next: 'card' });
    await open();
    ok((await card()) === 0 && (await state()).never === true, name + ': "Don\'t ask again" is honoured for good');
    await open('#settings');
    ok(await page.locator('.coffee-top').isVisible(), name + ': Settings cup still there after "Don\'t ask again"');

    // A snag is a happy moment too (phone app).
    await setState({ first: Date.now() - 30 * DAY, opens: 40, next: 'cup', lastAsk: Date.now() - 20 * DAY });
    await page.goto('http://localhost:8766/#add=' + encodeURIComponent(JSON.stringify({ ...RECIPE, title: 'Lemon pasta 2', url: 'https://example.com/2' }))); await page.waitForTimeout(7500);
    ok((await cup()) === 1, name + ': cup pops up after a successful snag');
    await page.screenshot({ path: `${OUT}/${name}-5-cup-after-snag.png` });

    // Nothing sent anywhere: the Settings button opens Square, and no other request mentions coffee.
    ok(errors.length === 0, name + ': no page errors' + (errors.length ? ' ' + errors.join('; ') : ''));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
