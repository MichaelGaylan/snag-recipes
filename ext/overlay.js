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
    .hand { position: absolute; left: 50%; top: 0; width: 220px; margin-left: -150px; transform: translateY(-110%); filter: drop-shadow(0 10px 0 rgba(29,23,54,.2)); }
    .wrap.reach .hand { animation: reach .55s cubic-bezier(.2,.9,.3,1.2) forwards; }
    .wrap.grab .hand { animation: lift .6s cubic-bezier(.5,-0.3,.6,1) forwards; }
    .card { position: absolute; left: 50%; top: 330px; width: 250px; margin-left: -125px; padding: 14px 16px; border-radius: 18px; background: #fff0f6; border: 4px dashed #ff3d8b; color: #1d1736; font-weight: 800; font-size: 16px; opacity: 0; transform: rotate(-4deg); box-shadow: 0 0 0 8px rgba(255,61,139,.18); }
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
    @keyframes reach { 0% { transform: translateY(-110%) rotate(6deg); } 70% { transform: translateY(-8%) rotate(-2deg); } 100% { transform: translateY(-14%) rotate(0); } }
    @keyframes lift { 0% { transform: translateY(-14%); } 25% { transform: translateY(-10%) scale(.98); } 100% { transform: translateY(-130%); } }
    @keyframes cardlift { 0% { transform: rotate(-4deg); } 25% { transform: translateY(6px) rotate(-6deg); } 100% { transform: translateY(-120vh) rotate(-10deg); } }
    @media (prefers-reduced-motion: reduce) { .wrap.reach .hand, .wrap.grab .hand, .wrap.grab .card { animation: none; } .hand, .card { display: none; } .toast { transition: none; } }
  </style>
  <div class="wrap" part="wrap">
    <img class="hand" alt="" src="${hand}">
    <div class="card"></div>
    <div class="toast" role="status" aria-live="polite"></div>
  </div>`;

  (document.body || document.documentElement).appendChild(host);
  const wrap = root.querySelector('.wrap');
  const card = root.querySelector('.card');
  const toast = root.querySelector('.toast');
  requestAnimationFrame(() => wrap.classList.add('reach'));

  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let timer;
  const close = () => { toast.classList.remove('show'); setTimeout(() => host.remove(), 400); };

  window.__snagFinish = (p) => {
    const delay = reduce ? 0 : 450;
    setTimeout(() => {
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
    }, delay);
  };
})();
