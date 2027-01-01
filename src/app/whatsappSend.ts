/**
 * Sending a message to a customer.
 *
 * The WhatsApp buttons always open the customer's own chat with the message
 * typed in (its pay link opens the QR page). "Send QR card" in the long-press
 * menu sends the payment card (a picture with the QR code) with the message
 * through the phone's share sheet: WhatsApp lets a website choose the chat for
 * text, but not for a picture.
 */
import type { Entry, Shop } from '../data/types';
import { whatsappFor } from '../components/whatsappFor';

const cards = new Map<string, Promise<File>>();

const coarse = () => {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

/** Phones that can share a picture with text (Android Chrome, iPhone Safari). */
export function canSendCard(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare || !coarse()) return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })], text: 'x' });
  } catch {
    return false;
  }
}

function cardKey(w: ReturnType<typeof whatsappFor>): string | null {
  return w.pay ? `${w.pay.upiId}|${w.pay.payee}|${w.pay.amount}|${w.pay.entryId}|${w.item}` : null;
}

/** Starts drawing the card early, so sharing happens straight from the tap. */
export function prepareCard(entry: Entry, shop: Shop): void {
  const w = whatsappFor(entry, shop);
  const key = cardKey(w);
  if (!key || !w.pay || cards.has(key) || !canSendCard()) return;
  const pay = w.pay;
  const p = import('../lib/payCard').then((m) => m.payCardFile({ ...pay, item: w.item }));
  p.catch(() => cards.delete(key));
  cards.set(key, p);
}

export type SendResult = 'card' | 'link' | 'cancelled' | 'error';

export async function sendCard(entry: Entry, shop: Shop): Promise<SendResult> {
  const w = whatsappFor(entry, shop);
  const key = cardKey(w);
  if (!key || !w.pay) return 'error';
  if (!cards.has(key)) prepareCard(entry, shop);
  try {
    const file = await cards.get(key)!;
    await navigator.share({ files: [file], text: w.message });
    return 'card';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    return 'error';
  }
}
