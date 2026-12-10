// Store pictures (RCP-020) at the Edge Add-ons sizes: 6 captioned screenshots (1280x800), small tile (440x280),
// large tile (1400x560), logo (300x300). node test/store/store-art.js RAWDIR OUTDIR  (RAWDIR from store-shots.js)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RAW = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]); fs.mkdirSync(OUT, { recursive: true });
const EXT = path.resolve(__dirname, '../../ext');
const b64 = (p, t) => `data:${t};base64,` + fs.readFileSync(p).toString('base64');
const HAND = b64(EXT + '/img/hand.png', 'image/png'), PIZZA = b64(__dirname + '/photos/pizza.jpg', 'image/jpeg'), SPAG = b64(__dirname + '/photos/spaghetti.jpg', 'image/jpeg'), BERRY = b64(__dirname + '/photos/strawberries.jpg', 'image/jpeg');
const FONTS = `@font-face{font-family:Baloo;src:url(${b64(EXT + '/fonts/baloo2-800.woff2', 'font/woff2')})}@font-face{font-family:Nunito;src:url(${b64(EXT + '/fonts/nunito.woff2', 'font/woff2')});font-weight:400 900}
*{box-sizing:border-box}body{margin:0;overflow:hidden;font-family:Nunito;color:#1d1838}h1,h2,b.t{font-family:Baloo;font-weight:800;margin:0;line-height:1}`;
const SHOTS = [
  ['raw-1-snag', 'Right-click a recipe page and Snag it!', 'The hand grabs just the recipe. The ads and life story stay behind.'],
  ['raw-3-recipe', 'Just the recipe, ready to cook', 'Ingredients with tick boxes, numbered steps, servings and cups or grams.'],
  ['raw-2-book', 'Your recipes become stickers', 'Sort by cuisine, meal, diet, time and your own tags. Cook it 10 times and it turns gold.'],
  ['raw-4-cook', 'Cook mode: one big step at a time', 'Tap a time to start a timer. Hands-free reads the steps aloud.'],
  ['raw-5-plan', 'Plan the week', 'Drag recipes onto days, then put the whole week on the grocery list.'],
  ['raw-6-grocery', 'A grocery list that adds itself up', 'Grouped by aisle, shared with the family through your own Dropbox.'],
];
const frame = (raw, title, sub) => `<style>${FONTS}
body{width:1280px;height:800px;background:#ffd23f}
.cap{position:absolute;left:0;right:0;top:26px;text-align:center}
h1{font-size:46px}.sub{font-size:21px;font-weight:800;color:#4a4466;margin-top:6px}
.shot{position:absolute;left:150px;top:140px;width:980px;height:613px;border-radius:22px;border:5px solid #1d1838;overflow:hidden;box-shadow:0 12px 0 rgba(29,24,56,.18);background:#fff}
.shot img{width:100%;display:block}
.hand{position:absolute;right:28px;top:-40px;width:120px;transform:rotate(8deg)}
.dot{position:absolute;width:26px;height:26px;border-radius:50%;background:#ff3d8b}</style>
<div class="cap"><h1>${title}</h1><div class="sub">${sub}</div></div>
<div class="dot" style="left:60px;top:300px"></div><div class="dot" style="left:96px;top:560px;background:#1d1838;width:16px;height:16px"></div>
<div class="dot" style="right:70px;top:420px;width:18px;height:18px"></div><div class="dot" style="right:56px;top:640px;background:#fff"></div>
<div class="shot"><img src="${b64(RAW + '/' + raw + '.png', 'image/png')}"></div>`;
const sticker = (src, size, x, y, rot, ring) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;border:${Math.round(size / 18)}px solid ${ring};background:url(${src}) center/cover;transform:rotate(${rot}deg);box-shadow:0 ${Math.round(size / 20)}px 0 rgba(29,24,56,.2)"></div>`;
const LARGE = `<style>${FONTS}body{width:1400px;height:560px;background:#ffd23f;position:relative}
.txt{position:absolute;left:90px;top:80px;width:760px}h2{font-size:132px;color:#1d1838}.tag{font-size:40px;font-weight:900;margin-top:10px}.tag i{font-style:normal;color:#ff3d8b}
.pill{display:inline-block;margin-top:26px;background:#ff3d8b;color:#fff;font-weight:900;font-size:26px;padding:12px 26px;border-radius:40px}
.hand{position:absolute;left:930px;top:-150px;width:260px;transform:rotate(-6deg)}</style>
<div class="txt"><h2>Snag it!</h2><div class="tag">Just the recipe.<br><i>No ads, no life story.</i></div><div class="pill">Right-click › Add to › Import Recipe App</div></div>
${sticker(SPAG, 150, 1180, 330, 8, '#fff')}${sticker(BERRY, 120, 820, 380, -10, '#fff')}${sticker(PIZZA, 230, 950, 260, -4, '#f5a300')}<img class="hand" src="${HAND}">`;
const SMALL = `<style>${FONTS}body{width:440px;height:280px;background:#ffd23f;position:relative}
.txt{position:absolute;left:26px;top:70px;width:240px}h2{font-size:64px}.tag{font-size:19px;font-weight:900;margin-top:6px;line-height:1.2}.tag i{font-style:normal;color:#ff3d8b}
.hand{position:absolute;left:300px;top:-62px;width:104px;transform:rotate(-6deg)}</style>
<div class="txt"><h2>Snag it!</h2><div class="tag">Right-click any recipe.<br><i>Keep just the recipe.</i></div></div>
${sticker(PIZZA, 124, 280, 130, -4, '#f5a300')}<img class="hand" src="${HAND}">`;
const LOGO = `<style>${FONTS}body{width:300px;height:300px;background:transparent}
.sq{position:absolute;inset:6px;border-radius:64px;background:#ff3d8b;overflow:hidden}
.hand{position:absolute;left:50px;top:-120px;width:200px;transform:rotate(-4deg)}</style><div class="sq"><img class="hand" src="${HAND}"></div>`;
(async () => {
  const b = await chromium.launch();
  const snap = async (html, w, h, name, omit) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '/' + name, omitBackground: !!omit }); await p.close(); };
  for (const [i, [raw, t, s]] of SHOTS.entries()) await snap(frame(raw, t, s), 1280, 800, `screenshot-${i + 1}.png`);
  await snap(LARGE, 1400, 560, 'large-promo-tile-1400x560.png');
  await snap(SMALL, 440, 280, 'small-promo-tile-440x280.png');
  await snap(LOGO, 300, 300, 'logo-300x300.png', true);
  await b.close(); console.log('store pictures in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
