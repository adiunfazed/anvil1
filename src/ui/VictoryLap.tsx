/**
 * Spotr's victory lap: for a new record or a finished workout he runs across the whole screen, edge
 * to edge, hopping, bounces off the far wall into a flip, does a little dance in the middle and runs
 * home, with a pop of confetti. Drawn over everything, never in the way (no taps), skipped when the
 * phone asks for reduced motion. Started from anywhere with startLap(); mounted once in App.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { SpotrFace } from './SpotrFace';
import { play } from './sound';
import { reducedMotion } from '../lib/appearance';

let running = false;
let lastAt = 0;
const ls = new Set<() => void>();
const emit = () => {
  for (const l of ls) l();
};
const GAP = 6000; // never two laps back to back
const LAP_MS = 3600;

/** Start a lap now (ignored if one just ran, or the phone prefers less motion). */
export function startLap() {
  const now = Date.now();
  if (running || now - lastAt < GAP) return;
  try {
    if (reducedMotion()) return;
  } catch {}
  lastAt = now;
  running = true;
  emit();
}

/** Is a lap running? (the resting Spotrs hide while he's out running) */
export function useLapping(): boolean {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => running,
  );
}

const SIZE = 76;
const CONFETTI = ['#FF6324', '#FFD60A', '#FFFFFF', '#FF6324', '#FFFFFF', '#FFD60A'];

export function VictoryLap() {
  const on = useLapping();
  const body = useRef<HTMLDivElement>(null);
  const burst = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on || !body.current) return;
    const W = window.innerWidth;
    const y = Math.round(window.innerHeight * 0.6);
    const L = 12;
    const R = W - SIZE - 12;
    const mid = Math.round(W / 2 - SIZE / 2);
    const at = (x: number, dy = 0, r = 0, sx = 1, sy = 1) => ({ transform: `translate(${x}px, ${y + dy}px) rotate(${r}deg) scale(${sx}, ${sy})` });
    play('cheer');
    // run left from home with three hops, squash on the far wall, flip back up and over, dance, run home
    const frames: Keyframe[] = [
      { ...at(R + 30, 0, 0, 0.6, 0.6), offset: 0 },
      { ...at(R, 0), offset: 0.06 },
      { ...at(R - (R - L) * 0.22, -46, -8), offset: 0.13 },
      { ...at(R - (R - L) * 0.42, 0, 0, 1.08, 0.92), offset: 0.2 },
      { ...at(R - (R - L) * 0.64, -46, -8), offset: 0.27 },
      { ...at(R - (R - L) * 0.86, 0, 0, 1.08, 0.92), offset: 0.34 },
      { ...at(L, 0, 0, 0.7, 1.15), offset: 0.39 }, // the wall
      { ...at(L + (mid - L) * 0.55, -120, 200), offset: 0.5 }, // the flip
      { ...at(mid, 0, 360, 1.12, 0.88), offset: 0.58 },
      { ...at(mid, -10, 345), offset: 0.63 }, // the dance
      { ...at(mid, 0, 375), offset: 0.68 },
      { ...at(mid, -10, 345), offset: 0.73 },
      { ...at(mid, 0, 360, 1.06, 0.94), offset: 0.78 },
      { ...at(mid + (R - mid) * 0.5, -40, 352), offset: 0.88 },
      { ...at(R, 0, 360), offset: 0.96 },
      { ...at(R + 30, 0, 360, 0.6, 0.6), offset: 1 },
    ];
    const a = body.current.animate(frames, { duration: LAP_MS, easing: 'linear', fill: 'forwards' });
    // confetti from the middle as he lands the flip
    const t = setTimeout(() => {
      const box = burst.current;
      if (!box) return;
      box.style.transform = `translate(${W / 2}px, ${y + SIZE / 2}px)`;
      for (const el of Array.from(box.children) as HTMLElement[]) {
        const ang = Math.random() * Math.PI - Math.PI; // upwards fan
        const d = 90 + Math.random() * 110;
        el.animate(
          [
            { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
            { transform: `translate(${Math.cos(ang) * d}px, ${Math.sin(ang) * d}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${Math.cos(ang) * d * 1.15}px, ${Math.sin(ang) * d + 140}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
          ],
          { duration: 1300, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
        );
      }
    }, LAP_MS * 0.56);
    a.onfinish = () => {
      running = false;
      emit();
    };
    return () => (clearTimeout(t), a.cancel());
  }, [on]);
  if (!on) return null;
  return (
    <div aria-hidden className="fixed inset-0 z-[90] pointer-events-none overflow-hidden">
      <div ref={burst} className="absolute left-0 top-0">
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} className="absolute block rounded-[2px]" style={{ width: i % 3 ? 7 : 5, height: i % 3 ? 11 : 5, background: CONFETTI[i % CONFETTI.length], opacity: 0 }} />
        ))}
      </div>
      <div ref={body} className="absolute left-0 top-0" style={{ width: SIZE, height: SIZE, transform: 'translate(-200px, -200px)' }}>
        <span className="absolute left-1/2 -bottom-1 w-[60%] h-2.5 -translate-x-1/2 rounded-full bg-black/35 blur-[6px]" />
        <SpotrFace size={SIZE} mood="celebrate" className="relative" />
      </div>
    </div>
  );
}
