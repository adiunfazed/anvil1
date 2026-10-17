import { useState } from 'react';
import { ChevronRight, Copy, MoreVertical, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { finishedWorkouts, workoutSets, workoutVolume } from '../lib/history';
import { DAY_SHORT, templateSummary, uid } from '../lib/programs';
import type { Schedule, Template } from '../lib/types';
import { fmtDuration, fmtVolume } from '../lib/units';
import { alive, deleteDoc, lookupExercise, putDoc, saveSettings, useStore } from '../store/store';
import { Button, Card, Confirm, cx, Empty, IconButton, Segmented, Sheet, TextInput, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { beginWorkout } from './Train';

export function newTemplate(): string {
  const t: Template = { id: uid(), name: 'New workout', items: [], updatedAt: Date.now() };
  putDoc('templates', t);
  return t.id;
}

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
            <button aria-label="New workout" onClick={() => (play('select'), setUI({ builderId: newTemplate() }))} className="btn w-10 h-10 rounded-full btn-primary flex items-center justify-center mb-1">
              <Plus size={24} strokeWidth={2.8} />
            </button>
          ) : undefined
        }
      >
        Workouts
      </PageTitle>
      <Segmented value={seg} onChange={(v) => setUI({ workoutsSeg: v })} options={[{ value: 'workouts', label: 'Saved' }, { value: 'plan', label: 'Week plan' }, { value: 'history', label: 'History' }]} />
      <div className="mt-5">
        {seg === 'workouts' && <TemplateList />}
        {seg === 'plan' && <PlanEditor />}
        {seg === 'history' && <HistoryList />}
      </div>
    </div>
  );
}

function TemplateList() {
  const templates = alive(useStore((s) => s.templates)).sort((a, b) => a.name.localeCompare(b.name));
  const [menu, setMenu] = useState<Template | null>(null);
  const [rename, setRename] = useState<Template | null>(null);
  const [del, setDel] = useState<Template | null>(null);
  const [name, setName] = useState('');
  return (
    <>
      {templates.length === 0 ? (
        <Empty
          title="No workouts yet"
          action={
            <div className="flex flex-col gap-2.5 w-full max-w-[280px]">
              <Button kind="primary" size="lg" onClick={() => setUI({ programSheet: true })}>
                Choose a program
              </Button>
              <Button size="lg" onClick={() => setUI({ builderId: newTemplate() })}>
                Build my own
              </Button>
            </div>
          }
        >
          Start from a proven program, or build a workout yourself.
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {templates.map((t) => {
            const sum = templateSummary(t, lookupExercise);
            return (
              <Card key={t.id} className="relative">
                <button className="btn block w-full text-left p-4 pr-14" onClick={() => (play('select'), setUI({ builderId: t.id }))} aria-label={`Edit ${t.name}`}>
                  <div className="display text-[19px] text-ink truncate">{t.name}</div>
                  <div className="text-[14px] text-muted mt-2 line-clamp-2 leading-snug">{t.items.map((i) => lookupExercise(i.exerciseId)?.name ?? i.exerciseId).join(', ') || 'No exercises yet'}</div>
                  <div className="mt-4 h-12 flex items-center text-[14px] text-muted">
                    <b className="text-ink font-bold num">{sum.sets}</b>&nbsp;sets<span className="text-dim mx-2">/</span>
                    <b className="text-ink font-bold num">{sum.minutes}</b>&nbsp;min
                  </div>
                </button>
                <IconButton label={`Options for ${t.name}`} onClick={() => setMenu(t)} className="absolute top-3 right-3">
                  <MoreVertical size={20} />
                </IconButton>
                <button aria-label={`Start ${t.name}`} onClick={() => (play('select'), beginWorkout(t))} className="btn absolute bottom-5 right-5 w-10 h-10 rounded-full btn-primary flex items-center justify-center">
                  <Play size={19} fill="currentColor" />
                </button>
              </Card>
            );
          })}
          <Button size="lg" className="mt-1" onClick={() => setUI({ programSheet: true })}>
            Browse programs
          </Button>
        </div>
      )}

      <Sheet open={!!menu} onOpenChange={(v) => !v && setMenu(null)} title={menu?.name}>
        <div className="flex flex-col gap-1">
          <MenuRow icon={<Play size={19} />} label="Start" onClick={() => { const t = menu!; back(); beginWorkout(t); }} />
          <MenuRow icon={<Pencil size={19} />} label="Edit exercises" onClick={() => { const t = menu!; back(); setUI({ builderId: t.id }); }} />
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
        body="Sessions you already logged with it stay in your history."
        confirm="Delete"
        danger
        onConfirm={() => {
          play('remove');
          deleteDoc('templates', del!.id);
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

function PlanEditor() {
  const settings = useStore((s) => s.settings);
  const templates = alive(useStore((s) => s.templates));
  const sch = settings.schedule;
  const [pickDay, setPickDay] = useState<number | null>(null);
  const [pickCycle, setPickCycle] = useState(false);
  const set = (p: Partial<Schedule>) => saveSettings({ schedule: { ...sch, ...p, programName: p.programName !== undefined ? p.programName : sch.programName } });
  const name = (id: string | null) => (id ? templates.find((t) => t.id === id)?.name ?? null : null);
  const kind = sch.kind === 'none' ? 'weekly' : sch.kind;
  const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  return (
    <>
      <Card className="p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-muted">Your plan</div>
          <div className="display text-[19px] text-ink mt-1 truncate">{sch.kind === 'none' ? 'None yet' : sch.programName ?? 'Custom'}</div>
        </div>
        <Button size="sm" onClick={() => setUI({ programSheet: true })}>
          Change
        </Button>
      </Card>

      <Segmented
        className="mt-4"
        value={kind}
        onChange={(k) => set({ kind: k, programName: sch.programName })}
        options={[{ value: 'weekly', label: 'Same days each week' }, { value: 'cycle', label: 'Rotate in order' }]}
      />

      {kind === 'weekly' ? (
        <Card className="mt-3 p-2">
          {DAY_SHORT.map((d, i) => {
            const n = sch.kind === 'weekly' ? name(sch.week[i]) : null;
            return (
              <button key={d} className="btn w-full flex items-center gap-3 px-3 min-h-[50px] rounded-[14px] text-left active:bg-sunk" onClick={() => (play('select'), setPickDay(i))}>
                <span className="w-12 display text-[15px] text-muted">{d}</span>
                <span className={cx('flex-1 text-[15px]', n ? 'text-ink font-semibold' : 'text-dim')}>{n || 'Rest'}</span>
                <ChevronRight size={18} className="text-dim" />
              </button>
            );
          })}
        </Card>
      ) : (
        <>
          <Card className="mt-3 p-2">
            {sch.cycle.length === 0 && <div className="px-3 py-5 text-[15px] text-dim">Add workouts in the order you want to run them.</div>}
            {sch.cycle.map((id, i) => (
              <div key={id + i} className="flex items-center gap-3 px-3 min-h-[50px]">
                <span className="w-9 h-9 rounded-[11px] bg-sunk display text-[15px] text-ink flex items-center justify-center num">{String.fromCharCode(65 + i)}</span>
                <span className="flex-1 text-[15px] font-semibold text-ink">{name(id) ?? 'Deleted workout'}</span>
                <IconButton label="Remove from rotation" onClick={() => set({ kind: 'cycle', cycle: sch.cycle.filter((_, j) => j !== i) })}>
                  <Trash2 size={18} />
                </IconButton>
              </div>
            ))}
          </Card>
          <Button size="lg" className="w-full mt-3" onClick={() => setPickCycle(true)} disabled={!templates.length}>
            <Plus size={20} strokeWidth={2.5} /> Add workout
          </Button>
        </>
      )}
      {templates.length === 0 && <p className="text-[14px] text-muted mt-4 px-1">Create a workout first, then put it on a day.</p>}

      <Sheet open={pickDay !== null} onOpenChange={(v) => !v && setPickDay(null)} title={pickDay !== null ? DAY_LONG[pickDay] : ''}>
        <div className="flex flex-col gap-1">
          <MenuRow
            icon={<span className="display text-[13px]">—</span>}
            label="Rest day"
            onClick={() => {
              const week = [...(sch.kind === 'weekly' ? sch.week : [null, null, null, null, null, null, null])];
              week[pickDay!] = null;
              set({ kind: 'weekly', week });
              back();
            }}
          />
          {templates.map((t) => (
            <MenuRow
              key={t.id}
              icon={<Play size={18} />}
              label={t.name}
              onClick={() => {
                const week = [...(sch.kind === 'weekly' ? sch.week : [null, null, null, null, null, null, null])];
                week[pickDay!] = t.id;
                set({ kind: 'weekly', week });
                back();
              }}
            />
          ))}
        </div>
      </Sheet>
      <Sheet open={pickCycle} onOpenChange={setPickCycle} title="Add to rotation">
        <div className="flex flex-col gap-1">
          {templates.map((t) => (
            <MenuRow
              key={t.id}
              icon={<Plus size={19} />}
              label={t.name}
              onClick={() => {
                set({ kind: 'cycle', cycle: [...sch.cycle, t.id] });
                back();
              }}
            />
          ))}
        </div>
      </Sheet>
    </>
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
