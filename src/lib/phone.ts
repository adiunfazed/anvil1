/**
 * Phone number handling. Numbers are stored in E.164 form (e.g. +919876543210).
 * Indian numbers are the default: a bare 10-digit mobile number gets +91.
 */

export type PhoneResult =
  | { ok: true; e164: string }
  | { ok: false; error: string };

const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

export function normalizePhone(input: string | null | undefined): PhoneResult {
  const raw = (input ?? '').trim();
  if (!raw) return { ok: false, error: 'Enter a phone number.' };

  if (/[^\d\s+().-]/.test(raw)) {
    return { ok: false, error: 'Use digits only, for example 98765 43210.' };
  }

  const hasPlus = raw.startsWith('+');
  let digits = raw.replace(/\D/g, '');

  // International prefix written as 00
  let international = hasPlus;
  if (!hasPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
    international = true;
  }

  if (international) {
    if (digits.startsWith('91')) {
      const local = digits.slice(2);
      if (INDIAN_MOBILE.test(local)) return { ok: true, e164: `+91${local}` };
      return { ok: false, error: 'Indian mobile numbers have 10 digits and start with 6, 7, 8 or 9.' };
    }
    const e164 = `+${digits}`;
    if (E164.test(e164)) return { ok: true, e164 };
    return { ok: false, error: 'This international number looks incomplete.' };
  }

  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);

  if (INDIAN_MOBILE.test(digits)) return { ok: true, e164: `+91${digits}` };
  if (digits.length < 10) return { ok: false, error: 'Mobile numbers have 10 digits.' };
  if (digits.length === 10) {
    return { ok: false, error: 'Indian mobile numbers start with 6, 7, 8 or 9. Add the country code for other countries.' };
  }
  return { ok: false, error: 'This number has too many digits.' };
}

export function isValidE164(value: unknown): value is string {
  return typeof value === 'string' && E164.test(value);
}

/** Human-friendly display: +91 98765 43210 */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  if (/^\+91\d{10}$/.test(e164)) {
    return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`;
  }
  return e164;
}

/** Strip to digits for loose searching. */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}
