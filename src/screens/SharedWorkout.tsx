/** A workout someone shared by link: shown once the app is ready, added with one tap. */
import { useEffect, useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { CATALOGUE_BY_ID, exercisePool } from '../lib/catalogue';
import { fitTemplate } from '../lib/gear';
import { templateSummary } from '../lib/programs';
import { decodeWorkout, workoutLink, type SharedWorkout } from '../lib/shareWorkout';
import type { Exercise, Template } from '../lib/types';
import { alive, getState, lookupExercise, putDoc, putExercise, useStore } from '../store/store';
import { Button, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { takeShare, usePending } from '../ui/incoming';
import { setUI } from '../ui/uiState';

/** Send a workout with the phone's share sheet, or copy its link. */
export async function shareWorkout(t: Template) {
  try {
    const url = await workoutLink(t, lookupExercise);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: t.name, text: `${t.name}, a workout on ANVIL`, url });
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const field = document.createElement('textarea');
      field.value = url;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    toast('Link copied. Send it to anyone with ANVIL.');
  } catch (e) {
    toast(e instanceof Error && e.message.includes('public website URL')
      ? 'Workout sharing isn’t configured for this build.'
      : 'Couldn’t make or copy the link. Try again.');
  }
}

export function SharedWorkoutSheet() {
  const pending = usePending();
  const gear = useStore((s) => s.settings.gear);
  const custom = useStore((s) => s.exercises);
  const [shared, setShared] = useState<SharedWorkout | null>(null);

  useEffect(() => {
    if (!pending?.share) return;
    const code = takeShare();
    if (!code) return;
    void decodeWorkout(code, (id) => CATALOGUE_BY_ID.has(id) || !!lookupExercise(id)).then((r) => {
      if (r) setShared(r);
      else toast('That workout link doesn’t work. Ask for a new one.');
    });
  }, [pending?.share]);

  // as it will be saved: fitted to your equipment
  const view = useMemo(() => {
    if (!shared) return null;
    const own = new Map<string, Exercise>(shared.customs.map((c) => [c.id, c]));
    const look = (id: string) => lookupExercise(id) ?? own.get(id);
    const pool = [...exercisePool(custom), ...shared.customs.filter((c) => !CATALOGUE_BY_ID.has(c.id))];
    const fit = fitTemplate(shared.template, gear, look, pool);
    const t = fit?.t ?? shared.template;
    return { t, swapped: fit?.swapped ?? 0, look, sum: templateSummary(t, look) };
  }, [shared, gear, custom]);

  const add = () => {
    if (!shared || !view) return;
    for (const c of shared.customs) if (!lookupExercise(c.id)) putExercise(c);
    const names = new Set(alive(getState().templates).map((t) => t.name.toLowerCase()));
    let name = view.t.name;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${view.t.name} ${n}`.slice(0, 60);
    putDoc('templates', { ...view.t, name, updatedAt: Date.now() });
    play('add');
    back();
    setUI({ tab: 'workouts', workoutsSeg: 'workouts' });
    toast(`Added “${name}” to your workouts`);
  };

  const mobileBrowser = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const standalone = matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  return (
    <Sheet
      open={!!view}
      onOpenChange={(v) => !v && setShared(null)}
      title="Shared workout"
      footer={
        <div className="flex gap-2">
          <Button size="lg" onClick={() => back()}>
            Not now
          </Button>
          <Button kind="primary" size="lg" className="flex-1" onClick={add}>
            Add to my workouts
          </Button>
        </div>
      }
    >
      {view && (
        <>
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-[12px] bg-accent/12 text-accent-ink flex items-center justify-center shrink-0">
              <Link2 size={21} />
            </span>
            <span className="min-w-0">
              <span className="strong block text-[22px] text-ink truncate">{view.t.name}</span>
              <span className="block text-[14px] text-muted num">
                {view.t.items.length} exercises · {view.sum.sets} sets · ~{view.sum.minutes} min
              </span>
            </span>
          </div>
          <ul className="mt-4 border-t border-rule">
            {view.t.items.map((it) => (
              <li key={it.uid} className="flex items-center justify-between gap-3 py-3 border-b border-rule">
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-ink truncate">{view.look(it.exerciseId)?.name ?? it.exerciseId}</span>
                  {it.orig && <span className="block text-[12px] text-dim truncate">For your equipment, instead of {view.look(it.orig.id)?.name ?? 'the original'}</span>}
                </span>
                <span className="text-[15px] font-semibold text-muted num shrink-0">
                  {it.sets.length} × {it.sets[0]?.reps ?? '—'}
                  {view.look(it.exerciseId)?.mode === 'time' ? ' s' : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-dim mt-3 leading-snug">Exercises, sets and reps only. Weights come from your own last sessions.</p>
          {mobileBrowser && !standalone && <p className="text-[13px] text-dim mt-2 leading-snug">Opened in your browser. If you use the installed ANVIL app too, sign in with the same account in both so this template syncs across.</p>}
        </>
      )}
    </Sheet>
  );
}
