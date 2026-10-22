/** Draws a posture diagram from src/lib/poses.ts. Moving exercises animate between their two positions. */
import { useEffect, useRef, useState } from 'react';
import { POSES, type Joint, type P2, type Part, type Pose } from '../lib/poses';

const INK = 'rgb(var(--ink))';
const ACCENT = 'rgb(var(--accent))';
const FLOOR = 'rgb(var(--rule-strong))';
const PROP = 'rgb(var(--muted))';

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

export function Figure({ id, animate = false, className, size = 220, at, decorative = false }: { id: string; animate?: boolean; className?: string; size?: number; /** fixed position 0–1 (previews) */ at?: number; /** a thumbnail next to the name: hidden from screen readers */ decorative?: boolean }) {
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
        {line([el, wr], hi.has(`forearm${s}` as Part) ? ACCENT : c(arm), 5.5)}
      </g>
    );
  };

  const head = J.head!;
  const neck = J.neck!;
  const hip = J.hip!;
  // the spine: straight, or bowed (cat-cow, push-up plus)
  const bow = (pose.bow ?? 0) + ((pose.altBow ?? pose.bow ?? 0) - (pose.bow ?? 0)) * t;
  const torso = () => {
    const col = hi.has('torso') ? ACCENT : INK;
    if (!bow) return line([neck, hip], col, 7);
    const dx = hip[0] - neck[0];
    const dy = hip[1] - neck[1];
    const len = Math.hypot(dx, dy) || 1;
    let n: P2 = [-dy / len, dx / len];
    if (n[1] > 0) n = [-n[0], -n[1]]; // + means up
    const c: P2 = [(neck[0] + hip[0]) / 2 + n[0] * bow * 2, (neck[1] + hip[1]) / 2 + n[1] * bow * 2];
    return <path d={`M${neck.join(',')} Q${c.join(',')} ${hip.join(',')}`} fill="none" stroke={col} strokeWidth={7} strokeLinecap="round" />;
  };
  const load = (at: Joint, kind: 'db' | 'plate', k: number) => {
    const p = J[at];
    if (!p) return null;
    return kind === 'plate' ? (
      <circle key={'l' + k} cx={p[0]} cy={p[1]} r={5} fill="none" stroke={PROP} strokeWidth={2.5} />
    ) : (
      <g key={'l' + k}>
        <line x1={p[0] - 4.5} y1={p[1]} x2={p[0] + 4.5} y2={p[1]} stroke={PROP} strokeWidth={2} strokeLinecap="round" />
        <rect x={p[0] - 6.5} y={p[1] - 3} width={3.2} height={6} rx={1} fill={PROP} />
        <rect x={p[0] + 3.3} y={p[1] - 3} width={3.2} height={6} rx={1} fill={PROP} />
      </g>
    );
  };
  const turn = pose.turn ? `rotate(${pose.turn.join(' ')})` : undefined;
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Posture diagram' })}>
      <line x1={6} y1={95} x2={114} y2={95} stroke={FLOOR} strokeWidth={2} strokeLinecap="round" />
      {pose.wall !== undefined && <line x1={pose.wall} y1={6} x2={pose.wall} y2={95} stroke={FLOOR} strokeWidth={3} strokeLinecap="round" />}
      {pose.bench && (
        <g stroke={FLOOR} strokeLinecap="round">
          <line x1={pose.bench[0]} y1={pose.bench[2]} x2={pose.bench[1]} y2={pose.bench[2]} strokeWidth={4} />
          <line x1={pose.bench[0] + 4} y1={pose.bench[2]} x2={pose.bench[0] + 4} y2={95} strokeWidth={2.5} />
          <line x1={pose.bench[1] - 4} y1={pose.bench[2]} x2={pose.bench[1] - 4} y2={95} strokeWidth={2.5} />
        </g>
      )}
      {pose.step && <rect x={pose.step[0]} y={pose.step[2]} width={pose.step[1] - pose.step[0]} height={95 - pose.step[2]} rx={1.5} fill="none" stroke={FLOOR} strokeWidth={2.5} />}
      {pose.bar && <line x1={pose.bar[0][0]} y1={pose.bar[0][1]} x2={pose.bar[1][0]} y2={pose.bar[1][1]} stroke={PROP} strokeWidth={3} strokeLinecap="round" />}
      {pose.cable && J[pose.cable.to] && (
        <g>
          <line x1={pose.cable.from[0]} y1={pose.cable.from[1]} x2={J[pose.cable.to]![0]} y2={J[pose.cable.to]![1]} stroke={PROP} strokeWidth={1.4} strokeDasharray="3 2" />
          <circle cx={pose.cable.from[0]} cy={pose.cable.from[1]} r={3} fill={PROP} />
        </g>
      )}
      <g transform={turn}>
      {side ? limb('L') : null}
      {/* torso */}
      {torso()}
      {!side && line([J.sL, J.sR], hi.has('torso') ? ACCENT : INK, 6)}
      {!side && line([J.hL, J.hR], INK, 6)}
      {/* neck and head */}
      {line([neck, lerp(neck, head, 0.45)], hi.has('neck') ? ACCENT : INK, 5)}
      <circle cx={head[0]} cy={head[1]} r={6.5} fill={INK} />
      {!side && limb('L')}
      {limb('R')}
      {hi.has('pelvis') && <circle cx={hip[0]} cy={hip[1]} r={5} fill={ACCENT} opacity={0.9} />}
      {pose.load?.map((l, k) => load(l.at, l.kind, k))}
      </g>
    </svg>
  );
}
