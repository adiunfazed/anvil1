/** Streak and rank: the header chips on Train and the two sheets they open. */
import { useEffect, useMemo, useState } from 'react';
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
import { ClimbHeader, useClimb, XPFeed } from './ClimbExtras';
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
  const standing = useStanding();
  const { rank } = standing;
  const climb = useClimb(standing);
  const name = useStore((s) => s.profile.name);
  const [how, setHow] = useState(false);
  return (
    <>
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
          <IconButton label="Share your rank" onClick={() => void shareMoment({ kind: 'rank', head: 'My rank', rank: rank.rank.name, key: rank.rank.key, level: rank.rank.level, xp: rank.points, color: RANK_COLOR[rank.rank.key], line: rank.rank.line, name, at: Date.now() }, `anvil-${rank.rank.name.toLowerCase().replace(/\s+/g, '-')}.png`)}>
            <Share size={19} />
          </IconButton>
        }
        footer={
          <Button className="w-full" onClick={() => setHow(true)}>
            How you earn XP
          </Button>
        }
      >
        <RankMap info={rank} />
        <div className="mt-2">
          <ClimbHeader info={rank} pace={climb.pace} week={climb.week} />
        </div>
        <div className="mt-6 mb-2">
          <div className="text-[11px] font-bold tracking-[0.08em] text-dim mb-2">RECENT XP</div>
          <XPFeed evs={climb.evs} />
        </div>
      </Sheet>
      <XPRules open={how} onOpenChange={setHow} />
    </>
  );
}

/** The rules, not your history: what earns XP and how much, straight from the code that counts it. */
function XPRules({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const groups: { title: string; rows: [string, string | null, number][] }[] = [
    {
      title: 'Training',
      rows: [
        [`Finish a workout`, `${MIN_SETS} or more sets`, POINTS.session],
        ['Each working set', `Up to ${POINTS.setCap} a workout`, POINTS.perSet],
        ['Each personal record beaten', `Up to ${POINTS.recordCap} a workout`, POINTS.perRecord],
      ],
    },
    {
      title: 'Food, once a day',
      rows: [
        ['Hit your protein target', `${Math.round(PROTEIN_HIT * 100)}% or more`, FOOD_XP.protein],
        ['Calories on target', `Within ${Math.round(KCAL_BAND * 100)}% either way`, FOOD_XP.kcal],
        ['Log 2 or more meals', null, FOOD_XP.logged],
      ],
    },
    {
      title: 'Recovery and quests',
      rows: [
        ['Finish a cool-down or mobility', 'Once a day', STRETCH_XP],
        ['Today’s quest', 'A new one every midnight, on Train', QUEST_XP],
      ],
    },
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="How you earn XP">
      <div className="flex flex-col gap-5">
        {groups.map((g) => (
          <section key={g.title}>
            <h3 className="text-[13px] font-semibold text-muted mb-2 px-1">{g.title}</h3>
            <div className="rounded-[16px] bg-sunk divide-y divide-rule overflow-hidden">
              {g.rows.map(([label, sub, xp]) => (
                <div key={label} className="flex items-center gap-3 px-4 py-3.5 min-h-[52px]">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] text-ink leading-snug">{label}</span>
                    {sub && <span className="block text-[12.5px] text-dim mt-0.5">{sub}</span>}
                  </span>
                  <span className="strong text-[16px] text-ink num shrink-0">+{xp}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="text-[13.5px] text-muted leading-relaxed mt-5 px-1">
        XP is worked out from your logs, so deleting a session or a meal takes its XP away, and a streak shield costs {SHIELD_COST}. Food and cool-downs count what’s logged on this phone. Past Singularity, the Starforge levels keep going forever.
      </p>
    </Sheet>
  );
}
