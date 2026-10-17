import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Info } from 'lucide-react';
import { topInsight, type CoachAction } from '../lib/coach';
import { coachContext } from '../lib/coachContext';
import { idToken, onAuth, type AuthUser } from '../store/sync';
import { buildRecords } from '../lib/records';
import { alive, dismiss, lookupExercise, useStore } from '../store/store';
import { Button, Card, cx, Sheet } from '../ui/kit';
import { SpotrMark } from '../ui/marks';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { beginWorkout } from './Train';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;

export function Spotr() {
  const s = useStore((x) => x);
  const ui = useUI((u) => u);
  const book = useMemo(() => buildRecords(s.workouts), [s.workouts]);
  const insight = useMemo(
    () => topInsight({ workouts: s.workouts, templates: alive(s.templates), settings: s.settings, profile: s.profile, body: s.body, records: book, lookup: lookupExercise }, s.dismissed),
    [s.workouts, s.templates, s.settings, s.profile, s.body, book, s.dismissed],
  );
  // in the runner Spotr lives in the header so it can never cover the set table
  const hideBubble = ui.tab !== 'train' || ui.handsFree || !!ui.builderId || !!ui.summaryId || (ui.runner && !!s.active);
  return (
    <>
      {!hideBubble && <Bubble dot={!!insight} bottom={92} onTap={() => setUI({ spotr: true })} />}
      <SpotrPanel insight={insight} book={book} />
    </>
  );
}

/** Draggable anywhere; snaps back home on release. A tap (no real drag) opens the panel. */
function Bubble({ dot, bottom, onTap }: { dot: boolean; bottom: number; onTap: () => void }) {
  const [d, setD] = useState({ x: 0, y: 0, dragging: false });
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  return (
    <button
      aria-label={dot ? 'Spotr — you have a tip' : 'Spotr'}
      className="fixed z-[41] w-10 h-10 rounded-[14px] bg-surface text-accent shadow-[0_10px_30px_-8px_rgb(0_0_0/0.6)] ring-1 ring-rule-strong flex items-center justify-center touch-none"
      style={{ right: 16, bottom: `calc(${bottom}px + env(safe-area-inset-bottom))`, transform: `translate(${d.x}px, ${d.y}px)`, transition: d.dragging ? 'none' : 'transform 220ms cubic-bezier(.2,.9,.3,1.2)' }}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const st = start.current;
        if (!st) return;
        const dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (!st.moved && Math.hypot(dx, dy) > 8) st.moved = true;
        if (st.moved) setD({ x: dx, y: dy, dragging: true });
      }}
      onPointerUp={() => {
        const moved = start.current?.moved;
        start.current = null;
        setD({ x: 0, y: 0, dragging: false });
        if (!moved) {
          play('select');
          onTap();
        }
      }}
      onPointerCancel={() => {
        start.current = null;
        setD({ x: 0, y: 0, dragging: false });
      }}
    >
      <SpotrMark size={26} />
      {dot && <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-accent ring-[3px] ring-ground" />}
    </button>
  );
}


interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

function SpotrPanel({ insight, book }: { insight: ReturnType<typeof topInsight>; book: ReturnType<typeof buildRecords> }) {
  const open = useUI((u) => u.spotr);
  const s = useStore((x) => x);
  const [why, setWhy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  useEffect(() => onAuth(setUser), []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [msgs, busy]);
  useEffect(() => setWhy(false), [insight?.id]);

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
    }
  };

  const ask = async () => {
    const text = q.trim();
    if (!text || busy || !ENDPOINT) return;
    const next = [...msgs, { role: 'user' as const, text }];
    setMsgs(next);
    setQ('');
    setBusy(true);
    try {
      const token = await idToken();
      if (!token) throw new Error('signed out');
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ context: coachContext(s.profile, s.settings, s.workouts, alive(s.templates), s.body, book), messages: next.slice(-10) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsgs((m) => [...m, { role: 'assistant', text: data.reply ?? (res.status === 401 ? 'Sign in again to keep chatting.' : 'I couldn’t reach the coach server. Try again in a moment.') }]);
        return;
      }
      setMsgs((m) => [...m, { role: 'assistant', text: String(data.reply ?? '').slice(0, 2000) || "I don't have an answer for that." }]);
    } catch {
      setMsgs((m) => [...m, { role: 'assistant', text: navigator.onLine ? 'I couldn’t reach the coach server. Try again in a moment.' : 'You’re offline. Chat needs a connection — the tip above still works offline.' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(v) => setUI({ spotr: v })} title={<span className="flex items-center gap-2"><SpotrMark size={22} className="text-accent" /> Spotr</span>}>
      {insight ? (
        <Card tone="sunk" className="p-4">
          <p className="text-[15px] font-semibold text-ink leading-snug">{insight.text}</p>
          {why && <p className="text-[13px] text-dim mt-2">Based on: {insight.basis}</p>}
          <div className="mt-4 flex items-center gap-2">
            {insight.action && (
              <Button kind="primary" className="flex-1" onClick={() => act(insight.action!)}>
                {insight.action.label}
              </Button>
            )}
            <Button kind="ghost" className={cx(!insight.action && 'flex-1')} onClick={() => dismiss(insight.id, insight.cooldownDays)}>
              Not now
            </Button>
            {!why && (
              <button aria-label="Why am I seeing this?" onClick={() => setWhy(true)} className="w-10 h-10 rounded-full flex items-center justify-center text-muted">
                <Info size={18} />
              </button>
            )}
          </div>
        </Card>
      ) : (
        <p className="text-[15px] text-muted">Nothing to flag right now. When your sessions show something worth acting on, it shows up here.</p>
      )}

      <div className="mt-5">
        {ENDPOINT && !user ? (
          <div className="rounded-[14px] bg-sunk p-4">
            <div className="text-[15px] font-semibold text-ink">Chat with Spotr</div>
            <p className="text-[14px] text-muted mt-1">Sign in to ask questions about your training. Spotr only sees your own numbers.</p>
            <Button className="mt-3" size="sm" onClick={() => (back(), setUI({ tab: 'you' }))}>
              Sign in
            </Button>
          </div>
        ) : ENDPOINT ? (
          <>
            <div className="flex flex-col gap-2">
              {msgs.length === 0 && <p className="text-[14px] text-dim">Ask about form, swaps, or what to do today.</p>}
              {msgs.map((m, i) => (
                <div key={i} className={cx('max-w-[85%] px-4 py-3 rounded-[14px] text-[15px] leading-snug', m.role === 'user' ? 'self-end bg-accent text-on-accent' : 'self-start bg-sunk text-ink')}>
                  {m.text}
                </div>
              ))}
              {busy && <div className="self-start px-3.5 py-2.5 rounded-[14px] bg-sunk text-dim text-[15px]">…</div>}
              <div ref={end} />
            </div>
            <div className="mt-3 flex gap-2">
              <input
                aria-label="Ask Spotr"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ask()}
                placeholder="Why is my bench stuck?"
                className="flex-1 h-11 px-4 rounded-[12px] bg-sunk border-2 border-transparent text-[15px] text-ink placeholder:text-dim outline-none focus:border-accent"
              />
              <button aria-label="Send" onClick={ask} disabled={!q.trim() || busy} className="btn w-10 h-10 rounded-[12px] btn-primary flex items-center justify-center disabled:opacity-40">
                <ArrowUp size={20} />
              </button>
            </div>
          </>
        ) : (
          <p className="text-[14px] text-dim">Chat isn’t switched on for this app yet. The tips above work offline.</p>
        )}
      </div>
    </Sheet>
  );
}
