// Snag meal planner (RCP-036): a week of days; drag recipes onto days (or tap + Add), then put the
// whole week on the grocery list. Kept in storage "plan" ({ days: { 'YYYY-MM-DD': [recipe ids] } });
// it syncs through Dropbox with the lists when Dropbox is connected.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'plan';
  const isRoute = (h) => /^#plan$/.test(h);
  let offset = 0;       // weeks from this one
  let trayQuery = '';

  let lastPut = '';
  const isMine = (v) => !v || v.updatedAt === lastPut;
  async function get() { const d = await chrome.storage.local.get(KEY); const p = d[KEY] || { days: {} }; p.days = p.days || {}; return p; }
  async function put(p) {
    // Forget weeks long gone so the file stays small.
    const cut = dayKey(addDays(monday(new Date()), -56));
    for (const k of Object.keys(p.days)) if (k < cut || !p.days[k].length) delete p.days[k];
    p.updatedAt = lastPut = new Date().toISOString();
    await chrome.storage.local.set({ [KEY]: p });
    if (window.SnagSync && window.SnagSync.soon) window.SnagSync.soon();
  }
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function monday(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); }
  const weekDays = () => { const m = addDays(monday(new Date()), offset * 7); return [...Array(7)].map((_, i) => addDays(m, i)); };
  const fmt = (d, o) => d.toLocaleDateString(undefined, o);

  async function addTo(day, id) { const p = await get(); (p.days[day] = p.days[day] || []).push(id); await put(p); }
  async function move(id, fromDay, idx, toDay) {
    const p = await get();
    if (fromDay && p.days[fromDay]) { const i = p.days[fromDay][idx] === id ? idx : p.days[fromDay].indexOf(id); if (i >= 0) p.days[fromDay].splice(i, 1); }
    if (toDay) (p.days[toDay] = p.days[toDay] || []).push(id);
    await put(p);
  }

  function mini(r) {
    const img = r.image && /^(https?:|data:image\/)/.test(r.image) ? r.image : '';
    return `<span class="mdisc" style="background:${esc(r.color || '#ff3d8b')}">${img ? `<img alt="" src="${esc(img)}" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
  }

  // Press-and-drag that works with a mouse and with a finger (press and hold first, so the page still scrolls).
  function wireDrag(root, onDrop) {
    root.querySelectorAll('[data-drag]').forEach(el => {
      el.addEventListener('contextmenu', (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); });
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const touch = e.pointerType !== 'mouse';
        const sx = e.clientX, sy = e.clientY;
        let started = false, ghost = null, over = null, timer = null;
        const block = (ev) => { if (started) ev.preventDefault(); };
        const dayAt = (x, y) => { const t = document.elementFromPoint(x, y); return t && t.closest('[data-day]'); };
        const start = () => {
          started = true;
          ghost = el.cloneNode(true); ghost.classList.add('dragghost'); ghost.removeAttribute('data-drag'); ghost.style.width = el.offsetWidth + 'px';
          document.body.appendChild(ghost); el.classList.add('dragging');
          ghost.style.transform = `translate(${sx - 30}px, ${sy - 22}px)`;
          if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {}
        };
        const cleanup = () => {
          clearTimeout(timer);
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cleanup);
          el.removeEventListener('touchmove', block);
          if (ghost) ghost.remove(); el.classList.remove('dragging'); if (over) over.classList.remove('over');
        };
        const mv = (ev) => {
          if (!started) {
            const far = Math.hypot(ev.clientX - sx, ev.clientY - sy);
            if (touch) { if (far > 10) cleanup(); return; }
            if (far < 6) return;
            start();
          }
          ev.preventDefault();
          ghost.style.transform = `translate(${ev.clientX - 30}px, ${ev.clientY - 22}px)`;
          const d = dayAt(ev.clientX, ev.clientY);
          if (d !== over) { if (over) over.classList.remove('over'); over = d; if (over) over.classList.add('over'); }
          if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) window.scrollBy(0, 14);
        };
        const up = (ev) => {
          const d = started ? dayAt(ev.clientX, ev.clientY) : null;
          const was = started;
          cleanup();
          if (was) { const stop = (c) => { c.preventDefault(); c.stopPropagation(); }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true), 50); }
          if (was && d) onDrop(el.dataset.drag, el.dataset.from || '', +(el.dataset.idx || 0), d.dataset.day);
          else if (was && el.dataset.from && !d && !ev.target.closest('.planpage')) onDrop(el.dataset.drag, el.dataset.from, +(el.dataset.idx || 0), '');
        };
        if (!touch) e.preventDefault(); // no text selection or link dragging while moving it
        if (touch) { timer = setTimeout(start, 300); el.addEventListener('touchmove', block, { passive: false }); }
        window.addEventListener('pointermove', mv, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cleanup);
      });
    });
  }

  function pickDay(ctx, id, title) {
    const days = [...Array(7)].map((_, i) => addDays(new Date(), i));
    const dialog = document.getElementById('dialog');
    dialog.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="pd-t"><h2 id="pd-t">Plan “${esc(title)}” for…</h2>
      <div class="daypick">${days.map((d, i) => `<button class="chip tag" data-pd="${dayKey(d)}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmt(d, { weekday: 'long' })} <span class="n">${fmt(d, { month: 'short', day: 'numeric' })}</span></button>`).join('')}</div>
      <div class="row"><a class="ghost" href="#plan" id="pd-open">Open the meal plan</a><button class="ghost" id="pd-no">Cancel</button></div></div>`;
    dialog.hidden = false;
    const close = () => { dialog.hidden = true; dialog.innerHTML = ''; };
    dialog.querySelector('#pd-no').onclick = close;
    dialog.querySelector('#pd-open').onclick = close;
    dialog.onclick = (e) => { if (e.target === dialog) close(); };
    dialog.querySelectorAll('[data-pd]').forEach(b => b.onclick = async () => { await addTo(b.dataset.pd, id); close(); ctx.toast('Planned for ' + b.textContent.replace(/\s+\S+ \d+$/, '').trim()); });
    dialog.querySelector('[data-pd]').focus();
  }

  function pickRecipe(ctx, day, label, again) {
    const dialog = document.getElementById('dialog');
    let q = '';
    const draw = () => {
      const list = ctx.recipes().filter(r => !q || r.title.toLowerCase().includes(q.toLowerCase()));
      dialog.querySelector('.pickl').innerHTML = list.map(r => `<li><button data-pr="${esc(r.id)}">${mini(r)}<span>${esc(r.title)}</span></button></li>`).join('') || '<li class="hint">No recipes match.</li>';
      dialog.querySelectorAll('[data-pr]').forEach(b => b.onclick = async () => { await addTo(day, b.dataset.pr); close(); again(); });
    };
    dialog.innerHTML = `<div class="box pickbox" role="dialog" aria-modal="true" aria-labelledby="pr-t"><h2 id="pr-t">Add to ${esc(label)}</h2>
      <label class="search small"><input id="pr-q" type="search" placeholder="Find a recipe" aria-label="Find a recipe"></label>
      <ul class="pickl"></ul><div class="row"><button class="ghost" id="pr-no">Cancel</button></div></div>`;
    dialog.hidden = false;
    const close = () => { dialog.hidden = true; dialog.innerHTML = ''; };
    dialog.querySelector('#pr-no').onclick = close;
    dialog.onclick = (e) => { if (e.target === dialog) close(); };
    const qi = dialog.querySelector('#pr-q'); qi.oninput = () => { q = qi.value; draw(); };
    draw(); qi.focus();
  }

  async function render(app, ctx) {
    document.title = 'Meal plan · Snag';
    const p = await get();
    const recipes = ctx.recipes();
    const byId = new Map(recipes.map(r => [r.id, r]));
    const days = weekDays();
    const today = dayKey(new Date());
    const q = trayQuery.trim().toLowerCase();
    const tray = recipes.filter(r => !q || r.title.toLowerCase().includes(q));
    const planned = days.reduce((n, d) => n + (p.days[dayKey(d)] || []).filter(id => byId.has(id)).length, 0);
    const label = offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : '';
    app.innerHTML = `<div class="wrapper help planner">
      <div class="bar"><a class="round" href="#" aria-label="Back to Sticker Book"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <h1>Meal plan</h1>
      <div class="weeknav"><button class="round small" id="wk-prev" aria-label="Week before">‹</button>
        <div class="wk"><b>${fmt(days[0], { month: 'short', day: 'numeric' })} – ${fmt(days[6], { month: 'short', day: 'numeric' })}</b><span>${label}</span></div>
        <button class="round small" id="wk-next" aria-label="Week after">›</button>
        ${offset ? '<button class="ghost" id="wk-now">This week</button>' : ''}</div>
      <div class="planpage">
        <aside class="tray" aria-label="Your recipes">
          <h2>Your recipes</h2>
          <label class="search small"><input id="tray-q" type="search" placeholder="Find a recipe" aria-label="Find a recipe" value="${esc(trayQuery)}"></label>
          <div class="traylist">${tray.map(r => `<div class="tchip" data-drag="${esc(r.id)}" title="Drag onto a day">${mini(r)}<span>${esc(r.title)}</span></div>`).join('') || '<p class="hint">No recipes yet. Snag some first.</p>'}</div>
          <p class="hint">Drag a recipe onto a day.${ctx.web ? ' On a phone: press and hold it, then drag.' : ''} Or tap <b>+ Add</b> on a day.</p>
        </aside>
        <div class="days">${days.map(d => {
          const k = dayKey(d);
          const ids = (p.days[k] || []);
          return `<section class="day ${k === today ? 'today' : ''}" data-day="${k}">
            <h3>${fmt(d, { weekday: 'long' })} <small>${fmt(d, { month: 'short', day: 'numeric' })}${k === today ? ' · Today' : ''}</small></h3>
            <div class="dayl">${ids.map((id, i) => { const r = byId.get(id); return r ? `<div class="pchip" data-drag="${esc(id)}" data-from="${k}" data-idx="${i}">${mini(r)}<a href="#r=${encodeURIComponent(id)}" class="pt">${esc(r.title)}</a><button class="x" data-rm="${k}|${i}" aria-label="Take ${esc(r.title)} off ${fmt(d, { weekday: 'long' })}">×</button></div>` : ''; }).join('')}</div>
            <button class="addday" data-add="${k}" data-label="${esc(fmt(d, { weekday: 'long' }))}">+ Add</button></section>`;
        }).join('')}</div>
      </div>
      <div class="row planbtns"><button class="cta small" id="plan-shop" ${planned ? '' : 'disabled'}>Put this week on the grocery list</button>
        ${planned ? '<button class="ghost" id="plan-clear">Clear this week</button>' : ''}</div>
      <p class="hint">${planned ? `${planned} meal${planned === 1 ? '' : 's'} planned this week.` : 'Nothing planned for this week yet.'} ${ctx.synced ? 'The plan syncs with Dropbox, so everyone on this Dropbox sees it.' : `The plan is kept on ${ctx.web ? 'this device' : 'this computer'}; connect Dropbox to see it on your other devices.`}</p>
    </div>`;
    const again = () => render(app, ctx);
    app.querySelector('#wk-prev').onclick = () => { offset--; again(); };
    app.querySelector('#wk-next').onclick = () => { offset++; again(); };
    const now = app.querySelector('#wk-now'); if (now) now.onclick = () => { offset = 0; again(); };
    const tq = app.querySelector('#tray-q');
    tq.oninput = () => { trayQuery = tq.value; const pos = tq.selectionStart; again().then(() => { const n = app.querySelector('#tray-q'); n.focus(); n.setSelectionRange(pos, pos); }); };
    app.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const [k, i] = b.dataset.rm.split('|'); const x = await get(); (x.days[k] || []).splice(+i, 1); await put(x); again(); });
    app.querySelectorAll('[data-add]').forEach(b => b.onclick = () => pickRecipe(ctx, b.dataset.add, b.dataset.label, again));
    wireDrag(app, async (id, from, idx, to) => { if (from === to) return; await move(id, from, idx, to); again(); });
    app.querySelector('#plan-shop').onclick = async () => {
      const counts = new Map();
      for (const d of days) for (const id of p.days[dayKey(d)] || []) if (byId.has(id)) counts.set(id, (counts.get(id) || 0) + 1);
      await window.SnagGrocery.addPlanned([...counts].map(([id, n]) => ({ id, factor: n * (ctx.factorOf(id) || 1) })));
      location.hash = 'groceries';
    };
    const cl = app.querySelector('#plan-clear');
    if (cl) cl.onclick = () => ctx.confirm('Clear this week?', 'The meals come off the plan. The recipes stay in your Sticker Book.', 'Clear week', async () => { const x = await get(); days.forEach(d => delete x.days[dayKey(d)]); await put(x); again(); });
  }

  window.SnagPlanner = { render, isRoute, isMine, pickDay, get, addTo, dayKey };
})();
