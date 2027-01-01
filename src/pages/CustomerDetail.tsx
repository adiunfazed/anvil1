import { ChevronLeft, CircleAlert, MessageCircle, Phone, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCustomers, useReadyApp } from '../app/AppState';
import { useCustomerEntries } from '../app/useCustomerEntries';
import { CustomerAvatar, TierIcon, VisitRow } from '../components/customers';
import { ErrorState, SkeletonRows } from '../components/ui';
import { NovaEmpty } from '../nova/NovaEmpty';
import { useToast } from '../components/Toast';
import { TIERS, tierFor, visitsLabel } from '../lib/customers';
import { formatDate } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { buildWhatsAppLink, firstName, formatINR } from '../lib/whatsapp';

function Back() {
  return (
    <Link to="/customers" className="back">
      <ChevronLeft size={24} strokeWidth={2.4} aria-hidden="true" />
      Customers
    </Link>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const { shop } = useReadyApp();
  const toast = useToast();
  const { customers, loading, error, retry } = useCustomers();
  const customer = customers.find((c) => c.id === id) ?? null;
  const { entries, loading: loadingVisits } = useCustomerEntries(customer?.phone);

  const stats = useMemo(() => {
    if (!entries?.length) return null;
    const total = entries.reduce((sum, e) => sum + (e.estimatedCost ?? 0), 0);
    const first = entries[entries.length - 1].createdAt;
    const open = entries.filter((e) => e.status !== 'delivered').length;
    return { total, first, open };
  }, [entries]);

  if (error) {
    return (
      <div className="page">
        <Back />
        <div className="group">
          <ErrorState text={error} onRetry={retry} />
        </div>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="page">
        <Back />
        <div className="group">
          <SkeletonRows rows={3} />
        </div>
      </div>
    );
  }
  if (!customer) {
    return (
      <div className="page">
        <Back />
        <div className="group">
          <NovaEmpty mood="confused" icon={CircleAlert} text="This customer has no entries any more." />
        </div>
      </div>
    );
  }

  const visits = entries?.length ?? customer.visitCount;
  const tier = tierFor(visits);
  const hello = buildWhatsAppLink(customer.phone, `Hi ${firstName(customer.name)}, this is ${shop.shopName}.`);

  return (
    <div className="page">
      <Back />

      <header className="hero">
        <CustomerAvatar customer={{ name: customer.name, visitCount: visits }} large />
        <h1 className="hero__name">{customer.name}</h1>
        <p className="hero__meta tabular">{formatPhone(customer.phone)}</p>
        <span className="tier-pill" style={{ marginTop: 6 }}>
          {TIERS[tier].icon ? <TierIcon visits={visits} /> : <span style={{ width: 6 }} />}
          {TIERS[tier].label} · {visitsLabel(visits)}
        </span>
      </header>

      <div className="actions">
        {hello.ok ? (
          <a
            href={hello.url}
            target="_blank"
            rel="noopener noreferrer"
            className="action action--whatsapp"
            onClick={() => toast.show({ tone: 'info', title: 'Opening WhatsApp' })}
          >
            <MessageCircle size={22} strokeWidth={2.2} aria-hidden="true" />
            WhatsApp
          </a>
        ) : null}
        <a href={`tel:${customer.phone}`} className="action touch-only">
          <Phone size={22} strokeWidth={2.2} aria-hidden="true" />
          Call
        </a>
      </div>

      <Link to={`/entries/new?customer=${customer.id}`} className="btn btn--primary btn--lg btn--block">
        <Plus size={22} strokeWidth={2.6} aria-hidden="true" />
        New Visit
      </Link>

      {stats && (
        <ul className="group">
          <li className="row">
            <span className="row__body">Customer since</span>
            <span className="row__value">{formatDate(stats.first)}</span>
          </li>
          {stats.open > 0 && (
            <li className="row">
              <span className="row__body">With you now</span>
              <span className="row__value">
                {stats.open} {stats.open === 1 ? 'item' : 'items'}
              </span>
            </li>
          )}
          {stats.total > 0 && (
            <li className="row">
              <span className="row__body">Total amount</span>
              <span className="row__value tabular">{formatINR(stats.total)}</span>
            </li>
          )}
        </ul>
      )}

      <section className="section" aria-labelledby="visits-title">
        <p className="group-label" id="visits-title">
          Visits
        </p>
        {loadingVisits ? (
          <div className="group">
            <SkeletonRows rows={2} />
          </div>
        ) : (
          <ul className="group group--icons">
            {(entries ?? []).map((e) => (
              <li key={e.id}>
                <VisitRow entry={e} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
