/**
 * The thinking behind a spoken conversation with Spotr, kept apart from the microphone so it can
 * be tested:
 *
 * - `turnWait`: how long a pause means you've finished. Longer when the sentence is clearly still
 *   going ("and…", "so um", "matlab"), shorter after a complete question.
 * - `bestHeard` + `fixHeard`: of the recogniser's guesses, the one that makes most sense in a gym,
 *   with the usual mishearings put right ("dead lift" → deadlift, "squad" → squat).
 * - `isEcho`: is the mic only hearing Spotr's own voice from the speaker?
 * - `stopWord`: "stop", "wait", "ruko", "bas": cut Spotr off at once.
 * - `speakable`: a reply as it should be said out loud: no bullets, emoji or links, short.
 * - `yesNo`: a spoken answer to "Shall I delete it?".
 */

const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter(Boolean);

// ---------- when you've finished talking ----------

/** Words a sentence doesn't end on: you're still thinking (English and Hinglish). */
const HANGING = new Set(
  'and or but so because cause like um umm uh uhh hmm er erm then also with for to of the a an my is are was if when which that what how about maybe actually basically like aur ya ki ke ka ko toh to matlab lekin par phir jaise mera meri kya bhi aur'.split(' '),
);

/** The shortest and longest pause (ms) that ends your turn. */
export const TURN_MIN = 1100;
export const TURN_MAX = 3400;

/**
 * How long a pause (ms) after `text` means you've finished. A complete question or command
 * ends sooner; a trailing "and", "um" or a lone word waits for the rest.
 */
export function turnWait(text: string): number {
  const t = text.trim();
  if (!t) return TURN_MAX;
  const w = words(t);
  const last = w[w.length - 1] ?? '';
  let ms = 1700;
  if (HANGING.has(last)) ms = TURN_MAX;
  else if (w.length <= 2) ms = 2500; // "bench press…" is usually the start of something
  else if (/[?.!]$/.test(t)) ms = TURN_MIN;
  else if (w.length >= 8) ms = 1400; // a long, complete-sounding thought
  return Math.max(TURN_MIN, Math.min(TURN_MAX, ms));
}

// ---------- hearing the right words ----------

/** Words the recogniser should expect in a gym chat (also sent to Android as hints). */
export const GYM_WORDS = [
  'Spotr', 'ANVIL', 'deadlift', 'Romanian deadlift', 'RDL', 'squat', 'front squat', 'goblet squat', 'bench press', 'incline bench', 'overhead press', 'military press',
  'pull-up', 'chin-up', 'lat pulldown', 'barbell row', 'cable row', 'face pull', 'bicep curl', 'hammer curl', 'tricep pushdown', 'skull crusher', 'dips', 'lunges',
  'Bulgarian split squat', 'hip thrust', 'leg press', 'leg curl', 'leg extension', 'calf raise', 'lateral raise', 'shrugs', 'plank', 'push-up', 'burpee', 'kettlebell',
  'dumbbell', 'barbell', 'reps', 'sets', 'rest timer', 'superset', 'drop set', 'PR', 'one rep max', 'RPE', 'warm-up', 'cool-down', 'cardio', 'HIIT', 'mobility',
  'protein', 'creatine', 'whey', 'calories', 'macros', 'carbs', 'deload', 'hypertrophy', 'progressive overload', 'push day', 'pull day', 'leg day', 'upper body', 'lower body',
  'glutes', 'hamstrings', 'quads', 'lats', 'delts', 'traps', 'triceps', 'biceps', 'forearms', 'abs', 'core', 'kg',
];

/** The usual mishearings, whole words only. */
const FIXES: [RegExp, string][] = [
  [/\b(?:dead|debt|dad) ?lift(s?)\b/gi, 'deadlift$1'],
  [/\bromanian dead ?lift\b/gi, 'Romanian deadlift'],
  [/\b(?:are d l|r d l|our dl)\b/gi, 'RDL'],
  [/\bsquads?\b(?=\s+(?:form|depth|rack|set|sets|reps|day|today|variation|variations|\d))/gi, 'squat'],
  [/\bbench (?:breast|prez|prep|rest)\b/gi, 'bench press'],
  [/\bover ?head (?:prez|rest|breast)\b/gi, 'overhead press'],
  [/\blat (?:pull ?down|pool down|pulled down)\b/gi, 'lat pulldown'],
  [/\b(?:pull ups|pool ups|pull-ups)\b/gi, 'pull-ups'],
  [/\b(?:chin ups)\b/gi, 'chin-ups'],
  [/\bpush ups\b/gi, 'push-ups'],
  [/\b(?:bicep|biceps|by step|bye sep) curls?\b/gi, 'bicep curls'],
  [/\btry ceps?\b/gi, 'triceps'],
  [/\b(?:glued|glute) bridges?\b/gi, 'glute bridge'],
  [/\bhip (?:trust|thrusts?)\b/gi, 'hip thrust'],
  [/\bham strings?\b/gi, 'hamstrings'],
  [/\bcreating\b(?=\s+(?:daily|every|supplement|powder|monohydrate|dose|loading|\d))/gi, 'creatine'],
  [/\b(?:create in|creatin|kreatine)\b/gi, 'creatine'],
  [/\b(?:way protein|whey protein|wei protein)\b/gi, 'whey protein'],
  [/\b(?:pr's|p r|pee are)\b/gi, 'PR'],
  [/\b(?:r p e|are p e)\b/gi, 'RPE'],
  [/\b(?:hit training|hit workout)\b/gi, 'HIIT workout'],
  [/\bsuper set\b/gi, 'superset'],
  [/\bdrop sets?\b/gi, 'drop set'],
  [/\b(?:d load|de load)\b/gi, 'deload'],
  [/\b(?:spot r|spot her)\b(?=[,?!.]?\s*$)/gi, 'Spotr'],
  [/\b(\d+)\s*(?:kgs|kilos?|kilograms?|kg)\b/gi, '$1 kg'],
  [/\b(\d+)\s*(?:raps|wraps|reaps)\b/gi, '$1 reps'],
  [/\b(?:raps|wraps)\b(?=\s+(?:of|each|per|left))/gi, 'reps'],
];

/** Put the usual gym mishearings right. */
export function fixHeard(text: string): string {
  let t = text.replace(/\s+/g, ' ').trim();
  for (const [re, to] of FIXES) t = t.replace(re, to);
  return t;
}

const GYM_SET = new Set(GYM_WORDS.flatMap((p) => words(p)));

/**
 * The recogniser's guesses, best first, with its own confidence (-1 when it gives none): the
 * one to use. Its first guess wins unless another one is close in confidence and clearly more
 * about training.
 */
export function bestHeard(texts: string[], confidences: number[] = []): string {
  const list = texts.map((t, i) => ({ t: fixHeard(t), c: confidences[i] ?? -1, i })).filter((x) => x.t);
  if (!list.length) return '';
  const gym = (t: string) => words(t).filter((w) => GYM_SET.has(w)).length;
  const first = list[0];
  let best = first;
  let bestScore = gym(first.t);
  for (const x of list.slice(1)) {
    const score = gym(x.t);
    const close = first.c < 0 || x.c < 0 || first.c - x.c < 0.25;
    if (close && score >= bestScore + 1) {
      best = x;
      bestScore = score;
    }
  }
  return best.t;
}

// ---------- talking over Spotr ----------

/**
 * While Spotr is speaking, the mic may pick up Spotr itself through the speaker. `heard` is
 * only an echo when nearly all of its words are in what Spotr has said so far.
 */
export function isEcho(heard: string, spoken: string): boolean {
  const h = words(heard);
  if (!h.length) return true;
  const s = new Set(words(spoken));
  const own = h.filter((w) => s.has(w)).length;
  return own / h.length >= 0.7;
}

const STOPS = /\b(?:stop|wait|hold on|hang on|pause|enough|okay stop|ok stop|shut up|quiet|ruko|ruk ja|ruko na|bas|bas karo|chup)\b/i;

/** Words that cut Spotr off straight away. */
export const stopWord = (heard: string) => STOPS.test(heard);

/**
 * What you said after cutting in: the words at the start that are Spotr's own (heard through the
 * speaker before you spoke) are dropped.
 */
export function afterEcho(heard: string, spoken: string): string {
  const s = new Set(words(spoken));
  const parts = heard.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < parts.length && words(parts[i]).every((w) => s.has(w))) i++;
  return parts.slice(i).join(' ');
}

/** Enough new words to be you talking, not noise: cut Spotr off and listen. */
export function interrupts(heard: string, spoken: string): boolean {
  if (stopWord(heard)) return true;
  if (isEcho(heard, spoken)) return false;
  const s = new Set(words(spoken));
  return words(heard).filter((w) => !s.has(w)).length >= 2;
}

// ---------- Spotr's answer out loud ----------

/** Longest reply read out in full (characters); past it, the start is said and the rest shown. */
export const SPEAK_MAX = 420;

/**
 * A reply as it should be said: no bullets, numbering, emoji, links or markdown, and no more than
 * a few sentences. `more` says the rest is on screen.
 */
export function speakable(reply: string): { text: string; more: boolean } {
  let t = reply
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, '')
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1 by $2')
    .replace(/\bkg\b/gi, 'kilos')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\.{2,}/g, '.')
    .replace(/([.!?])\s*\./g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= SPEAK_MAX) return { text: t, more: false };
  const sentences = t.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [t];
  let out = '';
  for (const s of sentences) {
    if ((out + s).length > SPEAK_MAX) break;
    out += s;
  }
  if (!out) out = t.slice(0, SPEAK_MAX).replace(/\s+\S*$/, '') + '.';
  return { text: out.trim(), more: true };
}

// ---------- yes or no ----------

const YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|please do|confirm|delete it|haan|ha|han|haan ji|ji|theek hai|thik hai|kar do|kardo)\b/i;
const NO = /^(?:no|nope|nah|don'?t|do not|cancel|keep it|leave it|nahi|nahin|mat karo|rehne do|rehne de)\b/i;

/** A spoken yes or no to a question Spotr asked, or null if it's something else. */
export function yesNo(heard: string): boolean | null {
  const t = heard.trim().replace(/^(?:uh|um|hmm|so|well)[, ]+/i, '');
  if (words(t).length > 5) return null;
  if (NO.test(t)) return false;
  if (YES.test(t)) return true;
  return null;
}
