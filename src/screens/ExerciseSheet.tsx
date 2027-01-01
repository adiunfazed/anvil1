import { openPaywall, PremiumLock } from '../ui/Premium';
import { FREE_HISTORY_DAYS, usePlan } from '../store/account';
import { useMemo, useState } from 'react';
import { guideUrl, hasGuide } from '../lib/guides';
import { Pencil, Trophy } from 'lucide-react';
import { ExerciseForm } from './ExerciseForm';
import { bestSet, exerciseSessions, itemVolume } from '../lib/history';
import { buildRecords, epley, type Dim } from '../lib/records';
import { fmtVolume, fmtWeight } from '../lib/units';
import { lookupExercise, useStore } from '../store/store';
import { Card, H2, Label, Lift, Segmented, Sheet } from '../ui/kit';
import { play } from '../ui/sound';
import { LineChart, type Pt } from '../ui/Chart';
import { setUI, useUI } from '../ui/uiState';
import { Figure } from '../ui/Figure';
import { POSES } from '../lib/poses';

const EQUIP: Record<string, string> = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Bodyweight', kettlebell: 'Kettlebell' };
const DIM_LABEL: Record<Dim, string> = { loaded: 'Heaviest (est. 1RM)', bw: 'Most reps, bodyweight', hold: 'Longest hold', loadedHold: 'Heaviest hold' };

export function ExerciseSheet() {
  const id = useUI((u) => u.exerciseId);
  const [editing, setEditing] = useState(false);
  const ex = id ? lookupExercise(id) : undefined;
  const workouts = useStore((s) => s.workouts);
  const unit = useStore((s) => s.settings.unit);
  const resets = useStore((s) => s.settings.prResets);
  const book = useMemo(() => buildRecords(workouts, resets), [workouts, resets]);
  const [pickedMetric, setMetric] = useState<'e1rm' | 'best' | 'volume'>('e1rm');
  const premium = usePlan().premium;
  // Free: best sets over the last FREE_HISTORY_DAYS. Premium: all-time, with 1RM and volume trends.
  const metric = premium ? pickedMetric : 'best';
  const allSessions = useMemo(() => (id ? exerciseSessions(workouts, id) : []), [workouts, id]);
  const sessions = useMemo(() => (premium ? allSessions : allSessions.filter((x) => x.workout.startedAt >= Date.now() - FREE_HISTORY_DAYS * 86400000)), [allSessions, premium]);
  const older = allSessions.length - sessions.length;
  const name = ex?.name ?? sessions[0]?.item.name ?? id ?? '';
  const isTime = (ex?.mode ?? sessions[0]?.item.mode) === 'time';
  const loaded = sessions.some((s) => s.item.sets.some((x) => (x.weight ?? 0) > 0));
  const best = id ? book.best.get(id) : undefined;
  const prHist = book.history.filter((e) => e.entry.exerciseId === id).reverse();
  const prAt = new Set(prHist.filter((e) => e.prev).map((e) => e.entry.workoutId));

  const pts: Pt[] = sessions.map(({ workout, item }) => {
    const b = bestSet(item)!;
    const gold = prAt.has(workout.id);
    if (metric === 'volume') {
      const v = itemVolume(item);
      return { x: workout.startedAt, y: Math.round(v * (unit === 'kg' ? 1 : 2.2046226218)), label: `${fmtVolume(v, unit)} ${unit} moved`, gold };
    }
    if (!loaded || isTime) return { x: workout.startedAt, y: b.reps ?? 0, label: `${b.reps}${isTime ? ' s' : ' reps'}`, gold };
    if (metric === 'best') return { x: workout.startedAt, y: Number(fmtWeight(b.weight ?? 0, unit)), label: `${fmtWeight(b.weight ?? 0, unit)} ${unit} × ${b.reps}`, gold };
    const e = b.weight ? epley(b.weight, b.reps!) : 0;
    return { x: workout.startedAt, y: Number(fmtWeight(e, unit)), label: `Est. 1RM ${fmtWeight(e, unit)} ${unit}`, gold };
  });

  return (
    <Sheet open={!!id} onOpenChange={(v) => !v && setUI({ exerciseId: null })} title={name} tall>
      {ex && (
        <div className="flex items-start gap-3 -mt-1">
          <div className="flex-1 text-[15px] text-muted">
            {ex.muscles.join(', ')}. {EQUIP[ex.equipment]}
            {isTime ? ', timed' : ''}
          </div>
          {ex.custom && (
            <button onClick={() => (play('select'), setEditing(true))} className="btn h-9 px-3.5 rounded-full bg-sunk text-[13px] font-semibold text-ink inline-flex items-center gap-1.5 shrink-0">
              <Pencil size={14} strokeWidth={2.4} /> Edit
            </button>
          )}
        </div>
      )}
      {ex?.custom && <ExerciseForm open={editing} onOpenChange={setEditing} initial={ex} />}
      {ex && hasGuide(ex.id) && <GuideVideo id={ex.id} name={ex.name} />}
      {ex && !hasGuide(ex.id) && POSES[ex.id] && (
        <div className="mt-4 rounded-[16px] bg-sunk flex justify-center pt-2 px-2">
          <Figure id={ex.id} size={220} animate />
        </div>
      )}
      {ex?.cue && (
        <Card tone="sunk" className="mt-4 p-4">
          <Label>Cue</Label>
          <p className="text-[15px] font-semibold text-ink mt-1 leading-snug">{ex.cue}</p>
          {ex.how && (
            <>
              <Label className="mt-3">How to</Label>
              <p className="text-[15px] text-muted mt-1 leading-relaxed">{ex.how}</p>
            </>
          )}
        </Card>
      )}
      {ex?.custom && <p className="text-[13px] text-dim mt-3">Custom exercise. Its history is matched by name — typing a different name starts a new exercise with fresh records.</p>}

      {best && (
        <section className="mt-7">
          <H2 className="!mb-2.5">Personal records</H2>
          <div className="flex flex-col gap-2">
            {(Object.keys(best) as Dim[]).map((d) => {
              const e = best[d]!;
              return (
                <Card tone="sunk" key={d} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] text-muted">{DIM_LABEL[d]}</div>
                    <Lift kg={e.weight} reps={e.reps} unit={unit} mode={d === 'hold' || d === 'loadedHold' ? 'time' : 'reps'} className="strong text-[18px] font-bold text-gold" />
                    {d === 'loaded' && (
                      <div className="text-[12px] text-dim num">
                        est. 1RM {fmtWeight(e.value, unit)} {unit}
                      </div>
                    )}
                  </div>
                  <div className="text-[12px] text-dim text-right">{new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {allSessions.length > 0 ? (
        <section className="mt-7">
          <H2 className="!mb-2.5">Progress</H2>
          <Card tone="sunk" className="p-3.5">
            {loaded && !isTime && (
              <Segmented
                value={metric}
                onChange={(v) => (premium || v === 'best' ? setMetric(v) : openPaywall('Est. 1RM and volume trends are part of Premium.'))}
                className="mb-3"
                options={[{ value: 'e1rm', label: 'Est. 1RM' }, { value: 'best', label: 'Best set' }, { value: 'volume', label: 'Volume' }]}
              />
            )}
            {metric === 'e1rm' && loaded && !isTime && pts.length >= 2 && (() => {
              const first = pts[0];
              const last = pts[pts.length - 1];
              const gain = Math.round((last.y - first.y) * 10) / 10;
              return (
                <div className="flex items-baseline gap-2 mb-2 num">
                  <span className="display-num text-[28px] leading-none text-ink">{last.y}</span>
                  <span className="text-[14px] text-muted">{unit}</span>
                  {gain > 0 && (
                    <span className="text-[13px] font-semibold text-food">
                      +{gain} {unit} since {new Date(first.x).toLocaleDateString('en-GB', { month: 'short', year: new Date(first.x).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}
                    </span>
                  )}
                </div>
              );
            })()}
            {pts.length > 0 ? <LineChart points={pts} /> : <p className="text-[13px] text-dim py-6 text-center">No sessions in the last {FREE_HISTORY_DAYS} days.</p>}
            <p className="text-[11px] text-dim mt-2">Gold points are records.{metric === 'e1rm' && loaded ? ' Est. 1RM uses Epley: weight × (1 + reps ÷ 30).' : ''}</p>
          </Card>
          {older > 0 && <PremiumLock className="mt-2" title={`${older} older session${older === 1 ? '' : 's'} kept`} text={`The free trial shows the last ${FREE_HISTORY_DAYS} days. A plan shows your all-time history.`} />}
        </section>
      ) : (
        <p className="text-[14px] text-dim mt-6 text-center">No sessions logged with this exercise yet.</p>
      )}

      {prHist.filter((e) => e.prev).length > 0 && (
        <section className="mt-7">
          <H2 className="!mb-2.5">Record history</H2>
          <Card tone="sunk" className="divide-y divide-rule overflow-hidden">
            {prHist
              .filter((e) => e.prev)
              .slice(0, 20)
              .map((e, i) => (
                <div key={i} className="px-3.5 py-2.5 flex items-center gap-3">
                  <Trophy size={15} className="text-gold shrink-0" />
                  <Lift kg={e.entry.weight} reps={e.entry.reps} unit={unit} mode={e.entry.dim === 'hold' || e.entry.dim === 'loadedHold' ? 'time' : 'reps'} className="flex-1 text-[15px] text-ink" />
                  <span className="text-[12px] text-dim">{new Date(e.entry.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                </div>
              ))}
          </Card>
        </section>
      )}

      {sessions.length > 0 && (
        <section className="mt-7 mb-2">
          <H2 className="!mb-2.5">Sessions</H2>
          <div className="flex flex-col gap-2">
            {sessions.slice(0, 15).map(({ workout, item }) => (
              <Card tone="sunk" key={workout.id + item.uid} className="p-3.5" onClick={() => setUI({ exerciseId: null, summaryId: workout.id })}>
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink font-medium">{workout.name}</span>
                  <span className="text-dim">{new Date(workout.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[14px] text-muted num">
                  {item.sets.map((s) => (
                    <span key={s.uid} className={s.warmup ? 'text-dim' : ''}>
                      {s.weight && s.weight > 0 ? `${fmtWeight(s.weight, unit)}×${s.reps}` : `${s.reps}${isTime ? 's' : ''}`}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </Sheet>
  );
}

/** A looping 3D form demo. Hidden if the clip can't load (for example offline on the website). */
function GuideVideo({ id, name }: { id: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className="mt-4 rounded-[16px] bg-black overflow-hidden aspect-square max-w-[360px] mx-auto">
      <video key={id} src={guideUrl(id)} className="w-full h-full object-cover" autoPlay muted loop playsInline preload="auto" aria-label={`${name}, form demo`} onError={() => setFailed(true)} />
    </div>
  );
}
