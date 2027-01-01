import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowLeftRight, Check, ChevronDown, ChevronUp, Delete, Flame, Hourglass, Link2, Minus, MoreVertical, Pencil, Play, Plus, Repeat, Search, StickyNote, Timer, Trash2, TrendingUp, Trophy, X } from 'lucide-react';
import { lastItem, sessionsInWeek, suggestProgression } from '../lib/history';
import { buildRecords, dimOf, headline, scoreOf, type PREvent } from '../lib/records';
import { blankSet, dropNext, dropWeight, itemFromExercise, moveItem, plateMath, smartRest, startWorkout, supersetNext, supersetRoundStart, warmups } from '../lib/session';
import type { Exercise, LoggedSet, SessionItem, Unit, Workout } from '../lib/types';
import { cleanNum, fmtDuration, fmtSecs, fmtWeight, fromDisplay, increment, LIMITS, other, toDisplay, trim } from '../lib/units';
import { clearRest, getRest, patchRest, startRest, setRestLength, addRest, useNow, useRest } from '../store/rest';
import { getState, lookupExercise, putDoc, putExercise, setActive, useStore } from '../store/store';
import { exercisePool, searchExercises, similarExercises } from '../lib/catalogue';
import { gearAllows } from '../lib/gear';
import { Button, Card, Confirm, cx, IconButton, Lift, Screen, Sheet, TextInput, toast, W } from '../ui/kit';
import { SquareRing } from '../ui/marks';
import { LiveSpotr, liveCue } from './LiveSpotr';
import { cueSpotr } from '../ui/spotrLive';
import { back } from '../ui/nav';
import { haptic, play } from '../ui/sound';
import { showRankUp, showRecord } from '../ui/Celebrate';
import { setUI, useUI } from '../ui/uiState';
import { NoteSheet, RestSheet } from './Builder';
import { ExercisePicker } from './Picker';
import { rankNow } from '../store/xp';
import { milestoneOf, ordinal } from '../lib/milestones';
import { clearFlow, isFinisher, rememberFinisher, setStage, useFinisher, useStage } from '../store/sessionFlow';
import { startLap } from '../ui/VictoryLap';
import { AfterChoice, CardioStage } from './Cardio';
import { ResetPRRow } from './PRReset';
import { CoolDownStage, WarmUpStage } from './CoolDown';
import { MenuRow } from './Workouts';
import { ExerciseForm } from './ExerciseForm';


// ---------- active-session mutations (all go through setActive → localStorage synchronously) ----------

function mutate(fn: (w: Workout) => void) {
  const cur = getState().active;
  if (!cur) return;
  const w: Workout = { ...cur, items: cur.items.map((i) => ({ ...i, sets: i.sets.map((s) => ({ ...s })) })) };
  fn(w);
  setActive(w);
}
/** After a weight is entered, copy it down into later sets of the same exercise that are still empty. */
function fillDown(w: Workout, itemUid: string, setUid: string) {
  const it = w.items.find((i) => i.uid === itemUid);
  if (!it) return;
  const idx = it.sets.findIndex((x) => x.uid === setUid);
  const src = it.sets[idx];
  if (!src || src.weight === null) return;
  for (let j = idx + 1; j < it.sets.length; j++) {
    const t = it.sets[j];
    if (!t.done && t.weight === null && t.warmup === src.warmup) t.weight = src.weight;
  }
}

function findSet(w: Workout, itemUid: string, setUid: string) {
  const it = w.items.find((i) => i.uid === itemUid);
  return { it, s: it?.sets.find((s) => s.uid === setUid) };
}

/** Prior bests (finished sessions only) — the bar a set has to clear to be a record. */
function usePrior() {
  const ws = useStore((s) => s.workouts);
  const resets = useStore((s) => s.settings.prResets);
  return useMemo(() => buildRecords(ws, resets), [ws, resets]);
}

/** Would this set be a celebrated record right now? Compared with history AND earlier sets this session. */
function liveRecord(prior: ReturnType<typeof buildRecords>, w: Workout, it: SessionItem, s: LoggedSet): PREvent | null {
  if (!s.done || s.warmup || !s.reps) return null;
  const weight = s.weight && s.weight > 0 ? s.weight : 0;
  const dim = dimOf(it.mode, weight);
  const prev = prior.best.get(it.exerciseId)?.[dim];
  if (!prev) return null; // first time: baseline, not a celebration
  const value = scoreOf(dim, weight, s.reps);
  if (value <= prev.value + 1e-9) return null;
  // must also be the best of this session so far for that dimension (no double celebrations)
  for (const i2 of w.items) {
    if (i2.exerciseId !== it.exerciseId) continue;
    for (const s2 of i2.sets) {
      if (s2.uid === s.uid || !s2.done || s2.warmup || !s2.reps || (s2.doneAt ?? 0) > (s.doneAt ?? 0)) continue;
      const w2 = s2.weight && s2.weight > 0 ? s2.weight : 0;
      if (dimOf(i2.mode, w2) === dim && scoreOf(dim, w2, s2.reps) >= value) return null;
    }
  }
  return { entry: { exerciseId: it.exerciseId, name: it.name, dim, weight, reps: s.reps, value, at: s.doneAt ?? Date.now(), workoutId: w.id }, prev };
}

export function tickSet(itemUid: string, setUid: string, prior: ReturnType<typeof buildRecords>) {
  const w = getState().active;
  if (!w) return;
  const { it, s } = findSet(w, itemUid, setUid);
  if (!it || !s) return;
  if (s.done) {
    play('undo');
    mutate((x) => {
      const r = findSet(x, itemUid, setUid).s!;
      r.done = false;
      r.doneAt = null;
    });
    const rs = getRest();
    if (rs && rs.setUid === setUid) clearRest();
    return;
  }
  const now = Date.now();
  mutate((x) => {
    const r = findSet(x, itemUid, setUid).s!;
    r.done = true;
    r.doneAt = now;
  });
  const after = getState().active!;
  const fresh = findSet(after, itemUid, setUid);
  const pr = liveRecord(prior, after, fresh.it!, fresh.s!);
  const exerciseComplete = fresh.it!.sets.every((x) => x.done);
  if (pr) celebrate(pr); // the fanfare replaces the clink
  else {
    play('log');
    if (exerciseComplete) setTimeout(() => play('exerciseDone'), 160);
  }

  // drop set next: straight into it, no rest
  const drop = dropNext(after, itemUid, setUid);
  if (drop) {
    clearRest();
    play('next');
    const u = getState().settings.unit;
    toast(drop.weight ? `Drop set: ${fmtWeight(drop.weight, u)} ${u}, go` : 'Drop set, go');
    return;
  }
  // superset: no rest until the last exercise of the group
  const nextInGroup = supersetNext(after, itemUid, setUid);
  if (nextInGroup) {
    const n = after.items.find((i) => i.uid === nextInGroup)!;
    clearRest();
    play('next');
    toast(`Now: ${n.name}`);
    document.getElementById('item-' + nextInGroup)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const nextSet = it.sets.find((x) => !x.done && x.uid !== setUid);
  const st = getState();
  const r = smartRest(fresh.it!, fresh.s!, st.settings.defaultRest, st.profile.goal);
  // a finished superset round: rest, then the round starts again from its first exercise
  const round = it.group ? supersetRoundStart(after, itemUid) : null;
  startRest(r.secs, itemUid, setUid, round ? `Superset: ${round.name} next` : nextSet ? `${it.name}, next set` : 'Next exercise', r.why);
  if (!pr && !exerciseComplete) setTimeout(() => play('restStart'), 380);
}

// ---------- celebration ----------
export function celebrate(e: PREvent) {
  play('fanfare');
  liveCue('celebrate');
  setTimeout(startLap, 900); // after the record card lands
  showRecord(e);
}
/** The record card lives in ui/Celebrate (mounted once in App). */
export { RecordToast as Celebration } from '../ui/Celebrate';

// ---------- the runner ----------

export function Runner() {
  const open = useUI((u) => u.runner);
  const active = useStore((s) => s.active);
  useRestAlerts();
  // keep the screen awake while a session runs
  useEffect(() => {
    if (!open || !active) return;
    let lock: any = null;
    let dead = false;
    const get = async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen');
        if (dead) lock?.release?.();
      } catch {}
    };
    void get();
    const vis = () => document.visibilityState === 'visible' && void get();
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', vis);
      lock?.release?.().catch?.(() => {});
    };
  }, [open, !!active]);
  return (
    <Screen open={open && !!active} onOpenChange={(v) => setUI({ runner: v })} z={45}>
      {(close) => (active ? <RunnerBody w={active} minimise={close} /> : null)}
    </Screen>
  );
}

/** Pips at 3-2-1, double chime at zero, notification if the app is in the background. */
function useRestAlerts() {
  const rest = useRest();
  const now = useNow(!!rest, 200);
  useEffect(() => {
    if (!rest) return;
    const left = Math.ceil((rest.endsAt - Date.now()) / 1000);
    if (left <= 3 && left >= 1 && left < rest.pipped) {
      patchRest({ pipped: left });
    }
    if (left <= 0 && !rest.alerted) {
      patchRest({ alerted: true });
      play('chime');
      try {
        if (getState().settings.haptics) navigator.vibrate?.([60, 80, 60]);
      } catch {}
      if (document.visibilityState !== 'visible') void notify('Rest over', rest.label);
      setTimeout(() => {
        const r = getRest();
        if (r && r.alerted && r.endsAt <= Date.now()) clearRest();
      }, 4000);
    }
  }, [now, rest]);
}

async function notify(title: string, body: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts: any = { body, tag: 'anvil-rest', renotify: true, vibrate: [30, 140, 30], icon: '/icon-192.png', silent: false };
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {}
}

function RunnerBody({ w, minimise }: { w: Workout; minimise: () => void }) {
  const unit = useStore((s) => s.settings.unit);
  const prior = usePrior();
  const now = useNow(true, 1000);
  const [picker, setPicker] = useState(false);
  const [finish, setFinish] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rename, setRename] = useState(false);

  const total = w.items.reduce((a, i) => a + i.sets.length, 0);
  const done = w.items.reduce((a, i) => a + i.sets.filter((s) => s.done).length, 0);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of w.items) m.set(i.exerciseId, (m.get(i.exerciseId) ?? 0) + 1);
    return m;
  }, [w.items]);
  // every session: warm-up → sets → cool-down (store/sessionFlow)
  const stage = useStage(w);
  // an empty session goes straight to choosing exercises once its sets open (after the warm-up)
  const prevStage = useRef(stage);
  useEffect(() => {
    const was = prevStage.current;
    prevStage.current = stage;
    const fresh = stage === 'sets' && w.items.length === 0 && (was === 'warmup' || Date.now() - w.startedAt < 4000);
    if (fresh) {
      const t = setTimeout(() => setPicker(true), 250);
      return () => clearTimeout(t);
    }
  }, [stage]);

  return (
    <>
      {stage === 'warmup' ? (
        <WarmUpStage w={w} title={w.name} minimise={minimise} onCancel={() => setDiscard(true)} onDone={() => setStage(w.id, 'sets')} />
      ) : stage === 'after' ? (
        <AfterChoice w={w} onBack={() => setStage(w.id, 'sets')} onCardio={() => setStage(w.id, 'cardio')} onCoolDown={() => setStage(w.id, 'cooldown')} />
      ) : stage === 'cardio' ? (
        <CardioStage w={w} onBack={() => setStage(w.id, 'after')} onDone={finishWorkout} />
      ) : stage === 'cooldown' ? (
        <CoolDownStage w={w} onBack={() => setStage(w.id, 'after')} onFinished={finishWorkout} />
      ) : (
      <>
      <div className="pt-safe bg-ground">
        <div className="flex items-center gap-2 px-2 pt-2">
          <IconButton label="Minimise session" onClick={minimise} filled>
            <ChevronDown size={24} strokeWidth={2.5} />
          </IconButton>
          <button className="flex-1 min-w-0 text-left px-1" onClick={() => setMenu(true)} aria-label="Session options">
            <div className="text-[13px] font-semibold text-muted num">{fmtDuration(now - w.startedAt)}</div>
            <div className="text-[15px] font-bold text-ink truncate leading-tight">{w.name}</div>
          </button>
          <Button kind="ghost" size="sm" className="!px-2.5 !text-danger" onClick={() => setDiscard(true)}>
            Cancel
          </Button>
          <Button kind="primary" size="sm" className="!px-5" onClick={() => setFinish(true)}>
            Finish
          </Button>
        </div>
        <div className="px-4 pt-3 pb-3 flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-sunk overflow-hidden">
            <div className="fx-fill h-full bg-accent rounded-full transition-[width] duration-300" style={{ width: total ? `${(done / total) * 100}%` : '0%' }} />
          </div>
          <span className="text-[14px] font-bold text-ink num">
            {done}
            <span className="text-dim font-semibold">/{total}</span>
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-1 pb-32">
        {w.items.length === 0 && <EmptyStart onPick={() => setPicker(true)} />}
        {w.items.map((it, idx) => {
          const groupStart = it.group && w.items[idx - 1]?.group !== it.group;
          const linked = it.group && w.items[idx + 1]?.group === it.group;
          return (
            <div key={it.uid} id={'item-' + it.uid} className={cx(it.group && 'pl-2.5 border-l-[3px] border-accent rounded-l-[4px]', linked ? 'pb-2' : 'mb-3', 'scroll-mt-2')}>
              {groupStart && <div className="text-[13px] font-bold text-accent-ink mb-2 pl-1">Superset</div>}
              <ExerciseCard w={w} it={it} idx={idx} unit={unit} prior={prior} />
            </div>
          );
        })}
        {w.items.length > 0 && (
          <Button size="lg" className="w-full mt-1" onClick={() => setPicker(true)}>
            <Plus size={20} strokeWidth={2.5} /> Add exercise
          </Button>
        )}
      </div>
      </>
      )}

      <ExercisePicker
        open={picker}
        onOpenChange={setPicker}
        counts={counts}
        onAdd={(ex) => {
          putExercise(ex);
          mutate((x) => x.items.push(itemFromExercise(ex, getState().workouts)));
        }}
      />
      <FinishSheet open={finish} onOpenChange={setFinish} w={w} />
      <LiveSpotr w={w} stage={stage} />
      <Sheet open={menu} onOpenChange={setMenu} title="Session">
        <div className="flex flex-col">
          <MenuRow icon={<StickyNote size={18} />} label="Rename session" onClick={() => (back(), setRename(true))} />
          <MenuRow icon={<Trash2 size={18} />} label="Cancel workout" detail="Nothing from this session will be saved." danger onClick={() => (back(), setDiscard(true))} />
        </div>
      </Sheet>
      <RenameSheet open={rename} onOpenChange={setRename} value={w.name} onSave={(n) => (mutate((x) => (x.name = n)), back())} />
      <Confirm
        open={discard}
        onOpenChange={setDiscard}
        title="Cancel this workout?"
        body={done ? `${done} ticked set${done > 1 ? 's' : ''} will be thrown away and nothing is saved. This can't be undone.` : 'Nothing is logged yet, so nothing is lost.'}
        confirm="Cancel workout"
        cancel="Keep going"
        danger
        onConfirm={cancelWorkout}
      />
    </>
  );
}

export function cancelWorkout() {
  play('remove');
  clearRest();
  setActive(null);
  clearFlow();
  setUI({ runner: false });
  toast('Workout cancelled');
}

/** First screen of an empty session: one big way in, plus the lifts you do most, one tap each. */
function EmptyStart({ onPick }: { onPick: () => void }) {
  const ws = useStore((s) => s.workouts);
  const recent = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; n: number; last: number }>();
    for (const x of ws) {
      if (x.deleted || !x.endedAt) continue;
      for (const it of x.items) {
        const e = seen.get(it.exerciseId) ?? { id: it.exerciseId, name: it.name, n: 0, last: 0 };
        e.n++;
        e.last = Math.max(e.last, x.startedAt);
        seen.set(it.exerciseId, e);
      }
    }
    return [...seen.values()].sort((a, b) => b.last - a.last || b.n - a.n).slice(0, 8);
  }, [ws]);
  return (
    <div className="pt-4">
      <button onClick={() => (play('select'), onPick())} className="btn w-full rounded-[18px] border-2 border-dashed border-rule-strong py-10 flex flex-col items-center gap-2.5 text-center active:bg-sunk">
        <span className="w-12 h-12 rounded-full btn-primary flex items-center justify-center">
          <Plus size={24} strokeWidth={2.6} />
        </span>
        <span className="strong text-[18px] text-ink">Add your first exercise</span>
        <span className="text-[14px] text-muted px-8">Search 240+ lifts or type your own. Add as many as you want.</span>
      </button>
      {recent.length > 0 && (
        <div className="mt-6">
          <div className="text-[13px] font-semibold text-muted px-1 mb-2.5">Recent</div>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => {
              const ex = lookupExercise(r.id);
              if (!ex) return null;
              return (
                <button
                  key={r.id}
                  onClick={() => {
                    play('add');
                    mutate((x) => x.items.push(itemFromExercise(ex, getState().workouts)));
                  }}
                  className="btn h-10 pl-3 pr-3.5 rounded-full bg-surface border border-rule text-[14px] font-semibold text-ink inline-flex items-center gap-1.5"
                >
                  <Plus size={15} strokeWidth={2.6} className="text-accent" /> {r.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function RenameSheet({ open, onOpenChange, value, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value, open]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Rename" footer={<Button kind="primary" size="lg" className="w-full" disabled={!v.trim()} onClick={() => onSave(v.trim().slice(0, 60))}>Save</Button>}>
      <TextInput value={v} onChange={setV} autoFocus label="Session name" />
    </Sheet>
  );
}

// ---------- exercise card ----------

type KeyTarget = { itemUid: string; setUid: string; field: 'weight' | 'reps' | 'rpe' };

function ExerciseCard({ w, it, idx, unit, prior }: { w: Workout; it: SessionItem; idx: number; unit: Unit; prior: ReturnType<typeof buildRecords> }) {
  const ex = lookupExercise(it.exerciseId);
  const allWs = useStore((s) => s.workouts);
  const last = useMemo(() => lastItem(allWs, it.exerciseId, w.id), [allWs, it.exerciseId, w.id]);
  const best = headline(prior.best, it.exerciseId);
  const sug = useMemo(() => suggestProgression(allWs, it.exerciseId, it.section, unit, w.id), [allWs, it.exerciseId, it.section, unit, w.id]);
  const [dismissSug, setDismissSug] = useState(false);
  const [keypad, setKeypad] = useState<KeyTarget | null>(null);
  const [menu, setMenu] = useState(false);
  const [setMenuFor, setSetMenuFor] = useState<string | null>(null);
  const [restSheet, setRestSheet] = useState(false);
  const [note, setNote] = useState(false);
  const [plates, setPlates] = useState<number | null>(null);
  const [swap, setSwap] = useState(false);
  const [timing, setTiming] = useState<string | null>(null); // a timed set being counted down
  const [editEx, setEditEx] = useState(false);
  const rest = useRest();
  const done = it.sets.filter((s) => s.done).length;
  const working = it.sets.filter((s) => !s.warmup);
  const lastWorking = last ? last.item.sets.filter((s) => s.done && !s.warmup) : [];
  const showSug = sug && !dismissSug && !it.sets.some((s) => s.done) && it.sets.some((s) => !s.done && !s.warmup && s.weight !== null && Math.abs(s.weight - sug.fromKg) < 0.01);
  const isTime = it.mode === 'time';
  let wi = 0;
  // only the set just ticked animates (not every done set when the screen opens)
  const [justTicked, setJustTicked] = useState<string | null>(null);

  const onTick = (s: LoggedSet) => {
    if (!s.done) setJustTicked(s.uid);
    if (!s.done) {
      const needsWeight = s.weight === null && ex?.equipment !== 'bodyweight';
      if (needsWeight) return setKeypad({ itemUid: it.uid, setUid: s.uid, field: 'weight' });
      if (s.reps === null || s.reps <= 0) return setKeypad({ itemUid: it.uid, setUid: s.uid, field: 'reps' });
    }
    tickSet(it.uid, s.uid, prior);
  };

  /** what the same set was last time ("60 kg × 8", "45 s") */
  const prevOf = (x: LoggedSet) => (x.weight && x.weight > 0 ? `${fmtWeight(x.weight, unit)} ${unit} × ${x.reps}${isTime ? ' s' : ''}` : `${x.reps}${isTime ? ' s' : ' reps'}`);
  let pi = 0;
  // drop sets: weighted rep sets only; added after the last working set you've done (or the last one)
  const canDrop = !isTime && ex?.equipment !== 'bodyweight';
  const mainSets = it.sets.filter((x) => !x.warmup && !x.drop);
  const dropAfter = ([...mainSets].reverse().find((x) => x.done) ?? mainSets[mainSets.length - 1])?.uid ?? null;

  const total = it.sets.length;
  const doneN = it.sets.filter((x) => x.done).length;
  const step = (setUid: string, field: 'weight' | 'reps', dir: 1 | -1) => {
    play(dir > 0 ? 'stepUp' : 'stepDown');
    mutate((x) => {
      const r = findSet(x, it.uid, setUid).s!;
      if (field === 'weight') {
        const inc = increment(unit);
        const cur = r.weight === null ? (dir > 0 ? 0 : null) : toDisplay(r.weight, unit);
        if (cur === null) return;
        const next = Math.max(0, Math.round((cur + dir * inc) / inc) * inc);
        r.weight = cleanNum(fromDisplay(next, unit), ...LIMITS.weightKg);
        fillDown(x, it.uid, setUid);
      } else {
        const inc = isTime ? 5 : 1;
        const cur = r.reps ?? (dir > 0 ? 0 : null);
        if (cur === null) return;
        r.reps = cleanNum(Math.max(0, cur + dir * inc), ...LIMITS.secs, 1);
      }
    });
  };

  return (
    <Card className="p-3.5">
      <div className="flex items-start gap-2">
        <button className="flex-1 min-w-0 text-left pl-0.5" onClick={() => setUI({ exerciseId: it.exerciseId })}>
          <div className="text-[15px] font-bold text-ink tracking-[-0.01em]">{it.name}</div>
          {best ? (
            <div className="text-[13px] text-muted mt-0.5">
              Best <Lift kg={best.weight} reps={best.reps} unit={unit} mode={isTime ? 'time' : 'reps'} className="font-semibold text-ink" />
            </div>
          ) : (
            <div className="text-[13px] text-dim mt-0.5">First time</div>
          )}
        </button>
        <div className="flex items-center gap-2 pt-0.5">
          <MiniBar done={doneN} total={total} />
          {w.items.length > 1 && <MoveButtons it={it} idx={idx} items={w.items} />}
          <IconButton label={`${it.name} options`} onClick={() => setMenu(true)} className="!w-8 !h-8 -mr-1">
            <MoreVertical size={18} />
          </IconButton>
        </div>
      </div>

      {it.note && (
        <button onClick={() => setNote(true)} className="mt-1.5 pl-0.5 text-[13px] text-muted inline-flex items-center gap-1.5 text-left">
          <StickyNote size={13} className="shrink-0" /> {it.note}
        </button>
      )}

      {showSug && sug && (
        <div className="mt-3 rounded-[14px] border border-accent/30 bg-accent/8 p-3">
          <div className="flex items-start gap-2">
            <TrendingUp size={16} strokeWidth={2.4} className="text-accent-ink mt-0.5 shrink-0" />
            <div className="flex-1 text-[13px] text-ink leading-snug">
              You hit every rep last time. Go up to <b className="num">{fmtWeight(sug.toKg, unit)} {unit}</b>?
            </div>
          </div>
          <div className="mt-2.5 flex gap-2">
            <Button size="sm" className="flex-1" onClick={() => setDismissSug(true)}>
              Not today
            </Button>
            <Button
              kind="primary"
              size="sm"
              className="flex-1"
              onClick={() => {
                play('levelUp');
                mutate((x) => {
                  const i = x.items.find((y) => y.uid === it.uid)!;
                  for (const s of i.sets) if (!s.done && !s.warmup && s.weight !== null && Math.abs(s.weight - sug.fromKg) < 0.01) s.weight = sug.toKg;
                });
              }}
            >
              Use {fmtWeight(sug.toKg, unit)} {unit}
            </Button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-col gap-1.5">
        {it.sets.map((s) => {
          const n = s.warmup ? 'W' : s.drop ? 'D' : String(++wi);
          const live = s.done ? liveRecord(prior, w, it, s) : null;
          const bw = s.weight === 0 && ex?.equipment === 'bodyweight';
          // the same set last time: matched by position among the working sets
          const prev = s.warmup ? undefined : lastWorking[pi++];
          const same = prev && prev.weight === s.weight && prev.reps === s.reps;
          const timed = isTime && !s.done && (s.reps ?? 0) > 0;
          return (
            <div key={s.uid}>
              <div className={cx('grid grid-cols-[26px_1fr_1fr_42px] gap-1.5 items-center rounded-[14px] p-1 -mx-1 transition-colors', s.done && (live ? 'bg-gold/10' : 'bg-accent/8'))}>
                <button onClick={() => (play('select'), setSetMenuFor(s.uid))} aria-label={s.drop ? 'Drop set options' : `Set ${n} options`} className={cx('h-11 rounded-[8px] text-[13px] font-bold num flex items-center justify-center', s.warmup ? 'text-info' : s.drop ? 'text-heat' : s.done ? 'text-accent-ink' : 'text-muted')}>
                  {s.drop ? <ArrowDownRight size={16} strokeWidth={2.6} aria-hidden /> : n}
                </button>
                <StepField
                  label={`Set ${n} weight`}
                  done={s.done}
                  onMinus={() => step(s.uid, 'weight', -1)}
                  onPlus={() => step(s.uid, 'weight', 1)}
                  onTap={() => setKeypad({ itemUid: it.uid, setUid: s.uid, field: 'weight' })}
                  minusDisabled={!s.weight}
                >
                  {bw ? <span className="text-[15px] font-bold text-ink">BW</span> : <W kg={s.weight} unit={unit} size="md" />}
                </StepField>
                <StepField
                  label={`Set ${n} ${isTime ? 'seconds' : 'reps'}`}
                  done={s.done}
                  onMinus={() => step(s.uid, 'reps', -1)}
                  onPlus={() => step(s.uid, 'reps', 1)}
                  onTap={() => setKeypad({ itemUid: it.uid, setUid: s.uid, field: 'reps' })}
                  minusDisabled={!s.reps}
                >
                  <span className="flex flex-col items-center leading-none">
                    <span className="text-[15px] font-bold text-ink num tracking-[-0.02em]">{s.reps ?? '—'}</span>
                    <span className="text-[10px] font-medium text-dim mt-0.5 num">{s.rpe !== null ? `RPE ${trim(s.rpe)}` : isTime ? 'sec' : 'reps'}</span>
                  </span>
                </StepField>
                <button
                  onClick={() => (timed ? (play('select'), timing !== s.uid && clearRest(), setTiming(timing === s.uid ? null : s.uid)) : onTick(s))}
                  aria-label={s.done ? `Undo set ${n}` : timed && timing === s.uid ? `Stop the timer for set ${n}` : timed ? `Start ${s.reps} second timer for set ${n}` : `Log set ${n}`}
                  aria-pressed={s.done}
                  className={cx('btn h-11 rounded-[12px] flex items-center justify-center', live ? 'bg-gold text-on-gold' : s.done ? 'btn-primary' : timing === s.uid ? 'bg-accent/15 text-accent-ink shadow-[inset_0_0_0_2px_rgb(var(--accent))]' : 'border border-rule-strong text-dim')}
                >
                  {s.done && justTicked === s.uid && (
                    <span key={`b${s.uid}`} className="burst" aria-hidden>
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  <span key={String(s.done) + String(!!live)} className={s.done && justTicked === s.uid ? 'pop' : ''}>
                    {live ? <Trophy size={18} strokeWidth={2.4} /> : timed && timing === s.uid ? <X size={18} strokeWidth={2.8} /> : timed ? <Play size={17} fill="currentColor" className="translate-x-px" /> : <Check size={19} strokeWidth={3} />}
                  </span>
                </button>
              </div>
              {!s.done && prev && timing !== s.uid && (
                <button
                  disabled={!!same}
                  onClick={() => {
                    play('select');
                    mutate((x) => {
                      const r = findSet(x, it.uid, s.uid).s!;
                      r.weight = prev.weight;
                      r.reps = prev.reps;
                    });
                  }}
                  aria-label={same ? `Same as last time: ${prevOf(prev)}` : `Use last time's ${prevOf(prev)} for set ${n}`}
                  className="ml-[31px] mt-0.5 mb-0.5 text-[11.5px] text-dim num flex items-center gap-1.5 disabled:cursor-default"
                >
                  Last time {prevOf(prev)}
                  {!same && <span className="font-semibold text-accent-ink">· Use</span>}
                </button>
              )}
              {timing === s.uid && (
                <SetTimer
                  seconds={s.reps ?? 0}
                  onCancel={() => setTiming(null)}
                  onDone={(secs) => {
                    setTiming(null);
                    mutate((x) => (findSet(x, it.uid, s.uid).s!.reps = secs));
                    onTick({ ...s, reps: secs });
                  }}
                />
              )}
              {rest && rest.setUid === s.uid && <RestPanel />}
            </div>
          );
        })}
      </div>
      <div className="mt-2.5 flex gap-2">
        <button
          onClick={() => {
            play('add');
            mutate((x) => {
              const i = x.items.find((y) => y.uid === it.uid)!;
              const lastS = [...i.sets].reverse().find((y) => !y.warmup) ?? i.sets[i.sets.length - 1];
              i.sets.push(blankSet(null, lastS?.reps ?? null, lastS?.weight ?? (ex?.equipment === 'bodyweight' ? 0 : null)));
            });
          }}
          className="btn flex-1 h-10 rounded-[12px] border border-dashed border-rule-strong text-[13px] font-semibold text-muted inline-flex items-center justify-center gap-1.5"
        >
          <Plus size={15} strokeWidth={2.6} /> Add set
        </button>
        {canDrop && dropAfter && (
          <button
            onClick={() => (addDropSet(it.uid, dropAfter, unit), toast('Drop set added: about 20% lighter, no rest before it'))}
            className="btn flex-1 h-10 rounded-[12px] border border-dashed border-rule-strong text-[13px] font-semibold text-muted inline-flex items-center justify-center gap-1.5"
          >
            <ArrowDownRight size={15} strokeWidth={2.6} className="text-heat" /> Drop set
          </button>
        )}
      </div>

      {keypad && <Keypad target={keypad} onClose={() => setKeypad(null)} unit={unit} it={it} ex={ex} prior={prior} openPlates={(kg) => setPlates(kg)} />}

      <Sheet open={menu} onOpenChange={setMenu} title={it.name}>
        <div className="flex flex-col">
          {ex?.equipment !== 'bodyweight' && !isTime && (
            <MenuRow
              icon={<Flame size={18} />}
              label="Add warm-up sets"
              detail={working[0]?.weight ? `Ramp up to ${fmtWeight(working[0].weight, unit)} ${unit}` : 'Set a working weight first'}
              onClick={() => {
                const target = working.find((s) => s.weight)?.weight;
                back();
                if (!target) return toast('Enter your working weight first');
                const ws = warmups(target, ex?.equipment ?? 'barbell', unit, getState().settings.barKg);
                if (!ws.length) return toast('Too light to need warm-up sets');
                play('add');
                mutate((x) => {
                  const i = x.items.find((y) => y.uid === it.uid)!;
                  i.sets = [...ws.map((v) => ({ ...blankSet(null, v.reps, v.weight), warmup: true })), ...i.sets.filter((s) => !s.warmup || s.done)];
                });
              }}
            />
          )}
          {ex?.equipment === 'barbell' && <MenuRow icon={<span className="w-[18px] text-center font-bold text-[14px]">⦶</span>} label="Plate calculator" onClick={() => (back(), setPlates(working.find((s) => s.weight)?.weight ?? getState().settings.barKg))} />}
          <MenuRow
            icon={<ArrowLeftRight size={18} />}
            label="Replace exercise"
            detail={done ? 'Only before the first set is logged' : 'Machine taken? Swap for one that works the same muscles.'}
            onClick={() => (back(), done ? toast('Sets are already logged for this exercise. Add the new one instead.') : setSwap(true))}
          />
          <MenuRow icon={<Timer size={18} />} label="Rest time" detail={fmtSecs(it.rest)} onClick={() => (back(), setRestSheet(true))} />
          <MenuRow
            icon={isTime ? <Repeat size={18} /> : <Hourglass size={18} />}
            label={isTime ? 'Count reps instead' : 'Count time instead'}
            detail={done ? 'Only before the first set is logged' : isTime ? 'Log reps for each set' : 'Each set becomes a hold with a timer'}
            onClick={() => {
              back();
              if (done) return toast('Sets are already logged. Change it before the first set.');
              play('select');
              mutate((x) => {
                const i = x.items.find((y) => y.uid === it.uid)!;
                i.mode = isTime ? 'reps' : 'time';
                for (const st of i.sets) if (!st.done) st.reps = isTime ? 10 : 30;
              });
            }}
          />
          {ex?.custom && <MenuRow icon={<Pencil size={18} />} label="Edit exercise" detail="Name, reps or time, equipment" onClick={() => (back(), setEditEx(true))} />}
          <MenuRow icon={<StickyNote size={18} />} label={it.note ? 'Edit note' : 'Add note'} onClick={() => (back(), setNote(true))} />
          <ResetPRRow exerciseId={it.exerciseId} name={it.name} onDone={back} />
          {idx < w.items.length - 1 && (!it.group || w.items[idx + 1].group !== it.group) && (
            <MenuRow
              icon={<Link2 size={18} />}
              label={`Superset with ${w.items[idx + 1].name}`}
              detail="Do them back to back, rest after the last one."
              onClick={() => {
                mutate((x) => {
                  // join the exercise below (and its superset, if it has one) into one superset
                  const g = x.items[idx].group ?? x.items[idx + 1].group ?? 'g' + Date.now().toString(36);
                  const og = x.items[idx + 1].group;
                  for (const y of x.items) if (og && y.group === og) y.group = g;
                  x.items[idx].group = g;
                  x.items[idx + 1].group = g;
                });
                play('add');
                back();
              }}
            />
          )}
          {it.group && (
            <MenuRow
              icon={<Link2 size={18} className="opacity-50" />}
              label="Take out of superset"
              onClick={() => {
                mutate((x) => ungroup(x, idx));
                play('remove');
                back();
              }}
            />
          )}
          <MenuRow
            icon={<Trash2 size={18} />}
            label="Remove exercise"
            detail={done ? `${done} logged set${done > 1 ? 's' : ''} will be removed` : undefined}
            danger
            onClick={() => {
              mutate((x) => {
                ungroup(x, idx, false);
                x.items.splice(idx, 1);
              });
              play('remove');
              back();
            }}
          />
        </div>
      </Sheet>

      <SetMenu open={!!setMenuFor} onOpenChange={(v) => !v && setSetMenuFor(null)} it={it} setUid={setMenuFor} unit={unit} canDrop={canDrop} />
      {ex?.custom && <ExerciseForm open={editEx} onOpenChange={setEditEx} initial={ex} />}
      <RestSheet open={restSheet} onOpenChange={setRestSheet} value={it.rest} onPick={(r) => (mutate((x) => (x.items.find((y) => y.uid === it.uid)!.rest = r)), back())} />
      <NoteSheet open={note} onOpenChange={setNote} value={it.note} onSave={(n) => (mutate((x) => (x.items.find((y) => y.uid === it.uid)!.note = n)), back())} />
      <PlateSheet open={plates !== null} onOpenChange={(v) => !v && setPlates(null)} kg={plates ?? 0} unit={unit} />
      <ReplaceSheet open={swap} onOpenChange={setSwap} it={it} w={w} />
    </Card>
  );
}

function ReplaceSheet({ open, onOpenChange, it, w }: { open: boolean; onOpenChange: (v: boolean) => void; it: SessionItem; w: Workout }) {
  const custom = useStore((s) => s.exercises);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  const ex = lookupExercise(it.exerciseId);
  const all = useMemo(() => exercisePool(custom), [custom]);
  const have = new Set(w.items.map((i) => i.exerciseId));
  const gear = useStore((s) => s.settings.gear);
  // suggestions follow your equipment; searching looks through everything
  const dq = useDeferredValue(q);
  const list = dq.trim() ? searchExercises(all, dq, 'All').filter((e) => e.id !== it.exerciseId).slice(0, 30) : ex ? similarExercises(ex, all.filter((e) => gearAllows(e, gear)), have) : [];
  const pick = (e: Exercise) => {
    play('add');
    putExercise(e);
    mutate((x) => {
      const i = x.items.findIndex((y) => y.uid === it.uid);
      if (i < 0) return;
      const old = x.items[i];
      // same number of sets and reps; weights from the last time you did the new exercise
      const fresh = itemFromExercise(e, getState().workouts, old.sets.filter((s) => !s.warmup).map((s) => ({ weight: null, reps: s.reps ?? s.planReps })));
      x.items[i] = { ...fresh, uid: old.uid, group: old.group, note: old.note };
    });
    back();
    toast(`Swapped for ${e.name}`);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Replace ${it.name}`} tall>
      <div className="relative">
        <Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
        <input
          aria-label="Search exercises"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search all exercises"
          enterKeyHint="search" autoCapitalize="none" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
          className="w-full h-11 pl-11 pr-10 rounded-[12px] bg-sunk border-2 border-transparent text-[15px] font-medium text-ink placeholder:text-dim outline-none focus:border-accent"
        />
        {q && (
          <button aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-dim">
            <X size={17} />
          </button>
        )}
      </div>
      {!q.trim() && <div className="text-[13px] font-semibold text-muted mt-4 mb-1">Works the same muscles</div>}
      <ul className={cx('divide-y divide-rule', q.trim() && 'mt-2')}>
        {list.map((e) => (
          <li key={e.id}>
            <button onClick={() => pick(e)} className="btn w-full flex items-center gap-3 py-3 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink truncate">{e.name}</span>
                <span className="block text-[12.5px] text-dim truncate">
                  {e.muscles.slice(0, 2).join(', ')} · {e.equipment}
                </span>
              </span>
              <ArrowLeftRight size={17} className="text-accent shrink-0" />
            </button>
          </li>
        ))}
        {!list.length && <li className="py-8 text-center text-[14px] text-dim">No matches.</li>}
      </ul>
    </Sheet>
  );
}

/**
 * Countdown for a timed set (plank, dead hang…): 3 s to get set, then the set's seconds.
 * Ends on its own with the chime and logs the set; Done early logs the seconds actually held.
 */
function SetTimer({ seconds, onDone, onCancel }: { seconds: number; onDone: (secs: number) => void; onCancel: () => void }) {
  const LEAD = 3000;
  const [start] = useState(() => Date.now() + LEAD);
  const [paused, setPaused] = useState<number | null>(null);
  const [shift, setShift] = useState(0);
  const now = useNow(true, 100);
  const t = (paused ?? Math.max(now, Date.now())) - start - shift;
  const ready = t < 0;
  const left = Math.max(0, seconds * 1000 - t);
  const fired = useRef(false);
  const lastBeat = useRef<number | null>(null);
  // one clock at a time: starting a hold ends the rest that was running before it
  useEffect(() => {
    if (getRest()) clearRest();
  }, []);
  useEffect(() => {
    if (paused !== null) return;
    // a tick for the get-set count and the last 3 seconds
    const beat = ready ? Math.ceil(-t / 1000) : Math.ceil(left / 1000);
    if ((ready || beat <= 3) && beat > 0 && beat !== lastBeat.current) {
      lastBeat.current = beat;
      play('tick');
    }
    if (!ready && left <= 0 && !fired.current) {
      fired.current = true;
      play('chime');
      haptic('exerciseDone');
      onDone(seconds);
    }
  });
  const secs = ready ? Math.ceil(-t / 1000) : Math.ceil(left / 1000);
  const held = Math.max(0, Math.round(t / 1000));
  const clock = secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : String(secs);
  return (
    <div className="mt-1.5 mb-1 rounded-[14px] bg-sunk border border-rule p-3 fade-in" role="timer" aria-live="off" aria-label={ready ? `Get set, ${secs}` : `${secs} seconds left`}>
      <div className="flex items-center gap-3">
        <span className="flex-1 min-w-0">
          <span className={cx('display-num num leading-none', ready ? 'text-[34px] text-muted' : 'text-[40px] text-ink')}>{clock}</span>
          <span className="ml-2 text-[13px] font-semibold text-muted">{paused !== null ? 'paused' : ready ? 'get set' : 'hold'}</span>
        </span>
        {!ready && (
          <Button
            size="sm"
            onClick={() => {
              if (paused === null) setPaused(Date.now());
              else (setShift((x) => x + Date.now() - paused), setPaused(null));
            }}
          >
            {paused !== null ? 'Resume' : 'Pause'}
          </Button>
        )}
        {!ready && held > 0 ? (
          <Button kind="primary" size="sm" onClick={() => !fired.current && ((fired.current = true), onDone(Math.min(seconds, held)))}>
            Done · {held}s
          </Button>
        ) : (
          <Button kind="ghost" size="sm" className="!px-2.5 !text-muted" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <div className="mt-2.5 h-1.5 rounded-full bg-surface overflow-hidden">
        <div className={cx('h-full rounded-full', ready ? 'bg-rule-strong' : 'bg-accent')} style={{ width: `${ready ? (1 - -t / LEAD) * 100 : Math.min(1, t / (seconds * 1000)) * 100}%` }} />
      </div>
    </div>
  );
}

/** Value with − / + either side. Tap the value for the keypad; hold ± to repeat. */
function StepField({ children, label, done, onMinus, onPlus, onTap, minusDisabled }: { children: React.ReactNode; label: string; done: boolean; onMinus: () => void; onPlus: () => void; onTap: () => void; minusDisabled?: boolean }) {
  return (
    <div className={cx('h-11 rounded-[12px] flex items-center border', done ? 'border-transparent' : 'bg-sunk border-rule')}>
      <HoldButton label={`Less, ${label}`} onFire={onMinus} disabled={minusDisabled}>
        <Minus size={15} strokeWidth={2.6} />
      </HoldButton>
      <button onClick={() => (play('select'), onTap())} aria-label={label} className="flex-1 min-w-0 h-full flex items-center justify-center">
        {children}
      </button>
      <HoldButton label={`More, ${label}`} onFire={onPlus}>
        <Plus size={15} strokeWidth={2.6} />
      </HoldButton>
    </div>
  );
}

function HoldButton({ children, label, onFire, disabled }: { children: React.ReactNode; label: string; onFire: () => void; disabled?: boolean }) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  return (
    <button
      aria-label={label}
      disabled={disabled}
      onPointerDown={() => {
        fired.current = false;
        stop();
        let delay = 420;
        const tick = () => {
          fired.current = true;
          onFire();
          delay = Math.max(70, delay * 0.7);
          timer.current = window.setTimeout(tick, delay);
        };
        timer.current = window.setTimeout(tick, delay);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (!fired.current) onFire();
        fired.current = false;
      }}
      className="w-8 h-full shrink-0 flex items-center justify-center text-muted active:text-accent-ink disabled:opacity-25 rounded-[10px] active:bg-rule"
    >
      {children}
    </button>
  );
}

/** Leave a superset; a superset left with one exercise is no longer a superset. */
function ungroup(x: Workout, idx: number, stepOut = true) {
  const g = x.items[idx]?.group;
  if (!g) return;
  const it = x.items[idx];
  it.group = null;
  // leaving from the middle would split the superset in two: step out to just after it instead
  if (stepOut && x.items[idx - 1]?.group === g && x.items[idx + 1]?.group === g) {
    let end = idx + 1;
    while (x.items[end + 1]?.group === g) end++;
    x.items.splice(idx, 1);
    x.items.splice(end, 0, it);
  }
  const left = x.items.filter((y) => y.group === g);
  if (left.length < 2) for (const y of x.items) if (y.group === g) y.group = null;
}

/** ▲ ▼ to move an exercise. Supersets move together; inside a superset the two swap places. */
function MoveButtons({ it, idx, items }: { it: SessionItem; idx: number; items: SessionItem[] }) {
  const canUp = moveItem(items, idx, -1) !== items;
  const canDown = moveItem(items, idx, 1) !== items;
  const go = (dir: -1 | 1) => {
    play('select');
    mutate((x) => {
      x.items = moveItem(x.items, idx, dir);
    });
    // keep the moved card in view
    requestAnimationFrame(() => document.getElementById('item-' + it.uid)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  return (
    <span className="flex items-center rounded-[10px] border border-rule overflow-hidden" role="group" aria-label={`Move ${it.name}`}>
      <button aria-label={`Move ${it.name} up`} disabled={!canUp} onClick={() => go(-1)} className="w-8 h-8 flex items-center justify-center text-muted active:bg-sunk active:text-accent-ink disabled:opacity-25">
        <ChevronUp size={17} strokeWidth={2.4} />
      </button>
      <span className="w-px h-4 bg-rule" />
      <button aria-label={`Move ${it.name} down`} disabled={!canDown} onClick={() => go(1)} className="w-8 h-8 flex items-center justify-center text-muted active:bg-sunk active:text-accent-ink disabled:opacity-25">
        <ChevronDown size={17} strokeWidth={2.4} />
      </button>
    </span>
  );
}

function MiniBar({ done, total }: { done: number; total: number }) {
  return (
    <span className="flex items-center gap-1.5" aria-label={`${done} of ${total} sets done`}>
      <span className="w-10 h-1.5 rounded-full bg-sunk overflow-hidden">
        <span className="fx-fill block h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
      </span>
      <span className="text-[12px] font-semibold text-muted num">
        {done}/{total}
      </span>
    </span>
  );
}

function SetMenu({ open, onOpenChange, it, setUid, unit, canDrop }: { open: boolean; onOpenChange: (v: boolean) => void; it: SessionItem; setUid: string | null; unit: Unit; canDrop: boolean }) {
  const s = it.sets.find((x) => x.uid === setUid);
  const [note, setNote] = useState(false);
  return (
    <>
      <Sheet open={open && !!s} onOpenChange={onOpenChange} title={s?.drop ? 'Drop set' : 'Set'}>
        {s && (
          <div className="flex flex-col">
            {canDrop && !s.warmup && !s.drop && (
              <MenuRow
                icon={<ArrowDownRight size={18} />}
                label="Add a drop set"
                detail="Strip about 20% off and go again, no rest."
                onClick={() => (addDropSet(it.uid, s.uid, unit), back())}
              />
            )}
            {canDrop && !s.warmup && !s.drop && !s.done && (() => {
              const idx = it.sets.findIndex((y) => y.uid === s.uid);
              const before = it.sets[idx - 1];
              // only after a working set (or another drop): never hanging off a warm-up
              return idx > 0 && before && !before.warmup;
            })() && (
              <MenuRow icon={<ArrowDownRight size={18} />} label="Make this a drop set" detail="Done straight after the set before it, with no rest." onClick={() => (play('select'), mutate((x) => (findSet(x, it.uid, s.uid).s!.drop = true)), skipRestBefore(it.uid), back())} />
            )}
            {s.drop ? (
              <MenuRow icon={<ArrowDownRight size={18} />} label="Make it a normal set" detail="Rest before it like any other set." onClick={() => (mutate((x) => delete findSet(x, it.uid, s.uid).s!.drop), back())} />
            ) : it.sets[it.sets.findIndex((y) => y.uid === s.uid) + 1]?.drop && !s.warmup ? null : (
              <MenuRow
                icon={<Flame size={18} />}
                label={s.warmup ? 'Mark as working set' : 'Mark as warm-up'}
                detail="Warm-ups don't count toward records or volume."
                onClick={() => (mutate((x) => (findSet(x, it.uid, s.uid).s!.warmup = !s.warmup)), back())}
              />
            )}
            <MenuRow icon={<StickyNote size={18} />} label={s.note ? `Note: ${s.note}` : 'Add a note to this set'} onClick={() => (back(), setNote(true))} />
            <MenuRow
              icon={<Trash2 size={18} />}
              label="Delete set"
              danger
              onClick={() => {
                mutate((x) => {
                  const i = x.items.find((y) => y.uid === it.uid)!;
                  i.sets = i.sets.filter((y) => y.uid !== s.uid);
                });
                const r = getRest();
                if (r?.setUid === s.uid) clearRest();
                play('remove');
                back();
              }}
            />
          </div>
        )}
      </Sheet>
      <NoteSheet open={note} onOpenChange={setNote} value={s?.note ?? ''} onSave={(n) => (mutate((x) => (findSet(x, it.uid, setUid!).s!.note = n.slice(0, 200))), back())} />
    </>
  );
}

// ---------- drop sets ----------

/** A drop set straight after `setUid` (and any drops already hanging off it): about 20% lighter, same reps. */
function addDropSet(itemUid: string, setUid: string, unit: Unit) {
  play('add');
  mutate((x) => {
    const i = x.items.find((y) => y.uid === itemUid);
    if (!i) return;
    const at = i.sets.findIndex((y) => y.uid === setUid);
    if (at < 0) return;
    let k = at + 1;
    while (i.sets[k]?.drop) k++;
    const from = i.sets[k - 1];
    i.sets.splice(k, 0, { ...blankSet(null, from.reps ?? from.planReps, dropWeight(from.weight, unit)), drop: true });
  });
  skipRestBefore(itemUid);
}

/** A drop set comes with no rest: if the set it follows was just done, stop that rest. */
function skipRestBefore(itemUid: string) {
  const r = getRest();
  if (!r || r.itemUid !== itemUid) return;
  const i = getState().active?.items.find((y) => y.uid === itemUid);
  const at = i?.sets.findIndex((y) => y.uid === r.setUid) ?? -1;
  if (at >= 0 && i!.sets[at + 1]?.drop && !i!.sets[at + 1].done) clearRest();
}

// ---------- rest panel ----------

/** A rest length picked during the session sticks for that exercise's next sets. */
function keepRest(itemUid: string, secs: number) {
  mutate((x) => {
    const i = x.items.find((y) => y.uid === itemUid);
    if (i) i.rest = secs;
  });
}

function RestPanel() {
  const rest = useRest();
  const now = useNow(true, 100);
  if (!rest) return null;
  const leftMs = Math.max(0, rest.endsAt - now);
  const left = Math.ceil(leftMs / 1000);
  const over = leftMs <= 0;
  return (
    <div className="mt-1.5 mb-1 rounded-[12px] bg-sunk border border-rule p-2.5 flex items-center gap-3 fade-in" role="timer" aria-live="off" aria-label={over ? 'Rest over' : `${left} seconds of rest left`}>
      <SquareRing frac={over ? 1 : leftMs / (rest.total * 1000)} size={108} stroke={7} radius={26} track="rgb(var(--rule-strong))">
        <span className={cx('strong num', over ? 'text-[24px] text-accent-ink' : 'text-[28px] text-ink')}>{over ? 'Go' : left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left}</span>
        <span className="text-[11px] font-semibold text-muted text-center leading-tight px-1">{over ? 'next set' : rest.why ?? 'rest'}</span>
      </SquareRing>
      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[10px] bg-surface border border-rule">
          {(rest.total > 120 ? [90, 120, 180] : [60, 90, 120]).map((p) => (
            <button key={p} onClick={() => (play('select'), setRestLength(p), keepRest(rest.itemUid, p))} aria-pressed={rest.total === p} className={cx('h-7 rounded-[7px] text-[12px] font-semibold num transition-colors', rest.total === p ? 'bg-ink text-ground' : 'text-muted')}>
              {p}s
            </button>
          ))}
        </div>
        <button onClick={() => (play('select'), addRest(30))} className="btn h-9 rounded-[10px] text-[13px] font-semibold bg-surface border border-rule text-ink num">
          +30s
        </button>
        <button onClick={() => (play('select'), clearRest())} className="btn h-9 rounded-[10px] text-[13px] font-semibold bg-ink text-ground">
          Skip rest
        </button>
      </div>
    </div>
  );
}

// ---------- keypad ----------

function Keypad({ target, onClose, unit, it, ex, prior, openPlates }: { target: KeyTarget; onClose: () => void; unit: Unit; it: SessionItem; ex: Exercise | undefined; prior: ReturnType<typeof buildRecords>; openPlates: (kg: number) => void }) {
  const [field, setField] = useState(target.field);
  const s = it.sets.find((x) => x.uid === target.setUid);
  const initial = (f: KeyTarget['field']) => {
    if (!s) return '';
    if (f === 'weight') return s.weight === null ? '' : fmtWeight(s.weight, unit);
    if (f === 'reps') return s.reps === null ? '' : String(s.reps);
    return s.rpe === null ? '' : trim(s.rpe);
  };
  const [val, setVal] = useState(initial(field));
  const fresh = useRef(true); // first key replaces the value
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setVal(initial(field));
    fresh.current = true;
  }, [field]);
  if (!s) return null;
  const isTime = it.mode === 'time';
  const commit = (f = field, v = val) => {
    mutate((x) => {
      const r = findSet(x, it.uid, s.uid).s!;
      if (f === 'weight') {
        r.weight = v === '' ? null : cleanNum(fromDisplay(Number(v), unit), ...LIMITS.weightKg);
        fillDown(x, it.uid, s.uid);
      }
      if (f === 'reps') r.reps = v === '' ? null : cleanNum(Number(v), ...LIMITS.secs, 1);
      if (f === 'rpe') r.rpe = v === '' ? null : cleanNum(Number(v), ...LIMITS.rpe, 0.5);
    });
  };
  const press = (k: string) => {
    play('select');
    let v = fresh.current ? '' : val;
    fresh.current = false;
    if (k === 'del') v = v.slice(0, -1);
    else if (k === '.') {
      if (field === 'reps' || v.includes('.')) return;
      v = (v || '0') + '.';
    } else v = (v + k).replace(/^0(\d)/, '$1');
    if (v.replace('.', '').length > 5) return;
    setVal(v);
  };
  const step = (dir: 1 | -1) => {
    play('select');
    const inc = field === 'weight' ? increment(unit) : field === 'rpe' ? 0.5 : 1;
    const cur = Number(val || 0);
    const lo = field === 'rpe' ? 1 : 0;
    const hi = field === 'rpe' ? 10 : field === 'weight' ? toDisplay(1000, unit) : 3600;
    const nv = Math.min(hi, Math.max(lo, Math.round((cur + dir * inc) / inc) * inc));
    fresh.current = false;
    setVal(trim(nv));
  };
  const order: KeyTarget['field'][] = ['weight', 'reps'];
  const goNext = () => {
    commit();
    const i = order.indexOf(field);
    if (field === 'weight') setField('reps');
    else if (i === -1 || i === order.length - 1) back();
  };
  const logIt = () => {
    commit();
    back();
    const cur = getState().active;
    const fs = cur && findSet(cur, it.uid, s.uid).s;
    if (fs && !fs.done && fs.reps && (fs.weight !== null || ex?.equipment === 'bodyweight')) tickSet(it.uid, s.uid, prior);
  };
  const disp = val === '' ? '–' : val;
  const o = other(unit);
  const asKg = field === 'weight' && val !== '' ? fromDisplay(Number(val), unit) : null;

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          commit();
          setOpen(false);
          onClose();
        }
      }}
      title={s.warmup ? 'Warm-up set' : `Set ${it.sets.filter((x) => !x.warmup).indexOf(s) + 1}`}
    >
      <div className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-sunk">
        {(['weight', 'reps', 'rpe'] as const).map((f) => (
          <button
            key={f}
            onClick={() => {
              if (f !== field) {
                commit();
                setField(f);
              }
            }}
            className={cx('h-10 rounded-[12px] text-[14px] font-semibold transition-colors', f === field ? 'bg-ink text-ground' : 'text-muted')}
          >
            {f === 'weight' ? `Weight (${unit})` : f === 'reps' ? (isTime ? 'Seconds' : 'Reps') : 'RPE'}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button onClick={() => step(-1)} aria-label="Decrease" className="btn w-10 h-10 rounded-full bg-sunk strong text-[22px] text-ink">
          −
        </button>
        <div className="flex-1 text-center">
          <div className="display-num text-[44px] text-ink num">
            {disp}
            {field === 'weight' && val !== '' && <span className="text-[26px] text-muted ml-1">{unit}</span>}
          </div>
          <div className="text-[14px] font-medium text-dim num mt-2 h-4">
            {asKg !== null && asKg > 0 ? `${fmtWeight(asKg, o)} ${o}` : field === 'rpe' ? '10 = nothing left · 8 = two reps left' : field === 'weight' && ex?.equipment === 'bodyweight' ? '0 = bodyweight, or type the added load' : ''}
          </div>
        </div>
        <button onClick={() => step(1)} aria-label="Increase" className="btn w-10 h-10 rounded-full bg-sunk strong text-[22px] text-ink">
          +
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
          <button
            key={k}
            onClick={() => press(k)}
            disabled={k === '.' && field === 'reps'}
            aria-label={k === 'del' ? 'Delete' : k}
            className="btn h-12 rounded-[12px] bg-sunk strong text-[19px] text-ink num active:bg-rule disabled:opacity-30 flex items-center justify-center"
          >
            {k === 'del' ? <Delete size={24} /> : k}
          </button>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        {field === 'weight' && ex?.equipment === 'barbell' && (
          <Button size="lg" className="!px-4" onClick={() => (commit(), back(), openPlates(asKg ?? s.weight ?? 0))}>
            Plates
          </Button>
        )}
        {field === 'rpe' && val !== '' && (
          <Button kind="ghost" onClick={() => (setVal(''), commit('rpe', ''))}>
            Clear
          </Button>
        )}
        {field === 'weight' ? (
          <Button size="lg" className="flex-1" onClick={goNext}>
            Next: reps
          </Button>
        ) : (
          <Button size="lg" className="flex-1" onClick={() => (commit(), back())}>
            Done
          </Button>
        )}
        {!s.done && (
          <Button kind="primary" size="lg" className="flex-1" onClick={logIt}>
            <Check size={20} strokeWidth={3} /> Log set
          </Button>
        )}
      </div>
      {s.done && <p className="text-[12px] text-dim text-center mt-2">Already logged — changes save to this set.</p>}
    </Sheet>
  );
}

// ---------- plates ----------

function PlateSheet({ open, onOpenChange, kg, unit }: { open: boolean; onOpenChange: (v: boolean) => void; kg: number; unit: Unit }) {
  const st = useStore((s) => s.settings);
  const [target, setTarget] = useState(kg);
  useEffect(() => setTarget(kg), [kg, open]);
  const bar = toDisplay(st.barKg, unit);
  const tgt = Math.round(toDisplay(target, unit) * 100) / 100;
  const r = plateMath(tgt, bar, st.plates);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Plate calculator">
      <div className="flex items-center gap-2">
        <button onClick={() => setTarget((t) => Math.max(st.barKg, t - fromDisplay(increment(unit), unit)))} className="btn w-10 h-10 rounded-full bg-sunk strong text-[20px] text-ink" aria-label="Lighter">
          −
        </button>
        <div className="flex-1 text-center">
          <W kg={target} unit={unit} size="xl" />
        </div>
        <button onClick={() => setTarget((t) => t + fromDisplay(increment(unit), unit))} className="btn w-10 h-10 rounded-full bg-sunk strong text-[20px] text-ink" aria-label="Heavier">
          +
        </button>
      </div>
      <div className="mt-6 text-[14px] font-medium text-muted text-center num">
        Bar {trim(bar)} {unit} · each side:
      </div>
      <div className="mt-3 min-h-[110px] flex items-center justify-center gap-[3px]">
        <div className="h-3.5 w-12 rounded-[3px] bg-rule-strong" />
        {r.perSide.length === 0 && <span className="text-[14px] text-muted px-2">{r.possible ? 'Just the bar' : 'Lighter than the bar'}</span>}
        {r.perSide.map((p, i) => {
          const h = 40 + Math.min(1, p / st.plates[0]) * 50;
          return (
            <div key={i} className="w-[26px] rounded-[6px] flex items-center justify-center text-[11px] font-bold num [writing-mode:vertical-rl] shadow-[inset_0_0.5px_0_rgb(255_255_255/0.25)]" style={{ height: h, ...plateColour(p, unit) }}>
              {trim(p)}
            </div>
          );
        })}
        <div className="h-3.5 w-5 rounded-[3px] bg-rule-strong" />
      </div>
      {!r.possible && tgt >= bar && (
        <p className="text-[13px] text-info text-center mt-2 num">
          Can't make exactly {trim(tgt)} {unit} with your plates — {trim(r.remainder)} {unit} short.
        </p>
      )}
      <p className="text-[13px] text-dim text-center mt-4">Set your bar and plates in You, under Settings.</p>
    </Sheet>
  );
}

/** Competition plate colours (kg): 25 red, 20 blue, 15 yellow, 10 green, 5 white; small plates dark. */
function plateColour(p: number, unit: Unit): { background: string; color: string } {
  const kg = unit === 'kg' ? p : p * 0.4536;
  const near = (x: number) => Math.abs(kg - x) < 0.6;
  if (near(25)) return { background: '#E5372C', color: '#fff' };
  if (near(20)) return { background: '#1F6FE0', color: '#fff' };
  if (near(15)) return { background: '#F2C230', color: '#1a1404' };
  if (near(10)) return { background: '#2DB55D', color: '#fff' };
  if (near(5)) return { background: '#F2F2F4', color: '#111' };
  return { background: '#4A4A4E', color: '#fff' };
}

// ---------- finishing ----------

function FinishSheet({ open, onOpenChange, w }: { open: boolean; onOpenChange: (v: boolean) => void; w: Workout }) {
  // Detail work finishers save straight away; full workouts go on to their cool-down
  const finisher = useFinisher(w);
  const done = w.items.reduce((a, i) => a + i.sets.filter((s) => s.done).length, 0);
  const left = w.items.reduce((a, i) => a + i.sets.filter((s) => !s.done).length, 0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={done ? 'Finish session?' : 'Nothing logged yet'}>
      <p className="text-[15px] text-muted leading-snug">
        {done === 0
          ? 'No sets are ticked yet, so there is nothing to save. Tick a set when you finish it.'
          : left > 0
            ? `${left} set${left > 1 ? 's' : ''} not ticked won't be saved — only what you actually did goes into your log.`
            : 'Every set is logged.'}
        {done > 0 && !finisher && ' Next: cardio or a cool-down. Your workout is saved when the cool-down is done.'}
      </p>
      <div className="mt-6 flex gap-3">
        <Button size="lg" className="flex-1" onClick={() => back()}>
          Keep going
        </Button>
        {done === 0 ? (
          <Button
            kind="danger"
            size="lg"
            className="flex-1"
            onClick={() => {
              back();
              cancelWorkout();
            }}
          >
            Cancel workout
          </Button>
        ) : (
          <Button
            kind="primary"
            size="lg"
            className="flex-1"
            onClick={() => {
              back();
              if (finisher) finishWorkout();
              else setStage(w.id, 'after');
            }}
          >
            {finisher ? (
              <>
                <Check size={18} strokeWidth={3} /> Finish
              </>
            ) : (
              'Next'
            )}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** Save the session (called when its cardio or cool-down is done) and show the summary. */
export function finishWorkout() {
  const w = getState().active;
  if (!w) return;
  haptic('exerciseDone'); // the success pulse
  const record: Workout = {
    ...w,
    endedAt: Date.now(),
    // the log is a record: only what actually happened
    items: w.items.map((i) => ({ ...i, sets: i.sets.filter((s) => s.done) })).filter((i) => i.sets.length > 0),
  };
  const st = getState();
  const before = sessionsInWeek(st.workouts, record.startedAt).length;
  const rankBefore = rankNow(st.workouts).rank;
  if (isFinisher(w)) rememberFinisher(record.id);
  putDoc('workouts', record);
  clearRest();
  setActive(null);
  const rankAfter = rankNow(getState().workouts).rank;
  const target = st.settings.weeklyTarget;
  const mile = milestoneOf(getState().workouts, record);
  if (rankAfter.i !== rankBefore.i) {
    if (rankAfter.i > rankBefore.i) setTimeout(() => showRankUp(rankBefore, rankAfter), 650);
    else setTimeout(() => toast(`New rank: ${rankAfter.name}`), 600);
  } else if (mile) {
    play('weekGoal');
    setTimeout(() => toast(`${ordinal(mile.n)} workout. ${mile.line}`), 600);
  } else {
    play(before < target && before + 1 >= target ? 'weekGoal' : 'triad');
    if (before < target && before + 1 >= target) setTimeout(() => toast('Weekly target hit'), 600);
  }
  cueSpotr(mile || rankAfter.i !== rankBefore.i ? 'celebrate' : 'proud');
  setTimeout(startLap, 700);
  clearFlow();
  setUI({ runner: false, summaryId: record.id });
}


/**
 * Hands-free sets: log a set exactly like a manual tick — same session, same history, same PR
 * rules, same sounds, same rest timer. Starts a session if none is running.
 * Fills the next unticked planned set of that exercise if there is one, otherwise adds a set.
 */
export function bankSet(ex: Exercise, value: number, rest: number, prior: ReturnType<typeof buildRecords>) {
  putExercise(ex);
  if (!getState().active) setActive(startWorkout(null, getState().workouts, lookupExercise, 'Hands-free'));
  let itemUid = '';
  let setUid = '';
  mutate((x) => {
    let it = x.items.find((i) => i.exerciseId === ex.id && i.sets.some((s) => !s.done && !s.warmup)) ?? x.items.find((i) => i.exerciseId === ex.id);
    if (!it) {
      it = { ...itemFromExercise(ex, getState().workouts, undefined, rest), sets: [] };
      x.items.push(it);
    }
    it.rest = rest;
    let s = it.sets.find((y) => !y.done && !y.warmup);
    if (!s) {
      s = blankSet(null, value, 0);
      it.sets.push(s);
    }
    s.reps = value;
    if (s.weight === null) s.weight = 0;
    itemUid = it.uid;
    setUid = s.uid;
  });
  tickSet(itemUid, setUid, prior);
}

export { usePrior };
