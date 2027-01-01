/**
 * Nova's understanding of what was said or typed, in English, Hindi or Hinglish.
 *
 * Everything is brought to simple Roman letters first (see translit.ts), then
 * "folded" so different spellings meet ("phone"/"फोन" → "fon", "ready"/"रेडी" →
 * "redi"). Words are kept with their original form, so a problem said in Hindi
 * is saved in Hindi.
 *
 * Pure functions, no network: what's said never leaves the phone.
 */
import { DEVICES, type DeviceKey } from '../lib/devices';
import { todayISO } from '../lib/format';
import { normalizePhone } from '../lib/phone';
import { hasDevanagari, titleCase, toRoman } from './translit';

export interface Tok {
  raw: string; // as said (may be Devanagari)
  rom: string; // Roman letters, lower case
  f: string; // folded, for matching
  i: number;
  clause: number;
}

/** Fold spellings together: ph→f, w→v, z→j, double vowels → single, doubled letters → one. */
export function fold(word: string): string {
  return word
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/([bcdfghjklmnprstv])\1+/g, '$1');
}

const CONNECTORS = new Set(['aur', 'and', 'also', 'plus', 'lekin', 'but', 'phir', 'fir', 'then', 'or']);

export function tokenize(text: string): Tok[] {
  // "at the rate" is how "@" is said in UPI IDs
  const prepared = text
    .replace(/\s+(?:at the rate(?: of)?|एट द रेट|ऐट द रेट)\s+/gi, '@')
    .replace(/[“”"]/g, ' ')
    .replace(/₹\s*/g, '₹ ');
  const out: Tok[] = [];
  let clause = 0;
  const parts = prepared.split(/(\s+|[,;!?।]+|\.(?=\s|$))/);
  for (const part of parts) {
    if (!part || /^\s+$/.test(part)) continue;
    if (/^[,;!?।.]+$/.test(part)) {
      clause++;
      continue;
    }
    const raw = part.replace(/^[([]+|[)\]:]+$/g, '');
    if (!raw) continue;
    const rom = toRoman(raw).toLowerCase().replace(/[’']s$/, "'s");
    const f = fold(rom.replace(/[’']/g, ''));
    if (CONNECTORS.has(f)) {
      clause++;
      continue;
    }
    out.push({ raw, rom, f, i: out.length, clause });
  }
  return out;
}

// ---------- word lists (folded) ----------

/** A whole-word list, folded the same way as what's said ("call" → "cal", "show" → "shov"). */
export const re = (words: string) => new RegExp(`^(?:${[...new Set(words.split('|').flatMap((w) => [w, fold(w)]))].join('|')})$`);

export const W = {
  yes: re('yes|yeah|yep|yup|ya|han|ha|hanji|haji|ji|thik|thik hai|theek|tik|ok|okay|okk|oke|sure|sahi|bilkul|kar do|kardo|karo|save|done|confirm|correct|right|haa|hm+|hmm+'),
  no: re('no|nope|nahi|nahin|nai|na|mat|nhi|galat|wrong'),
  cancel: re('cancel|kensal|chodo|chhodo|chod|rehne|rahne|ruko|stop|band|bas|leave|forget|nevermind'),
  skip: re('skip|nahi|nahin|na|kuch|nothing|none|no|baad|later|chodo|chhodo|pata'),
  undo: re('undo|vapas|wapas|revert|ulta'),
  // things to do
  add: re('add|ad|naya|nayi|naye|new|jodo|jod|dalo|daalo|dal|enter|create|register|banao|bana|likho|likh|note|entry|aya|ayi|aye|laya|layi|lae|lay|layo|diya|diye|dia|received|risiv|jama|drop|dropped|leke|lekar'),
  ready: re('redi|ready|redy|taiyar|tayar|tayyar|teyar|complete|completed|komplit|fixed|fix|thik|repaired|bangaya|ban|done'),
  delivered: re('deliver|delivered|dilivar|dilivard|deliverd|diliver|dilivered|dilivari|delivery|handed|handover|collected|kalekt|pickup|picked|legaya|legayi|returned|ritarn'),
  progress: re('progres|progress|chal|chalu|reopen|vapas'),
  paid: re('paid|ped|pay|pe|payment|pement|paisa|paise|pese|rupay|rupaye|rupye|rupee|rupees|rs|cash|kaish|kesh|upi|yupiai|gpay|gugalpe|phonepe|fonpe|paytm|petiem|online|mila|mile|mil|received|baki|baaki'),
  del: re('delete|dilit|dilet|remove|rimuv|hatao|hata|mitao|mita|nikalo|nikal|erase'),
  edit: re('change|chenj|badlo|badal|update|apdet|edit|set|karo|kar|kardo|correct|fix|sudharo|thik'),
  whatsapp: re('vhatsap|vhatsaep|vatsap|watsapp|vhatsapp|vatsaep|whatsapp|watsap|message|mesej|maisej|mesaj|msg|inform|remind|reminder|rimaind|bhejo|bhej|send|sms'),
  call: re('call|kol|kal|fon|phone|ring|lagao|baat'),
  show: re('dikhao|dikha|show|so|open|kholo|khol|batao|bata|status|kya|kaha|kahan|kidhar|where|find|dhundo|dhundho|search|details|detail|info'),
  // references to "it"
  it: re('it|this|that|isko|usko|uska|uski|uske|iska|iski|iske|ise|use|vo|voh|vah|yeh|ye|yah|same|vahi|vohi|isi|usi|unka|inka|unko|inko|them'),
  // fillers that are never names
  filler: re('ek|a|an|the|naya|nayi|naye|new|add|ad|entry|customer|kastamar|grahak|ye|yeh|is|iska|uska|mera|meri|mere|abhi|aj|aaj|please|plij|nova|hi|hello|ok|okay|karo|kar|do|jodo|dalo|daalo|for|ka|ki|ke|ko|se|ne|hai|he|h|tha|thi|ho|hua|hui|sir|madam|bhai|bhaiya|didi|ji|mr|mrs|ms|shri|sri|smt|naam|name|named|called|its|was|my|me|i|to|of|is|are|vala|vali|vale|wala|wali|wale|aya|ayi|aye|ai|laya|layi|leke|lekar|abhi|jaldi|today|sath|saath|aur|and'),
  hindi: re('ka|ki|ke|hai|hain|he|kar|karo|kardo|do|ko|se|me|mein|mai|main|aya|ayi|diya|diye|gaya|gayi|vala|vali|kya|kab|kitna|kitne|kitni|kaun|kon|kahan|kisne|kiske|kiska|kisko|aj|baki|baaki|paisa|paise|mila|mile|hui|hue|ne|kaisi|kaisa|haal|mera|meri|uska|iska|usko|isko|uski|iski|unka|unko|bhejo|dikhao|batao|nahi|nahin|han|ji|abhi|naya|nayi|tak|liye|par|aur|hua|hui|tha|thi|raha|rahi|dena|lena|jao|chahiye|kijiye|dijiye|bataiye|dikhaiye|kaise|kyun|sab|kuch|bhi|lagao|daalo|jodo|hatao|wala|wali'),
};

export const isWord = (t: Tok | undefined, set: RegExp) => !!t && set.test(t.f);
export const anyWord = (toks: Tok[], set: RegExp) => toks.some((t) => set.test(t.f));

/** Reply in Hindi when Hindi was used (Devanagari, or Hinglish words). */
export function detectLang(text: string, toks: Tok[]): 'hi' | 'en' {
  if (hasDevanagari(text)) return 'hi';
  return toks.filter((t) => W.hindi.test(t.f)).length >= 2 ? 'hi' : 'en';
}

// ---------- devices and brands ----------

const DEVICE_WORDS: [RegExp, DeviceKey][] = [
  [re('mobail|mobile|mobil|mobaail|fon|fone|phone|smartfon|smartphone|aifon|iphone|ifon|handset|sel|cell|selfon|cellphone'), 'mobile'],
  [re('laptop|laiptop|leptop|laptap|notebook|notbuk|macbook|mekbuk|maikbuk|chromebook'), 'laptop'],
  [re('vach|vatch|watch|ghari|ghadi|gadi|smartvach|smartwatch|clock|klok|ghanta'), 'watch'],
  [re('tablet|teblet|taiblet|tab|tabet|aipad|ipad|ipaid|aipaid'), 'tablet'],
  [re('spikar|speaker|spekar|earbuds|irbads|irbuds|earbud|airbuds|erbads|earfon|earphone|irfon|headfon|hedfon|headphone|haidfon|headset|hedset|neckband|nekband|airpods|erpods|soundbar|saundbar|blututh|bluetooth|audio|odio'), 'audio'],
  [re('tv|tivi|tiv|teevee|television|telivijan|led|smarttv'), 'tv'],
  [re('computer|kampyutar|kompyutar|kampyutr|pc|pisi|desktop|desktap|cpu|sipiyu|monitor|monitar'), 'computer'],
];

// [spelling, brand, device it implies, how the model starts ("iPhone 13")]
const BRANDS: [RegExp, string, DeviceKey?, string?][] = [
  [re('samsung|saimsang|samsang|semsung|semsang|sansung'), 'Samsung'],
  [re('apple|epal|aipal|apal|epl|aple'), 'Apple'],
  [re('ifone|iphone|aifon|ifon'), 'Apple', 'mobile', 'iPhone'],
  [re('ipad|aipad|ipaid|aipaid'), 'Apple', 'tablet', 'iPad'],
  [re('macbook|mekbuk|maikbuk'), 'Apple', 'laptop', 'MacBook'],
  [re('airpods|erpods'), 'Apple', 'audio', 'AirPods'],
  [re('vivo|vivoo|vibo'), 'Vivo'],
  [re('opo|oppo|opu'), 'Oppo'],
  [re('redmi|redami|redmee|ridmi'), 'Redmi'],
  [re('xiaomi|shaomi|siaomi|jiaomi|mi'), 'Xiaomi'],
  [re('realme|rialmi|realmi|riyalmi|rilmi'), 'Realme'],
  [re('oneplus|vanplas|vanplus|onplus|vanples'), 'OnePlus'],
  [re('motorola|motorala|moto'), 'Motorola'],
  [re('poko|poco'), 'Poco'],
  [re('ikoo|iqoo|aikoo|aiku|iku'), 'iQOO'],
  [re('nokia|nokiya'), 'Nokia'],
  [re('pixel|piksal|piksel|google|gugal'), 'Google'],
  [re('hp|echpi|echpee'), 'HP'],
  [re('del|dell'), 'Dell'],
  [re('lenovo|linovo|lenevo'), 'Lenovo'],
  [re('asus|esus|asas'), 'Asus'],
  [re('acer|esar|aisar|eser'), 'Acer'],
  [re('msi|emesai'), 'MSI'],
  [re('titan|taitan|taitn'), 'Titan', 'watch'],
  [re('fastrack|fastrek|fastraik|fastrak|fasttrack'), 'Fastrack', 'watch'],
  [re('sonata|sonta'), 'Sonata', 'watch'],
  [re('casio|kasio|kasiyo'), 'Casio', 'watch'],
  [re('timex|taimeks|taimex'), 'Timex', 'watch'],
  [re('fossil|fosil'), 'Fossil', 'watch'],
  [re('noise|noij|nois'), 'Noise'],
  [re('boat|bot|but'), 'boAt'],
  [re('jbl|jebiel|jebial|jeebiel'), 'JBL', 'audio'],
  [re('sony|soni'), 'Sony'],
  [re('bose|boj|bos'), 'Bose', 'audio'],
  [re('jebroniks|jebronics|zebronics|jebronix'), 'Zebronics'],
  [re('lg|elji|aljee|elgi'), 'LG'],
  [re('tcl|tisiel'), 'TCL', 'tv'],
  [re('panasonic|painasonik|panasonik'), 'Panasonic'],
  [re('vu|vyu'), 'Vu', 'tv'],
];

// words that belong to a model name ("Galaxy A52", "Note 12 Pro")
const MODEL_WORD = re('galaxy|gelaksi|gaileksi|note|not|pro|max|plus|plas|ultra|altra|lite|lait|edge|ej|mini|neo|prime|praim|ideapad|aidiyapaid|pavilion|inspiron|vivobook|thinkpad|airdopes|flip|series|fold|z|s|a|m|f|y|v|x|k|c|t|g|nord|narzo|fit|band|active|classic|smart|reflex|iconic|primo|neo');
const MODEL_STOP = re('ka|ki|ke|hai|he|ko|se|me|mein|ki|wala|vala|vali|screen|skrin|battery|batri|baitri|display|charging|charjing|tut|toot|kharab|nahi|nahin|ready|redi');

export interface DeviceHit {
  device: DeviceKey | null;
  brand: string | null;
  model: string | null;
  used: Set<number>;
}

export function findDevice(toks: Tok[]): DeviceHit {
  const used = new Set<number>();
  let device: DeviceKey | null = null;
  let brand: string | null = null;
  let model: string | null = null;
  // "one plus" said as two words
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const pair = k + 1 < toks.length ? t.f + toks[k + 1].f : '';
    if (!brand && pair && re('oneplus|vanplas|vanplus|fastrack|fastrek|fasttrack').test(pair)) {
      brand = /fast/.test(pair) ? 'Fastrack' : 'OnePlus';
      if (brand === 'Fastrack') device = device ?? 'watch';
      used.add(k).add(k + 1);
      k++;
      continue;
    }
    if (!brand) {
      const b = BRANDS.find(([r]) => r.test(t.f));
      // "mi" and "but" and "del" are only brands next to a device word
      const weak = /^(mi|but|bot|del|bos|not|vu|lg)$/.test(t.f);
      if (b && (!weak || toks.some((o) => DEVICE_WORDS.some(([r]) => r.test(o.f))))) {
        brand = b[1];
        if (b[2]) device = device ?? b[2];
        used.add(k);
        // model: following words with digits, or model words
        const m: string[] = [];
        for (let j = k + 1; j < toks.length && m.length < 4; j++) {
          const n = toks[j];
          if (n.clause !== t.clause || MODEL_STOP.test(n.f) || DEVICE_WORDS.some(([r]) => r.test(n.f))) break;
          const digit = /\d/.test(n.rom);
          if (digit && /^\d{3,}$/.test(n.rom) && !m.length) break; // a price, not a model
          if (digit || MODEL_WORD.test(n.f)) {
            m.push(/^[a-z]\d/i.test(n.rom) || /^\d/.test(n.rom) ? n.rom.toUpperCase() : titleCase(n.rom));
            used.add(j);
          } else break;
        }
        // a lone letter isn't a model
        if (m.length && !(m.length === 1 && /^[A-Z]$/.test(m[0]))) model = m.join(' ');
        else m.forEach((_, idx) => used.delete(k + 1 + idx));
        if (b[3]) model = model ? `${b[3]} ${model}` : b[3];
        continue;
      }
    }
    if (!device) {
      const d = DEVICE_WORDS.find(([r]) => r.test(t.f));
      if (d) {
        device = d[1];
        used.add(k);
      }
    }
  }
  return { device, brand, model, used };
}

export const deviceItemName = (key: DeviceKey) => DEVICES.find((d) => d.key === key)?.itemName ?? 'Other';

// ---------- numbers ----------

const foldKeys = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [fold(k), v]));
const ONES: Record<string, number> = foldKeys({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  tventi: 20, tventy: 20, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, tin: 3, char: 4, panch: 5, chhah: 6, chhe: 6, che: 6, chah: 6, sat: 7, ath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, unis: 19,
  bis: 20, pachis: 25, pachchis: 25, tis: 30, chalis: 40, pachas: 50, sath: 60, satar: 70, sattar: 70, asi: 80, assi: 80, nabbe: 90, nabe: 90,
});
const SCALE: Record<string, number> = foldKeys({ hundred: 100, sau: 100, so: 100, thousand: 1000, hajar: 1000, hazar: 1000, hajaar: 1000, k: 1000, lakh: 100000, lac: 100000, lakhs: 100000 });
const FRACTION: Record<string, number> = foldKeys({ derh: 1.5, dedh: 1.5, der: 1.5, dhai: 2.5, dhaai: 2.5, sava: 1.25, sadhe: 0.5, sarhe: 0.5, paune: -0.25 });

export interface Num {
  value: number;
  start: number;
  end: number; // inclusive
  digits: string; // as written, for phone numbers
}

/** All numbers in the text: "1200", "1,200", "1.2k", "₹ 900", "12 sau", "barah sau", "derh hajar", "twelve hundred". */
export function findNumbers(toks: Tok[], skip: Set<number> = new Set()): Num[] {
  const out: Num[] = [];
  for (let k = 0; k < toks.length; k++) {
    if (skip.has(k)) continue;
    const t = toks[k];
    const s = t.rom.replace(/^₹/, '').replace(/,/g, '');
    let m = /^(\d+(?:\.\d+)?)(k|hajar|hazar)?$/.exec(s);
    if (m) {
      let value = Number(m[1]) * (m[2] ? 1000 : 1);
      let end = k;
      const next = toks[k + 1];
      if (next && SCALE[next.f] && !m[2]) {
        value *= SCALE[next.f];
        end = k + 1;
      }
      out.push({ value, start: k, end, digits: m[1] });
      k = end;
      continue;
    }
    // words: [fraction] [ones] [scale] [ones] ...
    const startK = k;
    let total = 0;
    let part = 0;
    let saw = false;
    let frac = 0;
    while (k < toks.length) {
      const f = toks[k].f;
      if (FRACTION[f] !== undefined && !saw) {
        frac = FRACTION[f];
        saw = true;
        k++;
        continue;
      }
      if (ONES[f] !== undefined) {
        // "do"/"sat"/"tin"/"char" are also ordinary words: only numbers next to another number word
        const weak = /^(do|sat|tin|char|so|das|bis|tis|sath)$/.test(f);
        const next = toks[k + 1]?.f ?? '';
        if (weak && !saw && SCALE[next] === undefined && ONES[next] === undefined) break;
        part += ONES[f];
        saw = true;
        k++;
        continue;
      }
      if (SCALE[f] !== undefined && saw) {
        const scale = SCALE[f];
        if (frac > 0 && part === 0) {
          total += frac * scale;
          frac = 0;
        } else if (frac !== 0) {
          // "sadhe teen sau" = 3.5 × 100, "paune do hajar" = 1.75 × 1000
          total += (part + frac) * scale;
          frac = 0;
        } else total += (part || 1) * scale;
        part = 0;
        k++;
        continue;
      }
      break;
    }
    if (saw && k > startK && (total || part)) {
      out.push({ value: total + part, start: startK, end: k - 1, digits: String(total + part) });
      k--;
    } else k = startK;
  }
  return out;
}

// ---------- phone ----------

/** A 10-digit Indian mobile number, also when said in groups ("98123 45678"). */
export function findPhone(toks: Tok[]): { e164: string; used: Set<number> } | null {
  for (let k = 0; k < toks.length; k++) {
    let digits = '';
    const used = new Set<number>();
    for (let j = k; j < toks.length && digits.length < 13; j++) {
      const d = toks[j].rom.replace(/[-+()\s]/g, '');
      if (!/^\d+$/.test(d)) break;
      digits += d;
      used.add(j);
      if (digits.length >= 10) {
        const p = normalizePhone(digits);
        if (p.ok && /^\+91[6-9]\d{9}$/.test(p.e164)) return { e164: p.e164, used };
      }
    }
  }
  return null;
}

// ---------- dates ----------

const DAY_MS = 86400000;
const WEEKDAYS: [RegExp, number][] = [
  [re('sunday|sande|ravivar|itvar|etvar'), 0],
  [re('monday|monde|somvar'), 1],
  [re('tuesday|tusde|mangalvar|mangal'), 2],
  [re('wednesday|vensde|budhvar|budh'), 3],
  [re('thursday|thursde|guruvar|brihaspativar|virvar'), 4],
  [re('friday|fraide|shukravar|shukrvar|shukar'), 5],
  [re('saturday|saturde|shanivar|shani'), 6],
];
const MONTHS: [RegExp, number][] = [
  [re('jan|january|janvari'), 0], [re('feb|february|farvari'), 1], [re('mar|march|march'), 2], [re('apr|april|aprail'), 3],
  [re('may|mai'), 4], [re('jun|june|jun'), 5], [re('jul|july|julai'), 6], [re('aug|august|agast'), 7],
  [re('sep|sept|september|sitambar'), 8], [re('oct|october|aktubar'), 9], [re('nov|november|navambar'), 10], [re('dec|december|disambar'), 11],
];

/** "today", "kal", "parso", "in 3 days", "3 din mein", "next week", "monday", "25 tarikh", "25 nov". */
export function findDate(toks: Tok[], now = new Date()): { iso: string; used: Set<number> } | null {
  const hit = findDateCore(toks, now);
  if (!hit) return null;
  // "kal tak", "by Friday": the little words belong to the date
  const idx = [...hit.used];
  const lo = Math.min(...idx);
  const hi = Math.max(...idx);
  if (toks[hi + 1] && re('tak|tk|takk|tak|se|pehle|pahle|before|by').test(toks[hi + 1].f)) hit.used.add(hi + 1);
  if (toks[lo - 1] && re('by|before|on|till|until').test(toks[lo - 1].f)) hit.used.add(lo - 1);
  return hit;
}

function findDateCore(toks: Tok[], now: Date): { iso: string; used: Set<number> } | null {
  const at = (d: Date) => todayISO(d);
  const plus = (n: number) => at(new Date(now.getTime() + n * DAY_MS));
  for (let k = 0; k < toks.length; k++) {
    const f = toks[k].f;
    const next = toks[k + 1]?.f ?? '';
    if (re('today|aj|aaj|tonight|shamtak').test(f)) return { iso: plus(0), used: new Set([k]) };
    if (re('kal|tomorrow|tmrw|tomoro|kalko').test(f)) return { iso: plus(1), used: new Set([k]) };
    if (re('parso|parson|parsu').test(f)) return { iso: plus(2), used: new Set([k]) };
    if (re('hafte|hafta|hafte|week|vik').test(f) && re('next|agle|agla|ek|a|in|me|mein').test(toks[k - 1]?.f ?? 'x'))
      return { iso: plus(7), used: new Set([k - 1, k]) };
    const wd = WEEKDAYS.find(([r]) => r.test(f));
    if (wd) {
      const diff = (wd[1] - now.getDay() + 7) % 7 || 7;
      return { iso: plus(diff), used: new Set([k]) };
    }
    const n = /^(\d{1,2})(st|nd|rd|th)?$/.exec(toks[k].rom);
    if (n) {
      const v = Number(n[1]);
      // "3 din mein", "in 3 days"
      if (re('din|dino|days|day|dinon').test(next) && v >= 1 && v <= 60) return { iso: plus(v), used: new Set([k, k + 1]) };
      // "25 tarikh", "25 nov", "25th"
      const mon = MONTHS.find(([r]) => r.test(next));
      if ((re('tarikh|tarik|date').test(next) || mon || n[2]) && v >= 1 && v <= 31) {
        let y = now.getFullYear();
        let m = mon ? mon[1] : now.getMonth();
        let d = new Date(y, m, v);
        if (d.getMonth() !== m) continue; // 31 in a short month
        if (at(d) < at(now)) {
          if (mon) y += 1;
          else m += 1;
          d = new Date(y, m, v);
        }
        return { iso: at(d), used: new Set([k, ...(next && (mon || re('tarikh|tarik|date').test(next)) ? [k + 1] : [])]) };
      }
    }
  }
  return null;
}

// ---------- UPI ID ----------

export function findUpi(text: string): string | null {
  const m = /([A-Za-z0-9._-]{2,64})\s*@\s*([A-Za-z][A-Za-z0-9.-]{1,35})/.exec(text.replace(/\s+(?:at the rate(?: of)?|at)\s+/gi, '@'));
  return m ? `${m[1]}@${m[2]}`.toLowerCase() : null;
}

// ---------- matching names ----------

export function lev(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Does a spoken word match a name word? ("ravi" ~ "Ravi", "priyaa" ~ "Priya", "nehaa" ~ "Neha") */
export function nameWordMatch(said: string, name: string): boolean {
  if (said.length < 3 || name.length < 3) return said === name && said.length >= 2;
  if (name.startsWith(said) || said.startsWith(name)) return true;
  return Math.min(said.length, name.length) >= 4 && lev(said, name) <= 1;
}

export const foldName = (name: string) =>
  toRoman(name)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(fold);

/** A name said for a new entry: Title Case, Roman letters ("रवि कुमार" → "Ravi Kumar"). */
export const cleanName = (words: string[]) => titleCase(words.map((w) => toRoman(w).replace(/[’']s$/, '').replace(/[^\p{L}\p{N}.-]/gu, '')).join(' ')).slice(0, 80);

/** True for words Nova knows from shop talk: devices, brands, statuses, money, commands. */
export function isShopWord(f: string): boolean {
  return (
    DEVICE_WORDS.some(([r]) => r.test(f)) ||
    BRANDS.some(([r]) => r.test(f)) ||
    W.ready.test(f) ||
    W.delivered.test(f) ||
    W.paid.test(f) ||
    W.whatsapp.test(f) ||
    W.del.test(f) ||
    W.add.test(f) ||
    W.yes.test(f) ||
    W.no.test(f)
  );
}
