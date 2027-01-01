import { describe, expect, it } from 'vitest';
import { firstName } from '../../ui/cardKit';

describe('share images show the first name only', () => {
  it('first word, capitalised; never an email', () => {
    expect(firstName('aditya kumar sharma')).toBe('Aditya');
    expect(firstName('  Riya  ')).toBe('Riya');
    expect(firstName('aditya.sharma@gmail.com')).toBe('');
    expect(firstName('')).toBe('');
    expect(firstName(undefined)).toBe('');
  });
});
