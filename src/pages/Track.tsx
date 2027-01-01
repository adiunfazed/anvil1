/**
 * The page behind status links ("Check the status any time" in WhatsApp updates). Public: the
 * customer isn't signed in. It reads one small record by its random token and shows where the
 * item is, when it should be ready, what's left to pay (with the shop's UPI pay page), and a way
 * to call the shop. It refreshes when the customer comes back to it.
 */
import { CircleCheck, Hourglass, Package, Phone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DEMO_MODE } from '../config';
import { formatPhone } from '../lib/phone';
import { payPageUrl } from '../lib/payments';
import { parseTrackToken, type TrackRecord } from '../lib/track';
import { formatINR } from '../lib/whatsapp';

type Load = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error' } | { kind: 'ok'; t: TrackRecord };

async function fetchTrack(token: string): Promise<TrackRecord | null> {
  if (DEMO_MODE) {
    const raw = localStorage.getItem(`rupya-demo-track:${token}`);
    if (!raw) return null;
    const t = JSON.parse(raw) as TrackRecord;
    return { ...t, updatedAt: t.updatedAt ? new Date(t.updatedAt) : null };
  }
  const { getFirebaseApp } = await import('../data/firebaseApp');
  const { getFirestore, doc, getDoc } = await import('firebase/firestore/lite');
  const snap = await getDoc(doc(getFirestore(getFirebaseApp()), 'track', token));
  if (!snap.exists()) return null;
  const d = snap.data();
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const status = d.status === 'ready' || d.status === 'delivered' ? d.status : 'in_progress';
  const updated = d.updatedAt && typeof d.updatedAt.toDate === 'function' ? (d.updatedAt.toDate() as Date) : null;
  return {
    token,
    owner: '',
    entry: str(d.entry),
    shop: str(d.shop),
    phone: str(d.phone),
    name: str(d.name),
    item: str(d.item),
    status,
    readyBy: str(d.readyBy) || null,
    price: num(d.price),
    paid: num(d.paid) ?? 0,
    upi: str(d.upi) || null,
    updatedAt: updated,
  };
}

const STEPS = [
  { key: 'in_progress', label: 'Received', icon: Hourglass },
  { key: 'ready', label: 'Ready', icon: CircleCheck },
  { key: 'delivered', label: 'Collected', icon: Package },
] as const;

const HEADLINE = {
  in_progress: 'We’re working on it',
  ready: 'Ready for pickup',
  delivered: 'Collected',
} as const;

function day(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

function ago(d: Date | null): string {
  if (!d) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Updated just now';
  if (mins < 60) return `Updated ${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Updated ${hrs} hr ago`;
  return `Updated ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d)}`;
}

export function Track() {
  const [token] = useState(() => parseTrackToken(window.location.search));
  const [state, setState] = useState<Load>(token ? { kind: 'loading' } : { kind: 'missing' });

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const t = await fetchTrack(token);
      setState(t ? { kind: 'ok', t } : { kind: 'missing' });
    } catch {
      setState((s) => (s.kind === 'ok' ? s : { kind: 'error' }));
    }
  }, [token]);

  useEffect(() => {
    void load();
    const again = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
    };
  }, [load]);

  useEffect(() => {
    document.title = state.kind === 'ok' ? `${HEADLINE[state.t.status]} · ${state.t.shop}` : 'Order status';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [state]);

  if (state.kind !== 'ok') {
    return (
      <main className="track">
        <div className="track__card track__card--plain">
          {state.kind === 'loading' ? (
            <div className="track__loading" aria-label="Loading">
              <span />
              <span />
              <span />
            </div>
          ) : (
            <>
              <h1 className="track__title">{state.kind === 'error' ? 'Couldn’t load this' : 'This link isn’t active'}</h1>
              <p className="track__lead">{state.kind === 'error' ? 'Check your connection and try again.' : 'Ask the shop to send you a new one.'}</p>
              {state.kind === 'error' && (
                <button type="button" className="btn btn--secondary btn--block" onClick={() => void load()}>
                  Try again
                </button>
              )}
            </>
          )}
        </div>
      </main>
    );
  }

  const t = state.t;
  const at = STEPS.findIndex((s) => s.key === t.status);
  const due = t.price ? Math.max(0, t.price - t.paid) : 0;
  const readyBy = t.status === 'in_progress' ? day(t.readyBy) : null;
  const payUrl = due > 0 && t.upi ? payPageUrl(window.location.origin, { upiId: t.upi, payee: t.shop, amount: due, entryId: t.entry || null }) : null;
  const Icon = STEPS[at].icon;
  const lead =
    t.status === 'in_progress'
      ? `Hi ${t.name}, your ${t.item} is with us.`
      : t.status === 'ready'
        ? `Hi ${t.name}, your ${t.item} is ready. Come by whenever it suits you.`
        : `Hi ${t.name}, thank you for choosing us.`;

  return (
    <main className="track">
      <p className="track__shop">{t.shop}</p>
      <div className="track__card">
        <span className={`track__badge track__badge--${t.status}`} aria-hidden="true">
          <Icon size={30} strokeWidth={2.2} />
        </span>
        <h1 className="track__title">{HEADLINE[t.status]}</h1>
        <p className="track__lead">{lead}</p>
        {readyBy && (
          <p className="track__when">
            Expected by <strong>{readyBy}</strong>
          </p>
        )}

        <ol className="track__steps" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.key} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
              <span className="track__dot" />
              {s.label}
            </li>
          ))}
        </ol>
      </div>

      {t.price != null && (
        <div className="track__card track__money">
          <div className="track__row">
            <span>Total</span>
            <span>{formatINR(t.price)}</span>
          </div>
          {t.paid > 0 && (
            <div className="track__row">
              <span>Paid</span>
              <span>{formatINR(t.paid)}</span>
            </div>
          )}
          <div className="track__row track__row--due">
            <span>{due > 0 ? 'To pay' : 'Paid in full'}</span>
            <span>{due > 0 ? formatINR(due) : <CircleCheck size={20} strokeWidth={2.4} aria-label="Paid" />}</span>
          </div>
          {payUrl && (
            <a className="btn btn--primary btn--lg btn--block" href={payUrl}>
              Pay {formatINR(due)} by UPI
            </a>
          )}
        </div>
      )}

      {t.phone && (
        <a className="track__call" href={`tel:${t.phone}`}>
          <Phone size={18} strokeWidth={2.3} aria-hidden="true" />
          Call {t.shop} · {formatPhone(t.phone)}
        </a>
      )}
      <p className="track__fine">
        {t.entry && <>Entry #{t.entry} · </>}
        {ago(t.updatedAt)}
      </p>
    </main>
  );
}
