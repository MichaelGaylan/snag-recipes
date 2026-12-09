// Snag print-friendly recipe cards (RCP-044): a clean page (or a 4×6 index card) with just the recipe:
// no buttons, no background picture, black on white. Uses the browser's own Print (also "Save as PDF").
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = window.SnagUnits;

  function cardHtml(r, opt) {
    const factor = opt.factor || 1, mode = opt.mode || 'as';
    const base = r.servings || U.servingsOf(r.yield);
    const mins = U.duration(r.totalTime) || (U.duration(r.prepTime) + U.duration(r.cookTime));
    const img = r.image && /^(https?:|data:image\/)/.test(r.image) ? r.image : '';
    const facts = [base ? 'Serves ' + U.nice(base * factor) : factor !== 1 ? U.nice(factor) + '× recipe' : '', mins ? U.fmtMinutes(mins) : '', r.cuisine || ''].filter(Boolean);
    let sec = '';
    const steps = (r.steps || []).map((s) => { const h = s.section && s.section !== sec ? `<li class="psec">${esc(s.section)}</li>` : ''; sec = s.section || sec; return h + `<li>${esc(s.text)}</li>`; }).join('');
    const ings = (r.ingredients || []).map(line => { const o = U.render(line, factor, mode); return `<li>${o.amount ? `<b>${esc(o.amount)}</b> ` : ''}${esc(o.text)}</li>`; }).join('');
    const n = opt.nutrition && window.SnagNutrition ? window.SnagNutrition.forRecipe(r) : null;
    const stars = r.rating ? '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating) : '';
    return `<article class="pcard ${opt.size === 'card' ? 'small' : ''}">
      <header>${img && opt.size !== 'card' ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
        <div><h1>${esc(r.title)}</h1>${facts.length ? `<p class="pfacts">${esc(facts.join(' · '))}</p>` : ''}${stars ? `<p class="pstars">${stars}</p>` : ''}</div></header>
      <div class="pcols"><section><h2>Ingredients</h2><ul>${ings}</ul></section><section><h2>Steps</h2><ol>${steps}</ol></section></div>
      ${r.notes ? `<section class="pnotes"><h2>My notes</h2><p>${esc(r.notes)}</p></section>` : ''}
      ${n ? `<p class="pnut">Per ${n.per}: ${Math.round(n.values.calories || 0)} calories · ${Math.round(n.values.protein || 0)} g protein · ${Math.round(n.values.carbs || 0)} g carbs · ${Math.round(n.values.fat || 0)} g fat${n.from === 'estimate' ? ' (estimate)' : ''}</p>` : ''}
      <footer>${r.url ? esc(r.site || '') + ' · ' + esc(r.url.length > 70 ? r.url.slice(0, 70) + '…' : r.url) : esc(r.site || '')} · Snag</footer>
    </article>`;
  }

  function print(r, opt) {
    document.querySelectorAll('#printarea, #printpage').forEach(x => x.remove());
    const area = document.createElement('div'); area.id = 'printarea';
    area.innerHTML = cardHtml(r, opt);
    document.body.appendChild(area);
    const page = document.createElement('style'); page.id = 'printpage';
    page.textContent = opt.size === 'card' ? '@page { size: 6in 4in; margin: 0.25in; }' : '@page { size: auto; margin: 0.6in; }';
    document.head.appendChild(page);
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); area.remove(); page.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    // Give the photo a moment to load before the print preview opens.
    const im = area.querySelector('img');
    const go = () => { try { window.print(); } catch (e) {} if (!('onafterprint' in window)) setTimeout(done, 1000); };
    if (im && !im.complete) { im.onload = im.onerror = () => setTimeout(go, 50); setTimeout(go, 1500); } else setTimeout(go, 50);
  }

  // Pick a size first.
  function choose(r, opt) {
    document.querySelectorAll('.sheet').forEach(x => x.remove());
    const box = document.createElement('div');
    box.className = 'sheet'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Print recipe');
    box.innerHTML = `<div class="sheetin">
      <div class="sheethead"><h2>Print recipe</h2><button class="round" data-s="x" aria-label="Close">✕</button></div>
      <p>Just the recipe, black on white: no buttons or background. Your printer window can also save it as a PDF.</p>
      <label class="pchk"><input type="checkbox" id="pr-nut" checked> Include nutrition</label>
      <div class="row"><button class="cta small" data-size="page">Full page</button><button class="ghost" data-size="card">Index card (4×6)</button></div>
      <p class="hint">The servings and Cups/Grams you picked are what prints.</p></div>`;
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('in'));
    const close = () => { box.remove(); };
    box.onclick = (e) => { if (e.target === box) close(); };
    box.querySelector('[data-s="x"]').onclick = close;
    box.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { const nut = box.querySelector('#pr-nut').checked; close(); print(r, { ...opt, size: b.dataset.size, nutrition: nut }); });
    box.querySelector('[data-size]').focus();
  }

  window.SnagPrint = { choose, print, cardHtml };
})();
