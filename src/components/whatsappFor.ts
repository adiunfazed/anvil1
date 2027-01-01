import type { Entry, Shop } from '../data/types';
import { balanceDue, payPageUrl, type PayRequest } from '../lib/payments';
import { buildWhatsAppLink, composeMessage, whatsappAction } from '../lib/whatsapp';
import { statusLinkFor } from '../app/trackLinks';

/** Everything needed to message a customer about an entry: the text, the chat link and, when money is due, the payment. */
export function whatsappFor(entry: Entry, shop: Shop) {
  const balance = balanceDue(entry);
  // The payment goes in "ready" messages and payment reminders, when the shop has a UPI ID.
  const pay: PayRequest | null =
    shop.upiId && balance > 0 && entry.status !== 'in_progress'
      ? { upiId: shop.upiId, payee: shop.shopName, amount: balance, entryId: entry.entryId }
      : null;
  const message = composeMessage({
    status: entry.status,
    customerName: entry.customerName,
    itemName: entry.itemName,
    brandModel: entry.brandModel,
    estimatedCost: entry.estimatedCost,
    amountPaid: entry.amountPaid,
    expectedCompletionDate: entry.expectedCompletionDate,
    entryId: entry.entryId,
    shopName: shop.shopName,
    payUrl: pay ? payPageUrl(window.location.origin, pay) : null,
    statusUrl: entry.status === 'in_progress' ? statusLinkFor(entry.entryId) : null,
  });
  return {
    link: buildWhatsAppLink(entry.customerPhone, message),
    label: whatsappAction(entry.status, balance),
    message,
    pay,
    item: [entry.itemName, entry.brandModel].filter(Boolean).join(' · '),
  };
}
