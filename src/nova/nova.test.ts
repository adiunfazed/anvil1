import { describe, expect, it } from 'vitest';
import type { Customer, Entry, EntryStatus } from '../data/types';
import { answer, briefing, insights, summary, type ShopContext } from './brain';
import def from './nova.json';
import { bestVoice, lineText, scoreVoice, sentencesOf } from './voice';

const NOW = new Date(2026, 10, 6, 18, 0); // 6 Nov 2026, 6 pm
const DAY = 86400000;

let n = 0;
function entry(name: string, status: EntryStatus, opts: Partial<Entry> & { daysAgo?: number } = {}): Entry {
  const id = `E${++n}`;
  const t = new Date(NOW.getTime() - (opts.daysAgo ?? 0) * DAY);
  return {
    id,
    entryId: id,
    customerName: name,
    customerPhone: '+919876543210',
    itemName: 'Mobile phone',
    brandModel: null,
    issueDescription: null,
    accessories: null,
    estimatedCost: null,
    amountPaid: 0,
    expectedCompletionDate: null,
    internalNotes: null,
    status,
    paymentMethod: null,
    paidAt: null,
    createdAt: t,
    updatedAt: t,
    createdBy: 'u',
    updatedBy: 'u',
    lastActivityId: 'a',
    ...opts,
  };
}
const customer = (name: string, visits: number): Customer => ({
  id: name,
  name,
  phone: '+91',
  visitCount: visits,
  firstVisitAt: null,
  lastVisitAt: null,
});

function shop(entries: Entry[], customers: Customer[] = []): ShopContext {
  return {
    active: entries.filter((e) => e.status !== 'delivered'),
    delivered: entries.filter((e) => e.status === 'delivered'),
    customers,
    ownerName: 'Aditya Sharma',
    now: NOW,
  };
}

describe('Nova avatar', () => {
  it('is Rupya green, with every animation using real expressions', () => {
    expect(def.colors.body.toLowerCase()).toBe('#3ddc4a');
    const names = new Set(Object.keys(def.expressions));
    for (const [mood, a] of Object.entries(def.animations)) {
      expect(a.steps.length, mood).toBeGreaterThan(0);
      for (const s of a.steps) expect(names.has(s.expression), `${mood} → ${s.expression}`).toBe(true);
    }
    // the colour-changing expressions were removed so Nova always stays green
    for (const e of Object.values(def.expressions)) expect('colors' in e).toBe(false);
  });
});

describe('Nova tips', () => {
  it('reminds about money owed on items already given back', () => {
    const owed = entry('Neha Gupta', 'delivered', { estimatedCost: 800, amountPaid: 0, daysAgo: 3 });
    const tip = insights(shop([owed])).find((t) => t.id.startsWith('owed'));
    expect(tip?.text).toBe('Neha still owes ₹800 for the mobile phone.');
    expect(tip?.actions?.[0]).toMatchObject({ kind: 'whatsapp', entryId: owed.id });
  });

  it('welcomes an empty shop with New Entry', () => {
    const [first] = insights(shop([]));
    expect(first.id).toBe('first-entry');
    expect(first.actions?.[0]).toMatchObject({
      kind: 'go',
      to: '/entries/new',
    });
  });

  it('puts late items first', () => {
    const late = entry('Ravi Kumar', 'in_progress', {
      expectedCompletionDate: '2026-11-03',
    });
    const tips = insights(shop([late, entry('Neha', 'ready')]));
    expect(tips[0].mood).toBe('suspicious');
    expect(tips[0].text).toContain('Ravi’s mobile phone');
    expect(tips[0].text).toContain('3 Nov');
  });

  it('suggests a WhatsApp reminder for items ready for days', () => {
    const waiting = entry('Sunita Rao', 'ready', { daysAgo: 3 });
    const tip = insights(shop([waiting])).find((t) => t.id.startsWith('waiting'));
    expect(tip?.text).toContain('ready for 3 days');
    expect(tip?.actions?.[0]).toMatchObject({
      kind: 'whatsapp',
      entryId: waiting.id,
    });
  });

  it('summarises the shop', () => {
    expect(summary(shop([entry('A', 'in_progress'), entry('B', 'ready'), entry('C', 'ready')]))).toBe('You have 1 in progress and 2 ready for pickup.');
    expect(summary(shop([entry('A', 'delivered')]))).toBe('Everything is delivered. All clear!');
  });
});

describe('Nova answers', () => {
  const ctx = shop(
    [
      entry('Priya Sharma', 'in_progress', {
        itemName: 'Wrist watch',
        brandModel: 'Titan Edge',
        expectedCompletionDate: '2026-11-06',
      }),
      entry('Priya Sharma', 'delivered', {
        itemName: 'Wrist watch',
        daysAgo: 30,
      }),
      entry('Ravi Kumar', 'ready'),
      entry('Amit', 'delivered', { estimatedCost: 1200, amountPaid: 1200, paymentMethod: 'cash', paidAt: new Date(NOW.getTime() - 2 * DAY), daysAgo: 2 }),
      entry('Neha', 'delivered', { estimatedCost: 800, amountPaid: 300, itemName: 'Bluetooth speaker', brandModel: 'JBL Flip 5', daysAgo: 1 }),
    ],
    [customer('Ravi Kumar', 5), customer('Priya Sharma', 2), customer('Amit', 1)],
  );

  it('finds a customer’s item and prefers the one still in the shop', () => {
    const a = answer('where is Priya’s watch?', ctx);
    expect(a.entries).toHaveLength(1);
    expect(a.entries?.[0].status).toBe('in_progress');
    expect(a.text).toContain('in progress');
  });

  it('lists what is ready and due', () => {
    expect(answer('what is ready for pickup?', ctx).entries?.map((e) => e.customerName)).toEqual(['Ravi Kumar']);
    expect(answer('what is due today', ctx).entries?.map((e) => e.customerName)).toEqual(['Priya Sharma']);
    expect(answer('anything late?', ctx).text).toBe('Nothing is late. Every item is on time.');
  });

  it('ranks loyal customers', () => {
    const a = answer('who are my best customers', ctx);
    expect(a.text.split('\n')[1]).toBe('1. Ravi Kumar — 5 visits');
    expect(a.text).not.toContain('Amit');
  });

  it('adds up money received this month, and what is still owed', () => {
    const a = answer('how much did I earn this month', ctx);
    expect(a.text).toBe('This month: ₹1,200 received from 1 item paid in full. ₹500 is still due on 1 item you’ve given back.');
  });

  it('lists who still owes money', () => {
    const a = answer('who owes me?', ctx);
    expect(a.text).toBe('₹500 is still due on 1 item you’ve given back:');
    expect(a.entries?.map((e) => e.customerName)).toEqual(['Neha']);
    expect(answer('udhar kiska baaki hai', ctx).entries?.length).toBe(1);
  });

  it('explains payments only when asked how', () => {
    expect(answer('how do I add an advance?', ctx).text).toContain('Mark paid');
    expect(answer('how much was paid this month', ctx).text).toContain('received');
  });

  it('explains how the app works, with a button to act', () => {
    expect(answer('how do i add a new entry', ctx).actions?.[0]).toMatchObject({
      to: '/entries/new',
    });
    expect(answer('how does whatsapp work', ctx).text).toContain('tap Send');
    expect(answer('naya entry kaise', ctx).actions?.[0]).toMatchObject({
      to: '/entries/new',
    });
    expect(answer('show me around', ctx).actions?.[0].kind).toBe('tour');
  });

  it('says so when it doesn’t understand, and offers questions', () => {
    const a = answer('zzzz qqqq', ctx);
    expect(a.mood).toBe('confused');
    expect(a.actions?.length).toBeGreaterThan(0);
  });

  it('treats questions as plain text', () => {
    const a = answer('<img src=x onerror=alert(1)>', ctx);
    expect(a.mood).toBe('confused');
  });
});

describe('Nova voice', () => {
  it('splits Hindi and English lines into sentences with exact positions', () => {
    const segs = [
      {
        lang: 'hi' as const,
        text: 'नमस्ते! आप कौन सी भाषा पसंद करेंगे, हिन्दी या English?',
      },
      { lang: 'en' as const, text: 'Hi! Would you like Hindi or English?' },
    ];
    const s = sentencesOf(segs);
    expect(s.map((x) => x.text)).toEqual(['नमस्ते!', 'आप कौन सी भाषा पसंद करेंगे, हिन्दी या English?', 'Hi!', 'Would you like Hindi or English?']);
    expect(s.map((x) => x.lang)).toEqual(['hi', 'hi', 'en', 'en']);
    const full = lineText(segs);
    for (const x of s) expect(full.slice(x.start, x.start + x.text.length)).toBe(x.text);
  });

  it('splits on the Hindi full stop', () => {
    const s = sentencesOf([{ lang: 'hi', text: 'नाम लिखिए। बस, हो गया।' }]);
    expect(s.map((x) => x.text)).toEqual(['नाम लिखिए।', 'बस, हो गया।']);
  });

  it('picks natural Indian voices and never a novelty or wrong-language one', () => {
    const v = (name: string, lang: string) =>
      ({
        name,
        lang,
        localService: true,
        default: false,
        voiceURI: name,
      }) as SpeechSynthesisVoice;
    const voices = [
      v('eSpeak Hindi', 'hi'),
      v('Google हिन्दी', 'hi-IN'),
      v('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN'),
      v('Samantha', 'en-US'),
      v('Rishi', 'en-IN'),
      v('Zarvox', 'en-US'),
      v('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'),
    ];
    expect(bestVoice('hi', voices)?.name).toContain('Swara');
    expect(bestVoice('en', voices)?.name).toContain('Neerja');
    expect(scoreVoice(v('Zarvox', 'en-US'), 'en')).toBeLessThan(0);
    expect(scoreVoice(v('Thomas', 'fr-FR'), 'en')).toBeLessThan(0);
    expect(bestVoice('hi', [v('Samantha', 'en-US')])).toBeNull();
    // with only the phone's Google voices, those are used
    expect(bestVoice('hi', [v('Google हिन्दी', 'hi-IN'), v('eSpeak Hindi', 'hi')])?.name).toBe('Google हिन्दी');
  });
});

describe('Nova morning brief', () => {
  it('sums up the day in English with the places worth going', () => {
    const b = briefing(
      shop([
        entry('Ravi', 'ready'),
        entry('Priya', 'in_progress', { expectedCompletionDate: '2026-11-06' }),
        entry('Amit', 'in_progress', { expectedCompletionDate: '2026-11-01' }),
        entry('Neha', 'delivered', { estimatedCost: 800, customerPhone: '+917788990011' }),
      ]),
      'en',
    );
    expect(b.text).toBe('Good evening, Aditya. Today: 1 ready for pickup, 2 in progress (1 due today, 1 late). ₹800 is still due from 1 customer.');
    expect(b.links.map((l) => l.to)).toEqual(['/?show=ready', '/dues']);
  });
  it('says it in Hindi too', () => {
    const b = briefing(shop([entry('Ravi', 'ready'), entry('Neha', 'delivered', { estimatedCost: 800 })]), 'hi');
    expect(b.text).toBe('नमस्ते Aditya। आज का हाल: 1 सामान तैयार है। 1 ग्राहक से ₹800 बाकी हैं।');
  });
  it('keeps it short when nothing is pending', () => {
    expect(briefing(shop([entry('Neha', 'delivered', { estimatedCost: 800, amountPaid: 800 })]), 'en').text).toBe('Good evening, Aditya. Nothing is waiting on you right now.');
  });
});
