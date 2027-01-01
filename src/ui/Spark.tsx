/** A small 7-day trend for a card's empty corner: a line (food) or bars (water). Today is the last point. */
export function Spark({ values, kind, tone, label }: { values: number[]; kind: 'line' | 'bars'; tone: string; label: string }) {
  const W = 92;
  const H = 32;
  const max = Math.max(...values, 1);
  if (kind === 'bars') {
    const bw = 9;
    const gap = (W - bw * values.length) / (values.length - 1);
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="shrink-0">
        {values.map((v, i) => {
          const h = v > 0 ? Math.max(3, (v / max) * H) : 3;
          return <rect key={i} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={2.5} fill={v > 0 ? `rgb(var(--${tone}))` : 'rgb(var(--rule))'} opacity={i === values.length - 1 || v === 0 ? 1 : 0.55} />;
        })}
      </svg>
    );
  }
  // line through logged days only (an unlogged day isn't a zero-calorie day)
  const pts = values.map((v, i) => ({ v, x: 3 + (i * (W - 6)) / (values.length - 1), y: 4 + (1 - v / max) * (H - 8) })).filter((p) => p.v > 0);
  const last = pts[pts.length - 1];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="shrink-0 overflow-visible">
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={`rgb(var(--${tone}))`} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      {last && <circle cx={last.x} cy={last.y} r={3.2} fill={`rgb(var(--${tone}))`} />}
    </svg>
  );
}
