/**
 * Devanagari → simple Roman letters, the way people type Hindi in English
 * ("रवि का फोन रेडी कर दो" → "ravi ka phon redi kar do"). Nova understands
 * Hindi, Hinglish and English by bringing all three to the same letters first.
 *
 * Long vowels become short ones (ा → a, ी → i, ू → u), which is also how
 * names are usually written ("कुमार" → "kumar"). The silent "a" at the end of
 * a word, and between syllables where Hindi drops it, is left out
 * ("करना" → "karna", "समझ" → "samajh").
 */

const CONS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
  ळ: 'l', क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
};
// the same letters written with a separate dot (nukta)
const NUKTA: Record<string, string> = { क: 'q', ख: 'kh', ग: 'g', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f', य: 'y' };

const VOWEL: Record<string, string> = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e', ऎ: 'e', ऒ: 'o',
};
const MATRA: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e', 'ॆ': 'e', 'ॊ': 'o',
};
const DIGITS = '०१२३४५६७८९';
const HALANT = '्';
const NUKTA_SIGN = '़';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';
const VISARGA = 'ः';

export const hasDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);

/** One syllable: a consonant (or a lone vowel) and the vowel sound after it. */
interface Syl {
  c: string; // consonant letters ('' for a lone vowel)
  v: string; // vowel letters ('a' = the inherent vowel, may be dropped)
  inherent: boolean;
  tail: string; // n / h after the vowel (anusvara, chandrabindu, visarga)
}

function wordToRoman(word: string): string {
  const syl: Syl[] = [];
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (CONS[ch] !== undefined) {
      let c = CONS[ch];
      if (chars[i + 1] === NUKTA_SIGN) {
        c = NUKTA[ch] ?? c;
        i++;
      }
      syl.push({ c, v: 'a', inherent: true, tail: '' });
    } else if (MATRA[ch] !== undefined) {
      const last = syl[syl.length - 1];
      if (last) {
        last.v = MATRA[ch];
        last.inherent = false;
      }
    } else if (ch === HALANT) {
      const last = syl[syl.length - 1];
      if (last) {
        last.v = '';
        last.inherent = false;
      }
    } else if (VOWEL[ch] !== undefined) {
      syl.push({ c: '', v: VOWEL[ch], inherent: false, tail: '' });
    } else if (ch === ANUSVARA || ch === CHANDRABINDU || ch === VISARGA) {
      const last = syl[syl.length - 1];
      if (last) last.tail += ch === VISARGA ? 'h' : 'n';
    } else if (DIGITS.includes(ch)) {
      syl.push({ c: String(DIGITS.indexOf(ch)), v: '', inherent: false, tail: '' });
    } else if (ch === NUKTA_SIGN) {
      // stray dot: ignore
    } else {
      syl.push({ c: ch, v: '', inherent: false, tail: '' });
    }
  }
  // Drop the silent "a": at the end of a word (but not in one-letter words like "न"),
  // and in the middle when a vowel comes before it and a sounded vowel after it.
  const hasVowel = (s: Syl | undefined) => !!s && s.v !== '';
  for (let i = syl.length - 1; i >= 0; i--) {
    const s = syl[i];
    if (!s.inherent || s.tail) continue;
    if (i === syl.length - 1) {
      if (syl.length > 1) s.v = '';
    } else if (i > 0 && hasVowel(syl[i - 1]) && hasVowel(syl[i + 1]) && syl[i + 1].c !== '') {
      s.v = '';
    }
  }
  let out = '';
  for (let i = 0; i < syl.length; i++) {
    const s = syl[i];
    let tail = s.tail;
    // anusvara before p/b/m sounds like "m"
    if (tail === 'n' && /^(p|b|m)/.test(syl[i + 1]?.c ?? '')) tail = 'm';
    out += s.c + s.v + tail;
  }
  return out;
}

/** Transliterate text; anything that isn't Devanagari is kept as it is. */
export function toRoman(text: string): string {
  if (!hasDevanagari(text)) return text;
  return text.replace(/[ऀ-ॿ]+/g, (w) => {
    // keep the Hindi full stop as a full stop
    if (w === '।' || w === '॥') return '.';
    return wordToRoman(w.replace(/[।॥]/g, ''));
  });
}

/** "ravi kumar" → "Ravi Kumar" */
export const titleCase = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
