import type { Entry } from '../data/types';
import { phoneDigits } from './phone';

function normalizeText(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
}

/**
 * Matches an entry against a free-text query: customer name, item, brand /
 * model, entry ID or phone number. Every word in the query must match.
 */
export function matchesEntry(entry: Entry, rawQuery: string): boolean {
  const query = normalizeText(rawQuery).replace(/^#/, '');
  if (!query) return true;

  const digits = phoneDigits(query);
  const isMostlyDigits = digits.length >= 3 && digits.length >= query.replace(/[\s+()-]/g, '').length;
  if (isMostlyDigits) {
    const phone = phoneDigits(entry.customerPhone);
    const local = phone.startsWith('91') ? phone.slice(2) : phone;
    const q = digits.length > 10 && digits.startsWith('91') ? digits.slice(2) : digits.replace(/^0/, '');
    if (phone.includes(q) || local.includes(q)) return true;
  }

  const haystack = normalizeText(
    [entry.customerName, entry.itemName, entry.brandModel ?? '', entry.entryId, entry.accessories ?? ''].join(' '),
  );
  return query.split(/\s+/).every((word) => haystack.includes(word));
}

export function sortByUpdated(list: Entry[]): Entry[] {
  return [...list].sort((a, b) => (b.updatedAt?.getTime() ?? Infinity) - (a.updatedAt?.getTime() ?? Infinity));
}

export function uniqueById(list: Entry[]): Entry[] {
  const seen = new Map<string, Entry>();
  for (const e of list) if (!seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()];
}
