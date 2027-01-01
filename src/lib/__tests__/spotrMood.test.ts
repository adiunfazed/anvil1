import { describe, expect, it } from 'vitest';
import def from '../../ui/freddy.json';
import { answerMood, heardMood, ShakeMeter, tipMood } from '../spotrMood';

const known = new Set([...Object.keys(def.animations), 'roam', 'furious', 'uneasy']);

describe('Spotr moods', () => {
  it('rudeness makes Spotr furious, then sad after its answer', () => {
    expect(heardMood('you are so stupid')).toBe('furious');
    expect(answerMood('shut up', 'Okay. I’m here when you need me.')).toBe('sad');
  });
  it('reads what you write', () => {
    expect(heardMood('haha that is funny')).toBe('laughing');
    expect(heardMood('thanks a lot')).toBe('happy');
    expect(heardMood('I hit a PR on bench today!')).toBe('excited');
    expect(heardMood('my shoulder hurts when I press')).toBe('scared');
    expect(heardMood('so tired today')).toBe('drowsy');
    expect(heardMood('what should I eat for dinner?')).toBeNull();
    expect(heardMood('this is a tyre')).toBeNull(); // whole words only
  });
  it('reacts to its own answer', () => {
    expect(answerMood('hi', 'Great job, that’s a new PR.')).toBe('celebrate');
    expect(answerMood('knee', 'If the pain is sharp, stop and see a physio.')).toBe('scared');
    expect(answerMood('ok', 'Take a rest day tomorrow.')).toBe('drowsy');
    expect(answerMood('plan', 'What time do you train?')).toBe('curious');
    expect(answerMood('plan', 'Have 30 g of protein at lunch.')).toBe('happy');
  });
  it('tips get a matching face', () => {
    expect(tipMood('prs:2:123')).toBe('excited');
    expect(tipMood('sleep:short:2026-10-28')).toBe('drowsy');
    expect(tipMood('missed:t1:1')).toBe('suspicious');
    expect(tipMood('food:protein:x')).toBe('curious');
  });
  it('every mood used exists', () => {
    const all = [heardMood('stupid'), heardMood('lol'), heardMood('thanks'), heardMood('new pr'), heardMood('pain'), heardMood('sad'), heardMood('tired'), ...['congrats', 'pain', 'sleep', 'x?', 'x'].map((r) => answerMood('a', r)), ...['prs:', 'session:', 'sleep:', 'missed:', 'today:', 'food:'].map(tipMood)];
    for (const m of all) expect(known.has(m!), String(m)).toBe(true);
  });
});

describe('shaking', () => {
  it('a vigorous shake counts, a normal drag does not', () => {
    const drag = new ShakeMeter();
    let shaking = false;
    for (let t = 0; t < 1000; t += 16) shaking ||= drag.feed(100 + t * 0.4, 300, t);
    expect(shaking).toBe(false);
    const shake = new ShakeMeter();
    shaking = false;
    for (let t = 0; t < 900; t += 16) shaking ||= shake.feed(200 + (Math.floor(t / 120) % 2 ? 1 : -1) * ((t % 120) * 1.5), 300, t);
    expect(shaking).toBe(true);
  });
  it('slow back-and-forth is not shaking', () => {
    const m = new ShakeMeter();
    let shaking = false;
    for (let t = 0; t < 4000; t += 16) shaking ||= m.feed(200 + Math.sin(t / 400) * 60, 300, t);
    expect(shaking).toBe(false);
  });
});

import { ideaFor } from '../spotrMood';
describe('conversation ideas', () => {
  it('fit the day', () => {
    const d = (h: number) => new Date(2026, 9, 28, h, 0);
    const all = (h: number, day: Parameters<typeof ideaFor>[1]) => Array.from({ length: 10 }, (_, k) => ideaFor(new Date(d(h).getTime() + k * 864e5), day).ask);
    expect(all(9, { train: 'Push Day', done: false, rest: false }).some((a) => a.includes('warm up for Push Day'))).toBe(true);
    expect(all(21, { train: 'Push Day', done: false, rest: false }).some((a) => a.includes('warm up'))).toBe(false); // too late to suggest a warm-up
    expect(all(14, { train: null, done: false, rest: true }).some((a) => a.includes('mobility'))).toBe(true);
    expect(all(14, { train: null, done: false, rest: false }).some((a) => a.includes('breakfast'))).toBe(false);
  });
});

import { wantsTour } from '../spotrMood';
describe('asking for a tour', () => {
  it('recognises it', () => {
    for (const t of ['Show me around', 'how does this app work?', 'Give me an app overview', 'what can you do', 'walk me through the features of the app', 'take a tour']) expect(wantsTour(t), t).toBe(true);
    for (const t of ['how does my bench look', 'what should I eat', 'how do I work my calves']) expect(wantsTour(t), t).toBe(false);
  });
});
