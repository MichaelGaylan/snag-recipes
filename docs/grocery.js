// Snag grocery list (RCP-008): pick recipes, get one merged shopping list with tick boxes, grouped by aisle.
// Kept in storage "grocery". With Dropbox connected it syncs as Apps/<app>/lists/grocery.json, so everyone
// signed in to the same Dropbox (a family) shares one list, refreshed every few seconds while it is open (RCP-043).
// Items in the pantry are left off (RCP-040). Shop online opens Instacart or Walmart searches, one item at a time.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = window.SnagUnits;
  const KEY = 'grocery';
  const blank = () => ({ picks: [], ticked: [], extra: [] });

  async function get() { const d = await chrome.storage.local.get(KEY); const g = d[KEY] || blank(); g.picks = g.picks || []; g.ticked = g.ticked || []; g.extra = g.extra || []; return g; }
  let lastPut = '';
  async function put(g) {
    g.updatedAt = lastPut = new Date().toISOString();
    await chrome.storage.local.set({ [KEY]: g });
    if (window.SnagSync && window.SnagSync.soon) window.SnagSync.soon();
  }
  const isMine = (v) => !v || v.updatedAt === lastPut;
  // From the meal plan: each recipe at the servings for how many times it is planned.
  async function addPlanned(list) {
    const g = await get();
    for (const { id, factor } of list) { const p = g.picks.find(x => x.id === id); if (p) p.factor = factor; else g.picks.push({ id, factor }); }
    await put(g);
  }
  async function add(ids, factorOf) {
    const g = await get(); let n = 0;
    for (const id of ids) { if (g.picks.some(p => p.id === id)) continue; g.picks.push({ id, factor: (factorOf && factorOf(id)) || 1 }); n++; }
    await put(g); return n;
  }
  async function remove(id) { const g = await get(); g.picks = g.picks.filter(p => p.id !== id); await put(g); }
  async function has(id) { return (await get()).picks.some(p => p.id === id); }

  // ---------- Merging ----------
  const PREP = /\b(finely|roughly|coarsely|thinly|freshly|lightly|chopped|diced|minced|sliced|grated|shredded|crushed|peeled|seeded|cored|halved|quartered|cubed|melted|softened|beaten|sifted|packed|divided|optional|large|small|medium|extra[- ]virgin|fresh|frozen|ground|dried|whole|to taste|at room temperature|room temperature|plus more|for serving|for garnish|cold|warm|hot|boneless|skinless|unsalted|salted|all[- ]purpose|plain|granulated|kosher|sea)\b/gi;
  const SING = [[/ies$/, 'y'], [/(tomato|potato)es$/, '$1'], [/(ch|sh|x)es$/, '$1'], [/([^s])s$/, '$1']];
  function nameOf(rest) {
    let t = String(rest || '').replace(/\([^)]*\)/g, ' ').split(/,|;| - | – /)[0];
    t = t.replace(/^\s*(of|x)\s+/i, '').replace(PREP, ' ').replace(/\s+/g, ' ').trim();
    return t || String(rest || '').trim();
  }
  function keyOf(name) {
    return name.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).map(w => { for (const [re, to] of SING) if (re.test(w) && w.length > 3) return w.replace(re, to); return w; }).join(' ');
  }
  const AISLES = [
    ['Spices & baking', /\b(salt|black pepper|peppercorns?|cinnamon|cumin|paprika|oregano|nutmeg|chill?i powder|chili flakes|red pepper flakes|cayenne|turmeric|vanilla|baking (powder|soda)|yeast|bay lea|thyme|rosemary|sage|garlic powder|onion powder|curry powder|cloves?$|allspice|ginger powder|ground ginger|spice|seasoning)\b/i],
    ['Pantry', /\b(sugar|flour|oil|vinegar|sauce|stock|broth|beans|chickpeas|lentils|canned|tinned|can of|paste|honey|syrup|cocoa|chocolate|nuts?|almonds?|walnuts?|pecans?|peanut butter|coconut milk|cornstarch|mustard|ketchup|mayo|mayonnaise|jam|raisins|breadcrumbs|panko|stock cube|bouillon|wine|water)\b/i],
    ['Dairy & eggs', /\b(milk|butter|cream|cheese|cheddar|parmesan|mozzarella|ricotta|feta|yogh?urt|eggs?|buttermilk|creme fraiche|sour cream|ghee)\b/i],
    ['Meat & fish', /\b(chicken|beef|pork|bacon|sausages?|turkey|lamb|fish|salmon|shrimp|prawns?|tuna|ham|steak|mince|ground meat|cod|chorizo|pancetta|anchov)/i],
    ['Bread & grains', /\b(bread|pasta|spaghetti|penne|noodles|rice|tortillas?|oats|buns?|rolls?|baguette|couscous|quinoa|pita|crackers)\b/i],
    ['Fruit & veg', /\b(onions?|garlic|tomato|potato|carrots?|celery|lettuce|spinach|peppers?|lemons?|limes?|apples?|bananas?|berries|strawberr|blueberr|raspberr|basil|parsley|cilantro|coriander|mint|dill|chives|ginger|mushrooms?|zucchini|courgettes?|cucumbers?|avocados?|scallions?|spring onions?|shallots?|kale|cabbage|broccoli|cauliflower|corn|squash|pumpkin|leeks?|beets?|peas|green beans|oranges?|pears?|peaches|mango|pineapple|cherr|grapes|jalape|chill?ies|eggplant|aubergine|sweet potato|arugula|rocket|herbs)/i],
  ];
  const AISLE_ORDER = ['Fruit & veg', 'Meat & fish', 'Dairy & eggs', 'Bread & grains', 'Pantry', 'Spices & baking', 'Other', 'My extras'];
  const aisleOf = (name) => (AISLES.find(([, re]) => re.test(name)) || ['Other'])[0];

  // Amounts in the same family add up: cups + tablespoons become one amount, grams + kilos too.
  const ML = { tsp: 4.929, tbsp: 14.787, cup: 236.588, 'fl oz': 29.5735, pint: 473.176, quart: 946.353 };
  function showVol(ml) {
    if (ml >= 59) return U.nice(ml / 236.588) + (ml / 236.588 > 1 ? ' cups' : ' cup');
    if (ml >= 14) return U.nice(ml / 14.787) + ' tbsp';
    return U.nice(ml / 4.929) + ' tsp';
  }
  const showWt = (g) => g >= 453 ? U.nice(g / 453.592) + ' lb' : U.nice(g / 28.3495) + ' oz';
  const showMetric = (n, kind) => kind === 'metric-wt' ? (n >= 1000 ? Math.round(n / 100) / 10 + ' kg' : Math.round(n) + ' g') : (n >= 1000 ? Math.round(n / 100) / 10 + ' l' : Math.round(n) + ' ml');

  function build(recipes, g, pantryItems) {
    const items = new Map();
    for (const p of g.picks) {
      const r = recipes.find(x => x.id === p.id); if (!r) continue;
      for (const line of r.ingredients || []) {
        if (/^\s*(for the|to serve|garnish)\b.*:\s*$/i.test(line) || !line.trim()) continue;
        const q = U.parse(line);
        const name = nameOf(q.qty == null ? line : q.rest);
        if (/^(cold |warm |hot |boiling |lukewarm |tap )?water$/i.test(name)) continue; // nobody buys tap water
        const kind = q.qty == null ? 'none' : q.unit ? q.unit.kind : 'count';
        const k = keyOf(name) + '|' + kind;
        let it = items.get(k);
        if (!it) { it = { key: k, name, kind, total: 0, unitText: '', parts: [], from: new Set(), aisle: aisleOf(name) }; items.set(k, it); }
        it.from.add(r.title);
        if (name.length > it.name.length) it.name = name; // keep "onions" over "onion"
        if (q.qty == null) continue;
        const amt = q.qty * (p.factor || 1);
        if (kind === 'count') it.total += amt;
        else if (kind === 'vol') it.total += amt * (ML[q.unit.key] || 0);
        else if (kind === 'wt') it.total += amt * q.unit.base;
        else it.total += amt * q.unit.base;
      }
    }
    // "Salt to taste" joins "1 tsp salt" rather than sitting on its own line.
    for (const it of [...items.values()]) {
      if (it.kind !== 'none') continue;
      const name = it.key.split('|')[0];
      const other = [...items.values()].find(x => x !== it && x.key.split('|')[0] === name);
      if (other) { it.from.forEach(f => other.from.add(f)); items.delete(it.key); }
    }
    const out = [...items.values()].map(it => {
      let amount = '';
      if (it.total) {
        if (it.kind === 'count') amount = Math.abs(it.total - Math.round(it.total)) < 0.01 ? String(Math.round(it.total)) : U.nice(it.total);
        else if (it.kind === 'vol') amount = showVol(it.total);
        else if (it.kind === 'wt') amount = showWt(it.total);
        else amount = showMetric(it.total, it.kind);
      }
      return { key: it.key, name: it.name, amount, aisle: it.aisle, from: [...it.from] };
    });
    if (pantryItems && pantryItems.length && window.SnagPantry) {
      const pk = window.SnagPantry.pantryKeys(pantryItems);
      out.forEach(it => { it.have = window.SnagPantry.covers(pk, it.key.split('|')[0]); });
    }
    g.extra.forEach((t, i) => out.push({ key: 'extra|' + t.toLowerCase(), name: t, amount: '', aisle: 'My extras', from: [], extra: i }));
    out.sort((a, b) => AISLE_ORDER.indexOf(a.aisle) - AISLE_ORDER.indexOf(b.aisle) || a.name.localeCompare(b.name));
    return out;
  }

  function asText(list, ticked) {
    const lines = ['Grocery list', ''];
    let aisle = '';
    for (const it of list) {
      if (ticked.has(it.key) || it.have) continue;
      if (it.aisle !== aisle) { if (aisle) lines.push(''); aisle = it.aisle; lines.push(aisle); }
      lines.push('☐ ' + (it.amount ? it.amount + ' ' : '') + it.name);
    }
    return lines.join('\n') + '\n\nMade with Snag';
  }

  // ---------- The page (#groceries) ----------
  let picking = false, pickQuery = '', live = null;
  const isRoute = (h) => /^#groceries$/.test(h);

  async function render(app, ctx) {
    document.title = 'Grocery list · Snag';
    const g = await get();
    const recipes = ctx.recipes();
    g.picks = g.picks.filter(p => recipes.some(r => r.id === p.id));
    const pantry = window.SnagPantry ? (await window.SnagPantry.get()).items : [];
    const all = build(recipes, g, pantry);
    const list = all.filter(it => !it.have), had = all.filter(it => it.have);
    const ticked = new Set(g.ticked);
    const left = list.filter(it => !ticked.has(it.key)).length;
    let aisle = '';
    const rows = list.map(it => {
      const head = it.aisle !== aisle ? `${aisle ? '</ul>' : ''}<h3 class="gaisle">${esc(it.aisle)}</h3><ul class="glist">` : '';
      aisle = it.aisle;
      const on = ticked.has(it.key);
      return `${head}<li><label class="${on ? 'done' : ''}"><input type="checkbox" data-gk="${esc(it.key)}" ${on ? 'checked' : ''}>
        <span>${it.amount ? `<b>${esc(it.amount)}</b> ` : ''}${esc(it.name)}${it.from.length > 1 ? `<small>for ${esc(it.from.join(', '))}</small>` : ''}</span></label>
        ${it.extra != null ? `<button class="x" data-gx="${it.extra}" aria-label="Remove ${esc(it.name)}">×</button>` : ''}</li>`;
    }).join('') + (aisle ? '</ul>' : '');
    const picks = g.picks.map(p => recipes.find(r => r.id === p.id)).filter(Boolean);
    const q = pickQuery.trim().toLowerCase();
    const choices = recipes.filter(r => !q || r.title.toLowerCase().includes(q));
    app.innerHTML = `<div class="wrapper help grocery">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Grocery list</h1>
      <section class="gcard">
        <div class="ghead"><h2>Recipes on the list</h2><button class="cta small" id="g-pick" aria-expanded="${picking}">${picking ? 'Done picking' : '+ Pick recipes'}</button></div>
        ${picks.length ? `<div class="gpicks">${picks.map(r => `<span class="gpick">${esc(r.title)}<button class="x" data-gr="${esc(r.id)}" aria-label="Take ${esc(r.title)} off the list">×</button></span>`).join('')}</div>`
          : '<p class="hint">Pick the recipes you want to cook. Their ingredients join up into one list.</p>'}
        ${picking ? `<div class="gpicker"><label class="search small"><input id="g-q" type="search" placeholder="Find a recipe" aria-label="Find a recipe" value="${esc(pickQuery)}"></label>
          <ul>${choices.map(r => `<li><label><input type="checkbox" data-gp="${esc(r.id)}" ${g.picks.some(p => p.id === r.id) ? 'checked' : ''}> ${esc(r.title)}</label></li>`).join('') || '<li class="hint">No recipes match.</li>'}</ul></div>` : ''}
      </section>
      <section class="gcard">
        <div class="ghead"><h2>Shopping list</h2><span class="hint">${list.length ? `${left} of ${list.length} to get` : ''}</span></div>
        ${list.length ? rows : `<p class="hint">${had.length ? 'You have everything already!' : 'Nothing on the list yet.'}</p>`}
        ${had.length ? `<details class="gpantry"><summary>Already in your pantry (${had.length})</summary><ul class="glist">${had.map(it => `<li><span>${it.amount ? `<b>${esc(it.amount)}</b> ` : ''}${esc(it.name)}</span><button class="ghost small" data-gout="${esc(it.name)}">I'm out of it</button></li>`).join('')}</ul></details>` : ''}
        <form id="g-add" class="newtag"><label class="sr" for="g-extra">Add your own item</label><input id="g-extra" maxlength="60" placeholder="Add something else, like paper towels"><button class="db-btn" type="submit">Add</button></form>
        <div class="row gbtns">
          ${list.length ? '<button class="cta small" id="g-share">Share list</button>' : ''}
          <button class="ghost" id="g-untick" ${ticked.size ? '' : 'hidden'}>Clear ticks</button>
          ${window.SnagPantry ? `<button class="ghost" id="g-topantry" ${ticked.size ? '' : 'hidden'}>Put ticked in my pantry</button>` : ''}
          ${list.length ? '<button class="ghost" id="g-new">Start a new list</button>' : ''}
        </div>
        <p class="hint">Amounts are added up where they match (cups and spoons together).</p>
      </section>
      ${left ? `<section class="gcard">
        <div class="ghead"><h2>Shop online</h2></div>
        <div class="row gbtns"><button class="cta small storebtn insta" data-store="instacart">Instacart</button><button class="cta small storebtn wal" data-store="walmart">Walmart</button></div>
        <p class="hint">Snag opens the store's search for each item on the list, one tap per item, and you add what you want to your cart there.</p>
      </section>` : ''}
      <section class="gcard family">
        <div class="ghead"><h2>Share with family</h2>${ctx.synced ? '<span class="live"><i></i>Live</span>' : ''}</div>
        ${ctx.synced ? `<p>Everyone whose Snag is signed in to this Dropbox${ctx.account ? ` (<b>${esc(ctx.account)}</b>)` : ''} sees this same list. Ticks and new items show up on the other phones within a few seconds while the list is open.</p>
          <p class="hint" id="g-synced">${g.updatedAt ? 'Last change ' + new Date(g.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</p>`
          : `<p>Connect Dropbox (at the bottom of the Sticker Book) and sign in to the same Dropbox on each family phone. Then everyone shares one list that updates by itself. Without it, the list stays on ${ctx.web ? 'this device' : 'this computer'}; "Share list" still sends it as a text.</p>`}
      </section>
    </div>`;
    const again = () => render(app, ctx);
    app.querySelector('#g-pick').onclick = () => { picking = !picking; again(); };
    const gq = app.querySelector('#g-q');
    if (gq) gq.oninput = () => { pickQuery = gq.value; const pos = gq.selectionStart; again().then(() => { const n = app.querySelector('#g-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); };
    app.querySelectorAll('[data-gp]').forEach(cb => cb.onchange = async () => { if (cb.checked) await add([cb.dataset.gp], ctx.factorOf); else await remove(cb.dataset.gp); again(); });
    app.querySelectorAll('[data-gr]').forEach(b => b.onclick = async () => { await remove(b.dataset.gr); again(); });
    app.querySelectorAll('[data-gk]').forEach(cb => cb.onchange = async () => {
      const x = await get(); const s = new Set(x.ticked); cb.checked ? s.add(cb.dataset.gk) : s.delete(cb.dataset.gk); x.ticked = [...s]; await put(x);
      cb.closest('label').classList.toggle('done', cb.checked);
      app.querySelectorAll('#g-untick, #g-topantry').forEach(b => { b.hidden = !x.ticked.length; });
      const h = app.querySelector('.ghead .hint'); if (h) h.textContent = `${list.length - x.ticked.filter(k => list.some(i => i.key === k)).length} of ${list.length} to get`;
    });
    app.querySelectorAll('[data-gx]').forEach(b => b.onclick = async () => { const x = await get(); x.extra.splice(+b.dataset.gx, 1); await put(x); again(); });
    app.querySelector('#g-add').onsubmit = async (e) => { e.preventDefault(); const v = app.querySelector('#g-extra').value.trim(); if (!v) return; const x = await get(); x.extra.push(v.slice(0, 60)); await put(x); again().then(() => { const n = app.querySelector('#g-extra'); if (n) n.focus(); }); };
    const sh = app.querySelector('#g-share');
    if (sh) sh.onclick = async () => {
      const text = asText(list, new Set((await get()).ticked));
      if (navigator.share && ctx.web) { try { await navigator.share({ title: 'Grocery list', text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); ctx.toast('List copied. Paste it into a text or email.'); } catch (e) { ctx.toast('Could not copy the list.'); }
    };
    const tp = app.querySelector('#g-topantry');
    if (tp) tp.onclick = async () => {
      const x = await get(); const names = list.filter(it => x.ticked.includes(it.key) && it.extra == null).map(it => it.name);
      const n = await window.SnagPantry.addItems(names);
      x.ticked = x.ticked.filter(k => !list.some(it => it.key === k && it.extra == null)); await put(x);
      ctx.toast(n ? `${n} item${n === 1 ? '' : 's'} put in your pantry` : 'Those are already in your pantry'); again();
    };
    app.querySelectorAll('[data-gout]').forEach(b => b.onclick = async () => { await window.SnagPantry.removeItem(b.dataset.gout); again(); });
    app.querySelectorAll('[data-store]').forEach(b => b.onclick = async () => storeSheet(b.dataset.store, list.filter(it => !new Set((g.ticked)).has(it.key)), ctx));
    // Family list: fetch the others' changes every few seconds while this page is open.
    clearInterval(live);
    if (ctx.synced && window.SnagSync.syncLists) live = setInterval(() => { if (!isRoute(location.hash) || document.hidden) { if (!isRoute(location.hash)) clearInterval(live); return; } window.SnagSync.syncLists(); }, 8000);
    const un = app.querySelector('#g-untick'); if (un) un.onclick = async () => { const x = await get(); x.ticked = []; await put(x); again(); };
    const nw = app.querySelector('#g-new'); if (nw) nw.onclick = () => ctx.confirm('Start a new grocery list?', 'The recipes, ticks and your own items come off the list. The recipes stay in your Sticker Book.', 'Start new list', async () => { await put(blank()); picking = false; again(); });
  }

  // ---------- Shop online ----------
  // Instacart and Walmart don't let a free app fill a cart, so Snag opens each item's search in the store.
  const STORES = {
    instacart: { name: 'Instacart', url: (q) => 'https://www.instacart.com/store/s?k=' + encodeURIComponent(q) },
    walmart: { name: 'Walmart', url: (q) => 'https://www.walmart.com/search?q=' + encodeURIComponent(q) },
  };
  function storeSheet(which, items, ctx) {
    const st = STORES[which];
    document.querySelectorAll('.sheet').forEach(x => x.remove());
    const box = document.createElement('div');
    box.className = 'sheet'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Shop at ' + st.name);
    box.innerHTML = `<div class="sheetin storesheet">
      <div class="sheethead"><h2>${st.name}</h2><button class="round" data-s="x" aria-label="Close">✕</button></div>
      <p>Tap an item to find it at ${st.name}. Add it to your cart there, then come back here for the next one. A tick shows which ones you've opened.</p>
      <ul class="storelist">${items.map(it => `<li><a href="${esc(st.url(it.name))}" target="_blank" rel="noopener" data-open>${esc(it.name)}${it.amount ? ` <small>${esc(it.amount)}</small>` : ''}<span class="go">Find ›</span></a></li>`).join('')}</ul>
      <p class="hint">Signed in to ${st.name} in this browser? Your cart is waiting there when you're done.</p></div>`;
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('in'));
    const close = () => { box.classList.remove('in'); setTimeout(() => box.remove(), 220); };
    box.onclick = (e) => { if (e.target === box) close(); };
    box.querySelector('[data-s="x"]').onclick = close;
    box.querySelectorAll('[data-open]').forEach(a => a.addEventListener('click', () => a.classList.add('opened')));
  }

  window.SnagGrocery = { render, isRoute, isMine, add, addPlanned, remove, has, build, asText, nameOf, keyOf, aisleOf, STORES };
})();
