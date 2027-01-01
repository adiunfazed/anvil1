import { normalizePhone } from './phone';
import type { EntryStatus } from '../data/types';

/**
 * WhatsApp "Click to Chat". Rupya writes the message for each entry from its
 * own details and opens WhatsApp with it; the owner presses Send there. We
 * never know whether it was sent, so the UI never claims it.
 */

export type WhatsAppLink = { ok: true; url: string } | { ok: false; error: string };

export interface MessageContext {
  status: EntryStatus;
  customerName: string;
  itemName: string;
  brandModel?: string | null;
  estimatedCost?: number | null;
  /** Paid so far (advance etc.). */
  amountPaid?: number | null;
  expectedCompletionDate?: string | null; // YYYY-MM-DD
  entryId?: string | null;
  shopName: string;
  /** A link the customer taps to pay what's due by UPI (only when the shop has a UPI ID). */
  payUrl?: string | null;
  /** A page where the customer can check the status any time (in "received" updates). */
  statusUrl?: string | null;
}

export function buildWhatsAppLink(phone: string | null | undefined, message: string): WhatsAppLink {
  if (!phone?.trim()) return { ok: false, error: 'Add a phone number first.' };
  const result = normalizePhone(phone);
  if (!result.ok) return { ok: false, error: 'This phone number isn’t valid. Edit the entry to fix it.' };
  const digits = result.e164.slice(1); // wa.me wants digits only, no "+"
  return { ok: true, url: `https://wa.me/${digits}?text=${encodeURIComponent(message.trim())}` };
}

export function firstName(full: string): string {
  const trimmed = full.trim().replace(/\s+/g, ' ');
  return trimmed.split(' ')[0] || trimmed;
}

// Generic item words read better in lower case mid-sentence ("your mobile phone"),
// while brand names keep their capitals ("your iPhone 13", "your JBL speaker").
const COMMON_WORDS = new Set([
  'mobile', 'phone', 'smartphone', 'cell', 'watch', 'wrist', 'smartwatch', 'wall', 'clock', 'laptop', 'computer', 'desktop',
  'pc', 'tablet', 'speaker', 'headphones', 'headphone', 'earphones', 'earbuds', 'charger', 'adapter', 'cable',
  'tv', 'television', 'camera', 'printer', 'monitor', 'keyboard', 'mouse', 'smart', 'battery', 'power', 'remote',
  'fan', 'radio', 'router', 'console', 'mixer', 'iron', 'trimmer', 'dryer', 'microwave', 'oven', 'fridge', 'refrigerator',
  'washing', 'machine', 'inverter', 'stabilizer', 'amplifier', 'home', 'theatre', 'theater', 'projector', 'drone', 'hard',
  'disk', 'drive', 'pen', 'memory', 'card', 'sim', 'screen', 'display', 'motherboard', 'board', 'device', 'gadget', 'item',
  'audio',
]);

export function itemPhrase(itemName: string, brandModel?: string | null): string {
  let item = itemName.trim().replace(/\s+/g, ' ');
  const first = item.split(' ')[0];
  if (/^[A-Z][a-z]+$/.test(first) && COMMON_WORDS.has(first.toLowerCase())) {
    item = item.charAt(0).toLowerCase() + item.slice(1);
  }
  const brand = brandModel?.trim().replace(/\s+/g, ' ');
  if (!brand || item.toLowerCase().includes(brand.toLowerCase())) return item;
  return `${item} (${brand})`;
}

/** ₹1,200 — or ₹1,25,499.50 when there are paise (never rounded: it must match what's charged). */
export function formatINR(amount: number): string {
  const paise = Math.round(amount * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise ? 2 : 0,
    maximumFractionDigits: paise ? 2 : 0,
  }).format(amount);
}

function formatDay(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

// Customer-facing messages use plain text for consistent rendering across WhatsApp clients.
const safeLine = (t: string) => t.replace(/\s+/g, ' ').trim();

/**
 * The message for this entry's current status: a greeting, one plain sentence,
 * a short bill (entry number and money, one line each), the pay link on its own
 * line so WhatsApp makes it tappable, and the shop's name to sign off.
 */
export function composeMessage(ctx: MessageContext): string {
  const name = safeLine(ctx.customerName) || 'there';
  const item = itemPhrase(ctx.itemName, ctx.brandModel);
  const shop = safeLine(ctx.shopName) || 'Our shop';
  const cost = typeof ctx.estimatedCost === 'number' && ctx.estimatedCost > 0 ? ctx.estimatedCost : null;
  const paid = cost ? Math.min(Math.max(0, ctx.amountPaid ?? 0), cost) : 0;
  const balance = cost ? cost - paid : 0;
  const due = formatDay(ctx.expectedCompletionDate);
  const entry = ctx.entryId ? `Entry no.: #${ctx.entryId}` : '';
  const payLink = balance > 0 && ctx.payUrl ? `Payment link:\n${ctx.payUrl}` : '';
  const signOff = (word: string) => `${word},\n${shop}`;
  const block = (...lines: string[]) => lines.filter(Boolean).join('\n');
  const message = (...parts: string[]) => parts.filter(Boolean).join('\n\n');

  // The bill once the work is done: what's left to pay stands out.
  const bill = () => {
    if (!cost) return block(entry);
    return block(
      entry,
      `Total: ${formatINR(cost)}`,
      `Advance paid: ${formatINR(paid)}`,
      `Remaining balance: ${formatINR(balance)}`,
    );
  };

  switch (ctx.status) {
    case 'in_progress': {
      const money = !cost
        ? ''
        : balance === 0
          ? `Estimate: ${formatINR(cost)} (paid)`
          : paid > 0
            ? block(`Estimate: ${formatINR(cost)}`, `Advance paid: ${formatINR(paid)}`)
            : `Estimate: ${formatINR(cost)}`;
      return message(
        `Hello ${name},`,
        `We have received your ${item} and started working on it. ${due ? `It should be ready by ${due}.` : 'We will message you as soon as it is ready.'}`,
        block(entry, money),
        ctx.statusUrl ? `Check the status any time:\n${ctx.statusUrl}` : '',
        signOff('Thank you'),
      );
    }
    case 'ready':
      return message(`Hello ${name},`, `Your ${item} is ready for collection. Please visit the shop at your convenience.`, bill(), payLink, signOff('Regards'));
    case 'delivered':
      if (balance > 0) {
        return message(
          `Hello ${name},`,
          `A reminder that a balance of ${formatINR(balance)} remains for your ${item}.${payLink ? '' : ' You can pay at the shop at your convenience.'}`,
          bill(),
          payLink,
          signOff('Thank you'),
        );
      }
      return message(
        `Hello ${name},`,
        `Thank you for choosing us. We hope your ${item} is working well. Please reply to this message if you need any assistance.`,
        signOff('Regards'),
      );
  }
}

/** Button label for an entry — says exactly what will happen. */
export function whatsappAction(status: EntryStatus, balance: number): string {
  return status === 'delivered' && balance > 0 ? 'Send payment reminder' : WHATSAPP_ACTION[status];
}

/** Button label for each status — says exactly what will happen. */
export const WHATSAPP_ACTION: Record<EntryStatus, string> = {
  in_progress: 'Send update',
  ready: 'Tell customer it’s ready',
  delivered: 'Send thank you',
};
