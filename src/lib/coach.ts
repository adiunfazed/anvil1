/**
 * Spotr's deterministic insight engine. Pure functions over the user's real data.
 * Every insight carries `basis`: the data it was computed from, so nothing is unexplained.
 * No data → no insight. Nothing here estimates, extrapolates, or invents.
 */
import { exerciseSessions, bestSet, finishedWorkouts, suggestProgression, weekStart, workoutSets } from './history';
import { celebrated, type RecordBook } from './records';
import { mondayIndex, today } from './programs';
import type { BodyEntry, Exercise, Profile, Section, Settings, Template, Workout } from './types';
import { fmtBody, fmtWeight } from './units';

export type CoachAction =
  | { kind: 'start-template'; templateId: string; label: string }
  | { kind: 'open-template'; templateId: string; label: string }
  | { kind: 'open-workouts'; label: string }
  | { kind: 'open-progress'; label: string }
  | { kind: 'open-body'; label: string }
  | { kind: 'open-exercise'; exerciseId: string; label: string };

export interface Insight {
  id: string; // stable per message instance; used for dismissals
  score: number;
  text: string;
  basis: string;
  action: CoachAction | null;
  cooldownDays: number;
}

export interface CoachInput {
  workouts: Workout[];
  templates: Template[];
  settings: Settings;
  profile: Profile;
  body: BodyEntry[];
  records: RecordBook;
  lookup: (id: string) => Exercise | undefined;
  now?: number;
}

const DAY = 864e5;
const PUSH: Section[] = ['Chest', 'Shoulders', 'Triceps'];
const PULL: Section[] = ['Back', 'Lats', 'Biceps'];

function bwt(kg: number, s: Settings) {
  return `${fmtBody(kg, s.unit)} ${s.unit}`;
}

function w(kg: number, s: Settings) {
  return `${fmtWeight(kg, s.unit)} ${s.unit}`;
}

export function allInsights(inp: CoachInput): Insight[] {
  const now = inp.now ?? Date.now();
  const s = inp.settings;
  const done = finishedWorkouts(inp.workouts);
  const out: Insight[] = [];
  const tmpl = (id: string) => inp.templates.find((t) => t.id === id && !t.deleted);

  // ---- first session ----
  if (done.length === 0) {
    const t = today(s.schedule, inp.templates, inp.workouts, new Date(now));
    out.push({
      id: 'first-session',
      score: 90,
      text: 'Log your first session. Every number after it gets compared to it.',
      basis: 'No finished sessions yet.',
      action: t.kind === 'train' ? { kind: 'start-template', templateId: t.templateId, label: `Start ${tmpl(t.templateId)?.name ?? 'workout'}` } : { kind: 'open-workouts', label: 'Pick a workout' },
      cooldownDays: 1,
    });
    return out;
  }

  // ---- ready to progress (exercises in today's planned workout) ----
  const td = today(s.schedule, inp.templates, inp.workouts, new Date(now));
  if (td.kind === 'train' && !td.doneToday) {
    const t = tmpl(td.templateId);
    for (const it of t?.items ?? []) {
      const ex = inp.lookup(it.exerciseId);
      if (!ex) continue;
      const sug = suggestProgression(inp.workouts, ex.id, ex.section, s.unit);
      if (sug) {
        out.push({
          id: `progress:${ex.id}:${Math.round(sug.fromKg * 100)}`,
          score: 80,
          text: `You hit every rep on ${ex.name} last session. Add ${w(sug.toKg - sug.fromKg, s)} today.`,
          basis: `Last ${ex.name}: every working set reached its planned reps at ${w(sug.fromKg, s)}.`,
          action: { kind: 'start-template', templateId: td.templateId, label: `Start ${t!.name}` },
          cooldownDays: 2,
        });
        break; // one is enough
      }
    }
  }

  // ---- missed session vs the split (weekly) ----
  if (s.schedule.kind === 'weekly') {
    const y = new Date(now - DAY);
    const yid = s.schedule.week[mondayIndex(y)];
    const yt = yid ? tmpl(yid) : undefined;
    const ys = new Date(y);
    ys.setHours(0, 0, 0, 0);
    const trainedY = done.some((x) => x.startedAt >= ys.getTime() && x.startedAt < ys.getTime() + DAY);
    const todayId = td.kind === 'train' ? td.templateId : null;
    if (yt && !trainedY && todayId !== yt.id && !(td.kind === 'train' && td.doneToday)) {
      out.push({
        id: `missed:${yt.id}:${ys.getTime()}`,
        score: 70,
        text: `Yesterday was ${yt.name}. You can run it today instead.`,
        basis: `Your weekly schedule had ${yt.name} yesterday and no session was logged.`,
        action: { kind: 'start-template', templateId: yt.id, label: `Start ${yt.name}` },
        cooldownDays: 1,
      });
    }
  }

  // ---- stalled lift: same best set three sessions running ----
  const seen = new Set<string>();
  for (const wk of done.slice(0, 20)) {
    for (const it of wk.items) {
      if (seen.has(it.exerciseId) || it.mode === 'time') continue;
      seen.add(it.exerciseId);
      const sess = exerciseSessions(inp.workouts, it.exerciseId).slice(0, 3);
      if (sess.length < 3) continue;
      const bests = sess.map((x) => bestSet(x.item));
      if (bests.some((b) => !b || !b.weight)) continue;
      const k = (b: (typeof bests)[0]) => `${b!.weight}x${b!.reps}`;
      if (bests.every((b) => k(b) === k(bests[0]))) {
        const ex = inp.lookup(it.exerciseId);
        const b = bests[0]!;
        const step = ex && ['Legs', 'Glutes', 'Calves'].includes(ex.section) ? (s.unit === 'kg' ? 5 : 10 / 2.2046226218) : s.unit === 'kg' ? 2.5 : 5 / 2.2046226218;
        out.push({
          id: `stall:${it.exerciseId}:${k(b)}`,
          score: 65,
          text: `${it.name} has sat at ${w(b.weight!, s)} × ${b.reps} for three sessions. Try ${w(b.weight! + step, s)} for one top set.`,
          basis: `Best set in each of your last 3 ${it.name} sessions was ${w(b.weight!, s)} × ${b.reps}.`,
          action: { kind: 'open-exercise', exerciseId: it.exerciseId, label: 'See history' },
          cooldownDays: 5,
        });
      }
    }
  }

  // ---- this week: push vs pull balance ----
  const ws = weekStart(now);
  const week = done.filter((x) => weekStart(x.startedAt) === ws);
  let push = 0;
  let pull = 0;
  for (const x of week) for (const it of x.items) {
    const n = it.sets.filter((st) => st.done && !st.warmup && (st.reps ?? 0) > 0).length;
    if (PUSH.includes(it.section)) push += n;
    if (PULL.includes(it.section)) pull += n;
  }
  const hi = Math.max(push, pull);
  const lo = Math.min(push, pull);
  if (hi >= 10 && hi >= 2 * lo && hi - lo >= 6) {
    const pushHeavy = push > pull;
    out.push({
      id: `balance:${ws}:${pushHeavy ? 'push' : 'pull'}`,
      score: 55,
      text: `You've done ${push} push sets and ${pull} pull sets this week.`,
      basis: 'Push = chest, shoulder and triceps sets. Pull = back, lat and biceps sets. Monday to today.',
      action: { kind: 'open-progress', label: 'See sets per muscle' },
      cooldownDays: 3,
    });
  }

  // ---- neglected muscle group ----
  const groups: [string, Section[]][] = [['Legs', ['Legs', 'Glutes']], ['Back', ['Back', 'Lats']], ['Chest', ['Chest']], ['Shoulders', ['Shoulders']]];
  const recentAny = done.some((x) => now - x.startedAt < 7 * DAY);
  if (recentAny && done.length >= 3) {
    let worst: { name: string; days: number } | null = null;
    for (const [name, secs] of groups) {
      const last = done.find((x) => x.items.some((it) => secs.includes(it.section) && it.sets.some((st) => st.done)));
      if (!last) continue; // never trained it: not "neglected", maybe not in their plan
      const days = Math.floor((now - last.startedAt) / DAY);
      if (days >= 10 && (!worst || days > worst.days)) worst = { name, days };
    }
    if (worst) {
      out.push({
        id: `neglect:${worst.name}:${worst.days}`,
        score: 60,
        text: `${worst.name} ${worst.name === 'Legs' || worst.name === 'Shoulders' ? "haven't" : "hasn't"} been trained in ${worst.days} days.`,
        basis: `Last logged ${worst.name.toLowerCase()} set was ${worst.days} days ago.`,
        action: { kind: 'open-workouts', label: 'Open workouts' },
        cooldownDays: 4,
      });
    }
  }

  // ---- rest discipline on heavy work in the last session ----
  const lastW = done[0];
  if (lastW && now - lastW.startedAt < 3 * DAY) {
    for (const it of lastW.items) {
      const heavy = it.sets.filter((st) => st.done && !st.warmup && st.doneAt && (st.weight ?? 0) > 0 && (st.reps ?? 99) <= 5);
      if (heavy.length < 3 || it.rest < 120) continue;
      const times = heavy.map((st) => st.doneAt!).sort((a, b) => a - b);
      const gaps = times.slice(1).map((t, i) => (t - times[i]) / 1000);
      const sorted = [...gaps].sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      if (med < 75) {
        out.push({
          id: `rest:${lastW.id}:${it.exerciseId}`,
          score: 50,
          text: `Your rests on heavy ${it.name} ran ${Math.round(med)} s. That lift wants ${Math.round(it.rest / 60)} min.`,
          basis: `Median time between your ${heavy.length} heavy ${it.name} sets last session.`,
          action: null,
          cooldownDays: 7,
        });
        break;
      }
    }
  }

  // ---- PR recap (last 7 days) ----
  const recent = celebrated(inp.records.history).filter((e) => now - e.entry.at < 7 * DAY);
  if (recent.length) {
    const list = recent
      .slice(-3)
      .map((e) => `${e.entry.name} ${e.entry.weight > 0 ? `${w(e.entry.weight, s)} × ${e.entry.reps}` : `${e.entry.reps}${e.entry.dim === 'hold' ? ' s' : ' reps'}`}`)
      .join(', ');
    out.push({
      id: `prs:${recent.length}:${recent[recent.length - 1].entry.at}`,
      score: 40,
      text: `${recent.length} record${recent.length > 1 ? 's' : ''} this week: ${list}.`,
      basis: 'Sets that beat your previous best in the last 7 days.',
      action: { kind: 'open-progress', label: 'See records' },
      cooldownDays: 7,
    });
  }

  // ---- deload after four hard weeks ----
  const weeks: number[] = [];
  for (let k = 1; k <= 4; k++) weeks.push(weekStart(ws - (k * 7 - 3) * DAY));
  const setsPerWeek = weeks.map((wk) => done.filter((x) => weekStart(x.startedAt) === wk).reduce((a, x) => a + workoutSets(x), 0));
  const sessPerWeek = weeks.map((wk) => done.filter((x) => weekStart(x.startedAt) === wk).length);
  const avg = setsPerWeek.reduce((a, b) => a + b, 0) / 4;
  if (sessPerWeek.every((n) => n >= Math.max(3, s.weeklyTarget)) && setsPerWeek.every((n) => n >= avg * 0.8) && avg >= 40) {
    out.push({
      id: `deload:${ws}`,
      score: 35,
      text: 'Four hard weeks in a row. A lighter week — same weights, about half the sets — usually brings strength back up.',
      basis: `Last 4 weeks: ${sessPerWeek.join(', ')} sessions and ${setsPerWeek.join(', ')} working sets, none of them light.`,
      action: null,
      cooldownDays: 14,
    });
  }

  // ---- bodyweight, from the profile ----
  const bw = inp.body.filter((b) => !b.deleted && b.weightKg).sort((a, b) => b.date.localeCompare(a.date));
  const goal = inp.profile.goal;
  if (goal === 'leaner' || goal === 'muscle') {
    if (!bw.length) {
      out.push({ id: 'bw:none', score: 30, text: 'Log your bodyweight once a week so progress can be checked against your goal.', basis: 'No bodyweight entries yet.', action: { kind: 'open-body', label: 'Log bodyweight' }, cooldownDays: 7 });
    } else {
      const days = Math.floor((now - new Date(bw[0].date + 'T12:00').getTime()) / DAY);
      if (days >= 14) out.push({ id: `bw:stale:${bw[0].date}`, score: 30, text: `Last bodyweight entry was ${days} days ago.`, basis: `Most recent entry: ${bw[0].date}.`, action: { kind: 'open-body', label: 'Log bodyweight' }, cooldownDays: 7 });
      const old = bw.find((b) => (new Date(bw[0].date).getTime() - new Date(b.date).getTime()) / DAY >= 21);
      if (old && days < 14) {
        const diff = bw[0].weightKg! - old.weightKg!;
        if (goal === 'leaner' && diff >= 1) out.push({ id: `bw:up:${bw[0].date}`, score: 45, text: `Bodyweight is up ${bwt(diff, s)} since ${old.date}, and your goal is to get leaner.`, basis: `${bwt(old.weightKg!, s)} on ${old.date} → ${bwt(bw[0].weightKg!, s)} on ${bw[0].date}.`, action: { kind: 'open-body', label: 'See bodyweight' }, cooldownDays: 10 });
        if (goal === 'muscle' && diff <= -1.5) out.push({ id: `bw:down:${bw[0].date}`, score: 45, text: `Bodyweight is down ${bwt(-diff, s)} since ${old.date}. Building muscle is much harder while losing weight.`, basis: `${bwt(old.weightKg!, s)} on ${old.date} → ${bwt(bw[0].weightKg!, s)} on ${bw[0].date}.`, action: { kind: 'open-body', label: 'See bodyweight' }, cooldownDays: 10 });
      }
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

/** At most one message: the highest-scoring one not dismissed or cooling down. */
export function topInsight(inp: CoachInput, dismissed: Record<string, number>): Insight | null {
  const now = inp.now ?? Date.now();
  for (const i of allInsights(inp)) {
    const until = dismissed[i.id];
    if (until && until > now) continue;
    return i;
  }
  return null;
}
