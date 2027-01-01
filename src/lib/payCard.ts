/**
 * The payment card sent with a WhatsApp message: a 1080×1350 picture with the
 * shop, the amount due, what it's for and a QR code any UPI app can scan
 * (including from the photo itself, via "scan from gallery"). The QR holds the
 * same upi://pay link the pay page opens, so the amount is filled in.
 *
 * Drawn on a canvas in the browser; nothing is uploaded anywhere.
 */
import qrcode from 'qrcode-generator';
import { payNote, upiDeepLink, type PayRequest } from './payments';
import { formatINR } from './whatsapp';

export interface CardDetails extends PayRequest {
  /** "Mobile phone · Samsung Galaxy A52" */
  item: string;
}

const W = 1080;
const H = 1350;
const DISPLAY = '"Mona Sans Variable", "Geist Variable", system-ui, sans-serif';
const TEXT = '"Geist Variable", system-ui, sans-serif';

async function fontsReady(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`700 120px ${DISPLAY}`, '₹0123456789'),
      document.fonts.load(`600 34px ${TEXT}`),
      document.fonts.load(`400 34px ${TEXT}`),
    ]);
  } catch {
    // system font is fine
  }
}

/** Shrinks text to fit `max` pixels, then cuts it with "…" if it still doesn't. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, min: number, max: number): number {
  let px = start;
  ctx.font = font(px);
  while (ctx.measureText(text).width > max && px > min) {
    px -= 2;
    ctx.font = font(px);
  }
  return px;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the card. Returns the canvas so tests can read it back. */
export async function drawPayCard(d: CardDetails): Promise<HTMLCanvasElement> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Background: Rupya green, deep at the bottom, with a soft light at the top.
  const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
  bg.addColorStop(0, '#14903F');
  bg.addColorStop(1, '#063A1A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, -60, 0, W * 0.85, -60, 760);
  glow.addColorStop(0, 'rgba(255,255,255,0.20)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  const inner = W - 2 * 96;

  // Shop
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 30px ${TEXT}`;
  ctx.letterSpacing = '4px';
  ctx.fillText('PAYMENT REQUEST', cx, 128);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#FFFFFF';
  const shopPx = fit(ctx, d.payee, (px) => `700 ${px}px ${DISPLAY}`, 60, 40, inner);
  ctx.font = `700 ${shopPx}px ${DISPLAY}`;
  ctx.fillText(ellipsize(ctx, d.payee, inner), cx, 206);

  // Amount
  const amount = formatINR(d.amount);
  ctx.font = `700 ${fit(ctx, amount, (px) => `700 ${px}px ${DISPLAY}`, 168, 96, inner)}px ${DISPLAY}`;
  ctx.letterSpacing = '-4px';
  ctx.fillText(amount, cx, 390);
  ctx.letterSpacing = '0px';

  // What it's for
  ctx.font = `500 34px ${TEXT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillText(ellipsize(ctx, d.item, inner), cx, 462);
  if (d.entryId) {
    ctx.font = `400 30px ${TEXT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText(`Entry #${d.entryId}`, cx, 510);
  }

  // White card with the QR code
  const cardX = 132;
  const cardY = 566;
  const cardW = W - 2 * cardX;
  const cardH = 680;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, cardX, cardY, cardW, cardH, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  const qr = qrcode(0, 'M');
  qr.addData(upiDeepLink(d));
  qr.make();
  const n = qr.getModuleCount();
  const box = 460;
  const cell = Math.floor(box / n); // whole pixels per module: sharp edges, exact scan
  const size = cell * n;
  const qx = Math.round(cx - size / 2);
  const qy = cardY + 60 + Math.round((box - size) / 2);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell);

  ctx.fillStyle = '#1D1D1F';
  ctx.font = `600 36px ${TEXT}`;
  ctx.fillText(`Scan to pay ${amount}`, cx, cardY + 60 + box + 70);
  ctx.fillStyle = '#6E6E73';
  ctx.font = `400 30px ${TEXT}`;
  ctx.fillText(ellipsize(ctx, d.upiId, cardW - 96), cx, cardY + 60 + box + 116);

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = `500 28px ${TEXT}`;
  ctx.fillText('GPay · PhonePe · Paytm · BHIM · any UPI app', cx, H - 52);

  return canvas;
}

export async function payCardFile(d: CardDetails): Promise<File> {
  const canvas = await drawPayCard(d);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('card');
  const name = `${d.payee.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'payment'}-${payNote(d).replace(/\W+/g, '-') || 'pay'}.png`;
  return new File([blob], name.toLowerCase(), { type: 'image/png' });
}
