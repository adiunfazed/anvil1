/**
 * Nova's voice: the phone's or computer's own speech engine (the Web Speech API). It's free, has no
 * usage limits, needs no account, and nothing is sent to us. Most Android phones use Google's
 * voices, iPhones use Apple's, and Edge/Chrome on computers have natural online voices.
 *
 * A line is spoken one sentence at a time, so the captions follow exactly: each sentence lights up
 * when the engine starts saying it, and word by word where the engine reports word positions.
 * Starting a new line, or stopping, cancels whatever was being said first.
 */

export type Lang = 'hi' | 'en';

/** A piece of a line in one language. A line can mix languages (the language question does). */
export interface Segment {
  text: string;
  lang: Lang;
}

export interface Sentence {
  text: string;
  lang: Lang;
  /** where it starts in the full line, counted in characters, for highlighting */
  start: number;
}

/** Split a line into sentences, keeping each one's language and position. */
export function sentencesOf(segments: Segment[]): Sentence[] {
  const out: Sentence[] = [];
  let at = 0;
  segments.forEach((seg, i) => {
    if (i > 0) at += 1; // the space between segments
    const re = /[^.!?।]+[.!?।]*\s*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(seg.text))) {
      const raw = m[0];
      const text = raw.trim();
      if (text)
        out.push({
          text,
          lang: seg.lang,
          start: at + m.index + (raw.length - raw.trimStart().length),
        });
    }
    at += seg.text.length;
  });
  return out;
}

export const lineText = (segments: Segment[]) => segments.map((s) => s.text).join(' ');

/** Keep spoken output conversational: strip literal punctuation labels and UI-only markup. */
export function speechText(value: string): string {
  return value
    .replace(/\b(?:question\s+mark|prashna\s+chinh)\b/gi, '')
    .replace(/प्रश्न\s*चिह्न/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+([,.;!?।])/g, '$1')
    .replace(/([,;])(?=\S)/g, '$1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ---------- choosing the best-sounding voice ----------

const NOVELTY =
  /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|superstar|trinoids|whisper|wobble|zarvox|ralph|fred|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const ROBOTIC = /espeak|e-speak|mbrola|festival|pico|compact/i;
const NATURAL = /natural|neural|online|enhanced|premium|wavenet|studio/i;
// voices known to sound good; Nova speaks as "she" in Hindi, so female voices rank a little higher
const GOOD = /swara|neerja|lekha|kalpana|veena|heera|aditi|raveena|priya|kajal|ananya|google/i;
const FEMALE =
  /female|swara|neerja|lekha|kalpana|veena|heera|aditi|raveena|priya|kajal|ananya|samantha|karen|moira|tessa|serena|zira|aria|jenny|sonia|libby|natasha/i;

export function scoreVoice(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>, lang: Lang): number {
  const tag = v.lang.toLowerCase().replace('_', '-');
  const name = v.name;
  if (NOVELTY.test(name)) return -1;
  let s = 0;
  if (lang === 'hi') {
    if (tag === 'hi-in') s += 100;
    else if (tag.startsWith('hi')) s += 80;
    else return -1;
  } else {
    if (tag === 'en-in') s += 100;
    else if (tag === 'en-gb') s += 70;
    else if (tag === 'en-us') s += 65;
    else if (tag.startsWith('en')) s += 55;
    else return -1;
  }
  if (NATURAL.test(name)) s += 40;
  if (GOOD.test(name)) s += 25;
  if (FEMALE.test(name)) s += 8;
  if (ROBOTIC.test(name)) s -= 70;
  return s;
}

let cache: SpeechSynthesisVoice[] = [];

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

/** Voices load late on some browsers; wait for them briefly. */
export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve((cache = now));
  return new Promise((resolve) => {
    const done = () => {
      speechSynthesis.removeEventListener('voiceschanged', done);
      window.clearTimeout(t);
      resolve((cache = speechSynthesis.getVoices()));
    };
    const t = window.setTimeout(done, timeoutMs);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

export function bestVoice(lang: Lang, voices: SpeechSynthesisVoice[] = cache): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let top = 0;
  for (const v of voices) {
    const s = scoreVoice(v, lang);
    if (s > top) {
      top = s;
      best = v;
    }
  }
  return best;
}

// ---------- speaking ----------

export interface Progress {
  /** index of the sentence being spoken, or -1 before it starts */
  sentence: number;
  /** characters of the full line already spoken, when the engine reports words; otherwise null */
  spokenTo: number | null;
}

interface SpeakOptions {
  onProgress: (p: Progress) => void;
  onEnd: (completed: boolean) => void;
}

let token = 0;
const alive: SpeechSynthesisUtterance[] = []; // keeps utterances from being garbage-collected mid-sentence (a Chrome bug)

/** Stop anything Nova is saying. */
export function stopSpeaking() {
  token++;
  alive.length = 0;
  if (speechSupported()) speechSynthesis.cancel();
}

/**
 * Say a line, sentence by sentence. Returns false if it can't be spoken (no speech engine, or no
 * voice for a language in it); the caller then shows the captions only.
 */
export function speak(segments: Segment[], opts: SpeakOptions): boolean {
  if (!speechSupported()) return false;
  // Chrome on Android can drop a sentence queued in the same instant as a cancel, so when
  // something was still playing, give the engine a moment before the next line
  const wasBusy = speechSynthesis.speaking || speechSynthesis.pending;
  stopSpeaking();
  const spokenSegments = segments.map((segment) => ({ ...segment, text: speechText(segment.text) }));
  const sentences = sentencesOf(spokenSegments);
  if (!cache.length) cache = speechSynthesis.getVoices();
  const voices = { hi: bestVoice('hi'), en: bestVoice('en') };
  if (!sentences.length || sentences.some((s) => !voices[s.lang])) return false;
  const mine = token;
  const live = () => mine === token;
  // some engines get stuck "paused" after the app was in the background
  if (speechSynthesis.paused) speechSynthesis.resume();

  const queue = () => {
    try {
      sentences.forEach(add);
    } catch {
      // an unusual browser refused the voice; show the words only
      token++;
      alive.length = 0;
      opts.onEnd(false);
    }
  };
  const add = (s: Sentence, i: number) => {
    if (!live()) return;
    const u = new SpeechSynthesisUtterance(s.text);
    const v = voices[s.lang]!;
    u.voice = v;
    u.lang = v.lang;
    u.rate = s.lang === 'hi' ? 0.94 : 0.97;
    u.pitch = 1.02;
    u.volume = 1;
    u.onstart = () => live() && opts.onProgress({ sentence: i, spokenTo: null });
    u.onboundary = (e) => {
      if (!live() || e.name === 'sentence') return;
      // the end of the word that's starting now
      const rest = s.text.slice(e.charIndex);
      const len = e.charLength || rest.search(/\s|$/);
      opts.onProgress({
        sentence: i,
        spokenTo: s.start + e.charIndex + Math.max(1, len),
      });
    };
    u.onend = () => {
      if (!live()) return;
      if (i === sentences.length - 1) {
        alive.length = 0;
        opts.onEnd(true);
      }
    };
    u.onerror = (e) => {
      if (!live()) return;
      // "interrupted"/"canceled" happen when we stop on purpose
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      token++;
      alive.length = 0;
      opts.onEnd(false);
    };
    alive.push(u);
    speechSynthesis.speak(u);
  };
  if (wasBusy) window.setTimeout(queue, 80);
  else queue(); // right away, so the first line counts as part of the tap that started it
  return true;
}
