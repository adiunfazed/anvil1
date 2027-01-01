/**
 * Loads the on-device pose tracker for Hands-free, with real download progress.
 *
 * The pack (MediaPipe's WebAssembly runtime + the pose model) is served from this app's own
 * address (public/pose), downloaded once with a progress bar, and kept in the browser's Cache
 * Storage, so after the first time it starts instantly and works offline.
 * The tracker is created once and reused for every set.
 */

const CACHE = 'pose-assets'; // kept by "Relaunch" (see App.tsx)
const BASE = '/pose/';
const MODEL = 'pose_landmarker_full.task';

export interface PackProgress {
  stage: 'checking' | 'downloading' | 'starting';
  loaded: number; // bytes
  total: number; // bytes (estimate until the server says)
}

// rough sizes so the bar is honest before the first response headers arrive
const SIZE: Record<string, number> = {
  'wasm/vision_wasm_internal.wasm': 13_519_922,
  'wasm/vision_wasm_nosimd_internal.wasm': 12_627_509,
  [MODEL]: 9_398_198,
};

let tracker: Promise<any> | null = null;

async function simd(): Promise<boolean> {
  try {
    const { FilesetResolver } = await import('@mediapipe/tasks-vision');
    return await FilesetResolver.isSimdSupported();
  } catch {
    return false;
  }
}

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(CACHE);
  } catch {
    return null; // private mode etc.: still works, just downloads again next time
  }
}

/** Fetch one file into memory with progress, from cache when we have it. */
async function grab(path: string, cache: Cache | null, onBytes: (n: number, total: number) => void): Promise<Uint8Array> {
  const url = BASE + path;
  const hit = cache ? await cache.match(url) : undefined;
  if (hit) {
    const buf = new Uint8Array(await hit.arrayBuffer());
    onBytes(buf.byteLength, buf.byteLength);
    return buf;
  }
  const ctl = new AbortController();
  let stall = setTimeout(() => ctl.abort(), 30000);
  const fail = (why: string) => Object.assign(new Error(why), { name: 'PackDownload' });
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-cache', signal: ctl.signal });
  } catch {
    clearTimeout(stall);
    throw fail('download failed');
  }
  if (!res.ok || !res.body) {
    clearTimeout(stall);
    throw fail(`download failed (${res.status})`);
  }
  const total = Number(res.headers.get('content-length')) || SIZE[path] || 0;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch {
      clearTimeout(stall);
      throw fail('download stalled');
    }
    const { done, value } = chunk;
    if (done) break;
    // no bytes for 30 s = the connection died; give up instead of hanging forever
    clearTimeout(stall);
    stall = setTimeout(() => ctl.abort(), 30000);
    parts.push(value);
    n += value.byteLength;
    onBytes(n, Math.max(total, n));
  }
  clearTimeout(stall);
  const buf = new Uint8Array(n);
  let o = 0;
  for (const p of parts) (buf.set(p, o), (o += p.byteLength));
  try {
    await cache?.put(url, new Response(buf, { headers: { 'content-type': path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } }));
  } catch {}
  return buf;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, bad) => {
    const t = setTimeout(() => bad(new Error('timeout')), ms);
    p.then((v) => (clearTimeout(t), ok(v)), (e) => (clearTimeout(t), bad(e)));
  });
}

/** True when the pack is already on this phone (no download needed). */
export async function packCached(): Promise<boolean> {
  const c = await openCache();
  if (!c) return false;
  const wasm = (await simd()) ? 'wasm/vision_wasm_internal.wasm' : 'wasm/vision_wasm_nosimd_internal.wasm';
  return !!(await c.match(BASE + MODEL)) && !!(await c.match(BASE + wasm));
}

export function loadTracker(onProgress: (p: PackProgress) => void): Promise<any> {
  if (tracker) return tracker;
  tracker = (async () => {
    onProgress({ stage: 'checking', loaded: 0, total: 0 });
    const useSimd = await simd();
    const name = useSimd ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal';
    const files = [`wasm/${name}.wasm`, MODEL];
    const cache = await openCache();
    const got: Record<string, [number, number]> = {};
    for (const f of files) got[f] = [0, SIZE[f] ?? 0];
    const report = () => {
      const loaded = Object.values(got).reduce((a, [n]) => a + n, 0);
      const total = Object.values(got).reduce((a, [, t]) => a + t, 0);
      onProgress({ stage: 'downloading', loaded, total });
    };
    const [wasm, model] = await Promise.all(files.map((f) => grab(f, cache, (n, t) => ((got[f] = [n, t]), report()))));
    onProgress({ stage: 'starting', loaded: 1, total: 1 });

    const { PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const wasmUrl = URL.createObjectURL(new Blob([wasm as BlobPart], { type: 'application/wasm' }));
    const fileset = { wasmLoaderPath: `${BASE}wasm/${name}.js`, wasmBinaryPath: wasmUrl };
    const make = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    // the GPU path is faster, but hangs or fails on some phones: fall back to the CPU
    try {
      return await withTimeout(make('GPU'), 12000);
    } catch {
      return await withTimeout(make('CPU'), 30000);
    }
  })();
  tracker.catch(() => (tracker = null)); // let a later attempt retry
  return tracker;
}
