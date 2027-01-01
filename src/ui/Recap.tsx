/**
 * "Your week": the weekly recap. Opens once per week (from Sunday 6 pm, or the first launch after),
 * only when that week had training, never over a workout or the What's new window. In the
 * Android app a Sunday 7 pm notification leads here.
 */
import { useEffect, useMemo, useState } from 'react';
import { recapWeekFor, weekRecap } from '../lib/recap';
import { fmtVolume, fmtWeight } from '../lib/units';
import { weekStreak } from '../lib/history';
import { getState, subscribe, useStore } from '../store/store';
import { nativeScheduleRecap } from '../store/native';
import { Button, Sheet, toast } from './kit';
import { drawRecapCard } from './recapCard';
import { shareImage } from './shareCard';
import { Share2 } from 'lucide-react';
import { play } from './sound';
import { whatsNewDue } from './WhatsNew';

const KEY = 'anvil:recapSeen';
const seenWeek = () => {
  try {
    return Number(localStorage.getItem(KEY) ?? 0);
  } catch {
    return 0;
  }
};

export function Recap() {
  const ws = useStore((s) => s.workouts);
  const active = useStore((s) => s.active);
  const unit = useStore((s) => s.settings.unit);
  const target = useStore((s) => s.settings.weeklyTarget);
  const [ready, setReady] = useState(!whatsNewDue());
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener('anvil:whatsnew-closed', on);
    return () => window.removeEventListener('anvil:whatsnew-closed', on);
  }, []);
  const start = useMemo(() => recapWeekFor(new Date()), []);
  const r = useMemo(() => weekRecap(ws, start + 36e5), [ws, start]);
  const open = ready && !closed && !active && r.sessions > 0 && seenWeek() !== start;
  useEffect(() => {
    if (open) play('swell');
  }, [open]);
  const close = () => {
    try {
      localStorage.setItem(KEY, String(start));
    } catch {}
    setClosed(true);
  };
  const end = new Date(start + 6 * 864e5);
  const range = `${new Date(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  const streak = weekStreak(ws, target, start + 6 * 864e5);
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    play('select');
    setSharing(true);
    try {
      const blob = await drawRecapCard(r, { unit, target, streak, name: getState().profile.name, range });
      const res = await shareImage(blob, `anvil-week-${new Date(start).toISOString().slice(0, 10)}.png`, 'My week on ANVIL');
      if (res === 'saved') toast('Image saved');
    } catch {
      toast('Couldn’t make the image. Try again.');
    }
    setSharing(false);
  };
  const tile = (big: React.ReactNode, small: React.ReactNode) => (
    <div className="rounded-[16px] bg-sunk p-3.5">
      <div className="display-num text-[26px] leading-none text-ink num">{big}</div>
      <div className="text-[13px] text-muted mt-1.5">{small}</div>
    </div>
  );
  if (r.sessions === 0) return null;
  return (
    <Sheet
      open={open}
      onOpenChange={(v) => !v && close()}
      title="Your week"
      footer={
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" disabled={sharing} onClick={share}>
            <Share2 size={18} /> Share
          </Button>
          <Button kind="primary" size="lg" className="flex-1" onClick={() => (play('select'), close())}>
            Nice
          </Button>
        </div>
      }
    >
      <p className="text-[13px] font-semibold text-muted -mt-2 mb-3 num">{range}</p>
      <div className="grid grid-cols-2 gap-2.5">
        {tile(
          <>
            {r.sessions}
            <span className="text-[15px] text-muted"> of {target}</span>
          </>,
          r.sessions === 1 ? 'session' : 'sessions',
        )}
        {tile(
          <>
            {fmtVolume(r.volume, unit)}
            <span className="text-[15px] text-muted"> {unit}</span>
          </>,
          r.change === null ? 'lifted' : <span className={r.change >= 0 ? 'text-food font-semibold' : ''}>{r.change >= 0 ? '↑' : '↓'} {Math.abs(Math.round(r.change * 100))}% on last week</span>,
        )}
        {tile(<span className={r.prs ? 'text-gold' : ''}>{r.prs}</span>, r.prs === 1 ? 'new record' : 'new records')}
        {tile(
          <>
            {streak}
            <span className="text-[15px] text-muted"> {streak === 1 ? 'week' : 'weeks'}</span>
          </>,
          'streak',
        )}
      </div>
      {r.best && (
        <p className="text-[14px] text-muted mt-4 num">
          Best moment: <span className="text-ink font-semibold">{r.best.name}</span> {r.best.weight > 0 ? `${fmtWeight(r.best.weight, unit)} ${unit} × ${r.best.reps}` : `${r.best.reps} reps`}
        </p>
      )}
    </Sheet>
  );
}

/** Android: keep this Sunday's 7 pm recap notification in step with the week so far. */
let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleRecapNotice() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const st = getState();
    const now = new Date();
    const r = weekRecap(st.workouts, now.getTime());
    const sunday = new Date(r.start + 6 * 864e5);
    const at = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), 19, 0, 0);
    const u = st.settings.unit;
    const body = `${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'}, ${fmtVolume(r.volume, u)} ${u} lifted${r.prs ? `, ${r.prs} new ${r.prs === 1 ? 'record' : 'records'}` : ''}. Tap to see your week.`;
    void nativeScheduleRecap(r.sessions > 0 ? { at, body } : null).catch(() => {});
  }, 2000);
}
if (typeof window !== 'undefined') {
  subscribe(scheduleRecapNotice);
  scheduleRecapNotice();
}
