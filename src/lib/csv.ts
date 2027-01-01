import type { Entry } from '../data/types';
import { formatPhone } from './phone';
import { balanceDue, METHOD_LABEL } from './payments';

const STATUS_LABEL = { in_progress: 'In Progress', ready: 'Ready', delivered: 'Delivered' } as const;

/**
 * Escape one CSV cell. Cells that a spreadsheet would treat as a formula
 * (=, +, -, @ at the start) are prefixed with an apostrophe — except plain
 * numbers and phone numbers, which are safe.
 */
export function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s.]+$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const iso = (d: Date | null) => (d ? d.toISOString().replace('T', ' ').slice(0, 16) : '');

export function entriesToCsv(entries: Entry[]): string {
  const header = [
    'Entry ID', 'Status', 'Customer name', 'Customer phone', 'Item', 'Brand / model', 'Issue / work',
    'Accessories', 'Price (INR)', 'Paid (INR)', 'Due (INR)', 'Paid by', 'Paid in full (UTC)', 'Expected by', 'Internal notes',
    'Created (UTC)', 'Updated (UTC)',
  ];
  const rows = entries.map((e) => [
    e.entryId, STATUS_LABEL[e.status], e.customerName, formatPhone(e.customerPhone), e.itemName, e.brandModel,
    e.issueDescription, e.accessories, e.estimatedCost, e.estimatedCost ? e.amountPaid : null, e.estimatedCost ? balanceDue(e) : null,
    e.paymentMethod ? METHOD_LABEL[e.paymentMethod] : null, iso(e.paidAt), e.expectedCompletionDate, e.internalNotes,
    iso(e.createdAt), iso(e.updatedAt),
  ]);
  // BOM so Excel opens UTF-8 (₹, Hindi names) correctly.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function downloadText(filename: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
