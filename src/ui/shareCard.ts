/**
 * A session as a shareable image: your first name, the workout's name, time, sets and volume,
 * new records, and each exercise's best set. Laid out top to bottom with every line measured, so
 * nothing overlaps however long the names are (see cardKit).
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { bestSet, workoutSets, workoutVolume } from '../lib/history';
import type { Unit, Workout } from '../lib/types';
import { fmtVolume, fmtWeight } from '../lib/units';
import { C, canvas, display, fit, FOOT, footer, ground, header, lines, loadFonts, PAD, round, sizeToFit, text, toBlob, W } from './cardKit';

function durText(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}

export async function drawSessionCard(w: Workout, unit: Unit, records: number, name = ''): Promise<Blob> {
  await loadFonts();
  const [cv, ctx] = canvas();
  ground(ctx, C.accent, W - 60, 40, 820, 0.2);
  header(ctx, new Date(w.startedAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));

  // the workout's name: as big as fits, onto a second line if it needs one
  let y = 284;
  const max = W - PAD * 2;
  let px = 104;
  let title: string[] = [];
  for (; px >= 72; px -= 4) {
    display(ctx, px);
    title = lines(ctx, w.name || 'Workout', max, 2);
    if (title.every((l) => !l.endsWith('…'))) break;
  }
  px = Math.max(px, 72);
  display(ctx, px);
  ctx.fillStyle = C.ink;
  for (const l of title) {
    ctx.fillText(l, PAD, y);
    y += px * 1.04;
  }

  // three numbers on a panel, each shrunk to its own column
  y += 22;
  const panelH = 168;
  ctx.fillStyle = C.panel;
  round(ctx, PAD, y, max, panelH, 32);
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.stroke();
  const sets = workoutSets(w);
  const stats: [string, string][] = [
    [durText((w.endedAt ?? w.startedAt) - w.startedAt), 'Time'],
    [String(sets), sets === 1 ? 'Set' : 'Sets'],
    [`${fmtVolume(workoutVolume(w), unit)} ${unit}`, 'Lifted'],
  ];
  const colW = max / 3;
  stats.forEach(([v, l], i) => {
    const x = PAD + i * colW;
    if (i) {
      ctx.fillStyle = C.line;
      ctx.fillRect(x, y + 36, 2, panelH - 72);
    }
    sizeToFit(ctx, v, colW - 64, 58, 34, (p) => display(ctx, p, 620));
    ctx.fillStyle = C.ink;
    ctx.fillText(v, x + 36, y + 88);
    text(ctx, 28, 500);
    ctx.fillStyle = C.muted;
    ctx.fillText(l, x + 36, y + 130);
  });
  y += panelH;

  // new records
  if (records > 0) {
    y += 28;
    text(ctx, 30, 650);
    const label = records === 1 ? 'New personal record' : `${records} new personal records`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(255,204,64,0.14)';
    round(ctx, PAD, y, tw + 56, 60, 30);
    ctx.fill();
    ctx.fillStyle = C.gold;
    ctx.fillText(label, PAD + 28, y + 40);
    y += 60;
  }

  // each exercise and its best set, as many as fit above the footer
  y += 60;
  text(ctx, 28, 500);
  ctx.fillStyle = C.muted;
  ctx.fillText('Best sets', PAD, y);
  y += 22;
  const items = w.items.filter((i) => i.sets.some((s) => s.done && !s.warmup));
  const rowH = 72;
  const room = Math.max(1, Math.floor((FOOT - 8 - y) / rowH));
  const shown = items.length > room ? items.slice(0, room - 1) : items;
  for (const it of shown) {
    const b = bestSet(it);
    const best = !b ? '' : b.weight && b.weight > 0 ? `${fmtWeight(b.weight, unit)} ${unit} × ${b.reps}${it.mode === 'time' ? ' s' : ''}` : `${b.reps} ${it.mode === 'time' ? 's' : 'reps'}`;
    ctx.fillStyle = C.line;
    ctx.fillRect(PAD, y, max, 1.5);
    text(ctx, 34, 650);
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'right';
    const bw = ctx.measureText(best).width;
    ctx.fillText(best, W - PAD, y + 48);
    ctx.textAlign = 'left';
    text(ctx, 34, 450);
    ctx.fillStyle = C.soft;
    ctx.fillText(fit(ctx, it.name, max - bw - 40), PAD, y + 48);
    y += rowH;
  }
  if (shown.length < items.length) {
    const more = items.length - shown.length;
    ctx.fillStyle = C.line;
    ctx.fillRect(PAD, y, max, 1.5);
    text(ctx, 30, 500);
    ctx.fillStyle = C.dim;
    ctx.fillText(`and ${more} more ${more === 1 ? 'exercise' : 'exercises'}`, PAD, y + 48);
  }

  footer(ctx, name);
  return toBlob(cv);
}

type NativeMedia = {
  shareImage(options: { base64: string; fileName: string; title: string }): Promise<{ shared: boolean }>;
  saveImage(options: { base64: string; fileName: string }): Promise<{ saved: boolean; location?: string }>;
};
const AnvilMedia = registerPlugin<NativeMedia>('AnvilMedia');

async function asBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Open the real OS share sheet on native devices; use Web Share on browsers. */
export async function shareImage(blob: Blob, name: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  if (Capacitor.isNativePlatform()) {
    await AnvilMedia.shareImage({ base64: await asBase64(blob), fileName: name, title });
    return 'shared';
  }
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e: any) {
      if (e?.name === 'AbortError') return 'cancelled';
      throw e;
    }
  }
  downloadBlob(blob, name);
  return 'saved';
}

/** Save the generated PNG to Pictures/ANVIL or the iOS Photos library. */
export async function saveImage(blob: Blob, name: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const result = await AnvilMedia.saveImage({ base64: await asBase64(blob), fileName: name });
    if (!result?.saved) throw new Error('The image was not saved');
    return;
  }
  downloadBlob(blob, name);
}
