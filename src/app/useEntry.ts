import { useEffect, useState } from 'react';
import type { Activity, Entry } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { useReadyApp } from './AppState';

type State<T> = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: T };

export function useEntry(entryId: string | undefined) {
  const { backend, shop } = useReadyApp();
  const [state, setState] = useState<State<Entry | null>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!entryId) {
      setState({ status: 'ready', data: null });
      return;
    }
    setState({ status: 'loading' });
    return backend.subscribeEntry(
      shop.id,
      entryId,
      (data) => setState({ status: 'ready', data }),
      (err) => {
        logError('entry', err);
        setState({ status: 'error', error: friendlyError(err, 'We couldn’t load this entry.') });
      },
    );
  }, [backend, shop.id, entryId, attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}

export function useActivity(entryId: string | undefined) {
  const { backend, shop } = useReadyApp();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!entryId) return;
    setError(false);
    return backend.subscribeActivity(shop.id, entryId, setItems, (err) => {
      logError('activity', err);
      setError(true);
    });
  }, [backend, shop.id, entryId]);

  return { items, error };
}
