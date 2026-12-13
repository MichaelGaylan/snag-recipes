// Import Recipe App (Snag) — Sticker Book and recipe view.
(() => {
  const VERSION = '0.12.1';
  const BUILD = '2026.12.10-1';
  const WHATS_NEW = 'New in 0.12.1: Snag is getting ready for the Microsoft Edge Add-ons store (one-click install), and Settings › About Snag now links to Snag\'s privacy policy. Still here from 0.12: meal planner, pantry, your own recipes, snag from a photo or video, nutrition, ratings and notes, print cards and a family grocery list.';
  const WEB = window.SnagWeb || null; // set on the phone/web version
  const HERE = WEB ? 'this device' : 'this computer';
  const SHINY_AT = 5;
  const SUPER_AT = 10; // cooked 10 times: a gold sticker with extra sparkle
  const U = window.SnagUnits;
  const app = document.getElementById('app');
  const dialog = document.getElementById('dialog');
  // The recipe opens in a popup over the Sticker Book, as wide as the screen.
  const pop = document.createElement('div');
  pop.id = 'pop'; pop.className = 'pop'; pop.hidden = true;
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = '<div class="popcard" id="popcard"></div>';
  document.body.appendChild(pop);
  const card = pop.querySelector('#popcard');
  pop.addEventListener('click', (e) => { if (e.target === pop) closePop(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const z = document.querySelector('.zoom');
    if (z) return z.click();
    if (!pop.hidden && dialog.hidden) closePop();
  });
  // Tap the round food photo: it grows to the full width of the screen. Tap again and it goes away.
  function zoomPhoto(img) {
    const z = document.createElement('div');
    z.className = 'zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'Photo, tap to close');
    z.innerHTML = `<img alt="" src="${esc(imgUrl(img.currentSrc || img.src))}" referrerpolicy="no-referrer">`;
    document.body.appendChild(z);
    requestAnimationFrame(() => z.classList.add('in'));
    z.onclick = () => { z.classList.remove('in'); setTimeout(() => z.remove(), 250); };
  }
  function closePop() { if (route()) location.hash = ''; }

  let recipes = [];
  let dropbox = null, syncState = null, syncing = false, selfWrite = 0, lastRecipe = null, syncTimer;
  let query = '';
  let sort = 'new';
  const T = window.SnagTags;
  const MY = 'My tags';
  let active = [];            // tags the Sticker Book is filtered by
  let openGroup = 'Cuisine';  // which group's tag tabs show
  let dropIn = false;         // play the slide-down once, right after a tag tab is picked
  let customTags = [];
  // Collections (RCP-006): your own sets of recipes, like "Holiday baking", kept on each recipe so they sync.
  const COL = 'Collections';
  let colNames = [];
  let activeCol = null;
  const collections = () => [...new Set([...colNames, ...recipes.flatMap(r => r.collections || [])])].sort((a, b) => a.localeCompare(b));
  const inCol = (r, c) => (r.collections || []).includes(c);
  const openDetails = new Set();
  // Built-in groups plus the cook's own tags (anything on a recipe that isn't built in).
  function myTags() {
    const set = new Set(customTags);
    recipes.forEach(r => (r.tags || []).forEach(t => { if (!T.BUILT_IN.has(t)) set.add(t); }));
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  const groups = () => [...T.GROUPS, [MY, myTags()]];
  const countOf = (t) => recipes.filter(r => (r.tags || []).includes(t)).length;
  const view = { factor: {}, mode: localStorage.getItem('snag-mode') || 'as' };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Photos can be web addresses or, for recipes typed in by hand, a small picture kept in the recipe.
  const imgUrl = (u) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) ? u : safeUrl(u));
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };

  let shopIds = new Set(); // recipes on the grocery list, for the button in the recipe view
  async function load() {
    try { const g = await chrome.storage.local.get('grocery'); shopIds = new Set(((g.grocery || {}).picks || []).map(p => p.id)); } catch (e) {}
    const data = await chrome.storage.local.get(['recipes', 'dropbox', 'syncState', 'customTags', 'collections']);
    recipes = data.recipes || [];
    customTags = data.customTags || [];
    colNames = data.collections || [];
    // One-time: fill in groups for recipes snagged before the groups existed.
    let changed = false;
    for (const r of recipes) {
      if ((r.autoTagged || 0) < 3) { r.tags = T.guess(r); r.autoTagged = 3; r.updatedAt = new Date().toISOString(); changed = true; }
    }
    if (changed) { selfWrite++; await chrome.storage.local.set({ recipes }); }
    dropbox = data.dropbox || null;
    syncState = data.syncState || null;
  }
  // Save after a change. Pass the recipe that changed so other devices know it's newer.
  async function save(changed) {
    if (changed) changed.updatedAt = new Date().toISOString();
    selfWrite++;
    await chrome.storage.local.set({ recipes });
    scheduleSync();
  }
  const cur = (id) => recipes.find(x => x.id === id);

  function scheduleSync(delay = 2500) {
    if (!dropbox) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(runSync, delay);
  }
  async function runSync() {
    if (!dropbox || syncing) return;
    syncing = true; if (onLibrary()) renderLibrary();
    await window.SnagSync.sync();
    syncing = false; if (onLibrary()) renderLibrary();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.customTags) customTags = changes.customTags.newValue || [];
    if (changes.collections) colNames = changes.collections.newValue || [];
    if (changes.grocery) shopIds = new Set(((changes.grocery.newValue || {}).picks || []).map(p => p.id));
    if (changes.dropbox) dropbox = changes.dropbox.newValue || null;
    if (changes.syncState) syncState = changes.syncState.newValue || null;
    if (changes.coffeeSnagAt && COFFEE) COFFEE.checkSnag();
    // A family member changed the grocery list, plan or pantry (through Dropbox): show it.
    for (const [k, P] of [['grocery', SHOP], ['plan', PLAN], ['pantry', PANTRY]]) {
      if (!changes[k] || P.isMine(changes[k].newValue)) continue;
      const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox';
      if (!typing && (P.isRoute(location.hash) || (k === 'pantry' && SHOP.isRoute(location.hash)))) render();
    }
    if (changes.recipes) {
      recipes = changes.recipes.newValue || [];
      if (selfWrite > 0) { selfWrite--; if (onLibrary()) renderLibrary(); return; }
      render();
      return;
    }
    if ((changes.dropbox || changes.syncState) && onLibrary()) renderLibrary();
  });
  // A new snag can arrive while the phone app is already open.
  window.addEventListener('hashchange', () => (WEB && /^#(add=|nothing)/.test(location.hash) ? start() : render()));

  const HELP = window.SnagSupport;
  const SETTINGS = window.SnagSettings;
  const COFFEE = window.SnagCoffee;
  const COOK = window.SnagCook, SHOP = window.SnagGrocery, SHARE = window.SnagShare, SOUND = window.SnagSound;
  const EDIT = window.SnagEditor, PLAN = window.SnagPlanner, PANTRY = window.SnagPantry;
  const PAGES = [EDIT, PLAN, PANTRY];
  const onLibrary = () => !route() && !/^#(setup|paste)$/.test(location.hash) && !HELP.isRoute(location.hash) && !SETTINGS.isRoute(location.hash) && !SHOP.isRoute(location.hash) && !SHARE.isRoute(location.hash) && !PAGES.some(P => P.isRoute(location.hash));
  function route() {
    const m = location.hash.match(/^#r=(.+)$/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // ---------- Sticker art ----------
  function iconFor(title) {
    const t = (title || '').toLowerCase();
    if (/soup|ramen|noodle|curry|stew|chili|salad|bowl|pho|risotto|pasta|spaghetti|udon|congee|oat/.test(t))
      return '<svg viewBox="0 0 86 86" aria-hidden="true"><path d="M14 40h58c0 17-13 28-29 28S14 57 14 40z" fill="#fff"/><path d="M26 33c4-9 9-9 13 0M45 31c4-9 9-9 13 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/></svg>';
    if (/pie|pizza|cake|taco|tart|quiche|cheesecake|slice|wedge|nacho/.test(t))
      return '<svg viewBox="0 0 86 86" aria-hidden="true"><path d="M43 12 L70 66 H16 Z" fill="#fff"/><circle cx="39" cy="46" r="5" fill="rgba(0,0,0,.18)"/><circle cx="50" cy="56" r="5" fill="rgba(0,0,0,.18)"/></svg>';
    return '<svg viewBox="0 0 86 86" aria-hidden="true"><rect x="16" y="24" width="54" height="14" rx="7" fill="#fff"/><rect x="19" y="42" width="48" height="11" rx="5.5" fill="#fff"/><rect x="16" y="57" width="54" height="12" rx="6" fill="#fff"/></svg>';
  }
  const STAR = '<svg width="30" height="30" viewBox="0 0 30 30" aria-label="Shiny"><path d="M15 1 L18 12 L29 15 L18 18 L15 29 L12 18 L1 15 L12 12 Z" fill="#2b59ff" stroke="#fff" stroke-width="2"/></svg>';

  function disc(r, extraClass, rot) {
    const img = imgUrl(r.image);
    const shiny = (r.cooked || 0) >= SHINY_AT, superShiny = (r.cooked || 0) >= SUPER_AT;
    const isNew = !r.cooked && Date.now() - new Date(r.addedAt).getTime() < 3 * 864e5;
    return `<span class="disc ${shiny ? 'shiny' : ''} ${superShiny ? 'super' : ''} ${extraClass || ''}" style="background:${esc(r.color || '#ff3d8b')}${rot != null ? `;transform:rotate(${rot}deg)` : ''}">
      ${img ? `<img class="photo" alt="" src="${esc(img)}" referrerpolicy="no-referrer" data-fallback="1">` : iconFor(r.title)}
      ${isNew ? '<span class="badge new">NEW</span>' : ''}
      ${shiny ? `<span class="badge star">${STAR}</span>` : ''}
      ${shiny ? `<span class="sparkles" aria-hidden="true">${'<i></i>'.repeat(superShiny ? 7 : 4)}</span>` : ''}
    </span>`;
  }

  function wireImageFallbacks(scope) {
    scope.querySelectorAll('img[data-fallback]').forEach(img => {
      img.addEventListener('error', () => {
        const d = img.closest('.disc');
        const id = d && d.closest('[data-id]') ? d.closest('[data-id]').dataset.id : route();
        const r = recipes.find(x => x.id === id);
        img.outerHTML = iconFor(r ? r.title : '');
      }, { once: true });
    });
  }

  function totalMinutes(r) {
    return U.duration(r.totalTime) || (U.duration(r.prepTime) + U.duration(r.cookTime));
  }

  // ---------- Library ----------
  function renderLibrary() {
    document.title = 'Sticker Book · Import Recipe App';
    document.body.style.background = '';
    const q = query.trim().toLowerCase();
    let list = recipes.filter(r => !q || [r.title, r.site, ...(r.ingredients || [])].join(' ').toLowerCase().includes(q));
    if (sort === 'az') list = list.slice().sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'cooked') list = list.slice().sort((a, b) => (b.cooked || 0) - (a.cooked || 0));
    if (sort === 'shiny') list = list.filter(r => (r.cooked || 0) >= SHINY_AT);
    if (sort === 'rated') list = list.filter(r => r.rating).sort((a, b) => b.rating - a.rating || (b.cooked || 0) - (a.cooked || 0));
    if (!q) for (const t of active) list = list.filter(r => (r.tags || []).includes(t)); // search looks through every dish
    if (!q && activeCol) list = list.filter(r => inCol(r, activeCol));
    const shinyCount = recipes.filter(r => (r.cooked || 0) >= SHINY_AT).length;
    const weekCount = recipes.filter(r => Date.now() - new Date(r.addedAt).getTime() < 7 * 864e5).length;

    app.innerHTML = `<div class="wrapper">
      <div class="top">
        <div><h1>Sticker Book</h1>
          <div class="count">${recipes.length} snagged · ${shinyCount} shiny · ${weekCount} new this week</div></div>
        <label class="search"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" stroke="#1d1736" stroke-width="2.5" fill="none"/><path d="M13 13l5 5" stroke="#1d1736" stroke-width="2.5" stroke-linecap="round"/></svg>
          <input id="q" type="search" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" value="${esc(query)}"></label>
        <span class="topbtns"><a class="gear cart" href="#groceries" aria-label="Grocery list" title="Grocery list"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 4h2.2l2.3 10.2A2 2 0 0 0 9.5 16H18a2 2 0 0 0 2-1.6l1.4-6.4H7.1L6.6 5.6A2 2 0 0 0 4.6 4H3zm6.5 13.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5zm8 0a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5z"/></svg><span>Grocery list</span></a>
        <a class="gear" href="#settings" aria-label="Settings" title="Settings"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.2 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg><span>Settings</span></a></span>
      </div>
      <div data-help-alert hidden></div>
      <nav class="tools" aria-label="More">
        <a class="tool add" href="#new"><span aria-hidden="true">＋</span>Add a recipe</a>
        <a class="tool" href="#plan"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zm-2 7v11h14V9zm2 2h4v4H7z"/></svg>Meal plan</a>
        <a class="tool" href="#pantry"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h10v3H7zM6 6h12l1 3v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9zm3 6v5h6v-5z"/></svg>Pantry · What can I make?</a>
      </nav>
      <div class="chips" role="group" aria-label="Sort">
        ${[['new', 'Newest'], ['az', 'A to Z'], ['cooked', 'Most cooked'], ['rated', 'Top rated'], ['shiny', 'Shiny']].map(([k, l]) => `<button class="chip" data-sort="${k}" aria-pressed="${sort === k}">${l}</button>`).join('')}
      </div>
      ${filterPanel()}
      ${bookHtml(list, q)}
      ${syncBox()}
      <div class="foot">
        <span>Version ${VERSION} · build ${BUILD} · What's new: ${esc(WHATS_NEW)}<br><span class="legal">Software © 2026 Gaelstone. All rights reserved.</span></span>
        <span class="btns"><a class="ghost" href="#settings">Settings</a><button class="ghost" id="report">Report a problem</button><button class="ghost" id="mytickets">My tickets <span class="tk-badge" hidden></span></button>${WEB ? '<a class="ghost" href="#setup">Set up Snag on your phone</a>' : ''}<button class="ghost" id="export">Back up recipes</button><label class="ghost" style="cursor:pointer">Restore backup<input id="import" type="file" accept="application/json,.json" hidden></label></span>
      </div>
    </div>`;

    HELP.paint();
    document.getElementById('mytickets').onclick = () => { location.hash = 'tickets'; };
    document.getElementById('report').onclick = () => HELP.open({ screen: 'Sticker Book' + (active.length ? ' · ' + active[0] : '') });
    const qi = document.getElementById('q');
    qi.addEventListener('input', () => { query = qi.value; const pos = qi.selectionStart; renderLibrary(); const n = document.getElementById('q'); n.focus(); n.setSelectionRange(pos, pos); });
    app.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { sort = b.dataset.sort; renderLibrary(); });
    app.querySelectorAll('[data-group]').forEach(b => b.onclick = () => {
      openGroup = b.dataset.group;
      active = []; activeCol = null;
      renderLibrary();
    });
    app.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { const t = b.dataset.tag; active = active[0] === t ? [] : [t]; activeCol = null; dropIn = !!active.length; renderLibrary(); });
    app.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { const c = b.dataset.col; activeCol = activeCol === c ? null : c; active = []; dropIn = !!activeCol; renderLibrary(); });
    app.querySelectorAll('[data-delcol]').forEach(b => b.onclick = () => deleteCollection(b.dataset.delcol));
    const nc = document.getElementById('newcol-form'); if (nc) nc.onsubmit = (e) => { e.preventDefault(); addCollection(document.getElementById('newcol').value); };
    const cs = document.getElementById('col-share'); if (cs) cs.onclick = async () => { const list = recipes.filter(r => inCol(r, activeCol)); if (!list.length) return toast('Add some recipes to it first.'); SHARE.send(await SHARE.link(list, activeCol), activeCol, toast, 'collection'); };
    const cg = document.getElementById('col-shop'); if (cg) cg.onclick = async () => { const ids = recipes.filter(r => inCol(r, activeCol)).map(r => r.id); if (!ids.length) return toast('Add some recipes to it first.'); await SHOP.add(ids, factorOf); location.hash = 'groceries'; };
    app.querySelectorAll('[data-untag]').forEach(b => b.onclick = () => { active = active.filter(x => x !== b.dataset.untag); renderLibrary(); });
    const clr = document.getElementById('clear-filters'); if (clr) clr.onclick = () => { active = []; renderLibrary(); };
    app.querySelectorAll('[data-deltag]').forEach(b => b.onclick = () => deleteTag(b.dataset.deltag));
    const nt = document.getElementById('newtag-form'); if (nt) nt.onsubmit = (e) => { e.preventDefault(); addCustomTag(document.getElementById('newtag').value); };
    app.querySelectorAll('.sticker').forEach(b => b.onclick = () => { location.hash = 'r=' + encodeURIComponent(b.dataset.id); });
    dropIn = false;
    document.getElementById('export').onclick = exportBackup;
    const c = document.getElementById('db-connect'); if (c) c.onclick = connectDropbox;
    const sn = document.getElementById('db-sync'); if (sn) sn.onclick = () => runSync();
    const dc = document.getElementById('db-off'); if (dc) dc.onclick = () => confirmBox('Disconnect Dropbox?', `Your recipes stay on ${HERE} and in Dropbox. They just stop syncing until you connect again.`, 'Disconnect', async () => { await window.SnagSync.disconnect(); });
    document.getElementById('import').onchange = importBackup;
    wireImageFallbacks(app);
  }

  function stickerHtml(r, i) {
    const mins = totalMinutes(r);
    return `<button class="sticker" data-id="${esc(r.id)}" style="--i:${Math.min(i, 24)}">
      ${disc(r, '', (hash(r.id) % 15) - 7)}
      <span class="name">${esc(r.title)}</span>
      <span class="meta">${r.rating ? `<span class="mstars" aria-label="${r.rating} stars">${'★'.repeat(r.rating)}</span> ` : ''}${esc([mins ? U.fmtMinutes(mins) : '', r.cooked ? `cooked ${r.cooked}×` : ''].filter(Boolean).join(' · ') || r.site || '')}</span>
    </button>`;
  }

  // No "All" view: dishes show only for the tag tab that's picked, sliding down from under the tabs.
  function bookHtml(list, q) {
    const cls = 'book' + (dropIn ? ' drop' : '');
    if (!recipes.length) return `<section class="book" aria-label="Your recipes"><div class="row">${emptyState('')}</div></section>`;
    if (q) return `<div class="drawer"><section class="${cls}" aria-label="Search results"><div class="row">${list.length ? list.map(stickerHtml).join('') : emptyState(q)}</div></section></div>`;
    if (!active.length && !activeCol) return '';
    return `<div class="drawer"><section class="${cls}" aria-label="${esc(activeCol || active[0])}">
      <div class="row">${list.length ? list.map(stickerHtml).join('') : emptyState('')}</div></section></div>`;
  }

  function ago(iso) {
    const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' hr ago';
    return new Date(iso).toLocaleDateString();
  }

  function syncBox() {
    const dbIcon = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M7 3 L13 7 L7 11 L1 7 Z M19 3 L25 7 L19 11 L13 7 Z M7 11 L13 15 L7 19 L1 15 Z M19 11 L25 15 L19 19 L13 15 Z M7 20.5 L13 16.5 L19 20.5 L13 24.5 Z" fill="#2b59ff"/></svg>';
    if (!dropbox) {
      return `<div class="sync">${dbIcon}<span><b>Keep your recipes in Dropbox</b><br>Back them up and see the same Sticker Book on your computer, iPhone and iPad.</span>
        <button class="db-btn" id="db-connect">Connect Dropbox</button></div>`;
    }
    const st = syncing ? 'Syncing…' : syncState && syncState.error ? syncState.error : syncState && syncState.at ? `Synced ${ago(syncState.at)}` : 'Connected';
    return `<div class="sync ${syncState && syncState.error && !syncing ? 'err' : ''}">${dbIcon}<span><b>Dropbox${dropbox.account ? ' · ' + esc(dropbox.account) : ''}</b><br>${esc(st)}</span>
      <span class="btns"><button class="db-btn" id="db-sync" ${syncing ? 'disabled' : ''}>Sync now</button><button class="ghost" id="db-off">Disconnect</button></span></div>`;
  }

  async function connectDropbox() {
    try {
      syncing = true; renderLibrary();
      const r = await window.SnagSync.connect();
      syncing = false;
      await load(); renderLibrary();
      toast(r && r.error ? r.error : 'Dropbox connected!');
    } catch (e) {
      syncing = false; renderLibrary();
      toast(/did not approve|cancel|closed/i.test(e.message || '') ? 'Dropbox sign-in was cancelled.' : (e.message || 'Could not connect to Dropbox.'));
    }
  }

  function filterPanel() {
    const [, tags] = groups().find(([g]) => g === openGroup) || [null, null];
    const isMy = openGroup === MY;
    const tabs = `<div class="tabs" role="tablist" aria-label="Sort by">
        ${[...groups().map(([g]) => g), COL].map(g => `<button role="tab" class="tab ${g === COL ? 'coltab' : ''}" data-group="${esc(g)}" aria-selected="${g === openGroup}">${esc(g)}</button>`).join('')}
      </div>`;
    if (openGroup === COL) {
      const cols = collections();
      const n = (c) => recipes.filter(r => inCol(r, c)).length;
      return `<div class="filters">
      ${tabs}
      <div class="chips" role="group" aria-label="Collections">
        ${cols.map(c => `<span class="tagwrap"><button class="chip tag col" data-col="${esc(c)}" aria-pressed="${activeCol === c}">${esc(c)} <span class="n">${n(c)}</span></button><button class="x" data-delcol="${esc(c)}" aria-label="Delete collection ${esc(c)}">×</button></span>`).join('')}
        <form id="newcol-form" class="newtag"><label class="sr" for="newcol">New collection</label><input id="newcol" maxlength="40" placeholder="New, like Holiday baking"><button class="db-btn" type="submit">Add</button></form>
      </div>
      ${activeCol ? `<div class="colbar"><span><b>${esc(activeCol)}</b> · ${n(activeCol)} recipe${n(activeCol) === 1 ? '' : 's'}</span>
        <span class="btns"><button class="db-btn" id="col-shop">Grocery list</button><button class="db-btn pinkbtn" id="col-share">Share collection</button></span></div>`
        : `<p class="hint pickhint">${cols.length ? 'Tap a collection and its dishes slide down.' : 'Collections are your own sets of recipes, like Holiday baking. Make one here, then add recipes to it from each recipe.'}</p>`}
    </div>`;
    }
    if (!tags) return `<div class="filters closed">${tabs}</div>`;
    return `<div class="filters">
      ${tabs}
      <div class="chips" role="group" aria-label="${esc(openGroup)}">
        ${tags.map(t => `<span class="tagwrap"><button class="chip tag" data-tag="${esc(t)}" aria-pressed="${active.includes(t)}">${esc(t)} <span class="n">${countOf(t)}</span></button>${isMy ? `<button class="x" data-deltag="${esc(t)}" aria-label="Delete tag ${esc(t)}">×</button>` : ''}</span>`).join('')}
        ${isMy ? `<form id="newtag-form" class="newtag"><label class="sr" for="newtag">New tag</label><input id="newtag" maxlength="30" placeholder="Make your own tag"><button class="db-btn" type="submit">Add</button></form>` : ''}
        ${isMy && !tags.length ? '<span class="hint">Your own groups show up here.</span>' : ''}
      </div>
      ${tags.length && !active.length && !query.trim() ? '<p class="hint pickhint">Tap one and its dishes slide down. Tap it again to put them away.</p>' : ''}
    </div>`;
  }

  async function addCustomTag(raw, recipeId) {
    const t = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!t) return;
    const builtIn = [...T.BUILT_IN].find(x => x.toLowerCase() === t.toLowerCase());
    const existing = myTags().find(x => x.toLowerCase() === t.toLowerCase());
    const name = builtIn || existing || t;
    if (!builtIn && !existing) { customTags = [...customTags, name]; await chrome.storage.local.set({ customTags }); }
    if (recipeId) {
      const c = cur(recipeId);
      if (c && !(c.tags || []).includes(name)) { c.tags = [...(c.tags || []), name]; await save(c); }
      renderRecipe(recipeId);
    } else { openGroup = builtIn ? (T.GROUPS.find(([, ts]) => ts.includes(builtIn)) || [MY])[0] : MY; renderLibrary(); }
    toast(builtIn ? `“${builtIn}” is already a group` : `Added “${name}”`);
  }

  async function addCollection(raw, recipeId) {
    const c = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!c) return;
    const name = collections().find(x => x.toLowerCase() === c.toLowerCase()) || c;
    if (!colNames.includes(name)) { colNames = [...colNames, name]; await chrome.storage.local.set({ collections: colNames }); }
    if (recipeId) {
      const r = cur(recipeId);
      if (r && !inCol(r, name)) { r.collections = [...(r.collections || []), name]; await save(r); }
      renderRecipe(recipeId);
    } else { openGroup = COL; activeCol = name; renderLibrary(); }
    toast(`Collection “${name}” ready`);
  }
  function deleteCollection(c) {
    const n = recipes.filter(r => inCol(r, c)).length;
    confirmBox(`Delete the collection “${c}”?`, n ? `It comes off ${n} recipe${n === 1 ? '' : 's'}. The recipes stay in your Sticker Book.` : 'It has no recipes in it.', 'Delete collection', async () => {
      colNames = colNames.filter(x => x !== c);
      if (activeCol === c) activeCol = null;
      const now = new Date().toISOString();
      recipes.forEach(r => { if (inCol(r, c)) { r.collections = r.collections.filter(x => x !== c); r.updatedAt = now; } });
      await chrome.storage.local.set({ collections: colNames });
      await save();
      renderLibrary();
    });
  }
  const factorOf = (id) => view.factor[id] || 1;

  function deleteTag(t) {
    const n = countOf(t);
    confirmBox(`Delete the tag “${t}”?`, n ? `It comes off ${n} recipe${n === 1 ? '' : 's'}. The recipes stay.` : 'No recipes use it.', 'Delete tag', async () => {
      customTags = customTags.filter(x => x !== t);
      active = active.filter(x => x !== t);
      const now = new Date().toISOString();
      recipes.forEach(r => { if ((r.tags || []).includes(t)) { r.tags = r.tags.filter(x => x !== t); r.updatedAt = now; } });
      await chrome.storage.local.set({ customTags });
      await save();
      renderLibrary();
    });
  }

  function emptyState(q) {
    if (q) return `<div class="empty"><div><h2>No match for “${esc(q)}”</h2><p>Try an ingredient, like “lemon”.</p></div></div>`;
    if (active.length) return `<div class="empty"><div><h2>Nothing in ${esc(active.join(' + '))} yet</h2><p>Open a recipe and tap a group under “Sort into” to file it here.</p></div></div>`;
    return `<div class="empty"><img src="img/hand.png" alt=""><div><h2>Nothing snagged yet</h2>
      <p>${WEB ? 'Open a recipe in Safari, tap the <b>Share</b> button, then tap <b>Snag it</b>. The hand grabs the recipe and it lands here as a sticker.' : 'Open any recipe page, right-click, then choose <b>Add to › Import Recipe App · Snag it!</b> The hand grabs the recipe and it lands here as a sticker.'}</p></div></div>`;
  }

  function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

  // ---------- Recipe ----------
  function renderRecipe(id) {
    const app = card;
    const r = recipes.find(x => x.id === id);
    if (!r) { location.hash = ''; return; }
    document.title = r.title + ' · Import Recipe App';
    const base = r.servings || U.servingsOf(r.yield);
    const factor = view.factor[id] || 1;
    const servings = base ? Math.round(base * factor * 100) / 100 : null;
    const mins = totalMinutes(r);
    const checked = new Set(r.checked || []);
    const doneSteps = new Set(r.doneSteps || []);
    const cooked = r.cooked || 0;
    const toShiny = Math.max(0, SHINY_AT - cooked);
    const src = safeUrl(r.url);

    let lastSection = '';
    const stepHtml = (r.steps || []).map((s, i) => {
      const head = s.section && s.section !== lastSection ? `<li class="section">${esc(s.section)}</li>` : '';
      lastSection = s.section || lastSection;
      return `${head}<li><button class="step ${doneSteps.has(i) ? 'done' : ''}" data-step="${i}" aria-pressed="${doneSteps.has(i)}"><span class="n">${i + 1}</span><span>${esc(s.text)}</span></button></li>`;
    }).join('');

    const ingHtml = (r.ingredients || []).map((line, i) => {
      const out = U.render(line, factor, view.mode);
      const on = checked.has(i);
      return `<li><label><input type="checkbox" data-ing="${i}" ${on ? 'checked' : ''}><span class="${on ? 'done' : ''}">${out.amount ? `<span class="amt">${esc(out.amount)}</span> ` : ''}${esc(out.text)}</span></label></li>`;
    }).join('');

    const scroll = lastRecipe === id ? card.scrollTop : 0;
    const onList = shopIds.has(id);
    card.innerHTML = `<header class="rhead"><div class="wrapper">
        <div class="bar">
          <button class="round" id="back" aria-label="Close recipe"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4 L14 14 M14 4 L4 14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg></button>
          ${src ? `<a class="source" href="${esc(src)}" target="_blank" rel="noopener">from ${esc(r.site || new URL(src).hostname)}</a>` : ''}
        </div>
        <div class="hero" data-id="${esc(r.id)}">${disc(r)}
          <div><h1>${esc(r.title)}</h1>
            <div class="facts">
              ${mins ? `<span class="fact">${U.fmtMinutes(mins)}</span>` : ''}
              ${r.yield ? `<span class="fact">${esc(r.yield)}</span>` : ''}
              ${r.cuisine ? `<span class="fact">${esc(r.cuisine)}</span>` : ''}
              <span class="fact">${r.ingredients.length} ingredients · ${r.steps.length} steps</span>
            </div></div></div>
        <div class="rate" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button class="star ${(r.rating || 0) >= n ? 'on' : ''}" data-rate="${n}" aria-label="${n} star${n === 1 ? '' : 's'}" aria-pressed="${(r.rating || 0) === n}">★</button>`).join('')}<span class="ratehint">${r.rating ? 'Your rating' : 'Tap to rate'}</span></div>
        <div class="progress"><span>${cooked >= SHINY_AT ? `Shiny! Cooked ${cooked} times` : `Cooked ${cooked} time${cooked === 1 ? '' : 's'} · ${toShiny} more to go shiny`}</span>
          <span class="track"><i style="width:${Math.min(100, cooked / SHINY_AT * 100)}%"></i></span></div>
      </div></header>
      <section class="rbody"><div class="wrapper">
        <div class="controls">
          <div class="stepper" role="group" aria-label="Servings">
            <button id="less" aria-label="Fewer servings">−</button>
            <span>${servings ? `Serves ${U.nice(servings)}` : `${U.nice(factor)}× recipe`}</span>
            <button id="more" aria-label="More servings">+</button>
          </div>
          <div class="seg" role="group" aria-label="Units">
            <button data-mode="as" aria-pressed="${view.mode === 'as'}">Cups</button>
            <button data-mode="grams" aria-pressed="${view.mode === 'grams'}">Grams</button>
          </div>
          ${factor !== 1 ? '<button class="ghost" id="reset">Original amount</button>' : ''}
        </div>
        <div class="cols">
          <div><h2>Ingredients</h2><ul class="ings">${ingHtml || '<li>No ingredients found on the page.</li>'}</ul></div>
          <div><h2>Steps</h2><ol class="steps">${stepHtml || '<li>No steps found on the page.</li>'}</ol></div>
        </div>
        <div class="notesbox"><label for="r-notes"><h2>My notes</h2></label>
          <textarea id="r-notes" rows="3" placeholder="Your own notes: swaps, oven quirks, what the family said" maxlength="4000">${esc(r.notes || '')}</textarea>
          <span class="hint" id="notes-st" aria-live="polite"></span></div>
        ${window.SnagNutrition ? window.SnagNutrition.html(r, esc) : ''}
        <div class="sortinto">
          <div class="sorthead"><span class="glabel">Sort into</span>
            ${(r.tags || []).length ? (r.tags || []).map(t => `<span class="pill">${esc(t)}</span>`).join('') : '<span class="hint">Tap a group below to file this recipe.</span>'}</div>
          ${groups().map(([g, tags]) => {
            const picked = tags.filter(t => (r.tags || []).includes(t));
            return `<details data-details="${esc(g)}" ${openDetails.has(g) ? 'open' : ''}><summary><b>${esc(g)}</b>${picked.length ? ' · ' + esc(picked.join(', ')) : ''}</summary>
              <div class="chips">${tags.map(t => `<button class="chip tag" data-settag="${esc(t)}" aria-pressed="${(r.tags || []).includes(t)}">${esc(t)}</button>`).join('')}
              ${g === MY ? `<form class="newtag" id="rtag-form"><label class="sr" for="rtag">New tag</label><input id="rtag" maxlength="30" placeholder="Make your own"><button class="db-btn" type="submit">Add</button></form>` : ''}</div></details>`;
          }).join('')}
        </div>
        <div class="sortinto colsin">
          <div class="sorthead"><span class="glabel">Collections</span>
            ${collections().map(c => `<button class="chip tag col" data-setcol="${esc(c)}" aria-pressed="${inCol(r, c)}">${esc(c)}</button>`).join('')}
            <form class="newtag" id="rcol-form"><label class="sr" for="rcol">New collection</label><input id="rcol" maxlength="40" placeholder="${collections().length ? 'New collection' : 'Start one, like Holiday baking'}"><button class="db-btn" type="submit">Add</button></form></div>
        </div>
        <div class="actions">
          <button class="cta cookbtn" id="cookmode" ${r.steps.length ? '' : 'disabled'}>Cook mode</button>
          <button class="cta" id="cooked">I cooked it!</button>
          <button class="ghost" id="shop">${onList ? '✓ On the grocery list' : 'Add to grocery list'}</button>
          <button class="ghost" id="plan">Plan it</button>
          <button class="ghost" id="share">Share recipe</button>
          <button class="ghost" id="print">Print</button>
          <button class="ghost" id="edit">Edit recipe</button>
          <button class="ghost" id="clear">Clear ticks</button>
          <button class="ghost" id="del">Delete sticker</button>
        </div>
        <p class="note"><button class="linkbtn" id="problem">Problem with this recipe?</button></p>
        <p class="note">${r.method === 'video' ? `Snagged from the ${esc(r.video || 'video')} description${r.spoken ? '; the steps come from what was said in the video, so check them' : ''}.` : r.method === 'photo' ? 'Read from a photo. Check the words; tap Edit recipe to fix any.' : r.method === 'by-hand' ? 'Typed in by hand.' : r.method === 'page-text' ? 'This page had no recipe data, so Snag read the page text. Check the list looks right.' : r.method === 'selection' ? 'Snagged from the text you selected.' : 'Snagged from the recipe data on the page.'} Grams are converted from cups using typical weights.</p>
      </div></section>`;

    document.getElementById('back').onclick = closePop;
    pop.setAttribute('aria-label', r.title);
    const step = (dir) => {
      const steps = base ? null : [0.25, 0.5, 1, 1.5, 2, 3, 4];
      let f = factor;
      if (base) { const next = Math.max(1, Math.round(base * f) + dir); f = next / base; }
      else { const i = steps.indexOf(f); f = steps[Math.min(steps.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))]; }
      view.factor[id] = f; renderRecipe(id);
    };
    document.getElementById('less').onclick = () => step(-1);
    document.getElementById('more').onclick = () => step(1);
    const reset = document.getElementById('reset');
    if (reset) reset.onclick = () => { view.factor[id] = 1; renderRecipe(id); };
    app.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { view.mode = b.dataset.mode; localStorage.setItem('snag-mode', view.mode); renderRecipe(id); });
    app.querySelectorAll('[data-ing]').forEach(cb => cb.onchange = () => {
      const c = cur(id); if (!c) return;
      const i = +cb.dataset.ing; const s = new Set(c.checked || []);
      cb.checked ? s.add(i) : s.delete(i);
      c.checked = [...s]; cb.nextElementSibling.classList.toggle('done', cb.checked); save(c);
    });
    app.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
      const c = cur(id); if (!c) return;
      const i = +b.dataset.step; const s = new Set(c.doneSteps || []);
      s.has(i) ? s.delete(i) : s.add(i);
      c.doneSteps = [...s]; b.classList.toggle('done', s.has(i)); b.setAttribute('aria-pressed', s.has(i)); save(c);
    });
    app.querySelectorAll('[data-settag]').forEach(b => b.onclick = () => {
      const c = cur(id); if (!c) return;
      const t = b.dataset.settag; const s = new Set(c.tags || []);
      s.has(t) ? s.delete(t) : s.add(t);
      const order = groups().flatMap(([, ts]) => ts);
      c.tags = order.filter(x => s.has(x));
      b.setAttribute('aria-pressed', s.has(t)); save(c);
      renderRecipe(id);
    });
    app.querySelectorAll('[data-details]').forEach(d => d.addEventListener('toggle', () => { d.open ? openDetails.add(d.dataset.details) : openDetails.delete(d.dataset.details); }));
    const rf = document.getElementById('rtag-form'); if (rf) rf.onsubmit = (e) => { e.preventDefault(); openDetails.add(MY); addCustomTag(document.getElementById('rtag').value, id); };
    const logCook = async () => {
      const c = cur(id); if (!c) return;
      c.cooked = (c.cooked || 0) + 1; c.checked = []; c.doneSteps = [];
      await save(c);
      if (route() !== id) location.hash = 'r=' + encodeURIComponent(id);
      renderRecipe(id);
      const big = c.cooked === SHINY_AT || c.cooked === SUPER_AT;
      toast(c.cooked === SHINY_AT ? 'Your sticker went shiny!' : c.cooked === SUPER_AT ? 'Gold! Cooked 10 times.' : 'Nice! Logged another cook.');
      if (big) { SOUND.play('sparkle'); const d = card.querySelector('.hero .disc'); if (d) d.classList.add('burst'); }
      if (COFFEE) COFFEE.happy(2800);
    };
    document.getElementById('cooked').onclick = logCook;
    document.getElementById('cookmode').onclick = () => COOK.open(cur(id), { factor, mode: view.mode, onCooked: logCook });
    document.getElementById('shop').onclick = async () => {
      if (shopIds.has(id)) { await SHOP.remove(id); shopIds.delete(id); toast('Taken off the grocery list'); }
      else { await SHOP.add([id], factorOf); shopIds.add(id); toast('Added to the grocery list'); }
      renderRecipe(id);
    };
    card.querySelectorAll('[data-rate]').forEach(b => b.onclick = async () => {
      const c = cur(id); if (!c) return;
      const n = +b.dataset.rate; c.rating = c.rating === n ? 0 : n;
      await save(c); renderRecipe(id);
      toast(c.rating ? `Rated ${c.rating} star${c.rating === 1 ? '' : 's'}` : 'Rating cleared');
    });
    const notes = card.querySelector('#r-notes'); let notesTimer;
    notes.oninput = () => {
      clearTimeout(notesTimer);
      notesTimer = setTimeout(async () => { const c = cur(id); if (!c) return; c.notes = notes.value.slice(0, 4000); await save(c); const st = card.querySelector('#notes-st'); if (st) st.textContent = 'Saved'; }, 700);
    };
    document.getElementById('edit').onclick = () => { location.hash = 'edit=' + encodeURIComponent(id); };
    document.getElementById('print').onclick = () => { const c = cur(id); if (c) window.SnagPrint.choose(c, { factor, mode: view.mode }); };
    document.getElementById('plan').onclick = () => { const c = cur(id); if (c) window.SnagPlanner.pickDay({ toast }, id, c.title); };
    document.getElementById('share').onclick = async () => { const c = cur(id); if (c) SHARE.send(await SHARE.link([c]), c.title, toast, 'recipe'); };
    app.querySelectorAll('[data-setcol]').forEach(b => b.onclick = async () => {
      const c = cur(id); if (!c) return;
      const name = b.dataset.setcol, set = new Set(c.collections || []);
      set.has(name) ? set.delete(name) : set.add(name);
      c.collections = [...set]; await save(c); renderRecipe(id);
    });
    const rc = document.getElementById('rcol-form'); if (rc) rc.onsubmit = (e) => { e.preventDefault(); addCollection(document.getElementById('rcol').value, id); };
    document.getElementById('clear').onclick = async () => { const c = cur(id); if (!c) return; c.checked = []; c.doneSteps = []; await save(c); renderRecipe(id); };
    card.querySelector('#problem').onclick = () => HELP.open({ screen: 'Recipe', recipe: r.title, link: safeUrl(r.url) });
    document.getElementById('del').onclick = () => confirmBox(`Delete “${r.title}”?`, dropbox ? `The sticker is removed from ${HERE} and from Dropbox.` : `The sticker and your ticks are removed from ${HERE}.`, 'Delete', async () => {
      await window.SnagSync.markDeleted(id);
      recipes = recipes.filter(x => x.id !== id); location.hash = ''; await save();
    });
    wireImageFallbacks(app);
    const photo = card.querySelector('.hero img.photo');
    if (photo) {
      const d = photo.closest('.disc');
      d.classList.add('zoomable'); d.setAttribute('role', 'button'); d.tabIndex = 0; d.setAttribute('aria-label', 'Show the photo full width');
      d.onclick = () => { const im = d.querySelector('img.photo'); if (im) zoomPhoto(im); };
      d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.onclick(); } };
    }
    if (pop.hidden) { pop.hidden = false; document.body.classList.add('popped'); requestAnimationFrame(() => pop.classList.add('in')); document.getElementById('back').focus({ preventScroll: true }); }
    card.scrollTop = scroll;
    lastRecipe = id;
  }

  // ---------- Helpers ----------
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  }

  function confirmBox(title, body, okLabel, onOk) {
    dialog.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${esc(title)}</h2><p style="margin:0">${esc(body)}</p>
      <div class="row"><button class="ghost" id="dlg-no">Keep it</button><button class="danger" id="dlg-ok">${esc(okLabel)}</button></div></div>`;
    dialog.hidden = false;
    const close = () => { dialog.hidden = true; dialog.innerHTML = ''; };
    document.getElementById('dlg-no').onclick = close;
    document.getElementById('dlg-ok').onclick = () => { close(); onOk(); };
    dialog.onclick = (e) => { if (e.target === dialog) close(); };
    document.getElementById('dlg-no').focus();
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'import-recipe-app', version: VERSION, exportedAt: new Date().toISOString(), recipes }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'snag-recipes-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function importBackup(e) {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = Array.isArray(data) ? data : data.recipes;
      if (!Array.isArray(incoming)) throw new Error('bad');
      const byId = new Map(recipes.map(r => [r.id, r]));
      let added = 0;
      for (const r of incoming) {
        if (!r || typeof r !== 'object' || !r.id || !r.title || !Array.isArray(r.ingredients) || !Array.isArray(r.steps)) continue;
        if (!byId.has(r.id)) added++;
        const copy = { ...r }; delete copy._rev; delete copy._syncedAt;
        byId.set(r.id, copy);
      }
      recipes = [...byId.values()].sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
      await save();
      toast(`Restored ${added} new recipe${added === 1 ? '' : 's'}.`);
    } catch (err) { toast('That file isn’t a Snag backup.'); }
  }

  // Add a recipe / Edit recipe (RCP-039): new recipes go in like a snag; edits keep ticks, cooks and tags.
  async function saveOwn(rec, id) {
    if (id) {
      const c = cur(id); if (!c) return id;
      const ingChanged = JSON.stringify(c.ingredients) !== JSON.stringify(rec.ingredients);
      const stepsChanged = JSON.stringify(c.steps) !== JSON.stringify(rec.steps);
      const keepNut = !rec.nutrition && c.nutrition && !c.nutrition.byHand ? c.nutrition : rec.nutrition;
      const site = rec.url && rec.url === c.url ? c.site : rec.site;
      Object.assign(c, rec, { method: c.method, site });
      if (keepNut) c.nutrition = keepNut; else delete c.nutrition;
      if (ingChanged) c.checked = [];
      if (stepsChanged) c.doneSteps = [];
      await save(c);
      toast('Saved');
      return id;
    }
    const { saved } = await window.SnagStore.saveRecipe(rec);
    recipes = (await chrome.storage.local.get('recipes')).recipes || [];
    scheduleSync(500);
    toast('Added to your Sticker Book');
    return saved.id;
  }
  // Phone app: "From a link" in Add a recipe.
  async function snagLink(url) {
    const msg = await WEB.snagLink(url);
    await load(); render();
    await WEB.afterRender(msg, toast);
    if (msg && msg.snagged) scheduleSync(500);
  }

  function render() {
    document.querySelectorAll('.sheet').forEach(x => x.remove()); // a share sheet never outlives its page
    if (COOK.isOpen() && !route()) COOK.close();
    if (HELP.isRoute(location.hash)) { lastRecipe = null; hidePop(); return HELP.render(app, toast); }
    if (SETTINGS.isRoute(location.hash)) { lastRecipe = null; hidePop(); return SETTINGS.render(app); }
    const ctx = { recipes: () => recipes, factorOf, web: !!WEB, toast, confirm: confirmBox, synced: !!dropbox, account: dropbox && dropbox.account, saveRecipe: saveOwn, snagLink };
    if (SHOP.isRoute(location.hash)) { lastRecipe = null; hidePop(); if (!app.querySelector('.grocery')) window.scrollTo(0, 0); return SHOP.render(app, ctx); }
    for (const P of PAGES) if (P.isRoute(location.hash)) { lastRecipe = null; hidePop(); if (P !== EDIT && !app.querySelector('.planner, .pantry')) window.scrollTo(0, 0); return P.render(app, ctx); }
    if (SHARE.isRoute(location.hash)) { lastRecipe = null; hidePop(); return SHARE.renderViewer(app, { recipes: () => recipes, web: !!WEB, toast, reload: load }); }
    if (WEB && /^#(setup|paste)$/.test(location.hash)) hidePop();
    if (WEB && location.hash === '#setup') { lastRecipe = null; return WEB.renderSetup(app, toast); }
    if (WEB && location.hash === '#paste') { lastRecipe = null; return WEB.renderPaste(app, toast); }
    const id = route();
    if (!id) { lastRecipe = null; hidePop(); return renderLibrary(); }
    if (!app.querySelector('.book')) renderLibrary(); // the Sticker Book stays underneath
    renderRecipe(id);
  }

  function hidePop() {
    if (pop.hidden) return;
    pop.hidden = true; pop.classList.remove('in'); card.innerHTML = '';
    document.body.classList.remove('popped');
    document.title = 'Sticker Book · Import Recipe App';
  }

  // The phone version first finishes a Dropbox sign-in or a new snag carried in the address.
  async function start() {
    const msg = WEB ? await WEB.boot() : null;
    HELP.init({ version: VERSION, build: BUILD, web: !!WEB });
    SETTINGS.init({ version: VERSION, build: BUILD, whatsNew: WHATS_NEW, web: !!WEB, report: () => HELP.open({ screen: 'Settings' }) });
    await load(); render();
    if (WEB) WEB.afterRender(msg, toast);
    // Buy me a coffee (RCP-033): count this open; maybe the drifting card on the Sticker Book, or the cup after a snag.
    if (COFFEE && !/^#(add=|nothing)/.test(location.hash)) {
      COFFEE.opened();
      if (msg && msg.snagged) COFFEE.happy(5200);
      else if (onLibrary()) COFFEE.onBook();
      if (!WEB) COFFEE.checkSnag();
    }
    if (dropbox && !(msg && msg.synced)) runSync();
  }
  start();
})();
