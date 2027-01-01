/**
 * A spoken conversation with Nova, like a phone call: you talk, Nova answers out loud, and she
 * listens again. Built on the phone's own speech recognition and voices (free, on-device where
 * the phone supports it).
 *
 * - Nova waits until you've finished. A short pause ends a complete sentence; a pause after "and",
 *   "aur" or half a phone number gets more time, and "umm" alone never ends your turn.
 * - The recogniser stops at every pause, so the microphone is reopened straight away and what you
 *   say next is added to the same request.
 * - You can talk over Nova: while she speaks the microphone stays open, and your own words (not her
 *   voice coming back through the speaker) stop her at once and become your next request. Phones
 *   whose speaker and microphone can't work together fall back to tap-to-interrupt, once.
 * - After a long silence the microphone rests until you tap Nova again.
 */
import { endpointDelay, fixHeard, interrupts, isFillerOnly, pickAlternative, speakable, type Vocab } from './hearing';
import { listen, type ListenError, type Mic } from './listen';
import { sentencesOf, speak, stopSpeaking, type Lang } from './voice';

export type Phase = 'off' | 'listening' | 'thinking' | 'speaking' | 'paused';

export interface VoiceChatHooks {
  lang(): Lang;
  vocab(): Vocab;
  muted(): boolean;
  onPhase(p: Phase): void;
  /** what's being heard right now: settled words, and words still changing */
  onLive(settled: string, changing: string): void;
  /** one finished request, ready for Nova */
  onUtterance(text: string): void;
  /** the microphone can't be used (blocked, offline, unsupported) */
  onError(e: ListenError): void;
}

const BARGE_KEY = 'rupya:nova-barge';
const REST_AFTER_MS = 15000;

function bargeAllowed(): boolean {
  try {
    return localStorage.getItem(BARGE_KEY) !== 'off';
  } catch {
    return true;
  }
}
function forbidBarge() {
  try {
    localStorage.setItem(BARGE_KEY, 'off');
  } catch {
    // not stored: it's just tried again next time
  }
}

export class VoiceChat {
  private phase: Phase = 'off';
  private mic: Mic | null = null;
  private micId = 0;
  private micMode: 'turn' | 'barge' = 'turn';
  private parts: string[] = []; // phrases finished in earlier recogniser sessions, this turn
  private sessionFinals: string[] = [];
  private interim = '';
  private silenceTimer = 0;
  private restTimer = 0;
  private reopenTimer = 0;
  private busyRetries = 0;
  private speakToken = 0;
  private spokenText = '';
  private watch = 0;
  private barge = bargeAllowed();
  private hooks: VoiceChatHooks;
  constructor(hooks: VoiceChatHooks) {
    this.hooks = hooks;
  }

  get current(): Phase {
    return this.phase;
  }
  /** whether talking over Nova stops her on this phone (otherwise: tap) */
  get canBarge(): boolean {
    return this.barge;
  }

  /** Start the conversation: Nova listens. */
  start() {
    if (this.phase !== 'off') return;
    this.barge = bargeAllowed();
    this.beginTurn();
  }

  /** End the conversation. */
  stop() {
    this.clearTimers();
    this.closeMic();
    this.speakToken++;
    stopSpeaking();
    this.parts = [];
    this.sessionFinals = [];
    this.interim = '';
    this.hooks.onLive('', '');
    this.setPhase('off');
  }

  /** A tap on Nova: stop her talking, wake the microphone, or say "I'm done". */
  tap() {
    if (this.phase === 'speaking') {
      this.speakToken++;
      stopSpeaking();
      this.beginTurn();
    } else if (this.phase === 'paused') this.beginTurn();
    else if (this.phase === 'listening' && this.text()) this.finishTurn(true);
  }

  /** Nova's answer: say it, then listen again. */
  say(text: string, lang: Lang) {
    if (this.phase === 'off') return;
    const line = speakable(text, lang);
    if (!line || this.hooks.muted()) {
      this.beginTurn();
      return;
    }
    const mine = ++this.speakToken;
    this.spokenText = line;
    this.closeMic();
    this.setPhase('speaking');
    let sentence = 0;
    let ended = false;
    const started = speak([{ text: line, lang }], {
      onProgress: (p) => {
        sentence = p.sentence;
      },
      onEnd: () => {
        if (mine !== this.speakToken) return;
        ended = true;
        window.clearInterval(this.watch);
        this.beginTurn();
      },
    });
    if (!started) {
      this.beginTurn();
      return;
    }
    if (!this.barge) return;
    // a moment after she starts, open the microphone so she can be interrupted
    window.setTimeout(() => {
      if (mine !== this.speakToken || this.phase !== 'speaking') return;
      this.micMode = 'barge';
      this.openMic();
      // Some phones stop the voice when the microphone opens. If that happens, finish what she
      // was saying without the microphone, and use tap-to-interrupt on this phone from now on.
      let quiet = 0;
      window.clearInterval(this.watch);
      this.watch = window.setInterval(() => {
        if (mine !== this.speakToken || ended) return window.clearInterval(this.watch);
        quiet = speechSynthesis.speaking ? 0 : quiet + 1;
        if (quiet < 3) return;
        window.clearInterval(this.watch);
        this.barge = false;
        forbidBarge();
        this.closeMic();
        const rest = sentencesOf([{ text: line, lang }]).slice(sentence).map((s) => s.text).join(' ');
        const again = ++this.speakToken;
        const ok = rest && speak([{ text: rest, lang }], { onProgress: () => {}, onEnd: () => again === this.speakToken && this.beginTurn() });
        if (!ok) this.beginTurn();
      }, 250);
    }, 450);
  }

  /** A request that came another way (a tapped suggestion): Nova answers it in the conversation. */
  hold() {
    if (this.phase === 'off' || this.phase === 'thinking') return;
    this.clearTimers();
    this.closeMic();
    this.speakToken++;
    stopSpeaking();
    this.hooks.onLive('', '');
    this.setPhase('thinking');
  }

  /** Nothing to say (or Nova showed something to tap): just listen again. */
  listenAgain() {
    if (this.phase !== 'off') this.beginTurn();
  }

  // ---------- listening ----------

  private beginTurn() {
    this.clearTimers();
    this.closeMic();
    this.parts = [];
    this.sessionFinals = [];
    this.interim = '';
    this.busyRetries = 0;
    this.hooks.onLive('', '');
    this.micMode = 'turn';
    this.setPhase('listening');
    this.openMic();
    this.armRest();
  }

  private text(): string {
    return [...this.parts, ...this.sessionFinals, this.interim].join(' ').replace(/\s+/g, ' ').trim();
  }

  private openMic() {
    const id = ++this.micId;
    this.mic = listen({
      lang: this.hooks.lang(),
      onHeard: (h) => {
        if (id !== this.micId) return;
        const vocab = this.hooks.vocab();
        const finals = h.finals.map((alts) => pickAlternative(alts, vocab)).filter(Boolean);
        if (this.micMode === 'barge') {
          if (this.phase !== 'speaking') return;
          const heard = [...finals, h.interim].join(' ');
          if (!interrupts(heard, this.spokenText)) return;
          // the person is talking over Nova: stop her and make this their turn
          this.speakToken++;
          window.clearInterval(this.watch);
          stopSpeaking();
          this.micMode = 'turn';
          this.parts = [];
          this.setPhase('listening');
        }
        if (this.phase !== 'listening') return;
        const before = this.text();
        this.sessionFinals = finals;
        this.interim = h.interim;
        this.busyRetries = 0;
        this.hooks.onLive([...this.parts, ...finals].join(' ').trim(), h.interim);
        // only new words restart the pause clock (the recogniser confirming words isn't talking)
        if (this.text().toLowerCase() !== before.toLowerCase()) {
          this.armSilence();
          window.clearTimeout(this.restTimer);
        }
      },
      onError: (e) => {
        if (id !== this.micId) return;
        if (e === 'no-speech') return; // reopened when it ends
        if (e === 'busy') {
          if (this.micMode === 'barge') {
            // the microphone can't run while Nova speaks on this phone
            this.barge = false;
            forbidBarge();
            return;
          }
          if (this.busyRetries++ < 2) return; // reopened when it ends
        }
        this.hooks.onError(e === 'busy' ? 'other' : e);
        this.stop();
      },
      onEnd: () => {
        if (id !== this.micId) return;
        this.mic = null;
        if (this.micMode === 'barge') {
          if (this.phase === 'speaking' && this.barge) this.reopen(150);
          return;
        }
        if (this.phase !== 'listening') return;
        // keep what this phrase said, and carry on listening for the rest
        const words = [...this.sessionFinals, this.interim].join(' ').trim();
        if (words) this.parts.push(words);
        this.sessionFinals = [];
        this.interim = '';
        this.reopen(this.busyRetries ? 350 : 40);
      },
    });
  }

  private reopen(ms: number) {
    window.clearTimeout(this.reopenTimer);
    this.reopenTimer = window.setTimeout(() => {
      if (this.mic) return;
      if (this.phase === 'listening' || (this.phase === 'speaking' && this.micMode === 'barge')) this.openMic();
    }, ms);
  }

  private closeMic() {
    this.micId++;
    window.clearTimeout(this.reopenTimer);
    this.mic?.abort();
    this.mic = null;
  }

  private armSilence() {
    window.clearTimeout(this.silenceTimer);
    const so = this.text();
    if (!so) return;
    this.silenceTimer = window.setTimeout(() => this.finishTurn(false), endpointDelay(so));
  }

  /** After a long silence the microphone rests (saves battery, and the phone's mic light goes off). */
  private armRest() {
    window.clearTimeout(this.restTimer);
    this.restTimer = window.setTimeout(() => {
      if (this.phase !== 'listening' || this.text()) return;
      this.closeMic();
      this.setPhase('paused');
    }, REST_AFTER_MS);
  }

  private finishTurn(tapped: boolean) {
    if (this.phase !== 'listening') return;
    const said = fixHeard(this.text(), this.hooks.vocab());
    if (!said || (isFillerOnly(said) && !tapped)) {
      // only "umm": still thinking
      this.parts = [];
      this.sessionFinals = [];
      this.interim = '';
      this.hooks.onLive('', '');
      this.armRest();
      return;
    }
    this.clearTimers();
    this.closeMic();
    this.hooks.onLive(said, '');
    this.setPhase('thinking');
    this.hooks.onUtterance(said);
  }

  private clearTimers() {
    window.clearTimeout(this.silenceTimer);
    window.clearTimeout(this.restTimer);
    window.clearTimeout(this.reopenTimer);
    window.clearInterval(this.watch);
  }

  private setPhase(p: Phase) {
    if (this.phase === p) return;
    this.phase = p;
    this.hooks.onPhase(p);
  }
}
