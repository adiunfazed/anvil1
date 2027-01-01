/**
 * Talking with Spotr, like a phone call: you speak, Spotr answers out loud, and it listens again
 * by itself. It waits while you think (longer after "and…", "um", "matlab"), cuts itself off the
 * moment you talk over it (or say "stop", "wait", "ruko"), and puts the usual gym mishearings
 * right before Spotr reads them.
 *
 * One big button does the obvious thing for the moment: send now while you talk, stop Spotr
 * while it speaks, and talk again once it has paused. The cross ends the conversation.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, Mic, Square, X } from 'lucide-react';
import { cx } from './kit';
import { useLayer } from './nav';
import { play } from './sound';
import { SpotrFace, type Mood } from './SpotrFace';
import { askMic, canOpenSettings, hush, listen, listVoices, micStatus, openMicSettings, speak, stopListening, type Fail } from './voiceEngine';
import { getVoicePrefs } from '../store/voicePrefs';
import { afterEcho, bestHeard, fixHeard, interrupts, isEcho, speakable, stopWord, turnWait, yesNo } from '../lib/talk';
import { reducedMotion } from '../lib/appearance';

type Phase = 'starting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'blocked' | 'failed';

export interface VoiceProps {
  open: boolean;
  onClose: () => void;
  /** Send what was said; resolves with Spotr's reply, or null when there's nothing to say. */
  ask: (text: string, heardAs: string[]) => Promise<string | null>;
  /** A delete Spotr asked about is waiting for your yes or no. */
  pending: () => boolean;
  /** Your spoken answer to it; resolves with what to say back. */
  answer: (yes: boolean) => string;
}

export function VoiceMode(p: VoiceProps) {
  const close = useLayer(p.open, (v) => !v && p.onClose());
  if (!p.open) return null;
  return createPortal(<Call {...p} end={close} />, document.body);
}

/** Nothing said for this long and the mic rests until you tap. */
const IDLE_MS = 20000;

function Call(p: VoiceProps & { end: () => void }) {
  const props = useRef(p);
  props.current = p;

  const [phase, setPhaseState] = useState<Phase>('starting');
  const phaseRef = useRef<Phase>('starting');
  const setPhase = (x: Phase) => {
    phaseRef.current = x;
    setPhaseState(x);
  };
  const [heard, setHeard] = useState(''); // your words this turn, as they come
  const [reply, setReply] = useState(''); // what Spotr is saying
  const [at, setAt] = useState(0); // how far the voice has got through it
  const [follows, setFollows] = useState(false); // the voice says where it is (not every voice does)
  const [more, setMore] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);
  const [level, setLevel] = useState(0);
  const [pausing, setPausing] = useState(false);

  const alive = useRef(true);
  const kept = useRef(''); // finished utterances this turn
  const part = useRef(''); // the utterance still being heard
  const soundAt = useRef(0); // last time a word came in
  const startedAt = useRef(0); // when this turn started listening
  const hearing = useRef(false); // an utterance is open
  const spokenSoFar = useRef(''); // what Spotr is saying (to tell its echo from you)
  // this utterance began while Spotr was speaking: Spotr's own words at its start are dropped
  const overSpeech = useRef(false);
  // the recogniser's other guesses for the last thing said, passed on so Spotr can pick the one that fits
  const guesses = useRef<string[]>([]);
  const lastPick = useRef('');
  const talkSeq = useRef(0); // the reply being said; an old one's "done" is ignored
  const retries = useRef(0);
  const voiceOk = useRef(true);

  const turnText = () => [kept.current, part.current].filter(Boolean).join(' ').trim();
  const showHeard = () => setHeard(fixHeard(turnText()));

  const resetTurn = () => {
    guesses.current = [];
    kept.current = '';
    part.current = '';
    soundAt.current = 0;
    startedAt.current = Date.now();
    setHeard('');
    setPausing(false);
  };

  // ---- hearing: one utterance after another while listening (or while Spotr speaks) ----

  const hear = () => {
    if (!alive.current || hearing.current) return;
    const ph = phaseRef.current;
    if (ph !== 'listening' && ph !== 'speaking') return;
    hearing.current = true;
    overSpeech.current = ph === 'speaking';
    void listen({
      partial: (t) => onWords(t, false),
      final: (texts, conf) => {
        const pick = bestHeard(texts, conf);
        guesses.current = texts.slice(0, 4).map((t) => fixHeard(t));
        lastPick.current = pick;
        onWords(pick, true);
      },
      level: (v) => setLevel((l) => Math.max(l, v)),
      error: (code) => {
        if (code === 'nothing' || code === 'busy' || code === 'other') return; // end decides
        fail$(code);
      },
      end: () => {
        hearing.current = false;
        overSpeech.current = false;
        // a word still being heard when the utterance closed counts as said
        if (part.current) {
          kept.current = [kept.current, part.current].filter(Boolean).join(' ');
          part.current = '';
        }
        if (!alive.current) return;
        const ph2 = phaseRef.current;
        if (ph2 !== 'listening' && ph2 !== 'speaking') return;
        // straight back to listening; a recogniser that keeps failing gets a breather
        retries.current++;
        setTimeout(hear, retries.current > 3 ? 600 : 60);
      },
    });
  };

  const onWords = (raw: string, final: boolean) => {
    if (!alive.current) return;
    let t = raw.replace(/\s+/g, ' ').trim();
    if (!t) return;
    retries.current = 0;
    const ph = phaseRef.current;
    if (ph === 'speaking') {
      // is that you, or Spotr through the speaker?
      if (!interrupts(t, spokenSoFar.current)) return;
      const over = spokenSoFar.current;
      cutOff();
      const yours = afterEcho(t, over);
      if (!yours || (stopWord(yours) && yours.split(' ').length <= 3)) {
        // "stop" on its own: Spotr stops, and it listens afresh
        stopListening();
        hearing.current = false;
        setTimeout(hear, 80);
        return;
      }
      t = yours;
    } else if (ph !== 'listening') return;
    else if (overSpeech.current) {
      // the tail of Spotr's voice, heard just after it finished, is not you
      if (isEcho(t, spokenSoFar.current)) return;
      t = afterEcho(t, spokenSoFar.current);
    }
    if (!t) return;
    if (final) {
      kept.current = [kept.current, t].filter(Boolean).join(' ');
      part.current = '';
    } else part.current = t;
    soundAt.current = Date.now();
    setPausing(false);
    showHeard();
  };

  // ---- your turn ends after a long enough pause ----

  useEffect(() => {
    const id = setInterval(() => {
      if (!alive.current || phaseRef.current !== 'listening') return;
      const now = Date.now();
      const text = turnText();
      if (!text) {
        if (now - startedAt.current > IDLE_MS) rest();
        return;
      }
      const quiet = now - soundAt.current;
      const wait = turnWait(text);
      setPausing(quiet > Math.min(1000, wait - 300));
      // a word still being heard: give the recogniser a moment to finish it
      if (quiet >= wait + (part.current ? 700 : 0)) submit();
    }, 120);
    return () => clearInterval(id);
  }, []);

  // the level meter settles between words
  useEffect(() => {
    const id = setInterval(() => setLevel((l) => (l < 0.02 ? 0 : l * 0.8)), 80);
    return () => clearInterval(id);
  }, []);

  const submit = async () => {
    const text = fixHeard(turnText());
    if (!text) return;
    stopListening();
    hearing.current = false;
    setPhase('thinking');
    setPausing(false);
    setHeard(text);
    play('select');
    const yn = props.current.pending() ? yesNo(text) : null;
    let said: string | null;
    if (yn !== null) said = props.current.answer(yn);
    else {
      try {
        // the other guesses are whole-turn text: the earlier part of the turn, plus each guess for the last utterance
        const last = lastPick.current;
        const alts = last && text.endsWith(last) ? guesses.current.map((g) => [text.slice(0, text.length - last.length).trim(), g].filter(Boolean).join(' ')) : [];
        guesses.current = [];
        said = await props.current.ask(text, alts);
      } catch {
        said = 'Something went wrong. Say that again?';
      }
    }
    if (!alive.current || phaseRef.current !== 'thinking') return;
    if (said && document.visibilityState !== 'visible') {
      // you left the app meanwhile: the answer waits on screen, silent
      setReply(speakable(said).text);
      setAt(Infinity);
      return setPhase('paused');
    }
    if (said) talk(said);
    else listenAgain();
  };

  // ---- Spotr's turn ----

  const talk = (text: string) => {
    const s = speakable(text);
    setReply(s.text);
    setMore(s.more);
    setAt(0);
    setFollows(false);
    spokenSoFar.current = '';
    resetTurn();
    if (!voiceOk.current || !s.text || !getVoicePrefs().speak) {
      // no voice on this phone, or read-aloud is off: the answer is on screen, and it listens again
      setAt(s.text.length);
      return listenAgain(false);
    }
    const seq = ++talkSeq.current;
    // the whole reply, not just the words said so far: some voices never say where they are
    spokenSoFar.current = s.text;
    setPhase('speaking');
    speak(s.text, {
      word: (i) => {
        if (seq !== talkSeq.current) return;
        setFollows(true);
        setAt(i);
      },
      done: () => {
        if (seq !== talkSeq.current || !alive.current) return;
        setAt(s.text.length);
        listenAgain(false);
      },
    });
    // listen while it speaks, so you can cut in (a moment later, once the voice has started)
    if (getVoicePrefs().bargeIn) setTimeout(() => seq === talkSeq.current && phaseRef.current === 'speaking' && hear(), 500);
  };

  /** Stop Spotr mid-sentence. */
  const cutOff = () => {
    talkSeq.current++;
    hush();
    setPhase('listening');
    resetTurn();
  };

  const listenAgain = (clearReply = true) => {
    if (!alive.current) return;
    if (clearReply) setReply('');
    resetTurn();
    setPhase('listening');
    retries.current = 0;
    if (!hearing.current) hear();
  };

  /** Nothing said for a while: the mic rests until you tap. */
  const rest = () => {
    stopListening();
    hearing.current = false;
    setPhase('paused');
  };

  const fail$ = (code: Fail) => {
    talkSeq.current++;
    hush();
    stopListening();
    hearing.current = false;
    setFail(code);
    setPhase(code === 'denied' ? 'blocked' : 'failed');
  };

  // ---- the microphone: ask once, and again when you come back from settings ----

  const begin = async () => {
    setFail(null);
    setPhase('starting');
    void listVoices();
    let s = await micStatus();
    if (!alive.current) return;
    if (!s.available) return fail$('unavailable');
    voiceOk.current = s.voice;
    if (s.permission !== 'granted') {
      const got = await askMic();
      if (!alive.current) return;
      if (got === 'denied') return fail$('denied');
      s = await micStatus();
      voiceOk.current = s.voice;
    }
    play('tick');
    listenAgain();
  };

  useEffect(() => {
    alive.current = true;
    void begin();
    const back = () => {
      if (document.visibilityState !== 'visible') {
        // never hold the mic or keep talking in the background
        talkSeq.current++;
        hush();
        stopListening();
        hearing.current = false;
        if (phaseRef.current === 'listening' || phaseRef.current === 'speaking') setPhase('paused');
        return;
      }
      if (phaseRef.current === 'blocked') void begin();
    };
    document.addEventListener('visibilitychange', back);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && props.current.end();
    addEventListener('keydown', esc);
    return () => {
      alive.current = false;
      talkSeq.current++;
      document.removeEventListener('visibilitychange', back);
      removeEventListener('keydown', esc);
      hush();
      stopListening();
    };
  }, []);

  // ---- the big button ----

  const main = () => {
    const ph = phaseRef.current;
    if (ph === 'listening') {
      // send now, with whatever is still being heard
      if (turnText()) void submit();
    } else if (ph === 'speaking') {
      play('select');
      cutOff();
      if (!hearing.current) hear();
    } else if (ph === 'paused') {
      play('tick');
      listenAgain();
    } else if (ph === 'failed') void begin();
    else if (ph === 'blocked') {
      if (canOpenSettings) openMicSettings();
      else void begin();
    }
  };

  const still = reducedMotion();
  const mood: Mood = phase === 'thinking' ? 'thinking' : phase === 'speaking' ? 'happy' : phase === 'listening' ? (heard ? 'listening' : 'curious') : phase === 'blocked' || phase === 'failed' ? 'confused' : 'idle';
  const status =
    phase === 'starting'
      ? ' '
      : phase === 'listening'
        ? heard
          ? pausing
            ? 'Take your time'
            : 'Listening'
          : 'Listening'
        : phase === 'thinking'
          ? 'Thinking'
          : phase === 'speaking'
            ? getVoicePrefs().bargeIn
              ? 'Speak any time to cut in'
              : 'Tap stop to cut in'
            : phase === 'paused'
              ? 'Paused'
              : '';
  const message =
    fail === 'denied'
      ? canOpenSettings
        ? 'ANVIL needs the microphone. Open settings, tap Permissions, then allow Microphone.'
        : 'ANVIL needs the microphone. Allow it for this site in your browser’s settings, then try again.'
      : fail === 'network'
        ? 'Speech needs an internet connection. Check it and try again.'
        : fail === 'unavailable'
          ? canOpenSettings
            ? 'This phone has no speech recognition switched on. Install or update the Google app, then try again.'
            : 'Speech isn’t available in this browser. Try Chrome, or type instead.'
          : fail
            ? 'Speech stopped working. Try again.'
            : null;

  const words = reply ? (follows ? [reply.slice(0, at), reply.slice(at)] : [reply, '']) : null;
  const big = heard.length > 90 ? 'text-[19px]' : heard.length > 45 ? 'text-[22px]' : 'text-[26px]';
  const ring = phase === 'listening' ? 1 + level * 0.28 : 1;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-ground fade-in" role="dialog" aria-modal="true" aria-label="Voice chat with Spotr">
      <div className="pt-safe flex items-center justify-between px-4 pt-3">
        <span className="w-11" />
        <p className="text-[13px] font-medium tracking-[0.01em] text-dim" aria-live="polite">
          {status}
        </p>
        <button type="button" aria-label="End voice chat" onClick={p.end} className="btn w-11 h-11 rounded-full bg-sunk text-ink flex items-center justify-center">
          <X size={20} />
        </button>
      </div>

      <div className="flex flex-1 min-h-0 flex-col items-center justify-center px-7 text-center">
        <SpotrFace size={132} mood={mood} animate={!still} />
        <div className="mt-8 flex min-h-[150px] w-full max-w-[34ch] flex-col items-center justify-start" aria-live="polite">
          {message ? (
            <p className="text-[16px] leading-relaxed text-muted">{message}</p>
          ) : phase === 'speaking' || (reply && phase !== 'thinking' && !heard) ? (
            <div>
              <p className="text-[19px] leading-[1.45] [overflow-wrap:anywhere]">
                <span className="text-ink">{words?.[0]}</span>
                <span className="text-dim">{words?.[1]}</span>
              </p>
              {more && <p className="mt-3 text-[13px] text-dim">The rest is in the chat</p>}
            </div>
          ) : heard ? (
            <p className={cx('display leading-tight text-ink [overflow-wrap:anywhere]', big, phase === 'thinking' && 'text-muted')}>{heard.length > 220 ? '…' + heard.slice(-220).replace(/^\S*\s/, '') : heard}</p>
          ) : phase === 'paused' ? (
            <p className="text-[16px] text-muted">Tap the mic when you want to talk.</p>
          ) : phase === 'listening' ? (
            <p className="display text-[26px] text-ink">Go ahead, I’m listening</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col items-center px-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 34px)' }}>
        <div className="relative flex h-[112px] w-[112px] items-center justify-center">
          <span aria-hidden className="absolute inset-[14px] rounded-full bg-heat/15 transition-transform duration-150 ease-out" style={{ transform: `scale(${still ? 1 : ring})`, opacity: phase === 'listening' ? 1 : 0 }} />
          <button
            type="button"
            onClick={main}
            disabled={phase === 'starting' || phase === 'thinking' || (phase === 'listening' && !heard)}
            aria-label={phase === 'speaking' ? 'Stop Spotr' : phase === 'listening' ? 'Send now' : phase === 'blocked' ? (canOpenSettings ? 'Open settings' : 'Try again') : phase === 'failed' ? 'Try again' : 'Talk'}
            className={cx('btn relative w-[84px] h-[84px] rounded-full flex items-center justify-center transition-colors duration-200', phase === 'speaking' ? 'bg-ink text-ground' : 'bg-heat text-on-heat', (phase === 'starting' || phase === 'thinking') && 'opacity-50', phase === 'listening' && !heard && 'opacity-100')}
          >
            {phase === 'speaking' ? <Square size={24} fill="currentColor" strokeWidth={0} /> : phase === 'listening' && heard ? <ArrowUp size={30} strokeWidth={2.6} /> : phase === 'thinking' ? <Dots /> : <Mic size={30} strokeWidth={2.2} />}
          </button>
        </div>
        {phase === 'blocked' && canOpenSettings && <p className="mt-3 text-[13px] text-dim">Open settings</p>}
      </div>
    </div>
  );
}

function Dots() {
  return (
    <span className="flex gap-1.5" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-2 h-2 rounded-full bg-current vm-dot" style={{ animationDelay: `${i * 160}ms` }} />
      ))}
    </span>
  );
}

/** The round mic key in the chat bar, where this device can talk. */
export function MicButton({ onClick, label = 'Talk to Spotr' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="btn pop relative w-11 h-11 rounded-full btn-primary flex items-center justify-center shrink-0">
      <Mic size={20} strokeWidth={2.2} />
    </button>
  );
}
