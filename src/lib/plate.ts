/**
 * A scanned plate you can correct: each item has an amount (servings or grams) and values per
 * 100 g, so changing the amount, swapping the food for the right one, removing it or adding
 * another updates the numbers exactly. Pure functions, unit-tested.
 */
import { amountLabel, FOOD_BY_KEY, type Food, type Per100 } from './foods';
import type { ScannedFood } from './nutrition';

export interface PlateItem {
  id: string;
  name: string;
  /** the food it is (database or Spotr lookup); null for an item straight from the scan */
  food: Food | null;
  /** values per 100 g; null only for an old scan that kept totals alone */
  per100: Per100 | null;
  grams: number;
  /** count it in servings (when the food has one) or in grams */
  mode: 'unit' | 'g';
  /** the household unit to count in */
  unit: { one: string; many: string; g: number } | null;
  /** an old scan's item: its totals, scaled by `factor` */
  base: { kcal: number; protein: number; carbs: number; fat: number } | null;
  factor: number;
  /** the scan's own words for the amount, shown until you change it */
  portion: string | null;
}

let seq = 0;
const id = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Serving counts move in halves. */
export const snap = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);

export function fromScan(f: ScannedFood): PlateItem[] {
  return f.items.map((i) => {
    const ref = i.ref ? FOOD_BY_KEY.get(i.ref) ?? null : null;
    if (i.per100 && i.grams && i.grams > 0) {
      const p: Per100 = [i.per100.kcal, i.per100.protein, i.per100.carbs, i.per100.fat];
      // a matched food counts in its own unit (rotis, katoris); otherwise in "servings" of what was seen
      const unit = ref?.unit ?? { one: 'serving', many: 'servings', g: i.grams };
      return { id: id(), name: ref?.name ?? i.name, food: ref, per100: p, grams: i.grams, mode: 'unit', unit, base: null, factor: 1, portion: i.portion || null };
    }
    return { id: id(), name: i.name, food: null, per100: null, grams: 0, mode: 'unit', unit: null, base: { kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat }, factor: 1, portion: i.portion || null };
  });
}

/** A food picked from search, at its usual amount (or `grams` when replacing something). */
export function fromFood(food: Food, grams?: number): PlateItem {
  const g = grams ?? food.unit?.g ?? food.grams ?? 100;
  return { id: id(), name: food.name, food, per100: food.per100, grams: Math.round(g), mode: food.unit ? 'unit' : 'g', unit: food.unit ?? null, base: null, factor: 1, portion: null };
}

/** Swap an item for the right food, keeping the same amount on the plate. */
export function replaceWith(item: PlateItem, food: Food): PlateItem {
  const grams = item.per100 ? item.grams : food.unit?.g ?? food.grams ?? 100;
  const next = fromFood(food, grams);
  return { ...next, id: item.id };
}

export function nutrients(i: PlateItem) {
  if (i.per100) {
    const k = i.grams / 100;
    return { kcal: Math.round(i.per100[0] * k), protein: Math.round(i.per100[1] * k), carbs: Math.round(i.per100[2] * k), fat: Math.round(i.per100[3] * k) };
  }
  const b = i.base!;
  return { kcal: Math.round(b.kcal * i.factor), protein: Math.round(b.protein * i.factor), carbs: Math.round(b.carbs * i.factor), fat: Math.round(b.fat * i.factor) };
}

export function totals(items: PlateItem[]) {
  return items.reduce(
    (a, i) => {
      const n = nutrients(i);
      return { kcal: a.kcal + n.kcal, protein: a.protein + n.protein, carbs: a.carbs + n.carbs, fat: a.fat + n.fat };
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** How many servings (to the nearest half), when counted in servings. */
export const servings = (i: PlateItem) => (i.unit ? snap(i.grams / i.unit.g) : 1);

/** "2 rotis", "1½ servings", "150 g", or the scan's own words until changed */
export function amountText(i: PlateItem): string {
  if (i.portion) return i.portion;
  if (!i.per100) return i.factor === 1 ? 'as scanned' : `× ${i.factor}`;
  if (i.mode === 'unit' && i.unit) return amountLabel({ unit: i.unit } as Food, servings(i), i.grams);
  return `${Math.round(i.grams)} g`;
}

/** One step more or less: half a serving, or 5–25 g depending on the amount. */
export function step(i: PlateItem, d: 1 | -1): PlateItem {
  if (!i.per100) return { ...i, factor: Math.min(5, Math.max(0.25, Math.round((i.factor + d * 0.25) * 4) / 4)), portion: null };
  if (i.mode === 'unit' && i.unit) return { ...i, grams: Math.round(Math.min(20, snap(servings(i) + d * 0.5)) * i.unit.g), portion: null };
  const g = Math.min(2000, Math.max(5, Math.round((i.grams + d * (i.grams >= 100 ? 25 : i.grams >= 30 ? 10 : 5)) / 5) * 5));
  return { ...i, grams: g, portion: null };
}

export function setGrams(i: PlateItem, g: number): PlateItem {
  return Number.isFinite(g) && g > 0 ? { ...i, grams: Math.min(2000, Math.round(g)), portion: null } : i;
}

export function setMode(i: PlateItem, mode: 'unit' | 'g'): PlateItem {
  if (!i.unit || mode === i.mode) return i;
  // into servings: snap to the nearest half; into grams: keep the exact weight
  return mode === 'unit' ? { ...i, mode, grams: Math.round(servings(i) * i.unit.g) } : { ...i, mode };
}

/** What to call the logged meal: the scan's name, unless the plate was changed. */
export function plateName(dish: string, items: PlateItem[], edited: boolean): string {
  if (!edited) return dish;
  const names = items.map((i) => i.name);
  const s = names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
  return s.length > 60 ? s.slice(0, 59).trimEnd() + '…' : s || dish;
}

/** The amounts, for the logged meal's portion line. */
export function plateAmounts(items: PlateItem[]): string {
  const s = items
    .map((i) => {
      const amt = amountText(i);
      // "2 rotis" already says what it is; "1 katori" needs "dal tadka" after it
      const unitWord = i.mode === 'unit' && i.unit ? i.unit.one.toLowerCase().split(/[\s(]/)[0] : '';
      const named = unitWord.length > 2 && i.name.toLowerCase().includes(unitWord);
      return named ? amt : `${amt} ${i.name.toLowerCase()}`;
    })
    .join(', ');
  return s.length > 80 ? s.slice(0, 79).trimEnd() + '…' : s;
}
