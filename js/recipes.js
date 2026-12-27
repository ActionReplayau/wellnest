// The recipe catalogue, the ingredient list, and the shopping sums. Nothing here touches the screen or the database.

export const CATEGORIES = [['veg', 'Fruit and vegetables', '🥦'], ['meat', 'Meat and seafood', '🍗'], ['dairy', 'Dairy and eggs', '🥚'], ['bakery', 'Bakery', '🍞'], ['pantry', 'Pantry', '🫙'], ['frozen', 'Frozen foods', '🧊'], ['other', 'Everything else', '🛒']];
export const UNITS = { g: 'g', ml: 'mL', each: '', slice: 'slices', can: 'cans', pack: 'packs', head: 'heads', taste: '' };

/* One entry per thing you buy, so the same ingredient always adds up across recipes.
   [name, category, unit, usual pack size in that unit, what a pack is called]
   Pack sizes are common Australian sizes and only used to suggest how many to buy. */
const I = (name, cat, unit, size, pack) => ({ name, cat, unit, size, pack });
export const INGREDIENTS = {
  banana: I('Bananas', 'veg', 'each'), apple: I('Apples', 'veg', 'each'), fruit: I('Fruit, any kind', 'veg', 'each'), pear: I('Pears', 'veg', 'each'), mandarin: I('Mandarins', 'veg', 'each'),
  avocado: I('Avocados', 'veg', 'each'), potato: I('Potatoes', 'veg', 'g'), carrot: I('Carrots', 'veg', 'g'), pumpkin: I('Pumpkin', 'veg', 'g'), broccoli: I('Broccoli', 'veg', 'g', 300, 'head'),
  capsicum: I('Capsicum', 'veg', 'each'), zucchini: I('Zucchini', 'veg', 'g'), cos: I('Cos lettuce', 'veg', 'g', 300, 'head'), tomato: I('Tomatoes', 'veg', 'each'), cucumber: I('Cucumber', 'veg', 'g', 300, 'cucumber'),
  spinach: I('Baby spinach', 'veg', 'g', 120, 'bag'), onion: I('Onions', 'veg', 'each'), garlic: I('Garlic', 'veg', 'taste'), greenbeans: I('Green beans', 'veg', 'g'), lemon: I('Lemons', 'veg', 'each'), saladveg: I('Salad or vegetables, your choice', 'veg', 'g'),
  chickenbreast: I('Chicken breast', 'meat', 'g'), chickenpieces: I('Chicken pieces', 'meat', 'g'), cookedchicken: I('Cooked chicken', 'meat', 'g'), beefmince: I('Lean beef mince', 'meat', 'g'),
  lamb: I('Lamb chops', 'meat', 'g'), salmon: I('Salmon', 'meat', 'g'), whitefish: I('White fish', 'meat', 'g'),
  milk: I('Milk', 'dairy', 'ml', 2000, 'bottle'), yoghurt: I('Greek yoghurt', 'dairy', 'g', 1000, 'tub'), egg: I('Eggs', 'dairy', 'each', 12, 'dozen'), cheese: I('Grated cheese', 'dairy', 'g', 500, 'bag'), parmesan: I('Parmesan', 'dairy', 'g', 125, 'pack'), hummus: I('Hummus', 'dairy', 'g', 200, 'tub'),
  bread: I('Bread', 'bakery', 'slice', 20, 'loaf'), wrap: I('Wraps', 'bakery', 'each', 8, 'pack'), bun: I('Burger buns', 'bakery', 'each', 6, 'pack'), pizzabase: I('Pizza bases, large', 'bakery', 'each', 2, 'pack'),
  oats: I('Rolled oats', 'pantry', 'g', 750, 'bag'), pasta: I('Pasta', 'pantry', 'g', 500, 'pack'), noodles: I('Noodles, dry', 'pantry', 'g', 250, 'pack'), passata: I('Passata', 'pantry', 'g', 700, 'bottle'),
  cannedtomato: I('Canned tomatoes', 'pantry', 'g', 400, 'can'), tuna: I('Canned tuna, drained', 'pantry', 'g', 130, '185 g can'), beans: I('Canned beans, drained', 'pantry', 'g', 240, '400 g can'), chickpeas: I('Canned chickpeas, drained', 'pantry', 'g', 240, '400 g can'),
  bakedbeans: I('Baked beans', 'pantry', 'g', 420, 'can'), peanutbutter: I('Peanut butter', 'pantry', 'g', 375, 'jar'), oliveoil: I('Olive oil', 'pantry', 'ml', 500, 'bottle'), nuts: I('Mixed nuts or seeds', 'pantry', 'g'),
  crackers: I('Crackers', 'pantry', 'g', 200, 'box'), croutons: I('Croutons', 'pantry', 'g', 150, 'bag'), caesar: I('Caesar dressing', 'pantry', 'ml', 250, 'bottle'), breadcrumbs: I('Breadcrumbs', 'pantry', 'g', 250, 'pack'),
  herbs: I('Mild herbs', 'pantry', 'taste'), cinnamon: I('Cinnamon', 'pantry', 'taste'), taco: I('Mild taco seasoning', 'pantry', 'g', 30, 'sachet'), curry: I('Mild curry seasoning', 'pantry', 'taste'), stirsauce: I('Mild stir-fry sauce', 'pantry', 'taste'),
  popcorn: I('Popcorn kernels', 'pantry', 'g', 500, 'bag'), rice: I('Rice', 'pantry', 'g', 1000, 'bag'), sauce: I('Favourite sauce', 'pantry', 'taste'), topping: I('Favourite toppings', 'other', 'taste'), chocolate: I('Chocolate or a favourite treat', 'other', 'each'),
  berries: I('Frozen berries', 'frozen', 'g', 500, 'bag'), peas: I('Frozen peas', 'frozen', 'g', 500, 'bag'), chips: I('Frozen chips', 'frozen', 'g', 1000, 'bag'), nuggets: I('Chicken nuggets', 'frozen', 'g', 1000, 'bag'), crumbedfish: I('Crumbed fish', 'frozen', 'g', 425, 'box'),
};

export const SLOTS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['familiar', 'Familiar'], ['snack', 'Snacks']];

/* Amounts are for one serving. After the amount: 'o' = optional, 's' = the side that can be shared with a familiar alternative. */
const R = (id, slot, art, name, mins, ing, how, family) => ({ id, slot, art, name, mins, how: how.split(' | '), family, ing: ing.map(([k, q, f = '']) => ({ k, q, opt: f.includes('o'), side: f.includes('s') })) });
const SAFE = 'Cook until the centre reaches at least 75°C.';
export const RECIPES = [
  R('b-porridge', 'breakfast', '🥣🍌', 'Porridge with banana and berries', 10, [['oats', 70], ['milk', 200], ['banana', 1], ['berries', 50], ['nuts', 15, 'o']], 'Simmer the oats with the milk, or water, until soft. | Serve with banana, berries and nuts or seeds if you like.', 'Serve the toppings separately.'),
  R('b-eggs', 'breakfast', '🍳🍞', 'Eggs on toast', 10, [['egg', 2], ['bread', 2], ['fruit', 1]], 'Scramble, boil or poach the eggs. | Serve with toast and fruit.'),
  R('b-yoghurt', 'breakfast', '🫐🥣', 'Greek yoghurt, oats and berries', 5, [['yoghurt', 170], ['oats', 40], ['berries', 75], ['banana', 1]], 'Combine in a bowl.', 'Offer each ingredient separately.'),
  R('b-avo', 'breakfast', '🥑🍳', 'Avocado and egg toast', 10, [['bread', 2], ['avocado', 0.5], ['egg', 1]], 'Mash the avocado over the toast. | Add an egg cooked the way you like it.'),
  R('b-pb', 'breakfast', '🥜🍎', 'Peanut butter toast and fruit', 5, [['bread', 2], ['peanutbutter', 30], ['apple', 1]], 'Spread the peanut butter on the toast. | Serve with fruit.'),
  R('b-apple', 'breakfast', '🍎🥣', 'Apple and cinnamon porridge', 10, [['oats', 70], ['milk', 200], ['apple', 1], ['cinnamon', 0]], 'Cook the oats with the milk, chopped apple and cinnamon until soft.'),
  R('b-scrambled', 'breakfast', '🍳🥛', 'Scrambled eggs and toast', 10, [['egg', 2], ['bread', 2], ['milk', 20], ['fruit', 1]], 'Whisk the eggs with the milk. | Cook gently and serve on toast with fruit.'),

  R('l-caesar', 'lunch', '🥗🍗', 'Chicken Caesar salad', 25, [['chickenbreast', 150], ['cos', 80], ['parmesan', 15], ['croutons', 25], ['caesar', 25]], `Cook the chicken thoroughly. ${SAFE} | Slice and serve with lettuce, croutons, parmesan and dressing.`, 'Offer each ingredient separately.'),
  R('l-wraps', 'lunch', '🌯🥬', 'Chicken and salad wraps', 20, [['chickenbreast', 120], ['wrap', 1], ['cos', 45], ['tomato', 0.5], ['cucumber', 45]], `Cook and slice the chicken. ${SAFE} | Fill the wraps with chicken and salad.`, 'Offer plain chicken and a wrap.'),
  R('l-eggsand', 'lunch', '🥪🥚', 'Egg and salad sandwiches', 15, [['egg', 2], ['bread', 2], ['cos', 30], ['cucumber', 45]], 'Boil the eggs, then cool them in cold water. | Assemble the sandwiches.'),
  R('l-tuna', 'lunch', '🐟🫘', 'Tuna and bean salad', 10, [['tuna', 100], ['beans', 100], ['tomato', 0.5], ['cucumber', 45], ['oliveoil', 10], ['bread', 2]], 'Drain the tuna and beans. | Mix with the chopped salad and olive oil. | Serve with bread.'),
  R('l-jacket', 'lunch', '🥔🧀', 'Jacket potato with cheese and beans', 60, [['potato', 300], ['bakedbeans', 100], ['cheese', 30]], 'Bake the potato until tender. | Split it and add the cheese and beans.', 'Serve the toppings separately.'),
  R('l-chcheese', 'lunch', '🥪🧀', 'Chicken and cheese sandwich', 5, [['cookedchicken', 100], ['bread', 2], ['cheese', 30]], 'Assemble the sandwich.', 'Offer salad separately.'),
  R('l-hummus', 'lunch', '🌯🥕', 'Hummus and salad wrap', 10, [['wrap', 1], ['hummus', 50], ['carrot', 40], ['cos', 40], ['cucumber', 45]], 'Spread the hummus over the wrap. | Add the salad and roll it up.'),
  R('l-leftovers', 'lunch', '🍱', 'Leftovers', 5, [], 'Use safely stored portions from earlier meals. | Reheat to at least 75°C in the centre.', 'Nothing is added to the shopping list. Add any extras on the list yourself.'),

  R('d-roast', 'dinner', '🍗🥔', 'Roast chicken, potatoes and vegetables', 75, [['chickenpieces', 250], ['potato', 250, 's'], ['carrot', 100], ['broccoli', 80], ['oliveoil', 10], ['herbs', 0]], `Roast the chicken with the potatoes and carrots at about 180°C fan-forced. | Add the broccoli towards the end, or cook it separately. | ${SAFE}`, 'Keep the vegetables separate, and offer familiar chicken or nuggets.'),
  R('d-bolognese', 'dinner', '🍝🥕', 'Spaghetti bolognese', 45, [['beefmince', 150], ['pasta', 90, 's'], ['passata', 120], ['carrot', 50], ['zucchini', 50], ['oliveoil', 5], ['onion', 0.25, 'o'], ['garlic', 0, 'o'], ['herbs', 0, 'o']], `Brown the mince in the olive oil. | Add the grated vegetables, passata and herbs. | Simmer for 20 to 30 minutes. ${SAFE} | Cook the pasta separately.`, 'Serve plain pasta with the sauce on the side.'),
  R('d-salmon', 'dinner', '🐟🍟', 'Salmon and oven wedges', 50, [['salmon', 150], ['potato', 250, 's'], ['peas', 100], ['oliveoil', 10], ['lemon', 0.25, 'o']], 'Lightly oil the potato wedges and bake until tender and golden. | Bake the salmon until it is cooked and flakes easily. | Serve with peas.', 'Crumbed fish or nuggets with the same wedges.'),
  R('d-tacos', 'dinner', '🌮🥑', 'Chicken tacos', 25, [['chickenbreast', 150], ['wrap', 2, 's'], ['beans', 70], ['cos', 40], ['tomato', 0.5], ['avocado', 0.25], ['cheese', 25], ['taco', 5]], `Cook strips of chicken with the mild seasoning. ${SAFE} | Set out the fillings so everyone can build their own.`, 'Plain chicken, cheese and wraps, served separately.'),
  R('d-burgers', 'dinner', '🍔🍟', 'Homemade beef burgers and wedges', 50, [['beefmince', 150], ['bun', 1], ['potato', 200, 's'], ['cos', 35], ['tomato', 0.5], ['cheese', 20]], `Bake the potato wedges until golden. | Shape the mince into patties and cook them. ${SAFE} | Serve in buns with salad and cheese.`, 'A plain burger and chips.'),
  R('d-tompasta', 'dinner', '🍝🍅', 'Chicken tomato pasta', 30, [['chickenbreast', 150], ['pasta', 90, 's'], ['passata', 130], ['zucchini', 70], ['spinach', 30], ['oliveoil', 5]], `Cook the diced chicken in the olive oil. | Add the zucchini and passata and simmer. ${SAFE} | Stir in the spinach and combine with the cooked pasta.`, 'Plain pasta and plain chicken.'),
  R('d-caesar', 'dinner', '🥗🍗', 'Chicken Caesar salad dinner', 25, [['chickenbreast', 180], ['cos', 100], ['parmesan', 20], ['croutons', 30], ['caesar', 30], ['bread', 2, 'o']], `Cook and slice the chicken. ${SAFE} | Assemble the salad.`, 'Serve each ingredient separately.'),
  R('d-traybake', 'dinner', '🍗🫘', 'Chicken and chickpea tray bake', 60, [['chickenpieces', 200], ['chickpeas', 80], ['potato', 200, 's'], ['capsicum', 0.5], ['oliveoil', 10], ['herbs', 0]], `Arrange everything on a baking tray and season it. | Roast until the potatoes are tender. ${SAFE}`, 'Plain chicken and potatoes from the same tray.'),
  R('d-pizza', 'dinner', '🍕', 'Homemade pizza', 30, [['pizzabase', 0.5], ['passata', 60], ['chickenbreast', 100], ['capsicum', 0.25], ['cheese', 70]], `Cook the chicken first. ${SAFE} | Spread passata on the base and add the toppings and cheese. | Bake following the instructions on the pizza base.`, 'Plain cheese, or chicken and cheese, on one section.'),
  R('d-whitefish', 'dinner', '🐟🍋', 'Baked white fish and chips', 50, [['whitefish', 170], ['potato', 250, 's'], ['peas', 100], ['oliveoil', 10], ['lemon', 0.25, 'o'], ['herbs', 0, 'o']], 'Bake the potatoes as chips or wedges. | Cook the fish until it flakes easily. | Serve with peas.', 'Crumbed fish or nuggets with the same chips.'),
  R('d-meatballs', 'dinner', '🍝🧆', 'Homemade meatballs and pasta', 45, [['beefmince', 150], ['egg', 0.25], ['breadcrumbs', 15], ['pasta', 90, 's'], ['passata', 150], ['broccoli', 80], ['herbs', 0, 'o']], `Combine the mince, egg, breadcrumbs and herbs, and shape into meatballs. | Brown them, then simmer in the passata. ${SAFE} | Serve with pasta and broccoli.`, 'Meatballs, sauce and pasta kept separate.'),
  R('d-schnitzel', 'dinner', '🍗🥔', 'Chicken schnitzel night', 45, [['chickenbreast', 180], ['breadcrumbs', 40], ['egg', 0.5], ['potato', 250, 's'], ['saladveg', 100]], `Coat the chicken in egg, then breadcrumbs. | Cook thoroughly, or grill or bake it plain. ${SAFE} | Serve with potatoes and salad or vegetables.`, 'Familiar prepared schnitzels or nuggets with the same sides.'),
  R('d-curry', 'dinner', '🍛🍗', 'Mild chicken and chickpea curry', 40, [['chickenbreast', 150], ['chickpeas', 80], ['cannedtomato', 150], ['potato', 250, 's'], ['broccoli', 80], ['curry', 0], ['oliveoil', 5], ['rice', 75, 'o']], `Cook the chicken in a little olive oil. | Add the tomatoes, chickpeas and mild seasoning and simmer. ${SAFE} | Serve with potatoes, flatbread or rice.`, 'Set aside plain chicken before adding the sauce.'),
  R('d-lamb', 'dinner', '🍖🥕', 'Lamb chops and roast vegetables', 60, [['lamb', 220], ['potato', 250, 's'], ['pumpkin', 150], ['carrot', 75], ['greenbeans', 80], ['oliveoil', 10]], 'Roast the potatoes, pumpkin and carrots. | Cook the chops to at least 63°C in the centre and rest them for 3 to 5 minutes. | Serve with the green beans.', 'Serve everything separately.'),
  R('d-stirfry', 'dinner', '🥦🍜', 'Chicken and vegetable stir-fry', 25, [['chickenbreast', 150], ['broccoli', 80], ['capsicum', 0.5], ['zucchini', 75], ['oliveoil', 10], ['noodles', 90, 's'], ['stirsauce', 0]], `Cook the chicken in a pan. ${SAFE} | Set some aside plain. | Add the vegetables and mild sauce, and serve with noodles.`, 'Plain chicken and plain noodles.'),
  R('d-loaded', 'dinner', '🥔🧀', 'Loaded jacket potatoes', 60, [['potato', 300, 's'], ['cookedchicken', 100], ['cheese', 30], ['yoghurt', 30], ['saladveg', 80, 'o']], 'Bake the potatoes until soft. | Set out the toppings separately.', 'A plain potato with a favourite topping.'),

  R('f-nuggets', 'familiar', '🍗🍟', 'Chicken nuggets and chips', 25, [['nuggets', 150], ['chips', 200, 's']], 'Cook following the packet instructions.'),
  R('f-pasta', 'familiar', '🍝', 'Plain pasta', 15, [['pasta', 100, 's'], ['cheese', 25, 'o'], ['sauce', 0, 'o']], 'Cook the pasta and serve it plain, or with a favourite topping.'),
  R('f-fish', 'familiar', '🐟🍟', 'Crumbed fish and chips', 25, [['crumbedfish', 150], ['chips', 200, 's']], 'Cook following the packet instructions.'),
  R('f-potato', 'familiar', '🥔', 'Plain jacket potatoes', 60, [['potato', 300, 's'], ['cheese', 30, 'o'], ['topping', 0, 'o']], 'Bake until tender. | Serve any toppings separately.'),
  R('f-caesar', 'familiar', '🥗', 'Chicken Caesar salad, served separately', 25, [['chickenbreast', 150], ['cos', 80], ['parmesan', 15], ['croutons', 25], ['caesar', 25]], `Cook the chicken thoroughly. ${SAFE} | Serve each part separately.`),
  R('f-chpotato', 'familiar', '🍗🥔', 'Plain chicken and potatoes', 45, [['chickenbreast', 180], ['potato', 250, 's']], `Cook the chicken thoroughly. ${SAFE} | Prepare the potatoes the familiar way.`),
  R('f-chwrap', 'familiar', '🌯🧀', 'Chicken and cheese wraps', 5, [['cookedchicken', 100], ['wrap', 1, 's'], ['cheese', 30]], 'Assemble, and serve warm or cold.'),

  R('s-fruityog', 'snack', '🍓🥛', 'Fruit and yoghurt', 5, [['fruit', 1], ['yoghurt', 150]], 'Serve together or separately.'),
  R('s-hummus', 'snack', '🥕🫓', 'Hummus and crackers', 5, [['hummus', 50], ['crackers', 40], ['carrot', 50, 'o']], 'Serve the hummus with crackers, and carrot sticks if you like.'),
  R('s-applepb', 'snack', '🍎🥜', 'Apple and peanut butter', 5, [['apple', 1], ['peanutbutter', 20]], 'Slice the apple and serve with peanut butter.'),
  R('s-yogberry', 'snack', '🫐🥛', 'Yoghurt and berries', 5, [['yoghurt', 150], ['berries', 75]], 'Spoon the berries over the yoghurt.'),
  R('s-popcorn', 'snack', '🍿', 'Popcorn', 5, [['popcorn', 25], ['sauce', 0, 'o']], 'Pop the kernels and add a favourite seasoning.'),
  R('s-cheese', 'snack', '🧀🫓', 'Cheese and crackers', 5, [['cheese', 30], ['crackers', 40]], 'Serve together.'),
  R('s-banana', 'snack', '🍌', 'Bananas', 1, [['banana', 1]], 'Ready when you are.'),
  R('s-mandarin', 'snack', '🍊', 'Mandarins', 1, [['mandarin', 1]], 'Ready when you are.'),
  R('s-pear', 'snack', '🍐', 'Pears', 1, [['pear', 1]], 'Ready when you are.'),
  R('s-toast', 'snack', '🍞', 'Toast', 5, [['bread', 2]], 'Toast it and add a favourite spread.'),
  R('s-nuts', 'snack', '🥜', 'Nuts', 1, [['nuts', 30]], 'Serve where nuts are safe for everyone. Whole nuts aren\'t suitable for children under five.'),
  R('s-treat', 'snack', '🍫', 'Chocolate or a favourite treat', 1, [['chocolate', 1]], 'Enjoy it.'),
];

// ---------- amounts ----------
const trim = (n, d = 2) => String(Math.round(n * 10 ** d) / 10 ** d);
// For reading: 1050 g is "1.05 kg", 2.5 eggs is "2.5"
export function amount(q, unit) {
  if (unit === 'taste' || !q) return 'as you like';
  if (unit === 'g') return q >= 1000 ? `${trim(q / 1000)} kg` : `${trim(q, 0)} g`;
  if (unit === 'ml') return q >= 1000 ? `${trim(q / 1000)} L` : `${trim(q, 0)} mL`;
  if (unit === 'each') return trim(q);
  return `${trim(q)} ${q === 1 ? UNITS[unit].replace(/s$/, '') : UNITS[unit]}`;
}
// For buying: whole eggs and slices, and grams rounded up to the next 10. The exact total is kept separately.
export const toBuy = (q, unit) => (unit === 'g' || unit === 'ml' ? Math.ceil(q / 10 - 1e-6) * 10 : Math.ceil(q - 1e-6));
const plural = (n, w) => (n === 1 ? w : w === 'loaf' ? 'loaves' : w === 'dozen' ? 'dozen' : /(box)$/.test(w) ? `${w}es` : `${w}s`);
export function packs(q, ing) {
  if (!ing.size || !q) return '';
  const n = Math.ceil(q / ing.size - 1e-6);
  return `about ${n} ${/^\d/.test(ing.pack) ? '× ' : ''}${plural(n, ing.pack)}`;
}
export const ingredientOf = (x) => INGREDIENTS[x.k] || { name: x.name || x.k, cat: x.cat || 'other', unit: x.unit || 'each' };

/* ---------- the shopping sums ----------
   items: the week's meals, each { id, recipe_id, servings, times, pick, side_from }.
   pick turns single ingredients on or off, e.g. { nuts: true, chips: false }.
   side_from: this alternative eats the main meal's side, so its own side isn't bought and the main's side is cooked for everyone. */
/* The days a meal is planned for, 0 = Monday. Choosing them is optional.
   Kept inside pick as _days, so repeated weeks and saved menus bring their days along. */
export const daysOf = (item) => item?.pick?._days || [];
export const withDays = (pick, days) => { const { _days, ...rest } = pick || {}; return days.length ? { ...rest, _days: [...days].sort((a, b) => a - b) } : rest; };
export const wants = (item, x) => item.pick?.[x.k] ?? !x.opt;
export function shoppingTotals(items, recipeOf) {
  const out = new Map();
  const add = (x, q, from) => {
    const row = out.get(x.k) || { key: x.k, ing: ingredientOf(x), q: 0, from: new Set() };
    row.q += q; row.from.add(from); out.set(x.k, row);
  };
  for (const it of items) {
    const r = recipeOf(it.recipe_id); if (!r) continue;
    const main = it.side_from && items.find((m) => m.id === it.side_from);
    const sharing = main && recipeOf(main.recipe_id)?.ing.some((x) => x.side && wants(main, x));
    const guests = items.filter((g) => g.side_from === it.id && recipeOf(g.recipe_id));
    for (const x of r.ing) {
      if (!wants(it, x) || (sharing && x.side)) continue;
      add(x, x.q * it.servings * it.times, r.name);
      if (x.side) guests.forEach((g) => add(x, x.q * g.servings * g.times, r.name));
    }
  }
  return out;
}
/* Has a ticked item changed since it was ticked? 'more' needs another look; 'less' stays ticked. */
export function tickState(total, tickedAt) {
  if (tickedAt == null) return 'open';
  if (total > tickedAt + 0.01) return 'more';
  return total < tickedAt - 0.01 ? 'less' : 'done';
}
