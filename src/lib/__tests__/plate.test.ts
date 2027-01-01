import { describe, expect, it } from 'vitest';
import { FOOD_BY_KEY } from '../foods';
import { amountText, fromFood, fromScan, nutrients, plateAmounts, plateName, replaceWith, setGrams, setMode, step, totals } from '../plate';
import type { ScannedFood } from '../nutrition';

const scan: ScannedFood = {
  dish: 'Dal rice with roti', portion: '1 plate', confidence: 'medium', note: '', kcal: 0, protein: 0, carbs: 0, fat: 0,
  items: [
    { name: 'Roti', portion: '2 medium rotis', kcal: 210, protein: 8, carbs: 42, fat: 2, grams: 80, per100: { kcal: 260, protein: 9.8, carbs: 52, fat: 1.9 }, ref: 'roti_chapati_plain' },
    { name: 'Dal tadka', portion: '1 katori', kcal: 165, protein: 8, carbs: 20, fat: 7, grams: 150, per100: { kcal: 110, protein: 5.5, carbs: 13, fat: 4.5 }, ref: null },
    { name: 'Pickle', portion: 'a little', kcal: 30, protein: 0, carbs: 2, fat: 3 }, // an older scan item: totals only
  ],
};

describe('a scanned plate you can correct', () => {
  it('keeps the scan’s numbers and words to start with', () => {
    const p = fromScan(scan);
    expect(p.map((i) => i.name)).toEqual(['Roti / chapati', 'Dal tadka', 'Pickle']);
    expect(p.map(amountText)).toEqual(['2 medium rotis', '1 katori', 'a little']);
    expect(nutrients(p[0])).toEqual({ kcal: 208, protein: 8, carbs: 42, fat: 2 });
    expect(nutrients(p[1])).toEqual({ kcal: 165, protein: 8, carbs: 20, fat: 7 });
    expect(nutrients(p[2])).toEqual({ kcal: 30, protein: 0, carbs: 2, fat: 3 });
    expect(totals(p)).toEqual({ kcal: 403, protein: 16, carbs: 64, fat: 12 });
  });
  it('changing the amount: rotis in halves, a dish in its seen serving, grams in sensible steps', () => {
    const [roti, dal, pickle] = fromScan(scan);
    const three = step(step(roti, 1), 1);
    expect(amountText(three)).toBe('3 rotis');
    expect(nutrients(three).protein).toBe(12);
    expect(amountText(step(dal, 1))).toBe('1½ servings');
    expect(nutrients(step(dal, 1)).kcal).toBe(248);
    const g = setMode(dal, 'g');
    expect(amountText(setGrams(g, 150))).toBe('150 g');
    expect(step(setGrams(g, 150), 1).grams).toBe(175);
    expect(step(setGrams(g, 20), -1).grams).toBe(15);
    expect(step(setGrams(g, 5), -1).grams).toBe(5); // never below 5 g
    expect(step(pickle, 1).factor).toBe(1.25);
    expect(nutrients(step(pickle, -1)).kcal).toBe(23);
  });
  it('replacing a misread food keeps the amount on the plate', () => {
    const [, dal] = fromScan(scan);
    const rajma = replaceWith(dal, FOOD_BY_KEY.get('rajma_masala')!);
    expect(rajma.id).toBe(dal.id);
    expect(rajma.name).toBe('Rajma masala');
    expect(rajma.grams).toBe(150);
    expect(amountText(rajma)).toBe('1 katori');
    expect(nutrients(rajma)).toEqual({ kcal: 210, protein: 10, carbs: 26, fat: 8 });
  });
  it('adding a food starts at its usual amount', () => {
    const egg = fromFood(FOOD_BY_KEY.get('egg_whole_boiled')!);
    expect(amountText(egg)).toBe('1 egg');
    expect(nutrients(egg).protein).toBe(6);
    expect(amountText(fromFood(FOOD_BY_KEY.get('paneer')!))).toBe('100 g');
  });
  it('the logged meal is named for what was really eaten', () => {
    const p = fromScan(scan);
    expect(plateName('Dal rice with roti', p, false)).toBe('Dal rice with roti');
    expect(plateName('Dal rice with roti', p, true)).toBe('Roti / chapati, Dal tadka, Pickle');
    expect(plateAmounts([step(p[0], 1), p[1], fromFood(FOOD_BY_KEY.get('paneer')!)])).toBe('2½ rotis, 1 katori dal tadka, 100 g paneer');
  });
});
