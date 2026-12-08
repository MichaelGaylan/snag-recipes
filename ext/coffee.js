// Snag: "Buy me a coffee" (RCP-033). Gaylan's gentle donate rules:
// - Always there: a coffee cup with "Buy me a coffee" at the top of Settings, and a donate button in About.
// - Reminders take turns: a soft card that drifts across the Sticker Book, then a small wiggling cup after a
//   happy moment (a successful snag, or "I cooked it"). Never blocks anything; a close button and "Don't ask again".
// - Nothing for the first 3 days and the first 5 opens. Then ONE ask every 2 weeks in total, card and cup in turn.
//   After a tap on donate, no asks for 90 days. "Don't ask again" is for good.
// - Every counter stays on this device (localStorage). Nothing is tracked or sent anywhere.
(() => {
  // Gaylan's Square payment link. Every donate button opens it in a new tab.
  const DONATE_URL = 'https://square.link/u/SNAG-COFFEE-PLACEHOLDER';
  const KEY = 'snag.coffee';
  const DAY = 864e5;
  const RULES = { waitDays: 3, waitOpens: 5, everyDays: 14, afterDonateDays: 90 };
  const TEXT = {
    button: 'Buy me a coffee',
    card: 'Enjoying Snag? Consider buying the developer a coffee.',
    cup: 'Enjoying Snag? Buy the developer a coffee?',
    never: 'Don’t ask again',
    close: 'Close',
    aboutNote: 'Snag is free. If it saves you time, you can buy the developer a coffee. It’s optional and unlocks nothing.',
  };

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const now = () => Date.now();

  // Counts this open. Called once each time Snag starts.
  function opened() {
    const s = read();
    if (!s.first) s.first = now();
    s.opens = (s.opens || 0) + 1;
    write(s);
    return s;
  }
  // Is it OK to ask now, and which kind of ask is next?
  function due(kind) {
    const s = read(), t = now();
    if (s.never) return false;
    if (!s.first || t - s.first < RULES.waitDays * DAY) return false;
    if ((s.opens || 0) <= RULES.waitOpens) return false;
    if (s.lastAsk && t - s.lastAsk < RULES.everyDays * DAY) return false;
    if (s.donated && t - s.donated < RULES.afterDonateDays * DAY) return false;
    if (s.shownThisOpen === s.opens) return false;
    return (s.next || 'card') === kind;
  }
  function asked(kind) {
    const s = read();
    s.lastAsk = now(); s.next = kind === 'card' ? 'cup' : 'card'; s.shownThisOpen = s.opens;
    write(s);
  }
  function donate() {
    const s = read(); s.donated = now(); write(s);
    window.open(DONATE_URL, '_blank', 'noopener');
    removeAll();
  }
  function never() { const s = read(); s.never = true; write(s); removeAll(); }
  function removeAll() { document.querySelectorAll('.coffee-card, .coffee-cup').forEach(x => { x.classList.add('bye'); setTimeout(() => x.remove(), 400); }); }

  const cupSvg = (n) => `<svg class="cupsvg" width="${n}" height="${n}" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M11 4c-1 2 1 3 0 5M16 3c-1 2 1 3 0 5M21 4c-1 2 1 3 0 5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"/>
    <path d="M5 12h20v7a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="#fff" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M25 14h1.5a3.5 3.5 0 0 1 0 7H24.5" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <path d="M8 15h14v3.5a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6z" fill="#a0612d"/>
    <path d="M3 29h24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  // The soft card: drifts slowly side to side near the bottom of the Sticker Book. Only the card itself takes taps.
  function showCard() {
    if (document.querySelector('.coffee-card')) return;
    const el = document.createElement('aside');
    el.className = 'coffee-card'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Buy me a coffee');
    el.innerHTML = `<div class="cc-in">${cupSvg(34)}<p>${TEXT.card}</p>
      <button type="button" class="cc-x" aria-label="${TEXT.close}">×</button>
      <div class="cc-row"><button type="button" class="cc-go">${TEXT.button}</button><button type="button" class="cc-never">${TEXT.never}</button></div></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    el.querySelector('.cc-x').onclick = removeAll;
    el.querySelector('.cc-go').onclick = donate;
    el.querySelector('.cc-never').onclick = never;
    asked('card');
  }
  // The small cup: pops up in the corner and wiggles. Tap the cup to donate, × to close.
  function showCup() {
    if (document.querySelector('.coffee-cup')) return;
    const el = document.createElement('aside');
    el.className = 'coffee-cup'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Buy me a coffee');
    el.innerHTML = `<div class="cp-bubble"><span>${TEXT.cup}</span><button type="button" class="cc-never">${TEXT.never}</button></div>
      <button type="button" class="cp-cup" aria-label="${TEXT.button}">${cupSvg(44)}</button>
      <button type="button" class="cc-x" aria-label="${TEXT.close}">×</button>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    el.querySelector('.cc-x').onclick = removeAll;
    el.querySelector('.cp-cup').onclick = donate;
    el.querySelector('.cc-never').onclick = never;
    asked('cup');
  }

  // Sticker Book is on screen: maybe the drifting card.
  function onBook() { if (due('card')) setTimeout(() => { if (due('card')) showCard(); }, 1500); }
  // A happy moment: maybe the wiggling cup. The delay lets the snag or cook celebration finish first.
  function happy(delay = 1200) { if (due('cup')) setTimeout(() => { if (due('cup')) showCup(); }, delay); }

  // Laptop extension: snags happen on the recipe page, so the background marks the time of the last good snag
  // in chrome.storage (on this computer only) and the Sticker Book picks it up when it is next open.
  async function checkSnag() {
    try {
      if (!(window.chrome && chrome.storage)) return;
      const { coffeeSnagAt } = await chrome.storage.local.get('coffeeSnagAt');
      const s = read();
      if (!coffeeSnagAt || coffeeSnagAt === s.seenSnag) return;
      s.seenSnag = coffeeSnagAt; write(s);
      if (now() - coffeeSnagAt < 30 * 60e3) happy(600);
    } catch (e) {}
  }

  // Settings: the cup at the top, and the donate button in About.
  const settingsTop = () => `<button type="button" class="coffee-top" data-coffee>${cupSvg(26)}<span>${TEXT.button}</span></button>`;
  const aboutHtml = () => `<p class="hint">${TEXT.aboutNote}</p><div class="row"><button type="button" class="cta small coffee-btn" data-coffee>${cupSvg(22)} ${TEXT.button}</button></div>`;
  function wire(scope) { scope.querySelectorAll('[data-coffee]').forEach(b => b.onclick = donate); }

  window.SnagCoffee = { DONATE_URL, KEY, RULES, TEXT, opened, due, onBook, happy, checkSnag, donate, never, settingsTop, aboutHtml, wire, showCard, showCup };
})();
