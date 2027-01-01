import { useLapping } from '../ui/VictoryLap';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRunBar } from '../store/run';
import { ArrowLeft, ArrowUp, Check, Minus, Settings2, SquarePen } from 'lucide-react';
import { useFood, useTargets } from '../store/food';
import { useToday } from '../ui/useToday';
import { allInsights, topInsights, type CoachInput, type Insight } from '../lib/coach';
import { splitReply, typingMs } from '../lib/chat';
import { MicButton, VoiceMode } from '../ui/VoiceMode';
import { canTalk, listVoices } from '../ui/voiceEngine';
import { SpotrSettings } from './SpotrSettings';
import { openPaywall, PremiumLock, useAuthKnown } from '../ui/Premium';
import { CHAT_PER_DAY, usePlan } from '../store/account';
import { isTrainingDay, waterTarget } from '../lib/daily';
import { useSleep, useWater, useWaterGoal, waterOn } from '../store/daily';
import { coachContext } from '../lib/coachContext';
import { onAuth, type AuthUser } from '../store/sync';
import { buildRecords } from '../lib/records';
import { alive, getState, lookupExercise, useStore } from '../store/store';
import { Button, cx, IconButton, Screen } from '../ui/kit';
import { type Fx, SpotrFace, type Mood } from '../ui/SpotrFace';
import { hasSaid, hearCues, markSaid, nightNow, takeCue, tourState } from '../ui/spotrLive';
import { answerMood, heardMood, ideaFor, ShakeMeter, tipMood, wantsTour } from '../lib/spotrMood';
import { startTour, TOUR } from '../ui/Tour';
import { play } from '../ui/sound';
import { getUI, setUI, useUI } from '../ui/uiState';
import { today } from '../lib/programs';
import { dayKey } from '../lib/streak';

import { askCoach, ENDPOINT } from '../store/coachApi';
import { ASKS_FIRST, parseActions, type Action } from '../lib/spotrActions';
import { applyActions, type Outcome } from '../store/spotrDo';
import { beginWorkout } from './Train';

/** Re-render every few minutes: some tips depend on the time of day (food in the evening…). */
function useClock(ms = 5 * 60e3): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

/** Everything the coach reads: training, food, water and sleep. */
function useCoachInput(book: ReturnType<typeof buildRecords>): CoachInput {
  const s = useStore((x) => x);
  const entries = useFood();
  const tg = useTargets(s.profile);
  const water = useWater();
  const sleep = useSleep();
  const today = useToday();
  const ml = waterOn(water, today);
  const own = useWaterGoal();
  const target = own ?? waterTarget(s.profile, isTrainingDay(s.settings.schedule, alive(s.templates), s.workouts, s.active, today));
  return { workouts: s.workouts, templates: alive(s.templates), settings: s.settings, profile: s.profile, body: s.body, records: book, lookup: lookupExercise, food: { entries, targets: { kcal: tg.kcal, protein: tg.protein } }, water: { ml, target }, sleep };
}

/**
 * Everything the coach server reads before answering, built fresh at the moment of asking.
 * `live` (a workout in progress) goes first so the server's size limit never cuts it.
 */
export function useCoachContext(): (live?: string) => string {
  const s = useStore((x) => x);
  const book = useMemo(() => buildRecords(s.workouts, s.settings.prResets), [s.workouts, s.settings.prResets]);
  const inp = useCoachInput(book);
  const ref = useRef({ s, book, inp });
  ref.current = { s, book, inp };
  return useCallback((live?: string) => {
    const { s, book, inp } = ref.current;
    const notes = allInsights(inp).slice(0, 6).map((i) => i.text);
    // the main chat can edit workouts, so it sees them in full; mid-workout it doesn't need to
    const base = coachContext(s.profile, s.settings, s.workouts, alive(s.templates), s.body, book, inp.food, Date.now(), notes, { water: inp.water, sleep: inp.sleep, ...(live ? {} : { exName: (id: string) => lookupExercise(id)?.name }) });
    return live ? `${live}\n\n${base}` : base;
  }, []);
}

/** The coach's current tips (shared by the header button and the panel). */
function useInsights() {
  const s = useStore((x) => x);
  const book = useMemo(() => buildRecords(s.workouts, s.settings.prResets), [s.workouts, s.settings.prResets]);
  const inp = useCoachInput(book);
  const clock = useClock();
  const premium = usePlan().premium;
  // stall alerts (same best set three sessions running) are part of Premium's analytics
  const insights = useMemo(() => topInsights(inp, s.dismissed).filter((i) => premium || !i.id.startsWith('stall:')), [inp.workouts, inp.templates, inp.settings, inp.profile, inp.body, book, s.dismissed, inp.food, inp.water?.ml, inp.water?.target, inp.sleep, Math.floor(clock / 9e5), premium]);
  return { insights, insight: insights[0] ?? null, book };
}

export function Spotr() {
  const { insight } = useInsights();
  const ui = useUI((u) => u);
  const active = useStore((x) => !!x.active);
  // on every tab; out of the way of full-screen flows (workout, camera, editors, summary)
  const hidden = ui.handsFree || !!ui.builderId || !!ui.summaryId || ui.splitWizard || (ui.runner && active) || ui.spotr || !!ui.scanId || ui.foodDay || ui.spotrChat || !!ui.cooldown || ui.run || !!ui.runId || ui.yoga;
  return (
    <>
      {!hidden && <Bubble insight={insight} onTap={() => setUI({ spotrChat: true })} />}
      <SpotrChat open={ui.spotrChat} onOpenChange={(v) => setUI(v ? { spotrChat: true } : { spotrChat: false, chatAsk: null })} />
    </>
  );
}

const POS_KEY = 'anvil:spotr-pos';
function loadPos(): { side: 'left' | 'right'; bottom: number } {
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    if (p && (p.side === 'left' || p.side === 'right') && typeof p.bottom === 'number') return p;
  } catch {}
  return { side: 'right', bottom: 96 };
}

/** A short run of moods (each for a while), then back to normal. Starting a new one replaces it. */
export function useReaction(): [Mood | null, (seq: [Mood, number][]) => void] {
  const [m, setM] = useState<Mood | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stop, []);
  const run = useCallback((seq: [Mood, number][]) => {
    stop();
    let t = 0;
    for (const [mood, ms] of seq) {
      timers.current.push(setTimeout(() => setM(mood), t));
      t += ms;
    }
    timers.current.push(setTimeout(() => setM(null), t));
  }, []);
  return [m, run];
}

const BORED_MS = 45e3;
// how far a finger may wander and still count as a tap (a real tap jitters a few pixels)
const TAP_SLOP = 12;

/**
 * Floating Spotr. Drag it anywhere; it snaps to the nearest side and stays there. It's never still:
 * it looks around, gets bored when nothing happens for a while, dozes late at night, plays a
 * reaction cued elsewhere (a finished workout) and talks in a bubble above it: each new tip once,
 * with a face to match (tap: the tips), and once a day, when there's no tip to say, an idea for
 * something to ask it (tap: the chat, with that question asked). Picked up, it's surprised; shaken
 * hard, it turns red and furious, and stays suspicious of you for a few seconds after.
 */
interface Saying {
  id: string;
  text: string;
  mood: Mood;
  go: () => void;
}
const IDEA_AFTER = 25e3; // an idea only comes up once you've been in the app a little while

function Bubble({ insight, onTap }: { insight: Insight | null; onTap: () => void }) {
  const [pos, setPos] = useState(loadPos);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean; at: number } | null>(null);
  // the last two points of a drag, to tell a fling (fast let-go) from a gentle drop
  const trail = useRef<{ x: number; y: number; t: number }[]>([]);
  // an effect over the face for one reaction (relief, hearts, dizzy), cleared with it
  const [fx, setFxState] = useState<Fx>(null);
  const fxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setFx = (f: Fx, ms: number) => {
    if (fxTimer.current) clearTimeout(fxTimer.current);
    setFxState(f);
    fxTimer.current = setTimeout(() => setFxState(null), ms);
  };
  // a tap opens on the click that follows it, never on the finger lifting: opening any earlier
  // lets that click land on the sheet's backdrop while it slides in, and close it again
  const dragged = useRef(false);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [react, setReact] = useReaction();
  const [say, setSay] = useState<Saying | null>(null);
  const s = useStore((x) => x);
  const [chatty, setChatty] = useState(false); // signed in and verified: the chat works
  useEffect(() => onAuth((u) => setChatty(!!u?.emailVerified)), []);
  const [angry, setAngry] = useState(false);
  const meter = useRef(new ShakeMeter());
  // a squash for a moment: against a wall after a throw ('left'/'right'), or landing after a drop
  const [squash, setSquash] = useState<'left' | 'right' | 'land' | null>(null);
  const flying = useRef(false);
  const lapping = useLapping();
  const [bored, setBored] = useState(false);
  const clock = useClock(60e3);
  useEffect(() => {
    const m = takeCue();
    if (m) setReact([[m, 7000]]);
    return hearCues((c) => setReact([[c, 6000]]));
  }, []);
  const tourStep = useUI((u) => u.tour);
  const touring = tourStep !== null;
  // nothing touched for a while: bored; any touch brings it back
  useEffect(() => {
    let id = setTimeout(() => setBored(true), BORED_MS);
    const poke = () => {
      clearTimeout(id);
      setBored(false);
      id = setTimeout(() => setBored(true), BORED_MS);
    };
    document.addEventListener('pointerdown', poke, true);
    document.addEventListener('keydown', poke, true);
    return () => (clearTimeout(id), document.removeEventListener('pointerdown', poke, true), document.removeEventListener('keydown', poke, true));
  }, []);
  // a tip Spotr hasn't said yet: say it once, after a beat, for a few seconds
  useEffect(() => {
    if (!insight || touring || hasSaid(insight.id)) return;
    const show = setTimeout(() => {
      markSaid(insight.id);
      setSay({ id: insight.id, text: insight.text, mood: tipMood(insight.id), go: onTap });
      play('tick');
    }, 1400);
    return () => clearTimeout(show);
  }, [insight?.id, touring]);
  // nothing new to flag: once a day, an idea for something to ask
  const tipWaiting = !!insight && !hasSaid(insight.id);
  const saying = !!say;
  // whatever Spotr says stays up for a few seconds
  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), say.id.startsWith('idea:') || say.id === 'tour-offer' ? 9000 : 8000);
    return () => clearTimeout(id);
  }, [say]);
  // someone who has never had the tour (it's automatic only for brand-new users): offer it, once
  useEffect(() => {
    if (saying || tipWaiting || touring || tourState() || hasSaid('tour-offer')) return;
    const show = setTimeout(() => {
      markSaid('tour-offer');
      setSay({ id: 'tour-offer', text: 'New here, or curious what ANVIL can do? Tap me and I’ll show you around.', mood: 'excited', go: startTour });
      play('tick');
    }, 3000);
    return () => clearTimeout(show);
  }, [saying, tipWaiting, touring]);
  useEffect(() => {
    if (saying || !ENDPOINT || !chatty || tipWaiting || touring || !tourState() && !hasSaid('tour-offer')) return;
    const now = new Date();
    const id = `idea:${dayKey(now.getTime())}`;
    if (nightNow(now) || hasSaid(id)) return;
    const show = setTimeout(() => {
      const td = today(s.settings.schedule, alive(s.templates), s.workouts, new Date());
      const idea = ideaFor(new Date(), { train: td.kind === 'train' ? alive(s.templates).find((t) => t.id === td.templateId)?.name ?? null : null, done: td.kind === 'train' && td.doneToday, rest: td.kind === 'rest' });
      markSaid(id);
      setSay({ id, text: idea.text, mood: 'playful', go: () => setUI({ spotrChat: true, chatAsk: idea.ask }) });
      play('tick');
    }, IDEA_AFTER);
    return () => clearTimeout(show);
  }, [saying, chatty, tipWaiting, touring]);
  // touching anything else, or scrolling, puts the bubble away
  const said = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!say) return;
    const away = (e: Event) => !said.current?.contains(e.target as Node) && setSay(null);
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('scroll', away, true);
    return () => (document.removeEventListener('pointerdown', away, true), window.removeEventListener('scroll', away, true));
  }, [say]);
  const size = 56;
  const maxBottom = () => window.innerHeight - 140;
  // a Resume bar (run, or a workout on another tab) sits above the tabs: stand on it, not on top of it
  const runBar = useRunBar();
  const hasWorkout = useStore((x) => !!x.active);
  const onTrain = useUI((u) => u.tab === 'train');
  const barUp = hasWorkout && !onTrain;
  const shown = { ...pos, bottom: (runBar || barUp) && pos.bottom < 156 ? pos.bottom + 60 : pos.bottom };
  const left = drag ? drag.x - size / 2 : pos.side === 'left' ? 14 : undefined;
  const right = drag ? undefined : pos.side === 'right' ? 14 : undefined;
  const bottom = drag ? window.innerHeight - drag.y - size / 2 : shown.bottom;
  const mood: Mood = angry ? 'furious' : drag ? 'surprised' : touring ? (tourStep === TOUR.length - 1 ? 'playful' : 'listening') : (react ?? (say ? say.mood : nightNow(new Date(clock)) ? 'sleeping' : bored ? 'bored' : 'roam'));
  /** Fly from the last drag point to the wall the throw was heading for, then bonk. */
  function throwTo(a: { x: number; y: number; t: number }, b: { x: number; y: number; t: number }) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dt = Math.max(1, b.t - a.t);
    const vx = (b.x - a.x) / dt;
    const vy = (b.y - a.y) / dt;
    const side: 'left' | 'right' = Math.abs(vx) > 0.25 ? (vx < 0 ? 'left' : 'right') : b.x < W / 2 ? 'left' : 'right';
    const x1 = side === 'left' ? size / 2 : W - size / 2;
    const ms = Math.max(110, Math.min(300, Math.abs(x1 - b.x) / Math.max(0.6, Math.abs(vx))));
    const y1 = Math.min(H - 150, Math.max(110, b.y + vy * ms * 0.5));
    const t0 = performance.now();
    flying.current = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - k) * (1 - k); // eases out as it flies
      setDrag({ x: b.x + (x1 - b.x) * e, y: b.y + (y1 - b.y) * e });
      if (k < 1) return void requestAnimationFrame(step);
      // impact
      flying.current = false;
      setSquash(side);
      setTimeout(() => setSquash(null), 260);
      play('bonk');
      try {
        navigator.vibrate?.(28);
      } catch {}
      setReact([['confused', 2000], ['uneasy', 1100]]);
      setFx('dizzy', 2400);
      const next = { side, bottom: Math.round(Math.min(maxBottom(), Math.max(84, H - y1 - size / 2))) } as const;
      setPos(next);
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(next));
      } catch {}
      setDrag(null);
    };
    requestAnimationFrame(step);
  }
  const open = () => {
    const go = say?.go ?? onTap;
    setSay(null);
    play('select');
    go();
  };
  return (
    <>
      {say && !drag && !touring && (
        <button
          ref={said}
          onClick={open}
          className="fixed z-[41] max-w-[250px] px-3.5 py-2.5 rounded-[18px] bg-surface border border-rule-strong text-left shadow-[0_10px_30px_-8px_rgb(0_0_0/0.45)] msg-in"
          style={{ bottom: `calc(${shown.bottom + size + 6}px + env(safe-area-inset-bottom))`, ...(pos.side === 'right' ? { right: 14, borderBottomRightRadius: 6 } : { left: 14, borderBottomLeftRadius: 6 }) }}
        >
          <span className="block text-[14px] font-semibold text-ink leading-snug line-clamp-3">{say.text}</span>
        </button>
      )}
      <button
        aria-label={insight ? 'Spotr, you have a tip' : 'Spotr'}
        className="fixed z-[41] rounded-full flex items-center justify-center touch-none select-none"
        style={{
          width: size,
          height: size,
          left,
          right,
          bottom: drag ? bottom : `calc(${bottom}px + env(safe-area-inset-bottom))`,
          transition: drag ? 'none' : 'left 200ms, right 200ms, bottom 200ms, opacity 200ms, transform 220ms cubic-bezier(0.3, 1.6, 0.5, 1)',
          opacity: lapping ? 0 : 1,
          transform: squash === 'left' || squash === 'right' ? 'scale(0.66, 1.18)' : squash === 'land' ? 'scale(1.16, 0.84)' : undefined,
          transformOrigin: squash === 'left' ? 'left center' : squash === 'right' ? 'right center' : 'center bottom',
          animation: angry ? 'spotr-rage 90ms linear infinite' : squash === null && fx === 'dizzy' ? 'spotr-wobble 700ms ease-in-out 2' : undefined,
        }}
        onPointerDown={(e) => {
          if (flying.current || lapping) return;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, y: e.clientY, moved: false, at: e.timeStamp };
          trail.current = [];
          dragged.current = false;
          meter.current.reset();
          // hold him still for a moment: hearts
          if (press.current) clearTimeout(press.current);
          press.current = setTimeout(() => {
            press.current = null;
            if (!start.current || start.current.moved) return;
            dragged.current = true; // letting go after this doesn't open the chat
            setReact([['shy', 2600]]);
            setFx('hearts', 2600);
            play('love');
            try {
              navigator.vibrate?.(20);
            } catch {}
          }, 600);
        }}
        onPointerMove={(e) => {
          const st = start.current;
          if (!st) return;
          if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > TAP_SLOP) {
            st.moved = true;
            if (press.current) clearTimeout(press.current);
            press.current = null;
          }
          if (!st.moved) return;
          // stays fully on screen while carried
          setDrag({ x: Math.min(window.innerWidth - size / 2, Math.max(size / 2, e.clientX)), y: Math.min(window.innerHeight - size / 2, Math.max(size / 2, e.clientY)) });
          trail.current = [...trail.current.slice(-1), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
          if (meter.current.feed(e.clientX, e.clientY, e.timeStamp) && !angry) {
            setAngry(true);
            play('steam');
            try {
              navigator.vibrate?.([30, 40, 30]);
            } catch {}
          }
        }}
        onPointerUp={(e) => {
          if (press.current) clearTimeout(press.current);
          press.current = null;
          const moved = start.current?.moved;
          const held = start.current ? e.timeStamp - start.current.at : 0;
          start.current = null;
          const [a, b] = trail.current;
          const flung = !!a && !!b && b.t > a.t && Math.hypot(b.x - a.x, b.y - a.y) / (b.t - a.t) > 1.6; // px per ms
          if (angry) {
            setAngry(false);
            setReact([['furious', 2400], ['suspicious', 4600]]);
          } else if (moved && flung) {
            // thrown: he flies on to the edge he was thrown at, hits it (squash + a knock), and is dizzy
            dragged.current = true;
            throwTo(a, b);
            return;
          } else if (moved && held > 3000) {
            // carried for a long time: sweaty, then a big breath out (phew)
            setReact([['happy', 2300]]);
            setFx('phew', 2300);
            play('phew');
          } else if (moved) {
            // set down gently: a soft landing bounce
            setReact([['playful', 1600]]);
            setSquash('land');
            setTimeout(() => setSquash(null), 380);
            play('plop');
          }
          if (moved) {
            dragged.current = true;
            const next = { side: e.clientX < window.innerWidth / 2 ? 'left' : 'right', bottom: Math.round(Math.min(maxBottom(), Math.max(84, window.innerHeight - e.clientY - size / 2))) } as const;
            setPos(next);
            try {
              localStorage.setItem(POS_KEY, JSON.stringify(next));
            } catch {}
          }
          setDrag(null);
        }}
        onClick={() => {
          // a drag ends without opening; a tap (or Enter / Space) opens
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          open();
        }}
        onPointerCancel={() => {
          if (press.current) clearTimeout(press.current);
          press.current = null;
          start.current = null;
          setDrag(null);
          setAngry(false);
        }}
      >
        {/* a soft shadow that doesn't redraw with the face */}
        <span aria-hidden className="absolute left-1/2 bottom-0.5 w-[62%] h-2.5 -translate-x-1/2 rounded-full bg-black/35 blur-[6px] pointer-events-none" />
        <SpotrFace size={size} mood={mood} fx={angry || drag ? null : fx} className="relative" />
        <SpotrFx mood={mood} />
        {insight && !say && !touring && <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-ink ring-[3px] ring-ground" />}
      </button>
    </>
  );
}

/**
 * Big, visible feelings around the floating Spotr (his face is small): steam when he's angry,
 * hearts when you hold him, Zzz while he sleeps, confetti when he
 * celebrates. Pure CSS, drawn outside the button so it isn't clipped, and it restarts each time
 * his mood changes.
 */
const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.5 1.2 4.3 2.5.8-1.3 2.2-2.5 4.3-2.5 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z';
function SpotrFx({ mood }: { mood: Mood }) {
  const kind = mood === 'furious' || mood === 'angry' ? 'steam' : mood === 'shy' ? 'love' : mood === 'sleeping' ? 'zzz' : mood === 'celebrate' ? 'party' : null;
  if (!kind) return null;
  const n = kind === 'party' ? 14 : kind === 'steam' ? 6 : kind === 'love' ? 5 : 3;
  return (
    <span key={kind} aria-hidden className="spotr-fx absolute inset-0 pointer-events-none">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const style = {
          '--i': i,
          '--dx': `${Math.round(Math.cos(a) * 46)}px`,
          '--dy': `${Math.round(Math.sin(a) * 46)}px`,
          '--side': i % 2 ? 1 : -1,
          '--x': `${(i - (n - 1) / 2) * 9}px`,
        } as React.CSSProperties;
        if (kind === 'steam') return <span key={i} className="fx-steam" style={style} />;
        if (kind === 'zzz') return <span key={i} className="fx-zzz" style={style}>z</span>;
        if (kind === 'party') return <span key={i} className="fx-confetti" style={{ ...style, background: ['#FF6324', '#FFD60A', '#FFFFFF'][i % 3] }} />;
        return (
          <svg key={i} viewBox="0 0 24 24" className="fx-heart" style={style}>
            <path d={HEART} fill="#FF6324" />
          </svg>
        );
      })}
    </span>
  );
}

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  /** what Spotr changed in the app with this reply: one line each, and whether it was undone */
  changes?: { id: string; lines: Outcome[]; undone: boolean };
  /** deletes waiting for your yes, and what happened once you answered */
  confirm?: { actions: Action[]; state: 'ask' | 'done' | 'kept'; result?: { id: string; lines: Outcome[]; undone: boolean } };
  /** an error shown in place of a reply ("couldn't reach the coach"): never sent back to the coach */
  failed?: boolean;
}

// ---------- chat ----------

/** Added to the coach's context when you're talking, not typing. */
const VOICE_HINT =
  '\n\nVOICE: The user is talking to you out loud; their message was transcribed by speech recognition, so a word may be misheard (e.g. "squad" for squat, "raps" for reps, "way protein" for whey). Read it for the most likely meaning in a gym and nutrition context and never comment on the wording. Your reply is read aloud: answer in one to three short, natural sentences, with no lists, headings, emoji or symbols, unless they ask for a plan or a list.';
let saved: Msg[] = []; // the conversation survives closing and reopening the chat (not app restarts)
const undoers = new Map<string, () => void>(); // undo for each set of changes, by id
let changeSeq = 0;

/** What a delete Spotr wants to do, as a question. */
function askText(a: Action): string {
  if (a.type === 'delete_workout') return `Delete the workout “${a.workout}”?`;
  if (a.type === 'delete_food') return `Remove “${a.dish}” from today’s food?`;
  return 'Make this change?';
}

/** Follow the on-screen keyboard: the visible height of the page. */
function useVisibleHeight(): number | null {
  const [h, setH] = useState<number | null>(() => window.visualViewport?.height ?? null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => {
      setH(vv.height);
      window.scrollTo(0, 0); // iOS scrolls the page under the keyboard; keep it put
    };
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => {
      vv.removeEventListener('resize', on);
      vv.removeEventListener('scroll', on);
    };
  }, []);
  return h;
}

/** Model replies sometimes carry markdown; show it as plain, readable text. */

function SpotrChat({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Screen open={open} onOpenChange={onOpenChange} z={55}>
      {(close) => <ChatBody close={close} />}
    </Screen>
  );
}

function ChatBody({ close }: { close: () => void }) {
  const [msgs, setMsgsRaw] = useState<Msg[]>(saved);
  const setMsgs = (f: (m: Msg[]) => Msg[]) => setMsgsRaw((m) => (saved = f(m)));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const h = useVisibleHeight();
  const authKnown = useAuthKnown();
  useEffect(() => onAuth(setUser), []);
  const context = useCoachContext();
  const [typing, setTyping] = useState(false);
  // Spotr's face: a first reaction to what you wrote (furious if you're rude, laughing at a joke…),
  // thinking while the answer is on its way (searching if it takes a while), attentive while it
  // types or you do, then a reaction to the answer itself; otherwise it looks around
  const [phase, setPhase] = useState<'wait' | 'type' | null>(null);
  const [slow, setSlow] = useState(false);
  const [heard, setHeard] = useReaction();
  const [after, setAfter] = useReaction();
  useEffect(() => {
    if (phase !== 'wait') return setSlow(false);
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, [phase]);
  const face: Mood = !user ? 'roam' : (heard ?? (phase === 'wait' ? (slow ? 'searching' : 'thinking') : phase === 'type' || q.trim() ? 'listening' : (after ?? 'roam')));
  const alive$ = useRef(true);
  useEffect(() => () => void (alive$.current = false), []);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // voice chat: Spotr listens, answers out loud and listens again
  const [talking, setTalking] = useState(false);
  const premium = usePlan().premium;
  const [settings, setSettings] = useState(false);
  // learn the phone's voices now, so the first answer is spoken without a wait
  useEffect(() => void (canTalk() && listVoices()), []);

  // a question handed over from elsewhere (an idea bubble, the food scan): send it once signed in
  useEffect(() => {
    const ask = getUI().chatAsk;
    if (ask && user) {
      setUI({ chatAsk: null });
      void send(ask);
    }
  }, [user]);
  // keep the newest message in view by scrolling the list itself (never the page): always when a
  // message arrives; when the screen resizes (keyboard, browser bars) only if you were already at
  // the bottom, so scrolling back through the chat never snaps you down
  const atBottom = useRef(true);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottom.current = true;
  }, [msgs, busy]);
  useEffect(() => {
    const el = list.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [h]);

  /** Send a message; resolves with Spotr's reply (null when there's nothing to say out loud). */
  const send = async (raw?: string, spoken = false, heardAs: string[] = []): Promise<string | null> => {
    const text = (raw ?? q).trim().slice(0, 1000);
    if (!text || busy || !ENDPOINT) return null;
    // the tour is answered here, not by the coach server
    if (wantsTour(text)) {
      if (spoken) setTalking(false);
      setMsgs((m) => [...m, { role: 'user', text }]);
      setQ('');
      setTyping(true);
      setPhase('type');
      await wait(900);
      if (!alive$.current) return null;
      setTyping(false);
      setPhase(null);
      setAfter([['excited', 2800]]);
      setMsgs((m) => [...m, { role: 'assistant', text: 'Sure. I’ll light up the main controls one at a time and say what each one does.' }]);
      play('tick');
      await wait(1400);
      if (alive$.current) startTour();
      return null;
    }
    // the conversation keeps everything shown (changes, confirmations); the coach gets the words
    setMsgs((m) => [...m, { role: 'user', text }]);
    // the coach sees the real conversation: error notices in place of replies are left out, so a
    // question that failed and was asked again (or corrected) reads as one conversation
    const next = [...msgs.filter((m) => !m.failed).map((m) => ({ role: m.role, text: m.text })), { role: 'user' as const, text }];
    setQ('');
    setBusy(true);
    setTyping(true);
    setPhase('wait');
    setAfter([]);
    const first = heardMood(text);
    if (first) setHeard([[first, first === 'furious' ? 2600 : 2300]]);
    play('select');
    const alts = heardAs.filter((a) => a && a.toLowerCase() !== text.toLowerCase()).slice(0, 3);
    const hint = spoken ? VOICE_HINT + (alts.length ? `\nThe phone also heard the last message as: ${alts.map((a) => `"${a}"`).join(' / ')}. Use whichever makes most sense.` : '') : '';
    const r = await askCoach(context() + hint, next, true);
    // the server says Spotr chat needs Premium (the trial or plan just ended): show the plans
    if (r.premium) {
      if (spoken) setTalking(false);
      openPaywall('Spotr chat comes with a plan. Your training data is saved either way.');
    }
    const reply = String(r.reply).slice(0, 4000);
    const how: Mood = r.fail === 'offline' ? 'uneasy' : 'confused';
    if (alive$.current) setPhase('type');
    // like a person texting: a long answer arrives as a few short messages
    const parts = splitReply(reply);
    for (let i = 0; i < parts.length; i++) {
      // spoken: the voice is the pace, so the words arrive at once
      if (i > 0 && !spoken) {
        setTyping(true);
        await wait(typingMs(parts[i]));
      }
      if (!alive$.current) return null;
      setTyping(false);
      setMsgs((m) => [...m, { role: 'assistant', text: parts[i], ...(r.ok ? {} : { failed: true }) }]);
      play('tick');
    }
    // the changes Spotr asked for: checked, then made (deletes wait for your yes)
    const acts = r.ok ? parseActions(r.actions) : [];
    if (acts.length) {
      const now = acts.filter((a) => !ASKS_FIRST.has(a.type));
      const ask = acts.filter((a) => ASKS_FIRST.has(a.type));
      const done = now.length ? applyActions(now) : null;
      const id = `c${++changeSeq}`;
      if (done?.undo) undoers.set(id, done.undo);
      setMsgs((m) => {
        const last = { ...m[m.length - 1] };
        if (done && done.lines.length) last.changes = { id, lines: done.lines, undone: false };
        if (ask.length) last.confirm = { actions: ask, state: 'ask' };
        return [...m.slice(0, -1), last];
      });
      if (done?.lines.some((l) => l.ok)) play('log');
      // "start my push workout": into the session once you've seen the reply
      if (done?.start) {
        const t = alive(getState().templates).find((x) => x.id === done.start);
        await wait(1100);
        if (alive$.current && t) {
          setTalking(false);
          close();
          setTimeout(() => beginWorkout(t), 380);
          return null;
        }
      }
    }
    setPhase(null);
    setHeard([]); // the answer is here: react to it now
    setAfter([[r.ok ? answerMood(text, reply) : how, 5000]]);
    setBusy(false);
    return reply;
  };

  /** Undo a set of changes: the reply's own (`which` = 'changes') or a confirmed delete's. */
  const undo = (msgIndex: number, which: 'changes' | 'confirm') => {
    const m0 = msgs[msgIndex];
    const c = which === 'changes' ? m0?.changes : m0?.confirm?.result;
    const f = c && undoers.get(c.id);
    if (!c || !f || c.undone) return;
    f();
    undoers.delete(c.id);
    play('undo');
    setMsgs((m) =>
      m.map((x, i) => {
        if (i !== msgIndex) return x;
        if (which === 'changes' && x.changes) return { ...x, changes: { ...x.changes, undone: true } };
        if (which === 'confirm' && x.confirm?.result) return { ...x, confirm: { ...x.confirm, result: { ...x.confirm.result, undone: true } } };
        return x;
      }),
    );
  };
  /** Your answer to a delete Spotr asked about. */
  const answer = (msgIndex: number, yes: boolean) => {
    const c = msgs[msgIndex]?.confirm;
    if (!c || c.state !== 'ask') return;
    if (!yes) {
      play('select');
      setMsgs((m) => m.map((x, i) => (i === msgIndex ? { ...x, confirm: { ...c, state: 'kept' } } : x)));
      return;
    }
    const done = applyActions(c.actions);
    const id = `c${++changeSeq}`;
    if (done.undo) undoers.set(id, done.undo);
    play('remove');
    setMsgs((m) => m.map((x, i) => (i === msgIndex ? { ...x, confirm: { ...c, state: 'done', result: { id, lines: done.lines, undone: false } } } : x)));
  };

  /** A delete Spotr asked about, still waiting for your answer: the newest one. */
  const pendingAt = () => {
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].confirm?.state === 'ask') return i;
    return -1;
  };

  const typed = () => {
    void send();
    if (input.current) input.current.style.height = 'auto';
  };

  return (
    <div className="flex flex-col bg-ground" style={{ height: h ? `${h}px` : '100dvh' }}>
      <header className="shrink-0 pt-safe">
        <div className="flex items-center gap-2 px-2 h-14">
          <IconButton label="Back" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <span className="w-11 shrink-0" aria-hidden />
          <div className="flex-1 min-w-0 flex items-center justify-center gap-2">
            <SpotrFace size={30} mood={face} className="shrink-0" />
            <span className="text-[16px] font-bold text-ink">Spotr</span>
          </div>
          {msgs.length > 0 ? (
            <IconButton label="New chat" onClick={() => !busy && !typing && (play('remove'), setMsgs(() => []))}>
              <SquarePen size={20} />
            </IconButton>
          ) : (
            <span className="w-11 shrink-0" aria-hidden />
          )}
          <IconButton label="Spotr settings" onClick={() => (play('select'), setSettings(true))}>
            <Settings2 size={20} />
          </IconButton>
        </div>
      </header>

      <div ref={list} onScroll={(e) => (atBottom.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 80)} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-2 pb-4">
        {ENDPOINT && !user && !authKnown ? (
          <div className="h-full flex items-center justify-center" aria-busy>
            <SpotrFace size={84} mood="roam" />
          </div>
        ) : !ENDPOINT || !user ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <SpotrFace size={84} mood="roam" />
            <div className="display text-[22px] text-ink mt-4">{!ENDPOINT ? 'Chat is off' : 'Sign in to chat'}</div>
            <p className="text-[14.5px] text-muted mt-2 max-w-[280px] leading-relaxed">{!ENDPOINT ? 'Spotr’s chat isn’t switched on for this app yet.' : 'Spotr answers from your own logged numbers, so it needs your account.'}</p>
            {ENDPOINT && (
              <Button kind="primary" className="mt-5" onClick={() => (close(), setTimeout(() => setUI({ tab: 'you' }), 0))}>
                Go to sign in
              </Button>
            )}
          </div>
        ) : !msgs.length && !typing ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 fade-in">
            <SpotrFace size={84} mood={face} />
            <p className="text-[15px] text-muted mt-4 max-w-[260px] leading-relaxed">Ask me about your training, food or recovery.</p>
          </div>
        ) : (
          <div className="min-h-full flex flex-col justify-end">
            {msgs.map((m, i) => {
              const gap = i > 0 && msgs[i - 1].role !== m.role;
              return m.role === 'user' ? (
                <div key={i} className={cx('self-end max-w-[82%] px-4 py-2.5 rounded-[22px] bg-accent text-on-accent text-[15.5px] leading-snug whitespace-pre-wrap break-words msg-in', gap ? 'mt-5' : i > 0 && 'mt-1.5')}>
                  {m.text}
                </div>
              ) : (
                <div key={i} className={cx('self-start w-full flex flex-col items-start', gap ? 'mt-5' : i > 0 && 'mt-2.5')}>
                  <p className="max-w-[92%] text-[15.5px] leading-relaxed text-ink whitespace-pre-wrap break-words msg-in">{m.text}</p>
                  {m.changes && <Changes lines={m.changes.lines} undone={m.changes.undone} onUndo={undoers.has(m.changes.id) ? () => undo(i, 'changes') : undefined} />}
                  {m.confirm && (
                    <div className="mt-2.5 w-full max-w-[92%] rounded-[16px] bg-sunk px-4 py-3 msg-in">
                      {m.confirm.state === 'ask' ? (
                        <>
                          {m.confirm.actions.map((a, k) => (
                            <p key={k} className="text-[14.5px] font-semibold text-ink leading-snug">
                              {askText(a)}
                            </p>
                          ))}
                          <div className="mt-3 flex justify-end gap-2">
                            <Button kind="ghost" size="sm" onClick={() => answer(i, false)}>
                              Keep
                            </Button>
                            <Button kind="danger" size="sm" onClick={() => answer(i, true)}>
                              {m.confirm.actions.some((a) => a.type === 'delete_workout') ? 'Delete' : 'Remove'}
                            </Button>
                          </div>
                        </>
                      ) : m.confirm.state === 'kept' ? (
                        <p className="text-[14px] text-muted">Kept as it is.</p>
                      ) : (
                        m.confirm.result && <Changes bare lines={m.confirm.result.lines} undone={m.confirm.result.undone} onUndo={undoers.has(m.confirm.result.id) ? () => undo(i, 'confirm') : undefined} />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {typing && (
              <div className={cx('self-start flex gap-1.5 py-2', msgs.length > 0 && 'mt-4')} aria-label="Spotr is typing">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="w-2 h-2 rounded-full bg-dim animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {ENDPOINT && user && !premium && (
        <div className="shrink-0 bg-ground px-4 pt-2 pb-safe">
          <div className="pb-3">
            <PremiumLock title="Spotr chat comes with a plan" text={`Chat and talk with Spotr, up to ${CHAT_PER_DAY} messages a day. His tips are always on.`} />
          </div>
        </div>
      )}
      {ENDPOINT && user && premium && (
        <div className="shrink-0 bg-ground px-3 pt-2 pb-safe">
          <div className="flex items-end gap-2 pb-2.5">
            <textarea
              ref={input}
              aria-label="Message Spotr"
              rows={1}
              value={q}
              maxLength={1000}
              autoCapitalize="sentences"
              enterKeyHint="send"
              placeholder="Message Spotr"
              onChange={(e) => {
                setQ(e.target.value);
                const t = e.target;
                t.style.height = 'auto';
                t.style.height = `${Math.min(120, t.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  typed();
                }
              }}
              className="flex-1 min-h-[44px] max-h-[120px] px-4 py-[11px] rounded-[22px] bg-sunk border border-rule text-[15px] leading-[20px] text-ink placeholder:text-dim outline-none focus:border-accent resize-none"
            />
            {!q.trim() && !busy && canTalk() ? (
              <MicButton onClick={() => (play('select'), input.current?.blur(), setTalking(true))} />
            ) : (
              <button aria-label="Send" onClick={typed} disabled={!q.trim() || busy} className="btn w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0 disabled:opacity-40">
                <ArrowUp size={21} strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>
      )}
      <SpotrSettings open={settings} onOpenChange={setSettings} />
      <VoiceMode
        open={talking}
        onClose={() => setTalking(false)}
        ask={(t, alts) => send(t, true, alts)}
        pending={() => pendingAt() >= 0}
        answer={(yes) => {
          const i = pendingAt();
          if (i < 0) return 'There’s nothing waiting for an answer.';
          answer(i, yes);
          return yes ? 'Done.' : 'Okay, I’ve left it as it is.';
        }}
      />
    </div>
  );
}

/** What Spotr changed, one quiet line each, with one Undo for the lot. */
function Changes({ lines, undone, onUndo, bare }: { lines: Outcome[]; undone: boolean; onUndo?: () => void; bare?: boolean }) {
  return (
    <div className={cx(bare ? '' : 'mt-2.5 w-full max-w-[92%] rounded-[16px] bg-sunk px-4 py-3 msg-in')}>
      <ul className="flex flex-col gap-1.5">
        {lines.map((l, k) => (
          <li key={k} className={cx('flex items-start gap-2 text-[14px] leading-snug', undone ? 'text-dim line-through decoration-1' : l.ok ? 'text-ink' : 'text-muted')}>
            {l.ok ? <Check size={16} strokeWidth={2.6} className={cx('mt-[2px] shrink-0', undone ? 'text-dim' : 'text-accent-ink')} /> : <Minus size={16} className="mt-[2px] shrink-0 text-dim" />}
            <span className="min-w-0">{l.text}</span>
          </li>
        ))}
      </ul>
      {(undone || (onUndo && lines.some((l) => l.ok))) && (
        <div className="mt-2 flex justify-end">
          {undone ? (
            <span className="text-[13px] font-semibold text-dim">Undone</span>
          ) : (
            <button onClick={onUndo} className="btn h-8 -mr-2 px-2 text-[13px] font-semibold text-accent-ink">
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
