/**
 * What you can do to an entry, in one place, so the entry page and the
 * long-press menu on lists behave the same: change status (asking to collect
 * what's due before handing an item back), record a payment, delete with Undo.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActionSheet, type SheetAction } from '../components/ActionSheet';
import { ReadyOrderDrawer } from './ReadyOrderDrawer';
import { whatsappFor } from '../components/whatsappFor';
import { canSendCard, prepareCard, sendCard } from './whatsappSend';
import { useToast } from '../components/Toast';
import { STATUS_META } from '../components/ui';
import type { Entry, EntryStatus } from '../data/types';
import { friendlyWriteError, logError } from '../lib/errors';
import { balanceDue, METHOD_LABEL, type PaymentMethod } from '../lib/payments';
import { firstName, formatINR, itemPhrase } from '../lib/whatsapp';
import { novaEmit } from '../nova/live';
import { useReadyApp } from './AppState';
import { scheduleDelete, undoDelete } from './pendingDeletes';

type Busy = { id: string; status?: EntryStatus; paying?: boolean } | null;

interface EntryActionsApi {
  /** The long-press menu for an entry. */
  openMenu: (entry: Entry) => void;
  /** Change status; for Delivered with something due, first asks how it was paid. */
  changeStatus: (entry: Entry, next: EntryStatus) => void;
  /** Ask how the rest was paid, then record it. */
  markPaid: (entry: Entry) => void;
  /** Delete now, with Undo for a few seconds. */
  remove: (entry: Entry) => void;
  /** When money is due: choose "Message with QR card" or "Message only". */
  openSend: (entry: Entry) => void;
  openReadyMessage: (entry: Entry) => void;
  /** Change status straight away (for Nova, which has already asked). True when saved. */
  setStatus: (entry: Entry, next: EntryStatus, method?: PaymentMethod) => Promise<boolean>;
  /** Record the rest as paid straight away (for Nova). True when saved. */
  pay: (entry: Entry, method: PaymentMethod) => Promise<boolean>;
  busy: Busy;
}

const Ctx = createContext<EntryActionsApi | null>(null);

type Sheet = { kind: 'menu' | 'collect' | 'pay' | 'send'; entry: Entry } | null;

const NEXT: Partial<Record<EntryStatus, EntryStatus>> = { in_progress: 'ready', ready: 'delivered' };

const coarse = () => {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

export function EntryActionsProvider({ children }: { children: ReactNode }) {
  const { backend, shop, session } = useReadyApp();
  const toast = useToast();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [readyEntry, setReadyEntry] = useState<Entry | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const busyRef = useRef<Busy>(null);
  busyRef.current = busy;

  const doStatus = useCallback(
    async (entry: Entry, next: EntryStatus, method?: PaymentMethod): Promise<boolean> => {
      if (busyRef.current || next === entry.status) return false;
      const due = balanceDue(entry);
      const payment = method && due > 0 && entry.estimatedCost ? { method, price: entry.estimatedCost } : undefined;
      setBusy({ id: entry.id, status: next });
      try {
        await backend.changeStatus(shop.id, session.uid, entry.id, entry.status, next, payment);
        toast.show({
          title: `Marked ${STATUS_META[next].label}`,
          text: payment ? `${formatINR(due)} received · ${METHOD_LABEL[payment.method]}` : undefined,
        });
        novaEmit({ type: 'status', id: entry.id, name: entry.customerName, item: itemPhrase(entry.itemName, entry.brandModel), status: next });
        return true;
      } catch (err) {
        logError('entry:status', err);
        toast.show({ tone: 'error', title: 'Couldn’t change status', text: friendlyWriteError(err, session.isAdmin) });
        novaEmit({ type: 'failed' });
        return false;
      } finally {
        setBusy(null);
      }
    },
    [backend, shop.id, session.uid, session.isAdmin, toast],
  );

  const doPay = useCallback(
    async (entry: Entry, method: PaymentMethod): Promise<boolean> => {
      const due = balanceDue(entry);
      if (busyRef.current || due <= 0 || !entry.estimatedCost) return false;
      setBusy({ id: entry.id, paying: true });
      try {
        await backend.recordPayment(shop.id, session.uid, entry.id, { method, price: entry.estimatedCost });
        toast.show({ title: `${formatINR(due)} received`, text: METHOD_LABEL[method] });
        novaEmit({ type: 'paid' });
        return true;
      } catch (err) {
        logError('entry:payment', err);
        toast.show({ tone: 'error', title: 'Couldn’t save the payment', text: friendlyWriteError(err, session.isAdmin) });
        novaEmit({ type: 'failed' });
        return false;
      } finally {
        setBusy(null);
      }
    },
    [backend, shop.id, session.uid, session.isAdmin, toast],
  );

  const remove = useCallback(
    (entry: Entry) => {
      scheduleDelete(entry.id, async () => {
        try {
          await backend.deleteEntry(shop.id, entry.id);
        } catch (err) {
          logError('entry:delete', err);
          toast.show({ tone: 'error', title: 'Couldn’t delete', text: friendlyWriteError(err, session.isAdmin) });
        }
      });
      novaEmit({ type: 'deleted' });
      toast.show({ tone: 'info', title: 'Entry deleted', action: { label: 'Undo', onClick: () => undoDelete(entry.id) } });
    },
    [backend, shop.id, session.isAdmin, toast],
  );

  const api = useMemo<EntryActionsApi>(
    () => ({
      openMenu: (entry) => {
        prepareCard(entry, shop); // so "Send QR card" shares straight from the tap
        setSheet({ kind: 'menu', entry });
      },
      changeStatus: (entry, next) => {
        if (next === 'delivered' && balanceDue(entry) > 0) setSheet({ kind: 'collect', entry });
        else void doStatus(entry, next);
      },
      markPaid: (entry) => setSheet({ kind: 'pay', entry }),
      openReadyMessage: (entry) => setReadyEntry(entry),
      openSend: (entry) => {
        if (entry.status === 'ready') { setReadyEntry(entry); return; }
        prepareCard(entry, shop); // drawn while the choice is on screen, so sharing starts from the tap
        setSheet({ kind: 'send', entry });
      },
      remove,
      busy,
      setStatus: doStatus,
      pay: doPay,
    }),
    [doStatus, doPay, remove, busy, shop],
  );

  const close = () => setSheet(null);
  let title: ReactNode = null;
  let message: ReactNode = null;
  let actions: SheetAction[] = [];
  if (sheet) {
    const e = sheet.entry;
    const due = balanceDue(e);
    const item = itemPhrase(e.itemName, e.brandModel);
    if (sheet.kind === 'menu') {
      title = e.customerName;
      message = [e.itemName, e.brandModel].filter(Boolean).join(' · ') + (due > 0 ? ` · ${formatINR(due)} due` : '');
      const { link, label, pay } = whatsappFor(e, shop);
      const next = NEXT[e.status];
      actions = [
        e.status === 'ready'
          ? { key: 'wa', label, onSelect: () => api.openReadyMessage(e) }
          : link.ok && pay && canSendCard()
          ? { key: 'wa', label, onSelect: () => api.openSend(e) }
          : link.ok
          ? {
              key: 'wa',
              label,
              href: link.url,
              external: true,
              onSelect: () => {
                void backend.recordUsage(session.uid, { whatsapp: 1 });
                novaEmit({ type: 'whatsapp', name: e.customerName });
              },
            }
          : { key: 'wa', label, onSelect: () => toast.show({ tone: 'error', title: link.error }) },
        ...(coarse() ? [{ key: 'call', label: 'Call', href: `tel:${e.customerPhone}` }] : []),
        ...(next ? [{ key: 'next', label: `Mark as ${STATUS_META[next].label}`, onSelect: () => api.changeStatus(e, next) }] : []),
        ...(due > 0 ? [{ key: 'paid', label: 'Mark as paid', onSelect: () => setSheet({ kind: 'pay', entry: e }) }] : []),
        { key: 'delete', label: 'Delete', tone: 'danger', onSelect: () => remove(e) },
      ];
    } else if (sheet.kind === 'send') {
      const { link } = whatsappFor(e, shop);
      const sent = () => {
        void backend.recordUsage(session.uid, { whatsapp: 1 });
        novaEmit({ type: 'whatsapp', name: e.customerName });
      };
      title = `Send to ${firstName(e.customerName)}`;
      // WhatsApp lets a website open a chat with text, but a picture has to go through the share menu.
      message = 'The QR card goes through your share menu: choose WhatsApp, then the chat.';
      actions = [
        {
          key: 'card',
          label: 'Message with QR card',
          tone: 'bold',
          onSelect: () => {
            void sendCard(e, shop).then((r) => {
              if (r === 'card') sent();
              if (r === 'error') toast.show({ tone: 'error', title: 'Couldn’t share the QR card', text: 'Send the message only; its link opens the customer’s UPI app.' });
            });
          },
        },
        link.ok
          ? { key: 'text', label: 'Message only', href: link.url, external: true, onSelect: sent }
          : { key: 'text', label: 'Message only', onSelect: () => toast.show({ tone: 'error', title: link.error }) },
      ];
    } else if (sheet.kind === 'collect') {
      title = `Collect ${formatINR(due)}?`;
      message = `Before giving ${firstName(e.customerName)}’s ${item} back.`;
      actions = [
        { key: 'cash', label: 'Paid by Cash', tone: 'bold', onSelect: () => void doStatus(e, 'delivered', 'cash') },
        { key: 'upi', label: 'Paid by UPI', tone: 'bold', onSelect: () => void doStatus(e, 'delivered', 'upi') },
        { key: 'later', label: 'Not paid yet', onSelect: () => void doStatus(e, 'delivered') },
      ];
    } else {
      title = `Received ${formatINR(due)}?`;
      message = `${firstName(e.customerName)}’s ${item}`;
      actions = [
        { key: 'cash', label: 'Cash', tone: 'bold', onSelect: () => void doPay(e, 'cash') },
        { key: 'upi', label: 'UPI', tone: 'bold', onSelect: () => void doPay(e, 'upi') },
      ];
    }
  }

  return (
    <Ctx.Provider value={api}>
      {children}
      <ActionSheet open={!!sheet} onClose={close} title={title} message={message} actions={actions} />
      {readyEntry && <ReadyOrderDrawer entry={readyEntry} shop={shop} backend={backend} uid={session.uid} onClose={() => setReadyEntry(null)} />}
    </Ctx.Provider>
  );
}

export function useEntryActions(): EntryActionsApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useEntryActions must be used inside EntryActionsProvider');
  return ctx;
}
