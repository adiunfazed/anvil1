/**
 * Spotr acting on the app: applies checked actions (src/lib/spotrActions.ts) to your workouts,
 * plan, food, water, sleep, body log and settings. Every change can be undone in one tap; deletes
 * are only applied after you confirm them in the chat. Each result is one plain line saying what
 * happened, or why it couldn't.
 */
import { DAYS, findByName, matchExercise, type Action, type PlanLine } from '../lib/spotrActions';
import { customExercise, exercisePool } from '../lib/catalogue';
import { uid } from '../lib/programs';
import { dayKey } from '../lib/streak';
import type { BodyEntry, Exercise, Template, TemplateItem } from '../lib/types';
import { addFood, getFood, getTargetOverride, removeFood, restoreFood, setTargetOverride } from './food';
import { addWater, clearSleep, getSleep, getWater, getWaterGoal, setSleep, setWaterGoal, waterOn } from './daily';
import { alive, deleteDoc, getState, putDoc, putExercise, saveSettings } from './store';

export interface Outcome {
  ok: boolean;
  text: string;
}
export interface Applied {
  lines: Outcome[];
  /** puts everything back; null when nothing changed */
  undo: (() => void) | null;
  /** a workout to start once the chat closes */
  start: string | null;
}

const q = (s: string) => `“${s}”`;
const n = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const today = () => dayKey(Date.now());
const yesterday = () => dayKey(Date.now() - 864e5);

/** Template items from Spotr's lines; reuses what's already there for an exercise that stays. */
function itemsFrom(lines: PlanLine[], keep: TemplateItem[], made: Exercise[]): TemplateItem[] {
  const pool = exercisePool(getState().exercises);
  return lines.map((l) => {
    let ex = matchExercise(pool, l.name);
    if (!ex) {
      // not in the catalogue: add it as your own exercise, so the plan isn't lost
      ex = customExercise(l.name, 'Full body', 'bodyweight', l.timed ? 'time' : 'reps');
      if (!pool.some((e) => e.id === ex!.id) && !made.some((e) => e.id === ex!.id)) made.push(ex);
    }
    const old = keep.find((i) => i.exerciseId === ex!.id);
    const w = l.weight ?? null;
    return {
      uid: old?.uid ?? uid(),
      exerciseId: ex.id,
      rest: l.rest ?? old?.rest ?? ex.rest,
      note: old?.note ?? '',
      group: null,
      sets: Array.from({ length: l.sets }, (_, k) => ({ weight: w ?? old?.sets[k]?.weight ?? old?.sets[0]?.weight ?? null, reps: l.reps })),
    };
  });
}

function setDay(dayIdx: number, id: string | null) {
  const st = getState().settings;
  const week = [...st.schedule.week];
  week[dayIdx] = id;
  saveSettings({ schedule: { ...st.schedule, kind: 'weekly', week }, weeklyTarget: Math.max(1, week.filter(Boolean).length) });
}

/** Apply actions in order. Deletes passed here are taken as confirmed. */
export function applyActions(actions: Action[]): Applied {
  const lines: Outcome[] = [];
  const undos: (() => void)[] = [];
  let start: string | null = null;
  const st0 = getState();
  const settingsBefore = { schedule: st0.settings.schedule, weeklyTarget: st0.settings.weeklyTarget, unit: st0.settings.unit };
  let settingsTouched = false;
  const made: Exercise[] = [];
  const workouts = () => alive(getState().templates);
  const unit = st0.settings.unit;

  for (const a of actions) {
    try {
      switch (a.type) {
        case 'create_workout': {
          const name = findByName(workouts(), a.name) ? `${a.name} 2` : a.name;
          const t: Template = { id: uid(), name, items: itemsFrom(a.exercises, [], made), updatedAt: Date.now() };
          putDoc('templates', t);
          undos.push(() => deleteDoc('templates', t.id));
          if (a.day) {
            setDay(DAYS.indexOf(a.day), t.id);
            settingsTouched = true;
          }
          lines.push({ ok: true, text: `Created ${q(name)} (${n(t.items.length, 'exercise')})${a.day ? `, on ${a.day}days` : ''}` });
          break;
        }
        case 'edit_workout': {
          const t = findByName(workouts(), a.workout);
          if (!t) {
            lines.push({ ok: false, text: `Couldn’t find a workout called ${q(a.workout)}` });
            break;
          }
          const next: Template = { ...t, name: a.name ?? t.name, items: a.exercises ? itemsFrom(a.exercises, t.items, made) : t.items, updatedAt: Date.now() };
          putDoc('templates', next);
          undos.push(() => putDoc('templates', t));
          lines.push({ ok: true, text: a.name && a.name !== t.name ? `Renamed ${q(t.name)} to ${q(a.name)}${a.exercises ? ` and updated it (${n(next.items.length, 'exercise')})` : ''}` : `Updated ${q(t.name)} (${n(next.items.length, 'exercise')})` });
          break;
        }
        case 'delete_workout': {
          const t = findByName(workouts(), a.workout);
          if (!t) {
            lines.push({ ok: false, text: `Couldn’t find a workout called ${q(a.workout)}` });
            break;
          }
          deleteDoc('templates', t.id);
          // off the plan too
          const week = getState().settings.schedule.week;
          if (week.includes(t.id)) {
            week.forEach((id, i) => id === t.id && setDay(i, null));
            settingsTouched = true;
          }
          undos.push(() => putDoc('templates', { ...t, deleted: false, updatedAt: Date.now() }));
          lines.push({ ok: true, text: `Deleted ${q(t.name)}` });
          break;
        }
        case 'schedule': {
          const t = a.workout ? findByName(workouts(), a.workout) : null;
          if (a.workout && !t) {
            lines.push({ ok: false, text: `Couldn’t find a workout called ${q(a.workout)}` });
            break;
          }
          setDay(DAYS.indexOf(a.day), t?.id ?? null);
          settingsTouched = true;
          lines.push({ ok: true, text: `${a.day}days: ${t ? t.name : 'rest'}` });
          break;
        }
        case 'start_workout': {
          const t = findByName(workouts(), a.workout);
          if (!t) lines.push({ ok: false, text: `Couldn’t find a workout called ${q(a.workout)}` });
          else start = t.id;
          break;
        }
        case 'log_food': {
          const date = a.when === 'yesterday' ? yesterday() : today();
          const at = a.when === 'yesterday' ? new Date(date + 'T13:00').getTime() : Date.now();
          const r = addFood({ date, at, dish: a.dish, portion: a.portion, factor: 1, kcal: Math.round(a.kcal), protein: a.protein, carbs: a.carbs, fat: a.fat, scanId: null });
          undos.push(() => removeFood(r.entry.id));
          lines.push({ ok: true, text: `Logged ${a.dish}${a.when === 'yesterday' ? ' for yesterday' : ''} · ${Math.round(a.kcal)} kcal, ${Math.round(a.protein)} g protein` });
          break;
        }
        case 'delete_food': {
          const mine = getFood().filter((e) => e.date === today()).sort((x, y) => y.at - x.at);
          const e = findByName(mine.map((x) => ({ ...x, name: x.dish })), a.dish);
          if (!e) {
            lines.push({ ok: false, text: `Couldn’t find ${q(a.dish)} in today’s food` });
            break;
          }
          const { name: _n, ...entry } = e;
          removeFood(entry.id);
          undos.push(() => restoreFood(entry));
          lines.push({ ok: true, text: `Removed ${entry.dish} from today` });
          break;
        }
        case 'add_water': {
          const d = today();
          const before = waterOn(getWater(), d);
          const after = addWater(d, a.ml);
          undos.push(() => addWater(d, before - waterOn(getWater(), d)));
          lines.push({ ok: true, text: a.ml > 0 ? `Added ${a.ml} ml water (${(after / 1000).toFixed(after % 1000 ? 2 : 1).replace(/0$/, '')} L today)` : `Took off ${-a.ml} ml water` });
          break;
        }
        case 'log_sleep': {
          const d = today();
          const prev = getSleep().find((x) => x.date === d) ?? null;
          setSleep(d, a.hours);
          undos.push(() => (prev ? setSleep(prev.date, prev.hours, prev.bed !== undefined && prev.wake !== undefined ? { bed: prev.bed, wake: prev.wake } : undefined) : clearSleep(d)));
          lines.push({ ok: true, text: `Logged ${a.hours} h sleep for last night` });
          break;
        }
        case 'log_body': {
          const d = today();
          const prev = getState().body.find((b) => b.date === d && !b.deleted) ?? null;
          const { type: _t, ...vals } = a;
          const patch = Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== null));
          const next = { id: prev?.id ?? 'bw-' + d, date: d, weightKg: null, chestCm: null, armsCm: null, waistCm: null, hipsCm: null, thighsCm: null, ...(prev ?? {}), ...patch, deleted: false, updatedAt: Date.now() } as BodyEntry;
          putDoc('body', next);
          undos.push(() => (prev ? putDoc('body', prev) : deleteDoc('body', next.id)));
          const said = [a.weightKg !== null && (unit === 'kg' ? `${Math.round(a.weightKg * 10) / 10} kg` : `${Math.round(a.weightKg * 22.0462) / 10} lb`), a.waistCm && `waist ${a.waistCm} cm`, a.chestCm && `chest ${a.chestCm} cm`, a.armsCm && `arms ${a.armsCm} cm`, a.hipsCm && `hips ${a.hipsCm} cm`, a.thighsCm && `thighs ${a.thighsCm} cm`].filter(Boolean);
          lines.push({ ok: true, text: `Logged ${said.join(', ')} for today` });
          break;
        }
        case 'set_targets': {
          const prev = getTargetOverride();
          setTargetOverride({ kcal: a.kcal ?? prev.kcal, protein: a.protein ?? prev.protein });
          undos.push(() => setTargetOverride(prev));
          lines.push({ ok: true, text: `Daily targets: ${[a.kcal && `${a.kcal.toLocaleString('en-IN')} kcal`, a.protein && `${a.protein} g protein`].filter(Boolean).join(', ')}` });
          break;
        }
        case 'set_water_goal': {
          const prev = getWaterGoal();
          setWaterGoal(a.ml);
          undos.push(() => setWaterGoal(prev));
          lines.push({ ok: true, text: `Water target: ${a.ml / 1000} L a day` });
          break;
        }
        case 'settings': {
          const patch: { weeklyTarget?: number; unit?: 'kg' | 'lb' } = {};
          if (a.weeklyTarget) patch.weeklyTarget = a.weeklyTarget;
          if (a.unit) patch.unit = a.unit;
          saveSettings(patch);
          settingsTouched = true;
          lines.push({ ok: true, text: [a.weeklyTarget && `Weekly target: ${n(a.weeklyTarget, 'day')}`, a.unit && `Units: ${a.unit}`].filter(Boolean).join(' · ') });
          break;
        }
      }
    } catch {
      lines.push({ ok: false, text: 'Something went wrong with one change, so it wasn’t made' });
    }
  }
  // exercises Spotr named that aren't in the catalogue become your own
  for (const ex of made) {
    putExercise(ex);
    undos.push(() => deleteDoc('exercises', ex.id));
  }
  if (made.length) lines.push({ ok: true, text: `New ${made.length === 1 ? 'exercise' : 'exercises'} added: ${made.map((e) => e.name).join(', ')}` });
  if (settingsTouched) undos.push(() => saveSettings(settingsBefore));
  return { lines, undo: undos.length ? () => [...undos].reverse().forEach((u) => u()) : null, start };
}
