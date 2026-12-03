/**
 * Android: the home-screen widgets, each with a small preview and an Add button that asks the
 * launcher to place it. If the launcher can't, it explains the long-press way.
 */
import { useEffect, useState } from 'react';
import { canPinWidget, pinWidget, type WidgetKind } from '../store/widgets';
import { Button, Sheet, toast } from './kit';
import { play } from './sound';

const LIST: { kind: WidgetKind; name: string; text: string; size: string }[] = [
  { kind: 'today', name: 'Today', text: 'Today’s workout, your streak and a Start button', size: '4 × 2' },
  { kind: 'week', name: 'This week', text: 'Sessions done against your weekly target', size: '2 × 2' },
  { kind: 'calories', name: 'Calories', text: 'Calories left today', size: '2 × 2' },
  { kind: 'protein', name: 'Protein', text: 'Protein eaten against your target', size: '2 × 2' },
  { kind: 'water', name: 'Water', text: 'Water against your target, with +250 and +500 buttons', size: '2 × 2' },
  { kind: 'steps', name: 'Steps', text: 'Steps today on a ring, against your goal', size: '2 × 2' },
  { kind: 'stepsWeek', name: 'Steps and week', text: 'Steps today and your last 7 days', size: '4 × 2' },
  { kind: 'stepsBar', name: 'Steps bar', text: 'Steps today in one slim line', size: '4 × 1' },
];

function Preview({ kind }: { kind: WidgetKind }) {
  const tile = 'w-[60px] h-[60px] rounded-[16px] bg-[#141416] border border-white/10 shrink-0 flex items-center justify-center';
  if (kind === 'today')
    return (
      <span className={tile}>
        <span className="w-[42px] flex flex-col gap-1">
          <span className="h-[4px] w-4 rounded bg-heat" />
          <span className="h-[6px] w-full rounded bg-white/85" />
          <span className="h-[8px] w-full rounded-[3px] bg-heat mt-1" />
        </span>
      </span>
    );
  if (kind === 'stepsWeek')
    return (
      <span className={tile}>
        <span className="flex items-end gap-[3px] h-[26px]" aria-hidden>
          {[14, 22, 11, 20, 26, 9, 17].map((h, i) => (
            <span key={i} className="w-[4px] rounded-[2px]" style={{ height: h, background: i === 6 ? '#FF6324' : h >= 20 ? 'rgba(255,99,36,.55)' : '#38383A' }} />
          ))}
        </span>
      </span>
    );
  if (kind === 'week' || kind === 'calories' || kind === 'steps')
    return (
      <span className={tile}>
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden>
          <circle cx="18" cy="18" r="14" fill="none" stroke="#38383A" strokeWidth="5" />
          <circle cx="18" cy="18" r="14" fill="none" stroke={kind === 'calories' ? '#30D158' : '#FF6324'} strokeWidth="5" strokeLinecap="round" strokeDasharray="88" strokeDashoffset="30" transform="rotate(-90 18 18)" />
        </svg>
      </span>
    );
  return (
    <span className={tile}>
      <span className="w-[40px] flex flex-col gap-1.5">
        <span className="h-[7px] w-5 rounded bg-white/85" />
        <span className="h-[5px] w-full rounded bg-[#38383A] overflow-hidden">
          <span className="block h-full w-2/3 rounded" style={{ background: kind === 'water' ? '#0A84FF' : kind === 'stepsBar' ? '#FF6324' : '#30D158' }} />
        </span>
      </span>
    </span>
  );
}

export function WidgetGallery({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [canPin, setCanPin] = useState<boolean | null>(null);
  useEffect(() => {
    if (open) void canPinWidget().then(setCanPin);
  }, [open]);
  const add = async (k: WidgetKind) => {
    play('select');
    const ok = await pinWidget(k);
    if (!ok) toast('Long-press your home screen, tap Widgets, then find ANVIL.');
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Home-screen widgets">
      <ul className="divide-y divide-rule -mt-1">
        {LIST.map((w) => (
          <li key={w.kind} className="flex items-center gap-3.5 py-3">
            <Preview kind={w.kind} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-ink">{w.name}</span>
              <span className="block text-[13px] text-muted leading-snug">{w.text}</span>
            </span>
            {canPin !== false && (
              <Button size="sm" onClick={() => void add(w.kind)}>
                Add
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-dim mt-3 leading-snug">
        {canPin === false
          ? 'To add one: long-press an empty spot on your home screen, tap Widgets, then find ANVIL.'
          : 'Or long-press your home screen, tap Widgets, then find ANVIL. Widgets update whenever you use the app.'}
      </p>
    </Sheet>
  );
}
