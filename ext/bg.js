// Import Recipe App (Snag) — background service worker
// Right-click › Add to › Import Recipe App · Snag it!
importScripts('sync.js', 'tags.js', 'store.js');

const MENU_PARENT = 'snag-add-to';
const MENU_SNAG = 'snag-it';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_PARENT, title: 'Add to', contexts: ['page', 'selection', 'image', 'video'] });
    chrome.contextMenus.create({ id: MENU_SNAG, parentId: MENU_PARENT, title: 'Import Recipe App · Snag it!', contexts: ['page', 'selection', 'image', 'video'] });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_SNAG && tab && tab.id != null) snag(tab, info);
});

chrome.action.onClicked.addListener(() => openApp());

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'snag-open') openApp(msg.id);
});

async function openApp(id) {
  const url = chrome.runtime.getURL('app.html') + (id ? '#r=' + encodeURIComponent(id) : '');
  const base = chrome.runtime.getURL('app.html');
  const tabs = await chrome.tabs.query({});
  const open = tabs.find(t => t.url && t.url.startsWith(base));
  if (open) {
    await chrome.tabs.update(open.id, { url, active: true });
    if (open.windowId != null) chrome.windows.update(open.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
}

async function snag(tab, info) {
  const target = { tabId: tab.id };
  // 1. The hand starts reaching down right away.
  try {
    await chrome.scripting.executeScript({ target, files: ['sound.js', 'overlay.js'] });
  } catch (e) {
    // Pages like the Chrome Web Store or chrome:// can't be scripted.
    return;
  }
  // 2. Sift the recipe out of the page.
  let result = null;
  try {
    await chrome.scripting.executeScript({ target, files: ['sifter.js'] });
    // Videos (YouTube, TikTok, Instagram): the recipe is in the description, the steps maybe in the captions.
    const [res] = await chrome.scripting.executeScript({
      target,
      func: (sel) => (window.__snagIsVideo() ? window.__snagVideo(sel) : window.__snagSift(sel)),
      args: [info && info.selectionText ? info.selectionText : '']
    });
    result = res && res.result;
  } catch (e) {
    result = null;
  }
  // 3. Save it and finish the animation.
  let saved = null, existed = false;
  if (result && result.ingredients && result.ingredients.length && result.steps && result.steps.length) {
    ({ saved, existed } = await self.SnagStore.saveRecipe(result));
  } else if (result && ((result.ingredients && result.ingredients.length) || (result.steps && result.steps.length))) {
    ({ saved, existed } = await self.SnagStore.saveRecipe(result)); // partial is still worth keeping
  }
  await chrome.scripting.executeScript({
    target,
    func: (payload) => window.__snagFinish && window.__snagFinish(payload),
    args: [saved ? {
      ok: true, existed, id: saved.id, title: saved.title,
      ingredients: saved.ingredients.length, steps: saved.steps.length,
      skippedWords: result.stats ? result.stats.skippedWords : 0,
      ads: result.stats ? result.stats.ads : 0,
      partial: !(saved.ingredients.length && saved.steps.length)
    } : { ok: false }]
  }).catch(() => {});
  // A happy moment for the Buy me a coffee cup (RCP-033): just the time, kept on this computer.
  if (saved) await chrome.storage.local.set({ coffeeSnagAt: Date.now() });
  if (saved) await self.SnagSync.sync();
}

// Exposed for testing from the service worker console.
self.snag = snag;

// Reply alerts (RCP-026): the support desk pushes "Reply to SUP-0012" when Snag support answers a ticket.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(Promise.all([
    self.registration.showNotification('Snag support replied', { body: d.no ? `Click to see the reply to ${d.no}.` : 'Click to see the reply.', tag: d.no || 'snag-reply', icon: 'img/icon128.png', data: d }),
    chrome.action.getBadgeText({}).then(t => chrome.action.setBadgeText({ text: String((parseInt(t, 10) || 0) + 1) })),
    chrome.action.setBadgeBackgroundColor({ color: '#ff3d8b' }),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const no = (e.notification.data && e.notification.data.no) || '';
  e.waitUntil(openAt(no ? '#ticket=' + encodeURIComponent(no) : '#tickets'));
});
async function openAt(hash) {
  const base = chrome.runtime.getURL('app.html');
  const open = (await chrome.tabs.query({})).find(t => t.url && t.url.startsWith(base));
  if (open) { await chrome.tabs.update(open.id, { url: base + hash, active: true }); if (open.windowId != null) chrome.windows.update(open.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: base + hash });
}
