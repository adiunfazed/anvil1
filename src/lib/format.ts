const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

export function formatDate(d: Date | null | undefined): string {
  return d ? dateFmt.format(d) : '—';
}

export function formatDateTime(d: Date | null | undefined): string {
  return d ? `${dateFmt.format(d)}, ${timeFmt.format(d)}` : '—';
}

/** "Just now", "12 min ago", "Today, 4:30 pm", "Yesterday", "3 Oct" */
export function formatRelative(d: Date | null | undefined, now = new Date()): string {
  if (!d) return 'Saving…';
  const diff = now.getTime() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d >= startOfToday) return `Today, ${timeFmt.format(d)}`;
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000);
  if (d >= startOfYesterday) return 'Yesterday';
  if (d.getFullYear() === now.getFullYear()) return shortDateFmt.format(d);
  return dateFmt.format(d);
}

/** Expected-completion dates are stored as local YYYY-MM-DD strings. */
export function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

export function describeDue(value: string | null | undefined, now = new Date()): { label: string; overdue: boolean } | null {
  const date = parseLocalDate(value);
  if (!date) return null;
  const today = parseLocalDate(todayISO(now))!;
  const days = Math.round((date.getTime() - today.getTime()) / 86400000);
  if (days === 0) return { label: 'Due today', overdue: false };
  if (days === 1) return { label: 'Due tomorrow', overdue: false };
  if (days < 0) return { label: `Overdue · ${shortDateFmt.format(date)}`, overdue: true };
  return { label: `Due ${shortDateFmt.format(date)}`, overdue: false };
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Move focus to the first invalid field after React has rendered errors. */
export function focusFirstInvalid(): void {
  window.setTimeout(() => {
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, 0);
}

/** Money in a small space: ₹950, ₹12.5K, ₹1.7L (Indian lakhs). */
export function compactINR(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  const trim = (v: number) => (v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, ''));
  if (n >= 10_000_000) return `₹${trim(n / 10_000_000)}Cr`;
  if (n >= 100_000) return `₹${trim(n / 100_000)}L`;
  if (n >= 10_000) return `₹${trim(n / 1000)}K`;
  return `₹${n.toLocaleString('en-IN')}`;
}
