import type { ShopType } from '../config';
import type { PaymentMethod } from '../lib/payments';
import type { PaidPlan, PaymentProvider } from '../lib/plans';

export type EntryStatus = 'in_progress' | 'ready' | 'delivered';
export const ENTRY_STATUSES: EntryStatus[] = ['in_progress', 'ready', 'delivered'];

export interface UserProfile {
  uid: string;
  email: string | null;
  phone: string | null;
  ownerName: string;
  onboardingComplete: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

/** shops/{shopId} where shopId === owner's Firebase Auth UID. */
/** legacy: shops from before plans (always on); none: registered, nothing paid and no trial left; custom: dates set by the host. */
export type SubscriptionPlan = 'monthly' | 'quarterly' | 'lifetime' | 'trial' | 'legacy' | 'none' | 'custom';
export type SubscriptionStatus = 'active' | 'expired';

export interface Shop {
  id: string;
  ownerUid: string;
  ownerEmail: string | null;
  shopName: string;
  shopPhone: string; // E.164
  shopType: ShopType;
  city: string | null;
  /** The paid plan chosen at sign-up (for the payment screen); null if none. */
  selectedPlan: PaidPlan | null;
  /** For the "Pay by UPI" link in WhatsApp messages. Optional. */
  upiId: string | null;
  suspended: boolean;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt: Date | null;
  subscriptionEndsAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

/** Fields the shop owner edits directly. */
export interface EntryInput {
  customerName: string;
  customerPhone: string; // E.164
  itemName: string;
  brandModel: string | null;
  issueDescription: string | null;
  accessories: string | null;
  estimatedCost: number | null; // the price
  /** Paid so far: an advance at drop-off, the rest at pickup. Never more than the price. */
  amountPaid: number;
  expectedCompletionDate: string | null; // YYYY-MM-DD, local date
  internalNotes: string | null;
}

export interface Entry extends EntryInput {
  id: string; // same as entryId
  entryId: string;
  status: EntryStatus;
  /** How the last payment that settled it was made; null if not paid in full, or not recorded. */
  paymentMethod: PaymentMethod | null;
  /** When it was paid in full; null while something is due. */
  paidAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  createdBy: string;
  updatedBy: string;
  lastActivityId: string;
}

export type ActivityAction = 'created' | 'status_changed';

export interface Activity {
  id: string;
  action: ActivityAction;
  previousStatus: EntryStatus | null;
  newStatus: EntryStatus;
  timestamp: Date | null;
  actorUid: string;
}

/** shops/{shopId}/customers/{customerId} — one per phone number. */
export interface Customer {
  id: string; // hash of phone (see lib/customers.ts)
  name: string; // latest name used
  phone: string; // E.164
  visitCount: number;
  firstVisitAt: Date | null;
  lastVisitAt: Date | null;
}

export interface OnboardingInput {
  ownerName: string;
  shopName: string;
  shopPhone: string; // E.164
  shopType: ShopType;
  city: string;
  selectedPlan: PaidPlan | null;
}

export interface Session {
  uid: string;
  email: string | null;
  phone: string | null; // E.164, for phone sign-in
  displayName: string | null;
  provider: 'google' | 'phone' | 'other';
  /** The platform host (verified host Google account or `admin` claim). */
  isAdmin: boolean;
}

/** stats/{uid}: usage counters the app records for the host dashboard. */
export interface UsageDelta {
  minutes?: number;
  sessions?: number;
  entries?: number;
  whatsapp?: number;
}

export interface HostUser {
  uid: string;
  name: string;
  email: string | null;
  phone: string | null;
  shopName: string;
  shopType: string;
  shopPhone: string;
  suspended: boolean;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt: Date | null;
  subscriptionEndsAt: Date | null;
  city: string | null;
  selectedPlan: PaidPlan | null;
  joinedAt: Date | null;
  lastActiveAt: Date | null;
  minutes: number;
  sessions: number;
  entries: number;
  whatsapp: number;
  platform: string | null;
}

export interface HostDay {
  date: string; // YYYY-MM-DD
  users: number;
  minutes: number;
}

export interface HostData {
  users: HostUser[];
  days: HostDay[]; // oldest → newest, 30 days
}

export type PaymentStatus = 'pending' | 'approved' | 'rejected';

/** payments/{utr}: one submitted payment. The document ID is the UTR, so a UTR can only be used once. */
export interface PaymentRecord {
  utr: string;
  uid: string;
  shopName: string;
  email: string | null;
  plan: PaidPlan;
  amount: number;
  days: number;
  provider: PaymentProvider;
  status: PaymentStatus;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  note: string | null;
}

export type AdminAction = 'approve' | 'reject' | 'grant' | 'extend' | 'set-date' | 'revoke' | 'suspend' | 'reactivate';

/** adminLog/{id}: every change the host makes to someone's access. Can't be edited or deleted. */
export interface AdminLogEntry {
  id: string;
  action: AdminAction;
  uid: string;
  shopName: string;
  detail: string;
  by: string;
  at: Date | null;
}

export interface HostBilling {
  payments: PaymentRecord[];
  log: AdminLogEntry[];
}

/** What the host can do to a shop's access by hand. */
export type AccessChange =
  | { kind: 'grant'; plan: PaidPlan }
  | { kind: 'extend'; days: number }
  | { kind: 'set-date'; endsAt: Date }
  | { kind: 'revoke' }
  | { kind: 'reactivate' };

/** Anticipated failure with a message that is safe to show to the user. */
export class AppError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
