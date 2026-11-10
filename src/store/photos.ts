/**
 * Progress photos: IndexedDB on this device only. Never synced. Each photo belongs to the account
 * (or guest) that saved it, like every other log on the phone, so on a shared phone nobody else
 * sees, compares or uploads it.
 */
import { getState, subscribe } from './store';

export interface Photo {
  id: string;
  date: string;
  blob: Blob;
  /** pose tag from the scanner (front, back, side…); older photos have none */
  pose?: string;
  /** the account space that owns it ('guest' or a uid); older photos have none until claimed */
  space?: string;
}

/** Set by guest → account migration: guest photos move into this account. */
export const CLAIM_PHOTOS = 'anvil:claim-photos';

const DB = 'anvil-photos';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function all(db: IDBDatabase): Promise<Photo[]> {
  return new Promise((res, rej) => {
    const q = db.transaction('photos').objectStore('photos').getAll();
    q.onsuccess = () => res(q.result as Photo[]);
    q.onerror = () => rej(q.error);
  });
}
function putAll(db: IDBDatabase, ps: Photo[]): Promise<void> {
  if (!ps.length) return Promise.resolve();
  return new Promise((res, rej) => {
    const t = db.transaction('photos', 'readwrite');
    for (const p of ps) t.objectStore('photos').put(p);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

/** This account's photos, newest first. */
export async function listPhotos(): Promise<Photo[]> {
  const db = await open();
  const me = getState().space;
  let ps = await all(db);
  // photos from before accounts were tracked go to whoever opens them first (the phone's owner);
  // after a guest signs in, the guest's photos move into that account
  let claim: string | null = null;
  try {
    claim = localStorage.getItem(CLAIM_PHOTOS);
  } catch {}
  const move = ps.filter((p) => !p.space || (claim === me && p.space === 'guest')).map((p) => ({ ...p, space: me }));
  if (move.length) {
    await putAll(db, move);
    ps = await all(db);
  }
  if (claim === me) {
    try {
      localStorage.removeItem(CLAIM_PHOTOS);
    } catch {}
  }
  return ps.filter((p) => p.space === me).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export async function addPhoto(p: Photo): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('photos', 'readwrite');
    t.objectStore('photos').put({ ...p, space: p.space ?? getState().space });
    t.oncomplete = () => (res(), window.dispatchEvent(new Event('anvil:photos')));
    t.onerror = () => rej(t.error);
  });
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('photos', 'readwrite');
    t.objectStore('photos').delete(id);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

// Claim right away, not only when the photos are next shown: older photos go to whoever has the
// app open now, and a guest's photos move into their account the moment they sign in (before any
// sign-out could hand them to someone else).
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  void listPhotos().catch(() => {});
  let space = getState().space;
  subscribe(() => {
    if (getState().space === space) return;
    space = getState().space;
    void listPhotos().catch(() => {});
  });
}

/** Downscale to max 1280px JPEG so a year of photos doesn't fill the phone. */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
}
