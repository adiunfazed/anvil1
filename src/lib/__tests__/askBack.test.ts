import { describe, expect, it } from 'vitest';
import { asksBack } from '../askBack';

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
