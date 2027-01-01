import type {
  AccessChange,
  Activity,
  Customer,
  Entry,
  EntryInput,
  EntryStatus,
  HostBilling,
  HostData,
  HostUser,
  OnboardingInput,
  PaymentRecord,
  Session,
  Shop,
  UsageDelta,
  UserProfile,
} from './types';
import type { PaymentMethod } from '../lib/payments';
import type { TrackFields, TrackRecord } from '../lib/track';
import type { PaidPlan } from '../lib/plans';

export type Unsubscribe = () => void;
export type ErrorCallback = (error: unknown) => void;

/** `queued` = device is offline; the write is saved locally and syncs later. */
export interface WriteResult {
  queued: boolean;
}

export interface Account {
  user: UserProfile | null;
  shop: Shop | null;
}

/** A pending phone sign-in: confirm with the 6-digit SMS code. */
export interface PhoneSignIn {
  confirm(code: string): Promise<void>;
  cancel(): void;
}

export interface ShopProfileInput {
  shopName: string;
  shopPhone: string;
  shopType: Shop['shopType'];
  /** Left out when it isn't being changed (so saving the rest never depends on it). */
  upiId?: string | null;
  city?: string | null;
}

/** Recording the rest of the price as paid (in full). */
export interface PaymentInput {
  method: PaymentMethod;
  /** The entry's price: after this, amountPaid equals it. */
  price: number;
}

/**
 * Everything the UI needs from the backend. The production implementation is
 * Firebase (firebaseBackend.ts). A clearly labelled, dev-only demo
 * implementation exists for previewing the interface without a project.
 */
export interface Backend {
  readonly kind: 'firebase' | 'demo';

  onSession(cb: (session: Session | null) => void): Unsubscribe;
  signInWithGoogle(): Promise<void>;
  /** Sends an SMS code. `container` hosts the invisible reCAPTCHA. */
  startPhoneSignIn(e164: string, container: HTMLElement): Promise<PhoneSignIn>;
  signOut(): Promise<void>;

  subscribeAccount(uid: string, cb: (account: Account) => void, onError: ErrorCallback): Unsubscribe;
  /** Creates the shop. It starts a free trial if this Google account (or phone) never had one; `trial` says whether it did. */
  completeOnboarding(session: Session, input: OnboardingInput): Promise<{ trial: boolean }>;
  updateOwnerName(uid: string, ownerName: string): Promise<WriteResult>;
  updateShop(uid: string, input: ShopProfileInput): Promise<WriteResult>;
  /** Every entry in the shop (for the CSV download). Requires a connection. */
  exportEntries(shopId: string): Promise<Entry[]>;
  deleteAccount(session: Session): Promise<void>;

  /** All In Progress + Ready entries, newest update first. */
  subscribeActiveEntries(shopId: string, cb: (entries: Entry[]) => void, onError: ErrorCallback): Unsubscribe;
  /** Most recent Delivered entries. */
  subscribeDeliveredEntries(
    shopId: string,
    max: number,
    cb: (entries: Entry[], hasMore: boolean) => void,
    onError: ErrorCallback,
  ): Unsubscribe;
  subscribeEntry(shopId: string, entryId: string, cb: (entry: Entry | null) => void, onError: ErrorCallback): Unsubscribe;
  subscribeActivity(shopId: string, entryId: string, cb: (items: Activity[]) => void, onError: ErrorCallback): Unsubscribe;

  /** Every customer (one per phone number) with visit counts. */
  subscribeCustomers(shopId: string, cb: (customers: Customer[]) => void, onError: ErrorCallback): Unsubscribe;
  /** All entries for one phone number, newest first. */
  subscribeCustomerEntries(shopId: string, phone: string, cb: (entries: Entry[]) => void, onError: ErrorCallback): Unsubscribe;

  /** Exact lookups that reach the full history (beyond what is loaded). */
  findEntryById(shopId: string, entryId: string): Promise<Entry | null>;
  findEntriesByPhone(shopId: string, e164: string): Promise<Entry[]>;

  createEntry(shopId: string, actorUid: string, entryId: string, input: EntryInput): Promise<WriteResult>;
  updateEntry(shopId: string, actorUid: string, entryId: string, input: EntryInput): Promise<WriteResult>;
  /** Moves the entry to another status; with `payment`, also records it as paid in full, in the same write. */
  changeStatus(shopId: string, actorUid: string, entryId: string, from: EntryStatus, to: EntryStatus, payment?: PaymentInput): Promise<WriteResult>;
  /** Records the rest of the price as paid (in full). */
  recordPayment(shopId: string, actorUid: string, entryId: string, payment: PaymentInput): Promise<WriteResult>;
  deleteEntry(shopId: string, entryId: string): Promise<WriteResult>;

  /** The owner's status-link records (one per entry that has a link). Fails if the rules for them aren't published. */
  subscribeTracks(uid: string, cb: (tracks: TrackRecord[]) => void, onError: ErrorCallback): Unsubscribe;
  /** Creates or refreshes a status-link record. */
  saveTrack(token: string, fields: TrackFields): Promise<void>;
  deleteTrack(token: string): Promise<void>;

  /** Usage counters for the host dashboard (best effort, never blocks the app). */
  recordUsage(uid: string, delta: UsageDelta): Promise<void>;

  /** The owner's own payments, newest first. */
  subscribePayments(uid: string, cb: (payments: PaymentRecord[]) => void, onError: ErrorCallback): Unsubscribe;
  /** Sends a UPI payment for the host to check. Fails with AppError('utr-used') if the UTR was used before. */
  submitPayment(session: Session, shop: Shop, plan: PaidPlan, utr: string): Promise<void>;

  /** Host only: every user with usage, and the last 30 days of activity. */
  hostLoad(): Promise<HostData>;
  /** Host only: payments and the log of access changes. */
  hostBilling(): Promise<HostBilling>;
  /** Host only. Approving gives the plan's access (added to any time left) in the same write. Logged. */
  adminReviewPayment(payment: PaymentRecord, approve: boolean, note: string | null): Promise<void>;
  /** Host only: grant, extend, set an end date, revoke or reactivate access by hand. Logged. */
  adminChangeAccess(user: HostUser, change: AccessChange, note: string | null): Promise<void>;
  /** Host only: pause or unpause an account. Logged. */
  adminSetSuspended(user: HostUser, suspended: boolean): Promise<void>;
}
