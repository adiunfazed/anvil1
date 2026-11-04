/**
 * ANVIL's sleep clock: a 24-hour ring (midnight at the top, noon at the bottom) with one handle.
 * Drag the handle, tap the ring, or use the arrow keys; it moves in 15-minute steps. When `from`
 * is given (bedtime, while choosing the wake time) the night is drawn as an arc between them.
 */
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Moon, Sun } from 'lucide-react';
import { fmtClock } from '../lib/daily';

const SIZE = 320;
const C = SIZE / 2;
const R = 112; // ring centre line
const W = 30; // ring width
const STEP = 15;

const angleOf = (min: number) => (min / 1440) * Math.PI * 2 - Math.PI / 2; // 0 min = top
const pt = (min: number, r = R): [number, number] => [C + r * Math.cos(angleOf(min)), C + r * Math.sin(angleOf(min))];
const snap = (min: number) => (((Math.round(min / STEP) * STEP) % 1440) + 1440) % 1440;

export function SleepClock({ value, onChange, onRelease, from, kind, label }: { value: number; onChange: (min: number) => void; onRelease?: () => void; from?: number; kind: 'bed' | 'wake'; label: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const fromPointer = (e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    const x = e.clientX - b.left - b.width / 2;
    const y = e.clientY - b.top - b.height / 2;
    let a = Math.atan2(y, x) + Math.PI / 2; // 0 at top, clockwise
    if (a < 0) a += Math.PI * 2;
    const next = snap((a / (Math.PI * 2)) * 1440);
    if (next !== value) {
      onChange(next);
      try {
        navigator.vibrate?.(4);
      } catch {}
    }
  };
  const down = (e: PointerEvent) => {
    // only presses on or near the ring move the time; the middle and the corners do nothing
    const b = svg.current!.getBoundingClientRect();
    const k = b.width / SIZE;
    const d = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) / k;
    if (d < R - W || d > R + W) return;
    dragging.current = true;
    svg.current!.setPointerCapture?.(e.pointerId);
    fromPointer(e);
  };
  const move = (e: PointerEvent) => dragging.current && fromPointer(e);
  const up = () => {
    if (!dragging.current) return;
    dragging.current = false;
    onRelease?.();
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? STEP : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -STEP : e.key === 'PageUp' ? 60 : e.key === 'PageDown' ? -60 : 0;
    if (d) {
      e.preventDefault();
      onChange(snap(value + d));
    } else if (e.key === 'Enter') onRelease?.();
  };

  // the night so far, from bedtime to this handle (clockwise)
  const arc = (() => {
    if (from === undefined) return null;
    const span = (((value - from) % 1440) + 1440) % 1440;
    if (!span) return null;
    const [x0, y0] = pt(from);
    const [x1, y1] = pt(value);
    return `M ${x0} ${y0} A ${R} ${R} 0 ${span > 720 ? 1 : 0} 1 ${x1} ${y1}`;
  })();
  const [hx, hy] = pt(value);
  const Icon = kind === 'bed' ? Moon : Sun;

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="w-full max-w-[300px] mx-auto block select-none outline-none rounded-full focus-visible:ring-2 focus-visible:ring-ink/40"
      style={{ touchAction: 'none' }}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1425}
      aria-valuenow={value}
      aria-valuetext={fmtClock(value)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onKeyDown={key}
    >
      <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(var(--surface-sunk))" strokeWidth={W} />
      {/* hour ticks; the four quarters are labelled */}
      {Array.from({ length: 24 }, (_, h) => {
        const [x0, y0] = pt(h * 60, R - W / 2 - 8);
        const [x1, y1] = pt(h * 60, R - W / 2 - (h % 6 ? 12 : 16));
        return <line key={h} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgb(var(--ink-dim))" strokeWidth={h % 6 ? 1 : 1.6} strokeLinecap="round" opacity={h % 6 ? 0.5 : 0.9} />;
      })}
      {[
        [0, '12 am'],
        [360, '6 am'],
        [720, '12 pm'],
        [1080, '6 pm'],
      ].map(([m, t]) => {
        const [x, y] = pt(m as number, R + W / 2 + 14);
        return (
          <text key={t} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill="rgb(var(--ink-muted))">
            {t}
          </text>
        );
      })}
      {arc && <path d={arc} fill="none" stroke="rgb(var(--sleep))" strokeWidth={W - 6} strokeLinecap="round" opacity={0.9} />}
      {from !== undefined && (
        <g transform={`translate(${pt(from)[0] - 9} ${pt(from)[1] - 9})`} opacity={0.95}>
          <circle cx={9} cy={9} r={12} fill="rgb(var(--surface))" />
          <Moon x={2} y={2} width={14} height={14} color="rgb(var(--sleep))" strokeWidth={2.4} />
        </g>
      )}
      <circle cx={hx} cy={hy} r={W / 2 + 2} fill="rgb(var(--ink))" />
      <Icon x={hx - 9} y={hy - 9} width={18} height={18} color="rgb(var(--ground))" strokeWidth={2.4} />
    </svg>
  );
}
