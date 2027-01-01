import { useEffect, useRef, useState } from 'react';
import { X, MessageCircle } from 'lucide-react';
import type { Backend } from '../data/backend';
import type { Entry, EntryInput, Shop } from '../data/types';
import { buildWhatsAppLink, composeMessage, formatINR, itemPhrase } from '../lib/whatsapp';
import { payPageUrl } from '../lib/payments';
import { friendlyWriteError, logError } from '../lib/errors';
import { useToast } from '../components/Toast';
import { checkReadyPrice } from '../lib/readyOrder';
import { novaEmit } from '../nova/live';

interface Props {
  entry: Entry;
  shop: Shop;
  backend: Backend;
  uid: string;
  onClose: () => void;
}

const inputOf = (e: Entry): EntryInput => ({
  customerName: e.customerName,
  customerPhone: e.customerPhone,
  itemName: e.itemName,
  brandModel: e.brandModel,
  issueDescription: e.issueDescription,
  accessories: e.accessories,
  estimatedCost: e.estimatedCost,
  amountPaid: e.amountPaid,
  expectedCompletionDate: e.expectedCompletionDate,
  internalNotes: e.internalNotes,
});

export function ReadyOrderDrawer({ entry, shop, backend, uid, onClose }: Props) {
  const toast = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  const [price, setPrice] = useState(entry.estimatedCost == null ? '' : String(entry.estimatedCost));
  const [includeMoney, setIncludeMoney] = useState(true);
  const [saving, setSaving] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paid = entry.amountPaid || 0;
  const priceCheck = checkReadyPrice(price, paid);
  const parsed = priceCheck.price;
  const balance = priceCheck.balance;
  const item = itemPhrase(entry.itemName, entry.brandModel);

  const messageLink = (cost: number | null, withMoney: boolean) => {
    const amount = withMoney ? cost : null;
    const paidValue = amount == null ? 0 : paid;
    const due = amount == null ? 0 : Math.max(0, amount - paidValue);
    const payUrl = due > 0 && shop.upiId
      ? payPageUrl(window.location.origin, { upiId: shop.upiId, payee: shop.shopName, amount: due, entryId: entry.entryId })
      : null;
    const message = composeMessage({
      status: 'ready',
      customerName: entry.customerName,
      itemName: entry.itemName,
      brandModel: entry.brandModel,
      estimatedCost: amount,
      amountPaid: paidValue,
      expectedCompletionDate: entry.expectedCompletionDate,
      entryId: entry.entryId,
      shopName: shop.shopName,
      payUrl,
    });
    return buildWhatsAppLink(entry.customerPhone, message);
  };

  async function savePrice() {
    if (!priceCheck.ok || parsed == null) {
      setError(priceCheck.error ?? 'Enter a valid price, or choose “Send without a price”.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await backend.updateEntry(shop.id, uid, entry.id, { ...inputOf(entry), estimatedCost: parsed, amountPaid: paid });
      const result = messageLink(parsed, includeMoney);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setLink(result.url);
      toast.show({ title: 'Price saved', text: 'Payment history was preserved. WhatsApp is ready when you are.' });
    } catch (err) {
      logError('ready-price:update', err);
      setError(friendlyWriteError(err, false));
    } finally {
      setSaving(false);
    }
  }

  function skipPrice() {
    const result = messageLink(null, false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLink(result.url);
  }

  return (
    <dialog ref={dialog} className="ready-drawer" aria-labelledby="ready-drawer-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <section className="ready-drawer__panel">
        <header className="ready-drawer__head">
          <div>
            <p className="eyebrow">READY ORDER</p>
            <h2 id="ready-drawer-title">Tell the customer</h2>
          </div>
          <button type="button" className="btn btn--plain btn--icon" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </header>

        <div className="ready-drawer__customer">
          <strong>{entry.customerName}</strong>
          <span>{item}</span>
        </div>

        <label className="ready-drawer__field">
          <span>Order price <span className="muted">(₹)</span></span>
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            max="10000000"
            step="0.01"
            value={price}
            onChange={(e) => { setPrice(e.target.value); setError(null); setLink(null); }}
            placeholder="Enter total price"
            disabled={saving || !!link}
          />
        </label>

        <div className="ready-drawer__totals">
          <div><span>Advance already paid</span><strong>{formatINR(paid)}</strong></div>
          <div><span>Remaining balance</span><strong>{balance == null ? '—' : formatINR(balance)}</strong></div>
        </div>

        <label className="ready-drawer__check">
          <input type="checkbox" checked={includeMoney} onChange={(e) => setIncludeMoney(e.target.checked)} disabled={!!link} />
          <span>Include price and payment details in the WhatsApp message</span>
        </label>

        {error && <p className="ready-drawer__error" role="alert">{error}</p>}

        {link ? (
          <div className="ready-drawer__next">
            <p>Price saved. WhatsApp has a draft ready; review it and tap Send there.</p>
            <a className="btn btn--whatsapp btn--lg btn--block" href={link} target="_blank" rel="noopener noreferrer" onClick={() => { void backend.recordUsage(uid, { whatsapp: 1 }); novaEmit({ type: 'whatsapp', name: entry.customerName }); }}>
              <MessageCircle size={18} /> Open WhatsApp
            </a>
            <button type="button" className="btn btn--secondary btn--block" onClick={onClose}>Done</button>
          </div>
        ) : (
          <div className="ready-drawer__actions">
            <button type="button" className="btn btn--primary btn--lg btn--block" onClick={() => void savePrice()} disabled={saving || !priceCheck.ok || parsed == null}>
              {saving ? 'Saving…' : 'Save price'}
            </button>
            <button type="button" className="btn btn--secondary btn--block" onClick={skipPrice} disabled={saving}>
              Send ready notification without a price
            </button>
            <button type="button" className="ready-drawer__cancel" onClick={onClose} disabled={saving}>Cancel</button>
          </div>
        )}
      </section>
    </dialog>
  );
}
