/**
 * The app tour: Spotr walks you through ANVIL's main parts, one at a time. Each step switches to
 * the right tab, scrolls the part into view and lights it up (the rest of the screen dims), with
 * Spotr beside it explaining what it does, wearing a face that fits. New users get it right after
 * setting up; everyone else can start it from Spotr, the chat ("show me around") or You → Settings.
 * Back, Next, Skip, the arrow keys, Escape and the phone's back button all work.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Button } from './kit';
import { back, layerDepth, useLayer } from './nav';
import { play } from './sound';
import { SpotrFace, type Mood } from './SpotrFace';
import { cueSpotr, setTourState, tourState } from './spotrLive';
import { getUI, setUI, useUI, type Tab, type UI } from './uiState';

interface Step {
  /** what's lit up: a [data-tour] name, or a CSS selector; none = Spotr in the middle */
  target?: string;
  tab?: Tab;
  ui?: Partial<UI>;
  title: string;
  text: string;
  mood: Mood;
}

export const TOUR: Step[] = [
  { title: 'Hi, I’m Spotr', text: 'I’m your coach inside ANVIL. Here’s a one-minute look around.', mood: 'excited', tab: 'train' },
  { target: 'tabs', tab: 'train', title: 'Four tabs, one job each', text: 'Train is today. Workouts holds your plans and history. Body tracks food, water, sleep and weight. You is your settings.', mood: 'curious' },
  { target: 'today', tab: 'train', title: 'Today’s session', text: 'Today’s plan, one tap to start. Weights carry over from last time, and rest days get a short mobility routine.', mood: 'happy' },
  { target: 'streak', tab: 'train', title: 'Keep the flame lit', text: 'Train on your planned days to keep your streak. A perfect week earns a shield that covers a missed day.', mood: 'proud' },
  { target: 'rank', tab: 'train', title: 'XP and ranks', text: 'Workouts, food logs and stretching earn XP. Earn enough and you rank up.', mood: 'excited' },
  { target: 'tools', tab: 'train', title: 'More ways to train', text: 'Rep counting with your camera, guided stretching, and the small muscles most programs skip.', mood: 'curious' },
  { target: 'week', tab: 'train', title: 'Your week', text: 'An orange tick for every day you train. Hit your weekly target to build a run of weeks.', mood: 'happy' },
  { target: 'workouts', tab: 'workouts', ui: { workoutsSeg: 'workouts' }, title: 'Your workouts', text: 'Build workouts, set your weekly split and look back through History. Share any workout with a link.', mood: 'listening' },
  { target: 'food', tab: 'body', ui: { bodySeg: 'today' }, title: 'Food', text: 'Log meals by hand or from a photo. Calories and protein are tracked against your targets.', mood: 'happy' },
  { target: 'water', tab: 'body', ui: { bodySeg: 'today' }, title: 'Water and sleep', text: 'Tap to add water. Log last night’s sleep on the clock. I use both when I coach you.', mood: 'drowsy' },
  { target: 'settings', tab: 'you', title: 'Make it yours', text: 'Theme and units here, reminders and equipment just below. Sign in under Account to sync across devices.', mood: 'listening' },
  { target: 'button[aria-label^="Spotr"]', title: 'And that’s me', text: 'Tap me for tips or to chat. I’ll pop up with ideas now and then. Just don’t shake me.', mood: 'playful' },
];

/** Start the tour from anywhere: whatever is open closes first. */
export function startTour() {
  const n = layerDepth();
  for (let i = 0; i < n; i++) back();
  setTimeout(() => setUI({ tour: 0 }), n ? 380 : 0);
}

const find = (t: string): HTMLElement | null => document.querySelector(/^[a-z-]+$/.test(t) ? `[data-tour="${t}"]` : t);
const PAD = 8;
const GAP = 14;
const reduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export function Tour() {
  const step = useUI((u) => u.tour);
  const open = step !== null;
  const finish = (completed: boolean) => {
    setTourState('done');
    setUI({ tour: null, tab: 'train' });
    document.querySelector('main')?.scrollTo(0, 0);
    if (completed) setTimeout(() => cueSpotr('celebrate'), 300);
  };
  // the phone's back button closes the tour like Skip
  const close = useLayer(open, (v) => !v && getUI().tour !== null && finish(false));
  const end = (completed: boolean) => {
    finish(completed);
    close();
  };
  // a new user gets the tour once, as soon as nothing else is on screen
  const busy = useUI((u) => u.splitWizard || u.runner || u.spotr || u.spotrChat || u.handsFree || !!u.builderId || !!u.summaryId || !!u.cooldown || u.detailWork || !!u.logFood || u.foodDay || !!u.scanId || u.bodySheet || u.programSheet);
  useEffect(() => {
    if (open || busy || tourState() !== 'pending') return;
    const id = setTimeout(() => getUI().tour === null && setUI({ tour: 0 }), 1200);
    return () => clearTimeout(id);
  }, [open, busy]);
  if (!open) return null;
  return <Overlay i={Math.min(step!, TOUR.length - 1)} end={end} />;
}

function Overlay({ i, end }: { i: number; end: (completed: boolean) => void }) {
  const s = TOUR[i];
  const last = i === TOUR.length - 1;
  const hole = useRef<SVGRectElement>(null);
  const ring = useRef<SVGRectElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLSpanElement>(null);
  const go = (n: number, sound = false) => {
    if (n < 0) return;
    if (n >= TOUR.length) return end(true);
    if (sound) play('select');
    setUI({ tour: n });
  };

  // show the step's tab, then bring its part into view
  useEffect(() => {
    if (s.tab || s.ui) setUI({ ...(s.tab ? { tab: s.tab } : {}), ...s.ui });
    const id = setTimeout(() => {
      const el = s.target ? find(s.target) : null;
      el?.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    }, 90);
    next.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => clearTimeout(id);
  }, [i]);

  // follow the part every frame (scrolling, tab fades, the floating Spotr moving), gliding between steps
  useLayoutEffect(() => {
    let raf = 0;
    const cur = { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0, top: -1 };
    const snap = reduced();
    const tick = () => {
      const el = s.target ? find(s.target) : null;
      const r = el?.getBoundingClientRect();
      const vis = r && r.width > 0 && r.height > 0;
      const want = vis ? { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 } : { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 };
      const k = snap ? 1 : 0.22;
      cur.x += (want.x - cur.x) * k;
      cur.y += (want.y - cur.y) * k;
      cur.w += (want.w - cur.w) * k;
      cur.h += (want.h - cur.h) * k;
      const rx = Math.min(22, cur.h / 2, cur.w / 2);
      for (const n of [hole.current, ring.current]) {
        if (!n) continue;
        n.setAttribute('x', String(cur.x));
        n.setAttribute('y', String(cur.y));
        n.setAttribute('width', String(Math.max(0, cur.w)));
        n.setAttribute('height', String(Math.max(0, cur.h)));
        n.setAttribute('rx', String(rx));
      }
      ring.current?.setAttribute('opacity', vis ? '1' : '0');
      // Spotr's card: on the roomier side of the part; over it when the part fills the screen
      const c = card.current;
      if (c) {
        const ch = c.offsetHeight;
        const main = document.querySelector('main');
        const top0 = 16 + (main ? parseFloat(getComputedStyle(main).paddingTop) || 0 : 0); // below the notch
        let top: number;
        if (!vis) top = (innerHeight - ch) / 2;
        else {
          const above = want.y - GAP - ch;
          const below = want.y + want.h + GAP;
          const roomAbove = want.y - GAP - top0;
          const roomBelow = innerHeight - 16 - below;
          if (roomBelow >= ch && (roomBelow >= roomAbove || roomAbove < ch)) top = below;
          else if (roomAbove >= ch) top = above;
          else top = innerHeight - 16 - ch; // no room either side: sit at the bottom, over it
        }
        top = Math.max(top0, Math.min(innerHeight - 16 - ch, top));
        cur.top = cur.top < 0 || snap ? top : cur.top + (top - cur.top) * 0.25;
        c.style.transform = `translateY(${cur.top.toFixed(1)}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [i]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(i + 1, true);
      else if (e.key === 'ArrowLeft') go(i - 1, true);
      else if (e.key === 'Escape') end(false);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i]);

  const mask = 'anvil-tour-hole';
  return (
    <div role="dialog" aria-modal="true" aria-label="Tour of ANVIL" className="fixed inset-0 z-[70] fade-in" onPointerDown={(e) => e.stopPropagation()}>
      <svg className="absolute inset-0 w-full h-full" aria-hidden>
        <defs>
          <mask id={mask}>
            <rect width="100%" height="100%" fill="#fff" />
            <rect ref={hole} fill="#000" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgb(0 0 0 / 0.62)" mask={`url(#${mask})`} />
        <rect ref={ring} fill="none" stroke="rgb(var(--heat))" strokeWidth={2} opacity={0} />
      </svg>
      <div ref={card} className="absolute left-0 right-0 top-0 px-4" style={{ transform: 'translateY(-999px)' }}>
        <div className="mx-auto max-w-[420px] rounded-[22px] bg-surface border border-rule-strong shadow-[0_18px_50px_-12px_rgb(0_0_0/0.6)] p-4">
          <div className="flex items-start gap-3">
            <SpotrFace size={48} mood={s.mood} className="shrink-0 -mt-0.5" />
            <div key={i} className="flex-1 min-w-0 msg-in">
              <div className="text-[17px] font-bold text-ink leading-tight">{s.title}</div>
              <p className="text-[15px] text-muted mt-1.5 leading-snug">{s.text}</p>
            </div>
            {!last && (
              <button onClick={() => end(false)} className="btn -mr-1.5 -mt-1 h-8 px-2.5 rounded-full text-[13px] font-semibold text-dim shrink-0">
                Skip
              </button>
            )}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="h-1 rounded-full bg-sunk overflow-hidden" role="progressbar" aria-valuemin={1} aria-valuemax={TOUR.length} aria-valuenow={i + 1} aria-label={`Step ${i + 1} of ${TOUR.length}`}>
                <div className="h-full rounded-full bg-heat transition-[width] duration-300" style={{ width: `${((i + 1) / TOUR.length) * 100}%` }} />
              </div>
              <div className="text-[12px] text-dim mt-1.5 num">
                {i + 1} of {TOUR.length}
              </div>
            </div>
            {i > 0 && (
              <Button kind="ghost" onClick={() => go(i - 1)}>
                Back
              </Button>
            )}
            <span ref={next} className="contents">
              <Button kind="primary" onClick={() => go(i + 1)}>
                {i === 0 ? 'Show me' : last ? 'Done' : 'Next'}
              </Button>
            </span>
          </div>
          {last && <p className="text-[12px] text-dim mt-3 leading-snug">You can take this tour again from You → Settings.</p>}
        </div>
      </div>
    </div>
  );
}
