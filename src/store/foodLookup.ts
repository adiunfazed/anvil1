/**
 * Foods Spotr looked up by name, for anything the database doesn't have: the coach server asks the
 * AI for values per 100 g and a household serving, checks them (coach-worker cleanFood), and they
 * are remembered on this phone so the next search finds them straight away. They're shown with an
 * "AI estimate" label. The list isn't personal, so it's shared by every account on the phone.
 */
import { useSyncExternalStore } from 'react';
import { FOODS, searchFoods, type Food } from '../lib/foods';
import { ENDPOINT } from './coachApi';
import { idToken } from './sync';

const KEY = 'anvil:aiFoods';
const MAX = 300;

function read(): Food[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter(ok).slice(0, MAX) : [];
  } catch {
    return [];
  }
}
/** a stored food is only used if it still looks like one */
function ok(f: any): f is Food {
  return f && typeof f.key === 'string' && typeof f.name === 'string' && Array.isArray(f.per100) && f.per100.length === 4 && f.per100.every((n: unknown) => typeof n === 'number' && n >= 0 && n <= 900) && Array.isArray(f.aliases);
}

let foods = read();
const subs = new Set<() => void>();
function save(next: Food[]) {
  foods = next.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(foods));
  } catch {}
  subs.forEach((f) => f());
}

export function useLookedUp(): Food[] {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => foods,
  );
}

/** Search the database and the foods Spotr has looked up before (database first). */
export function searchAll(q: string, n = 20, extra = foods): Food[] {
  return searchFoods(q, n, [...FOODS, ...extra]);
}

export type LookupResult = { ok: true; food: Food } | { ok: false; reason: 'not-found' | 'offline' | 'signin' | 'busy' | 'error' };

/** Ask Spotr for a food by name. */
export async function lookupFood(name: string): Promise<LookupResult> {
  const q = name.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!ENDPOINT || q.length < 2) return { ok: false, reason: 'error' };
  try {
    const token = await idToken();
    if (!token) return { ok: false, reason: 'signin' };
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ kind: 'food', name: q }) });
    if (res.status === 429) return { ok: false, reason: 'busy' };
    const d: any = await res.json().catch(() => null);
    if (!res.ok || !d) return { ok: false, reason: 'error' };
    if (!d.found) return { ok: false, reason: 'not-found' };
    const p = d.per100 ?? {};
    const per100: [number, number, number, number] = [Number(p.kcal), Number(p.protein), Number(p.carbs), Number(p.fat)];
    const sv = d.serving;
    const name2 = String(d.name ?? q).slice(0, 50);
    const food: Food = {
      key: 'ai_' + name2.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
      name: name2,
      aliases: q.toLowerCase() !== name2.toLowerCase() ? [q] : [],
      per100,
      ...(sv && Number(sv.g) > 0 && Number(sv.g) <= 400 && sv.one ? { unit: { one: String(sv.one).slice(0, 30), many: String(sv.many || sv.one).slice(0, 30), g: Math.round(Number(sv.g)) } } : { grams: 100 }),
      ai: true,
    };
    if (!ok(food)) return { ok: false, reason: 'error' };
    // the same food looked up again replaces the old one; the database always wins
    const clash = FOODS.find((f) => f.name.toLowerCase() === food.name.toLowerCase());
    if (clash) return { ok: true, food: clash };
    save([food, ...foods.filter((f) => f.key !== food.key)]);
    return { ok: true, food };
  } catch {
    return { ok: false, reason: navigator.onLine ? 'error' : 'offline' };
  }
}

export const LOOKUP_ERROR: Record<Exclude<LookupResult, { ok: true }>['reason'], string> = {
  'not-found': 'Spotr couldn’t find that as a food. Try another name.',
  offline: 'You’re offline. Looking up a food needs a connection.',
  signin: 'Sign in to look up foods with Spotr.',
  busy: 'Spotr is busy right now. Try again in a minute.',
  error: 'Couldn’t look that up just now. Try again in a moment.',
};
