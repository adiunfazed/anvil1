/**
 * Spotr's photo scanner: food or physique, the model decides.
 *
 * Privacy: the photo is redrawn on a canvas before upload, which drops every bit of EXIF
 * (location, camera, time), and downscaled to 1024 px. It goes to our own server, which calls
 * the vision model and returns only cleaned results. Scan photos and progress photos stay on
 * this phone (IndexedDB) only until the result is closed; nothing is synced.
 *
 * Offline: a scan is queued and processed automatically when the phone is back online.
 */
import { useSyncExternalStore } from 'react';
import { lowVolumeMuscles, type ScannedFood } from '../lib/nutrition';
import { uid } from '../lib/programs';
import { dayKey } from '../lib/streak';
import { addPhoto, listPhotos } from './photos';
import { getState, subscribe } from './store';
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
  /** the account space that took it; scans are only shown to and processed for that account */
  space?: string;
  at: number;
  status: 'queued' | 'working' | 'done' | 'failed';
  image: Blob;
  result?: ScanResult;
  compare?: { date: string; changes: string[] } | null;
  error?: string;
  action?: 'logged' | 'saved' | 'discarded';
  /** the result has been shown; closing it deletes the scan */
  seen?: boolean;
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
/** Set by guest → account migration: the guest's scans move into this account. */
export const CLAIM_SCANS = 'anvil:claim-scans';
async function reload() {
  try {
    const me = getState().space;
    let claim: string | null = null;
    try {
      claim = localStorage.getItem(CLAIM_SCANS);
    } catch {}
    let all = (await tx<ScanRecord[]>('readonly', (s) => s.getAll())) ?? [];
    // older scans (no owner) go to whoever opens the app first; guest scans follow a guest who signs in
    const move = all.filter((r) => !r.space || (claim === me && r.space === 'guest'));
    if (move.length) {
      for (const r of move) await tx('readwrite', (s) => s.put({ ...r, space: me }));
      all = (await tx<ScanRecord[]>('readonly', (s) => s.getAll())) ?? [];
    }
    if (claim === me) {
      try {
        localStorage.removeItem(CLAIM_SCANS);
      } catch {}
    }
    cache = all.filter((r) => r.space === me).sort((a, b) => b.at - a.at);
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
  await tx('readwrite', (s) => s.put({ ...r, space: r.space ?? getState().space }));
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
export async function markSeen(id: string) {
  const r = getScan(id);
  if (r && r.status === 'done' && !r.seen) await save({ ...r, seen: true });
}
/** Closing a scan: a finished one is deleted (no history); an unfinished one stays queued. */
export async function closeScan(id: string) {
  const r = getScan(id);
  if (r && r.status === 'done') await deleteScan(id).catch(() => {});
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
  if (res.status === 402) throw new Error(data.reply ?? 'Spotr photo check comes with a paid Premium plan.');
  if (res.status === 403 && data.error === 'verify email') throw new Error(data.reply ?? 'Verify your email address to use Spotr.');
  throw new Error(`The photo check didn’t work${data.status ? ` (${data.status})` : ''}. Try again.`);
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
/** The account changed while a scan was being analysed: stop, and leave it for its owner. */
class Switched extends Error {}
export async function process(id: string): Promise<void> {
  const rec = getScan(id);
  if (!rec || rec.status === 'done' || running.has(id)) return;
  const owner = rec.space ?? getState().space;
  // a scan is only ever sent with its own account's sign-in, and compared with its own photos
  const mine = () => {
    if (getState().space !== owner) throw new Switched();
  };
  if (getState().space !== owner) return;
  running.add(id);
  try {
    await save({ ...rec, status: 'working', error: undefined });
    const st = getState();
    const low = lowVolumeMuscles(st.workouts, st.settings.setsPerMuscleTarget);
    const image = await dataUrl(rec.image);
    mine(); // checked after encoding, right before the upload
    const raw = await call({ kind: 'scan', image, lowVolume: low.list });
    mine();
    let result: ScanResult;
    let compare: ScanRecord['compare'] = null;
    if (raw.type === 'food' && raw.food) result = { type: 'food', food: raw.food };
    else if (raw.type === 'physique' && raw.physique) {
      result = { type: 'physique', physique: raw.physique, lowVolume: low.list, enoughLog: low.enough };
      // compare with the latest saved progress photo in the same pose
      if (raw.physique.pose !== 'other') {
        mine();
        const same = (await listPhotos()).filter((p) => p.pose === raw.physique.pose);
        mine();
        // the latest one from an EARLIER day: comparing with a photo from the same day says nothing
        const prev = same.find((p) => p.date < dayKey(rec.at)) ?? null;
        if (prev) {
          try {
            const before = await dataUrl(await prepImage(prev.blob, 768));
            const after = await dataUrl(await prepImage(rec.image, 768));
            mine(); // checked after encoding, right before the upload
            const c = await call({ kind: 'compare', before, after, beforeDate: prev.date, afterDate: dayKey(rec.at) });
            compare = { date: prev.date, changes: Array.isArray(c.changes) ? c.changes.map(String).slice(0, 3) : [] };
          } catch (e) {
            if (e instanceof Offline || e instanceof Switched) throw e;
            compare = null; // the main result still stands
          }
        }
      }
    } else if (raw.type === 'child') result = { type: 'child' };
    else result = { type: 'unsure' };
    const now = getScan(id);
    mine();
    if (now) await save({ ...now, status: 'done', result, compare }); // deleted meanwhile: drop it
  } catch (e: any) {
    if (e instanceof Switched) return; // stays 'working' for its owner, who runs it again next time
    const cur = getScan(id);
    if (cur) await save({ ...cur, status: e instanceof Offline ? 'queued' : 'failed', error: e instanceof Offline ? undefined : String(e?.message ?? 'Scan failed') });
  } finally {
    running.delete(id);
  }
}

/** Run every queued scan (on start, when back online, when the panel opens). */
export async function processQueue() {
  if (!navigator.onLine) return;
  const me = getState().space;
  for (const r of cache.filter((x) => (x.status === 'queued' || x.status === 'working') && (x.space ?? me) === me)) await process(r.id);
}

export async function saveToProgress(id: string) {
  const r = getScan(id);
  if (!r || r.result?.type !== 'physique') return;
  const date = dayKey(r.at);
  await addPhoto({ id: 'scan-' + r.id, date, blob: await prepImage(r.image, 1280), pose: r.result.physique.pose, space: r.space });
  await setAction(id, 'saved');
}

// ---------- start-up ----------

/**
 * No scan history is kept. A scan lives only until you've seen its result: closing the result
 * deletes it (photo included). Unfinished scans stay so the offline queue can finish them, and a
 * result that finished while you were away waits, unopened, until you look at it.
 */
async function tidy() {
  let wipeAll = false;
  try {
    wipeAll = localStorage.getItem('anvil:scans-v2') !== '1';
    localStorage.setItem('anvil:scans-v2', '1');
  } catch {}
  const old = Date.now() - 7 * 864e5;
  // v4.2 kept every scan as history: remove all finished ones once
  const gone = cache.filter((r) => r.status === 'done' && (wipeAll || r.seen || r.action || r.at < old));
  for (const r of gone) await tx('readwrite', (st) => st.delete(r.id)).catch(() => {});
  if (gone.length) await reload();
}

if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  void reload()
    .then(tidy)
    .then(processQueue);
  // another account (or the guest) on this phone: show and process only theirs
  let space = getState().space;
  subscribe(() => {
    if (getState().space === space) return;
    space = getState().space;
    void reload().then(processQueue);
  });
  window.addEventListener('online', () => void processQueue());
}
