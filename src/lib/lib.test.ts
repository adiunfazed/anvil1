import { describe, expect, it } from 'vitest';
import type { Entry } from '../data/types';
import { EMPTY, validateEntry } from './entryValidation';
import { compactINR, describeDue } from './format';
import { newTrackToken, parseTrackToken, sameTrack, TOKEN_RE, trackFieldsFor, trackUrl } from './track';
import { ID_ALPHABET, ID_LENGTH, generateEntryId, parseEntryId } from './ids';
import { formatPhone, normalizePhone } from './phone';
import { matchesEntry } from './search';
import { buildWhatsAppLink, composeMessage, type MessageContext } from './whatsapp';

describe('normalizePhone', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['098765-43210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['0091 98765 43210', '+919876543210'],
    ['(+91) 6000000000', '+916000000000'],
    ['+44 7700 900123', '+447700900123'],
    ['+1 415 555 2671', '+14155552671'],
  ])('%s → %s', (input, expected) => {
    expect(normalizePhone(input)).toEqual({ ok: true, e164: expected });
  });

  it.each(['', '   ', '12345', '5876543210', '98765432101234', 'abc9876543210', '+91 12345 67890', '+12'])('rejects %j', (input) => {
    expect(normalizePhone(input).ok).toBe(false);
  });

  it('formats Indian numbers for display', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('+447700900123')).toBe('+447700900123');
  });
});

describe('buildWhatsAppLink', () => {
  it('uses digits only and URL-encodes the message', () => {
    const msg = 'Hello Ravi, your phone & charger are ready? 50% off #today\nThanks';
    const link = buildWhatsAppLink('+91 98765 43210', msg);
    expect(link.ok).toBe(true);
    if (!link.ok) return;
    expect(link.url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    const text = new URL(link.url).searchParams.get('text');
    expect(text).toBe(msg);
    expect(link.url).not.toContain(' ');
    expect(link.url).not.toContain('&charger');
    expect(link.url).not.toContain('+91');
  });

  it('handles non-Latin text', () => {
    const link = buildWhatsAppLink('9876543210', 'नमस्ते, आपका फ़ोन तैयार है');
    expect(link.ok && new URL(link.url).searchParams.get('text')).toBe('नमस्ते, आपका फ़ोन तैयार है');
  });

  it('explains missing or invalid numbers', () => {
    expect(buildWhatsAppLink('', 'hi')).toMatchObject({ ok: false });
    expect(buildWhatsAppLink(null, 'hi')).toMatchObject({ ok: false });
    expect(buildWhatsAppLink('12345', 'hi')).toMatchObject({ ok: false });
  });
});

describe('composeMessage', () => {
  const base: MessageContext = {
    status: 'ready',
    customerName: '  Ravi   Kumar ',
    itemName: 'Mobile phone',
    brandModel: 'Samsung Galaxy A52',
    estimatedCost: 1500,
    expectedCompletionDate: '2026-10-20',
    entryId: 'K7Q2M9XA',
    shopName: 'Sharma Electronics',
  };

  it('ready: first name, device, price, shop and entry number', () => {
    expect(composeMessage(base)).toBe(
      'Hello Ravi Kumar,\n\nYour mobile phone (Samsung Galaxy A52) is ready for collection. Please visit the shop at your convenience.\n\nEntry no.: #K7Q2M9XA\nTotal: ₹1,500\nAdvance paid: ₹0\nRemaining balance: ₹1,500\n\nRegards,\nSharma Electronics',
    );
  });

  it('in progress: includes the ready-by date and estimate', () => {
    expect(composeMessage({ ...base, status: 'in_progress' })).toBe(
      'Hello Ravi Kumar,\n\nWe have received your mobile phone (Samsung Galaxy A52) and started working on it. It should be ready by 20 Oct.\n\nEntry no.: #K7Q2M9XA\nEstimate: ₹1,500\n\nThank you,\nSharma Electronics',
    );
  });

  it('delivered: a short thank you', () => {
    expect(composeMessage({ ...base, status: 'delivered', amountPaid: 1500 })).toBe(
      'Hello Ravi Kumar,\n\nThank you for choosing us. We hope your mobile phone (Samsung Galaxy A52) is working well. Please reply to this message if you need any assistance.\n\nRegards,\nSharma Electronics',
    );
  });

  it('leaves out price and date when not entered, never printing blanks', () => {
    const msg = composeMessage({ ...base, estimatedCost: null, expectedCompletionDate: null, brandModel: null, entryId: null });
    expect(msg).toBe('Hello Ravi Kumar,\n\nYour mobile phone is ready for collection. Please visit the shop at your convenience.\n\nRegards,\nSharma Electronics');
    const ip = composeMessage({ ...base, status: 'in_progress', estimatedCost: 0, expectedCompletionDate: '', entryId: null });
    expect(ip).toContain('We will message you as soon as it is ready.');
    expect(ip).not.toMatch(/₹|undefined|null|NaN|\(\)|\n\n\n/);
  });

  it('keeps brand capitals and avoids repeating the brand', () => {
    expect(composeMessage({ ...base, itemName: 'iPhone 13', brandModel: 'Apple' })).toContain('Your iPhone 13 (Apple)');
    expect(composeMessage({ ...base, itemName: 'JBL speaker', brandModel: 'JBL' })).toContain('Your JBL speaker is ready');
    expect(composeMessage({ ...base, shopName: 'A*B Mobiles' })).toContain('Regards,\nA*B Mobiles');
    expect(composeMessage({ ...base, itemName: 'Wrist watch', brandModel: '' })).toContain('Your wrist watch is ready');
  });

  it('inserts names literally (no $-pattern surprises)', () => {
    expect(composeMessage({ ...base, customerName: '$& Test', brandModel: null, entryId: null, estimatedCost: null })).toBe(
      'Hello $& Test,\n\nYour mobile phone is ready for collection. Please visit the shop at your convenience.\n\nRegards,\nSharma Electronics',
    );
  });

  it('never uses the word "repair"', () => {
    for (const status of ['in_progress', 'ready', 'delivered'] as const) {
      expect(composeMessage({ ...base, status }).toLowerCase()).not.toContain('repair');
    }
  });
});

describe('entry IDs', () => {
  it('generates IDs from the unambiguous alphabet', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const id = generateEntryId();
      expect(id).toHaveLength(ID_LENGTH);
      expect([...id].every((c) => ID_ALPHABET.includes(c))).toBe(true);
      expect(id).toMatch(/^[2-9A-HJKMNP-Z]{8}$/); // same pattern as firestore.rules
      seen.add(id);
    }
    expect(seen.size).toBe(2000);
  });
  it('parses user input', () => {
    expect(parseEntryId('#k7q2m9xa')).toBe('K7Q2M9XA');
    expect(parseEntryId(' K7Q2-M9XA ')).toBe('K7Q2M9XA');
    expect(parseEntryId('K7Q2M9X0')).toBeNull();
    expect(parseEntryId('Ravi')).toBeNull();
  });
});

describe('validateEntry', () => {
  it('requires name, phone and item', () => {
    const { errors, input } = validateEntry(EMPTY);
    expect(input).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['customerName', 'customerPhone', 'itemName']);
  });
  it('normalizes and trims a valid form', () => {
    const { input } = validateEntry({
      ...EMPTY,
      customerName: '  Ravi Kumar ',
      customerPhone: '98765 43210',
      itemName: ' Phone ',
      estimatedCost: '₹1,500',
      brandModel: '   ',
    });
    expect(input).toEqual({
      customerName: 'Ravi Kumar',
      customerPhone: '+919876543210',
      itemName: 'Phone',
      brandModel: null,
      issueDescription: null,
      accessories: null,
      estimatedCost: 1500,
      amountPaid: 0,
      expectedCompletionDate: null,
      internalNotes: null,
    });
  });
  it('rejects bad costs', () => {
    const base = { ...EMPTY, customerName: 'A', customerPhone: '9876543210', itemName: 'B' };
    expect(validateEntry({ ...base, estimatedCost: '-1' }).errors.estimatedCost).toBeTruthy();
    expect(validateEntry({ ...base, estimatedCost: 'abc' }).errors.estimatedCost).toBeTruthy();
    expect(validateEntry({ ...base, estimatedCost: '99999999' }).errors.estimatedCost).toBeTruthy();
  });
  it('checks the advance against the price', () => {
    const base = { ...EMPTY, customerName: 'A', customerPhone: '9876543210', itemName: 'B' };
    expect(validateEntry({ ...base, estimatedCost: '1,200', amountPaid: '₹300' }).input?.amountPaid).toBe(300);
    expect(validateEntry({ ...base, estimatedCost: '1200', amountPaid: '1200' }).input?.amountPaid).toBe(1200);
    expect(validateEntry({ ...base, estimatedCost: '1200', amountPaid: '1500' }).errors.amountPaid).toBe('This is more than the price.');
    expect(validateEntry({ ...base, amountPaid: '300' }).errors.amountPaid).toBe('Add the price first.');
    expect(validateEntry({ ...base, estimatedCost: '1200', amountPaid: '-5' }).errors.amountPaid).toBeTruthy();
    expect(validateEntry({ ...base, estimatedCost: '1200' }).input?.amountPaid).toBe(0);
  });
});

describe('search', () => {
  const entry = {
    id: 'K7Q2M9XA',
    entryId: 'K7Q2M9XA',
    customerName: 'Ravi Kumar',
    customerPhone: '+919876543210',
    itemName: 'Mobile phone',
    brandModel: 'Samsung A52',
    accessories: 'Charger',
  } as Entry;

  it.each(['ravi', 'RAVI kumar', 'samsung', 'mobile a52', '#k7q2', 'K7Q2M9XA', '98765', '9876543210', '+91 98765 43210', '09876543210'])(
    'matches %j',
    (q) => expect(matchesEntry(entry, q)).toBe(true),
  );
  it.each(['priya', 'laptop', '12345', 'ravi laptop'])('does not match %j', (q) => expect(matchesEntry(entry, q)).toBe(false));
});

describe('describeDue', () => {
  const now = new Date(2026, 9, 12, 15, 0);
  it('labels dates relative to today', () => {
    expect(describeDue('2026-10-12', now)).toEqual({ label: 'Due today', overdue: false });
    expect(describeDue('2026-10-13', now)).toEqual({ label: 'Due tomorrow', overdue: false });
    expect(describeDue('2026-10-10', now)?.overdue).toBe(true);
    expect(describeDue(null, now)).toBeNull();
  });
});

describe('customers', async () => {
  const { customerIdFor, tierFor, visitsLabel } = await import('./customers');
  const { pastItems } = await import('../components/customers');

  it('one ID per phone number: stable, 16 hex chars, no digits of the number leaked', () => {
    const id = customerIdFor('+919812345678');
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(customerIdFor('+919812345678')).toBe(id);
    expect(customerIdFor('+919812345679')).not.toBe(id);
    expect(id).not.toContain('9812345678');
  });

  it('no collisions across many numbers', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20000; i++) ids.add(customerIdFor(`+9198${String(i).padStart(8, '0')}`));
    expect(ids.size).toBe(20000);
  });

  it('ranks by visits', () => {
    expect([1, 2, 4, 5, 9, 10, 40].map(tierFor)).toEqual(['new', 'returning', 'returning', 'regular', 'regular', 'vip', 'vip']);
    expect(visitsLabel(1)).toBe('1 visit');
    expect(visitsLabel(3)).toBe('3 visits');
  });

  it('suggests each past item once, newest first', () => {
    const e = (itemName: string, brandModel: string | null) => ({ itemName, brandModel }) as Entry;
    expect(pastItems([e('Mobile phone', 'Samsung A52'), e('Watch', null), e('mobile phone', 'samsung a52'), e('Laptop', 'HP')])).toEqual([
      { itemName: 'Mobile phone', brandModel: 'Samsung A52' },
      { itemName: 'Watch', brandModel: null },
      { itemName: 'Laptop', brandModel: 'HP' },
    ]);
  });
});

describe('devices', async () => {
  const { detectDevice, splitBrandModel, joinBrandModel, brandSuggestions } = await import('./devices');
  const { composeMessage } = await import('./whatsapp');

  it('recognises older free-text items', () => {
    expect(detectDevice('Mobile phone')).toBe('mobile');
    expect(detectDevice('iPhone 13')).toBe('mobile');
    expect(detectDevice('Wrist watch')).toBe('watch');
    expect(detectDevice('Bluetooth speaker')).toBe('audio');
    expect(detectDevice('LED TV')).toBe('tv');
    expect(detectDevice('Drone')).toBe('other');
    expect(detectDevice('')).toBeNull();
  });

  it('splits and joins brand + model', () => {
    expect(splitBrandModel('Samsung Galaxy A52')).toEqual({ brand: 'Samsung', model: 'Galaxy A52' });
    expect(splitBrandModel('samsung galaxy a52')).toEqual({ brand: 'Samsung', model: 'galaxy a52' });
    expect(splitBrandModel('boAt Airdopes 141')).toEqual({ brand: 'boAt', model: 'Airdopes 141' });
    expect(splitBrandModel('Titan')).toEqual({ brand: 'Titan', model: '' });
    expect(splitBrandModel('Karbonn K9')).toEqual({ brand: 'Karbonn', model: 'K9' });
    expect(splitBrandModel(null)).toEqual({ brand: '', model: '' });
    expect(joinBrandModel('Samsung', 'Galaxy A52')).toBe('Samsung Galaxy A52');
    expect(joinBrandModel('Samsung', 'Samsung Galaxy A52')).toBe('Samsung Galaxy A52');
    expect(joinBrandModel('', 'K9')).toBe('K9');
    expect(joinBrandModel('  HP ', '')).toBe('HP');
  });

  it("puts the shop's own brands first", () => {
    const history = [
      { itemName: 'Mobile phone', brandModel: 'Vivo Y20' },
      { itemName: 'Mobile phone', brandModel: 'vivo V21' },
      { itemName: 'Mobile phone', brandModel: 'Lava Z2' },
      { itemName: 'Laptop', brandModel: 'HP 15s' },
    ];
    const list = brandSuggestions('mobile', history);
    expect(list.slice(0, 2)).toEqual(['Vivo', 'Lava']);
    expect(list).toContain('Samsung');
    expect(list.filter((b) => b.toLowerCase() === 'vivo')).toHaveLength(1);
    expect(brandSuggestions('mobile', [{ itemName: 'Mobile phone', brandModel: 'iPhone 12' }])[0]).toBe('Apple');
  });

  it('device labels read naturally in messages', () => {
    const msg = composeMessage({ status: 'ready', customerName: 'Ravi', itemName: 'Audio device', brandModel: 'boAt Airdopes 141', shopName: 'S' });
    expect(msg).toContain('Your audio device (boAt Airdopes 141) is ready');
  });
});

import { balanceDue, normalizeUpiId, parsePayRequest, payPageUrl, paymentState, upiDeepLink } from './payments';
import { formatINR, whatsappAction } from './whatsapp';

describe('payments', () => {
  const base = { estimatedCost: 1200, amountPaid: 0, paymentMethod: null, paidAt: null };
  it('works out what is due', () => {
    expect(paymentState(base)).toEqual({ kind: 'due', price: 1200, paid: 0, balance: 1200 });
    expect(paymentState({ ...base, amountPaid: 300 })).toEqual({ kind: 'due', price: 1200, paid: 300, balance: 900 });
    expect(paymentState({ ...base, amountPaid: 1200, paymentMethod: 'upi' }).kind).toBe('paid');
    expect(paymentState({ ...base, estimatedCost: null, amountPaid: 0 }).kind).toBe('no-price');
    expect(balanceDue({ ...base, amountPaid: 1199.5 })).toBe(0.5);
    expect(balanceDue({ ...base, amountPaid: 5000 })).toBe(0);
  });
  it('checks UPI IDs', () => {
    expect(normalizeUpiId(' SharmaShop@OKAXIS ')).toEqual({ ok: true, value: 'sharmashop@okaxis' });
    expect(normalizeUpiId('9876543210@ybl')).toEqual({ ok: true, value: '9876543210@ybl' });
    expect(normalizeUpiId('')).toEqual({ ok: true, value: null });
    expect(normalizeUpiId('not a upi').ok).toBe(false);
    expect(normalizeUpiId('a@b').ok).toBe(false);
    expect(normalizeUpiId('<script>@x.y').ok).toBe(false);
  });
  it('builds a pay link the pay page can read back exactly', () => {
    const req = { upiId: 'sharma@okaxis', payee: 'Sharma Electronics & Watch Care', amount: 900, entryId: 'K7Q2M9XA' };
    const url = payPageUrl('https://rupya.onrender.com/', req);
    expect(url).toBe('https://rupya.onrender.com/pay/?pa=sharma%40okaxis&pn=Sharma+Electronics+%26+Watch+Care&am=900&e=K7Q2M9XA');
    expect(parsePayRequest(new URL(url).search)).toEqual(req);
    // links sent by v1.5.0 still open
    expect(parsePayRequest('?pa=sharma%40okaxis&pn=Shop&am=900&tn=Entry+K7Q2M9XA')?.entryId).toBe('K7Q2M9XA');
    // a bad entry number is dropped, not shown
    expect(parsePayRequest('?pa=sharma%40okaxis&pn=Shop&am=900&e=<b>')?.entryId).toBeNull();
    expect(upiDeepLink({ ...req, entryId: null })).toBe('upi://pay?pa=sharma%40okaxis&pn=Sharma+Electronics+%26+Watch+Care&am=900.00&cu=INR');
    expect(upiDeepLink(req)).toBe('upi://pay?pa=sharma%40okaxis&pn=Sharma+Electronics+%26+Watch+Care&am=900.00&cu=INR&tn=Entry+K7Q2M9XA');
  });
  it('rejects broken or tampered pay links', () => {
    expect(parsePayRequest('?pa=x&pn=Shop&am=100')).toBeNull();
    expect(parsePayRequest('?pa=shop@okaxis&pn=Shop&am=-5')).toBeNull();
    expect(parsePayRequest('?pa=shop@okaxis&pn=Shop&am=abc')).toBeNull();
    expect(parsePayRequest('?pa=shop@okaxis&am=100')).toBeNull();
    expect(parsePayRequest('?pa=shop@okaxis&pn=Shop&am=99999999')).toBeNull();
  });
});

describe('WhatsApp messages with payments', () => {
  const base = {
    customerName: 'Ravi Kumar',
    itemName: 'Mobile phone',
    brandModel: 'Samsung Galaxy A52',
    estimatedCost: 1200,
    expectedCompletionDate: null,
    entryId: 'K7Q2M9XA',
    shopName: 'Sharma Electronics',
  };
  it('mentions the advance while working on it', () => {
    expect(composeMessage({ ...base, status: 'in_progress', amountPaid: 300 })).toContain('Entry no.: #K7Q2M9XA\nEstimate: ₹1,200\nAdvance paid: ₹300\n\n');
    expect(composeMessage({ ...base, status: 'in_progress', amountPaid: 1200 })).toContain('Estimate: ₹1,200 (paid)');
    expect(composeMessage({ ...base, status: 'in_progress', amountPaid: 300, payUrl: 'https://x/pay/' })).not.toContain('https://');
  });
  it('asks only for the balance when ready, with the UPI link', () => {
    const msg = composeMessage({ ...base, status: 'ready', amountPaid: 300, payUrl: 'https://rupya.onrender.com/pay/?x=1' });
    expect(msg).toBe(
      [
        'Hello Ravi Kumar,',
        'Your mobile phone (Samsung Galaxy A52) is ready for collection. Please visit the shop at your convenience.',
        'Entry no.: #K7Q2M9XA\nTotal: ₹1,200\nAdvance paid: ₹300\nRemaining balance: ₹900',
        'Payment link:\nhttps://rupya.onrender.com/pay/?x=1',
        'Regards,\nSharma Electronics',
      ].join('\n\n'),
    );
    expect(composeMessage({ ...base, status: 'ready', amountPaid: 1200, payUrl: 'https://x/pay/' })).not.toContain('Payment link:');
    expect(composeMessage({ ...base, status: 'ready', amountPaid: 1200 })).toContain('Remaining balance: ₹0');
  });
  it('sends a payment reminder after delivery when something is due', () => {
    const msg = composeMessage({ ...base, status: 'delivered', amountPaid: 0 });
    expect(msg).toBe(
      'Hello Ravi Kumar,\n\nA reminder that a balance of ₹1,200 remains for your mobile phone (Samsung Galaxy A52). You can pay at the shop at your convenience.\n\nEntry no.: #K7Q2M9XA\nTotal: ₹1,200\nAdvance paid: ₹0\nRemaining balance: ₹1,200\n\nThank you,\nSharma Electronics',
    );
    const withLink = composeMessage({ ...base, status: 'delivered', amountPaid: 0, payUrl: 'https://x/pay/?a=1' });
    expect(withLink).toContain('remains for your mobile phone (Samsung Galaxy A52).\n\n');
    expect(withLink).toContain('\n\nPayment link:\nhttps://x/pay/?a=1\n\n');
    expect(whatsappAction('delivered', 1200)).toBe('Send payment reminder');
    expect(whatsappAction('delivered', 0)).toBe('Send thank you');
    expect(composeMessage({ ...base, status: 'delivered', amountPaid: 1200 })).toContain('We hope your');
  });
});

import { paidSoFar, paymentPatch } from '../data/paymentWrite';

describe('payment fields written on save', () => {
  const T = 'SERVER_TIME';
  const input = (estimatedCost: number | null, amountPaid: number) => ({ customerName: 'Ravi', estimatedCost, amountPaid });
  it('a new entry with no money writes no payment fields', () => {
    expect(paymentPatch(input(null, 0), null, T)).toEqual({ customerName: 'Ravi', estimatedCost: null });
    expect(paymentPatch(input(1200, 0), null, T)).toEqual({ customerName: 'Ravi', estimatedCost: 1200 });
  });
  it('an advance is written; paid in full also gets a date', () => {
    expect(paymentPatch(input(1200, 300), null, T)).toEqual({ customerName: 'Ravi', estimatedCost: 1200, amountPaid: 300 });
    expect(paymentPatch(input(1200, 1200), null, T)).toEqual({ customerName: 'Ravi', estimatedCost: 1200, amountPaid: 1200, paidAt: T });
  });
  it('editing an older entry that involves no money changes nothing about payments', () => {
    const old = { status: 'in_progress', estimatedCost: 800 };
    expect(paymentPatch(input(900, 0), old, T)).toEqual({ customerName: 'Ravi', estimatedCost: 900 });
    const oldDelivered = { status: 'delivered', estimatedCost: 800 }; // counts as paid
    expect(paidSoFar(oldDelivered)).toBe(800);
    expect(paymentPatch(input(800, 800), oldDelivered, T)).toEqual({ customerName: 'Ravi', estimatedCost: 800 });
  });
  it('raising the price of an older delivered entry records what was paid', () => {
    expect(paymentPatch(input(1000, 800), { status: 'delivered', estimatedCost: 800 }, T)).toMatchObject({ amountPaid: 800 });
  });
  it('lowering what was paid opens it up again', () => {
    const paid = { status: 'ready', estimatedCost: 1200, amountPaid: 1200, paymentMethod: 'upi', paidAt: 'x' };
    expect(paymentPatch(input(1200, 500), paid, T)).toEqual({ customerName: 'Ravi', estimatedCost: 1200, amountPaid: 500, paidAt: null, paymentMethod: null });
    expect(paymentPatch(input(1200, 1200), paid, T)).toEqual({ customerName: 'Ravi', estimatedCost: 1200 });
  });
});

describe('money shown exactly', () => {
  it('shows paise only when there are some, never rounding', () => {
    expect(formatINR(1200)).toBe('₹1,200');
    expect(formatINR(125499.5)).toBe('₹1,25,499.50');
    expect(formatINR(99.99)).toBe('₹99.99');
  });
});


describe('Ready-order price validation', () => {
  it('calculates the remaining balance without changing the amount already paid', async () => {
    const { checkReadyPrice } = await import('./readyOrder');
    expect(checkReadyPrice('1500', 300)).toEqual({ ok: true, price: 1500, balance: 1200, error: null });
    expect(checkReadyPrice('300', 300)).toEqual({ ok: true, price: 300, balance: 0, error: null });
  });
  it('rejects blank, invalid, excessive and below-paid prices', async () => {
    const { checkReadyPrice } = await import('./readyOrder');
    expect(checkReadyPrice('', 0).ok).toBe(false);
    expect(checkReadyPrice('abc', 0).ok).toBe(false);
    expect(checkReadyPrice('10000001', 0).ok).toBe(false);
    expect(checkReadyPrice('200', 300).ok).toBe(false);
    expect(checkReadyPrice('10.123', 0).ok).toBe(false);
  });
});

describe('status links', () => {
  const shop = { id: 'u1', ownerUid: 'u1', ownerEmail: null, shopName: 'Sharma  Electronics', shopPhone: '+919876543210', shopType: 'Electronics', city: null, selectedPlan: null, upiId: 'sharma@okaxis', suspended: false, subscriptionPlan: 'trial', subscriptionStatus: 'active', subscriptionStartedAt: null, subscriptionEndsAt: null, createdAt: null, updatedAt: null } as const;
  const e = {
    id: 'K7Q2M9XA', entryId: 'K7Q2M9XA', customerName: 'Ravi  Kumar', customerPhone: '+919812345678', itemName: 'Mobile phone', brandModel: 'Samsung A52',
    issueDescription: 'secret problem', accessories: null, estimatedCost: 1200, amountPaid: 300, expectedCompletionDate: '2026-11-08', internalNotes: 'private note',
    status: 'in_progress', paymentMethod: null, paidAt: null, createdAt: null, updatedAt: null, createdBy: 'u1', updatedBy: 'u1', lastActivityId: 'a',
  } as Entry;

  it('makes long random tokens that match the rules', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const t = newTrackToken();
      expect(t).toMatch(TOKEN_RE);
      seen.add(t);
    }
    expect(seen.size).toBe(200);
  });

  it('copies only what the status page shows: never the phone, problem or notes', () => {
    const f = trackFieldsFor(e, { ...shop });
    expect(f).toEqual({ owner: 'u1', entry: 'K7Q2M9XA', shop: 'Sharma Electronics', phone: '+919876543210', name: 'Ravi', item: 'mobile phone (Samsung A52)', status: 'in_progress', readyBy: '2026-11-08', price: 1200, paid: 300, upi: 'sharma@okaxis' });
    expect(JSON.stringify(f)).not.toMatch(/9812345678|secret|private/);
  });

  it('no price means nothing paid on the page, and paid never exceeds the price', () => {
    expect(trackFieldsFor({ ...e, estimatedCost: null, amountPaid: 0 }, { ...shop })).toMatchObject({ price: null, paid: 0 });
    expect(trackFieldsFor({ ...e, amountPaid: 5000 }, { ...shop })).toMatchObject({ price: 1200, paid: 1200 });
  });

  it('notices when the entry changed', () => {
    const a = trackFieldsFor(e, { ...shop });
    expect(sameTrack(a, { ...a })).toBe(true);
    expect(sameTrack(a, { ...a, status: 'ready' })).toBe(false);
  });

  it('builds and reads the link', () => {
    const url = trackUrl('https://rupya.onrender.com/', 'Ab3dEf6hJk9mNp2qRs5tUv8w');
    expect(url).toBe('https://rupya.onrender.com/s/?t=Ab3dEf6hJk9mNp2qRs5tUv8w');
    expect(parseTrackToken(new URL(url).search)).toBe('Ab3dEf6hJk9mNp2qRs5tUv8w');
    expect(parseTrackToken('?t=short')).toBeNull();
    expect(parseTrackToken('?t=Ab3dEf6hJk9mNp2qRs5tUv8w/../x')).toBeNull();
  });

  it('the “received” update carries the link; other updates don’t', () => {
    const base: MessageContext = { status: 'in_progress', customerName: 'Ravi Kumar', itemName: 'Mobile phone', shopName: 'Sharma Electronics', statusUrl: 'https://x/s/?t=abc' };
    expect(composeMessage(base)).toContain('Check the status any time:\nhttps://x/s/?t=abc');
    expect(composeMessage({ ...base, statusUrl: null })).not.toContain('Check the status');
  });
});

describe('compactINR', () => {
  it.each([
    [0, '₹0'],
    [950, '₹950'],
    [9999, '₹9,999'],
    [12500, '₹12.5K'],
    [170000, '₹1.7L'],
    [2500000, '₹25L'],
    [123456789, '₹12.3Cr'],
  ])('%d → %s', (n, s) => expect(compactINR(n)).toBe(s));
});
