/**
 * Short, unambiguous entry IDs (no 0/O, 1/I/L). 8 characters from a
 * 31-symbol alphabet gives ~8.5e11 combinations per shop. Uniqueness is also
 * guaranteed server-side: the Security Rules reject creating an entry whose
 * ID already exists.
 */
export const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ID_LENGTH = 8;
const ID_PATTERN = new RegExp(`^[${ID_ALPHABET}]{${ID_LENGTH}}$`);

export function generateEntryId(): string {
  const bytes = new Uint8Array(ID_LENGTH);
  crypto.getRandomValues(bytes);
  let id = '';
  for (const b of bytes) id += ID_ALPHABET[b % ID_ALPHABET.length];
  return id;
}

/** Accepts "#k7q2 m9xa", "K7Q2M9XA" etc. Returns the canonical ID or null. */
export function parseEntryId(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '').replace(/[\s-]/g, '').toUpperCase();
  return ID_PATTERN.test(cleaned) ? cleaned : null;
}

export function formatEntryId(id: string): string {
  return `#${id}`;
}
