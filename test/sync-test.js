// Two "devices" syncing through a stand-in Dropbox. Run: node sync-test.js
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const SRC = fs.readFileSync(__dirname + '/../ext/sync.js', 'utf8');

// ---- Fake Dropbox (shared by both devices) ----
const files = new Map(); let revN = 0;
const calls = [];
async function fakeFetch(url, opt = {}) {
  const h = opt.headers || {};
  const resp = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const arg = h['Dropbox-API-Arg'] ? JSON.parse(h['Dropbox-API-Arg']) : null;
  if (/[^\x00-\x7f]/.test(h['Dropbox-API-Arg'] || '')) throw new Error('non-ascii header');
  assert.ok(url.includes('oauth2/token') || h.Authorization === 'Bearer T', 'auth header');
  const p = url.replace(/^https:\/\/[^/]+\/2/, '');
  calls.push(p);
  if (url.includes('oauth2/token')) return resp(200, { access_token: 'T', expires_in: 14400 });
  if (p === '/files/list_folder') {
    const dir = JSON.parse(opt.body).path.toLowerCase() + '/';
    const entries = [...files].filter(([path]) => path.startsWith(dir)).map(([path, f]) => ({ '.tag': 'file', name: path.split('/').pop(), path_lower: path, rev: f.rev }));
    return resp(200, { entries, has_more: false, cursor: 'c' });
  }
  if (p === '/files/upload') { const rev = 'r' + (++revN); files.set(arg.path.toLowerCase(), { body: opt.body, rev }); return resp(200, { rev }); }
  if (p === '/files/download') { const f = files.get(arg.path.toLowerCase()); return f ? { ok: true, status: 200, json: async () => JSON.parse(f.body) } : resp(409, { error_summary: 'path/not_found/' }); }
  if (p === '/files/delete_v2') { const b = JSON.parse(opt.body); if (!files.delete(b.path.toLowerCase())) return resp(409, { error_summary: 'path_lookup/not_found/' }); return resp(200, {}); }
  return resp(400, { error_summary: 'unknown ' + p });
}

function device(name) {
  const data = { dropbox: { refresh: 'R', access: 'T', expires: Date.now() + 1e7 }, recipes: [], syncedIds: [], deletedIds: [] };
  const chrome = { storage: { local: {
    get: async (k) => { const keys = typeof k === 'string' ? [k] : k; const o = {}; keys.forEach(x => { if (data[x] !== undefined) o[x] = JSON.parse(JSON.stringify(data[x])); }); return o; },
    set: async (o) => { Object.assign(data, JSON.parse(JSON.stringify(o))); }
  } } };
  const ctx = { chrome, fetch: fakeFetch, URL, URLSearchParams, TextEncoder, crypto: require('crypto').webcrypto, btoa, console };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../ext/store.js', 'utf8'), ctx); vm.runInContext(SRC, ctx);
  return { name, data, syncLists: () => ctx.SnagSync.syncLists(), sync: () => ctx.SnagSync.sync(), markDeleted: (id) => ctx.SnagSync.markDeleted(id) };
}

const mk = (id, title, t) => ({ id, title, ingredients: ['1 egg'], steps: [{ text: 'Cook', section: '' }], addedAt: t, updatedAt: t, cooked: 0 });

(async () => {
  const A = device('laptop'), B = device('phone');
  A.data.recipes = [mk('r1', 'Banana Bread', '2026-11-27T10:00:00Z'), mk('r2', 'Crème brûlée', '2026-11-27T11:00:00Z')];
  let r = await A.sync();
  assert.strictEqual(r.up, 2); assert.strictEqual(files.size, 2);

  r = await B.sync();
  assert.strictEqual(r.down, 2); assert.strictEqual(B.data.recipes.length, 2);
  assert.ok(B.data.recipes.find(x => x.title === 'Crème brûlée'), 'unicode title survives');

  // Edit on B, sync B then A.
  const b1 = B.data.recipes.find(x => x.id === 'r1'); b1.cooked = 3; b1.updatedAt = '2026-11-27T12:00:00Z';
  r = await B.sync(); assert.strictEqual(r.up, 1);
  r = await A.sync(); assert.strictEqual(r.down, 1);
  assert.strictEqual(A.data.recipes.find(x => x.id === 'r1').cooked, 3);

  // Nothing changed: nothing moves.
  r = await A.sync(); assert.deepStrictEqual([r.up, r.down, r.gone], [0, 0, 0]);

  // New snag on A; delete r2 on B.
  A.data.recipes.unshift(mk('r3', 'Fish Tacos', '2026-11-27T13:00:00Z'));
  B.data.recipes = B.data.recipes.filter(x => x.id !== 'r2'); await B.markDeleted('r2');
  await A.sync(); await B.sync(); await A.sync();
  assert.deepStrictEqual(A.data.recipes.map(x => x.id).sort(), ['r1', 'r3']);
  assert.deepStrictEqual(B.data.recipes.map(x => x.id).sort(), ['r1', 'r3']);
  assert.deepStrictEqual([...files.keys()].filter(k => k.startsWith('/recipes/')).sort(), ['/recipes/r1.json', '/recipes/r3.json']);

  // Both edit the same recipe: newest edit wins on both.
  A.data.recipes.find(x => x.id === 'r3').cooked = 1; A.data.recipes.find(x => x.id === 'r3').updatedAt = '2026-11-27T14:00:00Z';
  B.data.recipes.find(x => x.id === 'r3').cooked = 2; B.data.recipes.find(x => x.id === 'r3').updatedAt = '2026-11-27T15:00:00Z';
  await A.sync(); await B.sync(); await A.sync();
  assert.strictEqual(A.data.recipes.find(x => x.id === 'r3').cooked, 2);
  assert.strictEqual(B.data.recipes.find(x => x.id === 'r3').cooked, 2);

  // Same page snagged on both devices: one copy survives everywhere.
  A.data.recipes.unshift({ ...mk('r4', 'Pad Thai', '2026-11-27T16:00:00Z'), url: 'https://x.com/pad-thai' });
  B.data.recipes.unshift({ ...mk('r5', 'Pad Thai', '2026-11-27T16:05:00Z'), url: 'https://x.com/pad-thai/' });
  for (const d of [A, B, A, B]) await d.sync();
  assert.strictEqual(A.data.recipes.filter(x => x.title === 'Pad Thai').length, 1);
  assert.strictEqual(B.data.recipes.filter(x => x.title === 'Pad Thai').length, 1);
  assert.strictEqual([...files.keys()].filter(k => /r4|r5/.test(k)).length, 1);

  // Lists (0.12.0): a family shares one grocery list, plan and pantry through the same Dropbox.
  const at = (m) => `2026-12-09T12:${String(m).padStart(2, '0')}:00Z`;
  A.data.grocery = { picks: [{ id: 'r1', factor: 1 }], ticked: [], extra: ['paper towels'], updatedAt: at(1) };
  A.data.pantry = { items: ['Rice'], updatedAt: at(1) };
  await A.syncLists(); await B.syncLists();
  assert.deepStrictEqual(B.data.grocery.extra, ['paper towels']);
  assert.deepStrictEqual(B.data.pantry.items, ['Rice']);
  // Both change the list at once: nothing is lost.
  A.data.grocery = { ...A.data.grocery, ticked: ['egg|count'], updatedAt: at(5) };
  B.data.grocery = { ...B.data.grocery, extra: ['paper towels', 'milk'], updatedAt: at(6) };
  await A.syncLists(); await B.syncLists(); await A.syncLists();
  for (const d of [A, B]) { assert.deepStrictEqual(d.data.grocery.ticked, ['egg|count']); assert.deepStrictEqual(d.data.grocery.extra.sort(), ['milk', 'paper towels']); }
  // Nothing changed: no uploads.
  const before = calls.filter(c => c === '/files/upload').length;
  await A.syncLists(); await B.syncLists();
  assert.strictEqual(calls.filter(c => c === '/files/upload').length, before);
  // A meal plan made on the phone shows on the computer with a full sync.
  B.data.plan = { days: { '2026-12-14': ['r1'] }, updatedAt: at(9) };
  await B.sync(); await A.sync();
  assert.deepStrictEqual(A.data.plan.days, { '2026-12-14': ['r1'] });

  // Bookkeeping fields never reach Dropbox.
  for (const f of files.values()) assert.ok(!/_rev|_syncedAt/.test(f.body));
  console.log('sync tests passed;', calls.length, 'Dropbox calls');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
