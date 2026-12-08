// Report a problem + My tickets against a practice desk (no real tickets are sent).
// Phone: serve docs/ on 8766 first (python3 -m http.server 8766 -d docs). Laptop: loads ext/ as an unpacked extension.
// node test/support-test.js [phone|laptop|both]
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const VERSION = fs.readFileSync(path.join(__dirname, '..', 'ext', 'app.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const which = process.argv[2] || 'both';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// The practice desk: follows FORMAT.md's Snag contract and checks every call against it.
function practiceDesk(log) {
  const tickets = []; let n = 11; let pushSub = null;
  const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const shots = {};
  const handler = async (route) => {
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
    if (op === 'list') return json(200, { tickets: tickets.map(({ msgs, ...t }) => ({ ...t, last: msgs[msgs.length - 1].from, count: msgs.length })) });
    if (op === 'push') { if (body.off) pushSub = null; else if (body.subscription) { if (!/^https:\/\//.test(body.subscription.endpoint || '')) return json(400, { error: 'Bad subscription' }); pushSub = body.subscription; } return json(200, { ok: true, on: !!pushSub, key: 'BPx0eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHg' }); }
    if (op === 'get') return find() ? json(200, { ticket: find() }) : json(400, { error: 'No such ticket' });
    if (op === 'reply') { const t = find(); t.msgs.push({ at: now, from: 'person', name: 'You', text: body.text }); t.status = 'person'; t.statusLabel = 'Waiting on a person'; return json(200, { ticket: t }); }
    if (op === 'set') { const t = find(); t.status = body.status; t.statusLabel = { closed: 'Closed', person: 'Waiting on a person' }[body.status]; t.msgs.push({ at: now, from: 'note', name: '', text: body.status === 'closed' ? 'Closed by you.' : 'Reopened by you.' }); return json(200, { ticket: t }); }
    if (op === 'shot') return json(200, { shot: shots[body.no] || tiny });
    return json(400, { error: 'unknown op' });
  };
  // What Gaylan does in Tallward → Setup → Support: reply to the newest ticket.
  handler.supportReplies = (text) => { const t = tickets[0]; t.msgs.push({ at: new Date().toISOString(), from: 'handler', name: 'Gaylan', text }); t.status = 'answered'; t.statusLabel = 'Answered'; t.upd = new Date().toISOString(); return t.no; };
  handler.pushOn = () => !!pushSub;
  return handler;
}

// Browsers here can't reach a real push service, so subscribing hands back a pretend address.
const FAKE_PUSH = () => {
  if (!window.PushManager) return;
  const make = () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/practice', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'x', auth: 'y' } }; }, unsubscribe: async () => { localStorage.removeItem('__fakesub'); return true; } });
  PushManager.prototype.subscribe = async function () { localStorage.setItem('__fakesub', '1'); return make(); };
  PushManager.prototype.getSubscription = async function () { return localStorage.getItem('__fakesub') ? make() : null; };
};

async function alerts(page, desk, tag, base) {
  const shot = (name, full) => page.screenshot({ path: `${OUT}/${tag}-${name}.png`, fullPage: !!full });
  // Turn on reply alerts from My tickets.
  await page.goto(base + '#tickets'); await page.waitForSelector('.tickets li');
  await page.waitForSelector('#push-on');
  await shot('7-alerts-off');
  await page.click('#push-on');
  await page.waitForSelector('.alerts-on');
  ok(desk.pushOn(), tag + ': reply alerts turned on at the desk');
  await shot('8-alerts-on');
  // Support replies while Snag is closed; next open shows it on the front page.
  const no = desk.supportReplies('Thanks! The photo comes back if you snag the page again. Fixed for this site in the next version.');
  await page.goto(base + '#'); await page.reload();
  await page.waitForSelector('[data-help-alert]:not([hidden]) .replied', { timeout: 5000 });
  ok((await page.locator('.replied').innerText()).includes(no), tag + ': front-page banner names ' + no);
  ok((await page.locator('.foot .tk-badge').innerText()) === '1', tag + ': My tickets badge shows 1');
  ok((await page.title()).startsWith('(1) '), tag + ': tab title shows (1)');
  await shot('9-banner');
  await page.locator('.foot #mytickets').scrollIntoViewIfNeeded(); await shot('10-badge');
  await page.click('.replied a');
  await page.waitForSelector('.msg.handler');
  await shot('11-reply', true);
  await page.goto(base + '#'); await page.waitForTimeout(400);
  ok(await page.locator('[data-help-alert]').isHidden() && await page.locator('.foot .tk-badge').isHidden(), tag + ': alert clears after reading');
  await page.reload(); await page.waitForTimeout(1200);
  ok(await page.locator('[data-help-alert]').isHidden(), tag + ': stays cleared after reopening');
  // Own reply is not a new reply.
  await page.goto(base + '#ticket=' + no); await page.waitForSelector('#tk-form');
  await page.fill('#tk-text', 'Great, thank you!'); await page.click('#tk-send'); await page.waitForSelector('.st-person');
  await page.goto(base + '#'); await page.reload(); await page.waitForTimeout(1200);
  ok(await page.locator('[data-help-alert]').isHidden(), tag + ': own reply is not an alert');
  // Turn off.
  await page.goto(base + '#tickets'); await page.waitForSelector('#push-off'); await page.click('#push-off'); await page.waitForSelector('#push-on');
  ok(!desk.pushOn(), tag + ': reply alerts turned off at the desk');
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
  ok(c && c.body.ctx.version === VERSION && c.body.ctx.build && c.body.ctx.screen === 'Sticker Book' && c.body.ctx.where === (tag === 'phone' ? 'web' : 'chrome-extension'), tag + ': ctx ' + JSON.stringify(c && c.body.ctx));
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
  ok(log.some(x => x.op === 'guide' && x.body.version === VERSION && x.body.text.length > 200), tag + ': user guide sent');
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
    const browser = await chromium.launch({ channel: 'chromium' }); // full Chromium: the headless shell blocks notifications
    const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
    const log = []; const desk = practiceDesk(log); await ctx.route(/tipline-relay\.michaelgaylan\.workers\.dev/, desk);
    await ctx.addInitScript(FAKE_PUSH); await ctx.grantPermissions(['notifications'], { origin: 'http://localhost:8766' });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8766/');
    await page.evaluate((r) => chrome.storage.local.set({ recipes: [r] }), RECIPE);
    await page.reload(); await page.waitForTimeout(500);
    await flow(page, log, 'phone', 'http://localhost:8766/');
    await alerts(page, desk, 'phone', 'http://localhost:8766/');
    // A real push arriving at the phone app's service worker shows an alert.
    const psw = ctx.serviceWorkers().find(w => w.url().startsWith('http://localhost:8766')) || await ctx.waitForEvent('serviceworker');
    await psw.evaluate(() => self.dispatchEvent(Object.assign(new Event('push'), { data: { json: () => ({ title: 'Reply to SUP-0012', no: 'SUP-0012', app: 'snag' }) }, waitUntil: (p) => p })));
    await page.waitForTimeout(800);
    const notes = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.title + ' | ' + n.body));
    ok(notes.some(t => t.includes('SUP-0012')), 'phone: push shows an alert: ' + notes.join('; '));
    ok(!errs.length, 'phone: no page errors ' + errs.join('; '));
    await browser.close();
  }
  if (which !== 'phone') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snag-prof-'));
    const ext = path.resolve(__dirname, '..', 'ext');
    const ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', headless: true, viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
    const log = []; const desk = practiceDesk(log); await ctx.route(/tipline-relay\.michaelgaylan\.workers\.dev/, desk);
    await ctx.addInitScript(FAKE_PUSH);
    let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const id = sw.url().split('/')[2];
    const base = `chrome-extension://${id}/app.html`;
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(base);
    await page.evaluate((r) => chrome.storage.local.set({ recipes: [r] }), RECIPE);
    await page.reload(); await page.waitForTimeout(500);
    await flow(page, log, 'laptop', base);
    await alerts(page, desk, 'laptop', base);
    // A push arriving at the extension: alert + number on Snag's icon.
    await sw.evaluate(() => chrome.action.setBadgeText({ text: '' }));
    await sw.evaluate(() => self.dispatchEvent(Object.assign(new Event('push'), { data: { json: () => ({ title: 'Reply to SUP-0012', no: 'SUP-0012', app: 'snag' }) }, waitUntil: (p) => p })));
    await page.waitForTimeout(800);
    const note = await sw.evaluate(async () => (await self.registration.getNotifications()).map(n => n.title + ' | ' + n.body));
    const badge = await sw.evaluate(() => chrome.action.getBadgeText({}));
    ok(note.some(t => t.includes('SUP-0012')) && badge === '1', 'laptop: push shows an alert and icon number: ' + note.join('; ') + ' / badge ' + badge);
    const key = await page.evaluate(() => chrome.storage.local.get('support.deviceKey'));
    ok(/^dev_/.test(key['support.deviceKey']), 'laptop: device key kept in chrome.storage.local');
    ok(!errs.length, 'laptop: no page errors ' + errs.join('; '));
    await ctx.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
