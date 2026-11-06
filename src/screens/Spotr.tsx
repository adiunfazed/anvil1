import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ChevronRight, Compass, Info, MessageCircle } from 'lucide-react';
import { useFood, useTargets } from '../store/food';
import { useToday } from '../ui/useToday';
import { allInsights, topInsights, type CoachAction, type CoachInput, type Insight } from '../lib/coach';
import { greeting, opener, splitReply, typingMs } from '../lib/chat';
import { isTrainingDay, waterTarget } from '../lib/daily';
import { useSleep, useWater, useWaterGoal, waterOn } from '../store/daily';
import { coachContext } from '../lib/coachContext';
import { idToken, onAuth, type AuthUser } from '../store/sync';
import { buildRecords } from '../lib/records';
import { alive, dismiss, lookupExercise, useStore } from '../store/store';
import { Button, Card, cx, IconButton, Screen, Sheet } from '../ui/kit';
import { SpotrFace, type Mood } from '../ui/SpotrFace';
import { cueSpotr, hasSaid, hearCues, markSaid, nightNow, takeCue, tourState } from '../ui/spotrLive';
import { answerMood, heardMood, ideaFor, ShakeMeter, tipMood, TOUR_REPLY, wantsTour } from '../lib/spotrMood';
import { startTour, TOUR } from '../ui/Tour';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { getUI, setUI, useUI } from '../ui/uiState';
import { beginWorkout } from './Train';
import { today } from '../lib/programs';
import { dayKey } from '../lib/streak';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;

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

/** The coach's current tips (shared by the header button and the panel). */
function useInsights() {
  const s = useStore((x) => x);
  const book = useMemo(() => buildRecords(s.workouts), [s.workouts]);
  const inp = useCoachInput(book);
  const clock = useClock();
  const insights = useMemo(() => topInsights(inp, s.dismissed), [inp.workouts, inp.templates, inp.settings, inp.profile, inp.body, book, s.dismissed, inp.food, inp.water?.ml, inp.water?.target, inp.sleep, Math.floor(clock / 9e5)]);
  return { insights, insight: insights[0] ?? null, book };
}

export function Spotr() {
  const { insights, insight, book } = useInsights();
  const ui = useUI((u) => u);
  const active = useStore((x) => !!x.active);
  // on every tab; out of the way of full-screen flows (workout, camera, editors, summary)
  const hidden = ui.handsFree || !!ui.builderId || !!ui.summaryId || ui.splitWizard || (ui.runner && active) || ui.spotr || !!ui.scanId || ui.foodDay || ui.spotrChat || !!ui.cooldown;
  return (
    <>
      {!hidden && <Bubble insight={insight} onTap={() => setUI({ spotr: true })} />}
      <SpotrPanel insights={insights} book={book} />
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
function useReaction(): [Mood | null, (seq: [Mood, number][]) => void] {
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
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [react, setReact] = useReaction();
  const [say, setSay] = useState<Saying | null>(null);
  const s = useStore((x) => x);
  const [chatty, setChatty] = useState(false); // signed in and verified: the chat works
  useEffect(() => onAuth((u) => setChatty(!!u?.emailVerified)), []);
  const [angry, setAngry] = useState(false);
  const meter = useRef(new ShakeMeter());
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
  const left = drag ? drag.x - size / 2 : pos.side === 'left' ? 14 : undefined;
  const right = drag ? undefined : pos.side === 'right' ? 14 : undefined;
  const bottom = drag ? window.innerHeight - drag.y - size / 2 : pos.bottom;
  const mood: Mood = angry ? 'furious' : drag ? 'surprised' : touring ? (tourStep === TOUR.length - 1 ? 'playful' : 'listening') : (react ?? (say ? say.mood : nightNow(new Date(clock)) ? 'sleeping' : bored ? 'bored' : 'roam'));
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
          style={{ bottom: `calc(${pos.bottom + size + 6}px + env(safe-area-inset-bottom))`, ...(pos.side === 'right' ? { right: 14, borderBottomRightRadius: 6 } : { left: 14, borderBottomLeftRadius: 6 }) }}
        >
          <span className="block text-[14px] font-semibold text-ink leading-snug line-clamp-3">{say.text}</span>
        </button>
      )}
      <button
        aria-label={insight ? 'Spotr, you have a tip' : 'Spotr'}
        className="fixed z-[41] flex items-center justify-center touch-none select-none [filter:drop-shadow(0_8px_14px_rgb(0_0_0/0.35))]"
        style={{ width: size, height: size, left, right, bottom: drag ? bottom : `calc(${bottom}px + env(safe-area-inset-bottom))`, transition: drag ? 'none' : 'left 200ms, right 200ms, bottom 200ms' }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, y: e.clientY, moved: false };
          meter.current.reset();
        }}
        onPointerMove={(e) => {
          const st = start.current;
          if (!st) return;
          if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) st.moved = true;
          if (!st.moved) return;
          // stays fully on screen while carried
          setDrag({ x: Math.min(window.innerWidth - size / 2, Math.max(size / 2, e.clientX)), y: Math.min(window.innerHeight - size / 2, Math.max(size / 2, e.clientY)) });
          if (meter.current.feed(e.clientX, e.clientY, e.timeStamp) && !angry) {
            setAngry(true);
            try {
              navigator.vibrate?.([30, 40, 30]);
            } catch {}
          }
        }}
        onPointerUp={(e) => {
          const moved = start.current?.moved;
          start.current = null;
          if (angry) {
            setAngry(false);
            setReact([['furious', 2400], ['suspicious', 4600]]);
          } else if (moved) setReact([['happy', 2300]]);
          if (moved) {
            const next = { side: e.clientX < window.innerWidth / 2 ? 'left' : 'right', bottom: Math.round(Math.min(maxBottom(), Math.max(84, window.innerHeight - e.clientY - size / 2))) } as const;
            setPos(next);
            try {
              localStorage.setItem(POS_KEY, JSON.stringify(next));
            } catch {}
          } else open();
          setDrag(null);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
          setAngry(false);
        }}
      >
        <SpotrFace size={size} mood={mood} />
        {insight && !say && !touring && <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-ink ring-[3px] ring-ground" />}
      </button>
    </>
  );
}

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  /** short replies to tap (Spotr's opening message only) */
  replies?: string[];
}

function SpotrPanel({ insights, book }: { insights: Insight[]; book: ReturnType<typeof buildRecords> }) {
  const open = useUI((u) => u.spotr);
  const s = useStore((x) => x);
  const [why, setWhy] = useState(false);
  const [react, setReact] = useReaction();
  const chat = useUI((u) => u.spotrChat);
  const setChat = (v: boolean) => setUI(v ? { spotrChat: true } : { spotrChat: false, chatAsk: null });
  const act = (a: CoachAction) => {
    cueSpotr('happy');
    back();
    switch (a.kind) {
      case 'start-template': {
        const t = alive(s.templates).find((x) => x.id === a.templateId);
        if (t) beginWorkout(t);
        break;
      }
      case 'open-template':
        setUI({ builderId: a.templateId });
        break;
      case 'open-workouts':
        setUI({ tab: 'workouts', workoutsSeg: 'workouts' });
        break;
      case 'open-session':
        setUI({ summaryId: a.workoutId });
        break;
      case 'open-body':
        setUI({ bodySheet: true });
        break;
      case 'open-exercise':
        setUI({ exerciseId: a.exerciseId });
        break;
      case 'open-food':
        setUI(a.log ? { tab: 'body', bodySeg: 'today', logFood: dayKey(Date.now()) } : { tab: 'body', bodySeg: 'today' });
        break;
      case 'open-detail':
        setUI({ detailWork: true });
        break;
    }
  };

  return (
    <>
    <Sheet open={open} onOpenChange={(v) => setUI({ spotr: v })} title={<span className="flex items-center gap-2"><SpotrFace size={30} mood={react ?? (insights.length ? 'happy' : 'roam')} /> Spotr</span>} tall>
      {ENDPOINT ? (
        <button onClick={() => (play('select'), setChat(true))} className="btn w-full flex items-center gap-3 p-3.5 rounded-[14px] bg-sunk border border-rule text-left">
          <span className="w-10 h-10 rounded-[12px] bg-accent/12 text-accent flex items-center justify-center shrink-0">
            <MessageCircle size={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold text-ink">Talk to Spotr</span>
            <span className="block text-[12.5px] text-muted leading-tight">Training, food, recovery and habits</span>
          </span>
          <ChevronRight size={18} className="text-dim shrink-0" />
        </button>
      ) : (
        <p className="text-[14px] text-dim mb-1">Chat isn’t switched on for this app yet. The tips below work offline.</p>
      )}
      <button onClick={() => (play('select'), startTour())} className="btn w-full mt-2 flex items-center gap-3 p-3.5 rounded-[14px] bg-sunk border border-rule text-left">
        <span className="w-10 h-10 rounded-[12px] bg-accent/12 text-accent flex items-center justify-center shrink-0">
          <Compass size={20} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-ink">Show me around</span>
          <span className="block text-[12.5px] text-muted leading-tight">A one-minute tour of ANVIL’s main features</span>
        </span>
        <ChevronRight size={18} className="text-dim shrink-0" />
      </button>

      <div className="mt-4">
        {insights.length ? (
          <Card tone="sunk" className="px-4 pt-3 pb-1">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[13px] font-semibold text-muted">{greeting(s.profile.name)}</span>
              <button aria-label={why ? 'Hide why' : 'Why am I seeing these?'} aria-pressed={why} onClick={() => (play('select'), !why && setReact([['curious', 2600]]), setWhy((v) => !v))} className={cx('w-8 h-8 -mr-1.5 rounded-full flex items-center justify-center', why ? 'text-accent-ink' : 'text-muted')}>
                <Info size={17} />
              </button>
            </div>
            {insights.map((i, k) => (
              <div key={i.id} className={cx('py-3', k > 0 && 'border-t border-rule')}>
                <p className="text-[15px] font-semibold text-ink leading-snug">{i.text}</p>
                {why && <p className="text-[12px] text-dim mt-1.5">Based on: {i.basis}</p>}
                <div className="mt-2.5 flex items-center gap-2">
                  {i.action && (
                    <Button kind={k === 0 ? 'primary' : 'secondary'} size="sm" onClick={() => act(i.action!)}>
                      {i.action.label}
                    </Button>
                  )}
                  <Button kind="ghost" size="sm" className="!px-2.5 !text-muted" onClick={() => (play('remove'), setReact([['sad', 2600]]), dismiss(i.id, i.cooldownDays))}>
                    Not now
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        ) : (
          <p className="text-[15px] text-muted">Nothing to flag right now. When your sessions or food show something worth acting on, it shows up here.</p>
        )}
      </div>

    </Sheet>
    <SpotrChat open={chat} onOpenChange={setChat} book={book} />
    </>
  );
}

// ---------- chat ----------

let saved: Msg[] = []; // the conversation survives closing and reopening the chat (not app restarts)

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
function clean(t: string): string {
  return t
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function SpotrChat({ open, onOpenChange, book }: { open: boolean; onOpenChange: (v: boolean) => void; book: ReturnType<typeof buildRecords> }) {
  return (
    <Screen open={open} onOpenChange={onOpenChange} z={55}>
      {(close) => <ChatBody close={close} book={book} />}
    </Screen>
  );
}

function ChatBody({ close, book }: { close: () => void; book: ReturnType<typeof buildRecords> }) {
  const s = useStore((x) => x);
  const [msgs, setMsgsRaw] = useState<Msg[]>(saved);
  const setMsgs = (f: (m: Msg[]) => Msg[]) => setMsgsRaw((m) => (saved = f(m)));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const h = useVisibleHeight();
  useEffect(() => onAuth(setUser), []);
  const coachInput = useCoachInput(book);
  // what Spotr would flag right now: the chat raises the same things
  const notes = () => allInsights(coachInput).slice(0, 6).map((i) => i.text);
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
  /** Spotr's opening message: one thing that matters today and one question. */
  const open = async () => {
    const tdy = today(s.settings.schedule, alive(s.templates), s.workouts);
    const planned = tdy.kind === 'train' && !tdy.doneToday ? alive(s.templates).find((t) => t.id === tdy.templateId)?.name ?? null : null;
    const o = opener(topInsights(coachInput, s.dismissed, 1)[0] ?? null, s.profile.name, new Date(), planned);
    setTyping(true);
    setPhase('type');
    await wait(typingMs(o.text));
    if (!alive$.current) return;
    setTyping(false);
    setPhase(null);
    setAfter([['happy', 2800]]);
    setMsgs(() => [{ role: 'assistant', text: o.text, replies: o.replies }]);
    play('tick');
  };
  useEffect(() => {
    if (user && !msgs.length && !getUI().chatAsk) void open();
  }, [user]);
  // a question handed over from elsewhere (e.g. the food day): send it once signed in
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

  const send = async (raw?: string) => {
    const text = (raw ?? q).trim().slice(0, 1000);
    if (!text || busy || !ENDPOINT) return;
    // the tour is answered here, not by the coach server
    if (text === TOUR_REPLY) {
      startTour();
      return;
    }
    if (wantsTour(text)) {
      setMsgs((m) => [...m.map((x) => ({ role: x.role, text: x.text })), { role: 'user', text }]);
      setQ('');
      setTyping(true);
      setPhase('type');
      await wait(900);
      if (!alive$.current) return;
      setTyping(false);
      setPhase(null);
      setAfter([['excited', 2800]]);
      setMsgs((m) => [...m, { role: 'assistant', text: 'Happy to. I’ll walk you through the main parts of ANVIL, one at a time. It takes about a minute.', replies: [TOUR_REPLY] }]);
      play('tick');
      return;
    }
    const next: Msg[] = [...msgs.map((m) => ({ role: m.role, text: m.text })), { role: 'user', text }];
    setMsgs(() => next);
    setQ('');
    setBusy(true);
    setTyping(true);
    setPhase('wait');
    setAfter([]);
    const first = heardMood(text);
    if (first) setHeard([[first, first === 'furious' ? 2600 : 2300]]);
    play('select');
    let reply: string;
    let ok = false;
    let how: Mood = 'confused';
    try {
      const token = await idToken();
      if (!token) throw Object.assign(new Error('signed out'), { auth: true });
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ context: coachContext(s.profile, s.settings, s.workouts, alive(s.templates), s.body, book, coachInput.food, Date.now(), notes(), { water: coachInput.water, sleep: coachInput.sleep }), messages: next.slice(-10) }),
      });
      const data: any = await res.json().catch(() => ({}));
      ok = res.ok;
      if (res.ok) reply = typeof data.reply === 'string' && data.reply.trim() ? clean(data.reply) : 'I don’t have an answer for that.';
      else if (typeof data.reply === 'string') reply = data.reply;
      else if (res.status === 401) reply = 'Your sign-in needs refreshing. Sign out and back in, then try again.';
      else if (res.status === 403) reply = 'The coach server doesn’t recognise this app’s address yet (check ALLOWED_ORIGINS on the worker).';
      else if (res.status === 500) reply = 'The coach server isn’t fully set up yet (missing key or project id on the worker).';
      else reply = 'I couldn’t reach the coach. Try again in a moment.';
    } catch (e: any) {
      reply = e?.auth ? 'Sign in to chat with Spotr.' : navigator.onLine ? 'I couldn’t reach the coach. Try again in a moment.' : 'You’re offline. Chat needs a connection.';
      how = navigator.onLine ? 'confused' : 'uneasy';
    }
    if (alive$.current) setPhase('type');
    // like a person texting: a long answer arrives as a few short messages
    const parts = splitReply(String(reply).slice(0, 4000));
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) {
        setTyping(true);
        await wait(typingMs(parts[i]));
      }
      if (!alive$.current) return;
      setTyping(false);
      setMsgs((m) => [...m, { role: 'assistant', text: parts[i] }]);
      play('tick');
    }
    setPhase(null);
    setHeard([]); // the answer is here: react to it now
    setAfter([[ok ? answerMood(text, reply) : how, 5000]]);
    setBusy(false);
  };

  const lastSpotr = msgs.map((m) => m.role).lastIndexOf('assistant');
  return (
    <div className="flex flex-col bg-ground" style={{ height: h ? `${h}px` : '100dvh' }}>
      <header className="shrink-0 pt-safe border-b border-rule">
        <div className="flex items-center gap-3 px-2 h-14">
          <IconButton label="Back" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <SpotrFace size={38} mood={face} className="shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[16px] font-bold text-ink leading-tight">Spotr</div>
            <div className="text-[12px] text-dim leading-tight">{typing ? 'typing…' : 'Your coach'}</div>
          </div>
          {msgs.length > 0 && (
            <button disabled={busy || typing} onClick={() => (play('remove'), setMsgs(() => []), void open())} className="btn h-9 px-3 rounded-full text-[13px] font-semibold text-muted disabled:opacity-40">
              New chat
            </button>
          )}
        </div>
      </header>

      <div ref={list} onScroll={(e) => (atBottom.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 80)} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4">
        {!user ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="text-[17px] font-bold text-ink">Sign in to chat</div>
            <p className="text-[14px] text-muted mt-1.5 max-w-[280px]">Spotr answers from your own logged numbers, so it needs your account.</p>
            <Button kind="primary" className="mt-4" onClick={() => (close(), setTimeout(() => (setUI({ spotr: false, tab: 'you' })), 0))}>
              Go to sign in
            </Button>
          </div>
        ) : (
          <div className="min-h-full flex flex-col justify-end gap-1.5">
            {msgs.map((m, i) => {
              const nextSame = msgs[i + 1]?.role === m.role || (m.role === 'assistant' && i === msgs.length - 1 && typing);
              const last = i === msgs.length - 1;
              return m.role === 'user' ? (
                <div key={i} className={cx('self-end max-w-[80%] px-4 py-2.5 rounded-[20px] bg-accent text-on-accent text-[15px] leading-snug whitespace-pre-wrap break-words msg-in', !nextSame && 'rounded-br-[6px] mb-2')}>
                  {m.text}
                </div>
              ) : (
                <div key={i} className={cx('self-start w-full flex flex-col items-start', !nextSame && 'mb-2')}>
                  <div className="flex items-end gap-2 max-w-[86%]">
                    <SpotrFace size={28} mood={i === lastSpotr ? face : 'roam'} animate={!nextSame} className={cx('shrink-0', nextSame && 'invisible')} />
                    <div className={cx('px-4 py-2.5 rounded-[20px] bg-surface border border-rule text-ink text-[15px] leading-relaxed whitespace-pre-wrap break-words msg-in', !nextSame && 'rounded-bl-[6px]')}>{m.text}</div>
                  </div>
                  {last && !busy && !typing && m.replies && m.replies.length > 0 && (
                    <div className="mt-2.5 ml-9 flex flex-wrap gap-2 msg-in">
                      {m.replies.map((r) => (
                        <button key={r} onClick={() => send(r)} className="btn h-9 px-3.5 rounded-full border border-accent/50 text-accent-ink text-[14px] font-semibold">
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {typing && (
              <div className="self-start flex items-end gap-2 mb-2">
                <SpotrFace size={28} mood={face} className="shrink-0" />
                <div className="px-4 py-3.5 rounded-[20px] rounded-bl-[6px] bg-surface border border-rule flex gap-1.5" aria-label="Spotr is typing">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="w-2 h-2 rounded-full bg-dim animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {user && (
        <div className="shrink-0 border-t border-rule bg-ground px-3 pt-2.5 pb-safe">
          <div className="flex items-end gap-2 pb-2.5">
            <textarea
              ref={input}
              aria-label="Message Spotr"
              rows={1}
              value={q}
              maxLength={1000}
              placeholder="Message Spotr"
              onChange={(e) => {
                setQ(e.target.value);
                const t = e.target;
                t.style.height = 'auto';
                t.style.height = `${Math.min(120, t.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                  if (input.current) input.current.style.height = 'auto';
                }
              }}
              className="flex-1 min-h-[44px] max-h-[120px] px-4 py-[11px] rounded-[22px] bg-sunk border border-rule text-[15px] leading-[20px] text-ink placeholder:text-dim outline-none focus:border-accent resize-none"
            />
            <button
              aria-label="Send"
              onClick={() => {
                void send();
                if (input.current) input.current.style.height = 'auto';
              }}
              disabled={!q.trim() || busy}
              className="btn w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0 disabled:opacity-40"
            >
              <ArrowUp size={21} strokeWidth={2.6} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
