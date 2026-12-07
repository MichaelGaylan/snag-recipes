// Report a problem + My tickets against a practice desk (no real tickets are sent).
// Phone: serve docs/ on 8766 first (python3 -m http.server 8766 -d docs). Laptop: loads ext/ as an unpacked extension.
// node test/support-test.js [phone|laptop|both]
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const which = process.argv[2] || 'both';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// The practice desk: follows FORMAT.md's Snag contract and checks every call against it.
function practiceDesk(log) {
  const tickets = []; let n = 11;
  const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const shots = {};
  return async (route) => {
    const req = route.request(); const op = req.url().split('/support/')[1];
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, GET' } });
    const auth = req.headers()['authorization'] || '';
    const body = JSON.parse(req.postData() || '{}');
    log.push({ op, auth, body });
    if (!/^Bearer dev_[A-Za-z0-9_-]{32,128}$/.test(auth)) return json(401, { error: 'Bad key' });
    if (body.app !== 'snag') return json(403, { error: 'Unknown app' });
    const now = new Date().toISOString();
    const find = () => tickets.find(t => t.no === body.no);
    if (op === 'guide') return json(200, { ok: true, app: 'snag', version: body.version, chars: body.text.length });
    if (op === 'create') {
      if (body.text.startsWith('rate limit me')) return json(429, { error: 'Too many tickets from here for now. Try again later.' });
      const no = 'SUP-00' + (++n);
      const msgs = [{ at: now, from: 'person', name: body.name || '', text: body.text, ...(body.shot ? { shot: 0 } : {}) }];
      if (body.shot) shots[no] = body.shot;
      if (/steps/i.test(body.text)) msgs.push({ at: now, from: 'assistant', name: 'Snag assistant', text: 'Some sites leave the steps out of their recipe data. Open the recipe page, select the steps, then right-click the selection and choose Snag it! to add them.\n\nAnswered by the Snag assistant. Reply if this didn’t help.' });
      const t = { no, app: 'snag', biz: 'Snag', subject: body.text.slice(0, 60), status: msgs.length > 1 ? 'answered' : 'new', at: now, upd: now, by: { name: body.name, email: body.email }, ctx: body.ctx, shots: body.shot ? 1 : 0, msgs };
      t.statusLabel = { answered: 'Answered', new: 'New' }[t.status];
      tickets.unshift(t);
      return json(201, { ticket: t });
    }
    if (op === 'list') return json(200, { tickets: tickets.map(({ msgs, ...t }) => ({ ...t, last: now, count: msgs.length })) });
    if (op === 'get') return find() ? json(200, { ticket: find() }) : json(400, { error: 'No such ticket' });
    if (op === 'reply') { const t = find(); t.msgs.push({ at: now, from: 'person', name: 'You', text: body.text }); t.status = 'person'; t.statusLabel = 'Waiting on a person'; return json(200, { ticket: t }); }
    if (op === 'set') { const t = find(); t.status = body.status; t.statusLabel = { closed: 'Closed', person: 'Waiting on a person' }[body.status]; t.msgs.push({ at: now, from: 'note', name: '', text: body.status === 'closed' ? 'Closed by you.' : 'Reopened by you.' }); return json(200, { ticket: t }); }
    if (op === 'shot') return json(200, { shot: shots[body.no] || tiny });
    return json(400, { error: 'unknown op' });
  };
}

async function flow(page, log, tag, base) {
  const shot = (name, full) => page.screenshot({ path: `${OUT}/${tag}-${name}.png`, fullPage: !!full });
  // Seed one recipe so the recipe link can be tried.
  await page.locator('.foot #report').scrollIntoViewIfNeeded();
  await shot('1-footer');
  await page.locator('.foot #report').click();
  await page.waitForSelector('#rp-text');
  ok(page.url().endsWith('#report'), tag + ': Report a problem opens');
  await page.fill('#rp-text', 'My card 4111 1111 1111 1111 cost $12.99. I snagged a cake and the steps came out empty.');
  // A screenshot: make one of the Sticker Book itself.
  const png = path.join(os.tmpdir(), 'snag-shot.png');
  const sp = await page.context().newPage();
  await sp.goto('file://' + path.join(__dirname, 'site', 'jsonld.html'));
  fs.writeFileSync(png, await sp.screenshot()); await sp.close();
  await page.setInputFiles('#rp-shot', png);
  await page.waitForSelector('#rp-prev:not([hidden])');
  await page.fill('#rp-name', 'Pat Cook');
  await page.fill('#rp-email', 'pat@example.com');
  await shot('2-report', true);
  await page.click('#rp-send');
  await page.waitForSelector('.ticketno');
  await shot('3-sent');
  const c = log.find(x => x.op === 'create');
  ok(c && c.body.app === 'snag', tag + ': create sends app "snag"');
  ok(c && /^data:image\/jpeg;base64,/.test(c.body.shot) && c.body.shot.length <= 900000, tag + ': screenshot shrunk to JPEG under 900,000 chars (' + (c && c.body.shot.length) + ')');
  ok(c && !/4111|12\.99/.test(c.body.text), tag + ': card number and amount scrubbed: ' + (c && c.body.text.slice(0, 70)));
  ok(c && c.body.ctx.version === '0.7.0' && c.body.ctx.build && c.body.ctx.screen === 'Sticker Book' && c.body.ctx.where === (tag === 'phone' ? 'web' : 'chrome-extension'), tag + ': ctx ' + JSON.stringify(c && c.body.ctx));
  ok(await page.locator('.msg.assistant').count() === 1, tag + ': first answer shown');
  // My tickets → open → reply → close → reopen
  await page.click('.bar a[href="#tickets"], .row a[href="#tickets"] >> nth=0');
  await page.waitForSelector('.tickets li');
  await shot('4-tickets');
  await page.click('.tickets a');
  await page.waitForSelector('#tk-form');
  await page.click('[data-shot]'); await page.waitForSelector('.msg .shotprev');
  await page.fill('#tk-text', 'Thanks, that worked for the steps. The photo is still missing though.');
  await page.click('#tk-send'); await page.waitForSelector('.st-person');
  await shot('5-ticket', true);
  await page.click('#tk-close'); await page.waitForSelector('#tk-reopen');
  ok(log.some(x => x.op === 'set' && x.body.status === 'closed'), tag + ': close ticket');
  await page.click('#tk-reopen'); await page.waitForSelector('#tk-form');
  // Every call signed with the same device key and app tag.
  const keys = new Set(log.map(x => x.auth));
  ok(keys.size === 1 && log.every(x => x.body.app === 'snag'), tag + ': one device key, app on every call (' + log.map(x => x.op).join(',') + ')');
  await page.waitForTimeout(3500);
  ok(log.some(x => x.op === 'guide' && x.body.version === '0.7.0' && x.body.text.length > 200), tag + ': user guide sent');
  // Recipe link: from a recipe, the page address goes with it.
  await page.goto(base + '#');
  await page.waitForTimeout(400);
  await page.locator('[data-group="Meal"]').click();
  await page.locator('[data-tag="Desserts"]').click();
  await page.waitForTimeout(800);
  await page.locator('.sticker').first().click();
  await page.waitForSelector('#problem');
  await page.click('#problem');
  await page.waitForSelector('#rp-text');
  await shot('6-recipe-report');
  await page.fill('#rp-text', 'rate limit me');
  await page.click('#rp-send');
  await page.waitForSelector('#rp-err:not([hidden])');
  ok((await page.locator('#rp-err').innerText()).includes('Too many tickets'), tag + ': 429 message shown');
  await page.fill('#rp-text', 'The ingredient list is in the wrong order.');
  await page.click('#rp-send'); await page.waitForSelector('.ticketno');
  const c2 = log.filter(x => x.op === 'create').pop();
  ok(c2.body.ctx.screen === 'Recipe' && /Recipe page: http/.test(c2.body.text), tag + ': recipe report carries screen + page address');
  // Guide is not re-sent on the next start of the same version.
  const g = log.filter(x => x.op === 'guide').length;
  await page.reload(); await page.waitForTimeout(3800);
  ok(log.filter(x => x.op === 'guide').length === g, tag + ': guide not re-sent on same version');
}

const RECIPE = { id: 'r1', title: 'Lemon Drizzle Cake', site: 'example.com', url: 'https://example.com/lemon-drizzle-cake', ingredients: ['225g butter', '225g sugar', '4 eggs'], steps: ['Heat the oven.', 'Mix and bake.'], tags: ['Desserts'], autoTagged: 3, addedAt: new Date().toISOString(), color: '#ff3d8b' };

(async () => {
  if (which !== 'laptop') {
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
    const log = []; await ctx.route(/tipline-relay\.michaelgaylan\.workers\.dev/, practiceDesk(log));
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8766/');
    await page.evaluate((r) => chrome.storage.local.set({ recipes: [r] }), RECIPE);
    await page.reload(); await page.waitForTimeout(500);
    await flow(page, log, 'phone', 'http://localhost:8766/');
    ok(!errs.length, 'phone: no page errors ' + errs.join('; '));
    await browser.close();
  }
  if (which !== 'phone') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snag-prof-'));
    const ext = path.resolve(__dirname, '..', 'ext');
    const ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', headless: true, viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
    const log = []; await ctx.route(/tipline-relay\.michaelgaylan\.workers\.dev/, practiceDesk(log));
    let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const id = sw.url().split('/')[2];
    const base = `chrome-extension://${id}/app.html`;
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(base);
    await page.evaluate((r) => chrome.storage.local.set({ recipes: [r] }), RECIPE);
    await page.reload(); await page.waitForTimeout(500);
    await flow(page, log, 'laptop', base);
    const key = await page.evaluate(() => chrome.storage.local.get('support.deviceKey'));
    ok(/^dev_/.test(key['support.deviceKey']), 'laptop: device key kept in chrome.storage.local');
    ok(!errs.length, 'laptop: no page errors ' + errs.join('; '));
    await ctx.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
