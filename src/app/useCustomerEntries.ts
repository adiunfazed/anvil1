import { useEffect, useState } from 'react';
import type { Entry } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { useReadyApp } from './AppState';
import { useHiddenEntries, visible } from './pendingDeletes';

/** Every entry for one phone number (complete history), newest first. */
export function useCustomerEntries(phone: string | null | undefined) {
  const { backend, shop } = useReadyApp();
  const [state, setState] = useState<{ phone: string; entries: Entry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!phone) return;
    setError(null);
    return backend.subscribeCustomerEntries(
      shop.id,
      phone,
      (entries) => setState({ phone, entries }),
      (err) => {
        logError('customer:entries', err);
        setError(friendlyError(err, 'We couldn’t load this customer’s visits.'));
      },
    );
  }, [backend, shop.id, phone]);

  const gone = useHiddenEntries();
  const current = phone && state?.phone === phone ? visible(state.entries, gone) : null;
  return { entries: current, loading: !!phone && current === null && !error, error };
}
