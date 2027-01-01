import { Plus, SearchX, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomers } from '../app/AppState';
import { CustomerRow } from '../components/customers';
import { SearchField } from '../components/entries';
import { ErrorState, SkeletonRows } from '../components/ui';
import { NovaEmpty } from '../nova/NovaEmpty';
import type { Customer } from '../data/types';
import { phoneDigits } from '../lib/phone';

type Sort = 'visits' | 'recent' | 'name';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'visits', label: 'Most visits' },
  { key: 'recent', label: 'Recent' },
  { key: 'name', label: 'A–Z' },
];

const time = (d: Date | null) => d?.getTime() ?? 0;

function sortCustomers(list: Customer[], sort: Sort): Customer[] {
  const copy = [...list];
  if (sort === 'visits') copy.sort((a, b) => b.visitCount - a.visitCount || time(b.lastVisitAt) - time(a.lastVisitAt));
  else if (sort === 'recent') copy.sort((a, b) => time(b.lastVisitAt) - time(a.lastVisitAt));
  else copy.sort((a, b) => a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' }) || a.phone.localeCompare(b.phone));
  return copy;
}

function matches(c: Customer, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const digits = phoneDigits(query);
  if (digits.length >= 3 && phoneDigits(c.phone).includes(digits.replace(/^0/, ''))) return true;
  const name = c.name.toLowerCase();
  return query.split(/\s+/).every((w) => name.includes(w));
}

export function Customers() {
  const { customers, loading, error, retry } = useCustomers();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('visits');

  const ranked = useMemo(() => sortCustomers(customers, 'visits'), [customers]);
  const rankOf = useMemo(() => new Map(ranked.map((c, i) => [c.id, i + 1])), [ranked]);
  const visible = useMemo(() => sortCustomers(customers, sort).filter((c) => matches(c, query)), [customers, sort, query]);

  return (
    <div className="page page--wide">
      <header className="page-header">
        <div className="page-header__text">
          <h1 className="large-title">Customers</h1>
          {!loading && customers.length > 0 && (
            <p className="page-subtitle">
              {customers.length} {customers.length === 1 ? 'person' : 'people'}
            </p>
          )}
        </div>
        <Link to="/entries/new" className="btn btn--primary btn--icon" aria-label="New Entry" title="New Entry">
          <Plus size={22} strokeWidth={2.6} aria-hidden="true" />
        </Link>
      </header>

      <div className="stack gap-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search name or number" />
        <div className="segmented" role="radiogroup" aria-label="Sort by">
          {SORTS.map((s) => (
            <button key={s.key} type="button" role="radio" aria-checked={sort === s.key} className="segmented__option" onClick={() => setSort(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="group">
          <ErrorState text={error} onRetry={retry} />
        </div>
      ) : loading ? (
        <div className="group">
          <SkeletonRows rows={6} />
        </div>
      ) : visible.length ? (
        <ul className="group group--icons">
          {visible.map((c) => (
            <li key={c.id}>
              <CustomerRow customer={c} rank={sort === 'visits' && !query ? rankOf.get(c.id) : undefined} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="group">
          {customers.length ? (
            <NovaEmpty mood="confused" icon={SearchX} text="No one found. Try another name or number." />
          ) : (
            <NovaEmpty mood="curious" icon={Users} text="No customers yet. Everyone you add an entry for shows up here." />
          )}
        </div>
      )}
    </div>
  );
}
