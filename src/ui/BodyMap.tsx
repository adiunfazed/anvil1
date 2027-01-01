/**
 * Front and back figures whose muscle groups light up by how much they were trained this week.
 * Drawn as simple rounded shapes (one side, mirrored), in the theme's heat colour.
 */
import type { Section } from '../lib/types';
import { heatLevel } from '../lib/muscleMap';

type Part = { g: Section | null; el: 'e' | 'p' | 'r'; a: number[] | string };
// left half only (x < 50); the right half is its mirror image
const FRONT: Part[] = [
  { g: 'Shoulders', el: 'e', a: [29.5, 41, 7, 7] },
  { g: 'Chest', el: 'p', a: 'M49 34.5 C41.5 33.5 36.5 36.5 36 44 C36 51 41 54.5 49 54 Z' },
  { g: 'Biceps', el: 'e', a: [27, 58, 5.2, 10] },
  { g: 'Forearms', el: 'e', a: [23.5, 81, 4.4, 11.5] },
  { g: null, el: 'e', a: [21.5, 97, 3.6, 4.2] },
  { g: 'Core', el: 'p', a: 'M49 57 L42.5 57 C41 66 41 80 42.5 91 L49 92 Z' },
  { g: null, el: 'p', a: 'M49 94 L41 93 C39 97 38.5 100 38.5 103 L49 103 Z' },
  { g: 'Legs', el: 'p', a: 'M48.5 106 L38.5 106 C35.5 121 36 140 40 155 L47.5 155 C48.8 139 49 122 48.5 106 Z' },
  { g: null, el: 'e', a: [43.5, 160, 4.2, 3.4] },
  { g: 'Calves', el: 'e', a: [43, 181, 4.4, 14] },
  { g: null, el: 'e', a: [42.5, 200, 4.6, 2.6] },
];
const BACK: Part[] = [
  { g: 'Back', el: 'p', a: 'M49 27 L40.5 35.5 L49 51 Z' },
  { g: 'Shoulders', el: 'e', a: [29.5, 41, 7, 7] },
  { g: 'Lats', el: 'p', a: 'M48 53 L40.5 40 C37 45 36 51 36.5 59 C38.5 69 42.5 76 48 81 Z' },
  { g: 'Triceps', el: 'e', a: [27, 58, 5.2, 10] },
  { g: 'Forearms', el: 'e', a: [23.5, 81, 4.4, 11.5] },
  { g: null, el: 'e', a: [21.5, 97, 3.6, 4.2] },
  { g: 'Back', el: 'r', a: [43, 83, 6, 10, 3] },
  { g: 'Glutes', el: 'e', a: [43.6, 101, 6.6, 7.6] },
  { g: 'Legs', el: 'p', a: 'M48.5 111 L38 111 C36 124 36.5 141 40 155 L47.5 155 C48.8 140 49 125 48.5 111 Z' },
  { g: null, el: 'e', a: [43.5, 160, 4.2, 3.4] },
  { g: 'Calves', el: 'e', a: [43, 179, 5.4, 13.5] },
  { g: null, el: 'e', a: [42.5, 200, 4.6, 2.6] },
];
const FILL = ['rgb(var(--rule))', 'rgb(var(--heat) / 0.35)', 'rgb(var(--heat) / 0.65)', 'rgb(var(--heat))'];
const NEUTRAL = 'rgb(var(--rule) / 0.55)';

function Shape({ p, fill }: { p: Part; fill: string }) {
  if (p.el === 'e') {
    const [cx, cy, rx, ry] = p.a as number[];
    return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} />;
  }
  if (p.el === 'r') {
    const [x, y, w, h, r] = p.a as number[];
    return <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />;
  }
  return <path d={p.a as string} fill={fill} />;
}

function Figure({ parts, sets, target, label }: { parts: Part[]; sets: Map<Section, number>; target: number; label: string }) {
  const half = parts.map((p, i) => <Shape key={i} p={p} fill={p.g ? FILL[heatLevel(sets.get(p.g) ?? 0, target)] : NEUTRAL} />);
  return (
    <figure className="flex-1 flex flex-col items-center">
      <svg viewBox="14 0 72 206" className="w-full max-w-[150px]" role="img" aria-label={label}>
        <ellipse cx={50} cy={14} rx={8.5} ry={10.5} fill={NEUTRAL} />
        <rect x={45.5} y={23} width={9} height={8} rx={3} fill={NEUTRAL} />
        <g>{half}</g>
        <g transform="translate(100 0) scale(-1 1)">{half}</g>
      </svg>
      <figcaption className="text-[12px] font-semibold text-dim mt-1">{label}</figcaption>
    </figure>
  );
}

export function BodyMap({ sets, target }: { sets: Map<Section, number>; target: number }) {
  return (
    <div className="flex gap-2 px-2">
      <Figure parts={FRONT} sets={sets} target={target} label="Front" />
      <Figure parts={BACK} sets={sets} target={target} label="Back" />
    </div>
  );
}
