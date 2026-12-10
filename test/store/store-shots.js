// Store screenshots (RCP-020): raw 1280x800 shots of the real extension (photos/ = food from Gaylan's theme art, cropped), for frame.html.
// node test/store/store-shots.js OUTDIR   (needs test/ext-store = store zip unpacked + host_permissions http://localhost/*, and test/store served on 8767)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const EXT = path.resolve(__dirname, '..', 'ext-store'), OUT = path.resolve(process.argv[2] || __dirname + '/../shots/store'); fs.mkdirSync(OUT, { recursive: true });
const now = Date.now();
(async () => {
  const ctx = await chromium.launchPersistentContext('', { headless: true, channel: 'chromium', args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const id = sw.url().split('/')[2], BASE = `chrome-extension://${id}/app.html`, img = (n) => 'data:image/jpeg;base64,' + fs.readFileSync(path.resolve(__dirname, 'photos', n + '.jpg')).toString('base64');
  const errors = [];
  const R = (rid, title, image, cooked, tags, ingredients, steps, extra) => ({ id: rid, title, image, cooked, tags, ingredients, steps: steps.map(t => ({ text: t, section: '' })), url: 'https://example.com/' + rid, site: 'example.com', yield: '4 servings', servings: 4, totalTime: 'PT45M', color: '#ff3d8b', autoTagged: 2, addedAt: new Date(now - 864e5 * 5).toISOString(), updatedAt: new Date(now - 864e5 * 5).toISOString(), ...extra });
  const RECIPES = [
    R('r2', 'Spaghetti al pomodoro', img('spaghetti'), 6, ['Italian', 'Dinner', 'Pasta', 'Vegetarian', 'Under 30 min'], ['400 g spaghetti', '2 tbsp olive oil', '3 cloves garlic, sliced', '1 can (14 oz) whole tomatoes', '1/2 tsp salt', 'A handful of basil leaves'],
      ['Bring a big pot of salted water to the boil and cook the spaghetti for 9 minutes.', 'Warm the oil and garlic in a wide pan for 1 minute, until it smells sweet.', 'Add the tomatoes, crush them with a spoon and simmer for 15 minutes.', 'Toss the pasta into the sauce with a splash of the pasta water.', 'Tear over the basil and serve.'],
      { rating: 5, totalTime: 'PT25M', nutrition: { calories: 480, protein: 15, fat: 9, carbs: 82, fiber: 6, sugar: 8, sodium: 420, servingSize: '1 plate' } }),
    R('r3', 'Tomato basil bruschetta', img('tomatoes-basil'), 3, ['Italian', 'Lunch', 'Vegetarian', 'Under 30 min'], ['1 baguette', '4 ripe tomatoes', '1 clove garlic', '2 tbsp olive oil', 'Basil'], ['Toast the bread.', 'Rub with garlic.', 'Top with chopped tomato, oil and basil.'], { rating: 4 }),
    R('r4', 'Olive oil focaccia', img('olive-oil'), 2, ['Italian', 'Baking'], ['4 cups flour', '2 tsp yeast', '2 tsp salt', '2 cups water', '1/2 cup olive oil'], ['Mix and rest overnight.', 'Dimple with oil.', 'Bake 25 minutes.'], { rating: 5 }),
    R('r5', 'Lemon drizzle cake', img('lemons'), 10, ['Desserts', 'Baking'], ['1 cup butter', '1 cup sugar', '4 eggs', '1 1/2 cups flour', '2 lemons'], ['Beat butter and sugar.', 'Add eggs, flour and zest.', 'Bake 45 minutes.', 'Drizzle with lemon syrup.'], { rating: 5 }),
    R('r6', 'Smash burgers', img('burger'), 4, ['American', 'Dinner', 'Beef'], ['1 lb ground beef', '4 buns', '4 slices cheddar'], ['Smash the beef on a hot pan.', 'Flip, add cheese.', 'Serve in buns.']),
    R('r7', 'Strawberry shortcake', img('strawberries'), 1, ['Desserts'], ['2 cups flour', '1/4 cup sugar', '1/2 cup butter', '2 cups strawberries', '1 cup cream'], ['Bake the biscuits.', 'Fill with strawberries and cream.']),
  ];
  // 1. The snag moment on a cluttered recipe blog.
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await sw.evaluate(async (rs) => { await chrome.storage.local.set({ recipes: rs }); }, RECIPES);
  await page.goto('http://localhost:8767/demo-recipe.html'); await page.waitForTimeout(500);
  sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); await self.snag(t, {}); });
  await page.waitForTimeout(1650); await page.screenshot({ path: `${OUT}/raw-1-snag.png` });
  await page.waitForTimeout(2600); await page.screenshot({ path: `${OUT}/raw-1b-done.png` });
  const snagged = await sw.evaluate(async () => (await chrome.storage.local.get('recipes')).recipes.find(r => /Margherita/.test(r.title)));
  if (!snagged) throw new Error('demo page did not snag');
  // Give the snagged pizza a picture the app can show (the demo page's is on localhost).
  await sw.evaluate(async (u) => { const d = await chrome.storage.local.get('recipes'); d.recipes.forEach(r => { if (/Margherita/.test(r.title)) { r.image = u; r.rating = 5; r.cooked = 12; r.tags = [...new Set([...(r.tags || []), 'Italian', 'Dinner'])]; } }); await chrome.storage.local.set(d); }, img('pizza'));
  const app = await ctx.newPage(); app.on('pageerror', e => errors.push(e.message));
  await app.goto(BASE); await app.evaluate(() => localStorage.setItem('snag.coffee', JSON.stringify({ never: true })));
  await app.reload(); await app.waitForTimeout(600);
  // 2. Sticker Book: Cuisine › Italian.
  await app.locator('[data-group="Cuisine"]').click(); await app.waitForTimeout(300);
  await app.locator('[data-tag="Italian"]').click(); await app.waitForTimeout(1400);
  await app.evaluate(() => { const c = document.querySelector('[data-tag="Italian"]'); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 120); }); await app.waitForTimeout(500);
  await app.screenshot({ path: `${OUT}/raw-2-book.png` });
  // 3. The recipe, clean.
  await app.goto(BASE + '#r=' + snagged.id); await app.waitForTimeout(900);
  await app.screenshot({ path: `${OUT}/raw-3-recipe.png` });
  // 4. Cook mode.
  await app.goto(BASE + '#r=r2'); await app.waitForTimeout(700);
  await app.locator('#cookmode').click(); await app.waitForTimeout(500);
  await app.locator('[data-c="next"]').click(); await app.waitForTimeout(200);
  await app.locator('[data-c="next"]').click(); await app.waitForTimeout(300);
  const t = app.locator('.ctime').first(); if (await t.count()) { await t.click(); await app.waitForTimeout(2300); }
  await app.screenshot({ path: `${OUT}/raw-4-cook.png` });
  // 5. Meal plan for this week.
  const d = new Date(); const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const day = (k) => { const x = new Date(monday); x.setDate(monday.getDate() + k); return x.toISOString().slice(0, 10); };
  await sw.evaluate(async (days) => chrome.storage.local.set({ plan: { days } }), { [day(0)]: [snagged.id], [day(1)]: ['r6'], [day(2)]: ['r2'], [day(3)]: ['r3'], [day(4)]: [snagged.id, 'r5'], [day(6)]: ['r4'] });
  await app.goto(BASE + '#plan'); await app.waitForTimeout(900);
  await app.screenshot({ path: `${OUT}/raw-5-plan.png` });
  // 6. Grocery list from the week.
  const put = app.locator('text=Put this week on the grocery list'); if (await put.count()) { await put.first().click(); await app.waitForTimeout(800); }
  if (!/groceries/.test(app.url())) { await app.goto(BASE + '#groceries'); await app.waitForTimeout(800); }
  const boxes = app.locator('input[type="checkbox"]'); for (let i = 0; i < Math.min(3, await boxes.count()); i++) await boxes.nth(i).check().catch(() => {});
  await app.waitForTimeout(400); await app.screenshot({ path: `${OUT}/raw-6-grocery.png` });
  console.log('shots in', OUT, '| errors', JSON.stringify(errors));
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
