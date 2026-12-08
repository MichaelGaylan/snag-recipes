// Snag: Settings page (RCP-027). Sections fold open one at a time: all closed to start, tap one to open it,
// opening another closes the one that was open. Themes are saved on this install only.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const THEME_KEY = 'snag.theme';

  // Each theme sets the app's colour variables (see :root in app.css). "classic" is the look Snag has always had.
  // To add a theme: add an entry with an id, a name and the variables it changes. Anything left out keeps the classic colour.
  const THEMES = [
    { id: 'classic', name: 'Snag Classic', note: 'Sunny yellow, bubblegum pink, ink blue.', vars: {} },
  ];
  const CLASSIC = { '--sun': '#ffd23f', '--pink': '#ff3d8b', '--paper': '#fff8e6', '--ink': '#1d1736', '--blue': '#2b59ff', '--card': '#ffffff' };
  const colours = (t) => ({ ...CLASSIC, ...t.vars });

  function current() {
    let id = null; try { id = localStorage.getItem(THEME_KEY); } catch (e) {}
    return THEMES.find(t => t.id === id) || THEMES[0];
  }
  // Runs as soon as this file loads, before the app draws anything, so there is no flash of the wrong colours.
  function apply(t) {
    const root = document.documentElement;
    for (const k of Object.keys(CLASSIC)) root.style.removeProperty(k);
    for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
    root.dataset.theme = t.id;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', colours(t)['--sun']);
  }
  function choose(id) {
    const t = THEMES.find(x => x.id === id) || THEMES[0];
    try { localStorage.setItem(THEME_KEY, t.id); } catch (e) {}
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

  function themesHtml() {
    const now = current().id;
    return `<div class="themes" role="radiogroup" aria-label="Theme">${THEMES.map(t => {
      const c = colours(t);
      return `<button type="button" class="theme" role="radio" aria-checked="${t.id === now}" data-theme="${esc(t.id)}">
        <span class="tprev" style="background:${c['--sun']}"><span style="background:${c['--pink']}"></span><span style="background:${c['--paper']}"></span><span style="background:${c['--ink']}"></span><span style="background:${c['--blue']}"></span></span>
        <span class="tname">${esc(t.name)}</span><span class="hint">${esc(t.note || '')}</span>
        <span class="tick" aria-hidden="true">✓ In use</span>
      </button>`;
    }).join('')}</div>
    <p class="hint">${THEMES.length > 1 ? 'Tap a theme to use it. It changes Snag on ' : 'More themes are on the way. Your choice is kept on '}${cfg.web ? 'this device' : 'this computer'}.</p>`;
  }

  let cfg = { version: '', build: '', whatsNew: '', web: false, report: null };
  function init(c) { cfg = { ...cfg, ...c }; }
  const isRoute = (h) => h === '#settings';

  function render(app) {
    document.title = 'Settings · Snag';
    document.body.style.background = '';
    window.scrollTo(0, 0);
    const topics = guideTopics();
    const help = `<p>Tap a topic to read it.</p><div class="folds">${topics.map((t, i) => fold('help' + i, t.title, '', topicHtml(t), 1)).join('')}</div>`;
    const problem = `<p>Something not working? Send a report and see the answers in My tickets.</p>
      <div class="row"><button type="button" class="ghost" id="st-report">Report a problem</button><a class="ghost" href="#tickets">My tickets <span class="tk-badge" hidden></span></a></div>`;
    const about = `<p><b>Snag</b> (Import Recipe App) snags the recipe from a web page and keeps the ingredients and steps in your Sticker Book.</p>
      <dl class="facts"><dt>Version</dt><dd>${esc(cfg.version)}</dd><dt>Build</dt><dd>${esc(cfg.build)}</dd>
        <dt>Running as</dt><dd>${cfg.web ? 'Phone app' : 'Laptop extension (Chrome or Edge)'}</dd>
        <dt>What's new</dt><dd>${esc(cfg.whatsNew)}</dd></dl>
      <p class="hint">Snag is free, with no account or purchases. Your recipes stay on ${cfg.web ? 'this device' : 'this computer'} and in your own Dropbox if you connect it.</p>`;
    app.innerHTML = `<div class="wrapper help settings">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Settings</h1>
      <div class="folds top">
        ${fold('themes', 'Themes', 'Colours for Snag', themesHtml())}
        ${fold('help', 'Help', 'How to use Snag', help)}
        ${fold('problem', 'Report a problem', 'and My tickets', problem)}
        ${fold('about', 'About Snag', 'Version ' + cfg.version, about)}
      </div>
    </div>`;
    wireFolds(app);
    app.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => {
      choose(b.dataset.theme);
      app.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    });
    if (window.SnagSupport && window.SnagSupport.paint) window.SnagSupport.paint();
    const r = app.querySelector('#st-report'); if (r) r.onclick = () => (cfg.report ? cfg.report() : (location.hash = 'report'));
  }

  window.SnagSettings = { init, render, isRoute, THEMES, choose, current };
})();
