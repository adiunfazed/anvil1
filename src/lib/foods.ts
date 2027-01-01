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
  /** looked up by Spotr (not in the table): values are an AI estimate */
  ai?: boolean;
}

export const FOOD_BY_KEY = new Map<string, Food>();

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
  F('black_coffee_or_tea', 'Black coffee or tea', [1, 0.1, 0, 0], ['cup', 'cups', 240], 'coffee, tea, americano, green tea'),

  // ---- more foods (app only: search, the log and editing a scan). Home-style recipe values for
  // mixed dishes, per 100 g as served; USDA FoodData Central / IFCT where they exist.
  // breakfast
  F('idli', 'Idli', [146, 4.8, 30, 0.6], ['idli', 'idlis', 40], 'idly, south indian'),
  F('dosa_plain', 'Dosa, plain', [190, 4, 29, 6.3], ['dosa', 'dosas', 90], 'dosai, sada dosa'),
  F('masala_dosa', 'Masala dosa', [180, 3.9, 25, 7], ['masala dosa', 'masala dosas', 180], 'dosa'),
  F('uttapam', 'Uttapam', [160, 4.5, 25, 4.8], ['uttapam', 'uttapams', 120], 'uthappam'),
  F('medu_vada', 'Medu vada', [275, 9, 29, 14], ['vada', 'vadas', 45], 'vada, vadai'),
  F('sambar', 'Sambar', [65, 3.2, 9, 1.8], ['katori', 'katoris', 150], 'sambhar'),
  F('rasam', 'Rasam', [35, 1.2, 5, 1.1], ['katori', 'katoris', 150]),
  F('coconut_chutney', 'Coconut chutney', [210, 2.5, 8, 19], ['tablespoon', 'tablespoons', 20], 'chutney'),
  F('poha', 'Poha', [158, 3, 26, 4.8], ['plate', 'plates', 180], 'pohe, flattened rice'),
  F('upma', 'Upma', [150, 3.5, 22, 5.3], ['bowl', 'bowls', 200], 'rava upma, suji'),
  F('aloo_paratha', 'Aloo paratha', [228, 5, 32, 9], ['paratha', 'parathas', 120], 'potato paratha, parantha'),
  F('paneer_paratha', 'Paneer paratha', [260, 9, 30, 11.5], ['paratha', 'parathas', 120], 'parantha'),
  F('gobi_paratha', 'Gobi paratha', [215, 5, 31, 8], ['paratha', 'parathas', 120], 'cauliflower paratha, parantha'),
  F('puri', 'Puri', [370, 6.5, 44, 18.5], ['puri', 'puris', 25], 'poori'),
  F('bhatura', 'Bhatura', [330, 7, 45, 13.5], ['bhatura', 'bhaturas', 75], 'bhature'),
  F('naan_plain', 'Naan', [290, 9, 50, 5.7], ['naan', 'naans', 90], 'nan'),
  F('butter_naan', 'Butter naan', [320, 8.5, 48, 10], ['naan', 'naans', 95], 'nan'),
  F('tandoori_roti', 'Tandoori roti', [270, 9, 54, 2], ['roti', 'rotis', 50], 'tandoor roti'),
  F('thepla', 'Thepla', [300, 8, 40, 12], ['thepla', 'theplas', 40]),
  F('besan_chilla', 'Besan chilla', [190, 9, 20, 8], ['chilla', 'chillas', 80], 'cheela, pudla'),
  F('dhokla', 'Dhokla', [160, 6, 24, 4.5], ['piece', 'pieces', 30], 'khaman'),
  F('omelette_masala', 'Omelette', [180, 11.5, 2.5, 14], ['2-egg omelette', '2-egg omelettes', 120], 'masala omelette, omelet, anda'),
  F('egg_bhurji', 'Egg bhurji', [200, 12, 3, 15.5], ['serving (2 eggs)', 'servings (2 eggs)', 110], 'scrambled eggs, anda bhurji'),
  F('scrambled_eggs', 'Scrambled eggs', [170, 11, 2, 13], ['serving (2 eggs)', 'servings (2 eggs)', 100], 'eggs'),
  F('pancakes', 'Pancakes', [227, 6.4, 28, 10], ['pancake', 'pancakes', 40]),
  F('french_toast', 'French toast', [230, 8, 25, 11], ['slice', 'slices', 65], 'bread toast'),
  F('croissant', 'Croissant', [406, 8.2, 45.8, 21], ['croissant', 'croissants', 60]),
  F('muesli', 'Muesli', [360, 10, 66, 6], ['bowl (50 g)', 'bowls (50 g)', 50], 'granola, cereal'),
  F('bread_butter_toast', 'Butter toast', [370, 7, 45, 18], ['slice', 'slices', 32], 'toast, bread butter'),
  // rice dishes
  F('khichdi', 'Khichdi', [120, 4.2, 20, 2.6], ['bowl', 'bowls', 250], 'khichri'),
  F('veg_pulao', 'Veg pulao', [150, 3.2, 25, 4.2], ['plate', 'plates', 250], 'pulav, pilaf'),
  F('jeera_rice', 'Jeera rice', [160, 3, 28, 4], ['katori', 'katoris', 150], 'cumin rice'),
  F('chicken_biryani', 'Chicken biryani', [180, 9, 22, 6.2], ['plate', 'plates', 300], 'biriyani, biryani'),
  F('mutton_biryani', 'Mutton biryani', [200, 9.5, 21, 8.8], ['plate', 'plates', 300], 'biriyani, biryani'),
  F('veg_biryani', 'Veg biryani', [150, 3.5, 24, 4.6], ['plate', 'plates', 300], 'biriyani, biryani'),
  F('egg_biryani', 'Egg biryani', [170, 6.5, 22, 6.3], ['plate', 'plates', 300], 'biriyani, biryani'),
  F('curd_rice', 'Curd rice', [120, 3.2, 18, 3.8], ['bowl', 'bowls', 200], 'dahi chawal, thayir sadam'),
  F('lemon_rice', 'Lemon rice', [170, 3, 28, 5.2], ['plate', 'plates', 200], 'chitranna'),
  F('veg_fried_rice', 'Veg fried rice', [165, 3.5, 26, 5.2], ['plate', 'plates', 250], 'fried rice'),
  F('chicken_fried_rice', 'Chicken fried rice', [175, 7, 23, 6], ['plate', 'plates', 250], 'fried rice'),
  // dals and curries
  F('dal_tadka', 'Dal tadka', [130, 6.5, 15, 5], ['katori', 'katoris', 150], 'dal fry, daal, yellow dal'),
  F('dal_makhani', 'Dal makhani', [150, 6, 14, 7.8], ['katori', 'katoris', 150], 'kali dal, daal'),
  F('chole_masala', 'Chole', [150, 6.5, 18, 5.8], ['katori', 'katoris', 150], 'chana masala, chickpea curry'),
  F('rajma_masala', 'Rajma masala', [140, 6.5, 17, 5.2], ['katori', 'katoris', 150], 'rajma chawal, kidney bean curry'),
  F('black_chana_cooked', 'Black chana, cooked', [160, 8.5, 26, 2.7], ['katori', 'katoris', 150], 'kala chana'),
  F('kadhi', 'Kadhi', [95, 3.5, 8, 5.5], ['katori', 'katoris', 150], 'kadhi pakora, karhi'),
  F('palak_paneer', 'Palak paneer', [160, 7.5, 6, 12], ['katori', 'katoris', 150], 'saag paneer'),
  F('paneer_butter_masala', 'Paneer butter masala', [230, 8, 9, 18], ['katori', 'katoris', 150], 'shahi paneer, paneer makhani'),
  F('matar_paneer', 'Matar paneer', [170, 7.5, 9, 11.8], ['katori', 'katoris', 150], 'mutter paneer'),
  F('kadai_paneer', 'Kadai paneer', [200, 9, 7, 15], ['katori', 'katoris', 150], 'karahi paneer'),
  F('paneer_tikka', 'Paneer tikka', [240, 15, 6, 17.5], ['piece', 'pieces', 30]),
  F('paneer_bhurji', 'Paneer bhurji', [250, 14, 6, 19], ['katori', 'katoris', 120], 'scrambled paneer'),
  F('aloo_gobi', 'Aloo gobi', [110, 2.5, 12, 6], ['katori', 'katoris', 150], 'gobi aloo'),
  F('bhindi_masala', 'Bhindi masala', [120, 2.5, 10, 8], ['katori', 'katoris', 150], 'okra, bhindi fry'),
  F('baingan_bharta', 'Baingan bharta', [100, 2, 9, 6.3], ['katori', 'katoris', 150], 'brinjal, eggplant'),
  F('aloo_sabzi', 'Aloo sabzi', [120, 2, 15, 5.8], ['katori', 'katoris', 150], 'potato curry, aloo sabji, jeera aloo'),
  F('mixed_veg_curry', 'Mixed veg curry', [105, 2.5, 10, 6.2], ['katori', 'katoris', 150], 'veg curry, sabzi'),
  F('soya_chunks_cooked', 'Soya chunks, cooked', [116, 17.3, 11, 0.2], ['katori', 'katoris', 100], 'soya, nutrela, meal maker'),
  F('soya_chunks_dry', 'Soya chunks, dry', [345, 52, 33, 0.5], ['handful (25 g)', 'handfuls (25 g)', 25], 'soya, nutrela, meal maker'),
  F('moong_sprouts', 'Moong sprouts', [30, 3, 5.9, 0.2], ['katori', 'katoris', 100], 'sprouts, ankurit'),
  F('butter_chicken', 'Butter chicken', [190, 13, 6, 12.8], ['katori', 'katoris', 150], 'murgh makhani'),
  F('chicken_curry', 'Chicken curry', [150, 13.5, 4.5, 8.8], ['katori', 'katoris', 150], 'chicken masala, murgh'),
  F('chicken_tikka_masala', 'Chicken tikka masala', [170, 14, 6, 10], ['katori', 'katoris', 150]),
  F('tandoori_chicken', 'Tandoori chicken', [165, 25, 3, 6], ['leg piece', 'leg pieces', 120], 'chicken leg'),
  F('chicken_tikka', 'Chicken tikka', [175, 26, 3, 6.7], ['piece', 'pieces', 30], 'chicken kebab'),
  F('seekh_kebab', 'Seekh kebab', [230, 17, 4, 16], ['kebab', 'kebabs', 50], 'kabab, kebab'),
  F('mutton_curry', 'Mutton curry', [190, 14, 4, 13], ['katori', 'katoris', 150], 'goat curry, rogan josh'),
  F('keema_curry', 'Keema', [210, 15, 5, 14.5], ['katori', 'katoris', 150], 'kheema, mince curry'),
  F('egg_curry', 'Egg curry', [150, 8, 5, 11], ['egg with gravy', 'eggs with gravy', 100], 'anda curry'),
  F('fish_curry', 'Fish curry', [140, 13, 4, 8], ['katori', 'katoris', 150], 'machli'),
  F('fish_fry', 'Fish fry', [230, 20, 8, 13], ['piece', 'pieces', 80], 'fried fish, machli fry'),
  F('prawn_curry', 'Prawn curry', [140, 13, 5, 7.5], ['katori', 'katoris', 150], 'shrimp curry, jhinga'),
  F('chicken_breast_raw', 'Chicken breast, raw', [120, 22.5, 0, 2.6], 200, 'chicken'),
  // street food and snacks
  F('samosa', 'Samosa', [262, 4.5, 30, 14], ['samosa', 'samosas', 70]),
  F('kachori', 'Kachori', [400, 8, 45, 21], ['kachori', 'kachoris', 50]),
  F('pakora', 'Pakora', [300, 7, 28, 18], ['piece', 'pieces', 20], 'pakoda, bhaji, bhajiya, fritters'),
  F('vada_pav', 'Vada pav', [290, 7, 40, 11], ['vada pav', 'vada pavs', 150], 'wada pav'),
  F('pav_bhaji', 'Pav bhaji', [190, 4.8, 27, 7], ['plate (2 pav)', 'plates (2 pav)', 300]),
  F('pani_puri', 'Pani puri', [180, 3.5, 30, 5], ['piece', 'pieces', 18], 'golgappa, puchka'),
  F('bhel_puri', 'Bhel puri', [190, 5, 32, 4.8], ['plate', 'plates', 150], 'bhel, chaat'),
  F('veg_momos', 'Veg momos', [150, 4.5, 26, 3], ['piece', 'pieces', 30], 'momo, dumplings'),
  F('chicken_momos', 'Chicken momos', [175, 9, 22, 5.5], ['piece', 'pieces', 30], 'momo, dumplings'),
  F('instant_noodles', 'Instant noodles, cooked', [138, 3.3, 19, 5.4], ['packet', 'packets', 220], 'maggi, ramen'),
  F('hakka_noodles', 'Hakka noodles', [170, 4, 25, 6], ['plate', 'plates', 250], 'chow mein, noodles'),
  F('spring_roll', 'Spring roll', [250, 5, 28, 13], ['roll', 'rolls', 60]),
  F('chicken_roll', 'Chicken roll', [220, 11, 24, 9], ['roll', 'rolls', 200], 'kathi roll, frankie'),
  F('paneer_roll', 'Paneer roll', [240, 9, 26, 11], ['roll', 'rolls', 200], 'kathi roll, frankie'),
  F('khakhra', 'Khakhra', [400, 12, 60, 12], ['khakhra', 'khakhras', 15]),
  F('namkeen', 'Namkeen / bhujia', [550, 13, 45, 35], ['handful (30 g)', 'handfuls (30 g)', 30], 'bhujia, mixture, chivda'),
  F('potato_chips', 'Potato chips', [536, 7, 53, 34.6], ['small pack (30 g)', 'small packs (30 g)', 30], 'crisps, lays, chips'),
  F('popcorn', 'Popcorn', [500, 9, 57, 28], ['bowl (30 g)', 'bowls (30 g)', 30]),
  F('makhana_roasted', 'Makhana, roasted', [350, 9.7, 77, 0.5], ['handful (15 g)', 'handfuls (15 g)', 15], 'fox nuts, lotus seeds'),
  F('biscuit_marie', 'Marie biscuits', [440, 7.5, 76, 11], ['biscuit', 'biscuits', 7], 'biscuit'),
  F('biscuit_digestive', 'Digestive biscuits', [480, 7, 65, 21], ['biscuit', 'biscuits', 15], 'biscuit'),
  F('cookie_choc_chip', 'Chocolate chip cookie', [490, 5, 65, 24], ['cookie', 'cookies', 15], 'cookies, biscuit'),
  F('protein_bar', 'Protein bar', [380, 30, 40, 12], ['bar', 'bars', 60]),
  F('granola_bar', 'Granola bar', [470, 10, 64, 20], ['bar', 'bars', 40], 'cereal bar'),
  F('peanut_chikki', 'Peanut chikki', [480, 13, 55, 23], ['piece', 'pieces', 25], 'chikki, gajak'),
  F('trail_mix', 'Trail mix', [460, 13, 45, 29], ['handful (30 g)', 'handfuls (30 g)', 30], 'dry fruits, mixed nuts'),
  // sweets and desserts
  F('gulab_jamun', 'Gulab jamun', [320, 5, 50, 11.5], ['piece', 'pieces', 40]),
  F('rasgulla', 'Rasgulla', [186, 4, 38, 2], ['piece', 'pieces', 50], 'rosogolla'),
  F('jalebi', 'Jalebi', [400, 3, 63, 15.5], ['piece', 'pieces', 30]),
  F('kheer', 'Kheer', [140, 4, 20, 5], ['katori', 'katoris', 150], 'payasam, rice pudding'),
  F('gajar_halwa', 'Gajar halwa', [250, 5, 30, 12.5], ['katori', 'katoris', 100], 'carrot halwa'),
  F('suji_halwa', 'Suji halwa', [330, 4, 45, 15], ['katori', 'katoris', 100], 'sheera, rava halwa'),
  F('besan_laddoo', 'Besan laddoo', [480, 9, 55, 25], ['laddoo', 'laddoos', 35], 'ladoo, laddu'),
  F('motichoor_laddoo', 'Motichoor laddoo', [420, 5, 55, 20], ['laddoo', 'laddoos', 30], 'ladoo, laddu'),
  F('kaju_katli', 'Kaju katli', [480, 9, 58, 24], ['piece', 'pieces', 15], 'kaju barfi'),
  F('barfi', 'Barfi', [410, 9, 55, 17], ['piece', 'pieces', 30], 'burfi, mithai'),
  F('rasmalai', 'Rasmalai', [210, 6.5, 25, 9.5], ['piece', 'pieces', 60]),
  F('cake', 'Cake', [380, 5, 52, 17], ['slice', 'slices', 80], 'pastry'),
  F('brownie', 'Brownie', [440, 5.5, 58, 21], ['piece', 'pieces', 60]),
  F('donut', 'Donut', [420, 5, 50, 22], ['donut', 'donuts', 60], 'doughnut'),
  F('muffin', 'Muffin', [380, 5.5, 52, 16.5], ['muffin', 'muffins', 110], 'cupcake'),
  // drinks
  F('chai_milk_sugar', 'Chai with milk and sugar', [45, 1.5, 6.5, 1.5], ['cup', 'cups', 150], 'tea, chai, masala chai'),
  F('coffee_milk_sugar', 'Coffee with milk and sugar', [50, 1.8, 7, 1.7], ['cup', 'cups', 150], 'coffee, latte, cappuccino'),
  F('cold_coffee', 'Cold coffee', [90, 3, 13, 3], ['glass', 'glasses', 250], 'iced coffee, frappe'),
  F('lassi_sweet', 'Lassi, sweet', [100, 3, 15, 3.2], ['glass', 'glasses', 250], 'lassi'),
  F('chaas', 'Chaas', [20, 1.3, 2, 0.8], ['glass', 'glasses', 250], 'buttermilk, mattha'),
  F('mango_shake', 'Mango shake', [95, 2.8, 15, 2.6], ['glass', 'glasses', 250], 'milkshake'),
  F('banana_shake', 'Banana shake', [90, 3, 14, 2.5], ['glass', 'glasses', 250], 'milkshake, smoothie'),
  F('hot_chocolate', 'Hot chocolate', [77, 3.5, 11, 2.3], ['cup', 'cups', 250], 'cocoa'),
  F('coconut_water', 'Coconut water', [19, 0.7, 3.7, 0.2], ['glass', 'glasses', 250], 'nariyal pani'),
  F('sugarcane_juice', 'Sugarcane juice', [73, 0.2, 18, 0], ['glass', 'glasses', 250], 'ganne ka ras'),
  F('apple_juice', 'Apple juice', [46, 0.1, 11.3, 0.1], ['glass (250 ml)', 'glasses (250 ml)', 250], 'juice'),
  F('lime_soda_sweet', 'Lime soda, sweet', [40, 0, 10, 0], ['glass', 'glasses', 300], 'nimbu soda, lemonade, shikanji'),
  F('energy_drink', 'Energy drink', [45, 0, 11, 0], ['can (250 ml)', 'cans (250 ml)', 250], 'red bull, monster'),
  F('soy_milk', 'Soy milk', [54, 3.3, 6, 1.8], ['glass (250 ml)', 'glasses (250 ml)', 250], 'soya milk'),
  F('almond_milk_unsweetened', 'Almond milk, unsweetened', [15, 0.6, 0.3, 1.2], ['glass (250 ml)', 'glasses (250 ml)', 250]),
  F('milk_buffalo', 'Milk, buffalo', [97, 3.7, 5.2, 6.9], ['glass (250 ml)', 'glasses (250 ml)', 250], 'doodh, bhains'),
  F('beer', 'Beer', [43, 0.5, 3.6, 0], ['bottle (330 ml)', 'bottles (330 ml)', 330]),
  F('wine', 'Wine', [85, 0.1, 2.6, 0], ['glass (150 ml)', 'glasses (150 ml)', 150], 'red wine, white wine'),
  F('spirits', 'Whisky / vodka / rum', [231, 0, 0, 0], ['peg (30 ml)', 'pegs (30 ml)', 30], 'whiskey, vodka, rum, gin, alcohol'),
  // fast food and international
  F('chicken_burger', 'Chicken burger', [250, 13, 25, 11], ['burger', 'burgers', 180], 'burger'),
  F('veg_burger', 'Veg burger', [230, 6, 32, 9], ['burger', 'burgers', 150], 'aloo tikki burger, burger'),
  F('cheeseburger', 'Cheeseburger', [265, 14, 25, 12.5], ['burger', 'burgers', 150], 'burger'),
  F('veg_sandwich', 'Veg sandwich', [210, 6, 30, 7.5], ['sandwich', 'sandwiches', 150], 'sandwich'),
  F('grilled_cheese_sandwich', 'Grilled cheese sandwich', [330, 12, 30, 18], ['sandwich', 'sandwiches', 120], 'cheese sandwich'),
  F('chicken_sandwich', 'Chicken sandwich', [230, 13, 24, 9], ['sandwich', 'sandwiches', 180], 'sandwich, sub'),
  F('egg_sandwich', 'Egg sandwich', [230, 10, 25, 10], ['sandwich', 'sandwiches', 150], 'sandwich'),
  F('chicken_wrap', 'Chicken wrap', [220, 12, 22, 9.5], ['wrap', 'wraps', 200], 'wrap, shawarma'),
  F('pizza_veg', 'Pizza, veg', [240, 10, 32, 8], ['slice', 'slices', 107], 'pizza'),
  F('pizza_chicken', 'Pizza, chicken', [260, 12.5, 30, 10], ['slice', 'slices', 110], 'pizza'),
  F('pizza_pepperoni', 'Pizza, pepperoni', [290, 12, 32, 13], ['slice', 'slices', 110], 'pizza'),
  F('garlic_bread', 'Garlic bread', [350, 8, 42, 16.5], ['slice', 'slices', 30]),
  F('pasta_white_sauce', 'Pasta in white sauce', [180, 6, 22, 7.5], ['plate', 'plates', 250], 'alfredo, pasta'),
  F('pasta_red_sauce', 'Pasta in red sauce', [140, 4.8, 24, 3], ['plate', 'plates', 250], 'arrabbiata, marinara, pasta'),
  F('mac_and_cheese', 'Mac and cheese', [170, 7, 20, 7], ['bowl', 'bowls', 200], 'macaroni, pasta'),
  F('fried_chicken', 'Fried chicken', [260, 22, 9, 15], ['piece', 'pieces', 100], 'kfc, chicken'),
  F('chicken_nuggets', 'Chicken nuggets', [296, 15, 17, 18.5], ['nugget', 'nuggets', 17], 'nuggets'),
  F('hot_dog', 'Hot dog', [290, 10.5, 24, 17], ['hot dog', 'hot dogs', 100]),
  F('tacos', 'Tacos', [220, 10, 20, 11], ['taco', 'tacos', 80], 'taco'),
  F('burrito', 'Burrito', [200, 8, 26, 7], ['burrito', 'burritos', 250]),
  F('sushi', 'Sushi', [145, 5, 28, 1.5], ['piece', 'pieces', 30], 'maki, sushi roll'),
  F('caesar_salad', 'Caesar salad', [130, 5, 6, 9.5], ['bowl', 'bowls', 200], 'salad'),
  F('salad_with_dressing', 'Green salad with dressing', [80, 1.5, 6, 5.5], ['bowl', 'bowls', 150], 'salad'),
  F('tomato_soup', 'Tomato soup', [40, 1, 7, 1], ['bowl', 'bowls', 250], 'soup'),
  F('sweet_corn_soup', 'Sweet corn soup', [55, 1.5, 10, 1], ['bowl', 'bowls', 250], 'soup'),
  F('chicken_soup', 'Chicken soup', [35, 4, 2, 1.2], ['bowl', 'bowls', 250], 'soup, clear soup'),
  F('manchow_soup', 'Manchow soup', [55, 1.8, 8, 1.8], ['bowl', 'bowls', 250], 'soup'),
  F('bacon', 'Bacon', [541, 37, 1.4, 42], ['slice', 'slices', 8]),
  F('chicken_sausage', 'Chicken sausage', [230, 14, 4, 17.5], ['sausage', 'sausages', 50], 'sausage'),
  F('tempeh', 'Tempeh', [192, 20.3, 7.6, 10.8], 100),
  F('edamame', 'Edamame', [121, 11.9, 8.9, 5.2], ['cup', 'cups', 155], 'soybeans'),
  // dairy
  F('cheese_mozzarella', 'Cheese, mozzarella', [300, 22, 2.2, 22.4], 30, 'cheese, pizza cheese'),
  F('cheese_slice', 'Cheese slice', [310, 18, 6, 24], ['slice', 'slices', 20], 'processed cheese, amul slice, cheese'),
  F('cottage_cheese_western', 'Cottage cheese (Western)', [98, 11, 3.4, 4.3], ['cup', 'cups', 210]),
  F('cream_fresh', 'Fresh cream', [340, 2.1, 2.8, 36], ['tablespoon', 'tablespoons', 15], 'malai, cream'),
  F('raita', 'Raita', [70, 3, 5, 4], ['katori', 'katoris', 100], 'boondi raita, dahi'),
  // fruit and vegetables
  F('guava', 'Guava', [68, 2.6, 14.3, 1], ['guava', 'guavas', 100], 'amrood'),
  F('pomegranate', 'Pomegranate', [83, 1.7, 18.7, 1.2], ['cup', 'cups', 87], 'anar'),
  F('kiwi', 'Kiwi', [61, 1.1, 14.7, 0.5], ['kiwi', 'kiwis', 75]),
  F('pear', 'Pear', [57, 0.4, 15.2, 0.1], ['pear', 'pears', 178], 'nashpati'),
  F('chikoo', 'Chikoo', [83, 0.4, 20, 1.1], ['chikoo', 'chikoos', 100], 'sapota, sapodilla'),
  F('litchi', 'Litchi', [66, 0.8, 16.5, 0.4], ['litchi', 'litchis', 10], 'lychee'),
  F('muskmelon', 'Muskmelon', [34, 0.8, 8.2, 0.2], ['cup, diced', 'cups, diced', 160], 'kharbuja, cantaloupe'),
  F('blueberries', 'Blueberries', [57, 0.7, 14.5, 0.3], ['cup', 'cups', 148], 'berries'),
  F('raisins', 'Raisins', [299, 3.1, 79, 0.5], ['handful (30 g)', 'handfuls (30 g)', 30], 'kishmish, dry fruits'),
  F('figs_dried', 'Figs, dried', [249, 3.3, 64, 0.9], ['fig', 'figs', 8], 'anjeer, dry fruits'),
  F('sprout_salad', 'Sprout salad', [60, 4, 9, 1], ['bowl', 'bowls', 150], 'salad, chaat'),
  F('cauliflower_cooked', 'Cauliflower, cooked', [23, 1.8, 4.1, 0.5], ['cup', 'cups', 124], 'gobi'),
  F('green_peas_cooked', 'Green peas, cooked', [84, 5.4, 15.6, 0.2], ['katori', 'katoris', 100], 'matar'),
  F('mushroom_cooked', 'Mushrooms, cooked', [28, 2.2, 5.3, 0.5], ['cup', 'cups', 156], 'mushroom'),
  F('beetroot', 'Beetroot', [43, 1.6, 9.6, 0.2], ['medium beetroot', 'medium beetroots', 82], 'chukandar'),
  // Regional Indian home-style dishes; recipe averages per 100 g as served.
  F('himachali_madra', 'Himachali madra', [131, 5.0, 12.0, 7.0], ['katori', 'katoris', 150], 'chana madra rajma madra himachali dham madra pahari madra madra चना मदरा मदरा'),
  F('himachali_sepu_vadi', 'Himachali sepu vadi', [118, 6.0, 10.0, 6.0], ['katori', 'katoris', 150], 'sepu badi sepu vadi palda himachali sepu सेपू बड़ी सेपू वड़ी'),
  F('himachali_siddu', 'Himachali siddu', [237, 6.0, 42.0, 5.0], ['piece', 'pieces', 100], 'siddu sidu stuffed siddu himachali siddu सिड्डू'),
  F('himachali_babru', 'Himachali babru', [288, 7.0, 38.0, 12.0], ['piece', 'pieces', 70], 'babru himachali kachori babroo बबरू'),
  F('himachali_patande', 'Himachali patande', [227, 6.0, 35.0, 7.0], ['piece', 'pieces', 60], 'patande patandey himachali pancake पतांडे'),
  F('himachali_khatta', 'Himachali khatta', [114, 1.5, 18.0, 4.0], ['katori', 'katoris', 150], 'khatta meetha chana khatta himachali khatta काला चना खट्टा'),
  F('himachali_tudkiya_bhaat', 'Himachali tudkiya bhaat', [150, 3.5, 24.0, 4.5], ['katori', 'katoris', 180], 'tudkiya bhath tudkiya bhaat pahari rice himachali rice तुडकिया भात'),
  F('himachali_gahat_dal', 'Himachali gahat dal', [124, 7.0, 15.0, 4.0], ['katori', 'katoris', 150], 'kulthi dal horse gram gahat ki dal pahari dal गहत दाल कुल्थी'),
  F('himachali_lingri_sabzi', 'Lingri (fiddlehead fern) sabzi', [85, 3.0, 7.0, 5.0], ['katori', 'katoris', 120], 'lingri lingad fiddlehead fern sabzi himachali lingri लिंगड़ी लिंगड़ी की सब्जी'),
  F('himachali_aloo_paleda', 'Himachali aloo palda', [109, 3.0, 13.0, 5.0], ['katori', 'katoris', 150], 'aloo palda aloo paleda pahari kadhi आलू पलदा'),
  F('punjabi_sarson_saag', 'Sarson da saag', [107, 4.0, 7.0, 7.0], ['katori', 'katoris', 150], 'sarson ka saag mustard greens saag सरसों का साग'),
  F('makki_roti', 'Makki di roti', [241, 5.0, 44.0, 5.0], ['roti', 'rotis', 60], 'makki roti maize roti cornmeal roti मक्की की रोटी'),
  F('punjabi_pindi_chole', 'Pindi chole', [167, 7.0, 19.0, 7.0], ['katori', 'katoris', 150], 'pindi chana pindi chole punjabi chole पिंडी छोले'),
  F('lauki_chana_dal', 'Lauki chana dal sabzi', [102, 4.5, 11.0, 4.5], ['katori', 'katoris', 150], 'lauki chana dal dudhi chana dal bottle gourd chana dal लौकी चना दाल'),
  F('tinda_masala', 'Tinda masala', [85, 2.0, 8.0, 5.0], ['katori', 'katoris', 150], 'tinda sabzi apple gourd tinda टिंडा मसाला'),
  F('bharwa_karela', 'Bharwa karela', [118, 2.5, 9.0, 8.0], ['piece', 'pieces', 80], 'stuffed bitter gourd bharwa karela karela भरवां करेला'),
  F('gatte_ki_sabzi', 'Rajasthani gatte ki sabzi', [153, 5.0, 13.0, 9.0], ['katori', 'katoris', 150], 'gatta curry besan gatta gatte ki sabji राजस्थानी गट्टे की सब्जी'),
  F('ker_sangri', 'Rajasthani ker sangri', [166, 4.0, 15.0, 10.0], ['katori', 'katoris', 120], 'ker sangri ker saangri rajasthan ker sangri केर सांगरी'),
  F('dal_baati', 'Dal baati', [283, 8.0, 38.0, 11.0], ['serving', 'servings', 250], 'dal bati dal baati rajasthani dal baati दाल बाटी'),
  F('gujarati_undhiyu', 'Gujarati undhiyu', [138, 3.5, 13.0, 8.0], ['katori', 'katoris', 150], 'undhiyu oondhiyu surti undhiyu ગુજરાતી ઊંધિયું ઉંધિયું'),
  F('sev_tameta', 'Gujarati sev tameta nu shaak', [163, 4.0, 12.0, 11.0], ['katori', 'katoris', 150], 'sev tameta sev tomato curry sev tamatar શેવ ટમેટા'),
  F('gujarati_kadhi', 'Gujarati kadhi', [80, 3.0, 8.0, 4.0], ['katori', 'katoris', 150], 'gujarati karhi kadhi ગુજરાતી કઢી કઢી'),
  F('maharashtrian_pithla', 'Maharashtrian pithla', [135, 6.0, 12.0, 7.0], ['katori', 'katoris', 150], 'pithla pitla zunka pithale पिठलं पिठला'),
  F('maharashtrian_bharli_vangi', 'Bharli vangi', [133, 3.0, 10.0, 9.0], ['katori', 'katoris', 150], 'bharli vangi stuffed brinjal maharashtrian भरली वांगी'),
  F('maharashtrian_misal', 'Misal pav', [205, 7.0, 24.0, 9.0], ['plate', 'plates', 250], 'misal usal misal pav मिसळ पाव'),
  F('bengali_shukto', 'Bengali shukto', [95, 2.5, 10.0, 5.0], ['katori', 'katoris', 150], 'shukto sukto bengali mixed vegetable curry শুকто শুক্তো'),
  F('bengali_aloo_posto', 'Bengali aloo posto', [162, 3.0, 15.0, 10.0], ['katori', 'katoris', 150], 'aloo posto alu posto potato poppy seed curry আলু পোস্ত'),
  F('south_indian_avial', 'Avial', [105, 2.5, 8.0, 7.0], ['katori', 'katoris', 150], 'aviyal avial kerala mixed vegetable coconut curry അവിയൽ'),
  F('south_indian_poriyal', 'Vegetable poriyal', [91, 2.5, 9.0, 5.0], ['katori', 'katoris', 120], 'poriyal thoran stir fried vegetables பொரியல்'),
  F('kerala_thoran', 'Kerala thoran', [105, 2.5, 8.0, 7.0], ['katori', 'katoris', 120], 'thoran cabbage thoran beans thoran തോരൻ'),
  F('andhra_pappu', 'Andhra tomato pappu', [125, 6.0, 14.0, 5.0], ['katori', 'katoris', 150], 'tomato pappu kandi pappu dal andhra పప్పు టమాట పప్పు'),
  F('kashmiri_haak', 'Kashmiri haak saag', [75, 2.5, 5.0, 5.0], ['katori', 'katoris', 150], 'haak haakh kashmiri collard greens हाक कश्मीरी हाक'),
  F('kashmiri_dum_aloo', 'Kashmiri dum aloo', [163, 3.0, 13.0, 11.0], ['katori', 'katoris', 150], 'dum olav kashmiri dum aloo कश्मीरी दम आलू'),
  // Additional Himalayan and eastern/southern regional preparations.
  F('kumaoni_bhatt_churkani', 'Kumaoni bhatt ki churkani', [125, 7.0, 13.0, 5.0], ['katori', 'katoris', 150], 'bhatt churkani black soybean curry kumaoni bhatt ki churkani भट्ट की चुड़कानी भट्ट'),
  F('kumaoni_chainsoo', 'Kumaoni chainsoo', [143, 8.0, 12.0, 7.0], ['katori', 'katoris', 150], 'chainsoo chainsu black gram urad dal kumaoni चैंसू'),
  F('uttarakhand_aloo_gutke', 'Pahadi aloo ke gutke', [142, 2.0, 20.0, 6.0], ['katori', 'katoris', 150], 'aloo ke gutke pahadi aloo gutka kumaoni potato आलू के गुटके'),
  F('kumaoni_kafuli', 'Kumaoni kafuli', [96, 3.5, 7.0, 6.0], ['katori', 'katoris', 150], 'kafuli kapli spinach fenugreek curry काफुली'),
  F('odia_santula', 'Odia santula', [76, 2.0, 8.0, 4.0], ['katori', 'katoris', 150], 'santula odia mixed vegetable curry ଶାନ୍ତୁଳା'),
  F('karnataka_ennegayi', 'Karnataka ennegayi', [148, 3.5, 11.0, 10.0], ['piece', 'pieces', 100], 'ennegayi badanekayi ennegai stuffed brinjal ಎಣ್ಣೆಗಾಯಿ'),
  F('andhra_gutti_vankaya', 'Andhra gutti vankaya', [153, 3.5, 10.0, 11.0], ['katori', 'katoris', 150], 'gutti vankaya stuffed brinjal curry గుత్తి వంకాయ'),
  F('kerala_olan', 'Kerala olan', [98, 2.0, 9.0, 6.0], ['katori', 'katoris', 150], 'olan ash gourd cowpea coconut curry ഓലൻ'),
  F('bengali_chorchori', 'Bengali chorchori', [104, 2.5, 10.0, 6.0], ['katori', 'katoris', 150], 'chorchori chorchori mixed vegetable bengali চচ্চড়ি'),
];

for (const f of FOODS) FOOD_BY_KEY.set(f.key, f);

const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** Best matches first: name start, then word start, then anywhere, in name or aliases; plain foods before dishes. */
export function searchFoods(q: string, n = 20, pool: Food[] = FOODS): Food[] {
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
  // equally good matches keep the table's order: plain staples come before dishes made with them
  return pool.map((f, i) => ({ f, s: score(f), i }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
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
