// Snag pantry (RCP-040): what you have at home. The grocery list leaves those items out, and
// "What can I make?" shows the recipes you can cook with what you have (or are only one or two short).
// Kept in storage "pantry" ({ items: [names] }); syncs through Dropbox with the lists.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = window.SnagUnits;
  const KEY = 'pantry';
  const isRoute = (h) => /^#pantry$/.test(h);
  const STAPLES = ['Salt', 'Black pepper', 'Olive oil', 'Butter', 'Eggs', 'Milk', 'Flour', 'Sugar', 'Garlic', 'Onions', 'Rice', 'Pasta', 'Baking powder', 'Vanilla', 'Soy sauce', 'Canned tomatoes'];
  const IGNORE = /^(water|ice|cold water|warm water|hot water|boiling water)$/;
  let adding = '';

  let lastPut = '';
  const isMine = (v) => !v || v.updatedAt === lastPut;
  async function get() { const d = await chrome.storage.local.get(KEY); const p = d[KEY] || { items: [] }; p.items = p.items || []; return p; }
  async function put(p) {
    p.updatedAt = lastPut = new Date().toISOString();
    await chrome.storage.local.set({ [KEY]: p });
    if (window.SnagSync && window.SnagSync.soon) window.SnagSync.soon();
  }
  async function addItems(names) {
    const p = await get(); let n = 0;
    for (const raw of names) {
      const t = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!t || p.items.some(x => x.toLowerCase() === t.toLowerCase())) continue;
      p.items.push(t); n++;
    }
    if (n) await put(p);
    return n;
  }
  async function removeItem(name) { const p = await get(); p.items = p.items.filter(x => x.toLowerCase() !== String(name).toLowerCase()); await put(p); }

  // "olive oil" covers "extra-virgin olive oil"; "eggs" covers "2 large eggs, beaten".
  const FILLER = new Set(['can', 'canned', 'tin', 'tinned', 'jar', 'jarred', 'ripe', 'of', 'the', 'a', 'an', 'some', 'good', 'quality', 'store', 'bought', 'homemade', 'organic']);
  // Words that mean a kind of something you keep: "pasta" in the pantry covers spaghetti.
  const KIND = { pasta: /^(spaghetti|penne|macaroni|linguine|fettuccine|rigatoni|fusilli|noodle|orzo|tagliatelle|farfalle|lasagne|lasagna|pappardelle|bucatini|shell)$/, cheese: /^(cheddar|parmesan|mozzarella|feta|gruyere|ricotta)$/, rice: /^(basmati|jasmine|arborio)$/, stock: /^broth$/, broth: /^stock$/ };
  const words = (k) => k.split(' ').filter(w => w && !FILLER.has(w));
  const kindOf = (pw, kw) => pw.length === 1 && KIND[pw[0]] && kw.some(w => KIND[pw[0]].test(w));
  function covers(pantryKeys, key) {
    const kw = words(key);
    if (!kw.length) return false;
    return pantryKeys.some(pk => { const pw = words(pk); return pw.length && (pw.every(w => kw.includes(w)) || kw.every(w => pw.includes(w)) || kindOf(pw, kw)); });
  }
  const pantryKeys = (items) => items.map(i => window.SnagGrocery.keyOf(window.SnagGrocery.nameOf(i)));
  function ingKey(line) {
    const q = U.parse(line);
    return window.SnagGrocery.keyOf(window.SnagGrocery.nameOf(q.qty == null ? line : q.rest));
  }

  // Each recipe with what is missing, best first.
  function whatCanIMake(recipes, items) {
    const pk = pantryKeys(items);
    return recipes.map(r => {
      const need = [], missing = [];
      for (const line of r.ingredients || []) {
        if (!line.trim() || /:\s*$/.test(line)) continue;
        const k = ingKey(line);
        if (!k || IGNORE.test(k)) continue;
        need.push(k);
        if (!covers(pk, k)) missing.push(window.SnagGrocery.nameOf(U.parse(line).qty == null ? line : U.parse(line).rest));
      }
      return { r, need: need.length, missing };
    }).filter(x => x.need).sort((a, b) => a.missing.length - b.missing.length || (b.need - b.missing.length) - (a.need - a.missing.length));
  }

  async function render(app, ctx) {
    document.title = 'Pantry · Snag';
    const p = await get();
    const recipes = ctx.recipes();
    const have = new Set(p.items.map(x => x.toLowerCase()));
    const quick = STAPLES.filter(s => !have.has(s.toLowerCase()));
    const list = p.items.length ? whatCanIMake(recipes, p.items) : [];
    const ready = list.filter(x => !x.missing.length);
    const close = list.filter(x => x.missing.length && x.missing.length <= 3).slice(0, 12);
    const row = (x) => `<li class="mk"><a href="#r=${encodeURIComponent(x.r.id)}" class="mkname">${esc(x.r.title)}</a>
      <span class="mkmeta">${x.missing.length ? 'Missing: ' + esc(x.missing.join(', ')) : 'You have everything'}</span>
      ${x.missing.length ? `<button class="ghost small" data-shopfor="${esc(x.r.id)}">Add to grocery list</button>` : `<a class="ghost small" href="#r=${encodeURIComponent(x.r.id)}">Open</a>`}</li>`;
    app.innerHTML = `<div class="wrapper help pantry">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Pantry</h1>
      <section class="gcard">
        <div class="ghead"><h2>What you have</h2><span class="hint">${p.items.length} item${p.items.length === 1 ? '' : 's'}</span></div>
        <form id="pa-add" class="newtag"><label class="sr" for="pa-new">Add to your pantry</label><input id="pa-new" maxlength="60" placeholder="Add what you have, like rice" value="${esc(adding)}"><button class="db-btn" type="submit">Add</button></form>
        ${p.items.length ? `<div class="gpicks">${p.items.slice().sort((a, b) => a.localeCompare(b)).map(i => `<span class="gpick">${esc(i)}<button class="x" data-pr="${esc(i)}" aria-label="Out of ${esc(i)}">×</button></span>`).join('')}</div>` : '<p class="hint">Nothing yet. Add what is in your cupboards and fridge, or tap the everyday items below.</p>'}
        ${quick.length ? `<p class="glabel">Tap to add</p><div class="chips">${quick.map(s => `<button class="chip tag" data-quick="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>` : ''}
        <p class="hint">The grocery list leaves out what is here. Tap × when you run out.</p>
      </section>
      <section class="gcard">
        <div class="ghead"><h2>What can I make?</h2></div>
        ${!p.items.length ? '<p class="hint">Add what you have and Snag shows which recipes you can cook.</p>'
          : !recipes.length ? '<p class="hint">Snag some recipes first.</p>'
          : `${ready.length ? `<h3 class="gaisle">Ready to cook</h3><ul class="mklist">${ready.map(row).join('')}</ul>` : '<p class="hint">Nothing you can make with only what you have yet.</p>'}
             ${close.length ? `<h3 class="gaisle">Almost (1 to 3 things short)</h3><ul class="mklist">${close.map(row).join('')}</ul>` : ''}`}
        <p class="hint">Water doesn't count. Salt, pepper and oil count only if they are in your pantry.</p>
      </section>
    </div>`;
    const again = () => render(app, ctx);
    const form = app.querySelector('#pa-add'), inp = app.querySelector('#pa-new');
    inp.oninput = () => { adding = inp.value; };
    form.onsubmit = async (e) => { e.preventDefault(); const v = inp.value; adding = ''; await addItems(v.split(/,|\n/)); again().then(() => { const n = app.querySelector('#pa-new'); if (n) n.focus(); }); };
    app.querySelectorAll('[data-quick]').forEach(b => b.onclick = async () => { await addItems([b.dataset.quick]); again(); });
    app.querySelectorAll('[data-pr]').forEach(b => b.onclick = async () => { await removeItem(b.dataset.pr); again(); });
    app.querySelectorAll('[data-shopfor]').forEach(b => b.onclick = async () => { await window.SnagGrocery.add([b.dataset.shopfor], ctx.factorOf); ctx.toast('On the grocery list. What you have is left off.'); b.disabled = true; b.textContent = '✓ On the grocery list'; });
  }

  window.SnagPantry = { render, isRoute, isMine, get, addItems, removeItem, covers, pantryKeys, whatCanIMake };
})();
