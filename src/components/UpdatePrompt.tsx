/** "Update available" card at the bottom of the screen, then a short "What's new" after updating. */
import { Check, Download, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { relaunch, useUpdateAvailable } from '../app/updates';
import { PRODUCT_NAME } from '../config';
import { ActionSheet } from './ActionSheet';

const PENDING_WHATS_NEW = 'rupya:whats-new-pending';

const RELEASE_NOTES = [
  'Talk to Nova like a phone call: she waits until you’ve finished, and you can interrupt her any time.',
  'New plans screen: pick a plan and pay by UPI — the QR fills in the amount for you.',
  'No more “Not Found” screens, and updates arrive by themselves: tap Relaunch when a new version is ready.',
];

export function UpdatePrompt() {
  const { state, later } = useUpdateAvailable();
  const [whatsNewVersion, setWhatsNewVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const pending = localStorage.getItem(PENDING_WHATS_NEW);
      if (pending) setWhatsNewVersion(pending);
    } catch {
      /* private browsing: updates still work */
    }
  }, []);

  function updateNow() {
    if (!state.available || busy) return;
    setBusy(true);
    try {
      localStorage.setItem(PENDING_WHATS_NEW, state.version);
    } catch {
      /* best effort */
    }
    void relaunch();
  }

  function closeWhatsNew() {
    try {
      localStorage.removeItem(PENDING_WHATS_NEW);
    } catch {
      /* best effort */
    }
    setWhatsNewVersion(null);
  }

  return (
    <>
      {state.available && !whatsNewVersion && (
        <div className="upd" role="status" aria-live="polite">
          <span className="upd__icon" aria-hidden="true">
            <Download size={18} strokeWidth={2.4} />
          </span>
          <span className="upd__text">
            <strong>Update available</strong>
            <span>
              {PRODUCT_NAME} {state.version}
            </span>
          </span>
          <button type="button" className="upd__go" onClick={updateNow} disabled={busy}>
            {busy ? 'Updating…' : 'Relaunch'}
          </button>
          <button type="button" className="upd__x" onClick={later} aria-label="Later" disabled={busy}>
            <X size={16} strokeWidth={2.4} />
          </button>
        </div>
      )}
      <ActionSheet
        open={!!whatsNewVersion}
        onClose={closeWhatsNew}
        title={
          <>
            <Sparkles size={17} /> What’s new in {PRODUCT_NAME} {whatsNewVersion}
          </>
        }
        message={
          <div className="whats-new-list">
            {RELEASE_NOTES.map((note) => (
              <p key={note}>
                <Check size={16} aria-hidden="true" />
                <span>{note}</span>
              </p>
            ))}
          </div>
        }
        actions={[{ key: 'done', label: 'Continue', tone: 'bold', onSelect: closeWhatsNew }]}
        cancelLabel="Close"
      />
    </>
  );
}
