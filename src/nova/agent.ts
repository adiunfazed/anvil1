/**
 * Nova's conversation: understands what the shopkeeper says (English, Hindi or
 * Hinglish), finds the entry or customer meant, asks for anything missing, and
 * confirms before changing data. It returns what to say and, when agreed, one
 * change for the app to make (create, status, payment, edit, delete…).
 *
 * Pure and on-device: nothing said leaves the phone. Tested in agent.test.ts.
 */
import type { Customer, Entry, EntryInput, EntryStatus } from '../data/types';
import type { DeviceKey } from '../lib/devices';
import { parseLocalDate, todayISO } from '../lib/format';
import { formatPhone, normalizePhone } from '../lib/phone';
import { balanceDue, type PaymentMethod } from '../lib/payments';
import { firstName, formatINR, itemPhrase } from '../lib/whatsapp';
import { answer as answerHowTo, briefing, shopFacts } from './brain';
import type { Mood } from './NovaFace';
import {
  W,
  anyWord,
  cleanName,
  detectLang,
  deviceItemName,
  findDate,
  findDevice,
  findNumbers,
  findPhone,
  findUpi,
  fold,
  foldName,
  nameWordMatch,
  re,
  tokenize,
  type Tok,
} from './nlu';
import { hasDevanagari, titleCase } from './translit';

// ---------- types ----------

export type Lang = 'en' | 'hi';

export interface Draft {
  customerName?: string;
  customerPhone?: string; // E.164
  itemName?: string;
  brandModel?: string;
  issueDescription?: string;
  estimatedCost?: number;
  amountPaid?: number;
  expectedCompletionDate?: string;
  /** a known customer (found by number or name) */
  returning?: boolean;
}

export type Slot = 'name' | 'phone' | 'item' | 'issue' | 'price';

export type Op =
  | { type: 'create'; draft: Draft; entryId: string }
  | { type: 'status'; entryId: string; to: EntryStatus; method?: PaymentMethod }
  | { type: 'pay'; entryId: string; method: PaymentMethod }
  | { type: 'edit'; entryId: string; patch: Partial<EntryInput> }
  | { type: 'delete'; entryIds: string[] }
  | { type: 'rename'; entryIds: string[]; name: string }
  | { type: 'upi'; value: string | null }
  | { type: 'theme'; value: 'light' | 'dark' | 'system' }
  | { type: 'novaOff' };

type Purpose = { intent: 'status'; to: EntryStatus } | { intent: 'pay'; method?: PaymentMethod } | { intent: 'delete' } | { intent: 'edit'; patch: Partial<EntryInput>; text: string } | { intent: 'show' } | { intent: 'whatsapp' } | { intent: 'call' };

export type Pending =
  | { kind: 'add'; draft: Draft; asked: Slot | null; askedIssue: boolean; review: boolean }
  | { kind: 'confirm'; op: Op; ok: Reply }
  | { kind: 'pick'; ids: string[]; purpose: Purpose }
  | { kind: 'payMethod'; entryId: string; deliver: boolean };

export interface AgentState {
  pending: Pending | null;
  /** entries talked about last ("usko", "it") */
  focus: string[];
  /** entries last shown as a list ("the first one") */
  listed: string[];
  lang: Lang;
}

export const freshState = (lang: Lang = 'en'): AgentState => ({ pending: null, focus: [], listed: [], lang });

export type Quick = { label: string; say: string };
export type Link = { kind: 'whatsapp' | 'call'; entryId: string } | { kind: 'go'; to: string; label: string } | { kind: 'undo'; ids: string[]; label: string };

export interface Reply {
  text: string;
  mood: Mood;
  entryIds?: string[];
  draft?: Draft;
  quick?: Quick[];
  links?: Link[];
}

export type Effect = { op: Op; ok: Reply } | { go: string } | { tour: true } | { undo: string[] };

export interface Turn {
  replies: Reply[];
  state: AgentState;
  effect?: Effect;
}

export interface AgentCtx {
  entries: Entry[];
  customers: Customer[];
  shopName: string;
  upiId: string | null;
  ownerName: string;
  /** ids of entries deleted a moment ago that can still be brought back */
  undoable: string[];
  newId: () => string;
  now?: Date;
}

// ---------- words for things to do ----------

const PRICE = re('price|prais|praice|daam|dam|kimat|kimmat|rate|ret|cost|kost|charge|charj|charges|bill|total|amount|amaunt|lagega|lagenge|lagta|hoga|honge|rupay|rupaye|rupye|rupee|rupees|rupiya|rupiye|rs|₹|bucks|ka');
const ADVANCE = re('advance|advans|edvans|edvance|adwans|pehle|pahle|jama|token|booking|diya|diye|dia|de|paid|mila|mile|liya|liye');
const NUMBER_WORD = re('number|nambar|nambr|numbar|no|nmbr|contact|mobilenumber');
const NAME_WORD = re('naam|nam|name|named');
const DATE_WORD = re('date|tarikh|tarik|deadline|dedlain|tak|by|kab|due|readyby|delivery');
const ISSUE_WORD = re('problem|prablam|issue|isu|ishu|dikat|dikkat|kharabi|samasya|fault|complaint|shikayat|kaam|kam|work');
const NOTE_WORD = re('note|notes|not|nots|yaad|reminder');
const CUSTOMER_WORD = re('customer|kastamar|kastmar|grahak|client|klaint');
const MONEY_GOT = re('mila|mile|mil|gaya|gae|gaye|received|risiv|recieved|de|diye|diya|dia|kar|kardiya|paid|ped|clear|jama|aa|aagaya|agaya|aye|aaye|liya|liye');
const STATE = re('tut|tuta|tuti|tute|toot|tooti|broken|broke|crack|cracked|krek|damage|damaged|dead|ded|band|slow|hang|heng|garam|heat|heating|replace|riplace|badalna|badalni|badalvana|badlo|badal|change|chenj|lagana|lagani|lagao|lagvana|nahi|nahin|not|issue|isu|problem|prablam|kharab|kharabi|dikat|dikkat|samasya|kam|weak|loose|dhila|gira|giri|gir|pani|water|vater|wet|blank|line|lines|spot|virus|reset|unlock|lock|service|repair|riper|thik|fix|marammat|chahiye|karna|karni|dalna|dalni|missing|lost|stuck|off|on|chalta|chal|chalti|charging|charjing|battery|baitri|betri|batri|screen|skrin|display|disple|glass|glas|touch|tach|camera|kemra|kaimra|mic|maik|sound|avaj|button|batan|strap|strep|belt|cell|sel|speaker|spikar|keyboard|kibord|hinge|port|jack|signal|network|netvark|software|softvare|update|apdet|data|backup');
const LIST_ASK = re('kya|kaun|kon|konsa|kaunsa|which|what|whats|list|kitne|kitna|how|many|much|sab|sare|saare|all|show|dikhao|dikha|batao|bata|check');

const HI_FIRST = (e: Entry) => firstName(e.customerName);
const ka = (e: Entry) => (/watch|tablet/i.test(e.itemName) ? 'की' : 'का');

function whoEn(e: Entry) {
  return `${HI_FIRST(e)}’s ${itemPhrase(e.itemName, e.brandModel)}`;
}
function whoHi(e: Entry) {
  return `${HI_FIRST(e)} ${ka(e)} ${itemPhrase(e.itemName, e.brandModel)}`;
}
const STATUS_EN: Record<EntryStatus, string> = { in_progress: 'In Progress', ready: 'Ready', delivered: 'Delivered' };
const STATUS_HI: Record<EntryStatus, string> = { in_progress: 'In Progress', ready: 'Ready', delivered: 'Delivered' };
const METHOD: Record<PaymentMethod, string> = { cash: 'cash', upi: 'UPI' };

const dayLabel = (iso: string | null | undefined) => {
  const d = parseLocalDate(iso ?? null);
  return d ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d) : '';
};

// ---------- the turn ----------

export function respond(input: string, prev: AgentState, ctx: AgentCtx): Turn {
  const text = input.trim().slice(0, 500);
  const toks = tokenize(text);
  // short replies ("haan", "ok") keep the language already in use
  const lang: Lang = toks.length <= 2 && !hasDevanagari(text) && !(toks.length === 2 && toks.every((t) => W.hindi.test(t.f))) ? prev.lang : detectLang(text, toks);
  const st: AgentState = { ...prev, lang };
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const say = (r: Reply, s: AgentState = st, effect?: Effect): Turn => ({ replies: [r], state: s, effect });

  if (!toks.length) return say({ text: L('Tell me what to do.', 'बताइए, क्या करना है?'), mood: 'curious' });

  const allYes = toks.length <= 4 && toks.some((t) => W.yes.test(t.f)) && toks.every((t) => W.yes.test(t.f) || W.filler.test(t.f));
  const startsNo = W.no.test(toks[0].f) || W.cancel.test(toks[0].f);
  const isCancel = toks.length <= 4 && (anyWord(toks, W.cancel) || (startsNo && toks.length <= 2));

  // ---- something is waiting for an answer ----
  const p = st.pending;
  if (p) {
    if (isCancel && p.kind !== 'add') return say({ text: L('Okay, I won’t do that.', 'ठीक है, नहीं करती।'), mood: 'happy' }, { ...st, pending: null });
    if (p.kind === 'confirm') {
      if (allYes) return say({ text: '', mood: 'working' }, { ...st, pending: null }, { op: p.op, ok: p.ok });
      if (startsNo && toks.length <= 3) return say({ text: L('Okay, I won’t do that.', 'ठीक है, नहीं करती।'), mood: 'happy' }, { ...st, pending: null });
      // anything else: a new request
      st.pending = null;
    } else if (p.kind === 'payMethod') {
      const e = ctx.entries.find((x) => x.id === p.entryId);
      if (!e) st.pending = null;
      else {
        const method = methodIn(toks);
        if (method) return payOrDeliver(e, method, p.deliver, st, ctx, L);
        if (p.deliver && (startsNo || anyWord(toks, re('baad|later|baki|udhar|udhaar|pending')))) {
          return say(
            { text: '', mood: 'working' },
            { ...st, pending: null, focus: [e.id] },
            {
              op: { type: 'status', entryId: e.id, to: 'delivered' },
              ok: { text: L(`Done. ${whoEn(e)} is Delivered. ${formatINR(balanceDue(e))} is still due.`, `हो गया। ${whoHi(e)} Delivered। ${formatINR(balanceDue(e))} अभी बाकी है।`), mood: 'proud', entryIds: [e.id], links: [{ kind: 'whatsapp', entryId: e.id }] },
            },
          );
        }
        if (!p.deliver && startsNo) return say({ text: L('Okay.', 'ठीक है।'), mood: 'happy' }, { ...st, pending: null });
        // not an answer: a new request
        st.pending = null;
      }
    } else if (p.kind === 'pick') {
      const chosen = pickFrom(toks, p.ids, ctx);
      if (chosen) return act(p.purpose, [chosen], toks, text, { ...st, pending: null }, ctx, L);
      st.pending = null;
    } else if (p.kind === 'add') {
      return continueAdd(p, toks, text, st, ctx, L, allYes, isCancel);
    }
  }

  // ---- simple things ----
  if (allYes) return say({ text: L('Okay.', 'ठीक है।'), mood: 'happy' });
  if (toks.length <= 4 && anyWord(toks, re('hi|hello|helo|hey|namaste|namaskar|hii+|heloo|good|morning|evening|afternoon|subah|shubh|ram|salam|salaam'))) {
    return say({ text: L(`Hi ${firstName(ctx.ownerName)}! ${shopLine(ctx, 'en')} What should I do?`, `नमस्ते ${firstName(ctx.ownerName)}! ${shopLine(ctx, 'hi')} बताइए, क्या करना है?`), mood: 'happy' });
  }
  if (toks.length <= 5 && anyWord(toks, re('thanks|thank|thanku|thankyou|shukriya|dhanyavad|dhanyavaad|badhiya|great|awesome|nice|super|perfect|mast'))) {
    return say({ text: L('Happy to help!', 'खुशी हुई!'), mood: 'laughing' });
  }
  // only "umm", "matlab", "wo": they're still thinking
  if (toks.every((t) => /^(u+m+|h+m+|a+h*|e+r*m*|uh+|matlab|wo|woh|vo|toh|to|like|so|acha|achha)$/.test(t.f))) {
    return say({ text: L('I’m listening. Take your time.', 'मैं सुन रही हूँ, आराम से बोलिए।'), mood: 'listening' });
  }
  if (toks.length <= 4 && anyWord(toks, re('bye|byee|alvida|tata|goodbye|goodnight|night|chalta|chalti|milte'))) {
    return say({ text: L('Bye! Tap me whenever you need me.', 'ठीक है, फिर मिलते हैं! जब चाहें मुझे बुला लीजिए।'), mood: 'happy' });
  }
  if (/\b(how are you|how r u|how are u|kaise ho|kaisi ho|kaise hain|kaisi hain|kya haal|kya hal)\b/.test(toks.map((t) => t.rom).join(' '))) {
    return say({ text: L(`I’m great, thanks for asking! ${shopLine(ctx, 'en')} What should I do?`, `मैं बढ़िया हूँ, पूछने के लिए शुक्रिया! ${shopLine(ctx, 'hi')} बताइए, क्या करना है?`), mood: 'laughing' });
  }
  if (isCancel) return say({ text: L('Okay.', 'ठीक है।'), mood: 'happy' });
  if (toks.length === 1 && /^(what|kya|kiya|huh|sorry|pardon)$/.test(toks[0].rom.toLowerCase())) {
    return say({ text: L('Tell me what you need, like “mark Ravi’s phone ready” or “who owes me?”', 'बताइए क्या करना है, जैसे “रवि का फोन ready कर दो” या “किसके पैसे बाकी हैं?”'), mood: 'curious' });
  }
  const phrase = toks.map((t) => t.rom).join(' ');
  if (anyWord(toks, re('help|madad|maddat|sahayta')) || /what can you do|kya kya kar|kya kar sakti|kya kar sakte/.test(phrase)) {
    return say({
      text: L(
        'I can add entries, mark them Ready or Delivered, record payments, change details, delete entries, message customers, and answer questions about your shop. Just say it, like “Ravi’s Samsung phone, screen broken, ₹1,200”.',
        'मैं entry जोड़ सकती हूँ, Ready या Delivered कर सकती हूँ, पेमेंट लिख सकती हूँ, जानकारी बदल सकती हूँ, entry हटा सकती हूँ, ग्राहक को मैसेज भेज सकती हूँ और दुकान के सवालों के जवाब दे सकती हूँ। बस बोलिए, जैसे “रवि का सैमसंग फोन, स्क्रीन टूटी है, 1200 रुपये”।',
      ),
      mood: 'happy',
    });
  }

  // undo
  const undoAsked = anyWord(toks, re('undo|revert|galti')) || (anyWord(toks, re('vapas|wapas')) && anyWord(toks, re('lao|la|le|ao|karo|kar')) && toks.length <= 4);
  if (undoAsked && toks.length <= 6) {
    if (ctx.undoable.length) return say({ text: L('Brought it back.', 'वापस ले आई।'), mood: 'happy' }, st, { undo: ctx.undoable });
    return say({ text: L('There’s nothing to undo right now. Deleting can be undone for a few seconds; status changes and payments can be fixed by editing the entry.', 'अभी वापस लेने को कुछ नहीं है। Delete कुछ सेकंड तक वापस हो सकता है; status या पेमेंट entry edit करके ठीक कर सकते हैं।'), mood: 'curious' });
  }

  // ---- app settings and pages ----
  const joined = phrase;
  const upi = findUpi(text);
  if (upi || (anyWord(toks, re('upi|yupiai|yupi')) && anyWord(toks, re('id|aidi|address|set|change|badlo|update|hatao|remove|delete|dalo|daalo')))) {
    if (upi) {
      return confirm({ type: 'upi', value: upi }, L(`Set your UPI ID to ${upi}? Pay links in messages will use it.`, `आपकी UPI ID ${upi} कर दूँ? मैसेज के पे लिंक इसी पर आएँगे।`), { text: L(`Done. Your UPI ID is ${upi}.`, `हो गया। आपकी UPI ID अब ${upi} है।`), mood: 'proud' }, st, L);
    }
    if (anyWord(toks, W.del) && ctx.upiId) {
      return confirm({ type: 'upi', value: null }, L('Remove your UPI ID? Messages won’t have a pay link.', 'UPI ID हटा दूँ? फिर मैसेज में पे लिंक नहीं होगा।'), { text: L('UPI ID removed.', 'UPI ID हटा दी।'), mood: 'happy' }, st, L);
    }
    return say({ text: L('Tell me the UPI ID, like “my UPI ID is sharma@okaxis”.', 'UPI ID बताइए, जैसे “मेरी UPI ID sharma@okaxis है”।'), mood: 'curious' });
  }
  if (anyWord(toks, re('dark|dark|darkmode|kala|night|rat|light|lite|lait|safed|white|bright|day|auto|system')) && anyWord(toks, re('mode|mod|theme|thim|kar|karo|kardo|on|set|chalu|lagao|change')) && !anyWord(toks, W.ready)) {
    const value = anyWord(toks, re('dark|kala|night|rat')) ? 'dark' : anyWord(toks, re('auto|system')) ? 'system' : 'light';
    const name = { dark: L('Dark', 'Dark'), light: L('Light', 'Light'), system: L('Auto', 'Auto') }[value];
    return say({ text: '', mood: 'playful' }, st, { op: { type: 'theme', value }, ok: { text: L(`${name} mode is on.`, `${name} mode चालू है।`), mood: 'playful' } });
  }
  if (anyWord(toks, re('nova|novaa|tum|tumhe|khud|apne')) && anyWord(toks, re('band|hide|off|chupao|chhupao|chupa|hatao|hata|disable|bandkaro'))) {
    return confirm({ type: 'novaOff' }, L('Hide me? You can turn me back on in Settings.', 'मुझे छुपा दूँ? Settings से फिर चालू कर सकते हैं।'), { text: L('Okay, see you later!', 'ठीक है, फिर मिलते हैं!'), mood: 'sad' }, st, L);
  }
  if (anyWord(toks, re('tour|tur|ghumao|ghuma|guide|gaid|walkthrough')) || /show me around|app dikhao|app samjhao/.test(joined)) {
    return say({ text: L('Sure, let’s take the tour.', 'ज़रूर, चलिए दिखाती हूँ।'), mood: 'excited' }, st, { tour: true });
  }
  const goTo = pageIn(toks);
  if (goTo && anyWord(toks, re('kholo|khol|open|dikhao|dikha|show|jao|chalo|go|le|lekar|par|pe'))) {
    return say({ text: L('Opening it.', 'खोल रही हूँ।'), mood: 'happy' }, st, { go: goTo });
  }

  // ---- doing things to entries ----
  const wantsDelete = anyWord(toks, W.del);
  const wantsCustomer = anyWord(toks, CUSTOMER_WORD);
  const dev = findDevice(toks);
  // "add", "naya", "entry" always mean a new entry; "aaya", "diya", "laya" only with a device ("phone aaya hai")
  const addStrong = re('add|ad|naya|nayi|naye|new|jodo|jod|enter|create|register|banao');
  const addWeak = re('aya|ayi|aye|laya|layi|lae|diya|diye|dia|received|risiv|jama|drop|dropped|leke|lekar|chhoda|choda|chhod');
  const addSignal = anyWord(toks, addStrong) || (anyWord(toks, addWeak) && !!(dev.device || dev.brand)) || /new entry|naya entry|nayi entry|entry banao|entry karo|entry dalo|add karo/.test(joined);

  // delete
  if (wantsDelete) {
    const refs = resolve(toks, st, ctx, { preferOpen: false });
    if (wantsCustomer && refs.byName && refs.entries.length) {
      // the whole customer: every entry with that number
      const phone = refs.entries[0].customerPhone;
      const all = ctx.entries.filter((e) => e.customerPhone === phone);
      const nm = refs.entries[0].customerName;
      return execute(
        { type: 'delete', entryIds: all.map((e) => e.id) },
        { text: L(`Deleted ${nm} and their ${all.length} ${all.length === 1 ? 'entry' : 'entries'}. You can undo this for a few seconds.`, `${nm} और उनकी ${all.length} entries हटा दीं। कुछ सेकंड तक वापस ला सकते हैं।`), mood: 'sad', links: [{ kind: 'undo', ids: all.map((e) => e.id), label: L('Undo', 'वापस लाओ') }] },
        { ...st, focus: [] },
      );
    }
    return actOn({ intent: 'delete' }, refs, toks, text, st, ctx, L);
  }

  // "le gaya" (took it away), "wapas de diya" (gave it back) also mean delivered
  const fphrase = toks.map((t) => t.f).join(' ');
  const delivered = anyWord(toks, W.delivered) || /\ble (gaya|gayi|gaye|gae|liya)\b|\b(vapas|customer ko) (de|kar) (diya|diye|dia|di)\b/.test(fphrase);
  const to: EntryStatus | null = delivered && !anyWord(toks, re('kab|when')) ? 'delivered' : anyWord(toks, W.ready) && !anyWord(toks, re('kab|when|kya|kaun|which|what|kitne|list')) ? 'ready' : anyWord(toks, re('progres|progress|reopen')) ? 'in_progress' : null;

  // payment
  const moneyWords = anyWord(toks, re('paisa|paise|pese|payment|pement|rupay|rupaye|rupye|rupees|rs|cash|kaish|kesh|upi|yupiai|gpay|fonpe|phonepe|paytm|petiem|online|paid|ped|bill|baki|baaki|amount'));
  const moneyQuestion = anyWord(toks, re('kitna|kitne|how|kaun|kon|who|list|kisne|kiske|kiska|month|mahina|mahine|kamai'));
  if (moneyWords && to !== 'delivered' && !addSignal && !anyWord(toks, re('advance|advans|edvans')) && (anyWord(toks, MONEY_GOT) || methodIn(toks)) && !moneyQuestion && !anyWord(toks, re('nahi|nahin|not|baki|baaki'))) {
    const refs = resolve(toks, st, ctx, { preferOpen: true, due: true });
    if (refs.entries.length || refs.byName) return actOn({ intent: 'pay', method: methodIn(toks) ?? undefined }, refs, toks, text, st, ctx, L);
  }

  // status
  if (to && !addSignal) {
    const refs = resolve(toks, st, ctx, { preferOpen: true, to });
    if (refs.entries.length || refs.byName) return actOn({ intent: 'status', to }, refs, toks, text, st, ctx, L);
  }

  // edit
  const edit = editIn(toks, text, ctx);
  if (edit && !addSignal) {
    const refs = resolve(toks, st, ctx, { preferOpen: true, skip: edit.used });
    if (edit.patch.customerName && refs.entries.length && (wantsCustomer || refs.byName)) {
      // renaming a customer changes every entry of theirs
      const phone = refs.entries[0].customerPhone;
      const all = ctx.entries.filter((e) => e.customerPhone === phone);
      const nm = edit.patch.customerName;
      return execute(
        { type: 'rename', entryIds: all.map((e) => e.id), name: nm },
        { text: L(`Done. The name is now ${nm}.`, `हो गया। नाम अब ${nm} है।`), mood: 'proud', entryIds: [all[0].id] },
        { ...st, focus: all.map((e) => e.id) },
      );
    }
    if (refs.entries.length || refs.byName) return actOn({ intent: 'edit', patch: edit.patch, text: edit.describe(lang) }, refs, toks, text, st, ctx, L);
  }

  // message / call
  const tellSomeone = anyWord(toks, re('bata|batao|batado|bataiye')) && anyWord(toks, re('ko|unko|usko'));
  if ((anyWord(toks, W.whatsapp) || tellSomeone) && !addSignal) {
    const refs = resolve(toks, st, ctx, { preferOpen: true });
    if (refs.entries.length || refs.byName) return actOn({ intent: 'whatsapp' }, refs, toks, text, st, ctx, L);
  }
  if ((anyWord(toks, re('call|kol|ring')) || (anyWord(toks, re('fon|phone')) && anyWord(toks, re('karo|kar|lagao|laga|kardo|milao')))) && !addSignal && !dev.brand) {
    const refs = resolve(toks, st, ctx, { preferOpen: true });
    if (refs.entries.length || refs.byName) return actOn({ intent: 'call' }, refs, toks, text, st, ctx, L);
  }

  // ---- a new entry ----
  const drafted = extractDraft(toks, text, ctx);
  const refsForAdd = resolve(toks, st, ctx, { preferOpen: false });
  const looksNew =
    (addSignal && (dev.device || dev.brand || drafted.draft.customerName || drafted.draft.customerPhone || /entry|customer|kastamar|grahak/.test(joined))) ||
    ((dev.device || dev.brand) && (drafted.draft.issueDescription || drafted.draft.estimatedCost) && !refsForAdd.entries.length);
  if (looksNew) return continueAdd({ kind: 'add', draft: {}, asked: null, askedIssue: false, review: false }, toks, text, st, ctx, L, false, false, drafted);

  // ---- questions about the shop ----
  // "Ravi ka number kya hai", "what's Priya's number"
  if (anyWord(toks, re('number|nambar|numbar|nmbr|contact|mobile|mobail')) && !/\d{5,}/.test(text) && anyWord(toks, re('kya|what|whats|batao|bata|bataiye|do|dena|dedo|send|hai|is|kitna|dikhao|show|tell'))) {
    const r = resolve(toks, st, ctx, { preferOpen: true });
    if (r.byName && r.entries.length) {
      const e = r.entries[0];
      return say(
        { text: L(`${e.customerName}’s number is ${formatPhone(e.customerPhone)}.`, `${e.customerName} का नंबर ${formatPhone(e.customerPhone)} है।`), mood: 'happy', links: [{ kind: 'call', entryId: e.id }, { kind: 'whatsapp', entryId: e.id }] },
        { ...st, focus: [e.id] },
      );
    }
  }
  const list = listIn(toks, ctx, lang);
  if (list) return say(list.reply, { ...st, listed: list.ids, focus: list.ids.length === 1 ? list.ids : st.focus });

  // "Ravi", "Ravi ka phone kahan hai", "show Priya"
  const refs = resolve(toks, st, ctx, { preferOpen: true });
  if (refs.byName && refs.entries.length) return actOn({ intent: 'show' }, refs, toks, text, st, ctx, L);

  // how-to questions Nova already knows (English answers)
  const how = answerHowTo(text, { active: ctx.entries.filter((e) => e.status !== 'delivered'), delivered: ctx.entries.filter((e) => e.status === 'delivered'), customers: ctx.customers, ownerName: ctx.ownerName, now: ctx.now });
  if (how.mood !== 'confused' && lang === 'en') {
    const links: Link[] = (how.actions ?? []).flatMap((a): Link[] => (a.kind === 'go' ? [{ kind: 'go', to: a.to, label: a.label }] : a.kind === 'whatsapp' ? [{ kind: 'whatsapp', entryId: a.entryId }] : []));
    const ids = (how.entries ?? []).map((e) => e.id);
    return say({ text: how.text, mood: how.mood, entryIds: ids.length ? ids : undefined, links: links.length ? links : undefined }, { ...st, listed: ids.length ? ids : st.listed });
  }

  return say({
    text: L(
      'Sorry, I didn’t catch that. You can say things like “add Ravi’s phone”, “mark Priya’s watch ready” or “who owes me?”',
      'माफ़ कीजिए, समझ नहीं आया। ऐसे बोलिए: “रवि का फोन जोड़ो”, “प्रिया की घड़ी ready कर दो”, या “किसके पैसे बाकी हैं?”',
    ),
    mood: 'confused',
  });
}

// ---------- confirming ----------

function execute(op: Op, ok: Reply, st: AgentState): Turn {
  return { replies: [{ text: '', mood: 'working' }], state: { ...st, pending: null }, effect: { op, ok } };
}

function confirm(op: Op, question: string, ok: Reply, st: AgentState, L: (en: string, hi: string) => string): Turn {
  return {
    replies: [{ text: question, mood: 'curious', quick: [{ label: L('Yes', 'हाँ'), say: L('yes', 'हाँ') }, { label: L('No', 'नहीं'), say: L('no', 'नहीं') }] }],
    state: { ...st, pending: { kind: 'confirm', op, ok } },
  };
}

// ---------- finding the entry meant ----------

interface Refs {
  entries: Entry[];
  byName: boolean; // a customer name was said (even if no entry fits the request)
}

function resolve(toks: Tok[], st: AgentState, ctx: AgentCtx, opts: { preferOpen: boolean; to?: EntryStatus; due?: boolean; skip?: Set<number> }): Refs {
  const all = ctx.entries;
  // an entry number
  for (const t of toks) {
    const id = t.rom.replace(/^#/, '').toUpperCase();
    if (/^[2-9A-HJKMNP-Z]{8}$/.test(id)) {
      const e = all.find((x) => x.entryId === id);
      if (e) return { entries: [e], byName: true };
    }
  }
  // "the first one", "doosra"
  const ord = ordinal(toks);
  if (ord !== null && st.listed.length) {
    const id = ord === -1 ? st.listed[st.listed.length - 1] : st.listed[ord];
    const e = id ? all.find((x) => x.id === id) : undefined;
    if (e) return { entries: [e], byName: true };
  }
  // customer names
  const words = toks.filter((t) => !opts.skip?.has(t.i) && t.f.length >= 3 && /^[a-z]/.test(t.f) && !isCommand(t.f));
  let best = 0;
  let hits: Entry[] = [];
  for (const e of all) {
    const nameWords = foldName(e.customerName);
    let score = 0;
    for (const w of words) if (nameWords.some((n) => nameWordMatch(w.f, n))) score++;
    if (score > best) {
      best = score;
      hits = [e];
    } else if (score && score === best) hits.push(e);
  }
  const byName = best > 0;
  let entries = byName ? hits : [];
  // "it", "usko": what we were just talking about
  if (!entries.length && (anyWord(toks, W.it) || !toks.some((t) => /^[a-z]{3,}$/.test(t.f) && !isCommand(t.f) && !W.filler.test(t.f) && !W.hindi.test(t.f)))) {
    entries = st.focus.map((id) => all.find((x) => x.id === id)).filter((x): x is Entry => !!x);
  }
  // narrow down by device or brand ("Samsung wala", "the watch")
  const dev = findDevice(toks);
  if (!entries.length && !byName && (dev.device || dev.brand)) {
    const open = all.filter((e) => e.status !== 'delivered' && (!dev.device || deviceOf(e) === dev.device) && (!dev.brand || (e.brandModel ?? '').toLowerCase().includes(dev.brand.toLowerCase())));
    if (open.length === 1) entries = open;
  }
  if (entries.length > 1 && (dev.device || dev.brand)) {
    const narrowed = entries.filter((e) => (!dev.device || deviceOf(e) === dev.device) && (!dev.brand || (e.brandModel ?? '').toLowerCase().includes(dev.brand.toLowerCase())));
    if (narrowed.length) entries = narrowed;
  }
  // prefer the ones the request makes sense for
  if (entries.length > 1 && opts.preferOpen) {
    const fit = entries.filter((e) => {
      if (opts.due) return balanceDue(e) > 0;
      if (opts.to === 'ready') return e.status === 'in_progress';
      if (opts.to === 'delivered') return e.status !== 'delivered';
      if (opts.to === 'in_progress') return e.status !== 'in_progress';
      return e.status !== 'delivered';
    });
    if (fit.length) entries = fit;
  }
  return { entries, byName };
}

const COMMANDS = [W.add, W.ready, W.delivered, W.paid, W.del, W.whatsapp, W.show, W.edit, W.yes, W.no, W.cancel, W.undo, PRICE, ADVANCE, NUMBER_WORD, NAME_WORD, DATE_WORD, ISSUE_WORD, NOTE_WORD, CUSTOMER_WORD, W.filler, W.hindi, W.it, STATE];
const isCommand = (f: string) => COMMANDS.some((r) => r.test(f));

function ordinal(toks: Tok[]): number | null {
  for (const t of toks) {
    if (re('first|1st|pehla|pahla|pehli|pahli|pehle|ek|one|1').test(t.f)) return 0;
    if (re('second|2nd|dusra|dusri|dosra|dusre|two|2').test(t.f)) return 1;
    if (re('third|3rd|tisra|tisri|tesra|three|3').test(t.f)) return 2;
    if (re('fourth|4th|chautha|chauthi|four|4').test(t.f)) return 3;
    if (re('fifth|5th|panchva|panchvi|five|5').test(t.f)) return 4;
    if (re('last|akhri|aakhri|akhiri|antim').test(t.f)) return -1;
  }
  return null;
}

function pickFrom(toks: Tok[], ids: string[], ctx: AgentCtx): Entry | null {
  const options = ids.map((id) => ctx.entries.find((e) => e.id === id)).filter((e): e is Entry => !!e);
  const ord = ordinal(toks);
  if (ord !== null) return (ord === -1 ? options[options.length - 1] : options[ord]) ?? null;
  for (const t of toks) {
    const id = t.rom.replace(/^#/, '').toUpperCase();
    const e = options.find((x) => x.entryId === id);
    if (e) return e;
  }
  const dev = findDevice(toks);
  const byDev = options.filter((e) => (!dev.device || deviceOf(e) === dev.device) && (!dev.brand || (e.brandModel ?? '').toLowerCase().includes(dev.brand.toLowerCase())));
  if ((dev.device || dev.brand) && byDev.length === 1) return byDev[0];
  // by a word of the model or item ("A52", "Edge")
  const byWord = options.filter((e) => toks.some((t) => t.f.length >= 2 && fold(`${e.brandModel ?? ''} ${e.itemName}`.toLowerCase()).split(/\s+/).includes(t.f)));
  return byWord.length === 1 ? byWord[0] : null;
}

const deviceOf = (e: Entry): DeviceKey | null => findDevice(tokenize(`${e.itemName} ${e.brandModel ?? ''}`)).device;

// ---------- acting on an entry ----------

function actOn(purpose: Purpose, refs: Refs, toks: Tok[], text: string, st: AgentState, ctx: AgentCtx, L: (en: string, hi: string) => string): Turn {
  if (!refs.entries.length) {
    return {
      replies: [{ text: L('I couldn’t find that entry. Say the customer’s name, like “Ravi’s phone”.', 'वो entry नहीं मिली। ग्राहक का नाम बोलिए, जैसे “रवि का फोन”।'), mood: 'confused' }],
      state: st,
    };
  }
  return act(purpose, refs.entries, toks, text, st, ctx, L);
}

function act(purpose: Purpose, entries: Entry[], toks: Tok[], _text: string, st: AgentState, ctx: AgentCtx, L: (en: string, hi: string) => string): Turn {
  if (entries.length > 1 && purpose.intent !== 'show') {
    const ids = entries.slice(0, 6).map((e) => e.id);
    return {
      replies: [{ text: L('Which one?', 'कौन सी?'), mood: 'curious', entryIds: ids, quick: ids.slice(0, 4).map((id, i) => ({ label: entryShort(ctx.entries.find((e) => e.id === id)!), say: ['first', 'second', 'third', 'fourth'][i] })) }],
      state: { ...st, listed: ids, pending: { kind: 'pick', ids, purpose } },
    };
  }
  const e = entries[0];
  const focus = [e.id];
  const s = { ...st, focus };
  const due = balanceDue(e);
  switch (purpose.intent) {
    case 'show': {
      const ids = entries.slice(0, 6).map((x) => x.id);
      if (entries.length > 1) {
        return { replies: [{ text: L(`I found ${entries.length} entries:`, `${entries.length} entries मिलीं:`), mood: 'searching', entryIds: ids }], state: { ...st, listed: ids, focus: ids } };
      }
      const status = L(STATUS_EN[e.status], STATUS_HI[e.status]);
      const money = due > 0 ? L(` ${formatINR(due)} is due.`, ` ${formatINR(due)} बाकी है।`) : '';
      const by = e.status === 'in_progress' && e.expectedCompletionDate ? L(` Promised for ${dayLabel(e.expectedCompletionDate)}.`, ` ${dayLabel(e.expectedCompletionDate)} तक का वादा है।`) : '';
      return {
        replies: [{ text: L(`${whoEn(e)} is ${status}.${by}${money}`, `${whoHi(e)}: ${status}।${by}${money}`), mood: 'searching', entryIds: [e.id], links: [{ kind: 'whatsapp', entryId: e.id }, { kind: 'call', entryId: e.id }] }],
        state: { ...s, listed: [e.id] },
      };
    }
    case 'whatsapp':
      return { replies: [{ text: L(`Tap to open WhatsApp with the message for ${HI_FIRST(e)}.`, `${HI_FIRST(e)} को मैसेज भेजने के लिए दबाइए।`), mood: 'happy', links: [{ kind: 'whatsapp', entryId: e.id }] }], state: s };
    case 'call':
      return { replies: [{ text: L(`Tap to call ${HI_FIRST(e)}.`, `${HI_FIRST(e)} को कॉल करने के लिए दबाइए।`), mood: 'happy', links: [{ kind: 'call', entryId: e.id }] }], state: s };
    case 'delete': {
      const op: Op = { type: 'delete', entryIds: [e.id] };
      const ok: Reply = { text: L('Deleted. You can undo this for a few seconds.', 'हटा दी। कुछ सेकंड तक वापस ला सकते हैं।'), mood: 'sad', links: [{ kind: 'undo', ids: [e.id], label: L('Undo', 'वापस लाओ') }] };
      return execute(op, ok, { ...s, focus: [] });
    }
    case 'status': {
      const to = purpose.to;
      if (e.status === to) return { replies: [{ text: L(`${whoEn(e)} is already ${STATUS_EN[to]}.`, `${whoHi(e)} पहले से ${STATUS_HI[to]} है।`), mood: 'happy', entryIds: [e.id] }], state: s };
      if (to === 'delivered' && due > 0) {
        const method = methodIn(toks);
        if (method) return payOrDeliver(e, method, true, s, ctx, L);
        return {
          replies: [
            {
              text: L(`${formatINR(due)} is due on ${whoEn(e)}. Did you get it?`, `${whoHi(e)} के ${formatINR(due)} बाकी हैं। पैसे मिल गए?`),
              mood: 'curious',
              quick: [
                { label: L('Cash', 'कैश'), say: 'cash' },
                { label: 'UPI', say: 'UPI' },
                { label: L('Not yet', 'अभी नहीं'), say: L('not yet', 'अभी नहीं') },
              ],
            },
          ],
          state: { ...s, pending: { kind: 'payMethod', entryId: e.id, deliver: true } },
        };
      }
      const ok: Reply = {
        text: to === 'ready' ? L(`Done. ${whoEn(e)} is Ready. Tell ${HI_FIRST(e)}?`, `हो गया। ${whoHi(e)} Ready है। ${HI_FIRST(e)} को बता दें?`) : L(`Done. ${whoEn(e)} is ${STATUS_EN[to]}.`, `हो गया। ${whoHi(e)} अब ${STATUS_HI[to]} है।`),
        mood: to === 'ready' ? 'excited' : 'proud',
        entryIds: [e.id],
        links: to === 'ready' ? [{ kind: 'whatsapp', entryId: e.id }] : undefined,
      };
      return execute({ type: 'status', entryId: e.id, to }, ok, s);
    }
    case 'pay': {
      if (due <= 0) {
        return { replies: [{ text: e.estimatedCost ? L(`${whoEn(e)} is already paid in full.`, `${whoHi(e)} का पूरा पेमेंट हो चुका है।`) : L(`${whoEn(e)} has no price yet. Tell me the price first, like “price 1200”.`, `${whoHi(e)} का price नहीं लिखा है। पहले price बताइए, जैसे “price 1200”।`), mood: 'curious', entryIds: [e.id] }], state: s };
      }
      const method = purpose.method;
      if (method) return payOrDeliver(e, method, false, s, ctx, L);
      return {
        replies: [{ text: L(`${formatINR(due)} received for ${whoEn(e)}: cash or UPI?`, `${whoHi(e)} के ${formatINR(due)} मिले: कैश या UPI?`), mood: 'curious', quick: [{ label: L('Cash', 'कैश'), say: 'cash' }, { label: 'UPI', say: 'UPI' }] }],
        state: { ...s, pending: { kind: 'payMethod', entryId: e.id, deliver: false } },
      };
    }
    case 'edit': {
      const patch = { ...purpose.patch };
      if (patch.amountPaid !== undefined) {
        const price = patch.estimatedCost ?? e.estimatedCost;
        if (!price) return { replies: [{ text: L('Add the price first, then the advance.', 'पहले price बताइए, फिर advance।'), mood: 'curious' }], state: s };
        if (patch.amountPaid > price) return { replies: [{ text: L(`That’s more than the price (${formatINR(price)}).`, `ये price (${formatINR(price)}) से ज़्यादा है।`), mood: 'confused' }], state: s };
      }
      const newPrice = patch.estimatedCost;
      if (typeof newPrice === 'number' && patch.amountPaid === undefined && e.amountPaid > newPrice) {
        return { replies: [{ text: L(`${formatINR(e.amountPaid)} is already paid, which is more than ${formatINR(newPrice)}.`, `${formatINR(e.amountPaid)} पहले से मिल चुके हैं, जो ${formatINR(newPrice)} से ज़्यादा है।`), mood: 'confused' }], state: s };
      }
      return execute(
        { type: 'edit', entryId: e.id, patch },
        { text: L(`Done. Updated ${whoEn(e)}.`, `हो गया। ${whoHi(e)} की जानकारी अपडेट कर दी।`), mood: 'proud', entryIds: [e.id] },
        s,
      );
    }
  }
}

function payOrDeliver(e: Entry, method: PaymentMethod, deliver: boolean, st: AgentState, _ctx: AgentCtx, L: (en: string, hi: string) => string): Turn {
  const due = balanceDue(e);
  const op: Op = deliver ? { type: 'status', entryId: e.id, to: 'delivered', method } : { type: 'pay', entryId: e.id, method };
  const ok: Reply = {
    text: deliver
      ? L(`Done. ${whoEn(e)} is Delivered and ${formatINR(due)} received by ${METHOD[method]}.`, `हो गया। ${whoHi(e)} Delivered और ${formatINR(due)} ${METHOD[method]} से मिले।`)
      : L(`Done. ${formatINR(due)} received by ${METHOD[method]}. ${whoEn(e)} is paid in full.`, `हो गया। ${formatINR(due)} ${METHOD[method]} से मिले। ${whoHi(e)} का पूरा पेमेंट हो गया।`),
    mood: 'proud',
    entryIds: [e.id],
  };
  // saying the method answers the question, so no second "are you sure?"
  return { replies: [{ text: '', mood: 'working' }], state: { ...st, pending: null, focus: [e.id] }, effect: { op, ok } };
}

function methodIn(toks: Tok[]): PaymentMethod | null {
  if (anyWord(toks, re('upi|yupiai|yupi|gpay|gugalpe|googlepay|fonpe|phonepe|paytm|petiem|online|onlain|bhim|qr|scan'))) return 'upi';
  if (anyWord(toks, re('cash|kaish|kesh|nakad|nagad|haath|hath'))) return 'cash';
  return null;
}

const entryShort = (e: Entry) => [e.brandModel || e.itemName, e.status === 'delivered' ? '✓' : ''].filter(Boolean).join(' ');

// ---------- editing ----------

interface EditFound {
  patch: Partial<EntryInput>;
  used: Set<number>;
  describe: (lang: Lang) => string;
}

function editIn(toks: Tok[], text: string, ctx: AgentCtx): EditFound | null {
  const used = new Set<number>();
  const patch: Partial<EntryInput> = {};
  const parts: { en: string; hi: string }[] = [];
  const changeVerb = anyWord(toks, W.edit) || anyWord(toks, re('kar|karo|kardo|hai|he|hoga|ho|to|se|likho|likh|daalo|dalo|add|jodo'));
  if (!changeVerb) return null;

  // phone number
  if (anyWord(toks, NUMBER_WORD)) {
    const ph = findPhone(toks);
    if (ph) {
      patch.customerPhone = ph.e164;
      ph.used.forEach((i) => used.add(i));
      parts.push({ en: `number → ${formatPhone(ph.e164)}`, hi: `नंबर → ${formatPhone(ph.e164)}` });
    }
  }
  // name: words after "naam/name (to)" until a verb
  const ni = toks.findIndex((t) => NAME_WORD.test(t.f));
  if (ni >= 0) {
    const words: string[] = [];
    for (let j = ni + 1; j < toks.length; j++) {
      const t = toks[j];
      if (re('to|se|badal|badalke|badalkar|kar|karo|kardo|hai|he|rakho|rakh|likho|change|set|is|be|should').test(t.f)) {
        if (words.length) break;
        continue;
      }
      if (!/^[a-z]/.test(t.f) || W.hindi.test(t.f)) break;
      words.push(t.raw);
      used.add(j);
      if (words.length >= 3) break;
    }
    if (words.length) {
      patch.customerName = cleanName(words);
      used.add(ni);
      parts.push({ en: `name → ${patch.customerName}`, hi: `नाम → ${patch.customerName}` });
    }
  }
  const skip = new Set([...used]);
  const date = findDate(toks, ctx.now);
  if (date && (anyWord(toks, DATE_WORD) || anyWord(toks, re('ready|redi|taiyar|deliver|dilivar')))) {
    patch.expectedCompletionDate = date.iso;
    date.used.forEach((i) => {
      used.add(i);
      skip.add(i);
    });
    parts.push({ en: `ready by → ${dayLabel(date.iso)}`, hi: `ready by → ${dayLabel(date.iso)}` });
  }
  const nums = findNumbers(toks, skip);
  for (const n of nums) {
    const near = toks.slice(Math.max(0, n.start - 3), n.end + 3);
    if (anyWord(near, re('advance|advans|edvans|edvance|adwans|token|jama'))) {
      patch.amountPaid = n.value;
      parts.push({ en: `advance → ${formatINR(n.value)}`, hi: `advance → ${formatINR(n.value)}` });
    } else if (anyWord(near, PRICE) || anyWord(toks, re('price|prais|daam|dam|kimat|rate|cost|charge|bill|total'))) {
      if (patch.estimatedCost === undefined && n.value >= 1) {
        patch.estimatedCost = n.value;
        parts.push({ en: `price → ${formatINR(n.value)}`, hi: `price → ${formatINR(n.value)}` });
      }
    }
    for (let i = n.start; i <= n.end; i++) used.add(i);
  }
  // problem / notes: the words after the keyword
  const ii = toks.findIndex((t) => re('problem|prablam|issue|isu|ishu|dikat|dikkat|kharabi|samasya|fault|complaint|shikayat').test(t.f));
  const nti = toks.findIndex((t) => re('note|notes|nots').test(t.f));
  const takeAfter = (idx: number) =>
    toks
      .slice(idx + 1)
      .filter((t) => !re('hai|he|ko|kar|karo|kardo|likho|likh|change|badlo|update|set|to|is|se|me|mein|daalo|dalo').test(t.f))
      .map((t) => t.raw)
      .join(' ')
      .trim();
  if (ii >= 0 && (anyWord(toks, W.edit) || anyWord(toks, re('likho|likh|daalo|dalo')))) {
    const v = takeAfter(ii);
    if (v) {
      patch.issueDescription = sentence(v);
      parts.push({ en: `problem → “${patch.issueDescription}”`, hi: `problem → “${patch.issueDescription}”` });
    }
  }
  if (nti >= 0) {
    const v = takeAfter(nti);
    if (v) {
      patch.internalNotes = sentence(v);
      parts.push({ en: `note → “${patch.internalNotes}”`, hi: `note → “${patch.internalNotes}”` });
    }
  }
  // model ("model A52 kar do")
  if (anyWord(toks, re('model|modal|brand|brend|kampani|company'))) {
    const d = findDevice(toks);
    if (d.brand) {
      patch.brandModel = [d.brand, d.model].filter(Boolean).join(' ');
      parts.push({ en: `brand → ${patch.brandModel}`, hi: `brand → ${patch.brandModel}` });
    }
  }
  if (!parts.length) return null;
  void text;
  return { patch, used, describe: (lang) => parts.map((x) => (lang === 'hi' ? x.hi : x.en)).join(', ') };
}

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ').slice(0, 1000);
  return /^[a-z]/.test(t) ? t[0].toUpperCase() + t.slice(1) : t;
};

// ---------- adding an entry ----------

interface Drafted {
  draft: Draft;
}

/** Everything a sentence says about a new entry. */
export function extractDraft(toks: Tok[], text: string, ctx: AgentCtx, asked: Slot | null = null): Drafted {
  const draft: Draft = {};
  const used = new Set<number>();
  const dev = findDevice(toks);
  dev.used.forEach((i) => used.add(i));
  if (dev.device) draft.itemName = deviceItemName(dev.device);
  else if (dev.brand) draft.itemName = undefined;
  // "iPhone 13" already says Apple
  if (dev.brand) draft.brandModel = dev.model && /^(iPhone|iPad|MacBook|AirPods)/.test(dev.model) ? dev.model : [dev.brand, dev.model].filter(Boolean).join(' ');
  if (dev.brand && dev.device === null) {
    // a brand alone: guess the device from what the brand mostly makes
    const watchBrands = ['Titan', 'Fastrack', 'Sonata', 'Casio', 'Timex', 'Fossil'];
    if (watchBrands.includes(dev.brand)) draft.itemName = deviceItemName('watch');
  }
  const phone = findPhone(toks);
  if (phone) {
    draft.customerPhone = phone.e164;
    phone.used.forEach((i) => used.add(i));
  }
  const date = findDate(toks, ctx.now);
  if (date) {
    draft.expectedCompletionDate = date.iso;
    date.used.forEach((i) => used.add(i));
  }
  // money: price and advance
  const nums = findNumbers(toks, used);
  for (const n of nums) {
    const before = toks.slice(Math.max(0, n.start - 2), n.start);
    const after = toks.slice(n.end + 1, n.end + 3);
    const near = [...before, ...after];
    const mark = (k: number) => used.add(k);
    for (let i = n.start; i <= n.end; i++) mark(i);
    if (anyWord(near, re('advance|advans|edvans|edvance|adwans|token|jama|booking|pehle|pahle')) || (anyWord(after, re('diya|diye|dia|de|mila|mile|liya|liye|paid')) && draft.estimatedCost !== undefined)) {
      draft.amountPaid = n.value;
      near.forEach((t) => ADVANCE.test(t.f) && used.add(t.i));
    } else if (anyWord(near, PRICE) || asked === 'price' || (n.value >= 20 && draft.estimatedCost === undefined)) {
      if (draft.estimatedCost === undefined) draft.estimatedCost = n.value;
      near.forEach((t) => PRICE.test(t.f) && used.add(t.i));
    }
  }
  // the customer's name
  const name = nameIn(toks, used, asked === 'name');
  if (name) {
    draft.customerName = name.name;
    name.used.forEach((i) => used.add(i));
  }
  // a known customer
  if (draft.customerPhone) {
    const c = ctx.customers.find((x) => x.phone === draft.customerPhone);
    if (c) {
      draft.returning = true;
      if (!draft.customerName) draft.customerName = c.name;
    }
  } else if (draft.customerName) {
    const said = foldName(draft.customerName);
    const same = ctx.customers.filter((c) => {
      const n = foldName(c.name);
      return said.length === n.length && said.every((w, i) => nameWordMatch(w, n[i]));
    });
    if (same.length === 1) {
      draft.customerPhone = same[0].phone;
      draft.customerName = same[0].name;
      draft.returning = true;
    }
  }
  // what's wrong: the rest of the clause that says it
  const issue = issueIn(toks, used);
  if (issue) draft.issueDescription = issue;
  void text;
  return { draft };
}

function nameIn(toks: Tok[], used: Set<number>, wholeAnswer: boolean): { name: string; used: Set<number> } | null {
  const okWord = (t: Tok | undefined) => !!t && !used.has(t.i) && /^\p{L}[\p{L}\p{M}.'’-]*$/u.test(t.raw) && t.f.length >= 2 && !W.filler.test(t.f) && !isCommand(t.f) && !findDevice([t]).device && !findDevice([t]).brand;
  const take = (from: number, dir: 1 | -1, clause: number) => {
    const out: Tok[] = [];
    for (let j = from; j >= 0 && j < toks.length && out.length < 3; j += dir) {
      const t = toks[j];
      if (t.clause !== clause || !okWord(t)) break;
      out.push(t);
    }
    return dir === -1 ? out.reverse() : out;
  };
  const pack = (ts: Tok[], extra: number[] = []) => (ts.length ? { name: cleanName(ts.map((t) => t.raw)), used: new Set([...ts.map((t) => t.i), ...extra]) } : null);

  // "Ravi Kumar's phone"
  for (const t of toks) {
    if (/['’]s$/.test(t.rom) && !used.has(t.i)) {
      const base = { ...t, raw: t.raw.replace(/['’]s$/, ''), f: fold(t.rom.replace(/['’]s$/, '')) };
      const before = take(t.i - 1, -1, t.clause);
      if (okWord(base)) return pack([...before, base]);
    }
  }
  // "for / customer / naam / name is ... Ravi"
  for (const t of toks) {
    if (re('for|customer|kastamar|grahak|naam|nam|name|named|called|mr|mrs|ms|shri|sri|smt|add|ad|entry').test(t.f)) {
      let j = t.i + 1;
      while (j < toks.length && re('is|hai|he|ka|ki|ke|of|the|ji|karo|kar|kardo|do|ek|a|an|new|naya|nayi|customer|kastamar|grahak|entry|for|named|called|name|naam').test(toks[j].f)) j++;
      const after = take(j, 1, t.clause);
      if (after.length) return pack(after, [t.i]);
    }
  }
  // "Ravi Kumar ka phone", "Priya ki ghadi"
  for (const t of toks) {
    if (re('ka|ki|ke|kaa').test(t.f) && t.i > 0) {
      const before = take(t.i - 1, -1, t.clause);
      if (before.length) return pack(before, [t.i]);
    }
  }
  // "Ravi aaya tha", "Neha aayi"
  for (const t of toks) {
    if (re('aya|ayi|aye|ai|aaya|aayi').test(t.f) && t.i > 0) {
      const before = take(t.i - 1, -1, t.clause);
      if (before.length) return pack(before, [t.i]);
    }
  }
  // answering "what's the name?": the words themselves
  if (wholeAnswer) {
    const words = toks.filter((t) => okWord(t));
    if (words.length && words.length <= 4) return pack(words.slice(0, 3));
  }
  return null;
}

function issueIn(toks: Tok[], used: Set<number>): string | null {
  const clauses = new Map<number, Tok[]>();
  for (const t of toks) {
    if (!clauses.has(t.clause)) clauses.set(t.clause, []);
    clauses.get(t.clause)!.push(t);
  }
  const parts: string[] = [];
  for (const [, ts] of clauses) {
    // runs of words not already understood as something else
    const runs: Tok[][] = [];
    let cur: Tok[] = [];
    for (const t of ts) {
      if (used.has(t.i)) {
        if (cur.length) runs.push(cur);
        cur = [];
      } else cur.push(t);
    }
    if (cur.length) runs.push(cur);
    const run = runs.find((r) => r.some((t) => STATE.test(t.f)));
    if (!run) continue;
    let rest = run;
    // trim joining words at the start ("ka", "ki", "aur", "uska")
    while (rest.length && re('ka|ki|ke|ko|aur|and|uska|uski|iska|iski|ye|yeh|hai|he|is|the|a|ek|problem|issue|prablam|aya|ayi|aye|laya|layi|diya|hua|hui|tha|thi|mere|mera|pas|paas|wala|vala|vali').test(rest[0].f)) rest = rest.slice(1);
    // and request words at the end
    while (rest.length > 2 && re('aya|ayi|aye|hai|he|tha|thi|please|plij|ji|tak|hoga|hogi|ka|ki|ke').test(rest[rest.length - 1].f)) rest = rest.slice(0, -1);
    // a run left with only joining words ("of") says nothing about the problem
    if (rest.every((t) => W.filler.test(t.f))) continue;
    const words = rest.map((t) => t.raw);
    if (words.length && !(words.length === 1 && re('problem|issue|prablam|kharab').test(rest[0].f))) parts.push(words.join(' '));
  }
  if (!parts.length) return null;
  return sentence(parts.join(', '));
}

function continueAdd(
  p: Extract<Pending, { kind: 'add' }>,
  toks: Tok[],
  text: string,
  st: AgentState,
  ctx: AgentCtx,
  L: (en: string, hi: string) => string,
  allYes: boolean,
  isCancel: boolean,
  drafted?: Drafted,
): Turn {
  if (isCancel && !allYes) return { replies: [{ text: L('Okay, I won’t add it.', 'ठीक है, नहीं जोड़ती।'), mood: 'happy' }], state: { ...st, pending: null } };
  let draft = { ...p.draft };
  let askedIssue = p.askedIssue;

  if (p.review && allYes) return save(draft, st, ctx, L);
  if (p.review && (W.no.test(toks[0]?.f ?? '') && toks.length <= 2)) {
    return { replies: [{ text: L('Okay. Tell me what to change, or say “cancel”.', 'ठीक है। बताइए क्या बदलना है, या “cancel” बोलिए।'), mood: 'curious', draft }], state: { ...st, pending: { ...p, draft } } };
  }

  const found = drafted ?? extractDraft(toks, text, ctx, p.asked);
  const add = found.draft;
  // answering a question: take the answer as it was given
  if (p.asked === 'phone' && !add.customerPhone) {
    const digits = toks.map((t) => t.rom).join('').replace(/\D/g, '');
    const ph = normalizePhone(digits);
    if (ph.ok && /^\+91[6-9]\d{9}$/.test(ph.e164)) add.customerPhone = ph.e164;
    else if (digits.length) {
      return { replies: [{ text: L('That number doesn’t look right. Say the 10-digit mobile number.', 'ये नंबर सही नहीं लग रहा। 10 अंकों का मोबाइल नंबर बोलिए।'), mood: 'confused' }], state: { ...st, pending: { ...p, draft } } };
    }
  }
  if (p.asked === 'item' && !add.itemName && !add.brandModel) {
    const words = toks.filter((t) => !W.filler.test(t.f)).map((t) => t.raw);
    if (words.length && words.length <= 5) add.itemName = titleCase(words.join(' ')).slice(0, 80);
  }
  if (p.asked === 'issue') {
    askedIssue = true;
    const skip = toks.length <= 3 && toks.every((t) => W.skip.test(t.f) || W.no.test(t.f) || W.filler.test(t.f));
    if (!skip && !add.issueDescription) {
      const rest = toks.filter((t) => !re('problem|issue|prablam|hai|he').test(t.f) || toks.length <= 2);
      const hasOther = add.estimatedCost !== undefined || add.expectedCompletionDate || add.amountPaid !== undefined;
      if (!hasOther) add.issueDescription = sentence(rest.map((t) => t.raw).join(' '));
    }
  }
  if (p.asked === 'name' && !add.customerName) {
    const words = toks.filter((t) => /^\p{L}/u.test(t.raw) && !W.filler.test(t.f) && !isCommand(t.f));
    if (words.length && words.length <= 4) add.customerName = cleanName(words.slice(0, 3).map((t) => t.raw));
  }
  // merge (new values win, a later answer can correct an earlier one)
  const changed = Object.entries(add).some(([k, v]) => v !== undefined && (draft as Record<string, unknown>)[k] !== v);
  draft = { ...draft, ...Object.fromEntries(Object.entries(add).filter(([, v]) => v !== undefined)) };
  if (add.customerPhone && !add.returning) {
    const c = ctx.customers.find((x) => x.phone === add.customerPhone);
    draft.returning = !!c;
    if (c && !add.customerName && !p.draft.customerName) draft.customerName = c.name;
  }

  // what's still needed
  const next: Slot | null = !draft.customerName ? 'name' : !draft.customerPhone ? 'phone' : !draft.itemName && !draft.brandModel ? 'item' : draft.amountPaid !== undefined && draft.estimatedCost === undefined ? 'price' : !draft.issueDescription && !askedIssue ? 'issue' : null;
  if (draft.amountPaid !== undefined && draft.estimatedCost !== undefined && draft.amountPaid > draft.estimatedCost) {
    delete draft.amountPaid;
    return { replies: [{ text: L('The advance can’t be more than the price. How much was paid?', 'Advance price से ज़्यादा नहीं हो सकता। कितने पैसे मिले?'), mood: 'confused' }], state: { ...st, pending: { kind: 'add', draft, asked: null, askedIssue, review: false } } };
  }
  if (next) {
    const q: Record<Slot, string> = {
      name: L('What’s the customer’s name?', 'ग्राहक का नाम क्या है?'),
      phone: L(`What’s ${draft.customerName ? `${firstName(draft.customerName)}’s` : 'the customer’s'} mobile number?`, `${draft.customerName ? `${firstName(draft.customerName)} का` : 'ग्राहक का'} मोबाइल नंबर क्या है?`),
      item: L('What did they bring? Phone, laptop, watch…', 'क्या लाए हैं? फोन, लैपटॉप, घड़ी…'),
      price: L('What’s the total price?', 'कुल price कितना है?'),
      issue: L('What’s the problem? (or say “skip”)', 'क्या problem है? (या “skip” बोलिए)'),
    };
    const lead = p.asked === null && (draft.customerName || draft.itemName) ? L('Sure. ', 'ठीक है। ') : '';
    return {
      // the card is shown once, when everything is there; questions stay short
      replies: [{ text: lead + q[next], mood: 'curious', quick: next === 'issue' ? [{ label: L('Skip', 'छोड़ो'), say: 'skip' }] : undefined }],
      state: { ...st, pending: { kind: 'add', draft, asked: next, askedIssue: askedIssue || next === 'issue', review: false } },
    };
  }
  // all set: show it and ask to save
  if (p.review && !changed) {
    return { replies: [{ text: L('Say “save” to add it, or tell me what to change.', '“सेव” बोलिए, या बताइए क्या बदलना है।'), mood: 'curious', draft, quick: saveQuick(L) }], state: { ...st, pending: { kind: 'add', draft, asked: null, askedIssue, review: true } } };
  }
  return {
    replies: [{ text: p.review ? L('Updated. Save it?', 'बदल दिया। सेव कर दूँ?') : L('Here it is. Save it?', 'ये रही entry। सेव कर दूँ?'), mood: 'happy', draft, quick: saveQuick(L) }],
    state: { ...st, pending: { kind: 'add', draft, asked: null, askedIssue, review: true } },
  };
}

const saveQuick = (L: (en: string, hi: string) => string): Quick[] => [
  { label: L('Save', 'सेव करो'), say: L('save', 'हाँ') },
  { label: L('Cancel', 'रद्द करो'), say: 'cancel' },
];

function save(draft: Draft, st: AgentState, ctx: AgentCtx, L: (en: string, hi: string) => string): Turn {
  const entryId = ctx.newId();
  const first = firstName(draft.customerName ?? '');
  const item = itemPhrase(draft.itemName ?? 'Other', draft.brandModel ?? null);
  return {
    replies: [{ text: '', mood: 'working' }],
    state: { ...st, pending: null, focus: [entryId] },
    effect: {
      op: { type: 'create', draft, entryId },
      ok: {
        text: L(`Saved. ${first}’s ${item} is in. Entry #${entryId}.`, `सेव हो गई। ${first} ${/watch|tablet/i.test(draft.itemName ?? '') ? 'की' : 'का'} ${item}, entry #${entryId}।`),
        mood: 'proud',
        entryIds: [entryId],
        links: [{ kind: 'whatsapp', entryId }],
      },
    },
  };
}

/** The draft as the fields of an entry (for saving). */
export function draftToInput(d: Draft): EntryInput {
  const price = d.estimatedCost ?? null;
  return {
    customerName: (d.customerName ?? '').trim().slice(0, 80),
    customerPhone: d.customerPhone ?? '',
    itemName: (d.itemName ?? 'Other').slice(0, 80),
    brandModel: d.brandModel?.slice(0, 80) || null,
    issueDescription: d.issueDescription?.slice(0, 1000) || null,
    accessories: null,
    estimatedCost: price,
    amountPaid: price ? Math.min(d.amountPaid ?? 0, price) : 0,
    expectedCompletionDate: d.expectedCompletionDate ?? null,
    internalNotes: null,
  };
}

// ---------- pages ----------

function pageIn(toks: Tok[]): string | null {
  if (anyWord(toks, re('settings|setting|seting|setings|setinga'))) return '/settings';
  if (anyWord(toks, re('customers|customer|kastamars|kastamar|grahak|grahakon')) && !anyWord(toks, W.del) && !anyWord(toks, W.add)) return '/customers';
  if (anyWord(toks, re('home|hom|ghar|dashboard|mukhya'))) return '/';
  if (anyWord(toks, re('privacy|praivesi'))) return '/privacy';
  return null;
}

// ---------- questions about the shop (in both languages) ----------

function listIn(toks: Tok[], ctx: AgentCtx, lang: Lang): { reply: Reply; ids: string[] } | null {
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const f = shopFacts({ active: ctx.entries.filter((e) => e.status !== 'delivered'), delivered: ctx.entries.filter((e) => e.status === 'delivered'), customers: ctx.customers, ownerName: ctx.ownerName, now: ctx.now });
  const ask = anyWord(toks, LIST_ASK) || toks.length <= 3;
  const list = (items: Entry[], en: string, hi: string, none: [string, string], mood: Mood = 'happy') => {
    if (!items.length) return { reply: { text: L(none[0], none[1]), mood: 'happy' as Mood }, ids: [] };
    const ids = items.slice(0, 8).map((e) => e.id);
    return { reply: { text: L(en, hi), mood, entryIds: ids }, ids };
  };
  const n = (x: number) => String(x);
  const notPaid = anyWord(toks, re('paisa|paise|pese|payment|pement')) && anyWord(toks, re('nahi|nahin|not|baki|baaki'));
  if (notPaid || (anyWord(toks, re('owe|ove|ovs|owes|udhar|udhaar|udhari|baki|baaki|pending|unpaid|due')) && anyWord(toks, re('paisa|paise|pese|payment|pement|money|kaun|kon|kisne|kiske|who|owe|owes|udhar|udhaar|unpaid')))) {
    const owedList = list(f.owed, `${formatINR(f.owedTotal)} is still due on ${f.owed.length} ${f.owed.length === 1 ? 'item' : 'items'} you’ve given back:`, `वापस दिए ${n(f.owed.length)} सामान पर ${formatINR(f.owedTotal)} बाकी हैं:`, ['Nobody owes you anything for items you’ve given back.', 'वापस दिए सामान पर किसी के पैसे बाकी नहीं हैं।'], 'curious');
    if (f.owed.length) (owedList.reply as Reply).links = [{ kind: 'go', to: '/dues', label: L('Send reminders', 'याद दिलाएँ') }];
    return owedList;
  }
  if (anyWord(toks, re('late|lait|let|overdue|ovardyu|deri|der|delay|dilay|pichhe|peeche')) && ask) {
    return list(f.overdue, `${f.overdue.length} ${f.overdue.length === 1 ? 'item is' : 'items are'} past the promised date:`, `${n(f.overdue.length)} सामान तय तारीख से लेट हैं:`, ['Nothing is late.', 'कुछ भी लेट नहीं है।'], 'suspicious');
  }
  if (anyWord(toks, re('brief|briefing|breif')) || (anyWord(toks, re('aj|today|din|day')) && anyWord(toks, re('plan|hal|haal|halat|glance')))) {
    const b = briefing({ active: ctx.entries.filter((e) => e.status !== 'delivered'), delivered: ctx.entries.filter((e) => e.status === 'delivered'), customers: ctx.customers, ownerName: ctx.ownerName, now: ctx.now }, lang);
    return { reply: { text: b.text, mood: 'happy', links: b.links.map((l) => ({ kind: 'go' as const, to: l.to, label: l.label })) }, ids: [] };
  }
  const todayWord = anyWord(toks, re('today|aj|todays'));
  const countAsk = anyWord(toks, re('kitne|kitni|kitna|how|many|count|kaun|kon|kya|list|show|dikhao|batao|which'));
  if (todayWord && countAsk && anyWord(toks, re('entry|entries|entri|item|items|saman|samaan|aaye|aayi|aya|ayi|aye|added|add|new|naye|nayi|jude|juda|customer|customers|grahak'))) {
    const iso = todayISO(ctx.now);
    const made = ctx.entries.filter((e) => e.createdAt && todayISO(e.createdAt) === iso);
    return list(made, `${made.length} new ${made.length === 1 ? 'entry' : 'entries'} today:`, `आज ${n(made.length)} नई entry आईं:`, ['No new entries today yet.', 'आज अभी कोई नई entry नहीं आई।'], 'happy');
  }
  if (todayWord && anyWord(toks, re('kamai|kamaya|earning|earnings|earn|income|collection|paisa|paise|money|mila|mile|received|payment|payments|sale|sales|hisab|hisaab'))) {
    const iso = todayISO(ctx.now);
    const paid = ctx.entries.filter((e) => e.paidAt && todayISO(e.paidAt) === iso);
    const sum = paid.reduce((t, e) => t + (e.amountPaid || 0), 0);
    if (!paid.length) return { reply: { text: L('No payments marked today yet.', 'आज अभी कोई पेमेंट नहीं लिखा गया।'), mood: 'curious' }, ids: [] };
    return { reply: { text: L(`Today: ${formatINR(sum)} from ${paid.length} ${paid.length === 1 ? 'item' : 'items'} paid in full.`, `आज: ${n(paid.length)} सामान से ${formatINR(sum)} मिले।`), mood: 'proud', entryIds: paid.slice(0, 8).map((e) => e.id) }, ids: paid.slice(0, 8).map((e) => e.id) };
  }
  if (anyWord(toks, re('total|kul|overall|pura|poora|sab|sabka|milake')) && anyWord(toks, re('pending|baki|baaki|due|bakaya|udhar|udhaar|outstanding|lena'))) {
    const open = f.ready.concat(f.inProgress).reduce((t, e) => t + balanceDue(e), 0);
    const text = L(
      `${formatINR(f.owedTotal)} is due on items you’ve given back${f.owed.length ? ` (${f.owed.length})` : ''}. ${open ? `Another ${formatINR(open)} will come in from items still with you.` : ''}`.trim(),
      `वापस दिए सामान पर ${formatINR(f.owedTotal)} बाकी हैं। ${open ? `दुकान में रखे सामान से ${formatINR(open)} और आने हैं।` : ''}`.trim(),
    );
    return { reply: { text, mood: 'curious', links: f.owed.length ? [{ kind: 'go', to: '/dues', label: L('Send reminders', 'याद दिलाएँ') }] : undefined }, ids: [] };
  }
  if (anyWord(toks, re('today|aj|due')) && ask && !anyWord(toks, re('kamai|earning|money|paisa|paise'))) {
    const items = [...f.overdue, ...f.dueToday];
    return list(items, `${f.dueToday.length} due today${f.overdue.length ? ` and ${f.overdue.length} already late` : ''}:`, `आज ${n(f.dueToday.length)} देने हैं${f.overdue.length ? `, ${n(f.overdue.length)} पहले से लेट` : ''}:`, ['Nothing is due today.', 'आज कुछ देना बाकी नहीं है।'], 'working');
  }
  if (anyWord(toks, W.ready) && ask) {
    return list(f.ready, `${f.ready.length} ${f.ready.length === 1 ? 'item is' : 'items are'} ready for pickup:`, `${n(f.ready.length)} सामान ready ${f.ready.length === 1 ? 'है' : 'हैं'}:`, ['Nothing is waiting for pickup.', 'अभी कुछ भी ready नहीं है।']);
  }
  if (anyWord(toks, re('progres|progress|chal|chalu|pending|baki|baaki|bache|kam|kaam')) && ask) {
    return list(f.inProgress, `${f.inProgress.length} ${f.inProgress.length === 1 ? 'item is' : 'items are'} in progress:`, `${n(f.inProgress.length)} सामान पर काम चल रहा है:`, ['Nothing is being worked on.', 'अभी किसी पर काम नहीं चल रहा।'], 'working');
  }
  if (anyWord(toks, re('kamai|kamaya|earning|earnings|earn|income|revenue|sale|sales|month|mahina|mahine|mahinе|kitna|hisab|hisaab|collection')) && anyWord(toks, re('kamai|kamaya|earning|earnings|earn|income|revenue|sale|sales|month|mahina|mahine|paisa|paise|money|hisab|hisaab|collection'))) {
    const owed = f.owedTotal ? L(` ${formatINR(f.owedTotal)} is still due on items you’ve given back.`, ` वापस दिए सामान पर ${formatINR(f.owedTotal)} बाकी हैं।`) : '';
    if (!f.paidMonth.length) return { reply: { text: L(`No payments recorded this month yet.${owed}`, `इस महीने अभी कोई पेमेंट नहीं लिखा गया।${owed}`), mood: 'curious' }, ids: [] };
    return { reply: { text: L(`This month: ${formatINR(f.monthReceived)} received from ${f.paidMonth.length} ${f.paidMonth.length === 1 ? 'item' : 'items'} paid in full.${owed}`, `इस महीने: ${n(f.paidMonth.length)} सामान से ${formatINR(f.monthReceived)} मिले।${owed}`), mood: 'proud' }, ids: [] };
  }
  if (anyWord(toks, re('customers|customer|kastamar|kastamars|grahak|grahakon')) && anyWord(toks, re('kitne|how|many|count|total|best|top|loyal|regular|sabse|zyada|jyada|purane'))) {
    if (anyWord(toks, re('best|top|loyal|regular|sabse|zyada|jyada|purane'))) {
      if (!f.top.length) return { reply: { text: L('No repeat customers yet.', 'अभी कोई ग्राहक दोबारा नहीं आया।'), mood: 'curious' }, ids: [] };
      const lines = f.top.slice(0, 3).map((c, i) => `${i + 1}. ${c.name} — ${c.visitCount} ${L('visits', 'बार')}`);
      return { reply: { text: L(`Your most loyal customers:\n${lines.join('\n')}`, `आपके सबसे पक्के ग्राहक:\n${lines.join('\n')}`), mood: 'proud', links: [{ kind: 'go', to: '/customers', label: L('All customers', 'सभी ग्राहक') }] }, ids: [] };
    }
    return { reply: { text: L(`You have ${ctx.customers.length} customers.`, `आपके ${n(ctx.customers.length)} ग्राहक हैं।`), mood: 'happy' }, ids: [] };
  }
  if (anyWord(toks, re('summary|samari|overview|halat|haal|hal|status|kaisa|kaise')) && anyWord(toks, re('shop|dukan|dukaan|business|aj|today|summary|samari|overview|sab|kaisa|haal|hal'))) {
    return { reply: { text: shopLine(ctx, lang), mood: 'happy' }, ids: [] };
  }
  return null;
}

function shopLine(ctx: AgentCtx, lang: Lang): string {
  const f = shopFacts({ active: ctx.entries.filter((e) => e.status !== 'delivered'), delivered: ctx.entries.filter((e) => e.status === 'delivered'), customers: ctx.customers, ownerName: ctx.ownerName, now: ctx.now });
  if (lang === 'hi') {
    if (!f.total) return 'अभी दुकान में कोई entry नहीं है।';
    const parts = [f.inProgress.length ? `${f.inProgress.length} पर काम चल रहा है` : '', f.ready.length ? `${f.ready.length} ready हैं` : ''].filter(Boolean);
    return parts.length ? `${parts.join(', ')}।` : 'सब कुछ delivered है।';
  }
  if (!f.total) return 'Nothing in the shop yet.';
  const parts = [f.inProgress.length ? `${f.inProgress.length} in progress` : '', f.ready.length ? `${f.ready.length} ready for pickup` : ''].filter(Boolean);
  return parts.length ? `You have ${parts.join(' and ')}.` : 'Everything is delivered.';
}

export const today = (now = new Date()) => todayISO(now);
