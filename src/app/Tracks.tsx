/**
 * Keeps each entry's public status link in step with the entry. Every entry that isn't delivered
 * gets a link (so "Send update" can include it), and whenever an entry changes, its public record
 * is rewritten with the new status, date and money. Delivered entries keep their link for 30 days,
 * then it's removed. If the Firestore rules for status links haven't been published, the whole
 * feature switches itself off and the rest of the app carries on as before.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Entry } from '../data/types';
import { logError } from '../lib/errors';
import { newTrackToken, sameTrack, trackFieldsFor, trackUrl, type TrackRecord } from '../lib/track';
import { useEntries, useReadyApp } from './AppState';
import { currentTrackTokens } from './trackLinks';

const KEEP_DELIVERED_MS = 30 * 86400000;


interface TracksState {
  /** null while finding out, false when status links can't be used (rules not published) */
  available: boolean | null;
  linkFor: (entry: Entry) => string | null;
}

const TracksContext = createContext<TracksState>({ available: null, linkFor: () => null });

export function TracksProvider({ children }: { children: ReactNode }) {
  const { backend, session, shop } = useReadyApp();
  const { active, delivered, loading } = useEntries();
  const [records, setRecords] = useState<TrackRecord[] | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  // writes in flight, so a slow snapshot doesn't make us write the same thing twice
  const pending = useRef(new Map<string, string>());
  const creating = useRef(new Set<string>());

  useEffect(() => {
    return backend.subscribeTracks(
      session.uid,
      (list) => {
        setRecords(list);
        setAvailable(true);
      },
      (err) => {
        // most likely the rules for status links aren't published yet
        logError('tracks', err);
        setAvailable(false);
      },
    );
  }, [backend, session.uid]);

  const byEntry = useMemo(() => {
    const m = new Map<string, TrackRecord>();
    for (const r of records ?? []) if (!m.has(r.entry)) m.set(r.entry, r);
    return m;
  }, [records]);

  useEffect(() => {
    currentTrackTokens.clear();
    for (const [entry, r] of byEntry) currentTrackTokens.set(entry, r.token);
  }, [byEntry]);

  useEffect(() => {
    if (!available || !records || loading) return;
    const now = Date.now();
    const write = (token: string, entry: Entry) => {
      const fields = trackFieldsFor(entry, shop);
      const sig = JSON.stringify(fields);
      if (pending.current.get(token) === sig) return;
      pending.current.set(token, sig);
      backend.saveTrack(token, fields).catch((err) => {
        logError('tracks:save', err);
        pending.current.delete(token);
      });
    };
    for (const e of [...active, ...delivered]) {
      const r = byEntry.get(e.id);
      if (!r) {
        if (e.status !== 'delivered' && !creating.current.has(e.id)) {
          creating.current.add(e.id);
          const token = newTrackToken();
          pending.current.set(token, JSON.stringify(trackFieldsFor(e, shop)));
          backend.saveTrack(token, trackFieldsFor(e, shop)).catch((err) => {
            logError('tracks:create', err);
            creating.current.delete(e.id);
            pending.current.delete(token);
          });
        }
        continue;
      }
      creating.current.delete(e.id);
      if (e.status === 'delivered' && e.updatedAt && now - e.updatedAt.getTime() > KEEP_DELIVERED_MS) {
        if (pending.current.get(r.token) !== 'delete') {
          pending.current.set(r.token, 'delete');
          backend.deleteTrack(r.token).catch(() => pending.current.delete(r.token));
        }
        continue;
      }
      if (!sameTrack(trackFieldsFor(e, shop), r)) write(r.token, e);
    }
  }, [available, records, loading, active, delivered, byEntry, shop, backend]);

  const value = useMemo<TracksState>(
    () => ({
      available,
      linkFor: (entry) => {
        const r = byEntry.get(entry.id);
        return r ? trackUrl(window.location.origin, r.token) : null;
      },
    }),
    [available, byEntry],
  );

  return <TracksContext.Provider value={value}>{children}</TracksContext.Provider>;
}

export const useTracks = () => useContext(TracksContext);
