import { useEffect, useMemo, useState } from 'react';
import type { Entry } from '../data/types';
import { parseEntryId } from '../lib/ids';
import { normalizePhone } from '../lib/phone';
import { matchesEntry, sortByUpdated, uniqueById } from '../lib/search';
import { useEntries, useReadyApp } from './AppState';
import { useHiddenEntries, visible } from './pendingDeletes';

/**
 * Searches loaded entries instantly, and — for an exact entry ID or a full
 * phone number — also asks the database, so older delivered entries that are
 * not loaded on this device are still found.
 */
export function useEntrySearch(query: string) {
  const { backend, shop } = useReadyApp();
  const { active, delivered } = useEntries();
  const gone = useHiddenEntries();
  const [remote, setRemote] = useState<{ query: string; results: Entry[] }>({ query: '', results: [] });
  const [searching, setSearching] = useState(false);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) return;
    const id = parseEntryId(trimmed);
    const phone = /\d{10}/.test(trimmed.replace(/\D/g, '')) ? normalizePhone(trimmed) : null;
    if (!id && !(phone && phone.ok)) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const results: Entry[] = [];
        if (id) {
          const e = await backend.findEntryById(shop.id, id);
          if (e) results.push(e);
        }
        if (phone && phone.ok) results.push(...(await backend.findEntriesByPhone(shop.id, phone.e164)));
        if (!cancelled) setRemote({ query: trimmed, results });
      } catch {
        // Local results are still shown; remote lookup is best-effort.
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [backend, shop.id, trimmed]);

  const results = useMemo(() => {
    if (!trimmed) return [];
    const local = [...active, ...delivered].filter((e) => matchesEntry(e, trimmed));
    const extra = remote.query === trimmed ? remote.results : [];
    return sortByUpdated(visible(uniqueById([...local, ...extra]), gone));
  }, [active, delivered, remote, trimmed, gone]);

  return { results, searching: searching && !!trimmed };
}
