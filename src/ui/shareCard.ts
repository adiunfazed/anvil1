/**
 * A session as a shareable image (1080 × 1350, the 4:5 size Instagram and WhatsApp show in full):
 * name, date, time, sets, volume, records and each exercise's best set. Drawn on a canvas in the
 * app's own font and colours; shared with the phone's share sheet, or downloaded where sharing
 * files isn't supported.
 */
import { bestSet, workoutSets, workoutVolume } from '../lib/history';
import type { Unit, Workout } from '../lib/types';
import { fmtVolume, fmtWeight } from '../lib/units';

const W = 1080;
const H = 1350;
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif';
const C = { ground: '#000000', surface: '#1c1c1e', rule: '#38383a', ink: '#ffffff', muted: '#a1a1a6', dim: '#6e6e73', accent: '#ff6324', gold: '#ffcc40' };

function durText(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}

/** Fit text into a width, cutting with an ellipsis. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

export async function drawSessionCard(w: Workout, unit: Unit, records: number): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(`800 96px ${FONT}`), document.fonts.load(`600 40px ${FONT}`)]);
  } catch {}
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const font = (wt: number, px: number) => (ctx.font = `${wt} ${px}px ${FONT}`);
  const PAD = 88;

  // ground with a soft glow of the accent in the corner
  ctx.fillStyle = C.ground;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W - 120, 80, 0, W - 120, 80, 760);
  glow.addColorStop(0, 'rgba(255,99,36,0.22)');
  glow.addColorStop(1, 'rgba(255,99,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // wordmark and date
  ctx.textBaseline = 'alphabetic';
  font(800, 34);
  ctx.fillStyle = C.accent;
  (ctx as any).letterSpacing = '8px';
  ctx.fillText('ANVIL', PAD, 128);
  (ctx as any).letterSpacing = '0px';
  font(600, 32);
  ctx.fillStyle = C.muted;
  const date = new Date(w.startedAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  ctx.textAlign = 'right';
  ctx.fillText(date, W - PAD, 128);
  ctx.textAlign = 'left';

  // the session's name
  font(800, 96);
  ctx.fillStyle = C.ink;
  (ctx as any).letterSpacing = '-2px';
  ctx.fillText(fit(ctx, w.name, W - PAD * 2), PAD, 300);
  (ctx as any).letterSpacing = '0px';

  // three numbers
  const stats: [string, string][] = [
    [durText((w.endedAt ?? w.startedAt) - w.startedAt), 'time'],
    [String(workoutSets(w)), workoutSets(w) === 1 ? 'set' : 'sets'],
    [`${fmtVolume(workoutVolume(w), unit)} ${unit}`, 'lifted'],
  ];
  const colW = (W - PAD * 2) / 3;
  stats.forEach(([v, l], i) => {
    const x = PAD + i * colW;
    font(800, 58);
    ctx.fillStyle = C.ink;
    ctx.fillText(fit(ctx, v, colW - 24), x, 430);
    font(600, 30);
    ctx.fillStyle = C.muted;
    ctx.fillText(l, x, 476);
  });

  let y = 540;
  if (records > 0) {
    font(800, 32);
    const label = records === 1 ? 'New record' : `${records} new records`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    if ((ctx as any).roundRect) (ctx as any).roundRect(PAD, y, tw + 64, 64, 32);
    else ctx.rect(PAD, y, tw + 64, 64);
    ctx.fill();
    ctx.fillStyle = '#1d1405';
    ctx.fillText(label, PAD + 32, y + 43);
    y += 104;
  } else y += 24;

  // exercises with their best set
  ctx.fillStyle = C.rule;
  ctx.fillRect(PAD, y, W - PAD * 2, 2);
  y += 30;
  const items = w.items.filter((i) => i.sets.some((s) => s.done && !s.warmup));
  const rowH = 86;
  const room = Math.floor((H - 170 - y) / rowH);
  const shown = items.length > room ? items.slice(0, room - 1) : items;
  for (const it of shown) {
    const b = bestSet(it);
    const best = !b ? '' : b.weight && b.weight > 0 ? `${fmtWeight(b.weight, unit)} ${unit} × ${b.reps}${it.mode === 'time' ? ' s' : ''}` : `${b.reps} ${it.mode === 'time' ? 's' : 'reps'}`;
    font(700, 38);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.ink;
    const bw = ctx.measureText(best).width;
    ctx.fillText(best, W - PAD, y + 52);
    ctx.textAlign = 'left';
    font(600, 38);
    ctx.fillStyle = C.muted;
    ctx.fillText(fit(ctx, it.name, W - PAD * 2 - bw - 40), PAD, y + 52);
    y += rowH;
  }
  if (shown.length < items.length) {
    font(600, 34);
    ctx.fillStyle = C.dim;
    ctx.fillText(`+ ${items.length - shown.length} more`, PAD, y + 48);
  }

  // footer
  font(600, 30);
  ctx.fillStyle = C.dim;
  ctx.fillText('Logged with ANVIL', PAD, H - 88);
  ctx.textAlign = 'right';
  ctx.fillText(location.host, W - PAD, H - 88);
  ctx.textAlign = 'left';

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
}

/** Share the image with the phone's share sheet, or download it. Returns what happened. */
export async function shareImage(blob: Blob, name: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e: any) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
