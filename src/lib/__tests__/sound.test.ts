import { describe, expect, it, vi } from 'vitest';
vi.mock('../../store/store', () => ({ getState: () => ({ settings: { sound: true, restAlertsOnly: false, haptics: false } }) }));
import { buildPack, type Sfx } from '../../ui/sound';

const fake = {
  sampleRate: 44100,
  createBuffer: (_c: number, len: number) => {
    const d = new Float32Array(len);
    return { length: len, getChannelData: () => d };
  },
} as unknown as AudioContext;

describe('sound pack', () => {
  const pack = buildPack(fake);
  const all: Sfx[] = ['tick', 'select', 'log', 'exerciseDone', 'stepUp', 'stepDown', 'undo', 'add', 'remove', 'next', 'restStart', 'pip1', 'pip2', 'pip3', 'chime', 'levelUp', 'fanfare', 'triad', 'weekGoal', 'thud', 'swell', 'toggleOn', 'toggleOff', 'rankUp'];
  it('renders every sound, audible and never clipping', () => {
    for (const k of all) {
      const b = pack.get(k);
      expect(b, k).toBeTruthy();
      const d = b!.getChannelData(0);
      let peak = 0;
      for (const v of d) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak, k + ' peak').toBeGreaterThan(0.05);
      expect(peak, k + ' peak').toBeLessThan(1);
    }
  });
  it('every sound is different', () => {
    const sig = all.map((k) => {
      const d = pack.get(k)!.getChannelData(0);
      let e = 0;
      for (const v of d) e += v * v;
      return `${d.length}:${e.toFixed(4)}`;
    });
    expect(new Set(sig).size).toBe(all.length);
  });
});
