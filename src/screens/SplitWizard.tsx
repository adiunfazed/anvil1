/**
 * Build a whole week in one go: pick training days, name each day, add exercises to each
 * workout, save. Days with the same name share one workout (Push on Monday and Thursday).
 * Nothing is written until Save, so backing out never leaves half-made workouts behind.
 */
import { canAddTemplates } from '../ui/Premium';
import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Minus, Moon, Plus, X } from 'lucide-react';
import { DAY_SHORT, newItem, uid } from '../lib/programs';
import type { Exercise, Template } from '../lib/types';
import { alive, getState, putDoc, putExercise, saveSettings, useStore } from '../store/store';
import { Button, Card, Confirm, cx, IconButton, Screen, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { ExercisePicker } from './Picker';

const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const PATTERNS: { label: string; names: string[] }[] = [
  { label: 'Push / Pull / Legs', names: ['Push', 'Pull', 'Legs'] },
  { label: 'Upper / Lower', names: ['Upper', 'Lower'] },
  { label: 'One muscle a day', names: ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms'] },
  { label: 'Full body', names: ['Full body'] },
];

interface Line {
  key: string;
  ex: Exercise;
  sets: number;
  reps: number;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function SplitWizard() {
  const open = useUI((u) => u.splitWizard);
  return (
    <Screen open={open} onOpenChange={(v) => setUI({ splitWizard: v })} z={44}>
      {(close) => <Wizard close={close} />}
    </Screen>
  );
}

function Wizard({ close }: { close: () => void }) {
  const templates = alive(useStore((s) => s.templates));
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [days, setDays] = useState<boolean[]>(() => {
    const w = getState().settings.schedule.week;
    return w.some(Boolean) ? w.map(Boolean) : [true, false, true, false, true, false, false];
  });
  const [names, setNames] = useState<string[]>(['', '', '', '', '', '', '']);
  const [lines, setLines] = useState<Record<string, Line[]>>({});
  const [tab, setTab] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [leave, setLeave] = useState(false);

  const picked = days.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  /** unique workouts by name, in week order, with the days they're on */
  const groups = useMemo(() => {
    const m = new Map<string, { key: string; name: string; days: number[]; saved: Template | null }>();
    for (const i of picked) {
      const n = names[i].trim();
      if (!n) continue;
      const k = norm(n);
      const g = m.get(k) ?? { key: k, name: n, days: [], saved: templates.find((t) => norm(t.name) === k) ?? null };
      g.days.push(i);
      m.set(k, g);
    }
    return [...m.values()];
  }, [days, names, templates]);
  const cur = groups.find((g) => g.key === tab) ?? groups[0] ?? null;
  const curLines = cur ? lines[cur.key] ?? [] : [];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of curLines) m.set(l.ex.id, (m.get(l.ex.id) ?? 0) + 1);
    return m;
  }, [curLines]);
  const dirty = names.some((n) => n.trim()) || Object.values(lines).some((l) => l.length);
  const missing = groups.filter((g) => !g.saved && !(lines[g.key]?.length));

  const fill = (pattern: string[]) => {
    play('select');
    const next = [...names];
    picked.forEach((d, j) => (next[d] = pattern[j % pattern.length]));
    setNames(next);
  };
  const setLine = (k: string, fn: (ls: Line[]) => Line[]) => setLines((all) => ({ ...all, [k]: fn([...(all[k] ?? [])]) }));

  const save = () => {
    if (missing.length) {
      setTab(missing[0].key);
      toast(`Add exercises to ${missing[0].name}`);
      return;
    }
    if (!canAddTemplates(groups.filter((g) => !g.saved).length)) return;
    const now = Date.now();
    const idFor = new Map<string, string>();
    for (const g of groups) {
      if (g.saved) {
        const extra = (lines[g.key] ?? []).map((l) => newItem(l.ex, l.sets, l.reps));
        if (extra.length) putDoc('templates', { ...g.saved, items: [...g.saved.items, ...extra] });
        idFor.set(g.key, g.saved.id);
        continue;
      }
      const t: Template = { id: uid(), name: g.name.slice(0, 60), updatedAt: now, items: (lines[g.key] ?? []).map((l) => newItem(l.ex, l.sets, l.reps)) };
      putDoc('templates', t);
      idFor.set(g.key, t.id);
    }
    const week = Array.from({ length: 7 }, (_, i) => (days[i] && names[i].trim() ? idFor.get(norm(names[i])) ?? null : null));
    saveSettings({ schedule: { kind: 'weekly', week, cycle: [], programName: 'My split' }, weeklyTarget: Math.max(1, week.filter(Boolean).length) });
    play('levelUp');
    toast('Your split is ready');
    setUI({ splitWizard: false, tab: 'train' });
  };

  const header = (title: string, sub: string) => (
    <div className="pt-safe bg-ground shrink-0">
      <div className="flex items-center gap-2 px-2 pt-2 h-12">
        <IconButton label="Back" filled onClick={() => (step === 1 ? (dirty ? setLeave(true) : close()) : setStep((s) => (s - 1) as 1 | 2))}>
          <ArrowLeft size={22} />
        </IconButton>
        <div className="flex-1" />
        <div className="flex gap-1.5 pr-3" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={cx('h-1.5 rounded-full transition-all', n === step ? 'w-6 bg-accent' : n < step ? 'w-3 bg-accent/60' : 'w-3 bg-rule-strong')} />
          ))}
        </div>
      </div>
      <div className="px-4 pt-3 pb-4">
        <h1 className="display text-[24px] text-ink">{title}</h1>
        <p className="text-[14px] text-muted mt-1 leading-snug">{sub}</p>
      </div>
    </div>
  );

  return (
    <>
      {step === 1 && (
        <>
          {header('Which days do you train?', 'Tap your gym days. The rest are rest days, and rest days never break your streak.')}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
            <div className="flex flex-col gap-2">
              {DAY_LONG.map((d, i) => (
                <button
                  key={d}
                  aria-pressed={days[i]}
                  onClick={() => (play(days[i] ? 'toggleOff' : 'toggleOn'), setDays((x) => x.map((v, j) => (j === i ? !v : v))))}
                  className={cx('btn h-14 px-4 rounded-[14px] flex items-center gap-3 border-2 text-left transition-colors', days[i] ? 'border-accent bg-accent/10' : 'border-rule bg-surface')}
                >
                  <span className={cx('w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0', days[i] ? 'bg-accent text-on-accent' : 'bg-sunk text-dim')}>{days[i] ? <Check size={16} strokeWidth={3} /> : <Moon size={14} />}</span>
                  <span className="flex-1 text-[16px] font-bold text-ink">{d}</span>
                  <span className={cx('text-[13px] font-semibold', days[i] ? 'text-accent-ink' : 'text-dim')}>{days[i] ? 'Train' : 'Rest'}</span>
                </button>
              ))}
            </div>
          </div>
          <Footer>
            <Button kind="primary" size="lg" className="w-full" disabled={!picked.length} onClick={() => (play('next'), setStep(2))}>
              Next: name your days ({picked.length} {picked.length === 1 ? 'day' : 'days'})
            </Button>
          </Footer>
        </>
      )}

      {step === 2 && (
        <>
          {header('Name each day', 'Give the same name to days that do the same workout, like Push on Monday and Thursday.')}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
            <div className="text-[13px] font-semibold text-muted mb-2">Quick fill</div>
            <div className="flex flex-wrap gap-1.5 mb-5">
              {PATTERNS.map((p) => (
                <button key={p.label} onClick={() => fill(p.names)} className="btn h-9 px-3.5 rounded-full border border-rule bg-surface text-[13px] font-semibold text-ink">
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {picked.map((d) => {
                const k = norm(names[d]);
                const shared = k && picked.filter((x) => norm(names[x]) === k).length > 1;
                const saved = k && templates.find((t) => norm(t.name) === k);
                return (
                  <Card key={d} className="p-3 flex items-center gap-3">
                    <span className="w-11 shrink-0 strong text-[15px] text-muted">{DAY_SHORT[d]}</span>
                    <div className="flex-1 min-w-0">
                      <input
                        aria-label={`${DAY_LONG[d]} workout name`}
                        value={names[d]}
                        maxLength={60}
                        placeholder="e.g. Push"
                        autoCapitalize="words" enterKeyHint="done" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
                        onChange={(e) => setNames((n) => n.map((v, j) => (j === d ? e.target.value : v)))}
                        className="w-full h-11 px-3 rounded-[10px] bg-sunk border-2 border-transparent focus:border-accent text-[16px] font-semibold text-ink outline-none placeholder:text-dim"
                      />
                      {(shared || saved) && <div className="text-[12px] text-accent-ink font-semibold mt-1.5 px-1">{saved ? 'Uses your saved workout' : 'Same workout as another day'}</div>}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
          <Footer>
            <Button kind="primary" size="lg" className="w-full" disabled={picked.some((d) => !names[d].trim())} onClick={() => (play('next'), setTab(groups[0]?.key ?? null), setStep(3))}>
              Next: add exercises
            </Button>
          </Footer>
        </>
      )}

      {step === 3 && cur && (
        <>
          {header('Add exercises', `${groups.length} ${groups.length === 1 ? 'workout' : 'workouts'}. Tap each one and add its exercises.`)}
          <div className="shrink-0 px-4 pb-3 flex gap-2 overflow-x-auto no-scrollbar">
            {groups.map((g) => {
              const n = g.saved ? g.saved.items.length + (lines[g.key]?.length ?? 0) : lines[g.key]?.length ?? 0;
              const on = g.key === cur.key;
              return (
                <button key={g.key} onClick={() => (play('select'), setTab(g.key))} className={cx('btn shrink-0 h-11 pl-4 pr-3 rounded-full inline-flex items-center gap-2 border text-[14px] font-bold', on ? 'bg-ink text-ground border-ink' : 'bg-surface text-ink border-rule')}>
                  {g.name}
                  <span className={cx('min-w-[22px] h-[22px] px-1.5 rounded-full text-[12px] flex items-center justify-center num', n ? (on ? 'bg-accent text-on-accent' : 'bg-accent/15 text-accent-ink') : on ? 'bg-ground/20' : 'bg-sunk text-dim')}>{n}</span>
                </button>
              );
            })}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
            <div className="text-[13px] text-muted mb-3">{cur.days.map((d) => DAY_LONG[d]).join(', ')}</div>
            {cur.saved && (
              <Card tone="sunk" className="p-3.5 mb-3 text-[14px] text-muted leading-snug">
                Uses your saved <b className="text-ink">{cur.saved.name}</b> with {cur.saved.items.length} exercises. Anything you add here goes on the end of it.
              </Card>
            )}
            <div className="flex flex-col gap-2">
              {curLines.map((l, i) => (
                <Card key={l.key} className="p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 min-w-0 text-[15px] font-bold text-ink truncate">{l.ex.name}</span>
                    <button aria-label={`Remove ${l.ex.name}`} onClick={() => (play('remove'), setLine(cur.key, (ls) => (ls.splice(i, 1), ls)))} className="w-9 h-9 -mr-1 flex items-center justify-center text-dim active:text-danger">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Step label="Sets" value={l.sets} min={1} max={10} onChange={(v) => setLine(cur.key, (ls) => ((ls[i] = { ...ls[i], sets: v }), ls))} />
                    <Step label={l.ex.mode === 'time' ? 'Seconds' : 'Reps'} value={l.reps} min={1} max={l.ex.mode === 'time' ? 600 : 100} step={l.ex.mode === 'time' ? 5 : 1} onChange={(v) => setLine(cur.key, (ls) => ((ls[i] = { ...ls[i], reps: v }), ls))} />
                  </div>
                </Card>
              ))}
            </div>
            <button onClick={() => (play('select'), setPicker(true))} className={cx('btn w-full mt-3 rounded-[16px] border-2 border-dashed border-rule-strong flex items-center justify-center gap-2 active:bg-sunk', curLines.length ? 'h-14' : 'py-9 flex-col')}>
              <span className={cx('rounded-full btn-primary flex items-center justify-center', curLines.length ? 'w-8 h-8' : 'w-11 h-11')}>
                <Plus size={curLines.length ? 18 : 22} strokeWidth={2.6} />
              </span>
              <span className="text-[15px] font-bold text-ink">Add exercises to {cur.name}</span>
            </button>
            <p className="text-[12px] text-dim mt-4 px-1">Weights stay empty for now. The first time you do each lift, you enter what you actually used.</p>
          </div>
          <Footer>
            <Button kind="primary" size="lg" className="w-full" onClick={save}>
              <Check size={18} strokeWidth={3} /> {missing.length ? `${missing.length} still empty` : 'Save my split'}
            </Button>
          </Footer>
          <ExercisePicker
            open={picker}
            onOpenChange={setPicker}
            counts={counts}
            title={`Add to ${cur.name}`}
            onAdd={(ex) => {
              putExercise(ex);
              setLine(cur.key, (ls) => [...ls, { key: uid(), ex, sets: 3, reps: ex.mode === 'time' ? 30 : 10 }]);
            }}
          />
        </>
      )}

      <Confirm open={leave} onOpenChange={setLeave} title="Leave without saving?" body="The days and workouts you set up here won’t be kept." confirm="Leave" cancel="Stay" danger onConfirm={() => setTimeout(() => back(), 0)} />
    </>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="shrink-0 border-t border-rule bg-ground px-4 pt-3 pb-safe"><div className="pb-3">{children}</div></div>;
}

function Step({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const set = (v: number) => {
    play(v > value ? 'stepUp' : 'stepDown');
    onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <div className="h-11 rounded-[10px] bg-sunk flex items-center">
      <button aria-label={`Less ${label}`} disabled={value <= min} onClick={() => set(value - step)} className="w-10 h-11 flex items-center justify-center text-ink disabled:opacity-30">
        <Minus size={16} strokeWidth={2.6} />
      </button>
      <span className="flex-1 text-center leading-none">
        <span className="strong text-[16px] text-ink num">{value}</span>
        <span className="block text-[10px] font-semibold text-dim mt-0.5">{label}</span>
      </span>
      <button aria-label={`More ${label}`} disabled={value >= max} onClick={() => set(value + step)} className="w-10 h-11 flex items-center justify-center text-ink disabled:opacity-30">
        <Plus size={16} strokeWidth={2.6} />
      </button>
    </div>
  );
}

