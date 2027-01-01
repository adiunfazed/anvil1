/**
 * Share cards for steps and runs, in the house style (cardKit): black, one orange accent, the
 * ANVIL mark and the date on top, your first name below. Big numbers carry the card.
 */
import { fmtClock, fmtKm, fmtPace, paceSec, project, runName, type Run } from '../lib/run';
import { fmtSteps, type StepDay } from '../lib/stepsMath';
import { C, canvas, display, FOOT, footer, ground, H, header, hexA, loadFonts, PAD, sizeToFit, text, toBlob, W } from './cardKit';

const dateOf = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** A row of label-over-value stats across the card. */
function stats(ctx: CanvasRenderingContext2D, y: number, items: [string, string][]) {
  const col = (W - PAD * 2) / items.length;
  items.forEach(([value, label], i) => {
    const x = PAD + col * i;
    display(ctx, 64, 700);
    ctx.fillStyle = C.ink;
    ctx.fillText(value, x, y);
    text(ctx, 30, 500);
    ctx.fillStyle = C.muted;
    ctx.fillText(label, x, y + 48);
  });
}

export async function stepsDayCard(o: { steps: number; goal: number; km: number; date: number; name: string }): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  const cx = W / 2;
  const cy = 610;
  ground(ctx, C.accent, cx, cy, 640, 0.14);
  header(ctx, dateOf(o.date));
  const r = 300;
  const frac = Math.min(1, o.steps / o.goal);
  ctx.lineCap = 'round';
  ctx.lineWidth = 46;
  ctx.strokeStyle = C.line;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (frac > 0) {
    ctx.strokeStyle = C.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, frac));
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  const n = fmtSteps(o.steps);
  sizeToFit(ctx, n, r * 1.5, 150, 80, (px) => display(ctx, px, 780));
  ctx.fillStyle = C.ink;
  ctx.fillText(n, cx, cy + 30);
  text(ctx, 38, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText('steps', cx, cy + 96);
  const pct = Math.round((o.steps / o.goal) * 100);
  display(ctx, 50, 700);
  ctx.fillStyle = C.ink;
  ctx.fillText(pct >= 100 ? `Goal smashed · ${pct}%` : `${pct}% of ${fmtSteps(o.goal)}`, cx, cy + r + 130);
  text(ctx, 34, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(`${o.km.toFixed(1)} km walked`, cx, cy + r + 186);
  ctx.textAlign = 'left';
  footer(ctx, o.name);
  return toBlob(cv);
}

export async function stepsWeekCard(o: { days: StepDay[]; total: number; avg: number; hit: number; counted: number; goal: number; date: number; name: string }): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  ground(ctx, C.accent, W * 0.2, H * 0.85, 900, 0.16);
  header(ctx, dateOf(o.date));
  text(ctx, 36, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText('Steps this week', PAD, 330);
  const n = fmtSteps(o.total);
  sizeToFit(ctx, n, W - PAD * 2, 230, 110, (px) => display(ctx, px, 800));
  ctx.fillStyle = C.ink;
  ctx.fillText(n, PAD, 540);
  ctx.fillStyle = C.accent;
  ctx.fillRect(PAD, 590, 120, 10);
  display(ctx, 50, 700);
  ctx.fillStyle = C.ink;
  ctx.fillText(`${fmtSteps(o.avg)} a day on average`, PAD, 690);
  text(ctx, 34, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(`Goal hit on ${o.hit} of ${o.counted} ${o.counted === 1 ? 'day' : 'days'}`, PAD, 746);
  // the week as bars, today last
  const top = 820;
  const bottom = FOOT - 70;
  const gap = 26;
  const bw = (W - PAD * 2 - gap * 6) / 7;
  const max = Math.max(o.goal, ...o.days.map((d) => d.steps));
  o.days.forEach((d, i) => {
    const h = Math.max(14, ((bottom - top) * d.steps) / max);
    const x = PAD + i * (bw + gap);
    ctx.fillStyle = i === o.days.length - 1 ? C.accent : d.steps >= o.goal ? hexA(C.accent, 0.55) : C.line;
    ctx.beginPath();
    (ctx as any).roundRect ? (ctx as any).roundRect(x, bottom - h, bw, h, 14) : ctx.rect(x, bottom - h, bw, h);
    ctx.fill();
    text(ctx, 26, 600);
    ctx.fillStyle = C.dim;
    ctx.textAlign = 'center';
    ctx.fillText(new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'narrow' }), x + bw / 2, bottom + 44);
    ctx.textAlign = 'left';
  });
  const gy = bottom - ((bottom - top) * o.goal) / max;
  ctx.strokeStyle = hexA('#ffffff', 0.35);
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(PAD, gy);
  ctx.lineTo(W - PAD, gy);
  ctx.stroke();
  ctx.setLineDash([]);
  footer(ctx, o.name);
  return toBlob(cv);
}

export async function runCard(r: Run, name: string): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  ground(ctx, C.accent, W / 2, 470, 700, 0.12);
  header(ctx, dateOf(r.startAt));
  text(ctx, 36, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(runName(r.startAt), PAD, 290);
  // the route, as big as fits
  const box = { x: PAD, y: 320, w: W - PAD * 2, h: 470 };
  const pts = project(r.route, box.w, box.h, 30);
  if (pts.length > 1) {
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = hexA(C.accent, 0.25);
    ctx.lineWidth = 34;
    const path = () => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };
    path();
    ctx.stroke();
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 14;
    path();
    ctx.stroke();
    const dot = (p: [number, number], fill: string) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 15, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = C.ground;
      ctx.stroke();
    };
    dot(pts[0], C.ink);
    dot(pts[pts.length - 1], C.accent);
    ctx.restore();
  }
  const km = fmtKm(r.distance);
  display(ctx, 200, 800);
  ctx.fillStyle = C.ink;
  ctx.fillText(km, PAD, 990);
  const kw = ctx.measureText(km).width;
  display(ctx, 64, 620);
  ctx.fillStyle = C.muted;
  ctx.fillText('km', PAD + kw + 20, 990);
  stats(ctx, 1100, [
    [fmtClock(r.activeMs), 'time'],
    [fmtPace(paceSec(r.activeMs, r.distance)), 'pace /km'],
    [String(r.kcal), 'kcal'],
  ]);
  footer(ctx, name);
  return toBlob(cv);
}

/** The run as numbers: distance, time, pace, energy and each kilometre's split. */
export async function runSplitsCard(r: Run, name: string): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  ground(ctx, C.accent, W * 0.85, 300, 700, 0.14);
  header(ctx, dateOf(r.startAt));
  text(ctx, 36, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText(runName(r.startAt), PAD, 300);
  const km = fmtKm(r.distance);
  display(ctx, 220, 800);
  ctx.fillStyle = C.ink;
  ctx.fillText(km, PAD, 500);
  const kw = ctx.measureText(km).width;
  display(ctx, 64, 620);
  ctx.fillStyle = C.muted;
  ctx.fillText('km', PAD + kw + 20, 500);
  stats(ctx, 610, [
    [fmtClock(r.activeMs), 'time'],
    [fmtPace(paceSec(r.activeMs, r.distance)), 'pace /km'],
    [String(r.kcal), 'kcal'],
  ]);
  // splits: one row per kilometre (a long run shows its first rows and how many more)
  const top = 720;
  const rows = r.splits.length;
  if (rows) {
    const room = FOOT - 40 - top;
    const rowH = Math.min(70, room / Math.min(rows, 8));
    const shown = r.splits.slice(0, Math.max(1, Math.floor(room / rowH) - (rows > Math.floor(room / rowH) ? 1 : 0)));
    const fast = Math.min(...r.splits);
    const slow = Math.max(...r.splits);
    const barX = PAD + 130;
    const barW = W - PAD * 2 - 130 - 150;
    shown.forEach((ms, i) => {
      const y = top + i * rowH + rowH / 2;
      text(ctx, 30, 500);
      ctx.fillStyle = C.muted;
      ctx.fillText(`km ${i + 1}`, PAD, y + 10);
      ctx.fillStyle = C.line;
      ctx.beginPath();
      (ctx as any).roundRect ? (ctx as any).roundRect(barX, y - 7, barW, 14, 7) : ctx.rect(barX, y - 7, barW, 14);
      ctx.fill();
      const f = slow === fast ? 1 : 0.45 + (0.55 * (slow - ms)) / (slow - fast);
      ctx.fillStyle = ms === fast && rows > 1 ? C.accent : C.soft;
      ctx.beginPath();
      (ctx as any).roundRect ? (ctx as any).roundRect(barX, y - 7, barW * f, 14, 7) : ctx.rect(barX, y - 7, barW * f, 14);
      ctx.fill();
      display(ctx, 34, 700);
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'right';
      ctx.fillText(fmtPace(ms / 1000), W - PAD, y + 12);
      ctx.textAlign = 'left';
    });
    if (shown.length < rows) {
      text(ctx, 28, 500);
      ctx.fillStyle = C.dim;
      ctx.fillText(`and ${rows - shown.length} more km`, PAD, top + shown.length * rowH + rowH / 2 + 10);
    }
  }
  footer(ctx, name);
  return toBlob(cv);
}
