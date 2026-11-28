// Import Recipe App (Snag) — phone/web version.
// Gives the shared Snag code the same "chrome.storage.local" it uses in the extension,
// kept in this browser's IndexedDB.
(() => {
  const DB = 'snag', STORE = 'kv';
  const listeners = [];
  const cache = new Map();
  const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('snag-storage') : null;

  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const dbp = open();
  const readAll = async () => {
    const db = await dbp;
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, 'readonly').objectStore(STORE);
      const keys = t.getAllKeys(), vals = t.getAll();
      vals.onsuccess = () => res(keys.result.map((k, i) => [k, vals.result[i]]));
      vals.onerror = () => rej(vals.error);
    });
  };
  let ready = readAll().then(rows => rows.forEach(([k, v]) => cache.set(k, v)));

  const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const emit = (changes) => setTimeout(() => listeners.forEach(fn => { try { fn(changes, 'local'); } catch (e) { console.error(e); } }), 0);

  async function get(k) {
    await ready;
    const keys = k == null ? [...cache.keys()] : typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k);
    const out = {};
    keys.forEach(x => { if (cache.has(x)) out[x] = clone(cache.get(x)); });
    return out;
  }

  async function set(o) {
    await ready;
    const changes = {};
    for (const [k, v] of Object.entries(o)) {
      changes[k] = { oldValue: clone(cache.get(k)), newValue: clone(v) };
      cache.set(k, clone(v));
    }
    const db = await dbp;
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      for (const k of Object.keys(o)) st.put(cache.get(k), k);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    emit(changes);
    if (chan) chan.postMessage(Object.keys(o));
  }

  // Another tab of Snag changed something: reload those keys and tell the app.
  if (chan) chan.onmessage = async (e) => {
    const before = new Map([...cache]);
    ready = readAll().then(rows => { cache.clear(); rows.forEach(([k, v]) => cache.set(k, v)); });
    await ready;
    const changes = {};
    (e.data || []).forEach(k => { changes[k] = { oldValue: clone(before.get(k)), newValue: clone(cache.get(k)) }; });
    emit(changes);
  };

  // Ask Safari to keep our data (it can clear sites that are not used for a while).
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  window.chrome = window.chrome || {};
  window.chrome.storage = { local: { get, set }, onChanged: { addListener: (fn) => listeners.push(fn) } };
})();
