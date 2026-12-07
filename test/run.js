const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, 'ext-test');
const OUT = path.resolve(__dirname, 'shots');
require('fs').mkdirSync(OUT, { recursive: true });

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    headless: true, channel: 'chromium',
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    viewport: { width: 1100, height: 800 }
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = sw.url().split('/')[2];
  console.log('ext', extId);
  const errors = [];

  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('page: ' + e.message));
  const results = {};
  await page.goto('http://localhost:8765/jsonld.html');
  sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); self.snag(t, {}); });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/page-mid.png` });
  await page.waitForTimeout(1500);
  await sw.evaluate(() => chrome.storage.local.clear());
  for (const f of ['jsonld', 'plain', 'sections', 'none']) {
    await page.goto(`http://localhost:8765/${f}.html`);
    await page.bringToFront();
    const r = await sw.evaluate(async () => {
      const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      await self.snag(t, {});
      const { recipes = [] } = await chrome.storage.local.get('recipes');
      return { count: recipes.length, first: recipes[0] };
    });
    results[f] = r;
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/page-${f}.png` });
    const first = r.first || {};
    console.log(f, '→ total', r.count, '|', first.title, '| ing', (first.ingredients || []).length, '| steps', (first.steps || []).length, '| method', first.method, '| yield', first.yield);
  }
  console.log('first steps of sections:', JSON.stringify(results.sections.first.steps));
  console.log('plain ings:', JSON.stringify(results.plain.first.ingredients));
  console.log('plain steps:', JSON.stringify(results.plain.first.steps.map(s => s.text)));

  // Re-snag same page: should not duplicate
  await page.goto('http://localhost:8765/jsonld.html');
  const again = await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); await self.snag(t, {}); const { recipes } = await chrome.storage.local.get('recipes'); return recipes.length; });
  console.log('after re-snag count', again);

  const app = await ctx.newPage();
  app.on('pageerror', e => errors.push('app: ' + e.message));
  app.on('console', m => { if (m.type() === 'error') errors.push('app console: ' + m.text()); });
  await app.goto(`chrome-extension://${extId}/app.html`);
  await app.waitForTimeout(600);
  await app.screenshot({ path: `${OUT}/app-library.png` });
  console.log('landing stickers (no tab yet):', await app.locator('.sticker').count());
  await app.fill('#q', 'lemon');
  await app.waitForTimeout(200);
  console.log('search lemon stickers:', await app.locator('.sticker').count());
  await app.fill('#q', '');
  await app.locator('[data-group="Main ingredient"]').click();
  console.log('Main ingredient tab, nothing picked, stickers:', await app.locator('.sticker').count());
  await app.locator('[data-tag="Pasta"]').click();
  await app.waitForTimeout(1200);
  console.log('Pasta stickers:', await app.locator('.sticker').allInnerTexts());
  await app.fill('#q', 'banana');
  await app.locator('.sticker', { hasText: 'Banana' }).click();
  await app.waitForTimeout(2500);
  await app.locator('#more').click();
  await app.locator('#more').click();
  await app.locator('[data-ing="0"]').check();
  await app.locator('[data-step="0"]').click();
  await app.screenshot({ path: `${OUT}/app-recipe.png`, fullPage: true });
  console.log('serves label:', await app.locator('.stepper span').innerText());
  console.log('first ing:', await app.locator('.ings li').nth(7).innerText());
  await app.locator('[data-mode="grams"]').click();
  console.log('grams flour:', await app.locator('.ings li').nth(7).innerText());
  console.log('auto tags banana:', await app.locator('.sorthead .pill').allInnerTexts());
  await app.locator('summary', { hasText: 'Cuisine' }).click();
  await app.locator('[data-settag="German"]').click();
  await app.locator('summary', { hasText: 'My tags' }).click();
  await app.fill('#rtag', "Grandma's");
  await app.locator('#rtag-form button').click();
  await app.waitForTimeout(300);
  console.log('tags after edit:', await app.locator('.sorthead .pill').allInnerTexts());
  await app.screenshot({ path: `${OUT}/app-recipe-tags.png` });
  await app.locator('#cooked').click();
  await app.waitForTimeout(300);
  console.log('progress:', await app.locator('.progress span').first().innerText());
  await app.locator('#back').click();
  await app.waitForTimeout(300);
  console.log('popup closed:', await app.locator('#pop').isHidden());
  await app.fill('#q', '');
  await app.locator('[data-group="My tags"]').click();
  await app.locator('[data-tag="Grandma\'s"]').click();
  await app.waitForTimeout(1200);
  console.log('Grandma filter stickers:', await app.locator('.sticker').count(), '| connect button:', await app.locator('#db-connect').count());
  await app.screenshot({ path: `${OUT}/app-library-filter.png`, fullPage: true });
  await app.locator('[data-group="Main ingredient"]').click();
  console.log('main ingredient chips:', await app.locator('[data-tag]').allInnerTexts());
  await app.fill('#q', 'banana');
  await app.locator('.sticker', { hasText: 'Banana' }).click();
  await app.waitForTimeout(300);
  await app.setViewportSize({ width: 390, height: 844 });
  await app.screenshot({ path: `${OUT}/app-recipe-phone.png` });
  await app.locator('#del').click();
  await app.locator('#dlg-ok').click();
  await app.waitForTimeout(300);
  console.log('after delete stickers:', await app.locator('.sticker').count());
  console.log('ERRORS', JSON.stringify(errors));
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
