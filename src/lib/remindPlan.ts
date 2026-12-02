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
