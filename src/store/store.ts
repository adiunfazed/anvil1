/**
 * Local-first store. Every write lands in localStorage synchronously (so it survives an app
 * kill), publishes to in-tab listeners, and only THEN is offered to the network.
 * One "space" per account: 'guest' or the Firebase uid.
 */
import { useSyncExternalStore } from 'react';
import { CATALOGUE_BY_ID, customExercise } from '../lib/catalogue';
import { normaliseTemplate } from '../lib/programs';
import { normaliseWorkout } from '../lib/session';
import { MEASURES, type MeasureKey } from '../lib/measures';
import type { BodyEntry, Exercise, Profile, Settings, Template, Workout } from '../lib/types';
import { normaliseSchedule } from '../lib/programs';
import { cleanNum, LIMITS } from '../lib/units';
import { normaliseAppearance } from '../lib/appearance';

export interface State {
  space: string;
  profile: Profile;
  settings: Settings;
  templates: Template[];
  workouts: Workout[];
  body: BodyEntry[];
  exercises: Exercise[]; // custom only
  active: Workout | null; // in-progress session
  dismissed: Record<string, number>;
}

export type CollectionName = 'templates' | 'workouts' | 'body' | 'exercises';

export const DEFAULT_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
export const DEFAULT_PLATES_LB = [45, 35, 25, 10, 5, 2.5];

export function defaultSettings(): Settings {
  return {
    theme: 'dark',
    appearance: null,
    unit: 'kg',
    sound: true,
    restAlertsOnly: false,
    haptics: true,
    weeklyTarget: 3,
    barKg: 20,
    plates: DEFAULT_PLATES_KG,
    setsPerMuscleTarget: 12,
    defaultRest: 90,
    schedule: { kind: 'none', week: [null, null, null, null, null, null, null], cycle: [], programName: null },
    syncBody: false,
    camOff: [],
    camManual: false,
    gear: 'gym',
    shieldBuys: [],
    prResets: {},
    updatedAt: 0,
  };
}

export function defaultProfile(): Profile {
  return { name: '', goal: null, experience: null, daysPerWeek: null, sex: null, birthYear: null, heightCm: null, weightKg: null, onboarded: false, photo: null, updatedAt: 0 };
}

// ---------- validation on the way out of storage ----------

export function normaliseSettings(raw: any): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  const sch = raw.schedule ?? {};
  return {
    theme: raw.theme === 'light' ? 'light' : 'dark',
    appearance: raw.appearance && typeof raw.appearance === 'object' ? normaliseAppearance(raw.appearance, raw.theme === 'light' ? 'light' : 'dark') : null,
    unit: raw.unit === 'lb' ? 'lb' : 'kg',
    sound: raw.sound !== false,
    restAlertsOnly: raw.restAlertsOnly === true,
    haptics: raw.haptics !== false,
    weeklyTarget: cleanNum(raw.weeklyTarget, 1, 7, 1) ?? d.weeklyTarget,
    barKg: cleanNum(raw.barKg, 0, 50) ?? d.barKg,
    plates: Array.isArray(raw.plates) ? raw.plates.map((p: any) => cleanNum(p, 0.25, 100)).filter((p: any): p is number => p !== null).slice(0, 12) : d.plates,
    setsPerMuscleTarget: cleanNum(raw.setsPerMuscleTarget, 2, 40, 1) ?? d.setsPerMuscleTarget,
    defaultRest: cleanNum(raw.defaultRest, ...LIMITS.rest, 1) ?? d.defaultRest,
    schedule: normaliseSchedule(sch),
    syncBody: raw.syncBody === true,
    camOff: Array.isArray(raw.camOff) ? raw.camOff.filter((x: any) => typeof x === 'string').slice(0, 20) : [],
    camManual: raw.camManual === true,
    gear: raw.gear === 'home' || raw.gear === 'body' ? raw.gear : 'gym',
    shieldBuys: cleanBuys(raw.shieldBuys),
    prResets: cleanResets(raw.prResets),
    updatedAt: cleanNum(raw.updatedAt, 0, 1e13) ?? 0,
  };
}

/** PR resets: exercise id → time, valid timestamps only (at most 500 exercises). */
function cleanResets(raw: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, t] of Object.entries(raw).slice(0, 500)) {
    const v = cleanNum(t, 1, 1e13);
    if (id && id.length <= 80 && v !== null) out[id] = v;
  }
  return out;
}

/** Start an exercise's records fresh from now: earlier sets stay in history but no longer count as PRs. */
export function resetPR(exerciseId: string) {
  saveSettings({ prResets: { ...state.settings.prResets, [exerciseId]: Date.now() } });
}

/** Shield purchase times: whole positive timestamps, unique, oldest first (at most 1,000, far beyond any real use). */
export function cleanBuys(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const t = raw.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 1e12 && x < 1e13).map(Math.round);
  return [...new Set(t)].sort((a, b) => a - b).slice(-1000);
}

export function normaliseProfile(raw: any): Profile {
  const d = defaultProfile();
  if (!raw || typeof raw !== 'object') return d;
  return {
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : '',
    goal: ['muscle', 'strength', 'leaner', 'fitness'].includes(raw.goal) ? raw.goal : null,
    experience: ['new', 'some', 'experienced'].includes(raw.experience) ? raw.experience : null,
    daysPerWeek: cleanNum(raw.daysPerWeek, 1, 7, 1),
    sex: raw.sex === 'male' || raw.sex === 'female' ? raw.sex : null,
    birthYear: cleanNum(raw.birthYear, 1900, new Date().getFullYear() - 10, 1),
    heightCm: cleanNum(raw.heightCm, 100, 250, 0.5),
    weightKg: cleanNum(raw.weightKg, 25, 350, 0.1),
    onboarded: raw.onboarded === true,
    photo: cleanPhoto(raw.photo),
    updatedAt: cleanNum(raw.updatedAt, 0, 1e13) ?? 0,
  };
}

/** Largest stored profile picture (characters of data URL): a 256 px JPEG is well under it. */
export const PHOTO_MAX = 120_000;
/** Only a JPEG or PNG data URL we made ourselves; anything else is dropped. */
export function cleanPhoto(v: unknown): string | null {
  return typeof v === 'string' && v.length <= PHOTO_MAX && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : null;
}

export function normaliseBody(raw: any): BodyEntry | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null;
  return {
    id: raw.id,
    date: raw.date,
    weightKg: cleanNum(raw.weightKg, 25, 350, 0.05),
    ...(Object.fromEntries(MEASURES.map((m) => [m.key, cleanNum(raw[m.key], m.lo, m.hi, 0.1)])) as Record<MeasureKey, number | null>),
    updatedAt: cleanNum(raw.updatedAt, 0, 1e13) ?? 0,
    deleted: raw.deleted === true || undefined,
  };
}

export function normaliseExercise(raw: any): Exercise | null {
  if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const sections = ['Chest', 'Back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Neck', 'Legs', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full body'];
  const eqs = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell'];
  const ex = customExercise(raw.name, sections.includes(raw.section) ? raw.section : 'Full body', eqs.includes(raw.equipment) ? raw.equipment : 'barbell', raw.mode === 'time' ? 'time' : 'reps');
  if (!ex.custom) return null; // same name as a catalogue lift: it IS the catalogue lift
  return { ...ex, rest: cleanNum(raw.rest, ...LIMITS.rest, 1) ?? 90 };
}

const NORMALISE: Record<CollectionName, (x: any) => any> = {
  templates: normaliseTemplate,
  workouts: normaliseWorkout,
  body: normaliseBody,
  exercises: normaliseExercise,
};
export function normaliseDoc(col: CollectionName, raw: any) {
  const d = NORMALISE[col](raw);
  if (d && col === 'exercises') (d as any).updatedAt = cleanNum(raw.updatedAt, 0, 1e13) ?? 0;
  return d;
}

// ---------- persistence ----------

const k = (space: string, name: string) => `anvil:${space}:${name}`;

function read(key: string): any {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: any) {
  try {
    if (v === null || v === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch (e) {
    // storage full: keep the in-memory copy and surface it
    console.error('ANVIL: could not save', key, e);
    window.dispatchEvent(new CustomEvent('anvil:storage-error'));
  }
}

function loadList<T>(space: string, col: CollectionName): T[] {
  const raw = read(k(space, col));
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => normaliseDoc(col, x)).filter(Boolean) as T[];
}

export function loadSpace(space: string): State {
  const active = read(k(space, 'active'));
  return {
    space,
    profile: normaliseProfile(read(k(space, 'profile'))),
    settings: normaliseSettings(read(k(space, 'settings'))),
    templates: loadList(space, 'templates'),
    workouts: loadList(space, 'workouts'),
    body: loadList(space, 'body'),
    exercises: loadList(space, 'exercises'),
    active: active ? normaliseWorkout(active) : null,
    dismissed: read(k(space, 'dismissed')) ?? {},
  };
}

// ---------- the store ----------

type Listener = () => void;
let state: State = loadSpace(read('anvil:space') ?? 'guest');
const listeners = new Set<Listener>();

/** Remote sync hook: set by sync.ts when signed in. */
export const remote: {
  push: ((col: CollectionName | 'profile' | 'settings', doc: any) => void) | null;
} = { push: null };

function emit() {
  for (const l of listeners) l();
}

export function getState(): State {
  return state;
}
export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state));
}

export function switchSpace(space: string) {
  write('anvil:space', space);
  state = loadSpace(space);
  emit();
}

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  emit();
}

export function saveProfile(patch: Partial<Profile>) {
  const p = normaliseProfile({ ...state.profile, ...patch, updatedAt: Date.now() });
  write(k(state.space, 'profile'), p);
  setState({ profile: p });
  remote.push?.('profile', p);
}

export function saveSettings(patch: Partial<Settings>) {
  const s = normaliseSettings({ ...state.settings, ...patch, updatedAt: Date.now() });
  write(k(state.space, 'settings'), s);
  if (patch.theme) {
    try {
      localStorage.setItem('anvil:theme', s.theme);
    } catch {}
  }
  setState({ settings: s });
  remote.push?.('settings', s);
}

type Doc = { id: string; updatedAt: number; deleted?: boolean };

/** Upsert one document. `touch` = stamp updatedAt (local edits); remote merges pass false. */
export function putDoc<T extends Doc>(col: CollectionName, doc: T, touch = true, fromRemote = false) {
  const d = normaliseDoc(col, touch ? { ...doc, updatedAt: Date.now() } : doc) as T | null;
  if (!d) return;
  const list = (state[col] as unknown as T[]).filter((x) => x.id !== d.id);
  list.push(d);
  write(k(state.space, col), list);
  setState({ [col]: list } as any);
  if (!fromRemote) remote.push?.(col, d);
}

/** Soft delete (tombstone) so the deletion syncs and can't be resurrected by a stale copy. */
export function deleteDoc(col: CollectionName, id: string) {
  const cur = (state[col] as unknown as Doc[]).find((x) => x.id === id);
  if (cur) putDoc(col, { ...cur, deleted: true } as any);
}

export function putExercise(ex: Exercise) {
  if (CATALOGUE_BY_ID.has(ex.id)) return;
  putDoc('exercises', { ...ex, updatedAt: Date.now() } as any);
}

export function setActive(w: Workout | null) {
  const v = w ? { ...w, updatedAt: Date.now() } : null;
  write(k(state.space, 'active'), v); // synchronous: survives an app kill mid-set
  setState({ active: v });
}

export function dismiss(id: string, days: number) {
  const d = { ...state.dismissed, [id]: Date.now() + days * 864e5 };
  write(k(state.space, 'dismissed'), d);
  setState({ dismissed: d });
}

/** Replace a whole collection (import / migration). Each doc validated. */
export function replaceAll(patch: Partial<Pick<State, CollectionName>>) {
  for (const col of Object.keys(patch) as CollectionName[]) {
    const list = (patch[col] as any[]).map((x) => normaliseDoc(col, x)).filter(Boolean);
    write(k(state.space, col), list);
    state = { ...state, [col]: list };
    for (const d of list) remote.push?.(col, d);
  }
  emit();
}

/** Move guest data into a newly signed-in account. Never loses either side. */
export function migrateGuestInto(uid: string) {
  const guest = loadSpace('guest');
  const acct = loadSpace(uid);
  // food log, cool-down log + own targets (kept outside the synced collections, see store/food.ts
  // and store/recovery.ts)
  for (const name of ['food', 'stretch', 'water', 'sleep', 'meals']) {
    const g = read(k('guest', name));
    if (!Array.isArray(g) || !g.length) continue;
    const a = read(k(uid, name));
    const ids = new Set((Array.isArray(a) ? a : []).map((x: any) => x?.id));
    write(k(uid, name), [...(Array.isArray(a) ? a : []), ...g.filter((x: any) => !ids.has(x?.id))]);
    write(k('guest', name), null);
  }
  const gW = read(k('guest', 'waterGoal'));
  if (gW && !read(k(uid, 'waterGoal'))) write(k(uid, 'waterGoal'), gW);
  write(k('guest', 'waterGoal'), null);
  const gT = read(k('guest', 'foodTargets'));
  if (gT && !read(k(uid, 'foodTargets'))) write(k(uid, 'foodTargets'), gT);
  write(k('guest', 'foodTargets'), null);
  // progress photos and scans (IndexedDB) move with the rest when they're next opened
  try {
    localStorage.setItem('anvil:claim-photos', uid);
    localStorage.setItem('anvil:claim-scans', uid);
  } catch {}
  const hasGuest = guest.workouts.length || guest.templates.length || guest.profile.onboarded || guest.body.length || guest.settings.shieldBuys.length;
  if (!hasGuest) return;
  const merge = <T extends Doc>(a: T[], b: T[]) => {
    const m = new Map<string, T>();
    for (const x of [...a, ...b]) {
      const cur = m.get(x.id);
      if (!cur || x.updatedAt > cur.updatedAt) m.set(x.id, x);
    }
    return [...m.values()];
  };
  for (const col of ['templates', 'workouts', 'body', 'exercises'] as CollectionName[]) {
    write(k(uid, col), merge(acct[col] as any, guest[col] as any));
    write(k('guest', col), []);
  }
  if (!acct.profile.onboarded && guest.profile.onboarded) write(k(uid, 'profile'), guest.profile);
  if (!acct.settings.updatedAt && guest.settings.updatedAt) write(k(uid, 'settings'), guest.settings);
  else if (guest.settings.shieldBuys.length) {
    // shields bought as a guest stay bought
    const s = acct.settings;
    // same stamp: sync merges shield purchases at any stamp, and a newer server copy must still win
    write(k(uid, 'settings'), { ...s, shieldBuys: cleanBuys([...s.shieldBuys, ...guest.settings.shieldBuys]) });
  }
  if (!acct.active && guest.active) write(k(uid, 'active'), guest.active);
  write(k('guest', 'profile'), null);
  write(k('guest', 'settings'), null);
  write(k('guest', 'active'), null);
}

// ---------- derived helpers ----------

export function alive<T extends { deleted?: boolean }>(xs: T[]): T[] {
  return xs.filter((x) => !x.deleted);
}

export function lookupExercise(id: string): Exercise | undefined {
  return CATALOGUE_BY_ID.get(id) ?? state.exercises.find((e) => e.id === id && !(e as any).deleted);
}
