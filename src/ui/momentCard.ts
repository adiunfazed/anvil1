/**
 * A milestone or a new rank as a shareable image (1080 × 1350), in the same look as the session
 * card: the big number or rank, one line, the name and date.
 */
import { ordinal } from '../lib/milestones';
import { toast } from './kit';
import { shareImage } from './shareCard';

const W = 1080;
const H = 1350;
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif';
const C = { ground: '#000000', ink: '#ffffff', muted: '#a1a1a6', dim: '#6e6e73', accent: '#ff6324' };

export type Moment = { kind: 'count'; n: number; line: string; name: string; at: number } | { kind: 'rank'; rank: string; color: string; line: string; name: string; at: number; head?: string };

export async function drawMomentCard(m: Moment): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(`800 300px ${FONT}`), document.fonts.load(`600 40px ${FONT}`)]);
  } catch {}
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const font = (wt: number, px: number) => (ctx.font = `${wt} ${px}px ${FONT}`);
  const PAD = 88;
  const color = m.kind === 'rank' ? m.color : C.accent;

  ctx.fillStyle = C.ground;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 600, 0, W / 2, 600, 700);
  glow.addColorStop(0, hexA(color, 0.32));
  glow.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  font(800, 34);
  ctx.fillStyle = C.accent;
  (ctx as any).letterSpacing = '8px';
  ctx.fillText('ANVIL', PAD, 128);
  (ctx as any).letterSpacing = '0px';
  font(600, 32);
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'right';
  ctx.fillText(new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), W - PAD, 128);

  ctx.textAlign = 'center';
  if (m.kind === 'count') {
    font(800, String(m.n).length > 3 ? 260 : 330);
    ctx.fillStyle = color;
    (ctx as any).letterSpacing = '-8px';
    ctx.fillText(String(m.n), W / 2, 700);
    (ctx as any).letterSpacing = '0px';
    font(800, 64);
    ctx.fillStyle = C.ink;
    ctx.fillText(`${ordinal(m.n)} workout`, W / 2, 810);
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(W / 2, 520, 190, 0, Math.PI * 2);
    ctx.stroke();
    font(700, 40);
    ctx.fillStyle = C.muted;
    ctx.fillText(m.head ?? 'New rank', W / 2, 535);
    font(800, 120);
    ctx.fillStyle = color;
    ctx.fillText(m.rank, W / 2, 850);
  }
  font(600, 40);
  ctx.fillStyle = C.muted;
  wrap(ctx, m.line, W / 2, 900, W - PAD * 2, 54);

  font(600, 30);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.dim;
  ctx.fillText(m.name ? `${m.name} · Logged with ANVIL` : 'Logged with ANVIL', PAD, H - 88);
  ctx.textAlign = 'right';
  ctx.fillText(location.host, W - PAD, H - 88);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Share a milestone or rank image; says what happened. */
export async function shareMoment(m: Moment, file: string) {
  try {
    const r = await shareImage(await drawMomentCard(m), file, 'ANVIL');
    if (r === 'saved') toast('Image saved');
  } catch {
    toast('Couldn’t make the image. Try again.');
  }
}
