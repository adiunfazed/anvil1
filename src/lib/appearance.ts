/**
 * Appearance: the one place theme colours are defined (index.css keeps only the base light and
 * dark values for the very first paint). A theme is a set of semantic tokens; a style is a visual
 * treatment layered on top of any theme. Both resolve to CSS variables and data attributes on one
 * element, so the live preview can carry its own look without touching the app.
 */

export type Base = 'light' | 'dark';
export type ThemeId = 'system' | 'light' | 'dark' | 'arctic' | 'sandstone' | 'crimson' | 'cyber' | 'emerald' | 'blossom';
/** How switches look. 'auto' follows the theme. */
export type ToggleId = 'auto' | 'classic' | 'lava' | 'blood' | 'water' | 'dumbbell' | 'bloom';
export type StyleId = 'classy' | 'bold' | 'minimal';

export interface Appearance {
  theme: ThemeId;
  style: StyleId;
  reduceMotion: boolean;
  toggle: ToggleId;
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'dark', style: 'classy', reduceMotion: false, toggle: 'auto' };

type RGB = [number, number, number];

/** Semantic tokens every theme defines. Each maps onto the CSS variable the components already use. */
export interface Tokens {
  background: RGB; // --ground
  surface: RGB; // --surface (cards)
  surfaceSecondary: RGB; // --surface-sunk (inputs, set rows, chips)
  foreground: RGB; // --ink
  mutedForeground: RGB; // --ink-muted
  dimForeground: RGB; // --ink-dim
  border: RGB; // --rule
  borderStrong: RGB; // --rule-strong
  accent: RGB; // --accent (selection, small controls)
  accentForeground: RGB; // --accent-ink (accent-coloured text)
  onAccent: RGB; // --on-accent
  primary: RGB; // --heat (the main action on a screen, progress)
  primaryForeground: RGB; // --on-heat
  primary2: RGB; // --heat-2 (second gradient stop)
  ambient1: RGB; // --amb-1 (glow, glass and gradient light)
  ambient2: RGB; // --amb-2
  segmentOn: RGB; // --seg-on (selected segment)
  success: RGB; // --food
  water: RGB; // --water
  sleep: RGB; // --sleep
  warning: RGB; // --pr-gold
  onWarning: RGB; // --on-gold
  info: RGB; // --info
  danger: RGB; // --danger
}

const DARK_SEMANTIC = { success: [48, 209, 88], water: [10, 132, 255], sleep: [125, 122, 255], warning: [255, 204, 64], onWarning: [26, 20, 4], info: [100, 170, 255], danger: [255, 69, 58] } as const;
const LIGHT_SEMANTIC = { success: [36, 138, 61], water: [0, 122, 255], sleep: [88, 86, 214], warning: [168, 116, 0], onWarning: [255, 255, 255], info: [0, 113, 227], danger: [215, 0, 21] } as const;

type Def = { id: ThemeId; name: string; tagline: string; base: Base; t: Omit<Tokens, keyof typeof DARK_SEMANTIC> & Partial<Pick<Tokens, keyof typeof DARK_SEMANTIC>> };

const D = (t: Def['t']) => t;

export const THEMES: Def[] = [
  {
    id: 'dark', name: 'Dark', tagline: 'ANVIL classic', base: 'dark',
    t: D({ background: [0, 0, 0], surface: [28, 28, 30], surfaceSecondary: [44, 44, 46], foreground: [255, 255, 255], mutedForeground: [161, 161, 166], dimForeground: [110, 110, 115], border: [56, 56, 58], borderStrong: [72, 72, 74], accent: [255, 255, 255], accentForeground: [255, 255, 255], onAccent: [0, 0, 0], primary: [255, 99, 36], primaryForeground: [255, 255, 255], primary2: [255, 150, 60], ambient1: [255, 99, 36], ambient2: [140, 150, 175], segmentOn: [99, 99, 102] }),
  },
  {
    id: 'light', name: 'Light', tagline: 'Clean and bright', base: 'light',
    t: D({ background: [242, 242, 247], surface: [255, 255, 255], surfaceSecondary: [233, 233, 238], foreground: [0, 0, 0], mutedForeground: [108, 108, 112], dimForeground: [142, 142, 147], border: [227, 227, 232], borderStrong: [199, 199, 204], accent: [0, 0, 0], accentForeground: [0, 0, 0], onAccent: [255, 255, 255], primary: [232, 76, 18], primaryForeground: [255, 255, 255], primary2: [255, 140, 50], ambient1: [255, 140, 80], ambient2: [176, 192, 222], segmentOn: [255, 255, 255] }),
  },
  {
    id: 'arctic', name: 'Arctic', tagline: 'Cool white, icy blue', base: 'light',
    t: D({ background: [238, 244, 250], surface: [255, 255, 255], surfaceSecondary: [226, 235, 244], foreground: [10, 22, 36], mutedForeground: [90, 106, 124], dimForeground: [132, 146, 162], border: [216, 227, 238], borderStrong: [190, 205, 220], accent: [0, 110, 200], accentForeground: [0, 96, 178], onAccent: [255, 255, 255], primary: [10, 128, 230], primaryForeground: [255, 255, 255], primary2: [86, 192, 255], ambient1: [120, 190, 255], ambient2: [196, 224, 255], segmentOn: [255, 255, 255] }),
  },
  {
    id: 'emerald', name: 'Emerald', tagline: 'Graphite, forest green', base: 'dark',
    t: D({ background: [6, 12, 10], surface: [18, 28, 24], surfaceSecondary: [28, 42, 36], foreground: [236, 250, 243], mutedForeground: [142, 168, 155], dimForeground: [98, 122, 110], border: [36, 56, 47], borderStrong: [50, 76, 64], accent: [92, 218, 156], accentForeground: [104, 224, 164], onAccent: [2, 20, 10], primary: [30, 186, 112], primaryForeground: [2, 26, 14], primary2: [110, 224, 168], ambient1: [30, 186, 112], ambient2: [18, 110, 84], segmentOn: [44, 70, 58] }),
  },
  {
    id: 'cyber', name: 'Cyber', tagline: 'Navy, sky blue', base: 'dark',
    t: D({ background: [4, 8, 20], surface: [12, 20, 40], surfaceSecondary: [20, 32, 58], foreground: [232, 246, 255], mutedForeground: [140, 166, 196], dimForeground: [92, 116, 146], border: [30, 46, 76], borderStrong: [44, 64, 100], accent: [40, 226, 255], accentForeground: [70, 230, 255], onAccent: [0, 16, 24], primary: [0, 204, 250], primaryForeground: [0, 18, 28], primary2: [40, 128, 255], ambient1: [0, 200, 255], ambient2: [40, 80, 255], segmentOn: [36, 56, 92] }),
  },
  {
    id: 'crimson', name: 'Crimson', tagline: 'Charcoal, deep red', base: 'dark',
    t: D({ background: [12, 10, 11], surface: [28, 24, 26], surfaceSecondary: [42, 36, 39], foreground: [250, 244, 245], mutedForeground: [168, 156, 160], dimForeground: [116, 106, 110], border: [56, 48, 51], borderStrong: [76, 66, 70], accent: [255, 102, 112], accentForeground: [255, 116, 124], onAccent: [30, 4, 8], primary: [214, 38, 58], primaryForeground: [255, 255, 255], primary2: [255, 96, 84], ambient1: [214, 38, 58], ambient2: [130, 22, 40], segmentOn: [72, 62, 66] }),
  },
  {
    id: 'sandstone', name: 'Sandstone', tagline: 'Warm cream, earth', base: 'light',
    t: D({ background: [245, 240, 231], surface: [255, 252, 246], surfaceSecondary: [235, 228, 215], foreground: [44, 34, 26], mutedForeground: [118, 104, 88], dimForeground: [154, 140, 122], border: [226, 217, 202], borderStrong: [206, 194, 176], accent: [136, 92, 52], accentForeground: [120, 80, 44], onAccent: [255, 252, 246], primary: [168, 104, 52], primaryForeground: [255, 252, 246], primary2: [206, 146, 86], ambient1: [228, 196, 152], ambient2: [208, 188, 166], segmentOn: [255, 252, 246] }),
  },
  {
    id: 'blossom', name: 'Blossom', tagline: 'Soft blush, rose pink', base: 'light',
    t: D({ background: [252, 242, 246], surface: [255, 252, 253], surfaceSecondary: [247, 231, 238], foreground: [46, 16, 32], mutedForeground: [124, 86, 106], dimForeground: [162, 126, 144], border: [240, 219, 229], borderStrong: [224, 194, 208], accent: [204, 38, 120], accentForeground: [184, 30, 106], onAccent: [255, 255, 255], primary: [214, 41, 118], primaryForeground: [255, 255, 255], primary2: [255, 128, 180], ambient1: [255, 150, 196], ambient2: [240, 200, 222], segmentOn: [255, 252, 253] }),
  },
];

export const STYLES: { id: StyleId; name: string; hint: string }[] = [
  { id: 'classy', name: 'Classy', hint: 'Soft depth, fine edges' },
  { id: 'bold', name: 'Bold', hint: 'Strong edges, solid buttons' },
  { id: 'minimal', name: 'Minimal', hint: 'Flat and quiet' },
];

export const BASIC: ThemeId[] = ['light', 'dark', 'system'];
export const PREMIUM: ThemeId[] = ['arctic', 'sandstone', 'crimson', 'cyber', 'emerald', 'blossom'];

export const TOGGLES: { id: ToggleId; name: string; hint: string }[] = [
  { id: 'auto', name: 'Match theme', hint: 'Changes with your theme' },
  { id: 'classic', name: 'Classic', hint: 'Clean and quiet' },
  { id: 'lava', name: 'Lava', hint: 'Molten, glowing' },
  { id: 'blood', name: 'Blood', hint: 'Deep red, it drips' },
  { id: 'water', name: 'Water', hint: 'Waves and bubbles' },
  { id: 'dumbbell', name: 'Dumbbell', hint: 'It rolls across' },
  { id: 'bloom', name: 'Bloom', hint: 'Petals drift up' },
];

/** The switch each theme wears when the choice is Match theme. */
const THEME_TOGGLE: Record<Exclude<ThemeId, 'system'>, Exclude<ToggleId, 'auto'>> = {
  dark: 'lava', light: 'lava', crimson: 'blood', arctic: 'water', cyber: 'water', emerald: 'dumbbell', sandstone: 'dumbbell', blossom: 'bloom',
};

export function toggleFor(a: Pick<Appearance, 'theme' | 'toggle'>, systemDark: boolean): Exclude<ToggleId, 'auto'> {
  if (a.toggle !== 'auto') return a.toggle;
  return THEME_TOGGLE[themeDef(a.theme, systemDark).id as Exclude<ThemeId, 'system'>] ?? 'classic';
}

export function themeDef(id: ThemeId, systemDark: boolean): Def {
  const real = id === 'system' ? (systemDark ? 'dark' : 'light') : id;
  return THEMES.find((t) => t.id === real) ?? THEMES[0];
}
export function themeName(id: ThemeId) {
  return id === 'system' ? 'System' : THEMES.find((t) => t.id === id)?.name ?? 'Dark';
}

const VAR: Record<keyof Tokens, string> = {
  background: '--ground', surface: '--surface', surfaceSecondary: '--surface-sunk', foreground: '--ink', mutedForeground: '--ink-muted', dimForeground: '--ink-dim',
  border: '--rule', borderStrong: '--rule-strong', accent: '--accent', accentForeground: '--accent-ink', onAccent: '--on-accent', primary: '--heat', primaryForeground: '--on-heat',
  primary2: '--heat-2', ambient1: '--amb-1', ambient2: '--amb-2', segmentOn: '--seg-on', success: '--food', water: '--water', sleep: '--sleep', warning: '--pr-gold', onWarning: '--on-gold', info: '--info', danger: '--danger',
};

export interface Resolved {
  base: Base;
  vars: Record<string, string>;
  attrs: Record<string, string>;
}

/** Everything an element needs to wear a look: CSS variables plus data attributes. */
export function resolve(a: Appearance, systemDark: boolean): Resolved {
  const def = themeDef(a.theme, systemDark);
  const sem = def.base === 'dark' ? DARK_SEMANTIC : LIGHT_SEMANTIC;
  const t = { ...sem, ...def.t } as Tokens;
  const vars: Record<string, string> = {};
  for (const k of Object.keys(VAR) as (keyof Tokens)[]) vars[VAR[k]] = t[k].join(' ');
  return {
    base: def.base,
    vars,
    attrs: { 'data-theme': def.base, 'data-palette': def.id, 'data-style': a.style, 'data-motion': a.reduceMotion ? 'reduce' : 'auto', 'data-toggle': toggleFor(a, systemDark) },
  };
}

/** Themes and styles that were tried and retired map to their nearest survivor. */
const RETIRED: Record<string, ThemeId> = { obsidian: 'dark', inferno: 'dark', titanium: 'dark', royal: 'dark', aurora: 'cyber' };

export function normaliseAppearance(raw: any, fallbackTheme: Base = 'dark'): Appearance {
  const r = raw && typeof raw === 'object' ? raw : {};
  const themes = [...BASIC, ...PREMIUM] as string[];
  return {
    theme: themes.includes(r.theme) ? r.theme : RETIRED[r.theme] ?? fallbackTheme,
    style: STYLES.some((s) => s.id === r.style) ? r.style : 'classy',
    reduceMotion: r.reduceMotion === true,
    toggle: TOGGLES.some((x) => x.id === r.toggle) ? r.toggle : 'auto',
  };
}

/** True when motion should be kept to a minimum: the phone asks for it, or the app setting does. */
export function reducedMotion(): boolean {
  try {
    if (typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduce') return true;
    return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Swatch colours for a theme card, as CSS strings. */
export function swatch(id: ThemeId, systemDark: boolean) {
  const t = themeDef(id, systemDark).t;
  const c = (x: RGB) => `rgb(${x.join(',')})`;
  return { bg: c(t.background), surface: c(t.surface), sunk: c(t.surfaceSecondary), primary: c(t.primary), primary2: c(t.primary2), ink: c(t.foreground), muted: c(t.mutedForeground), border: c(t.border), amb: c(t.ambient1) };
}
