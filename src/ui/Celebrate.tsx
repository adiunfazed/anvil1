import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { PREvent } from '../lib/records';
import type { Rank } from '../lib/rank';
import { fmtWeight } from '../lib/units';
import { useStore } from '../store/store';
import { RANK_COLOR, RankEmblem } from './ranks';
import { haptic, play } from './sound';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts a number up once on mount (instant under reduced motion). */
function useCount(to: number, ms = 700) {
  const [v, setV] = useState(reduced() ? to : 0);
  useEffect(() => {
    if (reduced()) return setV(to);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

// ---------------------------------------------------------------- personal record
let prFn: ((e: PREvent) => void) | null = null;
export function showRecord(e: PREvent) {
  prFn?.(e);
}

export function RecordToast() {
  const [ev, setEv] = useState<{ e: PREvent; k: number } | null>(null);
  useEffect(() => {
    prFn = (e) => setEv({ e, k: Date.now() });
    return () => {
      prFn = null;
    };
  }, []);
  useEffect(() => {
    if (!ev) return;
    const id = setTimeout(() => setEv(null), 5200);
    return () => clearTimeout(id);
  }, [ev]);
  if (!ev) return null;
  return <RecordCard key={ev.k} ev={ev.e} onClose={() => setEv(null)} />;
}

function RecordCard({ ev, onClose }: { ev: PREvent; onClose: () => void }) {
  const unit = useStore((s) => s.settings.unit);
  const e = ev.entry;
  const p = ev.prev;
  const isTime = e.dim === 'hold' || e.dim === 'loadedHold';
  const sfx = isTime ? ' s' : '';
  const finalNum = e.weight > 0 ? parseFloat(fmtWeight(e.weight, unit)) || 0 : e.reps;
  const shownW = useCount(finalNum);
  // what improved: the load if it went up, otherwise the reps (or seconds)
  let delta = '';
  if (p) {
    if (e.weight > 0 && e.weight > p.weight + 1e-9) delta = `+${fmtWeight(e.weight - p.weight, unit)} ${unit}`;
    else if (e.reps > p.reps) delta = `+${e.reps - p.reps} ${isTime ? 's' : e.reps - p.reps === 1 ? 'rep' : 'reps'}`;
  }
  const settled = shownW >= finalNum - 1e-6;
  const main = e.weight > 0 ? (settled ? fmtWeight(e.weight, unit) : String(Math.round(shownW))) : String(Math.round(shownW));
  const tail = e.weight > 0 ? ` ${unit} × ${e.reps}${sfx}` : ` ${isTime ? 'sec' : 'reps'}`;
  return (
    <button className="fixed top-0 inset-x-0 z-[100] pt-safe pr-drop" onClick={onClose} aria-live="assertive" aria-label={`New personal record: ${e.name}`}>
      <div className="relative mx-3 mt-3 max-w-[540px] sm:mx-auto rounded-[22px] p-[1.5px] overflow-hidden pr-frame">
        <div className="relative rounded-[20.5px] bg-[#0E0E10] text-white overflow-hidden text-left">
          <span aria-hidden className="pr-shine" />
          <div className="flex items-center gap-4 p-4 pr-5">
            {/* medallion with a shockwave and sparks */}
            <div className="relative size-[60px] shrink-0 grid place-items-center">
              <span aria-hidden className="pr-wave" />
              <span aria-hidden className="pr-wave pr-wave2" />
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} aria-hidden className="pr-spark" style={{ ['--r' as string]: `rotate(${i * 45}deg)` }} />
              ))}
              <span className="relative size-[56px] rounded-full grid place-items-center pr-medal">
                <Trophy size={26} strokeWidth={2.4} className="text-[#1A1206]" />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-[rgb(var(--pr-gold))]">New personal record</span>
                {delta && <span className="text-[12px] font-bold num px-2 py-0.5 rounded-full bg-[rgb(var(--pr-gold)/0.16)] text-[rgb(var(--pr-gold))] pr-chip">{delta}</span>}
              </div>
              <div className="text-[15px] font-semibold mt-1 truncate text-white/90">{e.name}</div>
              <div className="display-num text-[30px] leading-none mt-1.5 num">
                {main}
                <span className="text-[17px] text-white/70">{tail}</span>
              </div>
              {p && (
                <div className="text-[13px] text-white/45 mt-1.5 num">
                  Previous best {p.weight > 0 ? `${fmtWeight(p.weight, unit)} ${unit} × ${p.reps}${sfx}` : `${p.reps} ${isTime ? 'sec' : 'reps'}`}
                </div>
              )}
            </div>
          </div>
          <span aria-hidden className="absolute left-0 bottom-0 h-[2px] bg-[rgb(var(--pr-gold))] pr-timer" />
        </div>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------- rank up
let rankFn: ((from: Rank, to: Rank) => void) | null = null;
export function showRankUp(from: Rank, to: Rank) {
  rankFn?.(from, to);
}

export function RankUpOverlay() {
  const [ev, setEv] = useState<{ from: Rank; to: Rank } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const closing = useRef(false);
  useEffect(() => {
    rankFn = (from, to) => {
      closing.current = false;
      setLeaving(false);
      setEv({ from, to });
      play('rankUp', { force: true });
      haptic('rankUp');
    };
    return () => {
      rankFn = null;
    };
  }, []);
  if (!ev) return null;
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    setTimeout(() => setEv(null), 260);
  };
  const c = RANK_COLOR[ev.to.key];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Rank up: ${ev.to.name}`}
      className={`fixed inset-0 z-[120] grid place-items-center bg-black/90 backdrop-blur-[2px] px-8 ${leaving ? 'ru-out' : 'ru-in'}`}
      style={{ ['--rc' as string]: c }}
      onClick={close}
    >
      <span aria-hidden className="ru-flash" />
      <div className="relative flex flex-col items-center text-center">
        {/* the strike: one big bolt behind the emblem, two branches */}
        <svg aria-hidden className="ru-bolts" viewBox="0 0 300 420" width="300" height="420">
          <path className="ru-bolt" d="M168 0 L112 168 L158 168 L96 300 L120 300 L84 420" />
          <path className="ru-bolt ru-b2" d="M112 168 L60 210 L78 214 L40 262" />
          <path className="ru-bolt ru-b3" d="M158 168 L214 200 L196 206 L240 246" />
        </svg>
        <div className="relative ru-emblem" style={{ marginTop: 40 }}>
          <span aria-hidden className="absolute -inset-16 rounded-full ru-halo" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${c} 45%, transparent) 0%, transparent 65%)` }} />
          <span aria-hidden className="ru-ring" />
          <RankEmblem rank={ev.to.key} level={ev.to.level} size={132} className="relative" />
        </div>
        <div className="ru-text mt-9">
          <div className="text-[14px] font-semibold" style={{ color: c }}>Rank up</div>
          <div className="display-num text-[44px] leading-none text-white mt-2">{ev.to.name}</div>
          <p className="text-[15px] text-white/60 mt-3 max-w-[300px] leading-snug">{ev.to.line}</p>
          <div className="text-[13px] text-white/40 mt-4 num">
            {ev.from.name} → {ev.to.name}
          </div>
        </div>
        <div className="ru-hint text-[13px] text-white/35 mt-10">Tap to continue</div>
      </div>
    </div>
  );
}
