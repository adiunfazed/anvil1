import { CATALOGUE_BY_ID } from './catalogue';
import type { BestMap } from './records';
import type { Experience, Goal, Profile, Unit } from './types';
import { fmtBody, fmtWeight } from './units';

export const GOALS: { key: Goal; title: string; detail: string }[] = [
  { key: 'muscle', title: 'Build muscle', detail: 'Bigger, fuller muscles. Moderate weights, more sets.' },
  { key: 'strength', title: 'Get stronger', detail: 'Lift heavier on the big lifts. Lower reps, longer rests.' },
  { key: 'leaner', title: 'Get leaner', detail: 'Keep your muscle while you lose fat.' },
  { key: 'fitness', title: 'Stay fit', detail: 'Train consistently and feel good doing it.' },
];

export const EXPERIENCE: { key: Experience; title: string; detail: string }[] = [
  { key: 'new', title: 'New to lifting', detail: 'Less than 6 months of regular training.' },
  { key: 'some', title: 'Some experience', detail: '6 months to 2 years.' },
  { key: 'experienced', title: 'Experienced', detail: 'More than 2 years, comfortable with the main lifts.' },
];

/** Starting weekly working sets per muscle group. Common evidence-based starting points; the user can change it. */
export function setsTargetFor(exp: Experience | null): number {
  return exp === 'new' ? 10 : exp === 'experienced' ? 16 : 12;
}

export function repRangeFor(goal: Goal | null): string {
  switch (goal) {
    case 'strength':
      return '3–6 reps on main lifts, 8–12 on accessories';
    case 'muscle':
      return '6–12 reps, last sets close to failure';
    case 'leaner':
      return '6–12 reps, keep the weights heavy to hold on to muscle';
    default:
      return '8–12 reps for most exercises';
  }
}

export interface AdviceLine {
  title: string;
  text: string;
  basis: string;
}

const BIG3 = ['squat', 'bench-press', 'deadlift', 'overhead-press'];

/** Advice built only from what the user told us and what they've logged. */
export function profileAdvice(p: Profile, best: BestMap, unit: Unit, setsTarget: number): AdviceLine[] {
  const out: AdviceLine[] = [];
  if (p.goal) {
    out.push({ title: 'Rep range', text: repRangeFor(p.goal) + '.', basis: `Your goal: ${GOALS.find((g) => g.key === p.goal)!.title.toLowerCase()}.` });
  }
  out.push({
    title: 'Weekly volume',
    text: `Aim for about ${setsTarget} working sets per muscle group each week. Progress shows how close you are.`,
    basis: p.experience ? `Your experience: ${EXPERIENCE.find((e) => e.key === p.experience)!.title.toLowerCase()}.` : 'Default starting point.',
  });
  if (p.daysPerWeek) {
    out.push({
      title: 'Frequency',
      text: p.daysPerWeek >= 4 ? 'Train each muscle twice a week — your days allow it.' : 'With ' + p.daysPerWeek + ' days, full-body sessions hit every muscle more than once a week.',
      basis: `You train ${p.daysPerWeek} days a week.`,
    });
  }
  if (p.weightKg) {
    for (const id of BIG3) {
      const e = best.get(id)?.loaded;
      if (!e) continue;
      const ratio = (e.value / p.weightKg).toFixed(2);
      out.push({
        title: `${CATALOGUE_BY_ID.get(id)!.name} vs bodyweight`,
        text: `Estimated 1-rep max ${fmtWeight(unit === 'kg' ? Math.round(e.value) : e.value, unit)} ${unit} = ${ratio}× your bodyweight.`,
        basis: `Best set ${fmtWeight(e.weight, unit)} ${unit} × ${e.reps}, bodyweight ${fmtBody(p.weightKg, unit)} ${unit}.`,
      });
    }
  }
  return out;
}
