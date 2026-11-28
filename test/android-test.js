// Android: Share › Snag. Serves web/dist on 8766; the reader service is faked with the local test pages.
// Run: (cd web/dist && python3 -m http.server 8766) & node test/android-test.js
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const SITE = __dirname + '/site/';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const errors = []; let fail = 0;
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fail++; };
  await ctx.route(/r\.jina\.ai/, (route) => {
    const req = route.request();
    const target = req.url().replace('https://r.jina.ai/', '');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (target.includes('blocked.example')) return route.fulfill({ status: 451, headers: cors, body: 'no' });
    if (target.includes('robot.example')) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/html' }, body: '<title>Just a moment...</title><p>Checking your browser</p>' });
    const f = target.split('/').pop();
    if (!req.headers()['x-return-format']) return route.fulfill({ status: 400, headers: cors, body: 'want html' });
    route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/html' }, body: fs.readFileSync(SITE + f, 'utf8') });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|status of 451/.test(m.text())) errors.push('console: ' + m.text()); }); // fake sites' images and the faked block are expected
  await page.goto('http://localhost:8766/'); await page.waitForTimeout(800);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await page.waitForTimeout(500);
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the page');
  const man = await (await page.request.get('http://localhost:8766/manifest.webmanifest')).json();
  check(man.share_target && man.share_target.method === 'POST', 'manifest has a share target');

  // What Android does on Share › Snag: POST the shared fields to the share target.
  async function share(fields) {
    await page.evaluate((fields) => {
      const f = document.createElement('form'); f.method = 'POST'; f.action = 'share-target'; f.enctype = 'multipart/form-data';
      for (const [k, v] of Object.entries(fields)) { const i = document.createElement('textarea'); i.name = k; i.value = v; f.appendChild(i); }
      document.body.appendChild(f); f.submit();
    }, fields);
    await page.waitForURL(/shared=1|#r=|\/$/, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1500);
    return page.locator('.sbox .big').innerText().catch(() => '(none)');
  }

  let big = await share({ title: 'Cookies', text: 'https://cookies.example/jsonld.html', url: '' });
  await page.waitForTimeout(400); await page.screenshot({ path: OUT + '/android-snagged.png' });
  check(/Snagged/.test(big), 'link in text → Snagged (' + big + ')');
  check(/#r=/.test(page.url()), 'opens the new sticker');
  await page.waitForTimeout(4500);
  const title = await page.locator('h1').first().innerText().catch(() => '');
  console.log('     recipe title:', title);
  check(await page.locator('li, .ing').count() > 3, 'recipe shows ingredients');

  big = await share({ title: '', text: '', url: 'https://plain.example/plain.html' });
  check(/Snagged|Updated/.test(big), 'link in url field, page without recipe data → ' + big);

  big = await share({ title: 'Grandma', text: 'https://blocked.example/r/1', url: '' });
  await page.screenshot({ path: OUT + '/android-blocked.png' });
  check(/said no/.test(big), 'site that blocks the reader → says so (' + big + ')');
  await page.locator('[data-close]').click(); await page.waitForTimeout(400);

  const sel = 'Grandma\'s pancakes\nIngredients\n1 cup flour\n2 eggs\n1 cup milk\nMethod\nWhisk everything together.\nCook on a hot pan until golden.\nhttps://blocked.example/r/1#:~:text=Grandma';
  big = await share({ title: 'Grandma', text: sel, url: '' });
  check(/Snagged|Updated/.test(big), 'selected text from a blocking site → ' + big);
  await page.waitForTimeout(4500);
  const ing = await page.evaluate(() => document.body.innerText);
  check(/flour/.test(ing) && /Whisk/.test(ing), 'selected text became ingredients and steps');

  big = await share({ title: 'Robot', text: 'https://robot.example/r/2', url: '' });
  check(/said no/.test(big), 'robot-check page → says so (' + big + ')');
  await page.locator('[data-close]').click(); await page.waitForTimeout(300);

  big = await share({ title: 'Nope', text: 'https://none.example/none.html', url: '' });
  check(/Nothing to snag/.test(big), 'page with no recipe → Nothing to snag');
  await page.locator('[data-close]').click(); await page.waitForTimeout(300);

  await page.goto('http://localhost:8766/#setup'); await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '/android-setup.png', fullPage: true });
  const st = await page.evaluate(() => document.body.innerText);
  check(/Install Snag/.test(st) && /Share/.test(st) && !/Run JavaScript/.test(st), 'setup page shows Android steps');
  const n = await page.evaluate(() => chrome.storage.local.get('recipes').then(x => (x.recipes || []).length));
  check(n === 3, 'Sticker Book has 3 recipes (' + n + ')');
  console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors');
  await browser.close();
  process.exit(fail || errors.length ? 1 : 0);
})();
