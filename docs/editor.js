// Snag: add or edit a recipe by hand (RCP-039), from a photo (RCP-037), from pasted text, or from a link (phone).
// Pages: #new (Add a recipe) and #edit=<id>. Photos are read on the device by Tesseract (vendor/tesseract),
// an open-source text reader; the photo never leaves the device.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = window.SnagUnits;
  const isRoute = (h) => /^#(new|edit=.+)$/.test(h);
  let way = 'type';           // type | photo | paste | link
  let draft = null;           // the form's values while on the page
  let draftFor = null;        // which page the draft belongs to
  let readText = '';          // what the camera read, for "What Snag read"

  // ---------- Photo of the dish: shrunk to a small JPEG kept inside the recipe ----------
  async function photoData(file, max = 640) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  }

  // ---------- Reading words from a photo (RCP-037) ----------
  const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  function loadScript(src) {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });
  }
  async function prepPhoto(file) {
    const bmp = await createImageBitmap(file);
    const long = Math.max(bmp.width, bmp.height);
    const s = long > 2400 ? 2400 / long : long < 1200 ? 1200 / long : 1;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const x = c.getContext('2d');
    x.filter = 'grayscale(1) contrast(1.25)';
    x.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }
  async function readPhotos(files, onProgress) {
    if (!(window.WebAssembly && WebAssembly.validate(SIMD))) { const e = new Error('old'); e.old = true; throw e; }
    const base = new URL('vendor/tesseract/', location.href).href;
    await loadScript(base + 'tesseract.min.js');
    let n = 0;
    const worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.js', langPath: base.replace(/\/$/, ''),
      gzip: true, workerBlobURL: false,
      logger: (m) => { if (m.status === 'recognizing text') onProgress((n + m.progress) / files.length, 'Reading the words'); else if (!n) onProgress(0.02, 'Getting the reader ready (first time takes a moment)'); }
    });
    let text = '';
    try {
      for (const f of files) { const { data } = await worker.recognize(await prepPhoto(f)); text += data.text + '\n'; n++; }
    } finally { await worker.terminate(); }
    return text;
  }

  // ---------- Form values ----------
  const mins = (iso) => U.duration(iso) || '';
  function fromRecipe(r) {
    let sec = '';
    const steps = [];
    (r.steps || []).forEach(s => { if (s.section && s.section !== sec) { steps.push(s.section + ':'); sec = s.section; } steps.push(s.text); });
    const n = r.nutrition && r.nutrition.byHand ? r.nutrition : {};
    return {
      title: r.title || '', image: r.image || '', servings: r.servings || U.servingsOf(r.yield) || '',
      prep: mins(r.prepTime), cook: mins(r.cookTime), total: !r.prepTime && !r.cookTime ? mins(r.totalTime) : '',
      ingredients: (r.ingredients || []).join('\n'), steps: steps.join('\n'), url: r.url || '', notes: r.notes || '',
      calories: n.calories ?? '', protein: n.protein ?? '', carbs: n.carbs ?? '', fat: n.fat ?? '', method: r.method || 'by-hand'
    };
  }
  const blank = () => ({ title: '', image: '', servings: '', prep: '', cook: '', total: '', ingredients: '', steps: '', url: '', notes: '', calories: '', protein: '', carbs: '', fat: '', method: 'by-hand' });
  function toRecipe(d) {
    const lines = (t) => String(t || '').split('\n').map(x => x.replace(/^\s*[-•*▢□]\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const steps = []; let section = '';
    for (const l of lines(d.steps)) {
      if (/:$/.test(l) && l.length < 50) { section = l.replace(/:$/, ''); continue; }
      steps.push({ text: l.replace(/^(step\s*)?\d+\s*[.):]\s+/i, ''), section });
    }
    const n = (v) => (v === '' || v == null || isNaN(+v) ? null : Math.max(0, +v));
    const pt = (m) => (n(m) ? 'PT' + Math.round(n(m)) + 'M' : '');
    const serv = n(d.servings) ? Math.round(n(d.servings)) : null;
    const total = n(d.total) || ((n(d.prep) || 0) + (n(d.cook) || 0));
    let url = ''; try { const u = new URL(String(d.url || '').trim()); if (/^https?:$/.test(u.protocol)) url = u.href; } catch (e) {}
    const r = {
      title: String(d.title || '').trim().slice(0, 200) || 'My recipe', image: d.image || '',
      servings: serv, yield: serv ? serv + ' servings' : '', prepTime: pt(d.prep), cookTime: pt(d.cook), totalTime: total ? 'PT' + Math.round(total) + 'M' : '',
      ingredients: lines(d.ingredients).slice(0, 120), steps: steps.slice(0, 80), url,
      site: url ? new URL(url).hostname.replace(/^www\./, '') : 'My recipe', notes: String(d.notes || '').slice(0, 4000), method: d.method || 'by-hand'
    };
    if ([d.calories, d.protein, d.carbs, d.fat].some(v => n(v) != null)) r.nutrition = { calories: n(d.calories), protein: n(d.protein), carbs: n(d.carbs), fat: n(d.fat), byHand: true };
    return r;
  }

  // ---------- The page ----------
  function field(id, label, value, attrs = '') { return `<label class="ef"><span>${label}</span><input id="${id}" value="${esc(value)}" ${attrs}></label>`; }
  function render(app, ctx) {
    const editId = (location.hash.match(/^#edit=(.+)$/) || [])[1];
    const id = editId ? decodeURIComponent(editId) : null;
    const r = id ? ctx.recipes().find(x => x.id === id) : null;
    if (id && !r) { location.hash = ''; return; }
    if (draftFor !== location.hash) { draft = r ? fromRecipe(r) : blank(); draftFor = location.hash; if (!r) { way = 'type'; readText = ''; } }
    const d = draft;
    document.title = (r ? 'Edit recipe' : 'Add a recipe') + ' · Snag';
    const ways = [['type', 'Type it'], ['photo', 'From a photo'], ['paste', 'Paste text'], ...(ctx.web ? [['link', 'From a link']] : [])];
    const showForm = !!r || way === 'type';
    app.innerHTML = `<div class="wrapper help editor">
      <div class="bar"><a class="round" href="${r ? '#r=' + encodeURIComponent(r.id) : '#'}" aria-label="Back"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>${r ? 'Edit recipe' : 'Add a recipe'}</h1>
      ${r ? '' : `<div class="seg addways" role="tablist">${ways.map(([k, l]) => `<button role="tab" data-way="${k}" aria-selected="${way === k}" aria-pressed="${way === k}">${l}</button>`).join('')}</div>`}
      ${!r && way === 'photo' ? `<section class="card"><h2>Snag from a photo</h2>
        <p>Take a photo of a cookbook page or a recipe card, or pick one you already have. A recipe across two pages? Pick both photos.</p>
        <label class="cta small pickphoto">Take or choose photos<input id="ocr-files" type="file" accept="image/*" multiple hidden></label>
        <div id="ocr-state" class="ocrstate" hidden><div class="ocrbar"><i></i></div><span></span></div>
        <p class="hint">Snag reads the words right here on ${ctx.web ? 'this device' : 'this computer'}; the photo is not sent anywhere. Printed pages read best: flat, bright and straight on. Handwriting is hit and miss.${ctx.web ? ' For a handwritten card on iPhone, open the photo in Photos, press and hold on the words, tap <b>Select All</b>, then <b>Copy</b>, and use <b>Paste text</b> here.' : ''}</p>
      </section>` : ''}
      ${!r && way === 'paste' ? `<section class="card"><h2>Paste a recipe's text</h2>
        <p>Paste the words of a recipe (from an email, a note, a message). Snag sorts out the ingredients and the steps.</p>
        <textarea id="paste-text" rows="10" placeholder="Paste the recipe here"></textarea>
        <button class="cta small" id="paste-go">Sort it out</button></section>` : ''}
      ${!r && way === 'link' ? `<section class="card"><h2>Snag from a link</h2>
        <p>Paste the address of a recipe page or a cooking video (YouTube, TikTok or Instagram).</p>
        <input id="link-url" type="url" inputmode="url" placeholder="https://…" aria-label="Recipe link">
        <button class="cta small" id="link-go">Snag it</button>
        <p class="hint">Videos: Snag reads the recipe in the video's description. Some sites refuse to be read from a link.</p></section>` : ''}
      ${showForm ? `<form id="ed-form" class="card edform" autocomplete="off">
        ${d.method === 'photo' && !r ? `<p class="okmsg">Snag read your photo. Check the words below; photos can trip it up.</p>` : ''}
        ${field('ed-title', 'Recipe name', d.title, 'maxlength="200" required placeholder="Grandma’s banana bread"')}
        <div class="edphoto">${d.image ? `<img src="${esc(d.image)}" alt="" referrerpolicy="no-referrer">` : '<span class="nophoto">No photo</span>'}
          <span class="row"><label class="ghost">${d.image ? 'Change photo' : 'Add a photo of the dish'}<input id="ed-img" type="file" accept="image/*" hidden></label>${d.image ? '<button type="button" class="ghost" id="ed-noimg">Remove photo</button>' : ''}</span></div>
        <div class="three">${field('ed-serv', 'Serves', d.servings, 'type="number" min="1" max="999" inputmode="numeric"')}${field('ed-prep', 'Prep minutes', d.prep, 'type="number" min="0" inputmode="numeric"')}${field('ed-cook', 'Cook minutes', d.cook, 'type="number" min="0" inputmode="numeric"')}</div>
        <label class="ef"><span>Ingredients <small>one per line, like 2 cups flour</small></span><textarea id="ed-ing" rows="9">${esc(d.ingredients)}</textarea></label>
        <label class="ef"><span>Steps <small>one step per line</small></span><textarea id="ed-steps" rows="9">${esc(d.steps)}</textarea></label>
        <label class="ef"><span>My notes <small>optional</small></span><textarea id="ed-notes" rows="3" placeholder="Less sugar next time">${esc(d.notes)}</textarea></label>
        ${field('ed-url', 'Where it came from <small>optional web address</small>', d.url, 'type="url" inputmode="url" placeholder="https://…"')}
        <details class="ednut" ${d.calories !== '' || d.protein !== '' ? 'open' : ''}><summary>Nutrition per serving <small>optional, from a label or book</small></summary>
          <div class="four">${field('ed-cal', 'Calories', d.calories, 'type="number" min="0" inputmode="decimal"')}${field('ed-pro', 'Protein g', d.protein, 'type="number" min="0" step="any" inputmode="decimal"')}${field('ed-carb', 'Carbs g', d.carbs, 'type="number" min="0" step="any" inputmode="decimal"')}${field('ed-fat', 'Fat g', d.fat, 'type="number" min="0" step="any" inputmode="decimal"')}</div>
          <p class="hint">Leave these empty and Snag estimates them from the ingredients.</p></details>
        ${readText ? `<details class="ednut"><summary>What Snag read from the photo</summary><pre class="readtext">${esc(readText)}</pre></details>` : ''}
        <p class="err" id="ed-err" hidden></p>
        <div class="row"><button class="cta small" type="submit">${r ? 'Save changes' : 'Save recipe'}</button><a class="ghost" href="${r ? '#r=' + encodeURIComponent(r.id) : '#'}">Cancel</a></div>
      </form>` : ''}
    </div>`;
    window.scrollTo(0, 0);
    const keep = () => {
      const v = (i) => { const el = app.querySelector('#' + i); return el ? el.value : undefined; };
      const map = { title: 'ed-title', servings: 'ed-serv', prep: 'ed-prep', cook: 'ed-cook', ingredients: 'ed-ing', steps: 'ed-steps', notes: 'ed-notes', url: 'ed-url', calories: 'ed-cal', protein: 'ed-pro', carbs: 'ed-carb', fat: 'ed-fat' };
      for (const [k, i] of Object.entries(map)) { const x = v(i); if (x !== undefined) d[k] = x; }
    };
    const again = () => { keep(); render(app, ctx); };
    app.querySelectorAll('[data-way]').forEach(b => b.onclick = () => { keep(); way = b.dataset.way; render(app, ctx); });
    // Photo of the dish.
    const im = app.querySelector('#ed-img');
    if (im) im.onchange = async () => { const f = im.files[0]; if (!f) return; try { keep(); d.image = await photoData(f); render(app, ctx); } catch (e) { ctx.toast('That picture could not be opened.'); } };
    const noim = app.querySelector('#ed-noimg'); if (noim) noim.onclick = () => { keep(); d.image = ''; render(app, ctx); };
    // From a photo: read it, then fill the form.
    const of = app.querySelector('#ocr-files');
    if (of) of.onchange = async () => {
      const files = [...of.files].slice(0, 4); if (!files.length) return;
      const st = app.querySelector('#ocr-state'); st.hidden = false;
      const bar = st.querySelector('i'), msg = st.querySelector('span');
      const show = (p, t) => { bar.style.width = Math.round(Math.max(0.03, p) * 100) + '%'; msg.textContent = t + '… ' + Math.round(p * 100) + '%'; };
      show(0.02, 'Getting the reader ready');
      try {
        const text = await readPhotos(files, show);
        const got = window.__snagParseText(text, '', { wraps: true });
        if (!got.ingredients.length && !got.steps.length) {
          msg.textContent = "Snag couldn't make out a recipe in that photo. Try a brighter, straighter photo, or type it in.";
          bar.style.width = '0'; return;
        }
        readText = text.trim();
        draft = { ...blank(), title: got.title, servings: got.servings || '', ingredients: got.ingredients.join('\n'), steps: got.steps.map(s => s.text).join('\n'), method: 'photo' };
        way = 'type'; render(app, ctx);
      } catch (e) {
        msg.textContent = e.old ? 'This device is too old to read photos. Type the recipe in instead.' : (ctx.web ? 'Snag could not read the photo. The first photo needs the internet (Snag downloads its reader once); check you are online and try again.' : 'Snag could not read that photo. Try another photo, or type the recipe in.');
        bar.style.width = '0';
      }
    };
    // Paste text.
    const pg = app.querySelector('#paste-go');
    if (pg) pg.onclick = () => {
      const text = app.querySelector('#paste-text').value;
      const got = window.__snagParseText(text, '');
      if (!got.ingredients.length && !got.steps.length) return ctx.toast('Snag could not find a recipe in that text.');
      draft = { ...blank(), title: got.title, servings: got.servings || '', ingredients: got.ingredients.join('\n'), steps: got.steps.map(s => s.text).join('\n'), method: 'by-hand' };
      way = 'type'; render(app, ctx);
    };
    // From a link (phone app).
    const lg = app.querySelector('#link-go');
    if (lg) lg.onclick = async () => {
      const u = app.querySelector('#link-url').value.trim();
      if (!/^https?:\/\/\S+\.\S+/.test(u)) return ctx.toast('Paste a web address that starts with https://');
      lg.disabled = true; await ctx.snagLink(u); lg.disabled = false;
    };
    // Save.
    const form = app.querySelector('#ed-form');
    if (form) form.onsubmit = async (e) => {
      e.preventDefault(); keep();
      const rec = toRecipe(d);
      const err = app.querySelector('#ed-err');
      if (!rec.ingredients.length && !rec.steps.length) { err.hidden = false; err.textContent = 'Add at least one ingredient or one step.'; return; }
      const savedId = await ctx.saveRecipe(rec, r ? r.id : null);
      draft = null; draftFor = null; readText = ''; way = 'type';
      location.hash = 'r=' + encodeURIComponent(savedId);
    };
  }

  window.SnagEditor = { render, isRoute, toRecipe, fromRecipe, readPhotos };
})();
