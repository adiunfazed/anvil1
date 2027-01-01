/**
 * Spotr inside a workout. It waits tucked against the right edge of the screen, half hidden,
 * reacting as you go (proud when you tick a set, celebrating a new record). Tap it, or pull it out,
 * and it opens a small card that starts from exactly where you are: the exercise, the set, your
 * rest, how today compares with last time. The quick questions fit that moment, and anything you
 * ask goes to the coach with the live session attached. Now and then it nudges you on its own (a
 * rest that ran long, halfway, every set done), once each, in a small bubble. Drag it up or down
 * to move it out of the way.
 */
import { useLapping } from '../ui/VictoryLap';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { splitReply, typingMs } from '../lib/chat';
import { clock, liveContext, liveNudge, liveOpening, liveState, type Chip, type Stage } from '../lib/liveSession';
import { answerMood, heardMood } from '../lib/spotrMood';
import type { Workout } from '../lib/types';
import { askCoach, ENDPOINT } from '../store/coachApi';
import { useNow, useRest } from '../store/rest';
import { useStore } from '../store/store';
import { cx } from '../ui/kit';
import { useLayer } from '../ui/nav';
import { play } from '../ui/sound';
import { SpotrFace, type Mood } from '../ui/SpotrFace';
import { useCoachContext, useReaction } from './Spotr';

// ---------- reactions from the rest of the workout screen ----------
const hearing = new Set<(m: Mood) => void>();
/** The workout screen tells Spotr something happened (a new record). */
export function liveCue(m: Mood) {
  for (const h of hearing) h(m);
}

// ---------- this session's conversation, kept while the workout runs ----------
interface Msg {
  role: 'user' | 'assistant';
  text: string;
  chips?: Chip[];
  at: number;
  /** Spotr's situational line on opening: replaced by the next one until you reply */
  opener?: boolean;
}
const CHAT = 'anvil:live-chat';
function loadChat(id: string): Msg[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAT) ?? 'null');
    return v && v.id === id && Array.isArray(v.msgs) ? v.msgs.filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string').slice(-30) : [];
  } catch {
    return [];
  }
}
function saveChat(id: string, msgs: Msg[]) {
  try {
    localStorage.setItem(CHAT, JSON.stringify({ id, msgs: msgs.slice(-30) }));
  } catch {}
}
const nudged = new Map<string, Set<string>>(); // workout id -> nudges already given

const Y_KEY = 'anvil:live-y';
const loadY = () => {
  try {
    const v = Number(localStorage.getItem(Y_KEY));
    return v > 0.15 && v < 0.85 ? v : 0.6;
  } catch {
    return 0.6;
  }
};
const FACE = 54;
const PEEK_GAP = 120e3; // nudges are rare: at most one every two minutes

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function LiveSpotr({ w, stage }: { w: Workout; stage: Stage }) {
  const unit = useStore((s) => s.settings.unit);
  const all = useStore((s) => s.workouts);
  const rest = useRest();
  const now = useNow(true, 1000);
  const st = useMemo(() => liveState(w, stage, rest, all, now), [w, stage, rest, all, now]);
  const context = useCoachContext();

  const [open, setOpen] = useState(false);
  const close = useLayer(open, setOpen);
  const [msgs, setMsgs] = useState<Msg[]>(() => loadChat(w.id));
  useEffect(() => saveChat(w.id, msgs), [msgs, w.id]);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState('');
  const [react, setReact] = useReaction();
  const [peek, setPeek] = useState<string | null>(null);
  const lastPeek = useRef(0);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  // reactions: a set ticked, a record
  const cueAt = useRef(0);
  useEffect(() => {
    const h = (m: Mood) => {
      cueAt.current = Date.now();
      setReact([[m, m === 'celebrate' ? 6000 : 4600]]);
    };
    hearing.add(h);
    return () => void hearing.delete(h);
  }, []);
  // a set ticked: a quick happy hop; the last set of the workout: proud
  const doneRef = useRef(st.done);
  useEffect(() => {
    // (a record's dance, cued by the same tick, wins over the hop)
    if (st.done > doneRef.current && Date.now() - cueAt.current > 1500) setReact(st.allDone ? [['proud', 5000]] : [['happy', 1300]]);
    doneRef.current = st.done;
  }, [st.done]);

  // nudges, each once per session, rarely
  useEffect(() => {
    if (open || peek) return;
    const said = nudged.get(w.id) ?? new Set<string>();
    nudged.set(w.id, said);
    const n = liveNudge(st, said, unit);
    if (!n || (n.key !== 'all' && Date.now() - lastPeek.current < PEEK_GAP)) return;
    said.add(n.key);
    lastPeek.current = Date.now();
    setPeek(n.text);
    play('tick');
  }, [now, open]);
  useEffect(() => {
    if (!peek) return;
    const id = setTimeout(() => setPeek(null), 7000);
    // touching anything else puts it away (it never blocks a set)
    const away = (e: Event) => !(e.target as Element)?.closest?.('[data-peek]') && setPeek(null);
    document.addEventListener('pointerdown', away, true);
    return () => (clearTimeout(id), document.removeEventListener('pointerdown', away, true));
  }, [peek]);

  // opening: Spotr starts from where you are right now (unless it just did)
  const show = () => {
    const said = peek;
    setPeek(null);
    play('select');
    const o = liveOpening(st, unit);
    if (said) o.text = said; // opened from a nudge: carry on from it
    setMsgs((m) => {
      const last = m[m.length - 1];
      if (last?.role === 'assistant' && !last.opener && Date.now() - last.at < 20e3) return m; // it just answered
      const kept = last?.opener ? m.slice(0, -1) : m; // an unanswered opener is out of date: replace it
      return [...kept.map(({ chips, ...x }) => x), { role: 'assistant', text: o.text, chips: o.chips, at: Date.now(), opener: true }];
    });
    setOpen(true);
  };

  const send = async (raw: string, label?: string) => {
    const text = raw.trim().slice(0, 1000);
    if (!text || busy || !ENDPOINT) return;
    const shown = label ?? text;
    const history: Msg[] = [...msgs.map(({ chips, opener, ...x }) => x), { role: 'user', text: shown, at: Date.now() }];
    setMsgs(history);
    setQ('');
    setBusy(true);
    setTyping(true);
    const first = heardMood(text);
    if (first) setReact([[first, 2400]]);
    play('select');
    // the coach sees the full question even when the chip shows a short label
    const ask = history.map((m, i) => ({ role: m.role, text: i === history.length - 1 ? text : m.text }));
    const r = await askCoach(context(liveContext(st, w, unit)), ask);
    const parts = splitReply(r.reply, 2);
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) {
        setTyping(true);
        await wait(typingMs(parts[i]));
      }
      if (!alive.current) return;
      setTyping(false);
      setMsgs((m) => [...m, { role: 'assistant', text: parts[i], at: Date.now() }]);
      play('tick');
    }
    setReact([[r.ok ? answerMood(text, r.reply) : r.fail === 'offline' ? 'uneasy' : 'confused', 4000]]);
    setBusy(false);
  };

  const mood: Mood = react ?? (busy ? 'thinking' : peek ? 'curious' : st.allDone || stage === 'cooldown' ? 'happy' : open ? 'listening' : 'roam');

  return (
    <>
      {!open && <Tucked mood={mood} peek={peek} onOpen={show} />}
      {open && <Card st={st} msgs={msgs} busy={busy} typing={typing} q={q} setQ={setQ} send={send} mood={mood} close={close} />}
    </>
  );
}

// ---------- tucked against the edge ----------

function Tucked({ mood, peek, onOpen }: { mood: Mood; peek: string | null; onOpen: () => void }) {
  const lapping = useLapping();
  const [y, setY] = useState(loadY);
  const [pull, setPull] = useState(0);
  const [dragY, setDragY] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number; mode: 'tap' | 'pull' | 'move' } | null>(null);
  // taps open on the click that follows (see the floating Spotr); drags and pulls never do
  const dragged = useRef(false);
  const top = (frac: number) => Math.min(window.innerHeight - 150, Math.max(110, frac * window.innerHeight));
  const t = dragY ?? top(y);
  return (
    <>
      {peek && (
        <button
          data-peek
          onClick={onOpen}
          className="fixed z-[46] max-w-[min(250px,70vw)] px-3.5 py-2.5 rounded-[18px] bg-surface border border-rule-strong text-left shadow-[0_10px_30px_-8px_rgb(0_0_0/0.45)] msg-in"
          style={{ right: FACE - 10, top: t + 4, borderTopRightRadius: 6 }}
        >
          <span className="block text-[14px] font-semibold text-ink leading-snug">{peek}</span>
        </button>
      )}
      <button
        aria-label="Spotr, your coach for this workout"
        data-peek
        className="fixed z-[46] touch-none select-none"
        style={{ top: t, right: -FACE * 0.36 + pull, width: FACE, height: FACE, opacity: lapping ? 0 : 1, transition: start.current ? 'none' : 'right 220ms cubic-bezier(0.2,0.9,0.3,1), top 200ms, opacity 200ms' }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, y: e.clientY, mode: 'tap' };
          dragged.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (s.mode === 'tap' && Math.hypot(dx, dy) > 12) s.mode = Math.abs(dy) > Math.abs(dx) ? 'move' : 'pull';
          if (s.mode === 'pull') setPull(Math.max(0, Math.min(70, -dx)));
          if (s.mode === 'move') setDragY(Math.min(window.innerHeight - 150, Math.max(110, e.clientY - FACE / 2)));
        }}
        onPointerUp={() => {
          const s = start.current;
          start.current = null;
          if (!s) return;
          if (s.mode === 'move' && dragY !== null) {
            const f = dragY / window.innerHeight;
            setY(f);
            try {
              localStorage.setItem(Y_KEY, String(f));
            } catch {}
          }
          const pulled = s.mode === 'pull' && pull >= 28;
          setPull(0);
          setDragY(null);
          if (s.mode !== 'tap') dragged.current = true;
          if (pulled) onOpen();
        }}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onOpen();
        }}
        onPointerCancel={() => {
          start.current = null;
          setPull(0);
          setDragY(null);
        }}
      >
        <span aria-hidden className="absolute left-1/2 bottom-0.5 w-[62%] h-2.5 -translate-x-1/2 rounded-full bg-black/35 blur-[6px] pointer-events-none" />
        <SpotrFace size={FACE} mood={dragY !== null || pull ? 'surprised' : mood} className="relative" />
      </button>
    </>
  );
}

// ---------- the open card ----------

function Card({ st, msgs, busy, typing, q, setQ, send, mood, close }: { st: ReturnType<typeof liveState>; msgs: Msg[]; busy: boolean; typing: boolean; q: string; setQ: (v: string) => void; send: (t: string, label?: string) => void; mood: Mood; close: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // above the keyboard when typing
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => (vv.removeEventListener('resize', on), vv.removeEventListener('scroll', on));
  }, []);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, typing]);
  const e = st.ex;
  const where = st.stage === 'warmup' ? 'Warming up' : st.stage === 'cooldown' ? 'Cooling down' : st.stage === 'cardio' ? 'Doing cardio' : st.stage === 'after' ? 'Lifting done' : st.allDone ? 'Every set done' : e ? `${e.name}, set ${e.setNo} of ${e.sets}` : 'This workout';
  const last = msgs[msgs.length - 1];
  const chips = last?.role === 'assistant' && !busy && !typing && ENDPOINT ? last.chips ?? [] : [];
  return (
    <>
      <div className="fixed inset-0 z-[47] bg-black/40 fade-in" onClick={close} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Spotr" className="fixed inset-x-0 z-[48] px-3 sheet-in" style={{ bottom: `calc(${kb + 12}px + env(safe-area-inset-bottom))` }}>
        <div className="mx-auto max-w-[480px] rounded-[26px] bg-surface border border-rule-strong shadow-[0_24px_60px_-16px_rgb(0_0_0/0.65)] flex flex-col overflow-hidden" style={{ maxHeight: `min(70dvh, ${Math.max(260, window.innerHeight - kb - 90)}px)` }}>
          <div className="flex items-center gap-3 pl-4 pr-2 pt-3 pb-2.5">
            <SpotrFace size={40} mood={mood} className="shrink-0 -ml-0.5" />
            <div className="flex-1 min-w-0">
              <div className="text-[16px] font-bold text-ink leading-tight">Spotr</div>
              <div className="text-[13px] text-muted leading-tight truncate">{typing ? 'typing…' : where}</div>
            </div>
            {st.rest && (
              <span className="h-7 px-2.5 rounded-full bg-heat/15 text-heat text-[13px] font-bold num flex items-center" role="timer" aria-label={`${st.rest.left} seconds of rest left`}>
                {clock(st.rest.left)}
              </span>
            )}
            <button onClick={close} aria-label="Close" className="btn w-9 h-9 rounded-full flex items-center justify-center text-muted">
              <X size={20} />
            </button>
          </div>
          <div ref={list} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 pb-2 flex flex-col gap-1.5">
            {msgs.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="self-end max-w-[82%] px-3.5 py-2 rounded-[18px] rounded-br-[6px] bg-accent text-on-accent text-[15px] leading-snug whitespace-pre-wrap break-words msg-in">
                  {m.text}
                </div>
              ) : (
                <div key={i} className={cx('self-start max-w-[90%] px-3.5 py-2.5 rounded-[18px] bg-sunk text-ink text-[15px] leading-relaxed whitespace-pre-wrap break-words msg-in', msgs[i + 1]?.role !== 'assistant' && !(i === msgs.length - 1 && typing) && 'rounded-bl-[6px]')}>
                  {m.text}
                </div>
              ),
            )}
            {typing && (
              <div className="self-start px-4 py-3 rounded-[18px] rounded-bl-[6px] bg-sunk flex gap-1.5" aria-label="Spotr is typing">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="w-2 h-2 rounded-full bg-dim animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </div>
            )}
          </div>
          {ENDPOINT ? (
            <div className="px-3 pt-1.5 pb-3">
              {chips.length > 0 && (
                <div className="flex flex-wrap gap-2 pb-2.5 msg-in">
                  {chips.map((c) => (
                    <button key={c.label} onClick={() => send(c.ask, c.label)} className="btn h-9 px-3.5 rounded-full border border-accent/50 text-accent-ink text-[14px] font-semibold">
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="flex items-center gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  send(q);
                }}
              >
                <input
                  ref={input}
                  value={q}
                  maxLength={1000}
                  autoCapitalize="sentences"
                  onChange={(ev) => setQ(ev.target.value)}
                  aria-label="Ask Spotr"
                  placeholder="Ask about this set"
                  enterKeyHint="send"
                  className="flex-1 min-w-0 h-11 px-4 rounded-full bg-sunk border border-rule text-[15px] text-ink placeholder:text-dim outline-none focus:border-accent"
                />
                <button type="submit" aria-label="Send" disabled={!q.trim() || busy} className="btn w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0 disabled:opacity-40">
                  <ArrowUp size={21} strokeWidth={2.6} />
                </button>
              </form>
            </div>
          ) : (
            <p className="px-4 pb-4 pt-1 text-[13px] text-dim">Chat isn’t switched on for this app yet, so Spotr can only follow along.</p>
          )}
        </div>
      </div>
    </>
  );
}
