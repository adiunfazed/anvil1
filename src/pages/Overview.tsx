import { CircleCheck, Hourglass, IndianRupee, Inbox, Plus, SearchX, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useEntries, useReadyApp } from '../app/AppState';
import { useEntrySearch } from '../app/useEntrySearch';
import { EntryList, SearchField } from '../components/entries';
import { Button, ErrorState, SkeletonRows } from '../components/ui';
import { NovaEmpty } from '../nova/NovaEmpty';
import { greeting } from '../lib/format';
import { sortByUpdated } from '../lib/search';
import { novaEmit } from '../nova/live';
import { balanceDue } from '../lib/payments';
import { compactINR } from '../lib/format';
import { owedEntries } from '../lib/dues';
import { AccessNotice, takePaymentAfterSetup } from './Billing';

type Show = 'recent' | 'in_progress' | 'ready';
const TITLES: Record<Show, string> = { recent: 'Recent', in_progress: 'In Progress', ready: 'Ready for pickup' };
const EMPTY: Record<Exclude<Show, 'recent'>, string> = {
  in_progress: 'All caught up. Nothing is being worked on right now.',
  ready: 'Nothing is waiting for pickup. Items you mark Ready show up here.',
};

export function Overview() {
  const { user, shop } = useReadyApp();
  const { active, delivered, loading, error, retry } = useEntries();
  const [query, setQuery] = useState('');
  const { results, searching } = useEntrySearch(query);
  const [params, setParams] = useSearchParams();
  const raw = params.get('show');
  const show: Show = raw === 'in_progress' || raw === 'ready' ? raw : 'recent';

  const inProgress = useMemo(() => active.filter((e) => e.status === 'in_progress'), [active]);
  const ready = useMemo(() => active.filter((e) => e.status === 'ready'), [active]);
  const owedTotal = useMemo(() => owedEntries(delivered).reduce((n, e) => n + balanceDue(e), 0), [delivered]);
  const recent = useMemo(() => sortByUpdated([...active, ...delivered]).slice(0, 8), [active, delivered]);
  const list = show === 'in_progress' ? inProgress : show === 'ready' ? ready : recent;
  const hasAny = active.length > 0 || delivered.length > 0;
  const firstName = user.ownerName.trim().split(/\s+/)[0];
  const n = (v: number) => (loading ? '–' : v);

  // chose a paid plan before signing up: open its payment screen once
  const navigate = useNavigate();
  useEffect(() => {
    const plan = takePaymentAfterSetup();
    if (plan) navigate(`/billing?plan=${plan}`);
  }, [navigate]);

  const noResults = !!query.trim() && !searching && results.length === 0;
  useEffect(() => {
    if (!noResults) return;
    const t = window.setTimeout(() => novaEmit({ type: 'search-empty' }), 700);
    return () => window.clearTimeout(t);
  }, [noResults, query]);

  function toggle(next: Exclude<Show, 'recent'>) {
    const p = new URLSearchParams(params);
    if (show === next) p.delete('show');
    else p.set('show', next);
    setParams(p, { replace: true });
  }

  let body: ReactNode;
  if (query.trim()) {
    body = results.length ? (
      <EntryList entries={results} />
    ) : (
      <div className="group">
        {searching ? <SkeletonRows rows={2} /> : <NovaEmpty mood="confused" icon={SearchX} text="No matches. Try a name, phone number or entry number." />}
      </div>
    );
  } else if (error) {
    body = (
      <div className="group">
        <ErrorState text={error} onRetry={retry} />
      </div>
    );
  } else if (loading) {
    body = (
      <div className="group">
        <SkeletonRows rows={4} />
      </div>
    );
  } else if (!hasAny) {
    body = (
      <div className="group">
        <NovaEmpty mood="excited" icon={Inbox} text="No entries yet. Tap New Entry when a customer hands you an item." />
      </div>
    );
  } else {
    body = (
      <section className="section" aria-labelledby="list-title">
        <h2 className="section-title" id="list-title">
          {TITLES[show]}
          {show !== 'recent' && (
            <Button variant="plain" size="sm" onClick={() => toggle(show)}>
              Show recent
            </Button>
          )}
        </h2>
        {list.length ? (
          <EntryList entries={list} />
        ) : (
          <div className="group">
            <NovaEmpty mood="happy" icon={show === 'ready' ? CircleCheck : Hourglass} text={show === 'recent' ? 'All clear.' : EMPTY[show]} />
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="page page--wide">
      <header className="page-header">
        <div className="page-header__text">
          <p className="hello">
            {greeting()}, {firstName}
          </p>
          <h1 className="large-title">{shop.shopName}</h1>
        </div>
      </header>

      <AccessNotice />

      <Link to="/entries/new" className="btn btn--primary btn--lg btn--block" data-tour="new-entry">
        <Plus size={22} strokeWidth={2.6} aria-hidden="true" />
        New Entry
      </Link>

      <div className="tiles" role="group" aria-label="Show" data-tour="tiles">
        <Tile label="In Progress" value={n(inProgress.length)} icon={Hourglass} tone="in_progress" pressed={show === 'in_progress'} onClick={() => toggle('in_progress')} />
        <Tile label="Ready" value={n(ready.length)} icon={CircleCheck} tone="ready" pressed={show === 'ready'} onClick={() => toggle('ready')} />
        <Link to="/dues" className="tile" aria-label={`Money due: ${loading ? '' : compactINR(owedTotal)}`}>
          <TileInner label="Due" value={loading ? '–' : compactINR(owedTotal)} icon={IndianRupee} tone={owedTotal > 0 ? 'due' : 'all'} />
        </Link>
      </div>

      <div data-tour="search">
        <SearchField value={query} onChange={setQuery} busy={searching} />
      </div>

      {body}
    </div>
  );
}

function TileInner({ label, value, icon: Icon, tone }: { label: string; value: number | string; icon: LucideIcon; tone: 'all' | 'due' | 'in_progress' | 'ready' }) {
  return (
    <>
      <span className="tile__top">
        <span className={tone === 'all' || tone === 'due' ? `tile__icon tile__icon--${tone}` : `tile__icon status-disc--${tone}`}>
          <Icon size={16} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
      <span className="tile__value">{value}</span>
      <span className="tile__label">{label}</span>
    </>
  );
}

function Tile({
  label,
  value,
  icon,
  tone,
  pressed,
  onClick,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone: 'in_progress' | 'ready';
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="tile" aria-pressed={pressed} aria-label={`${label}: ${value}`} onClick={onClick}>
      <TileInner label={label} value={value} icon={icon} tone={tone} />
    </button>
  );
}
