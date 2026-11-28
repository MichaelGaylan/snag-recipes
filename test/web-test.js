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
    if (url.endsWith('/files/list_folder')) return json(200, { entries: [...files].map(([p, f]) => ({ '.tag': 'file', name: p.split('/').pop(), path_lower: p, rev: f.rev })), has_more: false });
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
  async function shortcut(site) {
    const p2 = await ctx.newPage();
    await p2.goto('http://localhost:8765/' + site);
    const url = await p2.evaluate((code) => new Promise(res => { window.completion = res; (0, eval)(code); }), CODE);
    await p2.close();
    return url;
  }
  const u1 = await shortcut('jsonld.html');
  console.log('shortcut url length', u1.length, u1.slice(0, 60));
  await page.goto(u1); await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/web-snagged.png' });
  console.log('celebration:', await page.locator('.sbox').innerText().catch(() => 'none'));
  await page.waitForTimeout(4000);
  console.log('hash after', new URL(page.url()).hash.slice(0, 20), '| title', await page.locator('.hero h1').innerText());
  await page.screenshot({ path: OUT + '/web-recipe.png' });

  for (const s of ['plain.html', 'sections.html', 'none.html']) {
    const u = await shortcut(s); await page.goto(u); await page.waitForTimeout(600);
    console.log(s, '->', u.includes('#nothing') ? 'nothing' : 'added', '|', (await page.locator('.sbox .big').innerText().catch(() => '')));
    if (s === 'none.html') await page.screenshot({ path: OUT + '/web-nothing.png' });
    await page.goto('http://localhost:8766/'); await page.waitForTimeout(300);
  }
  // Re-snag: no duplicate.
  await page.goto(await shortcut('jsonld.html')); await page.waitForTimeout(500);
  console.log('re-snag says', await page.locator('.sbox .big').innerText());
  await page.goto('http://localhost:8766/'); await page.waitForTimeout(400);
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
  await page.locator('a', { hasText: 'Set up Snag it' }).click(); await page.waitForTimeout(500);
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
