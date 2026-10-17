import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Link2, Link2Off, MoreVertical, Play, Plus, StickyNote, Timer, Trash2, X } from 'lucide-react';
import { newItem, templateSummary, uid } from '../lib/programs';
import type { PlanSet, Template, TemplateItem, Unit } from '../lib/types';
import { fmtSecs, fmtVolume, fmtWeight, fromDisplay, other } from '../lib/units';
import { deleteDoc, getState, lookupExercise, putDoc, useStore } from '../store/store';
import { Button, Card, cx, IconButton, Screen, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { ExercisePicker } from './Picker';
import { MenuRow } from './Workouts';
import { beginWorkout } from './Train';

export const REST_PRESETS = [30, 45, 60, 90, 120, 150, 180, 240, 300];

export function Builder() {
  const id = useUI((u) => u.builderId);
  const t = useStore((s) => s.templates.find((x) => x.id === id && !x.deleted) ?? null);
  return (
    <Screen
      open={!!id && !!t}
      onOpenChange={(v) => {
        if (v) return;
        // an untouched "New workout" with nothing in it isn't worth keeping
        const cur = getState().templates.find((x) => x.id === id);
        if (cur && !cur.items.length && cur.name === 'New workout') deleteDoc('templates', cur.id);
        setUI({ builderId: null });
      }}
    >
      {(close) => (t ? <BuilderBody t={t} close={close} /> : null)}
    </Screen>
  );
}

function BuilderBody({ t, close }: { t: Template; close: () => void }) {
  const unit = useStore((s) => s.settings.unit);
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const [restFor, setRestFor] = useState<number | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [name, setName] = useState(t.name);
  useEffect(() => setName(t.name), [t.id]);

  const save = (patch: Partial<Template>) => {
    const cur = getState().templates.find((x) => x.id === t.id) ?? t;
    putDoc('templates', { ...cur, ...patch });
  };
  const setItems = (fn: (items: TemplateItem[]) => TemplateItem[]) => {
    const cur = getState().templates.find((x) => x.id === t.id) ?? t;
    save({ items: fn(cur.items.map((i) => ({ ...i, sets: [...i.sets] }))) });
  };
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of t.items) m.set(i.exerciseId, (m.get(i.exerciseId) ?? 0) + 1);
    return m;
  }, [t.items]);
  const sum = templateSummary(t, lookupExercise);

  return (
    <>
      <div className="pt-safe bg-ground">
        <div className="flex items-center gap-2 px-2 pt-2 h-12">
          <IconButton label="Back" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <input
            aria-label="Workout name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== t.name && save({ name: name.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="display flex-1 min-w-0 bg-transparent text-[19px] text-ink outline-none px-2 rounded-[12px] focus:bg-sunk h-12"
          />
          <Button
            kind="primary"
            size="sm"
            className="!px-4"
            disabled={!t.items.length}
            onClick={() => {
              if (name.trim() && name.trim() !== t.name) save({ name: name.trim() });
              const latest = getState().templates.find((x) => x.id === t.id)!;
              close();
              beginWorkout(latest);
            }}
          >
            <Play size={16} fill="currentColor" /> Start
          </Button>
        </div>
        <div className="flex gap-4 px-4 pb-3 text-[14px] text-muted num">
          <span>
            <b className="text-ink font-bold">{t.items.length}</b> exercises
          </span>
          <span>
            <b className="text-ink font-bold">{sum.sets}</b> sets
          </span>
          {sum.volumeKg !== null && (
            <span>
              <b className="text-ink font-bold">{fmtVolume(sum.volumeKg, unit)}</b> {unit}
            </span>
          )}
          <span>~{sum.minutes} min</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pt-1 pb-28">
        {t.items.length === 0 && <div className="text-center py-14 px-6"><div className="display text-[20px] text-ink">No exercises yet</div><p className="text-muted text-[15px] mt-2">Add exercises, then plan the weight and reps for each set.</p></div>}
        {t.items.map((it, idx) => {
          const ex = lookupExercise(it.exerciseId);
          const inGroup = !!it.group;
          const groupStart = inGroup && t.items[idx - 1]?.group !== it.group;
          const linkedToNext = inGroup && t.items[idx + 1]?.group === it.group;
          return (
            <div key={it.uid} className={cx(inGroup ? 'pl-2.5 border-l-[3px] border-accent rounded-l-[4px]' : '', linkedToNext ? 'pb-2' : 'mb-3')}>
              {groupStart && <div className="text-[13px] font-bold text-accent-ink mb-2 pl-1">Superset, rest after the last one</div>}
              <Card className="p-4 rounded-[14px]">
                <div className="flex items-start gap-1">
                  <div className="flex-1 min-w-0">
                    <div className="display text-[17px] text-ink">{ex?.name ?? it.exerciseId}</div>
                    <div className="text-[13px] text-dim truncate mt-1">{ex?.muscles.slice(0, 3).join(', ')}</div>
                  </div>
                  <IconButton label="Move up" onClick={() => idx > 0 && setItems((xs) => ([xs[idx - 1], xs[idx]] = [xs[idx], xs[idx - 1]], xs))} className={idx === 0 ? 'opacity-30' : ''}>
                    <ArrowUp size={18} />
                  </IconButton>
                  <IconButton label="Move down" onClick={() => idx < t.items.length - 1 && setItems((xs) => ([xs[idx + 1], xs[idx]] = [xs[idx], xs[idx + 1]], xs))} className={idx === t.items.length - 1 ? 'opacity-30' : ''}>
                    <ArrowDown size={18} />
                  </IconButton>
                  <IconButton label="Exercise options" onClick={() => setMenu(idx)}>
                    <MoreVertical size={18} />
                  </IconButton>
                </div>
                <div className="mt-3 flex gap-2 flex-wrap">
                  <button onClick={() => setRestFor(idx)} className="btn h-9 px-3 rounded-full bg-sunk text-[13px] font-semibold text-ink inline-flex items-center gap-1.5">
                    <Timer size={14} /> Rest {fmtSecs(it.rest)}
                  </button>
                  {it.note && (
                    <button onClick={() => setNoteFor(idx)} className="btn h-9 px-3 rounded-full bg-sunk text-[13px] font-semibold text-muted inline-flex items-center gap-1.5 max-w-full truncate">
                      <StickyNote size={14} /> {it.note}
                    </button>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-[44px_1fr_1fr_40px] gap-2 text-[12px] font-semibold text-dim px-1">
                  <span>Set</span>
                  <span className="text-center">{unit}</span>
                  <span className="text-center">{ex?.mode === 'time' ? 'Seconds' : 'Reps'}</span>
                  <span />
                </div>
                {it.sets.map((st, si) => (
                  <PlanRow
                    key={si}
                    n={si + 1}
                    s={st}
                    unit={unit}
                    onChange={(p) => setItems((xs) => ((xs[idx].sets[si] = { ...xs[idx].sets[si], ...p }), xs))}
                    onRemove={it.sets.length > 1 ? () => setItems((xs) => (xs[idx].sets.splice(si, 1), xs)) : undefined}
                  />
                ))}
                <button
                  onClick={() => (play('add'), setItems((xs) => (xs[idx].sets.push({ ...(xs[idx].sets[xs[idx].sets.length - 1] ?? { weight: null, reps: 10 }) }), xs)))}
                  className="btn mt-3 w-full h-12 rounded-ctl bg-sunk text-[15px] font-semibold text-ink inline-flex items-center justify-center gap-1.5"
                >
                  <Plus size={16} /> Add set
                </button>
              </Card>
            </div>
          );
        })}
        <Button kind="primary" size="lg" className="w-full" onClick={() => setPicker(true)}>
          <Plus size={18} /> Add exercise
        </Button>
      </div>

      <ExercisePicker
        open={picker}
        onOpenChange={setPicker}
        counts={counts}
        onAdd={(ex) => {
          setItems((xs) => [...xs, newItem(ex)]);
          toast(`Added ${ex.name}`);
        }}
      />

      <Sheet open={menu !== null} onOpenChange={(v) => !v && setMenu(null)} title={menu !== null ? lookupExercise(t.items[menu]?.exerciseId)?.name : ''}>
        {menu !== null && t.items[menu] && (
          <div className="flex flex-col">
            {menu < t.items.length - 1 &&
              (t.items[menu].group && t.items[menu + 1].group === t.items[menu].group ? (
                <MenuRow
                  icon={<Link2Off size={18} />}
                  label="Unlink from next (end superset)"
                  onClick={() => {
                    const m = menu;
                    setItems((xs) => {
                      const g = xs[m].group;
                      // split the group after this item
                      const ng = uid();
                      for (let j = m + 1; j < xs.length && xs[j].group === g; j++) xs[j].group = ng;
                      if (xs[m - 1]?.group !== g) xs[m].group = null;
                      if (xs[m + 2]?.group !== ng) xs[m + 1].group = null;
                      return xs;
                    });
                    back();
                  }}
                />
              ) : (
                <MenuRow
                  icon={<Link2 size={18} />}
                  label={`Superset with ${lookupExercise(t.items[menu + 1].exerciseId)?.name ?? 'next'}`}
                  onClick={() => {
                    const m = menu;
                    setItems((xs) => {
                      const g = xs[m].group ?? xs[m + 1].group ?? uid();
                      const old = xs[m + 1].group;
                      xs[m].group = g;
                      for (let j = m + 1; j < xs.length && (j === m + 1 || (old && xs[j].group === old)); j++) xs[j].group = g;
                      return xs;
                    });
                    back();
                  }}
                />
              ))}
            <MenuRow icon={<Timer size={18} />} label="Rest time" detail={fmtSecs(t.items[menu].rest)} onClick={() => { const m = menu; back(); setRestFor(m); }} />
            <MenuRow icon={<StickyNote size={18} />} label={t.items[menu].note ? 'Edit note' : 'Add note'} onClick={() => { const m = menu; back(); setNoteFor(m); }} />
            <MenuRow icon={<Play size={18} />} label="How to do it" onClick={() => { const e = t.items[menu].exerciseId; back(); setUI({ exerciseId: e }); }} />
            <MenuRow
              icon={<Trash2 size={18} />}
              label="Remove from workout"
              danger
              onClick={() => {
                const m = menu;
                setItems((xs) => {
                  const g = xs[m].group;
                  xs.splice(m, 1);
                  if (g && xs.filter((x) => x.group === g).length < 2) for (const x of xs) if (x.group === g) x.group = null;
                  return xs;
                });
                back();
              }}
            />
          </div>
        )}
      </Sheet>

      <RestSheet open={restFor !== null} onOpenChange={(v) => !v && setRestFor(null)} value={restFor !== null ? t.items[restFor]?.rest ?? 90 : 90} onPick={(r) => (setItems((xs) => ((xs[restFor!].rest = r), xs)), back())} />
      <NoteSheet open={noteFor !== null} onOpenChange={(v) => !v && setNoteFor(null)} value={noteFor !== null ? t.items[noteFor]?.note ?? '' : ''} onSave={(n) => (setItems((xs) => ((xs[noteFor!].note = n), xs)), back())} />
    </>
  );
}

function PlanRow({ n, s, unit, onChange, onRemove }: { n: number; s: PlanSet; unit: Unit; onChange: (p: Partial<PlanSet>) => void; onRemove?: () => void }) {
  const [w, setW] = useState(s.weight === null ? '' : fmtWeight(s.weight, unit));
  const [r, setR] = useState(s.reps === null ? '' : String(s.reps));
  useEffect(() => setW(s.weight === null ? '' : fmtWeight(s.weight, unit)), [s.weight, unit]);
  useEffect(() => setR(s.reps === null ? '' : String(s.reps)), [s.reps]);
  const o = other(unit);
  return (
    <div className="mt-2 grid grid-cols-[44px_1fr_1fr_40px] gap-2 items-center">
      <span className="h-11 display text-[15px] text-dim flex items-center justify-center num">{n}</span>
      <div className="relative">
        <input
          aria-label={`Set ${n} weight in ${unit}`}
          inputMode="decimal"
          value={w}
          placeholder="–"
          onChange={(e) => setW(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
          onBlur={() => onChange({ weight: w === '' ? null : fromDisplay(Number(w), unit) })}
          className="display w-full h-11 rounded-[14px] bg-sunk border-2 border-transparent focus:border-accent text-center text-[16px] text-ink num outline-none placeholder:text-dim"
        />
        {s.weight !== null && s.weight > 0 && <span className="absolute bottom-1 inset-x-0 text-center text-[10px] font-medium text-dim num pointer-events-none">{fmtWeight(s.weight, o)} {o}</span>}
      </div>
      <input
        aria-label={`Set ${n} reps`}
        inputMode="numeric"
        value={r}
        placeholder="–"
        onChange={(e) => setR(e.target.value.replace(/\D/g, '').slice(0, 4))}
        onBlur={() => onChange({ reps: r === '' ? null : Number(r) })}
        className="display w-full h-11 rounded-[14px] bg-sunk border-2 border-transparent focus:border-accent text-center text-[16px] text-ink num outline-none placeholder:text-dim"
      />
      {onRemove ? (
        <button aria-label={`Remove set ${n}`} onClick={onRemove} className="w-10 h-11 flex items-center justify-center text-dim active:text-danger">
          <X size={17} />
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

export function RestSheet({ open, onOpenChange, value, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; value: number; onPick: (s: number) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Rest between sets">
      <div className="grid grid-cols-3 gap-2">
        {REST_PRESETS.map((r) => (
          <button key={r} onClick={() => onPick(r)} className={cx('btn h-12 rounded-[12px] display text-[16px] num', r === value ? 'btn-primary' : 'bg-sunk text-ink border-rule')}>
            {fmtSecs(r)}
          </button>
        ))}
      </div>
      <p className="text-[13px] text-dim mt-3">Heavy compound sets of 1–5 reps usually want 2–3 min or more. Isolation work is fine at 60–90 s.</p>
    </Sheet>
  );
}

export function NoteSheet({ open, onOpenChange, value, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; value: string; onSave: (n: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value, open]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Note" footer={<Button kind="primary" size="lg" className="w-full" onClick={() => onSave(v.trim().slice(0, 300))}>Save note</Button>}>
      <textarea
        aria-label="Note"
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        rows={4}
        placeholder="Seat height 4, grip just outside the rings…"
        className="w-full p-4 rounded-ctl bg-sunk border-2 border-transparent text-[15px] text-ink placeholder:text-dim outline-none focus:border-accent resize-none"
      />
    </Sheet>
  );
}
