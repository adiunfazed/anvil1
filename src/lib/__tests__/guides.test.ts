import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CATALOGUE, CATALOGUE_BY_ID } from '../catalogue';
import { GUIDE_CLIPS, guideIds } from '../guides';

describe('exercise guidance', () => {
  it('every exercise has a step-by-step how-to', () => {
    const missing = CATALOGUE.filter((e) => !e.how || e.how.length < 40).map((e) => e.id);
    expect(missing).toEqual([]);
  });
  it('every 3D demo points at a real exercise and a real clip', () => {
    expect(guideIds().filter((id) => !CATALOGUE_BY_ID.has(id))).toEqual([]);
    expect(GUIDE_CLIPS.filter((c) => !existsSync(`public/guides/${c}.mp4`))).toEqual([]);
  });
});
