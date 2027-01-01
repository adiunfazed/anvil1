import { describe, expect, it } from 'vitest';
import { scoreVoice, sentencesOf, speechText } from './voice';

describe('Nova speech output', () => {
  it('does not read punctuation labels aloud', () => {
    expect(speechText('Are you ready? Question mark')).toBe('Are you ready?');
    expect(speechText('क्या यह ठीक है? प्रश्न चिह्न')).toBe('क्या यह ठीक है?');
    expect(speechText('The repair is ready. Prashna chinh')).toBe('The repair is ready.');
  });

  it('keeps question punctuation attached to the spoken sentence', () => {
    expect(sentencesOf([{ text: 'Is the phone ready?', lang: 'en' }])).toEqual([
      { text: 'Is the phone ready?', lang: 'en', start: 0 },
    ]);
  });

  it('prefers an Indian English voice over an unrelated language', () => {
    const en = { name: 'Natural English', lang: 'en-IN', localService: true } as SpeechSynthesisVoice;
    const hi = { name: 'Hindi', lang: 'hi-IN', localService: true } as SpeechSynthesisVoice;
    expect(scoreVoice(en, 'en')).toBeGreaterThan(scoreVoice(hi, 'en'));
  });
});
