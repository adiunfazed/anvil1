import { describe, expect, it } from 'vitest';
import def from '../../ui/freddy.json';

describe('Spotr face definition', () => {
  it('every animation step points at a defined expression', () => {
    for (const [name, a] of Object.entries(def.animations)) for (const s of a.steps) expect(def.expressions, `${name} → ${s.expression}`).toHaveProperty(s.expression);
  });
  it('the moods the app uses all exist', () => {
    for (const m of ['idle', 'sleeping', 'curious', 'happy', 'thinking', 'listening', 'confused', 'sad', 'celebrate', 'proud']) expect(def.animations).toHaveProperty(m);
  });
  it('the head is ANVIL orange', () => expect(def.colors.body).toBe('#FF6324'));
});
