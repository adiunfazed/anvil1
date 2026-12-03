/**
 * Runs: the maths, kept pure so it can be tested. A route is a list of points
 * [latitude, longitude, moving milliseconds at that point]; the phone's GPS service only keeps
 * points that are a real move (see RunService.java), so the distance between them is the run.
 */
export type RunPoint = [number, number, number];

export interface Run {
  id: string;
  startAt: number;
  endAt: number;
  /** moving time (pauses left out) */
  activeMs: number;
  /** metres */
  distance: number;
  kcal: number;
  /** moving ms for each full kilometre, in order */
  splits: number[];
  /** the route, thinned to at most ROUTE_MAX points for drawing */
  route: [number, number][];
}

export const ROUTE_MAX = 400;
const R = 6371008.8; // mean Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: [number, number] | RunPoint, b: [number, number] | RunPoint): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Time for each full kilometre, found where the route crosses each 1 km mark (between two points, by proportion). */
export function splits(points: RunPoint[]): number[] {
  const out: number[] = [];
  let dist = 0;
  let next = 1000;
  let lastMark = points.length ? points[0][2] : 0;
  for (let i = 1; i < points.length; i++) {
    const d = haversine(points[i - 1], points[i]);
    if (d <= 0) continue;
    while (dist + d >= next) {
      const f = (next - dist) / d;
      const t = points[i - 1][2] + (points[i][2] - points[i - 1][2]) * f;
      out.push(Math.max(0, Math.round(t - lastMark)));
      lastMark = t;
      next += 1000;
    }
    dist += d;
  }
  return out;
}

/** Seconds per kilometre, or null before there's enough distance to mean anything. */
export function paceSec(ms: number, metres: number): number | null {
  if (metres < 50 || ms <= 0) return null;
  return ms / 1000 / (metres / 1000);
}

/** 5'26" */
export function fmtPace(sec: number | null): string {
  if (sec == null || !Number.isFinite(sec) || sec > 59 * 60 + 59) return `–'––"`;
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}"`;
}

/** 18:36, or 1:02:09 */
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 3.42 (always two decimals) */
export const fmtKm = (metres: number) => (Math.floor(metres / 10) / 100).toFixed(2);

/**
 * Energy for running is close to 1 kcal per kg per km whatever the speed; brisk walking is
 * about three quarters of that. Your weight, or 70 kg if it isn't set.
 */
export function runKcal(metres: number, ms: number, weightKg: number | null): number {
  const kg = weightKg && weightKg > 25 && weightKg < 300 ? weightKg : 70;
  const pace = paceSec(ms, metres);
  const perKm = pace != null && pace > 8.5 * 60 ? 0.75 : 1;
  return Math.round((kg * perKm * metres) / 1000);
}

/** Douglas–Peucker on a flat projection, then an even cut if it's still too long. */
export function thin(points: [number, number][], max = ROUTE_MAX): [number, number][] {
  if (points.length <= max) return points.map((p) => [p[0], p[1]]);
  const lat0 = rad(points[0][0]);
  const xy = points.map((p) => [rad(p[1]) * Math.cos(lat0) * R, rad(p[0]) * R]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const tol = 2; // metres
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bestD = tol;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * xy[i][0] - (bx - ax) * xy[i][1] + bx * ay - by * ax) / len;
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  let out = points.filter((_, i) => keep[i]).map((p) => [p[0], p[1]] as [number, number]);
  if (out.length > max) {
    const step = (out.length - 1) / (max - 1);
    out = Array.from({ length: max }, (_, i) => out[Math.round(i * step)]);
  }
  return out;
}

/** The route fitted into a w × h box (north up, true proportions), as screen points. */
export function project(route: [number, number][], w: number, h: number, pad: number): [number, number][] {
  if (!route.length) return [];
  const lat0 = rad(route.reduce((s, p) => s + p[0], 0) / route.length);
  const xy = route.map((p) => [p[1] * Math.cos(lat0), -p[0]]);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const span = Math.max(spanX, spanY, 1e-6);
  const k = Math.min((w - pad * 2) / Math.max(spanX, span * 0.02), (h - pad * 2) / Math.max(spanY, span * 0.02));
  const ox = (w - spanX * k) / 2;
  const oy = (h - spanY * k) / 2;
  return xy.map(([x, y]) => [ox + (x - minX) * k, oy + (y - minY) * k]);
}

/** A finished run from what the phone recorded. */
export function makeRun(id: string, raw: { startAt: number; endAt: number; activeMs: number; distance: number; points: RunPoint[] }, weightKg: number | null): Run {
  const points = raw.points.filter((p) => Array.isArray(p) && p.length >= 3 && p.every(Number.isFinite));
  return {
    id,
    startAt: raw.startAt,
    endAt: raw.endAt,
    activeMs: Math.max(0, Math.round(raw.activeMs)),
    distance: Math.max(0, Math.round(raw.distance)),
    kcal: runKcal(raw.distance, raw.activeMs, weightKg),
    splits: splits(points),
    route: thin(points.map((p) => [p[0], p[1]])),
  };
}

/** "Morning run", "Evening run"… from when it started. */
export function runName(startAt: number): string {
  const h = new Date(startAt).getHours();
  return h < 5 ? 'Night run' : h < 12 ? 'Morning run' : h < 17 ? 'Afternoon run' : h < 21 ? 'Evening run' : 'Night run';
}
