import { canAddTemplates } from '../ui/Premium';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Download, Share, HeartPulse, Trash2, Trophy } from 'lucide-react';
import { bestSet, itemVolume, lastItem, workoutSets, workoutVolume } from '../lib/history';
import { buildRecords, epley, prsInWorkout } from '../lib/records';
import { uid } from '../lib/programs';
import { pointsBySession, rankFor } from '../lib/rank';
import { foodXP } from '../lib/nutrition';
import { effectiveTargets, getFood } from '../store/food';
import { getStretches, stretchXP } from '../store/recovery';
import { STRETCH_XP } from '../lib/stretches';
import { QUEST_XP, questXP } from '../lib/quests';
import { questInput } from '../store/quests';
import { CoolDownCard } from './CoolDown';
import { cardioAfter, useCardio } from '../store/cardio';
import { dayKey, MIN_SETS, shieldSpend, streakInfo } from '../lib/streak';
import { Flame, RANK_COLOR, RankEmblem, rankText } from '../ui/ranks';
import { milestoneOf, ordinal } from '../lib/milestones';
import { shareMoment } from '../ui/momentCard';
import type { Template, Workout } from '../lib/types';
import { fmtDuration, fmtVolume, fmtWeight, other, trim } from '../lib/units';
import { deleteDoc, getState, putDoc, useStore } from '../store/store';
import { Button, Card, Confirm, cx, IconButton, Lift, Screen, toast } from '../ui/kit';
import { play } from '../ui/sound';
import { SpotrFace, type Mood } from '../ui/SpotrFace';
import { drawSessionCard, saveImage, shareImage } from '../ui/shareCard';
import { setUI, useUI } from '../ui/uiState';

export function Summary() {
  const id = useUI((u) => u.summaryId);
  const w = useStore((s) => s.workouts.find((x) => x.id === id && !x.deleted) ?? null);
  return (
    <Screen open={!!id && !!w} onOpenChange={(v) => !v && setUI({ summaryId: null })} z={46}>
      {(close) => (w ? <SummaryBody w={w} close={close} /> : null)}
    </Screen>
  );
}

function SummaryBody({ w, close }: { w: Workout; close: () => void }) {
  const all = useStore((s) => s.workouts);
  const unit = useStore((s) => s.settings.unit);
  const o = other(unit);
  const [del, setDel] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  // records as they stood BEFORE this session, so the flags are honest even when viewed later
  const resets = useStore((s) => s.settings.prResets);
  const evs = useMemo(() => {
    const before = all.filter((x) => x.id !== w.id && x.endedAt && x.startedAt < w.startedAt);
    return prsInWorkout(buildRecords(before, resets).best, w, resets);
  }, [all, w, resets]);
  const beaten = evs.filter((e) => e.prev);
  const baselines = evs.filter((e) => !e.prev);
  const prSets = new Set<string>();
  for (const e of beaten) {
    const it = w.items.find((i) => i.exerciseId === e.entry.exerciseId);
    const s = it?.sets.find((x) => x.done && !x.warmup && (x.weight ?? 0) === e.entry.weight && x.reps === e.entry.reps);
    if (s) prSets.add(s.uid);
  }
  // just finished (not opened later from History): Spotr dances for a record, or stands proud
  const [fresh] = useState(() => !!w.endedAt && Date.now() - w.endedAt < 120e3);
  const [cheer, setCheer] = useState<Mood>(() => (beaten.length ? 'celebrate' : 'proud'));
  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(() => setCheer('happy'), beaten.length ? 7000 : 5000);
    return () => clearTimeout(id);
  }, [fresh]);
  const vol = workoutVolume(w);
  const dur = (w.endedAt ?? w.startedAt) - w.startedAt;
  const isTime = (d: string) => d === 'hold' || d === 'loadedHold';

  const saveAsTemplate = () => {
    const t: Template = {
      id: uid(),
      name: w.name === 'Workout' ? `Workout ${new Date(w.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : w.name,
      updatedAt: Date.now(),
      items: w.items.map((i) => ({
        uid: uid(),
        exerciseId: i.exerciseId,
        rest: i.rest,
        note: i.note,
        group: i.group,
        sets: i.sets.filter((s) => !s.warmup).map((s) => ({ weight: s.weight, reps: s.reps })),
      })),
    };
    if (!canAddTemplates(1)) return;
    putDoc('templates', t);
    toast(`Saved as “${t.name}”`);
  };

  return (
    <>
      <div className="pt-safe">
        <div className="flex items-center gap-1 px-2 h-11">
          <IconButton label="Close" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <div className="flex-1" />
          <IconButton
            label="Share session"
            onClick={async () => {
              if (sharing) return;
              setSharing(true);
              try {
                const blob = await drawSessionCard(w, unit, beaten.length, getState().profile.name);
                const r = await shareImage(blob, `anvil-${new Date(w.startedAt).toISOString().slice(0, 10)}.png`, w.name);
                if (r === 'saved') toast('Image downloaded');
              } catch {
                toast('Couldn’t share the workout card. Try again.');
              }
              setSharing(false);
            }}
          >
            <Share size={19} className={sharing ? 'opacity-40' : ''} />
          </IconButton>
          <IconButton
            label="Save workout card to gallery"
            onClick={async () => {
              if (savingCard) return;
              setSavingCard(true);
              try {
                const blob = await drawSessionCard(w, unit, beaten.length, getState().profile.name);
                await saveImage(blob, `anvil-${new Date(w.startedAt).toISOString().slice(0, 10)}.png`);
                toast('Workout card saved to gallery');
              } catch (e: any) {
                toast(e?.message || 'Couldn’t save the workout card. Try again.');
              }
              setSavingCard(false);
            }}
          >
            <Download size={19} className={savingCard ? 'opacity-40' : ''} />
          </IconButton>
          <IconButton label="Delete session" onClick={() => setDel(true)}>
            <Trash2 size={19} />
          </IconButton>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-1 pb-10">
        <div className="text-[14px] font-semibold text-muted">{new Date(w.startedAt).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</div>
        <div className="flex items-end justify-between gap-3">
          <h1 className="display text-[26px] text-ink mt-1.5 min-w-0">{w.name}</h1>
          {fresh && <SpotrFace size={64} mood={cheer} className="shrink-0 -mb-1 -mr-1" title={beaten.length ? 'Spotr dancing for your new record' : 'Spotr, proud of you'} />}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Tile label="time" value={fmtDuration(dur)} />
          <Tile label={workoutSets(w) === 1 ? 'set' : 'sets'} value={String(workoutSets(w))} />
          <Tile label={`${unit} lifted`} value={fmtVolume(vol, unit)} sub={`${fmtVolume(vol, o)} ${o}`} />
        </div>

        <MilestoneCard w={w} all={all} />
        <StandingCard w={w} all={all} />
        <CardioLine id={w.id} />
        <CoolDownCard w={w} />

        {beaten.length > 0 && (
          <div className="mt-4 p-4 rounded-[14px] bg-gold text-on-gold">
            <div className="flex items-center gap-2 text-[15px] font-bold">
              <Trophy size={18} strokeWidth={2.6} /> {beaten.length === 1 ? 'New record' : `${beaten.length} new records`}
            </div>
            <div className="mt-3 flex flex-col gap-3">
              {beaten.map((e) => (
                <div key={e.entry.exerciseId + e.entry.dim}>
                  <div className="text-[15px] font-semibold opacity-80">{e.entry.name}</div>
                  <Lift kg={e.entry.weight} reps={e.entry.reps} unit={unit} mode={isTime(e.entry.dim) ? 'time' : 'reps'} className="strong text-[20px] block mt-1" />
                  <div className="text-[14px] font-semibold opacity-70 num mt-1">
                    Up from <Lift kg={e.prev!.weight} reps={e.prev!.reps} unit={unit} mode={isTime(e.entry.dim) ? 'time' : 'reps'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {baselines.length > 0 && (
          <p className="mt-4 text-[14px] text-muted px-1">
            First time for {baselines.map((b) => b.entry.name).filter((v, i, a) => a.indexOf(v) === i).join(', ')}. Next session you have a number to beat.
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3">
          {w.items.map((it) => {
            const prev = lastItem(all.filter((x) => x.startedAt < w.startedAt), it.exerciseId, w.id);
            const b = bestSet(it);
            const pb = prev ? bestSet(prev.item) : null;
            const v = itemVolume(it);
            const pv = prev ? itemVolume(prev.item) : 0;
            let cmp: { text: string; up: boolean | null } | null = null;
            if (b && pb && it.mode === 'reps') {
              const s1 = b.weight ? epley(b.weight, b.reps!) : b.reps!;
              const s0 = pb.weight ? epley(pb.weight, pb.reps!) : pb.reps!;
              const same = Math.abs(s1 - s0) < 1e-6;
              cmp = { text: same ? 'Same best set as last time' : `${s1 > s0 ? 'Up' : 'Down'} from ${pb.weight ? `${fmtWeight(pb.weight, unit)} ${unit} × ${pb.reps}` : `${pb.reps} reps`}`, up: same ? null : s1 > s0 };
            }
            let wi = 0;
            return (
              <Card key={it.uid} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="strong text-[17px] text-ink">{it.name}</div>
                  {v > 0 && (
                    <div className="text-right text-[13px] num shrink-0 pt-1">
                      <div className="text-muted font-semibold">
                        {fmtVolume(v, unit)} {unit}
                      </div>
                      {pv > 0 && <div className={v > pv ? 'text-accent-ink' : 'text-dim'}>{v > pv ? `+${fmtVolume(v - pv, unit)}` : v < pv ? `−${fmtVolume(pv - v, unit)}` : '±0'} vs last</div>}
                    </div>
                  )}
                </div>
                {cmp && <div className={cx('text-[14px] font-semibold mt-1', cmp.up ? 'text-accent-ink' : 'text-dim')}>{cmp.text}</div>}
                <div className="mt-3 flex flex-col gap-1.5">
                  {it.sets.map((s) => {
                    const n = s.warmup ? 'W' : s.drop ? '↘' : String(++wi);
                    const pr = prSets.has(s.uid);
                    return (
                      <div key={s.uid} className={cx('flex items-center gap-3 h-11 px-3 rounded-[12px]', pr ? 'bg-gold/15' : 'bg-sunk')}>
                        <span className={cx('w-5 strong text-[14px] num', s.warmup ? 'text-info' : s.drop ? 'text-heat' : 'text-dim')} aria-label={s.drop ? 'Drop set' : undefined}>{n}</span>
                        <span className={cx('flex-1 text-[15px] font-semibold num', pr ? 'text-gold font-bold' : 'text-ink')}>
                          {s.weight && s.weight > 0 ? (
                            <>
                              {fmtWeight(s.weight, unit)} {unit} × {s.reps}
                              {it.mode === 'time' ? ' s' : ''}
                              <span className="text-dim text-[12px] font-normal ml-1.5">
                                {fmtWeight(s.weight, o)} {o}
                              </span>
                            </>
                          ) : (
                            `${s.reps}${it.mode === 'time' ? ' s' : ' reps'}`
                          )}
                        </span>
                        {s.rpe !== null && <span className="text-[12px] text-dim num">RPE {trim(s.rpe)}</span>}
                        {pr && <Trophy size={15} className="text-gold" strokeWidth={2.6} />}
                      </div>
                    );
                  })}
                </div>
                {it.sets.some((s) => s.note) && (
                  <div className="mt-2 text-[13px] text-muted">
                    {it.sets
                      .filter((s) => s.note)
                      .map((s) => s.note)
                      .join(' · ')}
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        {!w.templateId && w.items.length > 0 && (
          <Button size="lg" className="w-full mt-5" onClick={saveAsTemplate}>
            <BookmarkPlus size={18} /> Save as a workout
          </Button>
        )}
        <Button kind="primary" size="lg" className="w-full mt-3" onClick={close}>
          Done
        </Button>
      </div>
      <Confirm
        open={del}
        onOpenChange={setDel}
        title="Delete this session?"
        body="It will be removed from your history, charts and records. This can't be undone."
        confirm="Delete"
        danger
        onConfirm={() => {
          play('remove');
          deleteDoc('workouts', w.id);
          setUI({ summaryId: null });
          toast('Session deleted');
        }}
      />
    </>
  );
}

/** The 10th, 25th, 50th… workout gets its own moment, and a card to share. */
function MilestoneCard({ w, all }: { w: Workout; all: Workout[] }) {
  const m = useMemo(() => milestoneOf(all, w), [all, w]);
  const name = useStore((s) => s.profile.name);
  const [busy, setBusy] = useState(false);
  if (!m) return null;
  return (
    <Card className="mt-4 p-4 border-accent/50 flex items-center gap-4">
      <span className="w-16 h-16 rounded-[18px] btn-primary flex items-center justify-center shrink-0">
        <span className="display-num text-[26px]">{m.n}</span>
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-bold text-accent-ink">Milestone</div>
        <div className="strong text-[20px] text-ink">{ordinal(m.n)} workout</div>
        <div className="text-[13px] text-muted mt-0.5 leading-snug">{m.line}</div>
      </div>
      <IconButton
        label="Share milestone"
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          await shareMoment({ kind: 'count', n: m.n, line: m.line, name, at: w.startedAt }, `anvil-${m.n}-workouts.png`);
          setBusy(false);
        }}
      >
        <Share size={19} className={busy ? 'opacity-40' : ''} />
      </IconButton>
    </Card>
  );
}

/** What this session did for your rank and streak. Worked out from history, like everything else. */
function StandingCard({ w, all }: { w: Workout; all: Workout[] }) {
  const info = useMemo(() => {
    const pts = pointsBySession(all);
    const mine = pts.find((p) => p.workoutId === w.id) ?? null;
    // food XP from the days before this session counts toward where you stood
    const day = dayKey(w.startedAt);
    // quests this session finished (done with it, not without it), and the cool-down after it
    // when it was that day's first: they're part of what it earned
    const qWith = questXP(questInput(all)).quests;
    const qWithout = questXP(questInput(all.filter((x) => x.id !== w.id))).quests;
    const had = new Set(qWithout.map((q) => q.id));
    const quests = qWith.filter((q) => !had.has(q.id));
    const stretches = getStretches();
    const cooled = stretches.some((e) => e.workoutId === w.id) && !stretches.some((e) => e.date === day && e.workoutId !== w.id && e.at < w.startedAt);
    const foodBefore =
      foodXP(getFood(), effectiveTargets()).days.filter((d) => d.date < day).reduce((a, d) => a + d.total, 0) +
      stretchXP(stretches).days.filter((d) => d < day).length * STRETCH_XP +
      qWithout.filter((q) => q.date < day).length * QUEST_XP;
    const before = Math.max(0, pts.filter((p) => p.at < w.startedAt).reduce((a, p) => a + p.total, 0) + foodBefore - shieldSpend(getState().settings.shieldBuys, w.startedAt));
    const extra = quests.length * QUEST_XP + (mine && cooled ? STRETCH_XP : 0);
    const gained = (mine?.total ?? 0) + (mine ? extra : 0);
    return { mine, quests, cooled, gained, from: rankFor(before), to: rankFor(before + gained) };
  }, [all, w]);
  const sameDay = new Date(w.startedAt).toDateString() === new Date().toDateString();
  const streak = useStore((s) => (sameDay ? streakInfo(s.workouts, s.settings.schedule, Date.now(), s.settings.shieldBuys).current : 0));
  if (!info.mine)
    return (
      <Card tone="sunk" className="mt-4 p-4 text-[14px] text-muted leading-snug">
        Workouts with at least {MIN_SETS} sets earn XP and count for your streak. This one had fewer.
      </Card>
    );
  const up = info.to.rank.i !== info.from.rank.i;
  return (
    <Card className={cx('mt-4 p-4 flex items-center gap-4', up && 'border-accent/50')}>
      <RankEmblem rank={info.to.rank.key} level={info.to.rank.level} size={up ? 64 : 48} />
      <div className="flex-1 min-w-0">
        {up ? (
          <>
            <div className="text-[13px] font-bold text-accent-ink">New rank</div>
            <div className="strong text-[22px]" style={{ color: rankText(info.to.rank.key) }}>
              {info.to.rank.name}
            </div>
          </>
        ) : (
          <div className="text-[14px] text-muted">
            <span className="text-ink font-bold">{info.to.rank.name}</span>
            {`, ${info.to.toNext.toLocaleString('en-IN')} to ${info.to.next.name}`}
          </div>
        )}
        <div className="strong text-[18px] text-ink num mt-0.5">
          +{info.gained} <span className="text-[13px] text-muted">XP</span>
        </div>
        {info.gained > info.mine.total && (
          <div className="text-[12px] text-muted leading-snug mt-0.5">
            {[`${info.mine.total} workout`, ...(info.quests.length ? [`${info.quests.length * QUEST_XP} ${info.quests.length === 1 ? 'quest' : 'quests'}`] : []), ...(info.cooled ? [`${STRETCH_XP} cool-down`] : [])].join(' · ')}
          </div>
        )}
      </div>
      {up && (
        <IconButton label="Share new rank" onClick={() => void shareMoment({ kind: 'rank', rank: info.to.rank.name, key: info.to.rank.key, level: info.to.rank.level, xp: info.to.points, color: RANK_COLOR[info.to.rank.key], line: info.to.rank.line, name: getState().profile.name, at: w.startedAt }, `anvil-${info.to.rank.name.toLowerCase().replace(/\s+/g, '-')}.png`)}>
          <Share size={19} />
        </IconButton>
      )}
      {sameDay && streak > 0 && (
        <div className="flex flex-col items-center shrink-0">
          <Flame size={28} />
          <span className="strong text-[16px] text-ink num">{streak}</span>
          <span className="text-[10px] font-semibold text-muted">day streak</span>
        </div>
      )}
    </Card>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="strong text-[20px] text-ink num">{value}</div>
      <div className="text-[13px] font-medium text-muted mt-1.5">{label}</div>
      {sub && <div className="text-[11px] text-dim num mt-0.5">{sub}</div>}
    </Card>
  );
}

/** "Cardio · 18 min · Cycle" when cardio followed this session. */
function CardioLine({ id }: { id: string }) {
  const all = useCardio();
  const xs = cardioAfter(all, id);
  if (!xs.length) return null;
  const secs = xs.reduce((a, e) => a + e.seconds, 0);
  const what = [...new Set(xs.map((e) => e.activity))].join(', ');
  return (
    <div className="mt-3 flex items-center gap-2 px-1 text-[14px] font-semibold text-ink">
      <HeartPulse size={16} className="text-accent-ink" />
      Cardio <span className="text-muted font-medium num">· {Math.max(1, Math.round(secs / 60))} min · {what}</span>
    </div>
  );
}
