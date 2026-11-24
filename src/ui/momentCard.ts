/**
 * A milestone or a rank as a shareable image, in the same look as the session card (cardKit):
 * the rank's own emblem and name (or the big number), how much XP, its one line, your first name.
 */
import { createElement } from 'react';
import { ordinal } from '../lib/milestones';
import type { RankKey } from '../lib/rank';
import { C, canvas, display, FOOT, footer, ground, header, lines, loadFonts, PAD, sizeToFit, svgImage, text, toBlob, W } from './cardKit';
import { toast } from './kit';
import { RankEmblem } from './ranks';
import { shareImage } from './shareCard';

export type Moment =
  | { kind: 'count'; n: number; line: string; name: string; at: number }
  | { kind: 'rank'; rank: string; key: RankKey; level: number; xp: number; color: string; line: string; name: string; at: number; head?: string };

export async function drawMomentCard(m: Moment): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  const color = m.kind === 'rank' ? m.color : C.accent;
  const max = W - PAD * 2;
  const img = m.kind === 'rank' ? await svgImage(createElement(RankEmblem, { rank: m.key, level: m.level, size: EMBLEM })) : null;
  // laid out once to measure it, then drawn centred between the header and the footer
  const h = body(ctx, m, max, img, 0, false);
  const top = Math.max(200, 160 + (FOOT - 160 - h) / 2);
  // the light sits behind the emblem (or the number)
  ground(ctx, color, W / 2, top + (m.kind === 'rank' ? EMBLEM / 2 : 140), 640, 0.26);
  header(ctx, new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  body(ctx, m, max, img, top, true);
  footer(ctx, m.name);
  return toBlob(cv);
}

const EMBLEM = 340;

/** The middle of the card from y = top; returns its height. Draws only when `draw` is set. */
function body(ctx: CanvasRenderingContext2D, m: Moment, max: number, img: HTMLImageElement | null, top: number, draw: boolean): number {
  const color = m.kind === 'rank' ? m.color : C.accent;
  const put = (s: string, y: number) => draw && ctx.fillText(s, W / 2, y);
  ctx.textAlign = 'center';
  let y = top;
  if (m.kind === 'rank') {
    // the emblem, as it looks in the app
    if (img && draw) ctx.drawImage(img, W / 2 - EMBLEM / 2, y, EMBLEM, EMBLEM);
    y += EMBLEM + 84;
    text(ctx, 32, 600);
    ctx.fillStyle = C.muted;
    put(m.head ?? 'New rank', y);
    const px = sizeToFit(ctx, m.rank, max, 132, 72, (p) => display(ctx, p));
    y += 30 + px * 0.92;
    ctx.fillStyle = color;
    put(m.rank, y);
    y += 74;
    text(ctx, 40, 650);
    ctx.fillStyle = C.ink;
    put(`${Math.round(m.xp).toLocaleString('en-IN')} XP`, y);
  } else {
    const n = String(m.n);
    const px = sizeToFit(ctx, n, max, 360, 160, (p) => display(ctx, p));
    y += px * 0.74;
    ctx.fillStyle = color;
    put(n, y);
    y += 108;
    display(ctx, 64);
    ctx.fillStyle = C.ink;
    put(`${ordinal(m.n)} workout`, y);
  }
  // its line, at most two lines
  text(ctx, 38, 450);
  ctx.fillStyle = C.muted;
  y += 28;
  for (const l of lines(ctx, m.line, max - 40, 2)) {
    y += 54;
    put(l, y);
  }
  ctx.textAlign = 'left';
  return y + 14 - top;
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
