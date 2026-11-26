/**
 * Talking to Spotr: the phone's own speech recognition (the Web Speech API: Google's on Android
 * Chrome, Apple's on iPhone), set to Indian English so Hinglish comes through.
 *
 * The sheet shows Spotr listening, your words as you say them and five bars that jump as words
 * arrive. When you stop talking it sends what you said; the tick sends it straight away and the
 * cross throws it away. An `auto` round (opened by itself because Spotr asked you something)
 * closes quietly if you don't say anything, instead of nagging.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Mic, RotateCcw, X } from 'lucide-react';
import { cx } from './kit';
import { useLayer } from './nav';
import { play } from './sound';
import { SpotrFace } from './SpotrFace';

/* eslint-disable @typescript-eslint/no-explicit-any */
const Recognition = (): any => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null);

export const speechSupported = () => !!Recognition();

type Fail = 'denied' | 'network' | 'nothing' | 'other';

/** `onClose(sent)` runs once however it closes: cancel, back button, or after sending. */
export function VoiceSheet({ open, auto = false, onClose, onResult }: { open: boolean; auto?: boolean; onClose: (sent: boolean) => void; onResult: (text: string) => void }) {
  const sent = useRef(false);
  const close = useLayer(open, (v) => {
    if (v) return;
    onClose(sent.current);
    sent.current = false;
  });
  if (!open) return null;
  return createPortal(
    <Listen
      auto={auto}
      cancel={close}
      finish={(t) => {
        sent.current = true;
        onResult(t);
        close();
      }}
    />,
    document.body,
  );
}

/** You can stop to think: it sends only after this long without a word. */
export const SILENCE_MS = 3500;
/** Nothing said at all for this long and it stops listening. */
const QUIET_MS = 8000;

/**
 * Join one recognition session's results into text. Some phones (Android Chrome in continuous
 * mode) report each growing phrase as a new result ("I want", "I want a plan"): a result that
 * starts with the one before replaces it instead of repeating it.
 */
export function joinResults(list: string[]): string {
  const parts: string[] = [];
  for (const raw of list) {
    const t = raw.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const last = parts[parts.length - 1];
    if (last && t.toLowerCase().startsWith(last.toLowerCase())) parts[parts.length - 1] = t;
    else if (last && last.toLowerCase().startsWith(t.toLowerCase())) continue;
    else parts.push(t);
  }
  return parts.join(' ');
}

function Listen({ auto, cancel, finish }: { auto: boolean; cancel: () => void; finish: (text: string) => void }) {
  const [text, setText] = useState('');
  const [fail, setFail] = useState<Fail | null>(null);
  const [level, setLevel] = useState(0.2);
  const [round, setRound] = useState(0);
  const [pausing, setPausing] = useState(false);
  const rec = useRef<any>(null);
  // what's been heard: text from sessions that already ended, plus the current one
  const kept = useRef('');
  const said = useRef('');
  const heardAt = useRef(0);
  const openedAt = useRef(0);
  const ending = useRef<'send' | 'drop' | null>(null);
  const done = useRef(false);
  const restarts = useRef(0);

  const sendNow = () => {
    if (done.current) return;
    done.current = true;
    play('select');
    finish(said.current);
  };

  useEffect(() => {
    const R = Recognition();
    if (!R) return setFail('other');
    kept.current = '';
    said.current = '';
    heardAt.current = 0;
    openedAt.current = Date.now();
    ending.current = null;
    done.current = false;
    restarts.current = 0;
    setText('');
    setFail(null);
    setPausing(false);

    // one recognition session; phones end a session on their own after a short pause, so a new
    // one starts until you've really stopped (SILENCE_MS) or said nothing at all (QUIET_MS)
    const session = () => {
      const r = new R();
      rec.current = r;
      r.lang = 'en-IN';
      r.interimResults = true;
      r.continuous = true;
      r.maxAlternatives = 1;
      r.onresult = (e: any) => {
        const list: string[] = [];
        for (let i = 0; i < e.results.length; i++) list.push(e.results[i][0].transcript);
        const now = joinResults(list);
        said.current = [kept.current, now].filter(Boolean).join(' ');
        heardAt.current = Date.now();
        setText(said.current);
        setLevel(1);
        setPausing(false);
      };
      r.onerror = (e: any) => {
        // a session that heard nothing just ends; the timers decide what happens next
        if (e.error === 'aborted' || e.error === 'no-speech') return;
        ending.current = 'drop';
        setFail(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'network' ? 'network' : 'other');
      };
      r.onend = () => {
        if (rec.current === r) rec.current = null;
        kept.current = said.current;
        if (done.current || ending.current === 'drop') return;
        if (ending.current === 'send') return said.current ? sendNow() : cancel();
        const t = Date.now();
        const stillTalking = said.current ? t - heardAt.current < SILENCE_MS : t - openedAt.current < QUIET_MS;
        if (stillTalking && restarts.current < 40) {
          restarts.current++;
          try {
            session();
            return;
          } catch {}
        }
        if (said.current) sendNow();
        else setFail('nothing');
      };
      r.start();
    };
    try {
      session();
      play('tick');
    } catch {
      setFail('other');
    }

    // stop once you've been quiet long enough (or never started)
    const tick = setInterval(() => {
      if (done.current || ending.current) return;
      const t = Date.now();
      if (said.current) {
        const quiet = t - heardAt.current;
        setPausing(quiet > 1200);
        if (quiet >= SILENCE_MS) stop('send');
      } else if (t - openedAt.current >= QUIET_MS) {
        stop('drop');
        setFail('nothing');
      }
    }, 200);
    return () => {
      clearInterval(tick);
      ending.current = 'drop';
      try {
        rec.current?.abort();
      } catch {}
    };
  }, [round]);

  /** Stop listening: 'send' sends what was heard (when the session ends), 'drop' throws it away. */
  const stop = (how: 'send' | 'drop') => {
    ending.current = how;
    const r = rec.current;
    if (!r) return how === 'send' && said.current ? sendNow() : undefined;
    try {
      if (how === 'send') r.stop();
      else r.abort();
    } catch {
      if (how === 'send' && said.current) sendNow();
    }
  };

  // an automatic round that heard nothing just closes
  useEffect(() => {
    if (auto && fail === 'nothing' && !said.current) cancel();
  }, [auto, fail]);

  // the bars settle back between words
  useEffect(() => {
    if (fail) return;
    const id = setInterval(() => setLevel((l) => Math.max(0.2, l * 0.82)), 90);
    return () => clearInterval(id);
  }, [fail]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && cancel();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  const send = () => (said.current ? stop('send') : cancel());

  const message =
    fail === 'denied'
      ? 'ANVIL needs the microphone. Allow it for this site in your browser’s settings, then try again.'
      : fail === 'network'
        ? 'Speech needs an internet connection. Check it and try again.'
        : fail === 'nothing'
          ? 'I didn’t catch that. Try again, a little closer.'
          : fail
            ? 'Speech isn’t working on this device right now. Try typing instead.'
            : null;
  const bars = [0.5, 0.78, 1, 0.78, 0.5];

  return (
    <div className="fixed inset-0 z-[80] flex flex-col" role="dialog" aria-modal="true" aria-label="Talk to Spotr">
      <div className="absolute inset-0 bg-black/60 fade-in" onClick={cancel} />
      <div className="sheet-in relative mt-auto rounded-t-[32px] bg-surface border-t border-rule px-6 pt-8 text-center" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
        <div className="flex justify-center">
          <SpotrFace size={92} mood={fail ? 'confused' : text ? 'listening' : 'curious'} />
        </div>
        <div className="mt-5 flex min-h-[92px] items-center justify-center" aria-live="polite">
          {message ? (
            <p className="max-w-[30ch] text-[15.5px] leading-relaxed text-muted">{message}</p>
          ) : text ? (
            <div className="w-full">
              <p className={cx('display mx-auto max-w-[24ch] leading-tight text-ink line-clamp-4 [overflow-wrap:anywhere]', text.length > 90 ? 'text-[18px]' : text.length > 45 ? 'text-[21px]' : 'text-[24px]')} style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 4, overflow: 'hidden', direction: 'ltr' }}>
                {text.length > 220 ? '…' + text.slice(-220).replace(/^\S*\s/, '') : text}
              </p>
              <p className={cx('mt-2.5 text-[13px] text-dim transition-opacity duration-300', pausing ? 'opacity-100' : 'opacity-0')}>Take your time. Tap the tick to send now.</p>
            </div>
          ) : (
            <div>
              <p className="display text-[24px] text-ink">Listening…</p>
              <p className="mt-2 text-[14px] text-dim">Ask about training, food or recovery</p>
            </div>
          )}
        </div>
        <div className="mt-4 flex h-12 items-center justify-center gap-[7px]" aria-hidden>
          {bars.map((b, i) => (
            <span key={i} className="w-[7px] rounded-full bg-heat transition-[height,opacity] duration-150 ease-out" style={{ height: `${fail ? 7 : Math.max(7, level * b * 46)}px`, opacity: fail ? 0.25 : 0.45 + level * 0.55 }} />
          ))}
        </div>
        <div className="mt-6 flex items-center justify-center gap-8">
          <button type="button" aria-label="Cancel" onClick={cancel} className="btn w-[60px] h-[60px] rounded-full bg-sunk text-ink flex items-center justify-center">
            <X size={22} />
          </button>
          {fail ? (
            <button type="button" aria-label="Try again" onClick={() => setRound((n) => n + 1)} disabled={fail === 'denied'} className="btn w-[72px] h-[72px] rounded-full bg-heat text-on-heat flex items-center justify-center disabled:opacity-40">
              <RotateCcw size={26} />
            </button>
          ) : (
            <button type="button" aria-label="Send" onClick={send} className={cx('btn w-[72px] h-[72px] rounded-full bg-heat text-on-heat flex items-center justify-center shadow-[0_14px_40px_-12px_rgb(var(--heat)/0.7)]', !text && 'opacity-60')}>
              <Check size={28} strokeWidth={2.6} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The round mic key in the chat bar (only where the phone can do speech). `soon` (ms): it's about
 * to open by itself, and a thin ring fills round it until then; tapping opens it now.
 */
export function MicButton({ onClick, soon = null, label = 'Talk to Spotr' }: { onClick: () => void; soon?: number | null; label?: string }) {
  if (!speechSupported()) return null;
  return (
    <button type="button" aria-label={soon ? `${label} (opens by itself in a moment)` : label} onClick={onClick} className="btn pop relative w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0">
      <Mic size={20} strokeWidth={2.2} />
      {soon !== null && (
        <svg key={soon} aria-hidden viewBox="0 0 52 52" className="absolute -inset-1 w-[52px] h-[52px] -rotate-90 pointer-events-none">
          <circle cx="26" cy="26" r="24.5" fill="none" stroke="rgb(var(--heat))" strokeWidth="2" strokeLinecap="round" pathLength={100} strokeDasharray="100" className="mic-soon" style={{ animationDuration: `${soon}ms` }} />
        </svg>
      )}
    </button>
  );
}
