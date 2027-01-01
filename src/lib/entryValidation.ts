import type { EntryInput } from '../data/types';
import { normalizePhone } from './phone';

export interface FormValues {
  customerName: string;
  customerPhone: string;
  itemName: string;
  brandModel: string;
  issueDescription: string;
  accessories: string;
  estimatedCost: string;
  /** Paid so far (an advance when creating). */
  amountPaid: string;
  expectedCompletionDate: string;
  internalNotes: string;
}
export type Errors = Partial<Record<keyof FormValues, string>>;

export const EMPTY: FormValues = {
  customerName: '',
  customerPhone: '',
  itemName: '',
  brandModel: '',
  issueDescription: '',
  accessories: '',
  estimatedCost: '',
  amountPaid: '',
  expectedCompletionDate: '',
  internalNotes: '',
};

/** An optional rupee amount: "", "1500", "₹1,500" or "1500.50". */
function rupees(raw: string, key: 'estimatedCost' | 'amountPaid', errors: Errors): number | null {
  const s = raw.replace(/[₹,\s]/g, '');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) errors[key] = 'Enter an amount in rupees, like 1500.';
  else if (n > 10_000_000) errors[key] = 'That amount looks too large.';
  else return Math.round(n * 100) / 100;
  return null;
}

export function validateEntry(v: FormValues): { errors: Errors; input: EntryInput | null } {
  const errors: Errors = {};
  if (!v.customerName.trim()) errors.customerName = 'Enter the customer’s name.';
  else if (v.customerName.trim().length > 80) errors.customerName = 'Keep it under 80 characters.';

  const phone = normalizePhone(v.customerPhone);
  if (!phone.ok) errors.customerPhone = phone.error;

  if (!v.itemName.trim()) errors.itemName = 'Choose the device (or tap Other and type it).';
  else if (v.itemName.trim().length > 80) errors.itemName = 'Keep it under 80 characters.';

  if (v.brandModel.trim().length > 80) errors.brandModel = 'Keep it under 80 characters.';
  if (v.issueDescription.trim().length > 1000) errors.issueDescription = 'Keep it under 1,000 characters.';
  if (v.accessories.trim().length > 300) errors.accessories = 'Keep it under 300 characters.';
  if (v.internalNotes.trim().length > 2000) errors.internalNotes = 'Keep it under 2,000 characters.';

  const cost = rupees(v.estimatedCost, 'estimatedCost', errors);
  const paid = rupees(v.amountPaid, 'amountPaid', errors) ?? 0;
  if (!errors.amountPaid && !errors.estimatedCost && paid > 0) {
    if (cost == null || cost <= 0) errors.amountPaid = 'Add the price first.';
    else if (paid > cost) errors.amountPaid = 'This is more than the price.';
  }

  if (v.expectedCompletionDate && !/^\d{4}-\d{2}-\d{2}$/.test(v.expectedCompletionDate)) {
    errors.expectedCompletionDate = 'Choose a valid date.';
  }

  if (Object.keys(errors).length || !phone.ok) return { errors, input: null };
  return {
    errors,
    input: {
      customerName: v.customerName.trim(),
      customerPhone: phone.e164,
      itemName: v.itemName.trim(),
      brandModel: v.brandModel.trim() || null,
      issueDescription: v.issueDescription.trim() || null,
      accessories: v.accessories.trim() || null,
      estimatedCost: cost,
      amountPaid: cost != null && cost > 0 ? paid : 0,
      expectedCompletionDate: v.expectedCompletionDate || null,
      internalNotes: v.internalNotes.trim() || null,
    },
  };
}

