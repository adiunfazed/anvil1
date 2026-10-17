import type { ReactNode } from 'react';

/** ANVIL glyph: an anvil silhouette. currentColor only, so it follows the theme. */
export function AnvilGlyph({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M3 9.5h18.5c0 2.6 2.4 4.2 7.5 4.5v1.5h-8.2c-1.6 0-2.8 1.2-2.8 2.8v2.2h3.5V24H10.5v-3.5H14v-2.2c0-1.6-1.2-2.8-2.8-2.8H9.5C6 15.5 3.4 13.3 3 9.5z"
      />
    </svg>
  );
}

/** Spotr's mark: two steady eyes over a bar — a spotter watching the lift. */
export function SpotrMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="9" y="10" width="4" height="6.5" rx="2" fill="currentColor" />
      <rect x="19" y="10" width="4" height="6.5" rx="2" fill="currentColor" />
      <rect x="8" y="21" width="16" height="2.6" rx="1.3" fill="currentColor" />
      <rect x="5.5" y="19.6" width="2.2" height="5.4" rx="1" fill="currentColor" />
      <rect x="24.3" y="19.6" width="2.2" height="5.4" rx="1" fill="currentColor" />
    </svg>
  );
}

/**
 * Square ring — ANVIL's signature. A rounded square whose stroke drains clockwise from the top
 * centre. `frac` 1 = full, 0 = empty. Pure SVG, colour from tokens.
 */
export function SquareRing({ frac, size = 132, stroke = 10, radius, track = 'rgb(var(--rule))', className = 'text-accent', children }: { frac: number; size?: number; stroke?: number; radius?: number; track?: string; className?: string; children?: ReactNode }) {
  const f = Math.max(0, Math.min(1, frac));
  const h = stroke / 2;
  const s = size - stroke; // inner square side along the stroke centre
  const r = Math.min(radius ?? size * 0.24, s / 2);
  const x0 = h, y0 = h, x1 = h + s, y1 = h + s, cx = size / 2;
  // start at top-centre, go clockwise
  const d = [
    `M ${cx} ${y0}`,
    `H ${x1 - r}`,
    `A ${r} ${r} 0 0 1 ${x1} ${y0 + r}`,
    `V ${y1 - r}`,
    `A ${r} ${r} 0 0 1 ${x1 - r} ${y1}`,
    `H ${x0 + r}`,
    `A ${r} ${r} 0 0 1 ${x0} ${y1 - r}`,
    `V ${y0 + r}`,
    `A ${r} ${r} 0 0 1 ${x0 + r} ${y0}`,
    `Z`,
  ].join(' ');
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <path d={d} fill="none" stroke={track} strokeWidth={stroke} />
        {f > 0 && (
          <path
            d={d}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray={`${f * 1000} 1000`}
            className={className}
            style={{ transition: 'stroke-dasharray 250ms linear' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
