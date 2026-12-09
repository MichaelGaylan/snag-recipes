// Snag cook mode (RCP-007): one step at a time in big text, tap-to-start timers, hands-free "next",
// and the screen stays awake while it's open. Works the same in the extension and the phone app.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = window.SnagUnits;
  const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60, half: 0.5 };
  const NUMW = '(\\d+(?:[.,]\\d+)?|\\d+\\s*[½¼¾]|[½¼¾]|' + Object.keys(WORDS).join('|') + ')';
  const TIME_RE = new RegExp('(?<![\\w])' + NUMW + '(?:\\s*(?:-|–|—|to|or)\\s*' + NUMW + ')?\\s*(?:more\\s+)?(hours?|hrs?|h\\b|minutes?|mins?|m\\b|seconds?|secs?)', 'gi');
  const val = (s) => {
    if (s == null) return null;
    s = String(s).toLowerCase().trim();
    if (WORDS[s] != null) return WORDS[s];
    const m = s.match(/^(\d+)\s*([½¼¾])$/); if (m) return +m[1] + ({ '½': .5, '¼': .25, '¾': .75 })[m[2]];
    if (s === '½') return .5; if (s === '¼') return .25; if (s === '¾') return .75;
    const n = parseFloat(s.replace(',', '.')); return isNaN(n) ? null : n;
  };

  // Every time in a step ("bake 25–30 minutes", "simmer for an hour") becomes a timer button. Ranges use the
  // shorter time, so the cook checks early.
  function timesIn(text) {
    const out = []; let m; TIME_RE.lastIndex = 0;
    while ((m = TIME_RE.exec(text))) {
      const a = val(m[1]); if (!a) continue;
      const u = m[3].toLowerCase();
      const secs = Math.round(a * (/^h/.test(u) ? 3600 : /^s/.test(u) ? 1 : 60));
      if (secs < 5 || secs > 48 * 3600) continue;
      out.push({ secs, label: m[0].trim(), at: m.index, len: m[0].length });
    }
    return out;
  }
  const clock = (s) => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const short = (s) => s >= 3600 ? U.fmtMinutes(Math.round(s / 60)) : s >= 60 ? (Math.round(s / 6) / 10).toString().replace(/\.0$/, '') + ' min' : s + ' sec';

  let el = null, st = null;

  function open(r, opts) {
    if (el) close(true);
    opts = opts || {};
    const steps = (r.steps || []).map(s => (typeof s === 'string' ? { text: s } : s)).filter(s => s.text);
    st = { r, opts, steps, i: Math.min(opts.start || 0, Math.max(0, steps.length - 1)), done: !steps.length, timers: [], tick: null, lock: null, voice: null, listening: false, sheet: false };
    el = document.createElement('div');
    el.className = 'cook'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Cook mode: ' + r.title);
    document.body.appendChild(el);
    document.body.classList.add('cooking');
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    wakeLock();
    paint();
    requestAnimationFrame(() => el && el.classList.add('in'));
  }

  function paint() {
    if (!el) return;
    const { r, steps, i } = st;
    const s = steps[i];
    const times = s ? timesIn(s.text) : [];
    // The step text with each time turned into a tappable timer.
    let html = '', at = 0;
    if (s) {
      times.forEach((t, k) => { html += esc(s.text.slice(at, t.at)) + `<button class="ctime" data-t="${k}" aria-label="Start a ${esc(short(t.secs))} timer">⏱ ${esc(t.label)}</button>`; at = t.at + t.len; });
      html += esc(s.text.slice(at));
    }
    const factor = st.opts.factor || 1, mode = st.opts.mode || 'as';
    const ings = (r.ingredients || []).map(line => { const o = U.render(line, factor, mode); return `<li>${o.amount ? `<b>${esc(o.amount)}</b> ` : ''}${esc(o.text)}</li>`; }).join('');
    const speech = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    el.innerHTML = `<div class="cbar">
        <button class="cround" data-c="close" aria-label="Leave cook mode">✕</button>
        <div class="ctitle"><b>${esc(r.title)}</b><span>${st.done ? 'All done!' : `Step ${i + 1} of ${steps.length}`}</span></div>
        <button class="cpill" data-c="ings" aria-expanded="${st.sheet}">Ingredients</button>
        <button class="cpill mic ${st.listening ? 'on' : ''}" data-c="voice" aria-pressed="${st.listening}" title="${speech ? 'Say “next”, “back”, “repeat” or “start timer”' : 'This browser can’t listen'}">${st.listening ? '🎙 Listening' : '🎙 Hands-free'}</button>
      </div>
      <div class="cdots" aria-hidden="true">${steps.map((_, k) => `<i class="${k < i || st.done ? 'past' : k === i ? 'now' : ''}"></i>`).join('')}</div>
      ${st.listening ? '<p class="chear">Say <b>“next”</b>, <b>“back”</b>, <b>“repeat”</b> or <b>“start timer”</b>.</p>' : ''}
      <div class="cstage" aria-live="polite">
        ${st.done ? `<div class="cdone"><img src="img/hand.png" alt=""><h2>All done!</h2><p>Enjoy it. Did you cook it?</p>
            <button class="cta big" data-c="cooked">I cooked it!</button></div>`
          : `${s.section ? `<p class="csect">${esc(s.section)}</p>` : ''}<p class="cstep">${html}</p>`}
      </div>
      <div class="ctimers" ${st.timers.length ? '' : 'hidden'}>${st.timers.map((t, k) => `<span class="ctimer ${t.left <= 0 ? 'ring' : ''}" data-k="${k}">
          <span class="ctl">${esc(t.label)}</span><b>${t.left <= 0 ? 'Done!' : clock(t.left)}</b>
          ${t.left <= 0 ? `<button data-stop="${k}">OK</button>` : `<button data-pause="${k}" aria-label="${t.paused ? 'Resume' : 'Pause'}">${t.paused ? '▶' : '❚❚'}</button><button data-stop="${k}" aria-label="Stop timer">✕</button>`}</span>`).join('')}</div>
      <div class="cnav">
        <button class="cbig back" data-c="back" ${i === 0 && !st.done ? 'disabled' : ''}>‹ Back</button>
        ${st.done ? '' : `<button class="cbig next" data-c="next">${i === steps.length - 1 ? 'Finish ✓' : 'Next ›'}</button>`}
      </div>
      <p class="cawake" role="status">${st.lock ? 'Your screen stays on while cook mode is open.' : st.lockTried ? 'Your screen may still dim on this device.' : ''}</p>
      <div class="csheet" ${st.sheet ? '' : 'hidden'}><div class="csheetin"><div class="csheethead"><h2>Ingredients</h2><button class="cround" data-c="ings" aria-label="Close ingredients">✕</button></div><ul>${ings || '<li>No ingredients.</li>'}</ul></div></div>`;
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => act(b.dataset.c));
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => startTimer(times[+b.dataset.t]));
    el.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { st.timers.splice(+b.dataset.stop, 1); paint(); });
    el.querySelectorAll('[data-pause]').forEach(b => b.onclick = () => { const t = st.timers[+b.dataset.pause]; if (t.paused) { t.end = Date.now() + t.left * 1000; t.paused = false; } else { t.left = (t.end - Date.now()) / 1000; t.paused = true; } paint(); });
    // Swipe left or right on a phone.
    const stage = el.querySelector('.cstage'); let x0 = null;
    stage.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) act(dx < 0 ? 'next' : 'back'); }, { passive: true });
  }

  function act(c) {
    if (!st) return;
    if (c === 'close') return tryClose();
    if (c === 'ings') { st.sheet = !st.sheet; return paint(); }
    if (c === 'voice') return toggleVoice();
    if (c === 'next') { if (st.done) return; if (st.i < st.steps.length - 1) st.i++; else st.done = true; tickSound(); paint(); return say(); }
    if (c === 'back') { if (st.done) st.done = false; else if (st.i > 0) st.i--; tickSound(); paint(); return say(); }
    if (c === 'repeat') return say(true);
    if (c === 'timer') { const t = st.steps[st.i] && timesIn(st.steps[st.i].text)[0]; if (t) startTimer(t); return; }
    if (c === 'cooked') { const fn = st.opts.onCooked; close(true); if (fn) fn(); }
  }
  const tickSound = () => { if (window.SnagSound) window.SnagSound.play('tick'); };

  function startTimer(t) {
    if (!t) return;
    if (window.SnagSound) window.SnagSound.unlock();
    st.timers.push({ label: `Step ${st.i + 1} · ${short(t.secs)}`, secs: t.secs, end: Date.now() + t.secs * 1000, left: t.secs, paused: false, rang: false });
    if (!st.tick) st.tick = setInterval(tick, 250);
    paint();
  }
  function tick() {
    if (!st) return;
    let changed = false;
    for (const t of st.timers) {
      if (t.paused) continue;
      const left = (t.end - Date.now()) / 1000;
      if (Math.ceil(left) !== Math.ceil(t.left)) changed = true;
      t.left = left;
      // When a timer is up it rings every few seconds until OK is tapped.
      if (left <= 0 && (!t.rang || Date.now() - t.rang > 4000)) {
        t.rang = Date.now();
        if (window.SnagSound) window.SnagSound.play('timer', true);
        if (navigator.vibrate) try { navigator.vibrate([300, 150, 300]); } catch (e) {}
        changed = true;
      }
    }
    if (!st.timers.length) { clearInterval(st.tick); st.tick = null; }
    if (changed) paintTimers();
  }
  // Only the timer row changes every second, so the step under your finger doesn't jump.
  function paintTimers() {
    const row = el && el.querySelector('.ctimers');
    if (!row) return;
    const ringing = st.timers.some(t => t.left <= 0), wasRinging = !!row.querySelector('.ring');
    if (ringing !== wasRinging || row.children.length !== st.timers.length) return paint();
    st.timers.forEach((t, k) => { const b = row.children[k] && row.children[k].querySelector('b'); if (b) b.textContent = t.left <= 0 ? 'Done!' : clock(t.left); });
  }

  // ---------- Hands-free ----------
  // Snag never listens while it is talking (it would hear itself say "next" and keep jumping), restarts
  // listening gently instead of in a tight loop, and gives up cleanly when the phone won't keep listening.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const homeScreenApp = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  function say(force) {
    if (!st || !st.listening) return;
    if (!window.speechSynthesis) return listenSoon(300);
    const s = st.done ? 'All done! Enjoy it.' : `Step ${st.i + 1}. ${st.steps[st.i].text}`;
    hush();
    st.speaking = true;
    const myTurn = ++st.turn;
    const done = () => { if (!st || st.turn !== myTurn || !st.speaking) return; st.speaking = false; listenSoon(500); };
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(s); u.lang = 'en-US'; u.rate = 0.95;
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    } catch (e) { st.speaking = false; }
    // iPhone sometimes never says the talking ended: listen again after about as long as the step takes to read.
    setTimeout(done, Math.min(30000, 1500 + s.length * 75));
    if (force) paint();
  }
  // Stop the microphone for now (while talking), without turning Hands-free off.
  function hush() { if (st && st.voice) { const r = st.voice; st.voice = null; try { r.onend = null; r.abort(); } catch (e) {} } }
  function listenSoon(ms) { if (!st) return; clearTimeout(st.listenTimer); st.listenTimer = setTimeout(listen, ms); }
  function listen() {
    if (!st || !st.listening || st.speaking || st.voice) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec;
    try { rec = new SR(); } catch (e) { return giveUp('Hands-free stopped. Tap the big buttons instead.'); }
    rec.lang = 'en-US'; rec.continuous = !isIOS; rec.interimResults = false;
    const began = Date.now();
    rec.onresult = (e) => {
      if (!st || st.speaking || st.voice !== rec) return;
      const said = String(e.results[e.results.length - 1][0].transcript || '').toLowerCase();
      st.quick = 0;
      if (/\b(stop listening|hands off|quiet)\b/.test(said)) { stopVoice(); return paint(); }
      if (/\b(next|forward|continue|go on)\b/.test(said)) act('next');
      else if (/\b(back|previous|last step)\b/.test(said)) act('back');
      else if (/\b(repeat|again|say that)\b/.test(said)) act('repeat');
      else if (/\b(timer|start)\b/.test(said)) act('timer');
      else if (/\b(ingredients?)\b/.test(said)) act('ings');
    };
    rec.onerror = (e) => {
      if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) giveUp('Snag couldn’t use the microphone here. Tap the big buttons instead.');
    };
    rec.onend = () => {
      if (!st || st.voice !== rec) return;
      st.voice = null;
      if (!st.listening || st.speaking) return;
      // Ending again and again straight away means this phone won't listen: stop rather than spin.
      st.quick = Date.now() - began < 1500 ? (st.quick || 0) + 1 : 0;
      if (st.quick >= 3) return giveUp('This phone stopped listening. Tap the big buttons instead.');
      listenSoon(400);
    };
    try { rec.start(); st.voice = rec; } catch (e) { giveUp('Hands-free didn’t start. Tap the big buttons instead.'); }
  }
  function giveUp(msg) { stopVoice(); paint(); note(msg); }
  function toggleVoice() {
    if (st.listening) { stopVoice(); return paint(); }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { note('This browser can’t listen for “next”. Tap the big buttons, or swipe.'); return; }
    if (isIOS && homeScreenApp) { note('Apple doesn’t let home-screen apps listen. Tap the big Next button, or swipe.'); return; }
    st.listening = true; st.quick = 0; st.turn = 0;
    paint(); say();
  }
  function stopVoice() {
    if (!st) return;
    st.listening = false; st.speaking = false;
    clearTimeout(st.listenTimer);
    hush();
    if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) {}
  }
  function note(msg) {
    if (!el) return;
    const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status'); n.textContent = msg;
    el.appendChild(n); setTimeout(() => n.remove(), 5000);
  }

  // ---------- Screen awake ----------
  async function wakeLock() {
    if (!st) return;
    st.lockTried = true;
    try { if (navigator.wakeLock) { st.lock = await navigator.wakeLock.request('screen'); st.lock.addEventListener('release', () => { if (st) { st.lock = null; } }); } } catch (e) { st && (st.lock = null); }
    const p = el && el.querySelector('.cawake');
    if (p && st) p.textContent = st.lock ? 'Your screen stays on while cook mode is open.' : 'Your screen may still dim on this device.';
  }
  function onVis() { if (document.visibilityState === 'visible' && st && !st.lock) wakeLock(); }

  function onKey(e) {
    if (!el) return;
    if (st.sheet && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); return act('ings'); }
    const map = { ArrowRight: 'next', ArrowLeft: 'back', ' ': 'next', PageDown: 'next', PageUp: 'back', Escape: 'close' };
    if (!map[e.key] || (e.target && /input|textarea/i.test(e.target.tagName))) return;
    if (e.key === ' ' && e.target && e.target.tagName === 'BUTTON') return;
    e.stopPropagation(); e.preventDefault(); act(map[e.key]);
  }

  // Leaving with a timer still running asks first, inside cook mode.
  function tryClose() {
    const running = st.timers.filter(t => t.left > 0).length;
    if (!running) return close();
    const box = document.createElement('div'); box.className = 'cask';
    box.innerHTML = `<div class="box" role="alertdialog" aria-label="Leave cook mode?"><h2>Leave cook mode?</h2><p>${running === 1 ? 'A timer is' : running + ' timers are'} still running. Leaving stops ${running === 1 ? 'it' : 'them'}.</p>
      <div class="row"><button class="ghost" data-k="stay">Keep cooking</button><button class="danger" data-k="go">Leave</button></div></div>`;
    el.appendChild(box);
    box.querySelector('[data-k="stay"]').onclick = () => box.remove();
    box.querySelector('[data-k="go"]').onclick = () => close();
    box.querySelector('[data-k="stay"]').focus();
  }
  function close() {
    if (!el) return;
    stopVoice();
    if (st.tick) clearInterval(st.tick);
    if (st.lock) { try { st.lock.release(); } catch (e) {} }
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVis);
    document.body.classList.remove('cooking');
    const gone = el; el = null; st = null;
    gone.classList.remove('in'); setTimeout(() => gone.remove(), 250);
  }

  window.SnagCook = { open, close, timesIn, isOpen: () => !!el };
})();
