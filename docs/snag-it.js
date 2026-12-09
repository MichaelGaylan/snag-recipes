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
      steps: stepsFrom(n.recipeInstructions)
    };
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

  window.__snagSift = (selectionText) => {
    let r = null, method = '';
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
