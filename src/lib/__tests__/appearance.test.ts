import { describe, expect, it } from 'vitest';
import { BASIC, DEFAULT_APPEARANCE, PREMIUM, STYLES, normaliseAppearance, resolve, THEMES, TOGGLES, toggleFor } from '../appearance';
import { analyseExercise, guessFromName } from '../../screens/ExerciseForm';

const KEYS = ['--ground', '--surface', '--surface-sunk', '--ink', '--ink-muted', '--rule', '--accent', '--heat', '--on-heat', '--food', '--danger'];
// relative luminance contrast (WCAG)
const lum = (s: string) => {
  const [r, g, b] = s.split(' ').map((x) => {
    const c = Number(x) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('appearance', () => {
  it('has the 3 modes, 6 themes and 3 styles', () => {
    expect(BASIC).toHaveLength(3);
    expect(PREMIUM).toEqual(['arctic', 'sandstone', 'crimson', 'cyber', 'emerald', 'blossom']);
    expect(STYLES.map((s) => s.id).sort()).toEqual(['bold', 'classy', 'minimal']);
  });
  it('every theme and style resolves to every token, on light and dark phones', () => {
    for (const theme of [...BASIC, ...PREMIUM])
      for (const s of STYLES)
        for (const sys of [true, false]) {
          const r = resolve({ ...DEFAULT_APPEARANCE, theme, style: s.id }, sys);
          for (const k of KEYS) expect(r.vars[k], `${theme} ${k}`).toBeTruthy();
          expect(r.attrs['data-style']).toBe(s.id);
        }
  });
  it('text and buttons stay readable on every theme', () => {
    for (const t of THEMES) {
      const v = resolve({ ...DEFAULT_APPEARANCE, theme: t.id }, true).vars;
      expect(contrast(v['--ink'], v['--surface']), `${t.id} ink`).toBeGreaterThan(10);
      expect(contrast(v['--ink-muted'], v['--surface']), `${t.id} muted`).toBeGreaterThan(4);
      expect(contrast(v['--on-heat'], v['--heat']), `${t.id} button`).toBeGreaterThan(2.85);
    }
  });
  it('keeps ANVIL orange exact on the default look', () => {
    expect(resolve(DEFAULT_APPEARANCE, true).vars['--heat']).toBe('255 99 36');
  });
  it('system follows the phone', () => {
    expect(resolve({ ...DEFAULT_APPEARANCE, theme: 'system' }, true).base).toBe('dark');
    expect(resolve({ ...DEFAULT_APPEARANCE, theme: 'system' }, false).base).toBe('light');
  });
  it('bad saved data falls back to safe defaults', () => {
    expect(normaliseAppearance({ theme: 'neon', style: 'wild' })).toEqual(DEFAULT_APPEARANCE);
    expect(normaliseAppearance(null, 'light').theme).toBe('light');
    // retired themes and styles land on their nearest survivor
    expect(normaliseAppearance({ theme: 'aurora', style: 'glass' })).toMatchObject({ theme: 'cyber', style: 'classy' });
    expect(normaliseAppearance({ theme: 'obsidian' }).theme).toBe('dark');
  });
});

describe('switch templates', () => {
  it('match theme picks the switch that fits each theme', () => {
    const f = (theme: any) => toggleFor({ theme, toggle: 'auto' }, true);
    expect(f('dark')).toBe('lava');
    expect(f('crimson')).toBe('blood');
    expect(f('arctic')).toBe('water');
    expect(f('cyber')).toBe('water');
    expect(f('blossom')).toBe('bloom');
    expect(f('sandstone')).toBe('dumbbell');
    expect(toggleFor({ theme: 'system', toggle: 'auto' }, false)).toBe('lava');
  });
  it('a chosen template wins over the theme, and lands on the page', () => {
    expect(toggleFor({ theme: 'crimson', toggle: 'water' }, true)).toBe('water');
    expect(resolve({ ...DEFAULT_APPEARANCE, theme: 'blossom' }, true).attrs['data-toggle']).toBe('bloom');
  });
  it('every theme has a match, and bad data falls back to Match theme', () => {
    for (const t of [...BASIC, ...PREMIUM]) expect(TOGGLES.map((x) => x.id)).toContain(toggleFor({ theme: t, toggle: 'auto' }, true));
    expect(normaliseAppearance({ theme: 'dark', toggle: 'neon' }).toggle).toBe('auto');
    expect(normaliseAppearance({ theme: 'dark', toggle: 'blood' }).toggle).toBe('blood');
  });
});

describe('custom exercise detection', () => {
  it('reads the muscles and gear from the name', () => {
    expect(analyseExercise('Diamond push-ups')).toMatchObject({ equipment: 'bodyweight' });
    expect(analyseExercise('Diamond push-ups').muscles).toContain('Triceps');
    expect(analyseExercise('Dumbbell hammer curl variation')).toMatchObject({ equipment: 'dumbbell', section: 'Biceps' });
    expect(analyseExercise('Cable crunch kneeling')).toMatchObject({ equipment: 'cable', section: 'Core' });
    expect(analyseExercise('Archer pull ups').section).toBe('Lats');
  });
  it('holds count by time', () => {
    expect(guessFromName('Wall sit hold').mode).toBe('time');
    expect(analyseExercise('Copenhagen plank').timeHint).toBe(true);
    expect(guessFromName('Diamond push-ups').mode).toBe('reps');
  });
});

import { findByName, nameKey, CATALOGUE } from '../catalogue';
import { usualTrainingTime } from '../remindPlan';
import { parseExerciseInfo } from '../../screens/ExerciseForm';

describe('duplicate names', () => {
  it('reads singular, plural and hyphens the same', () => {
    expect(nameKey('Diamond Push-ups')).toBe(nameKey('diamond push up'));
    expect(findByName(CATALOGUE, 'Diamond push-ups')?.name).toBe('Diamond Push-Up');
    expect(findByName(CATALOGUE, 'side planks')?.name).toBe('Side Plank');
    expect(findByName(CATALOGUE, 'Zercher hold march')).toBeNull();
  });
});

describe('usual training time', () => {
  const at = (h: number, m: number, daysAgo: number) => new Date(2026, 11, 27 - daysAgo, h, m).getTime();
  const now = new Date(2026, 11, 27, 22, 0).getTime();
  it('takes the middle start time and reminds a little before', () => {
    const r = usualTrainingTime([at(19, 0, 1), at(19, 20, 3), at(18, 50, 5), at(23, 0, 6), at(19, 10, 8)], now);
    expect(r).toEqual({ usual: '19:10', remind: '19:00' });
  });
  it('needs four recent sessions', () => {
    expect(usualTrainingTime([at(19, 0, 1), at(19, 0, 2), at(19, 0, 3)], now)).toBeNull();
    expect(usualTrainingTime([at(7, 0, 70), at(7, 0, 71), at(7, 0, 72), at(7, 0, 73)], now)).toBeNull();
  });
});

describe('Spotr exercise answers', () => {
  it('accepts a clean answer', () => {
    expect(parseExerciseInfo('{"muscles":["glutes","hamstrings"],"section":"Glutes","equipment":"barbell","timed":false}')).toEqual({ muscles: ['Glutes', 'Hamstrings'], section: 'Glutes', equipment: 'barbell', timed: false });
  });
  it('finds the JSON inside extra words', () => {
    expect(parseExerciseInfo('Sure! {"muscles":["core"],"section":"Core","equipment":"bodyweight","timed":true} Hope that helps')?.timed).toBe(true);
  });
  it('rejects anything the app does not know', () => {
    expect(parseExerciseInfo('{"muscles":["x"],"section":"Wings","equipment":"barbell"}')).toBeNull();
    expect(parseExerciseInfo('{"muscles":["<b>hi</b>"],"section":"Core","equipment":"rocket"}')).toBeNull();
    expect(parseExerciseInfo('no json here')).toBeNull();
    expect(parseExerciseInfo('{"muscles":["<script>"],"section":"Core","equipment":"cable"}')?.muscles).toEqual(['Core']);
  });
});
