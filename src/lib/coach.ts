/**
 * Spotr's deterministic insight engine. Pure functions over the user's real data.
 * Every insight carries `basis`: the data it was computed from, so nothing is unexplained.
 * No data → no insight. Nothing here estimates, extrapolates, or invents.
 */
import { exerciseSessions, bestSet, finishedWorkouts, setsBySection, suggestProgression, weekStart, workoutSets, workoutVolume } from './history';
import { celebrated, type RecordBook } from './records';
import { mondayIndex, templateSummary, today } from './programs';
import { dayGoal, dayTotals, type DayGoal, type FoodEntry } from './nutrition';
import { DETAIL_GROUPS, lastTrained } from './detailWork';
import { dayKey } from './streak';
import { fmtSleep, fmtWater, sleepSummary, type SleepNight } from './daily';
import type { BodyEntry, Exercise, Profile, Section, Settings, Template, Workout } from './types';
import { fmtBody, fmtWeight } from './units';

export type CoachAction =
  | { kind: 'start-template'; templateId: string; label: string }
  | { kind: 'open-template'; templateId: string; label: string }
  | { kind: 'open-workouts'; label: string }
  | { kind: 'open-session'; workoutId: string; label: string }
  | { kind: 'open-body'; label: string }
  | { kind: 'open-exercise'; exerciseId: string; label: string }
  | { kind: 'open-food'; label: string; /** open the Log food sheet, not just the Body tab */ log?: boolean }
  | { kind: 'open-detail'; label: string };

/** What an insight is about. The panel shows at most one of each, so it covers the whole picture. */
export type InsightKind = 'train' | 'food' | 'body' | 'recovery' | 'record';

export interface Insight {
  id: string; // stable per message instance; used for dismissals
  score: number;
  text: string;
  basis: string;
  action: CoachAction | null;
  cooldownDays: number;
  kind?: InsightKind;
}

export interface CoachInput {
  workouts: Workout[];
  templates: Template[];
  settings: Settings;
  profile: Profile;
  body: BodyEntry[];
  records: RecordBook;
  lookup: (id: string) => Exercise | undefined;
  /** the food log and today's targets, when the app has them */
  food?: { entries: FoodEntry[]; targets: DayGoal };
  /** water drunk today and today's target, in ml */
  water?: { ml: number; target: number };
  sleep?: SleepNight[];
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

  const first = (inp.profile.name ?? '').trim().split(/\s+/)[0] ?? '';
  const hour = new Date(now).getHours();
  out.push(...foodInsights(inp, now, first, hour, done));
  out.push(...recoveryInsights(inp, now, hour));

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
    return finish(out);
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
      action: null,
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
      action: null,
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

  // ---- today: the planned session, still to do in the afternoon ----
  if (td.kind === 'train' && !td.doneToday && hour >= 15) {
    const t = tmpl(td.templateId);
    if (t && t.items.length) {
      const sum = templateSummary(t, inp.lookup);
      out.push({
        id: `today:${t.id}:${dayKey(now)}`,
        score: 72,
        text: `${t.name} is still to do today: ${t.items.length} exercise${t.items.length === 1 ? '' : 's'}, about ${sum.minutes} min.${hour >= 20 ? ' Even a shorter version keeps the week on track.' : ''}`,
        basis: `Your plan has ${t.name} today and no session is logged yet.`,
        action: { kind: 'start-template', templateId: t.id, label: `Start ${t.name}` },
        cooldownDays: 0.5,
        kind: 'train',
      });
    }
  }

  // ---- a session finished today: how it compares, and what to eat after ----
  if (lastW && lastW.endedAt && dayKey(lastW.endedAt) === dayKey(now)) {
    const sets = workoutSets(lastW);
    const vol = workoutVolume(lastW);
    const prev = done.slice(1).find((x) => (lastW.templateId ? x.templateId === lastW.templateId : x.name === lastW.name));
    const pv = prev ? workoutVolume(prev) : 0;
    const pct = pv > 0 && vol > 0 ? Math.round(((vol - pv) / pv) * 100) : null;
    const recs = celebrated(inp.records.history).filter((e) => e.entry.at >= lastW.startedAt && e.entry.at <= lastW.endedAt! + 60e3).length;
    const vs = pct === null ? '' : pct >= 3 ? `, ${pct}% more volume than last time` : pct <= -3 ? `, ${-pct}% less volume than last time` : ', the same volume as last time';
    const g = inp.food ? dayGoal(inp.food.entries, dayKey(now), inp.food.targets) : null;
    const tot = inp.food ? dayTotals(inp.food.entries, dayKey(now)) : null;
    const fresh = now - lastW.endedAt < 3 * 3600e3;
    const eat = fresh && g?.protein && tot && tot.protein < g.protein ? ' Get 30–40 g protein in the next couple of hours.' : '';
    out.push({
      id: `session:${lastW.id}`,
      score: fresh ? 76 : 50,
      text: `${first ? `Good work, ${first}. ` : 'Good work. '}${lastW.name}: ${sets} set${sets === 1 ? '' : 's'}${recs ? `, ${recs} record${recs === 1 ? '' : 's'}` : ''}${vs}.${eat}`,
      basis: prev ? `Today's ${lastW.name} compared with ${new Date(prev.startedAt).toDateString()}: ${Math.round(vol)} kg vs ${Math.round(pv)} kg moved.` : `Today's ${lastW.name}.`,
      action: { kind: 'open-session', workoutId: lastW.id, label: 'See session' },
      cooldownDays: 1,
      kind: 'train',
    });
  }

  // ---- the week: on pace for the target? ----
  {
    const dow = mondayIndex(new Date(now)); // Mon = 0
    const daysLeft = 7 - dow; // including today
    const need = s.weeklyTarget - week.length;
    const trainedToday = done.some((x) => dayKey(x.startedAt) === dayKey(now));
    if (need > 0 && dow >= 3 && need >= daysLeft - 1 && !trainedToday) {
      out.push({
        id: `pace:${ws}:${week.length}`,
        score: 62,
        text: `${week.length} of ${s.weeklyTarget} sessions this week and ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. ${need >= daysLeft ? 'Train today to stay on target.' : 'Train today or tomorrow to stay on target.'}`,
        basis: `Sessions logged since Monday, against your weekly target of ${s.weeklyTarget}.`,
        action: td.kind === 'train' && !td.doneToday ? { kind: 'start-template', templateId: td.templateId, label: `Start ${tmpl(td.templateId)?.name ?? 'workout'}` } : { kind: 'open-workouts', label: 'Pick a workout' },
        cooldownDays: 1,
        kind: 'train',
      });
    }
  }

  // ---- growth check: a major muscle getting too few sets this week ----
  {
    const last7 = done.filter((x) => now - x.startedAt < 7 * DAY);
    const last28 = done.filter((x) => now - x.startedAt < 28 * DAY);
    if (last7.length >= 2) {
      const by7 = setsBySection(last7);
      const by28 = setsBySection(last28);
      const MAJOR: [string, Section[]][] = [['chest', ['Chest']], ['back', ['Back', 'Lats']], ['shoulders', ['Shoulders']], ['legs', ['Legs', 'Glutes']], ['arms', ['Biceps', 'Triceps']]];
      const n = (m: Map<Section, number>, xs: Section[]) => xs.reduce((a, x) => a + (m.get(x) ?? 0), 0);
      const rows = MAJOR.filter(([, xs]) => n(by28, xs) > 0).map(([name, xs]) => ({ name, sets: n(by7, xs) }));
      const top = rows.reduce((a, r) => (r.sets > a.sets ? r : a), { name: '', sets: 0 });
      const low = rows.filter((r) => r.sets < 6).sort((a, b) => a.sets - b.sets)[0];
      if (low && top.sets >= 10) {
        out.push({
          id: `growth:${low.name}:${weekStart(now)}`,
          score: 57,
          text: `Last 7 days: ${top.sets} ${top.name} sets but only ${low.sets} for ${low.name}. About 10 hard sets a week is what makes a muscle grow.`,
          basis: 'Working sets per muscle group in the last 7 days.',
          action: null,
          cooldownDays: 3,
          kind: 'body',
        });
      }
    }
  }

  // ---- detail work: the small muscles that never get trained ----
  if (done.length >= 6 && recentAny) {
    const skipped = DETAIL_GROUPS.filter((g) => {
      const t = lastTrained(g, inp.workouts, inp.settings.gear);
      return t === null || now - t >= 21 * DAY;
    }).filter((g) => ['neck', 'forearms', 'rear-delts'].includes(g.key));
    if (skipped.length) {
      const names = skipped.slice(0, 2).map((g) => (g.key === 'rear-delts' ? 'rear delts' : g.name.split(' ')[0].toLowerCase()));
      out.push({
        id: `detail:${skipped.map((g) => g.key).join(',')}:${weekStart(now)}`,
        score: 42,
        text: `Your ${names.join(' and ')} ${names.length > 1 ? 'get' : 'gets'} no direct work. A 10-minute Detail work finisher twice a week fills that gap.`,
        basis: 'No sets for these muscles in the last 3 weeks.',
        action: { kind: 'open-detail', label: 'Open Detail work' },
        cooldownDays: 7,
        kind: 'body',
      });
    }
  }

  // ---- rest day after training: recovery is when you grow ----
  if (td.kind === 'rest') {
    const y = new Date(now - DAY);
    if (done.some((x) => dayKey(x.startedAt) === dayKey(y))) {
      const g = inp.food ? dayGoal(inp.food.entries, dayKey(now), inp.food.targets) : null;
      out.push({
        id: `rest:${dayKey(now)}`,
        score: 44,
        text: `Rest day. This is when muscle actually gets built: ${g?.protein ? `hit your ${g.protein} g protein` : 'eat enough protein'} and get 7–9 hours of sleep tonight.`,
        basis: 'Your plan has no session today and you trained yesterday.',
        action: null,
        cooldownDays: 1,
        kind: 'body',
      });
    }
  }

  return finish(out);
}

const KIND: [RegExp, InsightKind][] = [
  [/^(first-session|progress|missed|stall|rest:|deload|today|session|pace)/, 'train'],
  [/^(food)/, 'food'],
  [/^prs/, 'record'],
];
function finish(out: Insight[]): Insight[] {
  for (const i of out) i.kind ??= KIND.find(([re]) => re.test(i.id))?.[1] ?? 'body';
  return out.sort((a, b) => b.score - a.score);
}

/** Sleep and water: the recovery side of growing. */
function recoveryInsights(inp: CoachInput, now: number, hour: number): Insight[] {
  const out: Insight[] = [];
  const tk = dayKey(now);
  if (inp.sleep) {
    const s = sleepSummary(inp.sleep, tk);
    if (s.lastNight !== null && s.lastNight < 6) {
      out.push({
        id: `sleep:short:${tk}`,
        score: 68,
        text: `${fmtSleep(s.lastNight)} of sleep last night. Train if you planned to, but leave the heavy singles for another day, and aim for 8 hours tonight: that's when muscle gets repaired.`,
        basis: `Sleep logged for last night: ${fmtSleep(s.lastNight)}.`,
        action: { kind: 'open-food', label: 'Open Body' },
        cooldownDays: 1,
        kind: 'recovery',
      });
    } else if (s.avg !== null && s.avg < 7) {
      out.push({
        id: `sleep:avg:${tk}`,
        score: 54,
        text: `Your sleep averaged ${fmtSleep(s.avg)} over the last week. 7–9 hours is where recovery and muscle growth happen; an earlier, fixed bedtime is the easiest fix.`,
        basis: `${s.logged} nights logged in the last 7.`,
        action: { kind: 'open-food', label: 'Open Body' },
        cooldownDays: 3,
        kind: 'recovery',
      });
    }
  }
  if (inp.water && hour >= 16 && inp.water.ml < inp.water.target * 0.5) {
    const left = inp.water.target - inp.water.ml;
    out.push({
      id: `water:${tk}:${hour >= 19 ? 'late' : 'pm'}`,
      score: 52,
      text: `${inp.water.ml ? `${fmtWater(inp.water.ml)} of water so far` : 'No water logged yet'} today, out of ${fmtWater(inp.water.target)}. Even mild dehydration costs strength: drink about ${fmtWater(Math.round(left / 250) * 250)} more, spread out.`,
      basis: `Water logged today against your target (about 35 ml per kg of bodyweight, more on training days).`,
      action: { kind: 'open-food', label: 'Open Body' },
      cooldownDays: 0.25,
      kind: 'recovery',
    });
  }
  return out;
}

/** Food: logged today? enough protein and calories for the goal? Time-of-day aware. */
function foodInsights(inp: CoachInput, now: number, first: string, hour: number, done: Workout[]): Insight[] {
  const f = inp.food;
  if (!f) return [];
  const out: Insight[] = [];
  const tk = dayKey(now);
  const g = dayGoal(f.entries, tk, f.targets);
  const t = dayTotals(f.entries, tk);
  const goal = inp.profile.goal;
  const you = first ? `, ${first}` : '';
  const ever = f.entries.length > 0;
  if (!t.count) {
    if (!ever && (done.length > 0 || hour >= 12)) {
      out.push({
        id: `food:never:${tk}`,
        score: 62,
        text: `Training is only half of growing. Log what you eat today${g.protein ? ` and Spotr will track it against your ${g.protein} g protein target` : ''}.`,
        basis: 'No food logged yet.',
        action: { kind: 'open-food', label: 'Log food', log: true },
        cooldownDays: 1,
        kind: 'food',
      });
    } else if (ever && hour >= 11) {
      const lastDate = f.entries.reduce((a, e) => (e.date > a ? e.date : a), '');
      const gap = Math.round((new Date(tk + 'T12:00').getTime() - new Date(lastDate + 'T12:00').getTime()) / DAY);
      const since = gap >= 2 ? ` since ${new Date(lastDate + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' })}` : ' today';
      const why = goal === 'leaner' ? 'there’s no way to know if you’re in a deficit' : g.protein ? `there’s no way to know if you’re near ${g.protein} g protein` : 'there’s no way to know if you’re eating enough to grow';
      out.push({
        id: `food:none:${tk}:${hour >= 16 ? 'pm' : 'am'}`,
        score: hour >= 16 ? 78 : 66,
        text: `Nothing logged${since}${you}. Without it ${why}. What have you eaten so far?`,
        basis: `No food entries for ${tk}. Last entry: ${lastDate}.`,
        action: { kind: 'open-food', label: 'Log food', log: true },
        cooldownDays: 0.25,
        kind: 'food',
      });
    }
    return out;
  }
  // protein: short with the evening left
  if (g.protein && hour >= 16 && t.protein < g.protein * 0.75) {
    const gap = g.protein - t.protein;
    const fix =
      gap <= 25
        ? 'A scoop of whey (≈24 g) or 4 eggs (≈25 g) closes it.'
        : gap <= 50
          ? `Dinner needs about ${gap} g: 150 g chicken breast (≈46 g), or 200 g paneer (≈36 g) with a glass of milk (≈8 g).`
          : 'That’s a big gap: make dinner 150 g chicken breast or 200 g paneer (≈36–46 g) and add a whey shake (≈24 g).';
    out.push({
      id: `food:protein:${tk}`,
      score: 74,
      text: `You’re at ${t.protein} of ${g.protein} g protein${hour >= 20 ? ' and the day is nearly over' : ' with the evening left'}. ${fix}`,
      basis: `${t.count} meal${t.count === 1 ? '' : 's'} logged today: ${t.kcal} kcal, ${t.protein} g protein.`,
      action: { kind: 'open-food', label: 'Open food' },
      cooldownDays: 0.3,
      kind: 'food',
    });
  } else if (g.kcal && hour >= 20 && goal === 'muscle' && t.kcal < g.kcal * 0.7) {
    out.push({
      id: `food:kcal-low:${tk}`,
      score: 64,
      text: `Only ${t.kcal} of ${g.kcal} kcal today. Muscle needs a small surplus: add about ${Math.round((g.kcal - t.kcal) / 50) * 50} kcal, like a banana and peanut butter shake with milk.`,
      basis: `${t.count} meal${t.count === 1 ? '' : 's'} logged today.`,
      action: { kind: 'open-food', label: 'Open food' },
      cooldownDays: 0.3,
      kind: 'food',
    });
  } else if (g.kcal && hour >= 18 && goal === 'leaner' && t.kcal > g.kcal * 1.1) {
    out.push({
      id: `food:kcal-high:${tk}`,
      score: 60,
      text: `You’re at ${t.kcal} kcal, over your ${g.kcal} target. Keep anything else today to lean protein and vegetables.`,
      basis: `${t.count} meal${t.count === 1 ? '' : 's'} logged today.`,
      action: { kind: 'open-food', label: 'Open food' },
      cooldownDays: 0.3,
      kind: 'food',
    });
  } else if (g.protein && t.protein >= g.protein) {
    out.push({
      id: `food:protein-hit:${tk}`,
      score: 30,
      text: `Protein target hit: ${t.protein} of ${g.protein} g. Do that most days and the training turns into muscle.`,
      basis: `${t.count} meal${t.count === 1 ? '' : 's'} logged today.`,
      action: null,
      cooldownDays: 1,
      kind: 'food',
    });
  }
  return out;
}

/** Up to `n` messages, at most one of each kind (training, food, body, records), best first. */
export function topInsights(inp: CoachInput, dismissed: Record<string, number>, n = 3): Insight[] {
  const now = inp.now ?? Date.now();
  const kinds = new Set<string>();
  const out: Insight[] = [];
  for (const i of allInsights(inp)) {
    const until = dismissed[i.id];
    if (until && until > now) continue;
    if (kinds.has(i.kind!)) continue;
    kinds.add(i.kind!);
    out.push(i);
    if (out.length >= n) break;
  }
  return out;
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
