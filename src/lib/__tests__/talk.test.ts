import { describe, expect, it } from 'vitest';
import { afterEcho, bestHeard, fixHeard, interrupts, isEcho, SPEAK_MAX, speakable, stopWord, TURN_MAX, TURN_MIN, turnWait, yesNo } from '../talk';

describe('turnWait: waits while you think', () => {
  it('waits longest after a hanging word, filler or Hinglish joiner', () => {
    for (const t of ['I did squats and', 'so um', 'mera plan matlab', 'what about']) expect(turnWait(t)).toBe(TURN_MAX);
  });
  it('ends sooner after a complete question', () => {
    expect(turnWait('How much protein should I eat?')).toBe(TURN_MIN);
    expect(turnWait('How much protein should I eat?')).toBeLessThan(turnWait('How much protein'));
  });
  it('gives a lone word time for the rest', () => {
    expect(turnWait('bench')).toBeGreaterThan(turnWait('give me a leg day for tomorrow please coach'));
  });
  it('always stays in range', () => {
    for (const t of ['', 'a', 'ok', 'x '.repeat(50)]) {
      expect(turnWait(t)).toBeGreaterThanOrEqual(TURN_MIN);
      expect(turnWait(t)).toBeLessThanOrEqual(TURN_MAX);
    }
  });
});

describe('fixHeard: the usual gym mishearings', () => {
  it('puts lifts and units right', () => {
    expect(fixHeard('how do I dead lift')).toBe('how do I deadlift');
    expect(fixHeard('my dead lifts feel heavy')).toBe('my deadlifts feel heavy');
    expect(fixHeard('bench breast form')).toBe('bench press form');
    expect(fixHeard('3 sets of 10 raps')).toBe('3 sets of 10 reps');
    expect(fixHeard('squad depth tips')).toBe('squat depth tips');
    expect(fixHeard('lat pool down')).toBe('lat pulldown');
    expect(fixHeard('how much way protein')).toBe('how much whey protein');
    expect(fixHeard('I lifted 80 kilos')).toBe('I lifted 80 kg');
  });
  it('leaves ordinary words alone', () => {
    expect(fixHeard('my squad at work is great')).toBe('my squad at work is great');
    expect(fixHeard('I am creating a plan')).toBe('I am creating a plan');
    expect(fixHeard('my gym spotter helped')).toBe('my gym spotter helped');
  });
});

describe('bestHeard: the guess that makes sense in a gym', () => {
  it('keeps the first guess normally', () => {
    expect(bestHeard(['how much protein', 'how much pro team'], [0.9, 0.5])).toBe('how much protein');
  });
  it('prefers a close guess that is clearly about training', () => {
    expect(bestHeard(['how do I do a hip trust', 'how do I do a hip thrust'], [0.62, 0.58])).toBe('how do I do a hip thrust');
    expect(bestHeard(['give me a leg press', 'give me a lake press'], [0.6, 0.55])).toBe('give me a leg press');
  });
  it('does not swap away from a much more confident guess', () => {
    expect(bestHeard(['what about the weekend', 'what about the week end deadlift'], [0.95, 0.3])).toBe('what about the weekend');
  });
  it('handles nothing', () => {
    expect(bestHeard([], [])).toBe('');
    expect(bestHeard(['  '], [])).toBe('');
  });
});

describe('talking over Spotr', () => {
  const said = 'Keep your chest up and push through your heels on every rep';
  it('ignores Spotr’s own voice through the speaker', () => {
    expect(isEcho('push through your heels', said)).toBe(true);
    expect(interrupts('chest up and push', said)).toBe(false);
  });
  it('cuts in when you say something new', () => {
    expect(interrupts('what about my knees hurting', said)).toBe(true);
  });
  it('stops at once for stop words, in English and Hindi', () => {
    for (const t of ['stop', 'wait', 'hold on', 'ruko', 'bas karo']) {
      expect(stopWord(t)).toBe(true);
      expect(interrupts(t, said)).toBe(true);
    }
    expect(stopWord('bus stop near the gym')).toBe(true); // rare, and stopping is the safe side
    expect(stopWord('best squat')).toBe(false);
  });
});

describe('speakable: a reply said out loud', () => {
  it('drops bullets, numbering, markdown, emoji and links', () => {
    const s = speakable('**Great** 💪\n- 3x10 squats\n2. Rest 90 s\nSee https://x.y/z');
    expect(s.text).toBe('Great. 3 by 10 squats. Rest 90 s. See');
    expect(s.more).toBe(false);
  });
  it('says kg as kilos', () => {
    expect(speakable('Try 60 kg today.').text).toBe('Try 60 kilos today.');
  });
  it('keeps a long reply to whole sentences and says there is more', () => {
    const long = 'This is one clear sentence about training. '.repeat(20);
    const s = speakable(long);
    expect(s.more).toBe(true);
    expect(s.text.length).toBeLessThanOrEqual(SPEAK_MAX);
    expect(s.text.endsWith('.')).toBe(true);
  });
});

describe('yesNo: answering Spotr out loud', () => {
  it('understands yes and no, English and Hindi', () => {
    for (const t of ['yes', 'yeah do it', 'haan', 'theek hai', 'okay']) expect(yesNo(t)).toBe(true);
    for (const t of ['no', 'nope', 'nahi', 'keep it', 'um no']) expect(yesNo(t)).toBe(false);
  });
  it('leaves anything else to the coach', () => {
    expect(yesNo('how many sets should I do for chest')).toBe(null);
    expect(yesNo('tell me more')).toBe(null);
  });
});

describe('afterEcho: your words after cutting in', () => {
  const said = 'Keep your chest up and push through your heels';
  it('drops Spotr’s own words heard first', () => {
    expect(afterEcho('push through your heels what about my knees', said)).toBe('what about my knees');
    expect(afterEcho('what about my knees', said)).toBe('what about my knees');
    expect(afterEcho('your heels', said)).toBe('');
  });
});
