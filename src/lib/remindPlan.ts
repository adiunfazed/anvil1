/**
 * When each training reminder or alarm fires over the coming days: up to 2 daily times, only on
 * training days, skipping today once you've trained. Pure, unit-tested.
 */
export interface Slot {
  time: string; // "18:30"
  alarm: boolean;
}
export interface Planned {
  slot: number; // 0 or 1
  day: number; // days from today
  at: Date;
  title: string;
  body: string;
}

export function planReminders(o: { slots: Slot[]; days: boolean[]; names: (string | null)[]; skipToday: boolean; now: Date; daysAhead: number }): Planned[] {
  const out: Planned[] = [];
  o.slots.slice(0, 2).forEach((s, slot) => {
    const [h, m] = s.time.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
    for (let i = 0; i < o.daysAhead; i++) {
      const at = new Date(o.now.getFullYear(), o.now.getMonth(), o.now.getDate() + i, h, m, 0, 0);
      if (at.getTime() <= o.now.getTime() + 30000) continue;
      if (i === 0 && o.skipToday) continue;
      const wd = (at.getDay() + 6) % 7; // Mon = 0
      if (!o.days[wd]) continue;
      const name = o.names[wd];
      out.push({
        slot,
        day: i,
        at,
        title: name ? `${name} today` : 'Time to train',
        body: name ? 'Your session is ready. Tap to start.' : 'Open ANVIL and log your session.',
      });
    }
  });
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * When you usually start training, from the last 8 weeks (at least 4 sessions): the middle start
 * time, so one odd late session doesn't move it. `remind` is that time on a 15-minute step, a
 * quarter of an hour early so the nudge lands before you would normally leave.
 */
export function usualTrainingTime(starts: number[], now: number): { usual: string; remind: string } | null {
  const mins = starts
    .filter((t) => t <= now && t > now - 56 * 864e5)
    .map((t) => {
      const d = new Date(t);
      return d.getHours() * 60 + d.getMinutes();
    })
    .sort((a, b) => a - b);
  if (mins.length < 4) return null;
  const mid = mins.length % 2 ? mins[(mins.length - 1) / 2] : (mins[mins.length / 2 - 1] + mins[mins.length / 2]) / 2;
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const usual = Math.round(mid);
  const remind = Math.max(0, Math.round((mid - 15) / 15) * 15);
  return { usual: hhmm(usual), remind: hhmm(remind) };
}
