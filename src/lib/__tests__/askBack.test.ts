import { describe, expect, it } from 'vitest';
import { asksBack, CHATTY_MAX, reopenAfter } from '../askBack';
import { joinResults } from '../../ui/Voice';

describe('asksBack: does the reply end with a question to you?', () => {
  it('yes when the last sentence is a question', () => {
    expect(asksBack('Nice work today. How did the last set of squats feel?')).toBe(true);
    expect(asksBack('What did you have for lunch? 🍛')).toBe(true);
    expect(asksBack('Two options:\n1. Rest\n2. Light cardio\nWhich sounds better?')).toBe(true);
    expect(asksBack('Want me to swap it for leg press?”')).toBe(true);
  });
  it('no for a straight answer', () => {
    expect(asksBack('Aim for 140 g of protein today. You have 62 g left.')).toBe(false);
    expect(asksBack('Why does it matter? Because recovery is when you grow. Sleep 8 hours.')).toBe(false);
    expect(asksBack('Done!')).toBe(false);
    expect(asksBack('')).toBe(false);
    expect(asksBack('?')).toBe(false);
  });
});

describe('reopenAfter: when the mic opens again by itself', () => {
  it('short chatty question: after time to read it, longer for longer replies', () => {
    const a = reopenAfter('What did you have for lunch?')!;
    const b = reopenAfter('Nice, that’s a solid day. Roughly how much protein was in lunch, and did you have a snack after?')!;
    expect(a).toBeGreaterThanOrEqual(2500);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThanOrEqual(8000);
  });
  it('never after a straight answer, a long reply, a plan or a list', () => {
    expect(reopenAfter('Aim for 140 g of protein today.')).toBe(null);
    expect(reopenAfter('x'.repeat(CHATTY_MAX) + ' ok?')).toBe(null);
    expect(reopenAfter('Here’s your week:\n1. Push\n2. Pull\n3. Legs\nWant me to save it?')).toBe(null);
    expect(reopenAfter('Monday is push.\n\nTuesday is pull. Sound good?')).toBe(null);
    expect(reopenAfter('Options:\n- Paneer\n- Eggs\nWhich one?')).toBe(null);
  });
});

describe('joinResults: one session of speech as text', () => {
  it('joins separate phrases and undoes repeated growing phrases', () => {
    expect(joinResults(['how much ', ' protein today'])).toBe('how much protein today');
    expect(joinResults(['I want', 'I want a plan', 'I want a plan for legs'])).toBe('I want a plan for legs');
    expect(joinResults(['give me', '', 'a plan'])).toBe('give me a plan');
    expect(joinResults([])).toBe('');
  });
});
