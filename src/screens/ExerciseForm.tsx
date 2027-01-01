import { useEffect, useState } from 'react';
import { Dumbbell, PersonStanding, Repeat, Sparkles, Timer } from 'lucide-react';
import { askCoach } from '../store/coachApi';
import { CATALOGUE, exercisePool, findByName, SECTIONS, slug } from '../lib/catalogue';
import type { Equipment, Exercise, Mode, Section } from '../lib/types';
import { getState, putExercise, setActive, useStore } from '../store/store';
import { Button, cx, Sheet, toast } from '../ui/kit';
import { play } from '../ui/sound';

/* Small line icons drawn in the same style as the lucide set (24 px box, 2 px round strokes). */
const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);
const BarbellIcon = () => (
  <Svg>
    <path d="M2 12h20M5 8v8M8 6v12M16 6v12M19 8v8" />
  </Svg>
);
const KettlebellIcon = () => (
  <Svg>
    <path d="M9 9a3 3 0 1 1 6 0" />
    <path d="M7.5 9.5h9l1.5 3.5a6 6 0 0 1-12 0z" />
  </Svg>
);
const MachineIcon = () => (
  <Svg>
    <rect x="4" y="3" width="6" height="18" rx="1.5" />
    <path d="M10 7h7M17 4v6M10 15h5" />
  </Svg>
);
const CableIcon = () => (
  <Svg>
    <path d="M5 3v18M5 5l9 5M14 10v6" />
    <circle cx="14" cy="18" r="2" />
  </Svg>
);

const EQUIP: { value: Equipment; label: string; icon: React.ReactNode }[] = [
  { value: 'bodyweight', label: 'Bodyweight', icon: <PersonStanding size={22} strokeWidth={2} /> },
  { value: 'dumbbell', label: 'Dumbbell', icon: <Dumbbell size={22} strokeWidth={2} /> },
  { value: 'barbell', label: 'Barbell', icon: <BarbellIcon /> },
  { value: 'machine', label: 'Machine', icon: <MachineIcon /> },
  { value: 'cable', label: 'Cable', icon: <CableIcon /> },
  { value: 'kettlebell', label: 'Kettlebell', icon: <KettlebellIcon /> },
];

/** A sensible starting point from the name: "Push-ups" is bodyweight reps, "Plank" is a timed hold. */
export function guessFromName(name: string): { mode: Mode; equipment: Equipment; section: Section | null } {
  const n = name.toLowerCase();
  const mode: Mode = /\b(plank|hold|hang|wall ?sit|l-?sit|hollow|isometric|static|dead ?hang|stretch)\b/.test(n) ? 'time' : 'reps';
  let equipment: Equipment = 'bodyweight';
  if (/\b(dumbbell|db)\b/.test(n)) equipment = 'dumbbell';
  else if (/\b(kettlebell|kb)\b/.test(n)) equipment = 'kettlebell';
  else if (/\bcable\b/.test(n)) equipment = 'cable';
  else if (/\b(machine|smith|leg press|pulldown|pec deck)\b/.test(n)) equipment = 'machine';
  else if (/\b(barbell|bb|bench press|deadlift|back squat|front squat|ez bar)\b/.test(n)) equipment = 'barbell';
  const SEC: [RegExp, Section][] = [
    [/push|bench|chest|fly|dip/, 'Chest'],
    [/pull-?up|chin|lat|pulldown/, 'Lats'],
    [/row|back|deadlift/, 'Back'],
    [/shoulder|lateral|overhead|press|delt|pike/, 'Shoulders'],
    [/curl|bicep/, 'Biceps'],
    [/tricep|skull|pushdown/, 'Triceps'],
    [/squat|lunge|leg|wall ?sit|step-?up/, 'Legs'],
    [/glute|hip thrust|bridge/, 'Glutes'],
    [/calf|calves/, 'Calves'],
    [/plank|crunch|core|abs|sit-?up|hollow|twist|leg raise/, 'Core'],
    [/run|jog|cycle|row(ing)? machine|skip|jumping|burpee/, 'Cardio'],
  ];
  const section = SEC.find(([r]) => r.test(n))?.[1] ?? null;
  return { mode, equipment, section };
}


const GEAR_WORDS = /^(barbell|bb|dumbbell|dumbbells|db|cable|machine|smith|kettlebell|kb|weighted|band|banded|assisted|seated|standing|incline|decline|single|one|arm|leg|alternating|close|wide|grip|narrow|reverse|bodyweight)$/;
const norm = (w: string) => w.replace(/(ups|es|s)$/, (m) => (m === 'ups' ? 'up' : '')).replace(/[^a-z]/g, '');
const words = (n: string) => n.toLowerCase().replace(/-/g, ' ').split(/[^a-z]+/).filter(Boolean).map(norm).filter((w) => w.length >= 3);

/**
 * Works out what a new exercise trains from its name alone: the closest exercise in the library
 * (shared movement words count most, gear words least) gives the muscles and the section; gear
 * named in the name wins over the match's gear; nothing named and nothing matched = bodyweight.
 */
export function analyseExercise(name: string): { equipment: Equipment; section: Section; muscles: string[]; match: string | null; timeHint: boolean } {
  const g = guessFromName(name);
  const mine = words(name);
  const core = mine.filter((w) => !GEAR_WORDS.test(w));
  let best: Exercise | null = null;
  let bestScore = 0;
  for (const e of CATALOGUE) {
    const theirs = new Set([...words(e.name), ...e.aliases.flatMap(words)]);
    let sc = 0;
    for (const w of core) if (theirs.has(w)) sc += 3;
    for (const w of mine) if (GEAR_WORDS.test(w) && theirs.has(w)) sc += 0.5;
    if (sc > 0) sc -= words(e.name).length * 0.15; // prefer the plain movement ("Push-Up" over "Archer Push-Up")
    if (sc > bestScore) (bestScore = sc), (best = e);
  }
  const namedGear = /\b(dumbbell|db|kettlebell|kb|cable|machine|smith|barbell|bb)\b/i.test(name);
  const equipment: Equipment = namedGear ? g.equipment : best ? best.equipment : g.equipment;
  const section: Section = best?.section ?? g.section ?? 'Full body';
  const muscles = best?.muscles?.length ? best.muscles : [section];
  return { equipment, section, muscles, match: best?.name ?? null, timeHint: g.mode === 'time' || best?.mode === 'time' };
}

const GEARS: Equipment[] = ['bodyweight', 'dumbbell', 'barbell', 'machine', 'cable', 'kettlebell'];
const AREAS = SECTIONS.filter((x) => x !== 'All') as readonly string[];

/** Spotr's answer about an unknown exercise, trusted only if every field is one the app knows. */
export function parseExerciseInfo(reply: string): { muscles: string[]; section: Section; equipment: Equipment; timed: boolean } | null {
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    if (!AREAS.includes(j.section) || !GEARS.includes(j.equipment)) return null;
    const muscles = (Array.isArray(j.muscles) ? j.muscles : [])
      .filter((x: unknown) => typeof x === 'string' && /^[A-Za-z][A-Za-z ]{1,23}$/.test(x.trim()))
      .slice(0, 3)
      .map((x: string) => x.trim().replace(/^./, (c) => c.toUpperCase()));
    return { muscles: muscles.length ? muscles : [j.section], section: j.section, equipment: j.equipment, timed: j.timed === true };
  } catch {
    return null;
  }
}

async function askSpotr(name: string) {
  const r = await askCoach(
    'Task: identify a gym exercise for the ANVIL app. Answer with one JSON object only, no other words.',
    [{ role: 'user', text: `Exercise name: "${name.slice(0, 60)}". JSON keys: "muscles" (1 to 3 main muscles, plain English, most worked first), "section" (one of ${AREAS.join(', ')}), "equipment" (one of ${GEARS.join(', ')}), "timed" (true if it is normally held for time).` }],
  );
  return r.ok ? parseExerciseInfo(r.reply) : null;
}

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** a new exercise: its typed name and section; editing: the exercise itself */
  initial: { name: string; section?: Section } | Exercise | null;
  onSaved?: (ex: Exercise) => void;
  /** the name matches an exercise that already exists: add that one instead */
  onUseExisting?: (ex: Exercise) => void;
};

export function ExerciseForm({ open, onOpenChange, initial, onSaved, onUseExisting }: Props) {
  const editing = !!initial && 'id' in initial;
  const [name, setName] = useState('');
  const [mode, setMode] = useState<Mode>('reps');
  const [equipment, setEquipment] = useState<Equipment>('bodyweight');
  const [section, setSection] = useState<Section>('Full body');
  const [muscles, setMuscles] = useState<string[]>([]);
  const [gearOpen, setGearOpen] = useState(false);
  const [gearPicked, setGearPicked] = useState(false);
  const [matched, setMatched] = useState(true);
  const [asking, setAsking] = useState<'idle' | 'busy' | 'done'>('idle');

  useEffect(() => {
    if (!open || !initial) return;
    setGearOpen(false);
    if ('id' in initial) {
      setName(initial.name);
      setMode(initial.mode);
      setEquipment(initial.equipment);
      setSection(initial.section);
      setMuscles(initial.muscles);
      setGearPicked(true);
    } else {
      const a = analyseExercise(initial.name);
      setMatched(!!a.match);
      setAsking('idle');
      setName(initial.name.trim());
      setMode(a.timeHint ? 'time' : 'reps');
      setEquipment(a.equipment);
      setSection(a.section);
      setMuscles(a.muscles);
      setGearPicked(false);
    }
  }, [open, initial]);

  // renaming re-reads the name (gear you chose yourself stays)
  useEffect(() => {
    if (!open || !name.trim()) return;
    const a = analyseExercise(name);
    setSection(a.section);
    setMuscles(a.muscles);
    setMatched(!!a.match);
    setAsking('idle');
    if (!gearPicked) setEquipment(a.equipment);
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps

  // nothing in the library looks like it: ask Spotr once the name settles (online, signed in)
  useEffect(() => {
    if (!open || editing || matched || name.trim().length < 3 || !navigator.onLine) return;
    let live = true;
    const t = setTimeout(async () => {
      setAsking('busy');
      const info = await askSpotr(name.trim()).catch(() => null);
      if (!live) return;
      if (info) {
        setSection(info.section);
        setMuscles(info.muscles);
        if (!gearPicked) setEquipment(info.equipment);
        if (info.timed) setMode('time');
        setAsking('done');
      } else setAsking('idle');
    }, 700);
    return () => ((live = false), clearTimeout(t));
  }, [name, matched, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  const custom = useStore((st) => st.exercises);
  const dupe = clean ? findByName(exercisePool(custom), clean) : null;
  const taken = !!dupe && (!editing || dupe.id !== (initial as Exercise).id) ? dupe : null;

  const save = () => {
    if (!clean || taken) return;
    const base = editing ? (initial as Exercise) : null;
    const ex: Exercise = {
      id: base?.id ?? slug(clean),
      name: clean,
      section,
      muscles: muscles.length ? muscles : [section],
      equipment,
      rest: base?.rest ?? (mode === 'time' ? 60 : 90),
      mode,
      aliases: base?.aliases ?? [],
      custom: true,
    };
    putExercise(ex);
    // the live workout follows the change for sets not done yet
    const w = getState().active;
    if (w && w.items.some((i) => i.exerciseId === ex.id)) {
      setActive({
        ...w,
        items: w.items.map((i) => {
          if (i.exerciseId !== ex.id) return i;
          const started = i.sets.some((s) => s.done);
          return {
            ...i,
            name: ex.name,
            section: ex.section,
            mode: started ? i.mode : ex.mode,
            sets: i.sets.map((s) => (s.done ? s : { ...s, weight: ex.equipment === 'bodyweight' && s.weight === null ? 0 : s.weight, reps: started || i.mode === ex.mode ? s.reps : ex.mode === 'time' ? 30 : 10 })),
          };
        }),
      });
    }
    play('add');
    toast(editing ? 'Exercise updated' : `${ex.name} created`);
    onSaved?.(ex);
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit exercise' : 'New exercise'}
      footer={
        <Button kind="primary" size="lg" className="w-full" disabled={!clean || !!taken} onClick={save}>
          {editing ? 'Save changes' : 'Create exercise'}
        </Button>
      }
    >
      <label className="block">
        <span className="block text-[13px] font-semibold text-muted mb-1.5">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Diamond push-ups"
          maxLength={60}
          autoCapitalize="words" enterKeyHint="done" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
          className="w-full h-12 px-4 rounded-[14px] bg-sunk border-2 border-transparent text-[16px] font-semibold text-ink placeholder:text-dim outline-none focus:border-accent"
        />
        {taken && (
          <span className="flex items-center gap-2 mt-2 text-[13px] text-muted">
            <span className="flex-1">
              <span className="font-semibold text-ink">{taken.name}</span> is already in your exercises.
            </span>
            {!editing && onUseExisting && (
              <button onClick={() => (play('select'), onUseExisting(taken), onOpenChange(false))} className="btn h-8 px-3 rounded-full bg-sunk text-[12.5px] font-semibold text-ink shrink-0">
                Use it
              </button>
            )}
          </span>
        )}
      </label>

      <div className="mt-5">
        <span className="block text-[13px] font-semibold text-muted mb-2">Count by</span>
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Count by">
          {(
            [
              { v: 'reps', label: 'Reps', hint: 'e.g. 3 × 12', icon: <Repeat size={22} strokeWidth={2.2} /> },
              { v: 'time', label: 'Time', hint: 'e.g. hold 30 s', icon: <Timer size={22} strokeWidth={2.2} /> },
            ] as const
          ).map((o) => (
            <button
              key={o.v}
              role="radio"
              aria-checked={mode === o.v}
              onClick={() => (play('select'), setMode(o.v))}
              className={cx('btn pick-tile h-[76px] rounded-[16px] px-4 flex items-center gap-3 text-left', mode === o.v && 'is-on')}
            >
              <span className={cx('w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0', mode === o.v ? 'bg-accent text-on-accent' : 'bg-surface text-muted')}>{o.icon}</span>
              <span className="min-w-0">
                <span className="block text-[16px] font-bold text-ink">{o.label}</span>
                <span className="block text-[12.5px] text-muted">{o.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-[16px] bg-sunk p-3.5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-[12px] bg-surface flex items-center justify-center text-accent-ink shrink-0">{EQUIP.find((o) => o.value === equipment)?.icon}</span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-1 text-[12px] font-semibold text-dim">
              {asking === 'done' && <Sparkles size={11} className="text-heat" />}
              {asking === 'busy' ? 'Spotr is checking…' : asking === 'done' ? 'Detected by Spotr' : 'Detected'}
            </span>
            <span className={cx('block text-[14.5px] font-semibold text-ink truncate transition-opacity', asking === 'busy' && 'opacity-40')}>
              {muscles.slice(0, 3).join(', ') || section} · {EQUIP.find((o) => o.value === equipment)?.label}
            </span>
          </span>
          <button onClick={() => (play('select'), setGearOpen((v) => !v))} className="btn h-8 px-3 rounded-full bg-surface text-[12.5px] font-semibold text-ink shrink-0" aria-expanded={gearOpen}>
            {gearOpen ? 'Done' : 'Change'}
          </button>
        </div>
        {gearOpen && (
          <div className="mt-3 grid grid-cols-3 gap-2 fade-in" role="radiogroup" aria-label="Equipment">
            {EQUIP.map((o) => (
              <button
                key={o.value}
                role="radio"
                aria-checked={equipment === o.value}
                onClick={() => (play('select'), setEquipment(o.value), setGearPicked(true))}
                className={cx('btn pick-tile h-[70px] rounded-[14px] flex flex-col items-center justify-center gap-1', equipment === o.value && 'is-on')}
              >
                <span className={equipment === o.value ? 'text-accent-ink' : 'text-muted'}>{o.icon}</span>
                <span className="text-[12.5px] font-semibold text-ink">{o.label}</span>
              </button>
            ))}
          </div>
        )}
        {equipment === 'bodyweight' && <p className="mt-2.5 text-[12.5px] text-muted">Sets show as BW. Add weight to any set if you wear a vest or hold a plate.</p>}
      </div>
    </Sheet>
  );
}
