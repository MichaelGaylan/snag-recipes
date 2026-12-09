// Snag it — reads the recipe on this page and opens it in your Sticker Book.
// The first line starts with: // Snag it. The last line is: // end of Snag it
// The recipe goes to Snag through the clipboard: Copy to Clipboard, then Open URLs x-safari-https://michaelgaylan.github.io/snag-recipes/#paste
(function () {
try {
// Import Recipe App (Snag) — the recipe sifter.
// Runs inside the page. Order: schema.org Recipe data (JSON-LD), then microdata,
// then a best guess from the page's headings and lists, then the user's selection.
(() => {
  if (window.__snagSift) return;

  const clean = (s) => {
    if (s == null) return '';
    s = String(s);
    if (/[<&]/.test(s)) {
      const d = new DOMParser().parseFromString('<!doctype html><body>' + s, 'text/html');
      s = d.body.textContent || '';
    }
    return s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  };

  const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

  const typeIs = (node, t) => asArray(node && node['@type']).some(v => String(v).toLowerCase() === t.toLowerCase());

  function findRecipeNode(data) {
    const stack = asArray(data);
    while (stack.length) {
      const n = stack.shift();
      if (!n || typeof n !== 'object') continue;
      if (typeIs(n, 'Recipe')) return n;
      if (n['@graph']) stack.push(...asArray(n['@graph']));
      if (n.mainEntity) stack.push(...asArray(n.mainEntity));
      if (Array.isArray(n)) stack.push(...n);
    }
    return null;
  }

  function imageOf(img) {
    const first = asArray(img)[0];
    if (!first) return '';
    if (typeof first === 'string') return first;
    return first.url || first.contentUrl || '';
  }

  function stepsFrom(instr) {
    const out = [];
    const walk = (x, section) => {
      if (x == null) return;
      if (typeof x === 'string') {
        const t = clean(x);
        if (!t) return;
        // A single long string: split it into sentences-ish steps by line breaks or numbers.
        const parts = String(x).split(/\n+|\r+|(?:^|\s)(?=\d+[.)]\s)/).map(clean).filter(Boolean);
        (parts.length > 1 ? parts : [t]).forEach(p => out.push({ text: p.replace(/^\d+[.)]\s*/, ''), section }));
        return;
      }
      if (Array.isArray(x)) { x.forEach(y => walk(y, section)); return; }
      if (typeof x === 'object') {
        if (typeIs(x, 'HowToSection')) {
          const name = clean(x.name);
          walk(x.itemListElement || x.steps, name || section);
          return;
        }
        if (x.itemListElement) { walk(x.itemListElement, section); return; }
        const t = clean(x.text || x.name || x.description);
        if (t) out.push({ text: t, section });
      }
    };
    walk(instr, '');
    return out;
  }

  function servingsFrom(yields) {
    for (const y of yields) if (/^\d+(\.\d+)?$/.test(y)) return +y;
    for (const y of yields) { const m = y.match(/(\d+)\s*(servings?|people|persons?|portions?|slices|pieces|serves)/i) || y.match(/(?:serves|makes|yield[s]?)\s*:?\s*(\d+)/i); if (m) return +m[1]; }
    for (const y of yields) { const m = y.match(/\d+/); if (m) return +m[0]; }
    return null;
  }

  function fromRecipeNode(n) {
    const yields = asArray(n.recipeYield).map(y => clean(String(y))).filter(Boolean);
    const yieldStr = yields.slice().sort((a, b) => b.length - a.length)[0] || '';
    return {
      title: clean(n.name),
      description: clean(n.description),
      image: imageOf(n.image),
      author: clean(asArray(n.author).map(a => (typeof a === 'string' ? a : a && a.name)).filter(Boolean).join(', ')),
      yield: yieldStr,
      servings: servingsFrom(yields),
      prepTime: n.prepTime || '',
      cookTime: n.cookTime || '',
      totalTime: n.totalTime || '',
      category: clean(asArray(n.recipeCategory).join(', ')),
      keywords: clean(asArray(n.keywords).join(', ')).slice(0, 300),
      diet: clean(asArray(n.suitableForDiet).map(d => String(d).replace(/^https?:\/\/schema\.org\//, '').replace(/Diet$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ')),
      cuisine: clean(asArray(n.recipeCuisine).join(', ')),
      ingredients: asArray(n.recipeIngredient || n.ingredients).map(clean).filter(Boolean),
      steps: stepsFrom(n.recipeInstructions),
      nutrition: nutritionFrom(n.nutrition)
    };
  }

  // Nutrition the site printed (RCP-041): schema.org NutritionInformation, per serving.
  const NUTR = { calories: 'calories', proteinContent: 'protein', fatContent: 'fat', saturatedFatContent: 'satFat', carbohydrateContent: 'carbs', fiberContent: 'fiber', sugarContent: 'sugar', sodiumContent: 'sodium' };
  function nutritionFrom(n) {
    n = asArray(n)[0];
    if (!n || typeof n !== 'object') return null;
    const out = {};
    for (const [k, f] of Object.entries(NUTR)) {
      const v = clean(asArray(n[k])[0]);
      const m = v.match(/[\d.,]+/);
      if (!m) continue;
      let x = parseFloat(m[0].replace(',', '.'));
      if (isNaN(x)) continue;
      if (f === 'sodium' && /\bg\b/i.test(v) && !/mg/i.test(v)) x *= 1000; // grams of sodium → mg
      if (f === 'calories' && /kj/i.test(v) && !/kcal|cal/i.test(v)) x /= 4.184;
      out[f] = Math.round(x * 10) / 10;
    }
    if (out.calories == null && out.protein == null) return null;
    out.servingSize = clean(n.servingSize).slice(0, 60);
    return out;
  }

  function fromJsonLd() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(s.textContent); } catch (e) {
        try { data = JSON.parse(s.textContent.replace(/[\u0000-\u001f]+/g, ' ')); } catch (e2) { continue; }
      }
      const node = findRecipeNode(data);
      if (node) {
        const r = fromRecipeNode(node);
        // A recipe a friend shared by Snag link (RCP-010): keep the original page as its source.
        if (r && /^#see=/.test(location.hash || '') && /^https?:/.test(String(node.url || ''))) {
          r.sourceUrl = String(node.url); r.sourceSite = clean(node.publisher && node.publisher.name);
        }
        return r;
      }
    }
    return null;
  }

  function fromMicrodata() {
    const root = document.querySelector('[itemtype*="schema.org/Recipe" i]');
    if (!root) return null;
    const prop = (name) => [...root.querySelectorAll('[itemprop~="' + name + '"]')];
    const val = (el) => clean(el.getAttribute('content') || el.getAttribute('src') || el.textContent);
    const steps = [];
    prop('recipeInstructions').forEach(el => {
      const lis = el.querySelectorAll('li');
      if (lis.length) lis.forEach(li => steps.push({ text: clean(li.textContent), section: '' }));
      else stepsFrom(el.innerText || el.textContent).forEach(s => steps.push(s));
    });
    return {
      title: prop('name')[0] ? val(prop('name')[0]) : '',
      image: prop('image')[0] ? val(prop('image')[0]) : '',
      yield: prop('recipeYield')[0] ? val(prop('recipeYield')[0]) : '',
      servings: prop('recipeYield')[0] ? servingsFrom([val(prop('recipeYield')[0])]) : null,
      prepTime: prop('prepTime')[0] ? (prop('prepTime')[0].getAttribute('content') || prop('prepTime')[0].getAttribute('datetime') || '') : '',
      cookTime: prop('cookTime')[0] ? (prop('cookTime')[0].getAttribute('content') || prop('cookTime')[0].getAttribute('datetime') || '') : '',
      totalTime: prop('totalTime')[0] ? (prop('totalTime')[0].getAttribute('content') || prop('totalTime')[0].getAttribute('datetime') || '') : '',
      ingredients: [...prop('recipeIngredient'), ...prop('ingredients')].map(val).filter(Boolean),
      steps: steps.filter(s => s.text)
    };
  }

  const ING_HEAD = /^(ingredients?|what you('|’)ll need|you('|’)ll need|shopping list)\b/i;
  const STEP_HEAD = /^(instructions?|directions?|method|steps|preparation|how to make( it)?)\b/i;

  function listAfter(head) {
    // Walk forward through the document from the heading to the next list(s), stopping at the next heading of same or higher rank.
    const rank = /^H[1-6]$/.test(head.tagName) ? +head.tagName[1] : 7;
    const items = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    walker.currentNode = head;
    let n, guard = 0;
    while ((n = walker.nextNode()) && guard++ < 4000) {
      if (/^H[1-6]$/.test(n.tagName) && +n.tagName[1] <= rank && items.length) break;
      if ((ING_HEAD.test(clean(n.textContent)) || STEP_HEAD.test(clean(n.textContent))) && /^H[1-6]$/.test(n.tagName) && items.length) break;
      if (n.tagName === 'LI' && !n.querySelector('li')) {
        const t = clean(n.textContent);
        if (t && t.length < 600) items.push(t);
      }
      if (items.length > 80) break;
    }
    return items;
  }

  function fromHeadings() {
    const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,strong,b,p')].filter(h => clean(h.textContent).length < 60);
    const ingHead = heads.find(h => ING_HEAD.test(clean(h.textContent)));
    const stepHead = heads.find(h => STEP_HEAD.test(clean(h.textContent)));
    if (!ingHead && !stepHead) return null;
    const ingredients = ingHead ? listAfter(ingHead) : [];
    let steps = stepHead ? listAfter(stepHead) : [];
    if (stepHead && !steps.length) {
      // Steps written as paragraphs.
      let el = stepHead.nextElementSibling, guard = 0;
      while (el && guard++ < 40 && !/^H[1-6]$/.test(el.tagName)) {
        const t = clean(el.textContent);
        if (el.tagName === 'P' && t.length > 15) steps.push(t);
        el = el.nextElementSibling;
      }
    }
    const ingSet = new Set(ingredients);
    steps = steps.filter(s => !ingSet.has(s));
    const h1 = document.querySelector('h1');
    const og = document.querySelector('meta[property="og:image"]');
    return {
      title: clean(h1 ? h1.textContent : document.title),
      image: og ? og.content : '',
      ingredients,
      steps: steps.map(t => ({ text: t.replace(/^(step\s*)?\d+[.):]?\s*/i, ''), section: '' }))
    };
  }

  const QTY_START = /^([\d¼½¾⅓⅔⅛⅜⅝⅞]|a |an |one |two |three |pinch|dash|handful|salt|pepper)/i;

  function fromSelection(text) {
    const lines = text.split(/\n+/).map(clean).filter(Boolean);
    if (lines.length < 2) return null;
    const ingredients = [], steps = [];
    let mode = '';
    for (const l of lines) {
      if (ING_HEAD.test(l) && l.length < 40) { mode = 'i'; continue; }
      if (STEP_HEAD.test(l) && l.length < 40) { mode = 's'; continue; }
      if (mode === 'i' || (!mode && QTY_START.test(l) && l.length < 90)) ingredients.push(l.replace(/^[•\-*▢□]\s*/, ''));
      else steps.push({ text: l.replace(/^(step\s*)?\d+[.):]?\s*/i, ''), section: '' });
    }
    return { title: clean(document.title), ingredients, steps };
  }

  function stats(recipe) {
    const pageWords = (document.body.innerText || '').split(/\s+/).filter(Boolean).length;
    const recipeWords = [recipe.title, ...(recipe.ingredients || []), ...(recipe.steps || []).map(s => s.text)].join(' ').split(/\s+/).filter(Boolean).length;
    const adSel = 'ins.adsbygoogle, [id^="google_ads"], [id*="div-gpt-ad"], [class*="ad-slot"], [class*="adslot"], [data-ad-slot], [data-ad-unit], [class*="advert"], iframe[src*="doubleclick"], iframe[src*="googlesyndication"], iframe[id*="google_ads"]';
    let ads = 0;
    try {
      const seen = new Set();
      document.querySelectorAll(adSel).forEach(el => {
        // Count outermost ad containers only.
        let p = el.parentElement, nested = false;
        while (p) { if (seen.has(p)) { nested = true; break; } p = p.parentElement; }
        if (!nested) { seen.add(el); ads++; }
      });
    } catch (e) { ads = 0; }
    return { skippedWords: Math.max(0, pageWords - recipeWords), ads };
  }

  function siteName() {
    const m = document.querySelector('meta[property="og:site_name"]');
    return clean(m ? m.content : location.hostname.replace(/^www\./, ''));
  }

  // ---------- Plain text into a recipe (RCP-037/038/039) ----------
  // Used for photos read by the camera, pasted text and video descriptions. Lines that look like
  // amounts are ingredients; numbered or long lines are steps; headings switch between the two.
  const SKIP_HEAD = /^(notes?|tips?|nutrition( facts)?|equipment|storage|serving suggestions?|follow|subscribe|music|links?|shop|affiliate|disclaimer|chapters?|timestamps?)\b/i;
  const JUNK = /(https?:\/\/|www\.|@\w|subscribe|follow (me|us)|link in bio|affiliate|#\w+\s*#\w+|^\d{1,2}:\d{2}\b|patreon|instagram|tiktok|facebook|business inquiries|sponsored|use code)/i;
  const QTY_ANY = /^([\d¼½¾⅓⅔⅛⅜⅝⅞]|a |an |one |two |three |four |five |six |half |pinch|dash|handful|splash|salt\b|pepper\b|zest|juice of)/i;
  const UNIT_WORD = /\b(cups?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|liters?|litres?|cloves?|cans?|sticks?|pinch|slices?|bunch|pieces?)\b/i;
  function textLines(text) {
    return String(text || '').replace(/\r/g, '').replace(/([.!?])\s+(\d{1,2}[.)]\s)/g, '$1\n$2').split(/\n|\s+[•·▪◦]\s+/)
      .filter(l => !JUNK.test(l) || /^\s*[\d¼½¾]/.test(l)).map(l => l.replace(/(^|\s)#[\w-]+/g, ' '))
      .map(l => l.replace(/^[^\p{L}\p{N}¼½¾⅓⅔⅛⅜⅝⅞(]+/u, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  function fromText(text, givenTitle, opts) {
    const wraps = !!(opts && opts.wraps); // photos break long lines in two
    const lines = textLines(text);
    const ingredients = [], steps = [];
    let mode = '', title = '', seenHead = false, servings = null;
    const isStepNum = (l) => /^(step\s*)?\d{1,2}\s*[.):]\s*\S/i.test(l) && !UNIT_WORD.test(l.split(/\s+/).slice(0, 3).join(' '));
    for (let l of lines) {
      if (JUNK.test(l) && !/^[\d¼½¾]/.test(l)) continue;
      const sv = l.match(/^(?:serves|servings|makes|yields?)\s*:?\s*(\d{1,3})\b/i);
      if (sv && l.length < 40 && mode !== 's') { servings = +sv[1]; continue; }
      const head = l.replace(/[:\-–—]+$/, '').trim();
      const rest = l.includes(':') ? l.slice(l.indexOf(':') + 1).trim() : '';
      if (head.length < 40 && ING_HEAD.test(head) || /^ingredients?\s*:/i.test(l)) { mode = 'i'; seenHead = true; if (rest) ingredients.push(rest); continue; }
      if (head.length < 40 && STEP_HEAD.test(head) || /^(instructions|directions|method)\s*:/i.test(l)) { mode = 's'; seenHead = true; if (rest) steps.push(rest); continue; }
      if (head.length < 40 && SKIP_HEAD.test(head)) { mode = 'x'; continue; }
      if (mode === 'x') continue;
      if (/^for the\b.{2,40}:?$/i.test(l) && l.length < 50) { if (mode === 's') steps.push('— ' + l.replace(/:$/, '')); continue; }
      const qty = QTY_ANY.test(l) && l.length < 110;
      if (mode === 'i') {
        // Words from the line above that wrapped onto this one (common in photos).
        if (wraps && ingredients.length && /^[a-z(]/.test(l) && !qty && l.length < 50) { ingredients[ingredients.length - 1] += ' ' + l; continue; }
        if (isStepNum(l) && l.length > 60) { mode = 's'; steps.push(l.replace(/^(step\s*)?\d+\s*[.):]\s*/i, '')); continue; }
        ingredients.push(l); continue;
      }
      if (mode === 's') {
        if (isStepNum(l) || !steps.length || /[.!?)]$/.test(steps[steps.length - 1])) steps.push(l.replace(/^(step\s*)?\d+\s*[.):]\s*/i, ''));
        else steps[steps.length - 1] += ' ' + l;
        continue;
      }
      // No heading yet: guess from the line itself.
      if (!title && !givenTitle && !qty && l.length < 70 && !ingredients.length && !/[.?]$/.test(l)) { title = l; continue; }
      if (qty && (UNIT_WORD.test(l) || l.length < 50)) ingredients.push(l);
      else if (isStepNum(l)) steps.push(l.replace(/^(step\s*)?\d+\s*[.):]\s*/i, ''));
      else if (ingredients.length && l.length > 25) { mode = 's'; steps.push(l); }
    }
    return {
      title: clean(givenTitle || title).slice(0, 120),
      ingredients: ingredients.map(clean).filter(x => x && x.length < 300).slice(0, 120),
      steps: steps.map(t => ({ text: clean(t.replace(/^— /, '')), section: '' })).filter(s => s.text.length > 2).slice(0, 80),
      servings,
      sawHeadings: seenHead
    };
  }
  window.__snagParseText = fromText;

  // ---------- Videos: YouTube, TikTok, Instagram (RCP-038) ----------
  // Most cooking videos put the recipe in the description; the spoken words (captions) can fill in steps.
  const VIDEO_HOST = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)$/i;
  const metaRaw = (doc, k) => { const m = doc.querySelector(`meta[property="${k}"], meta[name="${k}"]`); return m ? String(m.getAttribute('content') || '') : ''; };
  const meta = (doc, k) => clean(metaRaw(doc, k));
  function jsonAfter(src, marker) {
    const i = src.indexOf(marker); if (i < 0) return null;
    const start = src.indexOf('{', i); if (start < 0) return null;
    let depth = 0, inStr = false, q = '';
    for (let j = start; j < src.length; j++) {
      const c = src[j];
      if (inStr) { if (c === '\\') j++; else if (c === q) inStr = false; continue; }
      if (c === '"' || c === "'") { inStr = true; q = c; continue; }
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) { try { return JSON.parse(src.slice(start, j + 1)); } catch (e) { return null; } }
    }
    return null;
  }
  function youtubeId(loc) {
    const u = new URL(loc.href);
    if (/youtu\.be$/.test(u.hostname)) return u.pathname.slice(1);
    const m = u.pathname.match(/\/(shorts|live|embed)\/([\w-]{6,})/);
    return m ? m[2] : u.searchParams.get('v') || '';
  }
  function videoInfo(doc, loc) {
    const host = loc.hostname;
    const info = { kind: '', title: '', text: '', image: meta(doc, 'og:image'), captions: [], fresh: true };
    if (/youtube\.com|youtu\.be/.test(host)) {
      info.kind = 'YouTube';
      const id = youtubeId(loc);
      let pr = null;
      for (const s of doc.querySelectorAll('script:not([src])')) { if (s.textContent.includes('ytInitialPlayerResponse')) { pr = jsonAfter(s.textContent, 'ytInitialPlayerResponse'); if (pr) break; } }
      const vd = pr && pr.videoDetails;
      if (vd && (!id || vd.videoId === id)) {
        info.title = clean(vd.title); info.text = String(vd.shortDescription || '');
        try { info.captions = (pr.captions.playerCaptionsTracklistRenderer.captionTracks || []).map(t => ({ url: t.baseUrl, lang: t.languageCode, auto: t.kind === 'asr' })); } catch (e) {}
      } else {
        info.fresh = !id; // the page moved on to another video without reloading
        const d = doc.querySelector('#description-inline-expander, ytd-text-inline-expander, #description');
        info.text = d ? (d.innerText || d.textContent || '') : meta(doc, 'og:description');
        const h = doc.querySelector('h1.ytd-watch-metadata, #title h1, h1');
        info.title = clean(h ? h.textContent : '') || meta(doc, 'og:title');
      }
      if (id) info.image = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
      info.title = info.title || meta(doc, 'og:title') || clean(doc.title).replace(/ - YouTube$/, '');
      if (!info.text) info.text = metaRaw(doc, 'og:description');
    } else if (/tiktok\.com/.test(host)) {
      info.kind = 'TikTok';
      const s = doc.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__') || doc.getElementById('SIGI_STATE');
      let item = null;
      try {
        const j = JSON.parse(s.textContent);
        item = (j.__DEFAULT_SCOPE__ && j.__DEFAULT_SCOPE__['webapp.video-detail'] && j.__DEFAULT_SCOPE__['webapp.video-detail'].itemInfo.itemStruct) || (j.ItemModule && Object.values(j.ItemModule)[0]);
      } catch (e) {}
      if (item) {
        info.text = String(item.desc || '');
        try { info.captions = ((item.video && item.video.subtitleInfos) || []).filter(x => /^en/i.test(x.LanguageCodeName || '')).map(x => ({ url: x.Url, lang: 'en', vtt: true })); } catch (e) {}
      }
      if (!info.text) info.text = metaRaw(doc, 'og:description') || metaRaw(doc, 'description');
      info.title = meta(doc, 'og:title') || clean(doc.title).replace(/ \| TikTok$/, '');
    } else if (/instagram\.com/.test(host)) {
      info.kind = 'Instagram';
      // og:description looks like: 12K likes, 80 comments - cook on May 1, 2026: "caption…"
      const d = metaRaw(doc, 'og:description') || metaRaw(doc, 'description');
      const m = d.match(/:\s*["“]([\s\S]+)["”]\.?\s*$/);
      info.text = m ? m[1] : d;
      const h = doc.querySelector('h1');
      if (h && h.textContent.length > info.text.length) info.text = h.innerText || h.textContent;
      info.title = ''; // the caption's first line is the best name
    }
    info.text = String(info.text || '').replace(/\\n/g, '\n');
    return info;
  }
  // A short, tidy title from the video's own title: drop hashtags and "| channel".
  const videoTitle = (t) => clean(String(t || '').replace(/#\w+/g, '').replace(/\s[|–-]\s.*$/, '').replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '')).slice(0, 100) || 'Video recipe';
  // Spoken words into steps: a few sentences each.
  function stepsFromSpeech(words) {
    const text = clean(words).replace(/\[(music|applause|laughter)\]/gi, '');
    if (text.split(' ').length < 25) return [];
    const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    const out = []; let cur = '';
    for (const s of sentences) {
      for (const piece of s.length > 260 ? s.match(/(\S+\s*){1,40}/g) : [s]) {
        cur += piece;
        if (cur.split(' ').length > 28) { out.push(clean(cur)); cur = ''; }
      }
    }
    if (clean(cur)) out.push(clean(cur));
    return out.slice(0, 40).map(t => ({ text: t.charAt(0).toUpperCase() + t.slice(1), section: '' }));
  }
  function videoRecipe(info, loc, speech) {
    const r = fromText(info.text, info.title ? videoTitle(info.title) : '');
    if (!r.title) r.title = info.kind + ' recipe';
    let spoken = false;
    if (!r.steps.length && speech) { r.steps = stepsFromSpeech(speech); spoken = !!r.steps.length; }
    if (!r.ingredients.length && !r.steps.length) return null;
    delete r.sawHeadings;
    r.image = info.image || '';
    r.video = info.kind;
    r.spoken = spoken;
    r.description = clean(info.text).slice(0, 300);
    r.url = loc.href.split('#')[0];
    r.site = info.kind;
    r.method = 'video';
    return r;
  }
  // Captions: YouTube timed text (json3) or TikTok WebVTT. Best effort: some videos have none.
  async function captionText(tracks) {
    const t = tracks.find(x => /^en/.test(x.lang || '') && !x.auto) || tracks.find(x => /^en/.test(x.lang || '')) || tracks[0];
    if (!t || !t.url) return '';
    try {
      if (t.vtt) {
        const v = await (await fetch(t.url)).text();
        return v.split('\n').filter(l => l && !/-->|^WEBVTT|^\d+$/.test(l)).join(' ');
      }
      const j = await (await fetch(t.url + (t.url.includes('fmt=') ? '' : '&fmt=json3'))).json();
      return (j.events || []).map(e => (e.segs || []).map(s => s.utf8).join('')).join(' ').replace(/\s+/g, ' ');
    } catch (e) { return ''; }
  }
  // On the computer: read the video page fresh if it changed videos, and fetch its captions.
  window.__snagVideo = async (selectionText) => {
    let info = videoInfo(document, location);
    if (!info.fresh || (!info.text && info.kind === 'YouTube')) {
      try {
        const html = await (await fetch(location.href, { credentials: 'include' })).text();
        info = videoInfo(new DOMParser().parseFromString(html, 'text/html'), location);
      } catch (e) {}
    }
    let r = videoRecipe(info, location, '');
    if ((!r || !r.steps.length) && info.captions.length) r = videoRecipe(info, location, await captionText(info.captions)) || r;
    if (!r && selectionText) return window.__snagSift(selectionText);
    if (r) { r.ingredients = r.ingredients.slice(0, 120); r.stats = { skippedWords: 0, ads: 0 }; }
    return r;
  };
  window.__snagIsVideo = () => VIDEO_HOST.test(location.hostname);

  window.__snagSift = (selectionText) => {
    let r = null, method = '';
    if (VIDEO_HOST.test(location.hostname)) {
      let v = null;
      try { v = videoRecipe(videoInfo(document, location), location, ''); } catch (e) { v = null; }
      if (v) { v.stats = { skippedWords: 0, ads: 0 }; return v; }
    }
    const tries = [
      ['recipe-data', fromJsonLd],
      ['recipe-data', fromMicrodata],
      ['page-text', fromHeadings]
    ];
    for (const [m, fn] of tries) {
      try { r = fn(); } catch (e) { r = null; }
      if (r && (r.ingredients.length || r.steps.length)) { method = m; break; }
      r = null;
    }
    if (selectionText && selectionText.split(/\n/).length > 2) {
      // A selection the user made wins when the page had no recipe data.
      if (!r || method === 'page-text') {
        const s = fromSelection(selectionText);
        if (s && (s.ingredients.length || s.steps.length)) { r = s; method = 'selection'; }
      }
    }
    if (!r) return null;
    r.title = r.title || clean(document.title) || 'Untitled recipe';
    r.url = r.sourceUrl || location.href.split('#')[0];
    r.site = r.sourceSite || siteName();
    delete r.sourceUrl; delete r.sourceSite;
    r.method = method;
    if (r.image) { try { r.image = new URL(r.image, location.href).href; } catch (e) { r.image = ''; } }
    r.ingredients = (r.ingredients || []).slice(0, 120);
    r.steps = (r.steps || []).filter(s => s.text).slice(0, 80);
    r.stats = stats(r);
    return r;
  };
})();

  var r = null;
  try { r = window.__snagSift(String(window.getSelection() || '')); } catch (e) { r = null; }
  if (!r || !((r.ingredients || []).length || (r.steps || []).length)) { completion('Snag recipe ' + btoa('{"snag":1,"nothing":true}')); return; }
  if (r.description && r.description.length > 600) r.description = r.description.slice(0, 600);
  r.snag = 1;
  // Plain text, not JSON: Shortcuts turns JSON into a Dictionary, which doesn't paste as text.
  completion('Snag recipe ' + btoa(unescape(encodeURIComponent(JSON.stringify(r)))));
} catch (e) { completion('Snag recipe ' + btoa('{"snag":1,"nothing":true}')); }
})();
// end of Snag it
