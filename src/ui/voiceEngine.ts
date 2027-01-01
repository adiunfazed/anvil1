/**
 * The microphone and the voice, one way for the whole app.
 *
 * - In the Android app: the phone's own speech recogniser and text-to-speech (the AnvilVoice
 *   plugin), because the WebView has neither. The microphone is asked for like any app
 *   permission, and can be opened in the phone's settings when it was turned down for good.
 * - On the web: the browser's SpeechRecognition and speechSynthesis.
 *
 * `listen` hears one utterance (the conversation strings them together); `speak` says a reply
 * and reports each word as it's said, so the words on screen follow the voice.
 */
import { registerPlugin } from '@capacitor/core';
import { isNative } from '../store/native';
import { GYM_WORDS } from '../lib/talk';
import { pickVoice, type Pick, type VoiceInfo } from '../lib/voicePick';
import { getVoicePrefs } from '../store/voicePrefs';

export type Perm = 'granted' | 'denied' | 'prompt';
export type Fail = 'denied' | 'network' | 'nothing' | 'busy' | 'unavailable' | 'other';

export interface Ear {
  partial(text: string): void;
  final(texts: string[], confidences: number[]): void;
  level(v: number): void;
  error(code: Fail): void;
  end(): void;
}
export interface Voice {
  start?(): void;
  /** `at`: the character the voice has reached in the text */
  word?(at: number): void;
  done(): void;
}
export interface Status {
  available: boolean;
  permission: Perm;
  voice: boolean;
}

interface Handle {
  remove(): Promise<void>;
}
interface VoicePlugin {
  status(): Promise<Status>;
  requestMic(): Promise<Status>;
  openSettings(): Promise<void>;
  start(o: { lang: string; bias: string[]; tag: string }): Promise<void>;
  stop(): Promise<void>;
  cancel(): Promise<void>;
  speak(o: { text: string; id: string; voice: string; pitch: number; rate: number }): Promise<void>;
  voices(): Promise<{ voices: VoiceInfo[]; ready: boolean }>;
  openVoiceSettings(): Promise<void>;
  stopSpeaking(): Promise<void>;
  addListener(e: 'partial', f: (d: { tag: string; text: string }) => void): Promise<Handle>;
  addListener(e: 'final', f: (d: { tag: string; texts: string[]; confidences: number[] }) => void): Promise<Handle>;
  addListener(e: 'level', f: (d: { tag: string; value: number }) => void): Promise<Handle>;
  addListener(e: 'error', f: (d: { tag: string; code: string }) => void): Promise<Handle>;
  addListener(e: 'end', f: (d: { tag: string }) => void): Promise<Handle>;
  addListener(e: 'tts', f: (d: { state: 'start' | 'word' | 'done'; id: string; start: number }) => void): Promise<Handle>;
}

const LANG = 'en-IN';

/* eslint-disable @typescript-eslint/no-explicit-any */
const WebRecognition = (): any => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null);

/** Whether this device can talk to Spotr at all. */
export const canTalk = () => isNative || !!WebRecognition();

// ---------- Android ----------

const Native = isNative ? registerPlugin<VoicePlugin>('AnvilVoice') : null;
let ear: Ear | null = null;
/** the utterance being heard; events from any other are late and ignored */
let tag = '';
let tagSeq = 0;
const voices = new Map<string, Voice>();
let wired = false;
function wire() {
  if (wired || !Native) return;
  wired = true;
  const mine = (d: { tag?: string }) => !!ear && d.tag === tag;
  void Native.addListener('partial', (d) => mine(d) && ear?.partial(String(d.text ?? '')));
  void Native.addListener('final', (d) => mine(d) && ear?.final(Array.isArray(d.texts) ? d.texts.map(String) : [], Array.isArray(d.confidences) ? d.confidences.map(Number) : []));
  void Native.addListener('level', (d) => mine(d) && ear?.level(Number(d.value) || 0));
  void Native.addListener('error', (d) => mine(d) && ear?.error((['denied', 'network', 'nothing', 'busy', 'unavailable'].includes(d.code) ? d.code : 'other') as Fail));
  void Native.addListener('end', (d) => {
    if (!mine(d)) return;
    const e = ear;
    ear = null;
    e?.end();
  });
  void Native.addListener('tts', (d) => {
    const v = voices.get(d.id);
    if (!v) return;
    if (d.state === 'start') v.start?.();
    else if (d.state === 'word') v.word?.(Number(d.start) || 0);
    else {
      voices.delete(d.id);
      v.done();
    }
  });
}

// ---------- the web ----------

let webRec: any = null;
let webVoice: SpeechSynthesisVoice | null | undefined;
function pickWebVoice(): SpeechSynthesisVoice | null {
  if (webVoice !== undefined) return webVoice;
  const all = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
  if (!all.length) return null; // not loaded yet; try again next time
  const en = all.filter((v) => /^en[-_]/i.test(v.lang));
  const rank = (v: SpeechSynthesisVoice) => (/en[-_]IN/i.test(v.lang) ? 100 : 0) + (/natural|neural|premium|enhanced|google/i.test(v.name) ? 20 : 0) + (v.localService ? 5 : 0);
  webVoice = en.sort((a, b) => rank(b) - rank(a))[0] ?? null;
  return webVoice;
}
let webSpeakSeq = 0;

// ---------- one way in ----------

export async function micStatus(): Promise<Status> {
  if (Native) {
    try {
      return await Native.status();
    } catch {
      return { available: false, permission: 'prompt', voice: false };
    }
  }
  const voice = typeof speechSynthesis !== 'undefined';
  let permission: Perm = 'prompt';
  try {
    const p = await (navigator as any).permissions?.query({ name: 'microphone' });
    if (p?.state === 'granted' || p?.state === 'denied') permission = p.state;
  } catch {}
  return { available: !!WebRecognition(), permission, voice };
}

/** Ask for the microphone. On the web the browser asks when listening starts. */
export async function askMic(): Promise<Perm> {
  if (Native) {
    try {
      return (await Native.requestMic()).permission;
    } catch {
      return 'denied';
    }
  }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch (e: any) {
    return e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'prompt';
  }
}

/** ANVIL's page in the phone's settings (Android app only). */
export const canOpenSettings = !!Native;
export function openMicSettings() {
  void Native?.openSettings().catch(() => {});
}

/** Start hearing one utterance. `ear` hears everything until its `end`. */
export async function listen(h: Ear): Promise<void> {
  if (Native) {
    wire();
    ear = h;
    tag = `u${++tagSeq}`;
    try {
      await Native.start({ lang: LANG, bias: GYM_WORDS, tag });
    } catch (e: any) {
      if (ear !== h) return;
      ear = null;
      const code = String(e?.code ?? e?.message ?? '');
      h.error(code === 'denied' ? 'denied' : code === 'unavailable' ? 'unavailable' : 'other');
      h.end();
    }
    return;
  }
  const R = WebRecognition();
  if (!R) {
    h.error('unavailable');
    h.end();
    return;
  }
  const r = new R();
  webRec = r;
  r.lang = LANG;
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 4;
  let finals: { texts: string[]; conf: number[] } | null = null;
  r.onresult = (e: any) => {
    const n = e.results.length;
    const pick = (k: number) => {
      const parts: string[] = [];
      for (let i = 0; i < n; i++) parts.push((e.results[i][k] ?? e.results[i][0]).transcript);
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    };
    h.level(1);
    const last = e.results[n - 1];
    if (last.isFinal) {
      const texts: string[] = [];
      const conf: number[] = [];
      for (let k = 0; k < last.length; k++) {
        texts.push(pick(k));
        conf.push(typeof last[k].confidence === 'number' && last[k].confidence > 0 ? last[k].confidence : -1);
      }
      finals = { texts, conf };
    } else h.partial(pick(0));
  };
  r.onerror = (e: any) => {
    const c = e.error;
    if (c === 'aborted') return;
    h.error(c === 'not-allowed' || c === 'service-not-allowed' ? 'denied' : c === 'network' ? 'network' : c === 'no-speech' ? 'nothing' : c === 'audio-capture' ? 'unavailable' : 'other');
  };
  r.onend = () => {
    if (webRec === r) webRec = null;
    if (finals) h.final(finals.texts, finals.conf);
    h.end();
  };
  try {
    r.start();
  } catch {
    webRec = null;
    h.error('busy');
    h.end();
  }
}

/** Finish hearing now and deliver what was heard. */
export function finishListening() {
  if (Native) return void Native.stop().catch(() => {});
  try {
    webRec?.stop();
  } catch {}
}

/** Stop hearing and throw it away (nothing more is delivered). */
export function stopListening() {
  if (Native) {
    ear = null;
    return void Native.cancel().catch(() => {});
  }
  const r = webRec;
  webRec = null;
  if (!r) return;
  r.onresult = r.onerror = r.onend = null;
  try {
    r.abort();
  } catch {}
}

// ---------- which voice ----------

let voiceList: VoiceInfo[] | null = null;
let listing: Promise<VoiceInfo[]> | null = null;

/** The phone's English voices (asked once, then remembered). */
export function listVoices(fresh = false): Promise<VoiceInfo[]> {
  if (voiceList && !fresh) return Promise.resolve(voiceList);
  if (listing && !fresh) return listing;
  listing = (async () => {
    let list: VoiceInfo[] = [];
    if (Native) {
      // the engine may still be starting on the first call: ask again shortly
      for (let i = 0; i < 6; i++) {
        try {
          const r = await Native.voices();
          list = Array.isArray(r.voices) ? r.voices : [];
          if (r.ready) break;
        } catch {}
        await new Promise((res) => setTimeout(res, 300));
      }
    } else if (typeof speechSynthesis !== 'undefined') {
      let all = speechSynthesis.getVoices();
      if (!all.length) {
        await new Promise<void>((res) => {
          const t = setTimeout(res, 1200);
          speechSynthesis.addEventListener('voiceschanged', () => (clearTimeout(t), res()), { once: true });
        });
        all = speechSynthesis.getVoices();
      }
      list = all.map((v) => ({ name: v.name, lang: v.lang, local: v.localService }));
    }
    if (list.length) voiceList = list;
    listing = null;
    return list;
  })();
  return listing;
}

/** The voice Spotr uses now, from your settings (null until the voices are known). */
export function currentPick(): Pick | null {
  return voiceList ? pickVoice(voiceList, getVoicePrefs().gender) : null;
}

/** The phone's text-to-speech settings, to download more voices (Android app only). */
export function openVoiceSettings() {
  void Native?.openVoiceSettings().catch(() => {});
}

/** Say `text`. `v.done` runs once, however it ends (finished, stopped, or it couldn't speak). */
export function speak(text: string, v: Voice) {
  let over = false;
  const done = () => {
    if (over) return;
    over = true;
    v.done();
  };
  const once: Voice = { start: v.start, word: v.word, done };
  const prefs = getVoicePrefs();
  const pick = currentPick();
  const pitch = prefs.pitch * (pick?.pitch ?? 1);
  if (!voiceList) void listVoices(); // next time it's ready
  if (Native) {
    const id = `s${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    voices.set(id, once);
    wire();
    Native.speak({ text, id, voice: pick?.name ?? '', pitch, rate: prefs.rate }).catch(() => {
      voices.delete(id);
      done();
    });
    return;
  }
  if (typeof speechSynthesis === 'undefined') return done();
  speechSynthesis.cancel();
  // Chrome stops long utterances after ~15 s, so it's said a sentence at a time
  const pieces = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const seq = ++webSpeakSeq;
  let offset = 0;
  const say = (i: number) => {
    if (seq !== webSpeakSeq) return done();
    if (i >= pieces.length) return done();
    const u = new SpeechSynthesisUtterance(pieces[i]);
    const voice = (pick?.name && speechSynthesis.getVoices().find((x) => x.name === pick.name)) || pickWebVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? LANG;
    u.rate = prefs.rate;
    u.pitch = Math.min(2, Math.max(0, pitch));
    const base = offset;
    if (i === 0) u.onstart = () => once.start?.();
    u.onboundary = (e) => e.name === 'word' && once.word?.(base + e.charIndex);
    u.onend = () => {
      offset += pieces[i].length;
      once.word?.(offset);
      say(i + 1);
    };
    u.onerror = () => done();
    speechSynthesis.speak(u);
  };
  say(0);
}

/** Stop talking at once. */
export function hush() {
  if (Native) {
    const waiting = [...voices.values()];
    voices.clear();
    void Native.stopSpeaking().catch(() => {});
    waiting.forEach((v) => v.done());
    return;
  }
  webSpeakSeq++;
  try {
    speechSynthesis.cancel();
  } catch {}
}
