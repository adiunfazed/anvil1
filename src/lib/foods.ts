/**
 * Foods you can log by name. The values per 100 g are the same reference table the photo scanner
 * uses on the server (coach-worker/worker.js FOODS: USDA FoodData Central; Indian staples from
 * IFCT-style values); a unit test keeps the two identical. Servings are common household amounts.
 */

/** [kcal, protein g, carbs g, fat g] per 100 g as eaten */
export type Per100 = [number, number, number, number];

export interface Food {
  key: string; // the reference key (same as the worker's)
  name: string;
  /** other words people search with */
  aliases: string[];
  per100: Per100;
  /** a household serving ("roti", 40 g). Absent: grams only. */
  unit?: { one: string; many: string; g: number };
  /** grams to start with when there's no household serving */
  grams?: number;
}

const F = (key: string, name: string, per100: Per100, unit: [string, string, number] | number, aliases = ''): Food => ({
  key,
  name,
  per100,
  aliases: aliases ? aliases.split(',').map((a) => a.trim()) : [],
  ...(typeof unit === 'number' ? { grams: unit } : { unit: { one: unit[0], many: unit[1], g: unit[2] } }),
});

export const FOODS: Food[] = [
  // grains and staples
  F('rice_white_cooked', 'White rice, cooked', [130, 2.7, 28.2, 0.3], ['katori', 'katoris', 150], 'chawal, rice, steamed rice, basmati'),
  F('rice_brown_cooked', 'Brown rice, cooked', [123, 2.7, 25.6, 1.0], ['katori', 'katoris', 150], 'rice'),
  F('quinoa_cooked', 'Quinoa, cooked', [120, 4.4, 21.3, 1.9], ['katori', 'katoris', 150]),
  F('roti_chapati_plain', 'Roti / chapati', [260, 9.8, 52, 1.9], ['roti', 'rotis', 40], 'chapati, phulka, fulka, roti'),
  F('paratha_plain', 'Paratha, plain', [326, 6.4, 45.6, 13.2], ['paratha', 'parathas', 80], 'parantha'),
  F('bread_white', 'White bread', [266, 7.6, 50.6, 3.3], ['slice', 'slices', 25], 'toast, bread'),
  F('bread_whole_wheat', 'Brown bread', [252, 12.4, 42.7, 3.5], ['slice', 'slices', 28], 'whole wheat bread, atta bread, toast'),
  F('pasta_cooked', 'Pasta, cooked', [158, 5.8, 30.9, 0.9], ['cup', 'cups', 140], 'spaghetti, macaroni, penne'),
  F('oats_dry', 'Oats, dry', [379, 13.2, 67.7, 6.5], ['serving (40 g)', 'servings (40 g)', 40], 'rolled oats, oatmeal'),
  F('oatmeal_cooked_in_water', 'Oatmeal, cooked in water', [71, 2.5, 12, 1.5], ['bowl', 'bowls', 240], 'porridge, oats'),
  F('cornflakes', 'Cornflakes', [357, 7.5, 84, 0.4], ['bowl (30 g)', 'bowls (30 g)', 30], 'cereal'),
  F('potato_boiled', 'Potato, boiled', [86, 1.7, 20, 0.1], ['medium potato', 'medium potatoes', 150], 'aloo'),
  F('sweet_potato_baked', 'Sweet potato, baked', [90, 2, 20.7, 0.2], ['medium sweet potato', 'medium sweet potatoes', 130], 'shakarkandi'),
  F('french_fries', 'French fries', [312, 3.4, 41.4, 14.7], ['medium serving', 'medium servings', 115], 'fries, chips'),
  F('sweet_corn_cooked', 'Sweet corn, cooked', [96, 3.4, 21, 1.5], ['cup', 'cups', 145], 'corn, bhutta, makai'),
  // pulses and protein
  F('lentils_dal_cooked_plain', 'Dal, cooked', [116, 9, 20.1, 0.4], ['katori', 'katoris', 150], 'daal, lentils, moong, masoor, toor, arhar'),
  F('chickpeas_chana_cooked', 'Chickpeas (chana), cooked', [164, 8.9, 27.4, 2.6], ['katori', 'katoris', 150], 'chana, chole, kabuli chana, garbanzo'),
  F('kidney_beans_rajma_cooked', 'Rajma, cooked', [127, 8.7, 22.8, 0.5], ['katori', 'katoris', 150], 'kidney beans, rajma'),
  F('hummus', 'Hummus', [166, 7.9, 14.3, 9.6], ['tablespoon', 'tablespoons', 15]),
  F('paneer', 'Paneer', [265, 18.3, 1.2, 20.8], 100, 'cottage cheese'),
  F('tofu_firm', 'Tofu, firm', [144, 17.3, 2.8, 8.7], 100, 'soya paneer'),
  F('egg_whole_boiled', 'Egg, boiled', [155, 12.6, 1.1, 10.6], ['egg', 'eggs', 50], 'anda, eggs, boiled egg'),
  F('egg_fried', 'Egg, fried', [196, 13.6, 0.8, 14.8], ['egg', 'eggs', 46], 'omelette, omelet, fried egg, anda'),
  F('egg_white_cooked', 'Egg white, cooked', [52, 10.9, 0.7, 0.2], ['egg white', 'egg whites', 33], 'whites'),
  F('chicken_breast_cooked_skinless', 'Chicken breast, cooked', [165, 31, 0, 3.6], 150, 'chicken, grilled chicken'),
  F('chicken_thigh_cooked_skinless', 'Chicken thigh, cooked', [209, 26, 0, 10.9], 120, 'chicken leg, chicken'),
  F('fish_white_cooked', 'White fish, cooked', [105, 22.8, 0, 0.9], 150, 'fish, basa, tilapia, cod, rohu'),
  F('salmon_cooked', 'Salmon, cooked', [206, 22.1, 0, 12.4], 120, 'fish'),
  F('tuna_canned_in_water', 'Tuna, canned in water', [116, 25.5, 0, 0.8], 100, 'tuna, fish'),
  F('prawns_shrimp_cooked', 'Prawns, cooked', [99, 24, 0.2, 0.3], 100, 'shrimp, jhinga'),
  F('lamb_mutton_cooked', 'Mutton, cooked', [283, 24.8, 0, 19.7], 120, 'lamb, goat, mutton'),
  F('beef_mince_cooked_85_lean', 'Beef mince, cooked', [250, 25.9, 0, 15.4], 120, 'ground beef, keema'),
  // dairy
  F('milk_whole', 'Milk, full cream', [61, 3.2, 4.8, 3.3], ['glass (250 ml)', 'glasses (250 ml)', 250], 'doodh, milk, whole milk'),
  F('milk_toned', 'Milk, toned', [58, 3.1, 4.7, 3.0], ['glass (250 ml)', 'glasses (250 ml)', 250], 'doodh, milk'),
  F('milk_skim', 'Milk, skimmed', [34, 3.4, 5, 0.1], ['glass (250 ml)', 'glasses (250 ml)', 250], 'doodh, milk, double toned'),
  F('curd_yogurt_plain_whole', 'Curd (dahi)', [61, 3.5, 4.7, 3.3], ['katori', 'katoris', 150], 'dahi, yogurt, yoghurt, curd'),
  F('greek_yogurt_plain_nonfat', 'Greek yogurt, plain', [59, 10.2, 3.6, 0.4], ['cup (170 g)', 'cups (170 g)', 170], 'hung curd, greek yoghurt'),
  F('cheese_cheddar', 'Cheese, cheddar', [403, 24.9, 1.3, 33.1], ['slice', 'slices', 21], 'cheese slice'),
  F('whey_protein_powder', 'Whey protein', [400, 78, 10, 6], ['scoop (30 g)', 'scoops (30 g)', 30], 'protein shake, whey, protein powder'),
  // fats, nuts and spreads
  F('butter', 'Butter', [717, 0.9, 0.1, 81.1], ['teaspoon', 'teaspoons', 5], 'makhan'),
  F('ghee', 'Ghee', [876, 0.3, 0, 99.5], ['teaspoon', 'teaspoons', 5], 'desi ghee, clarified butter'),
  F('cooking_oil', 'Cooking oil', [884, 0, 0, 100], ['tablespoon', 'tablespoons', 14], 'oil, olive oil, mustard oil'),
  F('mayonnaise', 'Mayonnaise', [680, 1, 0.6, 75], ['tablespoon', 'tablespoons', 14], 'mayo'),
  F('peanut_butter', 'Peanut butter', [588, 25.1, 20, 50.4], ['tablespoon', 'tablespoons', 16], 'pb'),
  F('almonds', 'Almonds', [579, 21.2, 21.6, 49.9], ['handful (28 g)', 'handfuls (28 g)', 28], 'badam, nuts'),
  F('peanuts_roasted', 'Peanuts, roasted', [585, 24.4, 21.3, 49.7], ['handful (28 g)', 'handfuls (28 g)', 28], 'moongphali, groundnuts, nuts'),
  F('cashews', 'Cashews', [553, 18.2, 30.2, 43.9], ['handful (28 g)', 'handfuls (28 g)', 28], 'kaju, nuts'),
  F('walnuts', 'Walnuts', [654, 15.2, 13.7, 65.2], ['handful (28 g)', 'handfuls (28 g)', 28], 'akhrot, nuts'),
  // fruit
  F('avocado', 'Avocado', [160, 2, 8.5, 14.7], ['avocado', 'avocados', 136]),
  F('banana', 'Banana', [89, 1.1, 22.8, 0.3], ['medium banana', 'medium bananas', 118], 'kela'),
  F('apple', 'Apple', [52, 0.3, 13.8, 0.2], ['medium apple', 'medium apples', 182], 'seb'),
  F('orange', 'Orange', [47, 0.9, 11.8, 0.1], ['orange', 'oranges', 131], 'santra'),
  F('mango', 'Mango', [60, 0.8, 15, 0.4], ['mango', 'mangoes', 200], 'aam'),
  F('grapes', 'Grapes', [69, 0.7, 18.1, 0.2], ['cup', 'cups', 151], 'angoor'),
  F('watermelon', 'Watermelon', [30, 0.6, 7.6, 0.2], ['cup, diced', 'cups, diced', 152], 'tarbooz'),
  F('papaya', 'Papaya', [43, 0.5, 10.8, 0.3], ['cup, diced', 'cups, diced', 145], 'papita'),
  F('pineapple', 'Pineapple', [50, 0.5, 13.1, 0.1], ['cup, diced', 'cups, diced', 165], 'ananas'),
  F('strawberries', 'Strawberries', [32, 0.7, 7.7, 0.3], ['cup', 'cups', 152]),
  F('dates', 'Dates', [277, 1.8, 75, 0.2], ['date', 'dates', 8], 'khajur'),
  // vegetables
  F('broccoli_cooked', 'Broccoli, cooked', [35, 2.4, 7.2, 0.4], ['cup', 'cups', 156]),
  F('spinach_cooked', 'Spinach, cooked', [23, 3, 3.8, 0.3], ['cup', 'cups', 180], 'palak'),
  F('mixed_vegetables_cooked_plain', 'Mixed vegetables, cooked', [65, 2.9, 13.1, 0.2], ['katori', 'katoris', 150], 'sabzi, veg, vegetables, sabji'),
  F('cucumber', 'Cucumber', [15, 0.7, 3.6, 0.1], ['medium cucumber', 'medium cucumbers', 200], 'kheera, salad'),
  F('tomato', 'Tomato', [18, 0.9, 3.9, 0.2], ['medium tomato', 'medium tomatoes', 123], 'tamatar'),
  F('onion_raw', 'Onion, raw', [40, 1.1, 9.3, 0.1], ['medium onion', 'medium onions', 110], 'pyaz, kanda'),
  F('carrot_raw', 'Carrot, raw', [41, 0.9, 9.6, 0.2], ['medium carrot', 'medium carrots', 61], 'gajar'),
  F('lettuce_salad_greens', 'Salad greens', [15, 1.4, 2.9, 0.2], ['bowl', 'bowls', 50], 'lettuce, salad'),
  // treats and drinks
  F('pizza_cheese', 'Pizza, cheese', [266, 11.4, 33.3, 9.7], ['slice', 'slices', 107], 'pizza, margherita'),
  F('chocolate_dark_70', 'Dark chocolate (70%)', [598, 7.8, 45.9, 42.6], ['square (10 g)', 'squares (10 g)', 10], 'chocolate'),
  F('chocolate_milk', 'Milk chocolate', [535, 7.7, 59.4, 29.7], ['square (10 g)', 'squares (10 g)', 10], 'chocolate, dairy milk'),
  F('ice_cream_vanilla', 'Ice cream', [207, 3.5, 23.6, 11], ['scoop', 'scoops', 66], 'icecream'),
  F('sugar', 'Sugar', [387, 0, 100, 0], ['teaspoon', 'teaspoons', 4], 'cheeni, shakkar'),
  F('honey', 'Honey', [304, 0.3, 82.4, 0], ['tablespoon', 'tablespoons', 21], 'shahad'),
  F('cola_soft_drink', 'Cola / soft drink', [41, 0, 10.6, 0], ['can (330 ml)', 'cans (330 ml)', 330], 'coke, pepsi, soda, cold drink'),
  F('orange_juice', 'Orange juice', [45, 0.7, 10.4, 0.2], ['glass (250 ml)', 'glasses (250 ml)', 250], 'juice'),
  F('black_coffee_or_tea', 'Black coffee or tea', [1, 0.1, 0, 0], ['cup', 'cups', 240], 'coffee, tea, chai, americano, green tea'),
];

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Best matches first: name start, then word start, then anywhere, in name or aliases. */
export function searchFoods(q: string, n = 20): Food[] {
  const t = norm(q);
  if (!t) return [];
  const score = (f: Food): number => {
    const name = norm(f.name);
    const al = f.aliases.map(norm);
    if (name.startsWith(t)) return 5;
    if (al.some((a) => a.startsWith(t))) return 4;
    if (name.split(' ').some((w) => w.startsWith(t))) return 3;
    if (al.some((a) => a.split(' ').some((w) => w.startsWith(t)))) return 2;
    if (name.includes(t) || al.some((a) => a.includes(t))) return 1;
    return 0;
  };
  return FOODS.map((f) => ({ f, s: score(f) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.f.name.localeCompare(b.f.name))
    .slice(0, n)
    .map((x) => x.f);
}

/** Nutrition for an amount in grams, rounded the way the food log stores it. */
export function forGrams(f: Food, g: number) {
  const k = g / 100;
  return { kcal: Math.round(f.per100[0] * k), protein: Math.round(f.per100[1] * k), carbs: Math.round(f.per100[2] * k), fat: Math.round(f.per100[3] * k) };
}

/** "2 rotis", "1½ katoris", "150 g" */
export function amountLabel(f: Food, servings: number | null, grams: number): string {
  if (servings !== null && f.unit) {
    const whole = Math.floor(servings);
    const half = servings - whole >= 0.5;
    const n = whole === 0 && half ? '½' : `${whole}${half ? '½' : ''}`;
    return `${n} ${servings > 1 ? f.unit.many : f.unit.one}`;
  }
  return `${Math.round(grams)} g`;
}
