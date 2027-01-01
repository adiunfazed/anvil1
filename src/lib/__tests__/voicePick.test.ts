import { describe, expect, it } from 'vitest';
import { genderOf, pickVoice, type VoiceInfo } from '../voicePick';
import { normaliseVoice, DEFAULT_VOICE } from '../../store/voicePrefs';

const android: VoiceInfo[] = [
  { name: 'en-in-x-ahp-local', lang: 'en-IN', local: true, quality: 400 },
  { name: 'en-in-x-end-local', lang: 'en-IN', local: true, quality: 400 },
  { name: 'en-in-x-end-network', lang: 'en-IN', local: false, quality: 500 },
  { name: 'en-us-x-iom-local', lang: 'en-US', local: true, quality: 400 },
  { name: 'en-us-x-tpf-local', lang: 'en-US', local: true, quality: 400 },
];

describe('genderOf: reading a voice name', () => {
  it('knows Google, Samsung-style, Apple and Microsoft names', () => {
    expect(genderOf('en-in-x-end-local')).toBe('male');
    expect(genderOf('en-in-x-ahp-network')).toBe('female');
    expect(genderOf('en-us-x-sfg#male_2-local')).toBe('male');
    expect(genderOf('en-us-x-sfg#female_1-local')).toBe('female');
    expect(genderOf('Google UK English Male')).toBe('male');
    expect(genderOf('Google UK English Female')).toBe('female');
    expect(genderOf('Microsoft Ravi - English (India)')).toBe('male');
    expect(genderOf('Microsoft Heera - English (India)')).toBe('female');
    expect(genderOf('Rishi')).toBe('male');
    expect(genderOf('Veena')).toBe('female');
  });
  it('says nothing when the name doesn’t tell', () => {
    expect(genderOf('en-in-x-ene-local')).toBe(null);
    expect(genderOf('Google हिन्दी')).toBe(null);
  });
});

describe('pickVoice', () => {
  it('picks an installed Indian English voice of the chosen kind', () => {
    expect(pickVoice(android, 'male')).toEqual({ name: 'en-in-x-end-local', pitch: 1, approximate: false });
    expect(pickVoice(android, 'female')).toEqual({ name: 'en-in-x-ahp-local', pitch: 1, approximate: false });
  });
  it('prefers installed over streamed, even at lower quality', () => {
    expect(pickVoice(android, 'male').name).toBe('en-in-x-end-local');
  });
  it('falls back to another accent of the right kind before faking it', () => {
    const noIndianMale = android.filter((v) => !v.name.startsWith('en-in-x-end'));
    expect(pickVoice(noIndianMale, 'male')).toEqual({ name: 'en-us-x-iom-local', pitch: 1, approximate: false });
  });
  it('with no voice of the kind installed, moves an installed voice’s pitch', () => {
    const onlyFemale: VoiceInfo[] = [{ name: 'en-in-x-ahp-local', lang: 'en-IN', local: true }];
    const p = pickVoice(onlyFemale, 'male');
    expect(p.name).toBe('en-in-x-ahp-local');
    expect(p.pitch).toBeLessThan(1);
    expect(p.approximate).toBe(true);
  });
  it('uses a streamed voice of the kind only when nothing is installed', () => {
    const streamed: VoiceInfo[] = [{ name: 'en-in-x-end-network', lang: 'en-IN', local: false }];
    expect(pickVoice(streamed, 'male')).toEqual({ name: 'en-in-x-end-network', pitch: 1, approximate: false });
  });
  it('an unknown-kind voice is preferred over the wrong kind when faking', () => {
    const list: VoiceInfo[] = [
      { name: 'en-in-x-ahp-local', lang: 'en-IN', local: true },
      { name: 'en-in-x-ene-local', lang: 'en-IN', local: true },
    ];
    expect(pickVoice(list, 'male').name).toBe('en-in-x-ene-local');
  });
  it('ignores other languages, and copes with no voices', () => {
    expect(pickVoice([{ name: 'hi-in-x-hid-local', lang: 'hi-IN', local: true }], 'male').name).toBe(null);
    expect(pickVoice([], 'female')).toMatchObject({ name: null, approximate: true });
  });
});

describe('voice settings', () => {
  it('keeps values in range and falls back on bad data', () => {
    expect(normaliseVoice(null)).toEqual(DEFAULT_VOICE);
    expect(normaliseVoice({ gender: 'female', pitch: 9, rate: 0 })).toMatchObject({ gender: 'female', pitch: 1.4, rate: 0.8 });
    expect(normaliseVoice({ speak: false, bargeIn: false })).toMatchObject({ speak: false, bargeIn: false });
  });
});
