// 0.11.0 features on the phone app (web/dist served on 8766): sparkle, collections, cook mode, grocery list, share link.
// node test/features-test.js [phone|computer]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const WHO = process.argv[2] || 'phone';
const BASE = 'http://localhost:8766/';
const img = (n) => BASE + 'img/themes/' + n + '.jpg';
const now = Date.now();
const R = (id, title, image, cooked, ingredients, steps, extra) => ({ id, title, image, cooked, ingredients, steps: steps.map(t => ({ text: t, section: '' })), url: 'https://example.com/' + id, site: 'example.com', yield: '4 servings', servings: 4, totalTime: 'PT45M', color: '#ff3d8b', tags: ['Dinner'], autoTagged: 3, addedAt: new Date(now - 864e5 * 5).toISOString(), updatedAt: new Date(now - 864e5 * 5).toISOString(), ...extra });
const RECIPES = [
  R('r1', 'Margherita pizza', img('pizza'), 12, ['2 cups bread flour', '1 tsp salt', '3/4 cup warm water', '2 tbsp olive oil', '1 cup tomato sauce', '200 g mozzarella', '6 fresh basil leaves'],
    ['Mix the flour, salt, water and oil into a soft dough and knead for 8 minutes.', 'Cover and let it rise for 1 hour.', 'Heat the oven to 250°C. Stretch the dough into a round.', 'Spread the sauce, tear over the mozzarella, and bake 10-12 minutes until bubbling.', 'Scatter the basil and serve.'], { collections: ['Friday nights'], tags: ['Italian', 'Dinner'] }),
  R('r2', 'Spaghetti al pomodoro', img('spaghetti'), 6, ['400 g spaghetti', '2 tbsp olive oil', '3 cloves garlic, sliced', '1 can (14 oz) tomatoes', '1/2 tsp salt', 'Basil to taste'],
    ['Boil the spaghetti for 9 minutes.', 'Warm the oil and garlic for 1 minute.', 'Add the tomatoes and simmer 15 minutes.', 'Toss with the pasta and basil.'], { collections: ['Friday nights'], tags: ['Italian', 'Dinner'] }),
  R('r3', 'Lemon drizzle cake', img('lemons'), 2, ['1 cup butter, softened', '1 cup sugar', '4 eggs', '1 1/2 cups flour', '2 lemons'],
    ['Beat the butter and sugar for 3 minutes.', 'Add the eggs one at a time, then fold in the flour and lemon zest.', 'Bake for 45 minutes.', 'Pour the lemon juice and sugar over while warm.'], { collections: ['Holiday baking'], tags: ['Desserts'] }),
  R('r4', 'Strawberry shortcake', img('strawberries'), 0, ['2 cups flour', '1/4 cup sugar', '1/2 cup butter', '2 cups strawberries', '1 cup cream'], ['Rub the butter into the flour and sugar.', 'Bake 15 minutes.', 'Fill with strawberries and whipped cream.'], { tags: ['Desserts'], addedAt: new Date(now - 3600e3).toISOString() }),
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(WHO === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8766' });
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errors.push('console: ' + m.text()); });
  const shot = (n) => page.screenshot({ path: `${OUT}/${WHO}-${n}.png` });
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.evaluate((rs) => chrome.storage.local.set({ recipes: rs, collections: ['Friday nights', 'Holiday baking'], coffee: null }), RECIPES);
  await page.evaluate(() => localStorage.setItem('snag.coffee', JSON.stringify({ never: true })));
  await page.reload(); await page.waitForTimeout(500);

  // Collections tab with sparkle stickers.
  await page.locator('[data-group="Collections"]').click();
  await page.locator('[data-col="Friday nights"]').click(); await page.waitForTimeout(1200);
  console.log('collection shows', await page.locator('.sticker').count(), 'stickers | sparkles', await page.locator('.sparkles').count(), '| gold', await page.locator('.disc.super').count());
  await shot('1-collection');
  // New collection from the Sticker Book.
  await page.fill('#newcol', 'Sunday lunch'); await page.locator('#newcol-form button').click(); await page.waitForTimeout(300);
  console.log('new collection active:', await page.locator('[data-col="Sunday lunch"]').getAttribute('aria-pressed'));

  // Recipe: collections, grocery, share, cook mode buttons.
  await page.goto(BASE + '#r=r1'); await page.waitForTimeout(700);
  await page.locator('#rcol-form').scrollIntoViewIfNeeded();
  await page.locator('[data-setcol="Sunday lunch"]').click(); await page.waitForTimeout(300);
  console.log('r1 in Sunday lunch:', await page.locator('[data-setcol="Sunday lunch"]').getAttribute('aria-pressed'));
  await page.locator('.actions').scrollIntoViewIfNeeded(); await shot('2-recipe-actions');

  // Cook mode.
  await page.locator('#cookmode').click(); await page.waitForTimeout(500);
  await shot('3-cook-step1');
  await page.locator('[data-c="next"]').click(); await page.locator('[data-c="next"]').click(); await page.locator('[data-c="next"]').click(); await page.waitForTimeout(200);
  console.log('cook step text:', await page.locator('.cstep').innerText());
  await page.locator('.ctime').first().click(); await page.waitForTimeout(1300);
  console.log('timer running:', await page.locator('.ctimer b').first().innerText());
  await shot('4-cook-timer');
  // Make the timer finish now.
  await page.evaluate(() => { document.querySelector('.ctimer'); });
  await page.locator('[data-c="ings"]').first().click(); await page.waitForTimeout(300); await shot('5-cook-ingredients');
  await page.locator('.csheethead [data-c="ings"]').click();
  await page.locator('[data-c="close"]').click(); await page.waitForTimeout(300);
  console.log('leave asks first:', await page.locator('.cask h2').innerText());
  await page.locator('.cask [data-k="stay"]').click();
  await page.locator('[data-c="next"]').click(); await page.waitForTimeout(200);
  await page.locator('[data-c="next"]').click(); await page.waitForTimeout(300);
  console.log('done screen:', await page.locator('.cdone h2').innerText().catch(() => '(none)'));
  await shot('6-cook-done');
  await page.locator('[data-c="cooked"]').click(); await page.waitForTimeout(800);
  console.log('cook mode closed:', await page.locator('.cook').count() === 0, '| cooked now', await page.evaluate(async () => (await chrome.storage.local.get('recipes')).recipes.find(r => r.id === 'r1').cooked));

  // Grocery list from the collection.
  await page.locator('#shop').click(); await page.waitForTimeout(300);
  await page.goto(BASE + '#r=r3'); await page.waitForTimeout(400); await page.locator('#shop').click(); await page.waitForTimeout(300);
  await page.goto(BASE + '#groceries'); await page.waitForTimeout(600);
  const items = await page.locator('.glist label').allInnerTexts();
  console.log('grocery items', items.length, '|', items.slice(0, 6).map(s => s.replace(/\s+/g, ' ')).join(' ; '));
  await page.locator('.glist input').nth(0).check(); await page.locator('.glist input').nth(2).check(); await page.waitForTimeout(200);
  await page.fill('#g-extra', 'Paper towels'); await page.locator('#g-add button').click(); await page.waitForTimeout(400);
  await shot('7-grocery');
  await page.screenshot({ path: `${OUT}/${WHO}-7-grocery-full.png`, fullPage: true });
  await page.locator('#g-pick').click(); await page.waitForTimeout(300); await shot('8-grocery-pick');

  // Share a recipe: sheet, then open the link in a fresh browser (a friend without Snag).
  await page.goto(BASE + '#r=r2'); await page.waitForTimeout(500);
  await page.locator('#share').click(); await page.waitForTimeout(400);
  await shot('9-share-sheet');
  await page.locator('[data-s="copy"]').click(); await page.waitForTimeout(200);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  console.log('share link length', link.length, link.slice(0, 60));
  const friend = await browser.newContext(WHO === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 860 } });
  const fp = await friend.newPage(); fp.on('pageerror', e => errors.push('friend: ' + e.message));
  await fp.goto(link); await fp.waitForTimeout(900);
  console.log('friend sees:', await fp.locator('.seecard h1').first().innerText(), '| ings', await fp.locator('.seeings li').count(), '| ld+json', await fp.locator('script[data-snag-share]').count());
  await fp.screenshot({ path: `${OUT}/${WHO}-10-friend-view.png` });
  await fp.locator('#see-save').click(); await fp.waitForTimeout(500);
  console.log('friend saved:', await fp.locator('#see-save').innerText(), '| friend has', await fp.evaluate(async () => ((await chrome.storage.local.get('recipes')).recipes || []).length), 'recipes');
  // Share a collection.
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.locator('[data-group="Collections"]').click(); await page.locator('[data-col="Friday nights"]').click(); await page.waitForTimeout(300);
  await page.locator('#col-share').click(); await page.waitForTimeout(300); await page.locator('[data-s="copy"]').click(); await page.waitForTimeout(200);
  const clink = await page.evaluate(() => navigator.clipboard.readText());
  await fp.goto(clink); await fp.reload(); await fp.waitForTimeout(800);
  console.log('collection link length', clink.length, '| friend sees', await fp.locator('.seecol h1').innerText(), '|', await fp.locator('.seeitem').count(), 'recipes');
  await fp.locator('.seeitem').nth(1).click(); await fp.waitForTimeout(300);
  await fp.screenshot({ path: `${OUT}/${WHO}-11-friend-collection.png` });
  // Broken link.
  await fp.goto(BASE + '#see=zBROKEN'); await fp.reload(); await fp.waitForTimeout(500);
  console.log('broken link:', await fp.locator('.seecard h1').innerText());

  // Settings › Sounds.
  await page.goto(BASE + '#settings'); await page.waitForTimeout(300);
  await page.locator('#foldbtn-sounds').click(); await page.waitForTimeout(300); await shot('12-settings-sounds');
  await page.locator('.switch').click(); await page.waitForTimeout(200);
  console.log('sounds stored:', await page.evaluate(async () => (await chrome.storage.local.get('sounds')).sounds));
  await page.goto(BASE); await page.waitForTimeout(400); await shot('0-book');
  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
