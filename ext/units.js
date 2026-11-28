// Import Recipe App (Snag) — reading, scaling and converting ingredient amounts.
(() => {
  const UNI = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875, '⅕': .2, '⅖': .4, '⅗': .6, '⅘': .8, '⅙': 1 / 6, '⅚': 5 / 6 };
  const UNI_RE = '[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]';
  // one number: "1 1/2", "1½", "1/2", "1.5", "½"
  const NUM = `(?:\\d+\\s*${UNI_RE}|\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?|${UNI_RE})`;
  const UNITS = [
    ['fl oz', /^(fl\.?\s*oz\.?|fluid ounces?)\b/i, 'vol', 29.5735],
    ['cup', /^(cups?|c\.)(?![a-z])/i, 'vol', 236.588],
    ['tbsp', /^(tablespoons?|tbsps?\.?|tbs\.?|tbl\.?|T)(?![a-z])/, 'vol', 14.787],
    ['tsp', /^(teaspoons?|tsps?\.?|t)(?![a-z])/, 'vol', 4.929],
    ['pint', /^(pints?|pt\.?)(?![a-z])/i, 'vol', 473.176],
    ['quart', /^(quarts?|qts?\.?)(?![a-z])/i, 'vol', 946.353],
    ['oz', /^(ounces?|oz\.?)(?![a-z])/i, 'wt', 28.3495],
    ['lb', /^(pounds?|lbs?\.?)(?![a-z])/i, 'wt', 453.592],
    ['ml', /^(ml|millilit(?:er|re)s?)(?![a-z])/i, 'metric-vol', 1],
    ['l', /^(l|lit(?:er|re)s?)(?![a-z])/i, 'metric-vol', 1000],
    ['g', /^(g|grams?|gr)(?![a-z])/i, 'metric-wt', 1],
    ['kg', /^(kg|kilograms?)(?![a-z])/i, 'metric-wt', 1000]
  ];
  // grams per US cup
  const DENSITY = [
    [/bread flour/i, 127], [/(almond|coconut) flour/i, 96], [/flour/i, 120],
    [/(brown|muscovado) sugar/i, 213], [/(powdered|icing|confectioners['’]?) sugar/i, 120], [/sugar/i, 200],
    [/butter(?!milk)/i, 227], [/peanut butter/i, 258], [/buttermilk|milk/i, 245], [/heavy cream|double cream|whipping cream|\bcream\b/i, 238],
    [/sour cream/i, 230], [/yog(h)?urt/i, 245], [/water|stock|broth/i, 237], [/oil/i, 218], [/honey/i, 340], [/maple syrup|syrup/i, 315],
    [/rice/i, 185], [/rolled oats|oats/i, 90], [/cocoa/i, 85], [/chocolate chips/i, 170], [/cornstarch|cornflour/i, 128],
    [/baking soda|bicarbonate/i, 230], [/baking powder/i, 192], [/kosher salt/i, 145], [/salt/i, 288], [/vanilla/i, 208],
    [/(cheddar|parmesan|mozzarella|cheese)/i, 100], [/(walnut|pecan|almond|nut)s?/i, 120]
  ];

  function num(str) {
    str = str.trim().replace(',', '.');
    let m;
    if ((m = str.match(new RegExp(`^(\\d+)\\s*(${UNI_RE})$`)))) return +m[1] + UNI[m[2]];
    if ((m = str.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/))) return +m[1] + (+m[2] / +m[3]);
    if ((m = str.match(/^(\d+)\s*\/\s*(\d+)$/))) return +m[2] ? +m[1] / +m[2] : null;
    if (UNI[str] != null) return UNI[str];
    const n = parseFloat(str);
    return isNaN(n) ? null : n;
  }

  const LEAD = new RegExp(`^(\\s*[-•*▢□]?\\s*)(${NUM})(?:\\s*(?:-|–|—|to)\\s*(${NUM}))?\\s*`, 'i');

  function parse(line) {
    const m = line.match(LEAD);
    if (!m) return { line, qty: null };
    const qty = num(m[2]);
    const qty2 = m[3] ? num(m[3]) : null;
    if (qty == null) return { line, qty: null };
    let rest = line.slice(m[0].length);
    let unit = null;
    for (const u of UNITS) {
      const um = rest.match(u[1]);
      if (um) { unit = { key: u[0], kind: u[2], base: u[3], text: um[0] }; rest = rest.slice(um[0].length).replace(/^\s*\.?\s*/, ' '); break; }
    }
    return { line, prefix: m[1], qty, qty2, unit, rest: rest.replace(/^\s+/, '') };
  }

  const FRACS = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, '']];

  function nice(n) {
    if (n >= 10) return String(Math.round(n));
    let whole = Math.floor(n), frac = n - whole, best = FRACS[0], diff = 9;
    for (const f of FRACS) { const d = Math.abs(frac - f[0]); if (d < diff) { diff = d; best = f; } }
    if (best[0] === 1) { whole += 1; best = FRACS[0]; }
    if (diff > 0.07 && n < 10) return (Math.round(n * 10) / 10).toString();
    if (!whole && !best[1]) return (Math.round(n * 100) / 100).toString();
    return (whole ? String(whole) : '') + best[1];
  }

  function metricRound(n) {
    if (n >= 100) return String(Math.round(n / 5) * 5);
    if (n >= 10) return String(Math.round(n));
    return String(Math.round(n * 10) / 10);
  }

  function toGrams(p, factor) {
    const amt = (q) => q * factor;
    const u = p.unit;
    if (!u) return null;
    if (u.kind === 'wt') {
      const g = (q) => amt(q) * u.base;
      return fmtMetric(g(p.qty), p.qty2 != null ? g(p.qty2) : null, 'g');
    }
    if (u.kind === 'vol') {
      const ml = (q) => amt(q) * u.base;
      if (u.key !== 'fl oz') {
        const d = DENSITY.find(([re]) => re.test(p.rest));
        if (d) {
          const g = (q) => ml(q) / 236.588 * d[1];
          return fmtMetric(g(p.qty), p.qty2 != null ? g(p.qty2) : null, 'g');
        }
      }
      return fmtMetric(ml(p.qty), p.qty2 != null ? ml(p.qty2) : null, 'ml');
    }
    return null;
  }

  function fmtMetric(a, b, unit) {
    if (unit === 'g' && a >= 1000) return Math.round(a / 100) / 10 + (b != null ? '–' + Math.round(b / 100) / 10 : '') + ' kg';
    if (unit === 'ml' && a >= 1000) return Math.round(a / 100) / 10 + (b != null ? '–' + Math.round(b / 100) / 10 : '') + ' l';
    return metricRound(a) + (b != null ? '–' + metricRound(b) : '') + ' ' + unit;
  }

  // Returns {amount, text} for display: amount is the bold leading part.
  function render(line, factor, mode) {
    const p = parse(line);
    if (p.qty == null) return { amount: '', text: line };
    if (mode === 'grams') {
      const g = toGrams(p, factor);
      if (g) return { amount: g, text: p.rest };
    }
    const isMetric = p.unit && /^metric/.test(p.unit.kind);
    // Whole things (3 bananas, 2 eggs) stay whole when scaled.
    const whole = !p.unit && Number.isInteger(p.qty) && (p.qty2 == null || Number.isInteger(p.qty2));
    const f = (q) => (isMetric ? metricRound(q * factor) : whole ? String(Math.max(1, Math.round(q * factor))) : nice(q * factor));
    let amount = f(p.qty) + (p.qty2 != null ? '–' + f(p.qty2) : '');
    if (p.unit) {
      let ut = p.unit.text.trim();
      const plural = p.qty * factor > 1 || p.qty2 != null;
      if (p.unit.key === 'cup') ut = plural ? 'cups' : 'cup';
      amount += ' ' + ut;
    }
    return { amount, text: p.rest };
  }

  function servingsOf(yieldStr) {
    if (!yieldStr) return null;
    const m = String(yieldStr).match(/\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }

  function duration(iso) {
    if (!iso) return 0;
    const m = String(iso).match(/P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?)?/i);
    if (!m) return 0;
    return (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) + Math.round((+(m[4] || 0)) / 60);
  }

  function fmtMinutes(min) {
    if (!min) return '';
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return (h ? h + ' hr' : '') + (h && m ? ' ' : '') + (m ? m + ' min' : '');
  }

  window.SnagUnits = { parse, render, servingsOf, duration, fmtMinutes, nice };
})();
