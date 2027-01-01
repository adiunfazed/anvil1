/**
 * Spotr inside a workout: where you are right now (exercise, set, rest), what Spotr says when you
 * open it, the quick questions that fit the moment, the short nudges it gives on its own, and the
 * live block the coach reads before answering. Pure functions, unit-tested.
 */
import { exerciseSessions } from './history';
import type { LoggedSet, SessionItem, Unit, Workout } from './types';
import { fmtWeight } from './units';

export type Stage = 'warmup' | 'sets' | 'after' | 'cardio' | 'cooldown';

export interface RestNow {
  endsAt: number;
  total: number; // seconds
  itemUid: string;
}

export interface LiveSet {
  weight: number | null;
  reps: number | null;
  rpe: number | null;
}

export interface LiveState {
  stage: Stage;
  minutes: number;
  done: number; // working and warm-up sets ticked
  total: number;
  allDone: boolean;
  /** the exercise you're on (or about to start) */
  ex: {
    uid: string;
    name: string;
    exerciseId: string;
    mode: SessionItem['mode'];
    setNo: number; // the next set, 1-based
    sets: number;
    next: LiveSet | null; // what the next set is planned at
    today: LiveSet[]; // sets done on it so far today
    last: LiveSet[] | null; // its sets last session
    started: boolean;
  } | null;
  /** resting right now */
  rest: { left: number; elapsed: number; total: number } | null;
  /** seconds since the last ticked set, or null */
  since: number | null;
  lastDone: { name: string; mode: SessionItem['mode']; set: LiveSet } | null;
  nextName: string | null;
  firstName: string | null;
}

const asSet = (s: LoggedSet): LiveSet => ({ weight: s.weight ?? s.planWeight, reps: s.reps ?? s.planReps, rpe: s.rpe });

export function liveState(w: Workout, stage: Stage, rest: RestNow | null, ws: Workout[], now = Date.now()): LiveState {
  const total = w.items.reduce((a, i) => a + i.sets.length, 0);
  const done = w.items.reduce((a, i) => a + i.sets.filter((s) => s.done).length, 0);
  // the most recently ticked set
  let lastItem: SessionItem | null = null;
  let lastSet: LoggedSet | null = null;
  for (const it of w.items) for (const s of it.sets) if (s.done && s.doneAt && (!lastSet || s.doneAt > (lastSet.doneAt ?? 0))) (lastItem = it), (lastSet = s);
  const open = (it: SessionItem) => it.sets.some((s) => !s.done);
  // where you are: the item you're resting after, else the one you last worked on, else the first unfinished one
  const resting = rest && rest.endsAt > now ? rest : null;
  const byUid = (uid?: string | null) => w.items.find((i) => i.uid === uid) ?? null;
  const cur = [byUid(resting?.itemUid), lastItem].find((i) => i && open(i)) ?? w.items.find(open) ?? null;
  const curIdx = cur ? w.items.indexOf(cur) : -1;
  const nextItem = w.items.find((i, k) => k !== curIdx && open(i) && (curIdx < 0 || k > curIdx)) ?? w.items.find((i, k) => k !== curIdx && open(i)) ?? null;
  let ex: LiveState['ex'] = null;
  if (cur) {
    const idx = cur.sets.findIndex((s) => !s.done);
    const prev = exerciseSessions(ws, cur.exerciseId).find((x) => x.workout.id !== w.id);
    ex = {
      uid: cur.uid,
      name: cur.name,
      exerciseId: cur.exerciseId,
      mode: cur.mode,
      setNo: idx + 1,
      sets: cur.sets.length,
      next: idx >= 0 ? { weight: cur.sets[idx].weight ?? cur.sets[idx].planWeight, reps: cur.sets[idx].reps ?? cur.sets[idx].planReps, rpe: null } : null,
      today: cur.sets.filter((s) => s.done).map(asSet),
      last: prev ? prev.item.sets.filter((s) => !s.warmup && s.reps).map((s) => ({ weight: s.weight, reps: s.reps, rpe: s.rpe })) : null,
      started: cur.sets.some((s) => s.done),
    };
  }
  return {
    stage,
    minutes: Math.max(0, Math.round((now - w.startedAt) / 60000)),
    done,
    total,
    allDone: total > 0 && done === total,
    ex,
    rest: resting ? { left: Math.max(0, Math.ceil((resting.endsAt - now) / 1000)), elapsed: Math.max(0, Math.round(resting.total - (resting.endsAt - now) / 1000)), total: resting.total } : null,
    since: lastSet?.doneAt ? Math.max(0, Math.round((now - lastSet.doneAt) / 1000)) : null,
    lastDone: lastItem && lastSet ? { name: lastItem.name, mode: lastItem.mode, set: asSet(lastSet) } : null,
    nextName: nextItem?.name ?? null,
    firstName: w.items[0]?.name ?? null,
  };
}

// ---------- words ----------

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
/** "80 kg × 8", "12 reps", "45 s" */
export function setText(s: LiveSet, mode: SessionItem['mode'], unit: Unit): string {
  if (mode === 'time') return s.reps ? `${s.reps} s` : 'a hold';
  const reps = s.reps ?? '?';
  return s.weight ? `${fmtWeight(s.weight, unit)} ${unit} × ${reps}` : `${reps} reps`;
}
const list = (sets: LiveSet[], mode: SessionItem['mode'], unit: Unit) => {
  if (mode !== 'time' && sets.length > 1 && sets.every((s) => s.weight === sets[0].weight && s.weight)) return `${fmtWeight(sets[0].weight!, unit)} ${unit} × ${sets.map((s) => s.reps ?? '?').join(', ')}`;
  return sets.map((s) => setText(s, mode, unit)).join(', ');
};

export interface Chip {
  label: string;
  /** what's sent to the coach */
  ask: string;
}

export interface Opening {
  text: string;
  chips: Chip[];
}

/** What Spotr says when you open it mid-workout: the moment you're in, and what fits next. */
export function liveOpening(st: LiveState, unit: Unit): Opening {
  const e = st.ex;
  const cues = (n: string): Chip => ({ label: 'Form cues', ask: `Give me two or three quick form cues for ${n}.` });
  if (st.stage === 'warmup') {
    return { text: st.firstName ? `Warming up. ${st.firstName} is your first lift, so loosen up whatever it uses.` : 'Warming up. Take a few minutes before your first lift.', chips: [{ label: 'How should I warm up?', ask: `How should I warm up for today's session${st.firstName ? `, starting with ${st.firstName}` : ''}?` }] };
  }
  if (st.stage === 'cooldown') return { text: `${st.done} sets in ${st.minutes} min. Cool down for a few minutes, then tap Finish.`, chips: [{ label: 'How did today go?', ask: 'How did today’s session go compared with last time?' }] };
  if (!st.total) return { text: 'Add your first exercise and I’ll keep track from there.', chips: [{ label: 'What should I train?', ask: 'What exercises should I do in this session?' }] };
  if (st.allDone || !e) return { text: `That’s all ${st.total} sets, in ${st.minutes} min. Add one more or tap Finish.`, chips: [{ label: 'How did today go?', ask: 'How did today’s session go compared with last time?' }] };
  const of = `set ${e.setNo} of ${e.sets}`;
  const plan = e.next ? `: ${setText(e.next, e.mode, unit)}` : '';
  if (st.rest && st.rest.left > 0 && st.lastDone) {
    return {
      text: `${st.lastDone.name} done at ${setText(st.lastDone.set, st.lastDone.mode, unit)}. ${clock(st.rest.left)} of rest left, then ${e.name === st.lastDone.name ? of : `${e.name}, ${of}`}${plan}. How did that one feel?`,
      chips: [
        { label: 'Felt easy', ask: `That last set of ${st.lastDone.name} felt easy. What should I do on the next one?` },
        { label: 'Felt hard', ask: `That last set of ${st.lastDone.name} felt really hard. What should I do on the next one?` },
      ],
    };
  }
  if (!e.started) {
    const last = e.last?.length ? ` Last time: ${list(e.last, e.mode, unit)}.` : ' First time logging this one, so start light and find your weight.';
    return { text: `${e.name} is up, ${e.sets} ${e.sets === 1 ? 'set' : 'sets'}${plan}.${last}`, chips: [{ label: 'Warm-up sets?', ask: `What warm-up sets should I do before ${e.name} today?` }, cues(e.name)] };
  }
  if (st.since !== null && st.since >= 180) return { text: `It’s been ${clock(st.since)} since your last set. ${e.name}, ${of}${plan}. Ready?`, chips: [{ label: 'Weight for this set?', ask: `What weight and reps should I do for ${of} of ${e.name}?` }, cues(e.name)] };
  return { text: `${e.name}, ${of}${plan}. So far today: ${list(e.today, e.mode, unit)}.`, chips: [{ label: 'Weight for this set?', ask: `What weight and reps should I do for ${of} of ${e.name}?` }, cues(e.name)] };
}

/** The live block the coach reads first: everything about this moment, from the real log. */
export function liveContext(st: LiveState, w: Workout, unit: Unit): string {
  const L: string[] = [];
  L.push(`LIVE WORKOUT IN PROGRESS RIGHT NOW: "${w.name}", ${st.minutes} min in. Stage: ${st.stage === 'warmup' ? 'warming up' : st.stage === 'cooldown' ? 'cooling down (all lifting done)' : st.stage === 'cardio' ? 'doing cardio after lifting' : st.stage === 'after' ? 'lifting done, choosing cardio or cool-down' : 'lifting'}. Sets ticked: ${st.done} of ${st.total}.`);
  L.push('The user is mid-workout, reading on their phone between sets. Answer about this exact moment in 1-3 short sentences (no lists unless they ask). If they ask what to lift, give one weight and rep target for the next set, based on today’s sets and last time. If a set felt easy, suggest a small step up; if it felt really hard or form broke down, hold or drop the weight. If something hurts, tell them to stop that exercise.');
  const e = st.ex;
  if (e) {
    L.push(`Current exercise: ${e.name}${e.started ? '' : ' (not started yet)'}, next is set ${e.setNo} of ${e.sets}${e.next ? `, planned ${setText(e.next, e.mode, unit)}` : ''}.`);
    if (e.today.length) L.push(`Done on it today: ${e.today.map((s) => setText(s, e.mode, unit) + (s.rpe ? ` @RPE ${s.rpe}` : '')).join(', ')}.`);
    L.push(e.last?.length ? `Last session on it: ${e.last.map((s) => setText(s, e.mode, unit)).join(', ')}.` : 'No earlier session logged for this exercise.');
  }
  if (st.rest) L.push(`Resting now: ${clock(st.rest.elapsed)} of a ${clock(st.rest.total)} rest (${clock(st.rest.left)} left).`);
  else if (st.since !== null) L.push(`Not resting on a timer; last set ticked ${clock(st.since)} ago.`);
  if (st.nextName) L.push(`After this: ${st.nextName}.`);
  L.push(
    'All exercises today: ' +
      w.items
        .map((i) => {
          const d = i.sets.filter((s) => s.done && !s.warmup);
          return `${i.name} ${d.length}/${i.sets.filter((s) => !s.warmup).length} sets${d.length ? ` (${d.map((s) => setText(asSet(s), i.mode, unit)).join(', ')})` : ''}`;
        })
        .join('; ') +
      '.',
  );
  return L.join('\n');
}

// ---------- nudges Spotr gives on its own ----------

export interface Nudge {
  key: string;
  text: string;
}

/**
 * At most one short nudge for this moment, or null. `said` holds keys already used this session,
 * so each nudge comes once. Kept rare on purpose: only when it actually helps.
 */
export function liveNudge(st: LiveState, said: Set<string>, unit: Unit): Nudge | null {
  if (st.stage !== 'sets' || !st.total) return null;
  const e = st.ex;
  const pick = (key: string, text: string) => (said.has(key) ? null : { key, text });
  if (st.allDone) return pick('all', `Every set done in ${st.minutes} min. Tap Finish when you’re ready.`);
  // rest ran well over and nothing's been ticked
  if (e && !st.rest && st.since !== null && st.since >= 150 && st.since < 900 && e.next) return pick(`long:${e.uid}:${e.setNo}`, `${clock(st.since)} since your last set. ${e.name}, set ${e.setNo}${e.next ? `: ${setText(e.next, e.mode, unit)}` : ''}.`);
  if (st.total >= 8 && st.done * 2 >= st.total && st.done * 2 < st.total + 2) return pick('half', `Halfway: ${st.done} of ${st.total} sets in ${st.minutes} min.`);
  return null;
}
