/**
 * The app tour. The screen dims and one control at a time stays lit, with Spotr beside it saying
 * what it does. The spotlight is a single box over the real control (data-tour="…"): 8px padding,
 * the control's own corner radius plus 8 (never more than half its height), and everything else
 * dimmed by its huge box-shadow. It glides from one control to the next. Nothing underneath can
 * be tapped or scrolled while it's open.
 *
 * It runs once per device for a new user, about a second after the Train screen first opens
 * after setup, when nothing else is open. You → Settings → App tour replays it, and so does asking Spotr
 * in chat. Skip, Got it, Escape and the phone's back button close it.
 */
import { isNative } from '../store/native';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Button, cx } from './kit';
import { back, layerDepth, useLayer } from './nav';
import { SpotrFace, type Mood } from './SpotrFace';
import { cueSpotr, setTourState, tourState } from './spotrLive';
import { getUI, setUI, useUI } from './uiState';
import { reducedMotion } from '../lib/appearance';

interface Step {
  /** the data-tour name, or a CSS selector */
  target: string;
  title: string;
  text: string;
  mood: Mood;
}

export const TOUR: Step[] = [
  { target: 'today', title: 'Today’s workout', text: 'Start workout opens today’s workout from your split, set by set. On a rest day it suggests mobility, and you can still train.', mood: 'excited' },
  { target: 'streak', title: 'Your streak', text: 'Days in a row you’ve kept your plan. A workout counts with at least 3 working sets, and planned rest days don’t break it.', mood: 'proud' },
  { target: 'steps', title: 'Your steps', text: 'The ring fills as you walk towards your daily goal. Tap it for your week, your goal and a card to share. It counts with the app closed.', mood: 'curious' },
  { target: 'rank', title: 'Your rank', text: 'Workouts, records, food, stretching and your daily quest earn XP. Tap to see your climb: the ranks never end.', mood: 'happy' },
  { target: 'tools', title: 'More ways to train', text: isNative ? 'Count reps with your camera, track a run with GPS, stretch, hit the small muscles, or follow guided yoga with a timer.' : 'Count reps with your camera, stretch, hit the small muscles, or follow guided yoga with a timer.', mood: 'excited' },
  { target: 'tab-body', title: 'Food, water and sleep', text: 'Log meals, water and last night’s sleep in the Body tab. Your weight and progress photos are there too.', mood: 'curious' },
  { target: 'button[aria-label^="Spotr"]', title: 'That’s me, Spotr', text: 'Tap me to ask about your training, food or recovery, by typing or talking. Drag me anywhere on the screen.', mood: 'playful' },
];

/** Replay the tour: whatever is open closes, then it starts on the Train screen. */
export function startTour() {
  const n = layerDepth();
  for (let i = 0; i < n; i++) back();
  setTimeout(
    () => {
      setUI({ tab: 'train' });
      document.querySelector('main')?.scrollTo(0, 0);
      setTimeout(() => setUI({ tour: 0 }), 120);
    },
    n ? 380 : 0,
  );
}

const find = (t: string): HTMLElement | null => document.querySelector(/^[a-z-]+$/.test(t) ? `[data-tour="${t}"]` : t);
const PAD = 8;
const GAP = 14;
const ROOM = 230; // room the card needs below the control, else it goes above
const SETTLE = 380; // a scroll into view has settled by then
const reduced = () => {
  try {
    return reducedMotion();
  } catch {
    return false;
  }
};
/** the control's own corner radius (or its only child's, for a wrapper) */
function radiusOf(el: HTMLElement): number {
  const r = (e: Element) => parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0;
  const own = r(el);
  return own || (el.children.length === 1 ? r(el.children[0]) : 0);
}
const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export function Tour() {
  const step = useUI((u) => u.tour);
  const open = step !== null;
  const finish = () => {
    setTourState('done');
    setUI({ tour: null });
  };
  // the phone's back button closes the tour first
  const close = useLayer(open, (v) => !v && getUI().tour !== null && finish());
  const end = (completed: boolean) => {
    finish();
    close();
    if (completed) setTimeout(() => cueSpotr('celebrate'), 300);
  };
  // a new user gets it once: on the Train screen, about a second in, with nothing else open
  const tab = useUI((u) => u.tab);
  const busy = useUI((u) => u.splitWizard || u.runner || u.spotr || u.spotrChat || u.handsFree || !!u.builderId || !!u.summaryId || !!u.cooldown || u.detailWork || !!u.logFood || u.foodDay || !!u.scanId || u.bodySheet || u.programSheet || u.streakSheet || u.rankSheet);
  useEffect(() => {
    if (open || busy || tab !== 'train' || tourState() !== 'pending') return;
    const id = setTimeout(() => getUI().tour === null && layerDepth() === 0 && setUI({ tour: 0 }), 1000);
    return () => clearTimeout(id);
  }, [open, busy, tab]);
  if (!open) return null;
  return <Spotlight i={step!} end={end} />;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

function Spotlight({ i, end }: { i: number; end: (completed: boolean) => void }) {
  // steps whose control isn't on the screen are skipped
  const [steps] = useState(() => TOUR.map((s, k) => ({ ...s, k })).filter((s) => {
    const el = find(s.target);
    return !!el && onScreen(el);
  }));
  const at = Math.min(i, Math.max(0, steps.length - 1));
  const s = steps[at];
  const last = at === steps.length - 1;
  const [box, setBox] = useState<Box | null>(null);
  const [glide, setGlide] = useState(false); // no glide into the very first step
  const [cardH, setCardH] = useState(190);
  const card = useRef<HTMLDivElement>(null);
  const still = reduced();

  useEffect(() => {
    if (!steps.length) end(false);
  }, []);

  // measure the control; bring it into view first when it's off screen (never the fixed tab bar)
  useLayoutEffect(() => {
    if (!s) return;
    const el = find(s.target);
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const h = r.height + PAD * 2;
      setBox({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h, r: Math.min(radiusOf(el) + PAD, h / 2) });
    };
    const nav = document.querySelector('nav[aria-label="Main"]');
    const navTop = nav?.getBoundingClientRect().top ?? innerHeight;
    const r = el.getBoundingClientRect();
    const fixed = !!nav?.contains(el) || getComputedStyle(el).position === 'fixed';
    let settle = 0;
    if (!fixed && (r.top < 0 || r.bottom > navTop)) {
      el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
      settle = window.setTimeout(measure, SETTLE);
    } else measure();
    // and once more after the screen's own entrance animation has settled
    const again = window.setTimeout(measure, 460);
    addEventListener('resize', measure);
    addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(settle);
      clearTimeout(again);
      removeEventListener('resize', measure);
      removeEventListener('scroll', measure, true);
    };
  }, [at]);
  useEffect(() => {
    if (box && !glide) requestAnimationFrame(() => setGlide(true));
  }, [box]);
  useLayoutEffect(() => {
    const h = card.current?.offsetHeight;
    if (h && Math.abs(h - cardH) > 1) setCardH(h);
  });

  // the page under the tour doesn't scroll
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const main = document.querySelector('main');
    const prev = main?.style.overflow ?? '';
    if (main) main.style.overflow = 'hidden';
    const stop = (e: Event) => e.cancelable && e.preventDefault();
    const el = root.current;
    el?.addEventListener('wheel', stop, { passive: false });
    el?.addEventListener('touchmove', stop, { passive: false });
    return () => {
      if (main) main.style.overflow = prev;
      el?.removeEventListener('wheel', stop);
      el?.removeEventListener('touchmove', stop);
    };
  }, []);

  // focus moves onto the card (Tab reaches Skip and Next) without drawing a focus ring on a tap
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, [at, box !== null]);

  const go = () => (last ? end(true) : setUI({ tour: at + 1 }));
  const key = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      end(false);
    } else if (e.key === 'Tab') {
      // keep focus on the card
      const f = Array.from(card.current?.querySelectorAll<HTMLElement>('button') ?? []);
      if (!f.length) return;
      const k = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  useEffect(() => {
    // Escape works even if focus left the card
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && end(false);
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  if (!s) return null;
  // below the control when there's room, else above; when neither fits (a tall card on a small
  // phone), pinned to the bottom edge
  const below = box ? innerHeight - (box.y + box.h) - GAP >= Math.max(ROOM, cardH) : true;
  const above = box ? box.y - GAP >= cardH + 16 : true;
  const place = !box ? {} : below ? { top: box.y + box.h + GAP } : above ? { bottom: innerHeight - box.y + GAP } : { bottom: 'calc(env(safe-area-inset-bottom) + 16px)' };
  const t = glide && !still ? 'top 500ms cubic-bezier(0.22,1,0.36,1), left 500ms cubic-bezier(0.22,1,0.36,1), width 500ms cubic-bezier(0.22,1,0.36,1), height 500ms cubic-bezier(0.22,1,0.36,1), border-radius 500ms cubic-bezier(0.22,1,0.36,1)' : 'none';
  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label="App tour" className="fixed inset-0 z-[70]" onKeyDown={key}>
      {/* catches every tap and scroll meant for the screen underneath */}
      <div className="absolute inset-0" style={{ touchAction: 'none' }} onPointerDown={(e) => e.preventDefault()} aria-hidden />
      {box && (
        <div
          data-tour-light
          aria-hidden
          className="absolute pointer-events-none fade-in"
          style={{ left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: box.r, boxShadow: '0 0 0 1.5px var(--tour-ring), 0 0 0 200vmax var(--tour-dim)', transition: t }}
        />
      )}
      {box && (
        <div
          ref={card}
          tabIndex={-1}
          aria-live="polite"
          className="absolute inset-x-4 fade-in"
          style={{ ...place, outline: 'none' }}
        >
          <div className="mx-auto max-w-[420px] rounded-card bg-surface border border-rule p-4 shadow-[0_18px_50px_-12px_rgb(0_0_0/0.55)]">
            <div className="flex items-start gap-3">
              <SpotrFace size={46} mood={s.mood} className="shrink-0 -mt-0.5" />
              <div key={at} className="flex-1 min-w-0 msg-in">
                <div className="text-[17px] font-bold text-ink leading-tight">{s.title}</div>
                <p className="text-[15px] text-muted mt-1.5 leading-snug">{s.text}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <div className="flex-1 flex items-center gap-1.5" role="img" aria-label={`Step ${at + 1} of ${steps.length}`}>
                {steps.map((x, k) => (
                  <span key={x.k} className={cx('h-1.5 rounded-full transition-all duration-300', k === at ? 'w-5 bg-heat' : 'w-1.5 bg-rule-strong')} />
                ))}
              </div>
              {!last && (
                <Button kind="ghost" onClick={() => end(false)}>
                  Skip
                </Button>
              )}
              <Button kind="primary" onClick={go}>
                {last ? 'Got it' : 'Next'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
