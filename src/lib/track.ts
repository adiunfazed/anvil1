/**
 * Status links: a page the customer opens from WhatsApp to see where their item is, without
 * signing in. Each link points at its own small public record (Firestore `track/{token}`) that
 * holds only what the page shows: the shop, the customer's first name, the item, the status, the
 * promised date and the money. The token is long and random, so a link can't be guessed, and the
 * record is copied from the entry whenever the entry changes. Nothing else in the shop is public.
 */
import type { Entry, EntryStatus, Shop } from '../data/types';
import { firstName, itemPhrase } from './whatsapp';

/** What the public record holds (the fields the status page shows). */
export interface TrackFields {
  owner: string; // shop owner's uid: only they can change or delete it
  entry: string; // entry number, shown on the page
  shop: string;
  phone: string; // the shop's phone, for "Call the shop"
  name: string; // customer's first name
  item: string;
  status: EntryStatus;
  readyBy: string | null; // YYYY-MM-DD
  price: number | null;
  paid: number;
  upi: string | null; // the shop's UPI ID, for the pay button
}

export interface TrackRecord extends TrackFields {
  token: string;
  updatedAt: Date | null;
}

const TOKEN_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const TOKEN_RE = /^[A-Za-z0-9]{24}$/; // same rule as firestore.rules

/** 24 random characters (about 139 bits): nobody finds a link by guessing. */
export function newTrackToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let out = '';
  // 256 is not a multiple of the alphabet size, so redraw the few values that would skew it
  for (let i = 0; i < bytes.length; i++) {
    let b = bytes[i];
    while (b >= 256 - (256 % TOKEN_CHARS.length)) b = crypto.getRandomValues(new Uint8Array(1))[0];
    out += TOKEN_CHARS[b % TOKEN_CHARS.length];
  }
  return out;
}

const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);

export function trackFieldsFor(entry: Entry, shop: Shop): TrackFields {
  const price = entry.estimatedCost != null && entry.estimatedCost > 0 ? entry.estimatedCost : null;
  return {
    owner: shop.ownerUid,
    entry: entry.entryId,
    shop: clip(shop.shopName, 80) || 'Shop',
    phone: shop.shopPhone,
    name: clip(firstName(entry.customerName), 40) || 'there',
    item: clip(itemPhrase(entry.itemName, entry.brandModel), 160) || 'Item',
    status: entry.status,
    readyBy: entry.expectedCompletionDate || null,
    price,
    paid: price ? Math.min(Math.max(0, entry.amountPaid || 0), price) : 0,
    upi: shop.upiId,
  };
}

/** True when the public record already says the same as the entry (no write needed). */
export function sameTrack(a: TrackFields, b: TrackFields): boolean {
  return (Object.keys(a) as (keyof TrackFields)[]).every((k) => a[k] === b[k]);
}

export function trackUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/s/?t=${token}`;
}

export function parseTrackToken(search: string): string | null {
  const t = new URLSearchParams(search).get('t') ?? '';
  return TOKEN_RE.test(t) ? t : null;
}
