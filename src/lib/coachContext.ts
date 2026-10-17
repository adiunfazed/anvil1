/**
 * What the conversational coach is allowed to see: this user's real numbers, summarised.
 * Nothing here is estimated except the clearly-labelled Epley e1RM.
 */
import { exerciseSessions, bestSet, finishedWorkouts, sessionsInWeek, setsBySection, workoutSets, workoutVolume } from './history';
import type { RecordBook } from './records';
import type { BodyEntry, Profile, Settings, Template, Workout } from './types';
import { fmtWeight } from './units';
import { today } from './programs';

export function coachContext(p: Profile, s: Settings, ws: Workout[], templates: Template[], body: BodyEntry[], book: RecordBook): string {
  const u = s.unit;
  const w = (kg: number) => `${fmtWeight(kg, u)} ${u}`;
  const done = finishedWorkouts(ws);
  const lines: string[] = [];
  lines.push(`Today: ${new Date().toDateString()}. Units: ${u}.`);
  lines.push(`Profile: name ${p.name || 'unknown'}; goal ${p.goal ?? 'not given'}; experience ${p.experience ?? 'not given'}; trains ${p.daysPerWeek ?? '?'} days/week; bodyweight ${p.weightKg ? w(p.weightKg) : 'not given'}; height ${p.heightCm ? Math.round(p.heightCm) + ' cm' : 'not given'}; sex ${p.sex ?? 'not given'}; birth year ${p.birthYear ?? 'not given'}.`);
  lines.push(`Finished sessions logged: ${done.length}.`);
  if (!done.length) lines.push('NO TRAINING DATA YET. Do not describe any past session or number.');
  const td = today(s.schedule, templates, ws);
  const tName = (id: string) => templates.find((t) => t.id === id)?.name ?? 'unknown';
  lines.push(`Plan: ${s.schedule.programName ?? s.schedule.kind}. Today: ${td.kind === 'train' ? tName(td.templateId) + (td.doneToday ? ' (already done today)' : '') : td.kind === 'rest' ? 'rest day' : 'no plan'}.`);
  const week = sessionsInWeek(ws, Date.now());
  lines.push(`This week: ${week.length} sessions (target ${s.weeklyTarget}), ${week.reduce((a, x) => a + workoutSets(x), 0)} working sets. Sets by muscle: ${[...setsBySection(week)].map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}. Target per muscle: ${s.setsPerMuscleTarget}.`);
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
  return lines.join('\n');
}

export const COACH_RULES = `You are Spotr, the coach inside the ANVIL gym app. Speak in short, concrete, gym-floor language: 1-4 sentences, no motivational filler, no emojis.
Hard rules:
- Use ONLY the numbers in the context. Never invent a statistic, weight, rep count, date or session.
- If the data needed to answer is not in the context, say "I don't have enough data yet" and say what to log.
- Never claim a session happened unless it is listed.
- No medical, injury or pain diagnosis. For pain or injury, tell them to stop that movement and see a physio or doctor.
- Never recommend anything unsafe: no maxing out without a spotter or safeties, no extreme diets, no drugs or supplements beyond "ask a professional".
- Programming advice must be standard and conservative (small load increases, deloads, swapping exercises for similar ones).`;
