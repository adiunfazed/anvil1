/**
 * "Your week" as a shareable image, in the same frame as the session card: the mark and the
 * week's dates on top, four numbers on panels, the best lift, your first name at the foot.
 */
import type { Recap } from '../lib/recap';
import type { Unit } from '../lib/types';
import { fmtVolume, fmtWeight } from '../lib/units';
import { C, canvas, display, fit, footer, ground, header, loadFonts, PAD, round, sizeToFit, text, toBlob, W } from './cardKit';

export async function drawRecapCard(r: Recap, o: { unit: Unit; target: number; streak: number; name: string; range: string }): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  ground(ctx, C.accent, 120, 260, 860, 0.18);
  header(ctx, o.range);

  const max = W - PAD * 2;
  display(ctx, 112);
  ctx.fillStyle = C.ink;
  ctx.fillText('Your week', PAD, 300);
  text(ctx, 34, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(r.sessions >= o.target ? 'Weekly goal done.' : `${r.sessions} of ${o.target} sessions.`, PAD, 360);

  // four numbers on a 2 × 2 of panels
  const gap = 24;
  const pw = (max - gap) / 2;
  const ph = 232;
  const top = 420;
  const change = r.change === null ? 'lifted' : `${r.change >= 0 ? '↑' : '↓'} ${Math.abs(Math.round(r.change * 100))}% on last week`;
  const cells: [string, string, string?][] = [
    [String(r.sessions), r.sessions === 1 ? 'session' : 'sessions'],
    [`${fmtVolume(r.volume, o.unit)} ${o.unit}`, change, r.change !== null && r.change >= 0 ? '#30D158' : undefined],
    [String(r.prs), r.prs === 1 ? 'new record' : 'new records', r.prs ? C.gold : undefined],
    [`${o.streak} ${o.streak === 1 ? 'week' : 'weeks'}`, 'streak'],
  ];
  cells.forEach(([big, small, tint], i) => {
    const x = PAD + (i % 2) * (pw + gap);
    const y = top + Math.floor(i / 2) * (ph + gap);
    ctx.fillStyle = C.panel;
    round(ctx, x, y, pw, ph, 32);
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    sizeToFit(ctx, big, pw - 72, 92, 52, (px) => display(ctx, px));
    ctx.fillStyle = i === 2 && r.prs ? C.gold : C.ink;
    ctx.fillText(big, x + 36, y + 128);
    text(ctx, 30, 500);
    ctx.fillStyle = tint ?? C.muted;
    ctx.fillText(fit(ctx, small, pw - 72), x + 36, y + 186);
  });

  // the week's best lift
  if (r.best) {
    const y = top + 2 * (ph + gap) + 40;
    text(ctx, 30, 500);
    ctx.fillStyle = C.muted;
    ctx.fillText('Best lift', PAD, y);
    const lift = r.best.weight > 0 ? `${fmtWeight(r.best.weight, o.unit)} ${o.unit} × ${r.best.reps}` : `${r.best.reps} reps`;
    display(ctx, 54, 700);
    ctx.fillStyle = C.ink;
    ctx.fillText(fit(ctx, `${r.best.name}  ${lift}`, max), PAD, y + 66);
  }

  footer(ctx, o.name);
  return toBlob(cv);
}
