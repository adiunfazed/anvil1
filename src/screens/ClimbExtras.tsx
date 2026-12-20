/**
 * Around the climb map: where you stand at a glance (rank, progress, your pace to the next rank),
 * and a feed of what earned your XP lately, so the number never feels like a mystery.
 * Everything here is worked out from the same counts as the rank itself (screens/Standing).
 */
import { useMemo } from 'react';
import { Dumbbell, Shield, Sparkles, Utensils, Wind } from 'lucide-react';
import { POINTS, type RankInfo } from '../lib/rank';
import { QUEST_XP } from '../lib/quests';
import { STRETCH_XP } from '../lib/stretches';
import { SHIELD_COST } from '../lib/streak';
import { useStore } from '../store/store';
import { RANK_COLOR, RankEmblem } from '../ui/ranks';

const DAY = 864e5;
const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const at12 = (date: string) => new Date(date + 'T12:00').getTime();

interface Ev {
  at: number;
  xp: number;
  title: string;
  detail: string;
  icon: 'lift' | 'food' | 'stretch' | 'quest' | 'shield';
}

type Standing = {
  rank: RankInfo;
  sessions: { workoutId: string; at: number; session: number; sets: number; records: number; total: number }[];
  food: { days: { date: string; logged: number; protein: number; kcal: number; total: number }[] };
  stretch: { days: string[] };
  quests: { quests: { date: string; title: string; done: boolean }[] };
};

function events(s: Standing, names: Map<string, string>, buys: number[]): Ev[] {
  const out: Ev[] = [];
  for (const p of s.sessions) {
    const prs = Math.round(p.records / POINTS.perRecord);
    const parts = [`Finished +${p.session}`, p.sets ? `${p.sets / POINTS.perSet} sets +${p.sets}` : '', prs ? `${prs} PR${prs > 1 ? 's' : ''} +${p.records}` : ''].filter(Boolean);
    out.push({ at: p.at, xp: p.total, title: names.get(p.workoutId) ?? 'Workout', detail: parts.join(' · '), icon: 'lift' });
  }
  for (const d of s.food.days) {
    const parts = [d.protein ? 'protein' : '', d.kcal ? 'calories' : '', d.logged ? 'meals logged' : ''].filter(Boolean);
    out.push({ at: at12(d.date), xp: d.total, title: 'Food targets', detail: parts.join(', '), icon: 'food' });
  }
  for (const d of s.stretch.days) out.push({ at: at12(d) + 1, xp: STRETCH_XP, title: 'Cool-down', detail: 'Stretched that day', icon: 'stretch' });
  for (const q of s.quests.quests) if (q.done) out.push({ at: at12(q.date) + 2, xp: QUEST_XP, title: q.title, detail: 'Daily quest', icon: 'quest' });
  for (const b of buys) out.push({ at: b, xp: -SHIELD_COST, title: 'Streak shield', detail: 'Bought with XP', icon: 'shield' });
  return out.sort((a, b) => b.at - a.at);
}

/** XP earned in the last 28 days, per week. */
function weeklyPace(evs: Ev[], now = Date.now()): number {
  const xp = evs.filter((e) => e.at > now - 28 * DAY && e.xp > 0).reduce((a, e) => a + e.xp, 0);
  return xp / 4;
}

export function useClimb(s: Standing) {
  const ws = useStore((x) => x.workouts);
  const buys = useStore((x) => x.settings.shieldBuys);
  return useMemo(() => {
    const names = new Map(ws.map((w) => [w.id, w.name]));
    const evs = events(s, names, buys);
    const now = Date.now();
    const weekStart = now - 7 * DAY;
    return { evs, pace: weeklyPace(evs, now), week: evs.filter((e) => e.at > weekStart).reduce((a, e) => a + e.xp, 0) };
  }, [s, ws, buys]);
}

/** Your rank, the bar to the next one, and roughly how long at your recent pace. */
export function ClimbHeader({ info, pace, week }: { info: RankInfo; pace: number; week: number }) {
  const r = info.rank;
  const weeks = pace > 0 ? Math.ceil(info.toNext / pace) : null;
  return (
    <div className="rounded-[20px] bg-sunk border border-rule p-4">
      <div className="flex items-center gap-3.5">
        <RankEmblem rank={r.key} level={r.level} size={52} />
        <div className="flex-1 min-w-0">
          <div className="display text-[22px] text-ink leading-none">{r.name}</div>
          <div className="text-[13px] text-muted mt-1 num">{fmt(info.points)} XP</div>
        </div>
        <div className="text-right shrink-0">
          <div className={week >= 0 ? 'text-[17px] font-bold text-accent-ink num' : 'text-[17px] font-bold text-muted num'}>
            {week > 0 ? '+' : ''}
            {fmt(week)}
          </div>
          <div className="text-[11px] font-semibold text-dim">this week</div>
        </div>
      </div>
      <div className="mt-3.5 h-2 rounded-full bg-ground overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.max(3, info.progress * 100)}%`, background: RANK_COLOR[info.next.key] }} />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-ink font-semibold num">
          {fmt(info.toNext)} XP to {info.next.name}
        </span>
        <span className="text-muted num">{weeks === null ? 'Train to set a pace' : weeks <= 1 ? 'about a week at your pace' : `about ${weeks} weeks at your pace`}</span>
      </div>
    </div>
  );
}

const ICON = {
  lift: <Dumbbell size={16} />,
  food: <Utensils size={16} />,
  stretch: <Wind size={16} />,
  quest: <Sparkles size={16} />,
  shield: <Shield size={16} />,
};

function dayLabel(t: number, now = Date.now()): string {
  const d = new Date(t);
  const today = new Date(now);
  const yest = new Date(now - DAY);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** The last few things that earned (or spent) XP, grouped by day. */
export function XPFeed({ evs, limit = 10 }: { evs: Ev[]; limit?: number }) {
  const xs = evs.slice(0, limit);
  if (!xs.length) return <p className="text-[14px] text-muted">Finish a workout and your XP shows up here.</p>;
  const groups: { label: string; items: Ev[] }[] = [];
  for (const e of xs) {
    const label = dayLabel(e.at);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(e);
    else groups.push({ label, items: [e] });
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="text-[12px] font-semibold text-dim mb-1">{g.label}</div>
          <ul className="divide-y divide-rule">
            {g.items.map((e, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className="w-8 h-8 rounded-[10px] bg-sunk border border-rule text-muted flex items-center justify-center shrink-0">{ICON[e.icon]}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-ink truncate">{e.title}</span>
                  <span className="block text-[12px] text-dim truncate">{e.detail}</span>
                </span>
                <span className={e.xp >= 0 ? 'text-[14px] font-bold text-accent-ink num shrink-0' : 'text-[14px] font-bold text-muted num shrink-0'}>
                  {e.xp >= 0 ? '+' : '−'}
                  {fmt(Math.abs(e.xp))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
