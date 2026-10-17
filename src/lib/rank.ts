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

export type RankKey = 'ore' | 'ingot' | 'wrought' | 'forged' | 'tempered' | 'damascus' | 'meteoric';

export interface Rank {
  key: RankKey;
  name: string;
  min: number;
  line: string;
}

export const RANKS: Rank[] = [
  { key: 'ore', name: 'Ore', min: 0, line: 'Raw material. Everyone starts in the ground.' },
  { key: 'ingot', name: 'Ingot', min: 150, line: 'Smelted and poured. You showed up enough to take shape.' },
  { key: 'wrought', name: 'Wrought', min: 500, line: 'Worked by hand, over and over. The habit is real now.' },
  { key: 'forged', name: 'Forged', min: 1200, line: 'Hammered at heat. Months of sessions behind you.' },
  { key: 'tempered', name: 'Tempered', min: 2500, line: 'Hardened, then made tough. You don’t crack.' },
  { key: 'damascus', name: 'Damascus', min: 5000, line: 'Layer on layer, fold on fold. Rare.' },
  { key: 'meteoric', name: 'Meteoric', min: 9000, line: 'Iron from the sky. Almost nobody gets here.' },
];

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
  next: Rank | null;
  /** 0..1 progress from this rank to the next */
  progress: number;
  toNext: number;
}

export function rankFor(points: number): RankInfo {
  let i = 0;
  for (let j = 0; j < RANKS.length; j++) if (points >= RANKS[j].min) i = j;
  const rank = RANKS[i];
  const next = RANKS[i + 1] ?? null;
  return {
    points,
    rank,
    next,
    progress: next ? (points - rank.min) / (next.min - rank.min) : 1,
    toNext: next ? next.min - points : 0,
  };
}

export function rankInfo(ws: Workout[]): RankInfo {
  return rankFor(pointsBySession(ws).reduce((a, p) => a + p.total, 0));
}

export { MIN_SETS };
