// Snag nutrition per serving (RCP-041). Two ways, both on the device, no account:
// 1. The numbers the recipe site printed (schema.org nutrition), when it has them.
// 2. Snag's own estimate from the ingredients, using a built-in table of common foods
//    (values per 100 g, rounded from the USDA FoodData Central tables, which are public domain).
(() => {
  const U = window.SnagUnits;
  // [match, [kcal, protein g, fat g, saturated fat g, carbs g, fiber g, sugar g, sodium mg] per 100 g, grams per cup, grams each]
  const T = [
    [/\bwater\b|\bice\b/, [0, 0, 0, 0, 0, 0, 0, 0], 237, 0],
    [/(chicken|beef|vegetable|veggie|bone)?\s*(stock|broth|bouillon)/, [7, 1, 0.2, 0.1, 0.5, 0, 0.3, 330], 240, 240],
    [/baking powder/, [53, 0, 0, 0, 28, 0.2, 0, 10600], 192, 0],
    [/baking soda|bicarbonate/, [0, 0, 0, 0, 0, 0, 0, 27360], 230, 0],
    [/garlic powder|onion powder|cinnamon|cumin|paprika|oregano|nutmeg|chil+i (powder|flakes)|red pepper flakes|cayenne|turmeric|curry powder|thyme|rosemary|sage|allspice|cloves? \(ground\)|ground (ginger|cloves|coriander)|italian seasoning|seasoning|spice|black pepper|peppercorns|^pepper$|\bpepper to taste/, [300, 11, 9, 2, 60, 30, 2, 50], 100, 0],
    [/kosher salt/, [0, 0, 0, 0, 0, 0, 0, 38758], 145, 0],
    [/\bsalt\b/, [0, 0, 0, 0, 0, 0, 0, 38758], 288, 0],
    [/vanilla/, [288, 0, 0, 0, 13, 0, 13, 9], 208, 0],
    [/yeast/, [325, 40, 7.6, 1, 41, 27, 0, 51], 136, 7],
    [/cornstarch|corn starch|cornflour/, [381, 0.3, 0.1, 0, 91, 0.9, 0, 9], 128, 0],
    [/(almond|coconut) flour/, [571, 21, 50, 4, 21, 11, 4, 1], 96, 0],
    [/bread flour/, [361, 12, 1.7, 0.2, 72.5, 2.4, 0.3, 2], 127, 0],
    [/whole ?wheat flour/, [340, 13, 2.5, 0.4, 72, 10.7, 0.4, 2], 120, 0],
    [/tortilla/, [310, 8, 8, 3, 50, 3, 2, 600], 0, 45],
    [/flour/, [364, 10.3, 1, 0.2, 76.3, 2.7, 0.3, 2], 120, 0],
    [/(brown|muscovado|demerara) sugar/, [380, 0.1, 0, 0, 98, 0, 97, 28], 213, 0],
    [/(powdered|icing|confectioners['’]?) sugar/, [389, 0, 0, 0, 100, 0, 98, 2], 120, 0],
    [/sugar/, [387, 0, 0, 0, 100, 0, 100, 1], 200, 4],
    [/honey/, [304, 0.3, 0, 0, 82, 0.2, 82, 4], 340, 0],
    [/maple syrup|golden syrup|corn syrup|\bsyrup/, [260, 0, 0.1, 0, 67, 0, 60, 12], 315, 0],
    [/butternut|pumpkin/, [45, 1, 0.1, 0, 12, 2, 2.2, 4], 140, 1000],
    [/peanut butter|almond butter/, [588, 25, 50, 10, 20, 6, 9, 430], 258, 0],
    [/buttermilk/, [40, 3.3, 0.9, 0.5, 4.8, 0, 4.8, 105], 245, 0],
    [/salted butter/, [717, 0.9, 81, 51, 0.1, 0, 0.1, 643], 227, 113],
    [/butter|ghee/, [717, 0.9, 81, 51, 0.1, 0, 0.1, 11], 227, 113],
    [/coconut milk|coconut cream/, [197, 2, 21, 19, 2.8, 0, 2, 13], 240, 400],
    [/cream cheese/, [342, 6, 34, 19, 4, 0, 3, 321], 232, 0],
    [/sour cream|cr[eè]me fra[iî]che/, [198, 2.4, 19, 10, 4.6, 0, 3.4, 31], 230, 0],
    [/greek yogh?urt/, [97, 9, 5, 2.4, 3.9, 0, 3.6, 35], 245, 0],
    [/yogh?urt/, [61, 3.5, 3.3, 2.1, 4.7, 0, 4.7, 46], 245, 0],
    [/(heavy|double|whipping|single|light)? ?cream\b|half[- ]and[- ]half/, [340, 2.8, 36, 23, 2.8, 0, 2.9, 27], 238, 0],
    [/milk/, [61, 3.2, 3.3, 1.9, 4.8, 0, 5, 43], 245, 0],
    [/parmesan|parmigiano|pecorino/, [431, 38, 29, 19, 4, 0, 0.9, 1529], 100, 0],
    [/mozzarella/, [280, 28, 17, 10, 3, 0, 1, 627], 113, 0],
    [/feta/, [264, 14, 21, 15, 4, 0, 4, 1116], 150, 0],
    [/ricotta/, [174, 11, 13, 8, 3, 0, 0.3, 84], 246, 0],
    [/cheddar|cheese|gruy[eè]re|swiss|monterey|jack/, [403, 25, 33, 21, 1.3, 0, 0.5, 621], 113, 0],
    [/spaghetti|pasta|penne|macaroni|linguine|fettuccine|noodles|lasagn|orzo|rigatoni|fusilli/, [371, 13, 1.5, 0.3, 75, 3.2, 2.7, 6], 100, 0],
    [/egg whites?/, [52, 11, 0.2, 0, 0.7, 0, 0.7, 166], 243, 33],
    [/egg yolks?/, [322, 16, 27, 9.6, 3.6, 0, 0.6, 48], 243, 17],
    [/\beggs?\b/, [143, 12.6, 9.5, 3.1, 0.7, 0, 0.4, 142], 243, 50],
    [/bacon|pancetta/, [417, 13, 40, 13, 0.7, 0, 0, 833], 0, 28],
    [/sausages?|chorizo/, [301, 12, 27, 9, 2, 0, 1, 750], 0, 75],
    [/\bham\b|prosciutto/, [145, 21, 6, 2, 1.5, 0, 1, 1200], 0, 28],
    [/chicken breasts?/, [120, 22.5, 2.6, 0.6, 0, 0, 0, 45], 140, 200],
    [/chicken thighs?|chicken legs?|drumsticks?/, [150, 19.7, 8, 2.3, 0, 0, 0, 85], 140, 110],
    [/whole chicken/, [215, 18.6, 15, 4.3, 0, 0, 0, 70], 0, 1500],
    [/chicken|turkey/, [143, 19, 7, 2, 0, 0, 0, 70], 140, 150],
    [/ground beef|minced beef|beef mince|hamburger/, [254, 17, 20, 7.6, 0, 0, 0, 66], 225, 0],
    [/beef|steak|brisket|chuck|sirloin/, [217, 26, 12, 5, 0, 0, 0, 60], 0, 225],
    [/pork|ribs/, [242, 27, 14, 5, 0, 0, 0, 62], 0, 200],
    [/lamb|mutton/, [282, 17, 23, 10, 0, 0, 0, 59], 0, 200],
    [/salmon|trout/, [208, 20, 13, 3, 0, 0, 0, 59], 0, 170],
    [/tuna/, [116, 26, 1, 0.3, 0, 0, 0, 247], 0, 142],
    [/shrimp|prawns?|scallops?/, [85, 20, 0.5, 0.1, 0, 0, 0, 119], 0, 12],
    [/\bcod\b|haddock|tilapia|halibut|white fish|\bfish\b/, [82, 18, 0.7, 0.1, 0, 0, 0, 54], 0, 170],
    [/tofu/, [76, 8, 4.8, 0.7, 1.9, 0.3, 0.6, 7], 248, 400],
    [/olive oil|vegetable oil|canola oil|sunflower oil|coconut oil|sesame oil|\boil\b/, [884, 0, 100, 14, 0, 0, 0, 0], 218, 0],
    [/rice vinegar|vinegar/, [18, 0, 0, 0, 0.04, 0, 0.04, 2], 240, 0],
    [/soy sauce|tamari/, [53, 8, 0.6, 0.1, 4.9, 0.8, 0.4, 5493], 255, 0],
    [/fish sauce/, [35, 5, 0, 0, 3.6, 0, 3.6, 7851], 240, 0],
    [/worcestershire/, [78, 0, 0, 0, 19, 0, 10, 980], 275, 0],
    [/mustard/, [60, 3.7, 3.3, 0.2, 5.8, 4, 0.9, 1135], 250, 0],
    [/ketchup/, [101, 1, 0.1, 0, 27, 0.3, 22, 907], 240, 0],
    [/mayo(nnaise)?/, [680, 1, 75, 12, 0.6, 0, 0.6, 635], 220, 0],
    [/tomato paste|tomato pur[eé]e/, [82, 4.3, 0.5, 0.1, 19, 4.1, 12, 59], 262, 0],
    [/tomato sauce|passata|marinara|pizza sauce|pasta sauce/, [29, 1.3, 0.2, 0, 6, 1.5, 4, 330], 245, 400],
    [/(canned|tinned|chopped|crushed|diced) tomato|tomatoes, canned|can.*tomato/, [21, 1, 0.2, 0, 4, 1.9, 2.6, 140], 240, 400],
    [/sweet potato|yam/, [86, 1.6, 0.1, 0, 20, 3, 4.2, 55], 133, 130],
    [/potato/, [77, 2, 0.1, 0, 17, 2.2, 0.8, 6], 150, 213],
    [/cherry tomato/, [18, 0.9, 0.2, 0, 3.9, 1.2, 2.6, 5], 150, 17],
    [/tomato/, [18, 0.9, 0.2, 0, 3.9, 1.2, 2.6, 5], 180, 123],
    [/garlic/, [149, 6.4, 0.5, 0.1, 33, 2.1, 1, 17], 136, 3],
    [/scallions?|spring onions?|green onions?|chives/, [32, 1.8, 0.2, 0, 7.3, 2.6, 2.3, 16], 100, 15],
    [/shallots?/, [72, 2.5, 0.1, 0, 17, 3.2, 7.9, 12], 160, 40],
    [/onions?|leeks?/, [40, 1.1, 0.1, 0, 9.3, 1.7, 4.2, 4], 160, 110],
    [/carrots?/, [41, 0.9, 0.2, 0, 9.6, 2.8, 4.7, 69], 128, 61],
    [/celery/, [16, 0.7, 0.2, 0, 3, 1.6, 1.3, 80], 101, 40],
    [/(bell |red |green |yellow )peppers?|capsicums?/, [26, 1, 0.3, 0, 6, 2.1, 4.2, 4], 150, 120],
    [/jalape|chil+ies|chil+i pepper/, [40, 1.9, 0.4, 0, 9, 1.5, 5, 9], 100, 14],
    [/spinach|kale|arugula|rocket|lettuce|greens|chard/, [20, 2.2, 0.3, 0, 3.4, 1.8, 0.6, 50], 30, 0],
    [/broccoli/, [34, 2.8, 0.4, 0, 6.6, 2.6, 1.7, 33], 91, 600],
    [/cauliflower/, [25, 1.9, 0.3, 0, 5, 2, 1.9, 30], 107, 575],
    [/mushrooms?/, [22, 3.1, 0.3, 0, 3.3, 1, 2, 5], 70, 18],
    [/zucchini|courgettes?|squash/, [17, 1.2, 0.3, 0, 3.1, 1, 2.5, 8], 124, 200],
    [/eggplant|aubergine/, [25, 1, 0.2, 0, 6, 3, 3.5, 2], 82, 450],
    [/cucumbers?/, [15, 0.7, 0.1, 0, 3.6, 0.5, 1.7, 2], 120, 300],
    [/cabbage/, [25, 1.3, 0.1, 0, 5.8, 2.5, 3.2, 18], 89, 900],
    [/avocados?/, [160, 2, 14.7, 2.1, 8.5, 6.7, 0.7, 7], 150, 150],
    [/\bcorn\b|sweetcorn/, [86, 3.3, 1.4, 0.2, 19, 2, 6.3, 15], 145, 100],
    [/green beans/, [31, 1.8, 0.2, 0, 7, 2.7, 3.3, 6], 110, 0],
    [/\bpeas\b/, [81, 5.4, 0.4, 0.1, 14, 5.7, 5.7, 5], 145, 0],
    [/lentils/, [352, 25, 1, 0.2, 63, 11, 2, 6], 192, 0],
    [/beans|chickpeas|garbanzo/, [120, 7.5, 0.5, 0.1, 21, 6.5, 0.3, 300], 170, 255],
    [/lemon juice|lime juice/, [22, 0.4, 0.2, 0, 6.9, 0.3, 2.5, 1], 244, 30],
    [/lemon|lime/, [29, 1.1, 0.3, 0, 9.3, 2.8, 2.5, 2], 0, 70],
    [/orange juice/, [45, 0.7, 0.2, 0, 10.4, 0.2, 8.4, 1], 248, 0],
    [/oranges?/, [47, 0.9, 0.1, 0, 12, 2.4, 9, 0], 180, 131],
    [/apples?/, [52, 0.3, 0.2, 0, 14, 2.4, 10, 1], 125, 182],
    [/bananas?/, [89, 1.1, 0.3, 0.1, 23, 2.6, 12, 1], 225, 118],
    [/berries|strawberr|blueberr|raspberr|blackberr|cherries/, [40, 0.8, 0.3, 0, 9.5, 2.2, 6, 1], 150, 12],
    [/mango|pineapple|peach|pears?|grapes|melon/, [55, 0.6, 0.2, 0, 14, 1.6, 11, 2], 165, 160],
    [/raisins|dates|dried (fruit|cranberr|apricot)/, [299, 3.1, 0.5, 0.1, 79, 3.7, 59, 11], 145, 8],
    [/chocolate chips|chocolate/, [535, 4.9, 30, 18, 60, 6, 48, 20], 170, 0],
    [/cocoa/, [228, 20, 14, 8, 58, 37, 1.8, 21], 85, 0],
    [/almonds?|walnuts?|pecans?|cashews?|hazelnuts?|pistachios?|peanuts?|\bnuts\b|pine nuts/, [620, 17, 56, 5, 16, 8, 4, 1], 120, 0],
    [/sesame seeds|chia|flax|sunflower seeds|pumpkin seeds|seeds/, [560, 19, 47, 6, 24, 15, 1, 10], 140, 0],
    [/breadcrumbs|panko/, [395, 13, 5, 1, 72, 4.5, 6, 732], 108, 0],
    [/bread|baguette|buns?|rolls?|pita/, [265, 9, 3.2, 0.7, 49, 2.7, 5, 491], 0, 30],
    [/cooked rice/, [130, 2.7, 0.3, 0.1, 28, 0.4, 0, 1], 158, 0],
    [/rice/, [365, 7.1, 0.7, 0.2, 80, 1.3, 0.1, 5], 185, 0],
    [/quinoa/, [368, 14, 6, 0.7, 64, 7, 0, 5], 170, 0],
    [/couscous/, [376, 13, 0.6, 0.1, 77, 5, 0, 10], 173, 0],
    [/oats|oatmeal/, [389, 17, 6.9, 1.2, 66, 10.6, 0, 2], 90, 0],
    [/basil|parsley|cilantro|coriander|mint|dill|herbs/, [23, 3, 0.6, 0, 3.7, 2, 0.3, 5], 20, 0.5],
    [/ginger/, [80, 1.8, 0.8, 0.2, 18, 2, 1.7, 13], 96, 15],
    [/wine/, [83, 0.1, 0, 0, 2.6, 0, 0.6, 5], 236, 0],
    [/jam|jelly|preserves|marmalade/, [278, 0.4, 0.1, 0, 69, 1, 49, 32], 320, 0],
  ];
  const KEYS = ['calories', 'protein', 'fat', 'satFat', 'carbs', 'fiber', 'sugar', 'sodium'];
  const SKIP = /^\s*(for the|to serve|garnish)\b.*:\s*$/i;
  const SMALL = { pinch: 0.4, dash: 0.6, splash: 5, handful: 30, bunch: 60, sprig: 1, sprigs: 1 };

  function find(name) {
    const t = name.toLowerCase();
    return T.find(([re]) => re.test(t)) || null;
  }
  // Grams for one ingredient line, or null when Snag can't tell.
  function gramsOf(line) {
    const p = U.parse(line);
    const rest = (p.qty == null ? line : p.rest).toLowerCase();
    const row = find(rest);
    if (!row) return null;
    const [, , cup, each] = row;
    if (p.qty == null) {
      const m = rest.match(/\b(pinch|dash|splash|handful|bunch|sprigs?)\b/);
      if (m) return { row, g: SMALL[m[1]] };
      if (/to taste|as needed|for (serving|garnish|dusting|greasing)|optional/.test(rest)) return { row, g: 0 };
      return each ? { row, g: each } : null; // "an egg", "juice of a lemon"
    }
    const q = p.qty2 != null ? (p.qty + p.qty2) / 2 : p.qty;
    const k = p.unit && p.unit.kind;
    if (k === 'wt' || k === 'metric-wt') return { row, g: q * p.unit.base };
    if (k === 'vol' || k === 'metric-vol') return { row, g: q * p.unit.base / 236.588 * (cup || 240) };
    // A count: "2 eggs", "1 can (14 oz) tomatoes", "3 cloves garlic", "4 slices bacon".
    const oz = rest.match(/\((\d+(?:\.\d+)?)\s*(oz|ounces?|g|grams?)\b/);
    if (oz) return { row, g: q * parseFloat(oz[1]) * (/^g/.test(oz[2]) ? 1 : 28.35) };
    if (/^cans?\b|^tins?\b/.test(rest)) return { row, g: q * (each > 100 ? each : 400) };
    if (/^sticks?\b/.test(rest)) return { row, g: q * 113 };
    const m = rest.match(/^(pinch|dash|splash|handful|bunch|sprigs?)\b/);
    if (m) return { row, g: q * SMALL[m[1]] };
    if (/^(cloves?)\b/.test(rest)) return { row, g: q * 3 };
    if (/^(slices?|rashers?|strips?)\b/.test(rest)) return { row, g: q * (each || 30) };
    if (/^(heads?)\b/.test(rest)) return { row, g: q * (each > 100 ? each : 50) };
    if (/^(packets?|envelopes?|sachets?)\b/.test(rest)) return { row, g: q * (each || 7) };
    return each ? { row, g: q * each } : null;
  }

  // Snag's estimate for the whole recipe.
  function estimate(r) {
    const total = Object.fromEntries(KEYS.map(k => [k, 0]));
    let counted = 0, known = 0;
    for (const line of r.ingredients || []) {
      if (!line.trim() || SKIP.test(line)) continue;
      counted++;
      const got = gramsOf(line);
      if (!got) continue;
      known++;
      got.row[1].forEach((v, i) => { total[KEYS[i]] += v * got.g / 100; });
    }
    return { total, counted, known };
  }

  // What the recipe view shows: per serving, from the site when it printed it, else Snag's estimate.
  function forRecipe(r) {
    const servings = r.servings || U.servingsOf(r.yield) || null;
    if (r.nutrition && (r.nutrition.calories != null || r.nutrition.protein != null)) {
      return { from: r.nutrition.byHand ? 'you' : 'site', per: 'serving', servings, values: r.nutrition, servingSize: r.nutrition.servingSize || '' };
    }
    const e = estimate(r);
    if (!e.known) return null;
    const div = servings || 1;
    const values = Object.fromEntries(KEYS.map(k => [k, e.total[k] / div]));
    return { from: 'estimate', per: servings ? 'serving' : 'recipe', servings, values, known: e.known, counted: e.counted };
  }

  const round = (n, d) => (n == null || isNaN(n) ? null : n >= 10 || !d ? Math.round(n) : Math.round(n * 10) / 10);
  function html(r, esc) {
    const n = forRecipe(r);
    if (!n) return `<div class="nutri"><div class="nhead"><h2>Nutrition</h2></div><p class="hint">Snag doesn't know these ingredients well enough to guess. Add the numbers from the package or site by editing the recipe.</p></div>`;
    const v = n.values;
    const cell = (label, val, unit) => val == null ? '' : `<div class="ncell"><b>${round(val, 1)}${unit}</b><span>${label}</span></div>`;
    return `<div class="nutri"><div class="nhead"><h2>Nutrition</h2><span class="hint">${n.per === 'serving' ? 'per serving' : 'whole recipe'}${n.servingSize ? ' · ' + esc(n.servingSize) : ''}</span></div>
      <div class="ngrid">
        <div class="ncell big"><b>${round(v.calories)}</b><span>Calories</span></div>
        ${cell('Protein', v.protein, ' g')}${cell('Carbs', v.carbs, ' g')}${cell('Fat', v.fat, ' g')}
        ${cell('Saturated fat', v.satFat, ' g')}${cell('Fiber', v.fiber, ' g')}${cell('Sugar', v.sugar, ' g')}${cell('Sodium', v.sodium, ' mg')}
      </div>
      <p class="hint nsrc">${n.from === 'site' ? 'From the recipe’s own page.' : n.from === 'you' ? 'The numbers you typed in.' : `Snag’s estimate from ${n.known} of ${n.counted} ingredients, using typical values. A guide, not a lab test.`}</p></div>`;
  }

  window.SnagNutrition = { forRecipe, estimate, gramsOf, html, KEYS };
})();
