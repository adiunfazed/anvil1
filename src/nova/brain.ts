/**
 * What Nova knows and says. Pure functions over the shop's entries and customers, so everything is
 * worked out on this device and nothing is sent anywhere. Nova is not a chat AI: it recognises
 * common questions about Rupya and the shop, answers from live data, and says so when it doesn't
 * know.
 */
import type { Customer, Entry } from '../data/types';
import { tierFor, TIERS, visitsLabel } from '../lib/customers';
import { parseLocalDate, todayISO } from '../lib/format';
import { firstName, formatINR, itemPhrase } from '../lib/whatsapp';
import { balanceDue } from '../lib/payments';
import type { Mood } from './NovaFace';

export interface ShopContext {
  active: Entry[];
  delivered: Entry[];
  customers: Customer[];
  ownerName: string;
  now?: Date;
}

/** Something Nova can do for the user from a message. */
export type NovaAction =
  | { kind: 'go'; label: string; to: string }
  | { kind: 'whatsapp'; label: string; entryId: string }
  | { kind: 'tour'; label: string }
  | { kind: 'ask'; label: string; question: string };

export interface NovaLine {
  id: string;
  mood: Mood;
  text: string;
  actions?: NovaAction[];
  /** Entries the answer is about, shown as rows under it. */
  entries?: Entry[];
}

const DAY = 86400000;

const who = (e: Entry) => `${firstName(e.customerName)}’s ${itemPhrase(e.itemName, e.brandModel)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayLabel = (value: string | null) => {
  const d = parseLocalDate(value);
  return d
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
      }).format(d)
    : '';
};

export function shopFacts(ctx: ShopContext) {
  const now = ctx.now ?? new Date();
  const today = todayISO(now);
  const inProgress = ctx.active.filter((e) => e.status === 'in_progress');
  const ready = ctx.active.filter((e) => e.status === 'ready');
  const overdue = inProgress.filter((e) => e.expectedCompletionDate && e.expectedCompletionDate < today);
  const dueToday = inProgress.filter((e) => e.expectedCompletionDate === today);
  // "waiting" = ready for 2+ days and still not picked up
  const waiting = ready
    .filter((e) => e.updatedAt && now.getTime() - e.updatedAt.getTime() >= 2 * DAY)
    .sort((a, b) => (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0));
  const weekStart = startOfDay(new Date(now.getTime() - 6 * DAY));
  const deliveredWeek = ctx.delivered.filter((e) => e.updatedAt && e.updatedAt >= weekStart);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const deliveredMonth = ctx.delivered.filter((e) => e.updatedAt && e.updatedAt >= monthStart);
  // money: items paid in full this month, and what's still owed on items already given back
  const paidMonth = [...ctx.active, ...ctx.delivered].filter((e) => e.paidAt && e.paidAt >= monthStart);
  const monthReceived = paidMonth.reduce((n, e) => n + e.amountPaid, 0);
  const owed = ctx.delivered.filter((e) => balanceDue(e) > 0).sort((a, b) => (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0));
  const owedTotal = owed.reduce((n, e) => n + balanceDue(e), 0);
  const addedToday = [...ctx.active, ...ctx.delivered].filter((e) => e.createdAt && e.createdAt >= startOfDay(now));
  const top = [...ctx.customers]
    .filter((c) => c.visitCount > 1)
    .sort((a, b) => b.visitCount - a.visitCount || (b.lastVisitAt?.getTime() ?? 0) - (a.lastVisitAt?.getTime() ?? 0));
  return {
    now,
    inProgress,
    ready,
    overdue,
    dueToday,
    waiting,
    deliveredWeek,
    deliveredMonth,
    paidMonth,
    monthReceived,
    owed,
    owedTotal,
    addedToday,
    top,
    total: ctx.active.length + ctx.delivered.length,
  };
}

/** The most useful things to tell the user right now, most important first. */
export function insights(ctx: ShopContext): NovaLine[] {
  const f = shopFacts(ctx);
  const out: NovaLine[] = [];
  if (f.total === 0) {
    out.push({
      id: 'first-entry',
      mood: 'excited',
      text: 'Your shop is ready! When a customer hands you an item, tap New Entry. It takes about 20 seconds.',
      actions: [{ kind: 'go', label: 'New Entry', to: '/entries/new' }],
    });
    return out;
  }
  if (f.overdue.length) {
    const e = f.overdue[0];
    out.push({
      id: `overdue:${f.overdue.map((x) => x.id).join(',')}`,
      mood: 'suspicious',
      text:
        f.overdue.length === 1
          ? `${who(e)} was promised for ${dayLabel(e.expectedCompletionDate)}. Finish it, or send ${firstName(e.customerName)} a quick update.`
          : `${plural(f.overdue.length, 'item is', 'items are')} past the promised date. A quick update keeps customers happy.`,
      actions: f.overdue.length === 1 ? [{ kind: 'go', label: 'Open', to: `/entries/${e.id}` }] : [{ kind: 'go', label: 'See them', to: '/?show=in_progress' }],
      entries: f.overdue.length > 1 ? f.overdue.slice(0, 5) : undefined,
    });
  }
  if (f.waiting.length) {
    const e = f.waiting[0];
    const days = Math.floor((f.now.getTime() - (e.updatedAt?.getTime() ?? f.now.getTime())) / DAY);
    out.push({
      id: `waiting:${e.id}`,
      mood: 'curious',
      text: `${who(e)} has been ready for ${plural(days, 'day')}. A friendly reminder might help.`,
      actions: [{ kind: 'whatsapp', label: 'Remind on WhatsApp', entryId: e.id }],
    });
  }
  if (f.owed.length) {
    const e = f.owed[0];
    out.push({
      id: `owed:${e.id}`,
      mood: 'curious',
      text:
        f.owed.length === 1
          ? `${firstName(e.customerName)} still owes ${formatINR(balanceDue(e))} for the ${itemPhrase(e.itemName, e.brandModel)}.`
          : `${formatINR(f.owedTotal)} is still due on ${plural(f.owed.length, 'item')} you’ve given back.`,
      actions: f.owed.length === 1 ? [{ kind: 'whatsapp', label: 'Send reminder', entryId: e.id }] : [{ kind: 'ask', label: 'Who owes me?', question: 'Who owes me?' }],
    });
  }
  if (f.dueToday.length) {
    out.push({
      id: `due-today:${f.dueToday.length}`,
      mood: 'working',
      text: f.dueToday.length === 1 ? `${who(f.dueToday[0])} is due today.` : `${plural(f.dueToday.length, 'item is', 'items are')} due today.`,
      actions:
        f.dueToday.length === 1
          ? [{ kind: 'go', label: 'Open', to: `/entries/${f.dueToday[0].id}` }]
          : [{ kind: 'go', label: 'See them', to: '/?show=in_progress' }],
    });
  }
  if (f.ready.length && !f.waiting.length) {
    out.push({
      id: `ready:${f.ready.length}`,
      mood: 'happy',
      text: `${plural(f.ready.length, 'item is', 'items are')} ready for pickup. Open one and tap WhatsApp to tell the customer.`,
      actions: [{ kind: 'go', label: 'See ready', to: '/?show=ready' }],
    });
  }
  if (f.deliveredWeek.length >= 5) {
    out.push({
      id: `week:${f.deliveredWeek.length}`,
      mood: 'proud',
      text: `Great week: ${plural(f.deliveredWeek.length, 'item')} delivered in the last 7 days.`,
    });
  }
  return out;
}

/** One line for the top of Nova's panel. */
export function summary(ctx: ShopContext): string {
  const f = shopFacts(ctx);
  if (f.total === 0) return 'Nothing in the shop yet. Let’s add your first entry.';
  const parts: string[] = [];
  if (f.inProgress.length) parts.push(`${f.inProgress.length} in progress`);
  if (f.ready.length) parts.push(`${f.ready.length} ready for pickup`);
  if (!parts.length) return 'Everything is delivered. All clear!';
  return `You have ${parts.join(' and ')}.`;
}

// ---------- questions ----------

export const STARTERS: { label: string; question: string }[] = [
  { label: 'What’s ready?', question: 'What is ready for pickup?' },
  { label: 'What’s due today?', question: 'What is due today?' },
  { label: 'Who owes me?', question: 'Who owes me?' },
  { label: 'This month', question: 'How much this month?' },
  { label: 'Top customers', question: 'Who are my best customers?' },
  { label: 'How do I add an entry?', question: 'How do I add an entry?' },
];

const has = (q: string, ...words: (string | RegExp)[]) => words.some((w) => (typeof w === 'string' ? q.includes(w) : w.test(q)));

const STOP = new Set(
  'the a an is are was of for to my me i you your it its and or in on at where what whats how who when which find show tell about please status item items phone mobile watch laptop customer customers ready done kya hai ka ki ke mera meri'.split(
    ' ',
  ),
);

/** Entries whose customer name matches a name-like word in the question ("where is Ravi's phone?"). */
function findByName(q: string, ctx: ShopContext): Entry[] {
  const words = q
    .replace(/[’']s\b/g, '')
    .split(/[^a-z0-9ऀ-ॿ]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
  if (!words.length) return [];
  const all = [...ctx.active, ...ctx.delivered];
  const hits = all.filter((e) => {
    const name = e.customerName.toLowerCase().split(/\s+/);
    return words.some((w) => name.some((n) => n.startsWith(w)));
  });
  // "where is Priya's watch?" means the one still in the shop, if there is one
  const open = hits.filter((e) => e.status !== 'delivered');
  return open.length ? open : hits;
}

const STATUS_WORD = {
  in_progress: 'in progress',
  ready: 'ready for pickup',
  delivered: 'delivered',
} as const;

export function answer(question: string, ctx: ShopContext): NovaLine {
  const q = question.toLowerCase().replace(/\s+/g, ' ').trim();
  const f = shopFacts(ctx);
  const id = `a:${Date.now()}`;
  const me = firstName(ctx.ownerName);

  if (!q)
    return {
      id,
      mood: 'curious',
      text: 'Ask me anything about your shop or the app.',
    };

  if (/^(hi|hey|hello|hii+|namaste|namaskar|yo|hola)\b/.test(q)) {
    return {
      id,
      mood: 'happy',
      text: `Hi ${me}! ${summary(ctx)} What can I help with?`,
    };
  }
  if (has(q, 'thank', 'thanks', 'shukriya', 'dhanyavad', 'great', 'awesome', 'nice', 'good job', 'love')) {
    return {
      id,
      mood: 'laughing',
      text: 'Happy to help! I’m right here whenever you need me.',
    };
  }
  if (has(q, 'who are you', 'your name', 'what are you', 'nova')) {
    return {
      id,
      mood: 'shy',
      text: 'I’m Nova, your shop helper. I keep an eye on your entries, remind you about pickups and late items, and answer questions about Rupya. I work from what’s on your phone: what you type to me stays on this device.',
    };
  }
  if (has(q, 'tour', 'show me around', 'guide', 'walkthrough', 'help me start', 'how to use', 'how do i use', 'samjhao', 'kaise use')) {
    return {
      id,
      mood: 'excited',
      text: 'Sure! I’ll walk you through the main parts in under a minute.',
      actions: [{ kind: 'tour', label: 'Start the tour' }],
    };
  }

  // ---- how-to ----
  if (has(q, 'owe', 'unpaid', 'udhar', 'udhaar', 'not paid', 'balance', 'pending payment', 'payment due', 'baaki paisa', 'paisa baaki')) {
    if (!f.owed.length) return { id, mood: 'happy', text: 'Nobody owes you anything for items you’ve given back.' };
    return {
      id,
      mood: 'curious',
      text: `${formatINR(f.owedTotal)} is still due on ${plural(f.owed.length, 'item')} you’ve given back:`,
      entries: f.owed.slice(0, 6),
    };
  }
  if (has(q, 'upi', 'payment', 'advance', 'gpay', 'phonepe', 'paytm', 'paid', /\bpay\b/) && has(q, 'how do', 'how to', 'how can', 'how should', 'kaise', 'where do', 'where can', 'kahan', 'set up', 'setup')) {
    return {
      id,
      mood: 'working',
      text: 'Type the advance under Price when you add the entry. When the rest is paid, open the entry and tap Mark paid, or pick Cash or UPI when you mark it Delivered. Add your UPI ID in Settings and the ready message includes a link to pay.',
      actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
    };
  }
  if (has(q, 'whatsapp', 'message', 'msg', 'sms', 'remind', 'notify', 'inform', 'tell customer', 'bhejo')) {
    return {
      id,
      mood: 'happy',
      text: 'Open any entry and tap the green WhatsApp button. Rupya writes the message for you with the customer’s first name, their device and the price. WhatsApp opens with it ready — you just tap Send. The message changes with the status: an update while you work, “ready for pickup” when it’s done, and a thank-you after delivery.',
    };
  }
  if (has(q, 'add', 'new entry', 'create', 'naya', 'nayi', 'enter', 'register', 'drop off', 'dropoff', 'received', 'jama')) {
    return {
      id,
      mood: 'working',
      text: 'Tap New Entry on Home. Add the customer’s name and number, pick the device, and write what needs doing. Price and date are optional. For a returning customer, type their number and Rupya fills in the rest.',
      actions: [{ kind: 'go', label: 'New Entry', to: '/entries/new' }],
    };
  }
  if (has(q, 'edit', 'change', 'wrong', 'mistake', 'galat', 'update entry', 'fix entry')) {
    return {
      id,
      mood: 'working',
      text: 'Open the entry and tap Edit (the pencil). Change anything, then tap Save.',
    };
  }
  if (has(q, 'delete', 'remove', 'hatao')) {
    if (has(q, 'account'))
      return {
        id,
        mood: 'sad',
        text: 'Go to Settings and scroll to the bottom: deleting your account removes your shop, every entry and your sign-in. It can’t be undone, so download a backup first.',
        actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
      };
    return {
      id,
      mood: 'working',
      text: 'Open the entry, scroll to the bottom and tap Delete Entry. You can undo it for a few seconds.',
    };
  }
  if (has(q, 'status', 'mark', 'deliver', 'pickup', 'picked', 'collected') && has(q, 'how', 'change', 'mark', 'kaise')) {
    return {
      id,
      mood: 'working',
      text: 'Open the entry and tap the step you’ve reached: In Progress → Ready → Delivered. Each change is saved with the time, so you can see the full history.',
    };
  }
  if (has(q, 'export', 'download', 'backup', 'excel', 'csv', 'sheet')) {
    return {
      id,
      mood: 'working',
      text: 'Settings → Download all entries saves every entry as a spreadsheet file (CSV) that opens in Excel or Google Sheets.',
      actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
    };
  }
  if (has(q, 'dark', 'light', 'theme', 'night mode', 'appearance', 'colour', 'color')) {
    return {
      id,
      mood: 'playful',
      text: 'Settings → Appearance lets you pick Light, Dark, or Auto to follow your phone.',
      actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
    };
  }
  if (has(q, 'install', 'home screen', 'app download', 'icon', 'shortcut')) {
    return {
      id,
      mood: 'excited',
      text: 'Settings → Add to Home Screen puts Rupya to your home screen, so it opens like a normal app.',
      actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
    };
  }
  if (has(q, 'shop name', 'shop phone', 'my details', 'profile', 'rename')) {
    return {
      id,
      mood: 'working',
      text: 'In Settings, the Shop section lets you change your name, shop name, shop phone and shop type.',
      actions: [{ kind: 'go', label: 'Open Settings', to: '/settings' }],
    };
  }
  if (has(q, 'safe', 'secure', 'privacy', 'private', 'who can see', 'data')) {
    return {
      id,
      mood: 'proud',
      text: 'Only you can see your customers and entries when you’re signed in — that’s enforced on Google’s servers, not just in the app. Nobody else, including the Rupya team, can open your customer records.',
      actions: [{ kind: 'go', label: 'Privacy notice', to: '/privacy' }],
    };
  }
  if (has(q, 'offline', 'internet', 'network', 'no signal')) {
    return {
      id,
      mood: 'happy',
      text: 'Rupya keeps working without internet. New entries and changes are saved on your phone and sync by themselves when you’re back online.',
    };
  }
  if (has(q, 'search', 'find', 'look up', 'dhundo', 'khojo') && !findByName(q, ctx).length) {
    return {
      id,
      mood: 'searching',
      text: 'Use the search box on Home. Type a name, a phone number, an item or an entry number.',
    };
  }
  if (has(q, 'vip', 'regular', 'star', 'crown', 'tier', 'badge', 'icon mean')) {
    return {
      id,
      mood: 'proud',
      text: `Customers earn a badge as they come back: ${TIERS.returning.label} after ${TIERS.returning.min} visits, ${TIERS.regular.label} after ${TIERS.regular.min}, and ${TIERS.vip.label} after ${TIERS.vip.min}. The Customers tab lists them by visits.`,
    };
  }

  // ---- live data ----
  if (has(q, 'overdue', 'late', 'delay', 'past due', 'pending')) {
    if (!f.overdue.length)
      return {
        id,
        mood: 'happy',
        text: 'Nothing is late. Every item is on time.',
      };
    return {
      id,
      mood: 'suspicious',
      text: `${plural(f.overdue.length, 'item is', 'items are')} past the promised date:`,
      entries: f.overdue.slice(0, 6),
    };
  }
  if (has(q, 'due', 'today', 'aaj')) {
    const list = [...f.overdue, ...f.dueToday];
    if (!list.length) return { id, mood: 'happy', text: 'Nothing is due today.' };
    return {
      id,
      mood: 'working',
      text: f.overdue.length
        ? `${plural(f.dueToday.length, 'item')} due today and ${f.overdue.length} already late:`
        : `${plural(f.dueToday.length, 'item is', 'items are')} due today:`,
      entries: list.slice(0, 6),
    };
  }
  if (has(q, 'money', 'earn', 'earning', 'revenue', 'income', 'sale', 'total', 'paisa', 'kamai', 'how much', 'month')) {
    const owedLine = f.owedTotal ? ` ${formatINR(f.owedTotal)} is still due on ${plural(f.owed.length, 'item')} you’ve given back.` : '';
    if (!f.paidMonth.length)
      return { id, mood: 'curious', text: `No payments recorded this month yet. Items count here once they’re paid in full.${owedLine}` };
    return {
      id,
      mood: 'proud',
      text: `This month: ${formatINR(f.monthReceived)} received from ${plural(f.paidMonth.length, 'item')} paid in full.${owedLine}`,
    };
  }
  if (has(q, 'best', 'top', 'loyal', 'frequent', 'most', 'regular customer')) {
    if (!f.top.length)
      return {
        id,
        mood: 'curious',
        text: 'No repeat customers yet. Anyone who comes back a second time shows up here.',
        actions: [{ kind: 'go', label: 'Customers', to: '/customers' }],
      };
    const lines = f.top.slice(0, 3).map((c, i) => `${i + 1}. ${c.name} — ${visitsLabel(c.visitCount)}${tierFor(c.visitCount) === 'vip' ? ' (VIP)' : ''}`);
    return {
      id,
      mood: 'proud',
      text: `Your most loyal customers:\n${lines.join('\n')}`,
      actions: [{ kind: 'go', label: 'All customers', to: '/customers' }],
    };
  }
  if (has(q, 'how many customer', 'customers do i')) {
    return {
      id,
      mood: 'happy',
      text: `You have ${plural(ctx.customers.length, 'customer')}, and ${plural(f.top.length, 'has', 'have')} come back more than once.`,
    };
  }
  const named = findByName(q, ctx);
  if (named.length) {
    const e = named[0];
    if (named.length === 1) {
      return {
        id,
        mood: 'searching',
        text: `${who(e)} is ${STATUS_WORD[e.status]}.`,
        entries: [e],
      };
    }
    return {
      id,
      mood: 'searching',
      text: `I found ${plural(named.length, 'entry', 'entries')}:`,
      entries: named.slice(0, 6),
    };
  }
  if (has(q, 'ready', 'pickup', 'pick up', 'taiyar', 'tayyar', 'collect')) {
    if (!f.ready.length)
      return {
        id,
        mood: 'curious',
        text: 'Nothing is waiting for pickup right now.',
      };
    return {
      id,
      mood: 'happy',
      text: `${plural(f.ready.length, 'item is', 'items are')} ready for pickup:`,
      entries: f.ready.slice(0, 6),
    };
  }
  if (has(q, 'progress', 'working', 'repair', 'open', 'kaam', 'baaki', 'left')) {
    if (!f.inProgress.length)
      return {
        id,
        mood: 'happy',
        text: 'Nothing is being worked on right now.',
      };
    return {
      id,
      mood: 'working',
      text: `${plural(f.inProgress.length, 'item is', 'items are')} in progress:`,
      entries: f.inProgress.slice(0, 6),
    };
  }
  if (has(q, 'how many', 'count', 'kitne', 'summary', 'overview', 'shop')) {
    return {
      id,
      mood: 'happy',
      text: `${summary(ctx)} ${f.addedToday.length ? `${plural(f.addedToday.length, 'entry', 'entries')} added today.` : ''}`.trim(),
    };
  }

  return {
    id,
    mood: 'confused',
    text: 'I didn’t catch that. I know about your entries, customers and how Rupya works. Try one of these:',
    actions: STARTERS.slice(0, 4).map((s) => ({
      kind: 'ask' as const,
      label: s.label,
      question: s.question,
    })),
  };
}

// ---------- the morning brief ----------

export interface Brief {
  text: string;
  /** places worth going next: the ready list, money due, late items */
  links: { to: string; label: string }[];
}

const hiGreeting = (d: Date) => (d.getHours() < 12 ? 'सुप्रभात' : 'नमस्ते');

/** The day at a glance: what's ready, what's being worked on, what's late, and money still due. */
export function briefing(ctx: ShopContext, lang: 'hi' | 'en'): Brief {
  const f = shopFacts(ctx);
  const name = firstName(ctx.ownerName);
  const hour = f.now.getHours();
  const hello = lang === 'hi' ? `${hiGreeting(f.now)} ${name}।` : `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${name}.`;
  const people = new Set(f.owed.map((e) => e.customerPhone)).size;
  const links: Brief['links'] = [];
  if (f.ready.length) links.push({ to: '/?show=ready', label: lang === 'hi' ? 'तैयार सामान' : 'See ready' });
  if (f.owed.length) links.push({ to: '/dues', label: lang === 'hi' ? 'पैसे याद दिलाएँ' : 'Remind dues' });
  if (f.overdue.length && links.length < 2) links.push({ to: '/?show=in_progress', label: lang === 'hi' ? 'लेट वाले' : 'See late ones' });

  if (f.total === 0) {
    return {
      text: lang === 'hi' ? `${hello} दुकान तैयार है। पहला सामान आते ही New Entry दबाइए।` : `${hello} Your shop is ready. Tap New Entry when the first item comes in.`,
      links: [{ to: '/entries/new', label: 'New Entry' }],
    };
  }
  if (lang === 'hi') {
    const work = [
      f.ready.length ? `${f.ready.length} सामान तैयार ${f.ready.length === 1 ? 'है' : 'हैं'}` : '',
      f.inProgress.length ? `${f.inProgress.length} पर काम चल रहा है` : '',
    ].filter(Boolean);
    const timing = [f.dueToday.length ? `${f.dueToday.length} आज देना है` : '', f.overdue.length ? `${f.overdue.length} लेट ${f.overdue.length === 1 ? 'है' : 'हैं'}` : ''].filter(Boolean);
    const parts = [
      work.length ? `आज का हाल: ${work.join(', ')}${timing.length ? ` (${timing.join(', ')})` : ''}।` : 'अभी कोई काम बाकी नहीं है।',
      f.owed.length ? `${people} ${people === 1 ? 'ग्राहक' : 'ग्राहकों'} से ${formatINR(f.owedTotal)} बाकी हैं।` : '',
    ].filter(Boolean);
    return { text: `${hello} ${parts.join(' ')}`, links };
  }
  const work = [f.ready.length ? `${f.ready.length} ready for pickup` : '', f.inProgress.length ? `${f.inProgress.length} in progress` : ''].filter(Boolean);
  const timing = [f.dueToday.length ? `${f.dueToday.length} due today` : '', f.overdue.length ? `${f.overdue.length} late` : ''].filter(Boolean);
  const parts = [
    work.length ? `Today: ${work.join(', ')}${timing.length ? ` (${timing.join(', ')})` : ''}.` : 'Nothing is waiting on you right now.',
    f.owed.length ? `${formatINR(f.owedTotal)} is still due from ${people === 1 ? '1 customer' : `${people} customers`}.` : '',
  ].filter(Boolean);
  return { text: `${hello} ${parts.join(' ')}`, links };
}
