/**
 * Forge ranks. Points are recomputed from your history every time (never stored), so they
 * can't drift or be edited, and deleting a session takes its points away.
 *
 *  - Finished session with at least MIN_SETS working sets: 10 points
 *  - Each working set in it: 1 point (up to 40 a session)
 *  - Each personal record beaten in it: 5 points (up to 5 records a session)
 * A first-ever attempt at a lift sets a baseline, which is not a record.
 */
import { buildRecords } from './records';
import { MIN_SETS, qualifies, workingSets } from './streak';
import type { Workout } from './types';

export type RankKey = 'ore' | 'ingot' | 'wrought' | 'forged' | 'tempered' | 'damascus' | 'meteoric' | 'starmetal' | 'nova' | 'neutron' | 'singularity' | 'starforge';

export interface Rank {
  key: RankKey;
  name: string;
  min: number;
  line: string;
  /** place on the ladder, from 0 (Ore); unique, so two ranks are the same rank when this matches */
  i: number;
  /** Starforge's number (1, 2, 3…); 0 for the named ranks */
  level: number;
}

/** The named ranks, in order. After the last one the ladder goes on forever as Starforge 1, 2, 3… */
export const RANKS: Rank[] = (
  [
    ['ore', 'Ore', 0, 'Raw material. Everyone starts in the ground.'],
    ['ingot', 'Ingot', 150, 'Smelted and poured. You showed up enough to take shape.'],
    ['wrought', 'Wrought', 500, 'Worked by hand, over and over. The habit is real now.'],
    ['forged', 'Forged', 1200, 'Hammered at heat. Months of sessions behind you.'],
    ['tempered', 'Tempered', 2500, 'Hardened, then made tough. You don’t crack.'],
    ['damascus', 'Damascus', 5000, 'Layer on layer, fold on fold. Rare.'],
    ['meteoric', 'Meteoric', 9000, 'Iron from the sky. Almost nobody gets here.'],
    ['starmetal', 'Starmetal', 14000, 'Metal no earthly fire could melt. You left the ground behind.'],
    ['nova', 'Nova', 20000, 'A star flaring brighter than it should. Years of work, burning.'],
    ['neutron', 'Neutron', 28000, 'Crushed so dense a spoonful outweighs a mountain.'],
    ['singularity', 'Singularity', 38000, 'Everything pulls toward you now. There is no ceiling.'],
  ] as const
).map(([key, name, min, line], i) => ({ key, name, min, line, i, level: 0 }));

/** XP between Starforge levels: 12,000 to the first, then 2,000 more for each one after. */
const FORGE_STEP = 12000;
const FORGE_GROW = 2000;
const LAST = RANKS[RANKS.length - 1];
const FIRST_FORGE = LAST.min + FORGE_STEP;

/** XP needed for Starforge n (n ≥ 1). */
export function forgeMin(n: number): number {
  const k = n - 1;
  return FIRST_FORGE + FORGE_STEP * k + (FORGE_GROW * k * (k + 1)) / 2;
}

/** Any rung of the never-ending ladder: the named ranks, then Starforge 1, 2, 3… */
export function rankAt(i: number): Rank {
  if (i < RANKS.length) return RANKS[Math.max(0, i)];
  const level = i - RANKS.length + 1;
  return { key: 'starforge', name: `Starforge ${level}`, min: forgeMin(level), line: level === 1 ? 'Past every name. From here the levels are numbered, and they never end.' : `Forged in the stars, ${level} times over.`, i, level };
}

export const POINTS = { session: 10, perSet: 1, setCap: 40, perRecord: 5, recordCap: 5 };

export interface SessionPoints {
  workoutId: string;
  at: number;
  session: number;
  sets: number;
  records: number;
  total: number;
}

export function pointsBySession(ws: Workout[]): SessionPoints[] {
  const beaten = new Map<string, number>();
  for (const e of buildRecords(ws).history) if (e.prev) beaten.set(e.entry.workoutId, (beaten.get(e.entry.workoutId) ?? 0) + 1);
  return ws
    .filter(qualifies)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((w) => {
      const sets = Math.min(workingSets(w), POINTS.setCap) * POINTS.perSet;
      const records = Math.min(beaten.get(w.id) ?? 0, POINTS.recordCap) * POINTS.perRecord;
      return { workoutId: w.id, at: w.startedAt, session: POINTS.session, sets, records, total: POINTS.session + sets + records };
    });
}

export interface RankInfo {
  points: number;
  rank: Rank;
  /** there's always a next rank: the ladder never ends */
  next: Rank;
  /** 0..1 progress from this rank to the next */
  progress: number;
  toNext: number;
}

export function rankFor(points: number): RankInfo {
  const p = Math.max(0, Number.isFinite(points) ? points : 0);
  let i = 0;
  for (let j = 0; j < RANKS.length; j++) if (p >= RANKS[j].min) i = j;
  if (i === RANKS.length - 1 && p >= FIRST_FORGE) {
    // Starforge n is the biggest n with forgeMin(n) <= p (the steps grow, so this loop stays short)
    let n = 1;
    while (forgeMin(n + 1) <= p) n++;
    i = RANKS.length - 1 + n;
  }
  const rank = rankAt(i);
  const next = rankAt(i + 1);
  return { points: p, rank, next, progress: (p - rank.min) / (next.min - rank.min), toNext: next.min - p };
}

export function rankInfo(ws: Workout[]): RankInfo {
  return rankFor(pointsBySession(ws).reduce((a, p) => a + p.total, 0));
}

export { MIN_SETS };
