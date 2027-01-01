/**
 * Reset one exercise's personal record. Records are never stored (lib/records): they're worked out
 * from history, so a reset doesn't delete anything. It marks a time, and only sets done after it
 * count as records for that exercise. Handy when an exercise was logged under the wrong name.
 */
import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { buildRecords, headline } from '../lib/records';
import { fmtWeight } from '../lib/units';
import { resetPR, useStore } from '../store/store';
import { Confirm, toast } from '../ui/kit';
import { play } from '../ui/sound';
import { MenuRow } from './Workouts';

/** "100 kg × 5", "24 reps", "90 s", or null when there's no record yet. */
export function useBestLabel(exerciseId: string): string | null {
  const ws = useStore((s) => s.workouts);
  const resets = useStore((s) => s.settings.prResets);
  const unit = useStore((s) => s.settings.unit);
  return useMemo(() => {
    const e = headline(buildRecords(ws, resets).best, exerciseId);
    if (!e) return null;
    const time = e.dim === 'hold' || e.dim === 'loadedHold';
    if (e.weight > 0) return `${fmtWeight(e.weight, unit)} ${unit} × ${e.reps}${time ? ' s' : ''}`;
    return time ? `${e.reps} s` : `${e.reps} reps`;
  }, [ws, resets, unit, exerciseId]);
}

/** A menu row plus its confirm. `onDone` closes the menu it sits in. */
export function ResetPRRow({ exerciseId, name, onDone }: { exerciseId: string; name: string; onDone: () => void }) {
  const best = useBestLabel(exerciseId);
  const [ask, setAsk] = useState(false);
  return (
    <>
      <MenuRow
        icon={<RotateCcw size={18} />}
        label="Reset PR"
        detail={best ? `Current best ${best}. Start fresh from your next set.` : 'No record yet for this exercise'}
        onClick={() => (best ? setAsk(true) : (onDone(), toast('No record to reset yet')))}
      />
      <Confirm
        open={ask}
        onOpenChange={setAsk}
        title={`Reset PR for ${name}?`}
        body={`Your best (${best}) stops counting. Past sessions stay in your history, and your next set becomes the new starting record.`}
        confirm="Reset PR"
        danger
        onConfirm={() => {
          resetPR(exerciseId);
          play('remove');
          toast(`${name}: PR reset`);
          onDone();
        }}
      />
    </>
  );
}
