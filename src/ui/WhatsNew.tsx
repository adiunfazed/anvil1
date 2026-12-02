/**
 * "What's new in ANVIL x.y": shown once, the first time the app opens after an update (a web
 * relaunch or a newly installed APK). New users never see it: their first launch marks the
 * current version as seen. OK (or Close, or back) and the app carries on as normal.
 */
import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { releasesSince } from '../lib/changelog';
import { APP_VERSION, cmpVersion } from '../lib/version';
import { getState, useStore } from '../store/store';
import { Button, Sheet } from './kit';
import { play } from './sound';

const KEY = 'anvil:seenVersion';
function seen(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
export function markVersionSeen() {
  try {
    localStorage.setItem(KEY, APP_VERSION);
  } catch {}
}

// read once per launch, before anything marks it; someone still setting up is new, not updated
const atLaunch = seen();
const fresh = !getState().profile.onboarded;
if (fresh) markVersionSeen();

/** Will the What's new window open this launch (and hasn't been closed yet)? */
let closedThisLaunch = false;
export function whatsNewDue(): boolean {
  return !fresh && !closedThisLaunch && releasesSince(atLaunch ?? '0.0.0', APP_VERSION, cmpVersion).length > 0;
}

export function WhatsNew() {
  const active = useStore((s) => s.active);
  const [done, setDone] = useState(false);
  // no record = someone who used ANVIL before this window existed (new users are marked at launch)
  const list = useMemo(() => (fresh ? [] : releasesSince(atLaunch ?? '0.0.0', APP_VERSION, cmpVersion)), []);
  const open = list.length > 0 && !active && !done;
  const close = () => {
    markVersionSeen();
    setDone(true);
    closedThisLaunch = true;
    window.dispatchEvent(new Event('anvil:whatsnew-closed'));
  };
  if (!list.length) return null;
  return (
    <Sheet open={open} onOpenChange={(v) => !v && close()} title={`What’s new in ANVIL ${APP_VERSION}`}
      footer={
        <Button kind="primary" size="lg" className="w-full" onClick={() => (play('select'), close())}>
          OK
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pb-1">
        {list.map((r, i) => (
          <section key={r.version}>
            {i > 0 && <div className="text-[12px] font-semibold text-dim mb-2 num">Also in {r.version}</div>}
            <ul className="flex flex-col gap-3">
              {r.points.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <span className="w-9 h-9 rounded-[11px] bg-heat/12 text-heat flex items-center justify-center shrink-0">
                    <Sparkles size={17} strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-ink leading-snug">{p.title}</span>
                    <span className="block text-[14px] text-muted leading-snug mt-0.5">{p.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
