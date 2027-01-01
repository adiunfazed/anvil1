import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { exercisePool, findByName, SECTIONS, searchExercises, slug } from '../lib/catalogue';
import { gearAllows } from '../lib/gear';
import type { Exercise, Section } from '../lib/types';
import { useStore } from '../store/store';
import { Button, Chip, cx, Sheet } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI } from '../ui/uiState';
import { ExerciseForm } from './ExerciseForm';

const EQUIP_LABEL: Record<string, string> = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Bodyweight', kettlebell: 'Kettlebell' };

export function ExercisePicker({ open, onOpenChange, counts, onAdd, title = 'Add exercises' }: { open: boolean; onOpenChange: (v: boolean) => void; counts: Map<string, number>; onAdd: (ex: Exercise) => void; title?: string }) {
  const custom = useStore((s) => s.exercises);
  const [q, setQ] = useState('');
  const [sec, setSec] = useState<string>('All');
  const [added, setAdded] = useState(0);
  const gear = useStore((s) => s.settings.gear);
  const [anyGear, setAnyGear] = useState(false);
  const [draft, setDraft] = useState<{ name: string; section: Section } | null>(null);
  useEffect(() => {
    if (open) {
      setAdded(0);
      setAnyGear(false);
    }
  }, [open]);
  const all = useMemo(() => exercisePool(custom), [custom]);
  // the list catches up after the keyboard, so typing never waits on it
  const dq = useDeferredValue(q);
  const found = useMemo(() => searchExercises(all, dq, sec), [all, dq, sec]);
  // only what your equipment allows, unless you ask for the rest
  const fits = useMemo(() => (gear === 'gym' || anyGear ? found : found.filter((e) => gearAllows(e, gear))), [found, gear, anyGear]);
  const hidden = found.length - fits.length;
  const results = fits; // the whole list: every exercise can be found by browsing, not only by search
  // the same name (singular or plural, any hyphens) or an alias means it exists: never offer a duplicate
  const exact = q.trim() && (all.some((e) => e.id === slug(q)) || !!findByName(all, q));
  const add = (ex: Exercise) => {
    play('add');
    onAdd(ex);
    setAdded((n) => n + 1);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      tall
      footer={
        <Button kind={added ? 'primary' : 'secondary'} size="lg" className="w-full" onClick={() => back()}>
          {added ? `Done, ${added} added` : 'Close'}
        </Button>
      }
    >
      <div className="sticky top-0 glass-flat pb-3 z-10 -mx-5 px-5">
        <div className="relative">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-dim" />
          <input
            aria-label="Search exercises"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search or type a new exercise"
            enterKeyHint="search" autoCapitalize="words" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
            className="w-full h-11 pl-12 pr-12 rounded-[12px] bg-sunk border-2 border-transparent text-[15px] font-medium text-ink placeholder:text-dim outline-none focus:border-accent"
          />
          {q && (
            <button aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-dim">
              <X size={18} />
            </button>
          )}
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
          {SECTIONS.map((s) => (
            <Chip key={s} active={sec === s} onClick={() => setSec(s)}>
              {s}
            </Chip>
          ))}
        </div>
      </div>

      {q.trim() && !exact && (
        <button
          onClick={() => (play('select'), setDraft({ name: q.trim(), section: (sec === 'All' ? 'Full body' : sec) as Section }))}
          className="btn w-full mt-2 flex items-center gap-3 p-3.5 rounded-[14px] bg-accent/12 text-left"
        >
          <span className="w-10 h-10 rounded-full btn-primary flex items-center justify-center shrink-0">
            <Plus size={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold text-ink truncate">Create “{q.trim()}”</span>
            <span className="block text-[13px] text-muted">Choose reps or time, and the equipment</span>
          </span>
        </button>
      )}

      <ul className="mt-1">
        {results.map((e) => {
          const n = counts.get(e.id) ?? 0;
          return (
            <li key={e.id} className="flex items-center gap-3 py-2.5 [content-visibility:auto] [contain-intrinsic-size:auto_64px]">
              <button className="flex-1 min-w-0 text-left" onClick={() => setUI({ exerciseId: e.id })} aria-label={`About ${e.name}`}>
                <span className="block text-[15px] font-bold text-ink truncate">
                  {e.name}
                  {e.custom && <span className="ml-2 text-[12px] text-dim font-semibold">Custom</span>}
                </span>
                <span className="block text-[13px] text-muted truncate mt-0.5">
                  {e.muscles.slice(0, 2).join(', ')}, {EQUIP_LABEL[e.equipment].toLowerCase()}
                  {e.mode === 'time' ? ', timed' : ''}
                </span>
                {n > 0 && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-bold text-accent-ink">
                    <Check size={14} strokeWidth={3} /> {n} in this workout
                  </span>
                )}
              </button>
              <button onClick={() => add(e)} aria-label={`${n ? 'Add again' : 'Add'} ${e.name}`} className={cx('btn h-11 rounded-full text-[14px] font-bold inline-flex items-center justify-center gap-1 shrink-0', n ? 'px-4 bg-sunk text-ink' : 'w-11 btn-primary')}>
                {n ? 'Again' : <Plus size={22} strokeWidth={2.8} />}
              </button>
            </li>
          );
        })}
        {results.length === 0 && !q && !hidden && <li className="py-8 text-center text-dim text-[14px]">Nothing in this section yet.</li>}
      </ul>
      <ExerciseForm
        open={!!draft}
        onOpenChange={(v) => !v && setDraft(null)}
        initial={draft}
        onSaved={(ex) => (add(ex), setQ(''))}
        onUseExisting={(ex) => (add(ex), setQ(''))}
      />
      {hidden > 0 && (
        <button onClick={() => (play('select'), setAnyGear(true))} className="btn w-full mt-2 mb-1 py-3 rounded-[12px] bg-sunk text-[14px] font-semibold text-muted">
          {hidden} more need equipment you don’t have · <span className="text-accent-ink">Show</span>
        </button>
      )}
    </Sheet>
  );
}
