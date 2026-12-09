// Import Recipe App (Snag) — saving a freshly snagged recipe (shared by the extension and the phone app).
(() => {
  const STICKER_COLORS = ['#ff3d8b', '#2b59ff', '#ff7a1a', '#b15cff', '#16a37a', '#e8363d', '#f5a300', '#1d1736', '#c9782f'];
  const g = typeof self !== 'undefined' ? self : window;

  function normUrl(u) {
    try { const x = new URL(u); return (x.host + x.pathname).replace(/\/+$/, '').toLowerCase(); } catch (e) { return u || ''; }
  }

  async function saveRecipe(r) {
    const { recipes = [] } = await chrome.storage.local.get('recipes');
    const key = normUrl(r.url);
    const idx = key ? recipes.findIndex(x => normUrl(x.url) === key) : -1; // no address: never mistaken for another recipe
    const now = new Date().toISOString();
    let saved;
    if (idx >= 0) {
      const old = recipes[idx];
      saved = { ...old, ...r, id: old.id, color: old.color, tags: old.tags || g.SnagTags.guess(r), cooked: old.cooked || 0, checked: old.checked || [], addedAt: old.addedAt, updatedAt: now };
      recipes.splice(idx, 1);
    } else {
      saved = { ...r, tags: g.SnagTags.guess(r), autoTagged: 3, id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), color: STICKER_COLORS[recipes.length % STICKER_COLORS.length], cooked: 0, checked: [], addedAt: now, updatedAt: now };
    }
    delete saved.stats;
    recipes.unshift(saved);
    await chrome.storage.local.set({ recipes });
    return { saved, existed: idx >= 0 };
  }

  // The same page snagged on two devices: keep the one with more history, drop the other.
  function duplicates(recipes) {
    const seen = new Map(), drop = [];
    for (const r of recipes) {
      const k = normUrl(r.url);
      if (!k) continue;
      const other = seen.get(k);
      if (!other) { seen.set(k, r); continue; }
      const score = (x) => (x.cooked || 0) * 1e13 + (Date.parse(x.updatedAt) || 0);
      if (score(r) > score(other)) { drop.push(other.id); seen.set(k, r); } else drop.push(r.id);
    }
    return drop;
  }

  g.SnagStore = { saveRecipe, normUrl, duplicates };
})();
