/** Logging food, with the XP it earned (or cost) said out loud. */
import type { FoodEntry } from '../lib/nutrition';
import { addFood } from '../store/food';
import { rankNow } from '../store/xp';
import { toast } from './kit';
import { todayKey } from './useToday';

const HIT = { protein: 'Protein target hit', kcal: 'Calories on target', logged: 'Day tracked' } as const;

export function logFood(e: Omit<FoodEntry, 'id' | 'tk' | 'tp'>): void {
  const before = rankNow();
  const r = addFood(e);
  const after = rankNow();
  const today = e.date === todayKey();
  const where = today ? 'Logged' : `Logged to ${new Date(e.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  let msg = where;
  if (r.hits.length) msg += ` · ${r.hits.map((h) => HIT[h]).join(' · ')}`;
  if (r.overKcal) msg += ` · Now past ${today ? 'today’s' : 'that day’s'} calorie target`;
  if (r.gained) msg += ` · ${r.gained > 0 ? '+' : '−'}${Math.abs(r.gained)} XP`;
  if (after.rank.key !== before.rank.key && after.points > before.points) msg += ` · New rank: ${after.rank.name}`;
  toast(msg);
}
