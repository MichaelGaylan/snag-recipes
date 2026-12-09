// Phone version: Shortcut code on real pages -> #add intake -> Sticker Book, plus Dropbox sync. Run with servers on 8765 (site) and 8766 (web dist).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const CODE = fs.readFileSync(process.argv[2], 'utf8');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const errors = [];
  // Fake Dropbox.
  const files = new Map(); let rev = 0;
  await ctx.route(/dropboxapi\.com/, async (route) => {
    const req = route.request(); const url = req.url(); const h = req.headers();
    const arg = h['dropbox-api-arg'] ? JSON.parse(h['dropbox-api-arg']) : null;
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.endsWith('/files/list_folder')) return json(200, { entries: [...files].filter(([p]) => p.startsWith(JSON.parse(req.postData()).path.toLowerCase() + '/')).map(([p, f]) => ({ '.tag': 'file', name: p.split('/').pop(), path_lower: p, rev: f.rev })), has_more: false });
    if (url.endsWith('/files/upload')) { const r = 'r' + (++rev); files.set(arg.path.toLowerCase(), { body: req.postData(), rev: r }); return json(200, { rev: r }); }
    if (url.endsWith('/files/download')) { const f = files.get(arg.path.toLowerCase()); return f ? route.fulfill({ status: 200, body: f.body }) : json(409, { error_summary: 'path/not_found/' }); }
    if (url.endsWith('/files/delete_v2')) { files.delete(JSON.parse(req.postData()).path.toLowerCase()); return json(200, {}); }
    return json(400, { error_summary: 'unknown' });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://localhost:8766/'); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/web-empty.png' });

  // What the Shortcut does: run the code on the page, then open the address it returns.
  async function shortcutUnused(site) {
    const p2 = await ctx.newPage();
    await p2.goto('http://localhost:8765/' + site);
    // The code opens Snag in the same tab itself (no Open URLs action).
    const nav = p2.waitForURL(u => u.port === '8766', { timeout: 5000 }).then(() => p2.url());
    const done = await p2.evaluate((code) => new Promise(res => { window.completion = res; (0, eval)(code); }), CODE);
    if (done !== 'Snagged') throw new Error('completion got ' + done);
    const url = await nav;
    await p2.close();
    return url;
  }
  // Shortcut: run the code on the page -> Copy to Clipboard -> Open URLs .../#paste -> tap Add.
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8766' });
  async function snagIn(site) {
    const p1 = await ctx.newPage();
    await p1.goto('http://localhost:8765/' + site);
    const text = await p1.evaluate((code) => new Promise(res => { window.completion = res; (0, eval)(code); }), CODE);
    await p1.close();
    const p2 = await ctx.newPage();
    p2.on('pageerror', e => errors.push(e.message));
    await p2.goto('http://localhost:8766/#paste');
    await p2.evaluate((t) => navigator.clipboard.writeText(t), text);
    await p2.waitForTimeout(300);
    if (site === 'jsonld.html') await p2.screenshot({ path: OUT + '/web-paste.png' });
    await p2.locator('#paste-go').click();
    await p2.waitForTimeout(800);
    const big = await p2.locator('.sbox .big').innerText().catch(() => '(none)');
    return { p2, big, len: text.length };
  }
  let t = await snagIn('jsonld.html');
  console.log('clipboard text length', t.len, '| says', t.big);
  await t.p2.screenshot({ path: OUT + '/web-snagged.png' });
  await t.p2.waitForTimeout(4000);
  console.log('hash after', new URL(t.p2.url()).hash.slice(0, 20), '| title', await t.p2.locator('.hero h1').innerText());
  await t.p2.close();
  for (const s of ['plain.html', 'sections.html', 'none.html', 'jsonld.html']) { t = await snagIn(s); console.log(s, '->', t.big); await t.p2.close(); }
  // Clipboard holding something else.
  const p3 = await ctx.newPage(); await p3.goto('http://localhost:8766/#paste'); await p3.evaluate(() => navigator.clipboard.writeText('hello')); await p3.locator('#paste-go').click(); await p3.waitForTimeout(300);
  console.log('wrong clipboard ->', await p3.locator('#paste-help').innerText()); await p3.close();
  // Pasting by hand into the box (for browsers that block the button).
  { const p1 = await ctx.newPage(); await p1.goto('http://localhost:8765/sections.html');
    const text = await p1.evaluate((code) => new Promise(res => { window.completion = res; (0, eval)(code); }), CODE); await p1.close();
    const p4 = await ctx.newPage(); await p4.goto('http://localhost:8766/#paste');
    await p4.evaluate((t) => navigator.clipboard.writeText(t), text);
    await p4.locator('#paste-box').focus(); await p4.keyboard.press('Control+V'); await p4.waitForTimeout(800);
    console.log('manual paste ->', await p4.locator('.sbox .big').innerText().catch(() => '(none)')); await p4.close(); }
  { const p5 = await ctx.newPage(); await p5.goto('http://localhost:8766/#paste'); await p5.evaluate(() => navigator.clipboard.writeText(''));
    await p5.locator('#paste-go').click(); await p5.waitForTimeout(300); console.log('empty clipboard ->', await p5.locator('#paste-help').innerText()); await p5.close(); }
  await page.goto('http://localhost:8766/'); await page.reload(); await page.waitForTimeout(400);
  console.log('stickers', await page.locator('.sticker').count());
  await page.screenshot({ path: OUT + '/web-library.png', fullPage: true });

  // Bad input is ignored safely.
  await page.goto('http://localhost:8766/#add=' + encodeURIComponent(JSON.stringify({ title: '<img src=x onerror=alert(1)>', ingredients: ['1 egg'], steps: ['Mix'], image: 'javascript:alert(1)', url: 'javascript:1' })));
  await page.waitForTimeout(500);
  console.log('hostile title rendered as text:', await page.locator('.hero h1').innerText(), '| img tags in hero:', await page.locator('.hero img').count());
  await page.goto('http://localhost:8766/#add=garbage'); await page.waitForTimeout(400);
  console.log('garbage ->', await page.locator('.sbox .big').innerText());

  // Setup page.
  await page.goto('http://localhost:8766/'); await page.waitForTimeout(300);
  await page.locator('a', { hasText: 'Set up Snag' }).click(); await page.waitForTimeout(500);
  console.log('setup code loaded:', (await page.locator('#code').inputValue()).length);
  await page.screenshot({ path: OUT + '/web-setup.png', fullPage: true });

  // Dropbox sync.
  await page.goto('http://localhost:8766/');
  await page.evaluate(() => chrome.storage.local.set({ dropbox: { refresh: 'R', access: 'T', expires: Date.now() + 1e7, account: 'Test' }, syncedIds: [], deletedIds: [] }));
  await page.reload(); await page.waitForTimeout(1500);
  console.log('dropbox files after sync:', files.size, '| status:', await page.locator('.sync').innerText());
  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
