import { useHiddenEntries, visible } from './pendingDeletes';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Account, Backend } from '../data/backend';
import type { Customer, Entry, Session, Shop, UserProfile } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { accessOf } from '../lib/plans';

export type AppStatus = 'loading' | 'signed-out' | 'onboarding' | 'suspended' | 'expired' | 'error' | 'ready';

interface AppState {
  backend: Backend;
  status: AppStatus;
  session: Session | null;
  user: UserProfile | null;
  shop: Shop | null;
  error: string | null;
  retry: () => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppStateProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [account, setAccount] = useState<Account | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [clock, setClock] = useState(0);

  useEffect(() => backend.onSession(setSession), [backend]);

  useEffect(() => {
    setAccount(undefined);
    setError(null);
    if (!session) return;
    return backend.subscribeAccount(
      session.uid,
      (a) => {
        setAccount(a);
        setError(null);
      },
      (err) => {
        logError('account', err);
        setError(friendlyError(err, 'We couldn’t load your shop. Check your connection and try again.'));
      },
    );
  }, [backend, session, attempt]);

  useEffect(() => {
    const end = account?.shop?.subscriptionEndsAt?.getTime();
    if (!end || end <= Date.now() || account?.shop?.subscriptionPlan === 'lifetime' || account?.shop?.subscriptionPlan === 'legacy') return;
    // re-check when access ends (timers longer than ~24 days overflow, so check at least daily)
    const timer = window.setTimeout(() => setClock((n) => n + 1), Math.min(86400000, Math.max(0, end - Date.now() + 25)));
    return () => window.clearTimeout(timer);
  }, [account]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const value = useMemo<AppState>(() => {
    let status: AppStatus;
    if (session === undefined) status = 'loading';
    else if (session === null) status = 'signed-out';
    else if (error) status = 'error';
    else if (account === undefined) status = 'loading';
    else if (!account.user?.onboardingComplete || !account.shop) status = 'onboarding';
    else if (account.shop.suspended) status = 'suspended';
    else if (!accessOf(account.shop).active) status = 'expired';
    else status = 'ready';
    return {
      backend,
      status,
      session: session ?? null,
      user: account?.user ?? null,
      shop: account?.shop ?? null,
      error,
      retry,
    };
  }, [backend, session, account, error, retry, clock]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppStateProvider');
  return ctx;
}

/** For screens that only render once the user is signed in and onboarded. */
export function useReadyApp() {
  const app = useApp();
  if (!app.session || !app.shop || !app.user) throw new Error('useReadyApp used before the app was ready');
  return { ...app, session: app.session, shop: app.shop, user: app.user };
}

// ---------------------------------------------------------------------------
// Entries store: one live subscription shared by every screen.

const DELIVERED_PAGE = 150;

interface EntriesState {
  active: Entry[];
  delivered: Entry[];
  hasMoreDelivered: boolean;
  loadMoreDelivered: () => void;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const EntriesContext = createContext<EntriesState | null>(null);

export function EntriesProvider({ children }: { children: ReactNode }) {
  const { backend, shop } = useReadyApp();
  const [active, setActive] = useState<Entry[] | null>(null);
  const [delivered, setDelivered] = useState<Entry[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [deliveredLimit, setDeliveredLimit] = useState(DELIVERED_PAGE);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    return backend.subscribeActiveEntries(shop.id, setActive, (err) => {
      logError('entries:active', err);
      setError(friendlyError(err, 'We couldn’t load your entries.'));
    });
  }, [backend, shop.id, attempt]);

  useEffect(() => {
    return backend.subscribeDeliveredEntries(
      shop.id,
      deliveredLimit,
      (list, more) => {
        setDelivered(list);
        setHasMore(more);
      },
      (err) => {
        logError('entries:delivered', err);
        setError(friendlyError(err, 'We couldn’t load your entries.'));
      },
    );
  }, [backend, shop.id, deliveredLimit, attempt]);

  const gone = useHiddenEntries();
  const value = useMemo<EntriesState>(
    () => ({
      active: visible(active ?? [], gone),
      delivered: visible(delivered ?? [], gone),
      hasMoreDelivered: hasMore,
      loadMoreDelivered: () => setDeliveredLimit((n) => n + DELIVERED_PAGE),
      loading: (active === null || delivered === null) && !error,
      error,
      retry: () => setAttempt((n) => n + 1),
    }),
    [active, delivered, hasMore, error, gone],
  );

  return <EntriesContext.Provider value={value}>{children}</EntriesContext.Provider>;
}

// ---------------------------------------------------------------------------
// Customers: one per phone number, shared by the Customers tab and the
// "returning customer" detection in the entry form.

interface CustomersState {
  customers: Customer[];
  byPhone: Map<string, Customer>;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const CustomersContext = createContext<CustomersState | null>(null);

export function CustomersProvider({ children }: { children: ReactNode }) {
  const { backend, shop } = useReadyApp();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    return backend.subscribeCustomers(shop.id, setCustomers, (err) => {
      logError('customers', err);
      setError(friendlyError(err, 'We couldn’t load your customers.'));
    });
  }, [backend, shop.id, attempt]);

  const value = useMemo<CustomersState>(() => {
    const list = customers ?? [];
    return {
      customers: list,
      byPhone: new Map(list.map((c) => [c.phone, c])),
      loading: customers === null && !error,
      error,
      retry: () => setAttempt((n) => n + 1),
    };
  }, [customers, error]);

  return <CustomersContext.Provider value={value}>{children}</CustomersContext.Provider>;
}

export function useCustomers(): CustomersState {
  const ctx = useContext(CustomersContext);
  if (!ctx) throw new Error('useCustomers must be used inside CustomersProvider');
  return ctx;
}

export function useEntries(): EntriesState {
  const ctx = useContext(EntriesContext);
  if (!ctx) throw new Error('useEntries must be used inside EntriesProvider');
  return ctx;
}

// ---------------------------------------------------------------------------

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
