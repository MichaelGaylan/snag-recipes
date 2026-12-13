// Snag: Settings page (RCP-027). Sections fold open one at a time: all closed to start, tap one to open it,
// opening another closes the one that was open. Themes are saved on this install only.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const THEME_KEY = 'snag.theme', SEE_KEY = 'snag.themeSee';

  // A theme is a set of colour variables (see :root in app.css) and, for picture themes, a background picture.
  // "classic" is the look Snag has always had. Picture themes are Gaylan's food scenes (img/themes/), grouped by category;
  // "page" is the picture's own soft colour, which shows through as the picture is made more see-through.
  const CLASSIC = { '--sun': '#ffd23f', '--pink': '#ff3d8b', '--paper': '#fff8e6', '--ink': '#1d1736', '--blue': '#2b59ff', '--card': '#ffffff', '--page': '#ffd23f' };
  const PICS = [["latte", "Coffee & bakery", "Latte", "#ecd7c0"],
    ["croissants", "Coffee & bakery", "Croissants", "#f7e5c9"],
    ["fresh-bread", "Coffee & bakery", "Fresh bread", "#f1dcbf"],
    ["donuts", "Coffee & bakery", "Donuts", "#f8dce3"],
    ["lemons", "Fruit", "Lemons", "#f5efc4"],
    ["strawberries", "Fruit", "Strawberries", "#f8dadc"],
    ["watermelon", "Fruit", "Watermelon", "#efe0d2"],
    ["cherries", "Fruit", "Cherries", "#f5dade"],
    ["pizza", "Italian", "Pizza", "#f6dac2"],
    ["spaghetti", "Italian", "Spaghetti", "#f6e6c8"],
    ["tomatoes-basil", "Italian", "Tomatoes & basil", "#f0dcca"],
    ["olive-oil", "Italian", "Olive oil", "#edecce"],
    ["burger", "Grill & BBQ", "Burger", "#f5d5b8"],
    ["on-the-grill", "Grill & BBQ", "On the grill", "#efd9ce"],
    ["hot-dog", "Grill & BBQ", "Hot dog", "#f7e0bc"],
    ["corn-on-the-cob", "Grill & BBQ", "Corn on the cob", "#f3ebc2"],
    ["cupcake", "Sweets", "Cupcake", "#f6dbe6"],
    ["ice-cream", "Sweets", "Ice cream", "#efe5e6"],
    ["layer-cake", "Sweets", "Layer cake", "#f6e1d5"],
    ["macarons", "Sweets", "Macarons", "#ece0f3"]];
  const THEMES = [{ id: 'classic', cat: 'Snag Classic', name: 'Snag Classic', vars: {} }].concat(PICS.map(([id, cat, name, page]) => ({
    id, cat, name, img: 'img/themes/' + id + '.jpg', page,
    vars: { '--page': page, '--paper': 'rgba(255, 248, 230, .86)', '--card': 'rgba(255, 255, 255, .92)' },
  })));
  const CATS = [...new Set(THEMES.map(t => t.cat))];
  const colours = (t) => ({ ...CLASSIC, ...t.vars });
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  function current() { const id = store(THEME_KEY); return THEMES.find(t => t.id === id) || THEMES[0]; }
  // How see-through the picture is: 0 = the full picture, 100 = only its soft colour.
  function seeThrough() { const n = parseInt(store(SEE_KEY), 10); return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0; }

  // The picture sits on its own layer behind the whole app.
  let layer = null;
  function bgLayer() {
    if (!layer) { layer = document.createElement('div'); layer.id = 'themebg'; layer.setAttribute('aria-hidden', 'true'); document.body.prepend(layer); }
    return layer;
  }
  // Runs as soon as this file loads, before the app draws anything, so there is no flash of the wrong look.
  function apply(t) {
    const root = document.documentElement;
    for (const k of Object.keys(CLASSIC)) root.style.removeProperty(k);
    for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
    root.dataset.theme = t.id;
    root.classList.toggle('picture-theme', !!t.img);
    const l = bgLayer();
    if (t.img) l.style.setProperty('--themeimg', `url("${t.img}")`); else l.style.removeProperty('--themeimg');
    if (t.img) l.style.setProperty('--themewide', `url("${t.img.replace('themes/', 'themes/wide/')}")`); else l.style.removeProperty('--themewide');
    setSee(seeThrough());
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', colours(t)['--page']);
  }
  function setSee(n, save) {
    bgLayer().style.opacity = String(1 - n / 100);
    if (save) store(SEE_KEY, String(n));
  }
  function choose(id) {
    const t = THEMES.find(x => x.id === id) || THEMES[0];
    store(THEME_KEY, t.id);
    apply(t);
    return t;
  }
  apply(current());

  // The user guide (guide.js) is Markdown; Help shows each of its "##" topics as its own fold.
  function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function guideTopics() {
    const out = []; let cur = null;
    for (const line of String(window.SNAG_GUIDE || '').split('\n')) {
      if (line.startsWith('## ')) { cur = { title: line.slice(3).trim(), items: [], intro: [] }; out.push(cur); continue; }
      if (!cur) continue;
      if (/^- /.test(line)) cur.items.push(line.slice(2).trim());
      else if (/^\s+\S/.test(line) && cur.items.length) cur.items[cur.items.length - 1] += ' ' + line.trim();
      else if (line.trim()) cur.intro.push(line.trim());
    }
    return out;
  }
  function topicHtml(t) {
    return (t.intro.length ? `<p>${inline(t.intro.join(' '))}</p>` : '') +
      (t.items.length ? `<ul>${t.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>` : '');
  }

  // One fold: a button that opens and closes it, and the part that shows when it is open.
  function fold(id, title, sub, body, level) {
    return `<section class="fold ${level ? 'sub' : ''}" data-fold="${id}">
      <h2><button type="button" class="foldbtn" aria-expanded="false" aria-controls="fold-${id}" id="foldbtn-${id}">
        <span><span class="ftitle">${esc(title)}</span>${sub ? `<span class="fsub">${esc(sub)}</span>` : ''}</span>
        <svg class="chev" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7.5 L10 12.5 L15 7.5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button></h2>
      <div class="foldbody" id="fold-${id}" role="region" aria-labelledby="foldbtn-${id}" hidden><div class="foldin">${body}</div></div>
    </section>`;
  }
  // Opening one fold closes any other open fold in the same list.
  function wireFolds(scope) {
    scope.querySelectorAll('.foldbtn').forEach(b => b.onclick = () => {
      const sec = b.closest('.fold'), list = sec.parentElement, opening = b.getAttribute('aria-expanded') !== 'true';
      for (const s of list.children) {
        if (!s.classList.contains('fold')) continue;
        const open = opening && s === sec;
        const btn = s.querySelector(':scope > h2 > .foldbtn');
        btn.setAttribute('aria-expanded', String(open));
        s.querySelector(':scope > .foldbody').hidden = !open;
        s.classList.toggle('open', open);
        if (!open) s.querySelectorAll('.fold.open > h2 > .foldbtn').forEach(x => x.click());
      }
      if (opening) setTimeout(() => { const r = sec.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * .6) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
    });
  }

  // Themes: the theme in use and the see-through slider, then category tabs. The tabs start closed; tapping one deals
  // its pictures down like cards. Tapping a picture (or the open tab again, or another tab) closes the tab.
  const thumb = (t) => t.img ? `<span class="tpic" style="background-image:url('${t.img}')"></span>`
    : `<span class="tpic classic"><span style="background:${CLASSIC['--pink']}"></span><span style="background:${CLASSIC['--paper']}"></span><span style="background:${CLASSIC['--ink']}"></span><span style="background:${CLASSIC['--blue']}"></span></span>`;
  function nowHtml() {
    const t = current();
    return `${thumb(t)}<span><span class="hint">In use</span><span class="tname">${esc(t.name)}</span>${t.img ? `<span class="hint">${esc(t.cat)}</span>` : ''}</span>`;
  }
  function themesHtml() {
    const see = seeThrough(), t = current();
    return `<div class="tnow" id="tnow">${nowHtml()}</div>
    <label class="tsee" ${t.img ? '' : 'hidden'} id="tsee">
      <span class="tsee-top"><b>See-through</b><output id="tsee-out">${see}%</output></span>
      <input type="range" id="tsee-in" min="0" max="100" step="5" value="${see}" aria-label="How see-through the theme picture is">
      <span class="tsee-ends hint"><span>Full picture</span><span>Just a tint</span></span>
    </label>
    <div class="ttabs" role="group" aria-label="Theme groups">${CATS.map(c => {
      const first = THEMES.find(x => x.cat === c);
      return `<button type="button" class="ttab" data-tcat="${esc(c)}" aria-expanded="false">${thumb(first)}<span>${esc(c)}</span></button>`;
    }).join('')}</div>
    <div class="tdeal" id="tdeal" hidden></div>
    <p class="hint">Your theme is kept on ${cfg.web ? 'this device' : 'this computer'}.</p>`;
  }
  function wireThemes(scope) {
    const deal = scope.querySelector('#tdeal'), tabs = [...scope.querySelectorAll('[data-tcat]')];
    let open = null;
    const close = () => {
      open = null; tabs.forEach(b => b.setAttribute('aria-expanded', 'false'));
      if (deal.hidden) return;
      deal.classList.add('away');
      setTimeout(() => { if (!open) { deal.hidden = true; deal.innerHTML = ''; deal.classList.remove('away'); } }, 260);
    };
    tabs.forEach(b => b.onclick = () => {
      const c = b.dataset.tcat;
      if (open === c) return close();
      open = c; tabs.forEach(x => x.setAttribute('aria-expanded', String(x === b)));
      const now = current().id;
      deal.classList.remove('away');
      deal.innerHTML = `<div class="tcards">${THEMES.filter(t => t.cat === c).map((t, i) => `
        <button type="button" class="tcard" data-theme="${esc(t.id)}" aria-pressed="${t.id === now}" style="--i:${i}">
          ${t.img ? `<span class="tcimg" style="background-image:url('${t.img}')"></span>` : thumb(t)}
          <span class="tcname">${esc(t.name)}</span>${t.id === now ? '<span class="tcuse">✓ In use</span>' : ''}</button>`).join('')}</div>`;
      deal.hidden = false;
      deal.querySelectorAll('[data-theme]').forEach(card => card.onclick = () => {
        const t = choose(card.dataset.theme);
        const n = scope.querySelector('#tnow'); n.innerHTML = nowHtml(); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
        scope.querySelector('#tsee').hidden = !t.img;
        close();
      });
    });
    const inp = scope.querySelector('#tsee-in'), out = scope.querySelector('#tsee-out');
    inp.oninput = () => { out.textContent = inp.value + '%'; setSee(+inp.value); };
    inp.onchange = () => setSee(+inp.value, true);
  }

  let cfg = { version: '', build: '', whatsNew: '', web: false, report: null };
  function init(c) { cfg = { ...cfg, ...c }; }
  const SHARE_URL = 'https://michaelgaylan.github.io/snag-recipes/#setup';
    const isRoute = (h) => h === '#settings';

  function render(app) {
    document.title = 'Settings · Snag';
    document.body.style.background = '';
    window.scrollTo(0, 0);
    const topics = guideTopics();
    const help = `<p>Tap a topic to read it.</p><div class="folds">${topics.map((t, i) => fold('help' + i, t.title, '', topicHtml(t), 1)).join('')}</div>`;
    const problem = `<p>Something not working? Send a report and see the answers in My tickets.</p>
      <div class="row"><button type="button" class="ghost" id="st-report">Report a problem</button><a class="ghost" href="#tickets">My tickets <span class="tk-badge" hidden></span></a></div>`;
    // Share Snag: the phone app's address with its setup page, which shows the right steps for each phone or laptop.
    const share = `<p>Send a friend the link to Snag. It opens a page with the setup steps for their iPhone or Android phone.</p>
      <div class="sharelink"><span id="sh-url">${esc(SHARE_URL)}</span></div>
      <div class="row"><button type="button" class="cta small" id="sh-go">Share app</button><button type="button" class="ghost" id="sh-copy">Copy link</button></div>
      <p class="hint" id="sh-st" role="status"></p>`;
    const sOn = !window.SnagSound || window.SnagSound.isOn();
    const sounds = `<label class="switch"><input type="checkbox" id="snd" ${sOn ? 'checked' : ''}><span class="knob" aria-hidden="true"></span><span><b>Snag sounds</b><span class="hint" id="snd-st">${sOn ? 'On' : 'Off'}: a whoosh and a pop when the hand snags a recipe, and a sparkle when a sticker goes shiny.</span></span></label>
      <p class="hint">Cook-mode timers always ring, even with sounds off. This is kept on ${cfg.web ? 'this device' : 'this computer'} only.</p>
      <button type="button" class="ghost" id="snd-try">Play the snag sound</button>`;
    const about = `<p><b>Snag</b> (Import Recipe App) snags the recipe from a web page and keeps the ingredients and steps in your Sticker Book.</p>
      <dl class="facts"><dt>Version</dt><dd>${esc(cfg.version)}</dd><dt>Build</dt><dd>${esc(cfg.build)}</dd>
        <dt>Running as</dt><dd>${cfg.web ? 'Phone app' : 'Laptop extension (Chrome or Edge)'}</dd>
        <dt>What's new</dt><dd>${esc(cfg.whatsNew)}</dd></dl>
      <p class="hint">Snag is free, with no account or purchases. Your recipes stay on ${cfg.web ? 'this device' : 'this computer'} and in your own Dropbox if you connect it.</p>
      <p class="hint"><a href="https://michaelgaylan.github.io/snag-recipes/privacy.html" target="_blank" rel="noopener">Privacy policy</a>: what Snag keeps, and what it sends only when you ask.</p>
      ${window.SnagCoffee ? window.SnagCoffee.aboutHtml() : ''}
      <p class="hint legal">Software © 2026 Gaelstone. All rights reserved.</p>`;
    app.innerHTML = `<div class="wrapper help settings">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Settings</h1>
      ${window.SnagCoffee ? window.SnagCoffee.settingsTop() : ''}
      <div class="folds top">
        ${fold('themes', 'Themes', 'Pictures and colours for Snag', themesHtml())}
        ${fold('sounds', 'Sounds', 'The snag sound and sparkles', sounds)}
        ${fold('share', 'Share app', 'Send Snag to a friend', share)}
        ${fold('help', 'Help', 'How to use Snag', help)}
        ${fold('problem', 'Report a problem', 'and My tickets', problem)}
        ${fold('about', 'About Snag', 'Version ' + cfg.version, about)}
      </div>
    </div>`;
    wireFolds(app);
    wireThemes(app);
    if (window.SnagCoffee) window.SnagCoffee.wire(app);
    if (window.SnagSupport && window.SnagSupport.paint) window.SnagSupport.paint();
    const snd = app.querySelector('#snd');
    if (snd) snd.onchange = () => { if (window.SnagSound) window.SnagSound.setOn(snd.checked); app.querySelector('#snd-st').textContent = (snd.checked ? 'On' : 'Off') + ': a whoosh and a pop when the hand snags a recipe, and a sparkle when a sticker goes shiny.'; if (snd.checked && window.SnagSound) window.SnagSound.play('grab', true); };
    const tr = app.querySelector('#snd-try'); if (tr) tr.onclick = () => { if (!window.SnagSound) return; window.SnagSound.play('reach', true); setTimeout(() => window.SnagSound.play('grab', true), 450); };
    const st = app.querySelector('#sh-st');
    const copy = async () => {
      try { await navigator.clipboard.writeText(SHARE_URL); st.textContent = 'Link copied. Paste it into a text or email.'; }
      catch (e) { const r = document.createRange(); r.selectNodeContents(app.querySelector('#sh-url')); getSelection().removeAllRanges(); getSelection().addRange(r); st.textContent = 'Press and hold (or right-click) the link above and copy it.'; }
    };
    app.querySelector('#sh-copy').onclick = copy;
    app.querySelector('#sh-go').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Snag', text: 'Snag keeps recipes from any web page, without the ads. Get it here:', url: SHARE_URL }); st.textContent = ''; } catch (e) {} return; }
      copy();
    };
    const r = app.querySelector('#st-report'); if (r) r.onclick = () => (cfg.report ? cfg.report() : (location.hash = 'report'));
  }

  window.SnagSettings = { init, render, isRoute, THEMES, choose, current, seeThrough };
})();
