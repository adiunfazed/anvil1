import { Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Copy, Link2, PackageCheck, Pencil, Phone, Share, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCustomers, useReadyApp } from '../app/AppState';
import { CustomerAvatar, TierIcon } from '../components/customers';
import { customerIdFor, visitsLabel } from '../lib/customers';
import { useActivity, useEntry } from '../app/useEntry';
import { StatusTracker, WhatsAppIcon, WhatsAppLink } from '../components/entries';
import { NovaEmpty } from '../nova/NovaEmpty';
import { Button, ErrorState, STATUS_META, SkeletonRows, StatusPill, initials } from '../components/ui';
import type { Activity, Entry, EntryStatus } from '../data/types';
import { describeDue, formatDate, formatDateTime, parseLocalDate } from '../lib/format';
import { formatEntryId } from '../lib/ids';
import { formatPhone } from '../lib/phone';
import { formatINR } from '../lib/whatsapp';
import { balanceDue, METHOD_LABEL, paymentState } from '../lib/payments';
import { useEntryActions } from '../app/EntryActions';
import { useTracks } from '../app/Tracks';
import { useToast } from '../components/Toast';

function Back() {
  const navigate = useNavigate();
  const canGoBack = (window.history.state?.idx ?? 0) > 0;
  return (
    <Link
      to="/"
      className="back"
      onClick={(e) => {
        if (canGoBack) {
          e.preventDefault();
          navigate(-1);
        }
      }}
    >
      <ChevronLeft size={24} strokeWidth={2.4} aria-hidden="true" />
      Back
    </Link>
  );
}

export function EntryDetail() {
  const { id } = useParams();
  const { state, retry } = useEntry(id);

  if (state.status === 'loading') {
    return (
      <div className="page">
        <Back />
        <div className="group">
          <SkeletonRows rows={4} />
        </div>
      </div>
    );
  }
  if (state.status === 'error' || !state.data) {
    return (
      <div className="page">
        <Back />
        <div className="group">
          {state.status === 'error' ? (
            <ErrorState text={state.error} onRetry={retry} />
          ) : (
            <NovaEmpty mood="confused" icon={CircleAlert} text="This entry isn’t here any more. It may have been deleted." />
          )}
        </div>
      </div>
    );
  }
  return <Detail entry={state.data} />;
}

function Detail({ entry }: { entry: Entry }) {
  const { shop } = useReadyApp();
  const navigate = useNavigate();
  const { items: activity } = useActivity(entry.id);
  const { byPhone } = useCustomers();
  const customer = byPhone.get(entry.customerPhone);
  const actions = useEntryActions();
  const mine = actions.busy?.id === entry.id ? actions.busy : null;
  const pending: EntryStatus | null = mine?.status ?? null;
  const setStatus = (next: EntryStatus) => actions.changeStatus(entry, next);
  const owed = balanceDue(entry);

  function remove() {
    actions.remove(entry);
    // back to where you came from; the entry is gone from there too (Undo brings it back)
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate('/', { replace: true });
  }

  const expected = parseLocalDate(entry.expectedCompletionDate);
  const due = entry.status === 'in_progress' ? describeDue(entry.expectedCompletionDate) : null;
  const deliveredAt = entry.status === 'delivered' ? activity?.find((a) => a.newStatus === 'delivered')?.timestamp : null;

  return (
    <div className="page">
      <Back />

      <header className="hero">
        <span className="avatar avatar--lg" aria-hidden="true">
          {initials(entry.customerName)}
        </span>
        <h1 className="hero__name">{entry.customerName}</h1>
        <p className="hero__meta">{[entry.itemName, entry.brandModel].filter(Boolean).join(' · ')}</p>
        <StatusPill status={entry.status} />
      </header>

      <div className="actions">
        {entry.status === 'ready' ? (
          <button type="button" className="action action--whatsapp" onClick={() => actions.openReadyMessage(entry)}>
            <WhatsAppIcon size={22} /> WhatsApp
          </button>
        ) : (
          <WhatsAppLink entry={entry} shop={shop} className="action action--whatsapp">
            {() => <><WhatsAppIcon size={22} /> WhatsApp</>}
          </WhatsAppLink>
        )}
        <a href={`tel:${entry.customerPhone}`} className="action touch-only">
          <Phone size={22} strokeWidth={2.2} aria-hidden="true" />
          Call
        </a>
        <Link to={`/entries/${entry.id}/edit`} className="action">
          <Pencil size={22} strokeWidth={2.2} aria-hidden="true" />
          Edit
        </Link>
      </div>

      <section className="group tracker-card" aria-label="Status">
        <StatusTracker value={entry.status} onChange={setStatus} pending={pending} />
        {entry.status === 'in_progress' && (
          <Button variant="primary" size="lg" block icon={CircleCheck} loading={pending === 'ready'} disabled={!!pending} onClick={() => setStatus('ready')}>
            Mark as Ready
          </Button>
        )}
        {entry.status === 'ready' && (
          <div className="stack gap-2">
            <button type="button" className="btn btn--whatsapp btn--lg btn--block" onClick={() => actions.openReadyMessage(entry)}>
              <WhatsAppIcon /> Tell customer it’s ready
            </button>
            <Button variant="secondary" size="lg" block icon={PackageCheck} loading={pending === 'delivered'} disabled={!!pending} onClick={() => setStatus('delivered')}>
              Mark as Delivered
            </Button>
          </div>
        )}
        {entry.status === 'delivered' &&
          (owed > 0 ? (
            <div className="stack gap-2">
              <p className="muted" style={{ textAlign: 'center', fontSize: 15 }}>
                Given back{deliveredAt ? ` on ${formatDate(deliveredAt)}` : ''}. {formatINR(owed)} is still due.
              </p>
              <WhatsAppLink entry={entry} shop={shop} className="btn btn--secondary btn--lg btn--block">
                {(label) => (
                  <>
                    <WhatsAppIcon />
                    {label}
                  </>
                )}
              </WhatsAppLink>
            </div>
          ) : (
            <p className="muted" style={{ textAlign: 'center', fontSize: 15 }}>
              Given back{deliveredAt ? ` on ${formatDate(deliveredAt)}` : ''}. All done.
            </p>
          ))}
      </section>

      <section className="section" aria-label="Details">
        <ul className="group">
          <li>
            <Link to={`/customers/${customerIdFor(entry.customerPhone)}`} className="row">
              {customer ? <CustomerAvatar customer={customer} /> : null}
              <span className="row__body">
                <span className="row__title row__title--strong">{customer?.name ?? entry.customerName}</span>
                <span className="row__sub">{customer ? `${visitsLabel(customer.visitCount)} · see all` : 'See customer'}</span>
              </span>
              {customer && <TierIcon visits={customer.visitCount} />}
              <ChevronRight size={18} className="row__chev" aria-hidden="true" />
            </Link>
          </li>
          <DetailRow label="Phone">
            <a href={`tel:${entry.customerPhone}`} className="inline-link tabular">
              {formatPhone(entry.customerPhone)}
            </a>
          </DetailRow>
          <DetailRow label="Problem">{entry.issueDescription}</DetailRow>
          <DetailRow label="Came with">{entry.accessories}</DetailRow>
          <PaymentRow entry={entry} busy={!!mine?.paying} onMarkPaid={() => actions.markPaid(entry)} />
          <DetailRow label="Ready by">
            {expected ? (
              <>
                {formatDate(expected)}
                {due?.overdue && <span style={{ color: 'var(--danger)' }}> · late</span>}
              </>
            ) : null}
          </DetailRow>
          <DetailRow label="Received">{formatDateTime(entry.createdAt)}</DetailRow>
          <DetailRow label="Entry no.">
            <span className="mono">{formatEntryId(entry.entryId)}</span>
          </DetailRow>
          <StatusLinkRow entry={entry} />
        </ul>
        {entry.internalNotes && (
          <>
            <p className="group-label" style={{ marginTop: 16 }}>
              Notes · only you see these
            </p>
            <div className="group">
              <p className="row" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {entry.internalNotes}
              </p>
            </div>
          </>
        )}
      </section>

      {activity && activity.length > 0 && (
        <section className="section" aria-labelledby="history-title">
          <p className="group-label" id="history-title">
            History
          </p>
          <ul className="group group--icons">
            {activity.map((a) => (
              <HistoryRow key={a.id} item={a} />
            ))}
          </ul>
        </section>
      )}

      <div className="group">
        <button type="button" className="row row--danger" onClick={remove}>
          <Trash2 size={18} aria-hidden="true" />
          Delete Entry
        </button>
      </div>
    </div>
  );
}

/** The customer's status page: share or copy its link. */
function StatusLinkRow({ entry }: { entry: Entry }) {
  const { available, linkFor } = useTracks();
  const { session } = useReadyApp();
  const toast = useToast();
  const link = linkFor(entry);
  if (available === false) {
    // only the host can publish rules, so only the host is told about it
    return session.isAdmin ? (
      <li className="row row--detail">
        <span className="row__label">Status link</span>
        <span className="row__sub">Publish the latest firestore.rules in Firebase to turn status links on.</span>
      </li>
    ) : null;
  }
  if (!link) return null;
  const canShare = typeof navigator.share === 'function';
  async function share() {
    try {
      await navigator.share({ title: `${entry.itemName} · status`, url: link! });
    } catch {
      // closed the share sheet
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link!);
      toast.show({ title: 'Link copied', text: 'The customer can check the status any time.' });
    } catch {
      toast.show({ tone: 'error', title: 'Couldn’t copy', text: link! });
    }
  }
  return (
    <li className="row row--detail row--link">
      <span className="row__payment-text">
        <span className="row__label">Status link</span>
        <span className="row__text row__link-text">
          <Link2 size={15} strokeWidth={2.4} aria-hidden="true" />
          Customer’s status page
        </span>
        <span className="row__sub">Opens without sign-in. Updates by itself.</span>
      </span>
      <span className="row__link-actions">
        <button type="button" className="btn btn--secondary btn--sm btn--icon" aria-label="Copy status link" onClick={() => void copy()}>
          <Copy size={16} strokeWidth={2.3} aria-hidden="true" />
        </button>
        {canShare && (
          <button type="button" className="btn btn--secondary btn--sm btn--icon" aria-label="Share status link" onClick={() => void share()}>
            <Share size={16} strokeWidth={2.3} aria-hidden="true" />
          </button>
        )}
      </span>
    </li>
  );
}

/** Price, what's been paid and what's due, in one row. */
function PaymentRow({ entry, busy, onMarkPaid }: { entry: Entry; busy: boolean; onMarkPaid: () => void }) {
  const p = paymentState(entry);
  if (p.kind === 'no-price') return null;
  const detail =
    p.kind === 'due'
      ? [`Price ${formatINR(p.price)}`, p.paid > 0 ? `${formatINR(p.paid)} paid` : ''].filter(Boolean).join(' · ')
      : [formatINR(p.price), p.method ? METHOD_LABEL[p.method] : '', p.paidAt ? formatDate(p.paidAt) : ''].filter(Boolean).join(' · ');
  return (
    <li className="row row--detail row--payment">
      <span className="row__payment-text">
        <span className="row__label">Payment</span>
        {p.kind === 'due' ? (
          <span className="row__text payment-due tabular">{formatINR(p.balance)} due</span>
        ) : (
          <span className="row__text payment-paid">
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            Paid in full
          </span>
        )}
        <span className="row__sub tabular">{detail}</span>
      </span>
      {p.kind === 'due' && (
        <Button size="sm" variant="secondary" loading={busy} onClick={onMarkPaid}>
          Mark paid
        </Button>
      )}
    </li>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === '') return null;
  return (
    <li className="row row--detail">
      <span className="row__label">{label}</span>
      <span className="row__text">{children}</span>
    </li>
  );
}

function HistoryRow({ item }: { item: Activity }) {
  const Icon = STATUS_META[item.newStatus].icon;
  const title = item.action === 'created' ? 'Received' : `Marked ${STATUS_META[item.newStatus].label}`;
  return (
    <li className="row" style={{ minHeight: 48 }}>
      <span className={`status-disc status-disc--${item.newStatus}`} style={{ width: 32, height: 32 }} aria-hidden="true">
        <Icon size={15} strokeWidth={2.3} />
      </span>
      <span className="row__body">
        <span className="row__title" style={{ fontSize: 15 }}>
          {title}
        </span>
      </span>
      <span className="row__time">{formatDateTime(item.timestamp)}</span>
    </li>
  );
}
