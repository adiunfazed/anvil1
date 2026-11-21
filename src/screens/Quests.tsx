/** This week's three quests on the Train tab, and a quiet note when one gets done. */
import { useEffect, useRef, type ReactNode } from 'react';
import { Accessibility, CalendarCheck, Check, Drumstick, Layers, Target, Trophy } from 'lucide-react';
import { QUEST_XP, type Quest, type QuestKind } from '../lib/quests';
import { useQuests } from '../store/quests';
import { useStore } from '../store/store';
import { Card, cx, H2, toast } from '../ui/kit';
import { play } from '../ui/sound';
import { cueSpotr } from '../ui/spotrLive';

const ICON: Record<QuestKind, ReactNode> = {
  days: <CalendarCheck size={19} />,
  sets: <Layers size={19} />,
  record: <Trophy size={19} />,
  muscle: <Target size={19} />,
  protein: <Drumstick size={19} />,
  cooldown: <Accessibility size={20} />,
};

/** what a day of progress is called for each kind, for "2 of 4 days" */
const UNIT: Record<QuestKind, [string, string]> = {
  days: ['day', 'days'],
  sets: ['set', 'sets'],
  record: ['record', 'records'],
  muscle: ['day', 'days'],
  protein: ['day', 'days'],
  cooldown: ['cool-down', 'cool-downs'],
};

function daysLeft(): string {
  const d = (new Date().getDay() + 6) % 7; // Mon = 0
  const left = 6 - d;
  return left === 0 ? 'Last day' : `${left + 1} days left`;
}

export function QuestsCard() {
  const quests = useQuests();
  const done = quests.filter((q) => q.done).length;
  return (
    <section className="mt-8">
      <H2 right={<span className="text-[13px] font-semibold text-muted num">{done === quests.length ? 'All done this week' : daysLeft()}</span>}>Weekly quests</H2>
      <Card className="divide-y divide-rule">
        {quests.map((q) => (
          <Row key={q.id} q={q} />
        ))}
      </Card>
    </section>
  );
}

function Row({ q }: { q: Quest }) {
  const [one, many] = UNIT[q.kind];
  return (
    <div className="flex items-center gap-3 px-4 py-3.5" aria-label={`${q.title}: ${q.done ? 'done' : `${q.have} of ${q.target}`}, ${QUEST_XP} XP`} role="group">
      <span className={cx('w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0', q.done ? 'bg-heat text-on-heat' : 'bg-accent/12 text-accent-ink')}>{q.done ? <Check size={18} strokeWidth={3} /> : ICON[q.kind]}</span>
      <span className="flex-1 min-w-0">
        <span className={cx('block text-[15px] font-bold leading-tight', q.done ? 'text-muted' : 'text-ink')}>{q.title}</span>
        {q.done ? (
          <span className="block text-[13px] text-accent-ink font-semibold mt-1">Done</span>
        ) : (
          <span className="flex items-center gap-2.5 mt-1.5">
            <span className="flex-1 h-1.5 rounded-full bg-sunk overflow-hidden max-w-[160px]">
              <span className="block h-full rounded-full bg-heat" style={{ width: `${Math.max(q.have ? 6 : 0, (q.have / q.target) * 100)}%` }} />
            </span>
            <span className="text-[12px] text-muted num shrink-0">
              {q.have} of {q.target} {q.target === 1 ? one : many}
            </span>
          </span>
        )}
      </span>
      <span className={cx('text-[13px] font-bold num shrink-0', q.done ? 'text-accent-ink' : 'text-dim')}>+{QUEST_XP}</span>
    </div>
  );
}

/**
 * Says when a quest gets done, wherever it happened (a workout, a meal, a cool-down, or another
 * phone syncing in). Quests already told are remembered on this phone per week, so nothing is
 * said twice.
 */
export function QuestWatcher() {
  const quests = useQuests();
  const space = useStore((s) => s.space);
  const timer = useRef(0);
  const pending = useRef<Quest[]>([]);
  useEffect(() => {
    if (!quests.length) return;
    const week = quests[0].id.split(':')[0];
    const key = `anvil:${space}:questsSeen`;
    let seen: { week: string; ids: string[] } = { week, ids: [] };
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (v && v.week === week && Array.isArray(v.ids)) seen = v;
    } catch {}
    const fresh = quests.filter((q) => q.done && !seen.ids.includes(q.id));
    // a quest undone (a session deleted) can be told again when it's done again
    const ids = quests.filter((q) => q.done).map((q) => q.id);
    try {
      localStorage.setItem(key, JSON.stringify({ week, ids }));
    } catch {
      return; // can't remember what was said, so say nothing rather than repeat it
    }
    if (!fresh.length) return;
    pending.current.push(...fresh);
    if (timer.current) return;
    // after whatever the action itself says (Saved, New rank…)
    timer.current = window.setTimeout(() => {
      const told = pending.current;
      pending.current = [];
      timer.current = 0;
      play('weekGoal');
      cueSpotr('proud');
      toast(told.length === 1 ? `Quest done: ${told[0].title} · +${QUEST_XP} XP` : `${told.length} quests done · +${told.length * QUEST_XP} XP`);
    }, 2200);
  }, [quests, space]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return null;
}
