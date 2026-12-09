// Import Recipe App (Snag) — Dropbox sync.
// Each recipe is one JSON file in the app's own Dropbox folder: Apps/<app name>/recipes/<id>.json
// Sign-in uses OAuth with PKCE, so no password or app secret is ever stored.
(() => {
  const APP_KEY = 'wspvffoffbqpb3b';
  const DIR = '/recipes';
  const API = 'https://api.dropboxapi.com/2';
  const CONTENT = 'https://content.dropboxapi.com/2';
  const g = typeof self !== 'undefined' ? self : window;
  let fetchFn = (...a) => fetch(...a); // swappable for tests

  const store = {
    get: (k) => chrome.storage.local.get(k),
    set: (o) => chrome.storage.local.set(o)
  };

  // ---------- Sign-in ----------
  const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function connect() {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const inExtension = !!(g.chrome && chrome.identity && chrome.identity.launchWebAuthFlow);
    const redirect = inExtension ? chrome.identity.getRedirectURL() : location.origin + location.pathname;
    const url = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
      client_id: APP_KEY, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
      redirect_uri: redirect, token_access_type: 'offline', state
    });
    if (!inExtension) {
      // Phone/web: go to Dropbox, which sends us back here with ?code=…
      sessionStorage.setItem('snag-oauth', JSON.stringify({ verifier, state, redirect, hash: location.hash }));
      location.assign(url);
      return new Promise(() => {});
    }
    const back = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
    const q = new URL(back).searchParams;
    if (q.get('state') !== state) throw new Error('Sign-in was interrupted. Please try again.');
    if (!q.get('code')) throw new Error(q.get('error_description') || 'Dropbox sign-in was cancelled.');
    return finishCode(q.get('code'), verifier, redirect);
  }

  // Phone/web: call on page load. Returns true if we just came back from Dropbox.
  async function finishRedirect() {
    const q = new URLSearchParams(location.search);
    const saved = JSON.parse(sessionStorage.getItem('snag-oauth') || 'null');
    if (!q.get('code') && !q.get('error')) return { back: false };
    sessionStorage.removeItem('snag-oauth');
    history.replaceState(null, '', location.pathname + ((saved && saved.hash) || ''));
    if (!saved || q.get('state') !== saved.state) return { back: true, error: 'Sign-in was interrupted. Please try again.' };
    if (!q.get('code')) return { back: true, error: q.get('error_description') || 'Dropbox sign-in was cancelled.' };
    try { const r = await finishCode(q.get('code'), saved.verifier, saved.redirect); return { back: true, ...r }; }
    catch (e) { return { back: true, error: e.message || 'Dropbox sign-in failed.' }; }
  }

  async function finishCode(code, verifier, redirect) {
    const tok = await tokenRequest({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect });
    let account = '';
    try {
      const me = await rpc('/users/get_current_account', null, tok.access_token);
      account = (me.name && me.name.display_name) || me.email || '';
    } catch (e) { /* the app folder permission alone may not allow this; that's fine */ }
    await store.set({ dropbox: { refresh: tok.refresh_token, access: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000, account, connectedAt: new Date().toISOString() }, syncedIds: [], deletedIds: [], docSync: {} });
    return sync();
  }

  async function disconnect() {
    const { dropbox } = await store.get('dropbox');
    if (dropbox && dropbox.access) { try { await rpc('/auth/token/revoke', null, dropbox.access); } catch (e) {} }
    await store.set({ dropbox: null, syncState: null, syncedIds: [], deletedIds: [], docSync: {} });
  }

  async function tokenRequest(params) {
    const res = await fetchFn('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...params, client_id: APP_KEY })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error_description || 'Dropbox sign-in failed.');
    return j;
  }

  async function accessToken() {
    const { dropbox } = await store.get('dropbox');
    if (!dropbox || !dropbox.refresh) return null;
    if (dropbox.access && Date.now() < dropbox.expires) return dropbox.access;
    const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: dropbox.refresh });
    const next = { ...dropbox, access: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000 };
    await store.set({ dropbox: next });
    return next.access;
  }

  // ---------- Dropbox calls ----------
  const asciiJson = (o) => JSON.stringify(o).replace(/[\u007f-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

  async function rpc(path, body, token) {
    const res = await fetchFn(API + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : null
    });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch (e) {}
    if (!res.ok) { const err = new Error((j && j.error_summary) || text || ('Dropbox error ' + res.status)); err.status = res.status; err.summary = j && j.error_summary; throw err; }
    return j;
  }

  async function listRemote(token) {
    const out = [];
    let r;
    try { r = await rpc('/files/list_folder', { path: DIR, recursive: false }, token); }
    catch (e) { if (e.summary && /not_found/.test(e.summary)) return out; throw e; }
    for (;;) {
      r.entries.filter(e => e['.tag'] === 'file' && /\.json$/.test(e.name)).forEach(e => out.push({ id: e.name.replace(/\.json$/, ''), rev: e.rev, path: e.path_lower }));
      if (!r.has_more) break;
      r = await rpc('/files/list_folder/continue', { cursor: r.cursor }, token);
    }
    return out;
  }

  async function download(token, id) {
    const res = await fetchFn(CONTENT + '/files/download', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': asciiJson({ path: `${DIR}/${id}.json` }) }
    });
    if (!res.ok) throw new Error('Could not download ' + id);
    return res.json();
  }

  async function upload(token, recipe) {
    const res = await fetchFn(CONTENT + '/files/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': asciiJson({ path: `${DIR}/${recipe.id}.json`, mode: 'overwrite', mute: true }) },
      body: JSON.stringify(recipe)
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error_summary || 'Could not upload ' + recipe.id);
    return j.rev;
  }

  async function remove(token, id) {
    try { await rpc('/files/delete_v2', { path: `${DIR}/${id}.json` }, token); }
    catch (e) { if (!(e.summary && /not_found/.test(e.summary))) throw e; }
  }

  // ---------- The sync ----------
  const stamp = (r) => Date.parse(r.updatedAt || r.addedAt || 0) || 0;
  // What travels to Dropbox: the recipe without this device's bookkeeping.
  const portable = (r) => { const c = { ...r }; delete c._rev; delete c._syncedAt; return c; };

  async function runSync() {
    const token = await accessToken();
    if (!token) return { connected: false };
    const data = await store.get(['recipes', 'syncedIds', 'deletedIds']);
    let recipes = data.recipes || [];
    const synced = new Set(data.syncedIds || []);
    const deleted = new Set(data.deletedIds || []);
    let up = 0, down = 0, gone = 0;

    // 1. Deletes made on this device.
    for (const id of deleted) { await remove(token, id); synced.delete(id); gone++; }

    const remote = await listRemote(token);
    const remoteById = new Map(remote.filter(f => !deleted.has(f.id)).map(f => [f.id, f]));
    const localById = new Map(recipes.map(r => [r.id, r]));

    // 2. Files in Dropbox.
    for (const [id, f] of remoteById) {
      const local = localById.get(id);
      if (!local) {
        const r = await download(token, id);
        if (r && r.id === id && r.title) { r._rev = f.rev; r._syncedAt = stamp(r); localById.set(id, r); down++; }
        continue;
      }
      if (local._rev === f.rev) {
        if (stamp(local) > (local._syncedAt || 0)) { local._rev = await upload(token, portable(local)); local._syncedAt = stamp(local); up++; }
        continue;
      }
      // Changed in Dropbox since we last saw it.
      const r = await download(token, id);
      if (stamp(local) > stamp(r) && stamp(local) > (local._syncedAt || 0)) {
        local._rev = await upload(token, portable(local)); local._syncedAt = stamp(local); up++;
      } else {
        r._rev = f.rev; r._syncedAt = stamp(r); localById.set(id, r); down++;
      }
    }

    // 3. Recipes only on this device.
    for (const [id, local] of [...localById]) {
      if (remoteById.has(id)) continue;
      if (synced.has(id)) { localById.delete(id); gone++; continue; } // deleted on another device
      local._rev = await upload(token, portable(local)); local._syncedAt = stamp(local); up++;
    }

    // Keep the newest first, like the Sticker Book shows.
    recipes = [...localById.values()].sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    // Don't clobber a snag that landed while we were syncing.
    const latest = (await store.get('recipes')).recipes || [];
    const known = new Set([...localById.keys(), ...(data.recipes || []).map(r => r.id)]);
    const arrived = latest.filter(r => !known.has(r.id));
    let finalList = [...arrived, ...recipes];
    // The same page snagged on two devices: keep one, delete the other next time round.
    const drop = g.SnagStore ? g.SnagStore.duplicates(finalList) : [];
    if (drop.length) finalList = finalList.filter(r => !drop.includes(r.id));
    await store.set({
      recipes: finalList,
      syncedIds: [...localById.keys()],
      deletedIds: drop,
      syncState: { at: new Date().toISOString(), up, down, gone, error: '' }
    });
    await syncDocs(token);
    return { connected: true, up, down, gone };
  }

  // ---------- Lists (RCP-036/040/043) ----------
  // The meal plan, pantry and grocery list are one file each in Apps/<app>/lists/. Everyone signed in
  // to the same Dropbox sees the same lists, so a family shares one grocery list.
  const DOCS = ['plan', 'pantry', 'grocery'];
  const LDIR = '/lists';
  const uniq = (a) => [...new Set(a)];
  // Both sides changed: keep everything from both (a tick or an item is never lost).
  function mergeDoc(key, a, b) {
    const newer = Date.parse(a.updatedAt || 0) >= Date.parse(b.updatedAt || 0) ? a : b;
    if (key === 'grocery') {
      const picks = [...(a.picks || [])]; (b.picks || []).forEach(p => { if (!picks.some(x => x.id === p.id)) picks.push(p); });
      return { ...newer, picks, ticked: uniq([...(a.ticked || []), ...(b.ticked || [])]), extra: uniq([...(a.extra || []), ...(b.extra || [])]) };
    }
    if (key === 'pantry') {
      const items = [...(a.items || [])]; (b.items || []).forEach(i => { if (!items.some(x => x.toLowerCase() === i.toLowerCase())) items.push(i); });
      return { ...newer, items };
    }
    if (key === 'plan') {
      const A = a.days || {}, B = b.days || {}, days = {};
      for (const d of new Set([...Object.keys(A), ...Object.keys(B)])) days[d] = uniq([...(A[d] || []), ...(B[d] || [])]);
      return { ...newer, days };
    }
    return newer;
  }
  async function syncDocs(token) {
    const data = await store.get([...DOCS, 'docSync']);
    const seen = data.docSync || {};
    let remote = [];
    try { remote = (await rpc('/files/list_folder', { path: LDIR }, token)).entries || []; }
    catch (e) { if (!(e.summary && /not_found/.test(e.summary))) throw e; }
    const out = {}; let changed = false;
    for (const key of DOCS) {
      const local = data[key] || null;
      const f = remote.find(e => e.name === key + '.json');
      const s = seen[key] || {};
      const localDirty = local && Date.parse(local.updatedAt || 0) > (s.at || 0);
      let next = null;
      if (f && f.rev !== s.rev) {
        const res = await fetchFn(CONTENT + '/files/download', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': asciiJson({ path: `${LDIR}/${key}.json` }) } });
        const theirs = res.ok ? await res.json().catch(() => null) : null;
        if (theirs && typeof theirs === 'object') {
          next = localDirty ? mergeDoc(key, local, theirs) : theirs;
          if (localDirty) next.updatedAt = new Date().toISOString();
          out[key] = next; changed = true;
          seen[key] = { rev: f.rev, at: Date.parse(next.updatedAt || 0) };
          if (!localDirty) continue;
        }
      } else if (!localDirty) continue;
      const doc = next || local;
      if (!doc) continue;
      const res = await fetchFn(CONTENT + '/files/upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': asciiJson({ path: `${LDIR}/${key}.json`, mode: 'overwrite', mute: true }) },
        body: JSON.stringify(doc)
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { seen[key] = { rev: j.rev, at: Date.parse(doc.updatedAt || 0) }; changed = true; }
    }
    if (changed) await store.set({ ...out, docSync: seen });
  }
  // Just the lists, quickly: used every few seconds while the grocery list is open.
  async function syncLists() {
    const go = async () => { try { const t = await accessToken(); if (t) await syncDocs(t); return true; } catch (e) { return false; } };
    if (g.navigator && g.navigator.locks) return g.navigator.locks.request('snag-dropbox-sync', go);
    return go();
  }
  let soonTimer = null;
  const soon = () => { clearTimeout(soonTimer); soonTimer = setTimeout(syncLists, 1500); };

  async function sync() {
    const go = async () => {
      try { return await runSync(); }
      catch (e) {
        const msg = e.status === 401 ? 'Dropbox sign-in expired. Connect again.' : (e.message || 'Sync failed.');
        if (e.status === 401) await store.set({ dropbox: null });
        await store.set({ syncState: { at: new Date().toISOString(), error: msg } });
        return { connected: e.status !== 401, error: msg };
      }
    };
    if (g.navigator && g.navigator.locks) return g.navigator.locks.request('snag-dropbox-sync', go);
    return go();
  }

  // Record a delete so the next sync removes it from Dropbox too.
  async function markDeleted(id) {
    const { deletedIds = [] } = await store.get('deletedIds');
    if (!deletedIds.includes(id)) deletedIds.push(id);
    await store.set({ deletedIds });
  }

  g.SnagSync = { connect, finishRedirect, disconnect, sync, syncLists, soon, mergeDoc, markDeleted, _setFetch: (f) => { fetchFn = f; } };
})();
