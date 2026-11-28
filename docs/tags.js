// Import Recipe App (Snag) — sorting groups and the auto-fill guesses.
(() => {
  const GROUPS = [
    ['Cuisine', ['Italian', 'Mexican', 'Chinese', 'Japanese', 'Indian', 'Thai', 'French', 'German', 'Greek', 'Middle Eastern', 'Southern/Soul', 'Cajun', 'BBQ']],
    ['Meal', ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Drinks']],
    ['Main ingredient', ['Chicken', 'Beef', 'Pork', 'Seafood', 'Pasta', 'Veggie']],
    ['Diet', ['Vegetarian', 'Vegan', 'Gluten-free', 'Low-carb', 'Dairy-free']],
    ['Time', ['Under 15 min', 'Under 30 min', 'Slow cooker', 'Weekend project']],
    ['Occasion', ['Holidays', 'Party', 'Kid-friendly', 'Date night', 'Meal prep']],
    ['Method', ['Air fryer', 'Grill', 'Instant Pot', 'One-pan', 'No-cook']]
  ];
  const BUILT_IN = new Set(GROUPS.flatMap(([, t]) => t));

  const RULES = {
    // Cuisine: only when the page names it.
    'Italian': /\bitalian\b|\bitaly\b/, 'Mexican': /\bmexican\b|\btex-?mex\b/, 'Chinese': /\bchinese\b|\bsichuan\b|\bszechuan\b|\bcantonese\b/,
    'Japanese': /\bjapanese\b|\bjapan\b/, 'Indian': /\bindian\b|\bindia\b/, 'Thai': /\bthai\b/, 'French': /\bfrench\b/, 'German': /\bgerman\b/,
    'Greek': /\bgreek\b|\bmediterranean\b/, 'Middle Eastern': /middle eastern|lebanese|turkish|persian|israeli/, 'Southern/Soul': /\bsouthern\b|\bsoul food\b/,
    'Cajun': /\bcajun\b|\bcreole\b/, 'BBQ': /\bbbq\b|barbecue|barbeque/,
    // Meal
    'Breakfast': /breakfast|brunch|pancake|waffle|omelet|granola|porridge|french toast/, 'Lunch': /\blunch|sandwich|\bwraps?\b/,
    'Dinner': /dinner|main course|main dish|entr[eé]e|supper/, 'Snacks': /\bsnacks?\b|appetizer|starter|\bdips?\b/,
    'Desserts': /dessert|\bcakes?\b|cookie|brownie|\bpies?\b|pudding|ice cream|cheesecake|\btarts?\b|cupcake/, 'Drinks': /\bdrinks?\b|beverage|cocktail|smoothie|lemonade|\btea\b|coffee|mocktail/,
    // Diet (page data or keywords)
    'Vegetarian': /vegetarian/, 'Vegan': /\bvegan\b/, 'Gluten-free': /gluten[- ]?free/, 'Low-carb': /low[- ]?carb|\bketo\b/, 'Dairy-free': /dairy[- ]?free/,
    // Occasion
    'Holidays': /holiday|christmas|thanksgiving|easter|hanukkah|new year/, 'Party': /\bparty\b|game day|potluck|crowd/,
    'Kid-friendly': /kid[- ]?friendly|\bkids\b|family[- ]?friendly/, 'Date night': /date night|romantic|valentine/, 'Meal prep': /meal prep|make[- ]ahead|freezer/,
    // Method
    'Air fryer': /air[- ]?fr(y|ied|yer)/, 'Grill': /\bgrill(ed|ing)?\b/, 'Instant Pot': /instant pot|pressure cook/, 'One-pan': /one[- ](pan|pot|skillet)|sheet[- ]pan/, 'No-cook': /no[- ](cook|bake)/,
    'Slow cooker': /slow cooker|crock[- ]?pot/
  };

  const MAINS = [
    ['Seafood', /\b(fish|shrimp|prawns?|salmon|tuna|cod|crab|scallops?|lobster|mussels|clams|tilapia|halibut)\b/],
    ['Chicken', /\bchicken\b|\bturkey\b/],
    ['Beef', /\bbeef\b|\bsteak\b|brisket|ground chuck/],
    ['Pork', /\bpork\b|\bbacon\b|\bham\b|sausage|chorizo|prosciutto/],
    ['Pasta', /\bpasta\b|spaghetti|penne|linguine|fettuccine|macaroni|lasagn|rigatoni|noodles?|gnocchi|orzo/]
  ];

  function minutes(iso) {
    const m = String(iso || '').match(/P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?)?/i);
    return m ? (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0;
  }

  // Adds groups the page makes clear; never removes anything.
  function guess(r) {
    const page = [r.cuisine, r.category, r.keywords, r.title, r.diet, r.description].join(' | ').toLowerCase();
    const tags = new Set(r.tags || []);
    for (const [tag, re] of Object.entries(RULES)) if (re.test(page)) tags.add(tag);
    // Main ingredient: from the title first, then the first few ingredients.
    const title = (r.title || '').toLowerCase();
    const firstIngs = (r.ingredients || []).slice(0, 4).join(' ').toLowerCase();
    const main = MAINS.find(([, re]) => re.test(title)) || MAINS.find(([, re]) => re.test(firstIngs));
    if (main) tags.add(main[0]);
    if (!main && (tags.has('Vegetarian') || /salad|vegetable|veggie|tofu|tempeh|\bbeans?\b|lentil|chickpea|mushroom|cauliflower|broccoli|spinach|eggplant|aubergine|zucchini|squash|potato|kale/.test(title))) tags.add('Veggie');
    if (tags.has('Vegan')) tags.add('Vegetarian');
    const total = minutes(r.totalTime) || (minutes(r.prepTime) + minutes(r.cookTime));
    if (total && total <= 15) tags.add('Under 15 min');
    else if (total && total <= 30) tags.add('Under 30 min');
    if (total >= 240 && !tags.has('Slow cooker')) tags.add('Weekend project');
    return [...tags];
  }

  const api = { GROUPS, BUILT_IN, guess };
  (typeof self !== 'undefined' ? self : window).SnagTags = api;
})();
