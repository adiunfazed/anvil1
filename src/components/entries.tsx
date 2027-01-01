import { Check, ChevronRight, MessageCircle, Search, X } from 'lucide-react';
import { forwardRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Entry, EntryStatus, Shop } from '../data/types';
import { describeDue, formatRelative } from '../lib/format';
import { formatINR } from '../lib/whatsapp';
import { whatsappFor } from './whatsappFor';
import { useEntryActions } from '../app/EntryActions';
import { useLongPress } from '../app/useLongPress';
import { balanceDue } from '../lib/payments';
import { useToast } from './Toast';
import { useReadyApp } from '../app/AppState';
import { STATUS_META, StatusDisc } from './ui';
import { novaEmit } from '../nova/live';
import { canSendCard } from '../app/whatsappSend';

// ---------- List ----------
export function EntryRow({ entry, menu = true }: { entry: Entry; menu?: boolean }) {
  const due = entry.status === 'in_progress' ? describeDue(entry.expectedCompletionDate) : null;
  // given back but not paid: the one money state worth showing in a list
  const owed = entry.status === 'delivered' ? balanceDue(entry) : 0;
  const meta = [entry.itemName, entry.brandModel].filter(Boolean).join(' · ');
  return menu ? (
    <MenuRow entry={entry}>
      <RowInner entry={entry} due={due} owed={owed} meta={meta} />
    </MenuRow>
  ) : (
    <Link to={`/entries/${entry.id}`} className="row">
      <RowInner entry={entry} due={due} owed={owed} meta={meta} />
    </Link>
  );
}

function MenuRow({ entry, children }: { entry: Entry; children: ReactNode }) {
  const { openMenu } = useEntryActions();
  const press = useLongPress<HTMLAnchorElement>(() => openMenu(entry));
  return (
    <Link to={`/entries/${entry.id}`} className="row row--menu" {...press}>
      {children}
    </Link>
  );
}

function RowInner({ entry, due, owed, meta }: { entry: Entry; due: ReturnType<typeof describeDue>; owed: number; meta: string }) {
  return (
    <>
      <StatusDisc status={entry.status} />
      <span className="row__body">
        <span className="row__title row__title--strong">{entry.customerName}</span>
        <span className="row__sub">{meta}</span>
      </span>
      <span className="row__trail">
        <span className={`status-word status-word--${entry.status}`}>{STATUS_META[entry.status].label}</span>
        {owed > 0 ? (
          <span className="row__time row__time--owed">{formatINR(owed)} due</span>
        ) : (
          <span className="row__time" style={due?.overdue ? { color: 'var(--danger)' } : undefined}>
            {due ? due.label : formatRelative(entry.updatedAt)}
          </span>
        )}
      </span>
      <ChevronRight size={18} className="row__chev" aria-hidden="true" />
    </>
  );
}

export function EntryList({ entries }: { entries: Entry[] }) {
  return (
    <ul className="group group--icons">
      {entries.map((e) => (
        <li key={e.id}>
          <EntryRow entry={e} />
        </li>
      ))}
    </ul>
  );
}

// ---------- Search ----------
interface SearchFieldProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  busy?: boolean;
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onChange, placeholder = 'Search name, phone or item', busy },
  ref,
) {
  return (
    <div className="search" role="search">
      <Search size={17} strokeWidth={2.4} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        aria-label="Search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      {value &&
        (busy ? (
          <span className="search__clear" aria-hidden="true">
            <span className="spinner" style={{ width: 14, height: 14 }} />
          </span>
        ) : (
          <button type="button" className="search__clear" aria-label="Clear search" onClick={() => onChange('')}>
            <X size={16} strokeWidth={2.6} aria-hidden="true" />
          </button>
        ))}
    </div>
  );
});

// ---------- Status tracker ----------
const ORDER: EntryStatus[] = ['in_progress', 'ready', 'delivered'];

/**
 * Three steps on a line. Tapping a step moves the entry there; finished steps
 * show a tick. The big "next step" button lives with it in the detail page.
 */
export function StatusTracker({
  value,
  onChange,
  pending,
}: {
  value: EntryStatus;
  onChange: (s: EntryStatus) => void;
  pending?: EntryStatus | null;
}) {
  const current = ORDER.indexOf(value);
  return (
    <ol className="tracker" aria-label="Status">
      <span className="tracker__line" aria-hidden="true">
        <span className="tracker__fill" style={{ width: `${current * 50}%` }} />
      </span>
      {ORDER.map((s, i) => {
        const { label, icon: Icon } = STATUS_META[s];
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        return (
          <li key={s} style={{ display: 'flex' }}>
            <button
              type="button"
              className="tracker__step"
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
              aria-label={state === 'current' ? `${label} (current)` : `Change to ${label}`}
              disabled={!!pending || state === 'current'}
              onClick={() => onChange(s)}
            >
              <span className="tracker__dot">
                {pending === s ? (
                  <span className="spinner" style={{ width: 16, height: 16 }} />
                ) : state === 'done' ? (
                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                ) : (
                  <Icon size={17} strokeWidth={2.3} aria-hidden="true" />
                )}
              </span>
              {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- WhatsApp ----------
/**
 * A real link to WhatsApp (so pop-up blockers never interfere). The message is
 * written for this customer and status, and WhatsApp opens straight in their
 * chat; the owner presses Send there.
 */
export function WhatsAppLink({
  entry,
  shop,
  className,
  children,
}: {
  entry: Entry;
  shop: Shop;
  className: string;
  children: (label: string) => ReactNode;
}) {
  const toast = useToast();
  const { backend, session } = useReadyApp();
  const { openSend } = useEntryActions();
  const { link, label, pay } = whatsappFor(entry, shop);
  if (!link.ok) {
    return (
      <button type="button" className={className} onClick={() => toast.show({ tone: 'error', title: link.error })}>
        {children(label)}
      </button>
    );
  }
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        // Money due: choose "Message with QR card" or "Message only" first.
        if (pay && canSendCard()) {
          e.preventDefault();
          openSend(entry);
          return;
        }
        toast.show({ tone: 'info', title: 'Opening WhatsApp', text: 'Tap Send there to deliver it.' });
        void backend.recordUsage(session.uid, { whatsapp: 1 });
        novaEmit({ type: 'whatsapp', name: entry.customerName });
      }}
    >
      {children(label)}
    </a>
  );
}

export function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return <MessageCircle size={size} strokeWidth={2.2} aria-hidden="true" />;
}
