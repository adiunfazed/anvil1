import { Crown, Repeat, Star, type LucideIcon } from 'lucide-react';

/**
 * A customer is identified by phone number (names can repeat, numbers can't).
 * The document ID is a one-way hash of the number, so the number never appears
 * in a web address, while the same number always maps to the same customer.
 */
export function customerIdFor(e164: string): string {
  // FNV-1a, 64-bit, as 16 hex characters.
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (const ch of e164.replace(/[^\d+]/g, '')) {
    h ^= BigInt(ch.charCodeAt(0));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export type Tier = 'new' | 'returning' | 'regular' | 'vip';

export const TIERS: Record<Tier, { label: string; icon: LucideIcon | null; min: number }> = {
  new: { label: 'New', icon: null, min: 1 },
  returning: { label: 'Returning', icon: Repeat, min: 2 },
  regular: { label: 'Regular', icon: Star, min: 5 },
  vip: { label: 'VIP', icon: Crown, min: 10 },
};

export function tierFor(visits: number): Tier {
  if (visits >= TIERS.vip.min) return 'vip';
  if (visits >= TIERS.regular.min) return 'regular';
  if (visits >= TIERS.returning.min) return 'returning';
  return 'new';
}

export function visitsLabel(n: number): string {
  return `${n} ${n === 1 ? 'visit' : 'visits'}`;
}
