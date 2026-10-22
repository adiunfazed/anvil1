import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Camera, ChevronRight, Image as ImageIcon, Info, Lock, MessageCircle, ScanLine } from 'lucide-react';
import { dayGoal, dayTotals, dayXP } from '../lib/nutrition';
import { useFood, useTargets } from '../store/food';
import { processQueue, retryScan, startScan, useScans, type ScanRecord } from '../store/scans';
import { useToday } from '../ui/useToday';
import { scanTitle, useBlobUrl } from './Scan';
import { allInsights, topInsights, type CoachAction, type Insight } from '../lib/coach';
import { coachContext } from '../lib/coachContext';
import { idToken, onAuth, type AuthUser } from '../store/sync';
import { buildRecords } from '../lib/records';
import { alive, dismiss, lookupExercise, useStore } from '../store/store';
import { Button, Card, cx, IconButton, Screen, Sheet, toast } from '../ui/kit';
import { SpotrMark } from '../ui/marks';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { getUI, setUI, useUI } from '../ui/uiState';
import { beginWorkout } from './Train';
import { today } from '../lib/programs';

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

/** The coach's current tips (shared by the header button and the panel). */
function useInsights() {
  const s = useStore((x) => x);
  const book = useMemo(() => buildRecords(s.workouts), [s.workouts]);
  const entries = useFood();
  const tg = useTargets(s.profile);
  const clock = useClock();
  const today = useToday();
  const insights = useMemo(
    () =>
      topInsights(
        { workouts: s.workouts, templates: alive(s.templates), settings: s.settings, profile: s.profile, body: s.body, records: book, lookup: lookupExercise, food: { entries, targets: { kcal: tg.kcal, protein: tg.protein } } },
        s.dismissed,
      ),
    [s.workouts, s.templates, s.settings, s.profile, s.body, book, s.dismissed, entries, tg.kcal, tg.protein, Math.floor(clock / 9e5), today],
  );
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
      {!hidden && <Bubble dot={!!insight} onTap={() => setUI({ spotr: true })} />}
      <SpotrPanel insights={insights} book={book} />
    </>
  );
}

/** Spotr's button in the Train header (the floating button is there too). */
export function SpotrButton() {
  const { insight } = useInsights();
  return (
    <button
      aria-label={insight ? 'Open Spotr, you have a tip' : 'Open Spotr'}
      onClick={() => (play('select'), setUI({ spotr: true }))}
      className="btn relative w-10 h-10 rounded-[12px] bg-sunk border border-rule text-accent flex items-center justify-center"
    >
      <SpotrMark size={24} />
      {insight && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-accent ring-[3px] ring-ground" />}
    </button>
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

/** Floating Spotr button. Drag it anywhere; it snaps to the nearest side and stays there. */
function Bubble({ dot, onTap }: { dot: boolean; onTap: () => void }) {
  const [pos, setPos] = useState(loadPos);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const size = 48;
  const maxBottom = () => window.innerHeight - 140;
  const left = drag ? drag.x - size / 2 : pos.side === 'left' ? 16 : undefined;
  const right = drag ? undefined : pos.side === 'right' ? 16 : undefined;
  const bottom = drag ? window.innerHeight - drag.y - size / 2 : pos.bottom;
  return (
    <button
      aria-label={dot ? 'Spotr, you have a tip' : 'Spotr'}
      className="fixed z-[41] rounded-[16px] bg-surface text-accent shadow-[0_10px_30px_-8px_rgb(0_0_0/0.55)] ring-1 ring-rule-strong flex items-center justify-center touch-none select-none"
      style={{ width: size, height: size, left, right, bottom: drag ? bottom : `calc(${bottom}px + env(safe-area-inset-bottom))`, transition: drag ? 'none' : 'left 200ms, right 200ms, bottom 200ms' }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const st = start.current;
        if (!st) return;
        if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) st.moved = true;
        if (st.moved) setDrag({ x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e) => {
        const moved = start.current?.moved;
        start.current = null;
        if (moved) {
          const next = { side: e.clientX < window.innerWidth / 2 ? 'left' : 'right', bottom: Math.round(Math.min(maxBottom(), Math.max(84, window.innerHeight - e.clientY - size / 2))) } as const;
          setPos(next);
          try {
            localStorage.setItem(POS_KEY, JSON.stringify(next));
          } catch {}
        } else onTap();
        setDrag(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
    >
      <SpotrMark size={28} />
      {dot && <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-accent ring-[3px] ring-ground" />}
    </button>
  );
}

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

function SpotrPanel({ insights, book }: { insights: Insight[]; book: ReturnType<typeof buildRecords> }) {
  const open = useUI((u) => u.spotr);
  const s = useStore((x) => x);
  const [why, setWhy] = useState(false);
  const chat = useUI((u) => u.spotrChat);
  const setChat = (v: boolean) => setUI(v ? { spotrChat: true } : { spotrChat: false, chatAsk: null });
  const [pick, setPick] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  useEffect(() => onAuth(setUser), []);
  useEffect(() => setWhy(false), [insights[0]?.id]);
  // scans still in progress, or finished but not opened yet (there is no scan history)
  const pending = useScans().filter((r) => r.status !== 'done' || !r.seen);
  const entries = useFood();
  const today = useToday();
  const tg = useTargets(s.profile);
  const current = { kcal: tg.kcal, protein: tg.protein };
  const food = dayTotals(entries, today);
  const goal = dayGoal(entries, today, current);
  const xpToday = dayXP(entries, today, current).total;
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) void processQueue();
  }, [open]);
  const onPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const id = await startScan(f);
      if (!navigator.onLine) toast('Saved. It’ll be analysed when you’re connected.');
      setUI({ scanId: id });
    } catch {
      toast('That photo couldn’t be opened. Try another.');
    }
  };

  const act = (a: CoachAction) => {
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
      case 'open-progress':
        setUI({ tab: 'progress', progressSeg: 'overview' });
        break;
      case 'open-body':
        setUI({ bodySheet: true });
        break;
      case 'open-exercise':
        setUI({ exerciseId: a.exerciseId });
        break;
      case 'open-food':
        setUI({ foodDay: true });
        break;
      case 'open-detail':
        setUI({ detailWork: true });
        break;
    }
  };

  return (
    <>
    <Sheet open={open} onOpenChange={(v) => setUI({ spotr: v })} title={<span className="flex items-center gap-2"><SpotrMark size={22} className="text-accent" /> Spotr</span>} tall>
      {ENDPOINT ? (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => (play('select'), user ? setPick(true) : toast('Sign in to scan photos'))} className="btn flex items-center gap-3 p-3.5 rounded-[14px] bg-sunk border border-rule text-left">
            <ScanLine size={22} className="shrink-0 text-accent" />
            <span className="min-w-0">
              <span className="block text-[15px] font-bold text-ink">Scan</span>
              <span className="block text-[12px] text-muted leading-tight">Food or physique</span>
            </span>
          </button>
          <button onClick={() => (play('select'), setChat(true))} className="btn flex items-center gap-3 p-3.5 rounded-[14px] bg-sunk border border-rule text-left">
            <MessageCircle size={22} className="shrink-0 text-accent" />
            <span className="min-w-0">
              <span className="block text-[15px] font-bold text-ink">Chat</span>
              <span className="block text-[12px] text-muted leading-tight">Ask anything</span>
            </span>
          </button>
        </div>
      ) : (
        <p className="text-[14px] text-dim mb-1">Chat and scanning aren’t switched on for this app yet. The tips below work offline.</p>
      )}

      <button onClick={() => (play('select'), setUI({ foodDay: true }))} className="btn mt-3 w-full flex flex-col gap-2.5 p-3.5 rounded-[14px] bg-sunk border border-rule text-left">
        <span className="w-full flex items-center gap-2">
          <span className="flex-1 text-[13px] font-semibold text-muted">Food today</span>
          {xpToday > 0 && <span className="text-[12px] font-bold text-accent-ink num">+{xpToday} XP</span>}
          <ChevronRight size={18} className="text-dim shrink-0" />
        </span>
        <MiniBar label="kcal" v={food.kcal} target={goal.kcal} />
        <MiniBar label="g protein" v={food.protein} target={goal.protein} />
      </button>

      <div className="mt-4">
        {insights.length ? (
          <Card tone="sunk" className="px-4 pt-3 pb-1">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[13px] font-semibold text-muted">{greeting(s.profile.name)}</span>
              <button aria-label={why ? 'Hide why' : 'Why am I seeing these?'} aria-pressed={why} onClick={() => (play('select'), setWhy((v) => !v))} className={cx('w-8 h-8 -mr-1.5 rounded-full flex items-center justify-center', why ? 'text-accent-ink' : 'text-muted')}>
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
                  <Button kind="ghost" size="sm" className="!px-2.5 !text-muted" onClick={() => (play('remove'), dismiss(i.id, i.cooldownDays))}>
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

      {pending.length > 0 && (
        <div className="mt-5">
          <div className="text-[13px] font-semibold text-muted mb-1.5">Scans</div>
          <div className="divide-y divide-rule">
            {pending.map((r) => (
              <ScanRow key={r.id} r={r} />
            ))}
          </div>
        </div>
      )}

      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPicked} />
      <input ref={gal} type="file" accept="image/*" className="hidden" onChange={onPicked} />
    </Sheet>
    <Sheet open={pick} onOpenChange={setPick} title="Scan">
      <p className="text-[14px] text-muted mb-4">A plate of food, or a progress photo. Spotr works out which.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button kind="primary" size="lg" onClick={() => (back(), setTimeout(() => cam.current?.click(), 50))}>
          <Camera size={19} /> Camera
        </Button>
        <Button size="lg" onClick={() => (back(), setTimeout(() => gal.current?.click(), 50))}>
          <ImageIcon size={19} /> Gallery
        </Button>
      </div>
      <p className="text-[12px] text-dim mt-4 flex items-center gap-1.5">
        <Lock size={11} className="shrink-0" /> Location data is removed before upload. Photos are kept only on this phone.
      </p>
    </Sheet>
    <SpotrChat open={chat} onOpenChange={setChat} book={book} />
    </>
  );
}

// ---------- chat ----------

const SUGGESTIONS = ['What should I eat to hit my protein today?', 'How do I break a plateau on bench?', 'What should I train today?', 'How do I stay consistent with the gym?'];

/** "Good evening, Aditya" */
function greeting(name: string | null | undefined, now = new Date()): string {
  const h = now.getHours();
  const part = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

/** Questions to start a chat with, from what's going on today. */
function suggestionsFor(insights: Insight[], plannedToday: string | null): string[] {
  const out: string[] = [];
  for (const i of insights) {
    if (i.id.startsWith('food:none') || i.id.startsWith('food:never')) out.push('Here’s what I’ve eaten today. Am I on track?');
    else if (i.id.startsWith('food:protein:')) out.push('How do I close my protein gap tonight?');
    else if (i.id.startsWith('session:')) out.push('How did today’s session go compared to last time?');
    else if (i.id.startsWith('growth:') || i.id.startsWith('neglect:') || i.id.startsWith('balance:')) out.push('Which muscles am I under-training?');
    else if (i.id.startsWith('stall:')) out.push('How do I break my plateau?');
  }
  if (plannedToday) out.push(`Coach me through today’s ${plannedToday}`);
  out.push('How is my overall progress? What should I fix first?');
  return [...new Set([...out, ...SUGGESTIONS])].slice(0, 4);
}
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
  const food = useFood();
  const tg = useTargets(s.profile);
  const coachIn = () => ({ workouts: s.workouts, templates: alive(s.templates), settings: s.settings, profile: s.profile, body: s.body, records: book, lookup: lookupExercise, food: { entries: food, targets: { kcal: tg.kcal, protein: tg.protein } } });
  // what Spotr would flag right now: the chat raises the same things
  const notes = () => allInsights(coachIn()).slice(0, 6).map((i) => i.text);
  const starters = useMemo(() => {
    const tdy = today(s.settings.schedule, alive(s.templates), s.workouts);
    const planned = tdy.kind === 'train' && !tdy.doneToday ? alive(s.templates).find((t) => t.id === tdy.templateId)?.name ?? null : null;
    return suggestionsFor(topInsights(coachIn(), {}), planned);
  }, [s.workouts, s.templates, food, tg.kcal, tg.protein]);
  // a question handed over from elsewhere (e.g. the food day): send it once signed in
  useEffect(() => {
    const ask = getUI().chatAsk;
    if (ask && user) {
      setUI({ chatAsk: null });
      void send(ask);
    }
  }, [user]);
  // keep the newest message in view by scrolling the list itself (never the page)
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, h]);

  const send = async (raw?: string) => {
    const text = (raw ?? q).trim().slice(0, 1000);
    if (!text || busy || !ENDPOINT) return;
    const next = [...msgs, { role: 'user' as const, text }];
    setMsgs(() => next);
    setQ('');
    setBusy(true);
    play('select');
    let reply: string;
    try {
      const token = await idToken();
      if (!token) throw Object.assign(new Error('signed out'), { auth: true });
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ context: coachContext(s.profile, s.settings, s.workouts, alive(s.templates), s.body, book, { entries: food, targets: { kcal: tg.kcal, protein: tg.protein } }, Date.now(), notes()), messages: next.slice(-10) }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok) reply = typeof data.reply === 'string' && data.reply.trim() ? clean(data.reply) : 'I don’t have an answer for that.';
      else if (typeof data.reply === 'string') reply = data.reply;
      else if (res.status === 401) reply = 'Your sign-in needs refreshing. Sign out and back in, then try again.';
      else if (res.status === 403) reply = 'The coach server doesn’t recognise this app’s address yet (check ALLOWED_ORIGINS on the worker).';
      else if (res.status === 500) reply = 'The coach server isn’t fully set up yet (missing key or project id on the worker).';
      else reply = 'I couldn’t reach the coach. Try again in a moment.';
    } catch (e: any) {
      reply = e?.auth ? 'Sign in to chat with Spotr.' : navigator.onLine ? 'I couldn’t reach the coach. Try again in a moment.' : 'You’re offline. Chat needs a connection.';
    }
    setMsgs((m) => [...m, { role: 'assistant', text: String(reply).slice(0, 4000) }]);
    setBusy(false);
    play('tick');
  };

  return (
    <div className="flex flex-col bg-ground" style={{ height: h ? `${h}px` : '100dvh' }}>
      <header className="shrink-0 pt-safe border-b border-rule">
        <div className="flex items-center gap-3 px-2 h-14">
          <IconButton label="Back" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <span className="w-9 h-9 rounded-[11px] bg-accent/12 text-accent flex items-center justify-center shrink-0">
            <SpotrMark size={20} />
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-[16px] font-bold text-ink leading-tight">Spotr</div>
            <div className="text-[12px] text-dim leading-tight">{busy ? 'Thinking…' : 'Training, food and habits'}</div>
          </div>
          {msgs.length > 0 && (
            <button onClick={() => (play('remove'), setMsgs(() => []))} className="btn h-9 px-3 rounded-full text-[13px] font-semibold text-muted">
              Clear
            </button>
          )}
        </div>
      </header>

      <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        {!user ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="text-[17px] font-bold text-ink">Sign in to chat</div>
            <p className="text-[14px] text-muted mt-1.5 max-w-[280px]">Spotr answers from your own logged numbers, so it needs your account.</p>
            <Button kind="primary" className="mt-4" onClick={() => (close(), setTimeout(() => (setUI({ spotr: false, tab: 'you' })), 0))}>
              Go to sign in
            </Button>
          </div>
        ) : msgs.length === 0 ? (
          <div className="h-full flex flex-col justify-end">
            <p className="text-[14px] text-muted mb-3 px-1">Ask anything about training, food, recovery or habits. Try:</p>
            <div className="flex flex-col items-start gap-2">
              {starters.map((x) => (
                <button key={x} onClick={() => send(x)} className="btn max-w-full px-4 py-2.5 rounded-[14px] border border-rule bg-surface text-[14px] font-semibold text-ink text-left">
                  {x}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {msgs.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="self-end max-w-[82%] px-4 py-2.5 rounded-[18px] rounded-br-[6px] bg-accent text-on-accent text-[15px] leading-snug whitespace-pre-wrap break-words">
                  {m.text}
                </div>
              ) : (
                <div key={i} className="self-start flex items-end gap-2 max-w-[88%]">
                  <span className="w-7 h-7 rounded-full bg-accent/12 text-accent flex items-center justify-center shrink-0 mb-0.5">
                    <SpotrMark size={15} />
                  </span>
                  <div className="px-4 py-2.5 rounded-[18px] rounded-bl-[6px] bg-surface border border-rule text-ink text-[15px] leading-relaxed whitespace-pre-wrap break-words">{m.text}</div>
                </div>
              ),
            )}
            {busy && (
              <div className="self-start flex items-end gap-2">
                <span className="w-7 h-7 rounded-full bg-accent/12 text-accent flex items-center justify-center shrink-0">
                  <SpotrMark size={15} />
                </span>
                <div className="px-4 py-3.5 rounded-[18px] rounded-bl-[6px] bg-surface border border-rule flex gap-1.5" aria-label="Spotr is typing">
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

function ScanRow({ r }: { r: ScanRecord }) {
  const img = useBlobUrl(r.image);
  const sub = r.status === 'failed' ? 'Tap to try again' : r.status === 'queued' ? 'Will analyse when you’re online' : r.status === 'working' ? 'Takes a few seconds' : 'Tap to see it';
  return (
    <button
      onClick={() => {
        play('select');
        if (r.status === 'failed') void retryScan(r.id);
        setUI({ scanId: r.id });
      }}
      className="w-full flex items-center gap-3 py-2.5 text-left active:bg-sunk"
    >
      <span className="w-12 h-12 rounded-[10px] overflow-hidden bg-sunk shrink-0">{img && <img src={img} alt="" className="w-full h-full object-cover" />}</span>
      <span className="flex-1 min-w-0">
        <span className={cx('block text-[14px] font-semibold truncate', r.status === 'done' ? 'text-accent-ink' : 'text-ink')}>{scanTitle(r)}</span>
        <span className="block text-[12px] text-dim truncate">{sub}</span>
      </span>
      <ChevronRight size={17} className="text-dim shrink-0" />
    </button>
  );
}

function MiniBar({ label, v, target }: { label: string; v: number; target: number | null }) {
  return (
    <span className="w-full block">
      <span className="flex items-baseline justify-between text-[14px]">
        <b className="text-ink num">
          {v.toLocaleString('en-IN')}
          <span className="text-muted font-semibold">{target ? ` / ${target.toLocaleString('en-IN')}` : ''}</span>
        </b>
        <span className="text-[12px] text-muted">{label}</span>
      </span>
      {target ? (
        <span className="mt-1.5 block h-1.5 rounded-full bg-surface overflow-hidden">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(2, Math.min(1, v / target) * 100)}%` }} />
        </span>
      ) : null}
    </span>
  );
}
