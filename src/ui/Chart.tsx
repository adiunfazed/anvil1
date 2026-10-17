import { useMemo, useRef, useState } from 'react';
import { cx } from './kit';

export interface Pt {
  x: number; // timestamp
  y: number;
  label: string; // shown when selected
  gold?: boolean; // a record point
}

function niceTicks(lo: number, hi: number, n = 4): number[] {
  if (hi === lo) {
    const pad = Math.max(1, Math.abs(hi) * 0.1);
    lo -= pad;
    hi += pad;
  }
  const span = hi - lo;
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.5; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** Single-series line chart. Every point is a real logged value; nothing is smoothed or interpolated. */
export function LineChart({ points, height = 180, fmt = (v: number) => String(Math.round(v)), empty = 'Not enough data yet' }: { points: Pt[]; height?: number; fmt?: (v: number) => string; empty?: string }) {
  const W = 358;
  const H = height;
  const padL = 40, padR = 12, padT = 12, padB = 24;
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const data = useMemo(() => [...points].sort((a, b) => a.x - b.x), [points]);
  if (data.length === 0) return <div className="h-[120px] flex items-center justify-center text-[14px] text-dim">{empty}</div>;
  const ys = data.map((p) => p.y);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const yLo = ticks[0], yHi = ticks[ticks.length - 1];
  const xLo = data[0].x, xHi = data[data.length - 1].x;
  const sx = (x: number) => (xHi === xLo ? padL + (W - padL - padR) / 2 : padL + ((x - xLo) / (xHi - xLo)) * (W - padL - padR));
  const sy = (y: number) => padT + (1 - (y - yLo) / (yHi - yLo || 1)) * (H - padT - padB);
  const path = data.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < data.length; i++) if (Math.abs(sx(data[i].x) - x) < Math.abs(sx(data[best].x) - x)) best = i;
    setSel(best);
  };
  const s = sel !== null ? data[sel] : data[data.length - 1];
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1 min-h-[22px]">
        <span className="display text-[16px] text-ink num">{s.label}</span>
        <span className="text-[13px] font-medium text-dim num">{date(s.x)}</span>
      </div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => e.buttons && pick(e.clientX)} role="img" aria-label={`Chart of ${data.length} sessions`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={sy(t)} y2={sy(t)} stroke="rgb(var(--rule))" strokeWidth={1} />
            <text x={padL - 8} y={sy(t) + 4} textAnchor="end" className="fill-dim num" fontSize={11}>
              {fmt(t)}
            </text>
          </g>
        ))}
        <text x={padL} y={H - 6} className="fill-dim" fontSize={11}>
          {date(xLo)}
        </text>
        {xHi !== xLo && (
          <text x={W - padR} y={H - 6} textAnchor="end" className="fill-dim" fontSize={11}>
            {date(xHi)}
          </text>
        )}
        {data.length > 1 && <path d={path} fill="none" stroke="rgb(var(--accent))" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />}
        {data.map((p, i) => (
          <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={(sel ?? data.length - 1) === i ? 5.5 : p.gold ? 4 : 3} className={cx(p.gold ? 'fill-gold' : 'fill-accent')} stroke="rgb(var(--surface))" strokeWidth={(sel ?? data.length - 1) === i ? 2.5 : 1.5} />
        ))}
        {sel !== null && <line x1={sx(s.x)} x2={sx(s.x)} y1={padT} y2={H - padB} stroke="rgb(var(--rule-strong))" strokeDasharray="3 3" />}
      </svg>
    </div>
  );
}

/** Horizontal bars against a target line. Hitting the target turns the bar orange. */
export function TargetBars({ rows, target }: { rows: { label: string; value: number }[]; target: number }) {
  const max = Math.max(target * 1.25, ...rows.map((r) => r.value), 1);
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => {
        const hit = r.value >= target;
        return (
          <div key={r.label} className="grid grid-cols-[78px_1fr_44px] items-center gap-3">
            <span className="text-[14px] font-semibold text-ink truncate">{r.label}</span>
            <div className="relative h-3.5 rounded-full bg-sunk">
              <div className={cx('absolute inset-y-0 left-0 rounded-full', hit ? 'bg-accent' : 'bg-rule-strong')} style={{ width: `${(Math.min(r.value, max) / max) * 100}%`, minWidth: r.value ? 14 : 0 }} />
              <div className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-ink/50" style={{ left: `${(target / max) * 100}%` }} aria-hidden />
            </div>
            <span className={cx('display text-[15px] num text-right', hit ? 'text-accent-ink' : r.value ? 'text-ink' : 'text-dim')}>{r.value}</span>
          </div>
        );
      })}
    </div>
  );
}
