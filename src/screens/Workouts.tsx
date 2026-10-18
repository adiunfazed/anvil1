import { useState } from 'react';
import { CalendarDays, ChevronRight, Copy, Layers, MoreVertical, Moon, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { finishedWorkouts, workoutSets, workoutVolume } from '../lib/history';
import { DAY_SHORT, templateSummary, uid } from '../lib/programs';
import type { Template } from '../lib/types';
import { fmtDuration, fmtVolume } from '../lib/units';
import { alive, deleteDoc, getState, lookupExercise, putDoc, saveSettings, useStore } from '../store/store';
import { Button, Card, Confirm, cx, Empty, IconButton, Segmented, Sheet, TextInput, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { beginWorkout } from './Train';
import { createWorkout } from './Builder';

const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Big page title used by every tab. */
export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="pt-6 pb-5 flex items-end justify-between gap-3">
      <h1 className="display text-[26px] text-ink">{children}</h1>
      {action}
    </header>
  );
}

export function WorkoutsTab() {
  const seg = useUI((u) => u.workoutsSeg);
  return (
    <div className="px-4">
      <PageTitle
        action={
          seg === 'workouts' ? (
            <Button kind="primary" size="sm" className="mb-1" onClick={() => createWorkout()}>
              <Plus size={17} strokeWidth={2.8} /> New
            </Button>
          ) : undefined
        }
      >
        Workouts
      </PageTitle>
      <Segmented value={seg} onChange={(v) => setUI({ workoutsSeg: v })} options={[{ value: 'workouts', label: 'My workouts' }, { value: 'plan', label: 'My split' }, { value: 'history', label: 'History' }]} />
      <div className="mt-5">
        {seg === 'workouts' && <TemplateList />}
        {seg === 'plan' && <SplitEditor />}
        {seg === 'history' && <HistoryList />}
      </div>
    </div>
  );
}

/** "Mon, Thu" for a workout that's on the split. */
function daysOf(id: string, week: (string | null)[]): string {
  return week.map((x, i) => (x === id ? DAY_SHORT[i] : null)).filter(Boolean).join(', ');
}

function StartCards() {
  return (
    <div className="flex flex-col gap-2.5">
      <ActionCard icon={<Plus size={22} strokeWidth={2.6} />} primary title="Create a workout" text="Name it, add exercises, done." onClick={() => createWorkout()} />
      <ActionCard icon={<CalendarDays size={21} />} title="Plan my whole week" text="Make several workouts at once and put them on days." onClick={() => (play('select'), setUI({ splitWizard: true }))} />
      <ActionCard icon={<Layers size={21} />} title="Use a ready-made split" text="Push Pull Legs, Upper / Lower and more." onClick={() => (play('select'), setUI({ programSheet: true }))} />
    </div>
  );
}

function ActionCard({ icon, title, text, onClick, primary }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className="btn w-full flex items-center gap-3.5 p-4 rounded-[16px] bg-surface border border-rule text-left">
      <span className={cx('w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0', primary ? 'btn-primary' : 'bg-sunk text-ink')}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] font-bold text-ink">{title}</span>
        <span className="block text-[13px] text-muted mt-0.5 leading-snug">{text}</span>
      </span>
      <ChevronRight size={19} className="text-dim shrink-0" />
    </button>
  );
}

function TemplateList() {
  const templates = alive(useStore((s) => s.templates)).sort((a, b) => a.name.localeCompare(b.name));
  const week = useStore((s) => s.settings.schedule.week);
  const [menu, setMenu] = useState<Template | null>(null);
  const [rename, setRename] = useState<Template | null>(null);
  const [del, setDel] = useState<Template | null>(null);
  const [name, setName] = useState('');
  return (
    <>
      {templates.length === 0 ? (
        <>
          <p className="text-[15px] text-muted mb-4 px-1 leading-snug">A workout is a list of exercises you do together, like “Push day”. Make one, or make your whole week at once.</p>
          <StartCards />
        </>
      ) : (
        <div className="flex flex-col gap-3">
          {templates.map((t) => {
            const sum = templateSummary(t, lookupExercise);
            const on = daysOf(t.id, week);
            return (
              <Card key={t.id} className="relative">
                <button className="btn block w-full text-left p-4 pr-14" onClick={() => (play('select'), setUI({ builderId: t.id, builderNew: false, builderDay: null }))} aria-label={`Edit ${t.name}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="display text-[19px] text-ink truncate">{t.name}</span>
                    {on && <span className="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent/12 text-accent-ink">{on}</span>}
                  </div>
                  <div className="text-[14px] text-muted mt-2 line-clamp-2 leading-snug">{t.items.map((i) => lookupExercise(i.exerciseId)?.name ?? i.exerciseId).join(', ') || 'No exercises yet'}</div>
                  <div className="mt-4 h-10 flex items-center text-[14px] text-muted">
                    <b className="text-ink font-bold num">{t.items.length}</b>&nbsp;exercises<span className="text-dim mx-2">/</span>
                    <b className="text-ink font-bold num">{sum.sets}</b>&nbsp;sets<span className="text-dim mx-2">/</span>~<b className="text-ink font-bold num">{sum.minutes}</b>&nbsp;min
                  </div>
                </button>
                <IconButton label={`Options for ${t.name}`} onClick={() => setMenu(t)} className="absolute top-3 right-3">
                  <MoreVertical size={20} />
                </IconButton>
                <button aria-label={`Start ${t.name}`} onClick={() => (play('select'), beginWorkout(t))} className="btn absolute bottom-4 right-4 w-10 h-10 rounded-full btn-primary flex items-center justify-center" disabled={!t.items.length}>
                  <Play size={18} fill="currentColor" />
                </button>
              </Card>
            );
          })}
          <div className="mt-1 grid grid-cols-2 gap-2">
            <Button onClick={() => (play('select'), setUI({ splitWizard: true }))}>
              <CalendarDays size={17} /> Plan my week
            </Button>
            <Button onClick={() => (play('select'), setUI({ programSheet: true }))}>
              <Layers size={17} /> Ready-made
            </Button>
          </div>
        </div>
      )}

      <Sheet open={!!menu} onOpenChange={(v) => !v && setMenu(null)} title={menu?.name}>
        <div className="flex flex-col gap-1">
          <MenuRow icon={<Play size={19} />} label="Start" onClick={() => { const t = menu!; back(); beginWorkout(t); }} />
          <MenuRow icon={<Pencil size={19} />} label="Edit" onClick={() => { const t = menu!; back(); setUI({ builderId: t.id, builderNew: false, builderDay: null }); }} />
          <MenuRow icon={<Pencil size={19} />} label="Rename" onClick={() => { const t = menu!; back(); setName(t.name); setRename(t); }} />
          <MenuRow
            icon={<Copy size={19} />}
            label="Duplicate"
            onClick={() => {
              const t = menu!;
              putDoc('templates', { ...t, id: uid(), name: `${t.name} copy`.slice(0, 60), items: t.items.map((i) => ({ ...i, uid: uid() })) });
              back();
              toast('Duplicated');
            }}
          />
          <MenuRow icon={<Trash2 size={19} />} label="Delete" danger onClick={() => { const t = menu!; back(); setDel(t); }} />
        </div>
      </Sheet>
      <Sheet
        open={!!rename}
        onOpenChange={(v) => !v && setRename(null)}
        title="Rename"
        footer={
          <Button kind="primary" size="lg" className="w-full" disabled={!name.trim()} onClick={() => { putDoc('templates', { ...rename!, name: name.trim() }); back(); }}>
            Save
          </Button>
        }
      >
        <TextInput value={name} onChange={setName} autoFocus label="Workout name" />
      </Sheet>
      <Confirm
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        title={`Delete ${del?.name ?? ''}?`}
        body={del && daysOf(del.id, week) ? `It comes off your split too (${daysOf(del.id, week)} become rest days). Sessions you already logged stay in your history.` : 'Sessions you already logged with it stay in your history.'}
        confirm="Delete"
        danger
        onConfirm={() => {
          play('remove');
          const id = del!.id;
          deleteDoc('templates', id);
          const sch = getState().settings.schedule;
          if (sch.week.includes(id)) {
            const w = sch.week.map((x) => (x === id ? null : x));
            saveSettings({ schedule: { ...sch, week: w }, weeklyTarget: Math.max(1, w.filter(Boolean).length) });
          }
          toast('Deleted');
        }}
      />
    </>
  );
}

export function MenuRow({ icon, label, onClick, danger, detail }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean; detail?: string }) {
  return (
    <button onClick={() => (play('select'), onClick())} className={cx('btn w-full flex items-center gap-3.5 min-h-[50px] py-2 px-1 text-left rounded-[12px] active:bg-sunk', danger ? 'text-danger' : 'text-ink')}>
      <span className={cx('w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0', danger ? 'bg-danger/12 text-danger' : 'bg-sunk text-ink')}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold">{label}</span>
        {detail && <span className="block text-[13px] text-dim mt-0.5">{detail}</span>}
      </span>
    </button>
  );
}

function SplitEditor() {
  const sch = useStore((s) => s.settings.schedule);
  const templates = alive(useStore((s) => s.templates));
  const [pickDay, setPickDay] = useState<number | null>(null);
  const [clear, setClear] = useState(false);
  const byId = (id: string | null) => (id ? templates.find((t) => t.id === id) ?? null : null);
  const week = Array.from({ length: 7 }, (_, i) => byId(sch.week[i]));
  const trainDays = week.filter(Boolean).length;
  const setDay = (i: number, id: string | null) => {
    const w = [...sch.week];
    w[i] = id;
    saveSettings({ schedule: { ...sch, kind: 'weekly', week: w }, weeklyTarget: Math.max(1, w.filter(Boolean).length) });
  };

  if (!trainDays)
    return (
      <>
        <p className="text-[15px] text-muted mb-4 px-1 leading-snug">Your split is your week: which workout you do on which day. Rest days never break your streak.</p>
        <div className="flex flex-col gap-2.5">
          <ActionCard icon={<CalendarDays size={21} />} primary title="Build my split" text="Pick your days, name them, add exercises. One go." onClick={() => (play('select'), setUI({ splitWizard: true }))} />
          <ActionCard icon={<Layers size={21} />} title="Use a ready-made split" text="Push Pull Legs, Upper / Lower and more." onClick={() => (play('select'), setUI({ programSheet: true }))} />
        </div>
        {templates.length > 0 && (
          <>
            <div className="text-[13px] font-semibold text-muted mt-6 mb-2.5 px-1">Or put your workouts on days</div>
            <DayList week={week} onPick={setPickDay} />
          </>
        )}
        <DaySheet day={pickDay} onClose={() => setPickDay(null)} current={pickDay !== null ? sch.week[pickDay] : null} templates={templates} onSet={setDay} />
      </>
    );

  return (
    <>
      <div className="flex items-end justify-between px-1 mb-2.5">
        <div>
          <div className="display text-[18px] text-ink">{sch.programName ?? 'My split'}</div>
          <div className="text-[13px] text-muted mt-0.5">
            {trainDays} training {trainDays === 1 ? 'day' : 'days'}, {7 - trainDays} rest
          </div>
        </div>
      </div>
      <DayList week={week} onPick={setPickDay} />
      <p className="text-[13px] text-dim mt-3 px-1">Tap a day to change it. Rest days never break your streak.</p>
      <div className="mt-5 flex flex-col gap-2">
        <Button size="lg" onClick={() => setUI({ splitWizard: true })}>
          <CalendarDays size={18} /> Build a new split
        </Button>
        <Button size="lg" onClick={() => setUI({ programSheet: true })}>
          <Layers size={18} /> Use a ready-made split
        </Button>
        <Button kind="ghost" onClick={() => setClear(true)}>
          Clear my split
        </Button>
      </div>
      <DaySheet day={pickDay} onClose={() => setPickDay(null)} current={pickDay !== null ? sch.week[pickDay] : null} templates={templates} onSet={setDay} />
      <Confirm
        open={clear}
        onOpenChange={setClear}
        title="Clear your split?"
        body="Every day becomes unplanned. Your workouts and history stay."
        confirm="Clear"
        danger
        onConfirm={() => saveSettings({ schedule: { kind: 'none', week: [null, null, null, null, null, null, null], cycle: [], programName: null } })}
      />
    </>
  );
}

function DayList({ week, onPick }: { week: (Template | null)[]; onPick: (i: number) => void }) {
  const todayIdx = (new Date().getDay() + 6) % 7;
  return (
    <Card className="p-1.5">
      {week.map((t, i) => (
        <button key={i} className="btn w-full flex items-center gap-3 px-3 min-h-[56px] rounded-[12px] text-left active:bg-sunk" onClick={() => (play('select'), onPick(i))} aria-label={`${DAY_LONG[i]}: ${t ? t.name : 'rest'}`}>
          <span className={cx('w-11 display text-[15px]', i === todayIdx ? 'text-accent-ink' : 'text-muted')}>{DAY_SHORT[i]}</span>
          {t ? (
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-ink truncate">{t.name}</span>
              <span className="block text-[12px] text-dim truncate">{t.items.length} exercises</span>
            </span>
          ) : (
            <span className="flex-1 inline-flex items-center gap-1.5 text-[15px] text-dim">
              <Moon size={14} /> Rest
            </span>
          )}
          <ChevronRight size={18} className="text-dim" />
        </button>
      ))}
    </Card>
  );
}

function DaySheet({ day, onClose, current, templates, onSet }: { day: number | null; onClose: () => void; current: string | null; templates: Template[]; onSet: (i: number, id: string | null) => void }) {
  const cur = templates.find((t) => t.id === current) ?? null;
  return (
    <Sheet open={day !== null} onOpenChange={(v) => !v && onClose()} title={day !== null ? DAY_LONG[day] : ''}>
      <div className="flex flex-col gap-1">
        <MenuRow icon={<Plus size={19} />} label="New workout for this day" detail="Name it and add exercises" onClick={() => { const d = day!; back(); setTimeout(() => createWorkout(d), 0); }} />
        {cur && <MenuRow icon={<Pencil size={18} />} label={`Edit ${cur.name}`} onClick={() => { const id = cur.id; back(); setTimeout(() => setUI({ builderId: id, builderNew: false, builderDay: null }), 0); }} />}
        <div className="h-px bg-rule my-2" />
        <DayOption on={!current} label="Rest day" icon={<Moon size={16} />} onClick={() => (onSet(day!, null), back())} />
        {templates.map((t) => (
          <DayOption key={t.id} on={current === t.id} label={t.name} detail={`${t.items.length} exercises`} onClick={() => (onSet(day!, t.id), back())} />
        ))}
      </div>
    </Sheet>
  );
}

function DayOption({ on, label, detail, icon, onClick }: { on: boolean; label: string; detail?: string; icon?: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={() => (play('select'), onClick())} aria-pressed={on} className={cx('btn w-full flex items-center gap-3 min-h-[50px] px-3 rounded-[12px] text-left', on ? 'bg-accent/12' : 'active:bg-sunk')}>
      <span className={cx('w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0', on ? 'border-accent bg-accent' : 'border-rule-strong')}>{on && <span className="w-2 h-2 rounded-full bg-on-accent" />}</span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold text-ink truncate">
          {icon}
          {label}
        </span>
        {detail && <span className="block text-[12px] text-dim">{detail}</span>}
      </span>
    </button>
  );
}

function HistoryList() {
  const ws = finishedWorkouts(useStore((s) => s.workouts));
  const unit = useStore((s) => s.settings.unit);
  if (!ws.length) return <Empty title="No sessions yet">Every session you finish shows up here.</Empty>;
  const groups: { month: string; items: typeof ws }[] = [];
  for (const w of ws) {
    const month = new Date(w.startedAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    if (groups[groups.length - 1]?.month !== month) groups.push({ month, items: [] });
    groups[groups.length - 1].items.push(w);
  }
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.month}>
          <div className="text-[14px] font-semibold text-muted mb-2.5 px-1">{g.month}</div>
          <div className="flex flex-col gap-2">
            {g.items.map((w) => {
              const n = workoutSets(w);
              const d = new Date(w.startedAt);
              return (
                <Card key={w.id} className="p-4 flex items-center gap-4" onClick={() => setUI({ summaryId: w.id })}>
                  <span className="w-10 h-10 rounded-[14px] bg-sunk flex flex-col items-center justify-center shrink-0">
                    <span className="display text-[15px] text-ink num">{d.getDate()}</span>
                    <span className="text-[10px] font-semibold text-muted -mt-0.5">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold text-ink truncate">{w.name}</span>
                    <span className="block text-[14px] text-muted num">{fmtDuration((w.endedAt ?? w.startedAt) - w.startedAt)}</span>
                  </span>
                  <span className="text-right num shrink-0">
                    <span className="block display text-[15px] text-ink">
                      {n} <span className="text-[13px] text-muted">{n === 1 ? 'set' : 'sets'}</span>
                    </span>
                    <span className="block text-[12px] text-dim mt-0.5">
                      {fmtVolume(workoutVolume(w), unit)} {unit}
                    </span>
                  </span>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
