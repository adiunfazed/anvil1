/** Plans, account summaries and admin statistics. Pure functions, unit-tested. */

const DAY = 86400000;

// ---------- entitlement (this user's plan) ----------

export interface Entitlement {
  plan: 'free' | 'premium';
  /** Premium end time; null = no end (lifetime). Ignored on the free plan. */
  until: number | null;
  suspended: boolean;
  updatedAt: number;
}
export const FREE: Entitlement = { plan: 'free', until: null, suspended: false, updatedAt: 0 };

export function normaliseEntitlement(raw: any): Entitlement {
  if (!raw || typeof raw !== 'object') return FREE;
  const until = typeof raw.until === 'number' && Number.isFinite(raw.until) ? raw.until : null;
  return {
    plan: raw.plan === 'premium' ? 'premium' : 'free',
    until,
    suspended: raw.suspended === true,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

export function isPremium(e: Entitlement, now = Date.now()): boolean {
  return e.plan === 'premium' && (e.until === null || e.until > now);
}

/** "Premium until 12 Nov 2026", "Premium for life", "Free plan", "Premium ended 3 Oct 2026". */
export function planText(e: Entitlement, now = Date.now()): string {
  if (e.plan !== 'premium') return 'Free plan';
  if (e.until === null) return 'Premium for life';
  return e.until > now ? `Premium until ${fmtDate(e.until)}` : `Premium ended ${fmtDate(e.until)}`;
}

export function fmtDate(t: number): string {
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}


export interface LocalStats {
  sessions: number;
  sessionsWeek: number;
  firstSessionAt: number | null;
  lastSessionAt: number | null;
}

/** Counts from finished sessions on this device. Pure, so it is unit-tested. */
export function statsFrom(workouts: { endedAt?: number | null; startedAt: number; deleted?: boolean }[], now = Date.now()): LocalStats {
  const done = workouts.filter((w) => !w.deleted && typeof w.endedAt === 'number');
  let first: number | null = null;
  let last: number | null = null;
  let week = 0;
  for (const w of done) {
    const end = w.endedAt as number;
    if (first === null || w.startedAt < first) first = w.startedAt;
    if (last === null || end > last) last = end;
    if (end > now - 7 * DAY) week++;
  }
  return { sessions: done.length, sessionsWeek: Math.min(week, 100), firstSessionAt: first, lastSessionAt: last };
}

export function platformOf(ua: string): 'ios' | 'android' | 'desktop' | 'other' {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}


export interface AccountRow extends LocalStats {
  uid: string;
  email: string | null;
  name: string;
  createdAt: number;
  lastSeenAt: number;
  platform: string;
  installed: boolean;
  version: string;
  ent: Entitlement;
  note: string;
}


/** New Premium end after granting `days` (extends a running Premium; null days = lifetime). */
export function extendUntil(e: Entitlement, days: number | null, now = Date.now()): number | null {
  if (days === null) return null;
  if (isPremium(e, now) && e.until === null) return null; // already lifetime
  const from = isPremium(e, now) && e.until !== null ? e.until : now;
  return from + days * DAY;
}



export function accountsCsv(rows: AccountRow[]): string {
  const iso = (t: number | null) => (t ? new Date(t).toISOString() : '');
  const head = ['uid', 'email', 'name', 'joined', 'last_opened', 'sessions', 'sessions_last_7_days', 'first_session', 'last_session', 'platform', 'installed', 'version', 'plan', 'premium_until', 'suspended', 'note'];
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    // names and notes come from users: a cell starting with = + - @ (or tab/CR) would run as a
    // spreadsheet formula when the admin opens the file, so make it plain text with a leading '
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out = [head];
  for (const r of rows)
    out.push([
      r.uid, r.email ?? '', r.name, iso(r.createdAt), iso(r.lastSeenAt), String(r.sessions), String(r.sessionsWeek), iso(r.firstSessionAt), iso(r.lastSessionAt),
      r.platform, r.installed ? 'yes' : 'no', r.version, isPremium(r.ent) ? 'premium' : 'free', r.ent.plan === 'premium' ? (r.ent.until === null ? 'lifetime' : iso(r.ent.until)) : '', r.ent.suspended ? 'yes' : 'no', r.note,
    ].map(String));
  return out.map((r) => r.map(cell).join(',')).join('\n');
}

export interface AdminStats {
  users: number;
  newWeek: number;
  openedWeek: number;
  trainedWeek: number;
  premium: number;
  suspended: number;
  sessions: number;
  /** average sessions in the last 7 days among users who trained in that window; null if none */
  perTrained: number | null;
  /** sign-ups per week, oldest first; `start` = the week's Monday 00:00 local */
  weeks: { start: number; count: number }[];
}

export function adminStats(rows: AccountRow[], now = Date.now(), nWeeks = 8): AdminStats {
  const wk = now - 7 * DAY;
  const trained = rows.filter((r) => r.lastSessionAt !== null && r.lastSessionAt > wk);
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // this Monday
  const weeks: { start: number; count: number }[] = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const s = new Date(d);
    s.setDate(d.getDate() - 7 * i);
    weeks.push({ start: s.getTime(), count: 0 });
  }
  for (const r of rows) {
    for (let i = weeks.length - 1; i >= 0; i--) {
      if (r.createdAt >= weeks[i].start) {
        weeks[i].count++;
        break;
      }
    }
  }
  return {
    users: rows.length,
    newWeek: rows.filter((r) => r.createdAt > wk).length,
    openedWeek: rows.filter((r) => r.lastSeenAt > wk).length,
    trainedWeek: trained.length,
    premium: rows.filter((r) => isPremium(r.ent, now)).length,
    suspended: rows.filter((r) => r.ent.suspended).length,
    sessions: rows.reduce((a, r) => a + r.sessions, 0),
    perTrained: trained.length ? Math.round((trained.reduce((a, r) => a + r.sessionsWeek, 0) / trained.length) * 10) / 10 : null,
    weeks,
  };
}
