import { describe, expect, it } from 'vitest';
import type { Customer, Entry } from '../data/types';
import { draftToInput, freshState, respond, type AgentCtx, type AgentState, type Turn } from './agent';
import { toRoman } from './translit';

const NOW = new Date(2026, 10, 22, 11, 0); // Sun 22 Nov 2026

function entry(p: Partial<Entry> & { id: string; customerName: string; customerPhone: string }): Entry {
  return {
    entryId: p.id,
    itemName: 'Mobile phone',
    brandModel: null,
    issueDescription: null,
    accessories: null,
    estimatedCost: null,
    amountPaid: 0,
    expectedCompletionDate: null,
    internalNotes: null,
    status: 'in_progress',
    paymentMethod: null,
    paidAt: null,
    createdAt: new Date(2026, 10, 20),
    updatedAt: new Date(2026, 10, 21),
    createdBy: 'u',
    updatedBy: 'u',
    lastActivityId: 'a',
    ...p,
  };
}

const ENTRIES: Entry[] = [
  entry({ id: 'RAVI2345', customerName: 'Ravi Kumar', customerPhone: '+919812345678', brandModel: 'Samsung Galaxy A52', status: 'ready', estimatedCost: 1200, amountPaid: 300 }),
  entry({ id: 'PRIYA234', customerName: 'Priya Sharma', customerPhone: '+919876501234', itemName: 'Watch', brandModel: 'Titan Edge', status: 'in_progress', estimatedCost: 450 }),
  entry({ id: 'NEHA2345', customerName: 'Neha Gupta', customerPhone: '+917788990011', itemName: 'Audio device', brandModel: 'JBL Flip 5', status: 'delivered', estimatedCost: 800, amountPaid: 0 }),
  entry({ id: 'RAVI3456', customerName: 'Ravi Kumar', customerPhone: '+919812345678', itemName: 'Watch', brandModel: 'Fastrack Reflex', status: 'delivered', estimatedCost: 300, amountPaid: 300 }),
  entry({ id: 'AMIT2345', customerName: 'Amit Verma', customerPhone: '+919900112233', itemName: 'Laptop', brandModel: 'Lenovo IdeaPad 3', status: 'in_progress', expectedCompletionDate: '2026-11-20' }),
];
const CUSTOMERS: Customer[] = [
  { id: 'c1', name: 'Ravi Kumar', phone: '+919812345678', visitCount: 5, firstVisitAt: null, lastVisitAt: null, createdAt: null, updatedAt: null },
  { id: 'c2', name: 'Priya Sharma', phone: '+919876501234', visitCount: 2, firstVisitAt: null, lastVisitAt: null, createdAt: null, updatedAt: null },
  { id: 'c3', name: 'Neha Gupta', phone: '+917788990011', visitCount: 3, firstVisitAt: null, lastVisitAt: null, createdAt: null, updatedAt: null },
  { id: 'c4', name: 'Amit Verma', phone: '+919900112233', visitCount: 1, firstVisitAt: null, lastVisitAt: null, createdAt: null, updatedAt: null },
] as unknown as Customer[];

const ctx = (over: Partial<AgentCtx> = {}): AgentCtx => ({
  entries: ENTRIES,
  customers: CUSTOMERS,
  shopName: 'Sharma Electronics',
  upiId: null,
  ownerName: 'Aditya Sharma',
  undoable: [],
  newId: () => 'NEW23456',
  now: NOW,
  ...over,
});

/** Run a conversation; returns every turn. */
function talk(...lines: string[]): Turn[] {
  let state: AgentState = freshState();
  const turns: Turn[] = [];
  for (const l of lines) {
    const t = respond(l, state, ctx());
    turns.push(t);
    state = t.state;
  }
  return turns;
}
const last = (turns: Turn[]) => turns[turns.length - 1];
/** What Nova has understood so far (shown as a card only when it's ready to save). */
const draftOf = (t: Turn) => t.replies[0].draft ?? (t.state.pending?.kind === 'add' ? t.state.pending.draft : undefined);
const said = (t: Turn) => t.replies.map((r) => r.text).join(' ');

describe('Nova: adding an entry', () => {
  it('takes everything from one Hinglish sentence, then saves on "haan"', () => {
    const t = talk('Ravi Kumar ka Samsung Galaxy A52 phone aaya hai, screen toot gayi hai, 1200 rupaye, 300 advance, kal tak', 'haan');
    const review = t[0].replies[0];
    expect(review.draft).toMatchObject({
      customerName: 'Ravi Kumar',
      customerPhone: '+919812345678', // known customer, number filled in
      returning: true,
      itemName: 'Mobile phone',
      brandModel: 'Samsung Galaxy A52',
      estimatedCost: 1200,
      amountPaid: 300,
      expectedCompletionDate: '2026-11-23',
    });
    expect(review.draft?.issueDescription?.toLowerCase()).toContain('screen toot gayi');
    expect(t[0].state.lang).toBe('hi');
    const eff = last(t).effect;
    expect(eff && 'op' in eff && eff.op.type).toBe('create');
    if (eff && 'op' in eff && eff.op.type === 'create') {
      expect(draftToInput(eff.op.draft)).toMatchObject({ customerName: 'Ravi Kumar', estimatedCost: 1200, amountPaid: 300, itemName: 'Mobile phone' });
      expect(eff.op.entryId).toBe('NEW23456');
    }
    expect(last(t).state.focus).toEqual(['NEW23456']);
  });

  it('understands it in Devanagari Hindi', () => {
    const t = talk('सुनील शर्मा का आईफोन 13 आया है, बैटरी खराब है, बारह सौ रुपये');
    expect(draftOf(t[0])).toMatchObject({ customerName: 'Sunil Sharma', itemName: 'Mobile phone', brandModel: 'iPhone 13', estimatedCost: 1200 });
    expect(draftOf(t[0])?.issueDescription).toContain('बैटरी खराब');
    expect(t[0].replies[0].draft).toBeUndefined(); // no card while asking
    // a new customer: asks for the number next, in Hindi
    expect(said(t[0])).toContain('मोबाइल नंबर');
  });

  it('asks for what’s missing, one thing at a time, in English', () => {
    const t = talk('add a new entry', 'Karan Mehta', '98765 43219', 'HP laptop', 'not charging', 'price 2500', 'save');
    expect(said(t[0])).toMatch(/customer’s name/);
    expect(said(t[1])).toMatch(/Karan’s mobile number/);
    expect(said(t[2])).toMatch(/What did they bring/);
    expect(said(t[3])).toMatch(/problem/);
    expect(t[4].replies[0].draft).toMatchObject({ customerName: 'Karan Mehta', customerPhone: '+919876543219', itemName: 'Laptop', brandModel: 'HP', issueDescription: 'Not charging' });
    expect(t[5].replies[0].draft?.estimatedCost).toBe(2500);
    expect(said(t[5])).toMatch(/Updated/);
    const eff = last(t).effect;
    expect(eff && 'op' in eff && eff.op.type).toBe('create');
  });

  it('lets the problem be skipped, and refuses a bad number', () => {
    const t = talk('new entry for Rohit', '12345', '9876543219', 'mobile', 'skip');
    expect(said(t[1])).toMatch(/doesn’t look right/);
    expect(said(t[2])).toMatch(/bring/);
    expect(said(t[4])).toMatch(/Save it/);
    expect(t[4].replies[0].draft?.issueDescription).toBeUndefined();
  });

  it('a returning customer by number gets their name', () => {
    const t = talk('add entry 9876501234 titan watch strap change 450');
    expect(t[0].replies[0].draft).toMatchObject({ customerName: 'Priya Sharma', returning: true, itemName: 'Watch', brandModel: 'Titan', estimatedCost: 450 });
  });

  it('won’t take an advance above the price, and cancels cleanly', () => {
    const t = talk('Ravi ka phone aaya hai, 500 rupaye, 900 advance', 'cancel');
    expect(said(t[0])).toMatch(/price से ज़्यादा|more than the price/);
    expect(last(t).state.pending).toBeNull();
    expect(last(t).effect).toBeUndefined();
  });

  it('parses a natural entry request using “entry of Mohan” without treating the command as the problem', () => {
    const t = talk('make a entry of mohan, iphone 13 repair');
    const draft = draftOf(t[0]);
    expect(draft).toMatchObject({ customerName: 'Mohan', itemName: 'Mobile phone', brandModel: 'iPhone 13' });
    expect(draft?.issueDescription).toBe('Repair');
    expect(draft?.issueDescription).not.toMatch(/make|entry|mohan|iphone/i);
    expect(said(t[0])).toMatch(/mobile number/i);
  });

  it('asks for the price when only an advance is given', () => {
    const t = talk('add Mohan 9898989898 vivo phone mic not working 200 advance');
    expect(said(t[0])).toMatch(/total price/);
  });
});

describe('Nova: changing entries', () => {
  it('marks ready directly when the target and action are clear, in Hindi', () => {
    const t = talk('Priya ki ghadi ready kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'status', entryId: 'PRIYA234', to: 'ready' });
  });

  it('delivering with money due asks how it was paid, and the answer does it', () => {
    const t = talk('mark Ravi phone delivered', 'UPI');
    expect(said(t[0])).toMatch(/₹900 is due/);
    const eff = t[1].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'status', entryId: 'RAVI2345', to: 'delivered', method: 'upi' });
  });

  it('records a payment said in one go', () => {
    const t = talk('Neha ne 800 cash de diye');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'pay', entryId: 'NEHA2345', method: 'cash' });
  });

  it('changes the price directly when the target and new value are clear', () => {
    const t = talk('Priya ki watch ka price 500 kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'edit', entryId: 'PRIYA234', patch: { estimatedCost: 500 } });
  });

  it('remembers what was just talked about ("usko")', () => {
    const t = talk('Amit ka laptop dikhao', 'usko ready kar do');
    expect(t[0].state.focus).toEqual(['AMIT2345']);
    const eff = t[1].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'status', entryId: 'AMIT2345', to: 'ready' });
  });

  it('asks which one when a name has several entries, and takes "the watch"', () => {
    const t = talk('delete Ravi entry', 'watch wala');
    expect(said(t[0])).toMatch(/Which one/);
    const eff = t[1].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'delete', entryIds: ['RAVI3456'] });
  });

  it('does not execute an unbounded bulk delete', () => {
    const t = talk('delete all entries');
    expect(t[0].effect).toBeUndefined();
    expect(t[0].state.pending).toBeNull();
  });

  it('renames a customer across their entries', () => {
    const t = talk('Ravi Kumar ka naam Ravi Sharma kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'rename', entryIds: ['RAVI2345', 'RAVI3456'], name: 'Ravi Sharma' });
  });

  it('removes a customer with all their entries', () => {
    const t = talk('customer Neha Gupta ko delete kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'delete', entryIds: ['NEHA2345'] });
  });

  it('changes the phone number', () => {
    const t = talk('Amit ka number 9811122233 kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'edit', entryId: 'AMIT2345', patch: { customerPhone: '+919811122233' } });
  });

  it('sets the ready-by date', () => {
    const t = talk('Priya ki ghadi ki date parso kar do');
    const eff = t[0].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'edit', entryId: 'PRIYA234', patch: { expectedCompletionDate: '2026-11-24' } });
  });

  it('offers WhatsApp and Call as buttons (a tap opens them)', () => {
    const t = talk('Ravi ko whatsapp bhejo');
    expect(t[0].replies[0].links).toEqual([{ kind: 'whatsapp', entryId: 'RAVI2345' }]);
    const c = talk('call Amit');
    expect(c[0].replies[0].links).toEqual([{ kind: 'call', entryId: 'AMIT2345' }]);
  });

  it('undo brings back what was just deleted', () => {
    const t = respond('undo', freshState(), ctx({ undoable: ['AMIT2345'] }));
    expect(t.effect).toEqual({ undo: ['AMIT2345'] });
  });
});

describe('Nova: questions and settings', () => {
  it('answers lists in Hindi and English, and remembers them for "pehla"', () => {
    const t = talk('kya kya ready hai', 'pehla wala delivered kar do');
    expect(said(t[0])).toContain('ready है');
    expect(t[0].replies[0].entryIds).toEqual(['RAVI2345']);
    expect(said(t[1])).toMatch(/₹900/);
    expect(said(talk('who owes me money?')[0])).toMatch(/₹800 is still due/);
    expect(said(talk('kya late hai')[0])).toContain('लेट');
    expect(said(talk('kitne customers hain')[0])).toContain('4');
  });

  it('sets the UPI ID said with "at the rate"', () => {
    const t = talk('my upi id is sharmashop at the rate okaxis', 'yes');
    const eff = t[1].effect;
    expect(eff && 'op' in eff && eff.op).toEqual({ type: 'upi', value: 'sharmashop@okaxis' });
  });

  it('switches theme, opens pages, starts the tour', () => {
    const d = talk('dark mode on karo')[0].effect;
    expect(d && 'op' in d && d.op).toEqual({ type: 'theme', value: 'dark' });
    expect(talk('settings kholo')[0].effect).toEqual({ go: '/settings' });
    expect(talk('show me around')[0].effect).toEqual({ tour: true });
  });

  it('says so when it doesn’t understand', () => {
    const t = talk('qwerty asdf');
    expect(t[0].replies[0].mood).toBe('confused');
    expect(t[0].effect).toBeUndefined();
  });

  it('executes clear reversible operations without repeated confirmation', () => {
    for (const line of ['Priya ki ghadi ready kar do', 'Priya ka price 600 kar do', 'Ravi Kumar ka naam Ravi Sharma kar do']) {
      expect(talk(line)[0].effect).toBeDefined();
    }
    expect(talk('delete Amit')[0].effect).toBeDefined();
  });
});

describe('Nova: everyday phrasing', () => {
  const effectOf = (line: string) => {
    const e = talk(line)[0].effect;
    return e && 'op' in e ? e.op : e;
  };
  it('delivered and paid in one sentence', () => {
    expect(effectOf('Ravi ka phone deliver ho gaya, paise mil gaye cash mein')).toEqual({ type: 'status', entryId: 'RAVI2345', to: 'delivered', method: 'cash' });
  });
  it('"payment aa gaya" is a payment, not a delivery', () => {
    expect(effectOf('Neha ka payment aa gaya upi se')).toEqual({ type: 'pay', entryId: 'NEHA2345', method: 'upi' });
  });
  it('"status batao" shows the entry; "ko batao" messages them', () => {
    const t = talk('Priya ka status batao')[0];
    expect(t.replies[0].text).toContain('In Progress');
    expect(talk('Priya ko bata do')[0].replies[0].links).toEqual([{ kind: 'whatsapp', entryId: 'PRIYA234' }]);
  });
  it('"kisne paise nahi diye" lists who owes', () => {
    expect(talk('kisne paise nahi diye')[0].replies[0].entryIds).toEqual(['NEHA2345']);
  });
  it('keeps the problem to the words that say it', () => {
    const d = draftOf(talk('Vikas ka Redmi Note 12 aaya hai charging port kharab hai 600 lagega parso tak')[0]);
    expect(d).toMatchObject({ customerName: 'Vikas', brandModel: 'Redmi Note 12', estimatedCost: 600, expectedCompletionDate: '2026-11-24', issueDescription: 'Charging port kharab' });
  });
  it('a note on an existing entry is an edit, not a new entry', () => {
    // clear edits are made straight away (v1.9.0), so the note is in what Nova says once it's done
    const t = talk('amit ki entry mein note likho customer will come at 5')[0];
    expect(t.effect && 'op' in t.effect ? t.effect.op : null).toMatchObject({ type: 'edit', patch: { internalNotes: 'Customer will come at 5' } });
  });
  it('finds the only laptop without a name', () => {
    expect(effectOf('delete the laptop entry')).toEqual({ type: 'delete', entryIds: ['AMIT2345'] });
  });
  it('a new customer named after "add karo"', () => {
    expect(draftOf(talk('naya customer add karo Suresh 9123456780')[0])).toMatchObject({ customerName: 'Suresh', customerPhone: '+919123456780' });
  });
  it('a bare "ok" does nothing', () => {
    const t = talk('theek hai')[0];
    expect(t.effect).toBeUndefined();
    expect(t.replies[0].text).toMatch(/^(Okay\.|ठीक है।)$/);
  });
});

describe('transliteration', () => {
  it('reads Hindi the way it’s typed in English', () => {
    expect(toRoman('रवि का फोन रेडी कर दो')).toBe('ravi ka phon redi kar do');
    expect(toRoman('प्रिया शर्मा')).toBe('priya sharma');
    expect(toRoman('करना')).toBe('karna');
  });
});

describe('Nova: the day at a glance', () => {
  it('answers “today’s brief” with the summary and where to go next', () => {
    const t = talk('today’s brief')[0];
    expect(said(t)).toMatch(/^Good (morning|afternoon|evening), Aditya\. /);
    expect(t.effect).toBeUndefined();
  });
  it('and in Hindi', () => {
    expect(said(talk('aaj ka brief batao')[0])).toMatch(/^(सुप्रभात|नमस्ते) Aditya।/);
  });
});
