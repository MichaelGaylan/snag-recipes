// Snag: Report a problem and My tickets (RCP-025).
// Tickets go to Gaylan's one support desk on the Tallward relay; Snag keeps no inbox, AI or email of its own.
// Contract: MichaelGaylan/tipline FORMAT.md → Support desk → "Personal apps with no business: Snag, Photo3D" (TPL-138).
(() => {
  const DESK = 'https://tipline-relay.michaelgaylan.workers.dev/support/';
  const APP = 'snag';
  const KEY = 'support.deviceKey', ME = 'support.me', GUIDE_SENT = 'support.guideSent', SEEN = 'support.seen', PUSH = 'support.push';
  const SHOT_MAX = 900000; // the desk's limit for one screenshot data URL
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let cfg = { version: '', build: '', web: false };

  // ---------- Storage: phones keep it in localStorage, the Chrome extension in chrome.storage.local ----------
  async function get(k) {
    if (cfg.web) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return localStorage.getItem(k); } }
    return (await chrome.storage.local.get(k))[k];
  }
  async function put(k, v) {
    if (cfg.web) return localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    return chrome.storage.local.set({ [k]: v });
  }
  // Each install makes its own key once. It only tells this install from another; it is not a secret shipped in the app.
  async function deviceKey() {
    let key = await get(KEY);
    if (!key) {
      const b = crypto.getRandomValues(new Uint8Array(32));
      key = 'dev_' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      await put(KEY, key);
    }
    return key;
  }

  class DeskError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
  async function call(op, body) {
    const key = await deviceKey();
    let res;
    try {
      res = await fetch(DESK + op, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ app: APP, ...body }) });
    } catch (e) { throw new DeskError('Snag couldn’t reach the help desk. Check you’re online and try again.', 0); }
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const msg = res.status === 413 ? 'That screenshot is too big. Try a smaller one, or send without it.'
        : res.status === 401 || res.status === 403 ? 'The help desk didn’t accept this copy of Snag. Please try again later.'
        : data.error || 'The help desk had a problem. Please try again later.';
      throw new DeskError(msg, res.status);
    }
    return data;
  }

  // Never send card numbers, SSNs, bank numbers or money amounts. The desk blanks them too; this is belt and braces.
  function scrub(t) {
    return String(t || '')
      .replace(/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, '[number removed]')
      .replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[number removed]')
      .replace(/\d{7,}/g, '[number removed]')
      .replace(/[$£€]\s?\d[\d,]*(?:\.\d+)?/g, '[amount removed]');
  }

  // Shrink a picked screenshot to about 1400 px wide JPEG, then smaller until it fits the desk's limit.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = Math.min(1400, img.naturalWidth), q = 0.82, out = '';
        for (let i = 0; i < 8; i++) {
          const h = Math.round(img.naturalHeight * w / img.naturalWidth);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          out = c.toDataURL('image/jpeg', q);
          if (out.length <= SHOT_MAX) return resolve(out);
          w = Math.round(w * 0.8); q = Math.max(0.5, q - 0.08);
        }
        reject(new Error('too big'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
      img.src = url;
    });
  }

  // Send Snag's user guide once per version, so the desk's assistant can answer from it.
  async function sendGuide() {
    if (!window.SNAG_GUIDE || (await get(GUIDE_SENT)) === cfg.version) return;
    try { await call('guide', { version: cfg.version, text: window.SNAG_GUIDE }); await put(GUIDE_SENT, cfg.version); }
    catch (e) { /* try again next start */ }
  }

  // ---------- Reply alerts (RCP-026) ----------
  // A ticket has a new reply when it has more messages than this install last saw, and the newest isn't the person's own.
  let unread = [], lastCheck = 0;
  async function markSeen(t) {
    if (!t || !t.no) return;
    const seen = (await get(SEEN)) || {};
    seen[t.no] = (t.msgs || []).length || t.count || 0;
    await put(SEEN, seen);
    if (unread.some(u => u.no === t.no)) { unread = unread.filter(u => u.no !== t.no); paint(); }
  }
  function unreadOf(tickets, seen) {
    return tickets.filter(t => t.status !== 'closed' && t.last && t.last !== 'person' && (t.count || 0) > (seen[t.no] || 0));
  }
  // Ask the desk for this install's tickets. Only installs that have sent a ticket ask, and at most once a minute.
  async function checkReplies(force) {
    if (!force && Date.now() - lastCheck < 60e3) return unread;
    if (!(await get(KEY))) return unread;
    lastCheck = Date.now();
    try {
      const { tickets = [] } = await call('list', {});
      unread = unreadOf(tickets, (await get(SEEN)) || {});
      paint();
    } catch (e) { /* offline: keep what we had */ }
    return unread;
  }
  // Fill in every alert spot on screen: the banner, the badge on My tickets, the app icon badge.
  function paint() {
    const n = unread.length;
    document.querySelectorAll('.tk-badge').forEach(b => { b.textContent = n; b.hidden = !n; });
    document.querySelectorAll('[data-help-alert]').forEach(el => { el.innerHTML = bannerHtml(); el.hidden = !n; });
    document.title = document.title.replace(/^\(\d+\) /, '') ;
    if (n) document.title = `(${n}) ` + document.title;
    try {
      if (!cfg.web && chrome.action) { chrome.action.setBadgeText({ text: n ? String(n) : '' }); chrome.action.setBadgeBackgroundColor({ color: '#ff3d8b' }); }
      else if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge();
    } catch (e) {}
  }
  function bannerHtml() {
    if (!unread.length) return '';
    const one = unread.length === 1 ? unread[0] : null;
    return `<div class="replied" role="status"><span class="bell" aria-hidden="true">💬</span>
      <span>${one ? `Snag support replied to your ticket <b>${esc(one.no)}</b>` : `You have <b>${unread.length} new replies</b> from Snag support`}</span>
      <a class="cta small" href="${one ? '#ticket=' + encodeURIComponent(one.no) : '#tickets'}">${one ? 'See the reply' : 'My tickets'}</a></div>`;
  }
  const unreadCount = () => unread.length;
  const isUnread = (no) => unread.some(u => u.no === no);

  // ---------- Reply alerts on this device, even when Snag is closed (web push, TPL-149) ----------
  const pushable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iosTab = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
  function b64u(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); }
  async function pushOn() {
    if (!pushable()) return false;
    try { const reg = await navigator.serviceWorker.ready; return !!(await reg.pushManager.getSubscription()) && !!(await get(PUSH)); } catch (e) { return false; }
  }
  async function turnPushOn() {
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') throw new DeskError(cfg.web ? 'Alerts are blocked for Snag. Allow notifications for Snag in your phone’s Settings, then try again.' : 'Alerts are blocked. Allow notifications for Snag in Chrome’s settings, then try again.', 0);
    const { key } = await call('push', {});
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) }); }
      catch (e) { throw new DeskError('This browser couldn’t turn on alerts. Snag will still show new replies when you open it.', 0); }
    }
    await call('push', { subscription: sub.toJSON() });
    await put(PUSH, true);
  }
  async function turnPushOff() {
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    await put(PUSH, false);
    await call('push', { off: true });
  }
  async function pushBox(el, toast) {
    if (!el) return;
    if (!pushable()) {
      el.innerHTML = iosTab() ? '<p class="hint">On iPhone and iPad, add Snag to your Home Screen to get an alert when we reply. Until then, new replies show here when you open Snag.</p>' : '';
      return;
    }
    const on = await pushOn();
    el.innerHTML = on
      ? `<p class="alerts-on"><span aria-hidden="true">🔔</span> Reply alerts are on for this ${cfg.web ? 'device' : 'computer'}. <button class="linkbtn" id="push-off">Turn off</button></p>`
      : `<div class="alerts"><span><b>Get an alert when we reply</b><br><span class="hint">Even when Snag is closed. ${cfg.web ? 'Your phone will ask to allow notifications: tap Allow.' : ''}</span></span><button class="db-btn" id="push-on">Turn on reply alerts</button></div>`;
    const b = el.querySelector('#push-on, #push-off');
    b.onclick = async () => {
      b.disabled = true;
      try { if (on) { await turnPushOff(); toast('Reply alerts are off.'); } else { await turnPushOn(); toast('Reply alerts are on.'); } }
      catch (x) { toast(x.message); }
      pushBox(el, toast);
    };
  }
  // A subscription can change on its own; tell the desk again so alerts keep coming.
  async function refreshPush() {
    if (!pushable() || !(await get(PUSH))) return;
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await call('push', { subscription: sub.toJSON() }); } catch (e) {}
  }

  function init(c) {
    cfg = { ...cfg, ...c };
    setTimeout(sendGuide, 3000);
    setTimeout(() => { checkReplies(true); refreshPush(); }, 600);
    // Check again when Snag comes back to the front, and every few minutes while it's open.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReplies(); });
    setInterval(() => { if (document.visibilityState === 'visible') checkReplies(); }, 5 * 60e3);
  }

  // ---------- Screens ----------
  const BACK = '<a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a>';
  const STATUS = { new: 'New', answered: 'Answered', person: 'Waiting on a person', closed: 'Closed' };
  const when = (iso) => { try { return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  const isRoute = (h) => /^#(report|tickets|ticket=.+)$/.test(h);
  let from = { screen: 'Sticker Book' };
  // The app tells us what was open when the person tapped Report a problem.
  function open(ctx) { from = ctx || { screen: 'Sticker Book' }; location.hash = 'report'; }

  function render(app, toast) {
    document.body.style.background = '';
    window.scrollTo(0, 0);
    const h = location.hash;
    if (h === '#report') renderReport(app, toast);
    else if (h === '#tickets') renderTickets(app, toast);
    const m = h.match(/^#ticket=(.+)$/);
    if (m) renderTicket(app, toast, decodeURIComponent(m[1]));
    setTimeout(paint);
  }

  async function renderReport(app, toast) {
    document.title = 'Report a problem · Snag';
    const me = (await get(ME)) || {};
    let shot = '';
    app.innerHTML = `<div class="wrapper help">
      <div class="bar">${BACK}<a class="ghost" href="#tickets">My tickets</a></div>
      <h1>Report a problem</h1>
      <p class="lead">Tell us what went wrong. We read every one.</p>
      <form class="card" id="rp-form">
        <label for="rp-text"><b>What happened?</b></label>
        <textarea id="rp-text" rows="6" maxlength="5000" required placeholder="For example: I snagged a cake recipe and the steps came out empty."></textarea>
        ${from.recipe ? `<p class="hint">About the recipe <b>${esc(from.recipe)}</b>. Its web address is sent with your report.</p>` : ''}
        <div class="shotrow">
          <label class="ghost" style="cursor:pointer">Add a screenshot<input id="rp-shot" type="file" accept="image/*" hidden></label>
          <span id="rp-shot-st" class="hint">Optional</span>
        </div>
        <img id="rp-prev" class="shotprev" alt="Your screenshot" hidden>
        <div class="two">
          <label>Your name <span class="hint">(optional)</span><input id="rp-name" maxlength="80" autocomplete="name" value="${esc(me.name)}"></label>
          <label>Email <span class="hint">(optional)</span><input id="rp-email" type="email" maxlength="120" autocomplete="email" value="${esc(me.email)}"></label>
        </div>
        <p class="hint">With an email, replies are emailed to you too. Please don’t include card numbers, bank details or other private numbers. Your report also tells us your Snag version and which screen was open.</p>
        <p id="rp-err" class="err" role="alert" hidden></p>
        <button class="cta" id="rp-send" type="submit">Send</button>
      </form>
    </div>`;
    const st = app.querySelector('#rp-shot-st'), prev = app.querySelector('#rp-prev'), err = app.querySelector('#rp-err');
    app.querySelector('#rp-shot').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      st.textContent = 'Getting it ready…';
      try { shot = await shrink(f); prev.src = shot; prev.hidden = false; st.innerHTML = 'Added. <button type="button" class="linkbtn" id="rp-unshot">Remove</button>'; app.querySelector('#rp-unshot').onclick = () => { shot = ''; prev.hidden = true; st.textContent = 'Optional'; }; }
      catch (x) { shot = ''; prev.hidden = true; st.textContent = 'That picture couldn’t be used. Try another.'; }
    };
    app.querySelector('#rp-form').onsubmit = async (e) => {
      e.preventDefault();
      const text = app.querySelector('#rp-text').value.trim();
      if (!text) return;
      const name = app.querySelector('#rp-name').value.trim(), email = app.querySelector('#rp-email').value.trim();
      await put(ME, { name, email });
      const btn = app.querySelector('#rp-send'); btn.disabled = true; btn.textContent = 'Sending…'; err.hidden = true;
      const body = {
        text: scrub(text) + (from.link ? '\n\nRecipe page: ' + from.link : ''),
        ctx: { version: cfg.version, build: cfg.build, screen: from.screen || 'Sticker Book', where: cfg.web ? 'web' : 'chrome-extension' },
      };
      if (name) body.name = name;
      if (email) body.email = email;
      if (shot) body.shot = shot;
      try {
        const { ticket } = await call('create', body);
        await markSeen(ticket);
        from = { screen: 'Sticker Book' };
        renderSent(app, ticket, toast);
      } catch (x) {
        err.textContent = x.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Send';
      }
    };
    app.querySelector('#rp-text').focus();
  }

  function renderSent(app, t, toast) {
    const ai = (t.msgs || []).find(m => m.from === 'assistant');
    app.innerHTML = `<div class="wrapper help">
      <div class="bar">${BACK}</div>
      <h1>Thanks, it’s sent!</h1>
      <div class="card"><p class="lead">Your ticket number is <span class="ticketno">${esc(t.no)}</span></p>
        ${ai ? `<h2>A first answer</h2><div class="msg assistant">${esc(ai.text)}</div><p class="hint">Still stuck? Open the ticket and reply, and a person will take a look.</p>`
             : '<p>A person will read it and reply here' + (t.by && t.by.email ? ' and by email' : '') + '. Look in <b>My tickets</b>.</p>'}
        <div id="pushbox"></div>
        <div class="row"><a class="ghost" href="#ticket=${encodeURIComponent(t.no)}">Open ticket</a><a class="ghost" href="#tickets">My tickets</a><a class="cta small" href="#">Back to Sticker Book</a></div>
      </div></div>`;
    pushBox(app.querySelector('#pushbox'), toast);
  }

  async function renderTickets(app, toast) {
    document.title = 'My tickets · Snag';
    app.innerHTML = `<div class="wrapper help">
      <div class="bar">${BACK}<a class="ghost" href="#report">Report a problem</a></div>
      <h1>My tickets</h1><div id="tk-list" class="card"><p class="hint">Loading…</p></div><div id="pushbox" class="card pushcard"></div></div>`;
    pushBox(app.querySelector('#pushbox'), toast);
    const box = app.querySelector('#tk-list');
    try {
      const { tickets = [] } = await call('list', {});
      if (location.hash !== '#tickets') return;
      unread = unreadOf(tickets, (await get(SEEN)) || {}); lastCheck = Date.now(); paint();
      box.innerHTML = tickets.length ? `<ul class="tickets">${tickets.map(t => `<li><a href="#ticket=${encodeURIComponent(t.no)}">
          <span class="ticketno">${esc(t.no)}</span><span class="subj">${isUnread(t.no) ? '<span class="newdot">New reply</span> ' : ''}${esc(t.subject)}</span>
          <span class="st st-${esc(t.status)}">${esc(t.statusLabel || STATUS[t.status] || t.status)}</span><span class="hint">${esc(when(t.upd || t.at))}</span></a></li>`).join('')}</ul>`
        : '<p>No tickets yet. If something goes wrong, tap <b>Report a problem</b>.</p>';
    } catch (x) { box.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  }

  async function renderTicket(app, toast, no) {
    document.title = no + ' · Snag';
    app.innerHTML = `<div class="wrapper help">
      <div class="bar">${BACK}<a class="ghost" href="#tickets">My tickets</a></div>
      <h1>${esc(no)}</h1><div id="tk" class="card"><p class="hint">Loading…</p></div></div>`;
    const box = app.querySelector('#tk');
    let t;
    try { t = (await call('get', { no })).ticket; markSeen(t); } catch (x) { box.innerHTML = `<p class="err">${esc(x.message)}</p>`; return; }
    const draw = () => {
      markSeen(t);
      const closed = t.status === 'closed';
      box.innerHTML = `<p><span class="st st-${esc(t.status)}">${esc(t.statusLabel || STATUS[t.status] || t.status)}</span> <span class="hint">Sent ${esc(when(t.at))}</span></p>
        <div class="msgs">${(t.msgs || []).map(m => `<div class="msg ${esc(m.from)}"><div class="who">${esc(m.from === 'person' ? 'You' : m.from === 'note' ? 'Note' : m.name || 'Snag support')} · ${esc(when(m.at))}</div>${esc(m.text)}
          ${m.shot != null ? `<button class="linkbtn" data-shot="${Number(m.shot)}">See screenshot</button>` : ''}</div>`).join('')}</div>
        ${closed ? '<p class="hint">This ticket is closed.</p><div class="row"><button class="ghost" id="tk-reopen">Reopen</button></div>'
          : `<form id="tk-form"><label for="tk-text"><b>Reply</b></label><textarea id="tk-text" rows="3" maxlength="5000" required></textarea>
            <p id="tk-err" class="err" role="alert" hidden></p>
            <div class="row"><button class="ghost" type="button" id="tk-close">Close ticket, it’s fixed</button><button class="cta small" type="submit" id="tk-send">Send reply</button></div></form>`}`;
      box.querySelectorAll('[data-shot]').forEach(b => b.onclick = async () => {
        b.textContent = 'Loading…';
        try { const { shot } = await call('shot', { no, i: Number(b.dataset.shot) }); const im = document.createElement('img'); im.className = 'shotprev'; im.alt = 'Screenshot'; im.src = shot; b.replaceWith(im); }
        catch (x) { b.textContent = x.message; }
      });
      const set = (status, msg) => async () => { try { t = (await call('set', { no, status })).ticket; toast(msg); draw(); } catch (x) { toast(x.message); } };
      const ro = box.querySelector('#tk-reopen'); if (ro) ro.onclick = set('person', 'Reopened. A person will take a look.');
      const cl = box.querySelector('#tk-close'); if (cl) cl.onclick = set('closed', 'Closed. Glad it’s sorted!');
      const f = box.querySelector('#tk-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const text = box.querySelector('#tk-text').value.trim(); if (!text) return;
        const btn = box.querySelector('#tk-send'); btn.disabled = true; btn.textContent = 'Sending…';
        try { t = (await call('reply', { no, text: scrub(text) })).ticket; toast('Reply sent.'); draw(); }
        catch (x) { const er = box.querySelector('#tk-err'); er.textContent = x.message; er.hidden = false; btn.disabled = false; btn.textContent = 'Send reply'; }
      };
    };
    draw();
  }

  window.SnagSupport = { init, open, render, isRoute, scrub, DESK, checkReplies, paint, unreadCount };
})();
