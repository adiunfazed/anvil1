/**
 * Money due: everything already given back but not fully paid, oldest first, with a WhatsApp
 * reminder for each. "Remind next" walks down the list one tap at a time (WhatsApp needs a tap
 * for every chat), and each row remembers that it was reminded today on this device.
 */
import { Check, ChevronLeft, CircleCheck, MessageCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useEntries, useReadyApp } from '../app/AppState';
import { whatsappFor } from '../components/whatsappFor';
import { useToast } from '../components/Toast';
import { initials } from '../components/ui';
import type { Entry } from '../data/types';
import { formatRelative, todayISO } from '../lib/format';
import { balanceDue } from '../lib/payments';
import { owedEntries } from '../lib/dues';
import { formatINR } from '../lib/whatsapp';
import { NovaEmpty } from '../nova/NovaEmpty';
import { novaEmit } from '../nova/live';

const KEY = 'rupya:reminded';
type Reminded = Record<string, string>; // entry id → day reminded

function readReminded(): Reminded {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Reminded) : {};
  } catch {
    return {};
  }
}
function saveReminded(r: Reminded) {
  try {
    // keep only the last few weeks
    const cutoff = todayISO(new Date(Date.now() - 30 * 86400000));
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(r).filter(([, d]) => d >= cutoff))));
  } catch {
    // storage blocked: reminders still open, they just aren't ticked off
  }
}

export function Dues() {
  const { shop, backend } = useReadyApp();
  const { delivered, hasMoreDelivered, loading } = useEntries();
  const navigate = useNavigate();
  const toast = useToast();
  const [older, setOlder] = useState<Entry[] | null>(null);
  const [reminded, setReminded] = useState<Reminded>(readReminded);
  const today = todayISO();

  // Only the latest deliveries are loaded; when there are more, look through all of them once.
  useEffect(() => {
    if (!hasMoreDelivered || older || !navigator.onLine) return;
    let live = true;
    backend
      .exportEntries(shop.id)
      .then((all) => live && setOlder(all.filter((e) => e.status === 'delivered')))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hasMoreDelivered, older, backend, shop.id]);

  const owed = useMemo(() => {
    const seen = new Map<string, Entry>();
    for (const e of older ?? []) seen.set(e.id, e);
    for (const e of delivered) seen.set(e.id, e); // live copies win
    return owedEntries([...seen.values()]);
  }, [delivered, older]);
  const total = owed.reduce((n, e) => n + balanceDue(e), 0);
  const people = new Set(owed.map((e) => e.customerPhone)).size;
  const left = owed.filter((e) => reminded[e.id] !== today);

  function remind(e: Entry) {
    const next = { ...reminded, [e.id]: today };
    setReminded(next);
    saveReminded(next);
    void backend.recordUsage(shop.ownerUid, { whatsapp: 1 });
    novaEmit({ type: 'whatsapp', name: e.customerName });
  }

  return (
    <div className="page">
      <Link
        to="/"
        className="back"
        onClick={(ev) => {
          if ((window.history.state?.idx ?? 0) > 0) {
            ev.preventDefault();
            navigate(-1);
          }
        }}
      >
        <ChevronLeft size={24} strokeWidth={2.4} aria-hidden="true" />
        Back
      </Link>
      <header className="page-header">
        <div className="page-header__text">
          <h1 className="large-title">Money due</h1>
          {!loading && owed.length > 0 && (
            <p className="page-subtitle">
              <span className="tabular">{formatINR(total)}</span> from {people === 1 ? '1 customer' : `${people} customers`}
            </p>
          )}
        </div>
      </header>

      {loading ? null : owed.length === 0 ? (
        <div className="group">
          <NovaEmpty mood="proud" icon={CircleCheck} text="Nobody owes you anything. Every delivered item is paid for." />
        </div>
      ) : (
        <>
          <NextReminder entry={left[0] ?? null} count={left.length} onSent={remind} />
          <ul className="group group--icons dues">
            {owed.map((e) => {
              const done = reminded[e.id] === today;
              const w = whatsappFor(e, shop);
              return (
                <li key={e.id} className={`dues__row${done ? ' is-done' : ''}`}>
                  <Link to={`/entries/${e.id}`} className="dues__main">
                    <span className="avatar" aria-hidden="true">
                      {initials(e.customerName)}
                    </span>
                    <span className="row__body">
                      <span className="row__title row__title--strong">{e.customerName}</span>
                      <span className="row__sub">
                        {[e.itemName, e.brandModel].filter(Boolean).join(' · ')} · {formatRelative(e.updatedAt)}
                      </span>
                    </span>
                    <span className="dues__amount tabular">{formatINR(balanceDue(e))}</span>
                  </Link>
                  {w.link.ok ? (
                    <a
                      href={w.link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`dues__remind${done ? ' is-done' : ''}`}
                      aria-label={done ? `Reminded ${e.customerName} today. Remind again` : `Remind ${e.customerName} on WhatsApp`}
                      onClick={() => remind(e)}
                    >
                      {done ? <Check size={18} strokeWidth={2.8} aria-hidden="true" /> : <MessageCircle size={18} strokeWidth={2.3} aria-hidden="true" />}
                      <span>{done ? 'Sent' : 'Remind'}</span>
                    </a>
                  ) : (
                    <button type="button" className="dues__remind" onClick={() => toast.show({ tone: 'error', title: w.link.ok ? '' : w.link.error })}>
                      <MessageCircle size={18} strokeWidth={2.3} aria-hidden="true" />
                      <span>Remind</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="footnote">Each reminder opens WhatsApp with the amount and, if you’ve added a UPI ID, a link to pay. Press Send there.</p>
        </>
      )}
    </div>
  );
}

/** The one big button: remind the next person who hasn't been reminded today. */
function NextReminder({ entry, count, onSent }: { entry: Entry | null; count: number; onSent: (e: Entry) => void }) {
  const { shop } = useReadyApp();
  if (!entry) {
    return (
      <p className="dues__all">
        <CircleCheck size={18} strokeWidth={2.4} aria-hidden="true" />
        Everyone has been reminded today.
      </p>
    );
  }
  const w = whatsappFor(entry, shop);
  if (!w.link.ok) return null;
  return (
    <a href={w.link.url} target="_blank" rel="noopener noreferrer" className="btn btn--whatsapp btn--lg btn--block dues__next" onClick={() => onSent(entry)}>
      <MessageCircle size={21} strokeWidth={2.3} aria-hidden="true" />
      {count > 1 ? `Remind ${entry.customerName.split(/\s+/)[0]} · ${count} left` : `Remind ${entry.customerName.split(/\s+/)[0]}`}
    </a>
  );
}
