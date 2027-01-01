import { useId, type ReactNode } from 'react';

/** The ANVIL mark: an anvil whose body is an A, with a dumbbell flying off like a spark. 100-unit box, the mark 92 wide and centred. */
export const LOGO_D = 'M4.0 45.68L78.76 45.68L78.76 56.12L27.47 56.12C14.43 56.12 7.48 52.64 4.0 45.68ZM38.77 61.33L59.63 61.33L73.54 85.67L56.16 85.67L49.2 73.5L42.25 85.67L24.86 85.67ZM71.7 31.48L75.99 27.19L83.14 34.34L78.85 38.63ZM84.56 18.62L88.85 14.33L96.0 21.48L91.71 25.77ZM78.49 29.7L87.07 21.12L89.21 23.26L80.63 31.84Z';

/** ANVIL glyph. currentColor only, so it follows the theme. */
export function AnvilGlyph({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <path fill="currentColor" d={LOGO_D} />
    </svg>
  );
}

/**
 * Square ring — ANVIL's signature. A rounded square whose stroke drains clockwise from the top
 * centre. `frac` 1 = full, 0 = empty. Pure SVG, colour from tokens.
 */
export function SquareRing({ frac, size = 132, stroke = 10, radius, track = 'rgb(var(--rule))', className = 'text-heat', children }: { frac: number; size?: number; stroke?: number; radius?: number; track?: string; className?: string; children?: ReactNode }) {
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
  const gid = `fxr${useId().replace(/:/g, '')}`; // the effect's colours along the ring
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden style={{ overflow: 'visible' }}>
        <path d={d} fill="none" stroke={track} strokeWidth={stroke} />
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="fx-stop-2" />
            <stop offset="1" className="fx-stop-1" />
          </linearGradient>
        </defs>
        {f > 0 && (
          <path
            d={d}
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray={`${f * 1000} 1000`}
            className={`${className} fx-ring ring-in`}
            style={{ transition: 'stroke-dasharray 250ms linear' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
