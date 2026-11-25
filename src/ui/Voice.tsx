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

function Listen({ auto, cancel, finish }: { auto: boolean; cancel: () => void; finish: (text: string) => void }) {
  const [text, setText] = useState('');
  const [fail, setFail] = useState<Fail | null>(null);
  const [level, setLevel] = useState(0.2);
  const [round, setRound] = useState(0);
  const rec = useRef<any>(null);
  const said = useRef('');
  const ending = useRef<'send' | 'drop' | null>(null);
  const done = useRef(false);

  useEffect(() => {
    const R = Recognition();
    if (!R) return setFail('other');
    said.current = '';
    ending.current = null;
    setText('');
    setFail(null);
    const r = new R();
    rec.current = r;
    r.lang = 'en-IN';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      said.current = t.replace(/\s+/g, ' ').trim();
      setText(said.current);
      setLevel(1);
    };
    r.onerror = (e: any) => {
      if (e.error === 'aborted') return;
      ending.current = 'drop';
      setFail(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'network' ? 'network' : e.error === 'no-speech' ? 'nothing' : 'other');
    };
    r.onend = () => {
      rec.current = null;
      if (done.current) return;
      if (ending.current === 'drop') return;
      if (said.current) {
        done.current = true;
        play('select');
        finish(said.current);
      } else setFail((f) => f ?? 'nothing');
    };
    try {
      r.start();
      play('tick');
    } catch {
      setFail('other');
    }
    return () => {
      ending.current = 'drop';
      try {
        r.abort();
      } catch {}
    };
  }, [round]);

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

  const send = () => {
    if (!said.current) return cancel();
    if (rec.current) {
      // stop listening; onend sends what was heard
      ending.current = 'send';
      try {
        rec.current.stop();
      } catch {
        done.current = true;
        finish(said.current);
      }
    } else {
      done.current = true;
      finish(said.current);
    }
  };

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
            <p className="display max-w-[22ch] text-[24px] leading-tight text-ink">{text}</p>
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

/** The round mic key in the chat bar (only where the phone can do speech). */
export function MicButton({ onClick, label = 'Talk to Spotr' }: { onClick: () => void; label?: string }) {
  if (!speechSupported()) return null;
  return (
    <button type="button" aria-label={label} onClick={onClick} className="btn pop w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0">
      <Mic size={20} strokeWidth={2.2} />
    </button>
  );
}
