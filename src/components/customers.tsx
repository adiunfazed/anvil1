import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Customer, Entry } from '../data/types';
import { TIERS, tierFor, visitsLabel } from '../lib/customers';
import { formatDate, formatRelative } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { STATUS_META, StatusDisc, initials } from './ui';

/** Small coloured icon for the customer's visit tier (none for first-timers). */
export function TierIcon({ visits, size = 14 }: { visits: number; size?: number }) {
  const tier = tierFor(visits);
  const Icon = TIERS[tier].icon;
  if (!Icon) return null;
  return (
    <span className={`tier tier--${tier}`} title={TIERS[tier].label} aria-label={TIERS[tier].label}>
      <Icon size={size} strokeWidth={2.4} aria-hidden="true" />
    </span>
  );
}

export function CustomerAvatar({ customer, large }: { customer: Pick<Customer, 'name' | 'visitCount'>; large?: boolean }) {
  return (
    <span className={`avatar avatar--tier-${tierFor(customer.visitCount)}${large ? ' avatar--lg' : ''}`} aria-hidden="true">
      {initials(customer.name)}
    </span>
  );
}

export function CustomerRow({ customer, rank }: { customer: Customer; rank?: number }) {
  return (
    <Link to={`/customers/${customer.id}`} className="row">
      <CustomerAvatar customer={customer} />
      <span className="row__body">
        <span className="row__title row__title--strong">{customer.name}</span>
        <span className="row__sub tabular">{formatPhone(customer.phone)}</span>
      </span>
      <span className="row__trail">
        <span className="visits">
          <TierIcon visits={customer.visitCount} />
          {visitsLabel(customer.visitCount)}
        </span>
        <span className="row__time">{rank ? `#${rank}` : formatRelative(customer.lastVisitAt)}</span>
      </span>
      <ChevronRight size={18} className="row__chev" aria-hidden="true" />
    </Link>
  );
}

/** One visit in a customer's history: the item is the headline. */
export function VisitRow({ entry }: { entry: Entry }) {
  const title = [entry.itemName, entry.brandModel].filter(Boolean).join(' · ');
  const sub = [formatDate(entry.createdAt), entry.issueDescription].filter(Boolean).join(' · ');
  return (
    <Link to={`/entries/${entry.id}`} className="row">
      <StatusDisc status={entry.status} />
      <span className="row__body">
        <span className="row__title row__title--strong">{title}</span>
        <span className="row__sub">{sub}</span>
      </span>
      <span className={`status-word status-word--${entry.status}`}>{STATUS_META[entry.status].label}</span>
      <ChevronRight size={18} className="row__chev" aria-hidden="true" />
    </Link>
  );
}

/** Distinct items a customer has brought before, newest first. */
export function pastItems(entries: Entry[], max = 4): { itemName: string; brandModel: string | null }[] {
  const seen = new Set<string>();
  const out: { itemName: string; brandModel: string | null }[] = [];
  for (const e of entries) {
    const key = `${e.itemName.trim().toLowerCase()}|${(e.brandModel ?? '').trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ itemName: e.itemName, brandModel: e.brandModel });
    if (out.length >= max) break;
  }
  return out;
}
