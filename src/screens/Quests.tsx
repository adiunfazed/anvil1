/** Today's quest on the Train tab, and a quiet note when it gets done. */
import { useEffect, useRef, type ReactNode } from 'react';
import { Accessibility, Check, ChevronRight, Drumstick, Dumbbell, Layers, Trophy, Utensils } from 'lucide-react';
import { QUEST_XP, type QuestKind } from '../lib/quests';
import { useQuest } from '../store/quests';
import { qualifies } from '../lib/streak';
import { getState, useStore } from '../store/store';
import { cx, toast } from '../ui/kit';
import { play } from '../ui/sound';
import { cueSpotr } from '../ui/spotrLive';
import { setUI } from '../ui/uiState';

const ICON: Record<QuestKind, ReactNode> = {
  workout: <Dumbbell size={20} />,
  sets: <Layers size={20} />,
  record: <Trophy size={20} />,
  cooldown: <Accessibility size={21} />,
  protein: <Drumstick size={20} />,
  meals: <Utensils size={20} />,
};

/** what each step is called, for "8 of 15 sets" */
const UNIT: Partial<Record<QuestKind, [string, string]>> = { sets: ['set', 'sets'], meals: ['meal', 'meals'] };

/** where a tap takes you, for quests the Today card above doesn't already start */
const GO: Partial<Record<QuestKind, () => void>> = {
  // tailored to your latest session in the last 3 days, like the rest-day plan
  cooldown: () => {
    const cutoff = Date.now() - 3 * 864e5;
    const last = getState().workouts.filter((w) => qualifies(w) && w.startedAt >= cutoff).sort((a, b) => b.startedAt - a.startedAt)[0];
    setUI({ cooldown: { workoutId: null, basedOn: last?.id } });
  },
  protein: () => setUI({ tab: 'body', bodySeg: 'today' }),
  meals: () => setUI({ tab: 'body', bodySeg: 'today' }),
};

export function QuestCard() {
  const q = useQuest();
  const unit = UNIT[q.kind];
  const go = !q.done ? GO[q.kind] : undefined;
  const body = (
    <>
      <span className={cx('w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0 transition-colors', q.done ? 'bg-heat text-on-heat' : 'bg-accent/12 text-accent-ink')}>{q.done ? <Check size={20} strokeWidth={3} /> : ICON[q.kind]}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[12px] font-semibold text-muted">Today’s quest</span>
        <span className={cx('block text-[16px] font-bold leading-tight mt-0.5', q.done ? 'text-muted' : 'text-ink')}>{q.title}</span>
        {q.done ? (
          <span className="block text-[13px] text-muted mt-1">Done. A new one at midnight.</span>
        ) : unit ? (
          <span className="flex items-center gap-2.5 mt-1.5">
            <span className="flex-1 h-1.5 rounded-full bg-sunk overflow-hidden max-w-[150px]">
              <span className="block h-full rounded-full bg-heat transition-[width] duration-500" style={{ width: `${(q.have / q.target) * 100}%` }} />
            </span>
            <span className="text-[12px] text-muted num shrink-0">
              {q.have} of {q.target} {q.target === 1 ? unit[0] : unit[1]}
            </span>
          </span>
        ) : (
          <span className="block text-[13px] text-muted mt-1 leading-snug">{q.why}</span>
        )}
      </span>
      <span className={cx('shrink-0 h-7 px-2.5 rounded-full inline-flex items-center text-[13px] font-bold num', q.done ? 'bg-heat/15 text-accent-ink' : 'bg-sunk text-muted')}>+{QUEST_XP} XP</span>
      {go && <ChevronRight size={18} className="text-dim shrink-0 -ml-1" />}
    </>
  );
  const label = `Today’s quest: ${q.title}. ${q.done ? 'Done' : unit ? `${q.have} of ${q.target}` : 'Not done yet'}. ${QUEST_XP} XP.`;
  return (
    <div className={cx('mt-3 rounded-card transition-[box-shadow,border-color] duration-500', q.done ? 'bg-surface border border-rule' : 'quest-glow')}>
      {go ? (
        <button onClick={() => (play('select'), go())} aria-label={label} className="btn relative w-full flex items-center gap-3.5 p-4 text-left rounded-card">
          {body}
        </button>
      ) : (
        <div role="group" aria-label={label} className="relative flex items-center gap-3.5 p-4">
          {body}
        </div>
      )}
    </div>
  );
}

/**
 * Says when today's quest gets done, wherever it happened (a workout, a meal, a cool-down, or
 * another phone syncing in). Remembered on this phone per day, so it's never said twice.
 */
export function QuestWatcher() {
  const q = useQuest();
  const space = useStore((s) => s.space);
  const timer = useRef(0);
  useEffect(() => {
    const key = `anvil:${space}:questSeen`;
    let seen = '';
    try {
      seen = localStorage.getItem(key) ?? '';
    } catch {}
    if (!q.done) {
      // undone (a session deleted): it can be told again when it's done again
      if (seen === q.id) {
        try {
          localStorage.removeItem(key);
        } catch {}
      }
      return;
    }
    if (seen === q.id) return;
    try {
      localStorage.setItem(key, q.id);
    } catch {
      return; // can't remember it was said, so say nothing rather than repeat it
    }
    clearTimeout(timer.current);
    // after whatever the action itself says (Saved, New rank…)
    const title = q.title;
    timer.current = window.setTimeout(() => {
      play('weekGoal');
      cueSpotr('proud');
      toast(`Quest done: ${title} · +${QUEST_XP} XP`);
    }, 2200);
  }, [q.id, q.done, space]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return null;
}
