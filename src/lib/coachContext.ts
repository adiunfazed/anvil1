/**
 * What the conversational coach is allowed to see: this user's real numbers, summarised.
 * Nothing here is estimated except the clearly-labelled Epley e1RM.
 */
import { MEASURES, measureChange } from './measures';
import { exerciseSessions, bestSet, finishedWorkouts, sessionsInWeek, setsBySection, workoutSets, workoutVolume } from './history';
import type { RecordBook } from './records';
import type { BodyEntry, Profile, Settings, Template, Workout } from './types';
import { fmtWeight } from './units';
import { today } from './programs';
import { dayGoal, dayTotals, dayXP, type DayGoal, type FoodEntry } from './nutrition';
import { dayKey } from './streak';
import { fmtSleep, fmtWater, sleepSummary, type SleepNight } from './daily';

export function coachContext(p: Profile, s: Settings, ws: Workout[], templates: Template[], body: BodyEntry[], book: RecordBook, food?: { entries: FoodEntry[]; targets: DayGoal }, now = Date.now(), notes: string[] = [], extra?: { water?: { ml: number; target: number }; sleep?: SleepNight[]; exName?: (id: string) => string | undefined }): string {
  const u = s.unit;
  const w = (kg: number) => `${fmtWeight(kg, u)} ${u}`;
  const done = finishedWorkouts(ws);
  const lines: string[] = [];
  lines.push(`Today: ${new Date(now).toDateString()}, local time ${new Date(now).toTimeString().slice(0, 5)}. Units: ${u}.`);
  lines.push(`Profile: name ${p.name || 'unknown'}; goal ${p.goal ?? 'not given'}; experience ${p.experience ?? 'not given'}; trains ${p.daysPerWeek ?? '?'} days/week; bodyweight ${p.weightKg ? w(p.weightKg) : 'not given'}; height ${p.heightCm ? Math.round(p.heightCm) + ' cm' : 'not given'}; sex ${p.sex ?? 'not given'}; birth year ${p.birthYear ?? 'not given'}.`);
  lines.push(
    s.gear === 'gym'
      ? 'Equipment: a full gym.'
      : s.gear === 'home'
        ? 'Equipment: dumbbells and bodyweight only (no barbell, machines or cables). Only suggest exercises they can do with that.'
        : 'Equipment: none, bodyweight only (a pull-up bar at most). Only suggest exercises they can do with that.',
  );
  lines.push(`Finished sessions logged: ${done.length}.`);
  if (!done.length) lines.push('NO TRAINING DATA YET. Do not describe any past session or number.');
  const td = today(s.schedule, templates, ws);
  const tName = (id: string) => templates.find((t) => t.id === id)?.name ?? 'unknown';
  lines.push(`Plan: ${s.schedule.programName ?? s.schedule.kind}. Today: ${td.kind === 'train' ? tName(td.templateId) + (td.doneToday ? ' (already done today)' : '') : td.kind === 'rest' ? 'rest day' : 'no plan'}.`);
  const week = sessionsInWeek(ws, now);
  lines.push(`This week: ${week.length} sessions (target ${s.weeklyTarget}), ${week.reduce((a, x) => a + workoutSets(x), 0)} working sets. Sets by muscle: ${[...setsBySection(week)].map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}. Target per muscle: ${s.setsPerMuscleTarget}.`);
  // food comes before the long lists so it's never cut off by the server's size limit
  if (food) lines.push(...nutritionLines(food.entries, food.targets, now));
  // the saved workouts in full, so Spotr can edit them by name
  if (extra?.exName) {
    const nm = extra.exName;
    const ts = templates.slice(0, 20);
    lines.push(
      ts.length
        ? `Saved workouts: ${ts.map((t) => `"${t.name}": ${t.items.slice(0, 15).map((i) => { const top = i.sets[0]; return `${nm(i.exerciseId) ?? i.exerciseId} ${i.sets.length}x${top?.reps ?? '?'}${top?.weight ? ` @${fmtWeight(top.weight, u)} ${u}` : ''}`; }).join(', ') || 'no exercises yet'}`).join(' | ')}.`
        : 'Saved workouts: none yet.',
    );
    const D = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    lines.push(`Weekly plan: ${s.schedule.week.map((id, i) => `${D[i]} ${id ? tName(id) : 'rest'}`).join(', ')}.`);
  }
  if (extra?.water) lines.push(`Water today: ${fmtWater(extra.water.ml)} of a ${fmtWater(extra.water.target)} target.`);
  if (extra?.sleep) {
    const sl = sleepSummary(extra.sleep, dayKey(now));
    lines.push(sl.logged ? `Sleep: last night ${sl.lastNight !== null ? fmtSleep(sl.lastNight) : 'not logged'}; ${sl.logged} of the last 7 nights logged${sl.avg !== null ? `, average ${fmtSleep(sl.avg)}` : ''}.` : 'Sleep: not logged in the last 7 nights.');
  }
  const todays = done.filter((x) => dayKey(x.startedAt) === dayKey(now));
  if (todays.length) lines.push(`Trained today: ${todays.map((x) => `"${x.name}" ${workoutSets(x)} working sets, ended ${new Date(x.endedAt ?? x.startedAt).toTimeString().slice(0, 5)}`).join('; ')}.`);
  else if (done.length) lines.push(`Not trained today. Last session: ${new Date(done[0].startedAt).toDateString()}.`);
  // what the app's own coach would flag right now (computed from the data above)
  if (notes.length) lines.push(`Worth raising today (from the app's checks): ${notes.map((n) => n.replace(/\s+/g, ' ')).join(' | ')}`);
  for (const x of done.slice(0, 6)) {
    lines.push(
      `Session ${new Date(x.startedAt).toDateString()} "${x.name}" (${Math.round(((x.endedAt ?? x.startedAt) - x.startedAt) / 60000)} min, ${w(workoutVolume(x))} moved): ` +
        x.items.map((i) => `${i.name} ${i.sets.filter((st) => !st.warmup).map((st) => (st.weight ? `${fmtWeight(st.weight, u)}x${st.reps}` : `${st.reps}${i.mode === 'time' ? 's' : ''}`)).join(', ')}`).join('; '),
    );
  }
  const recs = [...book.best.entries()].slice(0, 25).map(([id, m]) => {
    const e = m.loaded ?? m.loadedHold ?? m.bw ?? m.hold!;
    const trend = exerciseSessions(ws, id).slice(0, 4).map((x) => bestSet(x.item)).filter(Boolean).map((b) => (b!.weight ? `${fmtWeight(b!.weight, u)}x${b!.reps}` : `${b!.reps}`)).join(' <- ');
    return `${e.name}: best ${e.weight ? `${w(e.weight)} x ${e.reps} (Epley e1RM ${w(e.value)})` : `${e.reps} ${e.dim === 'hold' ? 's' : 'reps'}`} on ${new Date(e.at).toDateString()}; recent best sets (newest first): ${trend}`;
  });
  if (recs.length) lines.push('Records and trends:\n' + recs.join('\n'));
  const bw = body.filter((b) => !b.deleted && b.weightKg).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (bw.length) lines.push(`Bodyweight log (newest first): ${bw.map((b) => `${b.date} ${w(b.weightKg!)}`).join(', ')}.`);
  const meas = MEASURES.map((m) => ({ m, c: measureChange(body, m.key) })).filter((x) => x.c);
  if (meas.length) lines.push(`Body measurements (latest, change since first): ${meas.map(({ m, c }) => `${m.label.toLowerCase()} ${c!.latest.cm} cm on ${c!.latest.date}${c!.change !== null ? ` (${c!.change > 0 ? '+' : ''}${c!.change} cm since ${c!.first.date})` : ''}`).join('; ')}.`);
  return lines.join('\n');
}

/** The food log, summarised (all values the user logged; photo values are estimates). */
export function nutritionLines(entries: FoodEntry[], targets: DayGoal, now = Date.now()): string[] {
  const out: string[] = [];
  const tk = dayKey(now);
  const g = dayGoal(entries, tk, targets);
  out.push(`Daily targets: ${g.kcal ? g.kcal + ' kcal' : 'calories not set'}, ${g.protein ? g.protein + ' g protein' : 'protein not set'}.`);
  const t = dayTotals(entries, tk);
  const meals = entries.filter((e) => e.date === tk).sort((a, b) => a.at - b.at);
  if (!meals.length) out.push('Food logged today: nothing yet.');
  else {
    const left = [g.kcal ? `${g.kcal - t.kcal} kcal` : null, g.protein ? `${g.protein - t.protein} g protein` : null].filter(Boolean).join(', ');
    out.push(`Food logged today: ${t.kcal} kcal, ${t.protein} g protein, ${t.carbs} g carbs, ${t.fat} g fat${left ? ` (left to target: ${left}; negative means over)` : ''}. Meals: ${meals.slice(0, 12).map((e) => `${new Date(e.at).toTimeString().slice(0, 5)} ${e.dish} ${e.kcal} kcal ${e.protein} g P`).join('; ')}.`);
  }
  const days: string[] = [];
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  for (let i = 1; i <= 7; i++) {
    d.setDate(d.getDate() - 1);
    days.push(dayKey(d));
  }
  const logged = days.filter((k) => entries.some((e) => e.date === k));
  if (logged.length) {
    const tots = logged.map((k) => dayTotals(entries, k));
    const avg = (f: (x: (typeof tots)[number]) => number) => Math.round(tots.reduce((a, x) => a + f(x), 0) / tots.length);
    const xs = logged.map((k) => dayXP(entries, k, targets));
    out.push(`Last 7 days: food logged on ${logged.length} days; on those days avg ${avg((x) => x.kcal)} kcal and ${avg((x) => x.protein)} g protein; protein target hit ${xs.filter((x) => x.protein).length} days, calories on target ${xs.filter((x) => x.kcal).length} days.`);
  } else out.push('Last 7 days: no food logged.');
  return out;
}

// The coach's rules live on the server (coach-worker/worker.js), so they can't be edited from the app.
