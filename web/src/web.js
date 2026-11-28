// Import Recipe App (Snag) — phone/web version: Dropbox sign-in return, new snags from the
// "Snag it" Shortcut (they arrive in the address as #add=…), and the iPhone setup page.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const str = (v, max) => (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, max) : '';
  const httpUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };

  // Only keep the fields a recipe has, as plain text. The address can come from anywhere.
  function cleanRecipe(r) {
    if (!r || typeof r !== 'object') return null;
    const out = {
      title: str(r.title, 200).trim() || 'Untitled recipe',
      description: str(r.description, 600), image: httpUrl(r.image), author: str(r.author, 120),
      yield: str(r.yield, 80), servings: Number(r.servings) > 0 && Number(r.servings) < 1000 ? Number(r.servings) : null,
      prepTime: str(r.prepTime, 40), cookTime: str(r.cookTime, 40), totalTime: str(r.totalTime, 40),
      category: str(r.category, 200), cuisine: str(r.cuisine, 200), keywords: str(r.keywords, 600), diet: str(r.diet, 200),
      ingredients: (Array.isArray(r.ingredients) ? r.ingredients : []).map(x => str(x, 400)).filter(Boolean).slice(0, 120),
      steps: (Array.isArray(r.steps) ? r.steps : []).map(s => s && typeof s === 'object' ? { text: str(s.text, 3000), section: str(s.section, 120) } : { text: str(s, 3000), section: '' }).filter(s => s.text).slice(0, 80),
      url: httpUrl(r.url), site: str(r.site, 120),
      method: ['recipe-data', 'page-text', 'selection'].includes(r.method) ? r.method : 'page-text'
    };
    if (!out.ingredients.length && !out.steps.length) return null;
    const stats = r.stats && typeof r.stats === 'object' ? { skippedWords: Number(r.stats.skippedWords) || 0, ads: Number(r.stats.ads) || 0 } : { skippedWords: 0, ads: 0 };
    return { recipe: out, stats };
  }

  async function boot() {
    const back = await window.SnagSync.finishRedirect();
    if (back.back) return { text: back.error || 'Dropbox connected!', synced: !back.error };
    const h = location.hash;
    if (h.startsWith('#nothing')) {
      history.replaceState(null, '', location.pathname);
      return { nothing: true };
    }
    if (!h.startsWith('#add=')) return null;
    let parsed = null;
    try { const j = JSON.parse(decodeURIComponent(h.slice(5))); parsed = j && j.nothing ? null : cleanRecipe(j); } catch (e) { parsed = null; }
    if (!parsed) { history.replaceState(null, '', location.pathname); return { nothing: true }; }
    const { saved, existed } = await window.SnagStore.saveRecipe(parsed.recipe);
    history.replaceState(null, '', location.pathname + '#r=' + encodeURIComponent(saved.id));
    return { snagged: { title: saved.title, ingredients: saved.ingredients.length, steps: saved.steps.length, existed, ...parsed.stats } };
  }

  // The hand reaches down and lifts the new sticker.
  async function afterRender(msg, toast) {
    if (!msg) return;
    if (msg.text) { toast(msg.text); return; }
    const { dropbox } = await chrome.storage.local.get('dropbox');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div');
    el.className = 'snagged' + (reduce ? ' still' : '');
    if (msg.nothing) {
      el.innerHTML = `<div class="sbox sad" role="status"><span class="big">Nothing to snag</span>
        <span>Snag couldn't find a recipe on that page. Try selecting the ingredients and steps first, then tap Share › Snag it again.</span>
        <button class="db-btn" data-close>OK</button></div>`;
    } else {
      const s = msg.snagged;
      el.innerHTML = `<img class="shand" alt="" src="img/hand.png"><div class="scard">${esc(s.title)}</div>
        <div class="sbox" role="status"><span class="big">${s.existed ? 'Updated!' : 'Snagged!'}</span>
          <span class="schips"><span class="schip">${s.ingredients} ingredients · ${s.steps} steps</span>
          ${s.skippedWords ? `<span class="schip dark">${s.skippedWords.toLocaleString()} words skipped</span>` : ''}
          ${s.ads ? `<span class="schip dark">${s.ads} ads left behind</span>` : ''}</span>
          ${dropbox ? '' : '<span>Connect Dropbox at the bottom of the Sticker Book so it reaches your laptop too.</span>'}
          <button class="db-btn" data-close>Open sticker</button></div>`;
    }
    document.querySelectorAll('.snagged').forEach(x => x.remove());
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('go'));
    const close = () => { el.classList.add('bye'); setTimeout(() => el.remove(), 350); };
    el.querySelector('[data-close]').onclick = close;
    el.querySelector('[data-close]').focus({ preventScroll: true });
    if (!msg.nothing) setTimeout(close, 4200);
  }

  // ---------- #paste: the Shortcut copied the recipe; one tap brings it in ----------
  function renderPaste(app) {
    document.title = 'Add your snag · Import Recipe App';
    app.innerHTML = `<div class="wrapper setup paste">
      <img class="phand" src="img/hand.png" alt="">
      <h1>Your recipe is ready</h1>
      <button class="cta big" id="paste-go">Add it to my Sticker Book</button>
      <p class="hint" id="paste-help">If your iPhone shows a <b>Paste</b> button, tap it.</p>
      <p class="hint">Nothing happened? Press and hold in this box and tap <b>Paste</b>:</p>
      <textarea id="paste-box" rows="2" aria-label="Paste the recipe here" placeholder="Press and hold here, then Paste"></textarea>
      <p><a class="ghost" href="#">Back to Sticker Book</a></p></div>`;
    const help = document.getElementById('paste-help');
    const take = (text) => {
      text = String(text || '').trim(); const raw = text;
      const m = text.match(/Snag recipe ([A-Za-z0-9+/=]+)/);
      if (m) { try { text = decodeURIComponent(escape(atob(m[1]))); } catch (e) { text = ''; } }
      let ok = false;
      try { const j = JSON.parse(text); ok = j && j.snag === 1; } catch (e) {}
      if (ok) { location.hash = 'add=' + encodeURIComponent(text); return; }
      help.innerHTML = text ? "That isn't a Snag recipe. Go back to the recipe page and tap <b>Share › Snag It</b> again. (Your clipboard starts with: <i>" + esc(raw.slice(0, 60)) + "</i>)" : "The clipboard is empty. Go back to the recipe page and tap <b>Share › Snag It</b> again.";
    };
    document.getElementById('paste-go').onclick = async () => {
      try { take(await navigator.clipboard.readText()); }
      catch (e) { help.innerHTML = 'Press and hold in the box below and tap <b>Paste</b>.'; document.getElementById('paste-box').focus(); }
    };
    const box = document.getElementById('paste-box');
    box.addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t) { e.preventDefault(); take(t); } });
    box.addEventListener('input', () => { if (/^\s*(\{|Snag recipe )/.test(box.value)) take(box.value); });
  }

  // ---------- Setup page ----------
  let code = null;
  const APP_URL = location.origin + location.pathname;
  const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

  async function renderSetup(app, toast) {
    document.title = 'Set up Snag it · Import Recipe App';
    window.scrollTo(0, 0);
    app.innerHTML = `<div class="wrapper setup">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Set up Snag it</h1>
      <p class="lead">Do this once on each iPhone or iPad. It takes about 5 minutes.</p>
      ${isPhone ? '' : '<p class="warn">Open this page on your iPhone or iPad to copy the code there.</p>'}
      ${standalone ? '<p class="warn">You opened this from the home screen. Steps 1 and 2 are already done.</p>' : ''}

      <section class="card"><h2><span class="num">1</span> Put Snag on your home screen</h2><ol>
        <li>In Safari, tap the <b>Share</b> button (the square with an arrow pointing up).</li>
        <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
        <li>Leave <b>Open as Web App</b> switched on, then tap <b>Add</b>.</li></ol></section>

      <section class="card"><h2><span class="num">2</span> Allow Shortcuts to read recipe pages</h2><ol>
        <li>Open the <b>Settings</b> app.</li>
        <li>Tap <b>Apps</b>, then <b>Shortcuts</b>, then <b>Advanced</b>.</li>
        <li>Switch on <b>Allow Running Scripts</b>.</li></ol>
        <p class="hint">Skipped this? Snag it will say <i>scripting actions are disabled</i>. Come back and switch it on.</p></section>

      <section class="card"><h2><span class="num">3</span> Copy the Snag it code</h2>
        <button class="cta" id="copy">Copy the code</button>
        <p class="hint" id="copied" hidden>Copied! Now go to step 4.</p>
        <details><summary>Show the code instead</summary><textarea id="code" readonly rows="6" aria-label="Snag it code"></textarea></details></section>

      <section class="card"><h2><span class="num">4</span> Make the Snag it shortcut</h2><ol>
        <li>Open the <b>Shortcuts</b> app and tap <b>+</b> at the top right.</li>
        <li>Tap the name at the top, choose <b>Rename</b>, type <b>Snag it</b>, tap <b>Done</b>.</li>
        <li>Tap <b>Search Actions</b> at the bottom, type <b>Run JavaScript</b>, and tap <b>Run JavaScript on Web Page</b>.</li>
        <li>The action shows up as a box that says <i>Run JavaScript on Web Page</i>. If you don't see any code under it, tap the small arrow <b>›</b> on the right edge of that box (or <b>Show More</b>) to open it.</li>
        <li>You now see sample code that starts with <i>var result = [];</i>. Tap anywhere in that code, then tap it again and choose <b>Select All</b>, then tap <b>Paste</b>. The code from step 3 replaces the sample. Paste it here in the code, <b>not</b> in the Search Actions box. The code's first line must say <i>// Snag it — reads the recipe…</i> and its last line <i>// end of Snag it</i>.</li>
        <li>Tap an empty part of the screen to put the keyboard away. There's no Save button: Shortcuts saves as you go.</li>
        <li>Tap <b>Search Actions</b>, type <b>Copy to Clipboard</b>, and tap it. It says <i>Copy JavaScript Result to clipboard</i>.</li>
        <li>Tap <b>Search Actions</b>, type <b>Open URLs</b>, and tap it. If a blue word is already filled in after <i>Open</i>, tap it and choose <b>Clear Variable</b>. Then tap the empty <i>URL</i> spot and type <b>x-safari-https://michaelgaylan.github.io/snag-recipes/#paste</b> (the <i>x-safari-</i> part makes it open in Safari even if you use another browser) and tap <b>Done</b> on the keyboard.</li>
        <li>You now have three boxes: Run JavaScript on Web Page, Copy to Clipboard, Open.</li>
        <li>Tap the <b>ⓘ</b> button at the bottom, switch on <b>Show in Share Sheet</b>, then tap <b>Done</b>.</li>
        <li>At the top, tap <b>Any</b> next to <i>Receive</i>, tap <b>Clear</b>, switch on only <b>Safari web pages</b>, then tap outside the list.</li>
        <li>Tap <b>Done</b> at the top right.</li></ol></section>

      <section class="card"><h2><span class="num">5</span> Snag your first recipe</h2><ol>
        <li>Open any recipe in <b>Safari</b>.</li>
        <li>Tap <b>Share</b>, scroll down, and tap <b>Snag it</b>.</li>
        <li>The first time, tap <b>Allow</b> (or <b>Always Allow</b>) when it asks to run on the page. Don't use the ▶ button inside Shortcuts: it has no page to read.</li>
        <li>Snag opens. Tap <b>Add it to my Sticker Book</b>, then <b>Paste</b> if your iPhone asks.</li></ol>
        <p class="hint">Snag it opens in Safari. Tap <b>Connect Dropbox</b> there once, and once more in the home-screen Snag, so every snag reaches your laptop and your home screen.</p></section>
      <p><a class="ghost" href="#">Back to Sticker Book</a></p>
    </div>`;
    try { if (!code) code = await (await fetch('snag-it.js', { cache: 'no-cache' })).text(); } catch (e) { code = ''; }
    const ta = document.getElementById('code'); if (!ta) return;
    ta.value = code || 'Could not load the code. Check your connection and reload this page.';
    document.getElementById('copy').onclick = async () => {
      try { await navigator.clipboard.writeText(code); }
      catch (e) { ta.closest('details').open = true; ta.focus(); ta.select(); document.execCommand && document.execCommand('copy'); }
      document.getElementById('copied').hidden = false;
      toast('Code copied');
    };
  }

  window.SnagWeb = { boot, afterRender, renderSetup, renderPaste, cleanRecipe, APP_URL };
})();
