/** Draws a posture diagram from src/lib/poses.ts. Moving exercises animate between their two positions. */
import { useEffect, useRef, useState } from 'react';
import { POSES, type Joint, type P2, type Part, type Pose } from '../lib/poses';

const INK = 'rgb(var(--ink))';
const ACCENT = 'rgb(var(--accent))';
const FLOOR = 'rgb(var(--rule-strong))';

function lerp(a: P2, b: P2, t: number): P2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function jointsAt(p: Pose, t: number): Partial<Record<Joint, P2>> {
  if (!p.alt || t === 0) return p.j;
  const out: Partial<Record<Joint, P2>> = { ...p.j };
  for (const k of Object.keys(p.alt) as Joint[]) {
    const a = p.j[k];
    const b = p.alt[k]!;
    out[k] = a ? lerp(a, b, t) : b;
  }
  return out;
}

/** 0 → 1 → 0 smoothly, one cycle per `period` ms. */
function useCycle(on: boolean, period = 1600): number {
  const [t, setT] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!on || reduce) {
      setT(0);
      return;
    }
    const start = performance.now();
    const loop = (now: number) => {
      setT((1 - Math.cos(((now - start) / period) * 2 * Math.PI)) / 2);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [on, period]);
  return t;
}

export function Figure({ id, animate = false, className, size = 220, at }: { id: string; animate?: boolean; className?: string; size?: number; /** fixed position 0–1 (previews) */ at?: number }) {
  const pose = POSES[id];
  const cycle = useCycle(animate && at === undefined && !!pose?.alt);
  const t = at ?? cycle;
  if (!pose) return null;
  const J = jointsAt(pose, t);
  const side = pose.view === 'side';
  const hi = new Set<Part>(pose.hi);
  const g = (k: Joint, fallback?: Joint): P2 | undefined => J[k] ?? (fallback ? J[fallback] : undefined);
  const line = (pts: (P2 | undefined)[], color: string, w: number, opacity = 1, key?: string) => {
    const ok = pts.filter(Boolean) as P2[];
    if (ok.length < 2) return null;
    return <polyline key={key} points={ok.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />;
  };

  const limb = (s: 'L' | 'R') => {
    const far = side && s === 'L';
    const op = far ? 0.32 : 1;
    const sh = g(`s${s}` as Joint, 'neck');
    const el = g(`e${s}` as Joint, side ? (`e${s === 'L' ? 'R' : 'L'}` as Joint) : undefined);
    const wr = g(`w${s}` as Joint, side ? (`w${s === 'L' ? 'R' : 'L'}` as Joint) : undefined);
    const hp = side ? g('hip') : g(`h${s}` as Joint, 'hip');
    const kn = g(`k${s}` as Joint, side ? (`k${s === 'L' ? 'R' : 'L'}` as Joint) : undefined);
    const ft = g(`f${s}` as Joint, side ? (`f${s === 'L' ? 'R' : 'L'}` as Joint) : undefined);
    const to = g(`t${s}` as Joint);
    const c = (p: Part) => (hi.has(p) ? ACCENT : INK);
    const arm = `arm${s}` as Part;
    const upper = `upperArm${s}` as Part;
    const leg = `leg${s}` as Part;
    const thigh = `thigh${s}` as Part;
    const shin = `shin${s}` as Part;
    return (
      <g key={s} opacity={op}>
        {line([hp, kn], hi.has(leg) || hi.has(thigh) ? ACCENT : INK, 6)}
        {line([kn, ft, to], hi.has(leg) || hi.has(shin) ? ACCENT : INK, 6)}
        {line([sh, el], hi.has(arm) || hi.has(upper) ? ACCENT : c(arm), 5.5)}
        {line([el, wr], c(arm), 5.5)}
      </g>
    );
  };

  const head = J.head!;
  const neck = J.neck!;
  const hip = J.hip!;
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} role="img" aria-label="Posture diagram">
      <line x1={6} y1={95} x2={114} y2={95} stroke={FLOOR} strokeWidth={2} strokeLinecap="round" />
      {pose.wall !== undefined && <line x1={pose.wall} y1={6} x2={pose.wall} y2={95} stroke={FLOOR} strokeWidth={3} strokeLinecap="round" />}
      {side ? limb('L') : null}
      {/* torso */}
      {line([neck, hip], hi.has('torso') ? ACCENT : INK, 7)}
      {!side && line([J.sL, J.sR], hi.has('torso') ? ACCENT : INK, 6)}
      {!side && line([J.hL, J.hR], INK, 6)}
      {/* neck and head */}
      {line([neck, lerp(neck, head, 0.45)], hi.has('neck') ? ACCENT : INK, 5)}
      <circle cx={head[0]} cy={head[1]} r={6.5} fill={INK} />
      {!side && limb('L')}
      {limb('R')}
      {hi.has('pelvis') && <circle cx={hip[0]} cy={hip[1]} r={5} fill={ACCENT} opacity={0.9} />}
    </svg>
  );
}
