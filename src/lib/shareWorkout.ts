/**
 * A workout as a link: exercises, sets, reps, rest, supersets and notes (never your weights),
 * packed into the part of the address after #, which browsers never send to any server. Opening
 * the link in ANVIL offers to add it. Compressed when the browser can (all current ones).
 */
import { slug } from './catalogue';
import { uid } from './programs';
import type { Equipment, Exercise, Mode, Section, Template } from './types';
import { cleanNum, LIMITS } from './units';

export const SHARE_KEY = 'w';
const MAX = 8000; // characters of payload: far above any real workout, small enough for every app

type Item = [id: string, rest: number, reps: (number | null)[], group: number, note: string];
type Custom = [id: string, name: string, section: Section, equipment: Equipment, mode: Mode];
interface Payload {
  v: 1;
  n: string;
  i: Item[];
  x: Custom[];
}

export interface SharedWorkout {
  name: string;
  /** a new template (fresh ids), not yet saved */
  template: Template;
  /** your-own exercises it uses, to add along with it */
  customs: Exercise[];
}

const SECTIONS: Section[] = ['Chest', 'Back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Neck', 'Legs', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full body'];
const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell'];
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

// ---------- bytes ↔ text ----------

function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s: string): Uint8Array {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
/** Run bytes through a (de)compression stream, giving up (null) past `limit` bytes of output. */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array | null> {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
}
const canZip = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

// ---------- encode ----------

export async function encodeWorkout(t: Template, lookup: (id: string) => Exercise | undefined): Promise<string> {
  const groups = new Map<string, number>();
  const customs = new Map<string, Custom>();
  const items: Item[] = t.items
    .filter((i) => lookup(i.exerciseId))
    .map((i) => {
      const ex = lookup(i.exerciseId)!;
      if (ex.custom) customs.set(ex.id, [ex.id, ex.name, ex.section, ex.equipment, ex.mode]);
      const g = i.group ? (groups.get(i.group) ?? groups.set(i.group, groups.size + 1).get(i.group)!) : 0;
      return [i.exerciseId, i.rest, i.sets.map((s) => s.reps), g, i.note];
    });
  const p: Payload = { v: 1, n: t.name, i: items, x: [...customs.values()] };
  const json = new TextEncoder().encode(JSON.stringify(p));
  if (canZip()) {
    try {
      return 'z' + toB64url((await pipe(json, new CompressionStream('deflate-raw')))!);
    } catch {}
  }
  return 'j' + toB64url(json);
}

/**
 * Resolve the public website origin. Capacitor serves the bundled app from a local origin
 * (usually https://localhost), which must never escape into a share link. Native builds use the
 * public URL injected at build time, falling back to the existing Firebase auth domain.
 */
export function resolveShareOrigin(currentOrigin: string, publicUrl?: string | null, authDomain?: string | null): string | null {
  const isLocal = (host: string) => host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1' ||
    /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host);
  try {
    const current = new URL(currentOrigin);
    if (!isLocal(current.hostname) && current.protocol === 'https:') return current.origin;
  } catch {}
  for (const candidate of [publicUrl, authDomain]) {
    if (!candidate?.trim()) continue;
    try {
      const value = candidate.trim();
      const url = new URL(value.includes('://') ? value : `https://${value}`);
      if (url.protocol === 'https:' && !isLocal(url.hostname) && !url.username && !url.password) return url.origin;
    } catch {}
  }
  return null;
}

/** The link to send: the public app address with the workout after #w=. */
export async function workoutLink(t: Template, lookup: (id: string) => Exercise | undefined, origin?: string): Promise<string> {
  const base = origin ?? resolveShareOrigin(
    location.origin,
    import.meta.env.VITE_PUBLIC_APP_URL,
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  );
  if (!base) throw new Error('ANVIL public website URL is not configured for sharing.');
  const url = new URL(base);
  if (url.protocol !== 'https:') throw new Error('Workout sharing requires a secure public URL.');
  return `${url.origin}/#${SHARE_KEY}=${await encodeWorkout(t, lookup)}`;
}

// ---------- decode ----------

/**
 * Read a shared workout back. Everything is checked: unknown exercises, bad numbers and oversize
 * links are refused rather than trusted. Returns null for anything that isn't a valid workout.
 */
export async function decodeWorkout(code: string, known: (id: string) => boolean): Promise<SharedWorkout | null> {
  try {
    if (!code || code.length > MAX || !/^[zj][A-Za-z0-9_-]+$/.test(code)) return null;
    const bytes = fromB64url(code.slice(1));
    // inflate at most 64 KB: a link that would unpack to more is refused without unpacking it all
    const json = code[0] === 'z' ? (canZip() ? await pipe(bytes, new DecompressionStream('deflate-raw'), 64_000) : null) : bytes;
    if (!json || json.length > 64_000) return null;
    const p = JSON.parse(new TextDecoder().decode(json)) as Payload;
    if (!p || p.v !== 1 || typeof p.n !== 'string' || !Array.isArray(p.i) || !Array.isArray(p.x ?? [])) return null;
    const customs: Exercise[] = [];
    for (const c of (p.x ?? []).slice(0, 60)) {
      if (!Array.isArray(c) || typeof c[0] !== 'string' || !ID.test(c[0]) || typeof c[1] !== 'string' || !c[1].trim()) continue;
      const name = c[1].trim().replace(/\s+/g, ' ').slice(0, 60);
      if (slug(name) !== c[0]) continue; // a custom id is always its name's slug
      const section = SECTIONS.includes(c[2]) ? c[2] : 'Full body';
      customs.push({ id: c[0], name, section, muscles: [section], equipment: EQUIPMENT.includes(c[3]) ? c[3] : 'barbell', rest: 90, mode: c[4] === 'time' ? 'time' : 'reps', aliases: [], custom: true });
    }
    const ok = (id: string) => known(id) || customs.some((c) => c.id === id);
    const groupIds = new Map<number, string>();
    const items = p.i
      .slice(0, 60)
      .filter((it): it is Item => Array.isArray(it) && typeof it[0] === 'string' && ID.test(it[0]) && ok(it[0]) && Array.isArray(it[2]))
      .map((it) => {
        const g = cleanNum(it[3], 0, 60, 1) ?? 0;
        if (g && !groupIds.has(g)) groupIds.set(g, uid());
        const reps = it[2].slice(0, 30).map((r) => cleanNum(r, ...LIMITS.secs, 1));
        return {
          uid: uid(),
          exerciseId: it[0],
          rest: cleanNum(it[1], ...LIMITS.rest, 1) ?? 90,
          note: typeof it[4] === 'string' ? it[4].slice(0, 300) : '',
          group: g ? groupIds.get(g)! : null,
          sets: (reps.length ? reps : [null]).map((r) => ({ weight: null, reps: r })),
        };
      });
    if (!items.length) return null;
    // a superset needs at least two exercises next to each other
    for (let k = 0; k < items.length; k++) {
      const g = items[k].group;
      if (g && items[k - 1]?.group !== g && items[k + 1]?.group !== g) items[k].group = null;
    }
    const name = p.n.trim().replace(/\s+/g, ' ').slice(0, 60) || 'Shared workout';
    const used = new Set(items.map((i) => i.exerciseId));
    return { name, template: { id: uid(), name, items, updatedAt: Date.now() }, customs: customs.filter((c) => used.has(c.id)) };
  } catch {
    return null;
  }
}

/** The shared code in an address like https://…/#w=z…, or null. */
export function codeFromHash(hash: string): string | null {
  const m = /^#w=([zj][A-Za-z0-9_-]+)$/.exec(hash.trim());
  return m ? m[1] : null;
}
