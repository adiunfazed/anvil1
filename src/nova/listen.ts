/**
 * The microphone: the phone's own speech recognition (Web Speech API). On Android this is Google's
 * speech service and on iPhone it's Apple's, so the voice is turned into text by the phone's maker,
 * not by Rupya. What comes back is plain text, which Nova understands on the device.
 *
 * One call hears one phrase. The recogniser offers a few guesses for each phrase and we keep them
 * all, so Nova can pick the one that fits a shop best (see hearing.ts). Deciding when the person has
 * finished talking is done by VoiceChat, not by the recogniser, which tends to stop at the first
 * pause.
 */
import type { Alternative } from './hearing';

type RecResult = ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean };
type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<RecResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecCtor = new () => Rec;

function ctor(): RecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = () => ctor() !== null;

export type ListenError = 'denied' | 'no-speech' | 'network' | 'busy' | 'other';

/** One phrase as heard so far: the finished parts (each with the recogniser's guesses) and the part still being heard. */
export interface Heard {
  finals: Alternative[][];
  interim: string;
}

export interface ListenOptions {
  lang: 'hi' | 'en';
  onHeard: (h: Heard) => void;
  onError: (e: ListenError) => void;
  onEnd: () => void;
}

export interface Mic {
  /** stop and keep what was heard */
  stop: () => void;
  /** stop and throw away anything still coming */
  abort: () => void;
}

/** Start hearing one phrase. */
export function listen(opts: ListenOptions): Mic {
  const Ctor = ctor();
  if (!Ctor) {
    opts.onError('other');
    opts.onEnd();
    return { stop: () => {}, abort: () => {} };
  }
  const rec = new Ctor();
  // Hindi recognition also writes English words (in Devanagari), which Nova reads fine
  rec.lang = opts.lang === 'hi' ? 'hi-IN' : 'en-IN';
  rec.interimResults = true;
  // One phrase per session: "continuous" repeats earlier words on some Android phones.
  rec.continuous = false;
  rec.maxAlternatives = 4;
  let done = false;
  let dropped = false;
  rec.onresult = (e) => {
    if (dropped) return;
    const finals: Alternative[][] = [];
    let interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        const alts: Alternative[] = [];
        for (let j = 0; j < r.length; j++) alts.push({ transcript: r[j].transcript, confidence: r[j].confidence || 0 });
        finals.push(alts);
      } else interim += r[0]?.transcript ?? '';
    }
    opts.onHeard({ finals, interim: interim.trim() });
  };
  rec.onerror = (e) => {
    if (dropped || e.error === 'aborted') return;
    const kind: ListenError =
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'denied'
        : e.error === 'no-speech'
          ? 'no-speech'
          : e.error === 'network'
            ? 'network'
            : e.error === 'audio-capture'
              ? 'busy'
              : 'other';
    opts.onError(kind);
  };
  rec.onend = () => {
    if (done) return;
    done = true;
    opts.onEnd();
  };
  try {
    rec.start();
  } catch {
    done = true;
    opts.onError('busy');
    opts.onEnd();
  }
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    },
    abort: () => {
      dropped = true;
      try {
        rec.abort();
      } catch {
        // already stopped
      }
    },
  };
}
