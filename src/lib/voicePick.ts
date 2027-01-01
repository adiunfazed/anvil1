/**
 * Which of the phone's voices Spotr speaks with. Android and browsers don't say whether a voice
 * is male or female, so it's read from the voice's name: the names Google's speech engine,
 * Samsung's, Apple's and Microsoft's use, or "male"/"female" written in the name.
 *
 * Installed voices come first (they start at once and work offline); a voice that has to stream
 * from the internet is used only when nothing installed fits. When the phone has no voice of the
 * chosen kind at all, the nearest voice is used with its pitch moved towards it.
 */

export type Gender = 'male' | 'female';

export interface VoiceInfo {
  name: string;
  lang: string;
  /** works without the internet */
  local: boolean;
  /** Android's quality score (higher is better); 0 when unknown */
  quality?: number;
}

// Google's speech engine (Android): the voice code inside names like "en-in-x-end-local"
const G_MALE = ['en-in-x-end', 'en-gb-x-rjs', 'en-gb-x-gbb', 'en-gb-x-gbd', 'en-us-x-iom', 'en-us-x-iol', 'en-us-x-tpd', 'en-au-x-aub', 'en-au-x-aud'];
const G_FEMALE = ['en-in-x-ahp', 'en-in-x-cxx', 'en-gb-x-gba', 'en-gb-x-gbc', 'en-gb-x-gbg', 'en-us-x-iob', 'en-us-x-iog', 'en-us-x-tpc', 'en-us-x-tpf', 'en-us-x-sfg', 'en-au-x-aua', 'en-au-x-auc'];
// browsers and other engines
const N_MALE = ['ravi', 'rishi', 'prabhat', 'hemant', 'david', 'mark', 'guy', 'george', 'daniel', 'alex', 'fred', 'arthur', 'aaron', 'oliver', 'james', 'ryan', 'thomas', 'gordon', 'lee', 'rocko', 'eddy', 'reed'];
const N_FEMALE = ['heera', 'neerja', 'veena', 'kajal', 'swara', 'zira', 'aria', 'jenny', 'samantha', 'karen', 'moira', 'tessa', 'victoria', 'susan', 'hazel', 'libby', 'sonia', 'natasha', 'catherine', 'serena', 'martha', 'kathy', 'sandy', 'shelley', 'flo', 'grandma'];

/** male, female, or null when the name doesn't say. */
export function genderOf(name: string): Gender | null {
  const n = name.toLowerCase();
  if (/(^|[^a-z])female|#female|\bwoman\b/.test(n)) return 'female';
  if (/(^|[^a-z])male|#male|\bman\b/.test(n)) return 'male';
  if (G_MALE.some((c) => n.startsWith(c))) return 'male';
  if (G_FEMALE.some((c) => n.startsWith(c))) return 'female';
  const words = n.split(/[^a-z]+/);
  if (words.some((w) => N_MALE.includes(w))) return 'male';
  if (words.some((w) => N_FEMALE.includes(w))) return 'female';
  return null;
}

const langScore = (lang: string) => {
  const l = lang.toLowerCase().replace('_', '-');
  return l === 'en-in' ? 30 : l === 'en-gb' ? 20 : l === 'en-us' ? 18 : l.startsWith('en') ? 10 : 0;
};

export interface Pick {
  /** the voice to use, or null for the phone's default */
  name: string | null;
  /** multiply the pitch by this: 1 normally; less or more when no voice of the kind exists */
  pitch: number;
  /** true when the right kind of voice had to be faked with pitch */
  approximate: boolean;
}

/** The best voice of `gender`: installed before streamed, Indian English first, then quality. */
export function pickVoice(voices: VoiceInfo[], gender: Gender): Pick {
  const en = voices.filter((v) => langScore(v.lang) > 0);
  const score = (v: VoiceInfo) => (v.local ? 1000 : 0) + langScore(v.lang) + Math.min(9, (v.quality ?? 0) / 100);
  const best = (list: VoiceInfo[]) => [...list].sort((a, b) => score(b) - score(a))[0];
  const match = best(en.filter((v) => genderOf(v.name) === gender));
  if (match && (match.local || !en.some((v) => v.local))) return { name: match.name, pitch: 1, approximate: false };
  // nothing installed of that kind: an installed voice that isn't the other kind, moved in pitch
  const other: Gender = gender === 'male' ? 'female' : 'male';
  const neutral = best(en.filter((v) => v.local && genderOf(v.name) !== other)) ?? best(en.filter((v) => v.local)) ?? best(en);
  if (match && !neutral) return { name: match.name, pitch: 1, approximate: false };
  const shift = gender === 'male' ? 0.8 : 1.15;
  const neutralKind = neutral ? genderOf(neutral.name) : null;
  return { name: neutral?.name ?? null, pitch: neutralKind === gender ? 1 : shift, approximate: neutralKind !== gender };
}
