// Import Recipe App (Snag) — the hand-snag moment, drawn on top of the page.
(() => {
  const old = document.getElementById('snag-overlay-host');
  if (old) old.remove();

  const host = document.createElement('div');
  host.id = 'snag-overlay-host';
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
  const root = host.attachShadow({ mode: 'closed' });
  const hand = chrome.runtime.getURL('img/hand.png');
  const font = chrome.runtime.getURL('fonts/baloo2-800.woff2');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  root.innerHTML = `
  <style>
    @font-face { font-family: SnagBaloo; src: url(${font}) format('woff2'); font-weight: 800; }
    * { box-sizing: border-box; }
    .wrap { position: fixed; inset: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
    .hand { position: absolute; left: var(--x, 50%); top: calc(var(--y, 330px) - 330px); width: 220px; margin-left: -150px; transform: translateY(calc(-100% - var(--y, 330px))); filter: drop-shadow(0 10px 0 rgba(29,23,54,.2)); }
    .spot { position: absolute; border: 4px dashed #ff3d8b; border-radius: 22px; box-shadow: 0 0 0 9999px rgba(29,23,54,.12), 0 0 0 8px rgba(255,61,139,.22); opacity: 0; transition: opacity .3s; }
    .wrap.reach .spot { opacity: 1; animation: glow 1s ease-in-out infinite alternate; }
    .wrap.grab .spot { opacity: 0; transition: opacity .5s .2s; }
    .wrap.reach .hand { animation: reach .55s cubic-bezier(.2,.9,.3,1.2) forwards; }
    .wrap.grab .hand { animation: lift .6s cubic-bezier(.5,-0.3,.6,1) forwards; }
    .card { position: absolute; left: var(--x, 50%); top: var(--y, 330px); width: 250px; margin-left: -125px; padding: 14px 16px; border-radius: 18px; background: #fff0f6; border: 4px dashed #ff3d8b; color: #1d1736; font-weight: 800; font-size: 16px; opacity: 0; transform: rotate(-4deg); box-shadow: 0 0 0 8px rgba(255,61,139,.18); }
    .wrap.grab .card { opacity: 1; animation: cardlift .6s cubic-bezier(.5,-0.3,.6,1) forwards; }
    .toast { position: absolute; left: 50%; bottom: 28px; transform: translate(-50%, 140%); background: #ffd23f; color: #1d1736; border-radius: 26px; padding: 16px 18px 16px 22px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; max-width: min(640px, calc(100vw - 32px)); box-shadow: 0 8px 0 #c99a00, 0 20px 40px rgba(0,0,0,.25); pointer-events: auto; transition: transform .35s cubic-bezier(.2,.9,.3,1.2); }
    .toast.show { transform: translate(-50%, 0); }
    .big { font-family: SnagBaloo, system-ui, sans-serif; font-weight: 800; font-size: 34px; line-height: 1; }
    .chip { background: #fff; border-radius: 999px; padding: 8px 12px; font-weight: 800; font-size: 14px; }
    .chip.dark { background: #1d1736; color: #ffd23f; }
    button { font: 800 15px system-ui, sans-serif; border: 0; border-radius: 16px; height: 44px; padding: 0 16px; cursor: pointer; }
    .open { background: #ff3d8b; color: #fff; box-shadow: 0 4px 0 #c8145f; }
    .x { background: transparent; color: #1d1736; width: 44px; padding: 0; font-size: 22px; }
    button:focus-visible { outline: 3px solid #2b59ff; outline-offset: 2px; }
    .toast.sad { background: #fff; box-shadow: 0 8px 0 #d8d4e8, 0 20px 40px rgba(0,0,0,.25); }
    @keyframes reach { 0% { transform: translateY(calc(-100% - var(--y, 330px))) rotate(6deg); } 70% { transform: translateY(6%) rotate(-2deg); } 100% { transform: translateY(0) rotate(0); } }
    @keyframes lift { 0% { transform: translateY(0); } 25% { transform: translateY(4%) scale(.98); } 100% { transform: translateY(calc(-100% - var(--y, 330px) - 60px)); } }
    @keyframes glow { from { box-shadow: 0 0 0 9999px rgba(29,23,54,.12), 0 0 0 6px rgba(255,61,139,.15); } to { box-shadow: 0 0 0 9999px rgba(29,23,54,.12), 0 0 0 14px rgba(255,61,139,.3); } }
    @keyframes cardlift { 0% { transform: rotate(-4deg); } 25% { transform: translateY(6px) rotate(-6deg); } 100% { transform: translateY(-120vh) rotate(-10deg); } }
    @media (prefers-reduced-motion: reduce) { .wrap.reach .hand, .wrap.grab .hand, .wrap.grab .card, .wrap.reach .spot { animation: none; } .hand, .card { display: none; } .toast { transition: none; } }
  </style>
  <div class="wrap" part="wrap">
    <div class="spot" hidden></div>
    <img class="hand" alt="" src="${hand}">
    <div class="card"></div>
    <div class="toast" role="status" aria-live="polite"></div>
  </div>`;

  (document.body || document.documentElement).appendChild(host);
  const wrap = root.querySelector('.wrap');
  const card = root.querySelector('.card');
  const toast = root.querySelector('.toast');
  const spotEl = root.querySelector('.spot');
  const sound = (n) => { if (window.SnagSound) window.SnagSound.play(n); };

  // RCP-005: find where the recipe sits on the page (the text you selected, the recipe card, or the
  // Ingredients heading), bring it into view, and let the hand reach for that spot.
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 40 && r.height > 20 && getComputedStyle(el).visibility !== 'hidden'; };
  function recipeSpot() {
    const sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount && String(sel).trim().length > 20) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (r.width || r.height) return { rect: r };
    }
    const cards = ['.wprm-recipe-container', '.wprm-recipe', '.tasty-recipes', '.mv-create-card', '.recipe-card', '[itemtype*="schema.org/Recipe" i]',
      '.easyrecipe', '.recipe-callout', '[id*="recipe-card" i]', '[class*="recipe-card" i]', '#recipe', 'article.recipe', '.recipe'];
    for (const q of cards) {
      let el = null; try { el = document.querySelector(q); } catch (e) {}
      if (el && el !== document.body && visible(el)) return { el };
    }
    const h = [...document.querySelectorAll('h1, h2, h3, h4, h5, strong')].find(x => /^\s*ingredients\b/i.test(x.textContent || '') && visible(x));
    return h ? { el: h } : null;
  }
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  async function aim() {
    let spot = null; try { spot = recipeSpot(); } catch (e) {}
    const H = innerHeight, W = innerWidth;
    let rect = spot && (spot.rect || spot.el.getBoundingClientRect());
    if (rect && (rect.top < 60 || rect.top > H * 0.7)) {
      // Bring the recipe up to about a third of the way down the screen first.
      window.scrollBy({ top: rect.top - H * 0.32, behavior: reduce ? 'auto' : 'smooth' });
      // Wait until the page stops scrolling (long pages take a moment).
      let last = -1, still = 0;
      for (let t = 0; t < 2000 && still < 3; t += 60) { await wait(60); const y = window.scrollY; still = y === last ? still + 1 : 0; last = y; }
      rect = spot.el ? spot.el.getBoundingClientRect() : rect;
      if (spot.rect) rect = { left: rect.left, width: rect.width, top: H * 0.32, height: rect.height };
    }
    let x = W / 2, y = 330;
    if (rect) {
      x = Math.max(160, Math.min(W - 90, rect.left + Math.min(rect.width, 600) / 2));
      y = Math.max(160, Math.min(H - 150, rect.top + Math.min(70, rect.height / 2)));
      const top = Math.max(8, rect.top - 10), left = Math.max(8, rect.left - 10);
      spotEl.style.cssText = `left:${left}px;top:${top}px;width:${Math.min(W - 16 - left, rect.width + 20)}px;height:${Math.min(H - 16 - top, rect.height + 20)}px`;
      spotEl.hidden = false;
    }
    wrap.style.setProperty('--x', x + 'px');
    wrap.style.setProperty('--y', y + 'px');
    card.style.marginTop = '-20px';
    requestAnimationFrame(() => wrap.classList.add('reach'));
    sound('reach');
    await wait(reduce ? 0 : 560);
  }
  const reached = aim();

  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let timer;
  const close = () => { toast.classList.remove('show'); setTimeout(() => host.remove(), 400); };

  window.__snagFinish = (p) => {
    reached.then(() => wait(reduce ? 0 : 150)).then(() => {
      sound(p && p.ok ? 'grab' : 'nope');
      if (p && p.ok) {
        card.textContent = p.title;
        wrap.classList.remove('reach');
        wrap.classList.add('grab');
        const chips = [];
        chips.push(`<span class="chip">${p.ingredients} ingredients · ${p.steps} steps</span>`);
        if (p.skippedWords > 50) chips.push(`<span class="chip">${p.skippedWords.toLocaleString()} words of life story skipped</span>`);
        if (p.ads > 0) chips.push(`<span class="chip dark">${p.ads} ad${p.ads === 1 ? '' : 's'} left behind</span>`);
        toast.innerHTML = `<span class="big">${p.existed ? 'Snagged again!' : 'Snagged!'}</span>${chips.join('')}
          <button class="open" type="button">Open sticker</button><button class="x" type="button" aria-label="Close">×</button>`;
        toast.querySelector('.open').onclick = () => { chrome.runtime.sendMessage({ type: 'snag-open', id: p.id }); close(); };
      } else {
        wrap.classList.remove('reach');
        wrap.classList.add('grab');
        card.style.display = 'none';
        toast.classList.add('sad');
        toast.innerHTML = `<span class="big">Nothing to snag</span><span style="font-size:15px;font-weight:700;max-width:340px">I couldn't find a recipe on this page. Try selecting the ingredients and steps first, then right-click the selection.</span><button class="x" type="button" aria-label="Close">×</button>`;
      }
      toast.querySelector('.x').onclick = close;
      setTimeout(() => toast.classList.add('show'), reduce ? 0 : 250);
      clearTimeout(timer);
      timer = setTimeout(close, 9000);
      toast.addEventListener('mouseenter', () => clearTimeout(timer));
    });
  };
})();
