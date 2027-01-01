/**
 * Making sense of what the microphone heard, before Nova reads it.
 *
 * - The phone's recogniser offers a few guesses for each phrase; we pick the one that fits a shop
 *   best (known customer names, brands, devices, statuses, money words), not just its top guess.
 * - Words it commonly mishears in shop talk are put right ("what's up" → WhatsApp, "Ravie" → Ravi
 *   when Ravi is a customer).
 * - We decide when the person has finished: a short pause ends a complete sentence, but a pause
 *   after "and", "aur", "ki" or half a phone number means they're still thinking, so Nova waits.
 * - While Nova is talking, the microphone also hears Nova. Anything that matches what Nova is
 *   saying is ignored, so only the person's own words can interrupt her.
 */
import { fold, isShopWord, tokenize } from './nlu';
import { toRoman } from './translit';

export interface Alternative {
  transcript: string;
  confidence: number;
}

/** What Nova knows that helps hearing: this shop's customer names. */
export interface Vocab {
  names: string[];
}

const folded = (s: string) => fold(toRoman(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' '));

function nameSet(v: Vocab): Set<string> {
  const out = new Set<string>();
  for (const n of v.names) for (const part of n.split(/\s+/)) if (part.length >= 3) out.add(folded(part).trim());
  return out;
}

/** How well a guess fits shop talk (higher is better). */
export function fitScore(text: string, vocab: Vocab): number {
  const names = nameSet(vocab);
  const toks = tokenize(text);
  if (!toks.length) return 0;
  let hits = 0;
  for (const t of toks) if (names.has(t.f) || isShopWord(t.f) || /\d/.test(t.f)) hits++;
  return hits / toks.length;
}

/** The recogniser's guess that best fits, weighing its own confidence. */
export function pickAlternative(alts: Alternative[], vocab: Vocab): string {
  const usable = alts.filter((a) => a.transcript.trim());
  if (!usable.length) return '';
  // engines that don't report confidence say 0 for every guess: trust their order then
  const conf = (a: Alternative, i: number) => (a.confidence > 0 ? a.confidence : 1 - i * 0.1);
  let best = usable[0];
  let bestScore = -1;
  usable.forEach((a, i) => {
    const score = conf(a, i) + 0.35 * fitScore(a.transcript, vocab);
    if (score > bestScore + 1e-9) {
      best = a;
      bestScore = score;
    }
  });
  return best.transcript.trim();
}

// ---------- putting misheard words right ----------

/** Phrases recognisers get wrong in shop talk. Whole words only, case-insensitive. */
const PHRASES: [RegExp, string][] = [
  [/\b(what['’]?s ?app?|whats up|what['’]s up|whatsup|what sap|vats app)\b/gi, 'WhatsApp'],
  [/\b(by|via|on|through|from) (you pay|u pay|you pee|you p i|u p i|you pi)\b/gi, '$1 UPI'],
  [/\bu\.?p\.?i\.?\b/gi, 'UPI'],
  [/\badvanced\b/gi, 'advance'],
  [/\bin progress\b/gi, 'in progress'],
  [/\brupees?\b/gi, 'rupees'],
  [/^(nava|noah|nowa|nobba|nova's|novaa|noa)\b[,]?\s*/i, 'Nova, '],
  [/\b(mark as|mark it|is|are|it's|its|ho gaya|hogaya) (reddy|redi|rady|radhe)\b/gi, '$1 ready'],
];

// common words that must never be "corrected" into a customer's name
const COMMON = new Set(
  'the and for with from this that have what when where which will your phone ready paid cash screen battery price entry done okay haan nahi karo kardo diya gaya hai hain mera meri tera uska iska aaya aayi bhai sir madam today kal aaj mobile laptop watch delete remove show open call send message money rupees advance number name problem repair change kitna kitne sabhi'
    .split(' ')
    .map((w) => fold(w)),
);

// edit distance, with a swap of two neighbouring letters counting as one
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Put right what the microphone commonly mishears. Typed text isn't touched. */
export function fixHeard(text: string, vocab: Vocab): string {
  let out = text.replace(/\s+/g, ' ').trim();
  const names = vocab.names.flatMap((n) => n.split(/\s+/)).filter((p) => p.length >= 3);
  const nameKeys = new Set(names.map((n) => folded(n).trim()));
  for (const [re, to] of PHRASES) {
    // "Reddy" is a real surname: leave it when a customer is called that
    if (to.includes('ready') && [...nameKeys].some((k) => /^red+[iy]$/.test(k))) continue;
    out = out.replace(re, to);
  }
  if (!names.length) return out;
  // a word one or two letters off a customer's name, that isn't a common word, is that name
  return out
    .split(' ')
    .map((word) => {
      const bare = word.replace(/[^\p{L}\p{M}]/gu, '');
      if (bare.length < 4 || /[\u0900-\u097F]/.test(bare)) return word;
      const k = folded(bare).trim();
      if (!k || nameKeys.has(k) || COMMON.has(k) || isShopWord(k)) return word;
      let best: string | null = null;
      let bestD = 99;
      for (const n of names) {
        const nk = folded(n).trim();
        const limit = nk.length >= 7 ? 2 : 1;
        const dd = distance(k, nk);
        if (dd <= limit && dd < bestD && Math.abs(nk.length - k.length) <= limit) {
          best = n;
          bestD = dd;
        }
      }
      return best ? word.replace(bare, best) : word;
    })
    .join(' ');
}

// ---------- knowing when they've finished ----------

// words that leave a sentence open: the person is still going
const OPEN_END =
  /\b(and|aur|or|ya|but|lekin|phir|fir|then|so|to|toh|ki|ka|ke|ko|se|ne|mein|me|with|for|of|the|a|an|is|are|number|rupees|rupaye|rupay|advance|price|name|naam|matlab|like|um+|uh+|hm+|er+|wo|woh|vo|jo|jaise|means|i|my|mera|meri|uska|uski|we|hai ki|because|kyunki)$/i;
const FILLER_ONLY = /^(um+|uh+|hm+|er+|ah+|haan+|ha|matlab|wo|woh|vo|so|like|acha|achha|ok|okay)$/i;

/** True when all they said is "umm", "matlab" and the like. */
export const isFillerOnly = (text: string) => {
  const words = toRoman(text).toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return !words.length || words.every((w) => FILLER_ONLY.test(w));
};

/**
 * How long a pause (ms) means they've finished. A complete-sounding sentence ends after a short
 * pause; a sentence left open ("…aur", "…number 98765") gets longer to think.
 */
export function endpointDelay(text: string): number {
  const t = toRoman(text).toLowerCase().replace(/[.,!?।]+$/g, '').trim();
  if (!t || isFillerOnly(t)) return 3200;
  if (OPEN_END.test(t)) return 2800;
  // part of a phone number: a run of digits shorter than ten
  const digits = (t.match(/[\d\s]+$/)?.[0] ?? '').replace(/\s/g, '');
  if (digits.length >= 3 && digits.length < 10) return 2600;
  // one or two words ("Ravi", "haan") are often the start of something longer
  const words = t.split(/\s+/).length;
  if (words <= 2) return 1900;
  return 1350;
}

// ---------- telling the person apart from Nova's own voice ----------

const wordsOf = (s: string) => folded(s).split(/\s+/).filter((w) => w.length >= 2);

/**
 * True when what the microphone heard is most likely Nova herself (coming out of the speaker),
 * not the person. Compares the words heard with what Nova is saying.
 */
export function isEcho(heard: string, spoken: string): boolean {
  const h = wordsOf(heard);
  if (!h.length) return true;
  const s = new Set(wordsOf(spoken));
  if (!s.size) return false;
  const inSpoken = h.filter((w) => s.has(w)).length;
  return inSpoken / h.length >= 0.5;
}

/** Enough of the person's own words to stop Nova mid-sentence (not just "haan" or a cough). */
export function interrupts(heard: string, spoken: string): boolean {
  if (isEcho(heard, spoken)) return false;
  const words = wordsOf(heard).filter((w) => !FILLER_ONLY.test(w));
  return words.length >= 2 || (words.length === 1 && words[0].length >= 4);
}

/** Say money and symbols the way a person would. */
export function speakable(text: string, lang: 'hi' | 'en'): string {
  return text
    // entry numbers: nobody wants them read out (with the "on"/"for" in front of them)
    .replace(/(\s+(?:on|for|of|entry|no\.?))?\s*#?\b([2-9A-HJKMNP-Z]{8})\b/g, (m, _pre, id: string) => (/\d/.test(id) && /[A-Z]/.test(id) ? '' : m))
    .replace(/:\s*\n+\d+\.\s*/g, ': ')
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_, n: string) => (lang === 'hi' ? `${n} रुपये` : `${n} rupees`))
    .replace(/\s*→\s*/g, lang === 'hi' ? ' से ' : ' to ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\n+\d+\.\s*/g, '. ')
    .replace(/\n+/g, '. ')
    .replace(/[“”"]/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([.,!?।])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
