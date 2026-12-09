// 0.12.0 features (RCP-036 to RCP-044) on the phone app (web/dist served on 8766).
// node test/v012-test.js [phone|computer]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const assert = require('assert');
const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const WHO = process.argv[2] || 'phone';
const BASE = 'http://localhost:8766/';
const img = (n) => BASE + 'img/themes/' + n + '.jpg';
const now = Date.now();
const R = (id, title, image, cooked, ingredients, steps, extra) => ({ id, title, image, cooked, ingredients, steps: steps.map(t => ({ text: t, section: '' })), url: 'https://example.com/' + id, site: 'example.com', yield: '4 servings', servings: 4, totalTime: 'PT45M', color: '#ff3d8b', tags: ['Dinner'], autoTagged: 3, addedAt: new Date(now - 864e5 * 5).toISOString(), updatedAt: new Date(now - 864e5 * 5).toISOString(), ...extra });
const RECIPES = [
  R('r1', 'Margherita pizza', img('pizza'), 12, ['2 cups bread flour', '1 tsp salt', '3/4 cup warm water', '2 tbsp olive oil', '1 cup tomato sauce', '200 g mozzarella', '6 fresh basil leaves'],
    ['Mix the flour, salt, water and oil into a soft dough and knead for 8 minutes.', 'Cover and let it rise for 1 hour.', 'Heat the oven to 250°C. Stretch the dough into a round.', 'Spread the sauce, tear over the mozzarella, and bake 10-12 minutes until bubbling.', 'Scatter the basil and serve.'], { tags: ['Italian', 'Dinner'], rating: 5 }),
  R('r2', 'Spaghetti al pomodoro', img('spaghetti'), 6, ['400 g spaghetti', '2 tbsp olive oil', '3 cloves garlic, sliced', '1 can (14 oz) tomatoes', '1/2 tsp salt', 'Basil to taste'],
    ['Boil the spaghetti for 9 minutes.', 'Warm the oil and garlic for 1 minute.', 'Add the tomatoes and simmer 15 minutes.', 'Toss with the pasta and basil.'], { tags: ['Italian', 'Dinner'], nutrition: { calories: 480, protein: 15, fat: 9, carbs: 82, fiber: 6, sugar: 8, sodium: 420, servingSize: '1 bowl' } }),
  R('r3', 'Lemon drizzle cake', img('lemons'), 2, ['1 cup butter, softened', '1 cup sugar', '4 eggs', '1 1/2 cups flour', '2 lemons'],
    ['Beat the butter and sugar for 3 minutes.', 'Add the eggs one at a time, then fold in the flour and lemon zest.', 'Bake for 45 minutes.', 'Pour the lemon juice and sugar over while warm.'], { tags: ['Desserts'], servings: 8, yield: '8 slices' }),
  R('r4', 'Strawberry shortcake', img('strawberries'), 0, ['2 cups flour', '1/4 cup sugar', '1/2 cup butter', '2 cups strawberries', '1 cup cream'], ['Rub the butter into the flour and sugar.', 'Bake 15 minutes.', 'Fill with strawberries and whipped cream.'], { tags: ['Desserts'] }),
];
const YT = `<!doctype html><html><head><title>Crispy Smash Burgers - YouTube</title><meta property="og:image" content="https://i.ytimg.com/vi/abc123/x.jpg"></head><body>
<script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"abc123","title":"Crispy Smash Burgers | Chef Joe","shortDescription":"The best smash burgers!\\n\\nINGREDIENTS\\n- 1 lb ground beef\\n- 4 burger buns\\n- 4 slices cheddar\\n- salt and pepper\\n\\nMETHOD\\n1. Divide the beef into 4 balls.\\n2. Smash onto a very hot pan and season.\\n3. Flip after 2 minutes, add cheese, cook 1 more minute.\\n4. Serve in the buns.\\n\\nSubscribe for more! https://youtube.com/@chefjoe\\n#burger #smashburger"},"captions":{}};var x = {"a":"}"};</script></body></html>`;
const IG = `<!doctype html><html><head><meta property="og:title" content="Cook on Instagram: &quot;Easy pesto pasta&quot;"><meta property="og:description" content="1,204 likes, 33 comments - cook on May 1, 2026: &quot;Easy pesto pasta 🌿\nIngredients:\n200g pasta\n3 tbsp pesto\n1/4 cup parmesan\nMethod:\n1. Boil the pasta.\n2. Stir in the pesto and cheese.&quot;."></head><body></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(WHO === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8766' });
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load|404/.test(m.text())) errors.push('console: ' + m.text()); });
  const shot = (n, o) => page.screenshot({ path: `${OUT}/${WHO}-v12-${n}.png`, ...o });
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.evaluate((rs) => chrome.storage.local.set({ recipes: rs, coffee: null, plan: null, pantry: null, grocery: null }), RECIPES);
  await page.evaluate(() => localStorage.setItem('snag.coffee', JSON.stringify({ never: true })));
  await page.reload(); await page.waitForTimeout(500);
  await shot('1-book-tools');
  assert.strictEqual(await page.locator('.tools .tool').count(), 3);

  // Ratings, notes, nutrition (RCP-042, RCP-041)
  await page.goto(BASE + '#r=r3'); await page.waitForTimeout(600);
  await page.locator('[data-rate="4"]').click(); await page.waitForTimeout(300);
  await page.fill('#r-notes', 'Add an extra lemon. Bake 5 minutes less in our oven.'); await page.waitForTimeout(1100);
  const r3 = await page.evaluate(async () => (await chrome.storage.local.get('recipes')).recipes.find(r => r.id === 'r3'));
  assert.strictEqual(r3.rating, 4); assert.ok(/extra lemon/.test(r3.notes));
  const cal = await page.locator('.ncell.big b').innerText();
  console.log('lemon cake estimate, calories per slice:', cal, '|', await page.locator('.nsrc').innerText());
  assert.ok(+cal > 300 && +cal < 650, 'cake calories look sane');
  await page.locator('.rate').scrollIntoViewIfNeeded(); await shot('2-rating');
  await page.locator('.nutri').scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('#popcard').scrollBy(0, -120)); await shot('3-notes-nutrition');
  await page.goto(BASE + '#r=r2'); await page.waitForTimeout(500);
  assert.ok(/own page/.test(await page.locator('.nsrc').innerText()), 'site nutrition used');
  assert.strictEqual(await page.locator('.ncell.big b').innerText(), '480');

  // Print card (RCP-044)
  await page.locator('#print').click(); await page.waitForTimeout(300);
  await shot('4-print-sheet');
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('[data-size="page"]').click(); await page.waitForTimeout(400);
  await page.emulateMedia({ media: 'print' });
  await shot('5-print-page', { fullPage: true });
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.strictEqual(await page.locator('#printarea').count(), 0);

  // Type a recipe by hand (RCP-039)
  await page.goto(BASE + '#new'); await page.waitForTimeout(400);
  await page.fill('#ed-title', 'Grandma’s banana bread');
  await page.fill('#ed-serv', '10'); await page.fill('#ed-prep', '15'); await page.fill('#ed-cook', '60');
  await page.fill('#ed-ing', '3 ripe bananas\n1/3 cup melted butter\n3/4 cup sugar\n1 egg\n1 tsp baking soda\n1 1/2 cups flour');
  await page.fill('#ed-steps', 'Heat the oven to 350°F.\nMash the bananas and mix in the butter.\nStir in everything else.\nBake for 60 minutes.');
  await page.locator('#ed-img').setInputFiles(__dirname + '/../ext/img/themes/fresh-bread.jpg'); await page.waitForTimeout(600);
  await shot('6-type-it', { fullPage: true });
  await page.locator('#ed-form button[type=submit]').click(); await page.waitForTimeout(800);
  const mine = await page.evaluate(async () => (await chrome.storage.local.get('recipes')).recipes.find(r => r.method === 'by-hand'));
  assert.ok(mine && mine.ingredients.length === 6 && mine.steps.length === 4 && /^data:image\/jpeg/.test(mine.image));
  assert.ok(/#r=/.test(page.url()));
  await shot('7-own-recipe');
  // Edit it.
  await page.locator('#edit').scrollIntoViewIfNeeded(); await page.locator('#edit').click(); await page.waitForTimeout(400);
  await page.fill('#ed-title', 'Grandma’s best banana bread'); await page.locator('#ed-form button[type=submit]').click(); await page.waitForTimeout(600);
  assert.strictEqual(await page.locator('.rhead h1').innerText(), 'Grandma’s best banana bread');

  // Paste text
  await page.goto(BASE + '#new'); await page.waitForTimeout(300);
  await page.locator('[data-way="paste"]').click();
  await page.fill('#paste-text', 'Easy garlic pasta\nIngredients:\n200g spaghetti\n4 cloves garlic\n3 tbsp olive oil\nMethod:\n1. Boil the pasta. 2. Fry the garlic in the oil.\n3. Toss together.');
  await page.locator('#paste-go').click(); await page.waitForTimeout(300);
  assert.strictEqual(await page.inputValue('#ed-title'), 'Easy garlic pasta');
  assert.strictEqual((await page.inputValue('#ed-steps')).split('\n').length, 3);

  // Snag from a photo (RCP-037): the reader runs in the page.
  await page.goto(BASE + '#new'); await page.waitForTimeout(300);
  await page.locator('[data-way="photo"]').click(); await page.waitForTimeout(200);
  await shot('8-photo-pick');
  const t0 = Date.now();
  await page.locator('#ocr-files').setInputFiles(__dirname + '/site/cookbook-page.png');
  await page.waitForTimeout(1500); await shot('9-photo-reading');
  await page.waitForSelector('#ed-form', { timeout: 90000 });
  console.log('photo read in', Math.round((Date.now() - t0) / 1000), 's:', await page.inputValue('#ed-title'), '|', (await page.inputValue('#ed-ing')).split('\n').length, 'ingredients |', (await page.inputValue('#ed-steps')).split('\n').length, 'steps');
  assert.ok(/lemon garlic chicken/i.test(await page.inputValue('#ed-title')));
  assert.ok((await page.inputValue('#ed-ing')).split('\n').length >= 5);
  await shot('10-photo-read', { fullPage: true });
  await page.locator('#ed-form button[type=submit]').click(); await page.waitForTimeout(600);

  // Videos (RCP-038): YouTube description and an Instagram caption, read from saved pages.
  const vids = await page.evaluate(([yt, ig]) => {
    const d1 = new DOMParser().parseFromString(yt, 'text/html');
    const d2 = new DOMParser().parseFromString(ig, 'text/html');
    return [window.__snagSiftDoc(d1, new URL('https://www.youtube.com/watch?v=abc123'), ''), window.__snagSiftDoc(d2, new URL('https://www.instagram.com/p/xyz/'), '')];
  }, [YT, IG]);
  console.log('youtube:', vids[0].title, '|', vids[0].ingredients.join('; '), '|', vids[0].steps.length, 'steps |', vids[0].method, vids[0].image);
  console.log('instagram:', vids[1].title, '|', vids[1].ingredients.join('; '), '|', vids[1].steps.length, 'steps');
  assert.strictEqual(vids[0].title, 'Crispy Smash Burgers'); assert.strictEqual(vids[0].ingredients.length, 4); assert.strictEqual(vids[0].steps.length, 4);
  assert.strictEqual(vids[1].ingredients.length, 3); assert.strictEqual(vids[1].steps.length, 2);
  const parsed = await page.evaluate((v) => window.SnagWeb.cleanRecipe(v), vids[0]);
  assert.strictEqual(parsed.recipe.method, 'video');

  // Meal planner (RCP-036)
  await page.goto(BASE + '#plan'); await page.waitForTimeout(500);
  const days = await page.locator('[data-day]').evaluateAll(els => els.map(e => e.dataset.day));
  if (WHO === 'computer') {
    // Drag with the mouse from the recipe tray onto Monday and Wednesday.
    for (const [rid, di] of [['r1', 0], ['r2', 2], ['r1', 4]]) {
      const from = await page.locator(`.tchip[data-drag="${rid}"]`).boundingBox();
      const to = await page.locator(`[data-day="${days[di]}"]`).boundingBox();
      await page.mouse.move(from.x + 40, from.y + 15); await page.mouse.down();
      await page.mouse.move(from.x + 80, from.y + 40, { steps: 4 });
      await page.mouse.move(to.x + 60, to.y + 60, { steps: 10 });
      if (di === 2) { await page.waitForTimeout(150); await shot('11-plan-dragging'); }
      await page.mouse.up(); await page.waitForTimeout(300);
    }
  } else {
    for (const [rid, di] of [['r1', 0], ['r2', 2], ['r1', 4]]) {
      await page.locator(`[data-add="${days[di]}"]`).click(); await page.waitForTimeout(200);
      if (di === 2) await shot('11-plan-add');
      await page.locator(`[data-pr="${rid}"]`).click(); await page.waitForTimeout(300);
    }
  }
  const plan = await page.evaluate(async () => (await chrome.storage.local.get('plan')).plan);
  console.log('planned:', JSON.stringify(plan.days));
  assert.deepStrictEqual(plan.days[days[0]], ['r1']); assert.deepStrictEqual(plan.days[days[2]], ['r2']);
  await shot('12-plan-week', { fullPage: true });
  await page.locator('#plan-shop').click(); await page.waitForTimeout(600);
  assert.ok(/#groceries/.test(page.url()));
  const g = await page.evaluate(async () => (await chrome.storage.local.get('grocery')).grocery);
  assert.strictEqual(g.picks.find(p => p.id === 'r1').factor, 2, 'pizza planned twice = double');

  // Pantry and What can I make? (RCP-040)
  await page.goto(BASE + '#pantry'); await page.waitForTimeout(400);
  for (const s of ['Salt', 'Olive oil', 'Butter', 'Eggs', 'Flour', 'Sugar', 'Garlic', 'Pasta']) { await page.locator(`[data-quick="${s}"]`).click(); await page.waitForTimeout(120); }
  await page.fill('#pa-new', 'canned tomatoes, lemons, basil'); await page.locator('#pa-add button').click(); await page.waitForTimeout(400);
  const ready = await page.locator('.mklist').first().locator('.mkname').allInnerTexts();
  console.log('ready to cook:', ready.join(', '), '| almost:', (await page.locator('.mklist').nth(1).locator('.mk').allInnerTexts()).map(t => t.replace(/\n/g, ' ')).join(' / '));
  assert.ok(ready.includes('Spaghetti al pomodoro') && ready.includes('Lemon drizzle cake'));
  await shot('13-pantry', { fullPage: true });

  // Grocery list leaves out the pantry; Shop online; family box (RCP-043)
  await page.goto(BASE + '#groceries'); await page.waitForTimeout(500);
  const items = await page.locator('.glist [data-gk]').count();
  const had = await page.locator('.gpantry li').count();
  console.log('grocery list:', items, 'to buy,', had, 'already in the pantry');
  assert.ok(had >= 4);
  await shot('14-grocery', { fullPage: true });
  await page.locator('[data-store="walmart"]').click(); await page.waitForTimeout(400);
  const hrefs = await page.locator('.storelist a').evaluateAll(as => as.map(a => a.href));
  assert.ok(hrefs.length === items && hrefs.every(h => h.startsWith('https://www.walmart.com/search?q=')));
  await shot('15-walmart');
  await page.locator('.storesheet [data-s="x"]').click(); await page.waitForTimeout(300);
  // Tick one thing, then put it in the pantry.
  await page.locator('.glist [data-gk]').nth(0).check(); await page.waitForTimeout(200);
  await page.locator('#g-topantry').click(); await page.waitForTimeout(500);
  assert.strictEqual(await page.locator('.glist [data-gk]').count(), items - 1);

  // Plan it from a recipe.
  await page.goto(BASE + '#r=r4'); await page.waitForTimeout(500);
  await page.locator('#plan').scrollIntoViewIfNeeded(); await page.locator('#plan').click(); await page.waitForTimeout(200);
  await shot('16-plan-it');
  await page.locator('[data-pd]').nth(1).click(); await page.waitForTimeout(300);
  const plan2 = await page.evaluate(async () => (await chrome.storage.local.get('plan')).plan);
  assert.ok(Object.values(plan2.days).flat().includes('r4'));

  // Top rated sort.
  await page.goto(BASE); await page.waitForTimeout(400);
  await page.locator('[data-sort="rated"]').click(); await page.locator('#q').fill(''); await page.waitForTimeout(200);

  console.log('errors:', errors.length ? errors : 'none');
  assert.strictEqual(errors.length, 0);
  console.log(WHO, 'v0.12 tests passed');
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
