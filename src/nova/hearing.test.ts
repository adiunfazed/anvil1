import { describe, expect, it } from 'vitest';
import { endpointDelay, fitScore, fixHeard, interrupts, isEcho, isFillerOnly, pickAlternative, speakable } from './hearing';

const vocab = { names: ['Ravi Kumar', 'Priya Sharma', 'Neha Gupta', 'Karan Mehta'] };

describe('choosing what was heard', () => {
  it('prefers the guess that fits shop talk over a slightly more confident one', () => {
    const alts = [
      { transcript: 'rabbi ka Sam song phone ready', confidence: 0.82 },
      { transcript: 'Ravi ka Samsung phone ready', confidence: 0.78 },
    ];
    expect(pickAlternative(alts, vocab)).toBe('Ravi ka Samsung phone ready');
  });
  it('keeps the engine’s choice when guesses fit equally', () => {
    expect(pickAlternative([{ transcript: 'show ready items', confidence: 0.9 }, { transcript: 'show ready item', confidence: 0.5 }], vocab)).toBe('show ready items');
  });
  it('trusts the engine’s order when it reports no confidence', () => {
    expect(pickAlternative([{ transcript: 'mark paid', confidence: 0 }, { transcript: 'mark pad', confidence: 0 }], vocab)).toBe('mark paid');
  });
  it('scores names, brands and numbers as shop words', () => {
    expect(fitScore('Neha Samsung 1200', vocab)).toBe(1);
    expect(fitScore('the weather is nice', vocab)).toBe(0);
  });
});

describe('putting misheard words right', () => {
  it.each([
    ['send Ravi a what’s up message', 'send Ravi a WhatsApp message'],
    ['send ravi a whats up', 'send ravi a WhatsApp'],
    ['Neha paid by you pay', 'Neha paid by UPI'],
    ['300 advanced', '300 advance'],
    ['mark it reddy', 'mark it ready'],
    ['noah who owes me', 'Nova, who owes me'],
    ['Ravie ka phone ready', 'Ravi ka phone ready'],
    ['Pria ka watch', 'Priya ka watch'],
    ['Karen Mehta ko bhejo', 'Karan Mehta ko bhejo'],
  ])('%s → %s', (heard, fixed) => expect(fixHeard(heard, vocab)).toBe(fixed));

  it('never turns common words into names', () => {
    expect(fixHeard('phone ready have done', { names: ['Rohan', 'Dona'] })).toBe('phone ready have done');
    expect(fixHeard('screen kharab hai', { names: ['Sreen'] })).toBe('screen kharab hai');
  });
  it('leaves Reddy alone when a customer is called Reddy', () => {
    expect(fixHeard('mark it reddy', { names: ['Suresh Reddy'] })).toBe('mark it reddy');
  });
  it('leaves Hindi script alone', () => {
    expect(fixHeard('रवि का फोन', vocab)).toBe('रवि का फोन');
  });
});

describe('knowing when they’ve finished', () => {
  it('waits longer when the sentence is left open', () => {
    const done = endpointDelay('Ravi ka phone ready kar do');
    expect(endpointDelay('Ravi ka Samsung phone aur')).toBeGreaterThan(done);
    expect(endpointDelay('number 98765')).toBeGreaterThan(done);
    expect(endpointDelay('umm')).toBeGreaterThan(done);
    expect(endpointDelay('screen tooti hai, price')).toBeGreaterThan(done);
  });
  it('a full phone number doesn’t need extra time', () => {
    expect(endpointDelay('his number is 9876543210')).toBe(1350);
  });
  it('knows filler', () => {
    expect(isFillerOnly('umm matlab')).toBe(true);
    expect(isFillerOnly('umm Ravi')).toBe(false);
  });
});

describe('Nova’s own voice', () => {
  const spoken = 'Done. Ravi’s mobile phone is Ready. Send him an update?';
  it('ignores Nova coming back through the microphone', () => {
    expect(isEcho('ravi mobile phone is ready', spoken)).toBe(true);
    expect(interrupts('send him an update', spoken)).toBe(false);
  });
  it('the person’s own words interrupt', () => {
    expect(interrupts('no wait stop', spoken)).toBe(true);
    expect(interrupts('ruko ruko', spoken)).toBe(true);
    expect(interrupts('haan', spoken)).toBe(false);
  });
});

describe('saying it naturally', () => {
  it('reads money and skips entry numbers', () => {
    expect(speakable('Done. ₹1,200 due on #K7Q2M9XA.', 'en')).toBe('Done. 1,200 rupees due.');
    expect(speakable('Dark mode is on.', 'en')).toBe('Dark mode is on.');
    expect(speakable('₹800 बाकी हैं', 'hi')).toBe('800 रुपये बाकी हैं');
    expect(speakable('Your customers:\n1. Ravi — 5 visits\n2. Neha — 3 visits', 'en')).toBe('Your customers: Ravi — 5 visits. Neha — 3 visits');
  });
});
