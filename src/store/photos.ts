/** Progress photos: IndexedDB on this device only. Never synced, never uploaded. */
export interface Photo {
  id: string;
  date: string;
  blob: Blob;
  /** pose tag from the scanner (front, back, side…); older photos have none */
  pose?: string;
}

const DB = 'anvil-photos';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function listPhotos(): Promise<Photo[]> {
  const db = await open();
  return new Promise((res, rej) => {
    const q = db.transaction('photos').objectStore('photos').getAll();
    q.onsuccess = () => res((q.result as Photo[]).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)));
    q.onerror = () => rej(q.error);
  });
}

export async function addPhoto(p: Photo): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('photos', 'readwrite');
    t.objectStore('photos').put(p);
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
