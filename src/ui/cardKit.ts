/**
 * What every shareable image has in common (1080 × 1350, the 4:5 size Instagram and WhatsApp show
 * in full): ANVIL's own fonts and black ground, the ANVIL mark and the date at the top, and at
 * the bottom your first name and where the app lives. Text is measured before it's drawn: long
 * words shrink to fit or wrap onto a second line, never run into each other.
 */
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

export const W = 1080;
export const H = 1350;
export const PAD = 84;
/** the line the footer sits under; nothing in a card's body goes below it */
export const FOOT = H - 176;

export const C = { ground: '#000000', panel: '#111113', line: '#232326', ink: '#ffffff', soft: '#d9d9de', muted: '#9a9aa0', dim: '#66666c', accent: '#ff6324', gold: '#ffcc40' };

const DISPLAY = '"Mona Sans Variable", "Geist Variable", -apple-system, "Segoe UI", Roboto, sans-serif';
const TEXT = '"Geist Variable", -apple-system, "Segoe UI", Roboto, sans-serif';

/** Mona Sans, wide, for names and big numbers (like .display in the app) */
export const display = (ctx: CanvasRenderingContext2D, px: number, weight = 760) => {
  ctx.font = `${weight} semi-expanded ${px}px ${DISPLAY}`;
  (ctx as any).letterSpacing = `${(-0.03 * px).toFixed(1)}px`;
};
/** Geist, for everything else */
export const text = (ctx: CanvasRenderingContext2D, px: number, weight = 500) => {
  ctx.font = `${weight} ${px}px ${TEXT}`;
  (ctx as any).letterSpacing = '0px';
};

/** The first name only: never an email, never a surname. */
export function firstName(name?: string | null): string {
  const n = (name ?? '').trim();
  if (!n || n.includes('@')) return '';
  const f = n.split(/\s+/)[0].slice(0, 24);
  return f.charAt(0).toUpperCase() + f.slice(1);
}

/** Where the app lives, when it's a real address (not this computer). */
function host(): string {
  const h = location.host;
  return /^(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.)/.test(h) ? '' : h.replace(/^www\./, '');
}

export async function loadFonts() {
  try {
    await Promise.all([document.fonts.load(`760 semi-expanded 100px ${DISPLAY}`), document.fonts.load(`620 100px ${DISPLAY}`), document.fonts.load(`500 40px ${TEXT}`), document.fonts.load(`650 40px ${TEXT}`)]);
  } catch {}
}

export function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';
  return [cv, ctx];
}

/** Black, with one soft light of the card's colour behind the main thing. */
export function ground(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r = 720, a = 0.2) {
  ctx.fillStyle = C.ground;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, a));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** the app icon's mark, in its 100-unit box */
const ANVIL_D = 'M4.0 45.68L78.76 45.68L78.76 56.12L27.47 56.12C14.43 56.12 7.48 52.64 4.0 45.68ZM38.77 61.33L59.63 61.33L73.54 85.67L56.16 85.67L49.2 73.5L42.25 85.67L24.86 85.67ZM71.7 31.48L75.99 27.19L83.14 34.34L78.85 38.63ZM84.56 18.62L88.85 14.33L96.0 21.48L91.71 25.77ZM78.49 29.7L87.07 21.12L89.21 23.26L80.63 31.84Z';

/** The app's mark (its icon) and name, top left; the date, top right. */
export function header(ctx: CanvasRenderingContext2D, date: string) {
  const s = 60;
  const y = 92;
  ctx.fillStyle = '#141414';
  round(ctx, PAD, y, s, s, 15);
  ctx.fill();
  ctx.save();
  // the mark at 62% of its tile, like the app icon
  const k = (s * 0.62) / 92;
  ctx.translate(PAD + s / 2, y + s / 2);
  ctx.scale(k, k);
  ctx.translate(-50, -50);
  ctx.fillStyle = C.accent;
  ctx.fill(new Path2D(ANVIL_D));
  ctx.restore();
  display(ctx, 34);
  (ctx as any).letterSpacing = '1px';
  ctx.fillStyle = C.ink;
  ctx.textAlign = 'left';
  ctx.fillText('ANVIL', PAD + s + 20, y + 42);
  text(ctx, 30, 500);
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'right';
  ctx.fillText(date, W - PAD, y + 41);
  ctx.textAlign = 'left';
}

/** A hairline, then your first name on the left and the app's address on the right (when it has one). */
export function footer(ctx: CanvasRenderingContext2D, name: string) {
  ctx.fillStyle = C.line;
  ctx.fillRect(PAD, FOOT, W - PAD * 2, 2);
  const y = H - 92;
  const first = firstName(name);
  const where = host();
  if (first) {
    text(ctx, 32, 650);
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, first, W / 2 - PAD), PAD, y);
  }
  text(ctx, 28, 500);
  ctx.fillStyle = C.dim;
  ctx.textAlign = 'right';
  if (where) ctx.fillText(fit(ctx, where, W / 2 - PAD), W - PAD, y);
  ctx.textAlign = 'left';
}

/** Cut text to a width with an ellipsis (a last resort, after shrinking and wrapping). */
export function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

/** The biggest size from `px` down to `min` at which the text fits the width. */
export function sizeToFit(ctx: CanvasRenderingContext2D, s: string, max: number, px: number, min: number, set: (px: number) => void): number {
  for (let p = px; p > min; p -= 2) {
    set(p);
    if (ctx.measureText(s).width <= max) return p;
  }
  set(min);
  return min;
}

/** Break text into at most `maxLines` lines that fit the width; the last one gets an ellipsis if needed. */
export function lines(ctx: CanvasRenderingContext2D, s: string, max: number, maxLines: number): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const t = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(t).width <= max || !line) line = t;
    else {
      out.push(line);
      line = words[i];
      if (out.length === maxLines - 1) {
        line = words.slice(i).join(' ');
        break;
      }
    }
  }
  if (line) out.push(line);
  return out.map((l, i) => (i === out.length - 1 ? fit(ctx, l, max) : l));
}

export function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if ((ctx as any).roundRect) (ctx as any).roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Draw an app component that renders an <svg> (like a rank emblem) as an image. */
export async function svgImage(el: ReactElement): Promise<HTMLImageElement | null> {
  try {
    const div = document.createElement('div');
    const root = createRoot(div);
    flushSync(() => root.render(el));
    let svg = div.innerHTML;
    root.unmount();
    if (!svg.includes('xmlns=')) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return img;
  } catch {
    return null;
  }
}

export const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
