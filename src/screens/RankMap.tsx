/**
 * The climb: every rank on one winding path, from Ore at the bottom up into the sky, and on
 * forever as Starforge 1, 2, 3… Ranks you've passed look normal, yours glows with how far you
 * are to the next, and the ones ahead are faded. Tap any rank to read what it means.
 *
 * The path is dots along curves between the ranks, orange as far as you've climbed. Stars in
 * the background get thicker toward the top. Only a few ranks past yours are drawn, and a long
 * Starforge history folds into one stop, so it stays light however far someone gets.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { rankAt, RANKS, type Rank, type RankInfo } from '../lib/rank';
import { cx } from '../ui/kit';
import { RANK_COLOR, RankEmblem, rankText } from '../ui/ranks';
import { play } from '../ui/sound';

const AHEAD = 3; // ranks shown past yours
const ROW = 124; // height of a rank's row
const ROW_HERE = 214; // your rank's row
const BEYOND = 92; // the "Beyond" break before Starforge
const CAP = 104; // the path running on past the top
const SIZE = 54;
const SIZE_HERE = 84;
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

type Stop = { kind: 'rank'; r: Rank } | { kind: 'fold'; from: Rank; to: Rank };

/** Bottom to top: everything up to AHEAD past yours, always at least to Starforge 2. */
function stops(cur: Rank): Stop[] {
  const top = Math.max(cur.i + AHEAD, RANKS.length + 1);
  const out: Stop[] = [];
  for (let i = 0; i <= top; i++) {
    const r = rankAt(i);
    // fold a long run of passed Starforge levels into one stop
    if (cur.level > 8 && r.level >= 1 && r.level <= cur.level - 4) {
      if (r.level === 1) out.push({ kind: 'fold', from: r, to: rankAt(RANKS.length - 1 + cur.level - 4) });
      continue;
    }
    out.push({ kind: 'rank', r });
  }
  return out;
}

/** a small repeatable random, so the stars stay put between renders */
function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function RankMap({ info }: { info: RankInfo }) {
  const cur = info.rank;
  const list = useMemo(() => stops(cur), [cur.i]);
  const box = useRef<HTMLDivElement>(null);
  const here = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  const [open, setOpen] = useState<number | null>(null);
  // where the words sit, so the path's dots never run through them
  const [boxes, setBoxes] = useState<{ l: number; t: number; r: number; b: number }[]>([]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth || 360);
    const ro = new ResizeObserver(() => setW(el.clientWidth || 360));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // open on your rank, in the middle of the screen
  useLayoutEffect(() => {
    const node = here.current;
    const sc = node?.closest('.overflow-y-auto') as HTMLElement | null;
    if (!node || !sc) return;
    const a = node.getBoundingClientRect();
    const b = sc.getBoundingClientRect();
    sc.scrollTop += a.top + a.height / 2 - (b.top + b.height / 2);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = el.getBoundingClientRect();
    const next = Array.from(el.querySelectorAll('[data-words]')).map((n) => {
      const r = n.getBoundingClientRect();
      return { l: r.left - o.left - 8, t: r.top - o.top - 6, r: r.right - o.left + 8, b: r.bottom - o.top + 6 };
    });
    const same = next.length === boxes.length && next.every((b, k) => Math.abs(b.t - boxes[k].t) < 1 && Math.abs(b.b - boxes[k].b) < 1 && Math.abs(b.l - boxes[k].l) < 1);
    if (!same) setBoxes(next);
  });

  // lay the stops out top to bottom; rows alternate sides so the path winds
  const layout = useMemo(() => {
    const rows: { stop: Stop; y: number; h: number; x: number; side: 'l' | 'r'; size: number }[] = [];
    const breaks: { y: number }[] = [];
    let y = CAP;
    for (let k = list.length - 1; k >= 0; k--) {
      const st = list[k];
      const isHere = st.kind === 'rank' && st.r.i === cur.i;
      const h = isHere ? ROW_HERE : ROW;
      const side: 'l' | 'r' = k % 2 ? 'r' : 'l';
      const x = side === 'l' ? w * 0.27 : w * 0.73;
      rows.push({ stop: st, y: y + h / 2, h, x, side, size: isHere ? SIZE_HERE : SIZE });
      y += h;
      // the break sits just below Starforge 1 (or the fold that starts the numbered levels)
      const first = st.kind === 'fold' || (st.kind === 'rank' && st.r.level === 1);
      if (first) {
        breaks.push({ y: y + BEYOND / 2 });
        y += BEYOND;
      }
    }
    return { rows, breaks, height: y + 28 };
  }, [list, w, cur.i]);

  // dots along the path, bottom to top, orange as far as you've climbed
  const dots = useMemo(() => {
    const out: { x: number; y: number; on: boolean }[] = [];
    const pts = [...layout.rows].reverse(); // bottom first
    const keep = (x: number, y: number) => pts.every((p) => Math.hypot(p.x - x, p.y - y) > p.size / 2 + 7) && boxes.every((b) => x < b.l || x > b.r || y < b.t || y > b.b);
    const curve = (a: { x: number; y: number }, b: { x: number; y: number }, done: (t: number) => boolean) => {
      const c1 = { x: a.x, y: a.y - (a.y - b.y) * 0.5 };
      const c2 = { x: b.x, y: b.y + (a.y - b.y) * 0.5 };
      const at = (t: number) => {
        const u = 1 - t;
        return { x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y };
      };
      let len = 0;
      let prev = at(0);
      for (let i = 1; i <= 24; i++) {
        const p = at(i / 24);
        len += Math.hypot(p.x - prev.x, p.y - prev.y);
        prev = p;
      }
      const n = Math.max(2, Math.round(len / 11));
      for (let i = 1; i < n; i++) {
        const p = at(i / n);
        if (keep(p.x, p.y)) out.push({ ...p, on: done(i / n) });
      }
    };
    const idx = (s: Stop) => (s.kind === 'rank' ? s.r.i : s.to.i);
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      const ia = idx(a.stop);
      curve(a, b, (t) => (ia < cur.i ? true : ia === cur.i ? t <= info.progress : false));
    }
    // and on past the top, fading out
    const top = pts[pts.length - 1];
    if (top) curve(top, { x: w / 2, y: 6 }, () => false);
    return out;
  }, [layout, cur.i, info.progress, w, boxes]);

  const stars = useMemo(() => {
    const r = rand(7 + Math.round(w));
    const n = Math.round(layout.height / 16);
    return Array.from({ length: n }, () => {
      const y = r() * layout.height;
      const up = 1 - y / layout.height; // thicker toward the top
      return { x: r() * w, y, s: 0.6 + r() * 0.9, o: 0.06 + up * 0.3 * r(), show: r() < 0.35 + up * 0.65 };
    }).filter((s) => s.show);
  }, [layout.height, w]);

  return (
    <div ref={box} className="relative -mx-5 overflow-hidden select-none" style={{ height: layout.height }}>
      <svg className="absolute inset-0 pointer-events-none" width={w} height={layout.height} aria-hidden>
        <defs>
          <linearGradient id="climb-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset={CAP / layout.height + 0.02} stopColor="white" stopOpacity="1" />
            <stop offset="1" stopColor="white" stopOpacity="1" />
          </linearGradient>
          <mask id="climb-mask">
            <rect width={w} height={layout.height} fill="url(#climb-fade)" />
          </mask>
        </defs>
        {stars.map((s, k) => (
          <circle key={k} cx={s.x} cy={s.y} r={s.s} fill="rgb(var(--ink))" opacity={s.o} />
        ))}
        <g mask="url(#climb-mask)">
          {dots.map((d, k) => (
            <circle key={k} cx={d.x} cy={d.y} r={d.on ? 2.2 : 1.8} fill={d.on ? 'rgb(var(--heat))' : 'rgb(var(--rule-strong))'} />
          ))}
        </g>
      </svg>

      <div className="absolute inset-x-0 text-center pointer-events-none" style={{ top: 14 }}>
        <span data-words className="text-[12px] font-semibold text-dim">No last level. It keeps going.</span>
      </div>

      {layout.breaks.map((b) => (
        <div key={b.y} className="absolute inset-x-0 flex justify-center pointer-events-none" style={{ top: b.y - 26 }}>
          <div data-words className="px-4 py-1.5 rounded-full text-center">
            <div className="display text-[17px] text-ink leading-tight">Beyond</div>
            <div className="text-[12px] text-muted mt-0.5">Numbered levels, forever</div>
          </div>
        </div>
      ))}

      {layout.rows.map((row) => {
        const st = row.stop;
        if (st.kind === 'fold') {
          return (
            <div key={'fold' + st.from.i} className="absolute flex items-center gap-3" style={{ top: row.y - row.size / 2, left: row.x - row.size / 2 }}>
              <RankEmblem rank="starforge" size={row.size} />
              <div data-words className="text-[13px] leading-snug" style={{ position: 'absolute', ...(row.side === 'l' ? { left: row.size + 14 } : { right: row.size + 14 }), width: w * 0.42, textAlign: row.side === 'l' ? 'left' : 'right' }}>
                <div className="font-bold" style={{ color: rankText('starforge') }}>
                  Starforge {st.from.level}–{st.to.level}
                </div>
                <div className="text-dim num">{fmt(st.from.min)}–{fmt(st.to.min)} XP</div>
              </div>
            </div>
          );
        }
        const r = st.r;
        const isHere = r.i === cur.i;
        const reached = r.i <= cur.i;
        const showLine = isHere || open === r.i;
        const labelW = Math.min(230, w * 0.46);
        const label = (
          <div
            data-words
            className="absolute top-1/2 -translate-y-1/2"
            style={{ ...(row.side === 'l' ? { left: row.size + 14 } : { right: row.size + 14 }), width: labelW, textAlign: row.side === 'l' ? 'left' : 'right' }}
          >
            {isHere && <div className={cx('inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-heat text-on-heat mb-1.5')}>You’re here</div>}
            <div className={cx(isHere ? 'display text-[24px] leading-tight' : 'text-[16px] font-bold leading-tight', !reached && 'text-muted')} style={reached ? { color: rankText(r.key) } : undefined}>
              {r.name}
            </div>
            {isHere ? (
              <>
                <div className="strong text-[15px] text-ink num mt-1">
                  {fmt(info.points)} <span className="text-[12px] text-muted">XP</span>
                </div>
                <div className={cx('mt-2 h-1.5 rounded-full bg-sunk overflow-hidden', row.side === 'r' && 'ml-auto')} style={{ width: Math.min(150, labelW) }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.max(3, info.progress * 100)}%`, background: RANK_COLOR[r.key] }} />
                </div>
                <div className="text-[12px] text-muted num mt-1.5">
                  <b className="text-ink">{fmt(info.toNext)}</b> to {info.next.name}
                </div>
              </>
            ) : (
              <div className={cx('text-[12px] num mt-0.5', reached ? 'text-muted' : 'text-dim')}>{fmt(r.min)} XP</div>
            )}
            {showLine && <p className={cx('text-[12.5px] leading-snug mt-1.5 fade-in', isHere ? 'text-muted' : 'text-dim')}>{r.line}</p>}
          </div>
        );
        return (
          <div key={r.i} ref={isHere ? here : undefined} data-rank-here={isHere || undefined} className="absolute" style={{ top: row.y - row.size / 2, left: row.x - row.size / 2, width: row.size, height: row.size }}>
            {isHere && <span aria-hidden className="rank-glow absolute -inset-6 rounded-full pointer-events-none" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${RANK_COLOR[r.key]} 42%, transparent) 0%, transparent 68%)` }} />}
            <button
              onClick={() => (play('select'), setOpen(open === r.i ? null : r.i))}
              aria-label={`${r.name}, ${fmt(r.min)} XP${isHere ? ', your rank' : reached ? ', reached' : ', not reached yet'}`}
              aria-expanded={showLine}
              className={cx('btn relative block rounded-full', !reached && 'opacity-35 grayscale')}
            >
              <RankEmblem rank={r.key} level={r.level} size={row.size} />
            </button>
            {label}
          </div>
        );
      })}
    </div>
  );
}
