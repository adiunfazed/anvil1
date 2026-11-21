/** Streak and rank: the header chips on Train and the two sheets they open. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Moon, Share, Shield, ShieldCheck } from 'lucide-react';
import { FOOD_XP, foodXP, KCAL_BAND, PROTEIN_HIT } from '../lib/nutrition';
import { POINTS, pointsBySession, rankFor } from '../lib/rank';
import { dayKey, MIN_SETS, SHIELD_COST, SHIELD_MAX, shieldSpend, streakInfo } from '../lib/streak';
import { useFood, useTargets } from '../store/food';
import { stretchXP, useStretches } from '../store/recovery';
import { STRETCH_XP } from '../lib/stretches';
import { useStore } from '../store/store';
import { useQuestInput } from '../store/quests';
import { QUEST_XP, questXP } from '../lib/quests';
import { buyShield } from '../store/xp';
import { useToday } from '../ui/useToday';
import { Button, Confirm, cx, IconButton, Sheet, toast } from '../ui/kit';
import { shareMoment } from '../ui/momentCard';
import { RankMap } from './RankMap';
import { Flame, RANK_COLOR, RankEmblem, rankText } from '../ui/ranks';
import { play } from '../ui/sound';
import { cueSpotr } from '../ui/spotrLive';
import { setUI, useUI } from '../ui/uiState';

export function useStanding() {
  const ws = useStore((s) => s.workouts);
  const schedule = useStore((s) => s.settings.schedule);
  const buys = useStore((s) => s.settings.shieldBuys);
  const profile = useStore((s) => s.profile);
  const food = useFood();
  const stretches = useStretches();
  const t = useTargets(profile);
  const qin = useQuestInput(profile);
  const day = useToday(); // rolls over at midnight on its own
  const tk = t.kcal;
  const tp = t.protein;
  return useMemo(() => {
    const pts = pointsBySession(ws);
    const workout = pts.reduce((a, p) => a + p.total, 0);
    const fx = foodXP(food, { kcal: tk, protein: tp });
    const sx = stretchXP(stretches);
    const qx = questXP(qin);
    const spent = shieldSpend(buys);
    return { streak: streakInfo(ws, schedule, Date.now(), buys), rank: rankFor(Math.max(0, workout + fx.total + sx.total + qx.total - spent)), sessions: pts, workoutXP: workout, food: fx, stretch: sx, quests: qx, spent };
  }, [ws, schedule, buys, day, food, stretches, tk, tp, qin]);
}

export function StreakChip() {
  const { streak } = useStanding();
  const lit = streak.today === 'done';
  return (
    <button
      onClick={() => (play('select'), setUI({ streakSheet: true }))}
      data-tour="streak"
      aria-label={`Streak: ${streak.current} ${streak.current === 1 ? 'day' : 'days'}`}
      className={cx('btn h-8 pl-1.5 pr-2.5 rounded-full inline-flex items-center gap-1 border', streak.current ? 'border-accent/40 bg-accent/10' : 'border-rule bg-sunk')}
    >
      <Flame size={19} lit={lit || (streak.current > 0 && streak.today === 'rest')} className={lit ? '' : 'text-dim'} />
      <span className={cx('strong text-[15px] num', streak.current ? 'text-ink' : 'text-muted')}>{streak.current}</span>
    </button>
  );
}

export function RankButton() {
  const { rank } = useStanding();
  return (
    <button onClick={() => (play('select'), setUI({ rankSheet: true }))} data-tour="rank" aria-label={`Rank: ${rank.rank.name}`} className="btn flex flex-col items-center">
      <RankEmblem rank={rank.rank.key} level={rank.rank.level} size={42} />
      <span className="text-[11px] font-semibold mt-0.5" style={{ color: rankText(rank.rank.key) }}>
        {rank.rank.name}
      </span>
    </button>
  );
}

export function StreakSheet() {
  const open = useUI((u) => u.streakSheet);
  const { streak, rank } = useStanding();
  const [buy, setBuy] = useState(false);
  const full = streak.shields >= SHIELD_MAX;
  const canBuy = !full && rank.points >= SHIELD_COST;
  const after = rankFor(rank.points - SHIELD_COST);
  const msg =
    streak.today === 'done'
      ? 'Today is in. See you tomorrow.'
      : streak.today === 'rest'
        ? 'Rest day. Your streak is safe today.'
        : streak.current > 0
          ? `Train today to make it ${streak.current + 1}. Miss it and it goes back to 0.`
          : 'Finish a workout today to start a streak.';
  return (
    <Sheet open={open} onOpenChange={(v) => setUI({ streakSheet: v })} title="Streak">
      <div className="flex items-center gap-4">
        <Flame size={56} lit={streak.current > 0} className="text-dim shrink-0" />
        <div>
          <div className="display-num text-[40px] leading-none text-ink">
            {streak.current}
            <span className="text-[16px] text-muted ml-1.5">{streak.current === 1 ? 'day' : 'days'}</span>
          </div>
          <div className="text-[14px] text-muted mt-1.5">Best: {streak.best}</div>
        </div>
      </div>
      <p className="text-[15px] text-ink font-semibold mt-5">{msg}</p>

      <div className="mt-5 text-[12px] font-semibold text-dim mb-2">Last 2 weeks</div>
      <div className="grid grid-cols-7 gap-1.5">
        {streak.recent.map((d, i) => (
          <DayCell key={d.key} state={d.state} date={d.date} label={i >= 7} />
        ))}
      </div>

      <div className="mt-6 rounded-[14px] border border-rule p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-bold text-ink">Shields</span>
          <span className="flex items-center gap-1.5" aria-label={`${streak.shields} of ${Math.max(SHIELD_MAX, streak.shields)} shields`}>
            {Array.from({ length: Math.max(SHIELD_MAX, streak.shields) }, (_, i) => (
              <span key={i} className={cx('w-8 h-8 rounded-[10px] flex items-center justify-center', i < streak.shields ? 'bg-accent/15 text-accent-ink' : 'bg-sunk text-dim')}>
                {i < streak.shields ? <ShieldCheck size={18} strokeWidth={2.4} /> : <Shield size={17} />}
              </span>
            ))}
          </span>
        </div>
        <p className="text-[14px] text-muted mt-2 leading-snug">A shield covers one missed training day, so your streak keeps going. Train on every planned day for a whole week (Monday to Sunday) to earn one. You can hold {SHIELD_MAX}.</p>
        {full ? (
          <p className="text-[13px] text-dim mt-3">You hold {streak.shields}, the most you can. Another can be earned or bought once one is used.</p>
        ) : (
          <>
            <Button className="w-full mt-3" disabled={!canBuy} onClick={() => setBuy(true)}>
              <Shield size={17} /> Buy a shield for {SHIELD_COST} XP
            </Button>
            <p className="text-[13px] text-dim mt-2 text-center num">{canBuy ? `You have ${rank.points.toLocaleString('en-IN')} XP` : `You have ${rank.points.toLocaleString('en-IN')} XP, ${SHIELD_COST - rank.points} short`}</p>
          </>
        )}
      </div>

      <div className="mt-3 rounded-[14px] bg-sunk p-4 text-[14px] text-muted leading-relaxed">
        <div className="text-ink font-bold mb-1">How it counts</div>
        A day counts when you finish a workout with at least {MIN_SETS} sets ticked. Skip a training day and the streak goes back to 0, unless you have a shield. Rest days in your split don’t count and don’t break it. Training on a rest day still counts.
      </div>
      <Confirm
        open={buy}
        onOpenChange={setBuy}
        title={`Spend ${SHIELD_COST} XP on a shield?`}
        body={`Your XP goes from ${rank.points.toLocaleString('en-IN')} to ${after.points.toLocaleString('en-IN')}${after.rank.i !== rank.rank.i ? `, and your rank goes back to ${after.rank.name}` : ''}. The shield covers your next missed training day${streak.shields ? ', after the one you already hold' : ''}.`}
        confirm="Buy shield"
        onConfirm={() => {
          const r = buyShield();
          if (r.ok) {
            play('weekGoal');
            cueSpotr('proud');
            toast(`Shield added. ${r.xp.toLocaleString('en-IN')} XP left`);
          } else if (r.reason === 'full') toast(`You already hold ${SHIELD_MAX} shields`);
          else if (r.reason === 'xp') toast(`You need ${SHIELD_COST} XP for a shield`);
        }}
      />
    </Sheet>
  );
}


/** Says once when a shield saved the streak (a missed day in the last two days). */
export function useShieldNotice() {
  const { streak } = useStanding();
  const space = useStore((s) => s.space);
  const last = streak.shielded[streak.shielded.length - 1] ?? null;
  useEffect(() => {
    if (!last) return;
    const yest = new Date();
    yest.setDate(yest.getDate() - 2);
    if (last < dayKey(yest)) return; // old history, not news
    const key = `anvil:${space}:shieldSeen`;
    try {
      if ((localStorage.getItem(key) ?? '') >= last) return;
      localStorage.setItem(key, last);
    } catch {
      return;
    }
    const when = new Date(last + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' });
    setTimeout(() => toast(`Shield used for ${when} · your ${streak.current}-day streak is safe`), 900);
  }, [last, space]);
}

function DayCell({ state, date, label }: { state: string; date: number; label: boolean }) {
  const small = false;
  const d = new Date(date);
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className={cx(
          'w-full aspect-square max-w-[40px] rounded-[10px] flex items-center justify-center',
          state === 'done' && 'bg-heat text-on-heat',
          state === 'rest' && 'bg-sunk text-dim',
          state === 'missed' && 'border-2 border-danger/50',
          state === 'shield' && 'bg-accent/15 text-accent-ink',
          state === 'today' && 'border-2 border-dashed border-heat',
          state === 'before' && 'bg-sunk/50',
        )}
      >
        {state === 'done' && <Check size={small ? 13 : 16} strokeWidth={3.2} />}
        {state === 'rest' && <Moon size={small ? 11 : 13} />}
        {state === 'shield' && <ShieldCheck size={15} strokeWidth={2.4} />}
      </span>
      {label && <span className={cx('text-[11px] font-semibold', state === 'today' ? 'text-accent-ink' : 'text-dim')}>{d.toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>}
    </div>
  );
}

export function RankSheet() {
  const open = useUI((u) => u.rankSheet);
  const { rank, sessions, workoutXP, food, stretch, quests, spent } = useStanding();
  const name = useStore((s) => s.profile.name);
  const recent = sessions.slice(-5).reverse();
  const how = useRef<HTMLDivElement>(null);
  // the button at the bottom takes you to how XP works, and back up to your rank once you're there
  const [atHow, setAtHow] = useState(false);
  useEffect(() => {
    const el = how.current;
    if (!open || !el) return;
    const io = new IntersectionObserver(([e]) => setAtHow(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [open]);
  return (
    <Sheet
      open={open}
      onOpenChange={(v) => setUI({ rankSheet: v })}
      title={
        <span className="flex items-baseline gap-2">
          Your climb <span className="text-[13px] font-semibold text-muted num">{rank.points.toLocaleString('en-IN')} XP</span>
        </span>
      }
      tall
      action={
        <IconButton label="Share your rank" onClick={() => void shareMoment({ kind: 'rank', head: 'My rank', rank: rank.rank.name, color: RANK_COLOR[rank.rank.key], line: rank.rank.line, name, at: Date.now() }, `anvil-${rank.rank.name.toLowerCase().replace(/\s+/g, '-')}.png`)}>
          <Share size={19} />
        </IconButton>
      }
      footer={
        <Button
          className="w-full"
          onClick={() => (atHow ? document.querySelector('[data-rank-here]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) : how.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))}
        >
          {atHow ? 'Back to your rank' : 'How you earn XP'}
        </Button>
      }
    >
      <RankMap info={rank} />

      <div ref={how} className="mt-6 scroll-mt-3 rounded-[14px] bg-sunk p-4 text-[14px] text-muted leading-relaxed">
        <div className="text-ink font-bold mb-1">How you earn XP</div>
        <div className="text-[13px] font-semibold text-ink mt-2 mb-0.5">Training · {workoutXP.toLocaleString('en-IN')} XP</div>
        <div>
          Finish a workout ({MIN_SETS}+ sets): <b className="text-ink">{POINTS.session}</b>
        </div>
        <div>
          Each set in it: <b className="text-ink">{POINTS.perSet}</b> <span className="text-dim">(up to {POINTS.setCap})</span>
        </div>
        <div>
          Each personal record you beat: <b className="text-ink">{POINTS.perRecord}</b> <span className="text-dim">(up to {POINTS.recordCap})</span>
        </div>
        <div className="text-[13px] font-semibold text-ink mt-3 mb-0.5">Food · {food.total.toLocaleString('en-IN')} XP</div>
        <div>
          Protein target hit ({Math.round(PROTEIN_HIT * 100)}%+): <b className="text-ink">{FOOD_XP.protein}</b> <span className="text-dim">a day</span>
        </div>
        <div>
          Calories within {Math.round(KCAL_BAND * 100)}% of target: <b className="text-ink">{FOOD_XP.kcal}</b> <span className="text-dim">a day</span>
        </div>
        <div>
          2 or more meals logged: <b className="text-ink">{FOOD_XP.logged}</b> <span className="text-dim">a day</span>
        </div>
        <div className="text-[13px] font-semibold text-ink mt-3 mb-0.5">Recovery · {stretch.total.toLocaleString('en-IN')} XP</div>
        <div>
          Finish a cool-down stretch: <b className="text-ink">{STRETCH_XP}</b> <span className="text-dim">a day</span>
        </div>
        <div className="text-[13px] font-semibold text-ink mt-3 mb-0.5">Weekly quests · {quests.total.toLocaleString('en-IN')} XP</div>
        <div>
          Each quest you finish: <b className="text-ink">{QUEST_XP}</b> <span className="text-dim">(3 new ones every Monday, on the Train tab)</span>
        </div>
        {spent > 0 && (
          <>
            <div className="text-[13px] font-semibold text-ink mt-3 mb-0.5">Spent</div>
            <div>
              Streak shields: <b className="text-ink">−{spent.toLocaleString('en-IN')}</b>
            </div>
          </>
        )}
        <div className="text-[12px] text-dim mt-2">Worked out from your logs every time, so deleting a session or a meal takes its XP away. Food, recovery and the food or cool-down quest are counted on this phone.</div>
      </div>

      {recent.length > 0 && (
        <div className="mt-5">
          <div className="text-[13px] font-semibold text-muted mb-2">Latest</div>
          {recent.map((p) => (
            <div key={p.workoutId} className="flex items-center justify-between py-2 border-b border-rule text-[14px]">
              <span className="text-muted">{new Date(p.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <span className="text-dim text-[12px]">
                {p.session} + {p.sets} sets{p.records ? ` + ${p.records} records` : ''}
              </span>
              <span className="strong text-ink num">+{p.total}</span>
            </div>
          ))}
        </div>
      )}

    </Sheet>
  );
}
