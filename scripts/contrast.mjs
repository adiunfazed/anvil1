// WCAG contrast check for key token pairs in both themes (run: npm run check:contrast).
// Translucent colours are blended over the surface colour they sit on.
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const [lightBlock, darkBlock] = css.split(":root[data-theme='dark']");

function read(block, name) {
  const m = block.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
}
function parse(v) {
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
  const m = v.match(/rgba?\(([^)]+)\)/);
  const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x));
  return [r, g, b, a];
}
const blend = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const lum = ([r, g, b]) =>
  [r, g, b]
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const pairs = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text-2', 'surface', 4.5],
  ['text-2', 'bg', 4.5],
  ['text-3', 'surface', 3],
  ['accent-ink', 'accent', 4.5],
  ['accent-text', 'surface', 4.5],
  ['accent-text', 'bg', 4.5],
  ['progress', 'progress-soft', 4.5],
  ['ready', 'ready-soft', 4.5],
  ['delivered', 'delivered-soft', 4.5],
  ['danger', 'surface', 4.5],
  ['whatsapp-ink', 'whatsapp', 4.5],
];

let failures = 0;
for (const [theme, block] of [['light', lightBlock], ['dark', darkBlock]]) {
  const get = (n) => read(block, n) ?? read(lightBlock, n);
  const surface = parse(get('surface'));
  for (const [fg, bg, min] of pairs) {
    const back = blend(parse(get(bg)), surface);
    const front = blend(parse(get(fg)), back);
    const r = ratio(front, back);
    if (r < min) failures++;
    console.log(`${theme.padEnd(5)} ${fg.padEnd(13)} on ${bg.padEnd(15)} ${r.toFixed(2)}${r < min ? `  ✖ below ${min}` : ''}`);
  }
}
process.exit(failures ? 1 : 0);
