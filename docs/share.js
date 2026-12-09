// Snag share by link (RCP-010): a recipe or a whole collection packed into a link to Snag's web page.
// The recipe travels inside the part of the link after "#", which browsers never send to any server,
// so no server ever holds it. A friend opens the link and reads the recipe without having Snag.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SITE = 'https://michaelgaylan.github.io/snag-recipes/';
  const base = () => (window.SnagWeb ? window.SnagWeb.APP_URL : SITE);
  const str = (v, max) => (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, max) : '';
  const httpUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };

  // Only the recipe itself travels: no ticks, cook counts, tags or anything about the person sharing.
  const FIELDS = ['title', 'image', 'yield', 'servings', 'prepTime', 'cookTime', 'totalTime', 'cuisine', 'category', 'ingredients', 'steps', 'url', 'site', 'description'];
  function pack(r) {
    const o = {};
    for (const f of FIELDS) if (r[f] != null && r[f] !== '' && !(Array.isArray(r[f]) && !r[f].length)) o[f] = r[f];
    if (o.image && !/^https?:/.test(o.image)) delete o.image; // a photo kept inside the recipe is too big for a link
    if (o.description) o.description = String(o.description).slice(0, 300);
    if (o.steps) o.steps = o.steps.map(s => (s.section ? [s.text, s.section] : s.text));
    return o;
  }
  function unpack(o) {
    if (!o || typeof o !== 'object') return null;
    const r = {
      title: str(o.title, 200).trim() || 'Untitled recipe', image: httpUrl(o.image), yield: str(o.yield, 80),
      servings: Number(o.servings) > 0 && Number(o.servings) < 1000 ? Number(o.servings) : null,
      prepTime: str(o.prepTime, 40), cookTime: str(o.cookTime, 40), totalTime: str(o.totalTime, 40),
      cuisine: str(o.cuisine, 200), category: str(o.category, 200), description: str(o.description, 300),
      ingredients: (Array.isArray(o.ingredients) ? o.ingredients : []).map(x => str(x, 400)).filter(Boolean).slice(0, 120),
      steps: (Array.isArray(o.steps) ? o.steps : []).map(s => Array.isArray(s) ? { text: str(s[0], 3000), section: str(s[1], 120) } : { text: str(s, 3000), section: '' }).filter(s => s.text).slice(0, 80),
      url: httpUrl(o.url), site: str(o.site, 120), method: 'recipe-data',
    };
    return r.ingredients.length || r.steps.length ? r : null;
  }

  const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
  async function squeeze(bytes, how) {
    const cs = how === 'in' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw');
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
  }

  // "z" = squeezed (small link); "j" = plain, for the rare browser without compression.
  async function link(recipes, name) {
    const data = { v: 1, r: recipes.map(pack) };
    if (name) data.n = String(name).slice(0, 60);
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let code;
    try { code = 'z' + b64u(await squeeze(bytes, 'in')); } catch (e) { code = 'j' + b64u(bytes); }
    return base() + '#see=' + code;
  }
  async function read(hash) {
    const m = String(hash || '').match(/^#see=([zj])([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try {
      let bytes = unb64u(m[2]);
      if (m[1] === 'z') bytes = await squeeze(bytes, 'out');
      const j = JSON.parse(new TextDecoder().decode(bytes));
      const recipes = (Array.isArray(j.r) ? j.r : []).slice(0, 200).map(unpack).filter(Boolean);
      return recipes.length ? { name: str(j.n, 60), recipes } : null;
    } catch (e) { return null; }
  }

  // ---------- Sending ----------
  // A small sheet: the link, Copy link, Email it, and the device's own share menu where there is one.
  function send(url, title, toast, what) {
    document.querySelectorAll('.sheet').forEach(x => x.remove());
    const box = document.createElement('div');
    box.className = 'sheet'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Share ' + title);
    const words = what === 'collection' ? `“${title}”, a collection of recipes` : `the recipe for ${title}`;
    const mail = 'mailto:?subject=' + encodeURIComponent(title + ' (recipe from Snag)') + '&body=' + encodeURIComponent(`Here's ${words}:\n\n${url}\n\nIt opens in any web browser. You don't need Snag.`);
    box.innerHTML = `<div class="sheetin">
      <div class="sheethead"><h2>Share ${what === 'collection' ? 'collection' : 'recipe'}</h2><button class="round" data-s="x" aria-label="Close">✕</button></div>
      <p>Anyone with this link can read ${esc(words)}, even without Snag. Your ticks, cook counts and tags are not included.</p>
      <div class="sharelink"><span class="sh-url">${esc(url.length > 140 ? url.slice(0, 110) + '…' + url.slice(-12) : url)}</span></div>
      <div class="row">
        <button class="cta small" data-s="copy">Copy link</button>
        <a class="ghost" data-s="mail" href="${esc(mail)}" target="_blank" rel="noopener">Email it</a>
        ${navigator.share ? '<button class="ghost" data-s="more">More ways…</button>' : ''}
      </div>
      <p class="hint" role="status" data-s="st"></p></div>`;
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('in'));
    const close = () => { box.classList.remove('in'); setTimeout(() => box.remove(), 220); };
    const stEl = box.querySelector('[data-s="st"]');
    box.onclick = (e) => { if (e.target === box) close(); };
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    box.querySelector('[data-s="x"]').onclick = close;
    box.querySelector('[data-s="copy"]').onclick = async () => {
      try { await navigator.clipboard.writeText(url); stEl.textContent = 'Link copied. Paste it into a text or email.'; }
      catch (e) { stEl.textContent = 'Could not copy. Use Email it instead.'; }
    };
    const more = box.querySelector('[data-s="more"]');
    if (more) more.onclick = async () => { try { await navigator.share({ title, text: `Here's ${words}:`, url }); close(); } catch (e) {} };
    box.querySelector('[data-s="copy"]').focus();
  }

  // ---------- Reading a shared link (the web page) ----------
  // Recipe data on the page too, so a friend with the Snag extension can right-click › Snag it.
  function setPageData(r) {
    document.querySelectorAll('script[data-snag-share]').forEach(x => x.remove());
    if (!r) return;
    const s = document.createElement('script');
    s.type = 'application/ld+json'; s.dataset.snagShare = '1';
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Recipe', name: r.title, image: r.image || undefined, recipeYield: r.yield || undefined,
      prepTime: r.prepTime || undefined, cookTime: r.cookTime || undefined, totalTime: r.totalTime || undefined, recipeCuisine: r.cuisine || undefined,
      recipeIngredient: r.ingredients, recipeInstructions: r.steps.map(x => ({ '@type': 'HowToStep', text: x.text })), url: r.url || undefined,
      publisher: r.site ? { '@type': 'Organization', name: r.site } : undefined }).replace(/</g, '\\u003c');
    document.head.appendChild(s);
  }

  let shown = 0;
  async function renderViewer(app, ctx) {
    const data = await read(location.hash);
    window.scrollTo(0, 0);
    if (!data) {
      setPageData(null);
      app.innerHTML = `<div class="wrapper seeview"><div class="seebrand"><img src="img/hand.png" alt=""><b>Snag</b></div>
        <section class="seecard"><h1>This link is broken</h1><p>Part of the link may have been cut off. Ask for it to be sent again, ideally by email.</p>
        <p><a class="ghost" href="#">Open the Sticker Book</a></p></section></div>`;
      return;
    }
    const many = data.recipes.length > 1;
    if (shown >= data.recipes.length) shown = 0;
    const r = data.recipes[many ? shown : 0];
    document.title = (many ? data.name || 'Shared recipes' : r.title) + ' · shared with Snag';
    setPageData(r);
    const mins = window.SnagUnits.duration(r.totalTime) || (window.SnagUnits.duration(r.prepTime) + window.SnagUnits.duration(r.cookTime));
    const img = httpUrl(r.image);
    let sec = '';
    const steps = r.steps.map(s => { const h = s.section && s.section !== sec ? `<li class="section">${esc(s.section)}</li>` : ''; sec = s.section || sec; return `${h}<li>${esc(s.text)}</li>`; }).join('');
    const saved = (rr) => ctx.recipes().some(x => window.SnagStore.normUrl(x.url) === window.SnagStore.normUrl(rr.url) && rr.url);
    app.innerHTML = `<div class="wrapper seeview">
      <div class="seebrand"><img src="img/hand.png" alt=""><span><b>Shared with Snag</b><small>A friend sent you ${many ? 'some recipes' : 'a recipe'}.</small></span></div>
      ${many ? `<section class="seecard seecol"><h1>${esc(data.name || 'Shared recipes')}</h1><p class="hint">${data.recipes.length} recipes. Tap one to read it.</p>
        <div class="seelist">${data.recipes.map((x, i) => `<button class="seeitem" data-see="${i}" aria-pressed="${i === shown}">${esc(x.title)}</button>`).join('')}</div>
        <button class="ghost" id="see-all">Save all ${data.recipes.length} to my Sticker Book</button></section>` : ''}
      <article class="seecard">
        ${img ? `<img class="seephoto" src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ''}
        <h1>${esc(r.title)}</h1>
        <div class="facts">${mins ? `<span class="fact">${window.SnagUnits.fmtMinutes(mins)}</span>` : ''}${r.yield ? `<span class="fact">${esc(r.yield)}</span>` : ''}${r.cuisine ? `<span class="fact">${esc(r.cuisine)}</span>` : ''}</div>
        ${r.url ? `<p class="hint">Originally from <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.site || new URL(r.url).hostname)}</a></p>` : ''}
        <div class="cols"><div><h2>Ingredients</h2><ul class="seeings">${r.ingredients.map(x => `<li>${esc(x)}</li>`).join('') || '<li>None listed.</li>'}</ul></div>
          <div><h2>Steps</h2><ol class="seesteps">${steps || '<li>None listed.</li>'}</ol></div></div>
        <div class="row seebtns">
          <button class="cta" id="see-save" ${saved(r) ? 'disabled' : ''}>${saved(r) ? '✓ In your Sticker Book' : 'Save to my Sticker Book'}</button>
          <button class="ghost" id="see-print">Print</button>
        </div>
        <p class="hint">${ctx.web ? 'Saving keeps it in Snag on this device. ' : ''}Have Snag on a computer? Right-click this page and choose <b>Add to › Import Recipe App · Snag it!</b></p>
      </article>
      <section class="seecard seewhat"><h2>What's Snag?</h2><p>Snag keeps recipes from any web page, without the ads and the life story. It's free.</p>
        <a class="ghost" href="#setup">Get Snag</a></section>
    </div>`;
    const ph = app.querySelector('.seephoto'); if (ph) ph.addEventListener('error', () => ph.remove());
    app.querySelectorAll('[data-see]').forEach(b => b.onclick = () => { shown = +b.dataset.see; renderViewer(app, ctx); });
    const keep = async (list) => { let n = 0; for (const x of list) { if (saved(x)) continue; await window.SnagStore.saveRecipe({ ...x }); n++; } await ctx.reload(); return n; };
    app.querySelector('#see-save').onclick = async () => { await keep([r]); ctx.toast('Saved to your Sticker Book'); renderViewer(app, ctx); };
    app.querySelector('#see-print').onclick = () => window.print();
    const all = app.querySelector('#see-all');
    if (all) all.onclick = async () => { const n = await keep(data.recipes); ctx.toast(n ? `Saved ${n} recipe${n === 1 ? '' : 's'} to your Sticker Book` : 'They are all in your Sticker Book already'); renderViewer(app, ctx); };
  }
  const isRoute = (h) => /^#see=/.test(h || '');

  window.SnagShare = { link, read, send, renderViewer, isRoute, pack, unpack };
})();
