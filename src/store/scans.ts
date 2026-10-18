/**
 * Spotr's photo scanner: food or physique, the model decides.
 *
 * Privacy: the photo is redrawn on a canvas before upload, which drops every bit of EXIF
 * (location, camera, time), and downscaled to 1024 px. It goes to our own server, which calls
 * the vision model and returns only cleaned results. Scan photos and progress photos stay on
 * this phone (IndexedDB); nothing is synced.
 *
 * Offline: a scan is queued and processed automatically when the phone is back online.
 */
import { useSyncExternalStore } from 'react';
import { lowVolumeMuscles, type FoodEntry, type ScannedFood } from '../lib/nutrition';
import { uid } from '../lib/programs';
import { addPhoto, listPhotos } from './photos';
import { getState, subscribe as subscribeStore } from './store';
import { idToken } from './sync';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;

export type Pose = 'front' | 'front_flexed' | 'back' | 'back_flexed' | 'side' | 'other';
export const POSE_LABEL: Record<Pose, string> = { front: 'Front', front_flexed: 'Front, flexed', back: 'Back', back_flexed: 'Back, flexed', side: 'Side', other: 'Other' };

export type ScanResult =
  | { type: 'food'; food: ScannedFood }
  | { type: 'physique'; physique: { pose: Pose; observations: string[]; underworked: string[] }; lowVolume: string[]; enoughLog: boolean }
  | { type: 'child' }
  | { type: 'unsure' };

export interface ScanRecord {
  id: string;
  at: number;
  status: 'queued' | 'working' | 'done' | 'failed';
  image: Blob;
  result?: ScanResult;
  compare?: { date: string; changes: string[] } | null;
  error?: string;
  action?: 'logged' | 'saved' | 'discarded';
}

// ---------- storage ----------

const DB = 'anvil-scans';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('scans', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('scans', mode);
    const q = fn(t.objectStore('scans'));
    t.oncomplete = () => res((q as IDBRequest | undefined)?.result as T);
    t.onerror = () => rej(t.error);
  });
}

let cache: ScanRecord[] = [];
const ls = new Set<() => void>();
function emit() {
  for (const l of ls) l();
}
async function reload() {
  try {
    cache = ((await tx<ScanRecord[]>('readonly', (s) => s.getAll())) ?? []).sort((a, b) => b.at - a.at);
  } catch {
    cache = [];
  }
  emit();
}
export function useScans(): ScanRecord[] {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => cache,
  );
}
export function getScan(id: string) {
  return cache.find((s) => s.id === id) ?? null;
}
async function save(r: ScanRecord) {
  await tx('readwrite', (s) => s.put(r));
  await reload();
}
export async function deleteScan(id: string) {
  await tx('readwrite', (s) => s.delete(id));
  await reload();
}
export async function setAction(id: string, action: ScanRecord['action']) {
  const r = getScan(id);
  if (r) await save({ ...r, action });
}

// ---------- images ----------

/** Redraw (drops EXIF incl. location), honour the photo's rotation, cap the long side. */
export async function prepImage(file: Blob, max = 1024, quality = 0.82): Promise<Blob> {
  let src: CanvasImageSource & { width: number; height: number };
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
  } catch {
    src = await new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('not an image'));
      img.src = URL.createObjectURL(file);
    });
  }
  const s = Math.min(1, max / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * s));
  c.height = Math.max(1, Math.round(src.height * s));
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', quality));
}

function dataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

// ---------- server calls ----------

class Offline extends Error {}

async function call(body: object): Promise<any> {
  if (!ENDPOINT) throw new Error('Scanning isn’t switched on for this app yet.');
  if (!navigator.onLine) throw new Offline();
  const token = await idToken();
  if (!token) throw new Error('Sign in to scan photos.');
  let res: Response;
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  } catch {
    throw new Offline();
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  if (res.status === 429) throw new Error(data.reply ?? 'The scanner is busy. Try again in a minute.');
  if (res.status === 401) throw new Error('Sign in again to scan photos.');
  throw new Error('The scan didn’t work. Try again.');
}

export const scansEnabled = Boolean(ENDPOINT);

/** Start a scan from a picked file: saved straight away, analysed in the background. */
export async function startScan(file: Blob): Promise<string> {
  const image = await prepImage(file);
  const rec: ScanRecord = { id: uid(), at: Date.now(), status: 'queued', image };
  await save(rec);
  void process(rec.id);
  return rec.id;
}

export async function retryScan(id: string) {
  const r = getScan(id);
  if (r && r.status === 'failed') {
    await save({ ...r, status: 'queued', error: undefined });
    await process(id);
  }
}

const running = new Set<string>();
export async function process(id: string): Promise<void> {
  const rec = getScan(id);
  if (!rec || rec.status === 'done' || running.has(id)) return;
  running.add(id);
  try {
    await save({ ...rec, status: 'working', error: undefined });
    const st = getState();
    const low = lowVolumeMuscles(st.workouts, st.settings.setsPerMuscleTarget);
    const raw = await call({ kind: 'scan', image: await dataUrl(rec.image), lowVolume: low.list });
    let result: ScanResult;
    let compare: ScanRecord['compare'] = null;
    if (raw.type === 'food' && raw.food) result = { type: 'food', food: raw.food };
    else if (raw.type === 'physique' && raw.physique) {
      result = { type: 'physique', physique: raw.physique, lowVolume: low.list, enoughLog: low.enough };
      // compare with the latest saved progress photo in the same pose
      if (raw.physique.pose !== 'other') {
        const prev = (await listPhotos()).find((p) => p.pose === raw.physique.pose);
        if (prev) {
          try {
            const c = await call({ kind: 'compare', before: await dataUrl(await prepImage(prev.blob, 768)), after: await dataUrl(await prepImage(rec.image, 768)), beforeDate: prev.date, afterDate: new Date(rec.at).toISOString().slice(0, 10) });
            compare = { date: prev.date, changes: Array.isArray(c.changes) ? c.changes.map(String).slice(0, 3) : [] };
          } catch (e) {
            if (e instanceof Offline) throw e;
            compare = null; // the main result still stands
          }
        }
      }
    } else if (raw.type === 'child') result = { type: 'child' };
    else result = { type: 'unsure' };
    await save({ ...getScan(id)!, status: 'done', result, compare });
  } catch (e: any) {
    const cur = getScan(id);
    if (cur) await save({ ...cur, status: e instanceof Offline ? 'queued' : 'failed', error: e instanceof Offline ? undefined : String(e?.message ?? 'Scan failed') });
  } finally {
    running.delete(id);
  }
}

/** Run every queued scan (on start, when back online, when the panel opens). */
export async function processQueue() {
  if (!navigator.onLine) return;
  for (const r of cache.filter((x) => x.status === 'queued' || x.status === 'working')) await process(r.id);
}

export async function saveToProgress(id: string) {
  const r = getScan(id);
  if (!r || r.result?.type !== 'physique') return;
  const d = new Date(r.at);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await addPhoto({ id: 'scan-' + r.id, date, blob: await prepImage(r.image, 1280), pose: r.result.physique.pose });
  await setAction(id, 'saved');
}

// ---------- food log (this phone, per account) ----------

const foodKey = () => `anvil:${getState().space}:food`;
let food: FoodEntry[] = [];
let foodSpace = '';
const fl = new Set<() => void>();
function loadFood() {
  foodSpace = getState().space;
  try {
    const v = JSON.parse(localStorage.getItem(foodKey()) ?? '[]');
    food = Array.isArray(v) ? v : [];
  } catch {
    food = [];
  }
  for (const l of fl) l();
}
function saveFood(next: FoodEntry[]) {
  food = next;
  try {
    localStorage.setItem(foodKey(), JSON.stringify(next.slice(-2000)));
  } catch {}
  for (const l of fl) l();
}
export function useFood(): FoodEntry[] {
  return useSyncExternalStore(
    (l) => (fl.add(l), () => fl.delete(l)),
    () => food,
  );
}
export function addFood(e: Omit<FoodEntry, 'id'>) {
  saveFood([...food, { ...e, id: uid() }]);
}
export function removeFood(id: string) {
  saveFood(food.filter((e) => e.id !== id));
}

/** Your own daily targets, if you set them (otherwise they're estimated from the profile). */
const tKey = () => `anvil:${getState().space}:foodTargets`;
export function getTargetOverride(): { kcal: number | null; protein: number | null } {
  try {
    const v = JSON.parse(localStorage.getItem(tKey()) ?? 'null');
    return { kcal: typeof v?.kcal === 'number' ? v.kcal : null, protein: typeof v?.protein === 'number' ? v.protein : null };
  } catch {
    return { kcal: null, protein: null };
  }
}
export function setTargetOverride(t: { kcal: number | null; protein: number | null }) {
  try {
    localStorage.setItem(tKey(), JSON.stringify(t));
  } catch {}
  for (const l of fl) l();
}

// ---------- start-up ----------

if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  loadFood();
  subscribeStore(() => {
    if (getState().space !== foodSpace) loadFood();
  });
  void reload().then(processQueue);
  window.addEventListener('online', () => void processQueue());
}
